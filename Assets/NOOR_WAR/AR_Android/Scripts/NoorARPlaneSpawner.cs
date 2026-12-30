using System.Collections.Generic;
using UnityEngine;
using UnityEngine.XR.ARFoundation;
using UnityEngine.XR.ARSubsystems;

namespace NoorWar.AR
{
    /// <summary>
    /// Grounds zombies, bosses, and tactical props onto real-world AR planes using ARRaycastManager
    /// and stabilizes them with ARAnchor components so positions never drift when moving the phone.
    /// Compatible with Unity 6 + AR Foundation 6.x + Google ARCore XR Plugin.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class NoorARPlaneSpawner : MonoBehaviour
    {
        [Header("AR Managers")]
        [SerializeField] private ARRaycastManager raycastManager;
        [SerializeField] private ARAnchorManager anchorManager;
        [SerializeField] private ARPlaneManager planeManager;
        [SerializeField] private Camera arCamera;

        [Header("Enemy Prefabs")]
        [SerializeField] private GameObject zombiePrefab;
        [SerializeField] private GameObject runnerZombiePrefab;
        [SerializeField] private GameObject bossTitanPrefab;

        [Header("Spawn Tuning")]
        [SerializeField, Min(2.0f)] private float minSpawnDistanceMeters = 3.2f;
        [SerializeField, Min(4.0f)] private float maxSpawnDistanceMeters = 9.5f;
        [SerializeField] private int maxConcurrentEnemies = 12;

        private readonly List<ARRaycastHit> _raycastHits = new List<ARRaycastHit>(16);
        private readonly List<ARAnchor> _activeAnchors = new List<ARAnchor>();
        private readonly List<NoorAREnemyAI> _activeEnemies = new List<NoorAREnemyAI>();

        public float CalibratedFloorY { get; private set; }
        public bool HasFloorCalibration { get; private set; }
        public IReadOnlyList<NoorAREnemyAI> ActiveEnemies => _activeEnemies;

        public bool TryCalibrateFloorCenter(out Pose floorPose)
        {
            floorPose = default;
            if (raycastManager == null) return false;

            Vector2 center = new Vector2(Screen.width * 0.5f, Screen.height * 0.5f);
            if (!raycastManager.Raycast(center, _raycastHits, TrackableType.PlaneWithinPolygon))
            {
                return false;
            }

            foreach (var hit in _raycastHits)
            {
                var plane = hit.trackable as ARPlane;
                if (plane != null && plane.alignment == PlaneAlignment.HorizontalUp)
                {
                    floorPose = hit.pose;
                    CalibratedFloorY = hit.pose.position.y;
                    HasFloorCalibration = true;
                    return true;
                }
            }

            floorPose = _raycastHits[0].pose;
            CalibratedFloorY = floorPose.position.y;
            HasFloorCalibration = true;
            return true;
        }

        public GameObject SpawnAnchoredZombie(Vector3 worldXZDirection, bool isBoss, bool isRunner, NoorSharedARManager sharedAr = null)
        {
            if (_activeEnemies.Count >= maxConcurrentEnemies && !isBoss) return null;
            if (arCamera == null) return null;

            GameObject prefab = isBoss
                ? bossTitanPrefab
                : (isRunner && runnerZombiePrefab != null ? runnerZombiePrefab : zombiePrefab);

            if (prefab == null) return null;

            float dist = isBoss
                ? Mathf.Lerp(minSpawnDistanceMeters, maxSpawnDistanceMeters, 0.72f)
                : Random.Range(minSpawnDistanceMeters, maxSpawnDistanceMeters);

            Vector3 flatDir = new Vector3(worldXZDirection.x, 0f, worldXZDirection.z);
            if (flatDir.sqrMagnitude < 0.001f) flatDir = arCamera.transform.forward;
            flatDir.y = 0f;
            flatDir.Normalize();

            Vector3 candidateWorld = arCamera.transform.position + flatDir * dist;
            candidateWorld.y = HasFloorCalibration ? CalibratedFloorY : arCamera.transform.position.y - 1.55f;

            // Snap cleanly onto a real detected AR surface when within raycast reach
            Pose spawnPose = new Pose(candidateWorld, Quaternion.LookRotation(-flatDir, Vector3.up));
            ARAnchor anchor = CreateStableAnchor(spawnPose);

            GameObject instance = Instantiate(prefab, spawnPose.position, spawnPose.rotation);
            if (anchor != null)
            {
                instance.transform.SetParent(anchor.transform, true);
                _activeAnchors.Add(anchor);
            }

            var ai = instance.GetComponent<NoorAREnemyAI>();
            if (ai == null) ai = instance.AddComponent<NoorAREnemyAI>();
            ai.Initialize(arCamera.transform, spawnPose.position.y, isBoss, sharedAr);
            ai.OnDied += HandleEnemyDied;
            _activeEnemies.Add(ai);

            return instance;
        }

        private ARAnchor CreateStableAnchor(Pose pose)
        {
            if (anchorManager == null || !anchorManager.enabled) return null;

            // Unity 6 AR Foundation 6.x creates standalone anchors by adding an ARAnchor component
            // or attaching to a tracked ARPlane hit.
            if (planeManager != null)
            {
                ARPlane bestPlane = null;
                float bestDist = float.MaxValue;
                foreach (var plane in planeManager.trackables)
                {
                    if (plane.alignment != PlaneAlignment.HorizontalUp) continue;
                    float d = Vector2.Distance(
                        new Vector2(plane.center.x, plane.center.z),
                        new Vector2(pose.position.x, pose.position.z)
                    );
                    if (d < bestDist)
                    {
                        bestDist = d;
                        bestPlane = plane;
                    }
                }

                if (bestPlane != null && bestDist < 8f)
                {
                    return anchorManager.AttachAnchor(bestPlane, pose);
                }
            }

            GameObject anchorObj = new GameObject("NOOR_AR_Anchor");
            anchorObj.transform.SetPositionAndRotation(pose.position, pose.rotation);
            return anchorObj.AddComponent<ARAnchor>();
        }

        private void HandleEnemyDied(NoorAREnemyAI enemy)
        {
            enemy.OnDied -= HandleEnemyDied;
            _activeEnemies.Remove(enemy);
        }

        public void ClearAll()
        {
            foreach (var e in _activeEnemies)
            {
                if (e != null) Destroy(e.gameObject);
            }
            _activeEnemies.Clear();

            foreach (var a in _activeAnchors)
            {
                if (a != null) Destroy(a.gameObject);
            }
            _activeAnchors.Clear();
        }
    }
}

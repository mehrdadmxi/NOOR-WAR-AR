using System.Collections;
using UnityEngine;
using NoorWar.Weapons.Core;
using NoorWar.Weapons.Optimization;

namespace NoorWar.Weapons.Effects
{
    public class WeaponEffects : MonoBehaviour
    {
        [Header("Beam Visuals")]
        [SerializeField] private LineRenderer beamLinePrefab;
        [SerializeField] private float beamDuration = 0.08f;
        [SerializeField] private Color blueLaserColor = new Color(0.23f, 0.51f, 0.96f);
        [SerializeField] private Color redLaserColor = new Color(0.94f, 0.27f, 0.27f);
        [SerializeField] private Color cyanPlasmaColor = new Color(0.02f, 0.71f, 0.83f);

        [Header("Pooled VFX")]
        [SerializeField] private GameObject muzzleFlashPrefab;
        [SerializeField] private GameObject impactSparkPrefab;

        public void PlayMuzzleFlash(Transform muzzlePoint)
        {
            if (muzzleFlashPrefab == null || muzzlePoint == null) return;
            GameObject fx = ObjectPoolManager.Instance != null
                ? ObjectPoolManager.Instance.Spawn(muzzleFlashPrefab, muzzlePoint.position, muzzlePoint.rotation, 0.25f)
                : Instantiate(muzzleFlashPrefab, muzzlePoint.position, muzzlePoint.rotation);

            if (ObjectPoolManager.Instance == null) Destroy(fx, 0.25f);
        }

        public void PlayImpact(Vector3 point, Vector3 normal)
        {
            if (impactSparkPrefab == null) return;
            Quaternion rot = Quaternion.LookRotation(normal);
            if (ObjectPoolManager.Instance != null)
            {
                ObjectPoolManager.Instance.Spawn(impactSparkPrefab, point, rot, 0.6f);
            }
            else
            {
                Destroy(Instantiate(impactSparkPrefab, point, rot), 0.6f);
            }
        }

        public void PlayLaserBeam(Vector3 start, Vector3 end, LaserBeamStyle style)
        {
            if (beamLinePrefab == null) return;
            StartCoroutine(AnimateBeamRoutine(start, end, ResolveBeamColor(style)));
        }

        private IEnumerator AnimateBeamRoutine(Vector3 start, Vector3 end, Color color)
        {
            LineRenderer line = Instantiate(beamLinePrefab);
            line.positionCount = 2;
            line.SetPosition(0, start);
            line.SetPosition(1, end);
            line.startColor = color;
            line.endColor = color * 0.65f;

            float elapsed = 0f;
            while (elapsed < beamDuration)
            {
                elapsed += Time.deltaTime;
                float alpha = 1f - (elapsed / beamDuration);
                line.widthMultiplier = Mathf.Lerp(0.035f, 0.005f, elapsed / beamDuration);
                Color c = new Color(color.r, color.g, color.b, alpha);
                line.startColor = c;
                line.endColor = c;
                yield return null;
            }

            Destroy(line.gameObject);
        }

        private Color ResolveBeamColor(LaserBeamStyle style)
        {
            switch (style)
            {
                case LaserBeamStyle.RedLaser: return redLaserColor;
                case LaserBeamStyle.CyanPlasma: return cyanPlasmaColor;
                default: return blueLaserColor;
            }
        }
    }
}

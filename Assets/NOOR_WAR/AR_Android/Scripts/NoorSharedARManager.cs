using System;
using UnityEngine;

namespace NoorWar.AR
{
    /// <summary>
    /// Enforces 4-player Shared AR coordinate alignment.
    /// NEVER transmits raw local device AR coordinates as shared world coordinates.
    /// Each player calibrates their phone origin + yaw against the room's shared anchor
    /// (ARCore Cloud Anchor ID or physical landmark heading) before exchanging positions.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class NoorSharedARManager : MonoBehaviour
    {
        public const int MaxPlayersPerRoom = 4;

        [Header("Shared AR Alignment")]
        [SerializeField] private Camera arCamera;
        [SerializeField] private string sharedAnchorId = string.Empty;

        public bool IsCalibrated { get; private set; }
        public Vector3 OriginOffset { get; private set; }
        public float OriginYawRad { get; private set; }
        public string SharedAnchorId => sharedAnchorId;

        public event Action OnOriginCalibrated;

        /// <summary>
        /// Host or joining player calls this while aiming at the agreed real-world anchor landmark.
        /// </summary>
        public void CalibrateOrigin(Pose anchorWorldPose)
        {
            OriginOffset = anchorWorldPose.position;
            Vector3 flatFwd = anchorWorldPose.rotation * Vector3.forward;
            flatFwd.y = 0f;
            OriginYawRad = flatFwd.sqrMagnitude > 0.0001f
                ? Mathf.Atan2(flatFwd.x, flatFwd.z)
                : 0f;

            IsCalibrated = true;
            OnOriginCalibrated?.Invoke();
        }

        public void SetSharedCloudAnchorId(string cloudAnchorId)
        {
            sharedAnchorId = cloudAnchorId ?? string.Empty;
        }

        public Vector3 LocalToShared(Vector3 localWorldPos)
        {
            Vector3 rel = localWorldPos - OriginOffset;
            float cos = Mathf.Cos(-OriginYawRad);
            float sin = Mathf.Sin(-OriginYawRad);
            return new Vector3(
                rel.x * cos - rel.z * sin,
                rel.y,
                rel.x * sin + rel.z * cos
            );
        }

        public Vector3 SharedToLocal(Vector3 sharedPos)
        {
            float cos = Mathf.Cos(OriginYawRad);
            float sin = Mathf.Sin(OriginYawRad);
            return new Vector3(
                sharedPos.x * cos - sharedPos.z * sin + OriginOffset.x,
                sharedPos.y + OriginOffset.y,
                sharedPos.x * sin + sharedPos.z * cos + OriginOffset.z
            );
        }

        public bool TryGetCalibratedPlayerPose(out Vector3 sharedPos, out float sharedYawRad)
        {
            sharedPos = Vector3.zero;
            sharedYawRad = 0f;
            if (!IsCalibrated || arCamera == null) return false;

            sharedPos = LocalToShared(arCamera.transform.position);
            Vector3 fwd = arCamera.transform.forward;
            fwd.y = 0f;
            float localYaw = fwd.sqrMagnitude > 0.0001f ? Mathf.Atan2(fwd.x, fwd.z) : 0f;
            sharedYawRad = localYaw - OriginYawRad;
            return true;
        }
    }
}

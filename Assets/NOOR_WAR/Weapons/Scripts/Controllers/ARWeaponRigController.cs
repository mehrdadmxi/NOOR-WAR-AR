using UnityEngine;

namespace NoorWar.Weapons.Controllers
{
    /// <summary>
    /// Integrates first-person weapon rendering with Unity AR Foundation (AR Camera Manager / URP Camera Stack).
    /// Ensures the first-person weapon renders on a dedicated overlay layer so it never clips behind the live AR feed.
    /// </summary>
    public class ARWeaponRigController : MonoBehaviour
    {
        [Header("AR Foundation Cameras")]
        [SerializeField] private Camera arWorldCamera;
        [SerializeField] private Camera weaponOverlayCamera;
        [SerializeField] private Transform weaponAnchor;

        [Header("First-Person Ergonomics")]
        [SerializeField] private Vector3 defaultOffset = new Vector3(0.22f, -0.20f, 0.45f);
        [SerializeField] private Vector3 aimOffset = new Vector3(0.0f, -0.145f, 0.34f);
        [SerializeField] private float aimSmoothSpeed = 12f;
        [SerializeField] private int weaponRenderLayer = 8;

        private bool _isAiming;

        private void Awake()
        {
            ConfigureOverlayCamera();
            if (weaponAnchor != null)
            {
                weaponAnchor.localPosition = defaultOffset;
                SetLayerRecursively(weaponAnchor.gameObject, weaponRenderLayer);
            }
        }

        public void SetAiming(bool aiming)
        {
            _isAiming = aiming;
        }

        private void Update()
        {
            if (weaponAnchor == null) return;
            Vector3 target = _isAiming ? aimOffset : defaultOffset;
            weaponAnchor.localPosition = Vector3.Lerp(weaponAnchor.localPosition, target, Time.deltaTime * aimSmoothSpeed);
        }

        private void ConfigureOverlayCamera()
        {
            if (arWorldCamera != null)
            {
                arWorldCamera.cullingMask &= ~(1 << weaponRenderLayer);
            }

            if (weaponOverlayCamera != null)
            {
                weaponOverlayCamera.clearFlags = CameraClearFlags.Depth;
                weaponOverlayCamera.cullingMask = 1 << weaponRenderLayer;
                weaponOverlayCamera.nearClipPlane = 0.02f;
                weaponOverlayCamera.depth = (arWorldCamera != null ? arWorldCamera.depth : 0f) + 1f;
            }
        }

        private static void SetLayerRecursively(GameObject obj, int layer)
        {
            obj.layer = layer;
            foreach (Transform child in obj.transform)
            {
                SetLayerRecursively(child.gameObject, layer);
            }
        }
    }
}

using System;
using System.Collections;
using UnityEngine;
using UnityEngine.Android;
using UnityEngine.XR.ARFoundation;
using UnityEngine.XR.ARSubsystems;

namespace NoorWar.AR
{
    /// <summary>
    /// Enforces mandatory real-world mobile AR startup flow for NOOR WAR AR (Unity 6 + ARCore):
    /// 1. Request Android rear camera permission.
    /// 2. Verify ARSession & ARCore availability and start rear camera feed.
    /// 3. Show environment scanning guide while ARPlaneManager detects real surfaces.
    /// 4. Unlock Start Match button ONLY after tracking is active and at least one plane is found.
    /// Never replaces the live rear camera feed with a virtual 3D background.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class NoorARBootstrap : MonoBehaviour
    {
        public enum BootStage
        {
            RequestingPermission,
            CheckingARSupport,
            ScanningEnvironment,
            ReadyToStart,
            Playing,
            BlockedNoCameraOrAR
        }

        [Header("Unity 6 AR Foundation References")]
        [SerializeField] private ARSession arSession;
        [SerializeField] private ARCameraManager arCameraManager;
        [SerializeField] private ARPlaneManager arPlaneManager;
        [SerializeField] private AROcclusionManager arOcclusionManager;

        [Header("Scan Requirements")]
        [SerializeField, Min(1)] private int minDetectedPlanes = 1;
        [SerializeField, Min(0.5f)] private float minScanSeconds = 1.5f;
        [SerializeField] private bool requireOcclusionIfSupported = true;

        public BootStage CurrentStage { get; private set; } = BootStage.RequestingPermission;
        public string StatusMessage { get; private set; } = "Waiting for camera permission...";
        public int DetectedPlaneCount => _detectedPlanes;
        public bool IsOcclusionActive => arOcclusionManager != null && arOcclusionManager.enabled;

        public event Action<BootStage, string> OnStageChanged;
        public event Action OnARReady;
        public event Action OnMatchStarted;

        private int _detectedPlanes;
        private float _scanElapsed;
        private bool _permissionCallbackReceived;
        private bool _permissionGranted;

        private void Awake()
        {
            Screen.sleepTimeout = SleepTimeout.NeverSleep;
            Application.targetFrameRate = 60;

            if (arCameraManager != null)
            {
                arCameraManager.requestedFacingDirection = CameraFacingDirection.World;
                arCameraManager.autoFocusRequested = true;
            }
        }

        private void OnEnable()
        {
            ARSession.stateChanged += HandleARSessionStateChanged;
            if (arPlaneManager != null)
            {
                arPlaneManager.trackablesChanged.AddListener(HandlePlanesChanged);
            }
        }

        private void OnDisable()
        {
            ARSession.stateChanged -= HandleARSessionStateChanged;
            if (arPlaneManager != null)
            {
                arPlaneManager.trackablesChanged.RemoveListener(HandlePlanesChanged);
            }
        }

        private void Start()
        {
            StartARFlow();
        }

        public void StartARFlow()
        {
            StopAllCoroutines();
            _detectedPlanes = 0;
            _scanElapsed = 0f;
            StartCoroutine(BootSequence());
        }

        private IEnumerator BootSequence()
        {
            // Step 1: Mandatory Android rear camera permission
            SetStage(BootStage.RequestingPermission, "درخواست مجوز دوربین پشت گوشی...");

#if UNITY_ANDROID && !UNITY_EDITOR
            if (!Permission.HasUserAuthorizedPermission(Permission.Camera))
            {
                _permissionCallbackReceived = false;
                _permissionGranted = false;

                var callbacks = new PermissionCallbacks();
                callbacks.PermissionGranted += _ =>
                {
                    _permissionGranted = true;
                    _permissionCallbackReceived = true;
                };
                callbacks.PermissionDenied += _ =>
                {
                    _permissionGranted = false;
                    _permissionCallbackReceived = true;
                };
                callbacks.PermissionDeniedAndDontAskAgain += _ =>
                {
                    _permissionGranted = false;
                    _permissionCallbackReceived = true;
                };

                Permission.RequestUserPermission(Permission.Camera, callbacks);
                yield return new WaitUntil(() => _permissionCallbackReceived);

                if (!_permissionGranted)
                {
                    SetStage(
                        BootStage.BlockedNoCameraOrAR,
                        "دسترسی دوربین رد شد. بازی NOOR WAR AR بدون دوربین پشت اجرا نمی‌شود."
                    );
                    yield break;
                }
            }
#endif

            // Step 2: Check ARCore / AR Foundation hardware support
            SetStage(BootStage.CheckingARSupport, "بررسی پشتیبانی ARCore و دوربین پشت...");
            yield return ARSession.CheckAvailability();

            if (ARSession.state == ARSessionState.NeedsInstall)
            {
                yield return ARSession.Install();
            }

            if (ARSession.state == ARSessionState.Unsupported)
            {
                SetStage(
                    BootStage.BlockedNoCameraOrAR,
                    "این دستگاه از Google ARCore پشتیبانی نمی‌کند. بازی فقط روی گوشی سازگار با AR اجرا می‌شود."
                );
                yield break;
            }

            if (arSession == null || arCameraManager == null || arPlaneManager == null)
            {
                SetStage(
                    BootStage.BlockedNoCameraOrAR,
                    "مرجع‌های ARSession / ARCameraManager / ARPlaneManager تنظیم نشده‌اند."
                );
                yield break;
            }

            // Enable rear camera & horizontal/vertical plane detection
            arSession.enabled = true;
            arCameraManager.enabled = true;
            arCameraManager.requestedFacingDirection = CameraFacingDirection.World;

            arPlaneManager.requestedDetectionMode =
                PlaneDetectionMode.Horizontal | PlaneDetectionMode.Vertical;
            arPlaneManager.enabled = true;

            ConfigureOcclusionIfSupported();

            // Step 3: Guide user to scan the real-world environment
            SetStage(
                BootStage.ScanningEnvironment,
                "گوشی را آرام در اطراف حرکت دهید تا سطح زمین و دیوارها اسکن شوند..."
            );

            while (CurrentStage == BootStage.ScanningEnvironment)
            {
                if (ARSession.state == ARSessionState.SessionTracking)
                {
                    _scanElapsed += Time.deltaTime;
                    if (_detectedPlanes >= minDetectedPlanes && _scanElapsed >= minScanSeconds)
                    {
                        SetStage(BootStage.ReadyToStart, "محیط واقعی شناسایی شد. آماده شروع نبرد AR!");
                        OnARReady?.Invoke();
                        yield break;
                    }
                }
                yield return null;
            }
        }

        private void ConfigureOcclusionIfSupported()
        {
            if (arOcclusionManager == null || !requireOcclusionIfSupported) return;

            var descriptor = arOcclusionManager.descriptor;
            bool supportsDepth = descriptor != null &&
                (descriptor.environmentDepthImageSupported == Supported.Supported ||
                 descriptor.environmentDepthTemporalSmoothingSupported == Supported.Supported);

            arOcclusionManager.enabled = supportsDepth;
            if (supportsDepth)
            {
                arOcclusionManager.requestedEnvironmentDepthMode = EnvironmentDepthMode.Fastest;
                arOcclusionManager.environmentDepthTemporalSmoothingRequested = true;
            }
        }

        public bool TryStartMatch()
        {
            if (CurrentStage != BootStage.ReadyToStart) return false;
            SetStage(BootStage.Playing, "نبرد AR فعال است.");
            OnMatchStarted?.Invoke();
            return true;
        }

        private void HandleARSessionStateChanged(ARSessionStateChangedEventArgs args)
        {
            if (CurrentStage == BootStage.Playing && args.state == ARSessionState.SessionInitializing)
            {
                StatusMessage = "در حال بازیابی ردیابی AR...";
                OnStageChanged?.Invoke(CurrentStage, StatusMessage);
            }
        }

        private void HandlePlanesChanged(ARTrackablesChangedEventArgs<ARPlane> args)
        {
            _detectedPlanes = 0;
            foreach (var plane in arPlaneManager.trackables)
            {
                if (plane.trackingState == TrackingState.Tracking)
                {
                    _detectedPlanes++;
                }
            }
        }

        private void SetStage(BootStage stage, string message)
        {
            CurrentStage = stage;
            StatusMessage = message;
            OnStageChanged?.Invoke(stage, message);
        }
    }
}

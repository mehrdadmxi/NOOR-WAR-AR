using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.XR.ARFoundation;

namespace NoorWar.AR
{
    /// <summary>
    /// High-quality URP graphics controller for Unity 6 Android AR with automatic thermal & FPS
    /// scaling for weaker phones, optimizing battery, CPU, and GPU usage.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class NoorARQualityManager : MonoBehaviour
    {
        public enum QualityTier { High, Balanced, BatterySaver }

        [SerializeField] private UniversalRenderPipelineAsset urpAsset;
        [SerializeField] private AROcclusionManager arOcclusionManager;
        [SerializeField] private float targetFpsHigh = 60f;
        [SerializeField] private float downgradeCheckIntervalSec = 4f;

        public QualityTier ActiveTier { get; private set; } = QualityTier.High;

        private float _accumTime;
        private int _accumFrames;

        private void Start()
        {
            ApplyTier(DetectInitialTier());
        }

        private QualityTier DetectInitialTier()
        {
            int memMb = SystemInfo.systemMemorySize;
            int gpuMb = SystemInfo.graphicsMemorySize;
            if (memMb >= 6000 && gpuMb >= 1024) return QualityTier.High;
            if (memMb >= 3800) return QualityTier.Balanced;
            return QualityTier.BatterySaver;
        }

        private void Update()
        {
            _accumTime += Time.unscaledDeltaTime;
            _accumFrames++;
            if (_accumTime < downgradeCheckIntervalSec) return;

            float fps = _accumFrames / Mathf.Max(0.01f, _accumTime);
            _accumTime = 0f;
            _accumFrames = 0;

            if (ActiveTier == QualityTier.High && fps < 38f)
            {
                ApplyTier(QualityTier.Balanced);
            }
            else if (ActiveTier == QualityTier.Balanced && fps < 28f)
            {
                ApplyTier(QualityTier.BatterySaver);
            }
        }

        public void ApplyTier(QualityTier tier)
        {
            ActiveTier = tier;

            if (tier == QualityTier.High)
            {
                Application.targetFrameRate = Mathf.RoundToInt(targetFpsHigh);
                if (urpAsset != null)
                {
                    urpAsset.renderScale = 1.0f;
                    urpAsset.shadowDistance = 18f;
                    urpAsset.msaaSampleCount = (int)MsaaQuality._4x;
                }
            }
            else if (tier == QualityTier.Balanced)
            {
                Application.targetFrameRate = 45;
                if (urpAsset != null)
                {
                    urpAsset.renderScale = 0.85f;
                    urpAsset.shadowDistance = 10f;
                    urpAsset.msaaSampleCount = (int)MsaaQuality._2x;
                }
            }
            else
            {
                Application.targetFrameRate = 30;
                if (urpAsset != null)
                {
                    urpAsset.renderScale = 0.72f;
                    urpAsset.shadowDistance = 0f;
                    urpAsset.msaaSampleCount = (int)MsaaQuality.Disabled;
                }
                if (arOcclusionManager != null && arOcclusionManager.enabled)
                {
                    arOcclusionManager.requestedEnvironmentDepthMode = EnvironmentDepthMode.Fastest;
                }
            }
        }
    }
}

using UnityEngine;

namespace NoorWar.Weapons.Optimization
{
    public class WeaponPerformanceManager : MonoBehaviour
    {
        [Header("Android Target Budgets")]
        [SerializeField] private int targetFrameRate = 60;
        [SerializeField] private float minLodBias = 0.65f;
        [SerializeField] private float maxLodBias = 1.25f;

        private float _smoothedDelta;
        private int _currentTier = 2; // 0 = Low, 1 = Medium, 2 = High

        private void Awake()
        {
            Application.targetFrameRate = targetFrameRate;
            QualitySettings.vSyncCount = 0;

            if (SystemInfo.systemMemorySize < 4096)
            {
                ApplyQualityTier(0);
            }
            else if (SystemInfo.systemMemorySize < 6144)
            {
                ApplyQualityTier(1);
            }
            else
            {
                ApplyQualityTier(2);
            }
        }

        private void Update()
        {
            _smoothedDelta = Mathf.Lerp(_smoothedDelta, Time.unscaledDeltaTime, 0.05f);
            float fps = _smoothedDelta > 0.0001f ? 1f / _smoothedDelta : 60f;

            if (fps < 42f && _currentTier > 0)
            {
                ApplyQualityTier(_currentTier - 1);
            }
            else if (fps > 57f && _currentTier < 2)
            {
                ApplyQualityTier(_currentTier + 1);
            }
        }

        public void ApplyQualityTier(int tier)
        {
            _currentTier = Mathf.Clamp(tier, 0, 2);
            switch (_currentTier)
            {
                case 0:
                    QualitySettings.lodBias = minLodBias;
                    QualitySettings.globalTextureMipmapLimit = 1; // Half-res textures on low-end Android
                    break;
                case 1:
                    QualitySettings.lodBias = 0.9f;
                    QualitySettings.globalTextureMipmapLimit = 0;
                    break;
                case 2:
                    QualitySettings.lodBias = maxLodBias;
                    QualitySettings.globalTextureMipmapLimit = 0;
                    break;
            }
        }
    }
}

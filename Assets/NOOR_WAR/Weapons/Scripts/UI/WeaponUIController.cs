using UnityEngine;
using UnityEngine.UI;
using NoorWar.Weapons.Controllers;
using NoorWar.Weapons.Core;

namespace NoorWar.Weapons.UI
{
    public class WeaponUIController : MonoBehaviour
    {
        [Header("HUD References")]
        [SerializeField] private Text weaponTitleText;
        [SerializeField] private Text weaponCategoryText;
        [SerializeField] private Text ammoCounterText;
        [SerializeField] private Slider heatGaugeSlider;
        [SerializeField] private GameObject overheatWarningBadge;

        [Header("Localization")]
        [SerializeField] private bool usePersianRtl = true;

        private WeaponController _boundController;

        private void OnEnable()
        {
            if (WeaponManager.Instance != null)
            {
                WeaponManager.Instance.OnWeaponEquipped += HandleWeaponEquipped;
            }
        }

        private void OnDisable()
        {
            if (WeaponManager.Instance != null)
            {
                WeaponManager.Instance.OnWeaponEquipped -= HandleWeaponEquipped;
            }
            UnbindController();
        }

        public void SetLanguage(bool persianRtl)
        {
            usePersianRtl = persianRtl;
            if (_boundController != null && _boundController.CurrentWeapon != null)
            {
                RefreshHeader(_boundController.CurrentWeapon);
            }
        }

        public void SelectWeaponByIndex(int index)
        {
            if (WeaponManager.Instance == null) return;
            WeaponType type = (WeaponType)Mathf.Clamp(index, 0, 4);
            WeaponManager.Instance.EquipWeapon(type);
        }

        private void HandleWeaponEquipped(WeaponData data, WeaponController controller)
        {
            UnbindController();
            _boundController = controller;
            if (_boundController != null)
            {
                _boundController.OnAmmoChanged += UpdateAmmo;
                _boundController.OnHeatChanged += UpdateHeat;
                UpdateAmmo(_boundController.CurrentAmmo, data.magazineSize);
                UpdateHeat(_boundController.HeatNormalized, _boundController.IsOverheated);
            }
            RefreshHeader(data);
        }

        private void RefreshHeader(WeaponData data)
        {
            if (weaponTitleText != null)
            {
                weaponTitleText.text = usePersianRtl && !string.IsNullOrEmpty(data.weaponNameFa)
                    ? data.weaponNameFa
                    : data.weaponName;
            }
            if (weaponCategoryText != null)
            {
                weaponCategoryText.text = $"{data.category} · {data.rarity}";
            }
        }

        private void UpdateAmmo(int current, int max)
        {
            if (ammoCounterText != null)
            {
                ammoCounterText.text = $"{current} / {max}";
            }
        }

        private void UpdateHeat(float normalizedHeat, bool overheated)
        {
            if (heatGaugeSlider != null)
            {
                heatGaugeSlider.value = normalizedHeat;
            }
            if (overheatWarningBadge != null)
            {
                overheatWarningBadge.SetActive(overheated);
            }
        }

        private void UnbindController()
        {
            if (_boundController == null) return;
            _boundController.OnAmmoChanged -= UpdateAmmo;
            _boundController.OnHeatChanged -= UpdateHeat;
            _boundController = null;
        }
    }
}

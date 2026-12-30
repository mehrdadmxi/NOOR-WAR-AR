using System;
using UnityEngine;
using NoorWar.Weapons.Audio;
using NoorWar.Weapons.Controllers;
using NoorWar.Weapons.Inventory;

namespace NoorWar.Weapons.Core
{
    public class WeaponManager : MonoBehaviour
    {
        public static WeaponManager Instance { get; private set; }

        [Header("Dependencies")]
        [SerializeField] private WeaponFactory weaponFactory;
        [SerializeField] private WeaponInventory weaponInventory;
        [SerializeField] private WeaponSkinManager skinManager;
        [SerializeField] private WeaponAudioManager audioManager;
        [SerializeField] private Transform weaponHolder;
        [SerializeField] private Camera arFirstPersonCamera;

        [Header("Initial Setup")]
        [SerializeField] private WeaponType startingWeapon = WeaponType.M4;

        private WeaponType _activeType;
        private GameObject _activeObject;
        private WeaponController _activeController;

        public WeaponController ActiveController => _activeController;
        public WeaponType ActiveWeaponType => _activeType;

        public event Action<WeaponData, WeaponController> OnWeaponEquipped;

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
        }

        private void Start()
        {
            EquipWeapon(startingWeapon);
        }

        public bool EquipWeapon(WeaponType type)
        {
            if (weaponInventory != null && !weaponInventory.IsWeaponUnlocked(type))
            {
                Debug.Log($"[NOOR WAR] Weapon {type} is locked.");
                return false;
            }

            if (_activeObject != null)
            {
                weaponFactory.ReleaseWeaponInstance(_activeType);
            }

            WeaponData data = weaponFactory.GetWeaponData(type);
            if (data == null) return false;

            GameObject instance = weaponFactory.AcquireWeaponInstance(type, weaponHolder);
            if (instance == null) return false;

            _activeType = type;
            _activeObject = instance;
            _activeController = instance.GetComponent<WeaponController>();

            if (_activeController == null)
            {
                _activeController = instance.AddComponent<WeaponController>();
            }

            _activeController.Initialize(data, arFirstPersonCamera);

            if (skinManager != null && weaponInventory != null)
            {
                string skinId = weaponInventory.GetEquippedSkin(type);
                skinManager.ApplySkin(_activeObject, data, skinId);
            }

            if (audioManager != null && data.equipSound != null)
            {
                audioManager.PlayOneShot(data.equipSound, 0.75f);
            }

            OnWeaponEquipped?.Invoke(data, _activeController);
            return true;
        }

        public void TriggerFire() => _activeController?.Fire();
        public void TriggerReload() => _activeController?.Reload();
        public void TriggerInspect() => _activeController?.Inspect();
    }
}

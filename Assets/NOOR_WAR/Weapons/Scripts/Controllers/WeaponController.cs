using System;
using UnityEngine;
using NoorWar.Weapons.Audio;
using NoorWar.Weapons.Core;
using NoorWar.Weapons.Effects;

namespace NoorWar.Weapons.Controllers
{
    public class WeaponController : MonoBehaviour
    {
        [Header("Mount Points")]
        [SerializeField] private Transform muzzlePoint;
        [SerializeField] private WeaponEffects weaponEffects;
        [SerializeField] private WeaponAnimationController animationController;

        private WeaponData _data;
        private Camera _playerCamera;
        private float _nextFireTime;
        private int _currentAmmo;
        private float _currentHeat;
        private bool _isReloading;
        private bool _isOverheated;
        private float _overheatEndTime;
        private float _reloadEndTime;

        public WeaponData CurrentWeapon => _data;
        public int CurrentAmmo => _currentAmmo;
        public float HeatNormalized => _currentHeat / 100f;
        public bool IsReloading => _isReloading;
        public bool IsOverheated => _isOverheated;

        public event Action<int, int> OnAmmoChanged;
        public event Action<float, bool> OnHeatChanged;

        public void Initialize(WeaponData data, Camera playerCamera)
        {
            _data = data;
            _playerCamera = playerCamera;
            _currentAmmo = data.magazineSize;
            _currentHeat = 0f;
            _isReloading = false;
            _isOverheated = false;

            if (muzzlePoint == null)
            {
                Transform found = transform.Find("MuzzlePoint");
                muzzlePoint = found != null ? found : transform;
            }

            if (weaponEffects == null) weaponEffects = GetComponent<WeaponEffects>();
            if (animationController == null) animationController = GetComponent<WeaponAnimationController>();
            animationController?.Configure(data);

            OnAmmoChanged?.Invoke(_currentAmmo, _data.magazineSize);
            OnHeatChanged?.Invoke(0f, false);
        }

        private void Update()
        {
            if (_data == null) return;

            if (_isReloading && Time.time >= _reloadEndTime)
            {
                CompleteReload();
            }

            if (_isOverheated && Time.time >= _overheatEndTime)
            {
                _isOverheated = false;
                _currentHeat = 30f;
                OnHeatChanged?.Invoke(HeatNormalized, false);
            }

            if (!_isOverheated && _currentHeat > 0f)
            {
                _currentHeat = Mathf.Max(0f, _currentHeat - _data.coolRatePerSecond * Time.deltaTime);
                OnHeatChanged?.Invoke(HeatNormalized, false);
            }
        }

        public void Fire()
        {
            if (_data == null || _isReloading) return;

            if (_isOverheated)
            {
                WeaponAudioManager.Instance?.PlayOneShot(_data.cooldownSound, 0.6f);
                return;
            }

            if (Time.time < _nextFireTime) return;

            if (_currentAmmo <= 0)
            {
                WeaponAudioManager.Instance?.PlayOneShot(_data.emptySound, 0.7f);
                Reload();
                return;
            }

            _nextFireTime = Time.time + (1f / _data.fireRate);
            _currentAmmo--;
            _currentHeat = Mathf.Min(100f, _currentHeat + _data.heatPerShot);

            if (_currentHeat >= 100f)
            {
                _isOverheated = true;
                _overheatEndTime = Time.time + _data.overheatLockDuration;
                WeaponAudioManager.Instance?.PlayOneShot(_data.cooldownSound, 0.9f);
            }

            Vector3 startPos = muzzlePoint != null ? muzzlePoint.position : transform.position;
            Vector3 endPos = startPos + (_playerCamera != null ? _playerCamera.transform.forward : transform.forward) * _data.range;

            if (_playerCamera != null)
            {
                Ray ray = _playerCamera.ViewportPointToRay(new Vector3(0.5f, 0.5f, 0f));
                if (Physics.Raycast(ray, out RaycastHit hit, _data.range))
                {
                    endPos = hit.point;
                    WeaponTarget target = hit.collider.GetComponentInParent<WeaponTarget>();
                    if (target != null)
                    {
                        target.TakeDamage(_data.damage, hit.point, hit.normal);
                    }
                    weaponEffects?.PlayImpact(hit.point, hit.normal);
                }
            }

            weaponEffects?.PlayMuzzleFlash(muzzlePoint);
            weaponEffects?.PlayLaserBeam(startPos, endPos, _data.defaultBeamStyle);
            animationController?.TriggerFire(_data.recoilKick);
            WeaponAudioManager.Instance?.PlaySpatial(_data.fireSound, startPos, 0.85f);

            OnAmmoChanged?.Invoke(_currentAmmo, _data.magazineSize);
            OnHeatChanged?.Invoke(HeatNormalized, _isOverheated);
        }

        public void Reload()
        {
            if (_data == null || _isReloading || _currentAmmo >= _data.magazineSize) return;
            _isReloading = true;
            _reloadEndTime = Time.time + _data.reloadDuration;
            animationController?.TriggerReload();
            WeaponAudioManager.Instance?.PlayOneShot(_data.reloadSound, 0.8f);
        }

        public void Inspect()
        {
            animationController?.TriggerInspect();
        }

        private void CompleteReload()
        {
            _isReloading = false;
            _isOverheated = false;
            _currentHeat = Mathf.Max(0f, _currentHeat - 35f);
            _currentAmmo = _data.magazineSize;
            OnAmmoChanged?.Invoke(_currentAmmo, _data.magazineSize);
            OnHeatChanged?.Invoke(HeatNormalized, false);
        }
    }
}

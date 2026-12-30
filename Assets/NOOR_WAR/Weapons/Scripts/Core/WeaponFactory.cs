using System.Collections.Generic;
using UnityEngine;

namespace NoorWar.Weapons.Core
{
    public class WeaponFactory : MonoBehaviour
    {
        [SerializeField] private WeaponData[] weaponCatalog;
        private readonly Dictionary<WeaponType, WeaponData> _catalogMap = new Dictionary<WeaponType, WeaponData>();
        private readonly Dictionary<WeaponType, GameObject> _instanceCache = new Dictionary<WeaponType, GameObject>();

        private void Awake()
        {
            BuildCatalog();
        }

        private void BuildCatalog()
        {
            _catalogMap.Clear();
            if (weaponCatalog == null) return;

            foreach (WeaponData data in weaponCatalog)
            {
                if (data != null && !_catalogMap.ContainsKey(data.type))
                {
                    _catalogMap.Add(data.type, data);
                }
            }
        }

        public WeaponData GetWeaponData(WeaponType type)
        {
            if (_catalogMap.Count == 0) BuildCatalog();
            return _catalogMap.TryGetValue(type, out WeaponData data) ? data : null;
        }

        public GameObject AcquireWeaponInstance(WeaponType type, Transform weaponSocket)
        {
            WeaponData data = GetWeaponData(type);
            if (data == null || data.weaponPrefab == null)
            {
                Debug.LogWarning($"[NOOR WAR] Missing prefab for weapon: {type}");
                return null;
            }

            if (_instanceCache.TryGetValue(type, out GameObject cached) && cached != null)
            {
                cached.transform.SetParent(weaponSocket, false);
                cached.transform.localPosition = Vector3.zero;
                cached.transform.localRotation = Quaternion.identity;
                cached.SetActive(true);
                return cached;
            }

            GameObject instance = Instantiate(data.weaponPrefab, weaponSocket);
            instance.name = $"NOOR_Weapon_{type}";
            instance.transform.localPosition = Vector3.zero;
            instance.transform.localRotation = Quaternion.identity;
            _instanceCache[type] = instance;
            return instance;
        }

        public void ReleaseWeaponInstance(WeaponType type)
        {
            if (_instanceCache.TryGetValue(type, out GameObject cached) && cached != null)
            {
                cached.SetActive(false);
            }
        }
    }
}

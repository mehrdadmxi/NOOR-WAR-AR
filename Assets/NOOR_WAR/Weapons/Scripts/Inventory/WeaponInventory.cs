using System;
using System.Collections.Generic;
using UnityEngine;
using NoorWar.Weapons.Core;

namespace NoorWar.Weapons.Inventory
{
    [Serializable]
    public class WeaponInventorySaveData
    {
        public int xp;
        public int level;
        public List<string> unlockedWeapons = new List<string>();
        public List<string> equippedSkinIds = new List<string>();
        public WeaponType primarySlot = WeaponType.M4;
        public WeaponType secondarySlot = WeaponType.UZI;
    }

    public class WeaponInventory : MonoBehaviour
    {
        private const string SaveKey = "NOOR_WAR_WEAPON_INVENTORY_V1";

        private WeaponInventorySaveData _saveData = new WeaponInventorySaveData();
        private readonly Dictionary<WeaponType, string> _equippedSkins = new Dictionary<WeaponType, string>();

        public int XP => _saveData.xp;
        public int Level => _saveData.level;
        public WeaponType PrimaryLoadout => _saveData.primarySlot;
        public WeaponType SecondaryLoadout => _saveData.secondarySlot;

        public event Action OnInventoryChanged;

        private void Awake()
        {
            Load();
        }

        public bool IsWeaponUnlocked(WeaponType type)
        {
            return _saveData.unlockedWeapons.Contains(type.ToString());
        }

        public bool UnlockWeapon(WeaponType type, int xpCost)
        {
            if (IsWeaponUnlocked(type)) return true;
            if (_saveData.xp < xpCost) return false;

            _saveData.unlockedWeapons.Add(type.ToString());
            Save();
            OnInventoryChanged?.Invoke();
            return true;
        }

        public void AddExperience(int amount)
        {
            _saveData.xp += Mathf.Max(0, amount);
            _saveData.level = Mathf.Max(1, (_saveData.xp / 250) + 1);
            Save();
            OnInventoryChanged?.Invoke();
        }

        public void SetEquippedSkin(WeaponType type, string skinId)
        {
            _equippedSkins[type] = skinId;
            Save();
            OnInventoryChanged?.Invoke();
        }

        public string GetEquippedSkin(WeaponType type)
        {
            return _equippedSkins.TryGetValue(type, out string skin) ? skin : string.Empty;
        }

        public void SetLoadout(WeaponType primary, WeaponType secondary)
        {
            _saveData.primarySlot = primary;
            _saveData.secondarySlot = secondary;
            Save();
            OnInventoryChanged?.Invoke();
        }

        public void Save()
        {
            _saveData.equippedSkinIds.Clear();
            foreach (KeyValuePair<WeaponType, string> pair in _equippedSkins)
            {
                _saveData.equippedSkinIds.Add($"{pair.Key}:{pair.Value}");
            }
            PlayerPrefs.SetString(SaveKey, JsonUtility.ToJson(_saveData));
            PlayerPrefs.Save();
        }

        public void Load()
        {
            if (PlayerPrefs.HasKey(SaveKey))
            {
                _saveData = JsonUtility.FromJson<WeaponInventorySaveData>(PlayerPrefs.GetString(SaveKey));
            }
            else
            {
                _saveData = new WeaponInventorySaveData
                {
                    xp = 250,
                    level = 2,
                    unlockedWeapons = new List<string> { "M4", "UZI", "AK47" },
                    primarySlot = WeaponType.M4,
                    secondarySlot = WeaponType.UZI
                };
            }

            _equippedSkins.Clear();
            foreach (string entry in _saveData.equippedSkinIds)
            {
                string[] parts = entry.Split(':');
                if (parts.Length == 2 && Enum.TryParse(parts[0], out WeaponType wType))
                {
                    _equippedSkins[wType] = parts[1];
                }
            }
        }
    }
}

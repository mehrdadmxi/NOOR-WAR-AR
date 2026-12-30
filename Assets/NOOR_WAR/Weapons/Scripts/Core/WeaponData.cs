using System;
using UnityEngine;

namespace NoorWar.Weapons.Core
{
    public enum WeaponType
    {
        M4,
        AK47,
        Sniper,
        KAR98,
        UZI
    }

    public enum WeaponCategory
    {
        Assault,
        Precision,
        BoltAction,
        SMG
    }

    public enum WeaponRarity
    {
        Common,
        Rare,
        Epic,
        Legendary,
        Mythic
    }

    public enum LaserBeamStyle
    {
        BlueLaser,
        RedLaser,
        CyanPlasma
    }

    [Serializable]
    public struct WeaponSkinProfile
    {
        public string skinId;
        public string displayNameEn;
        public string displayNameFa;
        public Material receiverMaterial;
        public Material accentMaterial;
        public Color laserColor;
        public int unlockXp;
    }

    [CreateAssetMenu(fileName = "WeaponData", menuName = "NOOR WAR/Weapon Data")]
    public class WeaponData : ScriptableObject
    {
        [Header("Identity")]
        public WeaponType type;
        public string weaponId;
        public string weaponName;
        public string weaponNameFa;
        public WeaponCategory category;
        public WeaponRarity rarity = WeaponRarity.Rare;
        public Sprite displayIcon;

        [Header("3D Model & LOD")]
        public GameObject weaponPrefab;
        public int lod0TriangleBudget = 18000;
        public int lod1TriangleBudget = 7500;
        public int lod2TriangleBudget = 2500;

        [Header("Combat")]
        public float damage = 25f;
        public float fireRate = 10f;
        public float range = 100f;
        public int magazineSize = 30;
        public float reloadDuration = 1.5f;
        public bool automatic = true;

        [Header("Thermal & Energy")]
        public float heatPerShot = 4.5f;
        public float coolRatePerSecond = 22f;
        public float overheatLockDuration = 2.0f;
        public float recoilKick = 0.032f;
        public float aimFieldOfView = 44f;

        [Header("Visual Effects & Skins")]
        public LaserBeamStyle defaultBeamStyle = LaserBeamStyle.BlueLaser;
        public GameObject muzzleFlashPrefab;
        public GameObject laserEffectPrefab;
        public GameObject impactSparkPrefab;
        public WeaponSkinProfile[] availableSkins;

        [Header("Animation")]
        public RuntimeAnimatorController animatorController;
        public string fireTrigger = "Fire";
        public string reloadTrigger = "Reload";
        public string inspectTrigger = "Inspect";

        [Header("Audio")]
        public AudioClip fireSound;
        public AudioClip chargeSound;
        public AudioClip reloadSound;
        public AudioClip equipSound;
        public AudioClip emptySound;
        public AudioClip cooldownSound;

        [Header("Progression & Performance")]
        public int unlockCostXp = 0;
        public bool useGpuInstancing = true;
        public int initialPoolSize = 12;
    }
}

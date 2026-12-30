import weaponDataCs from '../../Assets/NOOR_WAR/Weapons/Scripts/Core/WeaponData.cs?raw';
import weaponTargetCs from '../../Assets/NOOR_WAR/Weapons/Scripts/Core/WeaponTarget.cs?raw';
import weaponManagerCs from '../../Assets/NOOR_WAR/Weapons/Scripts/Core/WeaponManager.cs?raw';
import weaponFactoryCs from '../../Assets/NOOR_WAR/Weapons/Scripts/Core/WeaponFactory.cs?raw';
import weaponControllerCs from '../../Assets/NOOR_WAR/Weapons/Scripts/Controllers/WeaponController.cs?raw';
import weaponAnimCs from '../../Assets/NOOR_WAR/Weapons/Scripts/Controllers/WeaponAnimationController.cs?raw';
import arWeaponRigCs from '../../Assets/NOOR_WAR/Weapons/Scripts/Controllers/ARWeaponRigController.cs?raw';
import weaponInventoryCs from '../../Assets/NOOR_WAR/Weapons/Scripts/Inventory/WeaponInventory.cs?raw';
import weaponSkinCs from '../../Assets/NOOR_WAR/Weapons/Scripts/Inventory/WeaponSkinManager.cs?raw';
import weaponEffectsCs from '../../Assets/NOOR_WAR/Weapons/Scripts/Effects/WeaponEffects.cs?raw';
import weaponAudioCs from '../../Assets/NOOR_WAR/Weapons/Scripts/Audio/WeaponAudioManager.cs?raw';
import weaponUiCs from '../../Assets/NOOR_WAR/Weapons/Scripts/UI/WeaponUIController.cs?raw';
import weaponPerfCs from '../../Assets/NOOR_WAR/Weapons/Scripts/Optimization/WeaponPerformanceManager.cs?raw';
import objectPoolCs from '../../Assets/NOOR_WAR/Weapons/Scripts/Optimization/ObjectPoolManager.cs?raw';
import laserShader from '../../Assets/NOOR_WAR/Weapons/Shaders/NoorLaserBeam.shader?raw';
import weaponsConfigJson from '../../Assets/NOOR_WAR/Weapons/ScriptableObjects/WeaponsConfig.json?raw';
import blenderScriptPy from '../../Assets/NOOR_WAR/Weapons/Models/generate_noor_war_weapons.py?raw';
import integrationGuideMd from '../../Assets/NOOR_WAR/Weapons/UNITY_INTEGRATION_GUIDE.md?raw';
import arBootstrapCs from '../../Assets/NOOR_WAR/AR_Android/Scripts/NoorARBootstrap.cs?raw';
import arPlaneSpawnerCs from '../../Assets/NOOR_WAR/AR_Android/Scripts/NoorARPlaneSpawner.cs?raw';
import arEnemyAiCs from '../../Assets/NOOR_WAR/AR_Android/Scripts/NoorAREnemyAI.cs?raw';
import sharedArManagerCs from '../../Assets/NOOR_WAR/AR_Android/Scripts/NoorSharedARManager.cs?raw';
import arQualityManagerCs from '../../Assets/NOOR_WAR/AR_Android/Scripts/NoorARQualityManager.cs?raw';
import arCoreSetupMd from '../../Assets/NOOR_WAR/AR_Android/UNITY6_ARCORE_SETUP.md?raw';

export interface ProjectFileEntry {
  path: string;
  name: string;
  category: 'Unity 6 AR Android' | 'Core' | 'Controllers' | 'Inventory' | 'Effects & Audio' | 'UI & Optimization' | 'Blender 3D' | 'Shaders & Docs';
  language: 'csharp' | 'python' | 'shader' | 'json' | 'markdown';
  content: string;
}

export const UNITY_PROJECT_FILES: ProjectFileEntry[] = [
  {
    path: 'Assets/NOOR_WAR/AR_Android/Scripts/NoorARBootstrap.cs',
    name: 'NoorARBootstrap.cs',
    category: 'Unity 6 AR Android',
    language: 'csharp',
    content: arBootstrapCs,
  },
  {
    path: 'Assets/NOOR_WAR/AR_Android/Scripts/NoorARPlaneSpawner.cs',
    name: 'NoorARPlaneSpawner.cs',
    category: 'Unity 6 AR Android',
    language: 'csharp',
    content: arPlaneSpawnerCs,
  },
  {
    path: 'Assets/NOOR_WAR/AR_Android/Scripts/NoorAREnemyAI.cs',
    name: 'NoorAREnemyAI.cs',
    category: 'Unity 6 AR Android',
    language: 'csharp',
    content: arEnemyAiCs,
  },
  {
    path: 'Assets/NOOR_WAR/AR_Android/Scripts/NoorSharedARManager.cs',
    name: 'NoorSharedARManager.cs',
    category: 'Unity 6 AR Android',
    language: 'csharp',
    content: sharedArManagerCs,
  },
  {
    path: 'Assets/NOOR_WAR/AR_Android/Scripts/NoorARQualityManager.cs',
    name: 'NoorARQualityManager.cs',
    category: 'Unity 6 AR Android',
    language: 'csharp',
    content: arQualityManagerCs,
  },
  {
    path: 'Assets/NOOR_WAR/AR_Android/UNITY6_ARCORE_SETUP.md',
    name: 'UNITY6_ARCORE_SETUP.md',
    category: 'Unity 6 AR Android',
    language: 'markdown',
    content: arCoreSetupMd,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Scripts/Core/WeaponData.cs',
    name: 'WeaponData.cs',
    category: 'Core',
    language: 'csharp',
    content: weaponDataCs,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Scripts/Core/WeaponManager.cs',
    name: 'WeaponManager.cs',
    category: 'Core',
    language: 'csharp',
    content: weaponManagerCs,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Scripts/Core/WeaponFactory.cs',
    name: 'WeaponFactory.cs',
    category: 'Core',
    language: 'csharp',
    content: weaponFactoryCs,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Scripts/Core/WeaponTarget.cs',
    name: 'WeaponTarget.cs',
    category: 'Core',
    language: 'csharp',
    content: weaponTargetCs,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Scripts/Controllers/WeaponController.cs',
    name: 'WeaponController.cs',
    category: 'Controllers',
    language: 'csharp',
    content: weaponControllerCs,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Scripts/Controllers/WeaponAnimationController.cs',
    name: 'WeaponAnimationController.cs',
    category: 'Controllers',
    language: 'csharp',
    content: weaponAnimCs,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Scripts/Controllers/ARWeaponRigController.cs',
    name: 'ARWeaponRigController.cs',
    category: 'Controllers',
    language: 'csharp',
    content: arWeaponRigCs,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Scripts/Inventory/WeaponInventory.cs',
    name: 'WeaponInventory.cs',
    category: 'Inventory',
    language: 'csharp',
    content: weaponInventoryCs,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Scripts/Inventory/WeaponSkinManager.cs',
    name: 'WeaponSkinManager.cs',
    category: 'Inventory',
    language: 'csharp',
    content: weaponSkinCs,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Scripts/Effects/WeaponEffects.cs',
    name: 'WeaponEffects.cs',
    category: 'Effects & Audio',
    language: 'csharp',
    content: weaponEffectsCs,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Scripts/Audio/WeaponAudioManager.cs',
    name: 'WeaponAudioManager.cs',
    category: 'Effects & Audio',
    language: 'csharp',
    content: weaponAudioCs,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Scripts/UI/WeaponUIController.cs',
    name: 'WeaponUIController.cs',
    category: 'UI & Optimization',
    language: 'csharp',
    content: weaponUiCs,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Scripts/Optimization/WeaponPerformanceManager.cs',
    name: 'WeaponPerformanceManager.cs',
    category: 'UI & Optimization',
    language: 'csharp',
    content: weaponPerfCs,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Scripts/Optimization/ObjectPoolManager.cs',
    name: 'ObjectPoolManager.cs',
    category: 'UI & Optimization',
    language: 'csharp',
    content: objectPoolCs,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Models/generate_noor_war_weapons.py',
    name: 'generate_noor_war_weapons.py',
    category: 'Blender 3D',
    language: 'python',
    content: blenderScriptPy,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/Shaders/NoorLaserBeam.shader',
    name: 'NoorLaserBeam.shader',
    category: 'Shaders & Docs',
    language: 'shader',
    content: laserShader,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/ScriptableObjects/WeaponsConfig.json',
    name: 'WeaponsConfig.json',
    category: 'Shaders & Docs',
    language: 'json',
    content: weaponsConfigJson,
  },
  {
    path: 'Assets/NOOR_WAR/Weapons/UNITY_INTEGRATION_GUIDE.md',
    name: 'UNITY_INTEGRATION_GUIDE.md',
    category: 'Shaders & Docs',
    language: 'markdown',
    content: integrationGuideMd,
  },
];

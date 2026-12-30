# NOOR WAR AR — Unity & AR Foundation Integration Guide

## 1. Required Unity Packages (`Packages/manifest.json`)
- **Unity Version**: 2022.3 LTS or Unity 6 LTS
- **Universal RP (`com.unity.render-pipelines.universal`)**: Mobile Forward+ renderer with GPU Instancing & SRP Batcher enabled
- **AR Foundation (`com.unity.xr.arfoundation`)**: `5.1+`
- **Google ARCore XR Plugin (`com.unity.xr.arcore`)**: Android AR tracking & camera feed
- **Input System (`com.unity.inputsystem`)**: Touch / Dual-stick / Fire triggers

## 2. Project Folder Structure
```text
Assets/NOOR_WAR/Weapons/
├── Models/{M4, AK47, Sniper, KAR98, UZI}/
├── Materials/ (URP Lit PBR + Emission, 2K ASTC 6x6 / 4K showcase)
├── Prefabs/
├── Animations/ (WeaponAnimator.controller)
├── Audio/ (Spatial & OneShot laser clips)
├── VFX/ (BlueLaser, RedLaser, CyanPlasma, MuzzleFlash, ImpactSparks)
├── Shaders/NoorLaserBeam.shader
├── ScriptableObjects/WeaponsConfig.json
└── Scripts/{Core, Controllers, Inventory, Effects, Audio, UI, Optimization}/
```

## 3. Generating 3D Models via Blender
Run the included procedural generator to produce LOD0/LOD1/LOD2 FBX & GLB assets with separate magazines, bolts, optics, and `MuzzlePoint` empties:
```bash
blender --background --python Assets/NOOR_WAR/Weapons/Models/generate_noor_war_weapons.py
```

## 4. AR Foundation First-Person Camera Stacking (URP)
1. Create a **Layer 8 (`FirstPersonWeapon`)**.
2. Set your `AR Camera` (`ARCameraManager` + `ARCameraBackground`) **Culling Mask** to exclude `FirstPersonWeapon`.
3. Add a child `WeaponOverlayCamera` under `AR Camera` with:
   - **Render Type**: `Overlay` (added to `AR Camera`'s URP Camera Stack)
   - **Culling Mask**: `FirstPersonWeapon` only
   - **Near Clip Plane**: `0.02`
4. Attach `ARWeaponRigController.cs` to the camera rig and parent `WeaponHolder` to `WeaponOverlayCamera`. The weapon will always render crisply in front of the live AR camera feed.

## 5. Android Build & Optimization Checklist
- **Graphics API**: Vulkan + OpenGLES3 fallback
- **Texture Compression**: ASTC 6x6 (2K in-game, 4K armory showcase)
- **LOD Group**: LOD0 (`100% -> 40%`), LOD1 (`40% -> 15%`), LOD2 (`15% -> 4%`)
- **Object Pooling**: Attach `ObjectPoolManager.cs` and `WeaponPerformanceManager.cs` to `GameManagers` to keep frame times under `16.6ms` (60 FPS).

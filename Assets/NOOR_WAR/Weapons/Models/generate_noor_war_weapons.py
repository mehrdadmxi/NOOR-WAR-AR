"""
NOOR WAR AR — AAA Procedural 3D Weapon Generator (Blender 3.6+ / 4.x Python API)
Generates all 5 futuristic laser-tag weapon models (M4, AK47, Sniper, KAR98, UZI)
with separate Magazines, Bolts/Charging Handles, Optics, MuzzlePoints, PBR Materials,
Smart UV Projection, LOD0/LOD1/LOD2 meshes, and GLB + FBX export.

Usage:
    blender --background --python generate_noor_war_weapons.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector

OUTPUT_ROOT = os.path.dirname(os.path.abspath(__file__))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def create_pbr_material(name, base_color, metallic=0.85, roughness=0.28, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness

    if emission is not None and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = (*emission, 1.0)

    # Procedural micro-noise roughness variation for realistic metal/wood/polymer response
    tex_coord = nodes.new("ShaderNodeTexCoord")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 36.0
    noise.inputs["Detail"].default_value = 6.0
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (max(0.05, roughness - 0.08), 0, 0, 1)
    ramp.color_ramp.elements[1].color = (min(0.95, roughness + 0.08), 0, 0, 1)
    links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
    links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Roughness"])
    return mat


def add_beveled_box(name, size, location, material, parent, bevel_width=0.004, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    bev = obj.modifiers.new(name="Bevel", type="BEVEL")
    bev.width = bevel_width
    bev.segments = 2
    bpy.ops.object.modifier_apply(modifier="Bevel")
    obj.data.materials.append(material)
    obj.parent = parent
    return obj


def add_cylinder_part(name, radius, depth, location, material, parent, rot=(0, math.pi / 2, 0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=location, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(material)
    obj.parent = parent
    return obj


def setup_uvs(obj):
    if obj.type != "MESH":
        return
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")


def create_lod_variants(root_empty, lod_ratios=(1.0, 0.45, 0.18)):
    meshes = [o for o in root_empty.children_recursive if o.type == "MESH"]
    for idx, ratio in enumerate(lod_ratios):
        if idx == 0:
            for m in meshes:
                setup_uvs(m)
                m.name = f"{m.name}_LOD0"
            continue
        for m in meshes:
            dup = m.copy()
            dup.data = m.data.copy()
            dup.name = m.name.replace("_LOD0", f"_LOD{idx}")
            dup.parent = m.parent
            bpy.context.collection.objects.link(dup)
            dec = dup.modifiers.new(name=f"Decimate_LOD{idx}", type="DECIMATE")
            dec.ratio = ratio
            bpy.context.view_layer.objects.active = dup
            bpy.ops.object.modifier_apply(modifier=dec.name)


def build_common_materials():
    return {
        "gunmetal": create_pbr_material("MAT_AnodizedGunmetal", (0.11, 0.14, 0.19), metallic=0.88, roughness=0.26),
        "titanium": create_pbr_material("MAT_BrushedTitanium", (0.36, 0.42, 0.50), metallic=0.92, roughness=0.20),
        "polymer": create_pbr_material("MAT_TacticalPolymer", (0.06, 0.08, 0.12), metallic=0.10, roughness=0.58),
        "walnut": create_pbr_material("MAT_OiledWalnutWood", (0.28, 0.14, 0.07), metallic=0.02, roughness=0.46),
        "cyan_core": create_pbr_material("MAT_NoorCyanEmitter", (0.02, 0.71, 0.83), metallic=0.2, roughness=0.12, emission=(0.02, 0.85, 1.0), emission_strength=6.5),
        "blue_core": create_pbr_material("MAT_NoorBlueEmitter", (0.15, 0.45, 0.98), metallic=0.2, roughness=0.12, emission=(0.15, 0.55, 1.0), emission_strength=6.5),
        "optic_glass": create_pbr_material("MAT_OpticCrystal", (0.05, 0.25, 0.35), metallic=0.1, roughness=0.04),
    }


def build_m4(mats):
    root = bpy.data.objects.new("NOOR_M4_Laser", None)
    bpy.context.collection.objects.link(root)
    add_beveled_box("M4_UpperReceiver", (0.24, 0.048, 0.062), (0.0, 0, 0.02), mats["gunmetal"], root)
    add_beveled_box("M4_Handguard", (0.26, 0.050, 0.056), (0.26, 0, 0.024), mats["titanium"], root)
    add_cylinder_part("M4_Barrel", 0.011, 0.42, (0.34, 0, 0.024), mats["gunmetal"], root)
    add_cylinder_part("M4_EmitterShroud", 0.018, 0.07, (0.55, 0, 0.024), mats["cyan_core"], root)
    add_beveled_box("M4_Stock", (0.22, 0.036, 0.095), (-0.23, 0, 0.0), mats["polymer"], root)
    add_beveled_box("M4_Grip", (0.042, 0.032, 0.115), (-0.06, 0, -0.07), mats["polymer"], root, rot=(0, -0.35, 0))
    add_beveled_box("M4_Magazine", (0.058, 0.026, 0.165), (0.06, 0, -0.095), mats["polymer"], root, rot=(0, 0.16, 0))
    add_beveled_box("M4_Bolt", (0.08, 0.012, 0.022), (0.02, 0.024, 0.03), mats["titanium"], root)
    add_beveled_box("M4_HoloOptic", (0.075, 0.038, 0.048), (0.03, 0, 0.078), mats["gunmetal"], root)
    add_beveled_box("M4_EnergyStrip_Accent", (0.18, 0.054, 0.010), (0.25, 0, 0.025), mats["blue_core"], root)
    muzzle = bpy.data.objects.new("MuzzlePoint", None)
    muzzle.location = Vector((0.59, 0, 0.024))
    muzzle.parent = root
    bpy.context.collection.objects.link(muzzle)
    return root


def build_ak47(mats):
    root = bpy.data.objects.new("NOOR_AK47_Plasma", None)
    bpy.context.collection.objects.link(root)
    add_beveled_box("AK_Receiver", (0.26, 0.046, 0.066), (0.0, 0, 0.015), mats["gunmetal"], root)
    add_beveled_box("AK_WoodHandguard", (0.20, 0.044, 0.054), (0.23, 0, 0.016), mats["walnut"], root)
    add_cylinder_part("AK_GasTube", 0.013, 0.22, (0.23, 0, 0.046), mats["titanium"], root)
    add_cylinder_part("AK_Barrel", 0.011, 0.44, (0.36, 0, 0.022), mats["gunmetal"], root)
    add_cylinder_part("AK_PlasmaComp", 0.019, 0.065, (0.58, 0, 0.022), mats["blue_core"], root)
    add_beveled_box("AK_WoodStock", (0.24, 0.038, 0.095), (-0.25, 0, -0.015), mats["walnut"], root, rot=(0, 0.10, 0))
    add_beveled_box("AK_Grip", (0.040, 0.030, 0.11), (-0.07, 0, -0.07), mats["polymer"], root, rot=(0, -0.38, 0))
    # Curved segmented AK magazine
    add_beveled_box("AK_Magazine_Upper", (0.062, 0.026, 0.10), (0.075, 0, -0.065), mats["titanium"], root, rot=(0, 0.25, 0))
    add_beveled_box("AK_Magazine_Lower", (0.060, 0.025, 0.10), (0.105, 0, -0.145), mats["polymer"], root, rot=(0, 0.48, 0))
    add_beveled_box("AK_Bolt", (0.075, 0.014, 0.018), (0.04, 0.026, 0.026), mats["titanium"], root)
    add_beveled_box("AK_EnergyCell_Accent", (0.14, 0.048, 0.012), (0.01, 0, 0.022), mats["cyan_core"], root)
    muzzle = bpy.data.objects.new("MuzzlePoint", None)
    muzzle.location = Vector((0.62, 0, 0.022))
    muzzle.parent = root
    bpy.context.collection.objects.link(muzzle)
    return root


def build_sniper(mats):
    root = bpy.data.objects.new("NOOR_Sniper_Horizon", None)
    bpy.context.collection.objects.link(root)
    add_beveled_box("Sniper_Chassis", (0.34, 0.050, 0.072), (0.0, 0, 0.01), mats["gunmetal"], root)
    add_beveled_box("Sniper_Forend", (0.32, 0.046, 0.052), (0.33, 0, 0.015), mats["titanium"], root)
    add_cylinder_part("Sniper_HeavyBarrel", 0.014, 0.68, (0.52, 0, 0.026), mats["titanium"], root)
    add_beveled_box("Sniper_MuzzleBrake", (0.09, 0.036, 0.034), (0.87, 0, 0.026), mats["gunmetal"], root)
    add_cylinder_part("Sniper_ScopeBody", 0.024, 0.28, (0.04, 0, 0.088), mats["gunmetal"], root)
    add_cylinder_part("Sniper_ScopeLens", 0.026, 0.02, (0.18, 0, 0.088), mats["optic_glass"], root)
    add_beveled_box("Sniper_PrecisionStock", (0.28, 0.038, 0.105), (-0.30, 0, -0.005), mats["polymer"], root)
    add_beveled_box("Sniper_Magazine", (0.068, 0.026, 0.085), (0.09, 0, -0.055), mats["titanium"], root)
    add_beveled_box("Sniper_Bolt", (0.09, 0.014, 0.016), (-0.03, 0.028, 0.028), mats["titanium"], root)
    add_beveled_box("Sniper_RailCore_Accent", (0.28, 0.052, 0.012), (0.33, 0, 0.018), mats["cyan_core"], root)
    muzzle = bpy.data.objects.new("MuzzlePoint", None)
    muzzle.location = Vector((0.92, 0, 0.026))
    muzzle.parent = root
    bpy.context.collection.objects.link(muzzle)
    return root


def build_kar98(mats):
    root = bpy.data.objects.new("NOOR_KAR98_Photon", None)
    bpy.context.collection.objects.link(root)
    add_beveled_box("KAR_WalnutBody", (0.62, 0.044, 0.064), (0.10, 0, 0.0), mats["walnut"], root)
    add_beveled_box("KAR_ButtStock", (0.30, 0.040, 0.105), (-0.30, 0, -0.028), mats["walnut"], root, rot=(0, 0.14, 0))
    add_cylinder_part("KAR_SteelReceiver", 0.018, 0.22, (0.02, 0, 0.032), mats["titanium"], root)
    add_cylinder_part("KAR_LongBarrel", 0.011, 0.56, (0.42, 0, 0.032), mats["gunmetal"], root)
    add_cylinder_part("KAR_PhotonCoil_Accent", 0.017, 0.11, (0.58, 0, 0.032), mats["blue_core"], root)
    add_cylinder_part("KAR_VintageScope", 0.018, 0.22, (0.03, 0, 0.075), mats["titanium"], root)
    add_beveled_box("KAR_Bolt", (0.08, 0.014, 0.016), (-0.02, 0.024, 0.034), mats["titanium"], root)
    add_beveled_box("KAR_InternalCell_Magazine", (0.058, 0.024, 0.055), (0.05, 0, -0.035), mats["gunmetal"], root)
    muzzle = bpy.data.objects.new("MuzzlePoint", None)
    muzzle.location = Vector((0.71, 0, 0.032))
    muzzle.parent = root
    bpy.context.collection.objects.link(muzzle)
    return root


def build_uzi(mats):
    root = bpy.data.objects.new("NOOR_UZI_NeonPulse", None)
    bpy.context.collection.objects.link(root)
    add_beveled_box("UZI_StampedReceiver", (0.24, 0.046, 0.068), (0.02, 0, 0.02), mats["gunmetal"], root)
    add_beveled_box("UZI_Shroud", (0.10, 0.042, 0.054), (0.17, 0, 0.02), mats["titanium"], root)
    add_cylinder_part("UZI_Barrel", 0.013, 0.14, (0.24, 0, 0.024), mats["gunmetal"], root)
    add_cylinder_part("UZI_PlasmaNozzle_Accent", 0.017, 0.045, (0.31, 0, 0.024), mats["cyan_core"], root)
    add_beveled_box("UZI_GripHousing", (0.048, 0.034, 0.12), (0.0, 0, -0.065), mats["polymer"], root)
    add_beveled_box("UZI_GripMagazine", (0.036, 0.024, 0.18), (0.0, 0, -0.135), mats["titanium"], root)
    add_beveled_box("UZI_FoldingStock", (0.18, 0.026, 0.018), (-0.15, 0, 0.025), mats["titanium"], root)
    add_beveled_box("UZI_Bolt", (0.05, 0.014, 0.018), (0.03, 0, 0.058), mats["cyan_core"], root)
    muzzle = bpy.data.objects.new("MuzzlePoint", None)
    muzzle.location = Vector((0.34, 0, 0.024))
    muzzle.parent = root
    bpy.context.collection.objects.link(muzzle)
    return root


def export_weapon(folder_name, build_fn, mats):
    clear_scene()
    mats = build_common_materials()
    root = build_fn(mats)
    create_lod_variants(root)

    target_dir = os.path.join(OUTPUT_ROOT, folder_name)
    os.makedirs(target_dir, exist_ok=True)
    glb_path = os.path.join(target_dir, f"NOOR_{folder_name}.glb")
    fbx_path = os.path.join(target_dir, f"NOOR_{folder_name}.fbx")

    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for child in root.children_recursive:
        child.select_set(True)

    bpy.ops.export_scene.gltf(filepath=glb_path, use_selection=True, export_format="GLB")
    bpy.ops.export_scene.fbx(filepath=fbx_path, use_selection=True, apply_scale_options="FBX_SCALE_ALL")
    print(f"[NOOR WAR AR] Exported {folder_name} -> {glb_path} & {fbx_path}")


def main():
    builders = [
        ("M4", build_m4),
        ("AK47", build_ak47),
        ("Sniper", build_sniper),
        ("KAR98", build_kar98),
        ("UZI", build_uzi),
    ]
    for folder, fn in builders:
        export_weapon(folder, fn, None)


if __name__ == "__main__":
    main()

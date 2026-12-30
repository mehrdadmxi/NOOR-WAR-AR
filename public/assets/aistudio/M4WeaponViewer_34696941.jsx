import { useEffect, useRef } from "react";
import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/**
 * Browser-based M4 FBX preview for a Vite/React project.
 * Put M4.fbx and its textures in public/models/m4/.
 *
 * Props:
 *   mode="preview" -> orbitable showcase preview
 *   mode="firstPerson" -> attach model to the camera for an FPS/AR view
 */
export default function M4WeaponViewer({ mode = "preview", className = "" }) {
  const hostRef = useRef(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    scene.background = mode === "preview" ? new THREE.Color("#101827") : null;

    const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 1000);
    camera.position.set(2.2, 1.4, 3.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: mode === "firstPerson",
      powerPreference: "high-performance"
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xc9e7ff, 0x263044, 2.0));
    const key = new THREE.DirectionalLight(0xffffff, 3.0);
    key.position.set(3, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x35bfff, 1.4);
    rim.position.set(-4, 2, -3);
    scene.add(rim);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enabled = mode === "preview";

    const textureLoader = new THREE.TextureLoader();
    const texRoot = "/models/m4/textures/";

    const loadTexture = (file, color = false) => {
      const t = textureLoader.load(texRoot + file);
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false;
      return t;
    };

    const maps = {
      m4Color: loadTexture("M4_D.png", true),
      m4Normal: loadTexture("M4_N.png"),
      gloveColor: loadTexture("Glove_D.png", true),
      gloveNormal: loadTexture("Glove_N.png"),
      handColor: loadTexture("Hand_D.jpg", true),
      handNormal: loadTexture("Hand_N.png"),
      bulletColor: loadTexture("Bullet5.56x45mm_D.png", true),
      bulletNormal: loadTexture("Bullet5.56x45mm_N.png")
    };

    let weapon = null;
    let animationId = 0;

    new FBXLoader().load(
      "/models/m4/M4.fbx",
      (object) => {
        weapon = object;
        weapon.name = "NOOR_WAR_M4";
        weapon.traverse((child) => {
          if (!child.isMesh) return;
          child.castShadow = true;
          child.receiveShadow = true;
          const materialList = Array.isArray(child.material)
            ? child.material
            : [child.material];

          materialList.forEach((mat) => {
            if (!mat) return;
            const keyName = `${child.name} ${mat.name}`.toLowerCase();
            const updated = mat.clone();

            if (keyName.includes("glove")) {
              updated.map = maps.gloveColor;
              updated.normalMap = maps.gloveNormal;
            } else if (keyName.includes("hand")) {
              updated.map = maps.handColor;
              updated.normalMap = maps.handNormal;
            } else if (keyName.includes("bullet") || keyName.includes("ammo")) {
              updated.map = maps.bulletColor;
              updated.normalMap = maps.bulletNormal;
            } else {
              updated.map = maps.m4Color;
              updated.normalMap = maps.m4Normal;
            }

            updated.roughness = 0.62;
            updated.metalness = 0.55;
            updated.needsUpdate = true;
            if (Array.isArray(child.material)) {
              child.material = child.material.map((m) => m === mat ? updated : m);
            } else {
              child.material = updated;
            }
          });
        });

        const box = new THREE.Box3().setFromObject(weapon);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        weapon.scale.multiplyScalar(2.2 / maxDim);
        weapon.position.sub(center.multiplyScalar(weapon.scale.x));

        if (mode === "firstPerson") {
          // Initial camera-relative placement. Adjust position/rotation to match
          // the coordinate orientation of the supplied FBX model.
          weapon.position.set(0.28, -0.25, -0.65);
          weapon.rotation.set(0, Math.PI, 0);
          weapon.scale.setScalar(0.22);
          camera.add(weapon);
          scene.add(camera);
        } else {
          scene.add(weapon);
          controls.target.set(0, 0, 0);
          camera.position.set(2.2, 1.4, 3.2);
          controls.update();
        }
      },
      undefined,
      (error) => console.error("M4 FBX load failed:", error)
    );

    const resize = () => {
      const w = Math.max(host.clientWidth, 1);
      const h = Math.max(host.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    const animate = () => {
      animationId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animationId);
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
      scene.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m?.dispose());
        }
      });
      Object.values(maps).forEach((t) => t?.dispose());
    };
  }, [mode]);

  return (
    <div
      ref={hostRef}
      className={className}
      style={{ width: "100%", height: "420px", overflow: "hidden", borderRadius: "16px" }}
      aria-label="NOOR WAR M4 3D weapon viewer"
    />
  );
}

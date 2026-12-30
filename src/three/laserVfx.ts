import * as THREE from 'three';
import { LaserColorMode } from '../weapons/types';
import { getLaserHexColor } from '../weapons/weaponLogic';

interface ActiveBeam {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface ActiveParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  isSmoke?: boolean;
}

export class LaserVfxPool {
  private scene: THREE.Scene;
  private beamGeo: THREE.CylinderGeometry;
  private sparkGeo: THREE.OctahedronGeometry;
  private bloodGeo: THREE.SphereGeometry;
  private smokeGeo: THREE.IcosahedronGeometry;
  private flashGeo: THREE.SphereGeometry;
  private flashConeGeo: THREE.ConeGeometry;
  private flashPlaneGeo: THREE.PlaneGeometry;
  private activeBeams: ActiveBeam[] = [];
  private activeParticles: ActiveParticle[] = [];
  private muzzleFlashGroup: THREE.Group;
  private flashCoreMat: THREE.MeshBasicMaterial;
  private flashFlameMat: THREE.MeshBasicMaterial;
  private flashTintMat: THREE.MeshBasicMaterial;
  private flashAnchor: THREE.Object3D | null = null;
  private flashDir = new THREE.Vector3(0, 0, -1);
  private muzzleFlashTimer = 0;
  private muzzleFlashMax = 0.14;
  private flashJustSpawned = false;
  private tmpAnchorPos = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();
  private tmpMid = new THREE.Vector3();
  private upVec = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.beamGeo = new THREE.CylinderGeometry(0.011, 0.011, 1, 8, 1, true);
    this.sparkGeo = new THREE.OctahedronGeometry(0.025, 0);
    this.bloodGeo = new THREE.SphereGeometry(0.042, 6, 6);
    this.smokeGeo = new THREE.IcosahedronGeometry(0.16, 1);
    this.flashGeo = new THREE.SphereGeometry(0.036, 10, 10);
    this.flashConeGeo = new THREE.ConeGeometry(0.055, 0.22, 8, 1, true);
    this.flashConeGeo.translate(0, 0.11, 0);
    this.flashPlaneGeo = new THREE.PlaneGeometry(0.16, 0.22);
    this.flashPlaneGeo.translate(0, 0.09, 0);

    this.flashCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.flashFlameMat = new THREE.MeshBasicMaterial({
      color: 0xff8a1f,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.flashTintMat = new THREE.MeshBasicMaterial({
      color: 0xff5a00,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.muzzleFlashGroup = new THREE.Group();
    const core = new THREE.Mesh(this.flashGeo, this.flashCoreMat);
    const cone = new THREE.Mesh(this.flashConeGeo, this.flashTintMat);
    const flameA = new THREE.Mesh(this.flashPlaneGeo, this.flashFlameMat);
    const flameB = new THREE.Mesh(this.flashPlaneGeo, this.flashFlameMat);
    flameB.rotation.y = Math.PI / 2;
    const flameC = new THREE.Mesh(this.flashPlaneGeo, this.flashFlameMat);
    flameC.rotation.y = Math.PI / 4;
    const sideRing = new THREE.Mesh(this.flashPlaneGeo, this.flashTintMat);
    sideRing.scale.set(1.25, 0.52, 1);
    sideRing.rotation.x = Math.PI / 2;
    sideRing.position.y = 0.02;

    this.muzzleFlashGroup.add(core, cone, flameA, flameB, flameC, sideRing);
    this.muzzleFlashGroup.visible = false;
    this.scene.add(this.muzzleFlashGroup);
  }

  public spawnBeam(
    start: THREE.Vector3,
    end: THREE.Vector3,
    mode: LaserColorMode,
    thickness = 1.0,
    anchor?: THREE.Object3D | null,
  ) {
    const hex = getLaserHexColor(mode);
    const dist = start.distanceTo(end);
    this.tmpMid.addVectors(start, end).multiplyScalar(0.5);
    this.tmpDir.subVectors(end, start).normalize();

    // Outer plasma halo
    const outerMat = new THREE.MeshBasicMaterial({
      color: hex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerMesh = new THREE.Mesh(this.beamGeo, outerMat);
    outerMesh.position.copy(this.tmpMid);
    outerMesh.quaternion.setFromUnitVectors(this.upVec, this.tmpDir);
    outerMesh.scale.set(thickness * 1.45, Math.max(0.05, dist), thickness * 1.45);
    this.scene.add(outerMesh);
    this.activeBeams.push({ mesh: outerMesh, life: 0.18, maxLife: 0.18 });

    // Bright white-hot inner core
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreMesh = new THREE.Mesh(this.beamGeo, coreMat);
    coreMesh.position.copy(this.tmpMid);
    coreMesh.quaternion.setFromUnitVectors(this.upVec, this.tmpDir);
    coreMesh.scale.set(thickness * 0.45, Math.max(0.05, dist), thickness * 0.45);
    this.scene.add(coreMesh);
    this.activeBeams.push({ mesh: coreMesh, life: 0.14, maxLife: 0.14 });

    // Trigger fiery muzzle flash locked straight onto barrel tip along firing direction
    this.flashAnchor = anchor ?? null;
    this.flashDir.copy(this.tmpDir);
    this.flashCoreMat.opacity = 1;
    this.flashFlameMat.opacity = 0.95;
    this.flashTintMat.opacity = 0.78;
    this.muzzleFlashGroup.position.copy(start);
    this.muzzleFlashGroup.quaternion.setFromUnitVectors(this.upVec, this.flashDir);
    this.muzzleFlashGroup.rotateY(Math.random() * Math.PI * 2);
    const s = (0.85 + Math.random() * 0.45) * Math.max(0.75, thickness * 0.9);
    this.muzzleFlashGroup.scale.set(s, s * 1.15, s);
    this.muzzleFlashGroup.visible = true;
    this.muzzleFlashTimer = this.muzzleFlashMax;
    this.flashJustSpawned = true;
  }

  public spawnImpactSparks(point: THREE.Vector3, mode: LaserColorMode, count = 10) {
    const hex = getLaserHexColor(mode);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(point);
      this.scene.add(mesh);

      const velocity = new THREE.Vector3(
        (Math.random() - 0.5) * 4.5,
        Math.random() * 3.2 + 0.6,
        (Math.random() - 0.5) * 4.5,
      );
      this.activeParticles.push({ mesh, velocity, life: 0.35, maxLife: 0.35 });
    }
  }

  public spawnBloodSplash(point: THREE.Vector3, count = 12) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0x7f1d1d : 0xb91c1c,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.bloodGeo, mat);
      mesh.position.copy(point);
      const s = 0.65 + Math.random() * 0.95;
      mesh.scale.setScalar(s);
      this.scene.add(mesh);

      const velocity = new THREE.Vector3(
        (Math.random() - 0.5) * 4.2,
        Math.random() * 2.8 + 0.4,
        (Math.random() - 0.5) * 4.2,
      );
      this.activeParticles.push({ mesh, velocity, life: 0.48, maxLife: 0.48 });
    }
  }

  public spawnSmokeBurst(point: THREE.Vector3, count = 8) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x334155 : 0x1e293b,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.smokeGeo, mat);
      mesh.position.copy(point).add(
        new THREE.Vector3((Math.random() - 0.5) * 0.45, Math.random() * 0.35, (Math.random() - 0.5) * 0.45),
      );
      this.scene.add(mesh);

      const velocity = new THREE.Vector3(
        (Math.random() - 0.5) * 0.9,
        0.9 + Math.random() * 1.1,
        (Math.random() - 0.5) * 0.9,
      );
      this.activeParticles.push({ mesh, velocity, life: 0.95, maxLife: 0.95, isSmoke: true });
    }
  }

  public update(dt: number) {
    if (this.muzzleFlashTimer > 0) {
      if (this.flashJustSpawned) {
        this.flashJustSpawned = false;
        if (this.flashAnchor) {
          this.flashAnchor.getWorldPosition(this.tmpAnchorPos);
          this.muzzleFlashGroup.position.copy(this.tmpAnchorPos);
        }
      } else {
        this.muzzleFlashTimer -= dt;
        if (this.muzzleFlashTimer <= 0) {
          this.muzzleFlashGroup.visible = false;
          this.flashAnchor = null;
        } else {
          const t = this.muzzleFlashTimer / this.muzzleFlashMax;
          if (this.flashAnchor) {
            this.flashAnchor.getWorldPosition(this.tmpAnchorPos);
            this.muzzleFlashGroup.position.copy(this.tmpAnchorPos);
          }
          this.flashCoreMat.opacity = t;
          this.flashFlameMat.opacity = t * 0.92;
          this.flashTintMat.opacity = t * 0.72;
        }
      }
    }

    for (let i = this.activeBeams.length - 1; i >= 0; i--) {
      const b = this.activeBeams[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        this.activeBeams.splice(i, 1);
      } else {
        const t = b.life / b.maxLife;
        (b.mesh.material as THREE.MeshBasicMaterial).opacity = t;
        b.mesh.scale.x = t * 1.1;
        b.mesh.scale.z = t * 1.1;
      }
    }

    for (let i = this.activeParticles.length - 1; i >= 0; i--) {
      const p = this.activeParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.activeParticles.splice(i, 1);
      } else {
        if (p.isSmoke) {
          p.velocity.multiplyScalar(Math.max(0, 1 - dt * 1.2));
          p.mesh.position.addScaledVector(p.velocity, dt);
          const t = p.life / p.maxLife;
          (p.mesh.material as THREE.MeshBasicMaterial).opacity = t * 0.52;
          p.mesh.scale.setScalar(1.0 + (1 - t) * 2.2);
        } else {
          p.velocity.y -= 9.5 * dt;
          p.mesh.position.addScaledVector(p.velocity, dt);
          const t = p.life / p.maxLife;
          (p.mesh.material as THREE.MeshBasicMaterial).opacity = t;
          p.mesh.scale.setScalar(t);
        }
      }
    }
  }

  public dispose() {
    this.beamGeo.dispose();
    this.sparkGeo.dispose();
    this.bloodGeo.dispose();
    this.smokeGeo.dispose();
    this.flashGeo.dispose();
    this.flashConeGeo.dispose();
    this.flashPlaneGeo.dispose();
    this.flashCoreMat.dispose();
    this.flashFlameMat.dispose();
    this.flashTintMat.dispose();
    this.scene.remove(this.muzzleFlashGroup);
    this.activeBeams.forEach((b) => {
      this.scene.remove(b.mesh);
      (b.mesh.material as THREE.Material).dispose();
    });
    this.activeParticles.forEach((p) => {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    });
    this.activeBeams = [];
    this.activeParticles = [];
  }
}

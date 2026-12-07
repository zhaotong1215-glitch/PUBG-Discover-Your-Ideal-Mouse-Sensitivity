import * as THREE from 'three';
import type { AimZone, Perspective, ScopeId } from '../types';
import { getEffectiveHfovDeg, hfovToVfovDeg } from '../algo/sensitivity';

export interface TargetEntity {
  id: string;
  group: THREE.Group;
  headMesh: THREE.Mesh;
  bodyMesh: THREE.Mesh;
  aimZone: AimZone;
  basePos: THREE.Vector3;
  distanceM: number;
  hp: number;
  maxHp: number;
  strafeSpeed: number;
  strafeAmp: number;
  strafePhase: number;
  hitFlashTimer: number;
}

export interface RayHitResult {
  hit: boolean;
  isHead: boolean;
  target?: TargetEntity;
  hitPoint?: THREE.Vector3;
}

export class TrainingScene {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public yawRad = 0;
  public pitchRad = 0;

  private targets: TargetEntity[] = [];
  private tracers: Array<{ line: THREE.Line; life: number }> = [];
  private container: HTMLElement;
  private resizeObserver: ResizeObserver;
  private currentScope: ScopeId = 'general';
  private perspective: Perspective = 'FPP';
  private fppFov = 90;

  constructor(container: HTMLElement) {
    this.container = container;
    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 240);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#1a2230');
    this.scene.fog = new THREE.Fog('#1a2230', 120, 480);

    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 600);
    this.camera.position.set(0, 1.65, 0);
    this.camera.rotation.order = 'YXZ';

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    this.buildEnvironment();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  private buildEnvironment(): void {
    const hemi = new THREE.HemisphereLight('#d8e6ff', '#2a303a', 1.15);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight('#fff5e0', 1.2);
    dir.position.set(40, 80, 30);
    this.scene.add(dir);

    const floorGeo = new THREE.PlaneGeometry(800, 800);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#252b36',
      roughness: 0.92,
      metalness: 0.05,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    const gridNear = new THREE.GridHelper(200, 40, '#475569', '#303949');
    gridNear.position.y = 0.01;
    this.scene.add(gridNear);

    const gridFar = new THREE.GridHelper(600, 30, '#3b475c', '#262f3d');
    gridFar.position.y = 0.005;
    this.scene.add(gridFar);

    const distances = [25, 50, 100, 200, 300];
    const markerMat = new THREE.MeshBasicMaterial({ color: '#f2a900', transparent: true, opacity: 0.35 });
    for (const d of distances) {
      const ringGeo = new THREE.RingGeometry(d - 0.12, d + 0.12, 96);
      const ring = new THREE.Mesh(ringGeo, markerMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      this.scene.add(ring);
    }

    const pillarMat = new THREE.MeshStandardMaterial({ color: '#333d4d', roughness: 0.85 });
    const pillarGeo = new THREE.BoxGeometry(2.4, 5, 2.4);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const r = 75;
      const mesh = new THREE.Mesh(pillarGeo, pillarMat);
      mesh.position.set(Math.sin(angle) * r, 2.5, -Math.cos(angle) * r);
      this.scene.add(mesh);
    }
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public setScope(scopeId: ScopeId, perspective: Perspective, fppFov: number): void {
    this.currentScope = scopeId;
    this.perspective = perspective;
    this.fppFov = fppFov;
    this.updateCameraFov();
  }

  private updateCameraFov(): void {
    const aspect = this.camera.aspect || 16 / 9;
    const hfov = getEffectiveHfovDeg(this.currentScope, this.perspective, this.fppFov);
    this.camera.fov = hfovToVfovDeg(hfov, aspect);
    this.camera.updateProjectionMatrix();
  }

  public setAngles(yawRad: number, pitchRad: number): void {
    this.yawRad = yawRad;
    this.pitchRad = Math.max(-1.35, Math.min(1.35, pitchRad));
    this.camera.rotation.y = this.yawRad;
    this.camera.rotation.x = this.pitchRad;
  }

  public applyDeltaDegrees(deltaYawDeg: number, deltaPitchDeg: number): void {
    const toRad = Math.PI / 180;
    this.setAngles(this.yawRad + deltaYawDeg * toRad, this.pitchRad + deltaPitchDeg * toRad);
  }

  public clearTargets(): void {
    for (const t of this.targets) {
      this.scene.remove(t.group);
    }
    this.targets = [];
  }

  public spawnTarget(options: {
    id: string;
    distanceM: number;
    yawOffsetDeg: number;
    hp?: number;
    strafeSpeed?: number;
    strafeAmp?: number;
    aimZone?: AimZone;
  }): TargetEntity {
    const aimZone: AimZone = options.aimZone ?? 'chest';
    const toRad = Math.PI / 180;
    const worldYaw = this.yawRad + options.yawOffsetDeg * toRad;
    const x = -Math.sin(worldYaw) * options.distanceM;
    const z = -Math.cos(worldYaw) * options.distanceM;

    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.lookAt(0, 0, 0);

    // Single-zone highlight: head-only yellow OR chest-only red bullseye
    const bodyMat =
      aimZone === 'head'
        ? new THREE.MeshStandardMaterial({
            color: '#334155',
            emissive: '#000000',
            emissiveIntensity: 0,
            roughness: 0.75,
          })
        : new THREE.MeshStandardMaterial({
            color: '#cbd5e1',
            emissive: '#ef4444',
            emissiveIntensity: 0.1,
            roughness: 0.5,
          });

    const headMat =
      aimZone === 'head'
        ? new THREE.MeshStandardMaterial({
            color: '#facc15',
            emissive: '#f59e0b',
            emissiveIntensity: 0.55,
            roughness: 0.3,
          })
        : new THREE.MeshStandardMaterial({
            color: '#475569',
            emissive: '#000000',
            emissiveIntensity: 0,
            roughness: 0.8,
          });

    const legMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 });

    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.72, 0.24), bodyMat);
    bodyMesh.position.y = 1.18;
    group.add(bodyMesh);

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 16), headMat);
    headMesh.position.y = 1.67;
    group.add(headMesh);

    const standMesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.82, 0.2), legMat);
    standMesh.position.y = 0.41;
    group.add(standMesh);

    if (aimZone === 'chest') {
      const outerRing = new THREE.Mesh(
        new THREE.CircleGeometry(0.17, 24),
        new THREE.MeshBasicMaterial({ color: '#f8fafc' })
      );
      outerRing.position.set(0, 1.24, 0.124);
      group.add(outerRing);

      const bullseye = new THREE.Mesh(
        new THREE.CircleGeometry(0.13, 24),
        new THREE.MeshBasicMaterial({ color: '#ef4444' })
      );
      bullseye.position.set(0, 1.24, 0.127);
      group.add(bullseye);
    }

    this.scene.add(group);

    const entity: TargetEntity = {
      id: options.id,
      group,
      headMesh,
      bodyMesh,
      aimZone,
      basePos: new THREE.Vector3(x, 0, z),
      distanceM: options.distanceM,
      hp: options.hp ?? 1,
      maxHp: options.hp ?? 1,
      strafeSpeed: options.strafeSpeed ?? 0,
      strafeAmp: options.strafeAmp ?? 0,
      strafePhase: Math.random() * Math.PI * 2,
      hitFlashTimer: 0,
    };

    this.targets.push(entity);
    return entity;
  }

  public removeTarget(id: string): void {
    const idx = this.targets.findIndex((t) => t.id === id);
    if (idx >= 0) {
      this.scene.remove(this.targets[idx].group);
      this.targets.splice(idx, 1);
    }
  }

  public getTargets(): TargetEntity[] {
    return this.targets;
  }

  /**
   * Computes signed angular offset (degrees) from current crosshair to the target's active aim zone center.
   * horizDeg > 0 means crosshair is to the RIGHT of target; vertDeg > 0 means crosshair is ABOVE target.
   */
  public getCrosshairErrorToTarget(
    target: TargetEntity,
    aimZone?: AimZone
  ): {
    horizDeg: number;
    vertDeg: number;
    totalDeg: number;
  } {
    const zone = aimZone ?? target.aimZone;
    const anchorY = zone === 'head' ? 1.67 : 1.24;
    const targetAnchor = new THREE.Vector3(0, anchorY, 0).applyMatrix4(target.group.matrixWorld);
    const toTarget = targetAnchor.clone().sub(this.camera.position).normalize();

    const forward = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    const right = new THREE.Vector3(1, 0, 0).applyEuler(this.camera.rotation).normalize();
    const up = new THREE.Vector3(0, 1, 0).applyEuler(this.camera.rotation).normalize();

    const toDeg = 180 / Math.PI;
    const horizDeg = -Math.asin(Math.max(-1, Math.min(1, toTarget.dot(right)))) * toDeg;
    const vertDeg = -Math.asin(Math.max(-1, Math.min(1, toTarget.dot(up)))) * toDeg;
    const totalDeg = Math.acos(Math.max(-1, Math.min(1, forward.dot(toTarget)))) * toDeg;

    return { horizDeg, vertDeg, totalDeg };
  }

  public raycastCenter(): RayHitResult {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);

    const meshes: THREE.Object3D[] = [];
    for (const t of this.targets) {
      meshes.push(t.headMesh, t.bodyMesh);
    }

    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) {
      return { hit: false, isHead: false };
    }

    const first = hits[0];
    const target = this.targets.find((t) => t.headMesh === first.object || t.bodyMesh === first.object);
    if (!target) {
      return { hit: false, isHead: false };
    }

    target.hitFlashTimer = 0.12;
    return {
      hit: true,
      isHead: first.object === target.headMesh,
      target,
      hitPoint: first.point,
    };
  }

  public spawnTracer(endPoint?: THREE.Vector3): void {
    const start = this.camera.position
      .clone()
      .add(new THREE.Vector3(0.08, -0.1, -0.4).applyEuler(this.camera.rotation));
    const end =
      endPoint ??
      this.camera.position
        .clone()
        .add(new THREE.Vector3(0, 0, -180).applyEuler(this.camera.rotation));

    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.7 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.06 });
  }

  public update(dtSec: number, elapsedSec: number): void {
    for (const t of this.targets) {
      if (t.strafeSpeed > 0 && t.strafeAmp > 0) {
        const right = new THREE.Vector3(-t.basePos.z, 0, t.basePos.x).normalize();
        const offset = Math.sin(elapsedSec * t.strafeSpeed + t.strafePhase) * t.strafeAmp;
        t.group.position.copy(t.basePos).addScaledVector(right, offset);
        t.group.lookAt(0, 0, 0);
      }

      if (t.hitFlashTimer > 0) {
        t.hitFlashTimer = Math.max(0, t.hitFlashTimer - dtSec);
        if (t.aimZone === 'head') {
          const headMat = t.headMesh.material as THREE.MeshStandardMaterial;
          headMat.emissiveIntensity = t.hitFlashTimer > 0 ? 1.15 : 0.55;
        } else {
          const bodyMat = t.bodyMesh.material as THREE.MeshStandardMaterial;
          bodyMat.emissiveIntensity = t.hitFlashTimer > 0 ? 0.75 : 0.1;
        }
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life -= dtSec;
      if (this.tracers[i].life <= 0) {
        this.scene.remove(this.tracers[i].line);
        this.tracers[i].line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  private handleResize(): void {
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = w / h;
    this.updateCameraFov();
    this.renderer.setSize(w, h);
  }

  public dispose(): void {
    this.resizeObserver.disconnect();
    this.clearTargets();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

import * as THREE from 'three';
import { ObjectPool } from '../pools/ObjectPool';

interface ShrapnelParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  rotSpeed: number;
  age: number;
  lifetime: number;
  baseScale: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  lifetime: number;
  startRadius: number;
  endRadius: number;
}

export class ExplosionPool {
  public readonly root = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly shrapnelPool: ObjectPool<ShrapnelParticle>;
  private readonly shockwavePool: ObjectPool<ShockwaveRing>;
  private rngState = 2463534242;

  constructor(scene: THREE.Scene) {
    const shardGeo = new THREE.TetrahedronGeometry(0.32, 0);
    const ringGeo = new THREE.RingGeometry(0.72, 1.0, 18);
    ringGeo.rotateX(-Math.PI / 2);
    this.geometries.push(shardGeo, ringGeo);

    this.shrapnelPool = new ObjectPool<ShrapnelParticle>({
      capacity: 140,
      reclaimOldestWhenFull: true,
      factory: () => {
        const mat = new THREE.MeshBasicMaterial({
          color: '#FF318C',
          transparent: true,
          opacity: 1,
        });
        this.materials.push(mat);
        const mesh = new THREE.Mesh(shardGeo, mat);
        mesh.visible = false;
        this.root.add(mesh);
        return {
          mesh,
          mat,
          vx: 0,
          vy: 0,
          vz: 0,
          rotSpeed: 6,
          age: 0,
          lifetime: 0.45,
          baseScale: 1,
        };
      },
      onAcquire: (p) => {
        p.age = 0;
        p.mesh.visible = true;
      },
      onRelease: (p) => {
        p.mesh.visible = false;
        p.mesh.position.set(0, -200, 0);
      },
    });

    this.shockwavePool = new ObjectPool<ShockwaveRing>({
      capacity: 32,
      reclaimOldestWhenFull: true,
      factory: () => {
        const mat = new THREE.MeshBasicMaterial({
          color: '#00AEEF',
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        this.materials.push(mat);
        const mesh = new THREE.Mesh(ringGeo, mat);
        mesh.visible = false;
        this.root.add(mesh);
        return {
          mesh,
          mat,
          age: 0,
          lifetime: 0.38,
          startRadius: 0.5,
          endRadius: 3.5,
        };
      },
      onAcquire: (r) => {
        r.age = 0;
        r.mesh.visible = true;
      },
      onRelease: (r) => {
        r.mesh.visible = false;
        r.mesh.position.set(0, -200, 0);
      },
    });

    scene.add(this.root);
  }

  private nextRand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 0xffffffff;
  }

  public spawnBurst(params: {
    x: number;
    y?: number;
    z: number;
    colorHex: number;
    count?: number;
    speed?: number;
    scale?: number;
    ringEndRadius?: number;
  }): void {
    const y = params.y ?? 0.2;
    const count = params.count ?? 10;
    const speed = params.speed ?? 13;
    const scale = params.scale ?? 1;

    for (let i = 0; i < count; i += 1) {
      const shard = this.shrapnelPool.acquire();
      if (!shard) break;
      const angle = (i / count) * Math.PI * 2 + (this.nextRand() - 0.5) * 0.5;
      const spd = speed * (0.55 + this.nextRand() * 0.75);
      shard.vx = Math.cos(angle) * spd;
      shard.vz = Math.sin(angle) * spd;
      shard.vy = 2.2 + this.nextRand() * 6.5;
      shard.rotSpeed = 5 + this.nextRand() * 10;
      shard.lifetime = 0.34 + this.nextRand() * 0.24;
      shard.baseScale = scale * (0.7 + this.nextRand() * 0.7);
      shard.mat.color.setHex(params.colorHex);
      shard.mat.opacity = 1;
      shard.mesh.position.set(params.x, y, params.z);
      shard.mesh.scale.setScalar(shard.baseScale);
    }

    if ((params.ringEndRadius ?? 2.8) > 0) {
      const ring = this.shockwavePool.acquire();
      if (ring) {
        ring.startRadius = 0.45 * scale;
        ring.endRadius = params.ringEndRadius ?? 2.8;
        ring.lifetime = 0.34;
        ring.mat.color.setHex(params.colorHex);
        ring.mat.opacity = 0.92;
        ring.mesh.position.set(params.x, y + 0.05, params.z);
        ring.mesh.scale.setScalar(ring.startRadius);
      }
    }
  }

  public update(dt: number): void {
    const shards = this.shrapnelPool.active;
    for (let i = shards.length - 1; i >= 0; i -= 1) {
      const s = shards[i]!;
      s.age += dt;
      if (s.age >= s.lifetime) {
        this.shrapnelPool.release(s);
        continue;
      }
      const t = s.age / s.lifetime;
      s.vy -= 14 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.rotSpeed * dt;
      s.mesh.rotation.y += s.rotSpeed * 0.8 * dt;
      s.mesh.scale.setScalar(s.baseScale * (1 - t * 0.75));
      s.mat.opacity = 1 - t;
    }

    const rings = this.shockwavePool.active;
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      const r = rings[i]!;
      r.age += dt;
      if (r.age >= r.lifetime) {
        this.shockwavePool.release(r);
        continue;
      }
      const t = r.age / r.lifetime;
      const eased = 1 - (1 - t) * (1 - t);
      const rad = r.startRadius + (r.endRadius - r.startRadius) * eased;
      r.mesh.scale.setScalar(rad);
      r.mat.opacity = (1 - t) * 0.9;
    }
  }

  public resetAll(): void {
    this.shrapnelPool.releaseAll();
    this.shockwavePool.releaseAll();
  }

  public get activeCount(): number {
    return this.shrapnelPool.activeCount + this.shockwavePool.activeCount;
  }

  public dispose(): void {
    this.resetAll();
    for (const g of this.geometries) {
      g.dispose();
    }
    for (const m of this.materials) {
      m.dispose();
    }
    this.geometries.length = 0;
    this.materials.length = 0;
  }
}

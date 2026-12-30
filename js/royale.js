// Kiraya Royale: Last Tenant Standing (shrinking storm ring, AI rivals, loot drops)
// Attaches cleanly to GurgaonWorld3D without modifying core rendering code.
import * as THREE from '../vendor/three.module.js';

const RIVAL_NAMES = [
  'Rohit', 'Kabir', 'Ananya', 'Aarav', 'Rhea', 'Vikram',
  'Sneha', 'Tanmay', 'Divya', 'Harsh', 'Kriti',
];

const DEFAULT_ELIMS = [
  '{name} paid 2 months brokerage — eliminated!',
  'Aunty Ji caught {name} making Maggi after 10 PM!',
  '{name} missed the 5 AM water motor — evicted!',
  'Sub-meter billed {name} ₹9,400 for 1 fan — rage quit!',
  '{name} got lost in U-Block lane 42 with Swiggy!',
  '{name} argued with a cow — knocked out!',
];

const LOOT_TYPES = [
  { id: 'chai',   icon: '☕', color: 0xf59e0b, label: '+15 Sanity & Chai Boost!', effects: { sanity: 15 } },
  { id: 'saboot', icon: '📸', color: 0x0ea5e9, label: '+20 Saboot Camera!',       effects: { saboot: 20 } },
  { id: 'cash',   icon: '💸', color: 0x10b981, label: '+₹3,000 Token Cash!',      effects: { cash: 3000 } },
  { id: 'stamp',  icon: '📜', color: 0xa855f7, label: '+12 Shield & Sanity!',     effects: { sanity: 12, saboot: 10 } },
];

export class KirayaRoyale {
  constructor(world, callbacks = {}) {
    this.world = world;
    this.onHud = callbacks.onHud || (() => {});
    this.onFeed = callbacks.onFeed || (() => {});
    this.onLoot = callbacks.onLoot || (() => {});
    this.onFinish = callbacks.onFinish || (() => {});

    this.active = false;
    this.group = new THREE.Group();
    this.world.scene.add(this.group);

    this.stormRadius = 92;
    this.stormMin = 10;
    this.stormCenter = { x: 0, z: 0 };
    this.aliveCount = 12;
    this.totalCount = 12;
    this.elimTimer = 8;
    this.stormDmgTimer = 0;
    this.lootItems = [];
    this.rivals = [];
    this.elimTemplates = DEFAULT_ELIMS;
    this.rafId = null;
    this.lastTime = 0;

    // Glowing translucent Brokerage / Waterlogging storm wall
    this.stormMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 26, 48, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.stormMesh.position.y = 13;
    this.stormRing = new THREE.Mesh(
      new THREE.RingGeometry(0.96, 1.0, 48),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    this.stormRing.rotation.x = -Math.PI / 2;
    this.stormRing.position.y = 0.26;
    this.group.add(this.stormMesh, this.stormRing);
    this.group.visible = false;
  }

  setElimTemplates(arr) {
    if (Array.isArray(arr) && arr.length) this.elimTemplates = arr;
  }

  start() {
    this.stop();
    this.active = true;
    this.group.visible = true;
    this.stormRadius = 78;
    this.stormCenter = {
      x: (Math.random() - 0.5) * 18,
      z: (Math.random() - 0.5) * 18,
    };
    this.totalCount = RIVAL_NAMES.length + 1;
    this.aliveCount = this.totalCount;
    this.elimTimer = 6.5;
    this.stormDmgTimer = 0;

    // Spawn 12 glowing street loot drops across the crossroads & U-Block
    const lootGeo = new THREE.OctahedronGeometry(0.7, 0);
    for (let i = 0; i < 12; i++) {
      const t = LOOT_TYPES[i % LOOT_TYPES.length];
      const angle = (i / 12) * Math.PI * 2;
      const dist = 12 + (i % 3) * 11;
      const lx = Math.cos(angle) * dist;
      const lz = Math.sin(angle) * dist;
      const mesh = new THREE.Mesh(
        lootGeo,
        new THREE.MeshStandardMaterial({ color: t.color, emissive: t.color, emissiveIntensity: 0.65, roughness: 0.2 })
      );
      mesh.position.set(lx, 1.25, lz);
      this.group.add(mesh);
      this.lootItems.push({ mesh, type: t, collected: false, phase: i });
    }

    // Track 11 AI rival names
    this.rivals = RIVAL_NAMES.map((name) => ({ name, alive: true }));

    this.onHud({ active: true, alive: this.aliveCount, total: this.totalCount, radius: Math.round(this.stormRadius) });
    this.onFeed('🚨 Kiraya Royale LIVE! Zone se bacho aur loot pakdo!');

    this.lastTime = performance.now();
    const tick = (now) => {
      if (!this.active) return;
      const dt = Math.min((now - this.lastTime) / 1000, 0.1);
      this.lastTime = now;
      this.update(dt, now / 1000);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.active = false;
    this.group.visible = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    for (const item of this.lootItems) {
      this.group.remove(item.mesh);
    }
    this.lootItems = [];
    this.onHud({ active: false });
  }

  update(dt, t) {
    // Shrink storm zone smoothly
    this.stormRadius = Math.max(this.stormMin, this.stormRadius - dt * 1.15);
    this.stormMesh.position.set(this.stormCenter.x, 13, this.stormCenter.z);
    this.stormMesh.scale.set(this.stormRadius, 1, this.stormRadius);
    this.stormRing.position.set(this.stormCenter.x, 0.26, this.stormCenter.z);
    this.stormRing.scale.set(this.stormRadius, this.stormRadius, 1);

    // Animate & collect loot drops
    const px = this.world.player.position.x;
    const pz = this.world.player.position.z;
    for (const item of this.lootItems) {
      if (item.collected) continue;
      item.mesh.rotation.y = t * 2.2 + item.phase;
      item.mesh.position.y = 1.2 + Math.sin(t * 3 + item.phase) * 0.25;
      if (Math.hypot(px - item.mesh.position.x, pz - item.mesh.position.z) < 2.2) {
        item.collected = true;
        item.mesh.visible = false;
        this.onLoot(item.type);
      }
    }

    // Check if player is outside the storm zone
    const distFromCenter = Math.hypot(px - this.stormCenter.x, pz - this.stormCenter.z);
    const inStorm = distFromCenter > this.stormRadius;
    if (inStorm) {
      this.stormDmgTimer += dt;
      if (this.stormDmgTimer >= 1.5) {
        this.stormDmgTimer = 0;
        this.onLoot({ icon: '🌊', label: 'Storm damage! Zone ke andar bhaago!', effects: { sanity: -6, cash: -500 }, isStorm: true });
      }
    } else {
      this.stormDmgTimer = 0;
    }

    // Periodic funny rival eliminations
    this.elimTimer -= dt;
    if (this.elimTimer <= 0 && this.aliveCount > 1) {
      this.elimTimer = 6 + Math.random() * 4;
      const aliveRivals = this.rivals.filter((r) => r.alive);
      if (aliveRivals.length > 0) {
        const victim = aliveRivals[Math.floor(Math.random() * aliveRivals.length)];
        victim.alive = false;
        this.aliveCount -= 1;
        const tpl = this.elimTemplates[Math.floor(Math.random() * this.elimTemplates.length)];
        this.onFeed(tpl.replace('{name}', victim.name));

        if (this.aliveCount === 1) {
          this.stop();
          this.onFinish(true);
          return;
        }
      }
    }

    this.onHud({
      active: true,
      alive: this.aliveCount,
      total: this.totalCount,
      radius: Math.round(this.stormRadius),
      inStorm,
    });
  }
}

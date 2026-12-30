import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { buildRealBuildingStory } from './ublockStories.js';

function makeSignTexture(mainText, subText, bg = '#0f766e', fg = '#ffffff', accent = '#fde68a') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, c.width - 16, c.height - 16);

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 40px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(String(mainText).toUpperCase(), c.width / 2, subText ? 60 : 80, c.width - 48);

  if (subText) {
    ctx.fillStyle = '#fef3c7';
    ctx.font = '700 25px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(String(subText), c.width / 2, 114, c.width - 48);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeNoiseTexture(baseHex, variance = 16, size = 256, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * variance * 2;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

function makePaverTexture(repeatX = 12, repeatY = 2) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8c2b4';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(80,75,65,0.28)';
  ctx.lineWidth = 3;
  for (let y = 0; y < 256; y += 32) {
    const off = (y / 32) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < 256; x += 32) {
      ctx.fillStyle = ((x + y) % 64 === 0) ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(x + off, y, 30, 30);
      ctx.strokeRect(x + off, y, 32, 32);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

let _plasterTex = null;
let _contactShadowGeo = null;
let _contactShadowMat = null;
let _sharedWinMat = null;

function getPlasterTexture() {
  if (!_plasterTex) _plasterTex = makeNoiseTexture('#ffffff', 14, 128, 2);
  return _plasterTex;
}

function getBuildingWindowMat() {
  if (!_sharedWinMat) {
    _sharedWinMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.14, metalness: 0.72 });
  }
  return _sharedWinMat;
}

function getBuildingFacadeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f3eee4';
  ctx.fillRect(0, 0, 128, 128);
  // Subtle stucco noise
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect((i * 53) % 128, (i * 97) % 128, 2, 2);
  }
  // Crisp realistic apartment floor bands & windows!
  for (let y = 14; y < 118; y += 26) {
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y + 18, 128, 3);
    for (let x = 10; x < 118; x += 28) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x, y, 16, 13);
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(x + 2, y + 2, 12, 9);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function pointToSegmentDist(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 0.0001) return Math.hypot(px - x1, pz - z1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
}

function buildMergedRoadGeometry(quadList, yLevel) {
  // Merge hundreds of road segments into ONE single draw call (PS2-era performance!)
  const positions = new Float32Array(quadList.length * 18); // 6 verts * 3 floats
  const uvs = new Float32Array(quadList.length * 12); // 6 verts * 2 floats
  let pi = 0;
  let ui = 0;
  for (const { x1, z1, x2, z2, w } of quadList) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * (w / 2);
    const nz = (dx / len) * (w / 2);
    const ex = (dx / len) * 0.45;
    const ez = (dz / len) * 0.45;
    const ax = x1 - ex + nx, az = z1 - ez + nz;
    const bx = x1 - ex - nx, bz = z1 - ez - nz;
    const cx = x2 + ex - nx, cz = z2 + ez - nz;
    const dxp = x2 + ex + nx, dzp = z2 + ez + nz;

    // Triangle 1: a, b, c
    positions[pi++] = ax; positions[pi++] = yLevel; positions[pi++] = az;
    positions[pi++] = bx; positions[pi++] = yLevel; positions[pi++] = bz;
    positions[pi++] = cx; positions[pi++] = yLevel; positions[pi++] = cz;
    // Triangle 2: a, c, d
    positions[pi++] = ax; positions[pi++] = yLevel; positions[pi++] = az;
    positions[pi++] = cx; positions[pi++] = yLevel; positions[pi++] = cz;
    positions[pi++] = dxp; positions[pi++] = yLevel; positions[pi++] = dzp;

    const uLen = Math.max(1, len / 8);
    uvs[ui++] = 0; uvs[ui++] = 0;
    uvs[ui++] = 0; uvs[ui++] = 1;
    uvs[ui++] = uLen; uvs[ui++] = 1;
    uvs[ui++] = 0; uvs[ui++] = 0;
    uvs[ui++] = uLen; uvs[ui++] = 1;
    uvs[ui++] = uLen; uvs[ui++] = 0;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function makeSkyDomeTexture() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  // Warm golden-hour Gurgaon sky
  g.addColorStop(0.0, '#1e4e8c');
  g.addColorStop(0.42, '#5a9fd4');
  g.addColorStop(0.72, '#f7c59f');
  g.addColorStop(0.92, '#fde2c4');
  g.addColorStop(1.0, '#f3d5b5');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeContactShadow(radius = 0.72) {
  if (!_contactShadowGeo) _contactShadowGeo = new THREE.CircleGeometry(1, 14);
  if (!_contactShadowMat) {
    _contactShadowMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.24, depthWrite: false });
  }
  const m = new THREE.Mesh(_contactShadowGeo, _contactShadowMat);
  m.scale.set(radius, radius, 1);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.03;
  return m;
}

function makeRoadMaterial(horizontal = true) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2b2f36';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle tire wear tracks
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  if (horizontal) {
    ctx.fillRect(0, 44, 256, 36);
    ctx.fillRect(0, 176, 256, 36);
  } else {
    ctx.fillRect(44, 0, 36, 256);
    ctx.fillRect(176, 0, 36, 256);
  }

  // Asphalt grit
  for (let i = 0; i < 1400; i++) {
    const shade = i % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.09)';
    ctx.fillStyle = shade;
    ctx.fillRect((i * 73) % 256, (i * 137) % 256, 2, 2);
  }

  // Weathered center yellow dashes
  ctx.fillStyle = '#e5b832';
  if (horizontal) {
    ctx.fillRect(20, 123, 86, 10);
    ctx.fillRect(150, 123, 86, 10);
  } else {
    ctx.fillRect(123, 20, 10, 86);
    ctx.fillRect(123, 150, 10, 86);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(horizontal ? 12 : 1, horizontal ? 1 : 12);
  tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94, metalness: 0.04 });
}

function isOnRoad(x, z, pad = 1.6) {
  // Main crossroads: |x| < 5 or |z| < 5
  if (Math.abs(x) < 5 + pad || Math.abs(z) < 5 + pad) return true;
  // Outer ring road loop around ±42 (width 7)
  if (Math.abs(Math.abs(x) - 42) < 3.5 + pad && Math.abs(z) < 46) return true;
  if (Math.abs(Math.abs(z) - 42) < 3.5 + pad && Math.abs(x) < 46) return true;
  return false;
}

function makeCharacter(opts = {}) {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: opts.skin || 0xf1c27d, roughness: 0.58 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: opts.shirt || 0x0d9488, roughness: 0.55 });
  const pantMat = new THREE.MeshStandardMaterial({ color: opts.pants || 0x1e293b, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.8 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 });

  // Sculpted legs with sneaker tips
  const makeLeg = (xOff) => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.82, 0);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.72, 10), pantMat);
    calf.position.y = -0.36;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.36), shoeMat);
    shoe.position.set(0, -0.74, 0.06);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.05, 0.37), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    sole.position.set(0, -0.8, 0.06);
    leg.add(calf, shoe, sole);
    return leg;
  };
  const leftLeg = makeLeg(-0.17);
  const rightLeg = makeLeg(0.17);
  group.add(leftLeg, rightLeg);

  // Tapered capsule torso + waist belt + neck
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.44, 6, 12), shirtMat);
  torso.position.set(0, 1.24, 0);
  torso.scale.set(1.18, 1, 0.78);
  group.add(torso);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.09, 12), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }));
  belt.position.set(0, 0.9, 0);
  belt.scale.set(1.1, 1, 0.76);
  group.add(belt);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.18, 10), skinMat);
  neck.position.set(0, 1.66, 0);
  group.add(neck);

  // Sculpted arms with hands
  const makeArm = (xOff) => {
    const arm = new THREE.Group();
    arm.position.set(xOff, 1.48, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.48, 5, 10), shirtMat);
    sleeve.position.y = -0.28;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), skinMat);
    hand.position.y = -0.58;
    arm.add(sleeve, hand);
    return arm;
  };
  const leftArm = makeArm(-0.42);
  const rightArm = makeArm(0.42);
  group.add(leftArm, rightArm);

  // Smooth rounded head + ears + nose + hair dome
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 12), skinMat);
  head.position.set(0, 1.98, 0);
  head.scale.set(0.95, 1.04, 0.98);
  group.add(head);

  const lEar = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skinMat);
  lEar.position.set(-0.28, 1.97, 0);
  const rEar = lEar.clone();
  rEar.position.x = 0.28;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
  nose.position.set(0, 1.95, 0.27);
  group.add(lEar, rEar, nose);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.305, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.position.set(0, 2.02, -0.02);
  group.add(hair);

  if (opts.backpack) {
    const pack = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.18, 0.34, 4, 10),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 })
    );
    pack.position.set(0, 1.24, -0.26);
    pack.scale.set(1.25, 1, 0.7);
    group.add(pack);
  }

  if (opts.shades) {
    const shades = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.11, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.75, roughness: 0.15 })
    );
    shades.position.set(0, 2.02, 0.24);
    group.add(shades);
  } else {
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const lEye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
    lEye.position.set(-0.1, 2.02, 0.25);
    const rEye = lEye.clone();
    rEye.position.x = 0.1;
    group.add(lEye, rEye);
  }

  if (opts.mustache) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.06), hairMat);
    m.position.set(0, 1.88, 0.26);
    group.add(m);
  }

  if (opts.hat === 'police') {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.27, 0.16, 14),
      new THREE.MeshStandardMaterial({ color: 0x786544, roughness: 0.65 })
    );
    cap.position.set(0, 2.24, 0);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.045, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x1e293b })
    );
    visor.position.set(0, 2.16, 0.24);
    group.add(cap, visor);
  }

  group.userData = { leftLeg, rightLeg, leftArm, rightArm, torso };
  group.add(makeContactShadow(0.62));
  return group;
}

function makeCow(color = 0xf8fafc, spotColor = 0x78350f) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.82 });
  const spotMat = new THREE.MeshStandardMaterial({ color: spotColor, roughness: 0.82 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.5 });

  // Smooth rounded barrel body
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.54, 1.1, 6, 12), bodyMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 1.04;
  body.scale.set(0.95, 1, 0.92);
  g.add(body);

  const spot = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), spotMat);
  spot.position.set(0.08, 1.18, -0.15);
  spot.scale.set(1.12, 0.72, 1.15);
  g.add(spot);

  // Rounded head + pink snout + floppy ears + horns
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), bodyMat);
  head.position.set(0, 1.32, 1.18);
  head.scale.set(0.92, 0.95, 1.12);
  g.add(head);

  const snout = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.65 })
  );
  snout.position.set(0, 1.2, 1.54);
  snout.scale.set(1.1, 0.78, 0.75);
  g.add(snout);

  const lHorn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 8), hornMat);
  lHorn.position.set(-0.22, 1.66, 1.06);
  lHorn.rotation.z = 0.42;
  const rHorn = lHorn.clone();
  rHorn.position.x = 0.22;
  rHorn.rotation.z = -0.42;
  g.add(lHorn, rHorn);

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.025, 0.68, 6), spotMat);
  tail.position.set(0, 0.92, -1.04);
  g.add(tail);

  const legGeo = new THREE.CylinderGeometry(0.11, 0.085, 0.72, 8);
  const legs = [
    [-0.32, 0.36, 0.62],
    [0.32, 0.36, 0.62],
    [-0.32, 0.36, -0.62],
    [0.32, 0.36, -0.62],
  ].map(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(legGeo, bodyMat);
    leg.position.set(lx, ly, lz);
    g.add(leg);
    return leg;
  });

  g.userData = { head, tail, legs };
  g.add(makeContactShadow(1.18));
  return g;
}

function makeTree(x, z, scale = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19 * scale, 0.32 * scale, 2.3 * scale, 8),
    new THREE.MeshStandardMaterial({ color: 0x6d4227, roughness: 0.9 })
  );
  trunk.position.y = 1.15 * scale;
  g.add(trunk);

  // Layered lush sunlit canopy
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 });
  const leafMid  = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.82 });
  const leafTop  = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.8 });
  const p1 = new THREE.Mesh(new THREE.SphereGeometry(1.28 * scale, 10, 8), leafDark);
  p1.position.set(0, 2.65 * scale, 0);
  const p2 = new THREE.Mesh(new THREE.SphereGeometry(1.0 * scale, 10, 8), leafMid);
  p2.position.set(0.7 * scale, 2.9 * scale, 0.35 * scale);
  const p3 = new THREE.Mesh(new THREE.SphereGeometry(0.92 * scale, 10, 8), leafMid);
  p3.position.set(-0.62 * scale, 2.85 * scale, -0.25 * scale);
  const p4 = new THREE.Mesh(new THREE.SphereGeometry(0.88 * scale, 10, 8), leafTop);
  p4.position.set(0.1 * scale, 3.65 * scale, 0);
  g.add(p1, p2, p3, p4);

  const curb = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92 * scale, 1.02 * scale, 0.26, 12),
    new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.9 })
  );
  curb.position.y = 0.13;
  g.add(curb);

  g.position.set(x, 0, z);
  return g;
}

function makeStreetLight(x, z) {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.45, roughness: 0.45 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.2, 6), poleMat);
  pole.position.y = 2.6;
  pole.castShadow = true;
  const lamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.16, 0.35),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.6 })
  );
  lamp.position.set(0.28, 5.2, 0);
  g.add(pole, lamp);
  g.position.set(x, 0, z);
  return g;
}

function makeAutoRickshaw() {
  const g = new THREE.Group();
  const green = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.75, 2.8), green);
  base.position.y = 0.65;
  base.castShadow = true;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.95, 2.1), yellow);
  canopy.position.set(0, 1.5, -0.2);
  canopy.castShadow = true;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.65), yellow);
  nose.position.set(0, 1.15, 1.15);

  const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
  wGeo.rotateZ(Math.PI / 2);
  const fw = new THREE.Mesh(wGeo, dark);
  fw.position.set(0, 0.32, 1.15);
  const rwl = new THREE.Mesh(wGeo, dark);
  rwl.position.set(-0.78, 0.32, -0.95);
  const rwr = rwl.clone();
  rwr.position.x = 0.78;
  g.add(base, canopy, nose, fw, rwl, rwr);
  return g;
}

function makeSUV(color = 0xf8fafc, isPolice = false) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 1.0, 4.6),
    new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.25 })
  );
  body.position.y = 0.85;
  body.castShadow = true;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(2.05, 0.85, 2.6),
    new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.25 })
  );
  cabin.position.set(0, 1.75, -0.35);
  cabin.castShadow = true;
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.55, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.65 })
  );
  glass.position.set(0, 1.76, -0.35);

  // Warm glowing headlights + red taillights + spare rear wheel
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  const tlMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  [-0.78, 0.78].forEach((hx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.1), hlMat);
    hl.position.set(hx, 0.9, 2.32);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.1), tlMat);
    tl.position.set(hx, 0.92, -2.32);
    g.add(hl, tl);
  });

  const wGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12);
  wGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.3, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const wMat = new THREE.MeshStandardMaterial({ color: 0x111827 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.7, roughness: 0.25 });
  [[-1.12, 1.4], [1.12, 1.4], [-1.12, -1.4], [1.12, -1.4]].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wGeo, wMat);
    w.position.set(wx, 0.42, wz);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.set(wx, 0.42, wz);
    g.add(w, rim);
  });
  g.add(makeContactShadow(2.4));

  if (isPolice) {
    const red = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.28, 0.35), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.8 }));
    red.position.set(-0.35, 2.3, -0.3);
    const blue = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.28, 0.35), new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 1.8 }));
    blue.position.set(0.35, 2.3, -0.3);
    g.add(red, blue);
    g.userData.sirenRed = red;
    g.userData.sirenBlue = blue;
  }

  g.add(body, cabin, glass);
  return g;
}

function makeBuildingMesh(loc) {
  const g = new THREE.Group();
  const { w, d, h } = loc.size;
  const isThela = loc.kind === 'chai_thela' || loc.kind === 'momo_thela' || loc.kind === 'panwadi';
  const signBgMap = {
    office: '#0f766e',
    apartment: '#1e3a8a',
    pg: '#1d4ed8',
    villa: '#7c2d12',
    chai_thela: '#78350f',
    momo_thela: '#991b1b',
    panwadi: '#14532d',
    police: '#1e40af',
    gym: '#7f1d1d',
    gate: '#4c1d95',
    theka: '#1e3a8a',
  };
  const signTex = makeSignTexture(loc.signText || loc.name, loc.signSub || '', signBgMap[loc.kind] || '#0f766e', '#ffffff', '#fcd34d');
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 });

  if (isThela) {
    const wood = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, 1.45, d), new THREE.MeshStandardMaterial({ color: loc.color, roughness: 0.65 }));
    body.position.y = 1.15;
    body.castShadow = true;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.14, d + 0.3), wood);
    counter.position.y = 1.9;
    counter.castShadow = true;

    const pGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6);
    [[-w / 2 + 0.15, -d / 2 + 0.15], [w / 2 - 0.15, -d / 2 + 0.15], [-w / 2 + 0.15, d / 2 - 0.15], [w / 2 - 0.15, d / 2 - 0.15]].forEach(([px, pz]) => {
      const p = new THREE.Mesh(pGeo, wood);
      p.position.set(px, 2.75, pz);
      g.add(p);
    });

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.22, d + 0.9), new THREE.MeshStandardMaterial({ color: loc.accent || 0xf59e0b, roughness: 0.55 }));
    roof.position.y = 3.85;
    roof.castShadow = true;

    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.16, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });
    [[-w / 2 - 0.05, 0], [w / 2 + 0.05, 0]].forEach(([wx, wz]) => {
      const wh = new THREE.Mesh(wheelGeo, wheelMat);
      wh.position.set(wx, 0.42, wz);
      g.add(wh);
    });

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.55, 10), new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.7, roughness: 0.25 }));
    pot.position.set(-0.6, 2.22, 0.15);
    g.add(pot);

    const stoolMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 });
    [-0.9, 0.9].forEach((sx) => {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.25, 0.5, 8), stoolMat);
      stool.position.set(sx, 0.25, d / 2 + 0.85);
      stool.castShadow = true;
      g.add(stool);
    });

    const board = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 1.15, 0.16), signMat);
    board.position.set(0, 4.55, d / 2 + 0.3);
    g.add(body, counter, roof, board);
  } else if (loc.kind === 'gate') {
    const pillarMat = new THREE.MeshStandardMaterial({ color: loc.color, roughness: 0.7 });
    const lp = new THREE.Mesh(new THREE.BoxGeometry(1.5, h, 1.5), pillarMat);
    lp.position.set(-w / 2 + 0.75, h / 2, 0);
    lp.castShadow = true;
    const rp = lp.clone();
    rp.position.x = w / 2 - 0.75;
    const arch = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 1.8, 1.9), pillarMat);
    arch.position.set(0, h + 0.5, 0);
    arch.castShadow = true;
    const board = new THREE.Mesh(new THREE.BoxGeometry(w, 1.75, 0.2), signMat);
    board.position.set(0, h + 0.5, 1.0);
    g.add(lp, rp, arch, board);
  } else {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({
        color: loc.color,
        map: getPlasterTexture(),
        roughness: 0.84,
      })
    );
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Rooftop Gurgaon water tank (classic Sintex vibe!) + small AC box
    if (h >= 5) {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.65, 1.35, 10),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 })
      );
      tank.position.set(-w / 2 + 1.4, h + 0.9, -d / 2 + 1.4);
      g.add(tank);
      const ac = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.75, 0.6),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 })
      );
      ac.position.set(w / 2 - 1.5, h + 0.6, -d / 2 + 1.3);
      g.add(ac);
    }

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.45, d + 0.35), new THREE.MeshStandardMaterial({ color: loc.accent || 0xfcd34d, roughness: 0.6 }));
    trim.position.y = h + 0.15;
    g.add(trim);

    const winMat = getBuildingWindowMat();
    const floors = Math.max(1, Math.floor(h / 2.6));
    const cols = Math.max(2, Math.floor(w / 2.4));
    for (let fy = 0; fy < floors; fy++) {
      for (let cx = 0; cx < cols; cx++) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 0.12), winMat);
        const wx = -w / 2 + (cx + 0.5) * (w / cols);
        const wy = 2.4 + fy * 2.5;
        if (wy + 0.6 > h - 0.3) continue;
        win.position.set(wx, wy, d / 2 + 0.05);
        g.add(win);
      }
    }

    const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 0.16), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }));
    door.position.set(0, 1.1, d / 2 + 0.06);
    g.add(door);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.28, 1.5), new THREE.MeshStandardMaterial({ color: loc.accent || 0xf59e0b, roughness: 0.5 }));
    awning.position.set(0, 2.65, d / 2 + 0.7);
    awning.castShadow = true;
    g.add(awning);

    const board = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w, 8.2), 2.1, 0.22), signMat);
    board.position.set(0, Math.min(h - 0.9, 4.1), d / 2 + 0.22);
    g.add(board);

    if (loc.kind === 'theka') {
      // Iconic glowing Gurgaon L1 Theka neon bar above awning
      const neon = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.85, 0.34, 0.25),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 1.4 })
      );
      neon.position.set(0, h + 0.55, d / 2 + 0.15);
      g.add(neon);
    }

    if (loc.kind === 'police') {
      const redLight = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.5 }));
      redLight.position.set(-0.6, h + 0.65, d / 2 - 0.6);
      const blueLight = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 1.5 }));
      blueLight.position.set(0.6, h + 0.65, d / 2 - 0.6);
      g.userData.sirenRed = redLight;
      g.userData.sirenBlue = blueLight;
      g.add(redLight, blueLight);
    }

    if (loc.kind === 'villa') {
      const suv = makeSUV(0xf8fafc);
      suv.position.set(w / 2 + 2.0, 0, 1.0);
      suv.rotation.y = Math.PI / 2;
      g.add(suv);
    }
  }

  g.position.set(loc.pos.x, 0, loc.pos.z);
  g.rotation.y = loc.facing || 0;
  return g;
}

export class GurgaonWorld3D {
  constructor(canvas, labelsContainer, locations) {
    this.canvas = canvas;
    this.labelsEl = labelsContainer;
    this.locations = locations;
    this.mode = 'tenant';
    this.playing = false;
    this.targetId = null;
    this.nearLoc = null;

    this.scene = new THREE.Scene();
    // Warm golden-hour sky dome and atmospheric fog
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(175, 16, 16),
      new THREE.MeshBasicMaterial({ map: makeSkyDomeTexture(), side: THREE.BackSide, fog: false })
    );
    this.scene.add(skyDome);
    this.scene.fog = new THREE.Fog(0xf0d6bd, 70, 220);

    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this._labelVec = new THREE.Vector3();
    this._camTarget = new THREE.Vector3();

    this.camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.5, 220);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    // Use grounded contact shadows + warm hemisphere/sun lighting instead of heavy full-map shadow passes
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.camYaw = 0;
    this.camPitch = 0.44;
    this.camDist = 13.5;
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;

    this.keys = new Set();
    this.joy = { x: 0, y: 0 };

    // GTA-style player physics (momentum, sprint, jump, smooth turn)
    this.player = makeCharacter({ shirt: 0x0f766e, skin: 0xf1c27d, pants: 0x1e293b, backpack: true });
    this.player.position.set(0, 0.16, 2);
    this.scene.add(this.player);
    this.vel = { x: 0, z: 0, y: 0 };
    this.playerYaw = 0;
    this.grounded = true;

    this.colliders = [];
    this.propColliders = []; // trees, poles, gate pillars, parked cars (circles)
    this.spatialGrid = new Map(); // O(1) cell hash for static building colliders
    this.gridSize = 22;
    this.realBuildings = []; // ALL real OSM U-Block buildings (interactable!)
    this.npcs = [];
    this.cows = [];
    this.peds = [];
    this.vehicles = [];
    this.fighters = null;
    this.fightTimer = 0;
    this.eventCooldown = 14;
    this.labelEls = new Map();
    this.rings = new Map();
    this.sirenBuildings = [];

    this.mixers = [];
    this.playerMixer = null;
    this.playerActions = {};
    this.activePlayerAction = null;
    this.gltfLoader = new GLTFLoader();

    this.setupLights();
    this.buildEnvironment();
    this.buildLocations();
    this.buildCyberHubSkyline();
    this.buildLivingWorld();
    this.buildMovingTraffic();
    this.loadRealUBlockMap();
    this.loadRealGLBAssets();
    this.bindEvents();

    this.clock = new THREE.Clock();
    this.onNearChange = () => {};
    this.onInteract = () => {};
    this.onMove = () => {};
    this.onRandomEvent = () => {};

    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  setupLights() {
    const hemi = new THREE.HemisphereLight(0xffe8cc, 0x6b7280, 0.9);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffdfb0, 1.55);
    sun.position.set(36, 52, 28);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 140;
    sun.shadow.camera.left = -56;
    sun.shadow.camera.right = 56;
    sun.shadow.camera.top = 56;
    sun.shadow.camera.bottom = -56;
    sun.shadow.bias = -0.001;
    this.scene.add(sun);
  }

  buildEnvironment() {
    // Textured ground base covering the full real-world U-Block map
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 420),
      new THREE.MeshStandardMaterial({ map: makeNoiseTexture('#c6bfb0', 14, 256, 36), roughness: 0.96 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Subtle paved plaza directly under the central spawn marker
    const plaza = new THREE.Mesh(
      new THREE.CircleGeometry(10, 28),
      new THREE.MeshStandardMaterial({ map: makePaverTexture(4, 4), roughness: 0.9 })
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.08;
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Strict road-safe trees (ZERO trees on any road!)
    const treeCandidates = [
      [-6.8, -16], [6.8, -16], [-20, -21], [20, -21],
      [-6.8, 16], [6.8, 16], [-32, 22], [32, 22],
      [-34, -22], [34, -22], [-18, 33], [18, 33],
      [-26, 33], [26, 33], [-32, -32], [32, -32],
      [-10, -32], [10, -32], [-50, -20], [50, -20],
      [-50, 20], [50, 20], [-20, 50], [20, 50],
    ];
    treeCandidates.forEach(([x, z], i) => {
      if (!isOnRoad(x, z, 1.4)) {
        const sc = 0.92 + (i % 3) * 0.16;
        this.scene.add(makeTree(x, z, sc));
        this.propColliders.push({ x, z, r: 1.05 * sc });
      }
    });

    // Streetlights strictly along road curb edge (±5.35), clear of sidewalk walking lane (±7.1)!
    [
      [-5.35, -5.35], [5.35, -5.35], [-5.35, 5.35], [5.35, 5.35],
      [-18, 5.35], [18, 5.35], [-18, -5.35], [18, -5.35],
      [-32, 5.35], [32, 5.35], [-32, -5.35], [32, -5.35],
      [-5.35, 24], [5.35, 24], [-5.35, -28], [5.35, -28],
    ].forEach(([x, z]) => {
      if (!isOnRoad(x, z, 0.25)) {
        this.scene.add(makeStreetLight(x, z));
        this.propColliders.push({ x, z, r: 0.34 });
      }
    });

    // Elevated Rapid Metro track in the skyline
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
    for (let x = -48; x <= 48; x += 16) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 12.5, 1.8), pillarMat);
      pillar.position.set(x, 6.25, -52);
      this.scene.add(pillar);
    }
    const viaduct = new THREE.Mesh(new THREE.BoxGeometry(130, 1.4, 3.6), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7 }));
    viaduct.position.set(0, 12.8, -52);
    this.scene.add(viaduct);
  }

  buildCyberHubSkyline() {
    // Glossy DLF CyberCity office towers with lit window grids & iconic DLF signage!
    const towerSpecs = [
      [-42, -64, 13, 36, 12, 0x0ea5e9, 'DLF BUILDING 10', 'CyberCity Phase 2'],
      [-24, -68, 14, 44, 12, 0x0284c7, 'DLF CYBERCITY',   'Corporate Hub'],
      [-4,  -70, 17, 52, 14, 0x0369a1, 'DLF CYBERHUB',    'Offices • Food • Traffic'],
      [18,  -66, 14, 38, 12, 0x2563eb, 'DLF BUILDING 9',  'IT Tower'],
      [38,  -64, 15, 32, 12, 0x1d4ed8, 'DLF HORIZON',     'Golf Course Rd'],
      [-62, -16, 12, 28, 14, 0x334155, 'DLF TOWER A',     'Sector 24'],
      [62,  -18, 12, 30, 14, 0x1e293b, 'DLF TOWER B',     'Phase 3'],
      [62,  18,  12, 24, 14, 0x475569, 'DLF PLAZA',       'Parking Full'],
      [-62, 20,  12, 26, 14, 0x334155, 'DLF GATEWAY',     'Rapid Metro'],
    ];
    const winMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.72 });
    towerSpecs.forEach(([x, z, w, h, d, color, label, sub]) => {
      const group = new THREE.Group();
      const t = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.55 })
      );
      t.position.y = h / 2;
      group.add(t);

      // Subtle glowing office window strips
      for (let wy = 5; wy < h - 6; wy += 4.5) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 1.4, d + 0.12), winMat);
        band.position.y = wy;
        group.add(band);
      }

      // DLF signboard mounted mid-tower so it reads clearly above the Rapid Metro viaduct!
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(w + 2, 16), 3.8, 0.35),
        new THREE.MeshStandardMaterial({ map: makeSignTexture(label, sub, '#0f172a', '#ffffff', '#38bdf8'), roughness: 0.4 })
      );
      sign.position.set(0, Math.min(h - 3, 21), d / 2 + 0.28);
      if (x < -50) sign.rotation.y = Math.PI / 2;
      if (x > 50) sign.rotation.y = -Math.PI / 2;
      group.add(sign);

      group.position.set(x, 0, z);
      this.scene.add(group);
    });
  }

  addColliderBox(box) {
    this.colliders.push(box);
    const gs = this.gridSize;
    const minCx = Math.floor(box.minX / gs);
    const maxCx = Math.floor(box.maxX / gs);
    const minCz = Math.floor(box.minZ / gs);
    const maxCz = Math.floor(box.maxZ / gs);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = `${cx},${cz}`;
        let bucket = this.spatialGrid.get(key);
        if (!bucket) { bucket = []; this.spatialGrid.set(key, bucket); }
        bucket.push(box);
      }
    }
  }

  buildLocations() {
    this.locations.forEach((loc) => {
      const mesh = makeBuildingMesh(loc);
      this.scene.add(mesh);
      if (mesh.userData.sirenRed) this.sirenBuildings.push(mesh);

      if (loc.kind !== 'gate') {
        this.addColliderBox({
          minX: loc.pos.x - loc.size.w / 2 - 0.55,
          maxX: loc.pos.x + loc.size.w / 2 + 0.55,
          minZ: loc.pos.z - loc.size.d / 2 - 0.55,
          maxZ: loc.pos.z + loc.size.d / 2 + 0.55,
        });
      } else {
        // Collide with left & right gate pillars while leaving center road open
        const pxOff = loc.size.w / 2 - 0.75;
        this.propColliders.push({ x: loc.pos.x - pxOff, z: loc.pos.z, r: 1.0 });
        this.propColliders.push({ x: loc.pos.x + pxOff, z: loc.pos.z, r: 1.0 });
      }

      if (loc.kind === 'villa') {
        // Parked white SUV collider outside Bittu Seth Villa
        const sx = loc.pos.x - (loc.size.w / 2 + 2.0);
        const sz = loc.pos.z - 1.0;
        this.addColliderBox({ minX: sx - 2.5, maxX: sx + 2.5, minZ: sz - 1.4, maxZ: sz + 1.4 });
      }

      if (loc.npc) {
        const npcMesh = makeCharacter(loc.npc);
        const dirZ = loc.pos.z < 0 ? 1 : -1;
        npcMesh.position.set(loc.interactPos.x, 0.16, loc.interactPos.z - dirZ * 1.1);
        npcMesh.rotation.y = dirZ > 0 ? 0 : Math.PI;
        npcMesh.userData.phase = Math.random() * Math.PI * 2;
        this.scene.add(npcMesh);
        this.npcs.push(npcMesh);
      }

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.15, 1.55, 28),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(loc.interactPos.x, 0.23, loc.interactPos.z);
      this.scene.add(ring);
      this.rings.set(loc.id, ring);

      const lbl = document.createElement('div');
      lbl.className = 'world-label';
      lbl.innerHTML = `<span>${loc.markerIcon || '📍'}</span><span>${loc.shortName}</span>`;
      this.labelsEl.appendChild(lbl);
      this.labelEls.set(loc.id, lbl);
    });
  }

  buildLivingWorld() {
    // 5 Roaming Gurgaon Cows!
    const cowColors = [
      [0xf8fafc, 0x78350f],
      [0xfef3c7, 0x92400e],
      [0xe7e5e4, 0x1e293b],
      [0xf8fafc, 0xb45309],
      [0xf5f5f4, 0x44403c],
    ];
    const cowStarts = [[-2, 10], [22, -2], [-22, 2], [2, -16], [18, 28]];
    cowStarts.forEach(([x, z], i) => {
      const cow = makeCow(cowColors[i][0], cowColors[i][1]);
      cow.position.set(x, 0.16, z);
      cow.userData.target = { x: x + (Math.random() - 0.5) * 20, z: z + (Math.random() - 0.5) * 20 };
      cow.userData.speed = 1.15 + Math.random() * 0.5;
      cow.userData.pause = Math.random() * 2;
      cow.userData.phase = Math.random() * 6;
      this.scene.add(cow);
      this.cows.push(cow);
    });

    // 12 Interactable Strolling NPCs with real Gurgaon backstories (clear lane ±7.0 away from poles at ±5.35!)
    const pedProfiles = [
      { name: 'Aman',   role: 'Deloitte Intern',   voice: 'male',   shirt: 0x3b82f6, line: '2 saal se security phase hai bhai, EMI pe chai pee raha hoon!' },
      { name: 'Priya',  role: 'DLF CyberCity PM',  voice: 'female', shirt: 0xec4899, line: 'Zoom call pe bolti hoon ghar bada hai — actually 1RK hai!' },
      { name: 'Suresh', role: 'Blinkit Rider',     voice: 'male',   shirt: 0xeab308, line: 'U-Block mein 10 min delivery? Pehle gaay se rasta maango!' },
      { name: 'Neha',   role: 'PG Survivor',       voice: 'female', shirt: 0xa855f7, line: 'Paani 6 baje aata hai, alarm miss matlab dry-clean life!' },
      { name: 'Karan',  role: 'Ex-Broker',         voice: 'uncle',  shirt: 0x10b981, line: 'Sharma Ji ke 3 SIM card hain — ek toh Canada wala owner hai!' },
      { name: 'Pooja',  role: 'Corporate HR',      voice: 'female', shirt: 0xf97316, line: 'We are a family bolke Saturday shift daal di bhai.' },
      { name: 'Vikram', role: 'Thar Enthusiast',   voice: 'male',   shirt: 0xef4444, line: 'Parking nahi hai, par Horn full volume bajana zaroori hai.' },
      { name: 'Rinku',  role: 'Chai Fanatic',      voice: 'male',   shirt: 0x14b8a6, line: 'DLF Building 10 se U-Block aaya hoon bas Gupta Ji ki chai peene!' },
      { name: 'Simran', role: 'Startup Founder',   voice: 'female', shirt: 0x6366f1, line: 'Brokerage free app banayi thi, Sharma Ji ne domain khareed liya.' },
      { name: 'Deepak', role: 'IT Majdoor',        voice: 'male',   shirt: 0x0ea5e9, line: 'Shift khatam, Rapid Metro miss, ab paidal hi jaoon!' },
      { name: 'Meera',  role: 'RWA Member',        voice: 'aunty',  shirt: 0xd946ef, line: 'Bachelor log raat ko Maggi banate hain, society kharab ho rahi hai!' },
      { name: 'Titu',   role: 'Local Guy',         voice: 'male',   shirt: 0x22c55e, line: 'Aaj kal U-Block mein lafda aur video reel dono free milte hain!' },
    ];
    for (let i = 0; i < pedProfiles.length; i++) {
      const p = pedProfiles[i];
      const ped = makeCharacter({ shirt: p.shirt, skin: i % 2 === 0 ? 0xf1c27d : 0xd9a066 });
      const alongX = i % 2 === 0;
      const lane = i % 4 < 2 ? 7.0 : -7.0; // strictly clear of poles (±5.35) & building fronts!
      let pos = -30 + (i * 5.2);
      // Shift along lane if spawn point touches any tree, pole, or thela!
      for (let tries = 0; tries < 20; tries++) {
        const tx = alongX ? pos : lane;
        const tz = alongX ? lane : pos;
        if (!this.collidesStatic(tx, tz, 0.9)) break;
        pos += 2.6;
        if (pos > 34) pos = -34;
      }
      ped.position.set(alongX ? pos : lane, 0.16, alongX ? lane : pos);
      ped.userData.alongX = alongX;
      ped.userData.dir = i % 3 === 0 ? -1 : 1;
      ped.userData.speed = 1.9 + (i % 3) * 0.45;
      ped.userData.phase = i * 0.8;
      ped.userData.turnCd = 0;
      ped.userData.isPed = true;
      ped.userData.profile = {
        id: `ped_${i}`,
        name: p.name,
        shortName: p.name,
        kind: 'ped',
        markerIcon: '🧑',
        npc: { name: p.name, role: p.role, voice: p.voice },
        backstory: p.line,
        interactPos: { x: ped.position.x, z: ped.position.z },
      };
      this.scene.add(ped);
      this.peds.push(ped);
    }

    // Random street fight duo (spawned/visible when Lafda event hits!)
    this.fighters = new THREE.Group();
    const f1 = makeCharacter({ shirt: 0xdc2626, skin: 0xf1c27d });
    f1.position.set(-1.1, 0.16, 0);
    f1.rotation.y = Math.PI / 2;
    const f2 = makeCharacter({ shirt: 0x2563eb, skin: 0xd9a066 });
    f2.position.set(1.1, 0.16, 0);
    f2.rotation.y = -Math.PI / 2;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.8, 2.25, 24),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.24;
    this.fighters.add(f1, f2, ring);
    this.fighters.userData = { f1, f2, ring };
    this.fighters.visible = false;
    this.scene.add(this.fighters);
  }

  buildMovingTraffic() {
    this.auto = makeAutoRickshaw();
    this.auto.position.set(-34, 0.18, 2.5);
    this.auto.rotation.y = Math.PI / 2;
    this.auto.userData = { axis: 'x', dir: 1, speed: 7.8, curSpeed: 7.8, halfLen: 1.9, r: 1.35 };
    this.scene.add(this.auto);

    this.auto2 = makeAutoRickshaw();
    this.auto2.position.set(28, 0.18, -2.5);
    this.auto2.rotation.y = -Math.PI / 2;
    this.auto2.userData = { axis: 'x', dir: -1, speed: 7.2, curSpeed: 7.2, halfLen: 1.9, r: 1.35 };
    this.scene.add(this.auto2);

    this.suv = makeSUV(0xf8fafc, false);
    this.suv.position.set(-2.5, 0.18, -32);
    this.suv.userData = { axis: 'z', dir: 1, speed: 9.5, curSpeed: 9.5, halfLen: 2.6, r: 1.6 };
    this.scene.add(this.suv);

    this.pcr = makeSUV(0xffffff, true);
    this.pcr.position.set(2.5, 0.18, 32);
    this.pcr.rotation.y = Math.PI;
    this.pcr.userData = { axis: 'z', dir: -1, speed: 8.6, curSpeed: 8.6, halfLen: 2.6, r: 1.6, sirenRed: this.pcr.userData.sirenRed, sirenBlue: this.pcr.userData.sirenBlue };
    this.scene.add(this.pcr);

    this.vehicles = [this.auto, this.auto2, this.suv, this.pcr];

    this.metro = new THREE.Group();
    const carMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    for (let i = 0; i < 3; i++) {
      const car = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.2, 2.2), carMat);
      car.position.x = i * 7.6 - 7.6;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(7.24, 0.45, 2.24), stripeMat);
      stripe.position.set(car.position.x, -0.35, 0);
      this.metro.add(car, stripe);
    }
    this.metro.position.set(-30, 14.6, -52);
    this.scene.add(this.metro);
  }

  triggerRandomEvent() {
    const roll = Math.random();
    if (roll < 0.45) {
      // Street Fight (Lafda) on a verified clear open spot!
      const spots = [[10, -8.5], [-10, -20], [16, 20], [-18, 20], [8, 20]];
      const clear = spots.filter(([x, z]) => !this.collidesStatic(x, z, 2.4));
      const [fx, fz] = (clear.length ? clear : [[8, 20]])[Math.floor(Math.random() * (clear.length || 1))];
      this.fighters.position.set(fx, 0, fz);
      this.fighters.visible = true;
      this.fightTimer = 18;
      this.onRandomEvent({ type: 'fight', text: '🥊 U-Block mein LAFDA ho gaya! Watch out!' });
    } else if (roll < 0.78) {
      this.onRandomEvent({ type: 'cow', text: '🐄 Cow Jam Alert! Horn mat bajao bhai!' });
    } else {
      this.onRandomEvent({ type: 'police', text: '🚔 PCR 112 round laga rahi hai!' });
    }
  }

  setMode(mode) {
    this.mode = mode;
    this.playing = true;
    const shirtColor = mode === 'dealer' ? 0xf59e0b : 0x0f766e;
    if (this.player.userData?.torso) {
      this.player.userData.torso.material.color.setHex(shirtColor);
    }
    this.player.position.set(0, 0.16, 2);
    this.vel = { x: 0, z: 0, y: 0 };
    this.camYaw = 0;
  }

  setTarget(locId) { this.targetId = locId; }

  teleportTo(locId) {
    const loc = this.locations.find((l) => l.id === locId);
    if (!loc) return;
    const towardRoad = loc.pos.z < 0 ? 1.45 : -1.45;
    this.player.position.set(loc.interactPos.x, 0.16, loc.interactPos.z + towardRoad);
    this.playerYaw = loc.pos.z < 0 ? Math.PI : 0;
    this.player.rotation.y = this.playerYaw;
    this.vel = { x: 0, z: 0, y: 0 };
    this.checkNearLocation();
  }

  setJoystick(x, y) { this.joy.x = x; this.joy.y = y; }

  bindEvents() {
    window.addEventListener('resize', () => {
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;
      this.camera.aspect = this.viewW / this.viewH;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(this.viewW, this.viewH);
    });

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      this.keys.add(k);
      const tag = document.activeElement?.tagName;
      if ((k === 'e' || (k === 'enter' && tag !== 'BUTTON')) && this.playing && this.nearLoc) {
        this.onInteract(this.nearLoc);
      }
      if (k === ' ' && this.playing && this.grounded && tag !== 'BUTTON') {
        this.vel.y = 7.2;
        this.grounded = false;
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.camYaw -= dx * 0.0065;
      this.camPitch = Math.max(0.24, Math.min(1.05, this.camPitch + dy * 0.004));
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });
  }

  loadRealGLBAssets() {
    // 1. Upgrade player to real rigged & animated .glb human character (Idle / Walk / Run)!
    this.gltfLoader.load(
      'models/character.glb',
      (gltf) => {
        const model = gltf.scene;
        model.scale.setScalar(1.32);
        // Face forward (+Z) consistently with player movement direction
        model.rotation.y = Math.PI;
        model.traverse((child) => {
          if (child.isMesh) child.frustumCulled = false;
        });

        // Swap out the procedural player children while keeping contact shadow
        while (this.player.children.length > 0) this.player.remove(this.player.children[0]);
        this.player.add(model);
        this.player.add(makeContactShadow(0.75));
        this.player.userData = { isGLB: true, model };

        // Wire skeletal animations (Soldier.glb has Idle, Run, TPose, Walk)
        if (gltf.animations && gltf.animations.length > 0) {
          this.playerMixer = new THREE.AnimationMixer(model);
          gltf.animations.forEach((clip) => {
            this.playerActions[clip.name] = this.playerMixer.clipAction(clip);
          });
          const idle = this.playerActions.Idle || this.playerActions[gltf.animations[0].name];
          if (idle) {
            idle.play();
            this.activePlayerAction = idle;
          }
          this.mixers.push(this.playerMixer);
        }
      },
      undefined,
      (err) => console.warn('[GLB] character.glb fallback kept:', err?.message || err)
    );

    // 2. Upgrade cruising SUV to real textured .glb vehicle (truck.glb)!
    this.gltfLoader.load(
      'models/truck.glb',
      (gltf) => {
        const truckModel = gltf.scene;
        truckModel.scale.setScalar(1.05);
        truckModel.rotation.y = -Math.PI / 2;
        if (this.suv) {
          while (this.suv.children.length > 0) this.suv.remove(this.suv.children[0]);
          this.suv.add(truckModel);
          this.suv.add(makeContactShadow(2.4));
        }
      },
      undefined,
      (err) => console.warn('[GLB] truck.glb fallback kept:', err?.message || err)
    );
  }

  switchPlayerAnim(name) {
    const next = this.playerActions[name];
    if (!next || next === this.activePlayerAction) return;
    if (this.activePlayerAction) this.activePlayerAction.fadeOut(0.18);
    next.reset().fadeIn(0.18).play();
    this.activePlayerAction = next;
  }

  async loadRealUBlockMap() {
    try {
      const res = await fetch('data/ublock_map.json');
      if (!res.ok) return;
      const map = await res.json();
      this.osmMap = map;

      // Render ALL 128 real-world U-Block DLF Phase 3 lanes RIGHT through the center!
      const roadMat = makeRoadMaterial(true);
      roadMat.side = THREE.DoubleSide;
      const laneMat = new THREE.MeshStandardMaterial({ color: 0x333942, roughness: 0.94, side: THREE.DoubleSide });
      const seenSigns = new Set();
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4, roughness: 0.5 });

      const findNearestRoadName = (bx, bz) => {
        let best = 'U-Block Gali';
        let bestD = Infinity;
        for (const r of map.roads || []) {
          if (!r.name) continue;
          for (const [rx, rz] of r.pts || []) {
            const d = Math.hypot(bx - rx, bz - rz);
            if (d < bestD) { bestD = d; best = r.name; }
          }
        }
        return best;
      };

      // Collect road quads & merge into ONLY 2 draw calls (major roads + narrow lanes)!
      const majorQuads = [];
      const laneQuads = [];
      for (const r of map.roads || []) {
        const pts = r.pts || [];
        const w = Math.max(3.2, r.w || 4.0);
        for (let i = 0; i < pts.length - 1; i++) {
          const [x1, z1] = pts[i];
          const [x2, z2] = pts[i + 1];
          const mx = (x1 + x2) / 2;
          const mz = (z1 + z2) / 2;
          if (Math.abs(mx) > 135 || Math.abs(mz) > 135) continue;
          const len = Math.hypot(x2 - x1, z2 - z1);
          if (len < 1.0) continue;
          if (w >= 5) majorQuads.push({ x1, z1, x2, z2, w });
          else laneQuads.push({ x1, z1, x2, z2, w });
        }

        // Green Indian street-name signboard for each named U-Block lane!
        if (r.name && !seenSigns.has(r.name) && pts.length >= 2) {
          seenSigns.add(r.name);
          const [sx, sz] = pts[Math.floor(pts.length / 2)];
          if (Math.abs(sx) < 115 && Math.abs(sz) < 115) {
            const sg = new THREE.Group();
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 6), poleMat);
            pole.position.y = 1.8;
            const board = new THREE.Mesh(
              new THREE.BoxGeometry(3.4, 1.0, 0.12),
              new THREE.MeshStandardMaterial({ map: makeSignTexture(r.name, 'U-BLOCK PH-3', '#14532d', '#ffffff', '#fde68a'), roughness: 0.45 })
            );
            board.position.y = 3.6;
            sg.add(pole, board);
            sg.position.set(sx + 2.4, 0, sz + 2.4);
            this.scene.add(sg);
          }
        }
      }
      if (majorQuads.length) {
        const majorMesh = new THREE.Mesh(buildMergedRoadGeometry(majorQuads, 0.16), roadMat);
        this.scene.add(majorMesh);
      }
      if (laneQuads.length) {
        const laneMesh = new THREE.Mesh(buildMergedRoadGeometry(laneQuads, 0.14), laneMat);
        this.scene.add(laneMesh);
      }

      // Collect all road segments so we guarantee ZERO buildings ever cover ANY road!
      const roadSegs = [];
      for (const r of map.roads || []) {
        const pts = r.pts || [];
        const rw = Math.max(3.4, r.w || 4.0);
        for (let i = 0; i < pts.length - 1; i++) {
          const [x1, z1] = pts[i];
          const [x2, z2] = pts[i + 1];
          roadSegs.push([x1, z1, x2, z2, rw / 2]);
        }
      }

      const touchesAnyRoad = (cx, cz, hw, hd) => {
        const pad = 1.6 + Math.max(hw, hd) * 0.55;
        for (const [x1, z1, x2, z2, halfW] of roadSegs) {
          if (pointToSegmentDist(cx, cz, x1, z1, x2, z2) < halfW + pad) return true;
        }
        return false;
      };

      // Render ALL real U-Block buildings using EXACT ROTATED OSM polygons extruded & merged into 1 draw call!
      const rawBldgs = (map.buildings || []).map((b) => {
        if (Array.isArray(b)) {
          const [cx, cz, w, d, h] = b;
          const hw = w / 2, hd = d / 2;
          return { cx, cz, w, d, h, poly: [[cx - hw, cz - hd], [cx + hw, cz - hd], [cx + hw, cz + hd], [cx - hw, cz + hd]] };
        }
        return b;
      });

      const bldgs = rawBldgs.filter((b) => {
        if (Math.abs(b.cx) > 128 || Math.abs(b.cz) > 128) return false;
        if (Math.hypot(b.cx, b.cz) < 19.5) return false; // keep entire central market plaza clear!
        if (touchesAnyRoad(b.cx, b.cz, b.w / 2, b.d / 2)) return false;
        for (const loc of this.locations) {
          const padX = (b.w + loc.size.w) / 2 + 2.4;
          const padZ = (b.d + loc.size.d) / 2 + 2.4;
          if (Math.abs(b.cx - loc.pos.x) < padX && Math.abs(b.cz - loc.pos.z) < padZ) return false;
        }
        return true;
      });

      if (bldgs.length > 0) {
        const geos = [];
        bldgs.forEach((b, i) => {
          const pts = b.poly;
          if (!pts || pts.length < 3) return;
          const shape = new THREE.Shape();
          // Shape lies in XY; rotateX(+PI/2) maps (x, y) -> (x, z)
          shape.moveTo(pts[0][0], pts[0][1]);
          for (let k = 1; k < pts.length; k++) shape.lineTo(pts[k][0], pts[k][1]);
          shape.closePath();

          try {
            const g = new THREE.ExtrudeGeometry(shape, { depth: b.h, bevelEnabled: false });
            // Rotate so extrusion rises along +Y cleanly
            g.rotateX(Math.PI / 2);
            g.translate(0, b.h, 0);
            const nonIdx = g.index ? g.toNonIndexed() : g;
            if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
            // Scale UVs so apartment windows render at realistic architectural scale!
            const uv = nonIdx.attributes.uv;
            if (uv) {
              for (let u = 0; u < uv.count; u++) {
                uv.setXY(u, uv.getX(u) * 0.085, uv.getY(u) * 0.085);
              }
              uv.needsUpdate = true;
            }
            geos.push(nonIdx);
          } catch {}

          // Register into O(1) spatial hash grid
          this.addColliderBox({
            minX: b.cx - b.w * 0.42,
            maxX: b.cx + b.w * 0.42,
            minZ: b.cz - b.d * 0.42,
            maxZ: b.cz + b.d * 0.42,
          });

          const lane = findNearestRoadName(b.cx, b.cz);
          this.realBuildings.push({
            x: b.cx,
            z: b.cz,
            halfW: b.w * 0.42,
            halfD: b.d * 0.42,
            profile: buildRealBuildingStory(i, b.cx, b.cz, b.h, lane),
          });
        });

        if (geos.length > 0) {
          const merged = mergeGeometries(geos, false);
          geos.forEach((g) => g.dispose());
          const mat = new THREE.MeshStandardMaterial({
            color: 0xe6dccb,
            map: getBuildingFacadeTexture(),
            roughness: 0.78,
          });
          const cityMesh = new THREE.Mesh(merged, mat);
          this.scene.add(cityMesh);
          this.osmBuildingCount = bldgs.length;
        }
      }
      this.onMapLoaded?.(map);
    } catch (e) {
      console.warn('[OSM] Could not load U-Block map:', e.message);
    }
  }

  collidesStatic(x, z, r = 0.65) {
    if (Math.abs(x) > 132 || Math.abs(z) > 132) return true;
    const gs = this.gridSize;
    const cx = Math.floor(x / gs);
    const cz = Math.floor(z / gs);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = this.spatialGrid.get(`${cx + dx},${cz + dz}`);
        if (!bucket) continue;
        for (const c of bucket) {
          if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return true;
        }
      }
    }
    for (const p of this.propColliders) {
      if (Math.hypot(x - p.x, z - p.z) < r + p.r) return true;
    }
    return false;
  }

  collides(x, z, r = 0.62) {
    // Hard-block only static world geometry so dynamic NPCs/cows can never trap the player
    return this.collidesStatic(x, z, r);
  }

  pushPlayerOutOfDynamics() {
    const px = this.player.position.x;
    const pz = this.player.position.z;
    let outX = 0;
    let outZ = 0;

    const addPush = (ox, oz, minDist, weight = 0.5) => {
      const dx = px - ox;
      const dz = pz - oz;
      const d = Math.hypot(dx, dz);
      if (d < minDist) {
        const nx = d > 0.001 ? dx / d : 1;
        const nz = d > 0.001 ? dz / d : 0;
        const overlap = (minDist - d) * weight;
        outX += nx * overlap;
        outZ += nz * overlap;
      }
    };

    for (const npc of this.npcs) addPush(npc.position.x, npc.position.z, 1.05, 0.6);
    for (const cow of this.cows) addPush(cow.position.x, cow.position.z, 1.55, 0.55);
    for (const ped of this.peds) {
      const dx = ped.position.x - px;
      const dz = ped.position.z - pz;
      const d = Math.hypot(dx, dz);
      const minDist = 0.98;
      if (d < minDist) {
        const nx = d > 0.001 ? dx / d : 0;
        const nz = d > 0.001 ? dz / d : 1;
        const overlap = (minDist - d) * 0.5;
        // Gently nudge pedestrian aside too so two NPCs never sandwich the player
        const npx = ped.position.x + nx * overlap;
        const npz = ped.position.z + nz * overlap;
        if (!this.collidesStatic(npx, npz, 0.52)) {
          ped.position.x = npx;
          ped.position.z = npz;
        }
        outX -= nx * overlap * 0.35;
        outZ -= nz * overlap * 0.35;
      }
    }
    for (const v of this.vehicles) {
      addPush(v.position.x, v.position.z, 0.62 + (v.userData.r || 1.4), 0.7);
    }

    if (outX !== 0 || outZ !== 0) {
      const tx = px + outX;
      const tz = pz + outZ;
      if (!this.collidesStatic(tx, pz, 0.62)) this.player.position.x = tx;
      if (!this.collidesStatic(this.player.position.x, tz, 0.62)) this.player.position.z = tz;
    }
  }

  isVehicleBlocked(v) {
    const u = v.userData;
    const fx = v.position.x + (u.axis === 'x' ? u.dir * (u.halfLen + 2.4) : 0);
    const fz = v.position.z + (u.axis === 'z' ? u.dir * (u.halfLen + 2.4) : 0);
    const check = (ox, oz, rad) => Math.hypot(fx - ox, fz - oz) < rad;

    // Player in front
    if (check(this.player.position.x, this.player.position.z, 2.3)) return true;
    // Cows in front
    for (const cow of this.cows) {
      if (check(cow.position.x, cow.position.z, 2.6)) return true;
    }
    // Pedestrians in front
    for (const ped of this.peds) {
      if (check(ped.position.x, ped.position.z, 1.9)) return true;
    }
    // Other vehicles at crossroads or ahead
    for (const other of this.vehicles) {
      if (other === v) continue;
      if (check(other.position.x, other.position.z, 3.6)) return true;
    }
    return false;
  }

  resolveSoftSeparation(entity, radius, skipArr) {
    // Gently push overlapping dynamic entities apart so they never stack
    for (const other of skipArr) {
      if (other === entity) continue;
      const dx = entity.position.x - other.position.x;
      const dz = entity.position.z - other.position.z;
      const d = Math.hypot(dx, dz);
      const minD = radius * 2;
      if (d > 0.001 && d < minD) {
        const push = (minD - d) * 0.5;
        const nx = entity.position.x + (dx / d) * push;
        const nz = entity.position.z + (dz / d) * push;
        if (!this.collidesStatic(nx, nz, radius * 0.8)) {
          entity.position.x = nx;
          entity.position.z = nz;
        }
      }
    }
  }

  checkNearLocation() {
    let best = null;
    let bestDist = 4.0;
    const px = this.player.position.x;
    const pz = this.player.position.z;
    for (const loc of this.locations) {
      const d = Math.hypot(px - loc.interactPos.x, pz - loc.interactPos.z);
      if (d < bestDist) {
        bestDist = d;
        best = loc;
      }
    }
    // Also allow interacting with any nearby strolling pedestrian NPC!
    if (!best) {
      bestDist = 3.2;
      for (const ped of this.peds) {
        const d = Math.hypot(px - ped.position.x, pz - ped.position.z);
        if (d < bestDist) {
          bestDist = d;
          ped.userData.profile.interactPos.x = ped.position.x;
          ped.userData.profile.interactPos.z = ped.position.z;
          best = ped.userData.profile;
        }
      }
    }
    // AND make EVERY single real U-Block OSM building interactable!
    if (!best && this.realBuildings.length > 0) {
      let minEdgeDist = 3.6;
      for (const rb of this.realBuildings) {
        const dx = Math.max(0, Math.abs(px - rb.x) - rb.halfW);
        const dz = Math.max(0, Math.abs(pz - rb.z) - rb.halfD);
        const edgeDist = Math.hypot(dx, dz);
        if (edgeDist < minEdgeDist) {
          minEdgeDist = edgeDist;
          best = rb.profile;
        }
      }
    }
    if (best?.id !== this.nearLoc?.id) {
      this.nearLoc = best;
      this.onNearChange(best);
    }
  }

  updateLabels() {
    const w = this.viewW;
    const h = this.viewH;
    const v = this._labelVec;

    for (const loc of this.locations) {
      const el = this.labelEls.get(loc.id);
      if (!el) continue;
      if (!this.playing) {
        el.style.display = 'none';
        continue;
      }
      const isThela = loc.kind === 'chai_thela' || loc.kind === 'momo_thela' || loc.kind === 'panwadi';
      v.set(loc.pos.x, isThela ? 5.9 : loc.size.h + 2.4, loc.pos.z);
      v.project(this.camera);

      const dist = Math.hypot(this.player.position.x - loc.pos.x, this.player.position.z - loc.pos.z);
      const isTarget = loc.id === this.targetId;
      const isNear = loc.id === this.nearLoc?.id;

      if (v.z > 1 || (dist > 40 && !isTarget)) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = 'flex';
      el.style.left = `${(v.x * 0.5 + 0.5) * w}px`;
      el.style.top = `${(-v.y * 0.5 + 0.5) * h}px`;
      el.classList.toggle('is-target', isTarget);
      el.classList.toggle('is-near', isNear);
    }
  }

  animate() {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;
    for (const m of this.mixers) m.update(dt);

    // Traffic cruising with polite obstacle braking (stops for cows, player & cross-traffic!)
    for (const v of this.vehicles) {
      const u = v.userData;
      const blocked = this.isVehicleBlocked(v);
      const tgt = blocked ? 0 : u.speed;
      u.curSpeed += (tgt - u.curSpeed) * Math.min(1, (blocked ? 9 : 4) * dt);
      if (u.axis === 'x') {
        v.position.x += u.dir * u.curSpeed * dt;
        if (u.dir > 0 && v.position.x > 46) v.position.x = -46;
        if (u.dir < 0 && v.position.x < -46) v.position.x = 46;
      } else {
        v.position.z += u.dir * u.curSpeed * dt;
        if (u.dir > 0 && v.position.z > 46) v.position.z = -46;
        if (u.dir < 0 && v.position.z < -46) v.position.z = 46;
      }
    }
    if (this.pcr.userData.sirenRed) {
      const on = Math.floor(t * 6) % 2 === 0;
      this.pcr.userData.sirenRed.material.emissiveIntensity = on ? 2.4 : 0.2;
      this.pcr.userData.sirenBlue.material.emissiveIntensity = on ? 0.2 : 2.4;
    }

    // Rapid Metro
    this.metro.position.x += dt * 12;
    if (this.metro.position.x > 58) this.metro.position.x = -58;

    // Thana siren
    for (const b of this.sirenBuildings) {
      const on = Math.floor(t * 5) % 2 === 0;
      b.userData.sirenRed.material.emissiveIntensity = on ? 2.2 : 0.2;
      b.userData.sirenBlue.material.emissiveIntensity = on ? 0.2 : 2.2;
    }

    // Roaming Gurgaon Cows with solid building/tree/NPC avoidance!
    for (const cow of this.cows) {
      if (cow.userData.pause > 0) {
        cow.userData.pause -= dt;
        cow.userData.tail.rotation.z = Math.sin(t * 6 + cow.userData.phase) * 0.35;
        cow.userData.head.rotation.x = Math.sin(t * 1.6 + cow.userData.phase) * 0.14;
        this.resolveSoftSeparation(cow, 1.15, this.cows);
        continue;
      }
      const dx = cow.userData.target.x - cow.position.x;
      const dz = cow.userData.target.z - cow.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.2) {
        cow.userData.target = { x: (Math.random() - 0.5) * 62, z: (Math.random() - 0.5) * 62 };
        cow.userData.pause = 1.8 + Math.random() * 2.8;
      } else {
        const s = cow.userData.speed * dt;
        const nx = cow.position.x + (dx / dist) * s;
        const nz = cow.position.z + (dz / dist) * s;
        const hitPlayer = Math.hypot(nx - this.player.position.x, nz - this.player.position.z) < 1.65;
        const hitNpc = this.npcs.some((n) => Math.hypot(nx - n.position.x, nz - n.position.z) < 1.55);
        if (!this.collidesStatic(nx, nz, 1.15) && !hitPlayer && !hitNpc) {
          cow.position.x = nx;
          cow.position.z = nz;
          cow.rotation.y = Math.atan2(dx, dz);
        } else {
          // Pick a new clear direction instead of walking through walls/NPCs
          cow.userData.target = { x: (Math.random() - 0.5) * 62, z: (Math.random() - 0.5) * 62 };
          cow.userData.pause = 0.6;
        }
        const swing = Math.sin(t * 6 + cow.userData.phase) * 0.32;
        cow.userData.legs[0].rotation.x = swing;
        cow.userData.legs[3].rotation.x = swing;
        cow.userData.legs[1].rotation.x = -swing;
        cow.userData.legs[2].rotation.x = -swing;
      }
      this.resolveSoftSeparation(cow, 1.15, this.cows);
    }

    // Strolling Pedestrians on clear sidewalk lane (±7.0) with turn cooldown (ZERO pole glitch!)
    for (const ped of this.peds) {
      ped.userData.turnCd = Math.max(0, ped.userData.turnCd - dt);
      const s = ped.userData.speed * ped.userData.dir * dt;
      const nx = ped.userData.alongX ? ped.position.x + s : ped.position.x;
      const nz = ped.userData.alongX ? ped.position.z : ped.position.z + s;
      const hitStatic = this.collidesStatic(nx, nz, 0.52);
      const hitPlayer = Math.hypot(nx - this.player.position.x, nz - this.player.position.z) < 1.15;
      const hitCow = this.cows.some((c) => Math.hypot(nx - c.position.x, nz - c.position.z) < 1.5);
      const outOfBounds = Math.abs(ped.userData.alongX ? nx : nz) > 36;
      if ((hitStatic || hitCow || outOfBounds) && ped.userData.turnCd <= 0) {
        ped.userData.dir *= -1;
        ped.userData.turnCd = 0.7;
      } else if (!hitPlayer && !hitStatic && !outOfBounds) {
        ped.position.x = nx;
        ped.position.z = nz;
      }
      ped.rotation.y = ped.userData.alongX
        ? (ped.userData.dir > 0 ? Math.PI / 2 : -Math.PI / 2)
        : (ped.userData.dir > 0 ? 0 : Math.PI);
      const moving = !hitPlayer && !hitStatic;
      const sw = moving ? Math.sin(t * 9 + ped.userData.phase) * 0.45 : 0;
      const u = ped.userData;
      u.leftLeg.rotation.x = sw;
      u.rightLeg.rotation.x = -sw;
      u.leftArm.rotation.x = -sw * 0.7;
      u.rightArm.rotation.x = sw * 0.7;
    }

    // NPC gentle idle bob
    for (const npc of this.npcs) {
      npc.position.y = 0.16 + Math.abs(Math.sin(t * 2.2 + npc.userData.phase)) * 0.08;
    }

    // Street fight animation
    if (this.fighters?.visible) {
      this.fightTimer -= dt;
      const { f1, f2, ring } = this.fighters.userData;
      f1.userData.rightArm.rotation.x = -1.2 + Math.sin(t * 18) * 0.9;
      f2.userData.leftArm.rotation.x = -1.2 + Math.cos(t * 18) * 0.9;
      f1.position.y = 0.16 + Math.abs(Math.sin(t * 10)) * 0.15;
      f2.position.y = 0.16 + Math.abs(Math.cos(t * 10)) * 0.15;
      ring.scale.setScalar(1 + Math.sin(t * 10) * 0.12);
      if (this.fightTimer <= 0) this.fighters.visible = false;
    }

    // Ground rings
    for (const [id, ring] of this.rings.entries()) {
      const isTarget = id === this.targetId;
      const isNear = id === this.nearLoc?.id;
      const scale = isNear ? 1.15 + Math.sin(t * 8) * 0.1 : isTarget ? 1.05 + Math.sin(t * 4) * 0.14 : 0.9;
      ring.scale.set(scale, scale, 1);
      ring.material.color.setHex(isNear ? 0x14b8a6 : isTarget ? 0xf59e0b : 0xffffff);
      ring.material.opacity = isNear ? 0.95 : isTarget ? 0.85 : 0.35;
    }

    if (this.playing) {
      // Random live street event timer
      this.eventCooldown -= dt;
      if (this.eventCooldown <= 0) {
        this.eventCooldown = 18 + Math.random() * 12;
        this.triggerRandomEvent();
      }

      // GTA-style movement with momentum, sprint (Shift), smooth turn & jump (Space)
      let ix = this.joy.x;
      let iz = this.joy.y;
      if (this.keys.has('w') || this.keys.has('arrowup')) iz -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) iz += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1;

      const sprinting = this.keys.has('shift');
      const maxSpeed = sprinting ? 14.2 : 9.2;
      const len = Math.hypot(ix, iz);
      let targetVx = 0;
      let targetVz = 0;
      if (len > 0.05) {
        ix /= Math.max(1, len);
        iz /= Math.max(1, len);
        const sin = Math.sin(this.camYaw);
        const cos = Math.cos(this.camYaw);
        targetVx = (ix * cos + iz * sin) * maxSpeed;
        targetVz = (-ix * sin + iz * cos) * maxSpeed;
      }

      const accel = len > 0.05 ? 11.5 : 9.5;
      this.vel.x += (targetVx - this.vel.x) * Math.min(1, accel * dt);
      this.vel.z += (targetVz - this.vel.z) * Math.min(1, accel * dt);

      const moveSpeed = Math.hypot(this.vel.x, this.vel.z);
      if (moveSpeed > 0.15) {
        const dx = this.vel.x * dt;
        const dz = this.vel.z * dt;
        if (!this.collides(this.player.position.x + dx, this.player.position.z)) this.player.position.x += dx;
        if (!this.collides(this.player.position.x, this.player.position.z + dz)) this.player.position.z += dz;
        this.pushPlayerOutOfDynamics();

        // Smooth GTA turn toward velocity
        const desiredYaw = Math.atan2(this.vel.x, this.vel.z);
        let diff = desiredYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * Math.min(1, 10 * dt);
        this.player.rotation.y = this.playerYaw;

        if (this.player.userData?.isGLB) {
          this.switchPlayerAnim(sprinting ? 'Run' : 'Walk');
        } else {
          const swingAmp = sprinting ? 0.95 : 0.65;
          const swing = Math.sin(t * (sprinting ? 18 : 13)) * swingAmp;
          const u = this.player.userData;
          u.leftLeg.rotation.x = swing;
          u.rightLeg.rotation.x = -swing;
          u.leftArm.rotation.x = -swing * 0.85;
          u.rightArm.rotation.x = swing * 0.85;
        }

        this.checkNearLocation();
        this.onMove(this.player.position.x, this.player.position.z, this.playerYaw);
      } else {
        if (this.player.userData?.isGLB) {
          this.switchPlayerAnim('Idle');
        } else {
          const u = this.player.userData;
          u.leftLeg.rotation.x *= 0.8;
          u.rightLeg.rotation.x *= 0.8;
          u.leftArm.rotation.x *= 0.8;
          u.rightArm.rotation.x *= 0.8;
        }
      }

      // Gravity & jump
      if (!this.grounded) {
        this.vel.y -= 20 * dt;
        this.player.position.y += this.vel.y * dt;
        if (this.player.position.y <= 0.16) {
          this.player.position.y = 0.16;
          this.vel.y = 0;
          this.grounded = true;
        }
      }

      // Dynamic FOV kick while sprinting
      const desiredFov = sprinting && moveSpeed > 10 ? 59 : 54;
      if (Math.abs(this.camera.fov - desiredFov) > 0.1) {
        this.camera.fov += (desiredFov - this.camera.fov) * 0.1;
        this.camera.updateProjectionMatrix();
      }

      // Smooth chase camera (reuse pre-allocated vector)
      this._camTarget.set(
        this.player.position.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist,
        this.player.position.y + Math.sin(this.camPitch) * this.camDist + 1.8,
        this.player.position.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist
      );
      this.camera.position.lerp(this._camTarget, 0.14);
      this.camera.lookAt(this.player.position.x, this.player.position.y + 1.7, this.player.position.z);
    } else {
      const angle = t * 0.13;
      this.camera.position.set(Math.sin(angle) * 40, 24, Math.cos(angle) * 40);
      this.camera.lookAt(0, 2, -4);
    }

    this.updateLabels();
    this.renderer.render(this.scene, this.camera);
  }
}

import * as THREE from '../vendor/three.module.js';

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

function makeRoadMaterial(horizontal = true) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d333d';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 480; i++) {
    ctx.fillRect((i * 73) % 256, (i * 137) % 256, 2, 2);
  }

  ctx.fillStyle = '#facc15';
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
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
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
  const skinMat = new THREE.MeshStandardMaterial({ color: opts.skin || 0xf1c27d, roughness: 0.7 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: opts.shirt || 0x0d9488, roughness: 0.62 });
  const pantMat = new THREE.MeshStandardMaterial({ color: opts.pants || 0x1e293b, roughness: 0.8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.28), pantMat);
  leftLeg.position.set(-0.18, 0.42, 0);
  leftLeg.castShadow = true;
  const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.38), shoeMat);
  lShoe.position.set(0, -0.34, 0.05);
  leftLeg.add(lShoe);

  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.18;
  group.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.9, 0.42), shirtMat);
  torso.position.set(0, 1.2, 0);
  torso.castShadow = true;
  group.add(torso);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.7, 0.22), shirtMat);
  leftArm.position.set(-0.49, 1.2, 0);
  leftArm.castShadow = true;
  const rightArm = leftArm.clone();
  rightArm.position.x = 0.49;
  group.add(leftArm, rightArm);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.56), skinMat);
  head.position.set(0, 1.98, 0);
  head.castShadow = true;
  group.add(head);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.6), hairMat);
  hair.position.set(0, 2.26, 0);
  group.add(hair);

  if (opts.backpack) {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.62, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
    );
    pack.position.set(0, 1.22, -0.32);
    pack.castShadow = true;
    group.add(pack);
  }

  if (opts.shades) {
    const shades = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.14, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.2 })
    );
    shades.position.set(0, 2.02, 0.28);
    group.add(shades);
  } else {
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const lEye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.04), eyeMat);
    lEye.position.set(-0.12, 2.02, 0.28);
    const rEye = lEye.clone();
    rEye.position.x = 0.12;
    group.add(lEye, rEye);
  }

  if (opts.mustache) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.06), hairMat);
    m.position.set(0, 1.88, 0.28);
    group.add(m);
  }

  if (opts.hat === 'police') {
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 0.18, 0.66),
      new THREE.MeshStandardMaterial({ color: 0x786544, roughness: 0.7 })
    );
    cap.position.set(0, 2.34, 0.02);
    group.add(cap);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.06, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b })
    );
    visor.position.set(0, 2.24, 0.34);
    group.add(visor);
  }

  group.userData = { leftLeg, rightLeg, leftArm, rightArm, torso };
  return group;
}

function makeCow(color = 0xf8fafc, spotColor = 0x78350f) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  const spotMat = new THREE.MeshStandardMaterial({ color: spotColor, roughness: 0.85 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.6 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 2.0), bodyMat);
  body.position.y = 1.05;
  body.castShadow = true;
  g.add(body);

  // Cute brown spot
  const spot = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.45, 0.65), spotMat);
  spot.position.set(0, 1.2, -0.15);
  g.add(spot);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 0.78), bodyMat);
  head.position.set(0, 1.35, 1.28);
  head.castShadow = true;
  g.add(head);

  const snout = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.32, 0.22),
    new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.7 })
  );
  snout.position.set(0, 1.22, 1.72);
  g.add(snout);

  const lHorn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), hornMat);
  lHorn.position.set(-0.26, 1.78, 1.18);
  lHorn.rotation.z = 0.35;
  const rHorn = lHorn.clone();
  rHorn.position.x = 0.26;
  rHorn.rotation.z = -0.35;
  g.add(lHorn, rHorn);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.1), spotMat);
  tail.position.set(0, 0.95, -1.06);
  g.add(tail);

  const legGeo = new THREE.BoxGeometry(0.24, 0.65, 0.24);
  const legs = [
    [-0.38, 0.325, 0.65],
    [0.38, 0.325, 0.65],
    [-0.38, 0.325, -0.65],
    [0.38, 0.325, -0.65],
  ].map(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(legGeo, bodyMat);
    leg.position.set(lx, ly, lz);
    leg.castShadow = true;
    g.add(leg);
    return leg;
  });

  g.userData = { head, tail, legs };
  return g;
}

function makeTree(x, z, scale = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24 * scale, 0.34 * scale, 2.2 * scale, 6),
    new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.9 })
  );
  trunk.position.y = 1.1 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  const c1 = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1.45 * scale, 0),
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 })
  );
  c1.position.set(0, 2.9 * scale, 0);
  c1.castShadow = true;
  const c2 = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1.0 * scale, 0),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 })
  );
  c2.position.set(0.75 * scale, 2.6 * scale, 0.3 * scale);
  g.add(c1, c2);

  // Planter curb base so trees look intentionally planted
  const curb = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95 * scale, 1.05 * scale, 0.28, 8),
    new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.9 })
  );
  curb.position.y = 0.14;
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

  const wGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12);
  wGeo.rotateZ(Math.PI / 2);
  const wMat = new THREE.MeshStandardMaterial({ color: 0x111827 });
  [[-1.12, 1.4], [1.12, 1.4], [-1.12, -1.4], [1.12, -1.4]].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wGeo, wMat);
    w.position.set(wx, 0.42, wz);
    g.add(w);
  });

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
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: loc.color, roughness: 0.72 }));
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.45, d + 0.35), new THREE.MeshStandardMaterial({ color: loc.accent || 0xfcd34d, roughness: 0.6 }));
    trim.position.y = h + 0.15;
    g.add(trim);

    const winMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.18, metalness: 0.35 });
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
    this.scene.background = new THREE.Color(0x9bd7f5);
    this.scene.fog = new THREE.Fog(0xdbeafe, 55, 148);

    this.camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.5, 220);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
    this.npcs = [];
    this.cows = [];
    this.peds = [];
    this.fighters = null;
    this.fightTimer = 0;
    this.eventCooldown = 14;
    this.labelEls = new Map();
    this.rings = new Map();
    this.sirenBuildings = [];

    this.setupLights();
    this.buildEnvironment();
    this.buildLocations();
    this.buildCyberHubSkyline();
    this.buildLivingWorld();
    this.buildMovingTraffic();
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
    const hemi = new THREE.HemisphereLight(0xfefce8, 0xc7d2fe, 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7ed, 1.45);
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
    // Larger lush ground plane
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: 0xaed28f, roughness: 0.96 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const swMat = new THREE.MeshStandardMaterial({ color: 0xe7e2d7, roughness: 0.9 });
    const sw1 = new THREE.Mesh(new THREE.BoxGeometry(108, 0.16, 15.2), swMat);
    sw1.position.set(0, 0.08, 0);
    sw1.receiveShadow = true;
    const sw2 = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.16, 108), swMat);
    sw2.position.set(0, 0.08, 0);
    sw2.receiveShadow = true;
    this.scene.add(sw1, sw2);

    // Main Crossroads
    const roadH = new THREE.Mesh(new THREE.PlaneGeometry(92, 10), makeRoadMaterial(true));
    roadH.rotation.x = -Math.PI / 2;
    roadH.position.y = 0.18;
    roadH.receiveShadow = true;
    const roadV = new THREE.Mesh(new THREE.PlaneGeometry(10, 92), makeRoadMaterial(false));
    roadV.rotation.x = -Math.PI / 2;
    roadV.position.y = 0.185;
    roadV.receiveShadow = true;
    this.scene.add(roadH, roadV);

    // Outer Ring Road loop around ±42 (makes the map feel HUGE like GTA!)
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x333a45, roughness: 0.92 });
    const rN = new THREE.Mesh(new THREE.PlaneGeometry(91, 7), ringMat);
    rN.rotation.x = -Math.PI / 2;
    rN.position.set(0, 0.175, -42);
    const rS = rN.clone(); rS.position.z = 42;
    const rW = new THREE.Mesh(new THREE.PlaneGeometry(7, 91), ringMat);
    rW.rotation.x = -Math.PI / 2;
    rW.position.set(-42, 0.175, 0);
    const rE = rW.clone(); rE.position.x = 42;
    this.scene.add(rN, rS, rW, rE);

    const center = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: 0x2d333d, roughness: 0.9 }));
    center.rotation.x = -Math.PI / 2;
    center.position.y = 0.19;
    this.scene.add(center);

    const zMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = -3.2; i <= 3.3; i += 1.6) {
      const s1 = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.8), zMat);
      s1.rotation.x = -Math.PI / 2;
      s1.position.set(i, 0.2, 6.1);
      const s2 = s1.clone(); s2.position.z = -6.1;
      const s3 = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), zMat);
      s3.rotation.x = -Math.PI / 2;
      s3.position.set(6.1, 0.2, i);
      const s4 = s3.clone(); s4.position.x = -6.1;
      this.scene.add(s1, s2, s3, s4);
    }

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
        this.scene.add(makeTree(x, z, 0.92 + (i % 3) * 0.16));
      }
    });

    // Streetlights strictly on sidewalks outside road lanes
    [
      [-6.2, -6.2], [6.2, -6.2], [-6.2, 6.2], [6.2, 6.2],
      [-18, 6.2], [18, 6.2], [-18, -6.2], [18, -6.2],
      [-32, 6.2], [32, 6.2], [-32, -6.2], [32, -6.2],
      [-6.2, 24], [6.2, 24], [-6.2, -28], [6.2, -28],
    ].forEach(([x, z]) => {
      if (!isOnRoad(x, z, 0.3)) this.scene.add(makeStreetLight(x, z));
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
    // Glossy glass towers beyond the ring road so the horizon looks like real Gurgaon CyberCity!
    const towerSpecs = [
      [-42, -64, 12, 34, 12, 0x38bdf8],
      [-24, -68, 14, 42, 12, 0x0ea5e9],
      [-4, -70, 16, 48, 14, 0x0284c7],
      [18, -66, 13, 36, 12, 0x60a5fa],
      [38, -64, 15, 30, 12, 0x3b82f6],
      [-62, -16, 12, 26, 14, 0x94a3b8],
      [62, -18, 12, 28, 14, 0x64748b],
      [62, 18, 12, 22, 14, 0xcbd5e1],
      [-62, 20, 12, 24, 14, 0xe2e8f0],
    ];
    towerSpecs.forEach(([x, z, w, h, d, color]) => {
      const t = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.5 })
      );
      t.position.set(x, h / 2, z);
      this.scene.add(t);
    });
  }

  buildLocations() {
    this.locations.forEach((loc) => {
      const mesh = makeBuildingMesh(loc);
      this.scene.add(mesh);
      if (mesh.userData.sirenRed) this.sirenBuildings.push(mesh);

      if (loc.kind !== 'gate') {
        this.colliders.push({
          minX: loc.pos.x - loc.size.w / 2 - 0.6,
          maxX: loc.pos.x + loc.size.w / 2 + 0.6,
          minZ: loc.pos.z - loc.size.d / 2 - 0.6,
          maxZ: loc.pos.z + loc.size.d / 2 + 0.6,
        });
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

    // 14 Strolling Pedestrians along sidewalks!
    const shirts = [0xef4444, 0x3b82f6, 0xa855f7, 0xf97316, 0x10b981, 0xec4899, 0xeab308, 0x14b8a6];
    for (let i = 0; i < 14; i++) {
      const ped = makeCharacter({ shirt: shirts[i % shirts.length], skin: i % 2 === 0 ? 0xf1c27d : 0xd9a066 });
      const alongX = i % 2 === 0;
      const lane = alongX ? (i % 4 < 2 ? 6.4 : -6.4) : (i % 4 < 2 ? 6.4 : -6.4);
      const pos = -34 + (i * 5.2);
      ped.position.set(alongX ? pos : lane, 0.16, alongX ? lane : pos);
      ped.userData.alongX = alongX;
      ped.userData.dir = i % 3 === 0 ? -1 : 1;
      ped.userData.speed = 2.0 + Math.random() * 1.1;
      ped.userData.phase = Math.random() * 6;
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
    this.scene.add(this.auto);

    this.auto2 = makeAutoRickshaw();
    this.auto2.position.set(28, 0.18, -2.5);
    this.auto2.rotation.y = -Math.PI / 2;
    this.scene.add(this.auto2);

    this.suv = makeSUV(0xf8fafc, false);
    this.suv.position.set(-2.5, 0.18, -32);
    this.scene.add(this.suv);

    this.pcr = makeSUV(0xffffff, true);
    this.pcr.position.set(2.5, 0.18, 32);
    this.pcr.rotation.y = Math.PI;
    this.scene.add(this.pcr);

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
      // Street Fight (Lafda) near crossroads/sidewalk!
      const spots = [[10, -10], [-10, -18], [16, 18], [-18, 16]];
      const [fx, fz] = spots[Math.floor(Math.random() * spots.length)];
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
    this.player.children[2].material.color.setHex(shirtColor);
    this.player.children[3].material.color.setHex(shirtColor);
    this.player.children[4].material.color.setHex(shirtColor);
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
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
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

  collides(x, z) {
    if (Math.abs(x) > 46 || Math.abs(z) > 46) return true;
    const r = 0.65;
    for (const c of this.colliders) {
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return true;
    }
    return false;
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
    if (best?.id !== this.nearLoc?.id) {
      this.nearLoc = best;
      this.onNearChange(best);
    }
  }

  updateLabels() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const v = new THREE.Vector3();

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

    // Traffic cruising
    this.auto.position.x += dt * 7.8;
    if (this.auto.position.x > 46) this.auto.position.x = -46;
    this.auto2.position.x -= dt * 7.2;
    if (this.auto2.position.x < -46) this.auto2.position.x = 46;
    this.suv.position.z += dt * 9.5;
    if (this.suv.position.z > 46) this.suv.position.z = -46;
    this.pcr.position.z -= dt * 8.6;
    if (this.pcr.position.z < -46) this.pcr.position.z = 46;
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

    // Roaming Gurgaon Cows!
    for (const cow of this.cows) {
      if (cow.userData.pause > 0) {
        cow.userData.pause -= dt;
        cow.userData.tail.rotation.z = Math.sin(t * 6 + cow.userData.phase) * 0.35;
        cow.userData.head.rotation.x = Math.sin(t * 1.6 + cow.userData.phase) * 0.14;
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
        cow.position.x += (dx / dist) * s;
        cow.position.z += (dz / dist) * s;
        cow.rotation.y = Math.atan2(dx, dz);
        const swing = Math.sin(t * 6 + cow.userData.phase) * 0.32;
        cow.userData.legs[0].rotation.x = swing;
        cow.userData.legs[3].rotation.x = swing;
        cow.userData.legs[1].rotation.x = -swing;
        cow.userData.legs[2].rotation.x = -swing;
      }
    }

    // Strolling Pedestrians!
    for (const ped of this.peds) {
      const s = ped.userData.speed * ped.userData.dir * dt;
      if (ped.userData.alongX) {
        ped.position.x += s;
        if (Math.abs(ped.position.x) > 38) ped.userData.dir *= -1;
        ped.rotation.y = ped.userData.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        ped.position.z += s;
        if (Math.abs(ped.position.z) > 38) ped.userData.dir *= -1;
        ped.rotation.y = ped.userData.dir > 0 ? 0 : Math.PI;
      }
      const sw = Math.sin(t * 9 + ped.userData.phase) * 0.45;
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

        // Smooth GTA turn toward velocity
        const desiredYaw = Math.atan2(this.vel.x, this.vel.z);
        let diff = desiredYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * Math.min(1, 10 * dt);
        this.player.rotation.y = this.playerYaw;

        const swingAmp = sprinting ? 0.95 : 0.65;
        const swing = Math.sin(t * (sprinting ? 18 : 13)) * swingAmp;
        const u = this.player.userData;
        u.leftLeg.rotation.x = swing;
        u.rightLeg.rotation.x = -swing;
        u.leftArm.rotation.x = -swing * 0.85;
        u.rightArm.rotation.x = swing * 0.85;

        this.checkNearLocation();
        this.onMove(this.player.position.x, this.player.position.z, this.playerYaw);
      } else {
        const u = this.player.userData;
        u.leftLeg.rotation.x *= 0.8;
        u.rightLeg.rotation.x *= 0.8;
        u.leftArm.rotation.x *= 0.8;
        u.rightArm.rotation.x *= 0.8;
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

      // Smooth GTA chase camera
      const targetPos = new THREE.Vector3(
        this.player.position.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist,
        this.player.position.y + Math.sin(this.camPitch) * this.camDist + 1.8,
        this.player.position.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist
      );
      this.camera.position.lerp(targetPos, 0.14);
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

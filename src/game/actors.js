import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const solidCache = new Map();
const geometryCache = new Map();

function material(color, options = {}) {
  const key = color + JSON.stringify(options);
  if (!solidCache.has(key)) solidCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.68, ...options }));
  return solidCache.get(key);
}
function shape(sx, sy, sz, radius = 0.06) {
  const key = `${sx.toFixed(2)}|${sy.toFixed(2)}|${sz.toFixed(2)}|${radius.toFixed(2)}`;
  if (!geometryCache.has(key)) {
    const r = Math.min(radius, Math.min(sx, sy, sz) * 0.42);
    // Rounded boxes cost 300 triangles at the default detail and 108 one step down,
    // with almost no visible difference on limbs and car parts. Edges under 4 cm are
    // not visible at all, so those use a plain 12-triangle box.
    geometryCache.set(key, r > 0.04 ? new RoundedBoxGeometry(sx, sy, sz, 1, r) : new THREE.BoxGeometry(sx, sy, sz));
  }
  return geometryCache.get(key);
}

function block(parent, color, x, y, z, sx, sy, sz, radius = 0.05, options) {
  const mesh = new THREE.Mesh(shape(sx, sy, sz, radius), material(color, options));
  mesh.position.set(x, y, z);
  // People and weapons use the cheap ground blob shadow; skipping per-part shadow passes keeps the crowd fast.
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}
let shadowGeometry = null, shadowMaterial = null;
function softShadow(parent, width, length) {
  if (!shadowMaterial) {
    const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    let texture = null;
    if (canvas) {
      canvas.width = canvas.height = 128;
      const context = canvas.getContext('2d');
      const grad = context.createRadialGradient(64, 64, 4, 64, 64, 62);
      grad.addColorStop(0, 'rgba(12,18,16,.5)');
      grad.addColorStop(0.7, 'rgba(12,18,16,.24)');
      grad.addColorStop(1, 'rgba(12,18,16,0)');
      context.fillStyle = grad;
      context.fillRect(0, 0, 128, 128);
      texture = new THREE.CanvasTexture(canvas);
    }
    shadowGeometry = new THREE.PlaneGeometry(1, 1);
    shadowMaterial = new THREE.MeshBasicMaterial({ map: texture, color: texture ? 0xffffff : 0x1a211e, transparent: true, opacity: texture ? 1 : 0.22, depthWrite: false });
  }
  const mesh = new THREE.Mesh(shadowGeometry, shadowMaterial);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  mesh.scale.set(width * 2.1, length * 2.1, 1);
  parent.add(mesh);
  return mesh;
}

// A person is a pivot per limb, so arms and legs swing from the joint.
// `look` changes the outfit so a crowd does not read as clones: sleeves, shorts,
// headwear and a small height range.
export function makePerson(shirt = 0xe9a65e, skin = 0xb67d5a, trousers = 0x3a4a56, hair = 0x2a2320, look = {}) {
  const { hat = 'none', sleeves = 'long', shorts = false, height = 1, hatColor = 0x2a3a52 } = look;
  const group = new THREE.Group();
  softShadow(group, 0.42, 0.3);

  const torso = new THREE.Group();
  torso.position.y = 0.98;
  group.add(torso);
  block(torso, shirt, 0, 0.34, 0, 0.58, 0.7, 0.34, 0.1);
  block(torso, shirt, 0, 0.02, 0, 0.5, 0.16, 0.33, 0.06);
  block(torso, 0xf2e4c6, 0, 0.42, 0.172, 0.1, 0.5, 0.03, 0.01);
  block(torso, 0x2f3a3f, 0, 0.06, 0, 0.52, 0.09, 0.35, 0.03);
  block(torso, 0xf2e4c6, 0, 0.68, 0.1, 0.24, 0.1, 0.22, 0.03);
  block(torso, shirt, -0.29, 0.6, 0, 0.16, 0.18, 0.32, 0.06);
  block(torso, shirt, 0.29, 0.6, 0, 0.16, 0.18, 0.32, 0.06);

  block(group, skin, 0, 1.75, 0, 0.16, 0.14, 0.16, 0.05);
  const head = new THREE.Group();
  head.position.set(0, 1.94, 0);
  group.add(head);
  block(head, skin, 0, 0, 0, 0.34, 0.38, 0.33, 0.12);
  block(head, hair, 0, 0.16, -0.01, 0.36, 0.12, 0.35, 0.09);
  block(head, hair, 0, 0.04, -0.16, 0.34, 0.26, 0.1, 0.06);
  block(head, 0x24201d, -0.085, 0.02, 0.166, 0.07, 0.05, 0.02, 0.01);
  block(head, 0x24201d, 0.085, 0.02, 0.166, 0.07, 0.05, 0.02, 0.01);
  block(head, 0x8d5f49, 0, -0.09, 0.168, 0.14, 0.05, 0.02, 0.02);
  if (hat === 'cap') {
    block(head, hatColor, 0, 0.21, 0, 0.36, 0.12, 0.36, 0.06);
    block(head, hatColor, 0, 0.17, 0.24, 0.32, 0.05, 0.2, 0.02);
  } else if (hat === 'bandana') {
    block(head, hatColor, 0, 0.18, 0, 0.37, 0.14, 0.36, 0.07);
    block(head, hatColor, 0, 0.08, -0.05, 0.07, 0.3, 0.34, 0.02);
  }

  const arm = side => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.34, 1.52, 0);
    group.add(pivot);
    if (sleeves === 'vest') {
      block(pivot, skin, 0, -0.2, 0, 0.18, 0.38, 0.21, 0.06);
      block(pivot, skin, 0, -0.5, 0, 0.17, 0.3, 0.19, 0.07);
    } else if (sleeves === 'short') {
      block(pivot, shirt, 0, -0.12, 0, 0.2, 0.26, 0.25, 0.06);
      block(pivot, skin, 0, -0.42, 0, 0.17, 0.44, 0.19, 0.07);
    } else {
      block(pivot, shirt, 0, -0.18, 0, 0.19, 0.4, 0.24, 0.06);
      block(pivot, skin, 0, -0.5, 0, 0.17, 0.3, 0.19, 0.07);
    }
    block(pivot, skin, 0, -0.69, 0.02, 0.16, 0.18, 0.18, 0.07);
    return pivot;
  };
  const armL = arm(-1);
  const armR = arm(1);

  const leg = side => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.15, 0.95, 0);
    group.add(pivot);
    if (shorts) {
      block(pivot, trousers, 0, -0.22, 0, 0.26, 0.46, 0.29, 0.07);
      block(pivot, skin, 0, -0.56, 0, 0.2, 0.28, 0.21, 0.06);
      block(pivot, skin, 0, -0.72, 0, 0.19, 0.3, 0.2, 0.06);
    } else {
      block(pivot, trousers, 0, -0.42, 0, 0.24, 0.86, 0.28, 0.07);
    }
    block(pivot, 0x252d31, 0, -0.9, 0.07, 0.26, 0.16, 0.42, 0.05);
    return pivot;
  };
  const legL = leg(-1);
  const legR = leg(1);

  if (height !== 1) group.scale.setScalar(height);
  group.userData.limbs = [armL, armR, legL, legR];
  group.userData.torso = torso;
  group.userData.head = head;
  return group;
}

export function animatePerson(group, distance) {
  const limbs = group.userData.limbs;
  if (!limbs) return;
  const swing = Math.sin(distance * 7) * 0.55;
  limbs[0].rotation.x = swing;
  limbs[1].rotation.x = -swing;
  limbs[2].rotation.x = -swing;
  limbs[3].rotation.x = swing;
  const torso = group.userData.torso;
  if (torso) {
    torso.rotation.z = Math.cos(distance * 7) * 0.04;
    torso.position.y = 0.98 + Math.abs(Math.sin(distance * 7)) * 0.035;
  }
  const head = group.userData.head;
  if (head) head.rotation.y = Math.sin(distance * 1.4) * 0.12;
}

// Weapon models point along the character's local +Z (the aiming direction).
export function makeWeapons() {
  const holder = new THREE.Group();
  holder.position.set(-0.3, 1.32, 0.52);
  const weapons = [];
  for (let index = 0; index < 3; index++) {
    const gun = new THREE.Group();
    const length = [0.78, 1.25, 1.0][index];
    block(gun, 0x222b2e, 0, 0, length * 0.34, 0.2, 0.22, length, 0.04, { metalness: 0.55, roughness: 0.4 });
    block(gun, 0x141c1e, 0, -0.17, 0.06, 0.16, 0.28, 0.2, 0.04);
    if (index === 0) {
      block(gun, 0x8a6c4d, 0, -0.11, 0.16, 0.12, 0.3, 0.14, 0.03);
      block(gun, 0x1a2224, 0, 0.11, 0.05, 0.06, 0.05, 0.3, 0.01);
    }
    if (index === 1) {
      block(gun, 0x8a6440, 0, 0.04, 0.24, 0.13, 0.13, 0.5, 0.03);
      block(gun, 0x3b474a, 0, 0.12, -0.06, 0.1, 0.12, 0.62, 0.03, { metalness: 0.5 });
      block(gun, 0x8a6440, 0, -0.09, 0.62, 0.14, 0.12, 0.3, 0.03);
      block(gun, 0x141c1e, 0, 0.04, -0.54, 0.12, 0.16, 0.26, 0.04);
    }
    if (index === 2) {
      block(gun, 0x1b2426, 0, -0.2, 0.2, 0.14, 0.42, 0.2, 0.03);
      block(gun, 0x1b2426, 0, 0.1, 0.3, 0.1, 0.08, 0.34, 0.02);
      block(gun, 0x3a4a4e, 0, -0.02, -0.34, 0.16, 0.18, 0.3, 0.03);
      block(gun, 0x1b2426, 0, 0.12, -0.52, 0.1, 0.2, 0.2, 0.02);
    }
    gun.visible = false;
    holder.add(gun);
    weapons.push(gun);
  }
  holder.userData.weapons = weapons;
  return holder;
}

export function setPersonWeapon(holder, index) {
  holder.userData.weapons.forEach((weapon, i) => { weapon.visible = index === i + 1; });
}

// Four body shapes cover the GTA-style street mix: sedan, coupe, van, pickup, sports car.
export const CAR_STYLES = ['sedan', 'coupe', 'van', 'pickup', 'sport'];
const BODIES = {
  sedan:  { width: 2.15, length: 4.30, ride: 0.62, bodyH: 0.56, cabinLen: 2.20, cabinH: 0.46, cabinZ: -0.15, roofY: 1.44, wheelR: 0.42, wheelZ: 1.34, track: 1.02, hood: 1.40, trunk: 1.00 },
  coupe:  { width: 2.10, length: 4.10, ride: 0.56, bodyH: 0.50, cabinLen: 1.95, cabinH: 0.40, cabinZ: -0.30, roofY: 1.28, wheelR: 0.41, wheelZ: 1.30, track: 1.00, hood: 1.55, trunk: 0.85 },
  van:    { width: 2.26, length: 4.95, ride: 0.68, bodyH: 0.86, cabinLen: 3.05, cabinH: 0.72, cabinZ: -0.45, roofY: 1.92, wheelR: 0.46, wheelZ: 1.62, track: 1.06, hood: 1.05, trunk: 0.40 },
  pickup: { width: 2.20, length: 4.70, ride: 0.66, bodyH: 0.60, cabinLen: 1.75, cabinH: 0.52, cabinZ: 0.40,  roofY: 1.50, wheelR: 0.46, wheelZ: 1.50, track: 1.03, hood: 1.35, trunk: 1.75 },
  sport:  { width: 2.24, length: 4.35, ride: 0.50, bodyH: 0.46, cabinLen: 1.85, cabinH: 0.36, cabinZ: -0.34, roofY: 1.20, wheelR: 0.43, wheelZ: 1.40, track: 1.06, hood: 1.62, trunk: 0.85 },
};

const carMaterialCache = new Map();
const carPiecesCache = new Map();
const carWheelCache = new Map();
function sharedCarMaterial(key, make) {
  if (!carMaterialCache.has(key)) carMaterialCache.set(key, make());
  return carMaterialCache.get(key);
}

export function makeCar(color = 0xd58358, police = false, style = 'sedan') {
  const body = BODIES[style] || BODIES.sedan;
  const { width: W, length: L, ride: RIDE, bodyH: BH, cabinLen: CL, cabinH: CH, cabinZ: CZ, roofY: ROOF, wheelR: WR, wheelZ: WZ, track: TRACK, hood: HOOD, trunk: TRUNK } = body;
  const group = new THREE.Group();
  softShadow(group, W * 0.56, L * 0.5);

  const paintColor = police ? 0xe8edef : color;
  const paint = sharedCarMaterial('paint|' + paintColor, () => new THREE.MeshPhysicalMaterial({
    color: paintColor, roughness: 0.28, metalness: 0.25,
    clearcoat: 0.85, clearcoatRoughness: 0.14,
  }));
  const glass = sharedCarMaterial('glass', () => new THREE.MeshPhysicalMaterial({
    color: 0x1e3540, roughness: 0.06, metalness: 0.4, clearcoat: 1, transparent: true, opacity: 0.92,
  }));
  const trim = sharedCarMaterial('trim', () => new THREE.MeshStandardMaterial({ color: 0x1b2325, roughness: 0.45, metalness: 0.55 }));
  const chrome = sharedCarMaterial('chrome', () => new THREE.MeshStandardMaterial({ color: 0xc6cfcc, roughness: 0.18, metalness: 0.95 }));
  const rubber = sharedCarMaterial('rubber', () => new THREE.MeshStandardMaterial({ color: 0x1a1e20, roughness: 0.95 }));
  const rimMaterial = sharedCarMaterial('rim', () => new THREE.MeshStandardMaterial({ color: 0x9aa7a5, roughness: 0.3, metalness: 0.9 }));

  // Body geometry is built once per style and reused, and parts are merged per material,
  // so each car costs a handful of draw calls and spawning is cheap.
  const cacheKey = `${style}|${police ? 1 : 0}`;
  let pieces = carPiecesCache.get(cacheKey);
  const wheelKey = WR.toFixed(3);
  let wheelGeometry = carWheelCache.get(wheelKey);
  if (!wheelGeometry) {
    const spokes = [];
    for (let i = 0; i < 4; i++) {
      const spoke = shape(WR * 0.78, 0.07, WR * 1.1, 0.02).clone();
      spoke.rotateX(i * Math.PI / 4);
      spokes.push(spoke);
    }
    wheelGeometry = {
      tire: new THREE.CylinderGeometry(WR, WR, 0.32, 16),
      rim: new THREE.CylinderGeometry(WR * 0.6, WR * 0.6, 0.34, 12),
      spokes: mergeGeometries(spokes, false),
    };
    carWheelCache.set(wheelKey, wheelGeometry);
  }
  if (!pieces) {
  const buckets = new Map();
  const add = (materialRef, sx, sy, sz, x, y, z, radius = 0.06, rotX = 0) => {
    let geometry = shape(sx, sy, sz, radius).clone();
    if (geometry.index) geometry = geometry.toNonIndexed();
    if (rotX) geometry.rotateX(rotX);
    geometry.translate(x, y, z);
    if (!buckets.has(materialRef)) buckets.set(materialRef, []);
    buckets.get(materialRef).push(geometry);
  };
  const headlightMaterial = sharedCarMaterial('headlight', () => new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff0c0, emissiveIntensity: 0.5, roughness: 0.2 }));
  const taillightMaterial = sharedCarMaterial('taillight', () => new THREE.MeshStandardMaterial({ color: 0xd03127, emissive: 0x9c1a12, emissiveIntensity: 0.55, roughness: 0.3 }));
  const plateMaterial = sharedCarMaterial('plate', () => new THREE.MeshStandardMaterial({ color: 0xe4dfcc, roughness: 0.6 }));

  const nose = L / 2, tail = -L / 2;
  const cabinFront = CZ + CL / 2, cabinBack = CZ - CL / 2;
  const deck = RIDE + BH / 2;

  // Lower body, sills and bumpers.
  add(paint, W, BH, L, 0, RIDE, 0, 0.22);
  add(paint, W - 0.13, 0.3, L - 0.25, 0, RIDE + 0.3, -0.05, 0.1);
  add(trim, W + 0.01, 0.16, 0.34, 0, RIDE - 0.16, nose - 0.13, 0.06);
  add(trim, W + 0.01, 0.16, 0.34, 0, RIDE - 0.16, tail + 0.13, 0.06);
  add(trim, W - 0.05, 0.16, 0.5, 0, RIDE - 0.24, nose - 0.23, 0.05);
  add(trim, W - 0.05, 0.16, 0.5, 0, RIDE - 0.24, tail + 0.23, 0.05);
  // Hood and trunk decks.
  add(paint, W - 0.17, 0.16, HOOD, 0, deck, cabinFront + HOOD / 2, 0.08);
  add(paint, W - 0.17, 0.16, TRUNK, 0, deck, cabinBack - TRUNK / 2, 0.08);
  // Cabin: a narrower glasshouse under a wider painted roof.
  add(glass, W - 0.45, CH, CL, 0, RIDE + BH / 2 + CH / 2, CZ, 0.12);
  add(paint, W - 0.5, 0.14, CL + 0.05, 0, ROOF, CZ, 0.03);
  // Windscreens are raked, not upright: front leans back, rear leans forward.
  add(glass, W - 0.55, CH * 1.02, 0.1, 0, RIDE + BH / 2 + CH * 0.5, cabinFront - 0.06, 0.04, -0.44);
  if (style === 'van') {
    add(glass, W - 0.59, CH - 0.08, 0.13, 0, RIDE + BH / 2 + CH / 2, cabinBack, 0.05);
    add(trim, 0.05, CH + 0.02, 0.06, 0, RIDE + BH / 2 + CH / 2, cabinBack - 0.06, 0.01);
    for (const side of [-1, 1]) add(chrome, 0.16, 0.05, 0.05, side * 0.24, RIDE + 0.06, cabinBack - 0.08, 0.02);
  } else {
    add(glass, W - 0.58, CH * 1.05, 0.1, 0, RIDE + BH / 2 + CH * 0.5, cabinBack + 0.07, 0.04, style === 'sport' || style === 'coupe' ? 0.5 : 0.34);
  }
  // Window pillars.
  for (const side of [-1, 1]) {
    add(paint, 0.12, CH + 0.02, 0.14, side * (W - 0.5) / 2, RIDE + BH / 2 + CH / 2, CZ, 0.03);
    add(paint, 0.12, CH, 0.14, side * (W - 0.5) / 2, RIDE + BH / 2 + CH / 2, cabinBack, 0.03);
    add(trim, 0.04, CH - 0.1, CL - 0.3, side * (W - 0.42) / 2, RIDE + BH / 2 + CH / 2, CZ, 0.01);
  }
  // Door seams, handles, mirrors, wheel arches and a side stripe.
  for (const side of [-1, 1]) {
    add(trim, 0.3, 0.12, 0.2, side * (W / 2 + 0.08), RIDE + BH / 2 + 0.02, cabinFront - 0.15, 0.05);
    add(trim, 0.03, BH * 0.7, 0.05, side * (W / 2 + 0.02), RIDE - 0.05, CZ + 0.25, 0.01);
    add(trim, 0.03, BH * 0.7, 0.05, side * (W / 2 + 0.02), RIDE - 0.05, CZ - 0.95, 0.01);
    add(chrome, 0.06, 0.06, 0.3, side * (W / 2 + 0.06), RIDE + 0.24, CZ - 0.1, 0.02);
    add(trim, 0.16, 0.5, WR * 2.2, side * (W / 2 - 0.04), RIDE - 0.08, WZ, 0.08);
    add(trim, 0.16, 0.5, WR * 2.2, side * (W / 2 - 0.04), RIDE - 0.08, -WZ, 0.08);
    add(chrome, 0.03, 0.08, L * 0.72, side * (W / 2 + 0.02), RIDE - 0.06, 0, 0.01);
  }
  // Front: headlights, grille, plate.
  for (const side of [-1, 1]) {
    add(headlightMaterial, 0.44, 0.17, 0.08, side * 0.68, RIDE + 0.07, nose + 0.01, 0.03);
  }
  add(trim, 0.8, 0.19, 0.06, 0, RIDE + 0.05, nose + 0.02, 0.03);
  for (let i = 0; i < 3; i++) add(chrome, 0.9, 0.03, 0.06, 0, RIDE + i * 0.08, nose + 0.03, 0.01);
  add(plateMaterial, 0.7, 0.2, 0.04, 0, RIDE - 0.12, nose + 0.05, 0.02);

  // Rear: a recessed lamp panel, a tailgate or trunk lid, a plate and exhausts.
  const LAMP = {
    sedan: [0.46, 0.18], coupe: [0.5, 0.15], van: [0.24, 0.44], pickup: [0.34, 0.32], sport: [0.54, 0.13],
  }[style] || [0.46, 0.18];
  add(trim, W - 0.14, 0.32, 0.05, 0, RIDE + 0.1, tail - 0.005, 0.03);
  for (const side of [-1, 1]) {
    add(taillightMaterial, LAMP[0], LAMP[1], 0.08, side * (W / 2 - LAMP[0] / 2 - 0.1), RIDE + 0.1, tail - 0.03, 0.02);
  }
  add(trim, 0.74, 0.3, 0.06, 0, RIDE - 0.16, tail - 0.01, 0.02);
  add(plateMaterial, 0.66, 0.22, 0.04, 0, RIDE - 0.16, tail - 0.05, 0.02);
  add(chrome, W - 1.5, 0.04, 0.05, 0, RIDE + 0.1, tail - 0.01, 0.01);
  add(trim, W + 0.02, 0.19, 0.4, 0, RIDE - 0.18, tail + 0.11, 0.07);
  for (const side of [-1, 1]) add(chrome, 0.14, 0.1, 0.12, side * 0.44, RIDE - 0.3, tail + 0.12, 0.04);
  if (style === 'sport') {
    for (const side of [-1, 1]) add(trim, 0.07, 0.2, 0.07, side * (W / 2 - 0.45), deck + 0.14, cabinBack - TRUNK + 0.24, 0.02);
    add(paint, W - 0.55, 0.07, 0.34, 0, deck + 0.27, cabinBack - TRUNK + 0.24, 0.03);
  } else if (style === 'coupe') {
    add(paint, W - 0.5, 0.08, 0.2, 0, deck + 0.11, cabinBack - TRUNK + 0.16, 0.03);
  } else if (style === 'pickup') {
    add(paint, W - 0.16, 0.52, 0.07, 0, deck + 0.16, tail + 0.05, 0.03);
    add(chrome, 0.56, 0.06, 0.05, 0, deck + 0.32, tail + 0.01, 0.02);
  }
  // Roof rack for vans, open cargo bed for pickups.
  if (style === 'van') {
    for (const side of [-1, 1]) add(trim, 0.08, 0.08, CL + 0.6, side * (W - 0.5) / 2, ROOF + 0.28, CZ, 0.02);
    add(trim, W - 0.5, 0.08, 0.1, 0, ROOF + 0.28, CZ - CL / 2 - 0.2, 0.02);
    add(trim, W - 0.5, 0.08, 0.1, 0, ROOF + 0.28, CZ + CL / 2 + 0.2, 0.02);
  }
  if (style === 'pickup') {
    const bedZ = (cabinBack + tail + 0.25) / 2, bedLen = Math.abs(cabinBack - (tail + 0.25));
    add(trim, W - 0.1, 0.42, 0.1, 0, deck + 0.18, cabinBack + 0.05, 0.03);
    add(trim, W - 0.1, 0.42, 0.1, 0, deck + 0.18, tail + 0.25, 0.03);
    for (const side of [-1, 1]) add(paint, 0.12, 0.42, bedLen, side * (W / 2 - 0.08), deck + 0.18, bedZ, 0.04);
  }

  if (police) {
    add(trim, W - 0.15, 0.16, 0.45, 0, ROOF + 0.14, 0.1, 0.05);
    add(sharedCarMaterial('police|blue', () => new THREE.MeshStandardMaterial({ color: 0x2f6bff, emissive: 0x1f4bff, emissiveIntensity: 1.4, roughness: 0.3 })), 0.5, 0.18, 0.34, -0.5, ROOF + 0.18, 0.1, 0.05);
    add(sharedCarMaterial('police|red', () => new THREE.MeshStandardMaterial({ color: 0xff3a3a, emissive: 0xd01a1a, emissiveIntensity: 1.4, roughness: 0.3 })), 0.5, 0.18, 0.34, 0.5, ROOF + 0.18, 0.1, 0.05);
    const stripe = sharedCarMaterial('police|stripe', () => new THREE.MeshStandardMaterial({ color: 0x2450b8, roughness: 0.5 }));
    for (const side of [-1, 1]) add(stripe, 0.04, 0.34, 1.1, side * (W / 2 + 0.02), RIDE + 0.12, 0.1, 0.02);
    add(trim, 0.9, 0.16, 0.3, 0, ROOF + 0.25, nose - 0.25, 0.05);
  }
    pieces = [];
    for (const [materialRef, list] of buckets) {
      const merged = list.length > 1 ? mergeGeometries(list, false) : list[0];
      if (merged) pieces.push([materialRef, merged]);
    }
    carPiecesCache.set(cacheKey, pieces);
  }
  for (const [materialRef, geometry] of pieces) {
    const mesh = new THREE.Mesh(geometry, materialRef);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const wheels = [];
  for (const x of [-TRACK, TRACK]) for (const z of [-WZ, WZ]) {
    const spin = new THREE.Group();
    spin.position.set(x, WR, z);
    const tire = new THREE.Mesh(wheelGeometry.tire, rubber);
    tire.rotation.z = Math.PI / 2;
    spin.add(tire);
    const rim = new THREE.Mesh(wheelGeometry.rim, rimMaterial);
    rim.rotation.z = Math.PI / 2;
    spin.add(rim);
    spin.add(new THREE.Mesh(wheelGeometry.spokes, trim));
    group.add(spin);
    wheels.push(spin);
  }
  group.userData.wheels = wheels;
  return group;
}

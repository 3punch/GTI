import * as THREE from 'three';

// Tehran-inspired layout: a 10 x 10 grid of blocks, 960 m across, so the city
// feels like a real capital instead of a single downtown block.
export const BLOCKS = 10;
export const CELL = 96;
export const ROAD = 20;
export const HALF = BLOCKS * CELL / 2;

export const SKY = {
  zenith: new THREE.Color(0x16569c),
  horizon: new THREE.Color(0xf7d3a2),
  sun: new THREE.Color(0xfff1d4),
};
export const SUN_DIRECTION = new THREE.Vector3(-0.46, 0.62, -0.38).normalize();

// Street names, west to east and north to south, as a real city map reads.
const STREETS_X = [
  ['آزادی', 'AZADI'],
  ['کارگر', 'KAREGAR'],
  ['نواب', 'NAVVAB'],
  ['حافظ', 'HAFEZ'],
  ['قدس', 'QODS'],
  ['ولیعصر', 'VALIASR'],
  ['مفتح', 'MOFATTEH'],
  ['سهروردی', 'SOHREVARDI'],
  ['شریعتی', 'SHARIATI'],
  ['پاسداران', 'PASDARAN'],
  ['صدر', 'SADR'],
];
const STREETS_Z = [
  ['نیاوران', 'NIAVARAN'],
  ['تجریش', 'TAJRISH'],
  ['دولت', 'DOLAT'],
  ['میرداماد', 'MIRDAMAD'],
  ['مطهری', 'MOTAHARI'],
  ['انقلاب', 'ENGHELAB'],
  ['جمهوری', 'JOMHURI'],
  ['کریم‌خان', 'KARIMKHAN'],
  ['امام خمینی', 'IMAM KHOMEINI'],
  ['مولوی', 'MOLAVI'],
  ['بعثت', 'BEASAT'],
];

const hasDom = typeof document !== 'undefined';
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitCylinder = new THREE.CylinderGeometry(1, 1, 1, 10);
// 20-triangle trees and 8-triangle bulbs look the same as the 80- and 140-triangle
// versions at their size, and the scene submits hundreds of thousands fewer triangles.
const unitIco = new THREE.IcosahedronGeometry(1, 0);
const unitBulb = new THREE.OctahedronGeometry(1, 0);
const unitSphere = new THREE.SphereGeometry(1, 10, 8);
const flatQuad = new THREE.PlaneGeometry(1, 1);
flatQuad.rotateX(-Math.PI / 2);

const m4 = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const vec = new THREE.Vector3();
const scaleVec = new THREE.Vector3();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function setInstance(mesh, index, x, y, z, sx, sy, sz, rotation = 0) {
  vec.set(x, y, z); scaleVec.set(sx, sy, sz);
  quat.setFromAxisAngle(Y_AXIS, rotation);
  m4.compose(vec, quat, scaleVec);
  mesh.setMatrixAt(index, m4);
}
function seeded(seed) {
  return () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; };
}
// Instanced sets are split into a 4 x 4 grid of city regions. With a tight bounding
// sphere per region the camera and the shadow camera skip every region outside their
// view; one mesh for the whole city could never be culled and was drawn in full on
// every frame and every shadow pass.
const INSTANCE_REGIONS = 4;
function addInstances(scene, geometry, material, items, options = {}) {
  if (!items.length) return null;
  const buckets = new Map();
  if (options.single) {
    buckets.set(0, items.map((item, index) => ({ item, index })));
  } else {
    const span = HALF * 2;
    items.forEach((item, index) => {
      const cx = THREE.MathUtils.clamp(Math.floor((item[0] + HALF) / span * INSTANCE_REGIONS), 0, INSTANCE_REGIONS - 1);
      const cz = THREE.MathUtils.clamp(Math.floor((item[2] + HALF) / span * INSTANCE_REGIONS), 0, INSTANCE_REGIONS - 1);
      const key = cx + cz * INSTANCE_REGIONS;
      let bucket = buckets.get(key);
      if (!bucket) { bucket = []; buckets.set(key, bucket); }
      bucket.push({ item, index });
    });
  }
  const meshes = [];
  const slots = new Map();
  for (const bucket of buckets.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, bucket.length);
    bucket.forEach(({ item, index }, local) => {
      setInstance(mesh, local, ...item);
      slots.set(index, [mesh, local]);
    });
    mesh.castShadow = options.castShadow ?? true;
    mesh.receiveShadow = options.receiveShadow ?? true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
    meshes.push(mesh);
  }
  if (meshes.length === 1) return meshes[0];
  // Colour callers address instances by their original item index.
  return {
    meshes,
    setColorAt(index, color) {
      const slot = slots.get(index);
      if (!slot) return;
      const [mesh, local] = slot;
      mesh.setColorAt(local, color);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    instanceColor: null,
  };
}
function addMesh(parent, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// ---------- procedural textures ----------
function makeTexture(width, height, draw, repeatX = 1, repeatY = 1) {
  if (!hasDom) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d');
  draw(context, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 8;
  return texture;
}
function spray(context, width, height, count, alpha = 0.06) {
  for (let i = 0; i < count; i++) {
    const value = Math.random() > 0.5 ? 255 : 0;
    context.fillStyle = `rgba(${value},${value},${value},${(Math.random() * alpha).toFixed(3)})`;
    const size = 1 + Math.random() * 2.2;
    context.fillRect(Math.random() * width, Math.random() * height, size, size);
  }
}

const FACADES = [
  { base: '#e7c8a1', trim: '#c6a077', glass: '#7d9dad', dark: '#b8966d', color: 0xe7c8a1 },
  { base: '#d9947a', trim: '#ae6c54', glass: '#6f8fa0', dark: '#a86853', color: 0xd9947a },
  { base: '#e0d6c2', trim: '#b3a68d', glass: '#7b97a4', dark: '#beb29a', color: 0xe0d6c2 },
  { base: '#9db5ad', trim: '#78928a', glass: '#6b8896', dark: '#849c94', color: 0x9db5ad },
  { base: '#cdb39a', trim: '#a88a70', glass: '#718f9d', dark: '#a5896f', color: 0xcdb39a },
  { base: '#b7aa9a', trim: '#8d8173', glass: '#688792', dark: '#998d7f', color: 0xb7aa9a },
];

// Facade textures are shared per style/variant, so the 200 buildings do not each
// rasterise and upload their own 256x256 canvas.
const facadeTextureCache = new Map();
function makeFacadeTexture(styleIndex, variant) {
  const key = `${styleIndex}|${variant}`;
  if (!facadeTextureCache.has(key)) facadeTextureCache.set(key, buildFacadeTexture(FACADES[styleIndex], styleIndex * 97 + variant * 131 + 7));
  return facadeTextureCache.get(key);
}
function buildFacadeTexture(style, seed) {
  return makeTexture(256, 256, (context, width, height) => {
    const rand = seeded(seed);
    context.fillStyle = style.base;
    context.fillRect(0, 0, width, height);
    spray(context, width, height, 2600, 0.07);
    context.fillStyle = style.dark;
    for (let row = 0; row < 3; row++) {
      context.globalAlpha = 0.22;
      context.fillRect(0, (row + 1) * height / 3 - 5, width, 5);
    }
    context.globalAlpha = 0.14;
    for (let column = 0; column < 4; column++) context.fillRect(column * width / 4, 0, 3, height);
    context.globalAlpha = 1;
    const columns = 3, rows = 3;
    const cellWidth = width / columns, cellHeight = height / rows;
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
      const x = column * cellWidth + cellWidth * 0.2;
      const y = row * cellHeight + cellHeight * 0.2;
      const w = cellWidth * 0.6, h = cellHeight * 0.5;
      context.fillStyle = 'rgba(30,26,22,.35)';
      context.fillRect(x - 3, y - 3, w + 6, h + 6);
      const grad = context.createLinearGradient(x, y, x + w, y + h);
      if (rand() < 0.15) {
        grad.addColorStop(0, '#ffe9b4'); grad.addColorStop(0.55, '#f0bd72'); grad.addColorStop(1, '#d1943f');
      } else {
        grad.addColorStop(0, '#b6d3de'); grad.addColorStop(0.45, style.glass); grad.addColorStop(1, '#3f5f6c');
      }
      context.fillStyle = grad;
      context.fillRect(x, y, w, h);
      context.fillStyle = 'rgba(255,255,255,.22)';
      context.fillRect(x + w / 2 - 1, y, 2, h);
      context.fillStyle = 'rgba(255,255,255,.14)';
      context.beginPath();
      context.moveTo(x, y + h * 0.75); context.lineTo(x + w * 0.55, y);
      context.lineTo(x + w * 0.78, y); context.lineTo(x + w * 0.22, y + h);
      context.lineTo(x, y + h);
      context.fill();
      context.fillStyle = style.trim;
      context.fillRect(x - 4, y + h + 2, w + 8, 3);
    }
  });
}

// Curtain-wall glass for the downtown towers: big panes, pale frames, lit offices.
function makeTowerTexture(variant) {
  const bases = ['#a9b2b4', '#b7b0a2', '#94a7ad'];
  return makeTexture(256, 256, (context, width, height) => {
    const rand = seeded(900 + variant * 53);
    context.fillStyle = bases[variant % 3];
    context.fillRect(0, 0, width, height);
    spray(context, width, height, 1200, 0.12);
    const columns = 3, rows = 2;
    const cw = width / columns, ch = height / rows;
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
      const pad = 12;
      const x = column * cw + pad, y = row * ch + pad;
      const w = cw - pad * 2, h = ch - pad * 2;
      const roll = rand();
      const grad = context.createLinearGradient(x, y, x + w * 0.4, y + h);
      if (roll < 0.22) {
        grad.addColorStop(0, '#ffe4ab'); grad.addColorStop(1, '#c99a53');
      } else {
        grad.addColorStop(0, '#d6e4e8'); grad.addColorStop(0.5, '#8aa6b2'); grad.addColorStop(1, '#4e6a76');
      }
      context.fillStyle = grad;
      context.fillRect(x, y, w, h);
      context.fillStyle = 'rgba(255,255,255,.35)';
      context.fillRect(x, y, w, 3);
      context.fillRect(x + w / 2 - 2, y, 3, h);
    }
    context.fillStyle = 'rgba(255,255,255,.22)';
    for (let row = 0; row <= rows; row++) context.fillRect(0, row * ch - 4, width, 8);
  }, 3, 10);
}

const houseTextureCache = new Map();
function makeHouseTexture(styleIndex) {
  if (!houseTextureCache.has(styleIndex)) houseTextureCache.set(styleIndex, buildHouseTexture(FACADES[styleIndex]));
  return houseTextureCache.get(styleIndex);
}
function buildHouseTexture(style) {
  return makeTexture(256, 128, (context, width, height) => {
    context.fillStyle = style.base;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = 'rgba(0,0,0,.12)';
    context.lineWidth = 2;
    for (let y = 10; y < height; y += 12) {
      context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke();
    }
    spray(context, width, height, 900, 0.1);
    const window = (x, y, w, h) => {
      context.fillStyle = 'rgba(255,255,255,.75)';
      context.fillRect(x - 5, y - 5, w + 10, h + 10);
      const grad = context.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, '#cfe2e8'); grad.addColorStop(1, '#5c7b88');
      context.fillStyle = grad;
      context.fillRect(x, y, w, h);
      context.fillStyle = 'rgba(255,255,255,.35)';
      context.fillRect(x + w / 2 - 1, y, 3, h);
    };
    window(34, 34, 52, 50);
    window(170, 34, 52, 50);
    context.fillStyle = 'rgba(255,255,255,.7)';
    context.fillRect(104, 40, 48, 82);
    context.fillStyle = '#6d4830';
    context.fillRect(109, 46, 38, 76);
    context.fillStyle = '#d7c48d';
    context.beginPath(); context.arc(140, 86, 3, 0, Math.PI * 2); context.fill();
  });
}

function makeSidingTexture() {
  return makeTexture(64, 64, (context, width, height) => {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = 'rgba(0,0,0,.13)';
    context.lineWidth = 2;
    for (let y = 6; y < height; y += 9) {
      context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke();
    }
    spray(context, width, height, 200, 0.08);
  }, 3, 1);
}

function makeSidewalkTexture() {
  return makeTexture(256, 256, (context, width, height) => {
    context.fillStyle = '#c8c0b2';
    context.fillRect(0, 0, width, height);
    const tiles = 4, size = width / tiles;
    for (let row = 0; row < tiles; row++) for (let column = 0; column < tiles; column++) {
      const shade = 196 + Math.floor(Math.random() * 18);
      context.fillStyle = `rgb(${shade},${shade - 6},${shade - 18})`;
      context.fillRect(column * size + 1, row * size + 1, size - 2, size - 2);
    }
    context.strokeStyle = 'rgba(90,84,74,.45)';
    context.lineWidth = 2;
    for (let i = 0; i <= tiles; i++) {
      context.beginPath(); context.moveTo(i * size, 0); context.lineTo(i * size, height); context.stroke();
      context.beginPath(); context.moveTo(0, i * size); context.lineTo(width, i * size); context.stroke();
    }
    spray(context, width, height, 4000, 0.1);
  }, 10, 10);
}

function makeGrassTexture() {
  return makeTexture(256, 256, (context, width, height) => {
    context.fillStyle = '#7c8a5c';
    context.fillRect(0, 0, width, height);
    for (let i = 0; i < 5000; i++) {
      const green = 90 + Math.random() * 70;
      context.fillStyle = `rgba(${green * 0.55 | 0},${green | 0},${green * 0.5 | 0},${0.25 + Math.random() * 0.4})`;
      context.fillRect(Math.random() * width, Math.random() * height, 1.5, 2.5);
    }
  }, 90, 90);
}

function makeRoofTexture() {
  return makeTexture(128, 128, (context, width, height) => {
    context.fillStyle = '#4a4b48';
    context.fillRect(0, 0, width, height);
    spray(context, width, height, 3000, 0.35);
  }, 3, 3);
}

function makeCloudTexture() {
  return makeTexture(256, 256, (context, width, height) => {
    context.clearRect(0, 0, width, height);
    for (let i = 0; i < 26; i++) {
      const x = width * (0.2 + Math.random() * 0.6);
      const y = height * (0.35 + Math.random() * 0.35);
      const radius = 30 + Math.random() * 55;
      const grad = context.createRadialGradient(x, y, 0, x, y, radius);
      grad.addColorStop(0, 'rgba(255,255,255,.55)');
      grad.addColorStop(0.6, 'rgba(255,248,238,.22)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      context.fillStyle = grad;
      context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2); context.fill();
    }
  });
}

// Shop signs carry both scripts, so the street reads well up close.
const SHOP_SIGNS = [
  { fa: 'کافه', en: 'CAFE', glow: '#7ff3e2' },
  { fa: 'هتل', en: 'HOTEL', glow: '#ff9bb0' },
  { fa: 'بازار', en: 'MARKET', glow: '#ffd479' },
  { fa: 'تعمیرگاه', en: 'AUTO', glow: '#8fd1ff' },
  { fa: '۲۴ ساعته', en: '24/7', glow: '#ffb56b' },
];
const SHOPFRONT_LOOKS = [
  { top: '#ffe3b0', mid: '#e7b87c', bottom: '#9a7040' },
  { top: '#f2f7ea', mid: '#cfdcc2', bottom: '#7d8c74' },
  { top: '#dce8f0', mid: '#a9c2d2', bottom: '#5d7383' },
  { top: '#cfd5d2', mid: '#a9b1ad', bottom: '#6d7673' },
];
function makeShopfrontTexture(variant) {
  const look = SHOPFRONT_LOOKS[variant % SHOPFRONT_LOOKS.length];
  return makeTexture(256, 160, (context, width, height) => {
    const rand = seeded(613 + variant * 91);
    context.fillStyle = '#232a2c';
    context.fillRect(0, 0, width, height);
    if (variant === 3) {
      for (let y = 12; y < height - 18; y += 9) {
        context.fillStyle = y % 18 ? look.mid : look.top;
        context.fillRect(10, y, width - 20, 7);
      }
      context.fillStyle = look.bottom;
      context.fillRect(10, height - 24, width - 20, 9);
      return;
    }
    const panes = 4, gap = 7, outer = 10;
    const paneWidth = (width - outer * 2 - gap * (panes - 1)) / panes;
    for (let pane = 0; pane < panes; pane++) {
      const x = outer + pane * (paneWidth + gap);
      const y = 10, h = height - 34;
      const grad = context.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, look.top);
      grad.addColorStop(0.55, look.mid);
      grad.addColorStop(1, look.bottom);
      context.fillStyle = grad;
      context.fillRect(x, y, paneWidth, h);
      for (let shelf = 0; shelf < 3; shelf++) {
        const sy = y + h * (0.34 + shelf * 0.2);
        context.fillStyle = 'rgba(70,52,34,.3)';
        context.fillRect(x + 2, sy, paneWidth - 4, 2);
        for (let item = 0; item < 4; item++) {
          context.fillStyle = `rgba(60,44,30,${(0.22 + rand() * 0.3).toFixed(2)})`;
          context.fillRect(x + 4 + item * (paneWidth - 8) / 4, sy - 6, 3 + rand() * 4, 6);
        }
      }
      if (rand() < 0.5) {
        context.fillStyle = 'rgba(45,36,30,.45)';
        context.fillRect(x + paneWidth * 0.55, y + h * 0.5, paneWidth * 0.18, h * 0.5);
      }
      context.fillStyle = 'rgba(210,235,244,.2)';
      context.beginPath();
      context.moveTo(x, y + h * 0.72); context.lineTo(x + paneWidth * 0.58, y);
      context.lineTo(x + paneWidth, y); context.lineTo(x + paneWidth * 0.42, y + h);
      context.lineTo(x, y + h);
      context.closePath();
      context.fill();
      context.strokeStyle = '#2f3a3c';
      context.lineWidth = 5;
      context.strokeRect(x, y, paneWidth, h);
    }
    context.fillStyle = '#3a403f';
    context.fillRect(0, height - 24, width, 24);
    context.fillStyle = '#2a3234';
    context.fillRect(0, 0, width, 8);
  }, 6, 1);
}
function makeAwningTexture() {
  return makeTexture(128, 32, (context, width, height) => {
    context.fillStyle = '#f4efe4';
    context.fillRect(0, 0, width, height);
    context.fillStyle = 'rgba(88,82,72,.34)';
    for (let x = 0; x < width; x += 32) context.fillRect(x + 16, 0, 16, height);
    context.fillStyle = 'rgba(255,255,255,.55)';
    context.fillRect(0, 0, width, 5);
  }, 4, 1);
}
function makeSignTexture(sign) {
  return makeTexture(256, 96, (context, width, height) => {
    context.fillStyle = '#16211f';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = sign.glow;
    context.lineWidth = 4;
    context.strokeRect(4, 4, width - 8, height - 8);
    context.shadowColor = sign.glow;
    context.shadowBlur = 14;
    context.fillStyle = sign.glow;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = 'bold 40px Tahoma, Arial, sans-serif';
    context.fillText(sign.fa, width / 2, height * 0.4);
    context.font = 'bold 17px Arial, sans-serif';
    context.fillText(sign.en, width / 2, height * 0.75);
  });
}
function makeBillboardTexture(title, subtitle, from, to) {
  return makeTexture(256, 128, (context, width, height) => {
    const grad = context.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, from); grad.addColorStop(1, to);
    context.fillStyle = grad;
    context.fillRect(0, 0, width, height);
    context.fillStyle = 'rgba(255,255,255,.16)';
    context.beginPath(); context.arc(width * 0.8, height * 0.3, 46, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#ffffff';
    context.font = 'bold 40px Arial, sans-serif';
    context.fillText(title, 16, 62);
    context.fillStyle = 'rgba(255,255,255,.85)';
    context.font = 'bold 16px Arial, sans-serif';
    context.fillText(subtitle, 18, 92);
  });
}
// The little blue-and-white blade that names every street at a corner.
function makeStreetPlateTexture(street) {
  return makeTexture(512, 128, (context, width, height) => {
    context.fillStyle = '#12443c';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = 'rgba(242,246,238,.85)';
    context.lineWidth = 6;
    context.strokeRect(8, 8, width - 16, height - 16);
    context.fillStyle = '#f6f8f0';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = 'bold 54px Tahoma, Arial, sans-serif';
    context.fillText(street[0], width / 2, height * 0.4);
    context.font = 'bold 22px Arial, sans-serif';
    context.fillText(street[1], width / 2, height * 0.8);
  });
}
// White marble with soft grey veins, used by the Azadi monument.
function makeMarbleTexture() {
  return makeTexture(256, 256, (context, width, height) => {
    context.fillStyle = '#f1ede2';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = 'rgba(150,146,136,.35)';
    for (let i = 0; i < 26; i++) {
      context.lineWidth = 0.6 + Math.random() * 1.6;
      context.beginPath();
      let x = Math.random() * width, y = Math.random() * height;
      context.moveTo(x, y);
      for (let n = 0; n < 5; n++) {
        x += (Math.random() - 0.5) * 60; y += (Math.random() - 0.5) * 60;
        context.lineTo(x, y);
      }
      context.stroke();
    }
    spray(context, width, height, 1200, 0.06);
  }, 2, 2);
}
// Board-marked concrete for the Milad shaft.
function makeConcreteTexture() {
  return makeTexture(128, 256, (context, width, height) => {
    context.fillStyle = '#d6d1c7';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = 'rgba(110,106,98,.22)';
    context.lineWidth = 1;
    for (let y = 8; y < height; y += 12) {
      context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke();
    }
    for (let x = 0; x < width; x += 32) {
      context.beginPath(); context.moveTo(x, 0); context.lineTo(x, height); context.stroke();
    }
    spray(context, width, height, 1600, 0.1);
  }, 4, 6);
}

function makeFrondGeometry() {
  const geometry = new THREE.PlaneGeometry(1.1, 3.4, 1, 6);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, 1.7);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i);
    const t = THREE.MathUtils.clamp(z / 3.4, 0, 1);
    position.setY(i, -t * t * 1.25);
    position.setX(i, position.getX(i) * (1 - t * 0.6));
  }
  geometry.computeVertexNormals();
  return geometry;
}

const facadeMaterialCache = new Map();
function facadeMaterialFor(styleIndex, variant, repeatX, repeatY) {
  const key = `${styleIndex}|${variant}|${repeatX}|${repeatY}`;
  if (!facadeMaterialCache.has(key)) {
    const texture = makeFacadeTexture(styleIndex, variant);
    let facade;
    if (texture) {
      texture.repeat.set(repeatX, repeatY);
      facade = new THREE.MeshStandardMaterial({ map: texture, color: 0xffffff, roughness: 0.82, metalness: 0.03 });
    } else {
      facade = new THREE.MeshStandardMaterial({ color: FACADES[styleIndex].color, roughness: 0.88 });
    }
    facadeMaterialCache.set(key, facade);
  }
  return facadeMaterialCache.get(key);
}
const houseMaterialCache = new Map();
function houseMaterialFor(styleIndex) {
  if (!houseMaterialCache.has(styleIndex)) {
    const texture = makeHouseTexture(styleIndex);
    const facade = texture
      ? new THREE.MeshStandardMaterial({ map: texture, color: 0xffffff, roughness: 0.92 })
      : new THREE.MeshStandardMaterial({ color: FACADES[styleIndex].color, roughness: 0.88 });
    houseMaterialCache.set(styleIndex, facade);
  }
  return houseMaterialCache.get(styleIndex);
}

export function createWorld(scene) {
  const random = seeded(3271);
  const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.88, ...options });

  // ---- textures and shared materials
  const asphalt = new THREE.MeshStandardMaterial({ color: 0xdedfe0, roughness: 0.94, metalness: 0.05 });
  if (hasDom) {
    new THREE.TextureLoader().load('textures/asphalt.jpg', texture => {
      const image = texture.image;
      const canvas = document.createElement('canvas');
      const size = Math.min(1024, image.width || 1024);
      canvas.width = canvas.height = size;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0, size, size);
      context.globalCompositeOperation = 'screen';
      context.fillStyle = 'rgba(92,97,100,.62)';
      context.fillRect(0, 0, size, size);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(3, 70);
      map.anisotropy = 8;
      asphalt.map = map;
      asphalt.needsUpdate = true;
    });
  }
  const sidewalkTop = makeSidewalkTexture();
  const sidewalkMaterial = sidewalkTop
    ? new THREE.MeshStandardMaterial({ map: sidewalkTop, color: 0xd8d2c4, roughness: 0.92 })
    : material(0xbfb6a6);
  const curbMaterial = material(0x9e978a, { roughness: 0.95 });
  const grassTexture = makeGrassTexture();
  const grassMaterial = grassTexture
    ? new THREE.MeshStandardMaterial({ map: grassTexture, color: 0xa8b184, roughness: 1 })
    : material(0x668761);
  const roofTexture = makeRoofTexture();
  const roofMaterial = roofTexture
    ? new THREE.MeshStandardMaterial({ map: roofTexture, color: 0x9b9b96, roughness: 1 })
    : material(0x3d4245);
  const glassMaterial = material(0x2c4a54, { roughness: 0.12, metalness: 0.75 });
  const shopfrontMaterials = SHOPFRONT_LOOKS.map((look, variant) => {
    const texture = makeShopfrontTexture(variant);
    return texture
      ? new THREE.MeshStandardMaterial({
        map: texture, color: 0xffffff, roughness: 0.34, metalness: 0.18,
        emissive: 0x3a2a18, emissiveIntensity: 0.35,
      })
      : new THREE.MeshStandardMaterial({
        color: 0x2c3f45, roughness: 0.22, metalness: 0.45,
        emissive: 0x6b4a26, emissiveIntensity: 0.85,
      });
  });
  const awningTexture = makeAwningTexture();
  const awningMaterial = awningTexture
    ? new THREE.MeshStandardMaterial({
      map: awningTexture, color: 0xffffff, roughness: 0.85,
      emissive: 0xffffff, emissiveMap: awningTexture, emissiveIntensity: 0.14,
    })
    : material(0x9c5748, { roughness: 0.9, emissive: 0x2a1512 });
  const frameMaterial = material(0x2b3336, { roughness: 0.6 });
  const darkMetal = material(0x262d30, { roughness: 0.55, metalness: 0.4 });
  const greenMetal = material(0x2f4a3f, { roughness: 0.6, metalness: 0.3 });
  const chrome = material(0xbfc8c6, { roughness: 0.25, metalness: 0.85 });
  const barkMaterial = material(0x7a5c40, { roughness: 1 });
  const leafMaterial = material(0x4b7f4a, { roughness: 0.95 });
  const frondMaterial = material(0x3f7346, { roughness: 0.9, side: THREE.DoubleSide });
  const trunkMaterial = material(0x9a7a56, { roughness: 1 });

  // ---- ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), grassMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.3;
  ground.receiveShadow = true;
  scene.add(ground);

  const paintMaterial = new THREE.MeshStandardMaterial({ color: 0xf1e6cf, roughness: 0.85 });
  const dashMaterial = new THREE.MeshStandardMaterial({ color: 0xf6dcaa, roughness: 0.8 });

  // ---- roads
  const roadGroup = new THREE.Group();
  scene.add(roadGroup);
  const markings = [];
  for (let i = 0; i <= BLOCKS; i++) {
    const n = -HALF + i * CELL;
    for (let axis = 0; axis < 2; axis++) {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD, BLOCKS * CELL + ROAD), asphalt);
      road.rotation.x = -Math.PI / 2;
      if (axis) road.rotation.z = Math.PI / 2;
      road.position.set(axis ? 0 : n, 0.03 + axis * 0.001, axis ? n : 0);
      road.receiveShadow = true;
      roadGroup.add(road);
      for (let j = 0; j < BLOCKS; j++) {
        for (let k = 0; k < 5; k++) {
          const along = -HALF + j * CELL + ROAD / 2 + 5 + k * 12;
          markings.push({ x: axis ? along : n, z: axis ? n : along, axis });
        }
      }
    }
  }
  for (let i = 0; i <= BLOCKS; i++) {
    const n = -HALF + i * CELL;
    for (const side of [-1, 1]) {
      const alongZ = new THREE.Mesh(new THREE.PlaneGeometry(0.16, BLOCKS * CELL + ROAD), paintMaterial);
      alongZ.rotation.x = -Math.PI / 2;
      alongZ.position.set(n + side * (ROAD / 2 - 1), 0.05, 0);
      alongZ.receiveShadow = true; roadGroup.add(alongZ);
      const alongX = new THREE.Mesh(new THREE.PlaneGeometry(0.16, BLOCKS * CELL + ROAD), paintMaterial);
      alongX.rotation.x = -Math.PI / 2;
      alongX.rotation.z = Math.PI / 2;
      alongX.position.set(0, 0.055, n + side * (ROAD / 2 - 1));
      alongX.receiveShadow = true; roadGroup.add(alongX);
    }
  }
  // Painted road markings are flat: two triangles per mark instead of a twelve-triangle box.
  const flat = list => list.map(([x, y, z, sx, , sz, rotation = 0]) => [x, y, z, sx, 1, sz, rotation]);
  addInstances(scene, flatQuad, dashMaterial,
    flat(markings.map(v => [v.x, 0.06, v.z, v.axis ? 5 : 0.16, 0.015, v.axis ? 0.16 : 5])),
    { castShadow: false }
  );

  // Crossings, stop lines and manholes on every intersection.
  const crossings = [];
  const stopLines = [];
  for (let i = 0; i <= BLOCKS; i++) for (let j = 0; j <= BLOCKS; j++) {
    const x = -HALF + i * CELL, z = -HALF + j * CELL;
    for (const side of [-1, 1]) {
      for (let n = 0; n < 6; n++) {
        const offset = (n - 2.5) * 2.15;
        crossings.push([x + offset, 0.065, z + side * 11.5, 1.05, 0.02, 2.6], [x + side * 11.5, 0.065, z + offset, 2.6, 0.02, 1.05]);
      }
      stopLines.push([x + side * 14.2, 0.065, z, 3.6, 0.02, 0.4], [x, 0.065, z + side * 14.2, 0.4, 0.02, 3.6]);
    }
  }
  addInstances(scene, flatQuad, paintMaterial, flat(crossings), { castShadow: false });
  addInstances(scene, flatQuad, paintMaterial, flat(stopLines), { castShadow: false });

  const manholes = [];
  for (let i = 0; i <= BLOCKS; i++) for (let j = 0; j <= BLOCKS; j++) {
    manholes.push([-HALF + i * CELL + 3.2, 0.07, -HALF + j * CELL - 3.2, 0.9, 1, 0.9]);
    manholes.push([-HALF + i * CELL + CELL / 2, 0.07, -HALF + j * CELL + 3.2, 0.75, 1, 0.75]);
  }
  addInstances(scene, new THREE.CylinderGeometry(1, 1, 0.04, 16), material(0x3b4245, { roughness: 0.7, metalness: 0.3 }), manholes, { castShadow: false });

  // ---- block bookkeeping
  const buildings = [];
  const curbs = [];
  const sidewalkTops = [];
  const lawns = [];
  const parkTrees = [];
  const streetTrees = [];
  const cypresses = [];
  const palms = [];
  const benches = [];
  const bins = [];
  const hydrants = [];
  const planters = [];
  const lampPosts = [];
  const trafficPoles = [];
  const trafficHeads = [];
  const trafficLamps = [];
  const trafficMeta = [];
  const billboards = [];
  const awnings = [];
  const parapetItems = [];
  const acItems = [];
  const tankItems = [];
  const shopfrontItems = SHOPFRONT_LOOKS.map(() => []);
  const fasciaItems = [];
  const signItems = SHOP_SIGNS.map(() => []);
  const roofItems = [];
  const doorItems = [];
  const stepItems = [];
  const driveItems = [];
  const hedgeItems = [];
  const porchItems = [];
  const railingItems = [];
  const shelterRoofs = [];
  const shelterBacks = [];
  const kiosks = [];
  const pondTiles = [];
  const pathTiles = [];
  const plateItemsX = STREETS_X.map(() => []);
  const plateItemsZ = STREETS_Z.map(() => []);
  const platePoles = [];

  const towerMaterials = [0, 1, 2].map(variant => {
    const texture = makeTowerTexture(variant);
    if (!texture) return material([0x8fa0a4, 0x9a9386, 0x7f9298][variant], { roughness: 0.45, metalness: 0.3 });
    return new THREE.MeshStandardMaterial({ map: texture, color: 0xffffff, roughness: 0.42, metalness: 0.25 });
  });
  const sidingTexture = makeSidingTexture();
  const sidingMaterials = FACADES.slice(0, 3).map(style => sidingTexture
    ? new THREE.MeshStandardMaterial({ map: sidingTexture, color: style.color, roughness: 0.92 })
    : material(style.color));
  const signMaterials = SHOP_SIGNS.map(sign => {
    const texture = makeSignTexture(sign);
    return new THREE.MeshBasicMaterial({
      color: 0xffffff, map: texture || null, toneMapped: false,
      transparent: true, opacity: 1,
    });
  });
  if (!hasDom) signMaterials.forEach(signMaterial => signMaterial.color.set(0x2b3a38));
  const plateMaterialFor = street => {
    const texture = makeStreetPlateTexture(street);
    return new THREE.MeshBasicMaterial({
      map: texture || null, color: texture ? 0xffffff : 0x1d3a34,
      toneMapped: false, side: THREE.DoubleSide, transparent: true,
    });
  };
  const plateMaterialsX = STREETS_X.map(plateMaterialFor);
  const plateMaterialsZ = STREETS_Z.map(plateMaterialFor);

  // Three special blocks: two landmarks and three parks.
  const landmarkBlocks = new Set(['2,2', '1,6']);
  const parkBlocks = new Set(['1,1', '7,2', '8,7']);

  let signIndex = 0;
  for (let bx = 0; bx < BLOCKS; bx++) for (let bz = 0; bz < BLOCKS; bz++) {
    const x = -HALF + (bx + 0.5) * CELL, z = -HALF + (bz + 0.5) * CELL;
    curbs.push([x, 0.15, z, CELL - ROAD, 0.3, CELL - ROAD]);
    sidewalkTops.push([x, 0.31, z, CELL - ROAD - 0.12, 0.04, CELL - ROAD - 0.12]);
    const key = `${bx},${bz}`;

    // Name blades on every corner: one for each avenue that meets here.
    platePoles.push([x - CELL / 2 + 7, 1.8, z - CELL / 2 + 7, 1, 1, 1]);
    plateItemsZ[bz].push([x - CELL / 2 + 7, 3.35, z - CELL / 2 + 6.1, 3.8, 0.95, 1, 0]);
    plateItemsX[bx].push([x - CELL / 2 + 8.3, 3.95, z - CELL / 2 + 7, 3.8, 0.95, 1, Math.PI / 2]);

    if (parkBlocks.has(key)) {
      lawns.push([x, 0.37, z, CELL - ROAD - 3, 0.06, CELL - ROAD - 3]);
      pondTiles.push([x, 0.45, z, 26, 0.08, 16]);
      for (let i = 0; i < 4; i++) pathTiles.push([x + (i % 2 ? 10 : -10), 0.4, z + (i < 2 ? 16 : -16), 30, 0.05, 5]);
      for (let i = 0; i < 16; i++) parkTrees.push([x + (random() - 0.5) * 60, z + (random() - 0.5) * 60, 0.9 + random() * 0.6]);
      for (let i = 0; i < 12; i++) cypresses.push([x + (random() - 0.5) * 62, z + (random() - 0.5) * 62, 0.8 + random() * 0.5]);
      benches.push([x - 16, z - 12, 0], [x + 16, z + 12, Math.PI / 2], [x + 14, z - 18, 0], [x - 14, z + 20, Math.PI / 2]);
      lampPosts.push([x - 22, 0, z + 22], [x + 22, 0, z - 22], [x - 22, 0, z - 22], [x + 22, 0, z + 22]);
      continue;
    }
    if (landmarkBlocks.has(key)) {
      // The monuments stand on their own plaza; no lots and no shops here.
      lawns.push([x, 0.33, z, CELL - ROAD - 2, 0.04, CELL - ROAD - 2]);
      for (let i = 0; i < 10; i++) cypresses.push([x + (random() - 0.5) * 64, z + (random() - 0.5) * 64, 0.9 + random() * 0.4]);
      continue;
    }

    const north = bz <= 1;
    const south = bz >= 8;
    const downtown = bx >= 3 && bx <= 6 && bz >= 3 && bz <= 5;
    const residential = north || bx === 0 || bx === BLOCKS - 1 || bz === BLOCKS - 1;
    if (residential) lawns.push([x, 0.335, z, CELL - ROAD - 1.2, 0.03, CELL - ROAD - 1.2]);

    for (let lot = 0; lot < 2; lot++) {
      let w, d, px, pz, height;
      if (residential) {
        w = 15 + random() * 6; d = 17 + random() * 6;
        px = x + (lot ? 19 : -19); pz = z + (random() - 0.5) * 8;
        height = 5 + random() * 4;
      } else if (downtown) {
        w = 26 + random() * 6; d = 38 + random() * 8;
        px = x + (lot ? 21 : -21); pz = z + (random() - 0.5) * 6;
        height = 46 + Math.floor(random() * 8) * 8;
      } else if (south) {
        w = 21 + random() * 5; d = 32 + random() * 10;
        px = x + (lot ? 20 : -20); pz = z + (random() - 0.5) * 6;
        height = 7 + Math.floor(random() * 4) * 3;
      } else {
        w = 22 + random() * 7; d = 32 + random() * 12;
        px = x + (lot ? 21 : -21); pz = z + (random() - 0.5) * 6;
        height = 14 + Math.floor(random() * 6) * 4;
      }
      const b = { x: px, z: pz, w, d, h: height };
      buildings.push(b);
      let facadeMaterial, sidingMaterial;
      if (downtown) {
        facadeMaterial = towerMaterials[(bx + bz + lot) % towerMaterials.length];
      } else {
        const styleIndex = (bx * 3 + bz * 5 + lot) % (residential ? 3 : FACADES.length);
        if (residential) {
          facadeMaterial = houseMaterialFor(styleIndex);
          sidingMaterial = sidingMaterials[styleIndex];
        } else {
          facadeMaterial = facadeMaterialFor(styleIndex, (bx + bz + lot) % 2, Math.max(1, Math.round(w / 9)), Math.max(1, Math.round(height / 11)));
        }
      }
      const geometry = new THREE.BoxGeometry(w, height, d);
      const frontIndex = lot === 0 ? 1 : 0;
      const mesh = new THREE.Mesh(geometry, residential
        ? [0, 1, 2, 3, 4, 5].map(i => i === 2 || i === 3 ? roofMaterial : i === frontIndex ? facadeMaterial : sidingMaterial)
        : [facadeMaterial, facadeMaterial, roofMaterial, roofMaterial, facadeMaterial, facadeMaterial]);
      mesh.position.set(px, height / 2 + 0.3, pz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);

      if (residential) {
        roofItems.push([px, height + 0.3 + 1.15, pz, w + 1.5, 2.3, d + 1.5]);
        const facing = lot === 0 ? -1 : 1;
        const front = px + facing * (w / 2);
        doorItems.push([front + facing * 0.08, 1.35, pz + 1.4, 0.14, 2.1, 1.05]);
        stepItems.push([front + facing * 0.55, 0.36, pz + 1.4, 1.05, 0.18, 1.9]);
        porchItems.push([front + facing * 0.75, 2.75, pz + 1.4, 1.7, 0.16, 4.2]);
        driveItems.push([px + facing * (w / 2 + 3.1), 0.33, pz - 1.4, 6.4, 0.08, 3.4]);
        hedgeItems.push([x + (lot ? 30 : -30), 0.72, pz - 2, 1.0, 0.9, 17]);
        acItems.push([px - 1.5, height + 0.75, pz - d / 2 + 2.4, 1.1, 0.65, 0.85]);
        if (random() < 0.6) cypresses.push([px + facing * (w / 2 + 2.4), pz + 4.4, 0.7 + random() * 0.35]);
        continue;
      }

      const parapetY = height + 0.62;
      parapetItems.push(
        [px, parapetY, pz + d / 2, w, 0.55, 0.4],
        [px, parapetY, pz - d / 2, w, 0.55, 0.4],
        [px + w / 2, parapetY, pz, 0.4, 0.55, d],
        [px - w / 2, parapetY, pz, 0.4, 0.55, d]
      );
      for (let n = 0; n < 3; n++) {
        const rx = px + (random() - 0.5) * (w - 5), rz = pz + (random() - 0.5) * (d - 5);
        acItems.push([rx, height + 0.85, rz, 1.6 + random(), 0.8, 1.6 + random()]);
      }
      if (height > 14 && random() < 0.75) tankItems.push([px + (random() - 0.5) * 6, height + 2.2, pz + (random() - 0.5) * 6, 1.1, 2.2, 1.1]);

      // Ground-floor shops face the nearest street on the x axis.
      const facing = lot === 0 ? -1 : 1;
      const sideWall = px + facing * (w / 2 + 0.16);
      const shopSeed = (bx * 7 + bz * 3 + lot * 5) % 6;
      const shopfrontLook = shopSeed === 5 ? 3 : shopSeed % 3;
      shopfrontItems[shopfrontLook].push([sideWall, 1.7, pz, 0.4, 2.8, d - 2.4]);
      fasciaItems.push([px + facing * (w / 2 + 0.2), 3.55, pz, 0.5, 0.9, d - 1.4]);
      if (lot === 0) {
        const style = signIndex++ % signMaterials.length;
        signItems[style].push([px + facing * (w / 2 + 0.47), 3.56, pz, 5.8, 1.2, 1, facing > 0 ? Math.PI / 2 : -Math.PI / 2]);
      }
      if (random() < 0.72) {
        awnings.push([px + facing * (w / 2 + 0.72), 2.94, pz, Math.min(d - 2, 11), 0.14, 1.5, Math.PI / 2]);
      }
      if (height >= 25) {
        const towerHeight = 8 + random() * 14;
        const tower = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, towerHeight, d * 0.62),
          [facadeMaterial, facadeMaterial, roofMaterial, roofMaterial, facadeMaterial, facadeMaterial]);
        tower.position.set(px, height + 0.3 + towerHeight / 2, pz);
        tower.castShadow = true; tower.receiveShadow = true;
        scene.add(tower);
      }
      if (bx % 3 === 1 && lot === 1 && bz % 2 === 0) {
        billboards.push([px, height + 0.3, pz, bx + bz, facing]);
      }
    }

    // Street furniture along the block edges.
    for (let n = 0; n < 3; n++) {
      const side = random() < 0.5 ? -1 : 1;
      const along = (random() - 0.5) * 50;
      const edge = side > 0 ? CELL / 2 - ROAD / 2 : -(CELL / 2 - ROAD / 2);
      if (random() < 0.5) benches.push([x + along, z + edge - side * 1.6, side > 0 ? Math.PI : 0]);
      benches.push([x + edge - side * 1.6, z + along, side > 0 ? -Math.PI / 2 : Math.PI / 2]);
    }
    for (let n = 0; n < 4; n++) {
      const side = random() < 0.5 ? -1 : 1;
      const along = (random() - 0.5) * 46;
      const edge = side * (CELL / 2 - ROAD / 2 - 1.4);
      bins.push([x + along, z + edge], [x + edge, z + along]);
    }
    for (let n = 0; n < 3; n++) {
      hydrants.push([x + (random() - 0.5) * 46, z + (random() < 0.5 ? 1 : -1) * (CELL / 2 - ROAD / 2 - 2.2)]);
      planters.push([x + (random() < 0.5 ? 1 : -1) * (CELL / 2 - ROAD / 2 - 2.4), z + (random() - 0.5) * 46]);
    }
    for (let n = 0; n < 4; n++) {
      const side = random() < 0.5 ? -1 : 1;
      const along = (random() - 0.5) * 60;
      streetTrees.push([x + along, z + side * (CELL / 2 - ROAD / 2 - 3.4), 0.85 + random() * 0.5]);
      streetTrees.push([x + side * (CELL / 2 - ROAD / 2 - 3.4), z + along, 0.85 + random() * 0.5]);
    }
    lampPosts.push([x - 28, 0, z - 28], [x + 28, 0, z + 28], [x - 28, 0, z + 28], [x + 28, 0, z - 28]);

    // Green railings and a bus shelter on blocks that touch the two main avenues.
    if (bx === 4 || bz === 4 || bx === 5 || bz === 5) {
      const edgeX = bx === 4 ? CELL / 2 - ROAD / 2 - 1.1 : -(CELL / 2 - ROAD / 2 - 1.1);
      if (bx === 4 || bx === 5) {
        for (let n = -3; n <= 3; n++) railingItems.push([x + edgeX, 0.85, z + n * 14, 0.1, 0.9, 11]);
      }
      if (bz === 4 || bz === 5) {
        const edgeZ = bz === 4 ? CELL / 2 - ROAD / 2 - 1.1 : -(CELL / 2 - ROAD / 2 - 1.1);
        for (let n = -3; n <= 3; n++) railingItems.push([x + n * 14, 0.85, z + edgeZ, 11, 0.9, 0.1]);
      }
    }
    if (random() < 0.35) {
      const side = random() < 0.5 ? -1 : 1;
      const edge = side * (CELL / 2 - ROAD / 2 - 2.6);
      shelterRoofs.push([x + (random() - 0.5) * 40, 2.9, z + edge, 7, 0.16, 2.6]);
      shelterBacks.push([x + (random() - 0.5) * 40, 1.8, z + edge - side * 1.2, 6.4, 2.2, 0.1]);
    }
    if (random() < 0.4) {
      const side = random() < 0.5 ? -1 : 1;
      kiosks.push([x + side * (CELL / 2 - ROAD / 2 - 3), 1.1, z + (random() - 0.5) * 40, 2.4, 2.2, 2.4]);
    }
  }

  shopfrontMaterials.forEach((shopMaterial, variant) => {
    addInstances(scene, unitBox, shopMaterial, shopfrontItems[variant]);
  });
  addInstances(scene, unitBox, material(0x3d4547, { roughness: 0.7 }), fasciaItems);
  signItems.forEach((items, style) => {
    addInstances(scene, new THREE.PlaneGeometry(1, 1), signMaterials[style], items, { castShadow: false });
  });
  addInstances(scene, unitBox, material(0xd9c8b1, { roughness: 0.95 }), parapetItems);
  addInstances(scene, unitBox, darkMetal, acItems);
  addInstances(scene, unitCylinder, material(0x8e8c85, { roughness: 0.7 }), tankItems);

  // Sidewalk slabs, lawns, parks.
  addInstances(scene, unitBox, curbMaterial, curbs);
  addInstances(scene, unitBox, sidewalkMaterial, sidewalkTops, { castShadow: false });
  addInstances(scene, unitBox, grassMaterial, lawns, { castShadow: false });
  addInstances(scene, unitBox, material(0x3d6f78, { roughness: 0.15, metalness: 0.4 }), pondTiles, { castShadow: false });
  addInstances(scene, unitBox, material(0xc9c0ab, { roughness: 0.95 }), pathTiles, { castShadow: false });

  // Street-name blades on corner poles.
  const plateGeometry = new THREE.PlaneGeometry(1, 1);
  plateItemsX.forEach((items, index) => {
    addInstances(scene, plateGeometry, plateMaterialsX[index], items, { castShadow: false });
  });
  plateItemsZ.forEach((items, index) => {
    addInstances(scene, plateGeometry, plateMaterialsZ[index], items, { castShadow: false });
  });
  addInstances(scene, new THREE.CylinderGeometry(0.09, 0.11, 3.6, 6), darkMetal, platePoles);

  // Railings, bus shelters and newspaper kiosks.
  addInstances(scene, unitBox, greenMetal, railingItems);
  addInstances(scene, unitBox, darkMetal, shelterRoofs);
  addInstances(scene, unitBox, material(0x86a5a8, { roughness: 0.2, metalness: 0.5, transparent: true, opacity: 0.6 }), shelterBacks);
  addInstances(scene, unitBox, material(0x2f5a6b, { roughness: 0.6 }), kiosks);

  const awningMesh = addInstances(scene, unitBox, awningMaterial, awnings);
  if (awningMesh) {
    const tint = new THREE.Color();
    const cloths = [0xc4533f, 0x3d7f76, 0xd8a24c, 0x74864f, 0xa9603f, 0x6f7f96];
    awnings.forEach((item, index) => {
      tint.setHex(cloths[Math.round(item[0] * 3 + item[2] * 5 + index) % cloths.length]);
      awningMesh.setColorAt(index, tint);
    });
    if (awningMesh.instanceColor) awningMesh.instanceColor.needsUpdate = true;
  }

  // Suburban houses: hip roofs, porches, doors, drives and hedges.
  const roofGeometry = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
  roofGeometry.rotateY(Math.PI / 4);
  const houseRoofs = addInstances(scene, roofGeometry, material(0x8c4a37, { roughness: 0.95 }), roofItems);
  if (houseRoofs) {
    const tint = new THREE.Color();
    const roofShades = [0xa1553f, 0x7e4536, 0x9a6a4b, 0x6f5045];
    roofItems.forEach((item, index) => {
      tint.setHex(roofShades[(Math.round(item[0] * 3 + item[2] * 7) + index) % roofShades.length]);
      houseRoofs.setColorAt(index, tint);
    });
    if (houseRoofs.instanceColor) houseRoofs.instanceColor.needsUpdate = true;
  }
  addInstances(scene, unitBox, material(0xefe6d4, { roughness: 0.9 }), porchItems);
  addInstances(scene, unitBox, material(0x6b4530, { roughness: 0.8 }), doorItems);
  addInstances(scene, unitBox, material(0xbab4a7, { roughness: 0.95 }), stepItems, { castShadow: false });
  addInstances(scene, unitBox, material(0x8c8c85, { roughness: 0.95 }), driveItems, { castShadow: false });
  addInstances(scene, unitBox, material(0x456a3d, { roughness: 1 }), hedgeItems);

  // Trees: broad plane trees, cypresses and palms.
  const allTrees = parkTrees.concat(streetTrees);
  const treeTrunks = allTrees.map(([x, z, s]) => [x, 1.7 * s, z, s, 3.4 * s, s]);
  const treeCrowns = [];
  const crownColors = [];
  allTrees.forEach(([x, z, s]) => {
    treeCrowns.push([x, 4.4 * s, z, 2.5 * s, 2.2 * s, 2.5 * s]);
    treeCrowns.push([x - 0.9 * s, 4.0 * s, z + 0.5 * s, 1.7 * s, 1.5 * s, 1.7 * s]);
    treeCrowns.push([x + 0.8 * s, 4.9 * s, z - 0.4 * s, 1.5 * s, 1.4 * s, 1.5 * s]);
    crownColors.push(0.84 + Math.random() * 0.2, 0.72 + Math.random() * 0.18, 0.92 + Math.random() * 0.2);
  });
  addInstances(scene, new THREE.CylinderGeometry(0.22, 0.34, 1, 6), barkMaterial, treeTrunks);
  const crowns = addInstances(scene, unitIco, leafMaterial, treeCrowns);
  if (crowns) {
    const tint = new THREE.Color();
    crownColors.forEach((value, index) => {
      tint.setRGB(value * 0.46, value * 0.72, value * 0.4);
      crowns.setColorAt(index, tint);
    });
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  }
  addInstances(scene, new THREE.ConeGeometry(0.95, 4.6, 8), material(0x2f5a38, { roughness: 1 }),
    cypresses.map(([x, z, s]) => [x, 0.8 + 2.3 * s, z, s, s, s]));

  for (let i = 0; i < BLOCKS; i++) for (let j = 0; j < BLOCKS; j++) {
    if ((i + j) % 2) continue;
    palms.push([-HALF + i * CELL + ROAD / 2 + 2, -HALF + j * CELL + CELL / 2]);
    palms.push([-HALF + i * CELL + CELL / 2, -HALF + j * CELL + ROAD / 2 + 2]);
  }
  const palmTrunkItems = palms.map(([x, z]) => [x, 3.2, z, 1, 1, 1]);
  addInstances(scene, new THREE.CylinderGeometry(0.2, 0.42, 6.4, 7), trunkMaterial, palmTrunkItems);
  const frondGeometry = makeFrondGeometry();
  const frondItems = [];
  palms.forEach(([x, z]) => {
    const phase = Math.random() * Math.PI * 2;
    for (let n = 0; n < 8; n++) frondItems.push([x, 6.3, z, 1, 1, 1, phase + n * Math.PI / 4]);
  });
  addInstances(scene, frondGeometry, frondMaterial, frondItems, { castShadow: false });

  // Street lamps.
  const lampPostItems = lampPosts.map(([x, , z]) => [x, 3.1, z, 1, 1, 1]);
  addInstances(scene, new THREE.CylinderGeometry(0.11, 0.16, 6.2, 6), darkMetal, lampPostItems);
  const lampArmItems = lampPosts.map(([x, , z]) => {
    const toward = Math.atan2(-x, -z);
    return [x + Math.sin(toward) * 0.9, 6.1, z + Math.cos(toward) * 0.9, 0.16, 0.16, 2, toward];
  });
  addInstances(scene, unitBox, darkMetal, lampArmItems);
  const lampHeadItems = lampPosts.map(([x, , z]) => {
    const toward = Math.atan2(-x, -z);
    return [x + Math.sin(toward) * 1.75, 6.02, z + Math.cos(toward) * 1.75, 0.55, 0.22, 0.95, toward];
  });
  addInstances(scene, unitBox, material(0x39413f, { roughness: 0.6, metalness: 0.4 }), lampHeadItems);
  const glowMaterial = new THREE.MeshBasicMaterial({ color: 0xffe3ad, transparent: true, opacity: 0.85, toneMapped: false });
  addInstances(scene, unitBulb, glowMaterial, lampHeadItems.map(v => [v[0], 5.9, v[2], 0.24, 0.16, 0.44]), { castShadow: false });

  // Traffic lights.
  for (let i = 0; i <= BLOCKS; i++) for (let j = 0; j <= BLOCKS; j++) {
    const x = -HALF + i * CELL, z = -HALF + j * CELL;
    const px = x + 11.6, pz = z + 11.6;
    trafficPoles.push([px, 2.6, pz, 1, 1, 1]);
    trafficHeads.push([px, 4.9, pz, 0.5, 1.4, 0.38]);
    for (let slot = 0; slot < 3; slot++) {
      trafficLamps.push([px, 5.35 - slot * 0.42, pz + 0.22, 0.13, 0.13, 0.13]);
      trafficMeta.push({ index: (i * 7 + j) % 2, slot });
    }
  }
  addInstances(scene, new THREE.CylinderGeometry(0.1, 0.14, 5.2, 6), darkMetal, trafficPoles);
  addInstances(scene, unitBox, frameMaterial, trafficHeads);
  const lampInstanceMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const signalMesh = addInstances(scene, unitBulb, lampInstanceMaterial, trafficLamps, { castShadow: false, receiveShadow: false });
  const signalColor = new THREE.Color();
  function paintSignals(time) {
    if (!signalMesh) return;
    const phase = Math.floor(time / 4) % 3;
    trafficMeta.forEach((meta, index) => {
      const active = (meta.slot + (meta.index ? 1 : 0)) % 3 === phase;
      if (!active) signalColor.setHex(meta.slot === 0 ? 0x2c1210 : meta.slot === 1 ? 0x2a2110 : 0x0f2a18);
      else signalColor.setHex(meta.slot === 0 ? 0xff3b2c : meta.slot === 1 ? 0xffb02a : 0x3bff86);
      signalMesh.setColorAt(index, signalColor);
    });
    if (signalMesh.instanceColor) signalMesh.instanceColor.needsUpdate = true;
  }
  paintSignals(0);

  // Benches, bins, hydrants and planters.
  const benchSeats = benches.map(([x, z, rotation]) => [x, 0.62, z, 2.2, 0.16, 0.6, rotation]);
  const benchBacks = benches.map(([x, z, rotation]) => [x, 0.98, z - Math.cos(rotation) * 0.26, 2.2, 0.6, 0.12, rotation]);
  const benchLegs = [];
  benches.forEach(([x, z, rotation]) => {
    for (const offset of [-0.8, 0.8]) {
      benchLegs.push([x + Math.cos(rotation) * offset, 0.42, z - Math.sin(rotation) * offset, 0.14, 0.4, 0.5, rotation]);
    }
  });
  addInstances(scene, unitBox, material(0x8a6242, { roughness: 0.85 }), benchSeats);
  addInstances(scene, unitBox, material(0x8a6242, { roughness: 0.85 }), benchBacks);
  addInstances(scene, unitBox, darkMetal, benchLegs);
  addInstances(scene, new THREE.CylinderGeometry(0.42, 0.34, 1.1, 10), material(0x35514a, { roughness: 0.7 }), bins.map(([x, z]) => [x, 0.55, z, 1, 1, 1]));
  addInstances(scene, new THREE.CylinderGeometry(0.18, 0.24, 0.8, 8), material(0xb03a30, { roughness: 0.6 }), hydrants.map(([x, z]) => [x, 0.45, z, 1, 1, 1]));
  addInstances(scene, unitBox, material(0xa1917a, { roughness: 0.95 }), planters.map(([x, z]) => [x, 0.5, z, 1.4, 0.55, 1.4]));
  addInstances(scene, unitIco, material(0x53804d, { roughness: 1 }), planters.map(([x, z]) => [x, 0.95, z, 0.75, 0.6, 0.75]), { castShadow: false });

  // Rooftop billboards.
  billboards.forEach(([x, roofY, z, seed, facing]) => {
    const texture = makeBillboardTexture(
      seed % 3 === 0 ? 'AZADI 24' : seed % 3 === 1 ? 'ALBORZ' : 'TEHRAN',
      seed % 3 === 0 ? 'TEHRAN CITY' : seed % 3 === 1 ? 'MOUNTAIN VIEW' : 'OPEN ALL NIGHT',
      seed % 2 ? '#1e4b62' : '#7a2f4b',
      seed % 2 ? '#f0a854' : '#2c7a8f'
    );
    const boardY = roofY + 6.4;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.8),
      new THREE.MeshBasicMaterial({ map: texture || null, color: texture ? 0xffffff : 0x33565f, toneMapped: false, side: THREE.DoubleSide }));
    const facingAngle = facing > 0 ? Math.PI / 2 : -Math.PI / 2;
    board.position.set(x, boardY, z);
    board.rotation.y = facingAngle;
    board.castShadow = true;
    scene.add(board);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(10.2, 5.2, 0.2), darkMetal);
    frame.position.set(x - facing * 0.2, boardY, z);
    frame.rotation.y = facingAngle;
    scene.add(frame);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, boardY - roofY, 0.22), darkMetal);
      post.position.set(x, (boardY + roofY) / 2 - 1.4, z + side * 3.8);
      post.castShadow = true;
      scene.add(post);
    }
  });

  // ---------- landmarks ----------
  const marbleTexture = makeMarbleTexture();
  const marbleMaterial = new THREE.MeshStandardMaterial({
    map: marbleTexture || null, color: marbleTexture ? 0xf4f0e6 : 0xefe9dc, roughness: 0.5, metalness: 0.05,
  });
  const concreteTexture = makeConcreteTexture();
  const concreteMaterial = new THREE.MeshStandardMaterial({
    map: concreteTexture || null, color: concreteTexture ? 0xd9d4ca : 0xcdc8bf, roughness: 0.78,
  });

  // Milad Tower: octagonal shaft, three-pod head and a tall antenna mast.
  {
    const miladX = -HALF + 2.5 * CELL, miladZ = -HALF + 2.5 * CELL;
    const tower = new THREE.Group();
    tower.position.set(miladX, 0, miladZ);
    scene.add(tower);
    addMesh(tower, new THREE.CylinderGeometry(31, 34, 3, 24), material(0xbdb6a8, { roughness: 0.9 }), 0, 1.5, 0);
    addMesh(tower, new THREE.CylinderGeometry(24, 27, 12, 24), concreteMaterial, 0, 9, 0);
    addMesh(tower, new THREE.CylinderGeometry(25, 26, 1.2, 24), material(0x4a5c63, { roughness: 0.3, metalness: 0.6 }), 0, 15.2, 0);
    addMesh(tower, new THREE.CylinderGeometry(15.5, 22, 14, 8), concreteMaterial, 0, 18, 0);
    addMesh(tower, new THREE.CylinderGeometry(6.4, 14, 96, 8), concreteMaterial, 0, 74, 0);
    // Three flared pods under the observation deck.
    const podY = 122;
    addMesh(tower, new THREE.CylinderGeometry(17, 13, 7, 16), concreteMaterial, 0, podY, 0);
    addMesh(tower, new THREE.CylinderGeometry(19.5, 19.5, 3.2, 16), material(0x9fb4ba, { roughness: 0.2, metalness: 0.6 }), 0, podY + 5, 0);
    addMesh(tower, new THREE.CylinderGeometry(20.5, 20.5, 1.4, 16), concreteMaterial, 0, podY + 7.2, 0);
    addMesh(tower, new THREE.CylinderGeometry(18.5, 21, 5.6, 16), concreteMaterial, 0, podY + 10.4, 0);
    addMesh(tower, new THREE.CylinderGeometry(16, 18.5, 4.2, 16), material(0x8aa3ad, { roughness: 0.18, metalness: 0.65 }), 0, podY + 15, 0);
    addMesh(tower, new THREE.CylinderGeometry(9, 16, 6, 16), concreteMaterial, 0, podY + 19.6, 0);
    addMesh(tower, new THREE.CylinderGeometry(2.2, 5.6, 20, 10), concreteMaterial, 0, podY + 32, 0);
    addMesh(tower, new THREE.CylinderGeometry(0.5, 2.2, 24, 8), material(0xb7c6cb, { roughness: 0.35, metalness: 0.7 }), 0, podY + 54, 0);
    addMesh(tower, new THREE.CylinderGeometry(0.14, 0.5, 16, 6), chrome, 0, podY + 74, 0);
    const flightMaterial = new THREE.MeshBasicMaterial({ color: 0xff5a3c, toneMapped: false });
    addMesh(tower, unitSphere, flightMaterial, 0, podY + 82, 0).scale.set(0.7, 0.7, 0.7);
    // Eight angled fins that tie the head into the shaft.
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 26, 2.4), concreteMaterial);
      fin.position.set(Math.cos(angle) * 11, 108, Math.sin(angle) * 11);
      fin.rotation.y = -angle;
      fin.rotation.z = 0.28;
      fin.castShadow = true;
      tower.add(fin);
    }
    // Entrance canopy and flag poles around the plaza.
    addMesh(tower, new THREE.BoxGeometry(26, 5, 16), material(0x2f3f45, { roughness: 0.4, metalness: 0.4 }), 0, 2.5, 34);
    for (let i = 0; i < 6; i++) {
      const angle = -Math.PI / 2 + (i - 2.5) * 0.32;
      const pole = addMesh(tower, new THREE.CylinderGeometry(0.12, 0.12, 12, 6), chrome,
        Math.cos(angle) * 40, 6, Math.sin(angle) * 40);
      pole.castShadow = false;
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.9),
        new THREE.MeshStandardMaterial({ color: i % 2 ? 0xf2f2ee : 0x2f7a56, roughness: 0.9, side: THREE.DoubleSide }));
      flag.position.set(Math.cos(angle) * 40 + 1.7, 10.9, Math.sin(angle) * 40);
      flag.rotation.y = Math.PI / 4;
      tower.add(flag);
    }
    buildings.push({ x: miladX, z: miladZ, w: 62, d: 62, h: 12 });
    lampPosts.push([miladX - 30, 0, miladZ + 30], [miladX + 30, 0, miladZ - 30]);
  }

  // Azadi Tower: white marble arch with two side openings on a square plinth.
  {
    const azadiX = -HALF + 1.5 * CELL, azadiZ = -HALF + 6.5 * CELL;
    const tower = new THREE.Group();
    tower.position.set(azadiX, 0, azadiZ);
    scene.add(tower);
    addMesh(tower, new THREE.BoxGeometry(70, 1.6, 40), material(0xd8d2c2, { roughness: 0.95 }), 0, 0.8, 0);
    addMesh(tower, new THREE.BoxGeometry(62, 1.4, 34), material(0xe6e1d4, { roughness: 0.9 }), 0, 2.2, 0);

    // Pointed shoulders over a wide opening, the way the Azadi arch reads.
    const arch = new THREE.Shape();
    const half = 23, top = 40;
    arch.moveTo(-half, -3);
    arch.lineTo(-half, top * 0.56);
    arch.bezierCurveTo(-half * 0.78, top + 4, -half * 0.3, top + 8, 0, top + 9);
    arch.bezierCurveTo(half * 0.3, top + 8, half * 0.78, top + 4, half, top * 0.56);
    arch.lineTo(half, -3);
    arch.closePath();
    const opening = new THREE.Path();
    const inner = 12, innerTop = 27;
    opening.moveTo(-inner, 0);
    opening.lineTo(-inner, innerTop * 0.52);
    opening.bezierCurveTo(-inner * 0.8, innerTop + 2, -inner * 0.3, innerTop + 5, 0, innerTop + 5.5);
    opening.bezierCurveTo(inner * 0.3, innerTop + 5, inner * 0.8, innerTop + 2, inner, innerTop * 0.52);
    opening.lineTo(inner, 0);
    opening.closePath();
    arch.holes.push(opening);
    for (const side of [-1, 1]) {
      const window = new THREE.Path();
      const wx = side * 17.5;
      window.moveTo(wx - 3, 12);
      window.lineTo(wx - 3, 20);
      window.quadraticCurveTo(wx - 3, 26, wx, 27);
      window.quadraticCurveTo(wx + 3, 26, wx + 3, 20);
      window.lineTo(wx + 3, 12);
      window.closePath();
      arch.holes.push(window);
    }
    const archGeometry = new THREE.ExtrudeGeometry(arch, {
      depth: 13, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.5, bevelSegments: 2, curveSegments: 18,
    });
    archGeometry.translate(0, 0, -6.5);
    const archMesh = new THREE.Mesh(archGeometry, marbleMaterial);
    archMesh.position.y = 2.9;
    archMesh.castShadow = true;
    archMesh.receiveShadow = true;
    tower.add(archMesh);
    // Pool and steps in front of the monument.
    addMesh(tower, new THREE.BoxGeometry(30, 0.5, 9), material(0x3d7280, { roughness: 0.12, metalness: 0.45 }), 0, 1.6, 24);
    addMesh(tower, new THREE.BoxGeometry(64, 0.4, 1.6), material(0xded8c8, { roughness: 0.95 }), 0, 2.9, -18);
    buildings.push({ x: azadiX, z: azadiZ, w: 50, d: 22, h: 44 });
  }

  // Tabiat-style footbridge: a light deck on splayed legs, over Dolat street
  // beside the big park in the north-east.
  {
    const bridgeX = HALF - 2.5 * CELL, bridgeZ = -HALF + 2 * CELL;
    const bridge = new THREE.Group();
    bridge.position.set(bridgeX, 0, bridgeZ);
    scene.add(bridge);
    const deckMaterial = material(0xa39d90, { roughness: 0.8 });
    const legMaterial = material(0xb5afa2, { roughness: 0.75 });
    addMesh(bridge, new THREE.BoxGeometry(8, 0.8, 72), deckMaterial, 0, 11.6, 0);
    for (const side of [-1, 1]) {
      addMesh(bridge, new THREE.BoxGeometry(0.35, 0.7, 72), material(0x9a9488, { roughness: 0.8 }), side * 4, 10.9, 0);
      addMesh(bridge, new THREE.BoxGeometry(0.25, 1.1, 72), greenMetal, side * 4.05, 12.5, 0);
      addMesh(bridge, new THREE.BoxGeometry(0.16, 0.16, 72), chrome, side * 4.05, 13.05, 0);
      for (const end of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(1.4, 17, 1.4), legMaterial);
        leg.position.set(side * 6.6, 6.2, end * 26);
        leg.rotation.z = side * 0.34;
        leg.rotation.x = end * -0.22;
        leg.castShadow = true;
        leg.receiveShadow = true;
        bridge.add(leg);
      }
    }
    // Planters along the deck, as on the real bridge.
    for (let i = -3; i <= 3; i++) {
      addMesh(bridge, new THREE.BoxGeometry(2.4, 0.7, 3.2), material(0x4c6b46, { roughness: 1 }), 2.9, 12.35, i * 9);
    }
  }

  // ---------- sky, clouds, Alborz mountains
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      zenithColor: { value: SKY.zenith.clone() },
      horizonColor: { value: SKY.horizon.clone() },
      sunColor: { value: SKY.sun.clone() },
      sunDirection: { value: SUN_DIRECTION.clone() },
    },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 zenithColor; uniform vec3 horizonColor; uniform vec3 sunColor; uniform vec3 sunDirection;
      varying vec3 vDirection;
      void main() {
        vec3 direction = normalize(vDirection);
        float height = max(direction.y, 0.0);
        vec3 color = mix(horizonColor, zenithColor, smoothstep(0.0, 0.24, height));
        color = mix(color, zenithColor, smoothstep(0.2, 0.6, height));
        float sun = max(dot(direction, normalize(sunDirection)), 0.0);
        color += sunColor * pow(sun, 320.0) * 3.0;
        color += sunColor * pow(sun, 9.0) * 0.34;
        float haze = exp(-height * 20.0);
        color = mix(color, horizonColor * 1.02, clamp(haze * 0.35, 0.0, 1.0));
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1900, 32, 16), skyMaterial);
  sky.frustumCulled = false;
  scene.add(sky);

  const cloudTexture = makeCloudTexture();
  const clouds = [];
  if (cloudTexture) {
    for (let i = 0; i < 16; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: cloudTexture, transparent: true, opacity: 0.45 + Math.random() * 0.3,
        depthWrite: false, fog: false, toneMapped: false,
      }));
      const angle = random() * Math.PI * 2, radius = 520 + random() * 800;
      sprite.position.set(Math.cos(angle) * radius, 250 + random() * 160, Math.sin(angle) * radius);
      sprite.scale.set(110 + random() * 90, 48 + random() * 30, 1);
      sprite.userData.speed = 1.4 + random() * 2.2;
      scene.add(sprite);
      clouds.push(sprite);
    }
  }

  // The Alborz ridge closes the north side, the way it does in Tehran.
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x6b6157, roughness: 1 });
  const rockDarkMaterial = new THREE.MeshStandardMaterial({ color: 0x574f47, roughness: 1 });
  const snowMaterial = new THREE.MeshStandardMaterial({ color: 0xe8ecec, roughness: 0.92 });
  const peakGeometry = new THREE.ConeGeometry(1, 1, 11, 1);
  // Three overlapping rows build one continuous ridge instead of lone cones.
  const rows = [
    { count: 26, z: -700, spread: 90, minHeight: 55, height: 70, radius: 200, material: rockDarkMaterial, snow: 0 },
    { count: 30, z: -980, spread: 200, minHeight: 150, height: 130, radius: 260, material: rockMaterial, snow: 0.3 },
    { count: 22, z: -1320, spread: 260, minHeight: 210, height: 170, radius: 330, material: rockMaterial, snow: 0.34 },
  ];
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      const t = i / (row.count - 1);
      const x = -1500 + t * 3000 + (random() - 0.5) * 160;
      const z = row.z - random() * row.spread - Math.sin(t * Math.PI) * 120;
      const height = row.minHeight + random() * row.height + Math.sin(t * Math.PI) * 60;
      const radius = row.radius + random() * 120;
      const peak = new THREE.Mesh(peakGeometry, row.material);
      peak.position.set(x, height / 2 - 10, z);
      peak.scale.set(radius, height, radius * 1.1);
      peak.rotation.y = random() * Math.PI;
      scene.add(peak);
      if (!row.snow) continue;
      const snow = new THREE.Mesh(peakGeometry, snowMaterial);
      snow.position.set(x, height * (1 - row.snow / 2) - 10, z);
      snow.scale.set(radius * row.snow * 0.9, height * row.snow, radius * row.snow * 0.95);
      snow.rotation.y = peak.rotation.y;
      scene.add(snow);
    }
  }
  // Lower hills on the other three sides.
  const hillGeometry = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
  const hillMaterial = new THREE.MeshStandardMaterial({ color: 0x7b8a6c, roughness: 1 });
  for (let i = 0; i < 22; i++) {
    const angle = Math.PI * 0.18 + (i / 22) * Math.PI * 1.4 + random() * 0.12;
    const radius = 720 + random() * 220;
    const hill = new THREE.Mesh(hillGeometry, hillMaterial);
    hill.position.set(Math.cos(angle) * radius, -6, Math.sin(angle) * radius);
    hill.scale.set(130 + random() * 90, 26 + random() * 40, 110 + random() * 70);
    scene.add(hill);
  }
  // A distant skyline silhouette sits just inside the hills.
  const skylineItems = [];
  for (let i = 0; i < 130; i++) {
    const angle = random() * Math.PI * 2, radius = 660 + random() * 120;
    const width = 9 + random() * 20, height = 8 + random() * 34;
    skylineItems.push([Math.cos(angle) * radius, height / 2 - 2, Math.sin(angle) * radius, width, height, width, angle]);
  }
  addInstances(scene, unitBox, new THREE.MeshStandardMaterial({ color: 0x8ea3a6, roughness: 1 }), skylineItems, { castShadow: false, receiveShadow: false });

  // ---- simulation hooks
  let clock = 0;
  let signalPhase = -1;
  const milestone = [
    { fa: 'برج میلاد', en: 'MILAD TOWER', x: -HALF + 2.5 * CELL, z: -HALF + 2.5 * CELL },
    { fa: 'برج آزادی', en: 'AZADI TOWER', x: -HALF + 1.5 * CELL, z: -HALF + 6.5 * CELL },
  ];
  function streetNameAt(x, z) {
    const i = THREE.MathUtils.clamp(Math.round((x + HALF) / CELL), 0, BLOCKS);
    const j = THREE.MathUtils.clamp(Math.round((z + HALF) / CELL), 0, BLOCKS);
    const onX = Math.abs(x - (-HALF + i * CELL)) <= ROAD / 2 + 1.5;
    const onZ = Math.abs(z - (-HALF + j * CELL)) <= ROAD / 2 + 1.5;
    if (onX && onZ) return `${STREETS_X[i][0]} × ${STREETS_Z[j][0]}`;
    if (onX) return `${STREETS_X[i][0]} · ${STREETS_X[i][1]}`;
    if (onZ) return `${STREETS_Z[j][0]} · ${STREETS_Z[j][1]}`;
    const dx = Math.abs(x - (-HALF + i * CELL)), dz = Math.abs(z - (-HALF + j * CELL));
    return dx < dz ? `${STREETS_X[i][0]} · ${STREETS_X[i][1]}` : `${STREETS_Z[j][0]} · ${STREETS_Z[j][1]}`;
  }
  return {
    buildings,
    landmarks: milestone,
    streetNameAt,
    collides(x, z, r = 0.5) {
      if (Math.abs(x) > HALF + ROAD / 2 - r || Math.abs(z) > HALF + ROAD / 2 - r) return true;
      return buildings.some(b => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r);
    },
    randomRoad() {
      const road = -HALF + Math.floor(random() * (BLOCKS + 1)) * CELL;
      const along = (random() - 0.5) * (BLOCKS * CELL - 20);
      return random() < 0.5 ? new THREE.Vector3(road, 0, along) : new THREE.Vector3(along, 0, road);
    },
    update(dt) {
      clock += dt;
      for (const cloud of clouds) {
        cloud.position.x += cloud.userData.speed * dt;
        if (cloud.position.x > 1300) cloud.position.x = -1300;
      }
      // Repainting 363 signal bulbs every 0.25 s forced a GPU buffer upload each time;
      // the lights only change when the 4 s phase changes.
      const phase = Math.floor(clock / 4) % 3;
      if (phase !== signalPhase) {
        signalPhase = phase;
        paintSignals(clock);
      }
      const flicker = 0.86 + Math.sin(clock * 7.3) * 0.08 + Math.sin(clock * 2.1) * 0.06;
      signMaterials[1].opacity = flicker;
      signMaterials[3].opacity = 0.9 + Math.sin(clock * 4.1) * 0.1;
    },
  };
}

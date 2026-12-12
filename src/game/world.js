import * as THREE from 'three';

export const BLOCKS = 6;
export const CELL = 64;
export const ROAD = 16;
export const HALF = BLOCKS * CELL / 2;

// Golden-hour palette shared by the sky, the fog and the lights in main.js.
export const SKY = {
  zenith: new THREE.Color(0x16569c),
  horizon: new THREE.Color(0xf7d3a2),
  sun: new THREE.Color(0xfff1d4),
};
export const SUN_DIRECTION = new THREE.Vector3(-0.46, 0.62, -0.38).normalize();

const hasDom = typeof document !== 'undefined';
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitCylinder = new THREE.CylinderGeometry(1, 1, 1, 10);
const unitIco = new THREE.IcosahedronGeometry(1, 1);
const unitSphere = new THREE.SphereGeometry(1, 10, 8);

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
function addInstances(scene, geometry, material, items, options = {}) {
  if (!items.length) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  items.forEach((item, index) => setInstance(mesh, index, ...item));
  mesh.castShadow = options.castShadow ?? true;
  mesh.receiveShadow = options.receiveShadow ?? true;
  mesh.frustumCulled = false;
  scene.add(mesh);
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

function makeFacadeTexture(style, seed) {
  return makeTexture(256, 256, (context, width, height) => {
    const rand = seeded(seed);
    context.fillStyle = style.base;
    context.fillRect(0, 0, width, height);
    spray(context, width, height, 2600, 0.07);
    // Floor bands and pilasters give each facade depth without extra geometry.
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

// Curtain-wall glass for the downtown towers: big panes, pale frames, a few lit offices.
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
    // Concrete spandrel bands between the floors.
    context.fillStyle = 'rgba(255,255,255,.22)';
    for (let row = 0; row <= rows; row++) context.fillRect(0, row * ch - 4, width, 8);
  }, 3, 10);
}

// Single-storey house front: siding, two windows and a front door.
function makeHouseTexture(style) {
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

// Plain siding for the sides of a house, so the front door does not repeat.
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
  }, 6, 6);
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
  }, 80, 80);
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

const SHOP_SIGNS = [
  { text: 'CAFE', glow: '#7ff3e2' },
  { text: 'MOTEL', glow: '#ff9bb0' },
  { text: 'MARKET', glow: '#ffd479' },
  { text: 'AUTO', glow: '#8fd1ff' },
  { text: '24/7', glow: '#ffb56b' },
];
// Ground-floor shops: warm interiors behind aluminium frames, four looks.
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
      // Roller shutter: horizontal slats over a heavy handle rail.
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
      // Shelves with goods, and a customer silhouette in some panes.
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
      // Slanted reflection, then the window frame.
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
    // Plinth and head rail.
    context.fillStyle = '#3a403f';
    context.fillRect(0, height - 24, width, 24);
    context.fillStyle = '#2a3234';
    context.fillRect(0, 0, width, 8);
  }, 6, 1);
}
// A pale striped cloth, tinted per shop through instance colours.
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
  return makeTexture(256, 64, (context, width, height) => {
    context.fillStyle = '#16211f';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = sign.glow;
    context.lineWidth = 4;
    context.strokeRect(4, 4, width - 8, height - 8);
    context.shadowColor = sign.glow;
    context.shadowBlur = 16;
    context.fillStyle = sign.glow;
    context.font = 'bold 36px Arial, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(sign.text, width / 2, height / 2 + 1);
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

// ---------- palm frond ----------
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

export function createWorld(scene) {
  const random = seeded(3271);
  const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.88, ...options });

  // ---- textures and shared materials
  const asphalt = new THREE.MeshStandardMaterial({ color: 0xdedfe0, roughness: 0.94, metalness: 0.05 });
  if (hasDom) {
    // The scan is very dark; screen a grey over it so sunlit asphalt reads
    // like worn concrete instead of black tarmac.
    new THREE.TextureLoader().load('/textures/asphalt.jpg', texture => {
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
  // Shop windows: one instanced mesh per look, four looks in all.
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
  const chrome = material(0xbfc8c6, { roughness: 0.25, metalness: 0.85 });
  const barkMaterial = material(0x7a5c40, { roughness: 1 });
  const leafMaterial = material(0x4b7f4a, { roughness: 0.95 });
  const frondMaterial = material(0x3f7346, { roughness: 0.9, side: THREE.DoubleSide });
  const trunkMaterial = material(0x9a7a56, { roughness: 1 });

  // ---- ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), grassMaterial);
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
        for (let k = 0; k < 4; k++) {
          const along = -HALF + j * CELL + ROAD / 2 + 7 + k * 10;
          markings.push({ x: axis ? along : n, z: axis ? n : along, axis });
        }
      }
    }
  }
  // Continuous edge lines give each lane a clear shoulder.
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
  addInstances(scene, unitBox, dashMaterial,
    markings.map(v => [v.x, 0.06, v.z, v.axis ? 5 : 0.16, 0.015, v.axis ? 0.16 : 5]),
    { castShadow: false }
  );

  // Crossings and stop lines.
  const crossings = [];
  const stopLines = [];
  for (let i = 0; i <= BLOCKS; i++) for (let j = 0; j <= BLOCKS; j++) {
    const x = -HALF + i * CELL, z = -HALF + j * CELL;
    for (const side of [-1, 1]) {
      for (let n = 0; n < 6; n++) {
        const offset = (n - 2.5) * 2.15;
        crossings.push([x + offset, 0.065, z + side * 10.4, 1.05, 0.02, 2.6], [x + side * 10.4, 0.065, z + offset, 2.6, 0.02, 1.05]);
      }
      stopLines.push([x + side * 12.6, 0.065, z, 3.6, 0.02, 0.4], [x, 0.065, z + side * 12.6, 0.4, 0.02, 3.6]);
    }
  }
  addInstances(scene, unitBox, paintMaterial, crossings, { castShadow: false });
  addInstances(scene, unitBox, paintMaterial, stopLines, { castShadow: false });

  // Manhole covers add scale on the asphalt.
  const manholes = [];
  for (let i = 0; i <= BLOCKS; i++) for (let j = 0; j <= BLOCKS; j++) {
    manholes.push([-HALF + i * CELL + 3.2, 0.07, -HALF + j * CELL - 3.2, 0.9, 1, 0.9]);
    manholes.push([-HALF + i * CELL + CELL / 2, 0.07, -HALF + j * CELL + 3.2, 0.75, 1, 0.75]);
  }
  addInstances(scene, new THREE.CylinderGeometry(1, 1, 0.04, 16), material(0x3b4245, { roughness: 0.7, metalness: 0.3 }), manholes, { castShadow: false });

  // ---- blocks, sidewalks, parks, buildings
  const buildings = [];
  const curbs = [];
  const sidewalkTops = [];
  const lawns = [];
  const parkTrees = [];
  const streetTrees = [];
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

  const towerMaterials = [0, 1, 2].map(variant => {
    const texture = makeTowerTexture(variant);
    if (!texture) return material([0x8fa0a4, 0x9a9386, 0x7f9298][variant], { roughness: 0.45, metalness: 0.3 });
    return new THREE.MeshStandardMaterial({
      map: texture, color: 0xffffff, roughness: 0.42, metalness: 0.25,
    });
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

  let signIndex = 0;
  const middle = (BLOCKS - 1) / 2;
  for (let bx = 0; bx < BLOCKS; bx++) for (let bz = 0; bz < BLOCKS; bz++) {
    const x = -HALF + (bx + 0.5) * CELL, z = -HALF + (bz + 0.5) * CELL;
    curbs.push([x, 0.15, z, CELL - ROAD, 0.3, CELL - ROAD]);
    sidewalkTops.push([x, 0.31, z, CELL - ROAD - 0.12, 0.04, CELL - ROAD - 0.12]);
    const park = (bx === 1 && bz === 1) || (bx === 4 && bz === 4);
    if (park) {
      lawns.push([x, 0.37, z, 43, 0.06, 43]);
      for (let i = 0; i < 9; i++) parkTrees.push([x + (random() - 0.5) * 34, z + (random() - 0.5) * 34, 0.9 + random() * 0.5]);
      benches.push([x - 8, z - 14, 0], [x + 10, z + 12, Math.PI / 2]);
      continue;
    }
    // Districts: glass towers downtown, shops in the middle, houses on the outer ring.
    const downtown = Math.abs(bx - middle) <= 1 && Math.abs(bz - middle) <= 1;
    const residential = !downtown && (bx === 0 || bz === 0 || bx === BLOCKS - 1 || bz === BLOCKS - 1);
    if (residential) lawns.push([x, 0.335, z, CELL - ROAD - 1.2, 0.03, CELL - ROAD - 1.2]);
    // Two planned lots per block: no buildings overlap one another or the road.
    for (let lot = 0; lot < 2; lot++) {
      let w, d, px, pz, height;
      if (residential) {
        w = 11 + random() * 3; d = 13 + random() * 4;
        px = x + (lot ? 12 : -12); pz = z + (random() - 0.5) * 4;
        height = 4.4 + random() * 2.2;
      } else {
        w = 15 + random() * 5; d = 20 + random() * 12;
        px = x + (lot ? 11 : -11); pz = z + (random() - 0.5) * 6;
        height = downtown ? 34 + Math.floor(random() * 7) * 7 : 10 + Math.floor(random() * 5) * 5;
      }
      const b = { x: px, z: pz, w, d, h: height };
      buildings.push(b);
      let facadeMaterial, sidingMaterial;
      if (downtown) {
        facadeMaterial = towerMaterials[(bx + bz + lot) % towerMaterials.length];
      } else {
        const style = FACADES[(bx * 3 + bz * 5 + lot) % (residential ? 3 : FACADES.length)];
        if (residential) {
          const houseTexture = makeHouseTexture(style);
          facadeMaterial = houseTexture
            ? new THREE.MeshStandardMaterial({ map: houseTexture, color: 0xffffff, roughness: 0.92 })
            : material(style.color);
          sidingMaterial = sidingMaterials[(bx * 3 + bz * 5 + lot) % sidingMaterials.length];
        } else {
          const facadeTexture = makeFacadeTexture(style, (bx * 71 + bz * 37 + lot) * 131 + 7);
          if (facadeTexture) {
            facadeTexture.repeat.set(Math.max(1, Math.round(w / 9)), Math.max(1, Math.round(height / 11)));
            facadeMaterial = new THREE.MeshStandardMaterial({
              map: facadeTexture, color: 0xffffff, roughness: 0.82, metalness: 0.03,
            });
          } else {
            facadeMaterial = material(style.color);
          }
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
        // Low house: hip roof, porch, door, driveway and a front hedge.
        roofItems.push([px, height + 0.3 + 1.15, pz, w + 1.5, 2.3, d + 1.5]);
        const facing = lot === 0 ? -1 : 1;
        const front = px + facing * (w / 2);
        doorItems.push([front + facing * 0.08, 1.35, pz + 1.4, 0.14, 2.1, 1.05]);
        stepItems.push([front + facing * 0.55, 0.36, pz + 1.4, 1.05, 0.18, 1.9]);
        porchItems.push([front + facing * 0.75, 2.75, pz + 1.4, 1.7, 0.16, 4.2]);
        driveItems.push([px + facing * (w / 2 + 3.1), 0.33, pz - 1.4, 6.2, 0.08, 3.4]);
        hedgeItems.push([x + (lot ? 21.4 : -21.4), 0.72, pz - 2, 1.0, 0.9, 15]);
        acItems.push([px - 1.5, height + 0.75, pz - d / 2 + 2.4, 1.1, 0.65, 0.85]);
        continue;
      }

      // Parapet ring on the roof.
      const parapetY = height + 0.62;
      parapetItems.push(
        [px, parapetY, pz + d / 2, w, 0.55, 0.4],
        [px, parapetY, pz - d / 2, w, 0.55, 0.4],
        [px + w / 2, parapetY, pz, 0.4, 0.55, d],
        [px - w / 2, parapetY, pz, 0.4, 0.55, d]
      );

      // Rooftop clutter: air conditioning units and water tanks.
      for (let n = 0; n < 3; n++) {
        const rx = px + (random() - 0.5) * (w - 5), rz = pz + (random() - 0.5) * (d - 5);
        acItems.push([rx, height + 0.85, rz, 1.6 + random(), 0.8, 1.6 + random()]);
      }
      if (height > 14 && random() < 0.7) tankItems.push([px + (random() - 0.5) * 6, height + 2.2, pz + (random() - 0.5) * 6, 1.1, 2.2, 1.1]);

      // Ground floor shopfront on the wall that faces the nearest street.
      const facing = lot === 0 ? -1 : 1;
      const sideWall = px + facing * (w / 2 + 0.16);
      // One shop in six is shuttered; the rest show lit windows.
      const shopSeed = (bx * 7 + bz * 3 + lot * 5) % 6;
      const shopfrontLook = shopSeed === 5 ? 3 : shopSeed % 3;
      shopfrontItems[shopfrontLook].push([sideWall, 1.7, pz, 0.4, 2.8, d - 2.4]);
      fasciaItems.push([px + facing * (w / 2 + 0.2), 3.55, pz, 0.5, 0.9, d - 1.4]);
      if (lot === 0) {
        const style = signIndex++ % signMaterials.length;
        signItems[style].push([px + facing * (w / 2 + 0.47), 3.56, pz, 5.6, 1, 1, facing > 0 ? Math.PI / 2 : -Math.PI / 2]);
      }
      if (random() < 0.7) {
        // A shallow awning tucked under the sign band, so the glass stays in view.
        awnings.push([px + facing * (w / 2 + 0.72), 2.94, pz, Math.min(d - 2, 9), 0.14, 1.5, Math.PI / 2]);
      }
      // A shorter upper tier on tall buildings makes towers read at a distance.
      if (height >= 25) {
        const towerHeight = 6 + random() * 8;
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
    for (let n = 0; n < 2; n++) {
      const side = random() < 0.5 ? -1 : 1;
      const along = (random() - 0.5) * 34;
      const edge = side > 0 ? CELL / 2 - ROAD / 2 : -(CELL / 2 - ROAD / 2);
      if (random() < 0.5) benches.push([x + along, z + edge - side * 1.6, side > 0 ? Math.PI : 0]);
      benches.push([x + edge - side * 1.6, z + along, side > 0 ? -Math.PI / 2 : Math.PI / 2]);
    }
    for (let n = 0; n < 3; n++) {
      const side = random() < 0.5 ? -1 : 1;
      const along = (random() - 0.5) * 30;
      const edge = side * (CELL / 2 - ROAD / 2 - 1.4);
      bins.push([x + along, z + edge], [x + edge, z + along]);
    }
    for (let n = 0; n < 2; n++) {
      hydrants.push([x + (random() - 0.5) * 30, z + (random() < 0.5 ? 1 : -1) * (CELL / 2 - ROAD / 2 - 2.2)]);
      planters.push([x + (random() < 0.5 ? 1 : -1) * (CELL / 2 - ROAD / 2 - 2.4), z + (random() - 0.5) * 30]);
    }
    for (let n = 0; n < 3; n++) {
      const side = random() < 0.5 ? -1 : 1;
      const along = (random() - 0.5) * 36;
      streetTrees.push([x + along, z + side * (CELL / 2 - ROAD / 2 - 3), 0.8 + random() * 0.45]);
      streetTrees.push([x + side * (CELL / 2 - ROAD / 2 - 3), z + along, 0.8 + random() * 0.45]);
    }
    lampPosts.push([x - 20, 0, z - 20], [x + 20, 0, z + 20]);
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

  // Sidewalk slabs: a curb box with a tiled pavement cap.
  addInstances(scene, unitBox, curbMaterial, curbs);
  addInstances(scene, unitBox, sidewalkMaterial, sidewalkTops, { castShadow: false });
  addInstances(scene, unitBox, grassMaterial, lawns, { castShadow: false });

  // Awnings above the shopfronts, each in its own cloth colour.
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

  // Suburban houses: hip roofs, porches, doors, drives and hedges. One draw call each.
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

  // Trees.
  const allTrees = parkTrees.concat(streetTrees);
  const treeTrunks = allTrees.map(([x, z, s]) => [x, 1.7 * s, z, s, 3.4 * s, s]);
  const treeCrowns = [];
  const crownColors = [];
  allTrees.forEach(([x, z, s]) => {
    // Three overlapping blobs give each crown a softer silhouette than one sphere.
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

  // Palms along the avenues.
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
    for (let n = 0; n < 8; n++) {
      frondItems.push([x, 6.3, z, 1, 1, 1, phase + n * Math.PI / 4]);
    }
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
  addInstances(scene, unitSphere, glowMaterial, lampHeadItems.map(v => [v[0], 5.9, v[2], 0.24, 0.16, 0.44]), { castShadow: false });

  // Traffic lights at the intersections.
  for (let i = 0; i <= BLOCKS; i++) for (let j = 0; j <= BLOCKS; j++) {
    const x = -HALF + i * CELL, z = -HALF + j * CELL;
    const px = x + 9.6, pz = z + 9.6;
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
  const signalMesh = addInstances(scene, unitSphere, lampInstanceMaterial, trafficLamps, { castShadow: false, receiveShadow: false });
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

  // Rooftop billboards, mounted on posts that reach the roof.
  billboards.forEach(([x, roofY, z, seed, facing]) => {
    const texture = makeBillboardTexture(
      seed % 3 === 0 ? 'SAN INDIE' : seed % 3 === 1 ? 'SUNSET' : 'NEON 24',
      seed % 3 === 0 ? 'EST. 2024' : seed % 3 === 1 ? 'MOTEL' : 'OPEN ALL NIGHT',
      seed % 2 ? '#1e4b62' : '#7a2f4b',
      seed % 2 ? '#f0a854' : '#2c7a8f'
    );
    const boardY = roofY + 5.6;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 4.2),
      new THREE.MeshBasicMaterial({ map: texture || null, color: texture ? 0xffffff : 0x33565f, toneMapped: false, side: THREE.DoubleSide }));
    const facingAngle = facing > 0 ? Math.PI / 2 : -Math.PI / 2;
    board.position.set(x, boardY, z);
    board.rotation.y = facingAngle;
    board.castShadow = true;
    scene.add(board);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(8.8, 4.6, 0.2), darkMetal);
    frame.position.set(x - facing * 0.2, boardY, z);
    frame.rotation.y = facingAngle;
    scene.add(frame);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, boardY - roofY, 0.22), darkMetal);
      post.position.set(x, (boardY + roofY) / 2 - 1.4, z + side * 3.2);
      post.castShadow = true;
      scene.add(post);
    }
  });

  // ---- sky, clouds, distant hills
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
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), skyMaterial);
  sky.frustumCulled = false;
  scene.add(sky);

  const cloudTexture = makeCloudTexture();
  const clouds = [];
  if (cloudTexture) {
    for (let i = 0; i < 12; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: cloudTexture, transparent: true, opacity: 0.5 + Math.random() * 0.3,
        depthWrite: false, fog: false, toneMapped: false,
      }));
      const angle = random() * Math.PI * 2, radius = 180 + random() * 220;
      sprite.position.set(Math.cos(angle) * radius, 90 + random() * 90, Math.sin(angle) * radius);
      sprite.scale.set(90 + random() * 70, 40 + random() * 26, 1);
      sprite.userData.speed = 1.4 + random() * 2.2;
      scene.add(sprite);
      clouds.push(sprite);
    }
  }

  // Low hills close to the city, then taller ridges behind them.
  const hillMaterial = new THREE.MeshStandardMaterial({ color: 0x7b8a6c, roughness: 1, fog: true });
  const hillGeometry = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2 + random() * 0.16;
    const radius = 400 + random() * 110;
    const hill = new THREE.Mesh(hillGeometry, hillMaterial);
    hill.position.set(Math.cos(angle) * radius, -3, Math.sin(angle) * radius);
    hill.scale.set(110 + random() * 80, 22 + random() * 24, 90 + random() * 60);
    hill.rotation.y = random() * Math.PI;
    scene.add(hill);
  }
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + random() * 0.2;
    const radius = 500 + random() * 70;
    const hill = new THREE.Mesh(hillGeometry, hillMaterial);
    hill.position.set(Math.cos(angle) * radius, -4, Math.sin(angle) * radius);
    hill.scale.set(150 + random() * 90, 44 + random() * 40, 120 + random() * 70);
    hill.rotation.y = random() * Math.PI;
    scene.add(hill);
  }
  // A distant skyline silhouette sits just inside the hills.
  const skylineItems = [];
  for (let i = 0; i < 90; i++) {
    const angle = random() * Math.PI * 2, radius = 380 + random() * 60;
    const width = 8 + random() * 18, height = 8 + random() * 22;
    skylineItems.push([Math.cos(angle) * radius, height / 2 - 2, Math.sin(angle) * radius, width, height, width, angle]);
  }
  const skyline = addInstances(scene, unitBox, new THREE.MeshStandardMaterial({ color: 0x8ea3a6, roughness: 1 }), skylineItems, { castShadow: false, receiveShadow: false });
  if (skyline) skyline.frustumCulled = false;

  // ---- simulation hooks
  let clock = 0;
  let signalClock = -1;
  return {
    buildings,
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
        if (cloud.position.x > 460) cloud.position.x = -460;
      }
      if (clock > signalClock + 0.25) {
        paintSignals(clock);
        signalClock = clock;
      }
      const flicker = 0.86 + Math.sin(clock * 7.3) * 0.08 + Math.sin(clock * 2.1) * 0.06;
      signMaterials[1].opacity = flicker;
      signMaterials[3].opacity = 0.9 + Math.sin(clock * 4.1) * 0.1;
    },
  };
}

import * as THREE from 'three';

export const BLOCKS = 6;
export const CELL = 64;
export const ROAD = 16;
export const HALF = BLOCKS * CELL / 2;

const box = new THREE.BoxGeometry(1, 1, 1);
const plane = new THREE.PlaneGeometry(1, 1);
const matrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const position = new THREE.Vector3();
const scale = new THREE.Vector3();
function setInstance(mesh, index, x, y, z, sx, sy, sz, rotation = 0) {
  position.set(x, y, z); scale.set(sx, sy, sz);
  quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotation);
  matrix.compose(position, quaternion, scale); mesh.setMatrixAt(index, matrix);
}
function seeded(seed) {
  return () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; };
}

export function createWorld(scene) {
  const random = seeded(3271);
  const buildings = [];
  const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...options });
  const concrete = material(0xbaa994);
  const grass = material(0x668761);
  const dark = material(0x293b43);
  // Use a repeating photographic surface while retaining a plain fallback in tests.
  let asphaltTexture;
  if (typeof document !== 'undefined') {
    asphaltTexture = new THREE.TextureLoader().load('/textures/asphalt.jpg');
    asphaltTexture.colorSpace = THREE.SRGBColorSpace;
    asphaltTexture.wrapS = asphaltTexture.wrapT = THREE.RepeatWrapping;
    asphaltTexture.repeat.set(2, 50);
    asphaltTexture.anisotropy = 4;
  }
  const asphalt = material(asphaltTexture ? 0xb6bec6 : 0x48505a, asphaltTexture ? {map:asphaltTexture} : {});
  const stripe = new THREE.MeshBasicMaterial({ color: 0xf6dcaa, side: THREE.DoubleSide });
  const facades = [0xe8c6a0, 0xd69c82, 0xd3c9b4, 0x9cb2ac, 0xdcb58e, 0xa4b5b5].map(c => material(c));
  const glass = material(0x577c87, { metalness: 0.15, roughness: 0.35 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100), material(0x75916a));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const roadGroup = new THREE.Group(); scene.add(roadGroup);
  const markings = [];
  for (let i = 0; i <= BLOCKS; i++) {
    const n = -HALF + i * CELL;
    for (let axis = 0; axis < 2; axis++) {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD, BLOCKS * CELL + ROAD), asphalt);
      road.rotation.x = -Math.PI / 2; road.position.set(axis ? 0 : n, 0.012 + axis * 0.001, axis ? n : 0);
      if (axis) road.rotation.z = Math.PI / 2;
      roadGroup.add(road);
      for (let j = 0; j < BLOCKS; j++) {
        for (let k = 0; k < 4; k++) {
          const along = -HALF + j * CELL + ROAD / 2 + 6 + k * 10;
          markings.push({x: axis ? along : n, z: axis ? n : along, axis});
        }
      }
    }
  }
  // Flat boxes avoid coplanar road intersections and are batched in one draw call.
  const stripes = new THREE.InstancedMesh(box, stripe, markings.length);
  markings.forEach((v, i) => setInstance(stripes, i, v.x, 0.03, v.z, v.axis ? 5 : 0.16, 0.015, v.axis ? 0.16 : 5));
  scene.add(stripes);
  const crossings = [];
  for (let i=0;i<=BLOCKS;i++) for(let j=0;j<=BLOCKS;j++) {
    const x=-HALF+i*CELL,z=-HALF+j*CELL;
    for(const side of [-1,1]) for(let n=0;n<6;n++) {
      const offset=(n-2.5)*2.15;
      crossings.push([x+offset,z+side*10,1.05,2.6], [x+side*10,z+offset,2.6,1.05]);
    }
  }
  const crossingsMesh = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({color:0xe8dfc9}), crossings.length);
  crossings.forEach((v,i)=>setInstance(crossingsMesh,i,v[0],.045,v[1],v[2],.018,v[3]));
  scene.add(crossingsMesh);
  const sidewalks = new THREE.InstancedMesh(box, concrete, BLOCKS * BLOCKS);
  const windows = []; const entrances = []; const awnings = []; const buildingBatches = facades.map(() => []); const roofDetails = [];
  const parkTrees = [];
  let sidewalkIndex = 0;
  for (let bx = 0; bx < BLOCKS; bx++) for (let bz = 0; bz < BLOCKS; bz++) {
    const x = -HALF + (bx + 0.5) * CELL, z = -HALF + (bz + 0.5) * CELL;
    setInstance(sidewalks, sidewalkIndex++, x, 0.14, z, CELL - ROAD, 0.28, CELL - ROAD);
    const park = (bx === 1 && bz === 1) || (bx === 4 && bz === 4);
    if (park) {
      const lawn = new THREE.Mesh(box, grass); lawn.position.set(x, .31, z); lawn.scale.set(42, .12, 42); scene.add(lawn);
      for (let i = 0; i < 8; i++) parkTrees.push([x + (random() - .5) * 34, z + (random() - .5) * 34]);
      continue;
    }
    // Two planned lots per block: no buildings overlap each other or the road.
    for (let lot = 0; lot < 2; lot++) {
      const w = 15 + random() * 5, d = 20 + random() * 12;
      const px = x + (lot ? 11 : -11), pz = z + (random() - .5) * 6;
      const height = 10 + Math.floor(random() * 5) * 5;
      const b = {x: px, z: pz, w, d, h: height}; buildings.push(b);
      buildingBatches[Math.floor(random() * facades.length)].push(b);
      entrances.push({x:px,z:pz+d/2+.06});
      if (random() < .65) awnings.push({x:px,z:pz+d/2+.7,w:Math.min(w-2,9),color:random()<.5?0xb65d48:0x477a73});
      roofDetails.push({x:px,z:pz,w:w+0.4,d:d+0.4,h:height});
      const nx = Math.max(2, Math.floor(w / 4)), nz = Math.max(2, Math.floor(d / 4)), floors = Math.max(2, Math.floor(height / 4));
      for (let f = 0; f < floors; f++) {
        const y = 2.5 + f * 4;
        for (let n = 0; n < nx; n++) {
          const wx = px - w / 2 + (n + .5) * w / nx;
          windows.push({x:wx,y,z:pz+d/2+.015,rot:0},{x:wx,y,z:pz-d/2-.015,rot:Math.PI});
        }
        for (let n = 0; n < nz; n++) {
          const wz = pz - d / 2 + (n + .5) * d / nz;
          windows.push({x:px+w/2+.015,y,z:wz,rot:Math.PI/2},{x:px-w/2-.015,y,z:wz,rot:-Math.PI/2});
        }
      }
    }
    if (random() < .5) parkTrees.push([x + (random() < .5 ? -20 : 20), z + (random() < .5 ? -20 : 20)]);
  }
  scene.add(sidewalks);
  for (let k = 0; k < facades.length; k++) {
    const batch = buildingBatches[k]; const mesh = new THREE.InstancedMesh(box, facades[k], batch.length);
    batch.forEach((b, i) => setInstance(mesh, i, b.x, b.h / 2 + .28, b.z, b.w, b.h, b.d)); scene.add(mesh);
  }
  const roofs = new THREE.InstancedMesh(box, dark, roofDetails.length);
  roofDetails.forEach((b, i) => setInstance(roofs, i, b.x, b.h + .45, b.z, b.w, .35, b.d)); scene.add(roofs);
  const windowMesh = new THREE.InstancedMesh(plane, glass, windows.length);
  windows.forEach((w, i) => setInstance(windowMesh, i, w.x, w.y + .28, w.z, 2.1, 2.3, 1, w.rot)); scene.add(windowMesh);
  const doorMat=material(0x344a4b,{roughness:.55});
  const doorMesh=new THREE.InstancedMesh(box,doorMat,entrances.length);
  entrances.forEach((e,i)=>setInstance(doorMesh,i,e.x,1.65,e.z,2.3,2.75,.12));scene.add(doorMesh);
  for(const color of [0xb65d48,0x477a73]) {
    const batch=awnings.filter(a=>a.color===color), mesh=new THREE.InstancedMesh(box,material(color),batch.length);
    batch.forEach((a,i)=>setInstance(mesh,i,a.x,3.45,a.z,a.w,.18,1.45));scene.add(mesh);
  }
  const treeTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.22,.35,3,6), material(0x76573c), parkTrees.length);
  const treeCrowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.5,1), material(0x3e7854), parkTrees.length);
  parkTrees.forEach(([x,z],i)=>{ setInstance(treeTrunks,i,x,1.8,z,1,1,1); setInstance(treeCrowns,i,x,4.2,z,1,1.2,1); });
  scene.add(treeTrunks,treeCrowns);
  // Palms along the avenues add silhouettes without hundreds of individual meshes.
  const palms=[];
  for(let i=0;i<BLOCKS;i++) for(let j=0;j<BLOCKS;j++) {
    if((i+j)%2) continue;
    palms.push([-HALF+i*CELL+ROAD/2+2,-HALF+j*CELL+CELL/2]);
    palms.push([-HALF+i*CELL+CELL/2,-HALF+j*CELL+ROAD/2+2]);
  }
  const palmTrunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.22,.45,6,7),material(0x967350),palms.length);
  const palmCrowns=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.4,1),material(0x467e5a),palms.length);
  palms.forEach(([x,z],i)=>{setInstance(palmTrunks,i,x,3.3,z,1,1,1);setInstance(palmCrowns,i,x,6.6,z,1.4,.55,1.4);});
  scene.add(palmTrunks,palmCrowns);
  // Lamps and stop lines give intersections recognizable scale.
  const lampCount=(BLOCKS+1)*(BLOCKS+1);
  const posts=new THREE.InstancedMesh(new THREE.CylinderGeometry(.12,.16,6,6),dark,lampCount);
  const lamps=new THREE.InstancedMesh(new THREE.SphereGeometry(.28,6,4),new THREE.MeshBasicMaterial({color:0xffe5ab}),lampCount);
  let li=0; for(let x=0;x<=BLOCKS;x++) for(let z=0;z<=BLOCKS;z++){
    const px=-HALF+x*CELL+ROAD/2+1,pz=-HALF+z*CELL+ROAD/2+1;
    setInstance(posts,li,px,3,pz,1,1,1); setInstance(lamps,li,px,6,pz,1,1,1); li++;
  } scene.add(posts,lamps);
  return {
    buildings,
    collides(x,z,r=.5) {
      if (Math.abs(x) > HALF + ROAD/2 - r || Math.abs(z) > HALF + ROAD/2 - r) return true;
      return buildings.some(b => Math.abs(x-b.x) < b.w/2+r && Math.abs(z-b.z) < b.d/2+r);
    },
    randomRoad() {
      const road = -HALF + Math.floor(random() * (BLOCKS+1)) * CELL;
      const along = (random()-.5) * (BLOCKS*CELL - 20);
      return random() < .5 ? new THREE.Vector3(road,0,along) : new THREE.Vector3(along,0,road);
    }
  };
}

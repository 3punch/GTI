import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/* ================= CONFIG ================= */
const CITY_BLOCKS = 16;
const BLOCK = 48;
const STREET = 14;
const BUILD_H = [14, 24, 38, 56];
const VIEW = 760;
const PLAYER_SPEED = 6;
const SPRINT = 10;
const CAR_SPEED = 44;
const TURN = 0.15;

let score = 0, wanted = 0, money = 0, health = 100, armor = 0;
let gameStarted=false, gameOver=false;
let weaponIdx = 0;
const WEAPONS = [
  { name: 'fist', dmg: 25, range: 2.6, rof: 400, spread: 0, ammo: Infinity, color: 0xffffff },
  { name: 'pistol', dmg: 60, range: 90, rof: 500, spread: 0.015, ammo: 18, color: 0xeeeeee },
  { name: 'shotgun', dmg: 22, range: 22, rof: 900, spread: 0.22, ammo: 8, color: 0xddaa44 },
  { name: 'smg', dmg: 28, range: 65, rof: 140, spread: 0.03, ammo: 45, color: 0x44ddff },
];
let weapon = WEAPONS[weaponIdx];
let ammo = weapon.ammo;
let lastShot = 0;
let inCar = false, currentCar = null;
let cameraShake = 0;

let scoreEl, moneyEl, healthEl, armorEl, wantedEl, starsEl, weaponEl, ammoEl, clockEl, streetEl, missionEl, enterMsg, hintEl, msgEl, minimapCtx, mmCanvas;

/* ================= THREE ================= */
const canvas = document.createElement('canvas');
document.getElementById('canvas').appendChild(canvas);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0d14);
scene.fog = new THREE.FogExp2(0x0a0d14, 0.0022);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.3, VIEW);
camera.position.set(0, 6, 12);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ReinhardToneMapping;

const clock = new THREE.Clock();

const ambient = new THREE.AmbientLight(0xffffff, 0.3);
scene.add(ambient);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
dirLight.position.set(60, 80, 40);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
dirLight.shadow.camera.near = 5; dirLight.shadow.camera.far = 260;
dirLight.shadow.camera.left = -140; dirLight.shadow.camera.right = 140;
dirLight.shadow.camera.top = 140; dirLight.shadow.camera.bottom = -140;
dirLight.shadow.bias = -0.0004;
scene.add(dirLight);

const hemi = new THREE.HemisphereLight(0x001122, 0x222233, 0.5);
scene.add(hemi);

const skyGeo = new THREE.SphereGeometry(VIEW * 0.95, 32, 16);
const skyMat = new THREE.MeshBasicMaterial({ color: 0x05080c, side: THREE.BackSide });
const sky = new THREE.Mesh(skyGeo, skyMat);
scene.add(sky);

const sunGeo = new THREE.CircleGeometry(3, 16);
const sunMat = new THREE.MeshBasicMaterial({ color: 0xffdd44 });
const sun = new THREE.Mesh(sunGeo, sunMat);
sun.position.set(60, 80, 40);
scene.add(sun);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.9, 0.7, 0.9);
composer.addPass(bloom);

// Vignette + damage vignette shader
const DamageShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, health: { value: 1 }, wanted: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float health; uniform float wanted;
    varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      // cinematic color grade: cool shadows, warm highlights
      float lum = dot(c.rgb, vec3(0.299,0.587,0.114));
      vec3 cool = vec3(0.7,0.8,1.0);
      vec3 warm = vec3(1.0,0.85,0.7);
      c.rgb = mix(c.rgb, mix(cool,warm,smoothstep(0.0,1.0,lum)), 0.35);
      c.rgb *= 1.05;
      float vignette = 1.0 - 0.6*smoothstep(0.25,1.0,length(vUv-0.5));
      c.rgb *= vignette;
      if (health < 0.45){
        float pulse = 0.5+0.5*sin(time*12.0);
        float dmg = (0.45-health)*2.0;
        c.rgb = mix(c.rgb, vec3(0.9,0.05,0.05), dmg*pulse*0.55);
      }
      if (wanted > 0){
        float w = wanted/6.0;
        c.rgb = mix(c.rgb, vec3(0.9,0.1,0.1), w*0.25);
      }
      gl_FragColor = c;
    }`,
};
const damagePass = new ShaderPass(DamageShader);
composer.addPass(damagePass);

/* ================= CITY ================= */
const buildings = [], streetLights = [], trees = [], decals = [];
const blockGroup = new THREE.Group(); scene.add(blockGroup);

const groundMat = new THREE.MeshStandardMaterial({ color: 0x0d1117, roughness: 0.5, metalness: 0.35 });
const streetMat = new THREE.MeshStandardMaterial({ color: 0x0f141a, roughness: 0.3, metalness: 0.7 });
const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x161a1f, roughness: 1, metalness: 0 });
const wallMat = new THREE.MeshStandardMaterial({ color: 0x2e3640, roughness: 0.75, metalness: 0.1 });
const roofMat = new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.8, metalness: 0.1 });

const ground = new THREE.Mesh(new THREE.PlaneGeometry((CITY_BLOCKS*(BLOCK+STREET))*2, (CITY_BLOCKS*(BLOCK+STREET))*2), groundMat);
ground.rotation.x = -Math.PI/2; ground.receiveShadow = true; scene.add(ground);

function buildStreets(){
  const half = (CITY_BLOCKS*(BLOCK+STREET))/2;
  const puddles=[];
  for(let i=0;i<=CITY_BLOCKS;i++){
    const pos=i*(BLOCK+STREET)-half;
    const s1=new THREE.Mesh(new THREE.PlaneGeometry(STREET,CITY_BLOCKS*(BLOCK+STREET)),streetMat);
    s1.rotation.x=-Math.PI/2; s1.position.set(pos,0.01,0); s1.receiveShadow=true; scene.add(s1);
    const s2=new THREE.Mesh(new THREE.PlaneGeometry(CITY_BLOCKS*(BLOCK+STREET),STREET),streetMat);
    s2.rotation.x=-Math.PI/2; s2.position.set(0,0.01,pos); s2.receiveShadow=true; scene.add(s2);
    // puddles on streets (reflective patches)
    for(let p=0;p<6;p++){
      const px=(Math.random()-0.5)*STREET;
      const pz=(Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET));
      const pud=new THREE.Mesh(new THREE.PlaneGeometry(2+Math.random()*3,2+Math.random()*3),new THREE.MeshStandardMaterial({color:0x050a12,roughness:0.08,metalness:0.9,transparent:true,opacity:0.7}));
      pud.rotation.x=-Math.PI/2;
      pud.position.set(pos+px,0.015,pz);
      pud.receiveShadow=true;
      scene.add(pud); puddles.push(pud);
      const px2=(Math.random()-0.5)*STREET;
      const pz2=(Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET));
      const pud2=new THREE.Mesh(new THREE.PlaneGeometry(2+Math.random()*3,2+Math.random()*3),new THREE.MeshStandardMaterial({color:0x050a12,roughness:0.08,metalness:0.9,transparent:true,opacity:0.7}));
      pud2.rotation.x=-Math.PI/2;
      pud2.position.set(px2,0.015,pos+pz2);
      pud2.receiveShadow=true;
      scene.add(pud2); puddles.push(pud2);
    }
  }
}
buildStreets();

function addNeonSign(x,y,z,h,color,textRot){
  const g=new THREE.Group();
  const mat=new THREE.MeshStandardMaterial({color, emissive:color, emissiveIntensity:4});
  const bar=new THREE.Mesh(new THREE.BoxGeometry(5,0.45,0.35),mat);
  bar.position.set(0,y+0.25,h/2+0.18); g.add(bar);
  const light=new THREE.PointLight(color,2,18); light.position.set(0,y+0.25,h/2+0.18); g.add(light);
  g.position.set(x,y,z); g.rotation.y=textRot||0; scene.add(g); blockGroup.add(g);
  return g;
}

function addBuilding(x,z,w,d,h){
  const g=new THREE.Group();
  const walls=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),wallMat);
  walls.position.y=h/2; walls.castShadow=true; walls.receiveShadow=true; g.add(walls);
  const roof=new THREE.Mesh(new THREE.BoxGeometry(w+2.2,1.4,d+2.2),roofMat);
  roof.position.y=h+0.7; roof.castShadow=true; g.add(roof);
  const winGeo=new THREE.PlaneGeometry(1.4,2.2);
  const cx=Math.max(1,Math.floor(w/2.8)), cy=Math.max(1,Math.floor(h/4.5));
  for(let i=0;i<cx;i++){
    for(let j=0;j<cy;j++){
      const wx=-w/2+1.3+i*(w-2.6)/Math.max(1,cx-1);
      const wy=1+j*(h-2)/Math.max(1,cy-1);
      const r=Math.random();
      if(r<0.55){
        const m=windowMat.clone(); m.emissiveIntensity=0.35+Math.random()*0.7;
        const wm=new THREE.Mesh(winGeo,m); wm.position.set(w/2+0.62,wy,wx); wm.rotation.y=-Math.PI/2; wm.renderOrder=1; g.add(wm);
      }
      if(r>0.85){
        const m=windowMat.clone(); m.color.setHex(0xff0044); m.emissive.setHex(0xff0044); m.emissiveIntensity=1.2;
        const wm=new THREE.Mesh(winGeo,m); wm.position.set(-w/2-0.62,wy,wx); wm.rotation.y=Math.PI/2; wm.renderOrder=1; g.add(wm);
      }
    }
  }
  if(Math.random()<0.18) addNeonSign(x, h+0.5, z, h, Math.random()>0.5?0xff00aa:0x00ffaa, Math.random()*Math.PI);
  g.position.set(x,0,z); scene.add(g); blockGroup.add(g);
  buildings.push({mesh:g,x,z,w,d,h}); return g;
}

function buildCity(){
  const half=(CITY_BLOCKS*(BLOCK+STREET))/2;
  const r=()=>Math.random();
  for(let bx=0;bx<CITY_BLOCKS;bx++){
    for(let bz=0;bz<CITY_BLOCKS;bz++){
      const cx=bx*(BLOCK+STREET)-half+STREET/2+BLOCK/2;
      const cz=bz*(BLOCK+STREET)-half+STREET/2+BLOCK/2;
      const n=1+Math.floor(r()*2);
      for(let i=0;i<n;i++){
        addBuilding(cx+(r()-0.5)*(BLOCK-10), cz+(r()-0.5)*(BLOCK-10), 10+r()*16, 10+r()*16, BUILD_H[Math.floor(r()*BUILD_H.length)]);
      }
      if(Math.random()>0.75) addTree(cx+(r()-0.5)*BLOCK, cz+(r()-0.5)*BLOCK);
    }
  }
}

function addStreetLight(x,z){
  const g=new THREE.Group();
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.18,9.2),new THREE.MeshStandardMaterial({color:0x333}));
  pole.position.y=4.6; pole.castShadow=true; g.add(pole);
  const lamp=new THREE.Mesh(new THREE.SphereGeometry(0.4,10,10),new THREE.MeshStandardMaterial({color:0xffdd44,emissive:0xffaa00,emissiveIntensity:2}));
  lamp.position.y=9.1; g.add(lamp);
  const light=new THREE.PointLight(0xffdd44,4,26,0.9); light.position.set(0,8.6,0); g.add(light);
  g.position.set(x,0,z); scene.add(g);
  streetLights.push({mesh:g,light,x,z});
}

function addTree(x,z){
  const g=new THREE.Group();
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.38,0.5,3.6,8),new THREE.MeshStandardMaterial({color:0x2b1a12}));
  trunk.position.y=1.8; trunk.castShadow=true; g.add(trunk);
  const leaves=new THREE.Mesh(new THREE.ConeGeometry(2.1,5,8),new THREE.MeshStandardMaterial({color:0x1a4a1d}));
  leaves.position.y=5.3; leaves.castShadow=true; g.add(leaves);
  g.position.set(x,0,z); scene.add(g); trees.push(g);
}

function addClutter(){
  const half=(CITY_BLOCKS*(BLOCK+STREET))/2;
  const trashMat=new THREE.MeshStandardMaterial({color:0x554433});
  for(let i=0;i<40;i++){
    const x=(Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET))*0.86;
    const z=(Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET))*0.86;
    const g=new THREE.Group();
    const b=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.7,0.45),trashMat); b.position.y=0.35; b.castShadow=true; g.add(b);
    g.position.set(x,0,z); g.rotation.y=Math.random()*Math.PI; scene.add(g); blockGroup.add(g);
  }
}
buildCity(); addClutter();
streetLights.forEach(sl=>addStreetLight(sl.x,sl.z)); // already added in buildCity? no - add once per block corner handled below removed dupes

// Re-add streetlights at corners properly (avoid dup): clear then add
streetLights.length=0;
const halfCity=(CITY_BLOCKS*(BLOCK+STREET))/2;
for(let i=0;i<=CITY_BLOCKS;i++){
  for(let j=0;j<=CITY_BLOCKS;j++){
    if(Math.random()>0.55) addStreetLight(i*(BLOCK+STREET)-halfCity, j*(BLOCK+STREET)-halfCity);
  }
}

/* ================= PLAYER MODEL (simple humanoid) ================= */
const playerGroup=new THREE.Group(); scene.add(playerGroup);
const skinMat=new THREE.MeshStandardMaterial({color:0xddaa88});
const clothMat=new THREE.MeshStandardMaterial({color:0xee7766});

// torso
const torso=new THREE.Mesh(new THREE.BoxGeometry(0.5,1.0,0.32),clothMat);
torso.position.y=1.05; torso.castShadow=true; playerGroup.add(torso);
// head
const head=new THREE.Mesh(new THREE.BoxGeometry(0.34,0.34,0.34),skinMat);
head.position.y=1.75; head.castShadow=true; playerGroup.add(head);
// arms
const armL=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.85,0.18),clothMat);
armL.position.set(-0.34,1.1,0); armL.castShadow=true; playerGroup.add(armL);
const armR=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.85,0.18),clothMat);
armR.position.set(0.34,1.1,0); armR.castShadow=true; playerGroup.add(armR);
// legs
const legL=new THREE.Mesh(new THREE.BoxGeometry(0.22,0.95,0.22),new THREE.MeshStandardMaterial({color:0x222244}));
legL.position.set(-0.16,0.4,0); legL.castShadow=true; playerGroup.add(legL);
const legR=new THREE.Mesh(new THREE.BoxGeometry(0.22,0.95,0.22),new THREE.MeshStandardMaterial({color:0x222244}));
legR.position.set(0.16,0.4,0); legR.castShadow=true; playerGroup.add(legR);
// store for animation
playerGroup.userData.parts={torso,head,armL,armR,legL,legR};

let playerPos=new THREE.Vector3(0,0.5,0), playerVel=new THREE.Vector3();
let playerYaw=0, playerPitch=0, onGround=false;
let healthRegenT=0;

/* ================= PARTICLES ================= */
const particles=[], rains=[];
const rainGeo=new THREE.BufferGeometry();
const rainPos=new Float32Array(400*3);
for(let i=0;i<400*3;i+=3){
  rainPos[i]=(Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET));
  rainPos[i+1]=Math.random()*40;
  rainPos[i+2]=(Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET));
}
rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));
const rainMat=new THREE.PointsMaterial({color:0xaaaaff,size:0.15,transparent:true,opacity:0.4});
const rain=new THREE.Points(rainGeo,rainMat);
scene.add(rain);
function spawnParticles(pos,count,color,life,spread,gravity){
  for(let i=0;i<count;i++){
    const p=new THREE.Mesh(new THREE.SphereGeometry(0.2,5,5),new THREE.MeshBasicMaterial({color}));
    p.position.copy(pos);
    p.userData={v:new THREE.Vector3((Math.random()-0.5)*spread,(Math.random())*spread,(Math.random()-0.5)*spread),life,gravity};
    scene.add(p); particles.push(p);
  }
}
function spawnBlood(pos,dir){
  spawnParticles(pos,6,0x660000,0.35,2.5,12);
}

/* ================= VEHICLES ================= */
const vehicles=[], cops=[];
let carId=0;
function createCar(x,z,color,police=false){
  const g=new THREE.Group();
  const bodyM=new THREE.Mesh(new THREE.BoxGeometry(2,0.9,3.6),new THREE.MeshStandardMaterial({color}));
  bodyM.position.y=0.9; bodyM.castShadow=true; g.add(bodyM);
  const roof=new THREE.Mesh(new THREE.BoxGeometry(1.4,0.7,2.2),new THREE.MeshStandardMaterial({color:0x111}));
  roof.position.y=1.55; roof.castShadow=true; g.add(roof);
  const wMat=new THREE.MeshStandardMaterial({color:0x111});
  const wheelGeo=new THREE.CylinderGeometry(0.42,0.42,0.6,12);
  [[-1.1,0.5,1.3],[1.1,0.5,1.3],[-1.1,0.5,-1.3],[1.1,0.5,-1.3]].forEach(([px,py,pz])=>{
    const w=new THREE.Mesh(wheelGeo,wMat); w.position.set(px,py,pz); w.rotation.z=Math.PI/2; w.castShadow=true; g.add(w);
  });
  let pl=null;
  if(police){
    pl=new THREE.Mesh(new THREE.BoxGeometry(2,0.22,0.4),new THREE.MeshStandardMaterial({color:0x0000ff,emissive:0x0000ff,emissiveIntensity:2}));
    pl.position.set(0,1.98,0); g.add(pl);
    const l2=new THREE.PointLight(0x0000ff,3,14); l2.position.set(0,1.92,0); g.add(l2);
  }
  g.position.set(x,0,z); scene.add(g);
  const car={id:carId++,mesh:g,body:bodyM,police,plight:pl,pos:new THREE.Vector3(x,0,z),vel:new THREE.Vector3(),yaw:0,speed:0,driver:null,health:100,lastShoot:0};
  vehicles.push(car); return car;
}
for(let i=0;i<18;i++) createCar((Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET))*0.8,(Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET))*0.8, new THREE.Color(Math.random(),Math.random(),Math.random()).getHex(),false);
currentCar=createCar(10,10,0x2244aa,false);

/* ================= TRAFFIC ================= */
const trafficTargets={};
function driveCar(c,dt){
  const s=c.speed*dt;
  c.pos.x+=Math.sin(c.yaw)*s; c.pos.z+=Math.cos(c.yaw)*s;
  c.mesh.position.copy(c.pos); c.mesh.rotation.y=c.yaw;
  c.mesh.children.forEach(ch=>{ if(ch.geometry&&ch.geometry.type==='CylinderGeometry') ch.rotation.x+=s*1.2; });
  c.speed*=0.975;
  if(Math.abs(c.speed)<0.05) c.speed=0;
}
function trafficThink(){
  vehicles.forEach(c=>{
    if(c.police||c.driver==='player') return;
    if(Math.random()>0.015) return;
    if(!trafficTargets[c.id]) trafficTargets[c.id]=new THREE.Vector3((Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET))*0.8,0,(Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET))*0.8);
    const t=trafficTargets[c.id]; const dx=t.x-c.pos.x,dz=t.z-c.pos.z; const dist=Math.hypot(dx,dz);
    if(dist<15){ trafficTargets[c.id]=new THREE.Vector3((Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET))*0.8,0,(Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET))*0.8); return; }
    let ty=Math.atan2(dx,dz), dy=ty-c.yaw; while(dy>Math.PI)dy-=Math.PI*2; while(dy<-Math.PI)dy+=Math.PI*2;
    c.yaw+=dy*0.035; c.speed=THREE.MathUtils.lerp(c.speed,15,0.02);
    driveCar(c,0.033);
  });
}

/* ================= PEDESTRIANS ================= */
const peds=[];
function spawnPeds(n){
  for(let i=0;i<n;i++){
    const x=(Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET))*0.72, z=(Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET))*0.72;
    const g=new THREE.Group();
    const b=new THREE.Mesh(new THREE.CapsuleGeometry(0.3,1.25,4,6),new THREE.MeshStandardMaterial({color:0x8899aa}));
    b.position.y=0.9; b.castShadow=true; g.add(b);
    const h=new THREE.Mesh(new THREE.SphereGeometry(0.26,8,8),new THREE.MeshStandardMaterial({color:0xddaabb}));
    h.position.y=1.8; g.add(h);
    g.position.set(x,0,z); scene.add(g);
    peds.push({mesh:g,pos:new THREE.Vector3(x,0,z),yaw:Math.random()*Math.PI*2,state:'walk',t:0,target:new THREE.Vector3(x,0,z)});
  }
}
spawnPeds(26);
function pedThink(dt){
  peds.forEach(p=>{
    p.t+=dt;
    if(p.state==='walk'&&p.t>2.5){ p.target.set(p.pos.x+(Math.random()-0.5)*12,0,p.pos.z+(Math.random()-0.5)*12); p.yaw=Math.atan2(p.target.x-p.pos.x,p.target.z-p.pos.z); p.t=0; p.state='walking'; }
    if(p.state==='walking'){
      const dx=p.target.x-p.pos.x,dz=p.target.z-p.pos.z,dist=Math.hypot(dx,dz);
      if(dist<1.6){p.state='walk';p.t=0;return;}
      p.pos.x+=(dx/dist)*1.7*dt; p.pos.z+=(dz/dist)*1.7*dt; p.mesh.position.copy(p.pos); p.mesh.rotation.y=p.yaw;
    }
    if(wanted>0){
      const d=p.pos.distanceTo(playerPos);
      if(d<14){ p.pos.x-=(playerPos.x-p.pos.x)/d*3.2*dt; p.pos.z-=(playerPos.z-p.pos.z)/d*3.2*dt; p.mesh.position.copy(p.pos); }
    }
  });
}

/* ================= POLICE / WANTED ================= */
let wantedDecay=0;
function addWanted(n){
  wanted=Math.min(6,wanted+n);
  updateHUD();
}
function policeThink(dt){
  if(wanted<=0){ cops.forEach(c=>{c.speed*=0.92;driveCar(c,dt);}); return; }
  if(cops.length<wanted*2+1&&Math.random()<0.025){
    const ang=Math.random()*Math.PI*2, r=45+Math.random()*70;
    const cop=createCar(playerPos.x+Math.sin(ang)*r, playerPos.z+Math.cos(ang)*r,0xffffff,true);
    cop.driver='police'; cops.push(cop);
  }
  cops.forEach(c=>{
    const dx=playerPos.x-c.pos.x,dz=playerPos.z-c.pos.z,dist=Math.hypot(dx,dz);
    let ty=Math.atan2(dx,dz), dy=ty-c.yaw; while(dy>Math.PI)dy-=Math.PI*2; while(dy<-Math.PI)dy+=Math.PI*2;
    c.yaw+=dy*0.055;
    c.speed=THREE.MathUtils.lerp(c.speed,28,0.035);
    driveCar(c,dt);
    // police shoot
    if(dist<55&&dist>8&&performance.now()-c.lastShoot>1100){
      c.lastShoot=performance.now();
      const dir=new THREE.Vector3(dx,0,dz).normalize();
      const start=c.pos.clone().add(new THREE.Vector3(0,1.4,0));
      const raycaster=new THREE.Raycaster(start,dir);
      const hits=raycaster.intersectObject(playerGroup);
      if(hits.length){ health=Math.max(0,health-18); healthRegenT=0; updateHUD(); }
      spawnParticles(start,4,0xffff00,0.25,1.5,0);
    }
    if(dist<4.5){ addWanted(1); health=Math.max(0,health-12); }
  });
  wantedDecay+=dt;
  if(wantedDecay>3){ wanted=Math.max(0,wanted-1); wantedDecay=0; updateHUD(); }
}

/* ================= COMBAT ================= */
const muzzleFlash=new THREE.Mesh(new THREE.SphereGeometry(0.18,8,8),new THREE.MeshBasicMaterial({color:0xffff00}));
muzzleFlash.visible=false; scene.add(muzzleFlash);
const bulletDecals=[];

function shoot(){
  ensureAudio();
  if(weapon.name==='fist'){ melee(); return; }
  const now=performance.now();
  if(now-lastShot<weapon.rof) return;
  lastShot=now;
  playGunshot();
  if(weapon.ammo!==Infinity){ if(ammo<=0) return; ammo--; }
  const dir=new THREE.Vector3(); camera.getWorldDirection(dir);
  // drive-by: shoot from car position if inside vehicle
  const start=inCar&&currentCar? currentCar.pos.clone().add(new THREE.Vector3(0,1.2,0)) : playerPos.clone().add(new THREE.Vector3(0,1.5,0));
  muzzleFlash.position.copy(start).add(dir.clone().multiplyScalar(1.3)); muzzleFlash.visible=true;
  setTimeout(()=>muzzleFlash.visible=false,55);
  spawnParticles(start,2,0xffaa00,0.2,1.2,0);
  const raycaster=new THREE.Raycaster(start,dir,0,weapon.range);
  const targets=[...peds.map(p=>p.mesh),...vehicles.map(v=>v.mesh),...buildings.map(b=>b.mesh)];
  const hits=raycaster.intersectObjects(targets);
  if(hits.length){
    const hit=hits[0];
    spawnParticles(hit.point,3,0x444444,0.3,1,0);
    peds.forEach(p=>{ if(hit.object===p.mesh||p.mesh===hit.object||hit.object.parent===p.mesh){ killPed(p); spawnBlood(hit.point); } });
    vehicles.forEach(c=>{ if(hit.object===c.mesh||c.mesh.children.includes(hit.object)){ c.health-=weapon.dmg; if(c.health<=0) explodeCar(c); } });
    if(wanted<6) addWanted(1);
  } else {
    // bullet travel decal far ahead
    const end=start.clone().add(dir.multiplyScalar(weapon.range));
    spawnParticles(end,1,0x222222,0.4,0.5,0);
  }
  updateHUD();
}
function melee(){
  playHit();
  const dir=new THREE.Vector3(); camera.getWorldDirection(dir);
  const raycaster=new THREE.Raycaster(playerPos.clone().add(new THREE.Vector3(0,1.5,0)),dir,0,2.8);
  const hits=raycaster.intersectObjects(peds.map(p=>p.mesh));
  if(hits.length){ const p=peds.find(p=>p.mesh===hits[0].object); if(p){ killPed(p); spawnBlood(hits[0].point); } }
  if(wanted<6) addWanted(1);
  updateHUD();
  cameraShake=0.12;
}
function killPed(p){
  const i=peds.indexOf(p); if(i<0) return;
  scene.remove(p.mesh); peds.splice(i,1);
  money+=15; score+=75; addWanted(1); updateHUD();
  window.GTI.missionKill();
}
function explodeCar(c){
  playExplosion();
  const i=vehicles.indexOf(c); if(i<0) return;
  const pos=c.pos.clone(); scene.remove(c.mesh); vehicles.splice(i,1);
  const ci=cops.indexOf(c); if(ci>=0) cops.splice(ci,1);
  if(c===currentCar) exitCar();
  spawnParticles(pos,22,0xffaa00,0.9,6,14);
  spawnParticles(pos,12,0xff4400,0.6,4,10);
  money=Math.max(0,money-60); updateHUD(); cameraShake=0.35;
}

/* ================= CAR INTERACTION ================= */
function nearestCar(){
  let best=null,bestD=6.5;
  vehicles.forEach(c=>{ const d=c.pos.distanceTo(playerPos); if(d<bestD){bestD=d;best=c;} });
  return best;
}
function enterCar(){
  if(inCar) return;
  const c=nearestCar(); if(!c) return;
  inCar=true; currentCar=c; c.driver='player'; playerGroup.visible=false;
  enterMsg.style.display='none'; updateHUD();
}
function exitCar(){
  if(!inCar) return;
  inCar=false; if(currentCar){currentCar.driver=null;currentCar=null;}
  playerGroup.visible=true; playerPos.y=0.5; updateHUD();
}

/* ================= PICKUPS ================= */
const pickups=[];
function spawnPickups(){
  const half=(CITY_BLOCKS*(BLOCK+STREET))*0.85;
  const types=['health','armor','money'];
  for(let i=0;i<14;i++){
    const x=(Math.random()-0.5)*half, z=(Math.random()-0.5)*half;
    const type=types[Math.floor(Math.random()*types.length)];
    const g=new THREE.Group();
    let col=0x00ff88, geo=new THREE.SphereGeometry(0.5,10,10);
    if(type==='armor'){col=0x44aaff; geo=new THREE.TorusGeometry(0.5,0.2,6,10);}
    if(type==='money'){col=0xffcc00; geo=new THREE.BoxGeometry(0.6,0.6,0.2);}
    const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:2}));
    m.castShadow=true; g.add(m);
    const l=new THREE.PointLight(col,1.5,10); l.position.y=0.5; g.add(l);
    g.position.set(x,0.6,z); scene.add(g);
    pickups.push({mesh:g,type,pos:new THREE.Vector3(x,0.6,z),rot:Math.random()*6,t:0});
  }
}
spawnPickups();
function pickupThink(dt){
  pickups.forEach(pk=>{
    pk.t+=dt; pk.mesh.position.y=0.6+Math.sin(pk.t*2.5)*0.22; pk.mesh.rotation.y+=dt*pk.rot;
    if(playerPos.distanceTo(pk.pos)<1.8){
      if(pk.type==='health'){ health=Math.min(100,health+30); }
      else if(pk.type==='armor'){ armor=Math.min(100,armor+30); }
      else { money+=100; score+=200; }
      playPickup();
      scene.remove(pk.mesh); pickups.splice(pickups.indexOf(pk),1);
      updateHUD();
    }
  });
}

/* ================= AUDIO (Web Audio procedural) ================= */
let audioCtx;
function ensureAudio(){
  if(!audioCtx){ audioCtx=new(window.AudioContext||window.webkitAudioContext)(); }
}
function playTone(freq,type,time,dur,vol=0.1){
  ensureAudio();
  const t=audioCtx.currentTime+(time||0);
  const o=audioCtx.createOscillator(); const g=audioCtx.createGain();
  o.type=type; o.frequency.setValueAtTime(freq,t);
  g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t+dur);
}
function playGunshot(){ ensureAudio();
  const t=audioCtx.currentTime; const n=audioCtx.createBufferSource();
  const buf=audioCtx.createBuffer(1,audioCtx.sampleRate*0.15,audioCtx.sampleRate);
  const d=buf.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=(Math.random()*2-1)*Math.exp(-i*40);
  n.buffer=buf; n.connect(audioCtx.destination); n.start(t);
}
function playExplosion(){ ensureAudio();
  const t=audioCtx.currentTime; const n=audioCtx.createBufferSource();
  const buf=audioCtx.createBuffer(1,audioCtx.sampleRate*0.6,audioCtx.sampleRate);
  const d=buf.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=(Math.random()*2-1)*Math.exp(-i*8);
  n.buffer=buf; n.connect(audioCtx.destination); n.start(t);
  playTone(60,'sawtooth',0,0.5,0.15);
}
function playSiren(){ ensureAudio();
  const t=audioCtx.currentTime;
  playTone(700,'square',0,0.25,0.12);
  playTone(900,'square',0.28,0.25,0.12);
}
function playEngine(active){ ensureAudio();
  const t=audioCtx.currentTime;
  playTone(active?110:60,'sawtooth',0,0.15,active?0.04:0.02);
}
function playHit(){ ensureAudio(); playTone(180,'square',0,0.12,0.12); }
function playPickup(){ ensureAudio(); playTone(900,'sine',0,0.15,0.1); playTone(1200,'sine',0.1,0.15,0.1); }

/* ================= INPUT ================= */
const keys={}, mouse=new THREE.Vector2(); let pointerLocked=false;
window.addEventListener('keydown',e=>{
  keys[e.code]=true;
  if(e.code==='KeyE') enterCar();
  if(e.code==='KeyF'){ weaponIdx=0; weapon=WEAPONS[0]; ammo=weapon.ammo; updateHUD(); }
  if(e.code==='Digit1'){ weaponIdx=0; weapon=WEAPONS[0]; ammo=weapon.ammo; updateHUD(); }
  if(e.code==='Digit2'){ weaponIdx=1; weapon=WEAPONS[1]; ammo=weapon.ammo; updateHUD(); }
  if(e.code==='Digit3'){ weaponIdx=2; weapon=WEAPONS[2]; ammo=weapon.ammo; updateHUD(); }
  if(e.code==='Digit4'){ weaponIdx=3; weapon=WEAPONS[3]; ammo=weapon.ammo; updateHUD(); }
  if(e.code==='Escape'&&pointerLocked) document.exitPointerLock();
});
window.addEventListener('keyup',e=>{keys[e.code]=false;});
window.addEventListener('mousedown',e=>{
  if(audioCtx) audioCtx.resume();
  if(e.button===0){ if(!pointerLocked) canvas.requestPointerLock(); else shoot(); }
  if(e.button===2){ if(!pointerLocked) canvas.requestPointerLock(); else melee(); }
});
document.getElementById('start-btn').addEventListener('click',()=>{
  if(audioCtx) audioCtx.resume();
  document.getElementById('start-screen').style.display='none';
  gameStarted=true; canvas.requestPointerLock();
});
document.getElementById('restart-btn').addEventListener('click',()=>{
  if(audioCtx) audioCtx.resume();
  document.getElementById('gameover-screen').style.display='none';
  health=100; armor=0; money=0; score=0; wanted=0;
  playerPos.set(0,0.5,0); playerVel.set(0,0,0);
  gameStarted=true; gameOver=false; updateHUD(); canvas.requestPointerLock();
});
window.addEventListener('mousemove',e=>{
  mouse.x=(e.clientX/window.innerWidth)*2-1; mouse.y=-(e.clientY/window.innerHeight)*2+1;
  if(!pointerLocked) return;
  playerYaw-=e.movementX*0.0022; playerPitch-=e.movementY*0.0022;
  playerPitch=Math.max(-Math.PI/2+0.05,Math.min(Math.PI/2-0.05,playerPitch));
});
document.addEventListener('pointerlockchange',()=>{
  pointerLocked=!!document.pointerLockElement;
  if(audioCtx) audioCtx.resume();
});
canvas.addEventListener('click',()=>{if(!pointerLocked&&gameStarted) canvas.requestPointerLock();});
document.getElementById('start-btn').addEventListener('click',()=>{
  document.getElementById('start-screen').style.display='none';
  gameStarted=true; canvas.requestPointerLock();
});
document.getElementById('restart-btn').addEventListener('click',()=>{
  document.getElementById('gameover-screen').style.display='none';
  health=100; armor=0; money=0; score=0; wanted=0;
  playerPos.set(0,0.5,0); playerVel.set(0,0,0);
  gameStarted=true; gameOver=false; updateHUD(); canvas.requestPointerLock();
});
window.addEventListener('resize',()=>{
  camera.aspect=window.innerWidth/window.innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth,window.innerHeight); composer.setSize(window.innerWidth,window.innerHeight);
});
window.addEventListener('contextmenu',e=>e.preventDefault());

/* ================= COLLISION ================= */
function testBuilding(x,z,r){
  for(let i=0;i<buildings.length;i++){
    const b=buildings[i];
    const dx=Math.max(Math.abs(x-b.x)-(b.w/2+r),0), dz=Math.max(Math.abs(z-b.z)-(b.d/2+r),0);
    if(dx===0&&dz===0) return true;
    if(dx*dx+dz*dz<=r*r) return true;
  }
  return false;
}

/* ================= HUD ================= */
function $id(id){return document.getElementById(id);}
function updateHUD(){
  $id('money').textContent='$'+money;
  $id('health').textContent=health;
  $id('armor').textContent=armor;
  $id('weapon').textContent=weapon.name.toUpperCase();
  $id('ammo').textContent=ammo===Infinity?'∞':ammo;
  $id('wanted').textContent=wanted;
  const s='★'.repeat(wanted)+'☆'.repeat(6-wanted);
  $id('wanted-stars').textContent=s;
  $id('wanted-stars').style.color=wanted>0?'#ff2222':'#666';
  $id('wanted-stars').style.textShadow=wanted>0?'0 0 14px #ff0000':'none';
  $id('enter-msg').style.display=inCar?'none':nearestCar()?'block':'none';
  $id('mission').textContent=wanted>0?'WANTED — ESCAPE THE POLICE':'';
}

/* ================= MINIMAP ================= */
mmCanvas=$id('minimap-canvas'); minimapCtx=mmCanvas.getContext('2d'); const MMS=170; mmCanvas.width=MMS; mmCanvas.height=MMS; const MMR=270;
function drawMinimap(){
  minimapCtx.clearRect(0,0,MMS,MMS);
  minimapCtx.fillStyle='rgba(0,0,0,0.55)'; minimapCtx.fillRect(0,0,MMS,MMS);
  minimapCtx.strokeStyle='rgba(0,255,255,0.35)'; minimapCtx.lineWidth=2; minimapCtx.strokeRect(0,0,MMS,MMS);
  const cx=MMS/2,cy=MMS/2;
  minimapCtx.save(); minimapCtx.translate(cx,cy); minimapCtx.rotate(-playerYaw);
  minimapCtx.strokeStyle='rgba(0,255,255,0.55)'; minimapCtx.lineWidth=2;
  minimapCtx.beginPath(); minimapCtx.moveTo(0,-32); minimapCtx.lineTo(0,32); minimapCtx.stroke();
  minimapCtx.restore();
  vehicles.forEach(c=>{
    if(c===currentCar&&inCar) return;
    const dx=c.pos.x-playerPos.x,dz=c.pos.z-playerPos.z;
    if(Math.abs(dx)>MMR||Math.abs(dz)>MMR) return;
    const nx=cx+(dx/MMR)*(MMS/2-7), ny=cy+(dz/MMR)*(MMS/2-7);
    minimapCtx.fillStyle=c.police?'#ff2222':c.driver==='player'?'#00ff88':'#aaaaaa';
    minimapCtx.beginPath(); minimapCtx.arc(nx,ny,3,0,Math.PI*2); minimapCtx.fill();
  });
  peds.forEach(p=>{
    const dx=p.pos.x-playerPos.x,dz=p.pos.z-playerPos.z;
    if(Math.abs(dx)>MMR||Math.abs(dz)>MMR) return;
    minimapCtx.fillStyle='#00ffcc'; minimapCtx.fillRect(cx+(dx/MMR)*(MMS/2-7)-1.5,cy+(dz/MMR)*(MMS/2-7)-1.5,3,3);
  });
  minimapCtx.fillStyle='#00ffff'; minimapCtx.beginPath();
  minimapCtx.moveTo(cx,cy-6); minimapCtx.lineTo(cx-4,cy+6); minimapCtx.lineTo(cx+4,cy+6); minimapCtx.fill();
}

/* ================= MISSION ================= */
let missionTimer=0, missionTarget=null, missionMarker=null, missionType='delivery', missionKills=0, missionKillsTarget=5;
const MISSION_TYPES=['delivery','kill'];
function startMission(){
  missionType=MISSION_TYPES[Math.floor(Math.random()*MISSION_TYPES.length)];
  if(missionType==='delivery'){
    missionTarget=new THREE.Vector3((Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET))*0.85,0,(Math.random()-0.5)*(CITY_BLOCKS*(BLOCK+STREET))*0.85);
    $id('mission').textContent='DELIVERY — REACH THE YELLOW MARKER';
    createMissionMarker(missionTarget,0xffcc00);
  } else {
    missionKills=0; missionKillsTarget=3+Math.floor(Math.random()*4);
    $id('mission').textContent='HITMAN — ELIMINATE '+missionKillsTarget+' TARGETS';
  }
  missionMarker=null;
}
function createMissionMarker(pos,color){
  if(missionMarker){ scene.remove(missionMarker); missionMarker.geometry.dispose(); missionMarker.material.dispose(); }
  const g=new THREE.Group();
  const base=new THREE.Mesh(new THREE.CylinderGeometry(0,1.2,2.4,16),new THREE.MeshBasicMaterial({color}));
  base.position.y=1.2; base.castShadow=true; g.add(base);
  const light=new THREE.PointLight(color,2,15); light.position.y=2; g.add(light);
  g.position.copy(pos); scene.add(g);
  missionMarker=g;
}
function updateMissionMarker(){
  if(missionMarker&&missionTarget) missionMarker.position.copy(missionTarget);
}
function missionThink(dt){
  missionTimer+=dt;
  if(wanted>0){ $id('mission').textContent='WANTED LEVEL '+wanted+' — ESCAPE THE POLICE'; return; }
  if(!missionTarget){ startMission(); }
  if(missionType==='delivery'){
    const d=playerPos.distanceTo(missionTarget);
    if(d<8){ money+=300; score+=1000; if(missionMarker){scene.remove(missionMarker);missionMarker=null;} missionTarget=null; $id('mission').textContent='DELIVERY COMPLETE — +$300'; setTimeout(()=>{$id('mission').textContent='';missionTarget=null;startMission();},1800); }
  } else {
    $id('mission').textContent='HITMAN — ELIMINATE '+missionKills+' / '+missionKillsTarget+' TARGETS';
    if(missionKills>=missionKillsTarget){ money+=400; score+=1200; missionKills=0; missionTarget=null; $id('mission').textContent='CONTRACT COMPLETE — +$400'; setTimeout(()=>{$id('mission').textContent='';missionTarget=null;startMission();},1800); }
  }
}
// expose kill counter for combat
window.GTI.missionKill=()=>{ if(missionType==='kill'){ missionKills++; if(missionKills>=missionKillsTarget){ money+=400; score+=1200; missionTarget=null; $id('mission').textContent='CONTRACT COMPLETE — +$400'; setTimeout(()=>{$id('mission').textContent='';missionTarget=null;startMission();},1800); } } };

/* ================= MAIN LOOP ================= */
let lastTime=performance.now();
let frames=0, fpsTime=performance.now(), currentFPS=60;
function animate(){
  requestAnimationFrame(animate);
  try{
    if(!gameStarted||gameOver){ composer.render(); return; }
    const dt=Math.min(0.05,clock.getDelta());
  const now=performance.now();
  const fdt=Math.min(0.05,(now-lastTime)/1000); lastTime=now;
  frames++;
  if(now-fpsTime>=1000){ currentFPS=frames; frames=0; fpsTime=now; $id('fps').textContent=currentFPS+' fps'; }

  const tod=(Date.now()%400000)/400000;
  const dayFactor=Math.sin((tod-0.25)*Math.PI*2);
  const raining=Math.sin(tod*Math.PI*2*0.5)>0.6&&dayFactor<0.2;
  rain.visible=raining;
  rain.material.opacity=raining?0.5:0;
  if(raining){
    const pos=rain.geometry.attributes.position.array;
    const step=currentFPS<30?2:1; // skip frames when low FPS
    for(let i=1;i<pos.length;i+=3){
      pos[i]-=0.9*step;
      if(pos[i]<0) pos[i]=40;
    }
    rain.geometry.attributes.position.needsUpdate=true;
  }
  scene.background.copy(new THREE.Color().setHSL(0.6,0.6,0.14+Math.max(0,dayFactor)*0.38));
  scene.fog.color.copy(scene.background); sky.material.color.copy(scene.background);
  sun.position.set(60+Math.cos(tod*Math.PI*2)*85,45+Math.sin((tod-0.25)*Math.PI*2)*65,40); sun.lookAt(0,0,0);
  dirLight.position.copy(sun.position); dirLight.shadow.camera.updateProjectionMatrix();
  ambient.intensity=0.3+Math.max(0,dayFactor)*0.55; hemi.intensity=0.55+Math.max(0,dayFactor)*0.45;
  const night=dayFactor<0;
  streetLights.forEach(sl=>{sl.light.intensity=night?5:0; sl.mesh.children[1].material.emissiveIntensity=night?2.4:0;});

  $id('clock').textContent=Math.floor(tod*24).toString().padStart(2,'0')+':'+Math.floor((tod*24*60)%60).toString().padStart(2,'0');
  $id('street').textContent='San Indie — Block '+Math.round(playerPos.x/BLOCK)*BLOCK;

  healthRegenT+=dt;
  if(health<100&&healthRegenT>5){ health=Math.min(100,health+0.4); healthRegenT=0; }

  updateHUD(); drawMinimap(); trafficThink(); pedThink(fdt); policeThink(fdt); pickupThink(fdt); missionThink(fdt); updateMissionMarker();

  // car-to-car collision
  for(let i=0;i<vehicles.length;i++){
    for(let j=i+1;j<vehicles.length;j++){
      const a=vehicles[i],b=vehicles[j];
      const d=a.pos.distanceTo(b.pos);
      if(d<2.2){
        const nx=a.pos.x-b.pos.x, nz=a.pos.z-b.pos.z;
        const len=Math.hypot(nx,nz)||1;
        const push=2.2-len;
        a.pos.x+=(nx/len)*push*0.5; a.pos.z+=(nz/len)*push*0.5;
        b.pos.x-=(nx/len)*push*0.5; b.pos.z-=(nz/len)*push*0.5;
        a.mesh.position.copy(a.pos); b.mesh.position.copy(b.pos);
        a.speed*=0.5; b.speed*=0.5;
        cameraShake=0.08;
        if(d<1.4&&Math.random()<0.3){ playHit(); addWanted(1); }
      }
    }
  }

  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i]; p.position.add(p.userData.v); p.userData.v.y-=p.userData.gravity*dt; p.userData.life-=dt;
    p.material.opacity=Math.max(0,p.userData.life); p.scale.setScalar(p.userData.life);
    if(p.userData.life<=0){ scene.remove(p); p.geometry.dispose(); p.material.dispose(); particles.splice(i,1); }
  }
  for(let i=bulletDecals.length-1;i>=0;i--){ bulletDecals[i].life-=dt; if(bulletDecals[i].life<=0){ scene.remove(bulletDecals[i].mesh); bulletDecals.splice(i,1); } }

  if(cameraShake>0){ cameraShake*=0.88; if(cameraShake<0.01) cameraShake=0; }

  const forward=new THREE.Vector3(Math.sin(playerYaw),0,Math.cos(playerYaw));
  const right=new THREE.Vector3(Math.cos(playerYaw),0,-Math.sin(playerYaw));
  const move=new THREE.Vector3();
  if(keys['KeyW']) move.add(forward); if(keys['KeyS']) move.sub(forward);
  if(keys['KeyA']) move.sub(right); if(keys['KeyD']) move.add(right);
  if(move.length()>0) move.normalize();
  const runSpeed=(keys['ShiftLeft']||keys['ShiftRight'])?SPRINT:PLAYER_SPEED;
  playerVel.lerp(move.multiplyScalar(runSpeed),11*dt);
  if(onGround&&keys['Space']){ playerVel.y=8; onGround=false; }
  playerVel.y-=20*dt;
  let nx=playerPos.x+playerVel.x*dt, nz=playerPos.z+playerVel.z*dt;
  if(!testBuilding(nx,playerPos.z,0.45)) playerPos.x=nx;
  if(!testBuilding(playerPos.x,nz,0.45)) playerPos.z=nz;
  if(playerPos.y+playerVel.y*dt<0.5){ playerPos.y=0.5; playerVel.y=0; onGround=true; } else { playerPos.y+=playerVel.y*dt; onGround=false; }
  playerGroup.position.copy(playerPos); playerGroup.rotation.y=playerYaw; head.rotation.x=-playerPitch; head.rotation.y=playerYaw;

  // simple walk animation
  const parts=playerGroup.userData.parts;
  const moving=move.length()>0&&onGround;
  const walkTime=performance.now()*0.008;
  if(moving){
    parts.armL.rotation.z=Math.sin(walkTime)*0.5;
    parts.armR.rotation.z=-Math.sin(walkTime)*0.5;
    parts.legL.rotation.x=Math.sin(walkTime)*0.6;
    parts.legR.rotation.x=-Math.sin(walkTime)*0.6;
  } else {
    parts.armL.rotation.z=THREE.MathUtils.lerp(parts.armL.rotation.z,0,0.1);
    parts.armR.rotation.z=THREE.MathUtils.lerp(parts.armR.rotation.z,0,0.1);
    parts.legL.rotation.x=THREE.MathUtils.lerp(parts.legL.rotation.x,0,0.1);
    parts.legR.rotation.x=THREE.MathUtils.lerp(parts.legR.rotation.x,0,0.1);
  }

  if(health<=0&&!gameOver){
    gameOver=true; document.getElementById('gameover-screen').style.display='flex';
    document.getElementById('final-score').textContent='Score: '+score+'   |   Money: $'+money;
    if(document.pointerLockElement) document.exitPointerLock();
  }

  if(inCar&&currentCar){
    const c=currentCar;
    const accel=keys['KeyW']||keys['KeyS'];
    if(accel&&Math.abs(c.speed)>1) playEngine(true); else playEngine(false);
    if(keys['KeyW']) c.speed=Math.min(c.speed+0.65,CAR_SPEED);
    if(keys['KeyS']) c.speed=Math.max(c.speed-0.85,-CAR_SPEED*0.5);
    if(keys['KeyA']) c.yaw-=TURN*(Math.abs(c.speed)/CAR_SPEED+0.35);
    if(keys['KeyD']) c.yaw+=TURN*(Math.abs(c.speed)/CAR_SPEED+0.35);
    if(keys['Space']) c.speed*=0.84;
    driveCar(c,dt);
    playerPos.copy(c.pos); playerPos.y=1.55;
    targetCamera(c.pos,c.yaw,true);
  } else { targetCamera(playerPos,playerYaw,false); }

  camera.position.lerp(camTarget,0.11);
  if(cameraShake>0){
    camera.position.x+=(Math.random()-0.5)*cameraShake*6;
    camera.position.y+=(Math.random()-0.5)*cameraShake*6;
  }
  camera.lookAt(playerPos.x+(Math.random()-0.5)*cameraShake*3, playerPos.y+(inCar?0.6:1.6)+(Math.random()-0.5)*cameraShake*3, playerPos.z+(Math.random()-0.5)*cameraShake*3);

  damagePass.uniforms.time.value=now*0.001;
  damagePass.uniforms.health.value=health/100;
  damagePass.uniforms.wanted.value=wanted;
  composer.render();
  }catch(e){
    console.error('GTI animate error:', e);
    const el=document.getElementById('loading');
    if(el){ el.style.opacity='0'; setTimeout(()=>el.remove(),400); }
  }
}
let camTarget=new THREE.Vector3();
function targetCamera(pos,yaw,driving){
  const back=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
  camTarget.copy(pos).add(back.multiplyScalar(driving?7.2:7.6)).add(new THREE.Vector3(0,driving?3.4:5,0));
}

/* ================= BOOT ================= */
try {
  setTimeout(()=>{
    document.getElementById('load-fill').style.width='100%';
    setTimeout(()=>{ document.getElementById('loading').style.opacity='0'; setTimeout(()=>document.getElementById('loading').remove(),400); },400);
  },500);

  animate();

  window.GTI={score,wanted,money,health,enterCar,exitCar,shoot,WEAPONS};
} catch(e){
  console.error('GTI boot error:', e);
  const el=document.getElementById('loading');
  if(el){ el.style.opacity='0'; setTimeout(()=>el.remove(),400); }
}

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createWorld, BLOCKS, CELL, HALF, ROAD, SKY, SUN_DIRECTION } from './game/world.js';
import { makePerson, animatePerson, makeCar, makeWeapons, setPersonWeapon, CAR_STYLES } from './game/actors.js';
import { unlockAudio, playEffect } from './game/audio.js';

const $ = id => document.getElementById(id);
const canvas = document.createElement('canvas');
$('canvas').appendChild(canvas);
const renderer = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.1;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();
scene.background=SKY.horizon.clone();
scene.fog=new THREE.Fog(SKY.horizon.clone(),400,2000);
const camera=new THREE.PerspectiveCamera(58,innerWidth/innerHeight,.3,2400);
scene.add(new THREE.HemisphereLight(0xcfe2f5,0x9a8b70,1.45));
scene.add(new THREE.AmbientLight(0xffd9b0,0.42));
const sunlight=new THREE.DirectionalLight(0xffe3b8,2.5);
sunlight.position.copy(SUN_DIRECTION).multiplyScalar(140);
sunlight.castShadow=true;
sunlight.shadow.mapSize.set(2048,2048);
sunlight.shadow.camera.near=20;
sunlight.shadow.camera.far=400;
sunlight.shadow.camera.left=-85;
sunlight.shadow.camera.right=85;
sunlight.shadow.camera.top=85;
sunlight.shadow.camera.bottom=-85;
sunlight.shadow.bias=-0.0004;
sunlight.shadow.normalBias=0.45;
sunlight.shadow.camera.updateProjectionMatrix();
scene.add(sunlight); scene.add(sunlight.target);
const skyFill=new THREE.DirectionalLight(0x9dc4e0,.18);
skyFill.position.set(70,50,90); scene.add(skyFill);
const world=createWorld(scene);
let composer=null, bloomPass=null;
try{
  composer=new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene,camera));
  bloomPass=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.3,.55,.86);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
}catch(error){
  console.warn('Post-processing is not available; rendering directly.',error);
  composer=null;
}
const player=makePerson(0xe9a65e,0xb67d5a,0x35424d,0x2a2320,{sleeves:'short'});
const weaponHolder=makeWeapons();player.add(weaponHolder);scene.add(player);
const mm=$('minimap-canvas'); mm.width=170; mm.height=170;
const map=mm.getContext('2d');
const WEAPONS=[{name:'FIST',ammo:Infinity,range:2.5,delay:.45},{name:'PISTOL',ammo:36,range:65,delay:.35},{name:'SHOTGUN',ammo:16,range:27,delay:.75},{name:'SMG',ammo:90,range:55,delay:.13}];
const state={started:false,over:false,health:100,armor:0,money:0,score:0,wanted:0,weapon:1,ammo:WEAPONS.map(w=>w.ammo),yaw:0,pitch:0,inCar:false,car:null,position:new THREE.Vector3(0,0,0),speed:0,walk:0,lastShot:-Infinity,wantedTimer:0,mission:null,missionDelay:0,missionNotice:'',damageFlash:0,verticalVelocity:0,jobs:0};
const keys=new Set(), cars=[], pedestrians=[], cops=[], pickups=[];
const cameraTarget=new THREE.Vector3(), cameraLook=new THREE.Vector3();
const tracerGeometry=new THREE.BufferGeometry();
tracerGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3));
const tracer=new THREE.Line(tracerGeometry,new THREE.LineBasicMaterial({color:0xffd28a,transparent:true,opacity:.9,depthWrite:false}));
tracer.frustumCulled=false;tracer.visible=false;scene.add(tracer);
let tracerLife=0, mouseFiring=false;
const muzzle=new THREE.Mesh(new THREE.OctahedronGeometry(.2),new THREE.MeshBasicMaterial({color:0xffd481}));
muzzle.visible=false;scene.add(muzzle);
let pointerLocked=false, pointerUnavailable=false, lastFrame=performance.now(), elapsed=0, fpsFrames=0, fpsClock=0;

let carStyleSeed=0;
function carAt(x,z,color,kind='traffic',axis=0,direction=1,style){
  const look=style||CAR_STYLES[(carStyleSeed++)%CAR_STYLES.length];
  const mesh=makeCar(color,kind==='police',look); mesh.position.set(x,0,z); scene.add(mesh);
  const car={mesh,pos:new THREE.Vector3(x,0,z),yaw:axis?Math.PI/2:0,speed:0,kind,axis,direction,shootTimer:2,health:100,impactCooldown:0};
  if(direction<0) car.yaw+=Math.PI;
  mesh.rotation.y=car.yaw; cars.push(car); if(kind==='police') cops.push(car); return car;
}
function spawnActors(){
  const start=carAt(0,4.5,0xd7804e,'parked'); start.yaw=0;
  const palette=[0xc9c4b6,0x7d8a7c,0x9b3f36,0x2f3d4a,0xd9a24a,0x587a8a,0x3f5548];
  for(let i=0;i<26;i++){
    const axis=i%2, direction=i%4<2?1:-1;
    const lane=-HALF+(1+(i%5))*CELL+direction*2.6;
    const along=-HALF+25+((i*47)% (HALF*2-50));
    const car=carAt(axis?along:lane,axis?lane:along,palette[i%palette.length],'traffic',axis,direction); car.speed=10+i%4;
  }
  const shirts=[0x9d7067,0xe1ae72,0x7c9690,0x708399,0xc9b69d,0xb2503f,0x3d5560,0xdcc79a];
  const pants=[0x35424d,0x2b2f36,0x5b5346,0x6f7a70,0x3f4a63];
  const skins=[0xc6906a,0x91644d,0xd9ac87,0x7d5238];
  const looks=[{hat:'cap',sleeves:'short'},{sleeves:'long'},{hat:'bandana',sleeves:'short',shorts:true},{sleeves:'vest',shorts:true,height:.95},{hat:'cap',sleeves:'short',shorts:true,height:1.05},{sleeves:'long',height:.92},{hat:'cap',height:1.03},{sleeves:'short'}];
  for(let i=0;i<36;i++){
    const p=world.randomRoad();
    const look={...looks[i%looks.length],hatColor:[0x2a3a52,0x8d2b2b,0x2f4a34,0xb8b2a2][i%4]};
    const mesh=makePerson(shirts[i%shirts.length],skins[i%skins.length],pants[i%pants.length],0x2a2320,look);
    mesh.position.copy(p); scene.add(mesh);
    pedestrians.push({mesh,pos:p,yaw:i*2.1,walk:Math.random()*8,turn:1+Math.random()*4,alive:true});
  }
}
function clearActors(){
  for(const c of cars) scene.remove(c.mesh); for(const p of pedestrians) scene.remove(p.mesh);
  for(const p of pickups){scene.remove(p.mesh);p.mesh.traverse(part=>{part.geometry?.dispose();part.material?.dispose();});}
  cars.length=0; cops.length=0; pedestrians.length=0; pickups.length=0;
}
function spawnPickups(){
  for(let i=0;i<10;i++){
    const type=i%2?'armor':'health', pos=world.randomRoad();
    const group=new THREE.Group();
    const material=new THREE.MeshStandardMaterial({color:type==='health'?0xe86c60:0x69b5df,emissive:type==='health'?0x7d201a:0x1e5368,emissiveIntensity:.5});
    const symbol=new THREE.Mesh(type==='health'?new THREE.OctahedronGeometry(.65):new THREE.TorusGeometry(.55,.18,8,16),material);
    group.add(symbol);group.position.copy(pos);group.position.y=1.1;scene.add(group);
    pickups.push({mesh:group,pos,type,cooldown:0});
  }
}
function updatePickups(dt){
  for(const p of pickups){
    if(p.cooldown>0){p.cooldown-=dt;if(p.cooldown<=0)p.mesh.visible=true;continue;}
    p.mesh.rotation.y+=dt*1.5;p.mesh.position.y=1.1+Math.sin(elapsed*2)*.18;
    if(p.pos.distanceTo(state.position)<2 && (p.type==='health'?state.health<100:state.armor<100)){
      if(p.type==='health')state.health=Math.min(100,state.health+35); else state.armor=Math.min(100,state.armor+35);
      p.mesh.visible=false;p.cooldown=50;playEffect('pickup');
    }
  }
}
let marker;
function clearMarker(){
  if(!marker)return;
  scene.remove(marker);marker.traverse(part=>{part.geometry?.dispose();part.material?.dispose();});marker=null;
}
function setMarker(target,color){
  clearMarker();
  marker=new THREE.Group();
  const ring=new THREE.Mesh(new THREE.TorusGeometry(3,.16,8,32),new THREE.MeshBasicMaterial({color})); ring.rotation.x=Math.PI/2; ring.position.y=.35; marker.add(ring);
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(1.6,1.6,6,20,1,true),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide})); beam.position.y=3; marker.add(beam);
  marker.position.copy(target); scene.add(marker);
}
function newMission(){
  let target; do { target=world.randomRoad(); } while(target.distanceTo(state.position)<75);
  state.mission={target,phase:'pickup',remaining:0};
  setMarker(target,0x70d9cf);
}
function reset(){
  clearActors(); keys.clear();
  tracer.visible=false;muzzle.visible=false;tracerLife=0;mouseFiring=false;
  Object.assign(state,{over:false,health:100,armor:0,money:0,score:0,wanted:0,weapon:1,ammo:WEAPONS.map(w=>w.ammo),yaw:0,pitch:0,inCar:false,car:null,speed:0,walk:0,lastShot:-Infinity,wantedTimer:0,missionDelay:0,missionNotice:'',damageFlash:0,verticalVelocity:0,jobs:0});
  state.position.set(0,0,0); player.visible=true; player.position.copy(state.position);
  setPersonWeapon(weaponHolder,state.weapon);
  spawnActors(); spawnPickups(); newMission(); camera.position.set(0,5,-9); camera.lookAt(0,1,0); updateHUD();
}
function addWanted(){state.wanted=Math.min(5,state.wanted+1); state.wantedTimer=0;}
function damage(amount){
  const absorbed=Math.min(state.armor,amount); state.armor-=absorbed; state.health=Math.max(0,state.health-(amount-absorbed)); state.damageFlash=.5;
  if(state.health===0 && !state.over){
    state.over=true; keys.clear(); $('final-score').textContent=`Score: ${state.score}   |   $${state.money}`;
    document.body.classList.add('menu-open'); $('gameover-screen').style.display='flex';
    if(document.pointerLockElement) document.exitPointerLock();
  }
}
function nearestCar(){let best=null, distance=5; for(const car of cars){ if(car.kind==='police')continue; const d=car.pos.distanceTo(state.position); if(d<distance){distance=d;best=car;} } return best;}
function interact(){
  if(state.inCar){
    const c=state.car;
    const candidates=[1,-1,2,-2].map(n=>new THREE.Vector3(c.pos.x+Math.cos(c.yaw)*3*n,0,c.pos.z-Math.sin(c.yaw)*3*n));
    const exit=candidates.find(p=>!world.collides(p.x,p.z,.5));
    if(!exit) return;
    state.position.copy(exit); state.inCar=false; state.car=null; state.speed=0; c.speed=0; c.kind='parked'; player.visible=true; state.yaw=c.yaw;
  } else {
    const c=nearestCar(); if(!c || c.kind==='police') return;
    state.inCar=true; state.car=c; c.kind='player'; c.speed=0; player.visible=false; playEffect('enter');
  }
}
function canSee(from,to){
  const d=from.distanceTo(to); const steps=Math.ceil(d/2);
  for(let i=1;i<steps;i++){const t=i/steps; if(world.collides(THREE.MathUtils.lerp(from.x,to.x,t),THREE.MathUtils.lerp(from.z,to.z,t),0)) return false;} return true;
}
function shoot(){
  const w=WEAPONS[state.weapon];
  if(elapsed-state.lastShot<w.delay || state.ammo[state.weapon]<=0) return;
  state.lastShot=elapsed; playEffect(state.weapon===0?'punch':'shot');
  if(Number.isFinite(state.ammo[state.weapon])) state.ammo[state.weapon]--;
  const from=state.position.clone().add(new THREE.Vector3(0,1.25,0));
  const dir=new THREE.Vector3(Math.sin(state.yaw)*Math.cos(state.pitch),Math.sin(state.pitch),Math.cos(state.yaw)*Math.cos(state.pitch));
  let best=null, bestDistance=w.range, targetType=null;
  // Choose the closest object on the shot path, so a car cannot be shot through.
  for(const p of pedestrians){
    if(!p.alive) continue;
    const target=p.pos.clone().add(new THREE.Vector3(0,1.2,0));
    const delta=target.clone().sub(from), distance=delta.dot(dir);
    if(distance>0 && distance<bestDistance && delta.addScaledVector(dir,-distance).length()<.8 && canSee(from,target)){best=p;bestDistance=distance;targetType='pedestrian';}
  }
  if(state.weapon!==0){
    for(const c of cars){
      if(c===state.car) continue;
      const target=c.pos.clone().add(new THREE.Vector3(0,1,0)); const delta=target.clone().sub(from),distance=delta.dot(dir);
      if(distance>0 && distance<bestDistance && delta.addScaledVector(dir,-distance).length()<1.6 && canSee(from,target)){best=c;bestDistance=distance;targetType='vehicle';}
    }
  }
  if(targetType==='pedestrian'){
    best.alive=false;best.mesh.rotation.z=Math.PI/2;best.mesh.position.y=.12;state.money+=15;state.score+=75;addWanted();
  } else if(targetType==='vehicle') addWanted();
  if(state.weapon!==0){
    let visibleDistance=bestDistance;
    for(let d=1;d<bestDistance;d+=1){if(world.collides(from.x+dir.x*d,from.z+dir.z*d,0)){visibleDistance=d;break;}}
    const a=tracer.geometry.attributes.position;
    a.setXYZ(0,from.x,from.y,from.z);a.setXYZ(1,from.x+dir.x*visibleDistance,from.y+dir.y*visibleDistance,from.z+dir.z*visibleDistance);a.needsUpdate=true;
    tracer.visible=true;tracerLife=.16;
    muzzle.position.copy(from).addScaledVector(dir,1);muzzle.visible=true;
    muzzle.scale.setScalar(state.weapon===2?1.5:1);
    $('crosshair').classList.add('fired');
  }
}
function moveCar(car,dt){
  const nx=car.pos.x+Math.sin(car.yaw)*car.speed*dt, nz=car.pos.z+Math.cos(car.yaw)*car.speed*dt;
  if(!world.collides(nx,nz,1.2)){car.pos.set(nx,0,nz);} else {
    const impact=Math.abs(car.speed);
    if(car.kind==='player' && impact>8 && car.impactCooldown<=0){car.health=Math.max(0,car.health-(impact-6)*1.5);car.impactCooldown=.8;}
    car.speed*= -.18;
  }
  car.mesh.position.copy(car.pos); car.mesh.rotation.y=car.yaw;
  for(const wheel of car.mesh.userData.wheels || []) wheel.rotation.x+=car.speed*dt*2;
}
function updateTraffic(dt){
  for(const car of cars){
    if(car.kind!=='traffic') continue;
    const limit=HALF-8;
    if(car.axis){car.pos.x+=car.direction*car.speed*dt;if(Math.abs(car.pos.x)>limit) car.pos.x=-Math.sign(car.pos.x)*limit;}
    else {car.pos.z+=car.direction*car.speed*dt;if(Math.abs(car.pos.z)>limit) car.pos.z=-Math.sign(car.pos.z)*limit;}
    car.mesh.position.copy(car.pos);
    for(const wheel of car.mesh.userData.wheels || []) wheel.rotation.x+=car.speed*dt*2;
  }
  for(const p of pedestrians){
    if(!p.alive) continue;
    p.turn-=dt;
    if(p.turn<=0){p.yaw+=(Math.random()-.5)*1.5; p.turn=2+Math.random()*4;}
    const x=p.pos.x+Math.sin(p.yaw)*1.4*dt,z=p.pos.z+Math.cos(p.yaw)*1.4*dt;
    if(world.collides(x,z,.5)) p.yaw+=Math.PI; else p.pos.set(x,0,z);
    p.mesh.position.copy(p.pos); p.mesh.rotation.y=p.yaw; p.walk+=dt; animatePerson(p.mesh,p.walk);
  }
}
function updatePolice(dt){
  if(state.wanted===0){ for(const cop of cops){scene.remove(cop.mesh);const i=cars.indexOf(cop);if(i>=0)cars.splice(i,1);} cops.length=0; return; }
  if(cops.length<Math.min(3,state.wanted) && Math.random()<dt*.25){
    let p; let tries=0; do {p=world.randomRoad(); tries++;} while((p.distanceTo(state.position)<35 || p.distanceTo(state.position)>100) && tries<25);
    carAt(p.x,p.z,0xffffff,'police');
  }
  let nearby=false;
  for(const c of cops){
    const distance=c.pos.distanceTo(state.position); if(distance<55) nearby=true;
    const target=Math.atan2(state.position.x-c.pos.x,state.position.z-c.pos.z);
    const diff=Math.atan2(Math.sin(target-c.yaw),Math.cos(target-c.yaw)); c.yaw+=THREE.MathUtils.clamp(diff,-1.5*dt,1.5*dt);
    c.speed=THREE.MathUtils.damp(c.speed,distance>8?18:0,1.4,dt); moveCar(c,dt);
    c.shootTimer-=dt;
    if(distance<28&&distance>4&&c.shootTimer<=0&&canSee(c.pos,state.position)){damage(8);c.shootTimer=2.5;}
  }
  if(!nearby) state.wantedTimer+=dt; else state.wantedTimer=0;
  if(state.wantedTimer>12){state.wanted--;state.wantedTimer=0;}
}
function updateMission(dt){
  if(state.missionDelay>0){state.missionDelay-=dt;if(state.missionDelay<=0)newMission();return;}
  const mission=state.mission;if(!mission)return;
  if(mission.phase==='deliver'){
    mission.remaining-=dt;
    if(mission.remaining<=0){
      state.mission=null;state.missionDelay=4;state.missionNotice='زمان تموم شد — مأموریت بعدی در راهه';
      clearMarker(); return;
    }
  }
  const dx=state.position.x-mission.target.x,dz=state.position.z-mission.target.z;
  if(Math.hypot(dx,dz)<5){
    if(mission.phase==='pickup'){
      let next;do{next=world.randomRoad();}while(next.distanceTo(state.position)<100);
      mission.target=next;mission.phase='deliver';mission.remaining=120;setMarker(next,0xf5bd5d);playEffect('pickup');
    }else{
      playEffect('pickup');state.jobs++;const reward=300+Math.min(200,(state.jobs-1)*25);
      state.money+=reward;state.score+=1000;state.mission=null;state.missionDelay=4;state.missionNotice=`تحویل انجام شد  ·  +$${reward}`;
      clearMarker();
    }
  }
  if(marker) marker.rotation.y+=dt*.3;
}
function updateHUD(){
  $('money').textContent='$'+state.money; $('health').textContent=Math.ceil(state.health); $('armor').textContent=state.armor;
  $('wanted').textContent=state.wanted; $('wanted-stars').textContent='★'.repeat(state.wanted)+'☆'.repeat(5-state.wanted);
  document.querySelectorAll('[data-weapon]').forEach(button=>{const selected=Number(button.dataset.weapon)===state.weapon;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));});
  $('weapon').textContent=WEAPONS[state.weapon].name; $('ammo').textContent=Number.isFinite(state.ammo[state.weapon])?state.ammo[state.weapon]:'∞';
  $('enter-msg').style.display=!state.inCar&&nearestCar()?'block':'none';
  const mission=state.mission;
  const meters=mission?Math.round(Math.hypot(state.position.x-mission.target.x,state.position.z-mission.target.z)):0;
  const objective=mission?.phase==='deliver'?`تحویل بسته · ${Math.ceil(mission.remaining)} ثانیه`:'بسته رو از نشانگر فیروزه‌ای بردار';
  $('mission').textContent=state.missionDelay>0?state.missionNotice:state.wanted>0?`از پلیس فاصله بگیر · ${meters}m`:`${objective} · ${meters}m`;
  $('speed').style.display=state.inCar?'block':'none';
  $('speed-value').textContent=state.inCar?Math.round(Math.abs(state.car.speed)*3.6):0;
  $('car-health').textContent=state.inCar?`خودرو ${Math.ceil(state.car.health)}٪`:'';
  $('street').textContent=`${world.streetNameAt(state.position.x,state.position.z)}  ·  ${state.inCar?'DRIVING':'ON FOOT'}`;
  const gameMinutes=(8*60+Math.floor(elapsed*2))%(24*60);
  $('clock').textContent=String(Math.floor(gameMinutes/60)).padStart(2,'0')+':'+String(gameMinutes%60).padStart(2,'0');
  document.body.classList.toggle('damaged',state.damageFlash>0);
}
function drawMap(){
  const size=170,range=165,center=85,scale=(size-14)/(2*range);
  map.clearRect(0,0,size,size);map.fillStyle='#142825';map.fillRect(0,0,size,size);
  map.save();map.beginPath();map.rect(0,0,size,size);map.clip();
  map.strokeStyle='#6d8272';map.lineWidth=ROAD*scale;
  for(let n=0;n<=BLOCKS;n++){
    const coordinate=-HALF+n*CELL;
    const x=center+(coordinate-state.position.x)*scale,z=center+(coordinate-state.position.z)*scale;
    map.beginPath();map.moveTo(x,0);map.lineTo(x,size);map.stroke();
    map.beginPath();map.moveTo(0,z);map.lineTo(size,z);map.stroke();
  }
  if(state.mission){
    const roadAt=value=>Math.max(-HALF,Math.min(HALF,Math.round((value+HALF)/CELL)*CELL-HALF));
    const sx=roadAt(state.position.x),sz=roadAt(state.position.z),tx=roadAt(state.mission.target.x),tz=roadAt(state.mission.target.z);
    const project=(x,z)=>[center+(x-state.position.x)*scale,center+(z-state.position.z)*scale];
    const path=Math.abs(state.position.x-sx)<Math.abs(state.position.z-sz)
      ? [[state.position.x,state.position.z],[sx,state.position.z],[sx,sz],[tx,sz],[tx,tz],[state.mission.target.x,tz],[state.mission.target.x,state.mission.target.z]]
      : [[state.position.x,state.position.z],[state.position.x,sz],[sx,sz],[sx,tz],[tx,tz],[tx,state.mission.target.z],[state.mission.target.x,state.mission.target.z]];
    map.beginPath();path.forEach((point,index)=>{const [x,z]=project(...point);if(index)map.lineTo(x,z);else map.moveTo(x,z);});
    map.strokeStyle=state.mission.phase==='pickup'?'#70d9cf':'#f8c16c';map.lineWidth=2;map.setLineDash([3,3]);map.stroke();map.setLineDash([]);
  }
  if(state.mission){const x=center+(state.mission.target.x-state.position.x)*scale,z=center+(state.mission.target.z-state.position.z)*scale;map.fillStyle=state.mission.phase==='pickup'?'#70d9cf':'#f8c16c';map.beginPath();map.arc(THREE.MathUtils.clamp(x,5,size-5),THREE.MathUtils.clamp(z,5,size-5),4,0,Math.PI*2);map.fill();}
  for(const c of cops){map.fillStyle='#f36d62';map.beginPath();map.arc(center+(c.pos.x-state.position.x)*scale,center+(c.pos.z-state.position.z)*scale,3,0,Math.PI*2);map.fill();}
  for(const place of world.landmarks){
    const x=center+(place.x-state.position.x)*scale,z=center+(place.z-state.position.z)*scale;
    if(x<6||x>size-6||z<6||z>size-6)continue;
    map.fillStyle='#f4efe0';map.beginPath();map.moveTo(x,z-5);map.lineTo(x+4,z);map.lineTo(x,z+5);map.lineTo(x-4,z);map.closePath();map.fill();
  }
  map.translate(center,center);map.rotate(-state.yaw);map.fillStyle='#f7f4e8';map.beginPath();map.moveTo(0,7);map.lineTo(-4,-5);map.lineTo(4,-5);map.closePath();map.fill();map.restore();
}
function update(dt){
  elapsed+=dt;state.lastShot=Math.min(state.lastShot,elapsed);state.damageFlash=Math.max(0,state.damageFlash-dt);
  world.update?.(dt);
  tracerLife-=dt;if(tracerLife<=0){tracer.visible=false;muzzle.visible=false;$('crosshair').classList.remove('fired');}
  if(mouseFiring && state.weapon===3)shoot();
  updateTraffic(dt);updatePolice(dt);updatePickups(dt);updateMission(dt);
  if(state.over) return;
  if(state.inCar && state.car){
    const c=state.car;
    c.impactCooldown=Math.max(0,c.impactCooldown-dt);
    const throttle=(keys.has('KeyW')?1:0)-(keys.has('KeyS')?1:0);
    c.speed+=throttle*24*dt; c.speed=THREE.MathUtils.clamp(c.speed,-12,30);
    c.speed*=Math.exp(-(keys.has('Space')?3.5:.7)*dt);
    const steer=(keys.has('KeyA')?1:0)-(keys.has('KeyD')?1:0);
    c.yaw+=steer*1.6*dt*Math.min(1,Math.abs(c.speed)/7)*(c.speed<0?-1:1);
    moveCar(c,dt);state.position.copy(c.pos);state.yaw=c.yaw;
    for(const other of cars){
      if(other===c) continue;
      const d=c.pos.distanceTo(other.pos);
      if(d<2.5&&Math.abs(c.speed)>5){
        if(c.impactCooldown<=0){c.health=Math.max(0,c.health-(Math.abs(c.speed)-4));c.impactCooldown=.8;}
        c.speed*=.35;break;
      }
    }
    if(c.health<=0){
      damage(25);
      interact();
      if(state.inCar){state.inCar=false;state.car=null;player.visible=true;state.position.copy(c.pos);}
      scene.remove(c.mesh);const index=cars.indexOf(c);if(index>=0)cars.splice(index,1);
    }
  } else {
    const forward=(keys.has('KeyW')?1:0)-(keys.has('KeyS')?1:0), side=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0);
    const v=new THREE.Vector3(Math.sin(state.yaw)*forward-Math.cos(state.yaw)*side,0,Math.cos(state.yaw)*forward+Math.sin(state.yaw)*side);
    if(v.lengthSq()>0){v.normalize().multiplyScalar((keys.has('ShiftLeft')?9:5.5)*dt); if(!world.collides(state.position.x+v.x,state.position.z,.4))state.position.x+=v.x;if(!world.collides(state.position.x,state.position.z+v.z,.4))state.position.z+=v.z;state.walk+=dt*2.2;animatePerson(player,state.walk);} else animatePerson(player,0);
    state.verticalVelocity-=18*dt; state.position.y=Math.max(0,state.position.y+state.verticalVelocity*dt);
    if(state.position.y===0 && state.verticalVelocity<0)state.verticalVelocity=0;
    player.position.copy(state.position);player.rotation.y=state.yaw;weaponHolder.rotation.x=-state.pitch;
    if(state.weapon>0) player.userData.limbs[0].rotation.x=-1.25-state.pitch;
  }
  const yaw=state.inCar?state.car.yaw:state.yaw;
  const distance=state.inCar?9:7.5;
  let clearDistance=distance;
  for(let d=1;d<=distance;d+=.5){
    if(world.collides(state.position.x-Math.sin(yaw)*d,state.position.z-Math.cos(yaw)*d,.25)){clearDistance=Math.max(1,d-.5);break;}
  }
  cameraTarget.set(state.position.x-Math.sin(yaw)*clearDistance,(state.inCar?4.7:4.2)+state.position.y,state.position.z-Math.cos(yaw)*clearDistance);
  camera.position.lerp(cameraTarget,1-Math.exp(-5*dt));
  const lookDistance=state.inCar?10:18;
  cameraLook.set(state.position.x+Math.sin(yaw)*lookDistance,state.position.y+1.3+(state.inCar?0:Math.tan(state.pitch)*lookDistance),state.position.z+Math.cos(yaw)*lookDistance); camera.lookAt(cameraLook);
  // Keep the shadow frustum centred on the player.
  sunlight.target.position.set(state.position.x,0,state.position.z);
  sunlight.position.set(
    state.position.x+SUN_DIRECTION.x*140,
    SUN_DIRECTION.y*140,
    state.position.z+SUN_DIRECTION.z*140
  );
  updateHUD();drawMap();
}
function frame(now){
  requestAnimationFrame(frame);const dt=Math.min(Math.max((now-lastFrame)/1000,0),.05);lastFrame=now;
  if(!state.started||state.over) return;
  try {update(dt);if(composer)composer.render();else renderer.render(scene,camera);fpsFrames++;fpsClock+=Math.min((now-(frame.previous||now))/1000,1);frame.previous=now;if(fpsClock>=1){$('fps').textContent=Math.round(fpsFrames/fpsClock)+' fps';fpsClock=0;fpsFrames=0;}}
  catch(error){console.error('Game loop failed:',error);state.over=true;$('final-score').textContent='مشکلی در اجرای بازی پیش آمد. دوباره تلاش کن.';document.body.classList.add('menu-open');$('gameover-screen').style.display='flex';}
}
function selectWeapon(index){state.weapon=index;setPersonWeapon(weaponHolder,index);updateHUD();}
function lockPointer(){try {if(!canvas.requestPointerLock){pointerUnavailable=true;return;} const p=canvas.requestPointerLock();if(p?.catch)p.catch(()=>{pointerUnavailable=true;});}catch{pointerUnavailable=true;}}
window.addEventListener('keydown',event=>{
  if(!state.started||state.over)return; keys.add(event.code);
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code))event.preventDefault();
  if(event.repeat)return;
  if(event.code==='KeyE')interact();
  if(event.code==='Space' && !state.inCar && state.position.y===0)state.verticalVelocity=7;
  if(event.code==='KeyF')selectWeapon(0);
  if(/^Digit[1-4]$/.test(event.code))selectWeapon(Number(event.code.slice(-1))-1);
});
window.addEventListener('keyup',event=>keys.delete(event.code));window.addEventListener('blur',()=>{keys.clear();mouseFiring=false;});
window.addEventListener('mouseup',event=>{if(event.button===0)mouseFiring=false;});
window.addEventListener('mousedown',event=>{
  if(!state.started||state.over||event.target!==canvas)return;
  if(!pointerLocked&&!pointerUnavailable){lockPointer();return;}
  if(event.button===0){mouseFiring=true;shoot();} else if(event.button===2){const current=state.weapon;state.weapon=0;shoot();state.weapon=current;}
});
window.addEventListener('mousemove',event=>{if(!pointerLocked&&!(pointerUnavailable&&event.buttons))return;if(state.inCar)return;state.yaw-=event.movementX*.0022;state.pitch=THREE.MathUtils.clamp(state.pitch-event.movementY*.002,-.7,.7);});
document.addEventListener('pointerlockchange',()=>{pointerLocked=document.pointerLockElement===canvas;if(!pointerLocked)mouseFiring=false;});
window.addEventListener('contextmenu',event=>{if(event.target===canvas)event.preventDefault();});
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer?.setSize(innerWidth,innerHeight);bloomPass?.setSize(innerWidth,innerHeight);});
function start(){unlockAudio();reset();state.started=true;lastFrame=performance.now();document.body.classList.remove('menu-open');$('start-screen').style.display='none';$('gameover-screen').style.display='none';lockPointer();}
document.querySelectorAll('[data-weapon]').forEach(button=>button.addEventListener('click',()=>{if(state.started&&!state.over)selectWeapon(Number(button.dataset.weapon));}));
$('start-btn').addEventListener('click',start);$('restart-btn').addEventListener('click',start);
reset();$('load-fill').style.width='100%';setTimeout(()=>$('loading')?.remove(),250);
window.GTI={get health(){return state.health;},get wanted(){return state.wanted;},get inCar(){return state.inCar;},get position(){return state.position.clone();},get money(){return state.money;},shoot};
requestAnimationFrame(frame);

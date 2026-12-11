import * as THREE from 'three';
const box = new THREE.BoxGeometry(1,1,1);
const cylinder = new THREE.CylinderGeometry(1,1,1,12);
const materials = new Map();
function mat(color, options={}) {
  const key=JSON.stringify([color,options]);
  if (!materials.has(key)) materials.set(key,new THREE.MeshStandardMaterial({color,roughness:.7,...options}));
  return materials.get(key);
}
function part(parent, geometry, color, x,y,z, sx,sy,sz, options) {
  const mesh=new THREE.Mesh(geometry,mat(color,options));
  mesh.position.set(x,y,z); mesh.scale.set(sx,sy,sz); parent.add(mesh); return mesh;
}
function shadow(parent, width, length) {
  const mesh=new THREE.Mesh(new THREE.CircleGeometry(1,20),new THREE.MeshBasicMaterial({color:0x17221e,transparent:true,opacity:.19,depthWrite:false}));
  mesh.rotation.x=-Math.PI/2; mesh.position.y=.035; mesh.scale.set(width,length,1); parent.add(mesh);
}
export function makePerson(shirt=0xe9a65e, skin=0xb67d5a) {
  const group=new THREE.Group(); shadow(group,.65,.45);
  part(group,box,shirt,0,1.25,0,.62,.72,.35);
  part(group,box,0xf3e5c7,0,1.26,-.18,.1,.52,.02);
  part(group,box,0x282f32,0,.9,0,.65,.09,.37);
  part(group,box,skin,0,1.85,0,.38,.42,.36);
  part(group,box,0x282f32,0,2.08,0,.4,.12,.38);
  const armL=part(group,box,skin,-.42,1.23,0,.19,.7,.2);
  const armR=part(group,box,skin,.42,1.23,0,.19,.7,.2);
  const legL=part(group,box,0x344651,-.16,.5,0,.26,.82,.29);
  const legR=part(group,box,0x344651,.16,.5,0,.26,.82,.29);
  part(group,box,0x252f31,-.16,.12,.07,.28,.16,.43);
  part(group,box,0x252f31,.16,.12,.07,.28,.16,.43);
  group.userData.limbs=[armL,armR,legL,legR];
  return group;
}
export function animatePerson(group, distance) {
  const limbs=group.userData.limbs; if(!limbs) return;
  const swing=Math.sin(distance*7)*.55;
  limbs[0].rotation.x=swing; limbs[1].rotation.x=-swing;
  limbs[2].rotation.x=-swing; limbs[3].rotation.x=swing;
}

// Weapon models point along the character's local +Z (the aiming direction).
export function makeWeapons() {
  const holder=new THREE.Group();
  holder.position.set(-.53,1.48,.53);
  const weapons=[];
  for(let index=0;index<3;index++){
    const gun=new THREE.Group();
    const length=[.78,1.25,1.0][index];
    const metal=index===1?0x594d3d:0x26353b;
    part(gun,box,metal,0,0,length*.34,.22,.22,length,{metalness:.4,roughness:.4});
    part(gun,box,0x1a2427,0,-.19,.05,.14,.32,.17);
    if(index===1){part(gun,box,0x9a6845,0,-.03,-.35,.2,.22,.45);part(gun,box,0x9a6845,0,-.11,.35,.18,.17,.3);}
    if(index===2){part(gun,box,0x1d282b,0,-.22,.18,.16,.34,.22);part(gun,box,0x1d282b,0,.11,.25,.1,.08,.3);}
    gun.visible=false;holder.add(gun);weapons.push(gun);
  }
  holder.userData.weapons=weapons;
  return holder;
}
export function setPersonWeapon(holder,index) {
  holder.userData.weapons.forEach((weapon,i)=>{weapon.visible=index===i+1;});
}

export function makeCar(color=0xd58358, police=false) {
  const group=new THREE.Group(); shadow(group,1.6,2.7);
  const paint=police?0xe6ebe5:color;
  part(group,box,paint,0,.72,0,2.2,.75,4.3,{metalness:.1,roughness:.4});
  part(group,box,paint,0,1.12,-.1,2,.28,3.2,{metalness:.1,roughness:.4});
  part(group,box,0x334e59,0,1.45,-.25,1.75,.62,2.1,{metalness:.2,roughness:.25});
  part(group,box,paint,0,1.8,-.25,1.8,.12,2.2);
  part(group,box,0x9bb4b2,0,.52,2.18,2.12,.15,.12,{metalness:.5,roughness:.3});
  part(group,box,0x9bb4b2,0,.52,-2.18,2.12,.15,.12,{metalness:.5,roughness:.3});
  part(group,box,0xe6ddc5,0,.83,-2.19,.6,.2,.03);
  for(const side of [-1,1]){
    part(group,box,0xb9c3b5,side*1.105,.95,0,.025,.08,3.35,{metalness:.5});
    part(group,box,0x202a2c,side*.83,1.49,-.25,.09,.65,.08);
  }
  for(const x of [-.76,.76]) {
    part(group,box,0xffe6a4,x,.78,2.17,.38,.2,.06,{emissive:0xb18440,emissiveIntensity:.3});
    part(group,box,0xbb302e,x,.78,-2.17,.38,.2,.06);
  }
  const wheels=[];
  for(const x of [-1.12,1.12]) for(const z of [-1.35,1.35]) {
    const wheel=part(group,cylinder,0x1d2426,x,.48,z,.43,.22,.43); wheel.rotation.z=Math.PI/2; wheels.push(wheel);
    const hub=part(group,cylinder,0x9bada7,x*1.08,.48,z,.24,.05,.24,{metalness:.6}); hub.rotation.z=Math.PI/2;
  }
  group.userData.wheels=wheels;
  if(police){
    part(group,box,0x304e72,0,1.94,-.25,.55,.18,.35,{emissive:0x1a3770,emissiveIntensity:.8});
    part(group,box,0xc34840,.45,1.94,-.25,.4,.18,.35,{emissive:0x6c1510,emissiveIntensity:.8});
  }
  return group;
}

import * as THREE from './three.module.js';
import { createStoryCharacter } from './characters.js';
import { buildStation } from './environment.js';
import { applyCinematicCamera } from './camera.js';

const W=540, H=960, canvas=document.querySelector('#stage');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true, powerPreference:'high-performance'});
renderer.setSize(W,H,false);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.12;

const scene=new THREE.Scene();
scene.background=new THREE.Color('#101b2a');
scene.fog=new THREE.FogExp2('#18283a',0.026);

const camera=new THREE.PerspectiveCamera(38,W/H,0.1,110);
const hemi=new THREE.HemisphereLight('#9ebbd7','#27303c',1.35); scene.add(hemi);
const moon=new THREE.DirectionalLight('#a9c9ee',2.5);
moon.position.set(-6,11,6); moon.castShadow=true;
moon.shadow.mapSize.set(1024,1024);
moon.shadow.camera.left=-16; moon.shadow.camera.right=16;
moon.shadow.camera.top=14; moon.shadow.camera.bottom=-14;
scene.add(moon);
const fill=new THREE.DirectionalLight('#547ba8',0.65); fill.position.set(6,6,-10); scene.add(fill);
const station=buildStation(THREE,scene);

// Distant moon and low silhouettes outside the station windows.
const moonDisk=new THREE.Mesh(new THREE.CircleGeometry(1.25,48),
  new THREE.MeshBasicMaterial({color:'#d9e7f4'}));
moonDisk.position.set(-4.7,6.2,-23.5); scene.add(moonDisk);
for(let i=0;i<9;i++){
  const building=new THREE.Mesh(new THREE.BoxGeometry(1.6+Math.random()*1.8,2.0+Math.random()*3.2,1.1),
    new THREE.MeshStandardMaterial({color:'#1e2a39',roughness:1}));
  building.position.set(-11+i*2.7,0.8+building.geometry.parameters.height/2,-25);
  scene.add(building);
}

// Original puppet character: separated geometry parts and independently animated limbs.
const hero=createStoryCharacter({coat:'#386a73',shirt:'#d1b16f',hair:'#45342a',scale:1.05});
hero.root.position.set(1.25,0,1.55);
scene.add(hero.root);

// A small brass key dangles from the character's raised hand.
const key=new THREE.Group();
const keyRing=new THREE.Mesh(new THREE.TorusGeometry(0.12,0.035,8,20),
  new THREE.MeshStandardMaterial({color:'#d7ad5f',metalness:0.65,roughness:0.3}));
key.add(keyRing);
const keyStem=new THREE.Mesh(new THREE.CylinderGeometry(0.025,0.025,0.45,10),
  new THREE.MeshStandardMaterial({color:'#d7ad5f',metalness:0.65,roughness:0.3}));
keyStem.position.y=-0.22; key.add(keyStem);
const keyTooth=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.06,0.06),
  new THREE.MeshStandardMaterial({color:'#d7ad5f',metalness:0.65,roughness:0.3}));
keyTooth.position.set(0.06,-0.36,0); key.add(keyTooth);
key.position.set(1.73,1.53,1.68); scene.add(key);

// A secondary character silhouette appears briefly in the deep background.
const witness=createStoryCharacter({coat:'#493d55',shirt:'#8c9cb0',hair:'#202630',scale:0.78});
witness.root.position.set(-4.35,0,-4.4);
scene.add(witness.root);

// Caption plane is fixed to the camera, with high-contrast kinetic words.
const capCanvas=document.createElement('canvas'); capCanvas.width=1200; capCanvas.height=240;
const capCtx=capCanvas.getContext('2d');
const capTexture=new THREE.CanvasTexture(capCanvas); capTexture.colorSpace=THREE.SRGBColorSpace;
const caption=new THREE.Mesh(new THREE.PlaneGeometry(2.55,0.51),
  new THREE.MeshBasicMaterial({map:capTexture,transparent:true,depthTest:false,depthWrite:false}));
caption.position.set(0,-1.72,-6.2); camera.add(caption); scene.add(camera);

function setCaption(text, highlight=''){
  capCtx.clearRect(0,0,1200,240);
  capCtx.textAlign='center'; capCtx.textBaseline='middle';
  capCtx.font='900 88px Arial';
  capCtx.lineJoin='round'; capCtx.lineWidth=18; capCtx.strokeStyle='rgba(5,10,18,0.98)';
  capCtx.strokeText(text,600,120);
  capCtx.fillStyle='#fffdf6'; capCtx.fillText(text,600,120);
  capTexture.needsUpdate=true;
}

function captionFor(t){
  if(t<2.1) return 'SOMETHING WAS WRONG';
  if(t<4.0) return 'THE CLOCK STOPPED';
  if(t<5.7) return 'AT EXACTLY 3:17';
  if(t<8.3) return 'BUT ITS SHADOW KEPT MOVING';
  if(t<10.1) return 'THEN THE LAST TRAIN ARRIVED';
  return 'WITH NO ONE ABOARD';
}

function updateDust(time){
  const attr=station.dust.geometry.attributes.position;
  const a=attr.array;
  for(let i=0;i<a.length;i+=3){
    a[i+1]+=Math.sin(time*0.8+i*0.013)*0.0015;
    a[i]+=Math.cos(time*0.5+i*0.021)*0.001;
    if(a[i+1]>8.0) a[i+1]=0.4;
  }
  attr.needsUpdate=true;
}

window.renderFrame=(frame)=>{
  const t=frame/24;

  // Clock hands move slightly, then freeze. The bell keeps a faint pendulum swing.
  const hands=station.clockHands;
  hands.minute.rotation.z=t<4.0 ? -Math.PI/2 + t*0.028 : -Math.PI/2+0.112;
  hands.hour.rotation.z=-Math.PI/2.8 + Math.min(t,4)*0.006;
  station.bell.rotation.z=Math.sin(t*2.3)*0.10;

  // The shadow slides independently of the hero, then vanishes as the train arrives.
  const shadowU=Math.max(0,Math.min(1,(t-5.7)/2.6));
  station.shadow.position.x=-2.5+shadowU*4.2;
  const shadowOpacity=t<5.7?0:t<6.4?(t-5.7)*0.18:t<8.3?0.16:(10.1-t)*0.08;
  station.shadow.children.forEach(part=>{part.material.opacity=Math.max(0,shadowOpacity);});
  
  // A train crosses the open station vista with layered motion and a soft smoke plume.
  const trainU=Math.max(0,Math.min(1,(t-8.3)/1.8));
  station.train.position.x=-17+trainU*36;
  station.trainSmoke.position.y=4.1+Math.sin(t*5)*0.24;
  station.trainSmoke.scale.setScalar(0.8+0.18*Math.sin(t*4));

  // Character acting changes with each story beat.
  const pose=t<2.1?'idle':t<4.0?'walk':t<8.3?'inspect':t<10.1?'point':'idle';
  hero.update(t,pose);
  witness.update(t*0.7,'idle');
  key.rotation.z=Math.sin(t*3.2)*0.15;
  key.position.y=1.55+Math.sin(t*4)*0.035;

  updateDust(t);
  setCaption(captionFor(t));
  applyCinematicCamera(camera,t);
  renderer.render(scene,camera);
  return true;
};

window.ready=true;
window.renderFrame(0);

import * as THREE from './three.module.js';
import { createStoryCharacter } from './characters.js';
import { buildStation } from './environment.js';
import { applyCinematicCamera } from './camera.js';

const W=480, H=854, FPS=15, DURATION=42, canvas=document.querySelector('#stage');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
renderer.setSize(W,H,false);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.38;

const scene=new THREE.Scene();
scene.background=new THREE.Color('#243b56');
scene.fog=new THREE.FogExp2('#263d55',0.012);

const camera=new THREE.PerspectiveCamera(50,W/H,0.1,130);
const hemi=new THREE.HemisphereLight('#c8ddf3','#4b4039',2.15); scene.add(hemi);
const moon=new THREE.DirectionalLight('#d8e7f7',3.15);
moon.position.set(-7,12,7); moon.castShadow=true;
moon.shadow.mapSize.set(1024,1024);
moon.shadow.camera.left=-16; moon.shadow.camera.right=16;
moon.shadow.camera.top=14; moon.shadow.camera.bottom=-14;
scene.add(moon);
const warmFill=new THREE.DirectionalLight('#e5a96d',0.85); warmFill.position.set(5,5,4); scene.add(warmFill);
const blueFill=new THREE.DirectionalLight('#6d9ac9',0.65); blueFill.position.set(5,7,-12); scene.add(blueFill);

const station=buildStation(THREE,scene);

// Distant moon and layered skyline beyond the station windows.
const moonDisk=new THREE.Mesh(new THREE.CircleGeometry(1.35,48),new THREE.MeshBasicMaterial({color:'#e4edf4'}));
moonDisk.position.set(-4.7,6.2,-23.5); scene.add(moonDisk);
for(let i=0;i<9;i++){
  const width=1.6+Math.random()*1.8, height=2.0+Math.random()*3.2;
  const building=new THREE.Mesh(new THREE.BoxGeometry(width,height,1.1),new THREE.MeshStandardMaterial({color:'#34465b',roughness:1}));
  building.position.set(-11+i*2.7,height/2,-25); scene.add(building);
}

// The station keeper: centered in the vertical safe area, fully inside the frame.
const hero=createStoryCharacter({coat:'#477783',shirt:'#d9bd81',hair:'#45342a',scale:1.02});
hero.root.position.set(0.8,0,1.45); scene.add(hero.root);
const witness=createStoryCharacter({coat:'#473e55',shirt:'#9aa8b9',hair:'#262b35',scale:0.78});
witness.root.position.set(-4.0,0,-4.6); scene.add(witness.root);

// Small brass key, used as a visual clue and reaction prop.
const key=new THREE.Group();
const brass=new THREE.MeshStandardMaterial({color:'#c69c55',metalness:0.78,roughness:0.28});
const keyRing=new THREE.Mesh(new THREE.TorusGeometry(0.12,0.035,8,20),brass); key.add(keyRing);
const keyStem=new THREE.Mesh(new THREE.CylinderGeometry(0.025,0.025,0.45,10),brass); keyStem.position.y=-0.22; key.add(keyStem);
const keyTooth=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.06,0.06),brass); keyTooth.position.set(0.06,-0.36,0); key.add(keyTooth);
key.position.set(1.26,1.35,1.62); scene.add(key);

// A second shadow behaves independently of the station keeper.
const shadow=station.shadow;
shadow.position.set(-2.2,2.45,-9.22);

// Bold story beats on screen. This preview uses music and foley, not a synthetic narrator.
const capCanvas=document.createElement('canvas'); capCanvas.width=1200; capCanvas.height=240;
const capCtx=capCanvas.getContext('2d');
const capTexture=new THREE.CanvasTexture(capCanvas); capTexture.colorSpace=THREE.SRGBColorSpace;
const caption=new THREE.Mesh(new THREE.PlaneGeometry(2.75,0.55),
  new THREE.MeshBasicMaterial({map:capTexture,transparent:true,depthTest:false,depthWrite:false}));
caption.position.set(0,-1.72,-6.0); camera.add(caption); scene.add(camera);

function setCaption(text){
  capCtx.clearRect(0,0,1200,240);
  capCtx.textAlign='center'; capCtx.textBaseline='middle';
  capCtx.font='900 82px Arial'; capCtx.lineJoin='round';
  capCtx.lineWidth=19; capCtx.strokeStyle='rgba(4,8,14,0.98)';
  capCtx.strokeText(text,600,120);
  capCtx.fillStyle='#fffdf6'; capCtx.fillText(text,600,120);
  capTexture.needsUpdate=true;
}
function captionFor(t){
  if(t<5.2) return 'THE CLOCK ALWAYS STOPPED AT 3:17';
  if(t<10.2) return 'UNTIL THE KEEPER SAW THIS';
  if(t<14.8) return 'THE HANDS HAD NOT MOVED';
  if(t<20.5) return 'BUT THE SHADOW WAS MOVING';
  if(t<28.5) return 'THEN THE LAST TRAIN ARRIVED';
  if(t<33.5) return 'EVERY CARRIAGE WAS EMPTY';
  if(t<38.0) return 'SOMEONE LEFT A KEY';
  return 'THE CLOCK STARTED AGAIN';
}

function updateDust(time){
  const attr=station.dust.geometry.attributes.position, a=attr.array;
  for(let i=0;i<a.length;i+=3){
    a[i+1]+=Math.sin(time*0.8+i*0.013)*0.0018;
    a[i]+=Math.cos(time*0.5+i*0.021)*0.0013;
    if(a[i+1]>8.0) a[i+1]=0.4;
  }
  attr.needsUpdate=true;
}

window.renderFrame=(frame)=>{
  const t=frame/FPS;
  const reveal=Math.max(0,Math.min(1,(t-38)/4));
  const hands=station.clockHands;
  const minuteValue=17+reveal;
  hands.minute.rotation.z=-2*Math.PI*(minuteValue/60);
  hands.hour.rotation.z=-2*Math.PI*((3+minuteValue/60)/12);

  const shadowU=Math.max(0,Math.min(1,(t-14.8)/5.7));
  shadow.position.x=-2.5+shadowU*4.3;
  const shadowOpacity=t<14.8?0:t<16.0?(t-14.8)*0.15:t<20.5?0.18:t<28.5?0.08:0;
  shadow.children.forEach(part=>{part.material.opacity=Math.max(0,shadowOpacity);});

  // Train enters on the actual rails, slows at the platform, and releases a little steam.
  const trainU=Math.max(0,Math.min(1,(t-20.5)/8.0));
  station.train.position.z=-29+trainU*17.0;
  station.trainSmoke.position.y=4.1+Math.sin(t*3.4)*0.20;
  station.trainSmoke.scale.setScalar(0.78+0.16*Math.sin(t*2.8));

  hero.update(t,t<5.2?'idle':t<10.2?'inspect':t<14.8?'point':t<20.5?'inspect':t<28.5?'walk':t<33.5?'inspect':'point');
  witness.update(t*0.7,'idle');
  key.rotation.z=Math.sin(t*2.4)*0.12;
  key.position.y=1.35+Math.sin(t*3.1)*0.025;

  station.lamps.forEach((lamp,i)=>{
    const flicker=1.0+0.05*Math.sin(t*4.0+i*1.7);
    lamp.light.intensity=4.2*flicker;
  });
  updateDust(t);
  setCaption(captionFor(t));
  applyCinematicCamera(camera,t);
  renderer.render(scene,camera);
  return true;
};

window.ready=true;
window.renderFrame(0);

import * as THREE from './three.module.js';

const W=480,H=854, canvas=document.querySelector('#stage');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
renderer.setSize(W,H,false); renderer.setPixelRatio(1);
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene(); scene.background=new THREE.Color('#17243a');
scene.fog=new THREE.Fog('#17243a',18,55);
const camera=new THREE.PerspectiveCamera(42,W/H,.1,100);
const hemi=new THREE.HemisphereLight('#b8d8ff','#302238',2.0); scene.add(hemi);
const moon=new THREE.DirectionalLight('#d6e4ff',2.6); moon.position.set(-5,10,5); moon.castShadow=true; scene.add(moon);
const warm=new THREE.PointLight('#ffb45c',35,18); warm.position.set(2,4,-4); scene.add(warm);
const mat=(color,roughness=1)=>new THREE.MeshStandardMaterial({color,roughness});
const floor= new THREE.Mesh(new THREE.BoxGeometry(18,.4,48),mat('#303b4a')); floor.position.set(0,-.25,-12); floor.receiveShadow=true; scene.add(floor);
function box(w,h,d,color,x,y,z){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(color));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;scene.add(m);return m;}
function cylinder(rt,rb,h,color,x,y,z){const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,16),mat(color));m.position.set(x,y,z);m.castShadow=true;scene.add(m);return m;}
// Station architecture: pillars, roof beams, platform edge and distant lamps.
for(let z=4;z>-32;z-=8){box(.55,7,.55,'#536274',-5,3.3,z);box(.55,7,.55,'#536274',5,3.3,z);box(11,.45,.7,'#38485a',0,6.8,z);}
box(11,.22,48,'#1d2938',0,7.2,-12);
for(let z=3;z>-34;z-=6){box(.12,.18,5,'#d7a85c',-5.4,.05,z);box(.12,.18,5,'#d7a85c',5.4,.05,z);}
for(let z=0;z>-32;z-=10){cylinder(.08,.12,3,'#303c4d',-3,1.5,z);const lamp=new THREE.Mesh(new THREE.SphereGeometry(.22,12,8),new THREE.MeshBasicMaterial({color:'#ffcf7a'}));lamp.position.set(-3,3.2,z);scene.add(lamp);}
// Bench and a large station clock.
box(2.7,.22,.7,'#744c37',2,.9,-7);box(2.7,.8,.18,'#744c37',2,1.3,-7.3);
cylinder(.08,.08,2.2,'#485466',-1.8,4.1,-12);
const clock=new THREE.Group();clock.position.set(-1.8,5.4,-12);scene.add(clock);
const face=new THREE.Mesh(new THREE.CircleGeometry(1.0,48),mat('#e7e0cf'));clock.add(face);
const rim=new THREE.Mesh(new THREE.TorusGeometry(1.02,.09,10,48),mat('#9b774b'));clock.add(rim);
function hand(length,width,angle,color){const h=box(width,length,.06,color,0,length/2,.05);h.rotation.z=angle;clock.add(h);return h;}
const hour=hand(.42,.07,-Math.PI/2,'#222a36'), minute=hand(.7,.045,-Math.PI/2,'#222a36');
// Character is a flat 2D card in a 3D environment, with original drawn features.
const cc=document.createElement('canvas');cc.width=256;cc.height=512;const cx=cc.getContext('2d');
function drawCharacter(t){
 cx.clearRect(0,0,256,512);
 cx.lineJoin='round';cx.lineCap='round';
 // body and limbs
 cx.strokeStyle='#34251f';cx.lineWidth=17;
 cx.beginPath();cx.moveTo(105,340);cx.lineTo(80+Math.sin(t*2)*7,440);cx.moveTo(150,340);cx.lineTo(176+Math.sin(t*2+1)*7,440);cx.stroke();
 cx.fillStyle='#c36f43';cx.strokeStyle='#34251f';cx.lineWidth=12;
 cx.beginPath();cx.ellipse(128,330,65,95,0,0,Math.PI*2);cx.fill();cx.stroke();
 cx.beginPath();cx.moveTo(72,260);cx.lineTo(40,340);cx.moveTo(184,260);cx.lineTo(216,330);cx.stroke();
 cx.fillStyle='#fffdf2';cx.beginPath();cx.arc(128,145,91,0,Math.PI*2);cx.fill();cx.stroke();
 // eyebrows / eyes react to clock
 const look=Math.sin(t*1.3)*8;
 cx.strokeStyle='#30231f';cx.lineWidth=12;cx.beginPath();cx.moveTo(75,100);cx.lineTo(111,91);cx.moveTo(145,91);cx.lineTo(181,100);cx.stroke();
 cx.fillStyle='#211b1a';cx.beginPath();cx.ellipse(94+look,135,10,18,0,0,Math.PI*2);cx.ellipse(162+look,135,10,18,0,0,Math.PI*2);cx.fill();
 cx.strokeStyle='#30231f';cx.lineWidth=9;cx.beginPath();cx.arc(128,176,22,.15,Math.PI-.15);cx.stroke();
}
const tex=new THREE.CanvasTexture(cc);const card=new THREE.Mesh(new THREE.PlaneGeometry(1.75,3.5),new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide,depthWrite:false}));
card.position.set(1.2,1.8,-3.5);scene.add(card);
// A moving shadow-like shape appears behind the character as the reveal.
const shadow=new THREE.Mesh(new THREE.CircleGeometry(.72,32),new THREE.MeshBasicMaterial({color:'#090d18',transparent:true,opacity:.0,side:THREE.DoubleSide}));
shadow.scale.set(1,1.7,1);shadow.position.set(2.2,1.8,-5.2);scene.add(shadow);
const titleCanvas=document.createElement('canvas');titleCanvas.width=900;titleCanvas.height=150;const tx=titleCanvas.getContext('2d');
const titleTex=new THREE.CanvasTexture(titleCanvas);
const title=new THREE.Mesh(new THREE.PlaneGeometry(7,.9),new THREE.MeshBasicMaterial({map:titleTex,transparent:true,depthTest:false}));
title.position.set(0,5.2,-2);scene.add(title);
window.renderFrame=(frame)=>{
 const t=frame/12;
 drawCharacter(t);tex.needsUpdate=true;
 // The clock hand creeps, then snaps back to 3:17; the camera glides past the set.
 minute.rotation.z=-Math.PI/2+Math.min(t/7,1)*.2;
 hour.rotation.z=-Math.PI/2+Math.min(t/7,1)*.05;
 shadow.material.opacity=t>4?Math.min((t-4)*.25,.55):0;
 card.position.x=1.2+Math.sin(t*1.2)*.12;
 camera.position.set(Math.sin(t*.16)*1.1,2.4+Math.sin(t*.2)*.12,5-t*.42);
 camera.lookAt(-.4,2.1,-7-t*.35);
 tx.clearRect(0,0,900,150);tx.textAlign='center';tx.font='bold 56px Arial';tx.lineWidth=8;tx.strokeStyle='#10131d';tx.fillStyle='#fff';tx.strokeText(t<2?'EVERY NIGHT...':t<5?'THE CLOCK STOPPED':'BUT THE SHADOW MOVED',450,92);tx.fillText(t<2?'EVERY NIGHT...':t<5?'THE CLOCK STOPPED':'BUT THE SHADOW MOVED',450,92);titleTex.needsUpdate=true;
 renderer.render(scene,camera);
 return true;
};
window.ready=true;
window.renderFrame(0);

import * as THREE from './three.module.js';

const smooth = x => x*x*(3-2*x);
const mix = (a,b,t) => a+(b-a)*t;
function mix3(a,b,t){return new THREE.Vector3(mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t));}

// Each shot is an intentional cut with its own camera path, not one generic zoom.
const shots = [
  {start:0,end:2.1,from:[-6.8,8.3,14.8],to:[-2.8,5.0,10.5],lookFrom:[0,2,-4],lookTo:[0,3,-7]},
  {start:2.1,end:4.0,from:[-3.8,3.4,8.4],to:[-1.4,3.0,6.3],lookFrom:[0.8,1.8,-1],lookTo:[1.0,2.0,-3.6]},
  {start:4.0,end:5.7,from:[-0.6,6.5,1.7],to:[0.2,6.1,1.4],lookFrom:[0,6.2,-9.2],lookTo:[0,6.2,-9.2]},
  {start:5.7,end:8.3,from:[4.8,3.8,7.5],to:[2.1,3.3,5.4],lookFrom:[0.4,2.0,-4],lookTo:[0.1,2.2,-8]},
  {start:8.3,end:10.1,from:[-5.5,2.5,4.4],to:[-2.0,2.8,3.2],lookFrom:[-1,1.7,-16],lookTo:[3.5,2.0,-16]},
  {start:10.1,end:12.0,from:[-5.0,5.7,13.2],to:[-2.4,4.0,9.4],lookFrom:[0,2.2,-5],lookTo:[0,3.4,-8.5]}
];

export function applyCinematicCamera(camera,time){
  let shot=shots[shots.length-1];
  for(const candidate of shots){if(time>=candidate.start && time<candidate.end){shot=candidate;break;}}
  const u=Math.max(0,Math.min(1,(time-shot.start)/(shot.end-shot.start)));
  const eased=smooth(u);
  const p=mix3(shot.from,shot.to,eased);
  const target=mix3(shot.lookFrom,shot.lookTo,eased);
  // Tiny controlled motion keeps shots alive without making the camera feel unstable.
  p.x += Math.sin(time*1.4)*0.045;
  p.y += Math.sin(time*1.1)*0.025;
  camera.position.copy(p);
  camera.lookAt(target);
}

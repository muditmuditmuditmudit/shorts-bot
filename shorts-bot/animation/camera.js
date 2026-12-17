import * as THREE from './three.module.js';

const smooth = x => x*x*(3-2*x);
const mix = (a,b,t) => a+(b-a)*t;
function mix3(a,b,t){return new THREE.Vector3(mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t));}

// Purposeful shot-by-shot camera choreography with safe margins for vertical framing.
const shots = [
  {start:0,end:5.2,from:[0,8.4,18.5],to:[0,7.0,15.5],lookFrom:[0,3.8,-5.4],lookTo:[0,3.5,-6.7]},
  {start:5.2,end:10.2,from:[4.3,3.4,9.3],to:[3.1,3.0,7.0],lookFrom:[1.0,1.8,1.2],lookTo:[1.0,1.75,1.4]},
  {start:10.2,end:14.8,from:[0.1,7.0,-3.2],to:[0.0,6.75,-4.0],lookFrom:[0,6.25,-9.35],lookTo:[0,6.25,-9.35]},
  {start:14.8,end:20.5,from:[4.8,3.4,-0.2],to:[2.4,3.1,-1.2],lookFrom:[0.0,2.5,-9.2],lookTo:[-0.5,2.5,-9.2]},
  {start:20.5,end:28.5,from:[6.2,4.1,4.5],to:[3.0,3.3,1.0],lookFrom:[0,1.5,-21],lookTo:[0,1.6,-16]},
  {start:28.5,end:33.5,from:[3.7,3.0,7.8],to:[2.2,2.8,5.7],lookFrom:[1.0,1.5,1.5],lookTo:[0.5,1.7,1.2]},
  {start:33.5,end:38.0,from:[-4.8,5.5,9.5],to:[-2.4,4.7,6.5],lookFrom:[0,2.4,-8.0],lookTo:[0,3.0,-9.2]},
  {start:38.0,end:42.0,from:[0,7.6,17.0],to:[0,6.9,14.5],lookFrom:[0,3.5,-6.5],lookTo:[0,3.5,-7.0]}
];

export function applyCinematicCamera(camera,time){
  let shot=shots[shots.length-1];
  for(const candidate of shots){if(time>=candidate.start && time<candidate.end){shot=candidate;break;}}
  const u=Math.max(0,Math.min(1,(time-shot.start)/(shot.end-shot.start)));
  const eased=smooth(u);
  const p=mix3(shot.from,shot.to,eased);
  const target=mix3(shot.lookFrom,shot.lookTo,eased);
  p.x += Math.sin(time*1.15)*0.025;
  p.y += Math.sin(time*0.9)*0.018;
  camera.position.copy(p);
  camera.lookAt(target);
}

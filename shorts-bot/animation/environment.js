import * as THREE from './three.module.js';


const proceduralCache = new Map();

function proceduralMaps(kind, baseColor) {
  const key = kind + ':' + baseColor;
  if (proceduralCache.has(key)) return proceduralCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const c = canvas.getContext('2d');
  c.fillStyle = baseColor; c.fillRect(0,0,512,512);
  let seed = 1709;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i=0;i<9000;i++) {
    const light = rnd() > 0.5, a = 0.025 + rnd()*0.075;
    c.fillStyle = light ? 'rgba(255,255,255,'+a+')' : 'rgba(0,0,0,'+a+')';
    const size = kind === 'metal' ? 1+rnd()*2 : 1+rnd()*4;
    c.fillRect(rnd()*512,rnd()*512,size,size);
  }
  if (kind === 'stone' || kind === 'brick') {
    c.lineWidth = 2;
    for (let y=0;y<512;y+=64) {
      c.strokeStyle='rgba(8,12,18,0.24)';
      c.beginPath(); c.moveTo(0,y); c.lineTo(512,y); c.stroke();
      const offset = ((y/64)%2)*34;
      for (let x=-40+offset;x<560;x+=102) {
        c.beginPath(); c.moveTo(x,y); c.lineTo(x,y+64); c.stroke();
      }
    }
    if (kind === 'stone') {
      for(let i=0;i<65;i++){
        const x=rnd()*512, y=rnd()*512, r=12+rnd()*34;
        c.strokeStyle='rgba(255,255,255,0.055)'; c.lineWidth=1+rnd()*2;
        c.beginPath(); c.ellipse(x,y,r,r*(0.35+rnd()*0.4),rnd()*3,0,Math.PI*2); c.stroke();
      }
    }
  } else if (kind === 'wood') {
    for(let i=0;i<130;i++){
      const y=rnd()*512, alpha=0.04+rnd()*0.12;
      c.strokeStyle=rnd()>0.5?'rgba(255,224,170,'+alpha+')':'rgba(36,18,8,'+alpha+')';
      c.lineWidth=1+rnd()*3;
      c.beginPath(); c.moveTo(0,y); c.bezierCurveTo(150,y-8,350,y+8,512,y-3); c.stroke();
    }
    for(let i=0;i<8;i++){
      const x=rnd()*512,y=rnd()*512;
      c.strokeStyle='rgba(42,22,12,0.22)';c.lineWidth=2;
      c.beginPath();c.ellipse(x,y,10+rnd()*18,4+rnd()*7,0,0,Math.PI*2);c.stroke();
    }
  } else if (kind === 'metal') {
    for(let i=0;i<220;i++){
      c.strokeStyle='rgba(220,232,242,'+(0.025+rnd()*0.09)+')';
      c.lineWidth=1+rnd()*2;
      const x=rnd()*512,y=rnd()*512;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+4+rnd()*42,y+(rnd()-0.5)*4);c.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const bump = map.clone(); bump.colorSpace = THREE.NoColorSpace; bump.needsUpdate = true;
  const result={map,bump}; proceduralCache.set(key,result); return result;
}

function surfaceMaterial(color, kind, options={}) {
  const maps=proceduralMaps(kind,color), repeats=options.repeat || [1,1];
  maps.map.repeat.set(repeats[0],repeats[1]); maps.bump.repeat.set(repeats[0],repeats[1]);
  return new THREE.MeshStandardMaterial({
    map:maps.map, bumpMap:maps.bump, bumpScale:options.bumpScale || 0.045,
    roughness:options.roughness ?? 0.86, metalness:options.metalness || 0
  });
}

function clockFaceTexture() {
  const canvas=document.createElement('canvas'); canvas.width=512; canvas.height=512;
  const c=canvas.getContext('2d');
  c.fillStyle='#e7dfcc'; c.fillRect(0,0,512,512);
  c.beginPath(); c.arc(256,256,245,0,Math.PI*2); c.fillStyle='#f1eadb'; c.fill();
  c.strokeStyle='#a98756'; c.lineWidth=10; c.stroke();
  c.textAlign='center'; c.textBaseline='middle'; c.fillStyle='#252b31'; c.font='bold 43px Georgia';
  for(let n=1;n<=12;n++){
    const a=n*Math.PI/6, x=256+Math.sin(a)*178, y=256-Math.cos(a)*178;
    c.fillText(String(n),x,y);
  }
  c.fillStyle='#a98756'; c.beginPath(); c.arc(256,256,9,0,Math.PI*2); c.fill();
  const tex=new THREE.CanvasTexture(canvas); tex.colorSpace=THREE.SRGBColorSpace; return tex;
}

function standard(color, extra={}) {
  return new THREE.MeshStandardMaterial({color, roughness:0.84, ...extra});
}
function box(scene, size, color, position, options={}) {
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(size[0],size[1],size[2]), options.material || standard(color, options.materialOptions || {}));
  mesh.position.set(position[0],position[1],position[2]);
  mesh.castShadow=options.castShadow!==false;
  mesh.receiveShadow=true;
  scene.add(mesh);
  return mesh;
}
function cylinder(scene, radiusTop, radiusBottom, height, color, position, rotation=[0,0,0], sides=16) {
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radiusTop,radiusBottom,height,sides),standard(color));
  mesh.position.set(position[0],position[1],position[2]);
  mesh.rotation.set(rotation[0],rotation[1],rotation[2]);
  mesh.castShadow=true; mesh.receiveShadow=true; scene.add(mesh); return mesh;
}
function textTexture(text, sub='') {
  const canvas=document.createElement('canvas'); canvas.width=1024; canvas.height=320;
  const c=canvas.getContext('2d');
  c.fillStyle='#17212e'; c.fillRect(0,0,1024,320);
  c.strokeStyle='#d7b779'; c.lineWidth=15; c.strokeRect(18,18,988,284);
  c.textAlign='center'; c.fillStyle='#f4e8cf'; c.font='bold 100px Georgia'; c.fillText(text,512,145);
  c.fillStyle='#d4a96c'; c.font='bold 38px Arial'; c.fillText(sub,512,220);
  const texture=new THREE.CanvasTexture(canvas); texture.colorSpace=THREE.SRGBColorSpace; return texture;
}
function addPoster(scene, text, sub, position, size=[1.5,0.85]) {
  const frame=box(scene,[size[0]+0.16,size[1]+0.16,0.10],'#5b3d2b',[position[0],position[1],position[2]]);
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(size[0],size[1]),new THREE.MeshBasicMaterial({map:textTexture(text,sub)}));
  plane.position.set(position[0],position[1],position[2]+0.06); scene.add(plane); return {frame,plane};
}
function lantern(scene,x,y,z) {
  const metal=standard('#30333c',{metalness:0.45,roughness:0.48});
  const cage=box(scene,[0.24,0.38,0.24],'#33343b',[x,y,z]);
  const bulb=new THREE.Mesh(new THREE.SphereGeometry(0.13,16,12),new THREE.MeshBasicMaterial({color:'#ffc36e'}));
  bulb.position.set(x,y-0.02,z+0.02); scene.add(bulb);
  const glow=new THREE.Mesh(new THREE.SphereGeometry(0.36,16,12),new THREE.MeshBasicMaterial({color:'#ffb657',transparent:true,opacity:0.10,depthWrite:false}));
  glow.position.copy(bulb.position); scene.add(glow);
  const light=new THREE.PointLight('#ffbd70',3.2,9,1.8); light.position.copy(bulb.position); scene.add(light);
  cylinder(scene,0.035,0.035,0.75,'#343640',[x,y+0.52,z]);
  return {cage,bulb,glow,light};
}

export function buildStation(THREE, scene) {
  const objects={lamps:[],clock:null,train:null,shadow:null,dust:null, bell:null};
  const stone=standard('#384657'), brick=standard('#694a3e'), iron=standard('#2b3542',{metalness:0.55,roughness:0.5});

  // Main stone platform and patterned paving: the floor reads as a real built set.
  box(scene,[15,0.44,32],'#333d49',[0,-0.25,-4]);
  const tileGeo=new THREE.BoxGeometry(0.88,0.045,0.88), tileMatA=surfaceMaterial('#59616a','stone',{repeat:[1,1],bumpScale:0.035}), tileMatB=surfaceMaterial('#454f5b','stone',{repeat:[1,1],bumpScale:0.035});
  const tileA=new THREE.InstancedMesh(tileGeo,tileMatA,176), tileB=new THREE.InstancedMesh(tileGeo,tileMatB,176);
  const tileDummy=new THREE.Object3D(); let ia=0, ib=0;
  for(let row=0;row<22;row++) for(let col=0;col<16;col++){
    tileDummy.position.set(-6.6+col*0.88,-0.015,9-row*0.92);
    tileDummy.updateMatrix();
    if((row+col)%2===0) tileA.setMatrixAt(ia++,tileDummy.matrix);
    else tileB.setMatrixAt(ib++,tileDummy.matrix);
  }
  tileA.instanceMatrix.needsUpdate=true; tileB.instanceMatrix.needsUpdate=true;
  tileA.receiveShadow=true; tileB.receiveShadow=true; scene.add(tileA,tileB);

  // Rear wall, brick courses, stone piers and tall arched window bays.
  box(scene,[3.0,9.2,0.65],'#39434f',[-6.0,4.55,-10.5]);
  box(scene,[3.0,9.2,0.65],'#39434f',[6.0,4.55,-10.5]);
  box(scene,[9.0,2.0,0.65],'#39434f',[0,8.15,-10.5]);
  const brickGeo=new THREE.BoxGeometry(0.62,0.26,0.10);
  const brickA=new THREE.InstancedMesh(brickGeo,surfaceMaterial('#805844','brick',{repeat:[1.5,1],bumpScale:0.025}),96);
  const brickB=new THREE.InstancedMesh(brickGeo,surfaceMaterial('#6c4c3e','brick',{repeat:[1.5,1],bumpScale:0.025}),96);
  const brickDummy=new THREE.Object3D(); let ba=0, bb=0;
  for(let row=0;row<12;row++){
    for(let col=0;col<22;col++){
      if(row>2 && row<10 && col>4 && col<17) continue;
      brickDummy.position.set(-7.05+col*0.66,0.7+row*0.72,-10.12);
      brickDummy.updateMatrix();
      if((row+col)%3===0 && ba<96) brickA.setMatrixAt(ba++,brickDummy.matrix);
      else if(bb<96) brickB.setMatrixAt(bb++,brickDummy.matrix);
    }
  }
  brickA.count=ba; brickB.count=bb;
  brickA.instanceMatrix.needsUpdate=true; brickB.instanceMatrix.needsUpdate=true;
  scene.add(brickA,brickB);
  for(const x of [-6.2,-3.2,0,3.2,6.2]){
    box(scene,[0.72,8.8,0.92],'#7a685b',[x,4.35,-9.95]);
    box(scene,[1.05,0.34,1.15],'#aa8c70',[x,0.35,-9.92]);
    box(scene,[1.05,0.34,1.15],'#aa8c70',[x,8.5,-9.92]);
  }

  // Window bays with mullions, blue glass and recessed stone surrounds.
  for(const x of [-4.7,-1.6,1.6,4.7]){
    box(scene,[2.15,4.25,0.16],'#202c3b',[x,5.0,-9.78],{castShadow:false});
    const glass=new THREE.Mesh(new THREE.PlaneGeometry(1.82,3.92),new THREE.MeshBasicMaterial({color:'#314f6e',transparent:true,opacity:0.76}));
    glass.position.set(x,5.02,-9.66); scene.add(glass);
    for(const dx of [-0.58,0,0.58]) box(scene,[0.055,4.0,0.10],'#9b866f',[x+dx,5.0,-9.55],{castShadow:false});
    box(scene,[1.9,0.055,0.10],'#9b866f',[x,5.03,-9.54],{castShadow:false});
    box(scene,[1.9,0.055,0.10],'#9b866f',[x,6.12,-9.54],{castShadow:false});
  }

  // Roof, trusses, beams and hanging rods.
  box(scene,[15,0.42,31],'#252d39',[0,9.15,-3.4]);
  for(let z=8;z>-17;z-=4){
    box(scene,[15,0.22,0.26],'#765b49',[0,8.7,z]);
    for(const x of [-6,-3,0,3,6]) box(scene,[0.12,1.45,0.14],'#5a493f',[x,8.0,z]);
    for(const x of [-6,6]) {
      const brace=box(scene,[0.18,2.0,0.18],'#8a6b52',[x,8.0,z]);
      brace.rotation.z=x<0?-0.28:0.28;
    }
  }
  // Side columns, capitals and wall-mounted pipes.
  for(let z=8;z>-18;z-=6){
    for(const x of [-6.9,6.9]){
      box(scene,[0.52,7.4,0.52],'#7e6e60',[x,3.6,z]);
      box(scene,[0.85,0.36,0.85],'#b09a7d',[x,7.2,z]);
      box(scene,[0.85,0.36,0.85],'#b09a7d',[x,0.28,z]);
    }
  }
  box(scene,[0.12,0.12,24],'#88745c',[-7.25,5.6,-3.8]);
  box(scene,[0.12,0.12,24],'#88745c',[7.25,5.6,-3.8]);

  // Main station clock: deep rim, enamel face, numerals and two animated hands.
  const clock=new THREE.Group(); clock.position.set(0,6.25,-9.35); scene.add(clock); objects.clock=clock;
  const rim=new THREE.Mesh(new THREE.TorusGeometry(1.12,0.13,14,64),surfaceMaterial('#9d794d','metal',{metalness:0.72,roughness:0.28,bumpScale:0.012})); clock.add(rim);
  const face=new THREE.Mesh(new THREE.CircleGeometry(1.02,64),new THREE.MeshBasicMaterial({map:clockFaceTexture()})); face.position.z=0.035; clock.add(face);
  const center=new THREE.Mesh(new THREE.SphereGeometry(0.075,16,12),surfaceMaterial('#967447','metal',{metalness:0.82,roughness:0.22,bumpScale:0.008})); center.position.z=0.19; clock.add(center);
  const minute=new THREE.Group(); minute.position.set(0,0,0.16); clock.add(minute);
  const minuteBlade=new THREE.Mesh(new THREE.BoxGeometry(0.045,0.78,0.035),standard('#202833',{roughness:0.42,metalness:0.42}));
  minuteBlade.position.y=0.39; minute.add(minuteBlade);
  const hour=new THREE.Group(); hour.position.set(0,0,0.17); clock.add(hour);
  const hourBlade=new THREE.Mesh(new THREE.BoxGeometry(0.075,0.57,0.045),standard('#202833',{roughness:0.42,metalness:0.42}));
  hourBlade.position.y=0.285; hour.add(hourBlade);
  minute.rotation.z=-Math.PI*(17/30);
  hour.rotation.z=-Math.PI*((3+17/60)/6);
  objects.clockHands={minute,hour};

  // Brass bell and pendulum below the clock.
  cylinder(scene,0.32,0.42,0.34,'#b08a4e',[0,4.72,-9.2],[0,0,0],24);
  const bellTop=sphereBell(THREE,scene,[0,4.94,-9.2]);
  objects.bell=bellTop;

  // Signs, posters, benches, bins, baggage and platform furniture.
  addPoster(scene,'NORTH TERMINAL','PLATFORM 03',[0,2.2,-9.48],[3.25,0.68]);
  addPoster(scene,'LAST TRAIN','DEPARTURE 03:17',[-5.8,3.2,-9.40],[1.55,0.95]);
  addPoster(scene,'LOST PROPERTY','ASK AT THE OFFICE',[5.7,2.9,-9.4],[1.4,0.8]);
  for(const z of [4,-2,-7]){
    box(scene,[2.4,0.22,0.55],'#6b4832',[-3.4,0.78,z],{material:surfaceMaterial('#6b4832','wood',{repeat:[2,1]})});
    box(scene,[2.4,0.72,0.14],'#6b4832',[-3.4,1.1,z-0.22],{material:surfaceMaterial('#6b4832','wood',{repeat:[2,1]})});
    for(const x of [-4.35,-2.45]) cylinder(scene,0.06,0.06,0.7,'#302f33',[x,0.42,z],[0,0,0],10);
  }
  for(const x of [-5.8,5.8]){
    box(scene,[0.58,0.92,0.55],'#343a43',[x,0.45,1.8]);
    box(scene,[0.48,0.55,0.46],'#836047',[x,1.12,1.8]);
    box(scene,[0.52,0.05,0.5],'#bd9968',[x,1.42,1.8]);
  }
  for(const x of [-5.0,5.0]){
    cylinder(scene,0.18,0.25,0.5,'#252e38',[x,0.28,-4],[0,0,0],12);
    box(scene,[0.34,0.55,0.34],'#3e4b58',[x,0.75,-4]);
  }

  // Lanterns with warm practical pools that contrast against cool moonlight.
  for(const [x,y,z] of [[-5.6,5.6,5],[5.6,5.6,5],[-5.6,5.4,-3],[5.6,5.4,-3],[0,7.4,2]]){
    objects.lamps.push(lantern(scene,x,y,z));
  }

  // Rails, sleepers, gravel and distant signal posts beyond the platform edge.
  box(scene,[15,0.15,4],'#222b35',[0,-0.10,-14.2]);
  for(let z=-12;z>-23;z-=0.72) box(scene,[5.4,0.12,0.22],'#554637',[0,-0.11,z],{material:surfaceMaterial('#554637','wood',{repeat:[2,1]})});
  for(const x of [-1.18,1.18]){
    box(scene,[0.16,0.19,13],'#707a82',[x,-0.04,-17.2],{material:surfaceMaterial('#707a82','metal',{roughness:0.3,metalness:0.72,bumpScale:0.012})});
  }
  for(const x of [-5,5]){
    box(scene,[0.16,4.5,0.16],'#343b45',[x,2.2,-22]);
    box(scene,[0.9,0.42,0.35],'#c49c58',[x,4.15,-22]);
    const lamp=new THREE.Mesh(new THREE.SphereGeometry(0.18,16,12),new THREE.MeshBasicMaterial({color:'#ffd17e'}));
    lamp.position.set(x,4.0,-21.8); scene.add(lamp);
  }

  // Train: stylized locomotive and carriage with windows, wheels and brass trim.
  const train=new THREE.Group(); train.position.set(0,0,-29); train.rotation.y=-Math.PI/2; scene.add(train); objects.train=train;
  box(train,[4.9,1.7,2.3],'#25394b',[0,1.55,0],{material:surfaceMaterial('#25394b','metal',{roughness:0.34,metalness:0.66,bumpScale:0.012})});
  box(train,[2.7,1.2,2.2],'#3a4e61',[-0.85,2.8,0],{material:surfaceMaterial('#3a4e61','metal',{roughness:0.38,metalness:0.58,bumpScale:0.012})});
  cylinder(train,0.62,0.62,0.9,'#222d38',[1.75,2.4,0],[0,0,Math.PI/2],24);
  cylinder(train,0.2,0.2,1.8,'#252f3a',[-1.35,3.6,0],[0,0,0],16);
  const smoke=new THREE.Mesh(new THREE.SphereGeometry(0.5,16,12),new THREE.MeshBasicMaterial({color:'#b7c3cc',transparent:true,opacity:0.5}));
  smoke.position.set(-1.25,4.15,0); train.add(smoke); objects.trainSmoke=smoke;
  for(const x of [-1.65,-0.45,0.75,1.8]){
    const wheel=cylinder(train,0.42,0.42,0.22,'#161d27',[x,0.64,1.18],[Math.PI/2,0,0],24);
    wheel.rotation.z=Math.PI/2; 
    cylinder(train,0.42,0.42,0.22,'#161d27',[x,0.64,-1.18],[Math.PI/2,0,0],24);
  }
  box(train,[0.08,1.1,0.08],'#b58a4b',[1.3,2.5,1.18]);
  const headlamp=new THREE.Mesh(new THREE.SphereGeometry(0.24,16,12),new THREE.MeshBasicMaterial({color:'#ffdf98'}));
  headlamp.position.set(2.52,2.0,0); train.add(headlamp);
  for(let i=0;i<4;i++){
    const carriage=box(scene,[5.2,2.1,2.2],'#35495e',[0,0,0]); carriage.visible=false;
  }

  // A human-shaped shadow moves when the real character is still.
  const shadow=new THREE.Group(); shadow.position.set(-1.8,2.45,-9.25); scene.add(shadow); objects.shadow=shadow;
  const shadowMat=new THREE.MeshBasicMaterial({color:'#0b111b',transparent:true,opacity:0.0,depthWrite:false,side:THREE.DoubleSide});
  const shadowHead=new THREE.Mesh(new THREE.CircleGeometry(0.33,24),shadowMat); shadowHead.position.set(0,0.86,0.05); shadow.add(shadowHead);
  const shadowBody=new THREE.Mesh(new THREE.PlaneGeometry(0.55,1.08),shadowMat); shadowBody.position.set(0,0.05,0.05); shadow.add(shadowBody);
  for(const side of [-1,1]){
    const arm=new THREE.Mesh(new THREE.PlaneGeometry(0.12,0.85),shadowMat); arm.position.set(side*0.39,0.18,0.06); arm.rotation.z=side*0.28; shadow.add(arm);
  }

  // Airborne dust motes; slow motion makes the world feel inhabited.
  const count=180, positions=new Float32Array(count*3);
  for(let i=0;i<count;i++){
    positions[i*3]=(Math.random()-0.5)*13;
    positions[i*3+1]=0.4+Math.random()*7.2;
    positions[i*3+2]=-18+Math.random()*28;
  }
  const geom=new THREE.BufferGeometry(); geom.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const dust=new THREE.Points(geom,new THREE.PointsMaterial({color:'#e6d7b8',size:0.035,transparent:true,opacity:0.48,depthWrite:false}));
  scene.add(dust); objects.dust=dust;

  return objects;
}

function sphereBell(THREE,scene,pos){
  const bell=new THREE.Mesh(new THREE.SphereGeometry(0.23,20,14,0,Math.PI*2,0,Math.PI*0.64),standard('#c49a55',{metalness:0.68,roughness:0.34}));
  bell.position.set(pos[0],pos[1],pos[2]); bell.rotation.x=Math.PI; scene.add(bell); return bell;
}

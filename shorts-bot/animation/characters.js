import * as THREE from './three.module.js';

const dark = '#161a22';

function sphere(parent, color, scale, position, materialOptions={}) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...materialOptions });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), material);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function segment(parent, length, radius, color, y=-length/2) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.88 });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius*0.82, radius, length, 10), material);
  mesh.position.set(0, y, 0);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function line(parent, points, color=dark, radius=0.025) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0],p[1],p[2]||0.12)));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, radius, 7, false),
    new THREE.MeshStandardMaterial({color, roughness:0.9}));
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function addEye(parent, x) {
  sphere(parent, '#17191f', [0.075,0.105,0.045], [x,0.02,0.215]);
  sphere(parent, '#ffffff', [0.022,0.028,0.014], [x+0.018,0.055,0.252]);
}

export function createStoryCharacter(options={}) {
  const root = new THREE.Group();
  const skin = options.skin || '#fffaf0';
  const coat = options.coat || '#b65e3c';
  const shirt = options.shirt || '#e4b85c';
  const hair = options.hair || '#49342b';
  const scale = options.scale || 1;
  root.scale.setScalar(scale);

  const body = new THREE.Group();
  root.add(body);

  // Black silhouette backing keeps the 2D cutout readable against detailed 3D sets.
  sphere(body, dark, [0.43,0.62,0.16], [0,1.05,0]);
  sphere(body, coat, [0.39,0.58,0.16], [0,1.07,0.055]);
  sphere(body, shirt, [0.17,0.55,0.035], [0,1.10,0.205]);
  // Jacket lapels and small costume details.
  line(body,[[-0.19,1.52,0.23],[0,1.30,0.25],[-0.08,1.10,0.24]],dark,0.035);
  line(body,[[0.19,1.52,0.23],[0,1.30,0.25],[0.08,1.10,0.24]],dark,0.035);
  for (let i=0;i<3;i++) sphere(body,'#e8d9ad',[0.025,0.025,0.02],[0.11,1.27-i*0.18,0.24]);

  const head = new THREE.Group();
  head.position.set(0,2.02,0.02);
  body.add(head);
  sphere(head,dark,[0.57,0.63,0.20],[0,0,0]);
  sphere(head,skin,[0.535,0.59,0.205],[0,0.015,0.045]);
  // Hair cap and a few chunky locks make the silhouette distinct.
  sphere(head,hair,[0.51,0.30,0.17],[0,0.39,0.08]);
  sphere(head,hair,[0.20,0.24,0.105],[-0.34,0.24,0.16]);
  sphere(head,hair,[0.17,0.18,0.10],[0.34,0.22,0.15]);
  // Eye sockets, pupils, highlights and expressive brows.
  sphere(head,'#fffdf4',[0.155,0.18,0.055],[-0.19,0.03,0.205]);
  sphere(head,'#fffdf4',[0.155,0.18,0.055],[0.19,0.03,0.205]);
  addEye(head,-0.17); addEye(head,0.17);
  const browL=line(head,[[-0.31,0.27,0.25],[-0.18,0.31,0.26],[-0.07,0.27,0.25]],dark,0.035);
  const browR=line(head,[[0.07,0.27,0.25],[0.18,0.31,0.26],[0.31,0.27,0.25]],dark,0.035);
  const mouth=sphere(head,'#4a2020',[0.105,0.035,0.045],[0,-0.22,0.23]);
  mouth.scale.set(0.11,0.035,0.045);

  // Articulated arms: upper arm, forearm and hand are separate pivots.
  const arms=[];
  for (const side of [-1,1]) {
    const shoulder=new THREE.Group();
    shoulder.position.set(side*0.34,1.47,0.08);
    body.add(shoulder);
    segment(shoulder,0.48,0.075,dark);
    const elbow=new THREE.Group();
    elbow.position.set(0,-0.47,0.02);
    shoulder.add(elbow);
    segment(elbow,0.42,0.058,coat);
    sphere(elbow,skin,[0.105,0.105,0.10],[0,-0.44,0.02]);
    sphere(shoulder,'#f0c6a0',[0.09,0.09,0.08],[0,-0.02,0.03]);
    arms.push({shoulder,elbow,side});
  }

  // Simple legs with visible shoes; hips and knees stay independently animated.
  const legs=[];
  for (const side of [-1,1]) {
    const hip=new THREE.Group();
    hip.position.set(side*0.17,0.57,0.03);
    body.add(hip);
    segment(hip,0.52,0.085,'#252d39');
    const foot=sphere(hip,'#171b24',[0.16,0.09,0.24],[0,-0.57,0.09]);
    legs.push({hip,foot,side});
  }

  // A small satchel gives the silhouette a readable extra layer.
  const satchel=sphere(body,'#755038',[0.16,0.20,0.10],[-0.39,0.92,0.11]);
  line(body,[[-0.32,1.56,0.16],[-0.43,1.30,0.17],[-0.43,1.08,0.17]],'#3b302b',0.025);

  return {
    root,
    head,
    arms,
    legs,
    update(t, pose='idle') {
      const walk = pose==='walk' ? 1 : 0;
      const inspect = pose==='inspect' ? 1 : 0;
      const point = pose==='point' ? 1 : 0;
      body.position.y = Math.abs(Math.sin(t*7))*0.045*walk + Math.sin(t*2.1)*0.012;
      head.rotation.z = Math.sin(t*1.6)*0.035 + inspect*0.12;
      head.rotation.x = inspect*0.06;
      mouth.scale.y = 0.035 + (0.012*(0.5+0.5*Math.sin(t*5)));
      browL.rotation.z = inspect*0.11;
      browR.rotation.z = -inspect*0.11;
      arms.forEach(({shoulder,elbow,side}) => {
        if (point && side===1) {
          shoulder.rotation.z = -1.05 + Math.sin(t*4)*0.04;
          elbow.rotation.z = -0.18;
        } else {
          shoulder.rotation.z = side*(0.10 + Math.sin(t*7+side)*0.23*walk) + inspect*(side===-1 ? 0.12 : -0.10);
          elbow.rotation.z = -0.12 + Math.sin(t*7+side)*0.12*walk;
        }
      });
      legs.forEach(({hip,side}) => {
        hip.rotation.z = Math.sin(t*7+side*Math.PI)*0.38*walk;
      });
      satchel.rotation.z = Math.sin(t*7+1)*0.12*walk;
    }
  };
}

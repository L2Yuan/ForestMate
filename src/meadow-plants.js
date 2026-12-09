import * as THREE from 'three';
import {buildVoxelGeometry, voxelKey} from './voxel-geometry.js';

// Leaves are sculpted on a quarter-tile grid. Twigs and petals can occupy a half cell.
const DETAIL = .05;
const bark = new THREE.Color('#796349');
const barkLight = new THREE.Color('#8c7352');
const ivory = new THREE.Color('#fff4ce');
const gold = new THREE.Color('#e6b651');

// Branch knots are in detail cells: x, y, z, width.
// Leaf volumes are in .1 units: centre x/y/z, radii x/y/z, optional shrub colour index.
const plants = {
  shrub: {
    shades: ['#6f9143','#89a54c','#a1b857'],
    branches: [],
    leaves: [[-1,1,0,2.8,1.9,2.2,0],[-1.8,2,-.4,2.3,2.2,2,1],
             [1.5,1,1,2.1,1.55,1.7,1],[.1,1,-1,2.2,1.35,1.6,0]],
  },
  small: {
    shades: ['#668944','#91b45e','#c0d77e'],
    crownMid: 8.5,
    branches: [[[0,0,0,2],[0,7,0,2],[0,12,-1,2],[-1,17,-4,1],[-1,21,-4,1]],
               [[0,9,0,2],[-2,11,1,1],[-5,15,2,1]],
               [[0,11,-1,1],[2,14,1,1],[5,16,5,1]]],
    leaves: [[-0.68,10.66,-1.92,2.6,3.29,2.54],[-1.8,10.04,-0.62,2.05,2.05,1.98],
             [-2.85,7.38,1.49,2.91,2.05,2.17],[2.36,8.43,2.67,2.05,2.23,2.54]],
  },
  medium: {
    shades: ['#50794a','#799b53','#a9ba69'],
    crownMid: 11.2,
    branches: [[[0,0,0,3],[0,8,0,3],[-1,13,-1,3],[-3,21,-4,2],[-4,29,-6,2]],
               [[-1,11,0,2],[0,15,3,2],[4,18,7,2],[6,21,9,1]],
               [[-2,17,-2,2],[2,20,-6,2],[6,25,-8,1]],
               [[-1,12,0,2],[-4,16,2,2],[-8,19,3,1]]],
    leaves: [[-2.46,14.84,-2.8,3.53,3.47,3.47],[-3.86,13.72,-1.4,2.46,2.58,2.63],
             [2.13,12.71,-3.98,3.42,2.63,2.91],[4.26,12.26,-2.52,2.02,2.13,2.3],
             [-3.64,9.91,1.74,2.74,2.3,2.52],[-2.24,10.81,2.97,2.07,2.07,2.24],
             [2.02,10.92,3.75,3.25,2.41,3.42],[3.98,11.59,2.69,2.18,2.07,2.41],
             [-1.9,10.1,-3.55,1.95,2.15,1.85]],
  },
  large: {
    shades: ['#365e40','#587e48','#92a75a'],
    crownMid: 15,
    branches: [[[0,0,0,5],[-1,5,1,5],[-2,10,1,5],[-3,15,-1,4],
                [-4,21,-3,4],[-5,28,-5,3],[-3,34,-6,2]],
               [[-2,11,1,4],[1,16,2,3],[4,21,4,3],[6,27,4,2]],
               [[-3,16,-1,3],[-6,21,1,3],[-10,26,2,2]],
               [[-3,18,-2,3],[-4,21,3,3],[-4,25,7,2]],
               [[-4,21,-3,3],[-5,24,-7,2],[-7,27,-11,2]],
               [[-4,23,-4,3],[0,27,-6,2],[5,30,-7,2]]],
    leaves: [[-2.6,16.7,-2.9,4.6,4.3,4.1],[-.65,18.25,-3.1,3.85,3.15,3.45],
             [2.9,15.05,-3.4,3.85,3.15,3.25],[-5.25,13.1,.9,3.85,3.55,3.45],
             [-3.8,15.1,.45,3.75,3.25,3.35],[-2.1,12.35,3.65,3.6,3.15,3.4],
             [1.25,13.45,3.05,3.65,3.25,3.5],[3.6,14.2,1.75,3.7,3.1,3.25],
             [-3.55,13.3,-5.65,3.25,2.95,2.85],
             [-3.9,10.55,-2.75,2.7,3.0,2.55],[.9,11.2,-3.85,2.65,2.75,2.6]],
  },
};

export function createMeadowPlant(kind) {
  const plan = plants[kind];
  if (!plan) throw new Error('Unknown meadow plant: '+kind);
  const colors = plan.shades.map(hex=>new THREE.Color(hex));
  const cells = new Map();
  function put(x,y,z,color) { cells.set(voxelKey(x,y,z),{x,y,z,color}); }

  for (const path of plan.branches) {
    for (let i=1;i<path.length;i++) {
      const a=path[i-1], b=path[i];
      const steps=Math.max(...b.slice(0,3).map((value,j)=>Math.abs(value-a[j])));
      let lastY=a[1], lastZ=a[2];
      for (let k=0;k<=steps;k++) {
        const [x,y,z,width]=a.map((v,j)=>Math.round(v+(b[j]-v)*k/steps));
        const low=-Math.floor(width/2);
        for(let dx=low;dx<low+width;dx++) for(let dz=low;dz<low+width;dz++) {
          const color=dx===low && dz===low && width>2 ? barkLight : bark;
          put(x+dx,lastY,lastZ+dz,color);
          put(x+dx,lastY,z+dz,color);
          put(x+dx,y,z+dz,color);
        }
        lastY=y; lastZ=z;
      }
    }
  }

  // Merge overlapping lobes before colouring them. The strongest lobe at a
  // point owns the surface, so the crown has broad patches and open notches.
  const crown = new Map();
  for (const [cx,cy,cz,rx,ry,rz,tone] of plan.leaves) {
    for(let x=Math.floor(cx-rx-1);x<=cx+rx+1;x++)
      for(let y=Math.max(0,Math.floor(cy-ry-1));y<=cy+ry;y++)
        for(let z=Math.floor(cz-rz-1);z<=cz+rz+1;z++) {
          const v=(y+.5-cy)/ry;
          const u=(x+.5-cx)/rx+.22*v, w=(z+.5-cz)/rz-.12*u;
          const weight=1-(u*u+v*v+w*w);
          if(weight<0) continue;
          const key=voxelKey(x,y,z);
          if(weight>(crown.get(key)?.weight??-1)) crown.set(key,{x,y,z,weight,tone});
        }
  }
  for(const {x,y,z,tone} of crown.values()) {
    let leafColor=colors[tone];
    if(plan.crownMid !== undefined) {
      // A continuous wash across the entire crown. Overhanging foliage
      // cools the shoulder underneath it, including where two lobes meet.
      let cover=0;
      for(const [dx,dy,dz] of [[0,1,0],[-1,2,0],[0,2,1]]) {
        if(crown.has(voxelKey(x+dx,y+dy,z+dz))) cover++;
      }
      // Let sun-facing tips warm gradually across adjacent lobes.
      const sunward=(-.55*x+.35*z)/plan.crownMid;
      const exposure=THREE.MathUtils.clamp(.49+(y-plan.crownMid)/plan.crownMid*.85+sunward*.42-cover*.095,0,1);
      const ramp=exposure*2;
      const stop=Math.min(1,Math.floor(ramp));
      leafColor=colors[stop].clone().lerp(colors[stop+1],ramp-stop);
    }
    for(let i=0;i<2;i++) for(let j=0;j<2;j++) for(let k=0;k<2;k++)
      put(2*x+i,2*y+j,2*z+k,leafColor);
  }
  if(kind==='shrub') {
    // Two blossoms lie on the shoulders; the third faces out across the clearing.
    for (const [x,line,front] of [[-4,-1,false],[3,2,false],[-2,3,true]]) {
      let face=-Infinity;
      for(const leaf of cells.values()) {
        if(leaf.x===x && (front?leaf.y:leaf.z)===line && colors.includes(leaf.color))
          face=Math.max(face,front?leaf.z:leaf.y);
      }
      if(!Number.isFinite(face)) continue;
      for(const [dx,d] of [[0,0],[-1,0],[1,0],[0,-1],[0,1]]) {
        put(x+dx,front?line+d:face+1,front?face+1:line+d,dx||d?ivory:gold);
      }
    }
  }
  const mesh=new THREE.Mesh(buildVoxelGeometry(cells,DETAIL),new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
  mesh.name='meadow-'+kind;
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

export function addMeadowSamples(world) {
  for (const [kind,x,z] of [['shrub',-2.4,1.6],['small',-1.2,.8],['medium',.4,0],['large',2,-1.2]]) {
    const plant=createMeadowPlant(kind);
    plant.position.set(x,world.groundHeight(x,z),z);
    world.root.add(plant);
  }
}

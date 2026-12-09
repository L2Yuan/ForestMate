import * as THREE from 'three';
import {buildVoxelGeometry, voxelKey} from './voxel-geometry.js';

export const SPECIMENS = {
  garden: {name: '金叶白桦', sites: [[-6, -2.8], [-4.4, -4], [-2.8, -5.2]]},
  winter: {name: '雪松', smallSites: [[-5.6, .4], [-3.2, -.8], [-1.2, -2]], sites: [[-4.8, 3.2], [-2.4, 1.6], [0, 0]]},
  violet: {name: '紫叶榕', smallSites: [[-1.2, 2.8], [1.2, 1.2], [3.6, -.4]], sites: [[-1.2, 7.6], [1.2, 6], [3.6, 4.4]]},
};

function fillLobe(leaves,cx,cy,cz,rx,ry,rz,tiltX=0,tiltZ=0) {
  for (let y=Math.floor(cy-ry); y<=cy+ry; y++) {
    const v=(y+.5-cy)/ry;
    const ox=cx+v*tiltX, oz=cz+v*tiltZ;
    for (let x=Math.floor(ox-rx); x<=ox+rx; x++) for (let z=Math.floor(oz-rz); z<=oz+rz; z++) {
      if (((x+.5-ox)/rx)**2+v*v+((z+.5-oz)/rz)**2<=1)
        leaves.set(voxelKey(x,y,z),{x,y,z});
    }
  }
}

// Plans use 0.1-unit coordinates; birch marks and snow caps need a half-step.
function sculptTree(subdivisions=2) {
  const wood = new Map(), leaves = new Map();
  const put = (map, x, y, z, color) => map.set(voxelKey(x,y,z), {x,y,z,color});

  function branch(path, bark, grid=subdivisions, target=wood) {
    for (let i=1; i<path.length; i++) {
      const a=path[i-1], b=path[i];
      const steps=Math.ceil(4*Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2]));
      for (let j=0; j<=steps; j++) {
        const [cx,cy,cz,r]=a.map((v,k)=>THREE.MathUtils.lerp(v,b[k],j/steps)*grid);
        const reach=Math.ceil(r);
        for (let dy=-reach; dy<=reach; dy++) for (let dz=-reach; dz<=reach; dz++) for (let dx=-reach; dx<=reach; dx++) {
          const x=Math.round(cx)+dx, y=Math.round(cy)+dy, z=Math.round(cz)+dz;
          if (y>=0 && Math.hypot(x-cx,y-cy,z-cz)<=Math.max(.92,r))
            put(target,x,y,z,bark(x*subdivisions/grid,y*subdivisions/grid,z*subdivisions/grid));
        }
      }
    }
  }

  function finish(name, tones, low, high, snowAt, vines, vineColor) {
    const palette=tones.map(c=>new THREE.Color(c));
    function leafColor(x,y,z,covered){
      const light=THREE.MathUtils.clamp(.2+.59*(y-low)/(high-low)-.017*x+.014*z
        +.09*Math.sin(x*.5+z*.26+y*.32)+(covered?-.13:.12),0,1)*2;
      const band=Math.min(1,Math.floor(light));
      return palette[band].clone().lerp(palette[band+1],light-band);
    }
    for (const {x,y,z} of leaves.values()) {
      const covered=leaves.has(voxelKey(x,y+1,z));
      const color=leafColor(x,y,z,covered);
      const snow=!covered && snowAt?.(x,y,z);
      for (let i=0;i<subdivisions;i++) for (let k=0;k<subdivisions;k++) {
        const px=x*subdivisions+i, pz=z*subdivisions+k, base=y*subdivisions;
        for(let j=0;j<subdivisions;j++) put(wood,px,base+j,pz,color);
        if(snow) put(wood,px,base+subdivisions,pz,snow);
      }
    }
    let cells=wood, cellSize=.1/subdivisions;
    if(vines?.length){
      // Keep each crown voxel intact and union the finer aerial roots into the same surface.
      cells=new Map();
      cellSize/=2;
      for(const {x,y,z,color} of wood.values()){
        for(const dx of [0,1])for(const dy of [0,1])for(const dz of [0,1]){
          put(cells,2*x+dx,2*y+dy,2*z+dz,color);
        }
      }
      const roots=new Map();
      for(const path of vines)branch(path,vineColor,subdivisions*2,roots);
      for(const [key,root] of roots)if(!cells.has(key))cells.set(key,root);
    }
    const mesh=new THREE.Mesh(buildVoxelGeometry(cells,cellSize),new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }
  return {branch, foliage:(...lobe)=>fillLobe(leaves,...lobe), finish};
}

export function createDeadTree() {
  const tree = sculptTree();
  const dark = new THREE.Color('#77645b'), light = new THREE.Color('#b39b86');
  const bark = (x,y,z) => dark.clone().lerp(light,
    THREE.MathUtils.clamp(.20 + .013*y + .09*Math.sin(.8*x + .55*z + .12*y), 0, .80));
  const limbs = [
    [[0,0,0,.8],[0,3.2,0,.8],[0,7.4,0,.62],[0,10.6,0,.46]],
    [[0,3.5,0,.61],[-1.5,4.4,.6,.52],[-2.9,5.1,1.2,.44],[-3.2,6,1.4,.4]],
    [[0,5.2,0,.59],[1.6,5.9,.95,.51],[2.5,7,1.6,.4]],
    [[0,7,0,.52],[.4,7.7,-1.5,.47],[1,8.8,-2.2,.4]],
    [[0,8.7,0,.47],[-1.2,9.2,-.4,.4]],
  ];
  for (const path of limbs) tree.branch(path,bark);
  const heartwood = new THREE.Color('#c3aa91');
  tree.branch([[0,10.5,0,.45],[0,10.9,0,.4]], () => heartwood);
  return tree.finish('枯树', [], 0, 0);
}

export function createSeedling() {
  const cells = new Map();
  const stem = new THREE.Color('#66844b');
  const shaded = new THREE.Color('#739952');
  const green = new THREE.Color('#87ac5c');
  const tips = new THREE.Color('#a3be70');
  // Half-cell coordinates keep the stem and the body of each leaf 0.1 thick.
  function block(x0,x1,y0,y1,z0,z1,color) {
    for(let x=x0;x<=x1;x++) for(let y=y0;y<=y1;y++) for(let z=z0;z<=z1;z++) {
      cells.set(voxelKey(x,y,z),{x,y,z,color});
    }
  }
  block(-1,0,0,3,-1,0,stem);
  block(0,0,4,4,-1,0,stem);

  // Short leaf: a narrow stalk, a broad blade and a slightly lowered tip.
  block(-2,-1,3,3,0,0,shaded);
  block(-3,-2,3,4,0,1,green);
  block(-5,-4,4,5,0,2,green);
  block(-6,-6,5,5,1,2,green);
  block(-7,-7,5,5,2,2,tips);

  // Taller leaf opens away from the first, with a stepped, tapered margin.
  block(1,1,4,4,-1,-1,shaded);
  block(1,2,5,5,-2,-1,green);
  block(2,3,5,6,-3,-1,green);
  block(3,4,6,7,-4,-2,green);
  block(5,5,7,8,-4,-2,green);
  block(6,6,8,8,-4,-3,tips);
  block(7,7,8,8,-4,-4,tips);
  const mesh=new THREE.Mesh(buildVoxelGeometry(cells,.05),new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
  mesh.name='嫩芽';
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

// Each path is a limb with tapering radii; each lobe is a mass of foliage.
// All three ages use the same physical cells, including at the branch tips.
const birches = {
  small: {
    limbs: [
      [[0,0,0,.8],[.2,5,0,.68],[-.6,10,.2,.55],[.7,15,-.5,.42]],
      [[-.4,8,.1,.48],[-2,9.8,1.2,.45],[-2.6,10.7,2,.4]],
      [[-.3,11,.1,.47],[2.4,12.5,-1.1,.4]],
      [[-.4,8.6,0,.48],[-1.2,9.8,-1.3,.43],[-1.6,10.7,-2,.4]],
      [[0,4.7,0,.46],[1,5.6,-.4,.42],[1.95,6.2,-.8,.4]],
    ],
    lobes: [[.5,15.2,-.6,2.1,2.65,1.85,.3,-.3],[-.8,13.5,.3,2,2,1.8],
      [2.5,12.6,-1.2,1.85,1.65,1.6],[-2.45,10.8,1.8,2,1.4,1.55],
      [-1.35,11,-2.1,2,1.65,1.8],[-.45,12.4,-1.7,1.65,1.6,1.6],
      [2,6.35,-.8,1.6,1.05,1.35,.35,0]],
    tones:['#ad934c','#dfc467','#eedb89'],range:[9,18],
  },
  medium: {
    limbs: [
      [[0,0,0,1],[0,6,0,0.86],[-0.8,11,0.4,0.7],[-1.3,15,0,0.56],[0.3,20,-0.8,0.45]],
      [[0,6,0,0.75],[1.9,9,-0.7,0.65],[3.2,13,-1.7,0.5],[3.1,16.7,-2.4,0.45]],
      [[-0.7,10,0.4,0.55],[-2.2,11.6,1,0.48],[-4,12.3,2,0.45]],
      [[-1.1,14,0.1,0.54],[-2.8,15.6,-1.7,0.45]],
      [[2.1,10.5,-1,0.5],[3.5,12,1.6,0.45]],
      [[0,4.6,0,.5],[-.9,5.6,.45,.43],[-2.2,6.45,1,.4]],
      [[.9,7.45,-.3,.52],[2,8.3,-1.25,.46],[3.1,8.95,-1.7,.4]],
    ],
    lobes: [
      [0.2,19.7,-1,2.4,3.3,2,0.6,-0.5],
      [-1.6,17.2,-0.8,2.8,2.3,2.4],
      [-3.1,15.6,-2,2.35,1.8,2.2],
      [-3.7,12.6,2,2.7,1.8,2.1,-0.7,0.2],
      [-1.8,13.7,1.2,1.6,1.7,1.7],
      [3,16.4,-2.3,2.4,2.55,2.4],
      [4.3,14.6,-1.8,2.2,1.9,1.9],
      [3.7,12.3,1.7,2,1.55,1.8],
      [-1.9,12.6,-2.5,2.55,2.1,2.35],[-1.1,14.5,-2.8,2.15,2.15,2.35],
      [-2.3,6.6,1.1,1.8,1.15,1.5,-.4,.2],[3.15,9,-1.75,2,1.35,1.55,.4,0],
    ],
    tones:['#9b7738','#d9a842','#f1d778'],range:[11,22],
  },
  large: {
    limbs: [
      [[0,0,0,1.16],[-1.1,5,.2,1],[-1.8,12,.3,.88],[-2.6,18,.2,.69],[-1.9,24,-1,.46]],
      [[.45,0,-.4,1],[1.6,5,-1.2,.89],[2.1,12,-1.5,.72],[3.4,18,-2.4,.6],[4.4,21,-2.8,.45]],
      [[-1.9,13,.2,.64],[-3.8,14.8,1.6,.52],[-5.2,16,2.1,.4]],
      [[-2.4,17,0,.59],[-4,19,-2,.46]],[[2.2,12,-1.5,.6],[3.9,14.1,.4,.48],[4.8,15.1,1.6,.4]],
      [[-2.6,18,.2,.55],[-.9,19.6,2.3,.44]],[[3,16,-2,.54],[1.3,18,-4,.43]],
      [[-.95,4.8,.2,.55],[-2,5.65,.6,.45],[-3,6.35,.95,.4]],
      [[1.7,6.6,-1.2,.6],[2.75,7.7,-1.55,.48],[4,8.45,-2,.42]],
      [[-1.5,9.3,.3,.61],[-2.8,10.4,1.35,.5],[-4.05,11.2,2,.43]],
      [[1.65,6.2,-1.25,.54],[2.2,7.2,.3,.48],[2.6,7.8,1.65,.4]],
      [[-1.4,8,.3,.55],[-2.2,8.85,-1.2,.47],[-2.8,9.65,-2.3,.42]],
    ],
    lobes: [[-1.9,23.7,-1,2.7,3.7,2.4,.5,-.6],[-3.2,21,-.2,3.4,2.8,2.7],
      [-4,19,-2,2.85,2.15,2.5],[-4.8,16.4,2.3,3,2,2.2,-.75,.25],[-2.9,17.5,1.7,2.3,2,2],
      [-.8,19.9,2.3,2.3,2,2.15],[4.3,21,-2.9,2.75,3.05,2.5,.5,-.4],
      [3.4,18.7,-2.5,2.8,2.7,2.6],[1.1,18.5,-3.9,2.45,2.1,2.2],[4.9,15.6,1.6,3.15,2.15,2.6],
      [-3.9,20.5,2.1,3.05,2.65,2.5],[-2.4,23,-3,2.9,2.9,2.55],
      [2.5,20.9,.2,3,2.6,2.65],[4.6,18.1,-3.8,3.15,2.65,2.5],
      [-4.6,15.5,3.5,2.65,2.05,2.2],[3.8,15.1,2.9,2.4,1.95,2.15],
      [-2.5,14.6,-2.7,2.85,2.2,2.65],[-2,16.6,-3.3,2.9,2.55,2.65],
      [1.75,15.8,-3.9,2.5,2.05,2.2],
      [-3.1,6.55,1.15,2.05,1.35,1.8,-.3,.1],[4.15,8.65,-2.1,2.2,1.45,1.9,.45,-.15],
      [-4.15,11.45,2,2.55,1.65,1.95,-.5,.2],
      [-3.45,11.85,3.5,1.65,1.2,1.45,-.25,.15],[3.05,9.25,-3.2,1.65,1.15,1.5,.2,-.2],
      [-2,6.95,1.95,1.4,1.05,1.25],[4.85,8.35,-1.1,1.5,1.1,1.25],
      [2.65,7.95,1.8,1.9,1.3,1.55,.35,.15],[2,8.55,1.35,1.55,1.25,1.35],
      [-2.9,9.75,-2.45,2.15,1.45,1.85,-.4,-.25],[-1.9,10.4,-2.25,1.65,1.4,1.55]],
    tones:['#a47831','#d4a13b','#f2d275'],range:[7,27],
  },
};

function birch(stage) {
  const tree=sculptTree(), plan=birches[stage];
  const ivory=new THREE.Color('#ddd7c1'), silver=new THREE.Color('#c4bdab'), scar=new THREE.Color('#655e56');
  const bark=(x,y,z)=>{
    if ((y===4 && x>=0 && z<=0) || (y===7 && z>=0) || (y===14 && x<0)
      || (y===18 && z>=1) || (y===23 && x>1) || (y===31 && z<0)) return scar;
    return x-z>1?silver:ivory;
  };
  for(const path of plan.limbs) tree.branch(path,bark);
  for(const lobe of plan.lobes) tree.foliage(...lobe);
  return tree.finish('金叶白桦',plan.tones,...plan.range);
}

const cedars = {
  small: {tiers:[[6.5,5.15,5,.1],[11.8,3.6,5,.82]],tip:17.1,radius:.94,
    tones:['#7fa594','#99bbaa','#cce0d2'],snowThreshold:.73},
  medium: {tiers:[[8.3,6.75,7,.3],[13.1,5.05,6,.78],[17.9,3.55,5,.06]],tip:21.6,radius:1.21,
    tones:['#507a69','#65937f','#86b19b'],snowThreshold:.13},
  large: {tiers:[[8.5,8.3,8,.64],[13.2,6.7,7,.23],[17.8,5.25,6,.79],[22.1,3.45,5,.18]],tip:26,radius:1.5,
    tones:['#124c40','#1a5d4e','#37836c'],snowThreshold:.03},
};

function cedar(stage) {
  const tree=sculptTree(), {tiers,tip,radius,tones,snowThreshold}=cedars[stage];
  const bark=new THREE.Color('#685746');
  tree.branch([[0,0,0,radius],[0,tip*.35,0,radius*.87],[-.25,tip*.8,0,.7],[0,tip+2,0,.45]],()=>bark);
  for (const [height,spread,count,turn] of tiers) {
    tree.foliage(0,height+.5,0,spread*.62,3,spread*.62);
    for (let i=0;i<count;i++) {
      const angle=turn+i*2*Math.PI/count, length=spread*(.91+.09*Math.cos(i*2+turn));
      const dx=Math.cos(angle)*length,dz=Math.sin(angle)*length;
      for (const t of [.4,.7,1]) {
        const width=spread*(.46-.23*t);
        tree.foliage(dx*t,height+1.7-3.1*t+.45*Math.sin(i*3),dz*t,width,2.5-.85*t,width);
      }
    }
  }
  tree.foliage(0,tip,0,1.55,3.7,1.65,-.25,.25);
  const snow=new THREE.Color('#e5ecea'), blueSnow=new THREE.Color('#ccdce0');
  return tree.finish('雪松',tones,tiers[0][0]-4,tip+3,(x,y,z)=>{
    const reach=Math.hypot(x+.5,z+.5);
    const drift=Math.cos(.78*x+.36*z+.22*y)+.65*Math.sin(.67*z-.28*y);
    if (y<tiers[0][0]-1 || reach>tiers[0][1]*.9 || (y<tip+1 && drift<snowThreshold)) return null;
    return drift>.7?snow:blueSnow;
  });
}

const banyans = {
  small: {
    limbs:[[[0,0,0,1.05],[.5,2,-.3,1],[-.6,4.7,0,.8],[-1.2,7.2,.6,.55]],
      [[-.3,3.2,.1,.72],[1.2,5.3,1,.54],[2.2,7.3,.6,.46]]],
    lobes:[[-1,9.8,-.7,3.35,2.95,2.65,.4,-.2],[1.4,9.4,-1.8,2.7,2.3,2.35],
      [-2.6,8.4,1,2.35,2.25,2.25],[1.6,8.45,1.45,2.8,2.15,2.45],
      [-3.55,7.2,1.65,1.35,2.05,1.35,.3,-.2],[3.45,7.45,1,1.3,1.9,1.4,-.35,0],
      [-1.65,7.5,-2.1,2.25,2.25,2.05,.25,.35]],
    tones:['#655b88','#8b80af','#b1a9ce'],range:[5,13],
  },
  medium: {
    limbs: [
      [[-3,0.0,1,0.72],[-0.9,0.76,0.5,1.45],[0.6,3.04,-0.3,1.6],[0.1,5.32,-1,1.35],[-2,7.6,-0.6,1.1],[-2.6,10.64,0.6,0.75]],
      [[2.6,0.0,-1,0.7],[1,0.91,-0.8,1.15],[-0.9,3.34,0.7,0.92],[-1.2,5.32,0.9,0.8],[1,7.75,1.2,0.85],[3.6,10.03,1.8,0.64]],
      [[-1.3,6.84,-0.6,0.8],[-0.3,9.12,-2.8,0.7],[1.1,11.02,-3.6,0.55]],
      [[-2,7.6,-0.4,0.75],[-4.2,8.82,1,0.65],[-5.2,9.65,2,0.5]],
    ],
    lobes: [
      [-1.6,13,-0.8,4.3,3.7,3.8,0.65,-0.2],
      [1.5,12.4,-2.2,3.7,3,3.5],
      [-4.1,11.1,0.5,3.5,2.7,3],
      [-2,11.4,2.5,3.7,2.8,3.1],
      [2.2,11.2,2.2,3.9,2.85,3.35],
      [4.5,10.4,-0.6,2.6,2.5,2.8],
      [-5.8,9.3,1.7,1.65,3,1.55,0.5,-0.35],
      [1.9,9.6,4,1.9,2.8,1.55,-0.25,-0.5],
      [5.5,8.9,-0.4,1.45,2.4,1.75,-0.4,0.35],
      [1.5,10,-4.6,2.1,2.6,1.45,0.35,0.4],
      [-2.9,9.6,-3.1,2.7,2.65,2.55,.3,.5],[-.5,9,-3.3,2.25,2.15,2],
    ],
    tones:['#484672','#7869a6','#a69acc'],range:[6,16.5],
  },
  large: {
    // A low lateral bough carries the front crown off the main trunk.
    limbs:[
      [[-3.9,0,1.4,.85],[-1.1,1.2,.4,1.9],[0,4,0,2.05],[-.9,7.3,-.7,1.7],[-2.8,11.5,-1.3,1.38],[-3.6,16.5,-1.9,.94],[-2.7,18.6,-2.6,.68]],
      [[3,0,-2.6,.8],[1.6,1.6,-1.1,1.25],[0,4,0,1.6]],
      [[-.7,6.8,-.6,1.4],[1.5,9,1.6,1.25],[3.6,10.1,2.25,1.03],[6.3,10.75,2.2,.87],[7.8,12.6,1.7,.68]],
      [[2.6,9.7,2,.93],[2,11.6,2.85,.8],[.65,13.35,3.15,.69],[.15,15.65,3.25,.55]],
      [[-2.6,11,-1.4,1.1],[-4.8,13,1.45,.84],[-6.2,15.1,2.5,.6]],
      [[-4.8,13,1.45,.8],[-5.4,14.25,3.2,.72],[-5.8,15.35,5.1,.52]],
      [[-2.9,12.4,-1.6,1.08],[-.2,14.1,-3.2,.84],[3.9,16.2,-4.2,.63]],
    ],
    lobes:[
      [-3.4,18.05,-1.5,5.5,2.9,4.65,-.55,.25],[-5.1,17.45,-.5,4.35,2.95,3.45],
      [-6.3,15.7,2.15,3.55,2.8,3.0,-.6,.45],[-4,16.6,2.3,3.65,3.15,3.15],
      [-6.25,16.2,3.25,3.65,2.7,3.35,-.35,.4],
      [-4.85,15.35,5.9,3.25,2.9,2.85,.45,-.55],
      [-.15,18.35,-2.25,4.65,2.55,3.95],[3.15,16.6,-4.1,3.6,2.8,3.15,.5,0],
      [1.45,15.15,.65,4.1,3.0,3.2],[5.2,15,.7,4.25,2.7,3.6,.7,-.3],
      [7.0,13.4,1.9,3.25,2.75,3.3,.45,-.3],[8.1,12.0,2.65,2.3,1.65,1.95,.5,-.3],
      [-5.65,14.25,3.75,2.4,2.25,2.05],[-1.65,15.1,-4.85,3,2.55,2.45],
      [4.25,13.25,-3.85,2.9,2.7,2.35,-.35,.25],
      [4.65,12.5,-4.0,2.15,1.5,1.85,-.25,.35],
      [-4.7,15.8,-4.5,3.35,3.25,2.75,.5,.25],
      [-1.25,15.35,-6.25,4.05,3.1,3.6,-.4,.65],
      [3.6,15.15,-5.65,3.75,2.65,3.35,.4,-.25],
      // A broad front bough overlaps both shoulders in plan.
      [-1.95,17.5,4.05,4.65,2.85,4.0,.45,.2],
      [1.6,16.85,4.7,4.55,2.55,4.2,.35,-.2],
      [-1.2,16.45,6.75,3.85,2.15,3.2,.3,.15],
      [4.8,14.55,5.1,3.3,2.95,3.2,-.35,-.6],
      // Low leaves overlap the back of the main fork.
      [-2.25,12.95,-5.0,3.15,2.5,2.45,.65,.55],
      [-1.85,13.45,3.45,2.7,2.25,2.2,-.45,-.4],
      // Swept lower leaves narrow around the three individual root origins.
      [-6.0,13.4,2.75,2.75,2.05,2.2,-.7,.35],
      [-5.85,11.95,2.7,1.35,1.75,1.15,-.45,.2],
      [3.65,12.65,-4.45,2.2,2.1,1.8,.55,-.4],
      [3.65,11.15,-4.55,1.2,1.6,1.05,.35,-.2],
      [7.4,11.7,2.9,2,2,1.7,.55,.35],
      [7.0,10.0,3.0,1.25,1.65,1.2,.5,.15],
    ],
    // Hanging vines start inside separate leaf clusters. Path units are tenths.
    vines:[
      [[-5.8,14.8,2.3,.55],[-5.85,11,2.55,.48],[-6.35,8.2,2.85,.46],[-6.35,5.8,3.05,.43]],
      [[3.6,16,-4.15,.53],[3.55,11.2,-4.35,.48],[3.1,9.2,-4.55,.45],[3.15,7.65,-4.55,.42]],
      [[7.8,12.6,1.7,.54],[7.35,10.3,2.7,.49],[6.8,8.5,3,.46],[6.55,5.8,3.15,.45],[6.65,4.0,3.15,.42]],
      [[-1.7,15.6,6.5,.52],[-1.8,13.1,6.65,.47],[-2.25,11.35,6.9,.45],[-2.25,9.65,7.1,.42]],
    ],
    tones:['#46446e','#766a9f','#a69cc7'],range:[10,21],
  },
};

// Locate each fleck on the trunk face so it stays flush as the tree rotates.
function addBarkFlecks(tree){
  // Normal axis, side, height and lateral position. The two upper groups
  // sit on the main fork and the base of the low bough.
  const sites=[
    ['z',1,.24,-.065],['x',1,.44,.035],['z',-1,.36,.04],
    ['z',1,.685,-.065],['z',1,.755,.005],['z',1,.795,-.10],
    ['x',-1,.725,-.11],['x',-1,.82,-.045],
    ['z',1,.94,.15],['z',1,1.005,.22],['x',1,.96,.205],
    ['z',-1,.72,-.04],['z',-1,.80,-.11],
    ['z',-1,1.035,-.18],['z',-1,1.125,-.26],['z',-1,1.31,-.19],
    ['x',-1,1.19,-.10],['z',1,1.26,-.42],['z',1,1.095,.38],
    ['x',1,1.18,.285],
  ];
  const light=new THREE.MeshStandardMaterial({
    color:0xffeb4e,emissive:0xffe425,emissiveIntensity:.75,roughness:1,
  });
  const marks=new THREE.InstancedMesh(new THREE.BoxGeometry(.05,.05,.05),light,sites.length);
  const ray=new THREE.Raycaster(), placement=new THREE.Object3D();
  marks.count=0;
  for(const [axis,side,y,lateral] of sites){
    const other=axis==='x'?'z':'x';
    ray.ray.origin.set(0,y,0);ray.ray.origin[axis]=side*.48;ray.ray.origin[other]=lateral;
    ray.ray.direction.set(0,0,0);ray.ray.direction[axis]=-side;
    const hit=ray.intersectObject(tree,false)[0];
    if(!hit)continue;
    placement.position.copy(hit.point);
    placement.position[axis]+=side*.009;
    placement.updateMatrix();
    marks.setMatrixAt(marks.count++,placement.matrix);
  }
  marks.name='banyan-bark-flecks';
  tree.add(marks);
}

function banyan(stage) {
  const tree=sculptTree(1), plan=banyans[stage];
  const cool=new THREE.Color('#786f86'), grey=new THREE.Color('#a197a4'), pearl=new THREE.Color('#c9bab9');
  const bark=(x,y,z)=>{
    // Broad bands follow the turning limbs; neighbouring voxels share the transition.
    const t=THREE.MathUtils.clamp(.46+.21*Math.cos(.25*y+.39*x-.34*z)+.025*(z-x)+.009*y,0,1);
    return t<.5?cool.clone().lerp(grey,2*t):grey.clone().lerp(pearl,2*t-1);
  };
  const rise=stage==='large'?1:1.09;
  for(const path of plan.limbs){
    tree.branch(path.map(([x,y,z,r])=>[x,y*rise,z,r]),bark);
  }
  for(const [x,y,z,rx,ry,rz,tiltX,tiltZ] of plan.lobes){
    tree.foliage(x,y*rise,z,rx,ry*rise,rz,tiltX,tiltZ);
  }
  const mesh=tree.finish('紫叶榕',plan.tones,plan.range[0]*rise,plan.range[1]*rise,undefined,plan.vines,bark);
  if(stage==='large')addBarkFlecks(mesh);
  return mesh;
}

export function createSpeciesSample(map,stage='medium') {
  if(!['small','medium','large'].includes(stage)) throw new Error('Unknown growth stage: '+stage);
  switch (map) {
    case 'garden': return birch(stage);
    case 'winter': return cedar(stage);
    case 'violet': return banyan(stage);
    default: throw new Error('No tree specimen for map '+map);
  }
}

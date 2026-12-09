import * as THREE from 'three';
import { buildVoxelGeometry, voxelKey } from './voxel-geometry.js';

const PURPLE = ['#65409b', '#7950b2', '#925cc9', '#ad78e3', '#c99af4'];
const BLUE = ['#304b9b', '#4261b7', '#597bd0', '#7a9de8', '#a2bdf7'];
const GREEN = ['#124c40', '#1a5d4e', '#286e5b', '#37836c', '#4d9580'];
const MINT = ['#658e80', '#7fa594', '#99bbaa', '#b6d3c2', '#cce0d2'];

// Each authored node is a leaf group: center x/y/z, full size x/y/z, tone.
// Coordinates are in construction cells, with intentionally unequal boxes.
const VIOLET_SHAPES = [
  { height: 31, palette: PURPLE, nodes: [
    [-2,7,1,3,5,3,1],[2,8,1,3,5,4,2],[-3,11,0,4,4,4,2],
    [2,13,2,4,5,4,2],[-3,17,1,4,5,4,2],[3,18,0,3,4,3,3],
    [-2,22,1,3,5,3,3],[2,24,0,3,4,3,3],[-1,26,1,3,4,3,4],
    [0,29,0,2,3,2,3],[-1,13,-3,4,5,3,1],[1,20,-2,4,5,3,2],
  ] },
  { height: 25, palette: BLUE, nodes: [
    [-2,6,1,4,5,4,1],[3,7,2,4,4,4,2],[-4,10,0,4,5,4,2],
    [3,13,1,4,5,4,3],[0,17,2,5,4,4,3],[-2,19,-1,4,4,4,3],
    [0,23,0,3,3,3,3],[-1,9,-3,4,5,4,1],[3,10,-2,3,4,3,2],
    [-2,14,1,3,4,3,2],[0,20,-2,3,3,3,2],
  ] },
  { height: 34, palette: PURPLE, nodes: [
    [-2,7,1,4,5,4,1],[2,8,1,3,5,3,1],[-4,12,0,4,5,4,2],
    [3,14,1,4,5,4,2],[-2,17,2,4,5,4,2],[3,20,1,4,5,4,3],
    [-3,23,0,4,5,4,2],[1,25,2,4,5,3,3],[-1,28,0,4,4,3,3],
    [0,32,0,2,4,2,4],[-2,18,-3,4,5,4,1],[2,25,-2,3,4,3,2],
  ] },
  { height: 28, palette: BLUE, lilac: true, nodes: [
    [-2,7,1,4,5,4,1],[2,7,2,4,4,4,2],[-4,11,1,4,4,4,2],
    [3,12,1,4,5,4,3],[-1,15,3,4,5,3,5],[3,17,0,4,4,4,3],
    [-3,19,1,4,4,4,2],[1,21,2,4,4,3,3],[-1,24,0,3,4,3,3],
    [0,27,0,2,2,2,3],[0,9,-3,4,5,3,1],[2,15,-2,3,4,3,2],
  ] },
  { height: 30, palette: PURPLE, nodes: [
    [-2,7,0,3,5,3,1],[2,8,1,4,5,4,2],[-3,12,1,4,5,4,2],
    [3,13,2,4,5,4,3],[-3,17,2,4,5,4,3],[2,19,1,4,5,4,2],
    [-2,22,0,4,5,4,2],[2,24,0,3,4,3,3],[-1,27,0,3,4,3,4],
    [0,29,-1,2,2,2,3],[-1,15,-3,4,5,3,1],[2,20,-2,4,5,3,2],
  ] },
  { height: 32, palette: BLUE, nodes: [
    [-2,7,1,3,5,3,1],[2,8,0,3,4,3,2],[-3,11,1,4,5,4,2],
    [2,14,2,4,5,4,3],[-3,17,1,4,5,4,2],[3,19,0,4,4,4,3],
    [-1,22,2,4,4,4,3],[2,25,0,3,5,3,3],[-1,27,0,3,4,3,2],
    [0,30,0,2,4,2,3],[0,14,-3,4,5,3,1],[-2,22,-2,3,4,3,2],
  ] },
];

const SNOW_SHAPES = [
  { palette: GREEN, levels: [[4,8,5,-1,0],[8,7,5,0,0],[12,6,5,0,-1],[17,5,5,0,0],[21,4,5,0,0],[25,3,4,0,0],[29,2,4,0,0],[32,1,4,0,0]],
    patches: [[0,-6,3,4,3],[1,5,3,4,3],[2,-4,4,4,3],[3,4,2,3,3],[5,2,1,3,3],[4,-2,3,3,3]] },
  { palette: MINT, levels: [[4,8,5,0,0],[8,7,5,-1,0],[13,6,5,0,0],[17,5,5,0,1],[22,4,5,0,0],[26,3,4,0,0],[30,2,4,0,0],[33,1,4,0,0]],
    patches: [[0,5,4,5,3],[1,-5,3,4,3],[2,4,3,5,3],[3,-3,3,4,3],[4,3,1,4,3],[6,-1,1,3,2]] },
  { palette: GREEN, levels: [[4,8,5,0,0],[8,7,5,0,0],[12,6,5,1,0],[16,5,5,0,0],[20,4,5,0,0],[24,3,4,0,0],[28,2,4,0,0],[31,1,3,0,0]],
    patches: [[0,-5,4,5,3],[1,5,3,5,3],[2,-4,3,4,3],[3,4,2,4,3],[4,-2,2,4,3],[6,1,1,3,2]] },
  { palette: MINT, levels: [[4,8,5,0,0],[8,7,5,0,-1],[12,6,5,0,0],[17,5,5,0,0],[21,4,5,0,1],[25,3,4,0,0],[29,2,4,0,0],[32,1,3,0,0]],
    patches: [[0,-5,4,5,3],[1,5,4,5,3],[2,-4,3,5,3],[3,4,2,4,3],[4,-2,2,4,3],[5,2,1,4,2],[6,-1,1,3,2]] },
];

export const TREE_MODELS = [
  ...['细长紫树','矮冠蓝树','高冠紫树','混色蓝树','宽冠紫树','高冠蓝树'].map((name,i) => ({
    id: `violet-${String(i+1).padStart(2,'0')}`, code: `A${i+1}`, name, family: 'violet', index: i,
    note: `参考图上排第 ${i+1} 棵 · 蓝紫块状枝叶`,
  })),
  ...['深绿雪松','浅绿雪松','紧凑雪松','薄荷雪松'].map((name,i) => ({
    id: `snow-${String(i+1).padStart(2,'0')}`, code: `B${i+1}`, name, family: 'winter', index: i,
    note: `参考图下排第 ${i+1} 棵 · 枝层与连续积雪`,
  })),
];

function construction() {
  const cells = new Map(); let blockCount = 0;
  function box(x,y,z,w,h,d,color,tag='leaf') {
    // Half-cell construction permits smaller edge steps without shrinking the main leaf masses.
    x=Math.round(x*2);y=Math.round(y*2);z=Math.round(z*2);w=Math.round(w*2);h=Math.round(h*2);d=Math.round(d*2);
    const tint = color instanceof THREE.Color ? color : new THREE.Color(color);
    for(let ix=x;ix<x+w;ix++)for(let iy=y;iy<y+h;iy++)for(let iz=z;iz<z+d;iz++) {
      cells.set(voxelKey(ix,iy,iz),{x:ix,y:iy,z:iz,color:tint,tag});
    }
    blockCount++;
  }
  function node(node,palette,style) {
    const [cx,cy,cz,w,h,d,tone]=node;
    // Turn the entire cluster toward its growth direction, including its shoulder.
    // Back-facing nodes must not keep their detail on the hidden inward face.
    const turn=cz < -1 ? 2 : Math.abs(cx)>Math.abs(cz)+2 ? (cx>0?1:3) : 0;
    function outward(x,y,z,bw,bh,bd,color){
      let dx=x+bw/2-cx,dz=z+bd/2-cz;
      for(let q=0;q<turn;q++){[dx,dz]=[dz,-dx];[bw,bd]=[bd,bw];}
      box(cx+dx-bw/2,y,cz+dz-bd/2,bw,bh,bd,color);
    }
    const x=cx-w/2,y=cy-h/2,z=cz-d/2;
    outward(x,y,z,w,h,d,palette[tone]);
    const light=palette[Math.min(tone+1,palette.length-1)];
    // An offset shoulder, a broad forward lobe and a small tip define each cluster.
    // Keep uninterrupted faces within the cluster, rather than noise on every voxel.
    const cw=w*.62,cd=d*.65;
    outward(x+(style%2?.5:w-cw-.5),y+h-.5,z+.5,cw,1.5,cd,light);
    const side=style%2?-1:1;
    outward(cx+side*w*.35-1,y+.5,cz-d*.30,2.5,h*.62,d*.85,palette[Math.max(1,tone-1)]);
    outward(x+w*.15,y+h*.20,z+d-.5,w*.72,h*.63,1.5,palette[tone]);
    if(w>=3.5)outward(x+w*.35,y+h*.65,z+d-.25,1.5,1.5,1.5,light);
  }
  return {cells,box,node,get blocks(){return blockCount;}};
}

function buildViolet(index) {
  const spec=VIOLET_SHAPES[index], kit=construction();
  const palette=spec.lilac?[...spec.palette,'#b2a0ed','#c7b8fa']:spec.palette;
  kit.box(-1,0,-1,2,spec.height-4,2,'#322840','wood');
  for(const [x,y,z]of spec.nodes){
    kit.box(Math.min(0,x)-1,y-1,-1,Math.abs(x)+2,2,2,'#3a2e4b','wood');
    kit.box(x-1,y-1,Math.min(0,z)-1,2,2,Math.abs(z)+2,'#3a2e4b','wood');
  }
  // A succession of overlapping volumes, rather than one tall rectangular core.
  for(let y=7;y<spec.height-5;y+=3){
    const width=Math.min(3.5+Math.sin((y-5)/(spec.height-5)*Math.PI)*1.5,(spec.height-y)*.6);
    kit.box(-width/2+(y%2)*.5,y,-2.5,width,4,5,palette[1]);
  }
  spec.nodes.forEach((node,i)=>{
    const [x,y,z,w,h,d,t]=node;
    kit.node([x*1.08,y,z,w*1.12,h,d*1.18,t],palette,i+index);
  });
  // Staggered rear boughs cover the spine with the same scale of masses as the
  // front. Unequal depth and alternating shoulders avoid a mirrored silhouette.
  for(let j=0;j<6;j++){
    const t=j/5,y=7.5+t*(spec.height-13);
    const width=3.1+Math.sin(t*Math.PI)*1.25;
    const side=(j+index)%2?1:-1;
    const x=side*(1.1+Math.sin(t*Math.PI)*1.0);
    const z=-2.0-Math.sin(t*Math.PI)*1.15+(index%3-1)*.25;
    const tone=spec.lilac&&j===2?5:Math.min(3,1+Math.floor(t*3)+(j%2));
    kit.node([x,y,z,width,4.1+(j%2)*.6,3.5,tone],palette,j+index+1);
  }
  return kit;
}

function blockHash(x,z,level,seed){
  let n=Math.imul(x+31,374761393)^Math.imul(z+19,668265263)^Math.imul(level+seed*7,1442695041);
  n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;
}

function buildSnow(index) {
  const spec=SNOW_SHAPES[index],kit=construction();
  kit.box(-1,0,-1,3,27,2,'#30313e','wood');
  const snowSeats=[];
  spec.levels.forEach(([base,r,h,ox,oz],level)=>{
    const y=base+3;
    const inner=Math.max(.8,r*.52);
    kit.box(ox-inner,y,oz-inner,inner*2,h+1,inner*2,spec.palette[1]);
    if(r<=2){
      kit.box(ox-r*.8,y+.5,oz-r*.75,r*1.6,h,r*1.5,spec.palette[2]);
      return;
    }
    // Seven uneven branch fans. Each narrows outwards and has a lowered end,
    // leaving recesses between tiers instead of filling a circular cone.
    for(let arm=0;arm<7;arm++){
      const angle=arm*Math.PI*2/7+(level%2)*.52+index*.21;
      const variation=blockHash(arm,level,index,3);
      const length=r*(.98+variation*.18);
      const width=Math.max(2.2,r*(.56+variation*.12));
      const endX=ox+Math.cos(angle)*length*.68,endZ=oz+Math.sin(angle)*length*.68;
      const drop=(arm+level+index)%3*.65;
      const tone=1+(arm+level+index)%3;
      for(let step=0;step<3;step++){
        const t=(step+1)/3,px=ox+(endX-ox)*t,pz=oz+(endZ-oz)*t;
        const w=width*(1.15-step*.16),bottom=y-drop-step*.3;
        if(step<2)kit.box(px-w/2,bottom,pz-w/2,w,h*(1-step*.1),w,spec.palette[tone]);
        else {
          // Notched corners break up the broad bottom skirt into interlocking leaf masses.
          kit.box(px-w*.32,bottom,pz-w*.50,w*.64,h*.82,w,spec.palette[tone]);
          kit.box(px-w*.50,bottom+.5,pz-w*.30,w,h*.68,w*.60,spec.palette[tone]);
          kit.box(px-w*.38,bottom-.5,pz-w*.18,w*.35,h*.68,w*.48,spec.palette[Math.max(1,tone-1)]);
        }
        if(step===2){
          kit.box(px-w*.25,bottom+2,pz-w*.25,w*.67,Math.max(1.5,h*.48),w*.67,spec.palette[Math.min(3,tone+1)]);
          const tx=px+Math.cos(angle)*w*.35,tz=pz+Math.sin(angle)*w*.35;
          kit.box(tx-.75,bottom+.5,tz-.75,1.5,2,1.5,spec.palette[tone]);
          snowSeats.push({level,x:px,z:pz,width:w+1,base:y-2,top:y+h+2,front:Math.sin(angle)});
        }
      }
    }
  });
  const tops=new Map();
  for(const v of kit.cells.values())if(v.tag==='leaf'){
    const key=`${v.x},${v.z}`;if(!tops.has(key)||tops.get(key).y<v.y)tops.set(key,v);
  }
  let patches=0;
  const usedSeats=new Set();
  const patchesAround=[...spec.patches.map(p=>[p[0],p[1],1]),
    ...[0,2,3,5].map((level,j)=>[level,(j+index)%2?3:-3,-1])];
  for(const [level,sourceX,direction]of patchesAround){
    const options=snowSeats.filter(seat=>seat.level===Math.min(level,5)&&!usedSeats.has(seat)&&seat.front*direction>.1);
    const seat=options.sort((a,b)=>(b.front*direction*.8+Math.sign(sourceX)*b.x*.15)-(a.front*direction*.8+Math.sign(sourceX)*a.x*.15))[0];
    if(!seat)continue;
    usedSeats.add(seat);
    const {x:cx,z:cz,width:w,base,top}=seat;
    const selected=[...tops.values()].filter(v=>
      Math.abs(v.x/2-cx)<w*.65&&Math.abs(v.z/2-cz)<w*.55&&v.y/2>=base&&v.y/2<=top);
    if(selected.length<2)continue;
    // Form a single snow mass across the branch, not a cap on every tiny column.
    // The upper seat intersects the branch shoulder; the smaller top is offset.
    const sorted=selected.map(v=>v.y).sort((a,b)=>a-b);
    const snowY=sorted[Math.floor(sorted.length*.85)]/2;
    // Intersecting lobes trim the slab-like corners and follow the branch pad.
    kit.box(cx-w*.36,snowY,cz-w*.43,w*.72,1,w*.86,'#eef2f8','snow');
    kit.box(cx-w*.50,snowY,cz-w*.25,w,1,w*.50,'#eef2f8','snow');
    kit.box(cx-w*.25,snowY+1,cz-w*.18,w*.50,1,w*.42,'#ffffff','snow');
    kit.box(cx+w*.20,snowY-.5,cz+w*.06,w*.28,1,w*.30,'#e8edf6','snow');
    patches++;
  }
  kit.snowPatches=patches;
  return kit;
}

function assertConnected(cells,id){
  const first=cells.values().next().value,seen=new Set([voxelKey(first.x,first.y,first.z)]),queue=[first];
  for(let i=0;i<queue.length;i++){
    const v=queue[i];for(const [dx,dy,dz]of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){
      const key=voxelKey(v.x+dx,v.y+dy,v.z+dz);
      if(cells.has(key)&&!seen.has(key)){seen.add(key);queue.push(cells.get(key));}
    }
  }
  if(seen.size!==cells.size)throw new Error(`${id}: ${cells.size-seen.size} disconnected construction cells`);
}

export function createReferenceTreeGeometry(id) {
  const spec=TREE_MODELS.find(model=>model.id===id);
  if(!spec)throw new Error(`Unknown reference tree: ${id}`);
  const kit=spec.family==='violet'?buildViolet(spec.index):buildSnow(spec.index);
  assertConnected(kit.cells,id);
  const geometry=buildVoxelGeometry(kit.cells,0.08,{ambientOcclusion:true});
  if(spec.family==='winter')geometry.scale(1.18,1,1.18);
  geometry.name=id;
  geometry.userData={...geometry.userData,id,code:spec.code,authoredBlocks:kit.blocks,snowPatches:kit.snowPatches??0};
  return geometry;
}

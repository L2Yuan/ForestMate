import * as THREE from 'three';
import {createBlockTerrain} from './block-terrain.js';
import {GROUND_CELL,GROUND_STEP} from './map-layout.js';
import {terrainNoise} from './terrain-noise.js';

// An empty planting ground; all objects here are landscape decoration.
export function createMeadowWorld(){
  const root=new THREE.Group();root.name='meadow-landscape';
  let seed=41267;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const hill=(x,z,cx,cz,w,h)=>h*Math.exp(-((x-cx)**2+(z-cz)**2)/(w*w));
  const hollow=(x,z)=>Math.hypot((x-5.2)/1.5,(z+3.2)/1.05);
  const height=(x,z)=>{
    if(Math.abs(x)>9.600001||Math.abs(z)>9.600001||Math.hypot(x,z)>9.72+.08*Math.sin(x*.7-z*.4))return null;
    if(hollow(x,z)<1)return -.1;
    const groove=.13*Math.exp(-(((z-(Math.sin(x*.7)*.6+5.8))/.48)**2));
    const h=.36-groove+hill(x,z,-5,-4,3.2,1.25)+hill(x,z,4,5,3.6,.75)+hill(x,z,-5,6,2.1,.5)+terrainNoise(x*.24,z*.24,5)*.13;
    return Math.max(.2,Math.round(h/GROUND_STEP)*GROUND_STEP);
  };
  const terrain=createBlockTerrain({cellSize:GROUND_CELL,halfGrid:24,bottom:-.6,heightAt:height,
    colorAt(x,z){
      if(hollow(x,z)<1)return new THREE.Color('#9bc7bd').lerp(new THREE.Color('#c8dbbc'),Math.min(1,hollow(x,z)));
      const blend=(terrainNoise(x*.3,z*.3,15)+1)/2;
      return new THREE.Color('#8fa972').lerp(new THREE.Color('#c5cf97'),blend);
    },sideColorAt(x,z,h,low){return new THREE.Color(low<0?'#a29b7d':'#b1b58b');}});
  root.add(terrain);
  const waterMaterial=new THREE.MeshStandardMaterial({color:'#a3d1c8',transparent:true,opacity:.3,depthWrite:false,roughness:.35});
  const waterGeometry=new THREE.BoxGeometry(.4,.012,.4);
  for(let x=-24;x<=24;x++)for(let z=-24;z<=24;z++)if(hollow(x*.4,z*.4)<1){
    const tile=new THREE.Mesh(waterGeometry,waterMaterial);tile.position.set(x*.4,.12,z*.4);tile.name='pond-water';root.add(tile);
  }
  // Sample the same cell centre as the stepped terrain, keeping each blade's x/z.
  const ground=(x,z)=>height(Math.round(x/GROUND_CELL)*GROUND_CELL,Math.round(z/GROUND_CELL)*GROUND_CELL)??height(x,z);
  const blocks=[];let flowers=0,rocks=0,mushrooms=0,leaves=0;
  const box=(x,y,z,w,h,d,color)=>blocks.push({x,y:y+h/2,z,w,h,d,color});
  // Localized flower meadows leave the broad middle available for record trees.
  for(const [cx,cz,palette] of [[-4,-4,['#efdfa0','#fff4d9']],[-4.7,4.7,['#e1bad9','#efe6ef']],[4.7,4.3,['#e8dcb3','#fff5d7']]]){
    for(let i=0;i<85;i++){
      const a=random()*Math.PI*2,r=Math.sqrt(random())*1.9,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r,y=height(x,z);
      if(y===null||Math.hypot(x,z)>8.6)continue;
      const base=ground(x,z),h=.09+random()*.14;box(x,base,z,.035,h,.035,'#70895b');
      if(random()<.65){const c=palette[i%2];box(x,base+h,z,.13,.04,.055,c);box(x,base+h,z,.055,.04,.13,c);flowers++;}
    }
  }
  for(let i=0;i<280;i++){
    const x=(random()-.5)*18,z=(random()-.5)*18,y=height(x,z);
    if(y===null||hollow(x,z)<1.1||Math.hypot(x,z)<3||random()>.45)continue;
    box(x,ground(x,z),z,.035,.07+random()*.12,.065,'#90a66e');
  }
  for(const [cx,cz] of [[-5.8,-1.5],[5.2,-4.4],[6.5,3.5]]){
    for(let i=0;i<7;i++){
      const x=cx+(random()-.5)*1.4;let z=cz+(random()-.5)*1.1,y=height(x,z);if(y===null||hollow(x,z)<1)continue;
      const w=.2+random()*.55,h=w*.48;
      // Move overhanging bank stones inland until their full footprint rests on land.
      if(cx===5.2){
        const corners=()=>[-1,1].flatMap(dx=>[-1,1].map(dz=>ground(x+dx*w/2,z+dz*w*.36)));
        for(let step=0;step<20&&Math.min(...corners())<.12;step++)z-=.05;
        y=Math.min(...corners());
      }
      box(x,y-.04,z,w,h,w*.72,i%2?'#b3b4a0':'#929d8d');
      if(i%2)box(x-.04,y+h-.03,z,w*.7,.06,w*.5,'#6c914a');rocks++;
    }
  }
  // Low reeds mark the shallow hollow, not a large lake or a ring road.
  for(let i=0;i<24;i++){
    const a=random()*Math.PI*2,x=5.2+Math.cos(a)*1.55,z=-3.2+Math.sin(a)*1.1,y=height(x,z);
    if(y!==null)box(x,ground(x,z),z,.04,.18+random()*.16,.04,'#9fa876');
  }
  // Local leaf litter and mushroom colonies around rocks, away from the planting clearing.
  for(const [cx,cz] of [[-5.7,-1],[-4.5,5],[5.7,3.7]]){
    for(let i=0;i<7;i++){
      const x=cx+(random()-.5)*.85,z=cz+(random()-.5)*.75,y=height(x,z);if(y===null)continue;
      const h=.12+random()*.14,w=.13+random()*.12;
      box(x,y,z,.055,h,.055,'#e2d5b6');box(x,y+h,z,w,.07,w*.85,i%2?'#b48865':'#c0a087');
      box(x-.02,y+h+.065,z,w*.55,.035,w*.5,'#e0c6a5');mushrooms++;
    }
    for(let i=0;i<18;i++){
      const x=cx+(random()-.5)*1.7,z=cz+(random()-.5)*1.4,y=height(x,z);if(y===null)continue;
      box(x,y+.01,z,.07+random()*.1,.018,.07,i%2?'#b6a275':'#9d9664');leaves++;
    }
  }
  const details=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({roughness:1}),blocks.length),transform=new THREE.Object3D();
  blocks.forEach((b,i)=>{transform.position.set(b.x,b.y,b.z);transform.scale.set(b.w,b.h,b.d);transform.updateMatrix();details.setMatrixAt(i,transform.matrix);details.setColorAt(i,new THREE.Color(b.color));});
  details.name='meadow-flowers-and-stones';details.castShadow=details.receiveShadow=true;root.add(details);
  const plantable=(x,z)=>height(x,z)!==null && hollow(x,z)>=1 &&
    ![[-5.8,-1.5],[5.2,-4.4],[6.5,3.5]].some(([a,b])=>Math.hypot(x-a,z-b)<1.1);
  function plantingSurface(x,z){
    const y=height(x,z);if(y==null)return null;
    if(hollow(x,z)<1)return {y:.13,reason:'水面无法种植'};
    return {y,reason:plantable(x,z)?null:'这里有地面装饰'};
  }
  return {root,plantingSurface,plantable,terrain,treeBounds:[],groundHeight:height,stats:{trees:0,flowers,rocks,mushrooms,leaves,terrainTiles:terrain.userData.terrainTiles},update(){}};
}

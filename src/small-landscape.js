import * as THREE from 'three';
import {createBlockTerrain} from './block-terrain.js';
import {coastAt, lakeAt, createSnowfall, STUMP_SITES, snowLogSites, createLandscapeHeightSampler} from './landscape-template.js';
import {GROUND_CELL as CELL, GROUND_STEP as STEP, MAP_RADIUS, LANDSCAPE_REFERENCE_RADIUS} from './map-layout.js';
import {SPECIMENS} from './species-samples.js';
import {smallStump,smallLog,WOOD_WIDTH} from './small-landscape-props.js';
import {rockTile,createSmallCoastRock} from './small-coast-rock.js';
import {terrainNoise} from './terrain-noise.js';

const templateScale=LANDSCAPE_REFERENCE_RADIUS/MAP_RADIUS;
const water=.2;
const smooth=THREE.MathUtils.smoothstep;
const snap=v=>Math.round(v/CELL)*CELL;
const rise=v=>Math.round(v/STEP)*STEP;
const shore=z=>coastAt(z*templateScale)/templateScale;
const lake=(x,z)=>(lakeAt(x*templateScale,z*templateScale)-1)*8/templateScale;
const blend=(a,b,t)=>new THREE.Color(a).lerp(new THREE.Color(b),t);

// Fifty 0.4 cells across, centred between the two middle cells.
function groundInside(x,z){return Math.hypot(x+CELL/2,z+CELL/2)<MAP_RADIUS;}
function coastRise(z){return 1-smooth(z,-3,2.4);}
function heightAt(winter,x,z){
  x=snap(x);z=snap(z);
  if(!groundInside(x,z))return null;
  if(winter){
    const bank=lake(x,z);
    if(bank<0)return water;
    const shelf=.86+.3*Math.cos(x*.65)*Math.sin(z*.52)+.32*Math.exp(-((x+4)**2+(z+3)**2)/8);
    return rise(THREE.MathUtils.lerp(.3,shelf,smooth(bank,0,1.9)));
  }
  const d=x-shore(z);
  if(d<0)return water;
  const ridge=coastRise(z)*1.95*Math.exp(-d*d/13);
  return rise(.3+.45*smooth(d,0,2.8)+ridge+.13*smooth(d,.6,3)*Math.cos(x*.8-z*.36));
}

export function createSmallLandscape(root,winter){
  const roomHeight=winter?createLandscapeHeightSampler(true):null;
  const woodScale=.50;
  const logs=winter?[...snowLogSites(roomHeight)]:[];
  const beds=logs.map(log=>{
    const x=log.x/templateScale,z=log.z/templateScale;
    return {x,z,dx:log.dx,dz:log.dz,length:log.length*woodScale,h:heightAt(true,x,z)};
  });
  function groundHeight(x,z){
    x=snap(x);z=snap(z);
    let h=heightAt(winter,x,z);
    if(h===null || h===water)return h;
    for(const bed of beds){
      const dx=x-bed.x,dz=z-bed.z;
      const along=Math.abs(dx*bed.dx+dz*bed.dz)-bed.length/2;
      const across=Math.abs(-dx*bed.dz+dz*bed.dx)-WOOD_WIDTH/2;
      const edge=Math.max(along,across);
      if(edge<1)h=rise(THREE.MathUtils.lerp(bed.h,h,smooth(edge,.3,1)));
    }
    return h;
  }
  const seaColor=d=>blend('#4783a3','#9cdde0',smooth(d,-4.6,0));
  function colorAt(x,z){
    const patch=.5+.5*terrainNoise(x*.46,z*.46,17);
    if(winter){
      const d=lake(x,z);
      return d<0?blend('#5489a5','#d7ebef',smooth(d,-1.55,0)):blend('#d4e1e7','#fff9ed',patch);
    }
    const d=x-shore(z);
    if(d<0)return seaColor(d);
    const turf=blend('#917da6','#b6a0bd',patch);
    const beach=smooth(z,.8,3.8)*(1-smooth(groundHeight(x,z),.52,.84))
      *(1-smooth(d,.45,3.5));
    return turf.lerp(new THREE.Color('#e1cdae'),beach);
  }
  function sideColorAt(x,z,h){
    if(winter)return new THREE.Color('#c8d9df');
    const grain=.5+.5*Math.sin(Math.round(z/CELL)*1.74+.4*h);
    return blend('#898994','#a19ca3',grain).lerp(new THREE.Color('#bdb3a3'),
      smooth(z,.8,3.8)*(1-smooth(h,.52,.84)));
  }
  const bankAt=z=>Math.ceil(shore(snap(z))/CELL)*CELL;
  const bottom=-.9;
  const ground=createBlockTerrain({
    cellSize:CELL,halfGrid:25,bottom,heightAt:groundHeight,colorAt,sideColorAt,
    skipColumn:winter?null:(x,z)=>rockTile(x,z,bankAt),
  });
  root.add(ground);
  const blocks=[];
  const box=(x,y,z,w,h,d,color,angle=0)=>blocks.push({x,y:y+h/2,z,w,h,d,color,angle});
  const counts={trees:0,terrainTiles:ground.userData.terrainTiles,fallenLogs:0,stumps:0,seaStacks:0,rocks:0,branches:0,shrubs:0,flowers:0};
  const logSupports=[];
  const sites=SPECIMENS[winter?'winter':'violet'].smallSites;
  const nearPlant=(x,z)=>sites.some(([sx,sz])=>Math.hypot(sx-x,sz-z)<.48);
  let seed=winter?92746:50718;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  let snowfall,update;
  if(winter){
    // Locations follow the occupied sites in the room map. Props have their
    // own scale so their silhouettes survive on the coarser relative grid.
    // Distances are measured outward from the cut face, with the densest
    // splinters beside the wood. Skip chips that would straddle a snow step.
    function woodChips(cx,cz,yaw,count){
      const c=Math.cos(yaw),s=Math.sin(yaw);
      const chips=[[.10,-.09,.10,.045,.16],[.17,.07,.075,.04,-.38],
        [.26,-.04,.12,.05,.52],[.21,.20,.065,.045,.98],
        [.45,-.13,.09,.045,-.61],[.37,.29,.065,.04,.36]];
      for(const [i,[dx,dz,w,d,turn]] of chips.slice(0,count).entries()){
        const x=cx+c*dx+s*dz,z=cz-s*dx+c*dz,h=groundHeight(x,z);
        const r=Math.hypot(w,d)/2;
        if(h===null || lake(x,z)<.2 ||
          [-r,r].some(u=>[-r,r].some(v=>groundHeight(x+u,z+v)!==h)))continue;
        box(x,h-.003,z,w,.018,d,['#b69e83','#c3ad90','#a68e75'][i%3],yaw+turn);
        counts.woodChips++;
      }
    }
    counts.woodChips=0;
    for(const [rx,rz,a] of STUMP_SITES){
      if(roomHeight(rx,rz)===null || lakeAt(rx,rz)<1.15)continue;
      const x=rx/templateScale,z=rz/templateScale;
      const stump=smallStump();stump.rotation.y=a;
      stump.position.set(x,groundHeight(x,z)-.045,z);root.add(stump);
      woodChips(x+Math.cos(a)*.16,z-Math.sin(a)*.16,a,6);
      counts.stumps++;
    }
    for(const log of logs){
      const x=log.x/templateScale,z=log.z/templateScale;
      const length=log.length*woodScale,samples=[];
      for(let t=-length/2;t<=length/2+.001;t+=.08)for(const offset of [-WOOD_WIDTH/2,0,WOOD_WIDTH/2]){
        const px=x+log.dx*t-log.dz*offset,pz=z+log.dz*t+log.dx*offset;
        samples.push({x:px,z:pz,h:groundHeight(px,pz)});
      }
      const base=Math.min(...samples.map(p=>p.h))-.045;
      const mesh=smallLog(length);mesh.rotation.y=log.a;
      mesh.position.set(x,base,z);root.add(mesh);
      logSupports.push({x,z,bottom:base,length,samples,mesh});
      for(const sign of [-1,1]){
        const tip=sign*(length/2+.035);
        woodChips(x+log.dx*tip,z+log.dz*tip,log.a+(sign<0?Math.PI:0),sign<0?2:4);
      }
      counts.fallenLogs++;
    }
    for(let i=0;i<235;i++){
      const x=(random()-.5)*19,z=(random()-.5)*19,h=groundHeight(x,z);
      if(h===null || lake(x,z)<.35 || nearPlant(x,z))continue;
      if(random()<.66){
        const size=.09+random()*.2;
        box(x,h-.025,z,size,size*.55,size*.75,random()<.55?'#91a4af':'#abb6bb');
        if(size>.21)box(x-.016,h+size*.53-.028,z,size*.72,.04,size*.6,'#edf1ef');
        counts.rocks++;
      }else{
        const a=random()*Math.PI*2,len=.35+random()*.44;
        box(x,h+.008,z,len,.05,.06,'#786e77',a);
        box(x+Math.cos(a)*len*.18,h+.035,z-Math.sin(a)*len*.18,len*.49,.045,.05,'#917f7d',a+.67);
        counts.branches++;
      }
    }
    const weather=createSnowfall(MAP_RADIUS,groundHeight);
    snowfall=weather.snowfall;update=weather.update;root.add(snowfall);
  }else{
    const arch=createSmallCoastRock({heightAt:groundHeight,bankAt,colorAt,sideColorAt,water,bottom,
      waterColorAt:(x,z)=>seaColor(x-shore(z)),
    });
    ground.add(arch);
    const bank=bankAt(-4),probe=new THREE.Raycaster();
    // Attach two small moss patches to the visible shoulder and crown lip.
    for(const [offset,y] of [[-2.66,1.16]]){
      for(const [dx,dy] of [[0,0],[.08,.08],[-.04,-.09]]){
        probe.set(new THREE.Vector3(bank+offset+dx,y+dy,-2.6),new THREE.Vector3(0,0,-1));
        const hit=probe.intersectObject(arch,false)[0];
        if(hit?.face.normal.z>.5)box(hit.point.x,y+dy-.045,hit.point.z+.024,.14,.11,.05,dy>0?'#83965e':'#64834f');
      }
    }
    probe.set(new THREE.Vector3(bank-2.38,4,-3.6),new THREE.Vector3(0,-1,0));
    const lip=probe.intersectObject(arch,false)[0];
    if(lip)box(lip.point.x,lip.point.y,lip.point.z,.14,.045,.11,'#83965e');
    const x=snap(shore(-1.6))-1.2;
    for(const [dx,dz,h] of [[-.2,-.2,.48],[0,-.2,.62],[-.2,0,.55],[0,0,.76],[.2,0,.52],
      [-.2,.2,.36],[0,.2,.57],[.2,.2,.42],[.4,.2,.31],[.2,.4,.32]]){
      box(x+dx,0,-1.6+dz,.2,h,.2,blend('#90929d','#aca8ab',h));
    }
    counts.seaStacks++;
    // Pick the actual outer face so moss follows each step rather than floating at sea level.
    const ray=new THREE.Raycaster(),direction=new THREE.Vector3(1,0,0);
    const mossPatches=[
      [-7.0,.82,[[0,0],[.13,.02],[.20,.10]]],
      [-5.25,1.36,[[0,0],[-.04,-.10]]],
      [-1.72,.88,[[0,0],[.12,0],[.21,-.05],[-.04,.07]]],
    ];
    for(const [z,base,leaves] of mossPatches){
      for(const [dz,dy] of leaves){
        ray.set(new THREE.Vector3(-12,base+dy,z+dz),direction);
        const hit=ray.intersectObject(arch,false)[0];
        if(hit?.face.normal.x<-.5)box(hit.point.x-.022,base+dy-.04,z+dz,.05,.09,.14,dy>0?'#899a67':'#708659');
      }
    }
    for(let i=0;i<145;i++){
      const x=(random()-.5)*18,z=(random()-.5)*18,h=groundHeight(x,z);
      if(h===null || x-shore(z)<1.2+1.6*(1-coastRise(z)) || nearPlant(x,z))continue;
      if(i%8===0 && Math.hypot(x,z)<7.6){
        const col= random()<.5?'#8a85a7':'#808e9e';
        box(x,h-.025,z,.28,.2,.25,col);box(x+.07,h+.14,z-.035,.19,.14,.15,col);
        counts.shrubs++;
      }else{
        const petal=['#e9c5dd','#ead29d','#c4d4e3'][i%3];
        for(const dz of [0,.16]){
          const px=x+random()*.16,pz=z+dz,base=groundHeight(px,pz);
          if(base===null)continue;
          box(px,base,pz,.035,.13,.04,'#6e8180');
          box(px,base+.13,pz,.125,.055,.07,petal);box(px,base+.13,pz,.07,.055,.125,petal);
          counts.flowers++;
        }
      }
    }
    for(let z=1;z<7;z+=.85){
      const x=shore(z)-.4-random()*.45;
      if(groundHeight(x,z)===water)box(x,water+.008,z,.035,.012,.3+random()*.24,'#badfe1');
    }
  }
  const props=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({roughness:1}),blocks.length);
  const transform=new THREE.Object3D();
  blocks.forEach(({x,y,z,w,h,d,color,angle},i)=>{
    transform.position.set(x,y,z);transform.rotation.y=angle;transform.scale.set(w,h,d);transform.updateMatrix();
    props.setMatrixAt(i,transform.matrix); props.setColorAt(i,new THREE.Color(color));
  });
  props.name='voxel-ground-details';
  props.castShadow=props.receiveShadow=true;root.add(props);
  function plantable(x,z) {
    if(!groundInside(x,z)) return false;
    if(!winter) return x-shore(z)>.08 && !rockTile(x,z,bankAt);
    return lake(x,z)>.02 && !STUMP_SITES.some(([a,b])=>Math.hypot(x-a/templateScale,z-b/templateScale)<.5)
      && !beds.some(b=>Math.abs((x-b.x)*b.dx+(z-b.z)*b.dz)<b.length/2+.25 &&
        Math.abs((z-b.z)*b.dx-(x-b.x)*b.dz)<WOOD_WIDTH/2+.25);
  }
  function plantingSurface(x,z){
    if(!groundInside(x,z))return null;
    const y=groundHeight(x,z);
    if(winter?lake(x,z)<0:x<shore(z))return {y,reason:'水面无法种植'};
    if(!plantable(x,z))return {y,reason:winter?'这里有倒木或树桩':'这里是岩岸'};
    return {y};
  }
  return {terrain:ground,plantingSurface,plantable,groundHeight,stats:counts,logSupports,snowfall,update};
}

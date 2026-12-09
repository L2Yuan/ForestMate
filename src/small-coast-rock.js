import * as THREE from 'three';
import {terrainNoise} from './terrain-noise.js';
import {buildVoxelGeometry,voxelKey} from './voxel-geometry.js';
import {GROUND_CELL as CELL,GROUND_STEP as UNIT} from './map-layout.js';

const smooth=THREE.MathUtils.smoothstep;

// The fine shoreline mesh overlaps the water and rejoins the ordinary terrain inland.
export function rockTile(x,z,bankAt){
  const distance=x-bankAt(z);
  return z<=1.21 && distance<=CELL+.001 &&
    distance>=(z>=-5.21 && z<=-2.79?-4.01:-.81);
}

// Offsets run into a neighbouring plane, the water or the crest. The upper
// and lower parts of a joint can meet at different positions along the shore.
function wallFront(z,y,edge){
  if(z< -7.8 || z>=.4)return edge;
  if(z< -6.0){
    const joint=y<.95?-6.95:-7.15;
    if(z<joint)return edge-(y<.85?.2:.1);
    return edge;
  }
  if(z< -4.6){
    const joint=y<.75?-5.25:-5.45;
    return edge+(z<joint?.2:.1);
  }
  if(z< -3.2)return edge;
  // A broad fold leaves the abutment low down and dies into the face above.
  if(z< -2.45){
    const shoulder=z< -2.84;
    if(y<(shoulder?1.48:.9))return edge-(shoulder?.3:.2);
    if(shoulder && y<1.74)return edge-.2;
    return edge-.1;
  }
  if(z<(y<1.35?-2.2:-2.4))return edge-.1;
  if(z< -1.25)return edge+(y<.75?.1:.2);
  return edge;
}

// t measures distance from shore towards the sea. Shape the outline in
// plan independently of the roof height so the edges do not form twin rails.
function archSection(t,z,crest){
  // Flared root, offset waist and a blunt diagonal end viewed from above.
  let farSide=-4.9;
  if(t>=.4)farSide=-4.6;
  if(t>=1.0)farSide=-4.35;
  if(t>=2.0)farSide=-4.5;
  let nearSide=-3.0;
  if(t>=.65)nearSide=-3.15;
  if(t>=1.55)nearSide=-3.35;
  if(t>=2.65)nearSide=-3.55;
  const tip=z< -4.22?2.85:z< -3.72?3.15:3.25;
  if(t<-.8 || t>=tip || z<farSide || z>=nearSide)return null;
  const crestBreak=z< -4.05?1.55:1.95;
  const top=crest-(t>=crestBreak?.2:0)-(t>=2.75 && z>-3.95?.1:0);
  // One open bay with a long inner shoulder and a steep seaward springing.
  // Each return spans the full depth of the hole, including the far mouth.
  let base=0;
  if(t>=.0 && t<.2)base=.55;
  else if(t>=.2 && t<.8)base=1.05;
  else if(t>=.8 && t<1.65)base=1.45;
  else if(t>=1.65 && t<1.85)base=1.15;
  else if(t>=1.85 && t<2.0)base=.55;
  return {top,base,t,nearSide,farSide,tip};
}

// The outer face steps landward down to the water. Its weight is carried
// by rock on the inside of the pier rather than an added offshore shelf.
function archStone(section,z,y){
  if(!section || y<section.base-1e-6 || y>=section.top-1e-6)return false;
  const {t,nearSide,farSide,tip}=section;
  const lowTurn=z< -4.05?.85:.62;
  const setback=y<lowTurn?.5:y<1.15?.3:y<1.55?.1:0;
  if(t>=tip-setback)return false;
  if(t>=1.85 && y<.65 && z<farSide+.1)return false;
  if(t<.36 && t>=0 && z>nearSide-.1 && y<1.45)return false;
  if(t>1.75 && t<2.65 && z<farSide+.1 && y<1.35)return false;
  return true;
}

// The exposed lip falls towards the bay and towards the water. The highest
// part runs into the pier, leaving only a short broken edge above sea level.
function innerFootLedge(t,z){
  if(t<1.65 || t>=2.45 || z< -3.95 || z>=-3.2)return 0;
  if(t<1.88 && z>-3.6)return 0;
  if(z> -3.4)return t<2.08?.3:.4;
  return t<1.95?.4:.6;
}

export function createSmallCoastRock({heightAt,bankAt,colorAt,sideColorAt,waterColorAt,water,bottom}){
  const cells=new Map(),columns=new Set(),topColors=new Map(),frontRows=new Map();
  const waterTop=Math.round(water/UNIT),floor=Math.round(bottom/UNIT);
  const dark=new THREE.Color('#767582'),pale=new THREE.Color('#b6adae');
  const turf=new THREE.Color('#a996b3');
  const rootX=bankAt(-4)-CELL/2;
  const rootHeight=heightAt(bankAt(-4),-4);
  for(let tz=-25;tz<=25;tz++)for(let tx=-25;tx<=25;tx++){
    const x=tx*CELL,z=tz*CELL;
    const h=heightAt(x,z);
    if(h===null || !rockTile(x,z,bankAt))continue;
    const bank=bankAt(z),oldEdge=bank-CELL/2,crest=heightAt(bank,z);
    const cap=colorAt(x,z),side=sideColorAt(x,z,h);
    const landCap=crest===null?cap:colorAt(bank,z);
    for(let iz=tz*4-2;iz<tz*4+2;iz++)for(let ix=tx*4-2;ix<tx*4+2;ix++){
      const wx=(ix+.5)*UNIT,wz=(iz+.5)*UNIT;
      const t=rootX-wx;
      const section=archSection(t,wz,rootHeight);
      // Low return on the opening side of the foot, fused into its base.
      const toeTop=innerFootLedge(t,wz);
      const wall=crest!==null && wx>=oldEdge-.8 && wx<oldEdge+CELL;
      const landHeight=wall && h===water?crest:h;
      const terrainTop=Math.round(landHeight/UNIT);
      const columnKey=ix+','+iz;
      columns.add(columnKey);
      if(wall && !frontRows.has(iz)){
        const levels=[];
        for(let iy=waterTop;iy<Math.ceil(crest/UNIT)+2;iy++)
          levels[iy]=wallFront(wz,(iy+.5)*UNIT,oldEdge);
        frontRows.set(iz,levels);
      }
      for(let iy=floor;iy<Math.max(terrainTop,Math.round(Math.max(section?.top??0,toeTop)/UNIT));iy++){
        const y=(iy+.5)*UNIT;
        const land=iy<terrainTop && (iy<waterTop || !wall || wx>=frontRows.get(iz)[iy]);
        const spur=archStone(section,wz,y) || (toeTop>0 && y<toeTop);
        if(!land && !spur)continue;
        let stone=side;
        if(iy>=waterTop && (wall || spur)){
          // Sample mineral tones on larger parcels than the erosion grid.
          // The same three-dimensional field wraps around the foot and both mouths.
          const sx=Math.floor(wx/.2)*.2,sz=Math.floor(wz/.2)*.2,sy=Math.floor(y/.2)*.2;
          const seam=terrainNoise(sz*2.3+sx*.66+sy*.23,sx*1.32+sy*.82,47);
          const body=terrainNoise(sx*1.22-sz*.72,sy*.78+sz*.46,31);
          const weathered=spur && t>2.18 && y<(wz>-4.2?1.25:.83);
          const tone=THREE.MathUtils.clamp(.52+.46*seam+.34*body-(weathered?.19:0),0,1);
          stone=dark.clone().lerp(pale,tone);
        }
        cells.set(voxelKey(ix,iy,iz),{x:ix,y:iy,z:iz,color:stone});
        if(land && iy+1===terrainTop)topColors.set(columnKey,[iy+1,wall && h===water?landCap:cap]);
        if(section && spur && iy+1===Math.round(section.top/UNIT)){
          const cover=.67*(1-smooth(section.t,0,1.7))+.12;
          topColors.set(columnKey,[iy+1,stone.clone().lerp(turf,cover)]);
        }
      }
    }
  }
  // Outside the patch, the regular terrain already supplies the other side
  // of the joint. An absent voxel inside the patch is genuinely empty.
  function occupiedOutside(ix,iy,iz){
    if(iy<floor || columns.has(ix+','+iz))return false;
    const x=Math.round((ix+.5)/4)*CELL,z=Math.round((iz+.5)/4)*CELL;
    const h=heightAt(x,z);
    return h!==null && iy<Math.round(h/UNIT);
  }
  const geometry=buildVoxelGeometry(cells,UNIT,{occupiedOutside});
  const {position,normal,color}=geometry.attributes;
  for(let i=0;i<position.count;i+=4){
    if(normal.getY(i)!==1)continue;
    const ix=Math.floor((position.getX(i)+position.getX(i+2))/(2*UNIT));
    const iz=Math.floor((position.getZ(i)+position.getZ(i+2))/(2*UNIT));
    const top=topColors.get(ix+','+iz),level=Math.round(position.getY(i)/UNIT);
    // The roof and the water beneath it can both have an exposed upper face.
    // Sample water on the same terrain grid as the surrounding sea.
    let tint=top?.[0]===level?top[1]:null;
    if(level===waterTop){
      const x=Math.round((ix+.5)*UNIT/CELL)*CELL,z=Math.round((iz+.5)*UNIT/CELL)*CELL;
      tint=waterColorAt(x,z);
    }
    if(tint)for(let j=i;j<i+4;j++)color.setXYZ(j,tint.r,tint.g,tint.b);
  }
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
  mesh.name='coastal-rock-arch';mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

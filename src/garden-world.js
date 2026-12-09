import * as THREE from 'three';
import {GROUND_CELL,GROUND_STEP,TREE_CLEAR_RADIUS} from './map-layout.js';

// Independent cover-inspired models. The original ten specimens are not modified.
export function createGardenWorld({populate=false}={}) {
  const root=new THREE.Group(), solids=[], glints=[], falls=[], treeBounds=[], waterfallLinks=[];
  let seed=861023;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const pick=a=>a[Math.floor(random()*a.length)];
  const stone=['#dddcd0','#e9e7dc','#f3eee2','#d5d9ce','#e2e3d7'];
  const grass=['#b5c28b','#c4cc99','#a7b989','#cad1a4'];
  const foliage=[['#839a82','#99b098','#aec2a3','#c3d0b4'],['#416c60','#527e6c','#6a9581','#88ac93'],['#8974ad','#a18ac4','#b8a2d8','#ccbae7']];
  const box=(x,y,z,w,h,d,c)=>solids.push({x,y,z,w,h,d,c});
  const flowerBeds=[[3.8,-3.8],[-3.4,6.4],[5.7,3.8]];
  const overlapsBed=(x,z,w,d)=>flowerBeds.some(([bx,bz])=>Math.abs(x-bx)<.85+w/2+.2&&Math.abs(z-bz)<.55+d/2+.2);
  const detailBox=(x,y,z,w,h,d,c)=>{if(!overlapsBed(x,z,w,d))box(x,y,z,w,h,d,c);};
  const center=z=>Math.sin(z*.55)*.7-.35;
  const inside=(x,z)=>Math.abs(x)<=9.600001&&Math.abs(z)<=9.600001&&Math.hypot(x,z)<9.72+.07*Math.sin(x*.8+z*.6);
  const pathAt=(x,z)=>(Math.abs(x-2.55)<.6&&z>-4.4&&z<5.8)||(Math.abs(z-5.12)<.45&&x>-1.9&&x<3.1)||(Math.abs(z-2.6)<.4&&x>2.5&&x<6.7);
  const flights=[{edge:-.32,upper:2.05,lower:.85,count:8},{edge:-2.88,upper:2.85,lower:2.05,count:6}];
  const stairAt=(x,z)=>Math.abs(x-2.56)<.96?flights.find(f=>z>=f.edge&&z<f.edge+f.count*.24+.48):undefined;
  const height=(x,z)=>{
    const stair=stairAt(x,z);if(stair)return stair.lower-.08;
    // Keep the stream drops, but turn the outer banks into staggered slopes.
    const soften=THREE.MathUtils.smoothstep(Math.abs(x-center(z)),1.4,3.3);
    const ramp=(edge,drop)=>drop*(1-THREE.MathUtils.smoothstep(z,edge-.3*soften,edge+.1+1.2*soften));
    const base=.85+ramp(-2.7,.8)+ramp(-.15,1.2);
    const lawn=Math.abs(x)>4?Math.exp(-((x+6.5)**2+(z+4)**2)/5)*.48+Math.exp(-((x-6)**2+(z-5)**2)/6)*.32:0;
    return .85+Math.round((base-.85+lawn)/GROUND_STEP)*GROUND_STEP;
  };
  const wet=(x,z)=>Math.abs(x-center(z))<1.05;
  const patches=[];
  const cell=GROUND_CELL;
  for(let iz=-24;iz<=24;iz++)for(let ix=-24;ix<=24;ix++){
    const x=ix*cell,z=iz*cell;if(!inside(x,z))continue;
    const h=height(x,z),isWater=wet(x,z);
    const top=isWater?(z< -2.7?2.47:z<-.15?1.65:.44):h;
    // A few large masonry blocks build the landform; small chips break its silhouette.
    for(let y=-.45;y<top-.08;y+=.48){
      const bh=Math.min(.48,top-.08-y);
      box(x,y+bh/2,z,cell-.015,bh-.012,cell-.015,pick(stone));
    }
    if(isWater){patches.push({x,z,y:top,w:cell,d:cell});continue;}
    box(x,h-.045,z,cell,.11,cell,pick(pathAt(x,z)?stone:grass));
    if(!pathAt(x,z)&&random()<.047)detailBox(x+(random()-.5)*.4,h+.05,z+(random()-.5)*.4,.18,.12,.2,pick(stone));
    // Tufts and little daisies, concentrated on the banks with a clear path on the right.
    const path=pathAt(x,z);
    if(!path && random()<.4)for(let t=0;t<(Math.hypot(x,z)>6.5?1:3);t++){
      const px=x+(random()-.5)*cell,pz=z+(random()-.5)*cell;
      const blade=.08+random()*.2;
      detailBox(px,h+blade/2,pz,.035,blade,.04,pick(['#79985e','#91a86b','#afbd7a']));
      if(random()<.23){
        const fy=h+blade;
        detailBox(px,fy,pz,.065,.055,.065,'#d2ab4e');
        for(const [dx,dz] of [[.06,0],[-.06,0],[0,.06],[0,-.06]])detailBox(px+dx,fy-.008,pz+dz,.07,.035,.07,pick(['#fffdf0','#f5efd9','#d7c1e7']));
      }
    }
    if(Math.abs(x-center(z))<1.9&&random()<.3){
      detailBox(x,h-.25,z,.32,.24,.31,pick(stone));
      for(let t=0;t<3;t++){
        const color=pick(grass);
        // Keep the bare outer lip free of the three descending square motifs.
        if(inside(x,z+cell))detailBox(x-.15+t*.1,h-.12-t*.12,z+cell/2,.11,.14,.12,color);
      }
    }
  }
  // The new outer land is a quiet park: short paths, planting beds and seating.
  // Set the west bed back from both the bridge landing and the stream bank.
  for(const [x,z] of flowerBeds){
    const y=height(x,z);
    box(x,y+.1,z,1.7,.2,1.1,pick(stone));
    box(x,y+.23,z,1.4,.1,.8,'#6f8271');
    for(let i=0;i<6;i++){
      const fx=x+(i%3-1)*.42,fz=z+(i<3?-.2:.2);
      box(fx,y+.38,fz,.3,.22,.3,pick(foliage[0]));
      box(fx,y+.53,fz,.16,.1,.16,pick(['#d8c3e3','#f2e4ba','#fff9e4']));
    }
  }
  for(const [x,z] of [[-6,4.4],[6.6,2.6]]){
    const y=height(x,z);
    for(const dx of [-.48,.48])box(x+dx,y+.25,z,.12,.5,.48,'#7a7e72');
    box(x,y+.53,z,1.25,.13,.55,'#a99577');
    box(x,y+.85,z-.25,1.25,.35,.1,'#aa987b');
  }
  const bridgeZ=5.12,bridgeX=center(bridgeZ);
  for(let i=-5;i<=5;i++)box(bridgeX+i*.25,1.05,bridgeZ,.245,.18,.85,'#d8d0b8');
  for(const side of [-1,1]){
    for(const dx of [-1.2,0,1.2])box(bridgeX+dx,1.34,bridgeZ+side*.4,.09,.6,.09,'#b7ac91');
    box(bridgeX,1.61,bridgeZ+side*.4,2.6,.08,.08,'#c7bca2');
  }
  // Long flights cross each terrace edge, with their tops supported by the bank.

  const stairSupports=[];
  for(const {edge,upper,lower,count} of flights){
    for(let i=0;i<count;i++){
      const z=edge+(i+.5)*.24,top=upper-i*(upper-lower)/count,bottom=-.45;
      stairSupports.push({index:solids.length,top,bottom});
      box(2.56,(top+bottom)/2,z,1.92,top-bottom,.24,pick(stone));
    }
    // A grounded landing reaches the path beyond the last riser.
    const z=edge+count*.24+.24;
    stairSupports.push({index:solids.length,top:lower,bottom:-.45});
    box(2.56,(lower-.45)/2,z,1.92,lower+.45,.48,pick(stone));
  }
  const trees=populate?[[-4.5,3.2,2.8,0],[-4.4,.4,3.7,1],[-2.9,-1.9,4.1,2],[-4.1,-3.2,4.8,1],[-1.4,-4.4,5.6,2],[1.7,-4.2,4.5,2],[4.3,-2.6,3.8,1],[5.1,.4,3,0],[4.1,3.1,3.4,1],[-2.8,4.5,1.8,0],[1.6,4.7,1.6,2],[4.7,-.8,1.5,2]]:[];
  for(const [x,z,h,type] of trees){
    const treeStart=solids.length;
    const y=height(x,z),pal=foliage[type],trunk=.14+h*.028;
    box(x,y+h*.48,z,trunk,h*.96,trunk,'#796454');
    box(x+trunk*.35,y+h*.43,z+trunk*.13,trunk*.22,h*.86,trunk*.7,'#9c8370');
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2+.3;
      box(x+Math.cos(a)*.16,y+.06,z+Math.sin(a)*.16,.13,.13,.13,'#8b7660');
    }
    const layers=7,phase=random()*6;
    for(let level=0;level<layers;level++){
      const t=level/(layers-1),ly=y+h*(.3+t*.63)+(random()-.5)*.12,radius=h*(.235*(1-t)+.025);
      const arms=level>4?4:6;
      for(let a=0;a<arms;a++){
        const angle=a*Math.PI*2/arms+phase+level*.72+(random()-.5)*.18,len=radius*(.66+random()*.42);
        for(let s=1;s<=4;s++){
          const f=s/4,px=x+Math.cos(angle)*len*f,pz=z+Math.sin(angle)*len*f;
          const py=ly+.08*f;
          if(s<4)box(px,py-.05,pz,.1,.09,.1,'#89735c');
          const size=(.21+h*.035)*(1-t*.35)*(s===4?.7:1);
          box(px,py+.08,pz,size*1.6,size*.65,size*1.45,pal[Math.min(3,Math.floor(random()*3))]);
          box(px-size*.1,py+size*.5,pz,size*.8,size*.6,size*.8,pal[2]);
          if(s===2||s===3){
            const side=angle+Math.PI/2;
            for(const sign of [-1,1])box(px+Math.cos(side)*size*.65*sign,py+.03,pz+Math.sin(side)*size*.65*sign,size*.75,size*.55,size*.8,pal[1+Math.floor(random()*3)]);
          }
        }
      }
    }
    box(x,y+h*.96,z,.18,.4,.18,pal[2]);
    let radius=0;for(const b of solids.slice(treeStart))for(const dx of [-b.w/2,b.w/2])for(const dz of [-b.d/2,b.d/2])radius=Math.max(radius,Math.hypot(b.x+dx-x,b.z+dz-z));
    if(Math.hypot(x,z)+radius>TREE_CLEAR_RADIUS)throw new Error('Park tree enters perimeter mist');
    treeBounds.push({x,z,radius});
  }
  // Low ferns, stepping stones and loose river rocks.
  for(let i=0;i<36;i++){
    const z=random()*10-5,x=random()*12-6;
    if(!inside(x,z)||wet(x,z)||pathAt(x,z))continue;
    const y=height(x,z);
    for(let j=0;j<5;j++){
      const a=j*Math.PI*2/5;
      for(let k=1;k<=3;k++)detailBox(x+Math.cos(a)*k*.07,y+.22-k*.045,z+Math.sin(a)*k*.07,.08,.1,.09,pick(foliage[0]));
    }
  }
  for(const [x,z] of [[-.7,4.3],[.5,3.8],[-.25,3.2]])box(x,.53,z,.48,.2,.42,pick(stone));
  // Uneven outcrops soften the terrace edges; each rock has a broad mass and small chips.
  const outcropSupports=[];
  for(const [originX,originZ,size] of [[-1.6,1.8,.6],[1.2,2.7,.5],[-1.9,-.5,.7],[1.05,-1.4,.55],[-3.1,2.4,.7],[4.8,-2.1,.65],[5.6,.5,.6],[-4.8,-1.2,.55]]){
    // Sample the rendered ground grid, including the side chip, rather than the
    // continuous height function at one point beside a river or stair cutout.
    let placement;
    for(let ix=-6;ix<=6;ix++)for(let iz=-6;iz<=6;iz++){
      const x=originX+ix*.16,z=originZ+iz*.16,samples=[];
      if(overlapsBed(x+size*.0375,z,size*1.075,size*.85))continue;
      for(let u=0;u<=6;u++)for(let v=0;v<=6;v++){
        const px=x+size*(-.5+u*1.075/6),pz=z+size*(-.425+v*.85/6);
        const gx=Math.round(px/cell)*cell,gz=Math.round(pz/cell)*cell;
        samples.push({x:px,z:pz,h:!inside(gx,gz)||wet(gx,gz)||stairAt(gx,gz)||stairAt(px,pz)?null:height(gx,gz)+.01});
      }
      if(samples.some(p=>p.h===null))continue;
      const low=Math.min(...samples.map(p=>p.h)),high=Math.max(...samples.map(p=>p.h));
      if(high-low>.161)continue;
      const score=Math.hypot(ix*.16,iz*.16)+(high-low)*3;
      if(!placement||score<placement.score)placement={x,z,low,high,score,samples};
    }
    if(!placement)throw new Error('No supported bank for garden outcrop');
    const {x,z,low,high,samples}=placement,y=high,bottom=low-.08;
    outcropSupports.push({index:solids.length,bottom,samples});
    box(x,(bottom+y+.35)/2,z,size,y+.35-bottom,size*.85,pick(stone));
    box(x-.07,y+.4,z-.04,size*.65,.14,size*.6,pick(stone));
    box(x+size*.4,(bottom+y+.215)/2,z+.1,size*.35,y+.215-bottom,size*.45,pick(stone));
    box(x-.12,y+.48,z-.09,size*.42,.04,size*.38,pick(grass));
  }
  const geo=new THREE.BoxGeometry(1,1,1),mat=new THREE.MeshStandardMaterial({roughness:1});
  const mesh=new THREE.InstancedMesh(geo,mat,solids.length),dummy=new THREE.Object3D(),color=new THREE.Color();
  solids.forEach((b,i)=>{dummy.position.set(b.x,b.y,b.z);dummy.scale.set(b.w,b.h,b.d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,color.set(b.c));});
  mesh.name='park-terrain-and-details';mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
  const waterMat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.24,metalness:.12});
  const water=new THREE.InstancedMesh(geo,waterMat,patches.length);
  patches.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.scale.set(p.w,.045,p.d);dummy.updateMatrix();water.setMatrixAt(i,dummy.matrix);water.setColorAt(i,color.set(pick(['#83c5d0','#8ccbd3','#9dd4da','#70b7c4'])));});
  water.name='park-stream';water.receiveShadow=true;root.add(water);
  const foamMat=new THREE.MeshBasicMaterial({color:'#e5f5ee',transparent:true,opacity:.67,depthWrite:false});
  for(let i=0;i<85;i++){
    const p=pick(patches),m=new THREE.Mesh(geo,foamMat);
    m.position.set(p.x+(random()-.5)*.45,p.y+.031,p.z+(random()-.5)*.5);m.scale.set(.06+random()*.24,.006,.015+random()*.025);
    glints.push({mesh:m,z:m.position.z,phase:random()*6});root.add(m);
  }
  const fallMat=new THREE.MeshStandardMaterial({color:'#b3dfeb',transparent:true,opacity:.8,roughness:.3,depthWrite:false});
  // Derive every drop from adjacent water cells. No independent z offsets:
  // upstream edge, curtain and downstream water share their exact coordinates.
  const patchAt=new Map(patches.map(p=>[`${Math.round(p.x/cell)},${Math.round(p.z/cell)}`,p]));
  for(const upper of patches){
    const lower=patchAt.get(`${Math.round(upper.x/cell)},${Math.round(upper.z/cell)+1}`);
    if(!lower||upper.y-lower.y<.1)continue;
    const z=upper.z+cell/2,top=upper.y+.0225,bottom=lower.y-.0225;
    const curtain=new THREE.Mesh(geo,fallMat);curtain.name='connected-waterfall';
    curtain.position.set(upper.x,(top+bottom)/2,z+.025);curtain.scale.set(cell,top-bottom,.07);root.add(curtain);
    waterfallLinks.push({upper:{...upper},lower:{...lower},curtain});
    for(let i=0;i<4;i++){
      const fx=upper.x+(i-1.5)*cell/4;
      const streak=new THREE.Mesh(geo,foamMat);streak.scale.set(.025,.13,.015);streak.position.set(fx,top-.08,z+.068);root.add(streak);
      falls.push({mesh:streak,top:top-.08,bottom:bottom+.08,phase:random()});
      const splash=new THREE.Mesh(geo,foamMat);splash.position.set(fx,lower.y+.04,z+.12+random()*.18);splash.scale.set(.13,.035,.18);root.add(splash);
    }
  }
  function plantable(x,z) {
    return inside(x,z) && !wet(x,z) && !pathAt(x,z) && !stairAt(x,z) && !overlapsBed(x,z,.4,.4)
      && ![[-6,4.4],[6.6,2.6],[bridgeX,bridgeZ]].some(([a,b])=>Math.abs(a-x)<1.45 && Math.abs(b-z)<.65)
      && !outcropSupports.some(o=>Math.hypot(solids[o.index].x-x,solids[o.index].z-z)<.7);
  }
  function plantingSurface(x,z){
    if(!inside(x,z))return null;
    if(Math.abs(x-bridgeX)<1.38 && Math.abs(z-bridgeZ)<.44)return {y:1.14,reason:'这里是桥面'};
    if(wet(x,z))return {y:z< -2.7?2.47:z<-.15?1.65:.44,reason:'水面无法种植'};
    const flight=stairAt(x,z);
    if(flight){
      const i=Math.min(flight.count,Math.floor((z-flight.edge)/.24));
      return {y:flight.upper-i*(flight.upper-flight.lower)/flight.count,reason:'这里是石阶'};
    }
    const y=height(x,z);
    if(pathAt(x,z))return {y,reason:'这里是石径'};
    return {y,reason:plantable(x,z)?null:'这里有花坛、座椅或石块'};
  }
  return {root,plantingSurface,plantable,outcropSupports,stairSupports,groundHeight:height,treeBounds,waterfallLinks,pathAt,terrain:mesh,stats:{blocks:solids.length,trees:trees.length,flowerBeds:flowerBeds.length},update(time){glints.forEach(({mesh,z,phase})=>{mesh.position.z=z+Math.sin(time*.8+phase)*.07;mesh.scale.x=.12+Math.sin(time+phase)*.07;});falls.forEach(({mesh,top,bottom,phase})=>{mesh.position.y=top-((time*.65+phase)%1)*(top-bottom);});},dispose(){const geometries=new Set(),materials=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material);});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());}};
}

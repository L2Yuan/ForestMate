import * as THREE from 'three';
import {createMeadowPlant} from './meadow-plants.js';
import {createDeadTree,createSeedling,createSpeciesSample} from './species-samples.js';
import {GROUND_CELL as CELL,GROUND_STEP,MIST_INNER_RADIUS} from './map-layout.js';

const stages={'最小灌木丛':'sprig','灌木丛':'shrub','小树':'small','中树':'medium','大树':'large','枯树':'dead'};
const models=new Map();
function model(map,label){
  const stage=stages[label], key=map+'-'+stage;
  if(!models.has(key)){
    const shared=stage==='shrub'||stage==='sprig';
    const root=stage==='dead'?createDeadTree():shared||map==='meadow'?createMeadowPlant(shared?'shrub':stage):createSpeciesSample(map,stage);
    if(stage==='sprig')root.scale.multiplyScalar(.65);
    const box=new THREE.Box3().setFromObject(root);
    const radius=Math.max(...[box.min.x,box.min.z,box.max.x,box.max.z].map(Math.abs));
    root.userData.shrub = shared;
    models.set(key,{root,radius});
  }
  return models.get(key);
}
export function createPlantLayer(world,map){
  const group=new THREE.Group(), planted=new Map(), grid=[];
  const baseScales=new WeakMap(), growthFrames=new WeakMap();
  world.root.add(group);
  for(let i=-25;i<=25;i++)for(let j=-25;j<=25;j++){
    const x=i*CELL,z=j*CELL;
    const surface=world.plantingSurface?world.plantingSurface(x,z):
      {y:world.groundHeight(x,z),reason:world.plantable(x,z)?null:'此处无法种植'};
    if(surface?.y!=null)grid.push({x,z,i,j,...surface});
  }
  let occupied=[],ghost=null,markers=null,choices=[],picker,cursor;
  const gridAt=new Map(grid.map(p=>[p.i+','+p.j,p]));
  function reason(p,tree){
    if(p.reason)return p.reason;
    if(Math.hypot(p.x,p.z)>=MIST_INNER_RADIUS)return '这里靠近边界云雾';
    return occupied.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<.75*(tree.radius+q.radius))?'离旁边的树太近':'';
  }
  function allowed(site,label,species=map){
    if(!site)return false;
    const p=gridAt.get(Math.round(site.x/CELL)+','+Math.round(site.z/CELL));
    return !!p && Math.abs(p.x-site.x)<.0001 && Math.abs(p.z-site.z)<.0001 && !reason(p,model(species,label));
  }
  function candidates(label,species=map){
    const tree=model(species,label);
    return grid.filter(p=>!reason(p,tree));
  }
  function recommend(label,species=map){
    const pool=candidates(label,species);
    if(!occupied.length)pool.sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z));
    const p=pool[Math.floor(Math.random()*(occupied.length?pool.length:Math.min(12,pool.length)))];
    return p && {x:p.x,z:p.z,turn:Math.floor(Math.random()*4)};
  }
  function place(object,site){
    const ground=world.groundHeight(site.x,site.z);
    let y=ground;
    if(object.userData.shrub){
      // Seat the broad base in a downhill step, keeping flat-ground shrubs at full height.
      const i=Math.round(site.x/CELL),j=Math.round(site.z/CELL);
      for(const [di,dj] of [[-1,0],[1,0],[0,-1],[0,1]]){
        const edge=gridAt.get((i+di)+','+(j+dj));
        if(edge && !edge.reason)y=Math.min(y,Math.max(ground-GROUND_STEP,edge.y));
      }
    }
    object.position.set(site.x,y,site.z);
    object.rotation.y=(site.turn||0)*Math.PI/2;
  }
  let seedling;
  function showSeedling(site){
    if(!site){
      if(seedling)seedling.visible=false;
      return;
    }
    if(!seedling){seedling=createSeedling();group.add(seedling);}
    place(seedling,site);
    seedling.visible=true;
  }
  function records(list,hideWithered=false){
    occupied=[];
    const keep=new Set();
    for(const r of list){
      if(r.map!==map)continue;
      const species=r.species||map;
      let site=r.site;
      if(!site){ // Give browser records created before planting a reproducible position.
        const pool=candidates(r.plant,species);
        const hash=Array.from(r.id).reduce((h,c)=>(Math.imul(31,h)+c.charCodeAt(0))>>>0,0);
        site=pool[hash%pool.length];if(!site)continue;
      }
      const seed=r.plant==='幼苗';
      const template=model(species,seed?r.reservedPlant:r.plant);
      occupied.push({...site,radius:template.radius});
      let object=planted.get(r.id);
      if(object && object.userData.stage!==r.plant){group.remove(object);planted.delete(r.id);object=null;}
      if(!object){object=seed?createSeedling():template.root.clone();baseScales.set(object,object.scale.clone());object.userData.stage=r.plant;object.traverse(o=>o.userData.recordId=r.id);planted.set(r.id,object);group.add(object);}
      object.visible=!(hideWithered && r.endType==='abandon');place(object,site);keep.add(r.id);
    }
    for(const [id,o] of planted)if(!keep.has(id)){group.remove(o);planted.delete(id);}
  }
  let previewTemplate=null;
  function preview(label,site,species=map){
    if(site && ghost && previewTemplate===model(species,label)){
      place(ghost,site);ghost.visible=true;return;
    }
    if(label && !site && ghost){ghost.visible=false;return;}
    if(ghost){group.remove(ghost);ghost.traverse(o=>o.material?.dispose());ghost=null;}
    if(!site)return;
    previewTemplate=model(species,label);
    ghost=previewTemplate.root.clone();
    ghost.traverse(o=>{if(o.material){o.material=o.material.clone();o.material.transparent=true;o.material.opacity=.48;o.material.depthWrite=false;o.castShadow=false;}});
    place(ghost,site);group.add(ghost);
  }
  function highlight(label,species=map){
    if(markers){
      group.remove(markers);
      markers.traverse(o=>{o.geometry?.dispose();o.material?.dispose();if(o.isInstancedMesh)o.dispose();});
      markers=null;choices=[];
    }
    if(!label)return;
    const tree=model(species,label);
    choices=grid.map(p=>({...p,blocked:reason(p,tree)}));
    const valid=new Set(choices.filter(p=>!p.blocked).map(p=>p.i+','+p.j));
    markers=new THREE.Group();group.add(markers);
    const green=[],red=[],edges=[],hatches=[];
    const half=CELL/2;
    for(const p of choices){
      if(['水面无法种植','这里是石径','这里是桥面','这里是石阶'].includes(p.reason)||p.blocked==='这里靠近边界云雾')continue;
      const {x,z}=p,y=p.y+.025;
      const verts=[[x-half,y,z-half],[x-half,y,z+half],[x+half,y,z+half],[x+half,y,z-half]];
      const fill=p.blocked?red:green;
      for(const i of [0,1,2,2,3,0])fill.push(...verts[i]);
      if(p.blocked){
        hatches.push(...verts[1],...verts[3]);continue;
      }
      [[-1,0],[0,1],[1,0],[0,-1]].forEach(([dx,dz],i)=>{
        if(!valid.has((p.i+dx)+','+(p.j+dz)))edges.push(...verts[i],...verts[(i+1)%4]);
      });
    }
    function overlay(points,color,opacity,lines=false,parent=markers){
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
      const params={color,transparent:true,opacity,depthWrite:false};
      const mesh=lines?new THREE.LineSegments(g,new THREE.LineBasicMaterial(params)):
        new THREE.Mesh(g,new THREE.MeshBasicMaterial(params));
      mesh.renderOrder=lines?3:2;parent.add(mesh);return mesh;
    }
    overlay(green,'#389c7c',.29);overlay(red,'#c37468',.32);
    overlay(edges,'#216a58',.86,true);overlay(hatches,'#935045',.83,true);
    picker=new THREE.InstancedMesh(new THREE.BoxGeometry(CELL,.008,CELL),new THREE.MeshBasicMaterial({visible:false}),choices.length);
    const matrix=new THREE.Matrix4();
    choices.forEach((p,i)=>picker.setMatrixAt(i,matrix.makeTranslation(p.x,p.y+.035,p.z)));
    markers.add(picker);
    cursor=new THREE.Group();markers.add(cursor);
    const corners=[],h=.20,k=.09;
    for(const dx of [-1,1])for(const dz of [-1,1])corners.push(dx*(h-k),0,dz*h,dx*h,0,dz*h,dx*h,0,dz*h,dx*h,0,dz*(h-k));
    overlay(corners,'#fffbee',1,true,cursor);
    const dot=new THREE.Mesh(new THREE.RingGeometry(.04,.071,12),new THREE.MeshBasicMaterial({color:'#254f41',depthTest:false}));
    dot.rotation.x=-Math.PI/2;dot.renderOrder=6;cursor.add(dot);
    const bad=new THREE.Mesh(new THREE.PlaneGeometry(CELL,CELL),new THREE.MeshBasicMaterial({color:'#c86b60',transparent:true,opacity:.60,depthWrite:false}));
    bad.rotation.x=-Math.PI/2;cursor.add(bad);
    const stripes=overlay([-h,.003,h,h,.003,-h,0,.003,h,h,.003,0,-h,.003,0,0,.003,-h],'#803c35',1,true,cursor);
    bad.userData.stripes=stripes;
    cursor.userData={dot,bad};cursor.visible=false;
    markers.updateMatrixWorld(true);return valid.size;
  }
  function clearHover(){if(cursor)cursor.visible=false;}
  function pick(ray){
    if(markers){
      const hit=ray.intersectObject(picker,false)[0];
      if(!hit){clearHover();return {};}
      const p=choices[hit.instanceId];
      cursor.position.set(p.x,p.y+.057,p.z);cursor.visible=true;
      cursor.userData.dot.visible=!p.blocked;
      cursor.userData.bad.visible=cursor.userData.bad.userData.stripes.visible=!!p.blocked;
      return p.blocked?{reason:p.blocked}:{site:{x:p.x,z:p.z,turn:0}};
    }
    const hit=ray.intersectObjects([...planted.values()].filter(o=>o.visible),true)[0];
    return {recordId:hit?.object.userData.recordId};
  }
  function grow(id){
    const tree=planted.get(id);
    if(!tree)return;
    const size=baseScales.get(tree),start=performance.now();
    if(growthFrames.has(tree)){
      cancelAnimationFrame(growthFrames.get(tree));
      growthFrames.delete(tree);
    }
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){tree.scale.copy(size);return;}
    function frame(now){
      if(planted.get(id)!==tree){growthFrames.delete(tree);return;}
      const t=Math.min(1,Math.max(0,(now-start)/850));
      if(t===1){tree.scale.copy(size);growthFrames.delete(tree);return;}
      const rise=1-Math.pow(1-t,3)*Math.cos(t*Math.PI*1.55);
      tree.scale.copy(size).multiplyScalar(.12+.88*rise);
      growthFrames.set(tree,requestAnimationFrame(frame));
    }
    frame(start);
  }
  return {grow,candidates,specimen:(label,species=map)=>model(species,label).root,clearHover,records,showSeedling,allowed,recommend,preview,highlight,pick};
}

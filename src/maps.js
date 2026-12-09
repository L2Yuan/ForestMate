import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createMapWorld,MAPS} from './map-worlds.js';
import {MAP_RADIUS} from './map-layout.js';
import {createPlantLayer} from './planting.js';
export let landscape;

const host=document.querySelector('#map-canvas'),status=document.querySelector('#map-status'),error=document.querySelector('#map-error');
try{
  const events=new AbortController(),on={signal:events.signal};
  const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;host.appendChild(renderer.domElement);
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-12,12,10,-10,.1,200);
  const ambient=new THREE.HemisphereLight('#fff9f3','#b1aabd',2.1);scene.add(ambient);
  const sun=new THREE.DirectionalLight('#fff4e5',2.5);sun.position.set(-8,19,12);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-16,right:16,top:17,bottom:-17,near:1,far:55});sun.shadow.bias=-.00015;sun.shadow.normalBias=.025;scene.add(sun);
  const fill=new THREE.DirectionalLight('#dce4ff',.45);fill.position.set(9,9,-8);scene.add(fill);
  const controls=new OrbitControls(camera,renderer.domElement);Object.assign(controls,{enableDamping:true,dampingFactor:.075,minZoom:.65,maxZoom:3.0,minPolarAngle:.28,maxPolarAngle:1.34,maxTargetRadius:6});
  const clouds=true,motion=true;
  let current,elapsed=0,weatherTime=0,frame,previous=performance.now();
  const cache=new Map();
  Object.assign(controls,{minPolarAngle:0.30,maxPolarAngle:1.20,screenSpacePanning:false});
  const layers=new Map();
  let hoverSite=null, pointer=null, hoverDirty=false, previousTap=null;
  const canvas=renderer.domElement;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let cameraMove=null;
  function moveView(target,zoom){
    cameraMove={from:controls.target.clone(),target,fromZoom:camera.zoom,zoom,start:performance.now()};
    if(reducedMotion.matches)advanceView(cameraMove.start+450);
  }
  const nextTarget=new THREE.Vector3();
  function advanceView(now){
    if(!cameraMove)return;
    const {from,target,fromZoom,zoom,start}=cameraMove;
    const fraction=THREE.MathUtils.clamp((now-start)/450,0,1);
    const eased=fraction*fraction*(3-2*fraction);
    camera.zoom=THREE.MathUtils.lerp(fromZoom,zoom,eased);
    camera.updateProjectionMatrix();
    updatePanLimits();
    nextTarget.lerpVectors(from,target,eased);
    nextTarget.sub(controls.cursor).clampLength(0,controls.maxTargetRadius).add(controls.cursor);
    camera.position.sub(controls.target).add(nextTarget);
    controls.target.copy(nextTarget);
    if(fraction===1)cameraMove=null;
  }
  controls.addEventListener('start',()=>{cameraMove=null;});
  const thumbs=new Map();
  function thumbnail(label,canvas,species=current){
    const key=species+'-'+label+'-'+canvas.width;
    if(canvas.dataset.specimen===key)return;
    if(!thumbs.has(key)){
      const tree=layers.get(current).specimen(label,species).clone(),previewScene=new THREE.Scene();
      const keyLight=sun.clone();keyLight.castShadow=false;previewScene.add(tree,ambient.clone(),keyLight);
      const box=new THREE.Box3().setFromObject(tree),center=box.getCenter(new THREE.Vector3());
      const r=box.getSize(new THREE.Vector3()).length()*.50;
      const eye=new THREE.OrthographicCamera(-r,r,r,-r,.01,60);
      eye.position.copy(center).add(new THREE.Vector3(4,3,5));eye.lookAt(center);
      const size=canvas.width,target=new THREE.WebGLRenderTarget(size,size,{colorSpace:THREE.SRGBColorSpace});
      const previous=renderer.getRenderTarget(),pixels=new Uint8Array(size*size*4);
      const clear=renderer.getClearColor(new THREE.Color()),alpha=renderer.getClearAlpha();
      try{
        renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.render(previewScene,eye);
        renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
      }finally{renderer.setRenderTarget(previous);renderer.setClearColor(clear,alpha);target.dispose();}
      const image=new ImageData(size,size),stride=size*4;
      for(let y=0;y<size;y++)image.data.set(pixels.subarray(y*stride,(y+1)*stride),(size-y-1)*stride);
      thumbs.set(key,image);
    }
    canvas.getContext('2d').putImageData(thumbs.get(key),0,0);canvas.dataset.specimen=key;
  }
const treeTag=document.createElement('aside');
  treeTag.className='tree-focus-tag';treeTag.hidden=true;host.after(treeTag);
  let taggedPoint=null;
  function labelTree(record){
    taggedPoint=null;treeTag.hidden=true;
    if(!record?.site)return;
    const {x,z}=record.site,world=cache.get(current);
    taggedPoint=new THREE.Vector3(x,world.groundHeight(x,z)+1.3,z);
treeTag.replaceChildren();const add=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;treeTag.append(n);return n};
const close=add('button','×');close.ariaLabel='关闭记录';close.onclick=()=>labelTree(null);
const heading=add('strong',record.displayPlant||'植物');
if(record.displayOwner){
  const owner=document.createElement('button');
  owner.className='tree-owner';owner.title=record.displayOwner;owner.textContent=record.displayOwner;
  owner.onclick=()=>owner.classList.toggle('full-name');heading.append(owner);
}
add('b',record.title||'试种记录');
const status=({complete:'正常结束',early:'提前完成',abandon:'中途放弃'})[record.endType]||(record.startedAt?'专注中':'历史试种');
add('span',[record.type,record.minutes==null?'':record.minutes+' 分钟',status].filter(Boolean).join(' · '));
if(record.displayTime)add('span',record.displayTime);
    landscape.lookAt(record.site,record.plant,record.species);
  }
  const tagProjection=new THREE.Vector3();
  function positionTag(){
    if(!taggedPoint)return;
    const p=tagProjection.copy(taggedPoint).project(camera);
    treeTag.hidden=Math.abs(p.x)>1||Math.abs(p.y)>1||Math.abs(p.z)>1;
treeTag.style.left=Math.max(12,Math.min(innerWidth-treeTag.offsetWidth-12,(p.x+1)*innerWidth/2+((p.x+1)*innerWidth/2+treeTag.offsetWidth+32>innerWidth?-treeTag.offsetWidth-28:28)))+'px';treeTag.style.top=Math.max(78,Math.min(innerHeight-treeTag.offsetHeight-90,(1-p.y)*innerHeight/2-treeTag.offsetHeight/2))+'px';
  }
  landscape={thumbnail,labelTree,trackSite(callback){
    hoverSite=callback;pointer=null;previousTap=null;hoverDirty=true;
    if(callback && !controls.enablePan){
      moveView(controls.target.clone(),controls.minZoom*1.12);
    }
  },get map(){return current;},get layer(){return layers.get(current);},select:selectMap,lookAt(site,plant,species){
    if(!site)return;
    const world=cache.get(current);
    const target=new THREE.Vector3(site.x,world.groundHeight(site.x,site.z),site.z);
    if(plant==="幼苗")target.y+=.25;
    else if(plant){
      const model=layers.get(current).specimen(plant,species||current);
      target.add(new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3()));
    }else target.y+=.65;
    // Compensate for the default off-centre orthographic framing.
    const zoom=Math.max(camera.zoom,controls.minZoom*1.65);
    const up=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion);
    // Centre the tree in the exposed part of the map above mobile panels.
    const panel=innerWidth<=680 && document.querySelector('.harvest-card,body.forest-view #forest-panel:not([hidden])');
    const hud = plant==="幼苗" && document.querySelector("#focus-running:not([hidden])");
    const centre=hud ? Math.max(.5,(hud.getBoundingClientRect().bottom+innerHeight)/(2*innerHeight)) : panel ? (68+panel.getBoundingClientRect().top)/(2*innerHeight) : .5;
    target.addScaledVector(up,(centre-.57)*(camera.top-camera.bottom)/zoom);
    moveView(target,Math.max(camera.zoom,controls.minZoom*1.65));
  }};
  function mapCenterY(){
    return current==='garden' ? 2.0 : 0.8;
  }
  function updatePanLimits(){
    const zoomRatio=camera.zoom/controls.minZoom;
    const panRoom=(cornerReach/controls.minZoom)*(1-1/zoomRatio);
    controls.enablePan=zoomRatio>1.001;
    controls.maxTargetRadius=THREE.MathUtils.clamp(panRoom*2,0,16);
  }
  function resetView(){
    const scale=cache.get(current).radius/MAP_RADIUS;
    controls.target.set(0,mapCenterY(),0);controls.cursor.copy(controls.target);
    camera.position.copy(controls.target).add(new THREE.Vector3(21,23,30).multiplyScalar(scale));
    camera.zoom=controls.minZoom;
    updatePanLimits();camera.updateProjectionMatrix();controls.update();
  }
  function selectMap(id,updateHistory=true){
    if(!MAPS[id]||id===current)return;
    labelTree(null);
    if(current&&!reducedMotion.matches){
      canvas.animate([{opacity:.38},{opacity:1}],{duration:320,easing:'ease-out'});
    }
    if(current){cache.get(current).view={position:camera.position.clone(),target:controls.target.clone(),zoom:camera.zoom};}
    if(!cache.has(id)){const world=createMapWorld(id);cache.set(id,world);scene.add(world.root);layers.set(id,createPlantLayer(world,id));}
    current=id;const active=cache.get(id),definition=MAPS[id];
    cache.forEach((world,key)=>world.root.visible=key===id);active.clouds.setEnabled(clouds);active.setMotion(motion);
    const scale=active.radius/MAP_RADIUS;
    controls.maxTargetRadius=6*scale;
    controls.maxZoom=3*scale;
    sun.position.set(-8,19,12).multiplyScalar(scale);
    Object.assign(sun.shadow.camera,{left:-16*scale,right:16*scale,top:17*scale,bottom:-17*scale,far:55*scale});
    sun.shadow.camera.updateProjectionMatrix();
    resize();
    scene.background=new THREE.Color(definition.sky);resetView();
    if(active.view){camera.position.copy(active.view.position);controls.target.copy(active.view.target);camera.zoom=THREE.MathUtils.clamp(active.view.zoom,controls.minZoom,controls.maxZoom);updatePanLimits();camera.updateProjectionMatrix();controls.update();}
    document.querySelectorAll('button[data-map]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.map===id)));
    document.querySelector('#map-title').textContent=definition.title;document.querySelector('#map-description').textContent=definition.description;
    host.setAttribute('aria-label',`可旋转缩放的${definition.title}体素地图`);document.title=`ForestMate · ${definition.title}`;document.body.dataset.map=id;
    if(updateHistory){const url=new URL(location.href);url.searchParams.set('map',id);history.replaceState(null,'',url);}
    status.hidden=true;renderer.render(scene,camera);window.dispatchEvent(new Event('forest-map'));
  }
  document.querySelectorAll('button[data-map]').forEach(b=>b.addEventListener('click',()=>selectMap(b.dataset.map),on));
  const ray=new THREE.Raycaster(), ndc=new THREE.Vector2();
  function pickAt(x,y){
    const rect=canvas.getBoundingClientRect();
    ndc.set(2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height);
    camera.updateMatrixWorld();
    ray.setFromCamera(ndc,camera);
    return landscape.layer.pick(ray);
  }
  let down=null;
  controls.addEventListener('change',()=>{hoverDirty=true;});
  canvas.addEventListener('pointerdown',e=>{
    down=e.button===0 && e.isPrimary ? {x:e.clientX,y:e.clientY,id:e.pointerId} : null;
    if(!down)previousTap=null;
  },on);
  canvas.addEventListener('pointermove',e=>{
    if(down && Math.hypot(e.clientX-down.x,e.clientY-down.y)>5){down=null;previousTap=null;}
    if(hoverSite){pointer=[e.clientX,e.clientY];hoverDirty=true;}
  },on);
  canvas.addEventListener('pointerleave',()=>{pointer=null;landscape.layer?.clearHover();hoverSite?.(null);},on);
  canvas.addEventListener('pointercancel',()=>{down=null;previousTap=null;},on);
  canvas.addEventListener('pointerup',e=>{
    const tapped=down?.id===e.pointerId && e.button===0 && Math.hypot(e.clientX-down.x,e.clientY-down.y)<=5;
    down=null;
    if(!tapped)return;
    const hit=pickAt(e.clientX,e.clientY);
    if(!hoverSite){
      window.dispatchEvent(new CustomEvent('forest-pick',{detail:hit}));return;
    }
    hoverSite(hit.site,hit.reason);
    const now=performance.now();
    if(hit.site && previousTap && now-previousTap.time<=500 &&
      Math.hypot(e.clientX-previousTap.x,e.clientY-previousTap.y)<=8 &&
      hit.site.x===previousTap.site.x && hit.site.z===previousTap.site.z){
      previousTap=null;
      window.dispatchEvent(new CustomEvent('forest-confirm-site',{detail:hit.site}));
    }else{
      previousTap=hit.site?{site:hit.site,time:now,x:e.clientX,y:e.clientY}:null;
    }
  },on);
  let cornerReach=0;
  function resize(){
    cameraMove=null;
    const w=innerWidth,h=innerHeight,aspect=w/h,half=Math.max(12,13.2/aspect)*(cache.get(current)?.radius??MAP_RADIUS)/MAP_RADIUS;
    Object.assign(camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half});
    // Frame the forest slightly below center to leave room for mature crowns.
    camera.setViewOffset(w,h,0,-h*0.07,w,h);
    cornerReach=Math.hypot(half*aspect,half/Math.cos(controls.maxPolarAngle));
    controls.minZoom=cornerReach/17;controls.maxZoom=controls.minZoom*2;
    camera.zoom=THREE.MathUtils.clamp(camera.zoom,controls.minZoom,controls.maxZoom);
    controls.cursor.set(0,mapCenterY(),0);
    camera.updateProjectionMatrix();renderer.setSize(w,h);
  }
  addEventListener('resize',resize,on);resize();
  const requested=new URLSearchParams(location.search).get('map')||'meadow';selectMap(MAPS[requested]?requested:'meadow');
  addEventListener('popstate',()=>selectMap(new URLSearchParams(location.search).get('map')||'meadow',false),on);
  let lastShopFrame=0;
  function animate(now){
    if(document.body.dataset.page==='shop' && now-lastShopFrame<500){frame=requestAnimationFrame(animate);return;}
    lastShopFrame=now;
    const delta=Math.min((now-previous)/1000,.05);previous=now;if(!document.hidden){if(motion){elapsed+=delta;weatherTime+=delta;}cache.get(current).clouds.update(elapsed);cache.get(current).update(weatherTime,delta,motion);advanceView(now);updatePanLimits();controls.update(delta);
    if(hoverSite && pointer && hoverDirty){
      hoverDirty=false;const hit=pickAt(...pointer);hoverSite(hit.site,hit.reason);
    }
    renderer.render(scene,camera);positionTag();}frame=requestAnimationFrame(animate);}
  frame=requestAnimationFrame(animate);
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();error.textContent='图形连接中断，请刷新页面重新进入。';error.hidden=false;},on);
  if(import.meta.hot)import.meta.hot.dispose(()=>{cancelAnimationFrame(frame);events.abort();controls.dispose();cache.forEach(w=>w.dispose());sun.shadow.dispose();renderer.dispose();renderer.domElement.remove();treeTag.remove();});
}catch(e){console.error(e);status.hidden=true;error.textContent='场景未能加载，请刷新页面重试。';error.hidden=false;}

import * as THREE from 'three';
import {MAP_RADIUS,MIST_INNER_RADIUS} from './map-layout.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// World-space edge blending: the land and its trees disappear gradually into
// the same mist colour before the finite terrain boundary becomes visible.
export function createEdgeClouds(worldRoot,{color='#eeedf5',radii=[MAP_RADIUS,MAP_RADIUS]}={}){
  const root=new THREE.Group();root.name='edge-clouds';
  const enabled={value:0},tint={value:new THREE.Color(color).convertLinearToSRGB()},size={value:new THREE.Vector2(...radii)};
  const touched=new Set();
  worldRoot.traverse(object=>{
    if(!object.material)return;
    for(const material of Array.isArray(object.material)?object.material:[object.material]){
      if(touched.has(material))continue;touched.add(material);
      material.onBeforeCompile=shader=>{
        shader.uniforms.edgeMistEnabled=enabled;shader.uniforms.edgeMistTint=tint;shader.uniforms.edgeMistSize=size;
        shader.vertexShader='varying vec3 edgeWorldPosition;\n'+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
          vec4 edgeP=vec4(transformed,1.0);
          #ifdef USE_INSTANCING
            edgeP=instanceMatrix*edgeP;
          #endif
          edgeWorldPosition=(modelMatrix*edgeP).xyz;`);
        shader.fragmentShader='varying vec3 edgeWorldPosition; uniform float edgeMistEnabled; uniform vec3 edgeMistTint; uniform vec2 edgeMistSize;\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`#include <fog_fragment>
          float edgeRadius=length(edgeWorldPosition.xz/edgeMistSize);
          float edgeAmount=smoothstep(0.78,0.965,edgeRadius)*edgeMistEnabled;
          gl_FragColor.rgb=mix(gl_FragColor.rgb,edgeMistTint,edgeAmount);`);
      };
      material.customProgramCacheKey=()=> 'forestmate-edge-mist-v2';material.needsUpdate=true;
    }
  });
  let seed=51429;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const cloudColor=new THREE.Color(color).lerp(new THREE.Color('#ffffff'),.40);
  const materials=[.42,.55,.64,.48].map(opacity=>new THREE.MeshBasicMaterial({color:cloudColor,transparent:true,opacity,depthWrite:false,toneMapped:false}));
  const clusters=[];
  for(let ring=0;ring<4;ring++)for(let i=0;i<36;i++){
    const angle=(i+rand()*.6)/36*Math.PI*2,rad=1+ring*.14+rand()*.08;
    const parts=[];
    for(let j=0;j<7;j++){
      const w=.8+rand()*1.8,h=.65+rand()*1.1,d=.7+rand()*1.7;
      const px=(rand()-.5)*1.7,py=(rand()-.5)*.65,pz=(rand()-.5)*1.7;
      const nearX=Math.max(0,Math.abs(Math.cos(angle)*MAP_RADIUS*rad+px)-w/2),nearZ=Math.max(0,Math.abs(Math.sin(angle)*MAP_RADIUS*rad+pz)-d/2);
      if(Math.hypot(nearX,nearZ)<MIST_INNER_RADIUS+.2)continue;
      const g=new THREE.BoxGeometry(w,h,d);g.translate(px,py,pz);parts.push(g);
    }
    if(!parts.length)parts.push(new THREE.BoxGeometry(.6,.4,.6));
    const geometry=mergeGeometries(parts);parts.forEach(p=>p.dispose());
    const cloud=new THREE.Mesh(geometry,materials[ring]);
    cloud.scale.set(radii[0]/MAP_RADIUS,1,radii[1]/MAP_RADIUS);
    cloud.position.set(Math.cos(angle)*radii[0]*rad,-.35+rand()*1.8+ring*.22,Math.sin(angle)*radii[1]*rad);
    cloud.userData.base=cloud.position.clone();cloud.userData.phase=rand()*6.28;cloud.name=`mist-${ring}-${i}`;
    root.add(cloud);clusters.push(cloud);
  }
  root.visible=false;
  return {root,enabled,radii,setEnabled(value){enabled.value=value?1:0;root.visible=value;},update(time){if(!root.visible)return;for(const cloud of clusters){const b=cloud.userData.base,p=cloud.userData.phase;cloud.position.set(b.x+Math.sin(time*.09+p)*.13,b.y+Math.sin(time*.16+p)*.07,b.z+Math.cos(time*.07+p)*.1);}},dispose(){root.children.forEach(m=>m.geometry.dispose());materials.forEach(m=>m.dispose());}};
}

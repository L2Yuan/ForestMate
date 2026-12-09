import * as THREE from 'three';

// Layered white voxel clouds: thicker transparent volumes with visible drift.
export function createCoastalMist(heightAt,scale=1){
  const root=new THREE.Group();root.name='coastal-floating-mist';
  const time={value:0},geometry=new THREE.BoxGeometry(1,1,1);
  const materials=[.22,.28,.24].map(opacity=>new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity,depthWrite:false,toneMapped:false}));
  const layers=[];
  for(const [cx,cz,width,depth,lift,phase] of [[0,-3,5,1.8,1.1,0],[3,2,5.8,1.7,1.4,2],[-1,5,4.8,1.9,1.0,4],[3,-5,4.7,1.6,1.6,1]]){
    const x=cx*scale,z=cz*scale,w=width*scale,d=depth*scale;
    let ground=0;for(const dx of [-w/2-1.5*scale,0,w/2+1.5*scale])for(const dz of [-d/2-.5,0,d/2+.5])ground=Math.max(ground,heightAt(x+dx,z+dz)??0);
    const layer=new THREE.Group();layer.position.set(x,ground+lift,z);layer.userData.base=layer.position.clone();layer.userData.phase=phase;
    for(let i=0;i<5;i++){
      const block=new THREE.Mesh(geometry,materials[i%3]);
      block.scale.set(w*(.36+(i%2)*.1),.16+(i%3)*.06,d*(.65+(i%2)*.2));
      block.position.set((i-2)*w*.16,(i%3)*.09,Math.sin(i*2.1+phase)*d*.23);layer.add(block);
    }
    root.add(layer);layers.push(layer);
  }
  const update=t=>{time.value=t;for(const layer of layers){const b=layer.userData.base,p=layer.userData.phase;layer.position.x=b.x+Math.sin(t*.28+p)*1.45*scale;layer.position.z=b.z+Math.cos(t*.22+p)*.48*scale;}};
  update(0);
  return {root,time,update};
}

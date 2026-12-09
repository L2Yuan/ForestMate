// Keep ordinary taps and vertical swipes available on the same row.
export function bindTaskSort(list, canSort, move) {
  let drag, hold, ignoreClick = 0;
  const buttons = () => [...list.querySelectorAll('.task-select')];
  const row = b => b.closest('.todo');
  function clear() {
    clearTimeout(hold);
    for (const el of list.querySelectorAll('.sorting,.drop-before,.drop-after'))
      el.classList.remove('sorting','drop-before','drop-after');
    drag = null;
  }
  function begin(b,x,y,touch) {
    clear(); if (!b || !canSort() || buttons().length < 2) return;
    ignoreClick = 0;
    drag = {b,x,y,touch,active:false};
    if(touch) hold = setTimeout(activate,350);
  }
  function activate() {
    if (!drag || !drag.b.isConnected) return clear();
    drag.active=true; row(drag.b).classList.add('sorting');
  }
  function track(x,y) {
    if(!drag) return;
    if(!drag.b.isConnected || !canSort()) return clear();
    if(!drag.active) {
      if(Math.hypot(x-drag.x,y-drag.y)<6) return;
      if(drag.touch) return clear();
      activate();
    }
    const bounds=list.getBoundingClientRect();
    if(y<bounds.top+24) list.scrollTop-=16;
    if(y>bounds.bottom-24) list.scrollTop+=16;
    const peers=buttons().filter(b=>b!==drag.b);
    const next=peers.find(b=>{const r=row(b).getBoundingClientRect();return y<r.top+r.height/2});
    const target=next||peers.at(-1);
    drag.target=target; drag.after=!next;
    list.querySelectorAll('.drop-before,.drop-after').forEach(el=>el.classList.remove('drop-before','drop-after'));
    if(target) row(target).classList.add(next?'drop-before':'drop-after');
  }
  function finish(commit) {
    const d=drag; clear();
    if(!d?.active) return;
    ignoreClick=performance.now()+650;
    if(commit && d.target && canSort() && d.b.isConnected && d.target.isConnected) {
      const rows=buttons(), from=rows.indexOf(d.b), to=rows.filter(b=>b!==d.b).indexOf(d.target)+Number(d.after);
      if(from!==to) move(d.b.dataset.id,d.target.dataset.id,d.after);
    }
  }
  list.addEventListener('click',e=>{if(performance.now()<ignoreClick){e.preventDefault();e.stopImmediatePropagation();ignoreClick=0}},true);
  list.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch' && e.button===0) begin(e.target.closest('.task-select'),e.clientX,e.clientY,false)});
  window.addEventListener('pointermove',e=>{if(drag&&!drag.touch) track(e.clientX,e.clientY)});
  window.addEventListener('pointerup',e=>{if(drag&&!drag.touch) finish(true)});
  window.addEventListener('blur',clear);
  window.addEventListener('pointercancel',()=>{if(drag&&!drag.touch) clear()});
  list.addEventListener('touchstart',e=>{const t=e.touches[0];if(e.touches.length===1) begin(e.target.closest('.task-select'),t.clientX,t.clientY,true);else clear()},{passive:true});
  list.addEventListener('touchmove',e=>{if(!drag?.touch)return;if(drag.active&&e.cancelable)e.preventDefault();const t=e.touches[0];track(t.clientX,t.clientY)},{passive:false});
  list.addEventListener('touchend',e=>{if(drag?.touch){if(drag.active&&e.cancelable)e.preventDefault();finish(true)}},{passive:false});
  list.addEventListener('touchcancel',clear);
  list.addEventListener('contextmenu',e=>{if(drag?.touch)e.preventDefault()});
  list.addEventListener('keydown',e=>{
    if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key)||!canSort())return;
    const b=e.target.closest('.task-select');if(!b)return;
    const all=buttons(), down=e.key==='ArrowDown', target=all[all.indexOf(b)+(down?1:-1)];
    e.preventDefault();if(target)move(b.dataset.id,target.dataset.id,down);
  });
}


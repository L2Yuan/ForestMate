export const KEY='forestmate-focus-v1';
export const emptyState=()=>({version:1,tasks:[],records:[],session:null,selected:null});
export function effectiveMs(session,now=Date.now()){
  return Math.min(session.minutes*60000,Math.max(0,session.elapsed+(session.running?Math.max(0,now-session.resumedAt):0)));
}
export function weekOf(time=Date.now()){
  const d=new Date(time); d.setHours(0,0,0,0); d.setDate(d.getDate()-(d.getDay()+6)%7); return +d;
}
export function plantLabel(minutes,endType){
  if(endType==='abandon')return '枯树';
  return minutes<10?'最小灌木丛':minutes<30?'灌木丛':minutes<60?'小树':minutes<120?'中树':'大树';
}
export function begin(state,{id,taskId,minutes,type,map,site},now=Date.now()){
  if(state.session)throw new Error('已有一段专注正在进行。');
  const task=state.tasks.find(t=>t.id===taskId&&!t.done&&!t.deleted);
  if(!task)throw new Error('请先选择一项未完成的任务。');
  if(!Number.isInteger(minutes)||minutes<10||minutes>180||minutes%5)throw new Error('时长应为 10～180 分钟，且是 5 的倍数。');
  state.session={id,taskId,title:task.title,minutes,type,map,site,startedAt:now,resumedAt:now,elapsed:0,running:true};
}
export function pauseOrResume(state,now=Date.now()){
  if(!state.session)return;
  const s=state.session;
  if(s.running)s.elapsed=effectiveMs(s,now);
  s.running=!s.running;s.resumedAt=now;
}
export function finish(state,endType,now=Date.now()){
  const s=state.session;if(!s)return null;
  const ms=effectiveMs(s,now),minutes=Math.floor(ms/60000);
  if(ms>=s.minutes*60000)endType='complete';
  const endedAt=endType==='complete'&&s.running?s.resumedAt+(s.minutes*60000-s.elapsed):now;
  const result={id:s.id,taskId:s.taskId,title:s.title,type:s.type,map:s.map,minutes,endType,startedAt:s.startedAt,endedAt,points:endType==='abandon'||minutes<5?0:Math.floor(minutes/5),plant:plantLabel(minutes,endType),site:s.site};
  result.saved=minutes>=5;
  if(result.saved&&!state.records.some(r=>r.id===s.id))state.records.push(result);
  state.session=null;return result;
}

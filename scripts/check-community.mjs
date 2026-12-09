// Integration check for the project-local PostgreSQL instance only.
// Test clocks below affect only the newly created, randomly named test accounts.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const base='http://127.0.0.1:8087/api/';
const dbPass=readFileSync(new URL('../.forestmate/db-password.local',import.meta.url),'utf8').trim();
function sql(statement){
  return execFileSync(process.env.FORESTMATE_PSQL||'psql',['-X','-w','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','15437','-U','forestmate','-d','forestmate','-Atc',statement],
    {encoding:'utf8',env:{...process.env,PGPASSWORD:dbPass}}).trim();
}
async function api(action,body,cookie=''){
  const res=await fetch(base+action,{method:body?'POST':'GET',headers:{'X-ForestMate':'web','Content-Type':'application/json',Cookie:cookie},body:body?JSON.stringify(body):undefined});
  return {code:res.status,data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
}

const users=[];
async function account(){
  const name='roomtest_'+randomUUID().slice(0,8),password=randomUUID().replaceAll('-','');
  const auth={account:name,password};
  assert.equal((await api('register',auth)).code,200);
  const cookie=(await api('login',auth)).cookie;
  const state=async()=>{const r=await api('state',null,cookie);assert.equal(r.code,200,JSON.stringify(r));return r.data;};
  const u=(await state()).user.id;assert.match(u,/^[a-f0-9-]{36}$/);users.push(u);
  const call=async(action,data={},status=200)=>{const r=await api(action,{owner:u,...data},cookie);assert.equal(r.code,status,action+': '+JSON.stringify(r.data));return r.data;};
  return {u,state,call,cookie,name,password};
}
const task=()=>({id:randomUUID(),title:'共同复习',note:'章节一',due:''});
function age(u,id,minutes){sql("update fm_focus set started_at=started_at-"+minutes*60000+",resumed_at=resumed_at-"+minutes*60000+" where owner='"+u+"' and id='"+id+"'");}
let roomId;
try{
 const [a,b,c,d,e,f]=await Promise.all(Array.from({length:6},account));
 // Emulate an older read-only archive on a disposable account.
 const legacy=await f.call('room-create',{name:'旧版归档',map:'meadow'});
 sql("begin; update fm_room set archived=true where id='"+legacy.roomId+"'; update fm_member set active=false,archive_access=true where room='"+legacy.roomId+"'; commit");
 const hidden=await f.state();
 assert.equal(hidden.rooms.length,0);
 assert.ok(!JSON.stringify(hidden).includes(legacy.roomId));
 await f.call('room-dissolve',{roomId:legacy.roomId},409);
 assert.equal(sql("select count(*) from fm_room where archived and id='"+legacy.roomId+"'"),'1');
 const personal=task();await a.call('task-create',personal);
 // Use the normal focus and settlement routes to earn test coins.
 async function earn(minutes,endType='early'){
   const id=randomUUID();await a.call('start',{taskId:personal.id,minutes:180,type:'学习',id,site:null});age(a.u,id,minutes);
   await a.call('finish',{id,endType});
 }
 for(let i=0;i<13;i++)await earn(180);
 await earn(155);assert.equal((await a.state()).shop.balance,499);
 await a.call('buy',{map:'winter'},409);await earn(5);
 await Promise.all([a.call('buy',{map:'winter'}),a.call('buy',{map:'winter'})]);
 assert.equal((await a.state()).shop.balance,0);assert.ok((await a.state()).shop.owned.includes('winter'));
 await earn(180);await earn(180);await earn(140,'abandon');
 assert.equal((await a.state()).shop.minutes,2860);
 await a.call('buy',{map:'garden'},409);
 await earn(140);
 assert.ok(!(await a.state()).shop.owned.includes('garden'));
 await a.call('buy',{map:'garden'});
 assert.ok((await a.state()).shop.owned.includes('garden'));
 await a.call('room-create',{name:'协作验收',map:'winter'});let room=(await a.state()).room;
 roomId=room.id;assert.match(room.code,/^\d{6}$/);
 for(const user of [b,c,d,e])await user.call('room-join',{code:room.code});
 await f.call('room-join',{code:room.code},409);await b.call('room-join',{code:room.code});
 assert.equal((await a.state()).room.members.filter(m=>m.active).length,5);
 // A second membership must not change authority in the first room.
 const second=await b.call('room-create',{name:'另一间自习室',map:'meadow'});
 assert.equal((await b.state()).rooms.length,2);
 await a.call('room-remove',{roomId:second.roomId,member:b.u},409);
 const ownShared=task();await b.call('task-create',{...ownShared,roomId:second.roomId});
 await b.call('room-dissolve',{roomId:second.roomId});
 assert.equal((await b.state()).rooms.length,1);
 const shared=task();
 await b.call('task-create',{...shared,roomId},409);await a.call('task-create',{...shared,roomId});
 await b.call('task-done',{roomId,id:shared.id,done:true},409);
 const start=(slot,id=randomUUID())=>({id,roomId,plotId:room.plots[0].id,taskId:shared.id,minutes:10,species:'meadow',type:'复习',site:slot});
 const freeSites=()=>b.call('plot-sites',{roomId,plotId:room.plots[0].id,species:'meadow',minutes:10});
 const positions=await freeSites();
 // A neighbouring pair could not both belong to the old, widely spaced fixed layout.
 const position=positions.find(p=>positions.some(q=>q.z===p.z&&Math.abs(q.x-p.x-0.4)<1e-6));
 assert.ok(position,'adjacent terrain cells should be selectable');
 const pick=start(position);
 await b.call('start',{...pick,species:'winter'},409);
 await b.call('start',pick);await a.call('start',start(position),409);
 for(const [action,extra] of [['task-field',{field:'title',value:'新标题'}],['task-delete',{}],['task-done',{done:true}]])
   await a.call(action,{roomId,id:shared.id,...extra},409);
 await a.call('task-field',{roomId,id:shared.id,field:'note',value:'专注时更新备注'});
 await a.call('task-field',{roomId,id:shared.id,field:'due',value:'2027-01-01'});
 const bs=await b.state();assert.equal(bs.trees.length,1);assert.equal(bs.room.trees.length,1);
 assert.equal(bs.trees[0].id,bs.room.trees[0].id);assert.equal(bs.room.trees[0].map,'winter');assert.equal(bs.trees[0].map,'meadow');
 assert.deepEqual(bs.room.trees[0].site,{x:position.x,z:position.z,turn:0});
 await a.call('room-remove',{roomId,member:b.u},409);
 await b.call('pause',{id:pick.id,resumedAt:bs.session.resumedAt});
 await a.call('room-remove',{roomId,member:b.u},409);
 assert.equal((await b.state()).session.running,false);await a.call('room-dissolve',{roomId},409);
 await b.call('resume',{id:pick.id,resumedAt:(await b.state()).session.resumedAt});age(b.u,pick.id,6);
 await b.call('finish',{id:pick.id,endType:'early'});assert.equal((await b.state()).shop.balance,1);
 room=(await a.state()).room;
 let cap=1;
 await a.call('plot-add',{roomId,map:'meadow'},409);
 while(true){
   const free=await freeSites();if(!free.length)break;
   if((await b.state()).plots.every(p=>p.full))await b.call('plot-add',{map:'meadow'});
   const sample=start(free[0]);await b.call('start',sample);age(b.u,sample.id,10);await b.call('finish',{id:sample.id,endType:'complete'});
   assert.ok(++cap<=positions.length);
 }
 assert.equal((await a.state()).room.plots[0].full,true);
 await b.call('plot-add',{roomId,map:'meadow'},409);
 await a.call('plot-add',{roomId,map:'meadow'});await a.call('plot-add',{roomId,map:'meadow'},409);
 room=(await a.state()).room;assert.equal(room.plots.length,2);assert.equal(room.trees.length,cap);
 const ownTask=task();ownTask.title='仅本人可见-秘密';await b.call('task-create',ownTask);
 if((await b.state()).plots.every(p=>p.full))await b.call('plot-add',{map:'meadow'});
 const privateId=randomUUID();await b.call('start',{id:privateId,taskId:ownTask.id,minutes:10,type:'private-tag',site:null});
 assert.ok(!JSON.stringify((await a.state()).room).includes('private-tag'));
 await a.call('room-remove',{roomId,member:b.u});assert.equal((await b.state()).session.id,privateId);
 const before=await b.state();
 await c.call('room-dissolve',{roomId},409);
 await a.call('room-dissolve',{roomId});
 assert.equal((await a.state()).rooms.length,0);
 assert.equal((await c.state()).rooms.length,0);
 const retained=await b.state();
 const history=s=>s.records.map(({roomId,...r})=>r);
 assert.deepEqual(history(retained),history(before));
 assert.deepEqual(retained.shop,before.shop);
 assert.deepEqual(retained.trees.map(t=>t.site),before.trees.map(t=>t.site));
 assert.equal(sql("select count(*) from fm_plot where scope='"+roomId+"'"),'0');
 assert.equal(sql("select count(*) from fm_room where id='"+roomId+"'"),'0');
 // Simulate elapsed time only on this disposable account.
 age(b.u,privateId,6);
 const other=(await api('login',{account:b.name,password:b.password})).cookie;
 const remote=(await api('state',null,other)).data.session;
 assert.equal(remote.id,privateId);
 assert.equal((await api('pause',{owner:b.u,id:privateId,resumedAt:remote.resumedAt},other)).code,200);
 assert.equal((await b.state()).session.running,false);
 sql("update fm_focus set resumed_at=resumed_at-3590000 where owner='"+b.u+"' and id='"+privateId+"'");
 assert.ok((await b.state()).session);
 sql("update fm_focus set resumed_at=resumed_at-20000 where owner='"+b.u+"' and id='"+privateId+"'");
 const after=await b.state(),expired=after.records.find(r=>r.id===privateId);
 assert.equal(after.session,null);assert.equal(expired.endType,'abandon');assert.equal(expired.points,0);assert.equal(expired.plant,'枯树');
 console.log('PASS: multiple rooms, shared task protection, second login and pause timeout.');
 console.log('PASS: 499/500 coins, concurrent purchase, lifetime grant, six-digit code, 5-person limit, owner permissions, two placements and one payout, occupied slot conflicts, full plot expansion, privacy, leave and dissolution.');
}finally{
 if(users.length){
 const ids=users.map(u=>"'"+u+"'").join(','),rooms='select id from fm_room where host in ('+ids+')';
 sql('begin; delete from fm_focus where owner in ('+ids+'); delete from fm_task where owner in ('+ids+'); delete from fm_plot where scope in ('+ids+') or scope in ('+rooms+'); delete from fm_member where room in ('+rooms+'); delete from fm_room where host in ('+ids+'); '+['fm_login','fm_week','fm_resource','fm_join_attempt'].map(t=>'delete from '+t+' where owner in ('+ids+')').join('; ')+';delete from fm_account where id in ('+ids+'); commit');
 }
}

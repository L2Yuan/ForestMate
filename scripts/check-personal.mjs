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
const accounts=[];
const creds=()=>({account:'check_'+randomUUID().replaceAll('-','').slice(0,15),password:randomUUID().replaceAll('-','')});
try{
  const a=creds(),b=creds();
  for(const c of [a,b]){
    assert.equal((await api('register',c)).code,200);accounts.push(c.account);
  }
  assert.equal((await api('register',a)).code,409);
  const login=async c=>{const res=await api('login',c);assert.equal(res.code,200);return res.cookie;};
  const one=await login(a),two=await login(a),other=await login(b);
  const state=async c=>{const res=await api('state',null,c);assert.equal(res.code,200,JSON.stringify(res.data));return res.data;};
  const owner=(await state(one)).user.id;
  assert.match(owner,/^[0-9a-f-]{36}$/);
  const write=async(action,body,c=one)=>api(action,{...body,owner},c);
  const ok=async(action,body,c)=>{const res=await write(action,body,c);assert.equal(res.code,200,JSON.stringify(res.data));return res.data;};
  const task=randomUUID();
  await ok('profile',{nickname:'森伴验证'});
  await ok('task-create',{id:task,title:'复习数据库',note:'章节 3',due:'2026-12-10'});
  assert.equal((await state(two)).tasks[0].title,'复习数据库');
  assert.equal((await state(other)).tasks.length,0);
  assert.equal((await write('task-delete',{id:task},other)).code,409);
  assert.equal((await write('map',{map:'garden'})).code,409);
  await ok('map',{map:'meadow'});
  const start=(id=randomUUID())=>({id,taskId:task,type:'学习',minutes:10,map:'meadow',site:null});
  const first=start(),second=start();
  const parallel=await Promise.all([write('start',first),write('start',second,two)]);
  assert.deepEqual(parallel.map(x=>x.code).sort(),[200,409]);
  let active=(await state(two)).session;
  await ok('pause',{id:active.id,resumedAt:active.resumedAt},two);
  assert.equal((await state(one)).session.running,false);
  assert.equal((await write('task-delete',{id:task})).code,409);
  const short=await ok('finish',{id:active.id,endType:'early'});
  assert.equal(short.saved,false);assert.equal((await state(two)).records.length,0);
  const valid=start();await ok('start',valid);
  const age=(id,ms)=>sql("update fm_focus set resumed_at=resumed_at-"+ms+",started_at=started_at-"+ms+" where owner='"+owner+"' and id='"+id+"'");
  age(valid.id,305000);
  active=(await state(two)).session;
  await ok('pause',{id:valid.id,resumedAt:active.resumedAt});
  const resumed=(await state(two)).session;
  await ok('resume',{id:valid.id,resumedAt:resumed.resumedAt},two);
  const results=await Promise.all([ok('finish',{id:valid.id,endType:'early'}),ok('finish',{id:valid.id,endType:'early'},two)]);
  assert.deepEqual(results[0],results[1]);
  const record=results[0];assert.equal(record.minutes,5);assert.equal(record.points,1);assert.equal(record.plant,'最小灌木丛');assert.deepEqual(record.site,active.site);
  assert.equal((await state(two)).records.length,1);
  assert.equal((await write('map',{map:'winter'})).code,409);
  const clash=start();clash.site=record.site;assert.equal((await write('start',clash)).code,409);
  const abandoned=start();await ok('start',abandoned);age(abandoned.id,360000);
  const dead=await ok('finish',{id:abandoned.id,endType:'abandon'});assert.equal(dead.plant,'枯树');assert.equal(dead.points,0);
  const due=start();await ok('start',due);
  // Sunday 23:55 in Shanghai, finishing the following Monday at 00:05.
  const oldStart=Date.parse('2026-11-08T23:55:00+08:00');
  sql("update fm_focus set started_at="+oldStart+",resumed_at="+oldStart+" where owner='"+owner+"' and id='"+due.id+"'");
  await new Promise(r=>setTimeout(r,1800));
  assert.equal(sql("select end_type from fm_focus where owner='"+owner+"' and id='"+due.id+"'"),'complete');
  const archive=(await state(two)).records.find(r=>r.id===due.id);
  assert.equal(archive.week,'2026-11-02');assert.equal(archive.points,2);
  assert.equal(archive.endedAt,oldStart+600000);
  await ok('task-done',{id:task,done:true});await ok('task-delete',{id:task});
  assert.equal((await state(one)).records.length,3);
  await api('logout',{},one);assert.equal((await api('state',null,one)).code,401);
  assert.equal((await state(two)).user.nickname,'森伴验证');
  console.log('PASS: credentials, isolation, task history, concurrent start, pause/recovery, short session, duplicate settlement, site conflict, points, abandonment, offline completion, cross-week forest, logout.');
}finally{
  for(const name of accounts){
    assert.match(name,/^check_[a-f0-9]{15}$/);
    const owner="(select id from fm_account where account='"+name+"')";
    sql("begin; "+['fm_login','fm_focus','fm_task','fm_week'].map(t=>'delete from '+t+' where owner='+owner).join('; ')+"; delete from fm_plot where not shared and scope="+owner+"; delete from fm_account where id="+owner+"; commit");
  }
}

export async function request(action,body){
  let response;
  try{
    response=await fetch('/api/'+action,{
      method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',
      headers:{...(body?{'Content-Type':'application/json','X-ForestMate':'web'}:{})},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)
    });
  }catch{throw new Error('无法连接森伴服务。连接恢复后将同步计时和记录。');}
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data){
    const error=new Error(data?.message||'服务暂时不可用，请确认已启动森伴。');
    error.status=response.status;throw error;
  }
  return data;
}
export const dayOf=ms=>new Date(ms+8*3600000).toISOString().slice(0,10);
export function monday(date){
  const d=new Date(date+'T00:00:00Z');
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
  return d.toISOString().slice(0,10);
}

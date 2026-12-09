const port=Number(process.argv[2]||8087);
try{
  const response=await fetch('http://127.0.0.1:'+port+'/api/health',{signal:AbortSignal.timeout(3000)});
  if(!response.ok||(await response.json()).app!=='ForestMate')throw new Error();
  if(process.argv.includes('--ready')){
    const state=await fetch('http://127.0.0.1:'+port+'/api/state',{signal:AbortSignal.timeout(3000)});
    if(state.status!==401||(await state.json()).message!=='请登录账号。')throw new Error();
  }
  console.log('ForestMate');
}catch{process.exitCode=1;}

import {choose} from './controls.js';
import {request} from './personal-api.js';

export function accountUI({getUser,authenticated,signedOut}){
  const el=id=>document.getElementById(id), dialog=el('account-dialog');
  let mode='login';
  const form=el('account-form');
  const fields=['login-account','login-password','confirm-password'].map(el);
  const [accountInput,passwordInput,confirmation]=fields;
  const checked=new Set();

  function problem(field){
    const value=field.value;
    if(field===accountInput){
      if(!value)return '请输入账号。';
      if(/[^A-Za-z0-9_]/.test(value))return '账号只能包含英文字母、数字或下划线。';
      if(value.length<4)return '账号至少需要 4 位。';
      if(value.length>32)return '账号最多允许 32 位。';
    }else if(field===passwordInput){
      if(!value)return '请输入密码。';
      if(/[^A-Za-z0-9_]/.test(value))return '密码只能包含英文字母、数字或下划线。';
      if(value.length<8)return '密码至少需要 8 个字符。';
      if(value.length>32)return '密码最多允许 32 个字符。';
    }else{
      if(!value)return '请再次输入密码。';
      if(value!==passwordInput.value)return '两次输入的密码不一致。';
    }
    return '';
  }
  function showProblem(field,message){
    el(field.id+'-error').textContent=message;
    if(message)field.setAttribute('aria-invalid','true');
    else field.removeAttribute('aria-invalid');
  }
  function check(field){
    checked.add(field);
    const message=problem(field);
    showProblem(field,message);
    return !message;
  }
  for(const field of fields){
    field.addEventListener('blur',()=>{if(mode==='register' && field.value)check(field);});
    field.addEventListener('input',()=>{
      if(mode!=='register')return;
      if(checked.has(field))check(field);
      if(field===passwordInput&&checked.has(confirmation))check(confirmation);
    });
  }
  function open(next,error=''){
    const previous=mode;
    mode=next;
    if(previous!==next||!dialog.open)el('account-form').reset();
    const profile=mode==='profile',register=mode==='register';
    form.noValidate=register;
    // Let registration report overlong input instead of silently truncating a paste.
    if(register){accountInput.removeAttribute('maxlength');passwordInput.removeAttribute('maxlength');}
    else{accountInput.maxLength=32;passwordInput.maxLength=64;}
    checked.clear();
    fields.forEach(field=>showProblem(field,''));
    el('login-label').hidden=el('password-label').hidden=profile;
    el('login-account').disabled=el('login-password').disabled=profile;
    el('login-password').autocomplete=register?'new-password':'current-password';
    el('confirm-label').hidden=!register;el('confirm-password').disabled=!register;el('confirm-password').required=register;
    el('nick-label').hidden=!profile;el('profile-nick').disabled=!profile;el('profile-nick').required=profile;
    if(profile)el('profile-nick').value=getUser()?.nickname||'';
    el('account-heading').textContent=profile?'个人资料':register?'注册森伴账号':'登录森伴';
    el('account-submit').textContent=profile?'保存昵称':register?'注册':'登录';
    el('auth-switch').textContent=profile?'退出登录':register?'登录':'注册';
    el('account-cancel').hidden=!profile;el('account-error').textContent=error;
    if(!dialog.open)dialog.showModal();
    (profile?el('profile-nick'):accountInput).focus({preventScroll:true});
  }
  el('account-button').onclick=()=>open(getUser()?'profile':'login');
  el('account-cancel').onclick=()=>dialog.close();
  dialog.oncancel=e=>{if(!getUser())e.preventDefault();};
  el('auth-switch').onclick=async()=>{
    if(mode!=='profile'){open(mode==='login'?'register':'login');return;}
    if(document.body.classList.contains('is-focusing')&&!(await choose('退出后，正在计时的专注会继续，暂停的专注会保持暂停。确定退出？',[['logout','退出登录']])))return;
    try{await request('logout',{});signedOut();open('login');}catch(e){el('account-error').textContent=e.message;}
  };
  el('account-form').onsubmit=async e=>{
    e.preventDefault();
    const submit=el('account-submit');if(submit.disabled)return;
    if(mode==='register'){
      el('account-error').textContent='';
      const invalid=fields.filter(field=>!check(field));
      if(invalid.length){invalid[0].focus();return;}
    }
    submit.disabled=true;el('auth-switch').disabled=true;
    try{
      if(mode==='profile'){await request('profile',{owner:getUser().id,nickname:el('profile-nick').value.trim()});}
      else{
        const account=el('login-account').value.trim(),password=el('login-password').value;
        if(mode==='register'){
          await request('register',{account,password});open('login','注册成功。');el('login-account').value=account;el('login-password').focus();return;
        }
        await request('login',{account,password});
      }
      await authenticated();dialog.close();el('account-form').reset();
    }catch(err){
      if(mode==='register'&&err.status===409){
        showProblem(accountInput,'账号已被注册，请换一个账号或直接登录。');
        accountInput.focus();
      }else el('account-error').textContent=err.message;
    }
    finally{submit.disabled=false;el('auth-switch').disabled=false;}
  };
  return {
    login(message){if(!dialog.open||mode==='profile')open('login',message);else if(message)el('account-error').textContent=message;},
    resume(){if(dialog.open&&mode!=='profile')dialog.close();}
  };
}

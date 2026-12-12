import {randomBytes, scrypt, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {readFile, writeFile, rename} from 'node:fs/promises';
import {join} from 'node:path';

const derive=promisify(scrypt);
const key=(password,salt)=>derive(password,salt,64,{N:32768,r:8,p:2,maxmem:64*1024*1024});
const lifetime=7*24*3600;
const cookieName='__Host-xiaodu';
const cookie=(token,seconds)=>cookieName+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+seconds;
export async function makeAccount(password){
  const salt=randomBytes(24).toString('hex');
  return {username:'xiaodu',salt,hash:(await key(password,salt)).toString('hex')};
}

function page(account,message=''){
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${account?'账号设置':'登录'} · 小都创作空间</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#151618;color:#f7f8fa;font:15px/1.6 system-ui,"Microsoft YaHei",sans-serif;display:grid;place-items:center;min-height:100svh;padding:24px}
main{width:min(100%,384px)}header{display:flex;gap:12px;align-items:center;font-weight:600}header img{width:42px;height:42px;border-radius:12px;object-fit:cover}
h1{font-size:28px;margin:32px 0 20px}label{color:#c3c7ce;display:block;margin:16px 0}
input,button{background:#232529;border:1px solid #42454d;color:white;width:100%;border-radius:12px;font:inherit;padding:12px 14px;margin-top:6px}
button{background:#3267e2;border-color:transparent;cursor:pointer;font-weight:600}button:hover{filter:brightness(1.12)}
button.secondary{background:#282a31;margin-top:16px}a{display:block;margin-top:24px;color:#abc8ff;text-align:center}
[role=alert]{color:#ffb9a7}input:focus-visible,button:focus-visible{outline:3px solid #94b8ff}
</style></head><body><main><header><img alt="" src="/brand/logo.webp">小都创作空间</header>
<h1>${account?'账号设置':'登录私人工作区'}</h1>
${message?'<p role="alert">'+message+'</p>':''}
<form method="post" action="${account?'/account/password':'/account/login'}">
<label>账号<input name="username" autocomplete="username" maxlength="64" required ${account?'value="xiaodu" readonly':''}></label>
<label>${account?'当前密码':'密码'}<input name="password" type="password" autocomplete="current-password" maxlength="128" required></label>
${account?'<label>新密码（至少 12 位）<input name="next" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><label>确认新密码<input name="confirm" type="password" autocomplete="new-password" maxlength="128" required></label>':''}
<button>${account?'更新密码并重新登录':'登录'}</button></form>
${account?'<form method="post" action="/account/logout"><button class="secondary">退出登录</button></form><a href="/">返回创作空间</a>':''}
</main></body></html>`;
}
export async function createAccess(directory,origin){
  const file=join(directory,'account.json');
  let account=JSON.parse(await readFile(file,'utf8'));
  if(account.username!=='xiaodu'||!/^[a-f0-9]{48}$/.test(account.salt)||!/^[a-f0-9]{128}$/.test(account.hash))throw Error('Invalid account file');
  const sessions=new Map(),attempts=new Map();
  let changing=false,checking=0;
  return async function access(req,res,path){
    const post=req.method==='POST',get=req.method==='GET'||req.method==='HEAD';
    const redirect=(location,session)=>{res.writeHead(303,{Location:location,...(session?{'Set-Cookie':session}:{})});res.end();return false;};
    const html=(status,profile,message)=>{res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"});res.end(page(profile,message));return false;};
    const reject=status=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8',...(status===401?{'X-Xiaodu-Login':'required'}:{})});res.end(JSON.stringify({detail:status===401?'登录已过期，请重新登录。':'请求未通过校验。'}));return false;};
    if(!get&&(req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site'))return reject(403);
    const token=req.headers.cookie?.split(/;\s*/).find(c=>c.startsWith(cookieName+'='))?.slice(cookieName.length+1);
    const now=Date.now(),active=sessions.get(token)>now;
    if(get&&path==='/brand/logo.webp')return true;
    const login=path==='/account/login';
    if(!active&&!login)return get&&['/','/index.html','/account'].includes(path)?redirect('/account/login'):reject(401);
    if(get&&login)return active?redirect('/'):html(200,false);
    if(get&&path==='/account')return html(200,true);
    if(post&&path==='/account/logout'){sessions.delete(token);return redirect('/account/login',cookie('',0));}
    if(!post||(!login&&path!=='/account/password'))return active||reject(401);
    if(!req.headers['content-type']?.startsWith('application/x-www-form-urlencoded'))return reject(415);
    let body='',size=0;
    for await(const part of req){size+=part.length;if(size>8192)return reject(413);body+=part.toString('ascii');}
    const form=new URLSearchParams(body),password=form.get('password')||'';
    const ip=req.headers['x-real-ip']||req.socket.remoteAddress;
    for(const [k,entry] of attempts)if(entry.until<=now)attempts.delete(k);
    const tries=attempts.get(ip)||{count:0,until:now+300000};
    if(tries.count>=8||checking>=3||changing)return html(429,!login,'尝试次数过多，请稍后再试。');
    tries.count++;attempts.set(ip,tries);
    const snapshot=account;
    checking++;
    try{
      if(password.length>128||!timingSafeEqual(await key(password,snapshot.salt),Buffer.from(snapshot.hash,'hex'))||
        form.get('username')!==snapshot.username||account!==snapshot||changing)
        return html(401,!login,'账号或密码错误，请重试。');
      attempts.delete(ip);
      if(!login){
        const next=form.get('next')||'';
        if(next.length<12||next.length>128||next===password||next!==form.get('confirm'))return html(400,true,'请使用与原密码不同的 12 至 128 位新密码，并确保两次输入一致。');
        changing=true;
        try{
          const updated=await makeAccount(next),tmp=file+'.'+randomBytes(8).toString('hex');
          await writeFile(tmp,JSON.stringify(updated),{mode:0o600,flag:'wx'});
          await rename(tmp,file);account=updated;sessions.clear();
          return redirect('/account/login',cookie('',0));
        }finally{changing=false;}
      }
      for(const [id,end] of sessions)if(end<=now)sessions.delete(id);
      if(sessions.size>=32)sessions.delete(sessions.keys().next().value);
      const id=randomBytes(32).toString('hex');
      sessions.set(id,now+lifetime*1000);
      return redirect('/',cookie(id,lifetime));
    }finally{checking--;}
  };
}

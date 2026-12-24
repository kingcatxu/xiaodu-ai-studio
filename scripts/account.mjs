import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {readFile,open,rename,unlink} from 'node:fs/promises';
import {join} from 'node:path';

const derive=promisify(scrypt);
const key=(password,salt)=>derive(password,salt,64,{N:32768,r:8,p:2,maxmem:64*1024*1024});
const lifetime=7*24*3600;
const cookieName='__Host-xiaodu';
const cookie=(token,seconds)=>cookieName+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+seconds;
const root={id:'root',username:'xiaodu',company:'深圳市子都信息咨询有限公司',enabled:true};
const publicUser=({id,username,company,enabled})=>({id,username,company,enabled,role:id===root.id?'admin':'user'});
const validUsername=name=>typeof name==='string'&&/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(name)&&!['root','admin',root.username].includes(name);
const validCompany=name=>typeof name==='string'&&name===name.trim()&&name.length>0&&name.length<=80&&!/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(name);
const validPassword=(password,confirm)=>password.length>=12&&password.length<=128&&password.trim().length>0&&password===confirm;
const validKey=a=>typeof a?.salt==='string'&&/^[a-f0-9]{48}$/.test(a.salt)&&typeof a.hash==='string'&&/^[a-f0-9]{128}$/.test(a.hash);
async function credentials(password){
  const salt=randomBytes(24).toString('hex');
  return {salt,hash:(await key(password,salt)).toString('hex')};
}
export async function makeAccount(password){
  return {username:root.username,...await credentials(password)};
}

function loginPage(message=''){
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>登录 · 短视频创作空间</title>
<style>
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 48% 20%,#193333,transparent 66%),#0b1119;color:#f1f6fa;font:15px/1.65 system-ui,"Microsoft YaHei",sans-serif;display:grid;place-items:center;min-height:100svh;padding:18px;color-scheme:dark}
main{width:min(100%,416px);padding:clamp(22px,6vw,36px);background:#131e29;border:1px solid #30414f;border-radius:24px;box-shadow:0 22px 80px #04081455}
header{display:flex;gap:10px;align-items:center;color:#91f0d6;font-weight:650}svg{width:32px;height:32px}
h1{font-size:28px;font-weight:690;margin:26px 0 4px}p{margin:0 0 23px;color:#a8bccb;font-size:14px}
label{display:block;font-weight:540;margin:15px 0 0}
input,button{display:block;width:100%;background:#0e1720;border:1px solid #405265;color:#fff;border-radius:11px;font:inherit;font-size:16px;padding:12px 14px;margin-top:6px}
input:focus-visible,button:focus-visible{outline:3px solid #75e5c9;outline-offset:2px}
button{margin-top:26px;background:#91f0d6;color:#102621;border:0;font-weight:680;cursor:pointer}
button:hover{background:#aef8e5}[role=alert]{color:#ffbaac;background:#452c30;padding:10px 12px;border-radius:8px}
</style></head><body><main>
<header><svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2"><path d="M3 12h26v15H3zm0 0L2 6l25-4 1 6zm5-7 5 5m4-6 5 5"/><path fill="currentColor" stroke="none" d="m14 16 6 3.5-6 3.5z"/></svg>短视频创作空间</header>
<h1>登录你的空间</h1>
<p>使用管理员分配的账号，继续创作。</p>
${message?'<p role="alert">'+message+'</p>':''}
<form method="post" action="/account/login">
<label>账号<input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="32" required></label>
<label>密码<input name="password" type="password" autocomplete="current-password" maxlength="128" required></label>
<button type="submit">登录</button></form>
</main></body></html>`;
}

async function replaceFile(file,record){
  const tmp=file+'.'+randomBytes(12).toString('hex');
  const handle=await open(tmp,'wx',0o600);
  try{
    try{await handle.writeFile(JSON.stringify(record));await handle.sync();}
    finally{await handle.close();}
    await rename(tmp,file);
  }catch(error){
    await unlink(tmp).catch(()=>{});
    throw error;
  }
}

// account.json remains the only source of admin credentials. Ordinary users
// have separate immutable IDs. A display name, company or role never grants access.
async function loadUsers(file,registry){
  const owner=JSON.parse(await readFile(file,'utf8'));
  if(owner?.username!==root.username||!validKey(owner))throw Error('Invalid account file');
  const users=new Map([[root.id,{...root,salt:owner.salt,hash:owner.hash}]]);
  const names=new Set();
  const data=await readFile(registry,'utf8').catch(error=>{
    if(error.code!=='ENOENT')throw error;
    return null;
  });
  if(data===null)return users;
  const saved=JSON.parse(data);
  if(saved?.version!==1||!Array.isArray(saved.users))throw Error('Invalid user registry');
  for(const row of saved.users){
    if(!validKey(row)||typeof row.id!=='string'||!/^[0-9a-f]{32}$/.test(row.id)||users.has(row.id)||
      !validUsername(row.username)||names.has(row.username)||!validCompany(row.company)||typeof row.enabled!=='boolean')
      throw Error('Invalid user registry');
    const {id,username,company,enabled,salt,hash}=row;
    users.set(id,{id,username,company,enabled,salt,hash});
    names.add(username);
  }
  return users;
}

export async function createAccess(directory,origin){
  const file=join(directory,'account.json'),registry=join(directory,'users.json');
  const users=await loadUsers(file,registry);
  const sessions=new Map(),attempts=new Map();
  const byName=name=>Array.from(users.values()).find(a=>a.username===name);
  const revoke=id=>{for(const [token,session] of sessions)if(session.id===id)sessions.delete(token);};
  const current=token=>{
    const session=sessions.get(token);
    if(!session||session.expires<=Date.now())return null;
    const user=users.get(session.id);
    return user?.enabled?user:null;
  };
  const issue=id=>{
    const active=[];
    for(const [token,session] of sessions){
      if(session.expires<=Date.now())sessions.delete(token);
      else if(session.id===id)active.push(token);
    }
    if(active.length>=32)sessions.delete(active[0]);
    const token=randomBytes(32).toString('hex');
    sessions.set(token,{id,expires:Date.now()+lifetime*1000});
    return cookie(token,lifetime);
  };

  // The standalone HTTP server has one process. Serialize every registry change,
  // including password changes. Only publish a new snapshot after a durable write.
  let tail=Promise.resolve(),checking=0;
  function serial(work){
    const result=tail.then(work);
    tail=result.catch(()=>{});
    return result;
  }
  async function save(user,invalidate){
    if(user.id===root.id){
      const {username,salt,hash}=user;
      await replaceFile(file,{username,salt,hash});
    }else{
      const ordinary=[...users.values()].filter(a=>a.id!==root.id&&a.id!==user.id);
      await replaceFile(registry,{version:1,users:[...ordinary,user]});
    }
    users.set(user.id,user);
    if(invalidate)revoke(user.id);
  }

  async function access(req,res,path){
    const post=req.method==='POST',get=req.method==='GET'||req.method==='HEAD';
    const redirect=(location,session)=>{res.writeHead(303,{Location:location,...(session?{'Set-Cookie':session}:{})});res.end();return false;};
    const json=(status,data,session)=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8',...(session?{'Set-Cookie':session}:{})});
      res.end(JSON.stringify(data));return false;
    };
    const finish=()=>req.headers.accept?.includes('application/json')
      ?json(200,{ok:true},cookie('',0)):redirect('/account/login',cookie('',0));
    const login=path==='/account/login';
    const respond=(status,message)=>{
      if(!login)return json(status,{detail:message});
      res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"});
      res.end(loginPage(message));return false;
    };
    const reject=status=>{
      if(status===401)res.setHeader('X-Xiaodu-Login','required');
      return json(status,{detail:status===401?'登录已过期，请重新登录。':'请求未通过校验。'});
    };
    if(!get&&(req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site'))return reject(403);
    const token=req.headers.cookie?.split(/;\s*/).find(c=>c.startsWith(cookieName+'='))?.slice(cookieName.length+1);
    const active=current(token);
    if(get&&path==='/brand/logo.webp')return true;
    if(!active&&!login)return get&&['/','/index.html','/account'].includes(path)?redirect('/account/login'):reject(401);
    if(!login&&req.headers['x-xiaodu-space']&&req.headers['x-xiaodu-space']!==active.id)return reject(401);
    if(get&&login)return active?redirect('/'):respond(200);
    if(get&&path==='/account')return redirect('/');
    if(get&&path==='/account/me')return json(200,{user:publicUser(active)});
    if(post&&path==='/account/logout'){sessions.delete(token);return finish();}
    const management=path==='/account/users';
    if(management){
      if(active.id!==root.id)return reject(403);
      if(get)return json(200,{users:access.list()});
    }
    if(!management&&!login&&path!=='/account/password'){
      if(path==='/account'||path.startsWith('/account/'))return reject(404);
      return publicUser(active);
    }
    if(!post)return reject(405);
    if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded')return reject(415);
    const chunks=[];let size=0;
    for await(const part of req){size+=part.length;if(size>8192)return reject(413);chunks.push(part);}
    const form=new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
    const username=(form.get('username')||'').trim().toLowerCase(),password=form.get('password')||'';
    const confirm=form.get('confirm')||'';
    if(!login&&current(token)!==active)return reject(401);
    if(management)return serial(async()=>{
      if(current(token)!==active)return reject(401);
      const action=form.get('action'),company=(form.get('company')||'').trim();
      const create=action==='create',reset=action==='reset';
      if(!['create','reset','disable','enable','rename'].includes(action))return respond(400,'不支持这项操作。');
      if(form.has('role')||create&&form.has('id'))return reject(400);
      const previous=create?null:users.get(form.get('id'));
      if(previous?.id===root.id)return respond(403,'不能在这里修改超级管理员。');
      if(!create&&!previous)return respond(404,'找不到这个账号。');
      if(create&&!validUsername(username))return respond(400,'请用 3 至 32 位英文字母、数字、下划线、点或短横线，开头用字母或数字。请避开保留账号。');
      if(create&&byName(username))return respond(409,'这个账号已经有人用了。');
      if((create||action==='rename')&&!validCompany(company))return respond(400,'公司名请填 1 至 80 个字，不含尖括号或控制字符。');
      if((create||reset)&&!validPassword(password,confirm))return respond(400,'请设置 12 至 128 位密码，确保两次输入一致。');
      const user=create?{id:randomBytes(16).toString('hex'),username,company,enabled:true}:{...previous};
      if(create&&users.has(user.id))return respond(409,'创建失败，请重试。');
      if(create||reset)Object.assign(user,await credentials(password));
      if(action==='rename')user.company=company;
      if(action==='enable'||action==='disable')user.enabled=action==='enable';
      if(current(token)!==active)return reject(401);
      await save(user,reset||!user.enabled);
      return json(200,{ok:true,user:publicUser(user)});
    });

    const ip=req.headers['x-real-ip']||req.socket.remoteAddress;
    const bucket=login?'login:'+ip:'password:'+active.id;
    const now=Date.now();
    for(const [k,entry] of attempts)if(entry.until<=now)attempts.delete(k);
    const tries=attempts.get(bucket)||{count:0,until:now+300000};
    if(tries.count>=8||checking>=3)return respond(429,'尝试次数过多，请稍后再试。');
    tries.count++;attempts.set(bucket,tries);
    const snapshot=login?byName(username):active;
    // Unknown and disabled accounts take the same verification path and never get a session.
    const check=snapshot||users.get(root.id);
    checking++;
    try{
      const matches=password.length<=128&&timingSafeEqual(await key(password,check.salt),Buffer.from(check.hash,'hex'));
      if(!matches||!snapshot?.enabled||users.get(snapshot.id)!==snapshot||(!login&&form.has('username')&&username!==active.username))
        return respond(401,login?'账号或密码错误，请重试。':'当前密码不正确，请重新输入。');
      attempts.delete(bucket);
      if(login){
        if(token)sessions.delete(token);
        return redirect('/',issue(snapshot.id));
      }
      const next=form.get('next')||'';
      if(!validPassword(next,confirm)||next===password)return respond(400,'请使用与原密码不同的 12 至 128 位新密码，并确保两次输入一致。');
      const updated={...snapshot,...await credentials(next)};
      return await serial(async()=>{
        if(current(token)!==snapshot)return reject(401);
        await save(updated,true);
        return finish();
      });
    }finally{checking--;}
  }
  access.list=()=>[...users.values()].map(publicUser);
  return access;
}

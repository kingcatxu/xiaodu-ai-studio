// Offline launcher for the actual browser exporter. Binds to 127.0.0.1, no keys.
// node tools/director/export.mjs .local/cut [--check | --package]
// Input: snapshot.json + <asset_id>.mp4, optional publish.json.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {inspectMP4} from '../../worker/mp4.js';
import {douyinZip} from '../../web/douyin.js';
import {douyinDraft} from '../../web/douyin-data.js';

const root=path.dirname(fileURLToPath(import.meta.url)), web=path.resolve(root,'../../web');
if(!process.argv[2])throw Error('Usage: node tools/director/export.mjs .local/cut [--check | --package]');
const dir=path.resolve(process.argv[2]), out=path.join(dir,'out');
const local=name=>path.join(dir,name), output=name=>path.join(out,name);
const check=process.argv.includes('--check'), packOnly=process.argv.includes('--package');
const readJson=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
const writeJson=(file,obj)=>fs.writeFileSync(file,JSON.stringify(obj,null,2),'utf8');
const files=new Map();
const chrome=[process.env.XIAODU_BROWSER,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>p&&fs.existsSync(p));
if(!chrome)throw Error('Chrome or Edge not installed');
const workspace=path.resolve(root,'../../.local');
if(!dir.startsWith(workspace+path.sep))throw Error('Use a new subdirectory in .local for the film');
fs.mkdirSync(dir,{recursive:true});
if(fs.realpathSync(dir)!==dir||fs.lstatSync(dir).isSymbolicLink())throw Error('Unexpected working directory');
fs.mkdirSync(out,{recursive:true});
if(fs.realpathSync(out)!==out||fs.lstatSync(out).isSymbolicLink())throw Error('Unexpected path');
if(check&&fs.existsSync(local('snapshot.json')))throw Error('Cannot run --check inside a real project');
const source=check?{project:{id:'test',revision:1,name:'连贯性测试',settings:{creator_mode:'simple',content_type:'business_story',story_workflow_version:2},format:'短剧',width:360,height:640,fps:24},assets:[]} :readJson(local('snapshot.json'));
const {project}=source;
const opts=fs.existsSync(local('publish.json'))?readJson(local('publish.json')):{};
const publicity={...douyinDraft(project),...(check?{title:'第一个决定',description:'离线合成检查',coverLines:['三段影像','一次合成']}:{}),...opts};
if(!publicity.description)publicity.description=String(project.script?.body||'').slice(0,180)||publicity.title;
const directorMix=publicity.directorMix===true,originalFrame=directorMix||!!(publicity.landscapeSource||publicity.portraitSource);
let mixLines=[],localExport;
if(directorMix&&!packOnly){
  mixLines=check?[
    {speaker:'owner',emotion:'紧张',text:'等一下，八十六单怎么少了三千二百块？我算了两遍。',action:'账本'},
    {speaker:'accountantChen',emotion:'疑惑',text:'你看这张小票，昨天晚上九点半，你把6,200.50元算到哪儿了？',action:'单据'},
    {speaker:'owner',emotion:'释然',text:'原来先对日期，再看实际到账。可差点冤枉了你！',action:'摊手'}
  ]:readJson(local('lines.json'));
  if(!Array.isArray(mixLines))throw Error('Expected a lines.json array');
  if(check&&publicity.checkShots===16)mixLines=Array.from({length:16},(_,i)=>mixLines[i%3]);
  for(const [number,offset]of Object.entries(publicity.replaceAudio||{})){
    const patch=offset&&typeof offset==='object'&&[offset.from,offset.to,offset.at].every(t=>Number.isFinite(t)&&t>=0)&&offset.from<offset.to;
    if(!/^[1-9]\d*$/.test(number)||Number(number)>mixLines.length||(!patch&&!(Number.isFinite(offset)&&offset>=0)))throw Error('Invalid shot or audio replacement times.');
    const name='ref'+number.padStart(2,'0')+'.mp3';
    if(!check){
      const file=local(name);
      if(fs.lstatSync(file).isSymbolicLink()||!fs.statSync(file).isFile())throw Error('Unexpected reference path');
      files.set('/media/'+name,file);
    }
  }
  // The two hooks only exist in this disposable local copy of the exporter.
  // Keep the site's source, its own branding and all native encode checks intact.
  const anchor='const mixed=await offline.startRendering();check(signal);';
  const src=fs.readFileSync(path.join(web,'cloud-export.js'),'utf8');
  if(src.split(anchor).length!==2)throw Error('Could not locate audio render stage.');
  localExport=src.replace(anchor,anchor+'await window.directorPost.mix(mixed);check(signal);');
  files.set('/score.js',path.join(root,'score.js'));
  files.set('/mix.mjs',path.join(root,'mix.mjs'));
}
const assets=[];
if(!check&&(!packOnly||originalFrame)){
  const videos=project.clips.filter(c=>c.enabled!==false&&c.track==='video').sort((a,b)=>a.start-b.start);
  if(!videos.length||project.scenes?.some(s=>s.media_stale))throw Error('Missing or stale shots');
  let time=0;
  for(const clip of videos){
    if(!/^[\w-]+$/.test(clip.asset_id))throw Error('Unexpected asset ID');
    if(Math.abs(time-clip.start)>.043||!Number.isFinite(clip.duration)||clip.duration<=0)throw Error('Timeline has gap or overlap at '+time);
    time=clip.start+clip.duration;
    const media=source.assets.find(a=>a.id===clip.asset_id);
    if(media?.kind!=='video'||(!clip.native_audio&&media.pipeline_audio!=='native_happywan')||!(clip.volume>0))throw Error('Native sound unavailable for '+clip.id);
    const file=local(media.id+'.mp4');
    if(fs.lstatSync(file).isSymbolicLink()||!fs.statSync(file).isFile())throw Error('Unexpected media path');
    const measured=inspectMP4(fs.readFileSync(file));
    if(!measured.has_audio||measured.duration+.08<Number(clip.in??clip.trim_start??0)+clip.duration)throw Error('Media too short or silent for '+clip.id);
    if(!assets.some(a=>a.id===media.id)){
      const url='/media/clip-'+assets.length+'.mp4';
      files.set(url,file);assets.push({id:media.id,name:media.id,kind:'video',url,pipeline_audio:media.pipeline_audio,width:measured.width,height:measured.height,has_audio:true});
    }
  }
  if(project.clips.some(c=>c.enabled!==false&&c.track==='audio'&&Number(c.volume??1)>0))throw Error('Unexpected additional audio track. Review before mixing.');
  console.log(videos.length+' shots, '+time+'s, all sources with audio');
}
if(packOnly)files.set('/media/finished.mp4',output('video.mp4'));
for(const file of ['vendor/mediabunny.min.mjs','cloud-export.js','effects.js','brand/logo.webp'])files.set('/'+file,path.join(web,file));
files.set('/client.mjs',path.join(root,'browser.mjs'));
const html='<!doctype html><meta charset=utf-8><title>Local export</title><script src="/effects.js"></script><script src="/cloud-export.js"></script>'+(localExport?'<script src="/score.js"></script>':'')+'<script type=module src="/client.mjs"></script>';
const token=randomBytes(20).toString('hex'), written=new Set();
let resolve,reject;
const done=new Promise((res,rej)=>{resolve=res;reject=rej;});
const server=createServer(async(req,res)=>{
  try{
    const url=req.url, origin='http://127.0.0.1:'+server.address().port;
    res.setHeader('Cache-Control','no-store');res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob:; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'");
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');res.setHeader('X-Content-Type-Options','nosniff');
    const stop=(code,msg='')=>{res.writeHead(code);res.end(msg);};
    if(req.headers.host!==origin.slice(7)||(req.headers.origin&&req.headers.origin!==origin))return stop(403);
    if(req.method==='GET'&&url==='/'+token){
      res.setHeader('Content-Type','text/html; charset=utf-8');
      res.setHeader('Set-Cookie','local='+token+'; HttpOnly; SameSite=Strict; Path=/');
      return stop(200,html);
    }
    if(req.headers.cookie!=='local='+token)return stop(403);
    if(req.method==='GET'&&url==='/input'){res.setHeader('Content-Type','application/json');return stop(200,JSON.stringify({project,assets,actors:[],check,packOnly,publicity,mixLines}));}
    if(req.method==='GET'&&url==='/cloud-export.js'&&localExport){res.setHeader('Content-Type','text/javascript; charset=utf-8');return stop(200,localExport);}
    if(req.method==='GET'&&files.has(url)){
      const file=files.get(url),mime={'.mp3':'audio/mpeg','.webp':'image/webp','.mp4':'video/mp4','.js':'text/javascript','.mjs':'text/javascript'}[path.extname(file)];
      res.setHeader('Content-Type',mime);res.setHeader('Content-Length',String(fs.statSync(file).size));
      fs.createReadStream(file).on('error',e=>res.destroy(e)).pipe(res);return;
    }
    if(req.method!=='POST'||req.headers.origin!==origin)return stop(404);
    const name=url.slice(1);
    const max={'video.mp4':96,'metadata.json':.1,'portrait.jpg':5,'landscape.jpg':5,'sheet.jpg':15,'qc.json':.5,'audio.wav':20,'status':.01,'error':.01,'done':.01,'subtitles.srt':.5,'mix.json':1}[name]||0;
    if(!max||Number(req.headers['content-length'])>max*1048576)return stop(413);
    const chunks=[];let length=0;
    for await(const b of req){length+=b.length;if(length>max*1048576)return stop(413);chunks.push(b);}
    const data=Buffer.concat(chunks);
    if(name==='status')console.log(data.toString().slice(0,170));
    else if(name==='error')reject(Error(data.toString().slice(0,800)));
    else if(name==='done')resolve();
    else{
      if(written.has(name)||!data.length||packOnly&&['video.mp4','metadata.json'].includes(name))return stop(409);
      fs.writeFileSync(output(name),data);written.add(name);
    }
    return stop(200,'ok');
  }catch(e){reject(e);res.destroy();}
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const profile=fs.mkdtempSync(path.join(out,'chrome-'));
const child=spawn(chrome,['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--disable-sync','--disable-default-apps','--disable-renderer-backgrounding','--disable-background-timer-throttling','--disable-component-update','--disable-translate','--disable-breakpad','--disable-client-side-phishing-detection','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+profile,'http://127.0.0.1:'+server.address().port+'/'+token],{windowsHide:true,stdio:'ignore'});
child.on('error',reject);child.on('exit',code=>reject(Error('Renderer ended early '+code)));
const timer=setTimeout(()=>reject(Error('Timed out waiting for offline encoder')),30*60*1000);
try{
  await done;
  for(const file of ['portrait.jpg','landscape.jpg','sheet.jpg','qc.json',...(packOnly?[]:['video.mp4','metadata.json']),...(localExport?['subtitles.srt','mix.json']:[])])if(!written.has(file))throw Error('Missing output '+file);
  const video=fs.readFileSync(output('video.mp4')), metadata=readJson(output('metadata.json')), actual=inspectMP4(video), qc=readJson(output('qc.json'));
  if(!actual.has_audio||Math.abs(actual.duration-metadata.duration)>.045||actual.width!==metadata.width||actual.height!==metadata.height||actual.video_frames!==metadata.render_stats.encoded_video_frames||Math.abs(actual.audio_duration-actual.duration)>.15)throw Error('Container verification failed: '+JSON.stringify(actual));
  if(qc.clips.some(c=>c.peak<.00001))throw Error('Silent shot detected. Check qc.json.');
  const covers={portrait:{bytes:fs.readFileSync(output('portrait.jpg')),width:1080,height:1440},landscape:{bytes:fs.readFileSync(output('landscape.jpg')),width:1440,height:1080}};
  const topicText=publicity.topicText||publicity.topics.join(' '), {title,description}=publicity;
  const blob=douyinZip({video,covers,title,description,topicText});
  fs.writeFileSync(output('douyin.zip'),new Uint8Array(await blob.arrayBuffer()));
  const stamp={project_id:project.id,expected_revision:project.revision,actual,bytes:video.length,zip_bytes:blob.size,sha256:(await import('node:crypto')).createHash('sha256').update(video).digest('hex')};
  writeJson(output('report.json'),stamp);console.log(JSON.stringify(stamp));
}finally{
  clearTimeout(timer);server.close();server.closeAllConnections();
  await new Promise(r=>setTimeout(r,350));if(child.exitCode==null)child.kill();
  // A disposable profile can outlive an abruptly closed helper. Only remove
  // the exact fresh directory created here after all browser processes exit.
  if(path.dirname(profile)===out&&/^chrome-[a-zA-Z0-9]{6}$/.test(path.basename(profile))&&fs.realpathSync(profile)===profile&&!fs.lstatSync(profile).isSymbolicLink()){
    try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:450});}catch{console.warn('Chrome profile still in use:',path.basename(profile));}
  }
}

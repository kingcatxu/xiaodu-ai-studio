import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {runInNewContext} from 'node:vm';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudReplay} from '../worker/replay.js';

const window={};
runInNewContext(readFileSync(new URL('../web/replay-example.js',import.meta.url),'utf8'),{window});
const sample=structuredClone(window.ReplayExample);
const origin='https://studio.test';
function board(){
  const {id,title,caption,sourceTitle,sourceCaption,lines}=sample;
  return {title,caption,request_id:'board_41taxcreditTest',
    source:{id,kind:'chapters',title:sourceTitle,seconds:185,caption:sourceCaption},
    lines:lines.map(([start,end,text,action,visual,sound,at])=>({actor_id:'xiaodu',start,end,text,action,visual,sound,at}))};
}
async function fixture(t,user={id:'root',role:'admin',username:'xiaodu'}){
  // In-memory SQLite still uses a filesystem bucket. Match the standalone
  // server by giving every workspace its own bucket.
  const root=resolve(tmpdir()),directory=await mkdtemp(join(root,'replay-board-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{
    env.DB.close();
    assert.equal(dirname(resolve(directory)),root);
    await rm(directory,{recursive:true,force:true});
  });
  env.XIAODU_STANDALONE=true;env.XIAODU_USER={...user,enabled:true};
  async function call(path,input,expected=200,from=origin){
    const request=new Request(origin+'/api/'+path,{method:input?'POST':'GET',
      headers:{origin:from,'content-type':'application/json'},body:JSON.stringify(input)});
    const response=await CloudAPI.handle(request,env,{});
    const result=await response.json();
    assert.equal(response.status,expected,result.detail);
    assert.equal(response.headers.get('cache-control'),'no-store');
    return result;
  }
  const save=(data,from)=>call('reference-board',data,201,from);
  const load=id=>call('projects/'+id);
  const approve=(project,updates={})=>call('projects/'+project.id+'/simple-prepare',{
    expected_revision:project.revision,accept_script:true,delegate_visuals:true,...updates});
  const source=(status='verified',url=sample.sources[0])=>call('knowledge',{
    title:'测试依据 · 纳税缴费信用管理办法',url,content:sample.basis,region:'全国',status,effective_date:'2025-07-01'
  },201);
  return {env,save,load,approve,source};
}

function checkShots(p,b){
  assert.equal(p.name,b.title);
  assert.equal(p.format,'口播');
  assert.equal(p.settings.presenter_actor_id,'xiaodu');
  assert.equal(p.settings.generation_scope,'scenes');
  assert.equal(p.settings.planned_duration,185);
  assert.equal(p.settings.brand_ai_label,false);
  assert.equal(p.settings.auto_caption,false);
  assert.equal(p.script.body,b.lines.map(l=>l.actor_id+'：'+l.text).join('\n'));
  assert.deepEqual(p.script.replay,{version:1,source:b.source,caption:b.caption,spans:b.lines.map(l=>[l.start,l.end])});
  assert.equal(p.scenes.length,18);
  assert.equal(p.scenes.reduce((s,v)=>s+v.duration,0),185);
  const plan=p.settings.effects_plan;
  assert.equal(plan.duration,185);assert.equal(plan.scenes.length,18);
  for(const [i,l] of b.lines.entries()){
    const scene=p.scenes[i],entry=plan.scenes[i];
    assert.equal(scene.text,l.text);
    assert.equal(scene.actor_id,l.actor_id);
    assert.equal(scene.duration,l.end-l.start);
    for(const d of [scene.direction,p.script.scene_directions[i]]){
      assert.equal(d.action,l.action);
      assert.deepEqual(d.reference_fx,{visual:l.visual,sound:l.sound,at:l.at});
    }
    assert.equal(entry.scene_id,scene.id);
    assert.equal(entry.start,l.start);assert.equal(entry.duration,l.end-l.start);
    const effects=entry.effects.filter(e=>e.scope==='reference');
    assert.deepEqual(effects.map(e=>e.kind),[l.visual,l.sound].filter(k=>k!=='none'));
    for(const effect of effects){
      assert.equal(effect.at,l.at);
      assert.equal(effect.delivery,'export');
      assert.equal(effect.explicit,true);
    }
  }
}

async function uploadFilm(env,metadata,status=201){
  const form=new FormData();
  form.set('file',new File([readFileSync(new URL('../web/overlays/clue.mp4',import.meta.url))],'演绎版.mp4',{type:'video/mp4'}));
  form.set('metadata',JSON.stringify(metadata));
  const response=CloudAPI.handle(new Request(origin+'/api/assets/upload',{method:'POST',headers:{origin},body:form}),env,{});
  if(status!==201)return assert.rejects(response,{status});
  const r=await response;
  assert.equal(r.status,201);return r.json();
}
const deleteAsset=(env,id)=>CloudAPI.handle(new Request(origin+'/api/assets/'+id,{method:'DELETE',headers:{origin}}),env,{});

test('复拍片只关联当前空间和保存时的作品版本，不生成收费任务',async t=>{
  const {save,env,load}=await fixture(t),p=await load((await save(board())).id);
  const info={reference_project_id:p.id,reference_shots:[1,9,13,18]};
  await uploadFilm(env,{...info,reference_project_id:'project_somewhere_else'},404);
  await uploadFilm(env,{...info,reference_revision:p.revision+1},409);
  const film=await uploadFilm(env,info);
  assert.equal(film.reference_revision,p.revision);
  assert.equal(film.reference_project_id,p.id);
  assert.deepEqual(film.reference_shots,info.reference_shots);
  assert.deepEqual(await CloudDB.list(env,'jobs'),[]);
  assert.deepEqual(await load(p.id),p);
});

test('复拍成片不能在素材库误删，包含兼容旧版及回收站作品，普通上传仍可删除',async t=>{
  const {save,env,load}=await fixture(t),p=await load((await save(board())).id);
  const film=await uploadFilm(env,{reference_project_id:p.id,reference_revision:p.revision});
  await assert.rejects(deleteAsset(env,film.id),{status:409,message:/复拍作品的成片/});
  const old=await CloudDB.get(env,'assets',film.id);
  delete old.reference_revision;
  await CloudDB.put(env,'assets',old);
  await CloudDB.setProjectDeleted(env,p.id,p.revision,true);
  await assert.rejects(deleteAsset(env,film.id),{status:409});
  await uploadFilm(env,{reference_project_id:p.id},410);
  await CloudDB.setProjectDeleted(env,p.id,p.revision,false);
  assert.equal((await CloudDB.get(env,'assets',film.id)).reference_project_id,p.id);
  assert.ok(await env.BUCKET.head(old._object_key));
  const plain=await uploadFilm(env,{});
  assert.equal((await deleteAsset(env,plain.id)).status,200);
  assert.equal(await CloudDB.get(env,'assets',plain.id),null);
});

test('上传复拍成片中途改稿、移除作品都拒绝登记并回收新文件，原成片不受影响',async t=>{
  for(const trash of [false,true]){
    const {save,env,load}=await fixture(t),p=await load((await save(board())).id);
    const info={reference_project_id:p.id,reference_revision:p.revision};
    const old=await uploadFilm(env,info),put=env.BUCKET.put.bind(env.BUCKET);
    let attempted;
    env.BUCKET.put=async(key,...args)=>{
      const result=await put(key,...args);
      attempted=key;
      if(trash)await CloudDB.setProjectDeleted(env,p.id,p.revision,true);
      else await CloudDB.updateProject(env,p.id,{name:'重新改稿'},p.revision);
      return result;
    };
    await uploadFilm(env,info,409);
    assert.ok(attempted);
    assert.equal(await env.BUCKET.head(attempted),null);
    assert.ok(await env.BUCKET.head(old.url.slice('/media/'.length)));
    assert.deepEqual((await CloudDB.list(env,'assets')).filter(a=>a.reference_project_id===p.id).map(a=>a.id),[old.id]);
  }
});

test('第 13 集示例从原稿到导出计划保留全部 18 镜、185 秒、台词、动作和声画时间',async t=>{
  const {save,load,env}=await fixture(t),b=board();
  assert.equal(b.source.id,'7724990645533756723');
  assert.deepEqual(sample.chapters.map(c=>c[0]),[0,28,120,174]);
  const prepared=CloudReplay.prepare(b);
  assert.equal(prepared.settings.content_type,'knowledge_explainer');
  const receipt=await save(b);
  assert.equal(receipt.count,18);
  checkShots(await load(receipt.id),b);
  assert.deepEqual(await CloudDB.list(env,'jobs'),[]);
});

test('重复提交和并发重试只建一个作品，换过正文、说明、角色或特效的同号请求不能覆盖',async t=>{
  const {save,load,env}=await fixture(t),b=board();
  const [a,copy]=await Promise.all([save(b),save(structuredClone(b))]);
  assert.deepEqual(copy,a);
  const reversed=Object.fromEntries(Object.entries(b.source).reverse());
  assert.deepEqual(await save({...b,source:reversed}),a,'字段顺序不应改变同一请求的结果');
  const before=await load(a.id);
  for(const patch of [{text:'改动台词。'},{actor_id:'owner'},{action:'动作改变。'},{sound:'none'},{visual:'none'},{at:.24},{end:7}]){
    const diff=board();Object.assign(diff.lines[0],patch);
    await assert.rejects(save(diff),{status:409});
  }
  for(const diff of [{title:'改名'},{caption:'新说明'},{source:{...b.source,caption:'另一条作品说明'}}])
    await assert.rejects(save({...b,...diff}),{status:409});
  assert.deepEqual(await save(b),a);
  assert.equal((await CloudDB.list(env,'projects')).length,1);
  const after=await load(a.id);
  assert.deepEqual(after.scenes,before.scenes);assert.deepEqual(after.script,before.script);
});

test('账号空间内按实际演员保存，不能跨公司取演员、知识或作品，允许自己的多角色分镜',async t=>{
  const admin=await fixture(t),other=await fixture(t,{id:'b'.repeat(32),role:'user',username:'demo',company:'示例乙'});
  const basis=await admin.source();
  const b=board();b.lines[0].actor_id='policeShen';
  const first=await admin.save(b);
  await assert.rejects(other.load(first.id),{status:404});
  const firstFilm=await uploadFilm(admin.env,{reference_project_id:first.id});
  await uploadFilm(other.env,{reference_project_id:first.id},404);
  await assert.rejects(deleteAsset(other.env,firstFilm.id),{status:404});
  await assert.rejects(CloudAPI.handle(new Request(origin+firstFilm.url),other.env,{}),{status:404});
  await assert.rejects(other.save(b),{status:400});
  await assert.rejects(other.save({...board(),source_ids:[basis.id]}),{status:400});
  assert.deepEqual(await CloudDB.list(other.env,'projects'),[]);
  const local=board();local.lines[0].actor_id='guestSong';
  const second=await other.save(local),p=await other.load(second.id);
  assert.equal(p.format,'短剧');
  assert.equal(p.scenes[0].actor_id,'guestSong');
  assert.equal((await admin.load(first.id)).scenes[0].actor_id,'policeShen');
});

test('拒绝越权参数、非法时间、注入媒体或扩展字段及跨站提交，失败不留空作品',async t=>{
  const {save,env}=await fixture(t),b=board();
  for(const patch of [{user_id:'foreign'},{space:'other'},{settings:{brand_ai_label:true}},{voice_id:'fake'},
    {request_id:'bad'},{approval:true},{source_ids:['missing']},{lines:[]},{lines:Array(61).fill(b.lines[0])},
    {source:{...b.source,seconds:-1}},{source:{...b.source,id:Number(b.source.id)}},
    {source:{...b.source,kind:'verified'}},{source:{...b.source,video_url:'https://example.com/v.mp4'}}])
    await assert.rejects(save({...b,...patch}),{status:400});
  for(const patch of [{start:-1},{start:'0'},{start:8},{end:0},{end:8.01},{end:601},{at:-.01},{at:1.01},
    {at:'0'},{actor_id:'空 格'},{actor_id:'foreign'},{text:'https://example.com'},{action:' '},
    {reference_fx:{}},{sound:'music'},{visual:'brand_mark'},{audio:'data:audio/wav;base64,AQID'}]){
    const diff=board();Object.assign(diff.lines[0],patch);
    await assert.rejects(save(diff),{status:400});
  }
  await assert.rejects(save(b,'https://other.example'),{status:403});
  assert.deepEqual(await CloudDB.list(env,'projects'),[]);
  assert.deepEqual(await CloudDB.list(env,'jobs'),[]);
});

test('45 秒单镜和原长 1 秒容差的边界，超过即拒绝而不静默截断',async t=>{
  const {save,env}=await fixture(t),b=board();
  const single=(start,end)=>({...b,lines:[{...b.lines[0],start,end}]});
  for(const data of [single(0,45.1),single(174,186.1)]){
    assert.throws(()=>CloudReplay.prepare(data),{status:400});
    await assert.rejects(save(data),{status:400});
  }
  assert.deepEqual(await CloudDB.list(env,'projects'),[]);
  assert.equal(CloudReplay.prepare(single(0,45)).settings.planned_duration,45);
  assert.deepEqual(CloudReplay.prepare(single(174,186)).script.replay.spans,[[174,186]]);
});

test('税务讲解缺依据、未核验或非政府链接时不能通过制作确认',async t=>{
  const {save,load,source,approve}=await fixture(t);
  const unverified=await source('unverified'),unofficial=await source('verified','https://example.com/rule');
  for(const [i,source_ids] of [[],[unverified.id],[unofficial.id]].entries()){
    const {id}=await save({...board(),request_id:'board_checkSource'+i,source_ids});
    await assert.rejects(approve(await load(id)),{status:422});
  }
});

test('模拟在当前空间核验政府依据后，simple-prepare 仅批准文案及委托分镜，不重写选角与特效',async t=>{
  const {save,load,env,source,approve}=await fixture(t);
  const b=board();b.source_ids=[(await source()).id];
  const {id}=await save(b),before=await load(id);
  await assert.rejects(approve(before,{accept_script:false}),{status:400});
  await assert.rejects(approve(before,{expected_revision:before.revision+1}),{status:409});
  const ready=await approve(before);
  checkShots(ready,b);
  assert.deepEqual(ready.script.source_ids,b.source_ids);
  assert.deepEqual(ready.scenes,before.scenes);
  assert.deepEqual(ready.workflow.stages.script.mode,'user_confirmed');
  assert.equal(ready.workflow.stages.storyboard.mode,'delegated');
  assert.notEqual(ready.workflow.stages.final.status,'approved');
  assert.deepEqual(await CloudDB.list(env,'jobs'),[]);
});

test('其他作品从带时间的字幕和音效识别结果排镜，保存时不用示例内容替换原话',async t=>{
  const {save,load}=await fixture(t);
  const scope={window:{ReplayExample:sample},URL};
  runInNewContext(readFileSync(new URL('../web/replay.js',import.meta.url),'utf8'),scope);
  const {example,parse,assemble,align}=scope.window.ReplayStudio;
  assert.ok(example('https://www.douyin.com/user/test?from_tab_name=main&modal_id='+sample.id));
  const id='7722536841794161960';
  assert.equal(example('https://www.douyin.com/user/test?modal_id='+id),false);
  const raw='1\n00:00:00,000 --> 00:00:03,000\n先拿一张纸。\n\n2\n00:00:03,000 --> 00:00:07,000\n现在，按下快门！';
  const shots=[{start:0,end:3},{start:3,end:7}];
  const lines=align(assemble(parse(raw),7,'xiaodu'),{shots,cuts:[3],peaks:[],flashes:[3.5]},
    ['从桌面拿纸','转向相机'],[{at:1.5,text:'翻纸声'},{at:4,text:'快门声'}]);
  const data={request_id:'board_otherFilm41',title:'另一份稿件',caption:'本期介绍',
    source:{id,kind:'subtitles',title:'取景练习',seconds:7,caption:'参考说明'},lines};
  const receipt=await save(data),project=await load(receipt.id);
  assert.deepEqual(project.scenes.map(s=>[s.text,s.direction.action,s.direction.reference_fx.sound,s.direction.reference_fx.at]),
    [['先拿一张纸。','从桌面拿纸','paper',.5],['现在，按下快门！','转向相机','shutter',.25]]);
  assert.equal(project.scenes[1].direction.reference_fx.visual,'light_flash');
  assert.equal(project.script.replay.caption,'本期介绍');
  assert.equal(project.script.replay.source.caption,'参考说明');
  assert.doesNotMatch(project.script.body,/纳税人/);
});

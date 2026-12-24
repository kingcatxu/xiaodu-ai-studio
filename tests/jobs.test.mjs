import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';

async function fixture(t) {
  const directory=await mkdtemp(join(tmpdir(),'xiaodu-jobs-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  await CloudDB.ensureSeed(env);
  return env;
}
function request(path,data,method='POST') {return new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(data)});}
async function api(env,path,data,method='POST'){const response=await CloudAPI.handle(request(path,data,method),env,{});assert.ok(response);let value=await response.json();if(path==='/api/jobs'&&method==='POST')value=await drive(env,value);return value;}
async function rawJob(env,payload){return (await CloudAPI.handle(request('/api/jobs',payload),env,{})).json();}
async function advance(env,id){return (await CloudAPI.handle(request(`/api/jobs/${id}/advance`,{}),env,{})).json();}
async function drive(env,job){for(let i=0;i<40&&['queued','running'].includes(job.status);i++){job=await advance(env,job.id);}return job;}
async function makeProject(env,name='测试项目') {const p=CloudDB.createProject(name,'情景剧');p.settings={...p.settings,video_engine:'happywan',happywan_mode:'audio_track',auto_caption:false,show_title:false};return CloudDB.put(env,'projects',p);}
async function bSceneProject(env){const source=await CloudDB.get(env,'projects','project_demo');const p=await makeProject(env,source.name);p.script=structuredClone(source.script);p.scenes=structuredClone(source.scenes);for(const scene of p.scenes){delete scene.audio_asset_id;delete scene.audio_duration;}return CloudDB.put(env,'projects',p);}
async function storedLegacyVideoJob(env,project,providerId){const scene=project.scenes[0],model='doubao-seedance-2-5-test';const configTag=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('https://ark.cn-beijing.volces.com/api/v3|'+model+'|test-video')))));return CloudDB.put(env,'jobs',{id:CloudDB.uid('job'),project_id:project.id,project_revision:project.revision,kind:'video',options:{scene_id:scene.id,video_engine:'ark'},status:'queued',progress:0,step_index:0,steps:[{kind:'video',status:'pending'},{kind:'assemble',status:'pending'}],_draft:structuredClone(project),_media:{voice:{},video:{[scene.id]:{id:providerId,status:'pending',model,config_tag:configTag,requested_duration:4,polled_at:0}}},provider_tasks:[{id:providerId,scene_id:scene.id,status:'pending'}]});}
function storedZipEntries(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),decoder=new TextDecoder(),entries=new Map();
  for(let offset=0;offset+30<=bytes.length&&view.getUint32(offset,true)===0x04034b50;){
    assert.equal(view.getUint16(offset+8,true),0,'test package uses uncompressed stored entries');
    const length=view.getUint32(offset+18,true),nameLength=view.getUint16(offset+26,true),extraLength=view.getUint16(offset+28,true),start=offset+30+nameLength+extraLength;
    entries.set(decoder.decode(bytes.subarray(offset+30,offset+30+nameLength)),decoder.decode(bytes.subarray(start,start+length)));offset=start+length;
  }
  return entries;
}

test('settings encrypt API keys, mask API responses, retain blank values and clear explicitly',async t=>{
  const env=await fixture(t),secret='test-only-key-not-valid';
  const first=await api(env,'/api/settings',{llm:{model:'test-model',api_key:secret}},'PATCH');
  assert.equal(first.llm.api_key,'');assert.equal(first.llm.api_key_configured,true);assert.equal(first.capabilities.llm.configured,true);
  const stored=await CloudDB.get(env,'settings','workspace');assert.ok(stored.secrets.ciphertext);assert.ok(!JSON.stringify(stored).includes(secret));
  const blank=await api(env,'/api/settings',{llm:{api_key:''}},'PATCH');assert.equal(blank.llm.api_key_configured,true);
  const cleared=await api(env,'/api/settings',{llm:{api_key_clear:true}},'PATCH');assert.equal(cleared.llm.api_key_configured,false);assert.equal(cleared.capabilities.llm.configured,false);
  assert.equal(JSON.stringify(await CloudDB.get(env,'settings','workspace')).includes(secret),false);
});

test('credential paste normalization preserves existing keys and rejects placeholders atomically without revealing secrets',async t=>{
  const env=await fixture(t),secret='private-test-key';await api(env,'/api/settings',{llm:{model:'test-model',api_key:`  "Authorization: Bearer ${secret}"  `}},'PATCH');let calls=0;
  fakeProviders(t,{verify:async(section,config)=>{calls++;assert.equal(config.api_key,secret);return {ok:true,level:'generation',network_tested:true};}});
  await api(env,'/api/settings',{llm:{api_key:'   '}},'PATCH');const result=await api(env,'/api/settings/test',{provider:'llm'});assert.equal(result.ok,true);assert.equal(calls,1);assert.equal(JSON.stringify(result).includes(secret),false);
  const before=await CloudDB.get(env,'settings','workspace');
  for(const value of ['********','Bearer abc def','abc\u0000def'])await assert.rejects(api(env,'/api/settings',{llm:{model:'must-not-change',api_key:value}},'PATCH'),error=>error.status===400&&error.provider_code==='invalid_credential_format');
  assert.deepEqual(await CloudDB.get(env,'settings','workspace'),before);
  env.XIAODU_LLM_API_KEY='********';const invalid=await api(env,'/api/settings/test',{provider:'llm'});assert.equal(invalid.ok,false);assert.equal(invalid.network_tested,false);assert.equal(invalid.level,'configuration');assert.equal(invalid.provider_code,'invalid_credential_format');assert.equal(invalid.credential_diagnostics.masked_placeholder,true);assert.equal(calls,1);assert.equal(JSON.stringify(invalid).includes(secret),false);assert.equal(JSON.stringify(invalid).includes('********'),false);
  assert.deepEqual(await CloudDB.get(env,'settings','workspace'),before);
});

test('B services expose honest readiness while the legacy video adapter is retired',async t=>{
  const env=await fixture(t);
  const s=await api(env,'/api/settings',{tts:{api_key:'test-tts'},video:{model:'test-video',api_key:'test-video'}},'PATCH');
  assert.equal(s.tts.api_key_configured,true);assert.equal(s.capabilities.tts.configured,true);assert.equal(s.capabilities.video.configured,true);assert.equal(s.capabilities.video.supported,false);assert.deepEqual(s.capabilities.happywan.modes,['audio_track']);
  assert.equal(s.capabilities.tts.verified,undefined);assert.equal(s.capabilities.ffmpeg,false);assert.equal(s.capabilities.browser_export,true);assert.equal(s.capabilities.scheduler,false);
  await assert.rejects(api(env,'/api/settings',{llm:{base_url:'https://127.0.0.1/api'}},'PATCH'),e=>e.status===400);
  await assert.rejects(api(env,'/api/settings',{llm:{base_url:'https://random-provider.example/api'}},'PATCH'),e=>e.status===400);
});

test('manual dialogue can be split and reviewed while the removed template route is rejected',async t=>{
  const env=await fixture(t),p=await makeProject(env);
  await assert.rejects(api(env,'/api/jobs',{kind:'script',project_id:p.id,options:{mode:'local'}}),e=>e.status===410);
  const script={...p.script,body:'店主：今天先核对这一笔退款记录。\n小都：把同一笔订单和结算单逐项对应。',mode:'manual'};
  await CloudDB.updateProject(env,p.id,{script},1);
  const storyboard=await api(env,'/api/jobs',{kind:'storyboard',project_id:p.id,options:{duration:30}});
  assert.equal(storyboard.status,'completed');const p3=await CloudDB.get(env,'projects',p.id);
  assert.equal(p3.revision,3);assert.equal(p3.scenes.length,4);assert.ok(p3.clips.filter(c=>c.track==='text').every(c=>c.enabled===false));
  const review=await api(env,'/api/jobs',{kind:'review',project_id:p.id,options:{}});
  assert.equal(review.result.review.project_revision,3);assert.equal(review.result.review.status,'pending');
});

test('AI responses commit only to the input revision and cannot overwrite concurrent edits',async t=>{
  const env=await fixture(t),p=await makeProject(env);
  await api(env,'/api/settings',{llm:{model:'test-model',api_key:'test-only-key'}},'PATCH');
  const previousFetch=globalThis.fetch;t.after(()=>{globalThis.fetch=previousFetch;});let calls=0;
  globalThis.fetch=async(url,options)=>{calls++;assert.equal(url,'https://ark.cn-beijing.volces.com/api/v3/chat/completions');assert.equal(options.redirect,'manual');await CloudDB.updateProject(env,p.id,{name:'并发修改保留'},1);return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({title:'AI 草稿',hook:'小都：大家好，我是小都。',body:'小都：先把这次事情发生的经过完整讲清楚。',cta:'小都：关注小都，企业经营不迷路。',source_ids:[]})}}]}),{headers:{'content-type':'application/json'}});};
  const job=await api(env,'/api/jobs',{kind:'script',project_id:p.id,options:{mode:'ai'}});
  assert.equal(calls,1);assert.equal(job.status,'failed');assert.equal(job.diagnostics.revision_conflict,true);assert.equal(job.diagnostics.expected_revision,1);
  const retained=await CloudDB.get(env,'jobs',job.id);assert.match(retained._draft.script.body,/完整讲清楚/);assert.equal(retained.step_index,1,'generated text is recoverable before the local storyboard step');
  const current=await CloudDB.get(env,'projects',p.id);assert.equal(current.name,'并发修改保留');assert.equal(current.script.body,'');assert.equal(current.revision,2);
});

test('model failures and invented source IDs create failed jobs without altering project',async t=>{
  const env=await fixture(t),p=await makeProject(env);await api(env,'/api/settings',{llm:{model:'test-model',api_key:'test-only-key'}},'PATCH');
  const previousFetch=globalThis.fetch;t.after(()=>{globalThis.fetch=previousFetch;});
  globalThis.fetch=async()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({title:'Bad source',body:'文案',source_ids:['not-in-knowledge']})}}]}));
  const bad=await api(env,'/api/jobs',{kind:'script',project_id:p.id,options:{mode:'ai'}});assert.equal(bad.status,'failed');assert.match(bad.error,/不存在/);assert.equal((await CloudDB.get(env,'projects',p.id)).revision,1);
  globalThis.fetch=async()=>new Response(JSON.stringify({error:{message:'Invalid test-only-key credential'}}),{status:403});
  const denied=await api(env,'/api/jobs',{kind:'script',project_id:p.id,options:{mode:'ai'}});assert.equal(denied.status,'failed');assert.equal(denied.diagnostics.provider_status,'403');assert.equal(JSON.stringify(denied).includes('test-only-key'),false);
});

test('review blocks unsupported policy claims and detects expired knowledge sources',async t=>{
  const env=await fixture(t),p=await makeProject(env);
  p.script={body:'这个税率是 3%，一律适用。',source_ids:[]};
  const report=await CloudJobs.checkProject(p,env);assert.equal(report.blocking,true);assert.ok(report.findings.some(x=>x.code==='CLAIM_WITHOUT_SOURCE'));
  await CloudDB.put(env,'knowledge',{id:'expired',title:'过期资料',content:'测试条目',status:'verified',expiry_date:'2001-01-01'});p.script.source_ids=['expired'];
  const expired=await CloudJobs.checkProject(p,env);assert.ok(expired.findings.some(x=>x.code==='SOURCE_DATE'));assert.equal(expired.blocking,true);
});

test('review recognizes actual audible native video and keeps warnings for muted, disabled or ordinary video',async t=>{
  const env=await fixture(t),p=CloudDB.createProject('原声审核','情景剧');p.script.body='先核对退款记录。';
  p.scenes=[{id:'scene-native',actor_id:'xiaodu',text:'先核对退款记录。',duration:5,asset_id:'native-video'}];
  const asset={id:'native-video',kind:'video',has_audio:true,pipeline_audio:'native_happywan'};
  const clip={id:'clip-native',track:'video',asset_id:'native-video',start:0,duration:5,volume:1,enabled:true,native_audio:true};
  const check=async(assetChanges={},clipChanges={},extra={})=>{
    const report=await CloudJobs.checkProject({...p,clips:[{...clip,...clipChanges}],...extra},env,{actors:[{id:'xiaodu'}],assets:[{...asset,...assetChanges},{id:'voice',kind:'audio'}],knowledge:[]});
    return report.findings.some(item=>item.code==='NO_VOICE');
  };
  assert.equal(await check(),false);
  assert.equal(await check({}, {native_audio:false}),false,'asset native-audio marker is sufficient');
  assert.equal(await check({pipeline_audio:'separate_fixed_voice'}),false,'explicit enabled native video is audible');
  assert.equal(await check({}, {volume:0}),true);assert.equal(await check({}, {enabled:false}),true);
  assert.equal(await check({has_audio:false}),true);assert.equal(await check({has_audio:undefined}),true);
  assert.equal(await check({pipeline_audio:'separate_fixed_voice'}, {native_audio:false}),true,'ordinary Seedance original audio is not mixed automatically');
  assert.equal(await check({}, {track:'audio',asset_id:'voice',volume:1}),false);
  assert.equal(await check({}, {track:'audio',asset_id:'voice',volume:0},{scenes:[{...p.scenes[0],audio_asset_id:'voice'}]}),true,'a muted timeline does not fall back to scene audio');
  assert.equal(await check({}, {track:'audio',asset_id:'voice',enabled:false}),true);
});

test('documents package is a real ZIP with expected project and subtitle files',async t=>{
  const env=await fixture(t),p=await CloudDB.get(env,'projects','project_demo');
  const job=await api(env,'/api/jobs',{kind:'package',project_id:p.id,options:{}});assert.equal(job.status,'completed');assert.equal(job.result.downloads.length,3);
  const srt=job.result.downloads.find(x=>x.name.endsWith('.srt')),z=job.result.downloads.find(x=>x.name.endsWith('.zip'));
  const srtObject=await env.BUCKET.get(srt.url.slice('/media/'.length));const content=await srtObject.text();assert.match(content,/00:00:00,000 --> 00:00:04,000/);assert.match(content,/我是小都/);
  const object=await env.BUCKET.get(z.url.slice('/media/'.length)),zip=new Uint8Array(await object.arrayBuffer());assert.deepEqual([...zip.slice(0,4)],[0x50,0x4b,3,4]);assert.match(new TextDecoder().decode(zip),/工程\.json/);assert.match(new TextDecoder().decode(zip),/说明\.txt/);
  const end=new DataView(zip.buffer,zip.length-22);assert.equal(end.getUint32(0,true),0x06054b50);assert.equal(end.getUint16(10,true),7);
  const entries=storedZipEntries(zip),brand=JSON.parse(entries.get('品牌档案.json')),draft=JSON.parse(entries.get('发布文案草稿.json'));assert.equal(brand.company.name,'深圳市子都信息咨询有限公司');assert.equal(draft.status,'prepared_only');assert.equal(draft.publish_enabled,false);assert.equal(draft.publishing_performed,false);
});

test('HappyWan package exports disabled estimated captions as a named nonempty draft without altering the project',async t=>{
  const env=await fixture(t),p=await CloudDB.get(env,'projects','project_demo');
  p.settings={...p.settings,video_engine:'happywan',caption_timing:'estimated',auto_caption:false};
  p.clips=p.clips.map(c=>c.track==='text'?{...c,enabled:false,timing_source:'script_estimate'}:c);
  p.clips.push({id:'unrelated-hidden-note',track:'text',start:0,duration:1,text:'不要混入的隐藏文案',enabled:false});
  await CloudDB.put(env,'projects',p);const before=JSON.stringify(await CloudDB.get(env,'projects',p.id));
  let calls=0;const previous=globalThis.fetch;globalThis.fetch=async()=>{calls++;throw new Error('document export must not call a model');};t.after(()=>{globalThis.fetch=previous;});
  const job=await api(env,'/api/jobs',{kind:'package',project_id:p.id,options:{}});assert.equal(job.status,'completed',job.error);
  const subtitle=job.result.downloads.find(x=>x.name.endsWith('_字幕草稿_待校准.srt'));
  assert.ok(subtitle);assert.match(subtitle.url,/subtitles_draft\.srt$/);
  const content=await(await env.BUCKET.get(subtitle.url.slice('/media/'.length))).text();
  assert.ok(content.length>0);assert.match(content,/00:00:00,000 --> 00:00:04,000/);assert.match(content,/我是小都/);assert.doesNotMatch(content,/不要混入的隐藏文案/);
  const zipDownload=job.result.downloads.find(x=>x.name.endsWith('.zip')),object=await env.BUCKET.get(zipDownload.url.slice('/media/'.length)),entries=storedZipEntries(new Uint8Array(await object.arrayBuffer()));
  assert.equal(entries.get('字幕草稿_待校准.srt'),content);assert.equal(entries.has('字幕.srt'),false);assert.match(entries.get('说明.txt'),/按剧本估算/);assert.match(entries.get('说明.txt'),/未做 ASR/);
  const snapshot=JSON.parse(entries.get('工程.json')).project;assert.equal(snapshot.settings.auto_caption,false);assert.ok(snapshot.clips.filter(c=>c.track==='text').every(c=>c.enabled===false));
  assert.equal(JSON.stringify(await CloudDB.get(env,'projects',p.id)),before);assert.equal(calls,0);
});

test('a normal project without enabled captions creates neither an empty SRT file nor a download link',async t=>{
  const env=await fixture(t),p=await CloudDB.get(env,'projects','project_demo');
  p.clips=p.clips.map(c=>c.track==='text'?{...c,enabled:false}:c);await CloudDB.put(env,'projects',p);
  const before=JSON.stringify(await CloudDB.get(env,'projects',p.id));
  const job=await api(env,'/api/jobs',{kind:'package',project_id:p.id,options:{}});assert.equal(job.status,'completed',job.error);assert.equal(job.result.downloads.length,2);assert.equal(job.result.downloads.some(item=>item.name.endsWith('.srt')),false);
  const zipDownload=job.result.downloads.find(x=>x.name.endsWith('.zip')),object=await env.BUCKET.get(zipDownload.url.slice('/media/'.length)),entries=storedZipEntries(new Uint8Array(await object.arrayBuffer()));
  assert.deepEqual([...entries.keys()],['工程.json','脚本.txt','品牌档案.json','创作与审片记录.json','发布文案草稿.json','说明.txt']);assert.match(entries.get('说明.txt'),/未创建空 SRT/);assert.equal(JSON.parse(entries.get('发布文案草稿.json')).publish_enabled,false);
  assert.equal(await env.BUCKET.get(`outputs/${job.id}/subtitles.srt`),null);assert.equal(JSON.stringify(await CloudDB.get(env,'projects',p.id)),before);
});

test('normal subtitle export keeps enabled captions and excludes disabled drafts',()=>{
  const project={clips:[{track:'text',start:1,duration:2,text:'正常字幕',enabled:true},{track:'text',start:0,duration:1,text:'关闭的字幕',enabled:false,timing_source:'script_estimate'}]};
  assert.equal(CloudJobs.subtitleText(project),'1\n00:00:01,000 --> 00:00:03,000\n正常字幕\n');
});

test('browser export rejects stale revisions and invalid media before registering jobs',async t=>{
  const env=await fixture(t),p=await CloudDB.get(env,'projects','project_demo');
  function upload(revision,bytes){const f=new FormData();f.append('project_id',p.id);f.append('expected_revision',String(revision));f.append('metadata',JSON.stringify({renderer:'browser-webm',width:540,height:960,fps:25,duration:11}));f.append('file',new File([bytes],'test.webm',{type:'video/webm'}));return new Request('https://studio.example/api/jobs/client-render',{method:'POST',body:f});}
  await assert.rejects(CloudJobs.handle(upload(p.revision+1,new Uint8Array([0x1a,0x45,0xdf,0xa3])),env,{}),e=>e.status===409);
  await assert.rejects(CloudJobs.handle(upload(p.revision,new TextEncoder().encode('<html>')),env,{}),e=>e.status===400);
  assert.equal((await CloudDB.list(env,'jobs')).length,0);
});

test('removed batch creation does not create projects or paid jobs',async t=>{
  const env=await fixture(t),before=(await CloudDB.list(env,'projects')).length;
  await assert.rejects(api(env,'/api/batches',{topic_ids:['topic_test']}),e=>e.status===410);
  assert.equal((await CloudDB.list(env,'projects')).length,before);assert.equal((await CloudDB.list(env,'jobs')).length,0);
});

test('removed publication routes cannot contact a gateway and retain historical records',async t=>{
  const env=await fixture(t),draft=await CloudDB.put(env,'publications',{id:'historical_draft',project_id:'project_demo',title:'历史发布记录',status:'draft'});
  let fetches=0;const previous=globalThis.fetch;t.after(()=>{globalThis.fetch=previous;});globalThis.fetch=async()=>{fetches++;throw new Error('must not publish');};
  await assert.rejects(api(env,'/api/publications',{project_id:'project_demo',status:'scheduled'}),e=>e.status===410);
  await assert.rejects(api(env,`/api/publications/${draft.id}/publish`,{}),e=>e.status===410);
  await assert.rejects(api(env,`/api/publications/${draft.id}`,{title:'should not edit'},'PATCH'),e=>e.status===410);
  assert.equal(fetches,0);assert.deepEqual(await CloudDB.get(env,'publications',draft.id),draft);
  const response=await CloudAPI.handle(new Request('https://studio.example/api/publications'),env,{});assert.equal((await response.json())[0].id,draft.id);
});

function wav(seconds=1,sampleRate=24000){const bytes=new Uint8Array(44+Math.round(seconds*sampleRate)*2),view=new DataView(bytes.buffer),write=(offset,text)=>{for(let i=0;i<text.length;i++)bytes[offset+i]=text.charCodeAt(i);};write(0,'RIFF');view.setUint32(4,bytes.length-8,true);write(8,'WAVEfmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,sampleRate,true);view.setUint32(28,sampleRate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);write(36,'data');view.setUint32(40,bytes.length-44,true);return bytes;}
function fakeProviders(t,methods){for(const [name,method]of Object.entries(methods)){const original=CloudProviders[name];CloudProviders[name]=method;t.after(()=>{CloudProviders[name]=original;});}}

test('discovery preserves existing model choices and credentials while recording real catalogue state',async t=>{
  const env=await fixture(t);await api(env,'/api/settings',{llm:{model:'existing-private-endpoint',api_key:'test-secret'}},'PATCH');
  let count=0;fakeProviders(t,{discover:async(section,config)=>{count++;assert.equal(section,'llm');assert.equal(config.api_key,'test-secret');return {provider:{id:'ark',name:'火山方舟'},models:[{id:'new-model',name:'New model'}],source:'provider_api',authenticated:true,permissions_verified:false};}});
  const discovery=await api(env,'/api/settings/discover',{provider:'llm'});assert.equal(count,1);assert.equal(discovery.selected_model,'existing-private-endpoint');assert.equal(discovery.settings.llm.api_key,'');assert.equal(discovery.settings.llm.api_key_configured,true);assert.equal(discovery.settings.llm.catalogue.authenticated,true);
  await api(env,'/api/settings',{llm:{api_key:'changed-secret'}},'PATCH');const fresh=await CloudJobs.settings(env);assert.equal(fresh.llm.catalogue,undefined,'catalogue from a different credential must not be represented as current');
});

test('text and voice connection tests report the requested section and persist verified results without samples or secrets',async t=>{
  const env=await fixture(t);await api(env,'/api/settings',{llm:{model:'test-model',api_key:'llm-key'},tts:{api_key:'tts-key'}},'PATCH');const sections=[];
  fakeProviders(t,{verify:async(section,config)=>{sections.push(section);return {ok:true,level:'generation',network_tested:true,authenticated:true,permissions_verified:true,model:config.model,message:section==='llm'?'文本生成正常':'固定音色正常'};}});
  const text=await api(env,'/api/settings/test',{provider:'llm'}),voice=await api(env,'/api/settings/test',{provider:'tts'});assert.deepEqual(sections,['llm','tts']);assert.equal(text.provider,'llm');assert.match(text.message,/文本/);assert.equal(voice.settings.capabilities.tts.verified,true);assert.equal(JSON.stringify(voice).includes('tts-key'),false);
});

test('TTS discovery keeps live actor bindings and official unbound options distinct',async t=>{
  const env=await fixture(t);await api(env,'/api/settings',{tts:{api_key:'test-tts-key'}},'PATCH');
  const vivi={id:'zh_female_vv_uranus_bigtts',name:'Vivi 2.0',model:'doubao-seed-tts-2.0',source:'official_protocol',generation_verified:false};
  fakeProviders(t,{discover:async()=>({models:[{id:'doubao-seed-tts-3.0'},{id:'doubao-seed-tts-2.0'}],official_voices:[vivi],voices:[],source:'official_protocol',authenticated:false,permissions_verified:false})});
  let discovery=await api(env,'/api/settings/discover',{provider:'tts'});
  assert.equal(discovery.voices.filter(v=>v.source==='workspace_roster').length,25);assert.deepEqual(discovery.voices.find(v=>v.id===vivi.id),vivi);
  const actor=await CloudDB.get(env,'actors','xiaodu');actor.voice={...actor.voice,voiceId:vivi.id,model:vivi.model,label:'小都 Vivi'};await CloudDB.put(env,'actors',actor);
  discovery=await api(env,'/api/settings/discover',{provider:'tts'});
  assert.equal(discovery.voices.filter(v=>v.id===vivi.id).length,1);const bound=discovery.voices.find(v=>v.id===vivi.id);
  assert.equal(bound.actor_id,'xiaodu');assert.equal(bound.model,vivi.model);assert.equal(bound.source,'workspace_roster');assert.equal(bound.generation_verified,false);
  await api(env,'/api/settings',{tts:{base_url:'https://openspeech.bytedance.com'}},'PATCH');
  assert.equal((await CloudJobs.settings(env)).tts.base_url,'https://openspeech.bytedance.com');
});

test('a delayed old voice verification cannot validate a newly selected Vivi voice',async t=>{
  const env=await fixture(t);await api(env,'/api/settings',{tts:{api_key:'test-tts-key'}},'PATCH');
  let entered,release;const started=new Promise(resolve=>{entered=resolve;}),blocked=new Promise(resolve=>{release=resolve;});
  fakeProviders(t,{verify:async(section,config,_env,{actor})=>{entered();await blocked;return {ok:true,level:'generation',network_tested:true,model:actor.voice.model,voice_id:actor.voice.voiceId};}});
  const pending=api(env,'/api/settings/test',{provider:'tts'});await started;
  await api(env,'/api/actors/xiaodu',{unlock_voice:true,voice:{model:'doubao-seed-tts-2.0',voiceId:'zh_female_vv_uranus_bigtts',speed:1}},'PATCH');
  release();const late=await pending;
  assert.equal(late.ok,false);assert.equal(late.stale_result,true);assert.equal(late.settings.capabilities.tts.verified,undefined);
  assert.equal(await CloudDB.get(env,'settings_verification','tts'),null);
});

test('B dialogue preparation registers exact-duration TTS without adding an independent final audio track',async t=>{
  const env=await fixture(t);await api(env,'/api/settings',{tts:{api_key:'test-tts'}},'PATCH');const project=await bSceneProject(env);const spoken=[];
  fakeProviders(t,{speech:async(config,{text,actor})=>{spoken.push({text,id:actor.id});return {bytes:wav(2.25),mime:'audio/wav',duration:1,model:config.model,voice_id:actor.voice.voiceId,request_id:'audio-'+actor.id};}});
  const job=await rawJob(env,{kind:'voice',project_id:project.id,options:{}});assert.equal(job.status,'queued');assert.equal(spoken.length,0);assert.equal(job._draft,undefined);
  const completed=await drive(env,job);assert.equal(completed.status,'completed',completed.error);assert.equal(spoken.length,4);assert.equal(completed.result.assets.length,4);
  const current=await CloudDB.get(env,'projects',project.id);assert.equal(current.revision,2);assert.ok(current.scenes.every(scene=>scene.audio_asset_id.startsWith(job.id)&&scene.duration===2.49));
  for(const asset of completed.result.assets){assert.equal(asset.duration,2.25);assert.equal(asset.metadata_status,'audio_frames');assert.ok(await env.BUCKET.head(asset.storage_key));}
  assert.equal(current.clips.filter(clip=>clip.track==='audio').length,0);assert.equal(current.settings.video_engine,'happywan');assert.equal(completed._media,undefined);
});

test('concurrent advance requests claim one paid operation and cancellation stops subsequent scenes',async t=>{
  const env=await fixture(t);await api(env,'/api/settings',{tts:{api_key:'test-tts'}},'PATCH');let calls=0,release,entered;const waiting=new Promise(resolve=>{entered=resolve;});
  fakeProviders(t,{speech:async(config,{actor})=>{calls++;entered();await new Promise(resolve=>{release=resolve;});return {bytes:wav(),mime:'audio/wav',voice_id:actor.voice.voiceId,model:config.model};}});
  const project=await bSceneProject(env),job=await rawJob(env,{kind:'voice',project_id:project.id,options:{}}),first=advance(env,job.id);await waiting;
  const second=await advance(env,job.id);assert.equal(second.status,'running');assert.equal(calls,1);
  await api(env,`/api/jobs/${job.id}/cancel`,{});release();const done=await first;assert.equal(done.status,'cancelled');assert.equal((await advance(env,job.id)).status,'cancelled');assert.equal(calls,1);assert.equal((await CloudDB.get(env,'projects','project_demo')).revision,1);
});

test('captions retain a complete short ending, prefer punctuation, balance long phrases and never flash a subsecond tail',()=>{
  const captions=(text,duration)=>{const draft={scenes:[{id:'caption_scene',text,duration}],clips:[]};CloudJobs.buildTimeline(draft,{assets:[]});return draft.clips.filter(clip=>clip.track==='text');};
  const ending='月底对账，记得把平台退款和店内台账一起核对。',actual=captions(ending,4.632);assert.equal(actual.length,1);assert.equal(actual[0].text,ending);assert.equal(actual[0].duration,4.632);
  const punctuated='先核对订单编号和交易金额，再核对平台退款流水和店内台账，确认到账后记录差异。',phrases=captions(punctuated,8);assert.deepEqual(phrases.map(clip=>clip.text),['先核对订单编号和交易金额，','再核对平台退款流水和店内台账，','确认到账后记录差异。']);
  const long='月底对账时请先整理平台退款记录并核对每笔收款原流水以及店内台账金额。',balanced=captions(long,6);assert.equal(balanced.map(clip=>clip.text).join(''),long);assert.ok(balanced.length>1);assert.ok(Math.max(...balanced.map(clip=>clip.text.length))-Math.min(...balanced.map(clip=>clip.text.length))<=6);assert.ok(!balanced.some(clip=>clip.text.endsWith('核')));
  for(const clips of [phrases,balanced,captions('先查订单。再查流水。核对。',1.8)]){assert.ok(clips.every(clip=>clip.duration>=1));for(let i=1;i<clips.length;i++)assert.ok(Math.abs(clips[i-1].start+clips[i-1].duration-clips[i].start)<.001);}
  const short=captions('请核对。',.6);assert.equal(short.length,1);assert.equal(short[0].duration,.6,'a short scene must not be extended just to satisfy the subtitle threshold');
});

test('caption-only rebuild keeps every paid asset and non-text edit intact, requires the current revision and makes no provider call',async t=>{
  const env=await fixture(t),project=await CloudDB.get(env,'projects','project_demo');project.scenes[0].text='月底对账，记得把平台退款和店内台账一起核对。';project.scenes[0].caption=project.scenes[0].text;project.clips.find(clip=>clip.track==='video').scale=1.4;project.clips.push({id:'existing_fx',track:'fx',title:'已有手工特效',start:1,duration:2,enabled:true});await CloudDB.put(env,'projects',project);
  const before=await CloudDB.get(env,'projects',project.id),assets=await CloudDB.list(env,'assets'),jobs=await CloudDB.list(env,'jobs');let calls=0;fakeProviders(t,Object.fromEntries(['chatJSON','speech','submitVideo','pollVideo'].map(name=>[name,async()=>{calls++;throw new Error('caption rebuild must not invoke providers');}])));
  const result=await api(env,`/api/projects/${project.id}/captions/rebuild`,{expected_revision:project.revision});assert.equal(result.id,project.id);assert.equal(result.revision,2);assert.deepEqual(result.clips.filter(clip=>clip.track!=='text'),before.clips.filter(clip=>clip.track!=='text'));assert.deepEqual(result.scenes,before.scenes);assert.deepEqual(await CloudDB.list(env,'assets'),assets);assert.deepEqual(await CloudDB.list(env,'jobs'),jobs);assert.equal(calls,0);
  const first=result.clips.filter(clip=>clip.track==='text'&&clip.scene_id===project.scenes[0].id);assert.equal(first.length,1);assert.equal(first[0].text,project.scenes[0].text);await assert.rejects(api(env,`/api/projects/${project.id}/captions/rebuild`,{expected_revision:1}),error=>error.status===409);
  const active=await CloudDB.put(env,'jobs',{id:'historical-active',kind:'voice',project_id:project.id,status:'queued'});await assert.rejects(api(env,`/api/projects/${project.id}/captions/rebuild`,{expected_revision:2}),error=>error.status===409);await api(env,`/api/jobs/${active.id}/cancel`,{});assert.equal(calls,0);
});

test('empty topic link normalization and theme changes do not invalidate a queued AI script revision',async t=>{
  const env=await fixture(t),project=await makeProject(env,'界面偏好不应打断生产');
  project.settings.brand_ai_label=true;project.settings.effects_plan={version:1,style:'auto',scenes:[]};await CloudDB.put(env,'projects',project);
  await api(env,'/api/settings',{llm:{model:'text-test',api_key:'text-test-key'}},'PATCH');
  fakeProviders(t,{chatJSON:async()=>({data:{title:'核对记录',body:'小都：请先核对这笔交易对应的原始记录。',source_ids:[]},model:'text-test'})});
  const job=await rawJob(env,{kind:'script',project_id:project.id,options:{mode:'ai'}});
  const observed=await api(env,`/api/projects/${project.id}`,undefined,'GET');assert.equal(observed.settings.brand_ai_label,false);
  const patch={...Object.fromEntries(['name','format','topic_id','width','height','fps','script','scenes','clips','settings'].map(key=>[key,observed[key]])),topic_id:'',settings:{...observed.settings,theme:'light',safe_area:false}};
  const saved=await api(env,`/api/projects/${project.id}`,{...patch,expected_revision:1},'PATCH');assert.equal(saved.revision,1);assert.equal(saved.topic_id,null);
  const done=await drive(env,job);assert.equal(done.status,'completed',done.error);const current=await CloudDB.get(env,'projects',project.id);assert.equal(current.revision,2);assert.equal(current.settings.theme,'light');assert.equal(current.settings.brand_ai_label,false);assert.match(current.script.body,/原始记录/);
});

test('a true project edit blocks ordinary retry while concurrent forks reuse paid voice output without altering the source project',async t=>{
  const env=await fixture(t);await api(env,'/api/settings',{tts:{api_key:'test-tts'}},'PATCH');const originalProject=await bSceneProject(env),spoken=[];
  fakeProviders(t,{speech:async(config,{text,actor})=>{spoken.push(text);return {bytes:wav(2.2),mime:'audio/wav',voice_id:actor.voice.voiceId,model:config.model};}});
  const source=await rawJob(env,{kind:'voice',project_id:originalProject.id,options:{}});const partial=await advance(env,source.id);assert.equal(partial.status,'running');assert.equal(spoken.length,1);const savedAsset=(await CloudDB.get(env,'jobs',source.id))._assets[0];
  const edited=await api(env,`/api/projects/${originalProject.id}`,{name:'用户真实修改的工程',expected_revision:1},'PATCH');assert.equal(edited.revision,2);
  assert.deepEqual(Object.fromEntries(['conversation_title','pinned_at','conversation_version','conversation_updated_at'].map(key=>[key,edited[key]])),{conversation_title:null,pinned_at:null,conversation_version:0,conversation_updated_at:null});
  const sourcePayload=async()=>(await env.DB.prepare("SELECT payload FROM records WHERE collection='projects' AND id=?").bind(originalProject.id).first()).payload,editedPayload=await sourcePayload();
  const failed=await advance(env,source.id);assert.equal(failed.status,'failed');assert.deepEqual(failed.diagnostics,{revision_conflict:true,expected_revision:1,current_revision:2});
  await assert.rejects(api(env,`/api/jobs/${source.id}/retry`,{}),error=>error.status===409);assert.equal(spoken.length,1);
  // One SQLite connection cannot nest BEGIN; serialize whole transactions as D1 does,
  // while keeping the competing request reads and conditional claims concurrent.
  const batch=env.DB.batch.bind(env.DB);let transaction=Promise.resolve();env.DB.batch=statements=>{const result=transaction.then(()=>batch(statements));transaction=result.catch(()=>{});return result;};
  const recovered=await Promise.all([api(env,`/api/jobs/${source.id}/fork`,{}),api(env,`/api/jobs/${source.id}/fork`,{}),api(env,`/api/jobs/${source.id}/fork`,{})]);assert.ok(recovered.every(job=>job.id===recovered[0].id));const recovery=recovered[0];assert.notEqual(recovery.project_id,originalProject.id);assert.equal(recovery.parent_job_id,source.id);assert.equal(recovery._draft,undefined);
  assert.equal((await CloudDB.list(env,'jobs')).filter(job=>job.parent_job_id===source.id).length,1);assert.equal((await CloudDB.list(env,'projects')).filter(project=>project.recovered_from_job_id===source.id).length,1);assert.equal(await sourcePayload(),editedPayload);
  const retained=await CloudDB.get(env,'jobs',recovery.id);assert.equal(retained._assets[0].id,savedAsset.id);assert.equal(retained._media.voice[savedAsset.scene_id].completed,true);const done=await drive(env,recovery);assert.equal(done.status,'completed',done.error);assert.equal(spoken.length,4);assert.equal(done.result.assets[0].id,savedAsset.id);
  const parent=await CloudDB.get(env,'jobs',source.id);assert.equal(parent.status,'failed');assert.equal(parent.error,failed.error);assert.equal(parent.recovery_job_id,recovery.id);assert.equal(parent.recovery_project_id,recovery.project_id);assert.equal(await sourcePayload(),editedPayload);await assert.rejects(api(env,`/api/jobs/${source.id}/retry`,{}),error=>error.status===409);
  const again=await api(env,`/api/jobs/${source.id}/fork`,{});assert.equal(again.id,done.id);assert.equal(again.status,'completed');assert.equal(spoken.length,4);
});

test('a saved legacy provider task can still be polled and downloaded without a new submission',async t=>{
  const env=await fixture(t);await api(env,'/api/settings',{video:{model:'doubao-seedance-2-5-test',api_key:'test-video'}},'PATCH');const project=await CloudDB.get(env,'projects','project_demo');
  const portrait=(await CloudDB.get(env,'assets','portrait_xiaodu')),sample=await CloudDB.get(env,'assets','sample_xiaodu');env.__seedMedia={[decodeURIComponent(portrait.url)]:{type:'image/png',size:8,b64:btoa('PNGbytes')},[decodeURIComponent(sample.url)]:{type:'audio/mpeg',size:8,b64:btoa('MP3bytes')}};
  const originalFetch=globalThis.fetch;t.after(()=>{globalThis.fetch=originalFetch;});const mp4=new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109,0,0,0,0,0,0,0,0,109,100,97,116]);let submits=0,polls=0,downloads=0;
  globalThis.fetch=async url=>{assert.match(url,/\.volces\.com/);downloads++;let offset=0;return new Response(new ReadableStream({pull(controller){if(offset===mp4.length){controller.close();return;}controller.enqueue(mp4.subarray(offset,offset+3));offset+=3;}}),{headers:{'content-type':'video/mp4'}});};
  const originalPut=env.BUCKET.put.bind(env.BUCKET);env.BUCKET.put=async(key,value,options)=>{assert.ok(ArrayBuffer.isView(value),'R2 transfer must provide a known-size byte view, not an unmeasured stream');assert.equal(value.byteLength,mp4.byteLength);return originalPut(key,value,options);};
  fakeProviders(t,{submitVideo:async(config,input)=>{submits++;assert.match(input.referenceDataURI,/^data:image\/png/);assert.equal(input.role,'reference_image');return {id:'provider-task-1',model:config.model};},pollVideo:async(config,id)=>{polls++;assert.equal(id,'provider-task-1');return {id,status:'succeeded',url:'https://test.tos-cn-beijing.volces.com/video.mp4',duration:4,model:config.model};}});
  // Only the original scene is selected; the test checks task persistence and transfer, not provider video quality.
  const job=await storedLegacyVideoJob(env,project,'provider-task-1');let next=await advance(env,job.id);assert.equal(next.status,'running',next.error);assert.equal(submits,0);
  const internal=await CloudDB.get(env,'jobs',job.id);assert.equal(JSON.stringify(internal).includes('PNGbytes'),false);assert.equal(JSON.stringify(internal).includes('data:image'),false);
  next=await drive(env,next);assert.equal(next.status,'completed',next.error);assert.equal(submits,0);assert.equal(polls,1);assert.equal(downloads,1);assert.equal(next.result.assets[0].mime,'video/mp4');const object=await env.BUCKET.get(next.result.assets[0].storage_key);assert.deepEqual(new Uint8Array(await object.arrayBuffer()),mp4);
  const verified=await CloudJobs.settings(env);assert.equal(verified.verifications.video.level,'generation');assert.equal(verified.verifications.video.provider_task_id,'provider-task-1');assert.equal(verified.capabilities.video.verified,true);
  await assert.rejects(api(env,'/api/settings/test',{provider:'video'}),e=>e.status===410);assert.equal(verified.capabilities.video.supported,false);
});

test('forked video production polls the original provider task instead of submitting a second paid generation',async t=>{
  const env=await fixture(t);await api(env,'/api/settings',{video:{model:'doubao-seedance-2-5-test',api_key:'test-video'}},'PATCH');const project=await CloudDB.get(env,'projects','project_demo'),portrait=await CloudDB.get(env,'assets','portrait_xiaodu'),sample=await CloudDB.get(env,'assets','sample_xiaodu');env.__seedMedia={[decodeURIComponent(portrait.url)]:{type:'image/png',size:8,b64:btoa('PNGbytes')},[decodeURIComponent(sample.url)]:{type:'audio/mpeg',size:8,b64:btoa('MP3bytes')}};
  let submits=0,polls=0;fakeProviders(t,{submitVideo:async()=>{submits++;return {id:'original-paid-provider-task'};},pollVideo:async(config,id)=>{polls++;assert.equal(id,'original-paid-provider-task');return {id,status:'succeeded',url:'https://test.tos-cn-beijing.volces.com/video.mp4',duration:4};}});
  const previousFetch=globalThis.fetch;t.after(()=>{globalThis.fetch=previousFetch;});globalThis.fetch=async()=>new Response(new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109]),{headers:{'content-length':'12'}});
  const source=await storedLegacyVideoJob(env,project,'original-paid-provider-task');assert.equal(submits,0);await api(env,`/api/projects/${project.id}`,{name:'另行编辑的原工程',expected_revision:1},'PATCH');const failed=await advance(env,source.id);assert.equal(failed.diagnostics.revision_conflict,true);assert.equal(polls,0);
  const recovered=await api(env,`/api/jobs/${source.id}/fork`,{});assert.equal(recovered.provider_tasks[0].id,'original-paid-provider-task');await api(env,'/api/settings',{video:{api_key:'different-credential-after-submit'}},'PATCH');const paused=await drive(env,recovered);assert.equal(paused.status,'failed');assert.match(paused.error,/配置已变化/);assert.equal(polls,0);await api(env,'/api/settings',{video:{api_key:'test-video'}},'PATCH');const resumed=await api(env,`/api/jobs/${recovered.id}/retry`,{}),done=await drive(env,resumed);assert.equal(done.status,'completed',done.error);assert.equal(submits,0);assert.equal(polls,1);assert.equal(done.result.assets[0].provider_task_id,'original-paid-provider-task');assert.equal((await CloudDB.get(env,'projects',project.id)).name,'另行编辑的原工程');
});

test('video transfer enforces its streaming byte limit and respects cancellation before writing R2',async t=>{
  for(const scenario of ['too-large','cancelled'])await t.test(scenario,async t=>{
    const env=await fixture(t);await api(env,'/api/settings',{video:{model:'doubao-seedance-2-5-test',api_key:'test-video'}},'PATCH');const project=await CloudDB.get(env,'projects','project_demo'),portrait=await CloudDB.get(env,'assets','portrait_xiaodu'),sample=await CloudDB.get(env,'assets','sample_xiaodu');env.__seedMedia={[decodeURIComponent(portrait.url)]:{type:'image/png',size:8,b64:btoa('PNGbytes')},[decodeURIComponent(sample.url)]:{type:'audio/mpeg',size:8,b64:btoa('MP3bytes')}};
    fakeProviders(t,{submitVideo:async()=>({id:'existing-paid-video-task'}),pollVideo:async()=>({id:'existing-paid-video-task',status:'succeeded',url:'https://test.tos-cn-beijing.volces.com/video.mp4',duration:4})});
    const job=await storedLegacyVideoJob(env,project,'existing-paid-video-task');const originalFetch=globalThis.fetch;t.after(()=>{globalThis.fetch=originalFetch;});let writes=0,readCount=0,streamCancelled=false;const originalPut=env.BUCKET.put.bind(env.BUCKET);env.BUCKET.put=async(...args)=>{writes++;return originalPut(...args);};
    const chunk=new Uint8Array(scenario==='too-large'?1024*1024:24);chunk.set([0,0,0,24,102,116,121,112,105,115,111,109]);
    globalThis.fetch=async()=>new Response(new ReadableStream({async pull(controller){readCount++;if(scenario==='cancelled'){await api(env,`/api/jobs/${job.id}/cancel`,{});controller.enqueue(chunk);controller.close();return;}controller.enqueue(chunk);},cancel(){streamCancelled=true;}}),{headers:{'content-type':'video/mp4'}});
    const done=await advance(env,job.id);assert.equal(writes,0);assert.equal(done.status,scenario==='too-large'?'failed':'cancelled');assert.equal((await CloudDB.get(env,'jobs',job.id))._media.video[project.scenes[0].id].id,'existing-paid-video-task');
    if(scenario==='too-large'){assert.match(done.error,/40 MB/);assert.ok(readCount<=42);assert.equal(streamCancelled,true);}
  });
});

test('MP4 browser export validates the declared container and links final video to the originating pipeline',async t=>{
  const env=await fixture(t),project=await CloudDB.get(env,'projects','project_demo');
  await CloudDB.put(env,'jobs',{id:'source_pipeline',kind:'pipeline',project_id:project.id,status:'completed',phase:'awaiting_browser_render',result:{output_revision:project.revision,awaiting_browser_render:true}});
  const mp4=new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109]);const form=new FormData();form.append('project_id',project.id);form.append('expected_revision',String(project.revision));form.append('source_job_id','source_pipeline');form.append('metadata',JSON.stringify({renderer:'browser-mp4',width:540,height:960,fps:25,duration:11,has_audio:true,render_stats:{target_fps:25,canvas_draws:275,recording_elapsed_ms:11000,video_warmup_ms:154.5,presented_frame_samples:430,presented_lag_mean_ms:18.2,sync_threshold_ms:80,presented_lead_max_ms:Infinity,total_draw_ms:-1,max_draw_ms:'invalid',extra:'must-not-save'}}));form.append('file',new File([mp4],'capture.mp4',{type:'video/mp4'}));
  const response=await CloudJobs.handle(new Request('https://studio.example/api/jobs/client-render',{method:'POST',body:form}),env,{}),job=await response.json();assert.equal(job.result.container,'mp4');assert.match(job.result.video_url,/\.mp4$/);assert.equal(job.result.assets[0].mime,'video/mp4');assert.deepEqual(job.result.render_stats,{target_fps:25,canvas_draws:275,recording_elapsed_ms:11000,video_warmup_ms:154.5,presented_frame_samples:430,presented_lag_mean_ms:18.2,sync_threshold_ms:80});assert.deepEqual(job.result.declared_metadata.render_stats,job.result.render_stats);const source=await CloudDB.get(env,'jobs','source_pipeline');assert.equal(source.phase,'completed');assert.equal(source.result.final_render_job_id,job.id);assert.equal(source.result.awaiting_browser_render,false);
});

test('frame-based MP4 export records its real engine, declared packet counts and codecs without trusting verification flags',async t=>{
  const env=await fixture(t),project=await CloudDB.get(env,'projects','project_demo'),beforeSettings=await CloudJobs.settings(env),before=await CloudDB.list(env,'jobs');
  const mp4=new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109]);
  const metadata={renderer:'browser-frame-mp4',export_engine:'frame',presentation_version:3,width:1080,height:1920,fps:25,duration:30.04,mime:'video/mp4;codecs=avc1.42001f,mp4a.40.2',video_codec:'H.264',audio_codec:'AAC',codec_source:'webcodecs-encoded-packets',has_audio:true,generation_verified:true,actual_fps:99,render_stats:{target_fps:25,encoded_video_frames:751,encoded_audio_packets:1409,audio_sample_rate:48000,audio_sample_frames:1441920,max_encode_wait_ms:31.5,source_frame_error_max_ms:40,source_frame_error_mean_ms:20,output_duration_seconds:30.04,timeline_duration_seconds:30.024,generation_verified:1,actual_fps:99,unsupported:123}};
  const upload=async(meta,bytes=mp4)=>{const form=new FormData();form.append('project_id',project.id);form.append('expected_revision',String(project.revision));form.append('metadata',JSON.stringify(meta));form.append('file',new File([bytes],'encoded.mp4',{type:'video/mp4'}));const response=await CloudJobs.handle(new Request('https://studio.example/api/jobs/client-render',{method:'POST',body:form}),env,{});return response.json();};
  await assert.rejects(upload({...metadata,export_engine:'realtime'}),error=>error.status===400);await assert.rejects(upload({...metadata,render_stats:{...metadata.render_stats,encoded_video_frames:750}}),error=>error.status===400);await assert.rejects(upload(metadata,new Uint8Array([0x1a,0x45,0xdf,0xa3,0,0,0,0,0,0,0,0])),error=>error.status===400);assert.deepEqual(await CloudDB.list(env,'jobs'),before);
  const job=await upload(metadata);assert.equal(job.result.export_engine,'frame');assert.equal(job.result.render_mode,'frame-by-frame');assert.equal(job.result.renderer,'browser-frame-mp4');assert.match(job.message,/逐帧合成/);assert.equal(job.result.codec_metadata.video_codec,'H.264');assert.equal(job.result.render_stats.encoded_video_frames,751);assert.equal(job.result.render_stats.encoded_audio_packets,1409);assert.deepEqual(job.result.assets[0].render_stats,job.result.render_stats);assert.equal(job.result.assets[0].export_engine,'frame');assert.deepEqual(job.result.declared_metadata.render_stats,job.result.render_stats);assert.equal(JSON.stringify(job).includes('generation_verified'),false);assert.equal(JSON.stringify(job).includes('actual_fps'),false);assert.equal(job.result.render_stats.unsupported,undefined);assert.deepEqual(await CloudJobs.settings(env),beforeSettings);assert.equal((await CloudDB.get(env,'projects',project.id)).revision,project.revision);
  for(const record of [job.result,job.result.assets[0],job.result.declared_metadata]){assert.equal(record.presentation_version,3);assert.equal(record.presentation_version_source,'client_declared');}
  assert.equal((await CloudDB.get(env,'assets',job.result.asset_id)).presentation_version,3);
  env.XIAODU_STANDALONE=true;
  for(const version of [undefined,1,2,3])await assert.rejects(upload({...metadata,presentation_version:version}),error=>error.status===409&&/角标/.test(error.message));
  const clean=await upload({...metadata,presentation_version:4});assert.equal(clean.result.presentation_version,4);
  for(const value of ['3',0,1.5,101])await assert.rejects(upload({...metadata,presentation_version:value}),error=>error.status===400&&/包装渲染版本/.test(error.message));
});

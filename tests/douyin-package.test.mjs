import test from 'node:test';
import assert from 'node:assert/strict';
import {crc32} from 'node:zlib';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CloudJobs} from '../worker/jobs.js';
import {CloudDB} from '../worker/db.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {douyinZip,draftFor,topicsFrom,cropWindow,videoContainer,suggestedComment} from '../web/douyin.js';
import {cleanDouyinSummary,douyinDraft} from '../web/douyin-data.js';
import {harness,job} from './creative-ui-harness.mjs';

const video=await readFile(new URL('./fixtures/native-audio.mp4',import.meta.url));
const cover=(width,height,id)=>({width,height,bytes:Buffer.from([255,216,id,255,217])});
const covers={landscape:cover(1440,1080,1),portrait:cover(1080,1440,2)};
const copy={title:'小店的第一笔订单',description:'开店第一天，谁来接第一单？',topicText:' #深圳创业 ＃小都说财税，深圳创业#企业经营 '};

test('publishing copy favors an original teaser and never uses dialogue or the host introduction',()=>{
  const script={title:'仓库的灯',hook:'我是小都，这里是小都说财税。',body:'accountantChen：你数过了吗？\nowner：我再数一遍。'};
  for(const summary of [undefined,script.hook,script.body,'陈姐：你数过了吗？ 老板：我再数一遍。','我再数一遍。','请让 taxGu 出场。','小都（叹气）：我再数一遍。']){
    assert.equal(douyinDraft({script:{...script,summary}}).description,'');
  }
  script.story_design={stake:'钱已到账，仓库却少了两箱货',payoff:'店主承认没记账'};
  const settings={editorial_brief:{viewer_question:'签收单背面写了谁的名字？'}};
  assert.equal(douyinDraft({script,settings}).description,'钱已到账，仓库却少了两箱货。签收单背面写了谁的名字？');
  const summary='小店收了1.86万元，钱却没进店里的账。谁该先着急？';
  assert.equal(douyinDraft({script:{...script,summary},settings}).description,summary);
  assert.equal(cleanDouyinSummary('收货时是19:30，谁签了字？'),'收货时是19:30，谁签了字？');
});

test('legacy transcript snapshots are repaired without changing a valid title or consulting a newer script',async()=>{
  const source={title:'仓库的灯',topics:['#小店故事'],description:'accountantChen：数完了？ owner：还差一箱。'};
  const job={project_id:'p',result:{output_revision:3,douyin_draft:source}};
  const summary='打烊两小时了，她为什么还在数货？';
  const project={id:'p',revision:3,script:{title:'旧剧本',body:source.description,summary}};
  const {draft}=draftFor(job,project);
  assert.deepEqual(draft,{...source,description:summary});
  assert.equal(draftFor(job,{...project,revision:4}).draft.description,'');
  assert.equal(draftFor(job,null).draft.description,'');
  assert.match(source.description,/accountantChen/);
  const files=await unpack(douyinZip({...draft,topicText:draft.topics.join(' '),video,covers}));
  assert.equal(JSON.parse(files.get('发布信息.json').toString()).description,summary);
  assert.doesNotMatch(files.get('抖音发布文案.txt').toString(),/accountantChen|owner/);
});

async function unpack(blob){
  assert.equal(blob.type,'application/zip');
  const data=Buffer.from(await blob.arrayBuffer()),files=new Map();
  const end=data.length-22;
  assert.equal(data.readUInt32LE(end),0x06054b50);
  let pos=data.readUInt32LE(end+16);
  for(let count=data.readUInt16LE(end+10);count;count--){
    assert.equal(data.readUInt32LE(pos),0x02014b50);
    assert.equal(data.readUInt16LE(pos+8),0x800);
    assert.equal(data.readUInt16LE(pos+10),0);
    const offset=data.readUInt32LE(pos+42),length=data.readUInt16LE(pos+28);
    const name=data.toString('utf8',pos+46,pos+46+length),start=offset+30+length;
    assert.equal(data.readUInt32LE(offset),0x04034b50);
    assert.equal(data.toString('utf8',offset+30,start),name);
    const file=data.subarray(start,start+data.readUInt32LE(pos+20));
    assert.equal(crc32(file),data.readUInt32LE(pos+16));
    files.set(name,file);pos+=46+length;
  }
  assert.equal(pos,end);
  return files;
}

test('pinned question stays optional and separate from the video description, using only saved public copy',async()=>{
  const source={title:'网店退款',description:'十万差额，真的都退给买家了吗？',topics:[]};
  const job={project_id:'p',project_revision:2,result:{douyin_draft:source}};
  const {draft}=draftFor(job,{id:'p',revision:3,script:{title:'登记地址变更',summary:'客户临时取消签约。'}});
  assert.match(suggestedComment(draft),/网店对账/);
  assert.match(suggestedComment({...source,title:'登记地址失联'}),/迁址/);
  assert.match(suggestedComment({...source,title:'工厂的质保金'}),/质保金/);
  assert.match(suggestedComment({...source,title:'跨境电商老板的运费发票'}),/货代/);
  assert.equal(suggestedComment({...source,description:''}),'');
  assert.equal(suggestedComment(copy),'');
  for(const pinnedComment of [' 你家遇到过哪种差额？ ','  ']){
    const files=await unpack(douyinZip({...copy,...source,pinnedComment,video,covers}));
    const metadata=JSON.parse(files.get('发布信息.json').toString());
    assert.equal(metadata.pinned_comment,pinnedComment.trim()||undefined);
    assert.equal(metadata.description,source.description);
    assert.equal(files.get('抖音发布文案.txt').toString().includes('置顶评论\r\n'+pinnedComment.trim()),!!pinnedComment.trim());
  }
});

test('Douyin pack contains the exact finished video, two separate covers and editable publication copy',async()=>{
  const files=await unpack(douyinZip({...copy,video,covers}));
  assert.deepEqual([...files.keys()],['成片.mp4','横版封面.jpg','竖版封面.jpg','抖音发布文案.txt','发布信息.json']);
  assert.deepEqual(files.get('成片.mp4'),video);
  assert.deepEqual(files.get('横版封面.jpg'),covers.landscape.bytes);
  assert.deepEqual(files.get('竖版封面.jpg'),covers.portrait.bytes);
  const meta=JSON.parse(files.get('发布信息.json').toString()),text=files.get('抖音发布文案.txt').toString();
  assert.equal(meta.title,copy.title);assert.equal(meta.description,copy.description);
  assert.deepEqual(meta.topics,['#深圳创业','#小都说财税','#企业经营']);
  assert.equal(meta.covers.portrait.width,1080);assert.equal(meta.covers.landscape.height,1080);
  assert.ok(text.includes(meta.title)&&text.includes(meta.description)&&text.includes(meta.topics.join(' ')));
});

test('archive preserves WebM format and rejects an absent cover, login HTML, or empty metadata',async()=>{
  const webm=Buffer.from([0x1a,0x45,0xdf,0xa3]);
  const files=await unpack(douyinZip({...copy,video:webm,covers}));
  assert.deepEqual(files.get('成片.webm'),webm);
  assert.throws(()=>videoContainer(Buffer.from('<html>login</html>')),/成片/);
  assert.throws(()=>douyinZip({...copy,video,covers:{portrait:covers.portrait}}),/横版封面/);
  assert.throws(()=>douyinZip({...copy,video,covers,topicText:' #  ＃   '}),/话题/);
  assert.throws(()=>douyinZip({...copy,video,covers,description:' '}),/简介/);
  assert.deepEqual(topicsFrom(' #甲 #乙#甲、丙；丁'),['#甲','#乙','#丙','#丁']);
});

test('cropping remains proportional for both layouts and reaches either edge of the frame',()=>{
  assert.deepEqual(cropWindow(1920,1080,1080,1440,0),[0,0,810,1080]);
  assert.deepEqual(cropWindow(1920,1080,1080,1440,1),[1110,0,810,1080]);
  assert.deepEqual(cropWindow(1080,1920,1440,1080,.5),[0,555,1080,810]);
  assert.deepEqual(cropWindow(1080,1920,1080,1920,.5),[0,0,1080,1920]);
});

test('the main preview and completion receipt open the package for the saved render only',()=>{
  const record=job('render_ready',{kind:'render',status:'completed',result:{video_url:'/media/outputs/render_ready/video.mp4',output_revision:4}});
  const h=harness({jobs:[record]});
  h.run("state.chatResultView='video'");
  for(const content of [h.run('chatResultMarkup()'),h.run('chatAssistantMarkup(state.jobs[0])')]){
    assert.match(content,/data-action="douyin-package" data-id="render_ready"/);
    assert.match(content,/下载视频/);
  }
  assert.equal(h.run("douyinButton({...state.jobs[0],kind:'pipeline'})"),'');
  assert.equal(h.run("douyinButton({...state.jobs[0],status:'failed'})"),'');
});

test('client export freezes only publication copy for its own revision and still offers the project ZIP',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'xd-douyin-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  await CloudDB.ensureSeed(env);
  const project=await CloudDB.get(env,'projects','project_demo');
  const form=new FormData();
  form.append('project_id',project.id);form.append('expected_revision',String(project.revision));
  form.append('metadata',JSON.stringify({renderer:'browser-mp4',width:540,height:960,fps:25,duration:11,has_audio:true}));
  form.append('file',new File([video],'sample.mp4',{type:'video/mp4'}));
  const response=await CloudJobs.handle(new Request('https://studio.example/api/jobs/client-render',{method:'POST',body:form}),env,{});
  assert.equal(response.status,201);
  const saved=await response.json();
  assert.ok(saved.result.downloads.some(entry=>entry.url.endsWith('documents.zip')));
  const draft=saved.result.douyin_draft;
  assert.deepEqual(Object.keys(draft).sort(),['description','title','topics']);
  assert.ok(draft.title);assert.ok(draft.description);assert.ok(draft.topics.length);
  const newer={...project,revision:project.revision+1,script:{title:'不应覆盖的新版',body:'后续更改'}};
  assert.deepEqual(draftFor(saved,newer),{draft,current:false});
  delete saved.result.douyin_draft;
  assert.equal(draftFor(saved,newer).draft.description,'');
  assert.deepEqual(draftFor(saved,project),{draft,current:true});
});

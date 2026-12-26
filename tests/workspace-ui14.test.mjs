import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {harness,job,project} from './creative-ui-harness.mjs';

function setup(){
  const h=harness({reducedMotion:true});
  h.run("state.chatDrafts.current='保留这句';renderSimpleCreatePage();initEvents();");
  h.node('#simpleChatInput').value='保留这句';
  return h;
}

test('取消替换、确认期间继续打字都保留原稿，同意才换成新建议',async()=>{
  const h=setup();
  const change=()=>h.run("handleSimpleAction('chat-fill',{dataset:{message:'重写结尾'}})");
  h.run('confirmAction=async()=>false');
  await change();
  assert.equal(h.run("state.chatDrafts.current"),'保留这句');
  assert.equal(h.node('#simpleChatInput').value,'保留这句');
  h.run("confirmAction=async()=>{state.chatDrafts.current='补充';return true}");
  await change();
  assert.equal(h.run('state.chatDrafts.current'),'补充');
  h.run("confirmAction=async()=>true");
  await change();
  assert.equal(h.run("state.chatDrafts.current"),'重写结尾');
  assert.equal(h.node('#simpleChatInput').value,'重写结尾');
  assert.equal(h.posts('/jobs').length,0);
});

test('查模型和点选题不误发未提交的素材或丢失草稿',async()=>{
  const h=setup();
  h.run("state.topics=[{id:'test',title:'一个新方向'}];state.chatReferences.current=['asset'];state.chatQuotes.current=[{id:'q',text:'第一幕'}]");
  await h.run("handleSimpleAction('creative-model',{dataset:{}})");
  assert.equal(h.run('state.chatPending.at(-1).status'),'answered');
  await h.run("handleSimpleAction('chat-topic',{dataset:{id:'test'}})");
  assert.equal(h.run('state.project.topic_id'),undefined);
  assert.equal(h.posts('/jobs').length,0);
  assert.deepEqual(h.plain('state.chatReferences.current'),['asset']);
  assert.equal(h.run('state.chatDrafts.current'),'保留这句');
  h.run("state.chatReferences.current=[];state.chatQuotes.current=[]");
  await h.run("handleSimpleAction('chat-topic',{dataset:{id:'test'}})");
  assert.equal(h.run('state.project.topic_id'),'test');
  assert.equal(h.run('state.chatDrafts.current'),'保留这句');
});

test('首页语速指令先开本地设置，确认前不清除文字、不创建作品',async()=>{
  const h=setup();
  h.run("state.view='home';state.homeDraft='语速快一点';state.homeReferences=[];window.XiaoduTempo={intent:s=>s==='语速快一点'?'lively':null,open:(_,s)=>window.choice=s}");
  await h.run('sendHomeMessage()');
  assert.equal(h.run('window.choice'),'lively');
  assert.equal(h.run('state.homeDraft'),'语速快一点');
  h.run("window.onTempoAccepted(null,window.choice)");
  assert.equal(h.run('state.homeDraft'),'');
  assert.equal(h.requests.filter(r=>r.method==='POST').length,0);
});

test('视频导出期间留在作品里',async()=>{
  const h=setup();
  h.run("state.browserExport={}");
  await h.run("goHome()");
  assert.equal(h.run('state.view'),'create');
});

test('作品时长优先显示当前片，旧成片不盖过分镜',()=>{
  const h=harness({jobs:[job('cut',{kind:'render',status:'completed',result:{video_url:'/media/outputs/test.mp4',output_revision:4,duration:63.68}})]});
  h.run('state.project.scenes=[{duration:2.3},{duration:5.2}]');
  assert.equal(h.run('storyTiming()'),'成片 63.68 秒');
  assert.equal(h.run('state.jobs[0].result.stale=true;storyTiming()'),'分镜约 7.5 秒');
});

test('链接写稿回执丢失后再打开，手改内容仍在，同一次提交只建一份作品和任务',async()=>{
  const h=harness({reducedMotion:true});
  h.run(readFileSync(new URL('../web/reference-link.js',import.meta.url),'utf8'));
  h.setTransport(async(path,o,normal)=>{
    if(path==='/douyin-reference')return {kind:'title',title:'示例'};
    if(path==='/projects'){
      const p=project('draft',{...o.data,script:{body:'',source_ids:[]},scenes:[]});
      h.serverProjects.set(p.id,p);return p;
    }
    const result=await normal(path,o);
    if(path==='/jobs'&&o.method==='POST')throw new Error('回执丢失');
    return result;
  });
  h.run("state.view='home';state.homeDraft='用小都口播 https://www.douyin.com/video/7722536841794161960';providerReady=()=>true;renderEditor();openLinkReview(state.homeDraft)");
  h.node('#refPanel').isConnected=true;
  h.node('#refKind').value='口播';
  h.node('#refSeconds').value='120';
  h.node('#refAsk').value='讲清楚这三点';
  const copy='三家公司跑到外地接活很常见，查下去发现它们没派一个人去工地。钱刚到就转了出去，这笔钱到底去了哪里？';
  h.node('#refCopy').value=copy;
  await h.tick(0);await h.tick(0);await h.tick(0);
  h.node('#refPanel').oninput({target:h.node('#refCopy')});
  await h.node('#refWrite').onclick();
  assert.equal(h.posts('/jobs').length,1,[h.run('state.homeError'),h.node('#refHelp').textContent,h.node('#refWrite').disabled,h.run('state.dialogView')].join(' / '));
  assert.equal(h.run('state.view'),'home');
  h.run('openLinkReview(state.homeDraft)');
  h.node('#refPanel').isConnected=true;
  assert.equal(h.node('#refCopy').value,copy);
  assert.equal(h.node('#refSeconds').value,'120');
  assert.equal(h.node('#refAsk').value,'讲清楚这三点');
  h.node('#refPanel').oninput({target:h.node('#refCopy')});
  await h.node('#refWrite').onclick();
  assert.equal(h.posts('/projects').length,1);
  assert.equal(h.posts('/jobs').length,1);
  assert.equal(h.run('state.view'),'create');
});

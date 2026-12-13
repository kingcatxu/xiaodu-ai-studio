import assert from 'node:assert/strict';
import test from 'node:test';
import {harness,deferred} from './creative-ui-harness.mjs';
import {CloudMarket} from '../worker/market.js';

const sampleId='7708194951012510377';
const fixture={
  as_of:'2026-12-13',notice:'测试快照口径',
  examples:Array.from({length:7},(_,index)=>({
    id:'770819495101251037'+index,author:'作者'+index,title:'主题'+index,pattern:'核对订单',use:'当面核对一张订单。',
    source:'题名',observation:'依据<svg>标题',limit:'只能判断题材',signal:'对照',date:'2026-10-11',
    likes:index===1?null:index,saves:index===0?9:index,followers:index===2?800:null
  })),
  benchmarks:{dehui:{total:64,median:42.5,top3_share:96.35}}
};
const selector='[data-action="market-use"]';
function studio(data=fixture,draft=''){
  const h=harness();
  h.box.draft=draft;
  h.run(`state.view='home';state.homeDraft=draft;state.homeReferences=['ref'];initEvents();
    $('#simpleChatInput').value=draft;$('#pageContent').innerHTML=creativeInspirationMarkup()`);
  h.setTransport((path,options,normal)=>path==='/market-examples'?data:normal(path,options));
  h.click=target=>h.events.get('click')({target,preventDefault(){}});
  h.open=()=>h.click(h.node('#pageContent').querySelector('[data-action="market-examples"]'));
  h.pick=()=>h.click(h.node('#marketList').querySelector(selector));
  h.search=value=>{const input=h.node('#marketSearch');input.value=value;input.oninput();};
  h.sort=value=>{const order=h.node('#marketOrder');order.value=value;order.onchange();};
  h.ids=()=>h.node('#marketList').querySelectorAll(selector).map(button=>button.dataset.id);
  return h;
}

test('samples open on demand, separate account and video metrics, paginate and rank unknown below zero',async()=>{
  const h=studio();
  assert.deepEqual(h.requests,[]);
  await h.open();
  assert.equal(h.run('state.dialogView'),'market-examples');
  const body=h.node('#dialogBody');
  for(const text of ['测试快照口径','2026-12-13','96.35%','42.5','作品点赞','作品收藏','账号粉丝','观察依据','只能判断题材','2026-10-11 发布']){
    assert.ok(body.textContent.includes(text),text);
  }
  assert.equal(body.querySelector('svg'),null);
  assert.equal(h.ids().length,5);
  assert.equal(h.ids()[0],fixture.examples[6].id);
  assert.equal(h.node('#marketPrevious').disabled,true);
  h.node('#marketNext').onclick();
  assert.deepEqual(h.ids(),[fixture.examples[0].id,fixture.examples[1].id]);
  assert.deepEqual(h.node('#marketList').querySelectorAll('.selected').map(n=>n.textContent.trim()),['作品点赞 0','作品点赞 —']);
  assert.equal(h.node('#marketNext').disabled,true);
  h.sort('saves');
  assert.equal(h.ids()[0],fixture.examples[0].id);
  h.sort('followers');
  assert.equal(h.ids()[0],fixture.examples[2].id);
  h.search('作者1');
  assert.deepEqual(h.ids(),[fixture.examples[1].id]);
  h.search('没有此主题');
  assert.deepEqual(h.ids(),[]);
  assert.match(body.textContent,/没有找到样本/);
  assert.deepEqual(h.requests,[{method:'GET',path:'/market-examples'}]);
  assert.equal(h.run('state.dialogDirty'),false);
});

test('use only a known video path, escape display text and keep sample outcomes separate',async()=>{
  const row={...fixture.examples[0],author:'<script>',title:'<img src=x>',source:'评论',signal:'高收藏',shipin:'javascript:alert(1)'};
  const h=studio({...fixture,examples:[row,{...row,id:Number(row.id)},{...row,id:row.id+'/redirect'}],
    results:[{id:row.id,works:2,views:4000,inquiries:9,appointments:3,contracts:0}]});
  await h.open();
  const list=h.node('#marketList'),link=list.querySelector('a');
  assert.deepEqual(h.ids(),[row.id]);
  assert.equal(link.getAttribute('href'),'https://www.douyin.com/video/'+row.id);
  assert.equal(link.getAttribute('rel'),'noopener noreferrer');
  assert.equal(list.querySelectorAll('a').length,1);
  assert.equal(list.querySelector('img,script,svg'),null);
  assert.match(list.textContent,/高收藏/);
  const results=list.querySelector('.market-results').textContent;
  assert.match(results,/我的 2 部作品 · 4,000 次播放/);
  assert.match(results,/每千播放 有效咨询 2\.25 预约 0\.75 签约 0\.00/);
  assert.match(results,/不能据此判断/);
});

test('the evidence disclosure links only to a valid Douyin transcript and shows available interactions including zero',async()=>{
  const transcript='7631762832148695083';
  const h=studio({...fixture,examples:[{...fixture.examples[0],shipin:transcript,comments:0,shares:1084},{...fixture.examples[1],comments:2}]});
  await h.open();
  const [details,partial]=h.node('#marketList').querySelectorAll('details');
  assert.match(details.textContent,/评论 0 · 分享 1,084/);
  assert.equal(details.querySelector('a').getAttribute('href'),'https://www.douyin.com/shipin/'+transcript);
  assert.equal(details.querySelector('a').getAttribute('rel'),'noopener noreferrer');
  assert.match(partial.textContent,/评论 2/);
  assert.doesNotMatch(partial.textContent,/分享/);
  assert.equal(partial.querySelector('a'),null);
});

test('the real catalog opens an editable original drama brief with the selected reference at the end, never sends it',async()=>{
  const data=CloudMarket.catalog(),sample=data.examples.find(row=>row.id===sampleId);
  const h=studio(data);
  h.run("state.series_catalog=[{id:'case',title:'小都查账',premise:'今天核对退款'}];state.homeSeriesId='case'");
  await h.open();
  assert.match(h.node('#dialogBody').textContent,/小都查账.*今天核对退款/);
  h.search(sample.title);
  const choice=h.node('#marketList').querySelector(`[data-id="${sampleId}"]`);
  assert.equal(choice.textContent,'按此方向写');
  await h.click(choice);
  const input=h.node('#simpleChatInput'),message=h.run('state.homeDraft');
  assert.equal(input.value,message);
  assert.equal(h.box.document.activeElement,input);
  assert.match(message,/写一集经营短剧.*老板委托子都/);
  assert.match(message,/原创.*不得出现样本编号/);
  assert.ok(message.endsWith('参考样本 '+sampleId));
  assert.equal(CloudMarket.selected(message).id,sampleId);
  assert.ok(message.includes(sample.use));
  assert.ok(!message.includes(sample.author)&&!message.includes('https://'));
  assert.equal(h.run('state.dialogView'),null);
  assert.deepEqual(h.plain('state.homeReferences'),['ref']);
  const project=h.plain("homeProjectData(state.homeDraft,'request')");
  assert.equal(project.format,'短剧');
  assert.equal(project.settings.series.id,'case');
  assert.ok(!project.name.includes(sampleId));
  assert.equal(h.run("homeProjectData(state.homeDraft,'request','').format"),'短剧');
  assert.deepEqual(h.requests,[{method:'GET',path:'/market-examples'}]);
});

test('append requires an explicit click and preserves original text, rejects duplicate references, changed or oversized drafts',async()=>{
  const draft='  网店老板收到退款通知。\n 保留原来的结尾。';
  const h=studio(fixture,draft);
  await h.open();
  assert.equal(h.run('state.homeDraft'),draft);
  assert.equal(h.node('#marketList').querySelector(selector).textContent,'追加到草稿');
  await h.pick();
  assert.ok(h.run('state.homeDraft').startsWith(draft+'\n\n'));
  assert.equal(h.requests.length,1);
  const duplicate=studio(fixture,'参考样本：'+sampleId);
  await duplicate.open();
  assert.ok(duplicate.node('#marketList').querySelector(selector).disabled);
  const stale=studio();
  await stale.open();
  stale.run("$('#simpleChatInput').value=state.homeDraft='刚输入的新想法'");
  await stale.pick();
  assert.equal(stale.run('state.homeDraft'),'刚输入的新想法');
  const long=studio(fixture,'甲'.repeat(1999));
  await long.open();
  await long.pick();
  assert.equal(long.run('state.homeDraft'),'甲'.repeat(1999));
  assert.match(long.node('#marketMessage').textContent,/超过 2000/);
});

test('an old market response or detached selection cannot take over a later session',async()=>{
  const gate=deferred(),h=studio(gate.promise);
  const pending=h.open();
  h.run("state.dataEpoch++;state.view='create'");
  gate.resolve(fixture);
  await pending;
  assert.equal(h.run('state.dialogView'),null);
  const next=studio();
  await next.open();
  const choice=next.node('#marketList').querySelector(selector);
  next.search('无此样本');
  await next.click(choice);
  assert.equal(next.run('state.homeDraft'),'');
});

test('current consultation review includes market notes and omits stale findings',()=>{
  const h=harness();
  h.run(`state.project.workflow={quality:{findings:[{code:'CRAFT_MARKET_CLONE',line:2,message:'复用原句',suggestion:'换成当面核单'}]}};
    renderConsultation(state.project,{current:true,title:'发布计划'})`);
  assert.match(h.node('#dialogBody').textContent,/第 2 句.*复用原句.*换成当面核单/);
  h.run("renderConsultation(state.project,{current:false,title:'旧作品'})");
  assert.doesNotMatch(h.node('#dialogBody').textContent,/复用原句/);
});

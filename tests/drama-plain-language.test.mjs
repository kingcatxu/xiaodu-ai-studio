import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudCaseDrama as cases} from '../worker/case-drama.js';
import {CloudDramaWriting as writing} from '../worker/drama-writing.js';
import {CloudDuo as duo} from '../worker/duo.js';
import {CloudWritersEditor as editor} from '../worker/writers-editor.js';
import {CloudWritersDirector as director} from '../worker/writers-director.js';

const cast=[{id:'owner',name:'刘姐'},{id:'xiaodu',name:'小都'}];
const inputFor=words=>({cast,lines:words.map((text,i)=>({speaker:cast[i%2].id,text}))});

test('the editor points to editable jargon without coaching an actor from future lines',()=>{
  const input=inputFor([
    '在此提醒大家，别耽误了。',
    '他写的是「相关凭证」，到底要哪张？',
    '人家都催到门口了，快看看。',
    '需要对上述材料进行核查。',
    '你倒是说说还缺什么呀？'
  ]);
  input.requirements='第一句别改';
  const {payload,prompt}=editor.request(input);
  assert.match(prompt,/大白话/);
  assert.deepEqual(payload.speech_notes.map(n=>n.line),[4]);
  assert.match(payload.speech_notes[0].tip,/上述材料|进行核查/);
  const take=director.rehearsal(input,[],'xiaodu',{line:2,index:1}).request;
  assert.match(take.prompt,/大白话/);
  assert.doesNotMatch(JSON.stringify(take.payload),/speech_notes|核查|上述材料/);
  assert.equal(editor.request({...input,locked:true}).payload.speech_notes,undefined);
  assert.match(writing.storyRule({original:true}),/大白话.*已锁定的原文逐句保留/);
});

test('everyday words can preserve a pending status but cannot invent an approval or receipt',()=>{
  for(const [original,good,bad] of [
    ['申请已提交，尚待审核。','申请交了，还得等他们审。','申请交了，已经办好了。'],
    ['这笔货款还未到账。','这批货的钱还没到呢。','这批货的钱已经到了。'],
    ['等待回款后再发货。','等钱到了，再发货。','钱到了，赶紧发货。']
  ]){
    const input=inputFor(['这事到底到哪一步了？',original,'那我先去回个电话，免得人家干等着。']);
    const apply=text=>editor.apply(input,{edits:[{line:2,original,text}]});
    assert.equal(apply(good).lines[1].text,good);
    assert.equal(apply(bad).count,0);
    assert.equal(input.lines[1].text,original);
  }
});

test('a comedy can establish a payment in speech without reading out bookkeeping terms',()=>{
  const lines=['窗帘卖得好，今天我发红包！','这张单子您看完了？','这不签名了吗？','您看下面写着还欠一半，钱咱还没收齐呢。','红包先放着，我往里塞张欠条？'];
  const raw={title:'这红包里装什么？',summary:'窗帘送到了，红包能发了吗？',setting:'窗帘店',prop:'红包',
    premise:'老板请小都核实这批窗帘的钱',evidence:'签名下面注明还欠一半',turn:4,decision:5,audit:[],
    turns:lines.map((say,i)=>({say,actor:cast[i%2].id,action:['掏出红包','指着单子','点着签名','翻到收钱那栏','把红包收了回去'][i],reaction:'看向对方'}))};
  assert.equal(duo.prepare(raw,35).body.split('\n')[3],'xiaodu：'+lines[3]);
  raw.turns[3].say='签了名又怎么样？';
  assert.throws(()=>duo.prepare(raw,35),/说清/);
});

const brief='建筑公司在两千多公里外接单。稽查员查出税务代理用空壳公司拆分业务、虚开发票，三家公司年开票额接近500万，开票IP相同。扣掉手续费后钱流进税务代理的账户。移送公安机关，139家下游企业立案检查。';
test('case examples are specific to supplied facts and ignore comments',()=>{
  const request=source=>cases.request(source,cast,{},{});
  const tax=request(brief);
  assert.match(tax.dialogue_example,/谁派人去过.*进了你的账户/);
  assert.match(tax.invoice_check,/共用IP只能引出疑问/);
  const other=request('普法短剧，警方查获假冒食品。评论区里有人说'+brief);
  assert.equal(other.dialogue_example,undefined);
  assert.equal(other.invoice_check,undefined);
  assert.doesNotMatch(other.direction,/税务代理|小都/);
});

test('everyday questions and a spoken procedural result still require the case figures and evidence',()=>{
  const lines=inputFor([
    '跑外地干活怎么了？',
    '三家公司，工地都在两千多公里外。谁去干过活？',
    '我只管给他们开票。',
    '每家年开票都挨着五百万，开票的网络地址也一样。',
    '他们让我拆开办的。',
    '查过了，都是空壳。扣了手续费，剩下的钱怎么进了你的账户？',
    '我帮他们虚开发票，就是想多挣点钱。',
    '税务代理已移送公安机关。还有一百三十九家下游企业，税务局立了案，正在查。'
  ]).lines;
  const scene_directions=lines.map(()=>({setting:'询问室',action:'翻开记录',camera:'近景',interaction:'看向记录',source:'llm',visible_actor_ids:['owner','xiaodu']}));
  const reasons=[{actor_id:'owner',reason:'税务代理'},{actor_id:'xiaodu',reason:'稽查员'}];
  const review=rows=>cases.review(brief,{scene_directions},{title:'谁干的活？',casting:{reasons},scene_directions},false,null,rows);
  assert.equal(review(lines).case_drama.roles.owner,'税务代理');
  for(const [a,b,reason] of [['一百三十九','一百三十',/139家/],['立了案，正在查','有问题',/立案检查/],['进了你的账户','没了',/资金去向/]]){
    assert.throws(()=>review(lines.map(r=>({...r,text:r.text.replace(a,b)}))),reason);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {CloudAPI} from '../worker/api.js';
import {CloudCuePicker} from '../worker/cue-picker.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudJobs} from '../worker/jobs.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

const window={};
for(const name of ['cue-picker','caption-lab','transcript-cut','launchpad']){
  vm.runInNewContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),{window,TextDecoder});
}
const {recommend,payload,ranges}=window.CuePicker;
const {select,request}=CloudCuePicker;
const cues=['片头','工程款到了吗？','去查回单。','后来才发现','钱刚进来就转走了。','片尾'].map((text,i)=>({start:i*4,end:i*4+3.6,text}));
const input=payload(cues,15,'工程款');
const rows=request(input);

test('local picks use complete lines, answer the question and stay in the requested time',()=>{
  const result=recommend(cues,15,'工程款，回单');
  assert.ok(result.length<=3&&result.length);
  for(const r of result){
    assert.ok(r.indexes.includes(1)||r.indexes.includes(2));
    const parts=ranges(cues,r.indexes);
    assert.equal(parts.length,1);
    assert.ok(parts[0].end-parts[0].start<=15);
  }
  assert.equal(recommend(cues,30,'无关').length,0);
  assert.equal(recommend(cues,31).length,0);
  assert.equal(recommend([{start:0,end:18,text:'很长'}],15).length,0);
});
test('caption intervals preserve source order and reject invalid source indexes',()=>{
  const spans=ranges(cues,[0,1,3,4]);
  assert.equal(spans.length,2);
  assert.equal(spans[1].text,'后来才发现  钱刚进来就转走了。');
  for(const bad of [[-1],[1,1],[3,2],[cues.length]])assert.throws(()=>ranges(cues,bad));
});
test('AI input only contains user-approved captions, millisecond times and preferences',()=>{
  const body=payload([{...cues[0],text:'你说\n什么？',url:'hidden',filename:'private'}],30,'  案件 ');
  assert.deepEqual(JSON.parse(JSON.stringify(body)),{focus:'案件',seconds:30,rows:[{text:'你说 什么？',start:0,end:3600}]});
  assert.equal(request(body).target_ms,30000);
  assert.throws(()=>payload(Array(201).fill(cues[0]),30,''));
  assert.throws(()=>payload(Array(11).fill({...cues[0],text:'好'.repeat(600)}),30,''));
});
test('worker rejects overlong, disordered or malformed inputs and extra fields',()=>{
  for(const body of [{...input,focus:'a'.repeat(43)},{...input,seconds:12},{...input,rows:[]},
    {...input,url:'a'},{...input,rows:input.rows.slice().reverse()},{...input,rows:[{start:0,end:300001,text:'a'}]},
    {...input,rows:[{start:0,end:1.5,text:'a'}]},{...input,rows:[{start:0,end:7,text:'a',file:'secret'}]}])
    assert.throws(()=>request(body),e=>e.status===400);
});
test('worker only accepts non-overlapping in-range selections, never generated captions',()=>{
  assert.deepEqual(select(rows,{ranges:[[2,3],[5,5]]}),{indexes:[1,2,4]});
  for(const result of [{ranges:[[1,6]]},{ranges:[[1,2]],rewritten:'谣言'},...[
    [],[[0,1]],[[2,1]],[[3,5],[5,6]],[[1,99]],[[1,'2']],[[1,1,1]],[[3,4],[1,2]]
  ].map(ranges=>({ranges}))])assert.throws(()=>select(rows,result),e=>e.status===502);
});
test('API invokes the script provider exactly once and only on a valid POST',async t=>{
  const env=await createLocalEnv({memory:true});
  t.after(()=>env.DB.close());
  const mock=t.mock.method(CloudJobs,'llmJSON',async(e,data,system,opts)=>{
    assert.equal(opts.profile,'script');
    assert.equal(data.rows[1].id,2);
    assert.ok(system.includes('断章取义'));
    return {ranges:[[2,3]],_generation:{foo:true}};
  });
  const url='https://studio.test/api/cue-picker';
  const call=data=>CloudAPI.handle(new Request(url,data?{method:'POST',body:JSON.stringify(data),headers:{origin:'https://studio.test','content-type':'application/json'}}:{}),env,{});
  assert.equal((await call()).status,405);
  await assert.rejects(call({}),e=>e.status===400);
  assert.equal(mock.mock.callCount(),0);
  assert.deepEqual(await (await call(input)).json(),{indexes:[1,2]});
  assert.equal(mock.mock.callCount(),1);
});
test('caption picking excludes company details at the provider boundary without changing script generation',async t=>{
  const env=await createLocalEnv({memory:true});
  t.after(()=>env.DB.close());
  Object.assign(env,{XIAODU_STANDALONE:true,XIAODU_USER:{id:'a'.repeat(32),role:'user',company:'测试公司名',profile:{about:'测试简介'}},
    XIAODU_LLM_API_KEY:'local-test-key',XIAODU_LLM_MODEL:'local-test'});
  const sent=[];
  t.mock.method(CloudProviders,'chatJSON',async(config,prompt,body)=>{
    sent.push(body);return {data:{ranges:[[1,1]]}};
  });
  assert.deepEqual(await CloudCuePicker.write(env,input),{indexes:[0]});
  assert.equal(sent.length,1);
  assert.equal(sent[0].workspace,undefined);
  assert.doesNotMatch(JSON.stringify(sent[0]),/测试公司名|测试简介/);
  await CloudJobs.llmJSON(env,{task:'normal'});
  assert.equal(sent[1].workspace.company,'测试公司名');
  assert.equal(sent[1].workspace.profile.about,'测试简介');
});
test('dropping film with VTT or SRT offers all compatible exits in either order',async()=>{
  const movie={name:'video.mp4',size:123};
  for(const ext of ['srt','vtt']){
    const sub={name:'test.'+ext,size:125,arrayBuffer:async()=>Buffer.from((ext==='vtt'?'WEBVTT\n\n':'')+'1\n00:00:00.000 --> 00:00:02.000\n第一句话')};
    for(const pair of [[sub,movie],[movie,sub]]){
      const list=await window.LaunchPad.plan(pair);
      assert.deepEqual(Array.from(list,r=>r[0]),['subtitle-film','transcript-cut','video-cards','motion-studio','pace-studio']);
      assert.equal(list[3][1].subtitleFile,sub);
      assert.equal(list[0][1].cues[0].end,2000);
      assert.equal(list[1][1].file,movie);
      assert.equal(list[2][1].subtitleFile,sub);
    }
  }
});

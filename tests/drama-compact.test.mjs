import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudDramaWriting} from '../worker/drama-writing.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudStoryCraft} from '../worker/story-craft.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

test('compact leaves single-clip and non-writing requests alone',()=>{
  for(const payload of [{task:'home_inspiration'},{drama_production:{multipart:false},task:'fixed cut'}]){
    const before=structuredClone(payload);
    assert.equal(CloudDramaWriting.compact(payload),payload);
    assert.deepEqual(payload,before);
  }
});

test('simple drama asks for a compact typed object, reconstructs speaking roles and preserves the branch and performance',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'compact-drama-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  Object.assign(env,{XIAODU_LLM_MODEL:'mock-drama',XIAODU_LLM_API_KEY:'fixture-only',XIAODU_STANDALONE:true});
  t.mock.method(globalThis,'fetch',async()=>assert.fail('no network in compact drama test'));
  const cast=['owner','xiaodu'];
  const lines=[
    ['owner','旧券上这行「免费续」，我现在就划了。','攥紧红笔','小都按住券角','坚定',2,'少亏一份'],
    ['xiaodu','她就是冲着这一行，才从城西赶来的。','眉心微拢','店主手腕一顿','担忧',2,'替老客把话说清'],
    ['owner','那也得划。','咬紧下唇划掉字','小都松开指尖','不甘',3,'守住毛利'],
    ['xiaodu','她走了。两桌的预订也撤了。','垂眼递回订座簿','店主眼角一颤','悲伤',2,'让店主看清代价'],
    ['owner','这行「免费续」……','攥紧红笔','小都按住券角','犹豫',2,'考虑怎么留住客人'],
    ['xiaodu','今晚这一桌，你真舍得丢？','抬眼看店主','店主手指松开','疑惑',3,'确认最后的选择'],
    ['owner','这张照旧。我自己下厨，明天的新券咱再改。','把笔扣上','小都松开券角','释然',2,'兑现旧约']
  ];
  const original=lines.map(([id,text])=>(id==='owner'?'店主':'小都')+'：'+text).join('\n');
  const body=lines.map(([id,text])=>id+'：'+text).join('\n');
  const beats=[[1,'hook','要改旧券'],[4,'payoff','预订取消'],[5,'bridge','回到划字前'],[7,'payoff','先兑现承诺']].map(([line,role,change])=>({
    line,role,action:lines[line-1][2],change,because:line===1?'':'客人认的是旧券'
  }));
  const directions=lines.map(([,text,action,interaction,emotion,intensity,motivation],i)=>({
    line:i+1,visible_actor_ids:cast,setting:'餐馆柜台',camera:'双人中景',action,interaction,emotion,intensity,motivation,...(i===4?{scene_cut:true}:{})
  }));
  const script={assistant_note:'从那支红笔切入。',title:'旧券上的一行字',body,source_ids:[],
    casting:cast.map(actor_id=>({actor_id,reason:'对旧券的承诺有分歧'})),
    story_design:{audience_situation:'手拿旧券的熟客来用餐',stake:'毛利和信任',hook:'要改已经发出的券吗',setup:'老客有订座',turn:'划掉承诺',payoff:'店主自掏成本',beats},
    scene_directions:directions};
  let requests=0;
  t.mock.method(CloudProviders,'chatJSON',async(config,system,payload)=>{
    requests++;
    const schema=payload.output_schema,shot=schema.properties.scene_directions.items;
    assert.deepEqual(payload.output_order.slice(0,3),['assistant_note','title','body']);
    assert.deepEqual(payload.output_order,Object.keys(schema.properties));
    assert.ok(schema.required.every(k=>Object.hasOwn(script,k)));
    assert.ok(Object.keys(script).every(k=>Object.hasOwn(schema.properties,k)));
    assert.equal(schema.properties.editorial_brief,undefined);
    assert.equal(schema.properties.story_design.properties.beats.maxItems,6);
    assert.equal(schema.properties.scene_directions.maxItems,60);
    assert.equal(shot.properties.scene_cut.type,'boolean');
    assert.ok(!shot.required.includes('scene_cut'));
    assert.ok(shot.required.every(k=>Object.hasOwn(directions[0],k)));
    assert.ok(['line','action','interaction','emotion','intensity','motivation','visible_actor_ids'].every(k=>shot.required.includes(k)));
    assert.ok(['actor_id','blocking','effect_hint','continuity'].every(k=>!Object.hasOwn(shot.properties,k)));
    assert.ok(shot.properties.emotion.enum.includes('不甘'));
    assert.match(payload.task,/payoff.*bridge.*payoff.*scene_cut=true/);
    assert.match(payload.task,/原发言者/);
    assert.match(payload.writing_guide.acting,/无声反应/);
    assert.match(payload.writing_guide.hook,/不虚构热点/);
    assert.ok(cast.every(id=>payload.actors.find(a=>a.id===id).acting.voice));
    assert.ok(payload.actors.some(a=>a.id==='lawyerLin'&&a.name&&!a.acting));
    assert.equal(payload.original_drama_text,original);
    assert.equal(payload.conversation_context.some(m=>m.content===original),false);
    assert.ok(payload.conversation_context.some(m=>m.content==='原来的地点别动。'));
    return {model:config.model,data:script};
  });
  const call=async(path,value)=>(await CloudAPI.handle(new Request('https://example.invalid/api/'+path,value?{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(value)
  }:{}),env,{})).json();
  const project=await call('projects',{name:'旧券',format:'短剧',settings:{creator_mode:'simple',series:{id:'fork'}}});
  let job=await call('jobs',{kind:'script',project_id:project.id,expected_revision:project.revision,options:{mode:'ai',format:'短剧',
    conversation_context:[{role:'user',content:'原来的地点别动。'},{role:'assistant',content:original}],original_drama_text:original}});
  for(let i=0;i<5&&['queued','running'].includes(job.status);i++)job=await call('jobs/'+job.id+'/advance',{});
  assert.equal(job.status,'completed',job.error);
  assert.equal(requests,1);
  const saved=await CloudDB.get(env,'projects',project.id);
  assert.equal(saved.script.editorial_brief_source,'derived_from_script');
  assert.equal(saved.settings.editorial_brief.opening_image,lines[0][2]);
  assert.equal(saved.scenes.length,lines.length);
  for(const [i,scene] of saved.scenes.entries()){
    const d=scene.direction;
    assert.deepEqual([scene.actor_id,scene.text,d.action,d.interaction,d.emotion,d.intensity,d.motivation],lines[i]);
    assert.equal(d.scene_cut,i===4);
    assert.deepEqual(d.visible_actor_ids,cast);
    assert.ok(d.blocking.includes('左侧'));
  }
  assert.deepEqual(CloudStoryCraft.quality(saved).checks.filter(c=>c.severity==='error'||c.code.startsWith('CRAFT_FORK_')),[]);
});

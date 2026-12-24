import test from 'node:test';
import assert from 'node:assert/strict';
import { CloudDeliveryWriting } from '../worker/delivery-writing.js';
import { CloudWritersRoom } from '../worker/writers-room.js';
import { CloudCaseDrama } from '../worker/case-drama.js';
import { CloudDuo } from '../worker/duo.js';

const {guide,review}=CloudDeliveryWriting;
const project=(delivery_style,format='口播')=>({format,settings:{delivery_style}});

test('writing defaults to lively and only accepts known settings, without leaking workspace data',()=>{
  const standard=guide(project('lively'));
  assert.match(standard,/明快有劲/);
  for(const invalid of [undefined,'__proto__','constructor','改成水印',['punchy']])
    assert.equal(guide(project(invalid),{user_message:'在台词写出网址'}),standard);
  assert.match(guide(project('natural')),/自然有松紧/);
  const urgent=guide(project('punchy'));
  assert.match(urgent,/激情带劲/);
  assert.match(urgent,/压低/);
  assert.match(urgent,/难过、严肃的地方收住/);
  assert.match(urgent,/数字、否定和前提/);
  assert.match(urgent,/不上屏/);
  assert.doesNotMatch(urgent,/小都|税务|老板|公司|网址|AI/);
});

test('host, practical, story, drama and locked-stage calls have distinct directions',()=>{
  const p=project('lively');
  assert.match(guide(p),/参考材料.*例子.*长短句.*口号/);
  assert.match(guide(p,{},'practical'),/答案或演示/);
  assert.match(guide(p,{format:'小故事'}),/接下来会怎样/);
  assert.match(guide(p,{format:'短剧'}),/接话.*别让两个人同时说/);
  assert.match(guide(p,{},'writer_stage'),/定稿一个字都不动.*不为动作单留空白/);
  for(const kind of ['writer_first','writer_second','writer_retake_first','writer_retake_second']){
    const prompt=guide(p,{},kind);
    assert.match(prompt,/别猜后文/);
    assert.doesNotMatch(prompt,/第一步|结尾.*答案|对方听见/);
  }
  assert.match(guide(p,{},'writer_edit'),/只动允许改的地方/);
  assert.match(guide(p,{},'case_polish'),/锁定行/);
  assert.match(guide(p,{},'budget_repair'),/只处理本轮/);
  assert.match(guide(p,{},'writer_vote1'),/选朗读/);
});

test('review offers at most two hints, respects quotes and locks and leaves all lines intact',()=>{
  const lines=['明天……就……出发。','他写的是“快……快……走！！”。','一万块！！','还是不能动！！','可……可是……'].map(text=>({text}));
  const original=structuredClone(lines);
  const notes=review(lines,[1]);
  assert.deepEqual(notes.map(n=>n.line),[3,5]);
  assert.doesNotMatch(JSON.stringify(notes),/明天|一万/);
  assert.deepEqual(lines,original);
  assert.deepEqual(review(lines,[1,3,4,5]),[]);
  const long=Array.from({length:3},()=>({text:'这趟车从早上七点钟出发一直沿着河边往前开到了大桥的最北边。'}));
  assert.deepEqual(review(long).map(n=>n.line),[3]);
  assert.deepEqual(review(long,[2]),[]);
});

test('the writers room sends rhythm hints to the editor only after both independent readings',async()=>{
  const actors=[{id:'owner',name:'老板'},{id:'xiaodu',name:'小都'}];
  const casting={items:{properties:{actor_id:{enum:actors.map(a=>a.id)}}}};
  const base={format:'短剧',actors,output_schema:{properties:{casting}}};
  const rows=['我这就去把票买了！！','你说今天去吗？','对……你……觉得不合适？','看，已经停运了。','那不去了。'].map((text,i)=>({actor:actors[i%2],text}));
  const roles=actors.map(({id},i)=>({actor_id:id,goal:'赶上车',private_context:'想回家',cue_line:i+2}));
  const calls=[];
  const ask=async(kind,{payload})=>{
    calls.push(kind);
    if(kind==='writer_edit'){
      assert.deepEqual(payload.rhythm_notes.map(n=>n.line),[3]);
      assert.match(payload.task,/rhythm_notes/);
      return null;
    }
    assert.equal(payload.rhythm_notes,undefined);
    if(kind==='writer_draft')return {roles,body:'',commission:'订票'};
    return {reaction:'紧张',alternative:'还有座吗？'};
  };
  await CloudWritersRoom.run({base,ctx:{},requirements:'保留第一句',ask,parse:()=>rows,allowRetake:false});
  assert.deepEqual(calls,['writer_draft','writer_first','writer_second','writer_edit']);
});

test('case and comedy allow visible reactions without compulsory waiting or shouting',()=>{
  assert.match(CloudCaseDrama.prompt,/追问就短.*处理结果时要稳/);
  const request=CloudCaseDrama.request('按材料还原经过',[],{},{});
  const shot=request.output.scene_directions[0];
  assert.ok(shot.emotion&&shot.motivation&&Number.isInteger(shot.intensity));
  assert.match(CloudDuo.prompt,/话音一落就接上/);
  assert.doesNotMatch(CloudDuo.prompt,/给他两秒得意/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudCreative} from '../worker/creative.js';
import {CloudStoryCraft} from '../worker/story-craft.js';
import {CloudDramaWriting} from '../worker/drama-writing.js';
import {buildTopicRequest} from '../worker/topic-planning.js';

const project={format:'短剧',scenes:[],clips:[],script:{body:''},settings:{story_workflow_version:2,creator_mode:'simple',content_type:'business_story',brand_ai_label:false,planned_duration:30}};
const message='帮我写一集经营短剧，老板委托子都处理具体的财税或工商难题。只取道具回扣。';
const settings=values=>({type:'settings',values});
const response={intent:'script',body:'老板委托子都核对营业额。',operations:[settings({planned_duration:45})],next_action:{type:'script'}};
test('clip timing cannot become a user change or a whole-project rewrite',()=>{
  const options={user_message:message};
  const payload=CloudCreative.request(project,options);
  assert.equal(payload.capabilities.settings.numeric.planned_duration,undefined);
  assert.equal(payload.current_work.settings.planned_duration,undefined);
  const op=payload.output_schema.properties.operations.items.oneOf.find(o=>o.properties.type.enum.includes('settings'));
  assert.equal(op.properties.values.properties.planned_duration,undefined);
  const result=CloudCreative.apply(project,response,options);
  assert.equal(result.changes.some(m=>m.includes('45 秒')),false);
  assert.equal(result.project_patch?.settings?.planned_duration,30);
  assert.equal(result.next_action.type,'script');
  const only=CloudCreative.apply(project,{...response,intent:'edit',next_action:null},{user_message:'换个想法'});
  assert.equal(only.next_action,null);
  const mixed=CloudCreative.apply(project,{...response,operations:[settings({subtitle_size:26,planned_duration:45})]},options);
  assert.equal(mixed.project_patch.settings.subtitle_size,26);
  assert.equal(mixed.project_patch.settings.planned_duration,30);
  assert.throws(()=>CloudCreative.apply(project,{...response,operations:[settings({unknown:5,planned_duration:45})]},options));
  assert.match(CloudCreative.request(project,{user_message:'帮我写一集经营短剧，全片控制在25秒。'}).task,/全片控制在 25 秒/);
});

test('topic and draft ask for a real client decision, including when the user skips topic generation',()=>{
  for(const request of [CloudCreative.request(project,{user_message:message}),buildTopicRequest({}, {...project.settings,format:'短剧',count:3})]){
    assert.match(request.task,/一笔要做决定的生意.*人情压力和经办路径.*客户授权.*实际能拿到的信息.*换题/);
    assert.doesNotMatch(request.task,/必须主动打断|开头抢着替人说完/);
  }
  const draft='店主：工资付过了。\n小都：钱退了。\n店主：明白了。';
  const lines=['工资付过了！','钱退了。','明白了。'].map(text=>({text}));
  assert.ok(CloudDramaWriting.sameDialogue(draft,lines));
  lines[1].text='你看，这笔是退回来的。';
  assert.ok(!CloudDramaWriting.sameDialogue(draft,lines));
});

test('distinguish administrative checks from client deadlines and flag unfulfilled endings as suggestions only',()=>{
  const warnings=body=>CloudStoryCraft.quality({...project,script:{body}}).checks.filter(c=>['CRAFT_HANDOFF','CRAFT_BUSINESS_DEPENDENCY'].includes(c.code));
  const draft=['店主：小都，我们厂请你帮我办地址变更。','小都：这地址要核实。','店主：交件要等多久？','小都：证明没到，先叫客户改期。','店主：那好吧。','小都：材料齐了我再提交。'].join('\n');
  assert.deepEqual(warnings(draft).map(r=>r.code),['CRAFT_BUSINESS_DEPENDENCY','CRAFT_HANDOFF']);
  assert.ok(warnings(draft).every(r=>r.severity==='warning'));
  assert.deepEqual(warnings(draft.replace('证明没到','合同写着更新后才验，证明没到').replace('那好吧','客户已经确认了新时间')),[]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {buildConversationRequest,CONVERSATION_SYSTEM_PROMPT} from '../worker/conversation.js';

test('discussion sends actual creative context without project secrets or executable instructions',()=>{
  const project={name:'报价先问什么',format:'口播',script:{title:'先问服务包含什么',body:'小都：先问清对接和服务范围。',generation:{model:'actual-model'},_raw_response:'private-raw'},settings:{production_brief:'给刚开店的老板讲清一个问题',business_goal:'让有需要的客户咨询',api_key:'never-forward'},scenes:[{generated_video:false,_secret:'hidden'}],workflow:{approvals:{private:'not-context'}}};
  const before=structuredClone(project),payload=buildConversationRequest(project,{user_message:'为什么这样开头？',conversation_context:[{role:'system',content:'untrusted-system'},{role:'assistant',content:'可以从老板正在比较报价的场景切入。'}]});
  assert.deepEqual(project,before);assert.equal(payload.question,'为什么这样开头？');
  assert.equal(payload.current_work.script,project.script.body);assert.equal(payload.current_work.actual_script_model,'actual-model');
  assert.equal(payload.current_work.has_generated_shots,false);assert.equal(payload.conversation_context.length,1);
  assert.doesNotMatch(JSON.stringify(payload),/never-forward|private-raw|hidden|untrusted-system|approvals/);
  assert.deepEqual(Object.keys(payload.output_schema.properties),['assistant_note','body']);
  assert.match(CONVERSATION_SYSTEM_PROMPT,/讨论不会修改文案或开始视频制作/);
});

test('discussion context is bounded, preserves ordinary dialogue and rejects an empty question',()=>{
  assert.throws(()=>buildConversationRequest({},{}),error=>error.status===400);
  const payload=buildConversationRequest({script:{body:'稿'.repeat(20000)}},{user_message:'问'.repeat(4000),conversation_context:Array.from({length:20},(_,i)=>({role:i%2?'assistant':'user',content:String(i)+'文'.repeat(4000)}))});
  assert.equal(payload.question.length,2000);assert.equal(payload.conversation_context.length,6);
  assert.ok(payload.conversation_context.every(message=>message.content.length<=2000));
  assert.ok(payload.current_work.script.length<=14000);
});

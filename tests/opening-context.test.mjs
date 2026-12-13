import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildTopicRequest} from '../worker/topic-planning.js';
import {CloudCreative} from '../worker/creative.js';
import {CloudReasoning} from '../worker/reasoning.js';
import {CloudDramaWriting} from '../worker/drama-writing.js';

const settings={creator_mode:'simple',story_workflow_version:2,content_type:'business_story'};
const project={format:'短剧',settings,script:{body:'店主：这笔钱呢？\n小都：再看看。'},scenes:[{actor_id:'owner',text:'这笔钱呢？'},{actor_id:'xiaodu',text:'再看看。'}]};
const source=readFileSync(new URL('../web/app.js',import.meta.url),'utf8');

test('business short drama starts with cause, other formats and locked words keep their scope',()=>{
  const topic=format=>buildTopicRequest({},{...settings,format,count:3}).editorial_requirements||'';
  assert.match(topic('短剧'),/第一次刷到本集.*开场白/);
  assert.doesNotMatch(topic('口播'),/第一次刷到本集/);
  const task=CloudCreative.request({format:'短剧',settings},{user_message:'写一集印刷厂委托子都对账的短剧'}).task;
  assert.match(task,/首句.*具体事.*委托子都办什么/);
  assert.match(task,/只听开头两三句.*遮住标题/);
  assert.doesNotMatch(task,/前\s*3\s*秒给个没做完的动作|先报两笔看似冲突的数字/);
  assert.match(CloudDramaWriting.storyRule({original:true}),/只从原稿已有事实.*已锁定的原文逐句保留/);
});

test('an opening complaint is a review, not a write permission or permission to bill a video',()=>{
  for(const question of ['你自己发现了没有：我们写的这些剧本 开始的 都很突然，观众根本不知道前面的事情，就直接让上来：别拦，八万六我输好了！一头雾水。','开头太突然了，根本看不懂','这个开场莫名其妙']){
    assert.equal(CloudCreative.readOnly(question),true);
    assert.equal(CloudReasoning.conversation({question}),'review');
    assert.equal(CloudCreative.wholeStory(project,{user_message:question}),false);
  }
  assert.equal(CloudReasoning.conversation({question:'改开头那句的错别字'}),'edit');
  assert.equal(CloudCreative.wholeStory(project,{user_message:'只改开头那句'}),false);
  assert.equal(CloudReasoning.conversation({question:'把开场改自然一点，铺垫下为什么找子都'}),'rewrite');
  assert.equal(CloudCreative.wholeStory(project,{user_message:'重写开头'}),true);
});

test('saved script offers an optional whole-script draft only when the opening is flagged',()=>{
  const start=source.indexOf('function openingRevisionMarkup('),end=source.indexOf('function creativeScriptMarkup(',start);
  const state={project:{workflow:{quality:{findings:[]}}}};
  const render=new Function('state',source.slice(start,end)+';return openingRevisionMarkup;')(state);
  assert.equal(render({}), '');
  state.project.workflow.quality.findings.push({code:'CRAFT_OPENING_CONTEXT'});
  assert.match(render({}),/opening-rewrite.*填入修改建议/);
  assert.equal(render(null),'');
  state.dirty=true;
  assert.equal(render({}),'');
  const handler=source.split("if(action==='opening-rewrite'){")[1].split("if(action==='chat-fill')")[0];
  assert.match(handler,/chatDrafts.*chatQuotes.*chatReferences/);
  assert.doesNotMatch(handler,/chat-send|sendChat|await api/);
  const question=handler.match(/setChatTarget\(\{type:'script'\},'([^']+)'/)[1];
  assert.equal(CloudCreative.wholeStory(project,{user_message:question,target:{type:'script'}}),true);
  assert.equal(CloudReasoning.conversation({question}),'rewrite');
});

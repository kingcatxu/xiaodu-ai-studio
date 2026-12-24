import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudPlainSpeech as speech} from '../worker/plain-speech.js';
import {CloudCreative} from '../worker/creative.js';
import {CloudJobs} from '../worker/jobs.js';

test('light copy edits retain the speaker, conditions, uncertainty, units and source lines',()=>{
  const body=['小都：在此提醒大家，没收到钱就别发货。','阿姨：如何进行核对？','陈姐：只有满 3 年才可以进行申请。','店主：这笔钱最终流向了谁？','店主：这笔钱最终流向了谁手里？','小都：请将这张订单保存 30 天，可能还要用。'];
  const raw={body:body.join('\n'),source_ids:['notice'],scene_directions:[{line:1,action:'请将这张订单放到桌上。'}]};
  const result=speech.edit(raw);
  assert.deepEqual(result.body.split('\n'),['小都：没收到钱就别发货。','阿姨：怎么核对？',body[2],'店主：这笔钱最后到了谁手里？',body[4],'小都：请把这张订单保存 30 天，可能还要用。']);
  assert.equal(raw.body,body.join('\n'));
  assert.deepEqual(result.scene_directions,raw.scene_directions);
  assert.deepEqual(result.source_ids,raw.source_ids);
  assert.deepEqual(speech.edit(result),result);
});

test('protected text and intentional quotes stay verbatim',()=>{
  const raw={body:'小都：在此提醒大家，先进行核对。'};
  for(const options of [{original_drama_text:raw.body},{quotes:[{text:raw.body}]},{user_message:'请逐字照读'},{revision_note:'只改第三句'}])
    assert.equal(speech.edit(raw,{},options),raw);
  for(const body of ['法条第十二条规定，先进行核对。','小都：屏幕上写着“请将这张表交给窗口”。','原文：请将这份材料交给他。']){
    assert.equal(speech.smooth(body),body);
    assert.deepEqual(speech.notes(body),[]);
  }
  assert.equal(speech.edit({...raw,_restored:true}).body,raw.body);
  assert.equal(speech.edit({...raw,writers_room:{}}).body,raw.body);
});

test('follow the supplied subject, including when a non-business script has no brief',()=>{
  for(const topic of ['衣服晾了一天，袖口怎么还湿着？','两只海獭躲雨','外星人第一次坐高铁','拍个短剧，儿子教爸爸用手机']){
    const project={format:'短剧',settings:{story_workflow_version:2,creator_mode:'simple',production_brief:topic}};
    const {task}=CloudCreative.request(project,{user_message:topic});
    assert.match(task,/题材跟用户走/);
    assert.doesNotMatch(task,/委托子都|两位当事人|霸总/);
  }
  assert.ok(speech.everyday({script:{body:'爸爸：我的手机里怎么多了这么多照片？'}},{user_message:'把整篇文案改成大白话'}));
  for(const topic of ['老板委托子都办事','咖啡馆转让后老顾客的储值余额','续费结算','一笔货款开了三张发票','给我写一集短剧','把整篇文案改成大白话'])
    assert.equal(speech.everyday({},{user_message:topic}),false,topic);
});

test('production review identifies the exact shot and never blocks production over a word choice',async()=>{
  const scenes=['你去看过了吗？','还需对相关材料开展核查。','纸上写着「开展核查」。'].map(text=>({actor_id:'xiaodu',text,duration:4}));
  const project={scenes,script:{body:scenes.map(s=>s.text).join('\n')},settings:{}};
  const result=await CloudJobs.checkProject(project,{}, {knowledge:[],assets:[],actors:[{id:'xiaodu'}]});
  const findings=result.findings.filter(f=>f.code==='PLAIN_SPEECH');
  assert.equal(result.blocking,false);
  assert.equal(findings.length,1);
  assert.equal(findings[0].level,'warning');
  assert.match(findings[0].message,/第 2 镜.*相关材料|第 2 镜.*开展核查/);
  assert.equal(scenes[1].text,'还需对相关材料开展核查。');
});

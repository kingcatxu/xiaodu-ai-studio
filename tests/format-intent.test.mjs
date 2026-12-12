import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudStoryCraft} from '../worker/story-craft.js';

test('distinguishes the requested format from the subject, alternatives and rejected styles',()=>{
  for(const [user_message,expected] of [
    ['特别想拍一集短剧，别改成单人口播','短剧'],
    ['沿用短剧而非口播','短剧'],
    ['别用短剧，还是单人口播吧','口播'],
    ['不要口播改成情景剧','情景剧'],
    ['做一期口播讲讲短剧行业','口播'],
    ['讲讲短剧制作公司的收入',''],
    ['短剧和口播哪个好？',''],
    ['用双人对话演第一集','短剧']
  ])assert.equal(CloudStoryCraft.requestedFormat({user_message}),expected,user_message);
});

test('inherits a proposed drama only on adoption and respects a more recent format choice',()=>{
  const history=[{role:'user',content:'帮我想个开场。'},{role:'assistant',content:'建议用老板和小都的轻剧情短剧。'}];
  const choose=(user_message,revision_note)=>CloudStoryCraft.requestedFormat({user_message,revision_note,conversation_context:history});
  assert.equal(choose('先做一集'),'短剧');
  assert.equal(choose('','按刚才的思路写'),'短剧');
  assert.equal(choose('介绍另一件事'),'');
  assert.equal(choose('换成口播','接着写短剧'),'口播');
  history.push({role:'user',content:'今天拍口播'},{role:'assistant',content:'沿用这个主题。'});
  assert.equal(choose('按这个方案写'),'口播');
});

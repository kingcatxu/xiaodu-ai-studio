import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudStoryCraft} from '../worker/story-craft.js';
import {buildBrandContext} from '../worker/brand-profile.js';

const project={settings:{story_workflow_version:2,content_type:'business_story'},format:'短剧'};
const flags=(body,scenes=[])=>CloudStoryCraft.quality({...project,script:{body,notes:'子都受托代账'},scenes})
  .checks.filter(c=>['CRAFT_COMMISSION_UNCLEAR','CRAFT_SERVICE_UNCLEAR'].includes(c.code));

test('agency work must be audible even when a company appears in stage directions',()=>{
  const inside='店主：少了三十箱，赔钱。\n陈姐：你先把账核对清楚。';
  assert.equal(flags(inside)[0].code,'CRAFT_COMMISSION_UNCLEAR');
  assert.equal(flags(inside)[0].severity,'warning');
  const vague='阿哲：我专门来找子都。\n小都：交给我吧。';
  assert.equal(flags(vague)[0].code,'CRAFT_SERVICE_UNCLEAR');
  const client='阿哲：我请子都帮我办迁址。\n小都：我核对了登记信息，变更申请还没提交。';
  assert.deepEqual(flags(client),[]);
  assert.equal(flags(client,[{text:'把工资扣了。'}])[0].code,'CRAFT_COMMISSION_UNCLEAR');
  assert.deepEqual(flags(''),[]);
});

test('the brief follows a client mandate for both single-host and two-person business stories',()=>{
  for(const format of ['口播','短剧','小故事']){
    const spec=CloudStoryCraft.writingGuide({...project,format});
    assert.match(spec.client_service,/子都/);
    assert.match(spec.client_service,/拒绝/);
  }
  assert.match(buildBrandContext({content_type:'business_story'}).writing_rules.join(''),/外部财税代理公司/);
});

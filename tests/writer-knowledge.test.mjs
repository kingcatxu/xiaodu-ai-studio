import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {CloudWriterKnowledge as K} from '../worker/writer-knowledge.js';
import {CloudLineReview} from '../worker/line-review.js';
import {CloudLineWeights} from '../worker/line-weights.js';
import {CloudSeries} from '../worker/series.js';

test('curated methods resolve to pinned upstream code and all five contribute to the normal session',()=>{
  const sources=JSON.parse(readFileSync(new URL('../research/sources.json',import.meta.url)));
  const ids=K.cards.map(x=>x.id);
  assert.equal(ids.length,new Set(ids).size);
  for(const c of K.cards){
    assert.match(sources[c.repo].commit,/^[a-f0-9]{40}$/);
    assert.ok(c.line>0&&c.path&&!c.path.startsWith('data/'));
  }
  const normal=['writer_draft','writer_first','writer_second','writer_edit','writer_stage'].flatMap(k=>K.select(k));
  assert.deepEqual(new Set(normal.map(c=>c.repo)),new Set(Object.keys(sources)));
  assert.equal(K.summary(['I01','I01','<bad>']).length,1);
  assert.deepEqual(Object.keys(K.summary(ids)[0]),['id','title','source','stage']);
});
test('triggered retrieval stays inside the role and stage boundaries',()=>{
  const has=(kind,payload,id)=>K.select(kind,payload).some(c=>c.id===id);
  assert.ok(has('writer_draft',{user_message:'请写一集跨境结算'},'E03'));
  assert.ok(has('writer_draft',{series_context:{previous:[{}]}},'F01'));
  assert.ok(has('writer_second',{memory:[{}]},'F02'));
  assert.ok(has('writer_stage',{numbered_lines:[{text:'那是预收款账单。'}]},'Z05'));
  assert.ok(has('writer_edit',{check_lines:[3]},'E06'));
  assert.deepEqual(K.select('writer_first',{user_message:'老板的隐情',facts:['保密'],series_context:{previous:[{}]}}),K.select('writer_first'));
  assert.deepEqual(K.select('initial'),[]);
  assert.equal(K.select('topics').length,3);
});
test('dialogue preference model is tied to the corpus and never flags locked words',()=>{
  const corpus=readFileSync(new URL('../training/scenes.jsonl',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  assert.equal(createHash('sha256').update(corpus).digest('hex'),CloudLineWeights.sha256);
  const weak='经过核对存在差异，建议您进一步妥善处理风险。';
  const rows=[{line:1,text:weak,locked:true},{line:2,text:'那您借我二十个孩子。'},{line:3,text:weak}];
  const copy=structuredClone(rows);
  assert.deepEqual(CloudLineReview.rank(rows),[3]);
  assert.deepEqual(copy,rows);
});
test('carry only a cast member’s public action down a single approved path',async()=>{
  const id=CloudSeries.catalog[0].id;
  const parent={id:'parent',settings:{series:{id,episode:1}},scenes:[{actor_id:'xiaodu',text:'我来核。'}],
    script:{writers_room:{continuity:[{actor_id:'xiaodu',detail:'我来核。',private_context:'藏起来'},{actor_id:'ghost',detail:'不在本场'}]}}};
  const child={id:'child',settings:{series:{id,episode:2,parent_id:'parent'}}};
  const load=async()=>CloudSeries.memory(child,async()=>parent);
  assert.deepEqual((await load())[0].continuity,[{actor_id:'xiaodu',detail:'我来核。'}]);
  child.settings.series.branch='B';
  assert.equal((await load())[0].continuity,undefined);
  parent.deleted_at='gone';
  assert.deepEqual(await load(),[]);
});

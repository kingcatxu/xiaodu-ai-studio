import {test} from 'node:test';
import assert from 'node:assert/strict';
import {phrases} from '../tools/director/mix.mjs';

test('director subtitle stops keep the complete original line and the spoken amount',()=>{
  const parts=['这笔货款，','一万八千六。','谁签的字？'];
  const text=parts.join('');
  assert.deepEqual(phrases(text,parts).map(x=>x.body),['这笔货款','一万八千六','谁签的字？']);
  assert.ok(phrases(text).some(x=>x.body.includes('一万八千六')));
  assert.throws(()=>phrases(text,parts.slice(1)),/exactly/);
  assert.throws(()=>phrases(text,[parts[0],'一万二。',parts[2]]),/exactly/);
  assert.throws(()=>phrases(text,[]),/exactly/);
});

test('manual breaks reject empty captions, punctuation alone or oversized lines',()=>{
  for(const parts of [['问','','你'],['问','，','你'],['一二三四五六七八九十一二三四']]){
    assert.throws(()=>phrases(parts.join(''),parts));
  }
});

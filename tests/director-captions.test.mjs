import {test} from 'node:test';
import assert from 'node:assert/strict';
import {phrases,patchDialogue,paintCaption} from '../tools/director/mix.mjs';

test('director overlay draws only active dialogue and leaves pauses clear',()=>{
  const calls=[],ctx={
    save(){},restore(){},measureText(){return {width:240};},
    strokeText(text){calls.push(['outline',text]);},
    fillText(text){calls.push(['fill',text]);}
  };
  const cues=[{start:1,end:2,text:'你说一箱都没卖？'}];
  for(const time of [0,1.5,2])paintCaption(ctx,time,720,1280,cues);
  assert.deepEqual(calls,[['outline',cues[0].text],['fill',cues[0].text]]);
});

test('dialogue repair keeps both sides and crossfades only the specified range',()=>{
  const dest=new Float32Array(96000).fill(.25),ref=new Float32Array(48000).fill(.5);
  patchDialogue(dest,ref,48000,96000,{from:.25,to:.75,at:.125});
  assert.ok(dest.slice(0,54001).every(x=>x===.25));
  assert.ok(dest[54384]>.25&&dest[54384]<.5);
  assert.equal(dest[67500],.5);
  assert.ok(dest.slice(77999).every(x=>x===.25));
  for(const at of [-1,.51,NaN])assert.throws(()=>patchDialogue(dest,ref,48000,96000,{from:.25,to:.75,at}));
  assert.throws(()=>patchDialogue(dest,ref,48000,96000,{from:.95,to:1.2,at:0}));
});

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

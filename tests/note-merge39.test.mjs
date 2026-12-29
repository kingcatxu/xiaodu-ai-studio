import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const window={};
runInNewContext(readFileSync(new URL('../web/note-backup.js',import.meta.url),'utf8'),{window});
const {combine,compare}=window.NoteBackup;
const one={id:'line',text:'说完停一下。',done:false,start:1300,end:2000,row:null};
const revision={...one,text:'说完直接切。',done:true};
test('合并保留不同改法，重复取回不会产生第三份，也不改动原笔记',()=>{
  const a=[one],b=[revision,{...one,id:'two',start:400}];
  const joined=combine(a,b,()=> 'alt');
  assert.deepEqual(Array.from(joined,n=>n.id),['line','two','alt']);
  assert.equal(joined[0],one);
  assert.equal(joined[2].text,revision.text);
  assert.equal(joined[2].done,true);
  assert.equal(compare(joined,b).count,0);
  assert.equal(combine(joined,b,()=>assert.fail('重复取回')).length,3);
  assert.equal(compare(joined,[...joined].reverse()).identical,true);
  assert.equal(a.length,1);
  assert.equal(b[0].id,'line');
});
test('空间不足或编号重复时，合并不改动两边',()=>{
  const full=Array.from({length:250},(_,i)=>({...one,id:String(i)}));
  assert.throws(()=>combine(full,[one],()=> 'new'),/250/);
  assert.throws(()=>combine([one],[revision],()=>one.id),/编号/);
  assert.equal(full.length,250);
  assert.equal(one.done,false);
});

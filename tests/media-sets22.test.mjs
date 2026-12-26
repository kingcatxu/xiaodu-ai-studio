import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const window={};
for(const file of ['media-sets','media-library']){
  vm.runInNewContext(readFileSync(new URL('../web/'+file+'.js',import.meta.url),'utf8'),{window});
}
const {key,decode,change,groupsFor,terms}=window.MediaSets;
const {filter,add}=window.MediaShelf;
const ids=Array.from({length:31},(_,i)=>'asset_'+String(i).padStart(16,'0'));
const assets=ids.map((id,i)=>({id,origin:'upload',name:'第 '+i+' 段.mp4',width:720,height:1280,
  created_at:'2026-01-'+String(i+1).padStart(2,'0'),duration:i+1,kind:'video',url:'/media/uploads/'+i+'.mp4'}));
const id='set_aabbccddeeff',other='set_ffaaaaaaaabbb';
const start=()=>change(decode(null),'create',{id,name:'  第一批  ',ids:ids.slice(0,25)});
const count=state=>state.groups[0].ids.length;

test('local storage scope distinguishes user, workspace and escaped delimiters',()=>{
  assert.notEqual(key('root','bob'),key('root','ann'));
  assert.notEqual(key('a','x'),key('b','x'));
  assert.notEqual(key('a@b','c'),key('a','b@c'));
});
test('bulk organization survives reload without changing the four reference limit',()=>{
  const state=start();
  assert.equal(count(state),25);
  assert.equal(state.groups[0].name,'第一批');
  const added=change(state,'add',{id,ids:ids.slice(9,30)});
  assert.equal(count(added),30);
  assert.equal(count(state),25);
  const stored=decode(JSON.stringify(change(added,'layout',{layout:'list'})));
  assert.equal(stored.layout,'list');
  assert.equal(count(stored),30);
  assert.throws(()=>add([],ids.slice(0,5),assets),/最多/);
});
test('an asset may be in multiple groups, removing and deleting preserve other memberships',()=>{
  const state=change(start(),'create',{id:other,name:'封面',ids:ids.slice(20,28)});
  const map=groupsFor(state,assets);
  assert.equal(map.unassigned,3);assert.equal(map.names.get(ids[20]).length,2);
  const updated=change(state,'remove',{id:other,ids:ids.slice(0,28)});
  assert.equal(count(updated),0);
  const remaining=change(state,'delete',{id:other});
  assert.equal(count(remaining),25);
  assert.equal(assets.length,31);
  assert.equal(groupsFor(state,assets.slice(0,20)).groups[0].ids.size,0);
});
test('group identity, blank and duplicate names are checked before changes are persisted',()=>{
  const original=change(start(),'rename',{id,name:'Ａ  组'});
  for(const name of ['a 组','a　　组','A \n组',' '.repeat(32),'x'.repeat(33),'\u202e标题'])
    assert.throws(()=>change(original,'create',{id:other,name}));
  assert.throws(()=>change(original,'create',{id,name:'新分组'}));
  assert.throws(()=>change(original,'delete',{id:other}));
  assert.throws(()=>change(original,'layout',{layout:'image'}));
});
test('corrupt storage and external file ids cannot become library entries',()=>{
  for(const source of ['null','', '{}','[]','{','{"groups":[null],"layout":"grid"}'])
    assert.throws(()=>decode(source),/读取失败/);
  for(const token of ['asset_abc','__proto__','https://example.org/pic.jpg',1,null]){
    assert.throws(()=>change(start(),'add',{id,ids:[token]}));
    assert.throws(()=>decode(JSON.stringify({layout:'grid',groups:[{id,name:'测试',ids:[token]}]})));
  }
  assert.throws(()=>change(start(),'create',{id:'__proto__',name:'坏组'}));
});
test('search combines file, group, upload date, dimensions, shape and extension without losing sort',()=>{
  const state=start(),map=groupsFor(state,assets);
  const find=(q,order='recent')=>filter(assets,q,'all',new Set(),order,a=>terms(a,map.names));
  assert.equal(find('第一批 mp4 ７２０ｘ１２８０ 竖屏').length,25);
  assert.equal(find('第一批 2026-01-29').length,0);
  assert.equal(find('横屏').length,0);
  assert.equal(find('','oldest')[0].id,ids[0]);
  assert.equal(find('第一批','duration')[0].id,ids[24]);
});

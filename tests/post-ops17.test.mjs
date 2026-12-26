import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const window={};
vm.runInNewContext(readFileSync(new URL('../web/post-studio.js',import.meta.url),'utf8'),{window});
const {entry,movePage,pageMatches,tagsFrom,validText}=window.PostStudio;

test('separate paragraphs stay together when the next one needs a fresh page',()=>{
  const first='甲'.repeat(58)+'。',second='乙'.repeat(45)+'。'+'丙'.repeat(20)+'。';
  const draft=window.PostStudio.local(first+'\n'+second);
  assert.equal(draft.pages[0].body,first);
  assert.equal(draft.pages[1].body,second);
  assert.equal(window.PostStudio.local('甲。\n乙。').pages[0].body,'甲。\n乙。');
});

test('post deep links cannot open deleted drafts or drafts missing from the current library',()=>{
  const saved={id:'current',title:'今天'},deleted={id:'trash',deleted_at:'now'};
  const rows=[deleted,saved];
  assert.equal(entry({postId:'current'},rows),saved);
  for(const postId of ['trash','other'])assert.throws(()=>entry({postId},rows),/当前空间/);
  assert.equal(entry({libraryOnly:true},rows),null);
});

test('asset entry starts a fresh unsaved cover only for an available image in this space',()=>{
  const assets=()=>[{id:'asset_1',url:'/media/one.jpg'},{id:'asset_2',url:''}];
  const ctx={imageId:'asset_1',assets};
  const post=entry(ctx,[]);
  assert.equal(post.id,undefined);
  assert.equal(validText(post),'');
  assert.equal(post.pages.length,1);
  assert.equal(post.pages[0].image,'asset_1');
  post.pages[0].body='草稿';
  assert.equal(entry(ctx,[]).pages[0].body,'');
  for(const imageId of ['asset_2','missing'])assert.throws(()=>entry({imageId,assets},[]),/不可用/);
});

test('move all twelve pages to all twelve positions, preserving pictures and the order of other pages',()=>{
  const rows=Array.from({length:12},(_,index)=>({title:String(index),image:'pic'+index,focus:index*7}));
  const before=JSON.stringify(rows);
  for(let i=0;i<12;i++)for(let j=0;j<12;j++){
    const ordered=movePage(rows,i,j);
    assert.equal(ordered[j],rows[i]);
    assert.deepEqual(ordered.filter((_,k)=>k!==j),rows.filter((_,k)=>k!==i));
    assert.deepEqual(movePage(ordered,j,i),rows);
  }
  assert.equal(JSON.stringify(rows),before);
  for(const index of [-1,12,1.5,NaN]){
    assert.throws(()=>movePage(rows,0,index),/页序/);
    assert.throws(()=>movePage(rows,index,0),/页序/);
  }
});

test('overview search uses one page at a time, matching all words across heading and body',()=>{
  const page={title:'ＡＩ 的 3 个用法',body:'先根据文字生成配图'};
  assert.equal(pageMatches(page,'配图 ai ３'),true);
  assert.equal(pageMatches(page,'配图 教程'),false);
  assert.equal(pageMatches({title:'',body:''},' '),true);
  assert.equal(tagsFrom('＃图文 #教程，#图文').join(','),'图文,教程');
});

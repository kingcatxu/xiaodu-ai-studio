import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source=readFileSync(new URL('../web/post-studio.js',import.meta.url),'utf8');
const window={};
vm.runInNewContext(source,{window});
const {local,query,validText,tagsFrom,publish}=window.PostStudio;

test('a slow library response keeps new saves and never undoes deletion or restore',()=>{
  const post=(id,revision,deleted_at='')=>({id,revision,deleted_at,updated_at:'2026-12-0'+revision});
  const merge=window.PostStudio.mergePosts;
  const result=merge([post('a',2,'gone'),post('b',3),post('c',1)],
    [post('a',1),post('b',2,'gone'),post('d',1)]);
  assert.equal(result.length,4);
  assert.equal(result[0].id,'b');
  assert.equal(result[0].deleted_at,'');
  assert.equal(result[1].deleted_at,'gone');
  assert.equal(merge(result,[post('a',4)])[0].deleted_at,'');
});

test('post layout keeps the original text and treats a short heading as a title only once',()=>{
  const brief='跨省接单\r\n'+'钱到了哪里？'.repeat(28);
  const item=local(brief);
  assert.equal(item.pages[0].title,'跨省接单');
  assert.equal(item.pages.map(p=>p.body).join(''),'钱到了哪里？'.repeat(28));
  assert.equal(item.caption,brief.replace('\r',''));
  assert.equal(validText(item),'');
  const lines=local('小都：你好。\n店主：你好。','开场');
  assert.equal(lines.pages[0].title,'开场');
  assert.equal(lines.pages[0].body,'小都：你好。\n店主：你好。');
});

test('post layout never loses non-BMP characters, including at a page boundary',()=>{
  const text='🥢'.repeat(340)+'！火候很重要。';
  const item=local(text);
  assert.equal(item.pages.map(p=>p.body).join(''),text);
  assert.ok(item.pages.every(p=>p.body.length<=180&&p.body.isWellFormed()));
  assert.equal(validText(item),'');
});

test('post limits reject empty and oversize drafts without silently dropping text',()=>{
  assert.throws(()=>local('\n \n'),/先粘贴/);
  const exact=local('茶'.repeat(115*12),'选茶');
  assert.equal(exact.pages.length,12);
  assert.equal(exact.pages.map(p=>p.body).join(''),'茶'.repeat(115*12));
  assert.throws(()=>local('茶'.repeat(115*12+2)),/原文还在/);
  exact.pages[4].body='茶'.repeat(181);
  assert.match(validText(exact),/超长/);
});

test('post search combines title, body and topic, normalizes case and width',()=>{
  const item=local('多练几次','AI 实操');
  item.tags=tagsFrom('#实用 #轻松，实用、教程');
  assert.equal(item.tags.join(' '),'实用 轻松 教程');
  assert.equal(query(item,'ａｉ 轻松 练'),true);
  assert.equal(query(item,'AI 没提过'),false);
  assert.equal(publish(item),'AI 实操\n\n多练几次\n\n#实用 #轻松 #教程');
  item.tags=['课'.repeat(25)];
  assert.match(validText(item),/话题/);
});

test('all post buttons, including the navigation and recycled-card variants, have dispatch handlers',()=>{
  const names=new Set([...source.matchAll(/(?:btn|tool|choice)\('([a-z-]+)'/g)].map(m=>m[1]));
  for(const [,name] of source.matchAll(/data-ps="([a-z-]+)"/g))names.add(name);
  for(const [,a,b] of source.matchAll(/(?:tool\(doc|trash)\?'([a-z-]+)':'([a-z-]+)'/g)){
    if(a==='trash'||a==='back'||a==='recover'){names.add(a);names.add(b);}
  }
  const expected='add auto back blank capture clear clear-image clone copy delete dismiss duplicate exit format-fix format-zip format-zoom formats goto image import-home layout left local mode next open png prev proof ratio recover redo reload remove right sample save settings split tab theme trash undo zip';
  assert.equal([...names].sort().join(' '),expected);
  const body=source.slice(source.indexOf('async function act('),source.indexOf('async function attachImage'));
  for(const name of names)assert.ok(body.includes("a==='"+name+"'")||
    [...body.matchAll(/\[([a-z',-]+)\]\.includes\(a\)/g)].some(m=>m[1].includes("'"+name+"'")),name);
});

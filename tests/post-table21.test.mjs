import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const window={};
vm.runInNewContext(readFileSync(new URL('../web/post-table.js',import.meta.url),'utf8'),{window,Blob,TextDecoder});
const {read,parse,arrange,csv,heading,file}=window.PostTable;
const plain=v=>JSON.parse(JSON.stringify(v));

test('spreadsheet paste honors blank cells, skipped blank lines, commas and exact row positions',()=>{
  const text='标题\t正文\n\n\t今天,我们开张\n"店里\n的灯"\t\n今晚\t“等一下。”';
  const result=parse(text);
  assert.equal(result.hasHeader,true);assert.equal(result.skipped,1);
  assert.equal(result.sep,'\t');assert.equal(result.errors,0);
  assert.deepEqual(plain(result.rows.map(p=>[p.line,p.title,p.body])),[
    [3,'','今天,我们开张'],[4,'店里\n的灯',''],[6,'今晚','“等一下。”']
  ]);
  assert.equal(text.slice(result.rows[1].from,result.rows[1].to),'"店里\n的灯"\t');
  assert.equal(heading(arrange(result,null,'replace')),'今天,我们开张');
});

test('CSV with UTF-8 BOM handles embedded commas, double quotes, tabs, multiline text and CRLF',()=>{
  const p=parse('\ufeff"title","body"\r\n"好,吧","他说""你好""\r\n这\t是下一句"\r\n');
  assert.equal(p.sep,',');assert.equal(p.rows.length,1);assert.equal(p.errors,0);
  assert.equal(p.rows[0].title,'好,吧');assert.equal(p.rows[0].body,'他说"你好"\n这\t是下一句');
  assert.equal(parse('a\tb,c',{format:'csv'}).rows[0].title,'a\tb');
  assert.equal(parse('标题,正文',{header:'no'}).rows.length,1);
  assert.equal(parse('自定一,自定二\n甲,乙',{header:'yes'}).rows[0].title,'甲');
  assert.equal(parse('只有一列\n甲,乙',{header:'yes'}).errors,1);
});

test('malformed rows, oversize fields and empty two-cell rows block the whole import',()=>{
  const parsed=parse('行一,正文\na,b,c\n,\nonly\n"x"oops,y\n'+ '🥐'.repeat(19)+',c\na,'+'b'.repeat(181)+'\n"xxx\ny');
  assert.equal(parsed.errors,7);
  assert.match(parsed.rows.at(-1).error,/引号/);
  assert.throws(()=>arrange(parsed,null,'replace'),/检查/);
  assert.throws(()=>parse('\0'),/控制字符/);
  assert.throws(()=>parse('x'.repeat(65537)),/太大/);
  assert.throws(()=>parse('a,b\n'.repeat(130)),/行数/);
  assert.equal(parse('🍞'.repeat(18)+','+'🥐'.repeat(90)).errors,0);
});

test('append and replace honor the page limit without mutating old pages',()=>{
  const current=[{title:'第一页',body:'',image:'asset_1',layout:'photo',focus:23}];
  const twelve=parse('标题\t正文\n'+'开张\t第一天\n'.repeat(12));
  assert.equal(arrange(twelve,current,'replace').length,12);
  assert.throws(()=>arrange(twelve,current,'append'),/13 页/);
  assert.throws(()=>arrange(twelve,current,'keep'),/一致/);
  assert.throws(()=>arrange(parse('a,b\n'.repeat(13)),null,'replace'),/12 页/);
  const one=parse('页一,新文');
  assert.equal(arrange(one,current,'append')[0].image,'asset_1');
  assert.equal(arrange(one,current,'replace')[0].image,'');
  assert.deepEqual(plain(arrange(one,current,'keep')),[{...current[0],title:'页一',body:'新文'}]);
  assert.equal(current[0].title,'第一页');
});

test('CSV exports escape formula starts, preserve apostrophes and omit asset data',async()=>{
  const raw=['=1+1','   +A1','-2','@SUM(A1)','＋2','\t=1','\nfoo',"'@abc","'字"];
  const pages=raw.map(v=>({title:v,body:'"你好",\n'+v}));
  const text=csv(pages.map(p=>({...p,image:'private_url'})));
  assert.equal(text.charCodeAt(0),0xfeff);
  assert.doesNotMatch(text,/private_url/);
  for(const x of raw)assert.ok(text.includes('"'+("'"+x).replaceAll('\n','\r\n')+'"'));
  const parsed=parse(text);
  assert.equal(parsed.errors,0);
  assert.deepEqual(plain(parsed.rows.map(({title,body})=>({title,body}))),pages);
  assert.match(await file().blob.text(),/页标题/);
  assert.equal(parse(await file().blob.text()).rows.length,3);
});

test('only small UTF-8 CSV and TSV files are decoded without network access',async()=>{
  const source=(name,text)=>Object.assign(new Blob([text]),{name});
  assert.equal(await read(source('T.TSV','标题\t正文\r\n甲\t乙')),'标题\t正文\n甲\t乙');
  await assert.rejects(read(source('file.xlsx','text')),/Excel/);
  await assert.rejects(read(source('large.csv','中'.repeat(22000))),/64 KB/);
  await assert.rejects(read(source('old.csv',Uint8Array.of(255,255))),/UTF-8/);
});

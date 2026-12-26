import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../web/media-library.js',import.meta.url),'utf8');
const window={};
vm.runInNewContext(source,{window});
const {filter,add,validate,eligible,info}=window.MediaShelf;
const assets=['客户回访 １号.jpg','客户回访 2号.mp4','员工 现场.WAV','公司产品.jpg','其它.JPG'].map((name,i)=>({
  id:'asset_'+String(i+1).padStart(16,'0'),name,origin:'upload',kind:['image','video','audio','image','image'][i],
  created_at:'2026-12-0'+(i+1),url:'/media/uploads/'+i+'.test',size_bytes:i===0?2048:1024,
}));
const ids=assets.map(a=>a.id);
test('media picker only admits uploaded media records from the workspace',()=>{
  assert.ok(eligible(assets[0]));
  for(const patch of [{kind:'download'},{kind:'constructor'},{origin:'generated'},{url:'https://external.invalid/test.jpg'},
    {url:'/media/outputs/video.mp4'},{url:'/media/uploads/../file.png'},{id:'not-an-asset'}])
    assert.ok(!eligible({...assets[0],...patch}));
});
test('name, extension, width, category, and local stars combine without mutating the source list',()=>{
  const find=(term,kind='all',order='recent')=>Array.from(filter(assets,term,kind,new Set(ids.slice(0,2)),order),a=>a.id);
  assert.deepEqual(find('１ 客户'),[ids[0]]);
  assert.deepEqual(find('客户 1'),[ids[0]]);
  assert.deepEqual(find('jpg'),[ids[4],ids[3],ids[0]]);
  assert.deepEqual(find('客户','video'),[ids[1]]);
  assert.deepEqual(find('wav 音频'),[ids[2]]);
  assert.deepEqual(find('','star'),[ids[1],ids[0]]);
  assert.equal(find('','all','size')[0],ids[0]);
  assert.deepEqual(assets.map(a=>a.id),ids);
});
test('adding media keeps existing references and rejects unknown or excess selections as one operation',()=>{
  const previous=ids.slice(0,2);
  assert.deepEqual(Array.from(add(previous,[ids[0],ids[2],ids[2],ids[3]],assets)),ids.slice(0,4));
  assert.throws(()=>add(previous,ids.slice(2),assets),/最多/);
  assert.throws(()=>add(previous,ids.slice(2,4),assets.slice(0,3)),/不可用/);
  assert.throws(()=>add(previous,[],assets),/不可用/);
  assert.deepEqual(previous,ids.slice(0,2));
});
test('uploader validates each file and preview displays useful measurements',()=>{
  assert.equal(validate({name:'拍摄.MOV',size:40*1024*1024}),'');
  assert.match(validate({name:'测试.png',size:40*1024*1024+1}),/40/);
  assert.match(validate({name:'空白.jpg',size:0}),/40/);
  assert.match(validate({name:'01.png.txt',size:124}),/图片/);
  assert.match(info({...assets[1],duration:6.11,width:720,height:1280}),/视频 · 720 × 1280 · 6.1 秒 · 1 KB/);
});
test('film inputs must be workspace photos within file and resolution limits',()=>{
  const check=window.MediaShelf.checkPhoto;
  const photo={...assets[0],mime:'image/jpeg',width:1920,height:1080};
  assert.doesNotThrow(()=>check(photo));
  for(const patch of [{origin:'other'},{kind:'video'},{mime:'image/gif'},{size_bytes:12582913},
    {url:'https://other.invalid/file.jpg'},{width:20000},{width:8000,height:8000}])assert.throws(()=>check({...photo,...patch}));
});
test('selection itself never starts a model, publishing, or a destructive operation',()=>{
  assert.deepEqual([...source.matchAll(/\bapi\('([^']+)'/g)].map(m=>m[1]).sort(),['/assets','/assets/upload']);
  assert.doesNotMatch(source,/method:\s*'DELETE'|sendChatMessage\(/);
  const actions=[...new Set([...source.matchAll(/(?:btn\('|arrow\('|data-media=")([a-z-]+)['"]/g)].map(m=>m[1]))].sort();
  assert.deepEqual(actions,'attach back clear close cut-suite film find-frame kind local-video next post prev preview reframe reset select star upload voice-lab'.split(' '));
  for(const name of actions)assert.ok(source.includes("action==='"+name+"'"),name);
});

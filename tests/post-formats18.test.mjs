import test,{after} from 'node:test';
import assert from 'node:assert/strict';

// Encode actual canvas dimensions in the fake PNG payload so that the
// archive assertions verify both file names and render sizes.
function canvas(){
  const ctx={
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    moveTo(){},lineTo(){},ellipse(){},translate(){},rotate(){},scale(){},
    save(){},restore(){},fill(){},fillRect(){},stroke(){},beginPath(){},closePath(){},
    quadraticCurveTo(){},bezierCurveTo(){},fillText(){},drawImage(){},
    measureText(value){return {width:Array.from(value).length*Number(this.font.match(/(\d+)px/)[1])};}
  };
  return {width:1,height:1,getContext:()=>ctx,toBlob(done,mime){done(new Blob([this.width+'x'+this.height],{type:mime}));}};
}
globalThis.window={};
globalThis.document={createElement:()=>canvas()};
await import('../web/post-art.js');
const art=window.PostArt;
after(()=>{delete globalThis.document;delete globalThis.window;});

const sample=()=>({
  title:'开工前',caption:'带齐工具再出门。',tags:['日常'],ratio:'3:4',theme:'mint',
  pages:[{title:'先核对清单',body:'看看少了哪一件。',layout:'auto'},
    {title:'出发前',body:'再数一遍。',layout:'auto'}]
});
async function unpack(blob){
  const buffer=Buffer.from(await blob.arrayBuffer()),files=new Map();
  let off=0;
  while(buffer.readUInt32LE(off)===0x04034b50){
    const size=buffer.readUInt32LE(off+18),len=buffer.readUInt16LE(off+26);
    const name=buffer.toString('utf8',off+30,off+30+len);
    off+=30+len+buffer.readUInt16LE(off+28);
    assert.ok(!files.has(name));
    files.set(name,buffer.toString('utf8',off,off+size));
    off+=size;
  }
  assert.equal(buffer.readUInt16LE(buffer.length-12),files.size);
  return files;
}

test('selected sizes share one caption, one source decode per page and never change the draft',async()=>{
  const post=sample(),trace=[],loads=[];
  post.pages[0].image='cover';
  Object.assign(post.pages[1],{layout:'text',image:'unused'});
  const original=structuredClone(post);
  const {blob,filename}=await art.export(post,{
    ratios:['3:4','1:1','9:16','1:1'],
    loadImage:async id=>{loads.push(id);return {naturalWidth:550,naturalHeight:420};},
    progress:(n,total)=>trace.push([n,total])
  });
  assert.deepEqual(loads,['cover']);
  assert.deepEqual(post,original);
  assert.equal(filename,'开工前_多尺寸图文.zip');
  assert.deepEqual(trace,Array.from({length:6},(_,i)=>[i+1,6]));
  const files=await unpack(blob);
  assert.equal(files.size,7);
  for(const size of ['1080x1080','1080x1440','1080x1920']){
    for(const page of ['01','02'])assert.equal(files.get(size+'/'+page+'.png'),size);
  }
  assert.equal(files.get('发布文案.txt'),'\uFEFF开工前\r\n\r\n带齐工具再出门。\r\n\r\n#日常');
});

test('preflight matches actual rendering and refusals identify the problem page and size',async()=>{
  const post=sample(),scratch=canvas();
  post.pages[1].body=Array(13).fill('再数一遍。').join('\n');
  for(const ratio of ['3:4','1:1','9:16']){
    const draft={...post,ratio};
    const {warning}=art.draw(scratch,draft,1,{checkOnly:true});
    assert.equal(warning,art.draw(canvas(),draft,1).warning);
    assert.equal(!!warning,ratio==='1:1');
    assert.equal(scratch.width,1);assert.equal(scratch.height,1);
  }
  await assert.rejects(art.export(post,{ratios:['3:4','1:1']}),/第 2 页，1:1 .*拆成两页/);
  const files=await unpack((await art.export(post,{ratios:['3:4','9:16']})).blob);
  assert.equal(files.size,5);
  assert.ok(![...files.keys()].some(name=>name.startsWith('1080x1080/')));
  post.pages[0].layout='photo';
  assert.match(art.draw(scratch,post,0,{checkOnly:true}).warning,/添加可用的图片/);
  await assert.rejects(art.export(post,{ratios:['9:16']}),/第 1 页，9:16 .*图片/);
});

test('invalid size selections and combining single-page export with sizes are rejected',async()=>{
  for(const ratios of [[],null,'3:4',['3:4','1:2'],['__proto__'],[{}]]){
    await assert.rejects(art.export(sample(),{ratios}),/选择导出尺寸/);
  }
  await assert.rejects(art.export(sample(),{index:0,ratios:['1:1']}),/选择导出尺寸/);
});

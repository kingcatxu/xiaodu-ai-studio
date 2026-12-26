import test,{after} from 'node:test';
import assert from 'node:assert/strict';

// Canvas adapter records real drawing commands. Each glyph is one em wide
// to exercise the layout with deterministic full-width Chinese text.
function canvas(){
  const text=[],images=[],em=()=>Number(ctx.font.match(/(\d+)px/)[1]);
  const gradient=()=>({addColorStop(){}});
  const ctx={
    createLinearGradient:gradient,createRadialGradient:gradient,
    moveTo(){},lineTo(){},ellipse(){},translate(){},rotate(){},scale(){},
    save(){},restore(){},fill(){},fillRect(){},stroke(){},beginPath(){},closePath(){},
    quadraticCurveTo(){},bezierCurveTo(){},
    measureText(value){return {width:Array.from(value).length*em()};},
    fillText(value,x,y){text.push({value,x,y,width:this.measureText(value).width,em:em()});},
    drawImage(...args){images.push(args);}
  };
  return {text,images,getContext:()=>ctx,toBlob(done,mime){done(new Blob(['PNG'],{type:mime}));}};
}
globalThis.window={};
globalThis.document={createElement:()=>canvas()};
await import('../web/post-art.js');
const art=window.PostArt;
after(()=>{delete globalThis.document;delete globalThis.window;});

const sample=(page={})=>({
  title:'回款的一天',caption:'先看回单。\n再问银行。',tags:['经营','#回款','＃经营日常'],
  theme:'mint',ratio:'3:4',privateNotes:'内部草稿不要发布',
  pages:[{title:'老板，钱到账了吗？',body:'这笔钱到底去了哪里？\n先查收款人，再去问银行。',layout:'auto',image:'',focus:50,...page}]
});
test('four themes render the exact copy, in bounds, without extra text at every aspect ratio',()=>{
  for(const theme of ['ink','mint','sunset','paper'])for(const [ratio,h] of [['1:1',1080],['3:4',1440],['9:16',1920]]){
    const surface=canvas(),post={...sample(),theme,ratio},page=post.pages[0],before=structuredClone(post);
    assert.equal(art.draw(surface,post,0).warning,'');
    assert.equal(surface.width,1080);assert.equal(surface.height,h);
    assert.equal(surface.text.map(row=>row.value).join(''),page.title+page.body.replace('\n',''));
    for(const row of surface.text){
      assert.ok(row.x+row.width<=1080&&row.y+row.em/2<h);
      assert.doesNotMatch(row.value,/^[，。！？]/u);
    }
    assert.deepEqual(post,before);
  }
});

test('a small cover type adjustment preserves phrase and manual line breaks',()=>{
  for(const title of ['下班前，给明天留十分钟','下班前，\n给明天留十分钟']){
    const surface=canvas();
    art.draw(surface,sample({title,body:''}),0);
    assert.deepEqual(surface.text.map(row=>row.value),['下班前，','给明天留十分钟']);
  }
});

test('image focus follows the cropping axis and text layout never loads a photo',async()=>{
  const picture={naturalWidth:1440,naturalHeight:600};
  for(const focus of [0,50,100]){
    const surface=canvas(),post=sample({title:'',body:'',layout:'photo',image:'userPhoto',focus});
    assert.equal(art.draw(surface,post,0,{image:picture}).warning,'');
    const [im,x,y,w,h]=surface.images[0];
    assert.equal(im,picture);assert.equal(y,0);assert.equal(h,600);
    assert.equal(x,(picture.naturalWidth-w)*focus/100);
    assert.equal(surface.text.length,0);
  }
  const post=sample({layout:'text',image:'unused'});
  const {blob,filename}=await art.export(post,{index:0,loadImage:()=>assert.fail('hidden photo was requested')});
  assert.equal(blob.type,'image/png');assert.equal(filename,'回款的一天_01.png');
});

test('empty, overfull, invalid and unreadable pages cannot be silently published',async()=>{
  const overflow=sample({body:'很长的一段\n'.repeat(25)});
  assert.match(art.draw(canvas(),overflow,0).warning,/太多/);
  await assert.rejects(art.export(overflow,{index:0}),/第 1 页.*太多/);
  await assert.rejects(art.export(sample({body:'一'.repeat(181)})),/180/);
  await assert.rejects(art.export(sample({title:'',body:''})),/标题/);
  await assert.rejects(art.export(sample({layout:'photo'})),/图片/);
  await assert.rejects(art.export(sample(),{index:-1}),/选择/);
  const missing=sample();
  missing.pages.push({title:'配图',image:'broken'});
  await assert.rejects(art.export(missing,{loadImage:async()=>{throw Error('private url');}}),/第 2 页的图片读取失败/);
});

test('ZIP includes ordered images and public caption only, frozen before the first await',async()=>{
  const post=sample({image:'userPhoto'}),trace=[];
  post.pages.push({title:'第二页',layout:'auto',body:'拿回单核对。'});
  const result=await art.export(post,{
    loadImage:async id=>{
      assert.equal(id,'userPhoto');post.pages.pop();post.caption='导出中继续改稿';
      return {naturalWidth:400,naturalHeight:600};
    },progress:(n,total)=>trace.push([n,total])
  });
  assert.deepEqual(trace,[[1,2],[2,2]]);
  assert.equal(result.blob.type,'application/zip');
  const buffer=await result.blob.arrayBuffer(),data=new DataView(buffer),reader=new TextDecoder(),files=new Map();
  let off=0;
  while(data.getUint32(off,true)===0x04034b50){
    const size=data.getUint32(off+18,true),len=data.getUint16(off+26,true);
    const name=reader.decode(new Uint8Array(buffer,off+30,len));
    off+=30+len+data.getUint16(off+28,true);
    files.set(name,reader.decode(new Uint8Array(buffer,off,size)));off+=size;
  }
  assert.deepEqual([...files.keys()],['01.png','02.png','发布文案.txt']);
  assert.equal(files.get('发布文案.txt'),'回款的一天\r\n\r\n先看回单。\r\n再问银行。\r\n\r\n#经营 #回款 #经营日常');
  assert.equal(data.getUint16(buffer.byteLength-12,true),3);
});

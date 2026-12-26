import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {harness} from './creative-ui-harness.mjs';

const read=name=>readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8');
const window={};
runInNewContext(read('cover-lab'),{window});
const {film,crop,target,layout,wrap,score,ranked}=window.XiaoduCoverLab;
const output={status:'completed',project_id:'demo',result:{output_revision:12,video_url:'/media/outputs/demo/video.mp4'}};
const project={id:'demo',revision:12};
const select=(extra={},result={})=>film({project,output:{...output,...extra,result:{...output.result,...result}}});

test('封面只读取本作品当前版本已完成的本地成片',()=>{
  assert.equal(select(),output.result.video_url);
  assert.equal(select({status:'failed'}),'');
  assert.equal(select({project_id:'another'}),'');
  assert.equal(select({},{output_revision:13}),'');
  assert.equal(select({},{stale:true}),'');
  for(const video_url of ['https://example.org/test','/media/outputs/../other','/media/outputs/%2e%2e/other',
    '/media/outputs/%25/path','/media/outputs//test.m4v','/media/outputs/a#b','/media/pictures/post.jpg']){
    assert.equal(select({},{video_url}),'');
  }
});

test('竖、横、方形取景不拉伸图片，边缘拖动有范围',()=>{
  for(const [w,h] of [[720,1280],[1000,1000],[1920,1080]]){
    for(const height of [1080,1440,1920])for(const focus of [-1,0,50,85,100,150]){
      const [left,top,width,cut]=crop(w,h,height,focus);
      assert.ok(left>=0&&top>=0&&left+width<=w+.01&&top+cut<=h+.01);
      assert.ok(Math.abs(width/cut-1080/height)<1e-6);
      if(focus<0)assert.ok(left===0&&top===0);
      if(focus>=100)assert.ok(Math.abs(left+width-w)<.01&&Math.abs(top+cut-h)<.01);
    }
  }
});

test('按字幕跳到台词中段，越过片尾的区间由实际时长限制',()=>{
  assert.equal(target({start:1000,end:5000},6),3);
  assert.equal(target({start:4000,end:7000},6),5);
  assert.equal(target({start:6000,end:7000},6),null);
  assert.equal(target({start:0,end:0},6),null);
  assert.equal(target({start:12,end:11},6),null);
  assert.equal(target({start:12,end:18},NaN),null);
});

function measurer(){
  return {font:'',measureText(s){return {width:parseInt(this.font.split(' ')[1],10)*Array.from(s).length};}};
}
test('文字排版尊重手动换行，常用标点不会跑到行首',()=>{
  const lines=wrap(measurer(),'走到哪里？\n转身就看见。',160,40,900);
  assert.equal(lines.join(''),'走到哪里？转身就看见。');
  assert.ok(lines.every(s=>s.length<=4&&!/^[？。]/u.test(s)));
});

test('所有画幅和三套排版均在中央安全范围内，超长内容不会被悄悄截断',()=>{
  const base={title:'深夜的面馆\n谁最后离开？',subtitle:'打烊后的最后一碗面'};
  for(const height of [1080,1440,1920])for(const style of [0,1,2])for(const position of [0,100]){
    const {top,box,heading,sub}=layout(measurer(),{...base,height,style,position});
    assert.ok(top>=height*.14-1&&top+box<=height*.74+1);
    assert.equal(heading.join(''),base.title.replace('\n',''));
    assert.equal(sub.join(''),base.subtitle);
  }
  const sample={...base,height:1080,style:1,position:50};
  assert.throws(()=>layout(measurer(),{...sample,title:' '}),/标题/);
  assert.throws(()=>layout(measurer(),{...sample,title:'长'.repeat(61)}),/60/);
  assert.throws(()=>layout(measurer(),{...sample,title:'分段\n'.repeat(7)}),/放不下/);
  assert.throws(()=>layout(measurer(),{...sample,subtitle:'长'.repeat(39)}),/38/);
});

test('按亮度和细节比较小样，过滤黑屏、白屏和相邻画面',()=>{
  const fixture=fn=>{
    const image=new Uint8ClampedArray(120*120*4);
    for(let i=0;i<120*120;i++)image.fill(fn(i),4*i,4*i+3);
    return score(image,120,120);
  };
  const clear=fixture(i=>i%2?201:55),black=fixture(()=>0),white=fixture(()=>255),flat=fixture(()=>120);
  assert.ok(clear>flat&&flat>black&&flat>white);
  const samples=[{at:1,score:flat},{at:2,score:clear},{at:6,score:clear},{at:8,score:flat},{at:9,score:black}];
  const before=structuredClone(samples);
  assert.deepEqual(Array.from(ranked(samples,10),x=>x.at),[2,6,8]);
  assert.deepEqual(samples,before);
});

test('进入第四页签才创建封面，切换页签保留状态，关闭释放媒体',()=>{
  const h=harness();h.box.window.removeEventListener=()=>{};
  let mounts=0,closed=0;
  h.box.window.XiaoduCoverLab={mount(){mounts++;return {dispose(){closed++;}};}};
  h.run(read('delivery-kit'));
  h.box.window.XiaoduDeliveryKit.open({project:{...project,script:{title:'样例',body:'第一句'}}});
  const $=s=>h.box.document.body.querySelector(s);
  assert.equal(mounts,0);
  const click=s=>h.events.get($(s).key+':click')();
  click('#dk-cover');assert.equal(mounts,1);assert.ok($('#dk-panel').hidden&&$('footer').hidden);
  click('#dk-copy');assert.ok($('#dk-cover-panel').hidden);assert.equal($('footer').hidden,false);
  click('#dk-cover');assert.equal(mounts,1);
  h.box.window.XiaoduDeliveryKit.close();assert.equal(closed,1);
  assert.equal(h.requests.length,0);
});

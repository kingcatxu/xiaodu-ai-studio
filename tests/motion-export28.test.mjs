import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const src=readFileSync(new URL('../web/motion-export.js',import.meta.url),'utf8');
function load(encode){
  const canvas={width:0,height:0,copies:0,getContext:()=>({drawImage:()=>canvas.copies++})};
  let disposals=0;
  const window={
    Mediabunny:{
      BlobSource:class {},
      Input:class {
        getPrimaryVideoTrack(){return {getDisplayWidth:()=>2160,getDisplayHeight:()=>3840};}
        dispose(){disposals++;}
      }
    },
    Reframe:{encode}
  };
  runInNewContext(src,{window,AbortController,document:{createElement:()=>canvas}});
  return {...window.MotionExport,canvas,disposals:()=>disposals};
}

test('动效导出保持宽高比和偶数画幅，原片较小时不强行放大',()=>{
  const {size}=load();
  for(const [w,h,q,outW,outH] of [[3840,2160,720,1280,720],[2160,3840,1080,1080,1920],
    [2160,2160,1080,1080,1080],[1280,960,720,960,720],[640,360,1080,640,360],[4096,2048,720,1280,640]]){
    const {width,height}=size(w,h,q);
    assert.deepEqual([width,height],[outW,outH]);
  }
  for(const args of [[Infinity,720],[1280,NaN],[1,1],[4000,3000],[400,500,2160],[4097,1500]])
    assert.throws(()=>size(...args));
});

test('保留毫秒以下的原片起点，容忍浏览器片尾误差，拒绝越界',()=>{
  const {trim}=load();
  assert.equal(trim(58.8799999,.41324,58.88).end,58.8799999);
  assert.equal(trim(58.8799999,.41324,58.88).start,.41324);
  assert.equal(trim(140,12,132.0001).end,132);
  assert.equal(trim(.2).end,.2);
  for(const r of [[0],[301,0,2],[120.02],[10,1,10.02],[30,-1,2],[4,2,2],[.199],[Infinity],[5,3,2],[5,.1,NaN]])
    assert.throws(()=>trim(...r));
});

test('原帧与输出分开绘制，回调收到绝对时刻，输出保留原声',async()=>{
  const movie={size:100},result={size:200},numbers=[],times=[];
  let balance=0;
  const api=load(async(file,{include,burn,start,end},signal,progress)=>{
    assert.equal(file,movie);assert.equal(include,true);
    assert.equal(start,2.765);assert.equal(end,4.89);
    assert.deepEqual([...burn.dimensions],[1080,1920]);
    const ctx={canvas:{},save:()=>balance++,restore:()=>balance--};
    burn.paint(ctx,0);burn.paint(ctx,40);
    progress(75);
    return result;
  });
  const blob=await api.encode(movie,{duration:6,start:2.765,end:4.89,quality:1080,
    paint:(ctx,source,t)=>{
      assert.equal(source,api.canvas);assert.notEqual(ctx.canvas,source);
      assert.equal(source.width,1080);assert.equal(source.height,1920);
      assert.equal(balance,1);times.push(t);
    },progress:n=>numbers.push(n)});
  assert.equal(blob,result);assert.deepEqual(numbers,[0,75,100]);
  assert.equal(api.canvas.copies,2);assert.equal(balance,0);
  assert.equal(times[0],2.765);assert.ok(Math.abs(times[1]-2.805)<1e-9);
  assert.equal(api.disposals(),1);assert.equal(api.canvas.width,1);
});

test('中途取消不会宣告完成，静音选择传给编码器',async()=>{
  const ctl=new AbortController(),steps=[];
  const api=load(async(_,opts,signal)=>{
    assert.equal(opts.include,false);
    assert.equal(signal,ctl.signal);ctl.abort();
    throw Error('音画已释放');
  });
  await assert.rejects(api.encode({size:1},{duration:1,mute:true,signal:ctl.signal,paint(){},progress:n=>steps.push(n)}),e=>e.name==='AbortError');
  assert.deepEqual(steps,[0]);assert.equal(api.canvas.height,1);
});

test('缺少原片、传入超大视频或未指定绘制方法时提前停止',async()=>{
  const api=load(()=>assert.fail('不应启动编码器'));
  for(const file of [undefined,{size:0},{size:240*1048576+1}])
    await assert.rejects(api.encode(file,{duration:1,paint(){}}),/240 MB/);
  await assert.rejects(api.encode({size:100},{duration:1}),/动效/);
  const ctl=new AbortController();ctl.abort();
  await assert.rejects(api.encode({size:1},{signal:ctl.signal}),e=>e.name==='AbortError');
  assert.equal(api.disposals(),0);
});

test('非正常退出后释放画布状态，不丢失原始报错',async()=>{
  let restored=false;
  const api=load(async(_,opts)=>opts.burn.paint({save(){},restore(){restored=true}},80));
  await assert.rejects(api.encode({size:1},{duration:1,paint(){throw Error('特效绘制中断');}}),/特效绘制中断/);
  assert.equal(restored,true);assert.equal(api.canvas.width,1);
});

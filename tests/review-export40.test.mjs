import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const sources=['cut-suite','range-export','review-export'].map(name=>
  readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'));
const cuts=[{start:100,end:200},{start:400,end:600}];
const options={src:'/media/outputs/review.mp4',duration:1000,ranges:cuts};
const movie=new Blob(['mock output'],{type:'video/mp4'});
const abort={name:'AbortError'};
function setup(){
  const window={isSecureContext:true,VideoEncoder:class {},VideoDecoder:class {}};
  const dataset={spaceId:'roomA'},document={documentElement:{dataset},body:{hasAttribute:()=>false}};
  const requests=[],watchers=new Set();
  class MutationObserver{
    constructor(f){this.f=f;}
    observe(){watchers.add(this.f);}
    disconnect(){watchers.delete(this.f);}
  }
  async function fetch(url,init){
    requests.push({url,init});
    return new Response('mock input',{headers:{'Content-Type':'video/mp4'}});
  }
  const ctx=vm.createContext({window,document,fetch,File,AbortController,MutationObserver});
  for(const src of sources)vm.runInContext(src,ctx);
  return {window,dataset,requests,watchers,...window.ReviewExport};
}

test('review export complements overlapping, nested, unsorted and touching marks on one millisecond clock',()=>{
  const {plan}=setup();
  const ranges=Object.freeze([{start:700,end:799},{start:750,end:920},{start:0,end:100},
    {start:200,end:400},{start:220,end:240},{start:400,end:600}].map(Object.freeze));
  assert.deepEqual(Array.from(plan(1000,ranges),r=>[r.start,r.end]),[[100,200],[600,700],[920,1000]]);
  assert.deepEqual(Array.from(plan(300000,[{start:120000,end:300000}]),r=>[r.start,r.end]),[[0,120000]]);
  assert.equal(plan(20000,Array.from({length:100},(_,i)=>({start:i*200,end:i*200+120}))).length,100);
});

test('invalid source, plan or device fails before fetching a video',async()=>{
  const {window,requests,render,supported}=setup();
  for(const src of ['https://example.org/video.mp4','/media/outputs/../sample.mp4','/media/seed/seed.mp4',
    '/media/outputs/x.mp4?ref=2','blob:anything'])
    await assert.rejects(render({...options,src}),/重新打开/);
  for(const duration of [null,'1000',NaN,2999.9,300001])
    await assert.rejects(render({...options,duration}),/5 分钟/);
  for(const ranges of [[],null,[null],new Array(1),[{start:1.2,end:800}],[{start:-1,end:100}],
    [{start:200,end:200}],[{start:0,end:1001}],[{start:0,end:1000}],[{start:79,end:1000}],
    [{start:0,end:300},{start:379,end:1000}],Array(101).fill(cuts[0])])
    await assert.rejects(render({...options,ranges}));
  await assert.rejects(render({...options,duration:30000,
    ranges:Array.from({length:100},(_,i)=>({start:i*200+100,end:i*200+200}))}),/100 段/);
  assert.equal(supported(),true);
  window.VideoDecoder=undefined;
  assert.equal(supported(),false);
  await assert.rejects(render(options),/Chrome/);
  assert.equal(requests.length,0);
});

test('review cuts can retain five-minute originals while other editors keep the 120-second budget',async()=>{
  const {window,render}=setup();
  const {timeline}=window.RangeExport;
  assert.throws(()=>timeline([{start:0,end:121}],185),/120 秒/);
  assert.throws(()=>timeline([{start:8,end:12},{start:11,end:120}],185,{review:true}),/不能重复/);
  window.RangeExport.encode=async(file,ranges,opts)=>{
    assert.equal(opts.review,true);
    const plan=timeline(ranges,opts.duration,opts);
    assert.equal(plan.seconds,176);
    assert.equal(plan.times.length,4400);
    assert.equal(plan.times[2999],119.96);
    assert.equal(plan.times[3000],129);
    assert.equal(plan.times.at(-1),184.96);
    return movie;
  };
  assert.equal(await render({...options,duration:185000,ranges:[{start:120000,end:129000}]}),movie);
});

test('long PCM blocks are bounded, gapless and keep fades off artificial boundaries',()=>{
  const {window,plan}=setup();
  const {timeline,audioWindows}=window.RangeExport;
  const ranges=plan(300000,[{start:7999,end:9889},{start:25901,end:36022},{start:128021,end:130017}])
    .map(r=>({start:r.start/1000,end:r.end/1000}));
  const kept=timeline(ranges,300,{review:true}),blocks=Array.from(audioWindows(kept));
  let count=0,from=0,joins=0;
  for(const block of blocks){
    assert.ok(block.seconds>0&&block.seconds<=8.05);
    assert.equal(block.from,from);
    assert.equal(block.spans[0].offset,0);
    assert.equal(block.spans.at(-1).until,block.seconds);
    for(const s of block.spans){
      const parent=kept.spans.find(r=>r.start<=s.start+.00001&&s.end<=r.end+.00001);
      assert.ok(parent);
      assert.ok(Math.abs(parent.offset+s.start-parent.start-block.from-s.offset)<1e-6);
      assert.ok(s.end-s.start>.002);
    }
    count+=Math.round(block.seconds*48000);
    joins+=block.spans.length-1;
    from=block.to;
  }
  assert.ok(blocks.length>30);
  assert.equal(joins,kept.spans.length-1);
  assert.equal(count,Math.round(kept.seconds*48000));
});

test('review export reads only the original film under the selected workspace and passes kept seconds with audio',async()=>{
  const {window,render,requests,watchers}=setup();
  const values=[];
  window.RangeExport.encode=async(file,ranges,{signal,mute,duration,progress})=>{
    assert.equal(await file.text(),'mock input');
    assert.equal(signal.aborted,false);
    assert.equal(mute,false);
    assert.equal(duration,1);
    const plan=window.RangeExport.timeline(ranges,duration);
    assert.deepEqual(Array.from(plan.spans,r=>[r.start,r.end]),[[0,.1],[.2,.4],[.6,1]]);
    assert.equal(plan.times.length,18);
    for(const n of [1,5,50,99,100])progress(n);
    return movie;
  };
  assert.equal(await render({...options,onProgress:n=>values.push(n)}),movie);
  assert.equal(values[0],0);
  assert.equal(values.at(-1),1);
  assert.ok(values.every((n,i)=>!i||n>values[i-1]));
  assert.equal(requests.length,1);
  const [{url,init}]=requests;
  assert.equal(url,options.src);
  assert.equal(init.headers['X-Xiaodu-Space'],'roomA');
  assert.equal(init.credentials,'same-origin');
  assert.equal(init.redirect,'error');
  assert.equal(init.cache,'no-store');
  assert.equal(init.method??'GET','GET');
  assert.equal(watchers.size,0);
});

test('abort, space switches and stale review state cannot hand back a result or progress after cancellation',async()=>{
  const {window,render,dataset,watchers,requests}=setup();
  await assert.rejects(render({...options,signal:AbortSignal.abort()}),abort);
  await assert.rejects(render({...options,space:'roomB'}),abort);
  await assert.rejects(render({...options,valid:()=>false}),abort);
  assert.equal(requests.length,0);
  for(const mode of ['cancel','switch','stale']){
    const ctl=new AbortController(),values=[];
    let valid=true;
    dataset.spaceId='roomA';
    window.RangeExport.encode=async(file,ranges,{signal,progress})=>{
      if(mode==='cancel')ctl.abort();
      if(mode==='switch'){dataset.spaceId='roomB';for(const watch of watchers)watch();}
      if(mode==='stale')valid=false;
      if(mode!=='stale')assert.ok(signal.aborted);
      progress(50);
      return movie;
    };
    await assert.rejects(render({...options,valid:()=>valid,signal:ctl.signal,onProgress:n=>values.push(n)}),abort);
    assert.deepEqual(values,[0,.05]);
    assert.equal(watchers.size,0);
  }
});

test('a missing output or failed codec never reports success or silently retries without sound',async()=>{
  const {window,render,watchers}=setup();
  let calls=0;
  const values=[],run=()=>render({...options,onProgress:n=>values.push(n)});
  window.RangeExport.encode=async()=>{calls++;throw Error('不支持 AAC');};
  await assert.rejects(run(),/AAC/);
  window.RangeExport.encode=async()=>{calls++;return new Blob([],{type:'video/mp4'});};
  await assert.rejects(run(),/完整/);
  assert.equal(calls,2);
  assert.ok(!values.includes(1));
  assert.equal(watchers.size,0);
});

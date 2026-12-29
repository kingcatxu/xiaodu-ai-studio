'use strict';
// Review marks are half-open millisecond ranges to REMOVE. Keep the original
// timeline intact until we hand its complement to the shared MP4 encoder.
window.ReviewExport=(()=>{
  function plan(duration,ranges){
    if(!Number.isSafeInteger(duration)||duration<=0||duration>300000)
      throw Error('请用时长不超过 5 分钟的成片。');
    if(!Array.isArray(ranges)||!ranges.length)throw Error('先选一段要剪掉的画面。');
    if(ranges.length>100)throw Error('一次最多剪掉 100 段。');
    const cuts=Array.from(ranges,(r,i)=>{
      if(!Number.isSafeInteger(r?.start)||!Number.isSafeInteger(r?.end)||
        r.start<0||r.start>=r.end||r.end>duration)
        throw Error('第 '+(i+1)+' 处剪点不在原片内，请重新选起点和终点。');
      return {start:r.start,end:r.end};
    }).sort((a,b)=>a.start-b.start);
    const keep=[];
    let from=0;
    for(const r of cuts){
      if(from<r.start)keep.push({start:from,end:r.start});
      from=Math.max(from,r.end);
    }
    if(from<duration)keep.push({start:from,end:duration});
    if(!keep.length)throw Error('整条片子都选中了，请留下一些画面。');
    if(keep.length>100)throw Error('最多保留 100 段，请减少剪点。');
    if(keep.some(r=>r.end-r.start<80))
      throw Error('有段画面只剩不到 0.08 秒，请调整前后剪点。');
    if(keep.reduce((n,r)=>n+r.end-r.start,0)>120000)
      throw Error('剪完还超过 120 秒，请再剪短一些。');
    return keep;
  }
  function supported(){
    return Boolean(window.isSecureContext&&window.VideoEncoder&&window.VideoDecoder&&
      window.RangeExport?.encode&&window.CutSuite?.readVideo);
  }
  async function render({src,duration,ranges,signal,onProgress=()=>{},valid=()=>true,
    space=document.documentElement.dataset.spaceId}){
    signal?.throwIfAborted();
    const spans=plan(duration,ranges).map(r=>({start:r.start/1000,end:r.end/1000}));
    if(typeof src!=='string'||!/^\/media\/(?:uploads|outputs)\//.test(src)||!window.CutSuite?.allowed(src))
      throw Error('请从当前空间重新打开成片。');
    if(!supported())throw Error('本机导出需要新版桌面 Chrome 或 Edge，请在安全连接下打开工作台。');
    const ctl=new AbortController(),rootSpace=document.documentElement.dataset.spaceId;
    const cancel=()=>ctl.abort();
    const live=()=>!ctl.signal.aborted&&valid()&&!document.body.hasAttribute('data-space-changed')&&
      document.documentElement.dataset.spaceId===rootSpace&&(!rootSpace||rootSpace===space);
    function check(){
      if(!live())cancel();
      ctl.signal.throwIfAborted();
    }
    function update(n){
      check();onProgress(n);check();
    }
    const watch=new MutationObserver(()=>{if(!live())cancel();});
    try{
      signal?.addEventListener('abort',cancel,{once:true});
      for(const node of [document.body,document.documentElement])
        watch.observe(node,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
      update(0);
      const {file}=await window.CutSuite.readVideo({url:src},{space,valid:live},ctl.signal);
      update(.05);
      const blob=await window.RangeExport.encode(file,spans,{
        duration:duration/1000,signal:ctl.signal,mute:false,
        progress:n=>{if(n<100)update(.05+.95*n/100);}
      });
      check();
      if(!blob?.size||blob.type!=='video/mp4')throw Error('没能生成完整的 MP4，请重试。');
      update(1);
      return blob;
    }catch(error){
      check();
      throw error;
    }finally{
      watch.disconnect();
      signal?.removeEventListener('abort',cancel);
    }
  }
  return {plan,supported,render};
})();

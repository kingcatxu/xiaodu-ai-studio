// Preview and export share half-open intervals on the unmodified film clock.
window.ReviewPlay=(()=>{
  'use strict';
  function layout(duration,cuts){
    if(!Number.isSafeInteger(duration)||duration<500||duration>86400000)throw Error('这条成片的时长不适合试剪。');
    if(cuts.length>100)throw Error('每版最多试剪 100 段。');
    const ids=new Set(),ranges=[];
    for(const {start,end,id} of [...cuts].sort((a,b)=>a.start-b.start)){
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=end||end>duration)
        throw Error('起点要早于终点，两个时间都得在片内。');
      if(!id||ids.has(id))throw Error('剪口编号重复，请重新打开。');
      ids.add(id);
      const prev=ranges.at(-1);
      if(prev&&prev.end>=start)prev.end=Math.max(prev.end,end);
      else ranges.push({start,end});
    }
    const saved=ranges.reduce((sum,r)=>sum+r.end-r.start,0);
    if(duration-saved<500)throw Error('至少留半秒画面。请缩短要剪掉的部分。');
    return {ranges,saved,length:duration-saved};
  }
  const outputAt=(pos,ranges)=>ranges.reduce((t,r)=>t-Math.max(0,Math.min(pos,r.end)-r.start),pos);
  // Enlarge the preview across neighboring cuts so both sides get actual playback.
  function around(duration,range,ranges,pad=1500){
    if(!range)return {start:0,end:duration};
    let start=range.start-pad,end=range.end+pad;
    for(const r of [...ranges].reverse()){
      if(r.start<range.start&&r.end>start)start-=Math.min(range.start,r.end)-r.start;
    }
    for(const r of ranges){
      if(r.end>range.end&&r.start<end)end+=r.end-Math.max(range.end,r.start);
    }
    return {start:Math.max(0,start),end:Math.min(duration,end)};
  }
  function next(ms,ranges){
    return ranges.find(r=>ms>=r.start&&ms<r.end)?.end??ms;
  }
  // Small stills are drawn locally and discarded when the modal closes.
  function strip(canvas,src,duration,active){
    const clone=document.createElement('video'),ctx=canvas.getContext('2d');
    if(!ctx||duration>300000)return ()=>{};
    clone.muted=true;clone.playsInline=true;clone.preload='metadata';
    const count=14,w=100,h=96;
    canvas.width=w*count;canvas.height=h;
    let i=0,done=false;
    function drop(){
      if(done)return;
      done=true;clearTimeout(timer);clone.onloadeddata=clone.onseeked=clone.onerror=null;
      clone.removeAttribute('src');clone.load();
    }
    function seek(){
      if(!active()||i>=count)return drop();
      clone.currentTime=(i+.5)*duration/(count*1000);
    }
    const timer=setTimeout(drop,18000);
    clone.onloadeddata=()=>{clone.onloadeddata=null;seek();};
    clone.onerror=drop;
    clone.onseeked=()=>{
      if(!active()||!clone.videoWidth)return drop();
      const scale=Math.max(w/clone.videoWidth,h/clone.videoHeight);
      try{
        ctx.drawImage(clone,(clone.videoWidth-w/scale)/2,(clone.videoHeight-h/scale)/2,w/scale,h/scale,i*w,0,w,h);
      }catch{return drop();}
      i++;seek();
    };
    clone.src=src;
    return drop;
  }
  function mount({root,src,duration,initial,live,notify,clock}){
    const q=s=>root.querySelector(s),act=k=>q('[data-rc="'+k+'"]');
    const video=q('video'),seek=q('.rc-scrub'),cursor=q('.rc-cursor');
    let raf=0,active=false,cut=true,loop=false,focus,ranges=[],disposed=false;
    let pos=initial;
    const good=()=>!disposed&&live();
    const suspend=()=>{if(document.hidden)stop();};
    document.addEventListener('visibilitychange',suspend);
    const release=strip(q('canvas'),src,duration,good);
    const limits=()=>around(duration,loop?focus:null,ranges);
    function refresh(){
      act('play').setAttribute('aria-label',active?'暂停':'播放');
      act('play').title=active?'暂停':'播放';
      act('play').classList.toggle('rc-running',active);
      act('raw').setAttribute('aria-pressed',String(!cut));
      act('cut').setAttribute('aria-pressed',String(cut));
      act('loop').setAttribute('aria-pressed',String(loop));
      act('mute').setAttribute('aria-pressed',String(video.muted));
      act('mute').setAttribute('aria-label',video.muted?'打开声音':'静音');
      act('mute').title=act('mute').getAttribute('aria-label');
      root.dataset.mode=cut?'cut':'raw';
    }
    function paint(t){
      pos=Math.min(duration,Math.max(0,Math.round(t)));
      seek.value=pos;
      cursor.style.left=(100*pos/duration)+'%';
      q('.rc-time').textContent=clock(pos);
      q('.rc-elapsed').textContent=clock(outputAt(pos,cut?ranges:[]));
      seek.setAttribute('aria-valuetext',clock(pos));
    }
    function set(t){
      paint(t);
      if(video.readyState)video.currentTime=pos/1000;
    }
    function stop(){
      active=false;cancelAnimationFrame(raf);video.pause();refresh();
    }
    function tick(){
      if(!good()||!active)return stop();
      if(!video.seeking&&video.readyState){
        const ms=Math.round(video.currentTime*1000);
        const t=cut?next(ms,ranges):ms;
        const bounds=limits();
        if(t>=bounds.end||video.ended){
          if(loop){set(cut?next(bounds.start,ranges):bounds.start);if(video.paused)run();}
          else {stop();paint(ms);return;}
        }else if(ms!==t)set(t);
        else paint(t);
      }
      if(active){cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);}
    }
    function run(){
      if(!good())return;
      active=true;refresh();
      video.play().catch(e=>{
        if(active&&good()&&e.name!=='AbortError'){stop();notify('没能播放，请重新打开成片。',true);}
      });
      cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);
    }
    function play(rewind=false){
      if(active&&!rewind){stop();return;}
      const {start,end}=limits();
      let t=rewind||pos<start||pos>=end-5?start:pos;
      if(cut)t=next(t,ranges);
      if(t>=end)t=cut?next(start,ranges):start;
      set(t);run();
    }
    function mode(toCut){
      const was=active;stop();cut=toCut;
      if(focus)set(around(duration,focus,ranges).start);
      refresh();if(was)play();
    }
    function select(cuts,chosen,at){
      stop();ranges=layout(duration,cuts).ranges;focus=chosen;
      if(!focus)loop=false;
      act('loop').disabled=!focus;
      const marks=q('.rc-bands');
      marks.replaceChildren(...cuts.map(c=>{
        const m=document.createElement('i');
        m.style.left=(100*c.start/duration)+'%';m.style.width=(100*(c.end-c.start)/duration)+'%';
        if(c===focus)m.className='rc-picked';return m;
      }));
      set(at??(focus?around(duration,focus,ranges).start:pos));
      refresh();
    }
    act('play').onclick=()=>play();video.onclick=()=>play();
    act('raw').onclick=()=>mode(false);act('cut').onclick=()=>mode(true);
    act('loop').onclick=()=>{stop();loop=!loop;refresh();if(loop)play(true);};
    act('mute').onclick=()=>{video.muted=!video.muted;refresh();};
    act('begin').onclick=()=>{stop();loop=false;refresh();set(0);};
    seek.max=duration;
    seek.oninput=()=>{stop();set(Number(seek.value));};
    video.onloadedmetadata=()=>{if(good())set(pos);};
    video.onerror=()=>{if(good()){stop();notify('原片加载失败，请关闭后重试。',true);}};
    video.src=src;paint(initial);refresh();
    return {select,stop,play,at:()=>pos,seek(t){stop();set(t);},
      close(){disposed=true;document.removeEventListener('visibilitychange',suspend);stop();release();video.removeAttribute('src');video.load();}};
  }
  return {layout,outputAt,next,around,mount};
})();

'use strict';
// No captions or frames leave this tab. One pass over the source serves every style and density.
window.MotionDirector=(()=>{
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  const ms=t=>Math.round(t*1000)/1000;
  function validDuration(d){
    if(!Number.isFinite(d)||d<.2||d>300)throw Error('请选择 0.2 秒到 5 分钟的视频。');
  }
  // Use contrast in the body of the picture to bias the crop. Avoid baked-in lower thirds.
  function composition(rgba){
    let sum=0,weight=0,sx=0,sy=0;
    for(let y=0;y<28;y++)for(let x=0;x<40;x++){
      const i=4*(40*y+x)+1;
      const v=rgba[i];
      sum+=v;
      if(y<3||y>21||x<4||x>35)continue;
      const edge=clamp(Math.abs(v-rgba[i-4])+Math.abs(v-rgba[i-160])-12,0,80);
      weight+=edge;sx+=edge*x;sy+=edge*y;
    }
    return {light:Math.round(sum/1120),
      x:weight?clamp(Math.round((sx/weight+.5)*2.5),32,68):50,
      y:weight?clamp(Math.round((sy/weight+.5)*100/28),34,60):46};
  }
  // SceneSplit caps a single short edit at 100 cuts. Overlapping windows also cover long takes.
  function boundaries(series,duration){
    const found=new Set();
    for(let start=0;start<duration;start+=20){
      const windowed=series.filter(p=>p.t>=start-.5&&p.t<start+20.5);
      for(const t of window.SceneSplit.detect(windowed,duration,'many')){
        if(t>=start&&t<start+20)found.add(t);
      }
    }
    const cuts=[...found],soft=[];
    // Guard both sides of a fade or zoom: a jump alone also fires partway through a transition.
    for(const cut of cuts){
      if(series.some(p=>p.t!==cut&&Math.abs(p.t-cut)<.16&&p.value>.07))soft.push(cut);
    }
    // A dissolve may not have a single sharp change. Look for sustained movement and a
    // different picture across a third of a second. An isolated flash won't pass this test.
    const candidates=[];
    for(let i=1;i<series.length;i++){
      const p=series[i];
      if(p.wide<.255||p.t<.5||p.t>duration-.08)continue;
      let n=0;
      for(let j=i;j>=0&&p.t-series[j].t<.33;j--)if(series[j].value>.019)n++;
      if(n>=4)candidates.push({t:ms(p.t-.16),value:p.wide});
    }
    for(const p of candidates.sort((a,b)=>b.value-a.value)){
      if(cuts.some(t=>Math.abs(p.t-t)<.55))continue;
      cuts.push(p.t);soft.push(p.t);
    }
    return {cuts:cuts.sort((a,b)=>a-b),soft:soft.sort((a,b)=>a-b)};
  }
  async function analyze(file,{duration,signal=new AbortController().signal,progress=()=>{}}={}){
    signal.throwIfAborted();
    validDuration(duration);
    if(!file?.size||file.size>240*1048576)throw Error('请选择 240 MB 以内的视频。');
    const {feature,change}=window.SceneSplit;
    progress(0);
    const lib=window.Mediabunny||await import('/vendor/mediabunny.min.mjs');
    signal.throwIfAborted();
    const input=new lib.Input({source:new lib.BlobSource(file),formats:lib.ALL_FORMATS});
    const cancel=()=>input.dispose();
    signal.addEventListener('abort',cancel,{once:true});
    try{
      const track=await input.getPrimaryVideoTrack();
      if(!track||!await track.canDecode())throw Error('浏览器读不到画面。请试试 H.264 的 MP4，或换新版 Chrome、Edge。');
      const canvas=document.createElement('canvas');
      canvas.width=40;canvas.height=28;
      const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
      if(!ctx)throw Error('无法读取画面，请关闭其他编辑器后再试。');
      const series=[],samples=[],recent=[];
      let pct=0;
      for await(const frame of new lib.VideoSampleSink(track).samples()){
        try{
          signal.throwIfAborted();
          const t=ms(Math.max(0,frame.timestamp));
          if(!Number.isFinite(t)||t>=duration||series.length&&t-series.at(-1).t<.028)continue;
          frame.draw(ctx,0,0,40,28);
          const f=feature(ctx.getImageData(0,0,40,28).data);
          const value=change(recent.at(-1)?.f,f);
          const skip=recent.length<2?value:change(recent.at(-2).f,f);
          while(recent.length&&t-recent[0].t>.35)recent.shift();
          const wide=change(recent[0]?.f,f);
          recent.push({t,f});
          series.push({t,value,skip,wide});
          if(!samples.length||t-samples.at(-1).t>=.19)samples.push({t,motion:ms(wide),...composition(f.rgba)});
          if(series.length%32===0){
            const next=Math.floor(99*t/duration);
            if(next>pct)progress(pct=next);
            await new Promise(r=>setTimeout(r,0));
          }
        }finally{frame.close();}
      }
      signal.throwIfAborted();
      if(!series.length)throw Error('没找到可用的画面，请换一条视频试试。');
      const result={...boundaries(series,duration),samples};
      progress(100);signal.throwIfAborted();
      return result;
    }catch(e){
      signal.throwIfAborted();throw e;
    }finally{
      signal.removeEventListener('abort',cancel);
      input.dispose();
    }
  }
  const styles={
    story:{grade:'cinema',level:20,why:'全片轻调冷暖，让对白场景更统一',interval:7.4},
    talk:{grade:'paper',level:16,why:'稍微提亮画面，保留细节',interval:6.2},
    vlog:{grade:'amber',level:23,why:'带一点暖光，统一沿途的色调',interval:5.6}
  };
  // Never write the input text into a layer. Only use timing and emphasis signals.
  function emphasis(text,style){
    const turn=/却|没想到|可是|但是|原来|结果|反而|其实|突然|竟然|到底|关键|重点|别忘|记住|注意|一定|先别|千万|刚.{1,6}就/.test(text);
    const question=/[?？]|为什么|怎么会|凭什么|到底|谁|哪[里家个些位]|[吗呢]$/.test(text);
    const amount=/\d|[零一二三四五六七八九十百千万亿两]+[十百千万亿%元块次天年月秒分倍公里]/.test(text);
    const bang=/[!！]/.test(text);
    const explain=/首先|其次|第一|第二|第三|最后|所以|总结|做法|方法|步骤/.test(text);
    if(turn)return [4.7,'这句有转折或提醒'];
    if(style==='talk'&&amount)return [4.9,'强调台词里的数字'];
    if(question)return [style==='story'?4.5:3.6,'说到问句'];
    if(amount)return [3.9,'说到具体数字'];
    if(explain)return [style==='talk'?4.4:2.8,'说到做法或结论'];
    if(bang)return [3.2,'语气加重'];
    return [1.3,'跟着这句台词'];
  }
  function plan({analysis={},duration,cues=[],style='story',density='mid'}={}){
    validDuration(duration);
    if(!Object.hasOwn(styles,style)||!['low','mid','high'].includes(density))throw Error('请重新选择编排风格和节奏。');
    const cuts=[...new Set(analysis.cuts||[])].filter(t=>Number.isFinite(t)&&t>0&&t<duration).sort((a,b)=>a-b);
    const soft=new Set(analysis.soft||[]),samples=analysis.samples||[];
    const profile=styles[style],interval=profile.interval*({low:1.6,mid:1,high:.7})[density];
    const limit=Math.min(23,Math.max(1,Math.round(duration/interval)));
    const step=Math.max(interval,duration/23);
    const beats=[{start:0,end:duration,id:profile.grade,strength:profile.level,x:50,y:50,reason:profile.why}];
    const choices=[];
    const lines=cues.filter(c=>Number.isFinite(c?.start)&&Number.isFinite(c.end)&&c.end>c.start&&
      c.start>=0&&c.end<=duration+.05&&typeof c.text==='string'&&c.text.trim());
    for(const [i,end] of [...cuts,duration].entries()){
      const start=cuts[i-1]||0;
      const lo=start+(soft.has(start) ? .38 : .09),hi=end-(soft.has(end) ? .38 : .09);
      if(hi-lo<.95)continue;
      function offer(t,score,why){
        t=clamp(t,lo+.42,hi-.42);
        const a=samples.filter(p=>Math.abs(p.t-t)<.42&&p.t>=lo&&p.t<hi);
        const mean=(k,d)=>a.length?a.reduce((sum,p)=>sum+p[k],0)/a.length:d;
        const motion=mean('motion',0),light=mean('light',105);
        if(motion>.245||light<17||light>243)return;
        const x=Math.round(mean('x',50)),y=Math.round(mean('y',46));
        score+=t<Math.min(step*.6,3.5)?1.55:0;
        score-=Math.min(2,motion*9);
        choices.push({t,score,why,x,y,lo,hi,start,end,motion,light});
      }
      for(const cue of lines){
        const a=Math.max(cue.start,lo),b=Math.min(cue.end,hi);
        if(b-a<.34||(cue.start+cue.end)/2<start||(cue.start+cue.end)/2>=end)continue;
        const [score,why]=emphasis(cue.text.trim(),style);
        offer(a+Math.min((b-a)*.45,.76),style==='vlog'?score*.5:score,why);
      }
      // Also cover footage without captions and quiet gaps in long uninterrupted shots.
      const count=Math.max(1,Math.ceil((hi-lo)/(step*.6)));
      for(let j=0;j<count;j++){
        const first=!j&&!!start;
        const score=style==='vlog'&&first?2.4:.55;
        offer(lo+(j+.5)*(hi-lo)/count,score,first?'换镜后稍停':!i&&!j?'开场留一点时间':'给长镜头一点变化');
      }
    }
    // Spread accents across the whole edit. A flurry of short questions should not produce
    // a flurry of zooms. Keep a clean interval between any two accents.
    const selected=[];
    while(selected.length<limit){
      let pick,best=-Infinity;
      for(const c of choices){
        let distance=step*1.6;
        for(const other of selected)distance=Math.min(distance,Math.abs(c.t-other.t));
        if(distance<Math.max(3.1,step*.72))continue;
        const score=c.score+3.4*distance/step;
        if(score>best){pick=c;best=score;}
      }
      if(!pick)break;
      selected.push(pick);
    }
    for(const [i,c] of selected.sort((a,b)=>a.t-b.t).entries()){
      const {t,lo,hi,motion,x,y,light,why}=c;
      const space=Math.min(hi-lo,style==='story'?2.28:style==='talk'?1.53:1.93);
      let start=clamp(t-space*.4,lo,hi-space),end=start+space;
      const warm=style==='vlog',calm=motion<.102;
      let id,strength,desc;
      if(!calm||i%3===(warm?1:2)){
        if(warm){id=light<120?'leak':'bloom';strength=light<120?22:18;desc='加一点光感';}
        else if(light<45){id='bloom';strength=16;desc='轻提亮部';}
        else if(style==='story'&&light>88){id='spot';strength=21;desc='收暗周围，集中视线';}
        else{id='vignette';strength=21;desc='轻收画面四角';}
      }else if(style!=='talk'&&!soft.has(c.end)&&c.end-t<1.95&&c.end-lo>1.65){
        // A one-way camera move must land exactly on a cut or the very end. A punch
        // returns to the original framing and is safe in the middle of a take.
        id='push';end=c.end;start=Math.max(lo,end-2.55,t-1.35);
        strength=11;desc='慢推到镜头结束';
      }else if(warm&&c.start&&!soft.has(c.start)&&t-c.start<1.65&&hi-c.start>1.65){
        id='pull';start=c.start;end=Math.min(hi,start+2.45,t+1.25);
        strength=12;desc='从近景慢慢拉开';
      }else{
        id='punch';strength=style==='talk'?16:warm?15:11;desc='轻推后回到原景';
      }
      if(i&&start<beats.at(-1).end+.25)continue;
      beats.push({id,start:ms(start),end:ms(end),x,y,strength,reason:why+'，'+desc});
    }
    return {beats};
  }
  return Object.freeze({analyze,plan});
})();

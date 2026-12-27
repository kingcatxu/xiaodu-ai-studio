'use strict';
// All editable coordinates live on the unchanged source timeline, in seconds.
window.PaceMap=(()=>{
  const ms=t=>Math.round(t*1000)/1000;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  function checkDuration(d){
    if(!Number.isFinite(d)||d<.5||d>120)throw Error('请选 0.5 到 120 秒的视频。');
  }
  // The speed eases as a half cosine with respect to SOURCE time. Integrating
  // its reciprocal gives an arctangent. Swapping the rates gives the inverse,
  // so video frames and audio windows never accumulate numerical step error.
  function warp(u,k){
    if(k===1)return u;
    const a=u*(Math.PI/2);
    return Math.atan2(k*Math.sin(a),Math.cos(a))*(2/Math.PI);
  }
  function create(duration,points){
    checkDuration(duration);
    if(!Array.isArray(points)||points.length<2||points.length>256)
      throw Error('速度曲线需要 2 到 256 个点。');
    const knots=[],segments=[];
    let length=0;
    for(let i=0;i<points.length;i++){
      const p=points[i];
      if(!Number.isFinite(p?.t)||!Number.isFinite(p?.rate)||p.rate<.5||p.rate>2.5)
        throw Error('请检查时间和速度，速度范围是 0.5 到 2.5 倍。');
      const t=i===0?0:i===points.length-1?duration:p.t;
      if(Math.abs(p.t-t)>1e-6||t<0||t>duration||i&&t<=knots[i-1].t)
        throw Error('速度点要从片头排到片尾，不能重叠或超出视频。');
      const rate=p.rate;
      if(i){
        const prev=knots[i-1],dx=t-prev.t,dy=dx/Math.sqrt(prev.rate*rate);
        if(!(length+dy>length))throw Error('两个速度点太近，请拉开一点。');
        segments.push({x:prev.t,y:length,dx,dy,k:Math.sqrt(rate/prev.rate),a:prev.rate,b:rate});
        length+=dy;
      }
      knots.push({t,rate});
    }
    function find(t,key){
      if(!Number.isFinite(t))throw Error('请检查播放时间。');
      let lo=0,hi=segments.length;
      while(hi-lo>1){
        const mid=(lo+hi)>>1;
        if(segments[mid][key]>t)hi=mid;
        else lo=mid;
      }
      return segments[lo];
    }
    function speedAt(t){
      const s=find(t,'x');
      if(t<=s.x)return s.a;
      if(t>=duration)return s.b;
      return s.a+(s.b-s.a)*(.5-.5*Math.cos(Math.PI*(t-s.x)/s.dx));
    }
    function outputAt(t){
      const s=find(t,'x');
      if(t<=0)return 0;
      if(t>=duration)return length;
      return s.y+s.dy*warp((t-s.x)/s.dx,s.k);
    }
    function sourceAt(t){
      const s=find(t,'y');
      if(t<=0)return 0;
      if(t>=length)return duration;
      return s.x+s.dx*warp((t-s.y)/s.dy,1/s.k);
    }
    return {duration,length,points:knots,speedAt,outputAt,sourceAt};
  }

  // Use the louder channel at every sample to avoid cancelling stereo speech.
  // A completely silent or unreadable track gives no evidence of pacing.
  function silences(audio){
    if(!audio)return [];
    const {length,sampleRate,numberOfChannels}=audio;
    if(!Number.isInteger(length)||!Number.isFinite(sampleRate)||sampleRate<=0||
        length<1||length>121*sampleRate||![1,2].includes(numberOfChannels))return [];
    const a=audio.getChannelData(0),b=numberOfChannels===2?audio.getChannelData(1):a;
    const hop=Math.max(1,Math.round(sampleRate*.02)),levels=[];
    for(let i=0;i<length;i+=hop){
      let power=0;
      const end=Math.min(length,i+hop);
      for(let j=i;j<end;j++)power+=Math.max(a[j]*a[j],b[j]*b[j]);
      levels.push(Math.sqrt(power/(end-i)));
    }
    const sorted=levels.slice().sort((a,b)=>a-b);
    const loud=sorted[Math.floor(sorted.length*.95)],floor=sorted[Math.floor(sorted.length*.1)];
    if(!Number.isFinite(loud)||loud<.001)return [];
    const gate=Math.min(.014,loud*.10,Math.max(loud*.04,floor*1.8));
    const found=[];
    let from=-1;
    for(let i=0;i<=levels.length;i++){
      if(levels[i]<gate){
        if(from<0)from=i;
      }else if(from>=0){
        const start=ms(from*hop/sampleRate),end=ms(Math.min(i*hop,length)/sampleRate);
        if(end-start>=.35999)found.push({start,end});
        from=-1;
      }
    }
    return found;
  }

  const templates={
    normal:[[0,1],[1,1]],
    montage:[[0,1],[.16,2.12],[.32,.75],[.5,1.18],[.67,2.18],[.83,.78],[1,1]],
    focus:[[0,1.26],[.25,1.34],[.45,.62],[.55,.62],[.75,1.34],[1,1.26]]
  };
  function preset(id,duration,cues=[],silences=[]){
    checkDuration(duration);
    if(Object.hasOwn(templates,id))return templates[id].map(([u,rate])=>({t:u===1?duration:ms(u*duration),rate}));
    if(!['talk','punch'].includes(id))throw Error('请重新选择节奏。');
    const punch=id==='punch',base=punch?1.25:1.17;
    const points=[{t:0,rate:base},{t:duration,rate:base}];
    // Reserve the ends of each quiet interval so the ramp can't run into
    // neighbouring words. Only accelerate measured pauses, never subtitle gaps.
    const gaps=silences.filter(g=>Number.isFinite(g?.start)&&Number.isFinite(g.end))
      .map(g=>({start:Math.max(0,g.start),end:Math.min(duration,g.end)}))
      .filter(g=>g.end-g.start>=.35999&&g.end-g.start<duration)
      .sort((a,b)=>(b.end-b.start)-(a.end-a.start));
    const chosen=[];
    for(const {start,end} of gaps){
      if(chosen.length>=Math.min(4,Math.ceil(duration/15)))break;
      if(chosen.some(g=>g.end+.4>start&&g.start-.4<end))continue;
      const center=ms((start+end)/2);
      if(start>=.1)points.push({t:ms(start),rate:base});
      points.push({t:center,rate:punch?1.95:1.65});
      if(end<=duration-.1)points.push({t:ms(end),rate:base});
      chosen.push({start,end});
    }
    const candidates=[];
    for(const r of cues){
      if(!Number.isFinite(r?.start)||!Number.isFinite(r.end)||r.end<=r.start||typeof r.text!=='string')continue;
      const t=ms((r.start+r.end)/2);
      if(t<=0||t>=duration||chosen.some(g=>g.start<=t&&t<=g.end))continue;
      const cps=Array.from(r.text.replace(/[\p{P}\s]/gu,'')).length/(r.end-r.start);
      const number=/[0-9０-９%％]|[零〇一二两三四五六七八九十百千万亿]{2,}|[十百千万亿]元/u.test(r.text);
      const stress=/[?!？！]|没想到|结果|关键|但是|原来|竟然|到底|记住|最后/u.test(r.text);
      const reduction=Math.max(number ? .10 : 0,stress ? .06 : 0,clamp((cps-5)*.05,0,.16));
      const rate=base+(reduction?-reduction:clamp((5.5-cps)*.035,0,.07));
      candidates.push({t,rate:Math.round(clamp(rate,1.02,1.34)*100)/100});
    }
    // Keep the most audible changes, rather than one handle per syllable.
    // Protect spacing on long videos to leave each point easy to edit.
    const spacing=clamp(duration/45,.14,1.25),limit=Math.min(24,Math.ceil(duration/2)+5);
    points.sort((a,b)=>a.t-b.t);
    while(candidates.length&&points.length<limit){
      const map=create(duration,points);
      let score=.019,best;
      for(const p of candidates){
        if(points.some(q=>Math.abs(q.t-p.t)<spacing))continue;
        const delta=Math.abs(map.speedAt(p.t)-p.rate);
        if(delta>score){score=delta;best=p;}
      }
      if(!best)break;
      points.push(best);points.sort((a,b)=>a.t-b.t);
    }
    return points;
  }

  function retime(map,cues){
    let prev=0;
    return cues.map(r=>{
      if(!Number.isFinite(r?.start)||!Number.isFinite(r.end)||r.start<prev||r.end<=r.start||
        r.start>=map.duration||r.end>map.duration+.05||typeof r.text!=='string')
        throw Error('请先检查字幕顺序和起止时间。');
      prev=r.end;
      const start=ms(map.outputAt(r.start)),end=ms(map.outputAt(r.end));
      if(end<=start)throw Error('变速后有一句字幕不足一毫秒，请先延长这句字幕。');
      return {start,end,text:r.text};
    });
  }
  return {create,preset,silences,retime};
})();

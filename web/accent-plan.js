'use strict';
window.AccentPlan=(()=>{
  const kinds=['hit','sweep','click','pop','flick','pulse'];
  const reasons=['手动添加','手动调整','这里在追问','数字出来了','话锋一转','亮出凭证','这句语气重','停顿后开口','这句开头','原声突起','伴音重拍'];
  const spacing={low:[4,7],mid:[2.4,4.3],high:[1.15,2.1]};
  const fail=()=>{throw Error('卡点方案有误，请检查位置、间距、音量和强度。');};
  const durationOK=d=>Number.isFinite(d)&&d>=.5&&d<=120;
  const percent=v=>Number.isFinite(v)&&v>=0&&v<=100;
  const limit=x=>Math.max(0,Math.min(1,x));

  // 5 ms sub-band power envelopes. Peak across the channels in each band so
  // a stereo effect with opposite polarity on the two sides still registers.
  // Memory scales with the number of hops, not the number of PCM samples.
  async function detect(audio,signal){
    signal?.throwIfAborted();
    if(!audio)return [];
    const {sampleRate:sr,length,numberOfChannels:count}=audio;
    if(!Number.isInteger(sr)||sr<8000||sr>192000||!Number.isSafeInteger(length)||
       length<0||length>301*sr||![1,2].includes(count))throw Error('请选 5 分钟以内的单声道或双声道音频。');
    const hop=Math.round(sr*.005),frames=Math.ceil(length/hop);
    const bands=Array.from({length:3},()=>new Float32Array(frames));
    const bass=1-Math.exp(-2*Math.PI*220/sr),body=1-Math.exp(-2*Math.PI*1900/sr);
    for(let ch=0;ch<count;ch++){
      const a=audio.getChannelData(ch);
      if(a.length!==length)throw Error('音轨不完整，请换一个文件。');
      let lo=0,mid=0;
      for(let i=0;i<frames;i++){
        if(i&&i%1200===0){
          await new Promise(done=>setTimeout(done,0));
          signal?.throwIfAborted();
        }
        let l=0,m=0,h=0;
        const end=Math.min((i+1)*hop,length);
        for(let j=i*hop;j<end;j++){
          const x=a[j];
          lo+=(x-lo)*bass;mid+=(x-mid)*body;
          l+=lo*lo;m+=(mid-lo)*(mid-lo);h+=(x-mid)*(x-mid);
        }
        if(!Number.isFinite(l+m+h))throw Error('音轨里有读不出的声音，试试别的文件。');
        bands[0][i]=Math.max(bands[0][i],Math.sqrt(l/hop));
        bands[1][i]=Math.max(bands[1][i],Math.sqrt(m/hop));
        bands[2][i]=Math.max(bands[2][i],Math.sqrt(h/hop));
      }
    }
    // Compare with the previous 40 ms, leaving a hop of room for a rising
    // edge. A steady loud background should not fire on every waveform peak.
    const flux=new Float32Array(frames),level=new Float32Array(frames);
    let loud=0;
    for(let i=0;i<frames;i++){
      for(const band of bands){
        let recent=0;
        for(let j=Math.max(0,i-9);j<i-1;j++)recent=Math.max(recent,band[j]);
        flux[i]+=Math.max(0,band[i]-recent*1.12);
        level[i]+=band[i];
      }
      loud=Math.max(loud,level[i]);
    }
    if(loud<.0008)return [];
    const peaks=[];
    let strongest=0;
    for(let i=0;i<frames;i++){
      const f=flux[i];
      if(f<Math.max(.0005,loud*.024))continue;
      let sum=0,background=0,n=0,peak=true;
      for(let j=Math.max(0,i-45);j<=Math.min(frames-1,i+45);j++){
        if(Math.abs(i-j)<=5){
          if(flux[j]>f||j<i&&flux[j]===f){peak=false;break;}
        }else{sum+=flux[j];background+=level[j];n++;}
      }
      if(!peak||f*Math.max(1,n)<Math.max(sum*4.5,background*.25))continue;
      // The left boundary has no history. Only accept a short attack here
      // when it decays; otherwise a recording cut in mid-speech always fires.
      if(i<2){
        const end=Math.min(frames,i+15);
        let later=0;
        for(let j=i+5;j<end;j++)later+=level[j];
        if(end<=i+5||level[i]<1.55*later/(end-i-5))continue;
      }
      let at=i;
      while(at>Math.max(0,i-4)&&flux[at-1]>=f*.16)at--;
      const time=at*hop/sr,prior=peaks.at(-1);
      if(prior&&time-prior.time<.105){
        if(prior.strength>=f)continue;
        peaks.pop();
      }
      peaks.push({time,strength:f});
      strongest=Math.max(strongest,f);
    }
    signal?.throwIfAborted();
    return peaks.map(p=>({time:p.time,strength:Math.sqrt(p.strength/strongest)}));
  }

  function clue(text,gap){
    const number=/[0-9０-９%％]|[零〇一二两三四五六七八九十百千万亿]{2,}/u.exec(text);
    const quantity=/[零〇一二两三四五六七八九十百千万亿](?=家|元|笔|次|位|个点|公里|分钟|个月)/u.exec(text);
    const turn=/结果|但是|没想到|原来|竟然|偏偏|却|终于|关键|突然|反而|真相|到底|最后|其实/u.exec(text);
    if(number&&!/千万[别要不]/u.test(text))return ['click','数字出来了',1,number.index];
    if(turn)return ['hit','话锋一转',.97,turn.index];
    if(/[?？]|为什么|怎么回事|怎么办|哪儿|多少|凭什么/u.test(text))return ['pulse','这里在追问',.93,0];
    if(/凭证|回单|账单|下一张|单据|证据|记录|流水|截图|合同|明细|报告|照片/u.test(text))
      return ['flick','亮出凭证',.89,0];
    if(/[!！]|注意|记住|千万别|看清楚|必须|小心/u.test(text))return ['pop','这句语气重',.85,0];
    if(quantity)return ['click','数字出来了',.72,quantity.index];
    return gap>=.38?['sweep','停顿后开口',.69,0]:['pop','这句开头',.41,0];
  }

  function arrange({map,cues=[],beats=[],offset=0,source='video',mode='mix',density='mid'}){
    if(!durationOK(map?.duration)||!Array.isArray(cues)||!Array.isArray(beats)||
        !Number.isFinite(offset)||offset<0||!Object.hasOwn(spacing,density)||
        !['story','beat','mix'].includes(mode)||!['bed','video'].includes(source))fail();
    const bed=source==='bed',options=[],attacks=[];
    const tooLate=map.length-Math.min(.27,map.length*.3);
    for(const p of beats){
      if(!Number.isFinite(p?.time)||!Number.isFinite(p.strength)||p.strength<=0||p.time<0)continue;
      // Imported audio already plays on the finished movie's clock. It must
      // not be accelerated by the source video's speed curve a second time.
      const out=bed?p.time-offset:map.outputAt(p.time);
      if(out<0||out>tooLate)continue;
      attacks.push({out,t:bed?map.sourceAt(out):p.time,weight:limit(p.strength)});
    }
    if(mode!=='beat'){
      let previous=0;
      for(const r of cues){
        if(!Number.isFinite(r?.start)||!Number.isFinite(r.end)||r.start<0||r.end<=r.start||
           r.start>=map.duration||typeof r.text!=='string'||!r.text.trim())continue;
        const text=r.text.trim();
        const [kind,reason,rank,index]=clue(text,r.start-previous);
        previous=r.end;
        // SRT has no word timings. Estimate where the emphasis falls inside
        // the line, then align it to a nearby real attack when one is present.
        const anchor=r.start+(Math.min(r.end,map.duration)-r.start)*index/text.length;
        const target=map.outputAt(anchor),start=map.outputAt(r.start),end=map.outputAt(r.end);
        const range=mode==='mix' ? .21 : .115;
        let best=0,snap;
        for(const a of attacks){
          const distance=Math.abs(a.out-target);
          if(distance>range||a.out<start-.045||a.out>=end)continue;
          const match=a.weight*(1-.68*distance/range);
          if(match>best){best=match;snap=a;}
        }
        const out=snap?.out??target;
        if(out>tooLate)continue;
        options.push({out,t:snap?.t??anchor,kind,reason,score:rank+best*.23,weight:rank,dialogue:true});
      }
    }
    const factor=mode==='story'&&options.length ? .39 : mode==='mix' ? .91 : 1;
    for(const a of attacks){
      options.push({...a,kind:null,reason:bed?'伴音重拍':'原声突起',score:a.weight*factor});
    }
    if(!options.length)throw Error(mode==='beat'?'没找到明显的声音起点，换一段伴音试试。':'没找到明显的声音起点，试试加一份对应的字幕或伴音。');
    const [gap,period]=spacing[density];
    const count=Math.min(32,Math.max(1,Math.round(map.length/period)));
    const chosen=[],nearest=new Float64Array(options.length).fill(Infinity);
    // Resolve collisions on the playback clock. Favour uncovered stretches
    // so similarly strong attacks at the beginning cannot use up every slot.
    while(chosen.length<count){
      let best=0,take;
      const previous=chosen.at(-1);
      for(let i=0;i<options.length;i++){
        if(nearest[i]<gap)continue;
        const candidate=options[i];
        if(previous)nearest[i]=Math.min(nearest[i],Math.abs(previous.out-candidate.out));
        if(nearest[i]<gap)continue;
        const score=candidate.score*(.74+.26*limit(nearest[i]/(2*period)));
        if(score>best){take=candidate;best=score;}
      }
      if(!take)break;
      chosen.push(take);
    }
    // Reserve the effects suggested by each line. Fill audio-only positions
    // with less-used effects, avoiding consecutive repeats at either side.
    chosen.sort((a,b)=>a.t-b.t);
    const uses=new Map(kinds.map(k=>[k,chosen.filter(m=>m.kind===k).length]));
    return chosen.map((m,i)=>{
      if(!m.kind){
        const pool=kinds.filter(k=>k!==chosen[i-1]?.kind&&k!==chosen[i+1]?.kind);
        m.kind=pool.sort((a,b)=>uses.get(a)-uses.get(b))[0];
        uses.set(m.kind,uses.get(m.kind)+1);
      }
      return {t:m.t,kind:m.kind,reason:m.reason,gain:Math.round((m.dialogue?18:23)+17*m.weight),
        power:Math.round(28+33*m.weight)};
    });
  }

  // Store only editorial parameters. No subtitle fragments, filenames or
  // arbitrary text from a shared project are copied to the saved plan.
  function copy(marks,from,to){
    if(!Array.isArray(marks)||marks.length>32||!durationOK(from)||!durationOK(to))fail();
    let previous=-1,scaled=-1;
    const result=[];
    for(const m of marks){
      if(!Number.isFinite(m?.t)||m.t<0||m.t>=from||m.t-previous<.08-1e-8||
         !kinds.includes(m.kind)||!percent(m.gain)||!percent(m.power))fail();
      const t=from===to?m.t:m.t/from*to;
      if(t>=to||t-scaled<.08-1e-8)throw Error('换成这条视频后，卡点挤得太近了，请换一条较长的视频。');
      result.push({t,kind:m.kind,gain:m.gain,power:m.power,reason:reasons.includes(m.reason)?m.reason:'手动添加'});
      previous=m.t;scaled=t;
    }
    return result;
  }
  const pack=(marks,duration)=>({duration,marks:copy(marks,duration,duration)});
  const read=(obj,duration)=>copy(obj?.marks,obj?.duration,duration);
  return {detect,arrange,pack,read};
})();

/* “关店之后” – original, offline chamber cue and counter foley.
 * Add to the existing 48 kHz stereo dialogue in place, after all lines have
 * been scheduled. The voice samples are never compressed, retimed or panned.
 * One invocation per fresh mix.
 */
(() => {
  'use strict';
  const TAU=2*Math.PI, min=Math.min, max=Math.max;
  const limit=(n,lo,hi)=>max(lo,min(hi,n));
  const midi=n=>440*2**((n-69)/12);
  const soften=t=>t<0?0:t>1?1:t*t*(3-2*t);
  const levels=pan=>[Math.sqrt((1-pan)/2),Math.sqrt((1+pan)/2)];

  window.mixScore=function mixScore(buffer,lines=[]){
    if(!buffer||buffer.numberOfChannels!==2||buffer.sampleRate!==48000)throw new TypeError('The score needs a 48 kHz stereo AudioBuffer.');
    const hz=buffer.sampleRate, length=buffer.length, end=length/hz;
    if(end<.1)return buffer;
    const left=buffer.getChannelData(0),right=buffer.getChannelData(1);
    const musicL=new Float32Array(length),musicR=new Float32Array(length);
    const frame=t=>Math.round(t*hz);
    const dialogue=lines.filter(l=>Number.isFinite(+l.time)&&+l.time<end).map(l=>({...l,time:max(0,+l.time),duration:max(0,+l.duration||0)})).sort((a,b)=>a.time-b.time);
    let seed=0x5dbf089;
    const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
    const signed=()=>random()*2-1;
    const nearLine=(t,range=.9)=>{
      let at=t;
      for(const l of dialogue)if(Math.abs(l.time-t)<Math.abs(at-t)||at===t&&Math.abs(l.time-t)<range){at=l.time;range=Math.abs(at-t);}
      return at;
    };
    const reveal=dialogue.find(l=>l.time>=end*.69&&(l.emotion==='释然'||l.emotion==='平静')&&l.time<end-3);
    const resolution=limit(reveal?.time??nearLine(end*.796,1.6),end*.68,end*.86);
    const elapsed=n=>n>0?n:1;

    // Side chain from the actual voice samples. Look ahead 80 ms and release
    // slowly so that background level does not pump between Chinese syllables.
    const step=480,blocks=Math.ceil(length/step);
    const duck=new Float32Array(blocks+1);
    let voicePower=0,voiceWindows=0;
    for(let b=0;b<blocks;b++){
      const a=b*step,z=min(length,a+step);let energy=0;
      for(let i=a;i<z;i++)energy+=left[i]*left[i]+right[i]*right[i];
      const p=energy/(2*(z-a));
      if(p>.00004){voicePower+=p;voiceWindows++;}
      duck[b]=soften((Math.sqrt(p)-.001)/.028);
    }
    const reference=voiceWindows?limit(Math.sqrt(voicePower/voiceWindows),.045,.15):.10;
    for(let b=blocks-2;b>=0;b--)duck[b]=max(duck[b],duck[b+1]-.12);
    for(let b=1;b<blocks;b++)duck[b]=max(duck[b],duck[b-1]*.982);
    duck[blocks]=duck[blocks-1];

    // A quiet felt upright. Independent modal decays, inharmonic upper
    // partials, two wound strings beating gently and a short damped key noise.
    function key(at,note,velocity=1,hold=3.6){
      const freq=midi(note), origin=frame(at);
      if(origin>=length||at+hold<=0)return;
      const lo=max(0,-origin),hi=min(frame(hold),length-origin);
      const [l,r]=levels(limit((note-58)*.009+signed()*.045,-.27,.27));
      const amplitude=.092*velocity, decay=limit(1.22-(note-47)*.026,.56,1.5);
      const modes=[[1,.72,decay,0],[1,.29,decay*.97,.0022],[2,.43,decay*.68,0],[2,.18,decay*.66,-.0018],[3,.26,decay*.44,0],[4,.125,.32,0],[5,.089,.19,0],[6,.060,.15,0],[7,.054,.092,0],[8,.04,.055,0],[9,.025,.036,0],[11,.023,.031,0],[13,.021,.017,0]];
      for(const [partial,strength,seconds,bend] of modes){
        const omega=TAU*freq*partial*(1+bend+.00023*(partial*partial-1))/hz;
        const loss=Math.exp(-1/(seconds*hz)),phase=signed()*(partial===1?.43:2.7);
        let m=amplitude*strength*Math.exp(-lo/(seconds*hz));
        const tail=min(hi,frame(seconds*7));
        for(let i=lo;i<tail;i++){
          const t=origin+i;
          const x=Math.sin(omega*i+phase)*m*soften(i/214)*soften((hi-i)/min(11520,hi*.4));
          musicL[t]+=x*l;musicR[t]+=x*r;
          m*=loss;
        }
      }
      hit(at,[[93,.82,.042],[182,.6,.024],[512,.23,.015],[696,.29,.009],[1337,.12,.007],[2152,.08,.006]],amplitude*.41,.05);
      slide(at,.034,amplitude*.17,290,2550,-.045);
    }

    // Soft lower strings, split across the small room. Slightly different
    // bow changes on the two sides keep the sound moving under a held beat.
    const wavetable=new Float32Array(8193);
    for(let i=0;i<wavetable.length;i++){
      const x=i*TAU/8192;
      wavetable[i]=Math.sin(x)+.33*Math.sin(2*x-.43)+.15*Math.sin(3*x+.72)+.076*Math.sin(4*x+1.7)+.041*Math.sin(5*x)-.025*Math.sin(6*x+.6)+.012*Math.sin(8*x+1.2);
    }
    function bow(at,note,span,amp,pan){
      if(span<.12)return;
      const origin=frame(at),count=frame(span),lo=max(0,-origin),hi=min(length-origin,count);
      const [l,r]=levels(pan);
      const speed=midi(note)*(1+signed()*.0009)*8192/hz;
      const vibrato=.0017+random()*.0006,stroke=TAU*(.14+random()*.11)/hz,rate=TAU*(4.15+random()*.67)/hz;
      const rise=frame(min(span*.21,.84+random()*.44)),fall=frame(min(span*.35,1.45));
      const shift=random()*6.2;
      let phase=random()*8192;
      for(let i=lo;i<hi;i++){
        const x=origin+i;
        const gain=amp*soften(i/rise)*soften((count-i)/fall)*(.83+.17*Math.sin(stroke*i+shift));
        const pos=phase|0;
        const sample=(wavetable[pos]+(wavetable[pos+1]-wavetable[pos])*(phase-pos))*gain;
        musicL[x]+=sample*l;musicR[x]+=sample*r;
        phase+=speed*(1+vibrato*Math.sin(i*rate+shift));
        if(phase>=8192)phase-=8192;
      }
    }

    // The question is a falling second over an open fifth. Revoice it a tone
    // lower, suspend the third, then let the line rise through the major sixth.
    // Chords change near reactions rather than on a metronome.
    const palette=[
      {bed:[40,47,55],keys:[[0,52,.76],[.29,66,.72],[.52,64,.54]]},        // Em9
      {bed:[36,43,52],keys:[[.07,55,.64],[.41,62,.51]]},                    // Cadd9
      {bed:[38,45,52],keys:[[.14,57,.55],[.52,64,.62],[.67,62,.4]]},       // Dsus2
      {bed:[35,42,50],keys:[[.02,47,.67],[.46,57,.49],[.71,62,.54]]},     // Bm7
      {bed:[36,43,52],keys:[[.24,59,.62],[.39,64,.49],[.76,66,.36]]},     // Cmaj7(#11)
      {bed:[40,47,54],keys:[[.07,52,.74],[.36,59,.52]]},                    // E, no third
      {bed:[33,45,52],keys:[[.11,60,.55],[.56,59,.61]]},                    // Am9
      {bed:[35,47,54],keys:[[.04,50,.66],[.39,62,.58],[.61,61,.41]]}      // Bm9
    ];
    const bars=max(1,Math.round(resolution/6.6));
    let start=.04;
    for(let i=0;i<bars;i++){
      const last=i===bars-1;
      const until=last?resolution:limit(nearLine(resolution*(i+1)/bars+signed()*.48,1.25),start+2.8,resolution-.9);
      if(until<=start)break;
      const here=dialogue.find(l=>l.time>=start-.5&&l.time<until);
      const pressure=['紧张','心虚','生气','惊讶'].includes(here?.emotion);
      const soft=['沉默','难过','无奈'].includes(here?.emotion)||here?.action==='沉默';
      const idx=i===0?0:last?2:(i+Math.floor(i/8)*3)%8;
      const {bed,keys}=palette[idx], span=until-start;
      const intensity=soft?.69:pressure?1.09:.91;
      const stop=last?.30:1.15;
      bow(start-.12,bed[0],span+stop,.028*intensity,-.12);
      bow(start+.05,bed[1],span+stop-.07,.014*intensity,.41);
      if(!soft)bow(start+.25,bed[2],span+stop-.18,.011*intensity,-.54);
      const vary=i>=8?Math.floor(i/8)%2:0;
      for(const [ratio,note,level] of keys){
        if(soft&&ratio>.44||span<1.4&&ratio>.1)continue;
        const at=max(.22,start+ratio*span+signed()*.046);
        if(last&&at>resolution-.66)continue;
        key(at,note+(vary&&note<55?12:0),level*intensity*(.95+random()*.10),min(3.9,until-at+(last?.23:1.32)));
      }
      start=until;
    }
    // Let a rest register at the reveal. The same pitch classes become a
    // warmer G6/9 cadence, without a trailer swell or a dramatic sting.
    const tail=end-resolution;
    bow(resolution+.04,43,tail-.12,.029,-.26);
    bow(resolution+.19,50,tail-.32,.015,.33);
    bow(resolution+.57,59,tail-.81,.013,-.46);
    if(tail>6)bow(resolution+tail*.33,52,tail*.64,.010,.49);
    const bright=[[.025,55,.72],[.08,59,.55],[.19,62,.64],[.34,64,.48],[.58,57,.48],[.68,59,.58],[.735,67,.41]];
    let prev=-1;
    for(const [p,n,v] of bright){
      const at=resolution+p*tail;
      if(at-prev<.29||end-at<.60)continue;
      key(at,n,v,min(4.8,end-at-.06));prev=at;
    }
    if(tail>14)key(end-2.76,55,.41,2.7);

    // Three cross-channel reflections, all under the direct signal. Keep the
    // bass centered, and leave space around the dialogue's consonants.
    const tap1=frame(.0297),tap2=frame(.0483),tap3=frame(.0769);
    let power=0;
    for(let i=0;i<length;i++){
      if(i>=tap1){musicL[i]+=.127*musicR[i-tap1];musicR[i]+=.093*musicL[i-tap1];}
      if(i>=tap2){musicL[i]+=.079*musicR[i-tap2];musicR[i]+=.132*musicL[i-tap2];}
      if(i>=tap3){musicL[i]+=.083*musicL[i-tap3];musicR[i]+=.092*musicR[i-tap3];}
      power+=musicL[i]*musicL[i]+musicR[i]*musicR[i];
    }
    const bedRms=Math.sqrt(power/(2*length));
    const normal=min(1.6,reference*.238/max(1e-6,bedRms));
    for(let b=0;b<blocks;b++){
      const last=min(length,(b+1)*step);
      for(let i=b*step;i<last;i++){
        const env=duck[b]+(duck[b+1]-duck[b])*(i-b*step)/step;
        const gain=normal*(1-.505*env);
        musicL[i]*=gain;musicR[i]*=gain;
      }
    }

    // Diegetic sound palette. Impact modes are dark and short. A paper or
    // drawer movement has a distinct touch, slide and release envelope.
    function hit(at,modes,amplitude,pan=0){
      const [l,r]=levels(pan),origin=frame(at);
      for(const [freq,vol,decay] of modes){
        let gain=vol*amplitude;
        const loss=Math.exp(-1/(decay*hz)),n=min(length-origin,frame(decay*7));
        const speed=freq*(1+.008*signed())*TAU/hz;
        for(let j=0;j<n;j++){
          if(j+origin>=0){
            const s=gain*Math.sin(j*speed)*soften(j/31);
            musicL[origin+j]+=s*l;musicR[origin+j]+=s*r;
          }
          gain*=loss;
        }
      }
    }
    function slide(at,duration,amp,low,high,pan){
      const origin=frame(at),n=frame(duration);
      const a=1-Math.exp(-TAU*low/hz),b=1-Math.exp(-TAU*high/hz);
      let lpf=0,floor=0,wobble=0,smoothed=0;
      const [l,r]=levels(pan);
      for(let i=0;i<n&&origin+i<length;i++){
        if((i%336)===0)wobble=.48+.52*random();
        smoothed+=.008*(wobble-smoothed);
        lpf+=b*(signed()-lpf);floor+=a*(lpf-floor);
        const x=i/n,s=amp*(lpf-floor)*smoothed*soften(x/.27)*soften((1-x)/.6);
        if(origin+i>=0){musicL[origin+i]+=s*l;musicR[origin+i]+=s*r;}
      }
    }
    const counter=[[204,.80,.039],[353,.47,.026],[646,.38,.018],[1029,.31,.012],[1753,.16,.008]];
    const pen=[[307,.71,.017],[520,.63,.009],[919,.82,.008],[1392,.55,.008],[2080,.41,.006],[2790,.25,.004]];
    const latch=[[386,.53,.026],[804,.37,.022],[1302,.48,.013],[2614,.22,.016]];
    const wood=[[126,.66,.069],[183,.58,.044],[292,.31,.037],[515,.22,.025]];
    const foleyGain=limit(reference/.11,.50,1.2);
    function paper(at){
      hit(at,counter,.024*foleyGain,-.23);
      slide(at+.013,.071,.018*foleyGain,540,3940,-.26);
      slide(at+.097,.123,.014*foleyGain,420,1910,-.09);
      slide(at+.251,.081,.017*foleyGain,1210,5200,.06);
      for(const dt of [.017,.028,.054,.122,.138,.144,.246,.261,.295,.307]){
        slide(at+dt,.004+.016*random(),(.013+random()*.019)*foleyGain,965,6300,dt-.22);
      }
      hit(at+.316,counter,.016*foleyGain,.08);
    }
    function drawer(at){
      hit(at,latch,.021*foleyGain,.18);
      hit(at+.036,counter,.036*foleyGain,.16);
      slide(at+.065,.23,.031*foleyGain,120,670,.13);
      hit(at+.118,wood,.015*foleyGain,.13);
      hit(at+.217,wood,.012*foleyGain,.10);
      hit(at+.364,wood,.061*foleyGain,.06);
      hit(at+.403,latch,.012*foleyGain,.08);
    }
    if(end>1.2){
      hit(.065,pen,.049*foleyGain,-.15);
      hit(.131,counter,.038*foleyGain,-.13);
      slide(.12,.105,.019*foleyGain,490,2690,-.14);
    }
    let lastFoley=0,papers=0,drawers=0,stand=0;
    for(const line of dialogue){
      const t=line.time, hint=String(line.action||'')+' '+String(line.text||'');
      if(t-lastFoley<min(7,end*.14)||end-t<1.15||line.action==='沉默'||line.emotion==='难过')continue;
      const at=max(0,t-.096);
      if(!drawers&&/抽屉|钱箱|拉开柜|开柜|拿出账本/.test(hint)){drawer(at);drawers++;}
      else if(papers<(end>=48?2:1)&&/账本|单据|小票|对账单|翻开|合同|清单/.test(hint)){paper(at);papers++;}
      else if(!stand&&line.action==='收款码'){
        hit(at,counter,.052*foleyGain,.18);
        slide(at+.044,.164,.033*foleyGain,460,2660,.13);
        hit(at+.201,pen,.021*foleyGain,.11);
        stand++;
      }else continue;
      lastFoley=t;
    }

    // Do not apply an overall limiter to the voices. Compress the added bed
    // only if a transient would exceed the available headroom.
    const fadeOut=frame(min(1.04,end*.14));
    function sum(voice,music){
      const head=max(0,.955-Math.abs(voice)),a=Math.abs(music);
      if(!head)return voice;
      if(a<head*.72)return voice+music;
      return voice+Math.sign(music)*head*(.72+.28*Math.tanh((a/head-.72)/.28));
    }
    for(let i=0;i<length;i++){
      const fade=soften(i/960)*soften((length-1-i)/elapsed(fadeOut));
      left[i]=sum(left[i],musicL[i]*fade);
      right[i]=sum(right[i],musicR[i]*fade);
    }
    return buffer;
  };
})();

// Compare syllable energy on the two takes, locally. The returned function
// maps fixed-voice seconds to source-picture seconds, never to output time.
window.ReplaySync=(()=>{
  'use strict';
  function pairedVoice(project,clip,scene,assets){
    const replay=project.script?.replay;
    if(replay?.version!==1||!Array.isArray(replay.spans)||!replay.spans.length||
      !scene?.generated_video||scene.media_stale||scene.video_asset_id!==clip.asset_id||
      !clip.native_audio||clip.volume!==0||clip.in||clip.trim_start||clip.source_start||clip.stale||
      clip.duration<4||clip.duration>16)return null;
    const video=assets.get(clip.asset_id),voice=assets.get(scene.reference_audio_asset_id);
    if(video?.kind!=='video'||Math.abs(video.duration-clip.duration)>.001||
      !voice?.url||voice.kind!=='audio'||voice.origin!=='ai-voice'||voice.actor_id!==scene.actor_id||
      !voice.text||voice.text!==scene.text||!(voice.duration>0&&voice.duration<=clip.duration))return null;
    const clips=project.clips||[],related=clips.filter(c=>c.track==='audio'&&c.scene_id===scene.id);
    if(related.length!==1||clips.some(c=>c.track==='video'&&c.id!==clip.id&&
      (c.asset_id===clip.asset_id||c.scene_id===scene.id||
        c.start<clip.start+clip.duration-.001&&c.start+c.duration>clip.start+.001)))return null;
    const [a]=related;
    if(!a.id?.startsWith('refvoice_')||a.asset_id!==voice.id||a.enabled===false||!(a.volume>0)||
      a.in||a.trim_start||a.start!==clip.start||a.duration!==voice.duration)return null;
    return voice;
  }
  // 10 ms log-energy windows. Normalize each take independently: the
  // generated track may have different gain, pitch and voice timbre.
  function energy(buffer){
    const stride=Math.round(buffer.sampleRate/100),data=buffer.getChannelData(0),bins=[];
    if(stride<80||stride>1920)return null;
    for(let a=0;a+stride<=data.length;a+=stride){
      let sum=0;
      for(let i=a;i<a+stride;i++)sum+=data[i]*data[i];
      bins.push(sum/stride);
    }
    const ordered=bins.slice().sort((a,b)=>a-b),loud=ordered[Math.floor(bins.length*.95)];
    if(!(loud>1e-6)||ordered[Math.floor(bins.length*.1)]>loud*.035)return null;
    return bins.map(v=>Math.log1p(300*v/loud));
  }
  function correlation(x,y,a,z,lag=0){
    let u=0,v=0,xx=0,yy=0,xy=0;
    for(let i=a;i<z;i++){
      const p=x[i],q=y[i+lag]||0;
      u+=p;v+=q;xx+=p*p;yy+=q*q;xy+=p*q;
    }
    const n=z-a,vx=xx-u*u/n,vy=yy-v*v/n;
    return Math.min(vx,vy)<.5*n?0:(xy-u*v/n)/Math.sqrt(vx*vy);
  }
  function estimate(fixed,source,duration){
    if(!fixed||!source||!(duration>=4&&duration<=16)||!(fixed.duration>=4&&fixed.duration<=duration+.08)||
      Math.abs(source.duration-duration)>.12)return null;
    const x=energy(fixed),y=energy(source);
    if(!x||!y)return null;
    const before=correlation(x,y,0,x.length);
    if(before>=.84)return null;
    const anchors=[];
    for(let t=80;t<=x.length-80;t+=40){
      const scores=[];
      for(let lag=-50;lag<=50;lag++)scores.push({lag,score:correlation(x,y,t-80,t+80,lag)});
      scores.sort((a,b)=>b.score-a.score);
      const {lag,score}=scores[0];
      // Reject broad or repeating peaks instead of guessing a nearby word.
      if(score<.71||Math.abs(lag)>44||score-scores.find(p=>Math.abs(p.lag-lag)>=9).score<.14)continue;
      const last=anchors.at(-1);
      if(last&&(t-last.t>200||Math.abs(lag-last.lag)>.32*(t-last.t)))return null;
      anchors.push({t,lag:Math.abs(lag)<3?0:lag});
    }
    if(anchors.length<Math.max(4,x.length/100)||anchors[0].t>160||x.length-anchors.at(-1).t>160||
      anchors.filter(p=>Math.abs(p.lag)>=6).length<3)return null;
    // Keep both endpoints and preserve the last reliable offset into the
    // final syllable when there is enough quiet tail to return to zero.
    const tail=anchors.at(-1),last=duration*100;
    const hold=Math.min(x.findLastIndex(v=>v>2),last-1.5*Math.abs(tail.lag));
    if(hold>tail.t&&hold<last)anchors.push({t:hold,lag:tail.lag});
    anchors.unshift({t:0,lag:0});anchors.push({t:last,lag:0});
    const map=seconds=>{
      const t=seconds*100;
      if(t<=0||t>=last)return seconds;
      const i=anchors.findIndex(p=>p.t>=t),a=anchors[i-1],b=anchors[i];
      return seconds+(a.lag+(b.lag-a.lag)*(t-a.t)/(b.t-a.t))/100;
    };
    const aligned=x.map((_,i)=>y[Math.round(map(i/100)*100)]||0);
    const after=correlation(x,aligned,0,x.length);
    if(after<.78||after-before<.12)return null;
    // Do not trade a good sentence for a better overall score.
    for(let a=0;a+120<=x.length;a+=60){
      if(correlation(x,y,a,a+120)-correlation(x,aligned,a,a+120)>.12)return null;
    }
    return {map,before,after};
  }
  return {pairedVoice,estimate};
})();

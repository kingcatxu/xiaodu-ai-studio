// Local director mix. Inputs are already edited on one continuous sample clock.
// A replacement is opt-in per shot, with a specified onset, never inferred.
const min=Math.min,max=Math.max,clamp=(x,low,high)=>min(high,max(low,x));
const SR=48000,STEP=480;
const stamp=t=>Math.round(t*SR);
const rounded=t=>Math.round(t*1000)/1000;
const db=a=>Math.round(200*Math.log10(max(.0000001,a)))/10;
const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const norm=s=>String(s||'').replace(/[\r\n\t　]+/gu,' ').replace(/\s{2,}/g,' ').trim();
const displayLength=s=>Array.from(s).reduce((n,c)=>n+(/[\u0000-\u007f]/u.test(c)?.55:1),0);
const segmenter=new Intl.Segmenter('zh-CN',{granularity:'word'});
const indivisible=/(?:人民币|￥|¥)?\d+(?:[,，]\d{3})*(?:\.\d+)?(?:[%％]|万元|亿元|元|块钱|块|笔|单|张|个|年|月|日|号|天|倍|万|人|斤|份|家|点|分|秒|小时|个月|分钟|公斤|折|毫升)?|百分之[零〇一二两三四五六七八九十百千万亿点]+|[负零〇一二两三四五六七八九十百千万亿点]+(?:万块钱|万块|万元|元钱|块钱|亿元|元|块|笔|单|张|天|倍|斤|份|折|个月|小时|分钟|公斤)?|企业所得税|个人所得税|增值税|小规模纳税人|对公账户|个人账户|私人账户|小都|陈姐|顾老师|收款码|收款人|支付宝|微信支付|电子发票|核销单|税务局|营业额|营业执照|现金流|对账单|收银台|收银员|[A-Za-z]+[a-zA-Z0-9]*/gu;
function words(text){
  const items=[];
  const add=s=>{for(const w of segmenter.segment(s))if(w.segment.trim())items.push(w.segment.trim());};
  let offset=0;
  for(const m of text.matchAll(indivisible)){
    add(text.slice(offset,m.index));items.push(m[0]);offset=m.index+m[0].length;
  }
  add(text.slice(offset));
  const out=[];
  for(const t of items){
    if(out.length&&/^[。，、：？！；…！？,.!?:;）】》」’”]+$/u.test(t))out[out.length-1]+=t;
    else if(out.length&&/^[（【《「‘“]+$/u.test(out.at(-1)))out[out.length-1]+=t;
    else out.push(t);
  }
  return out;
}
const close=/[，。？！；：、…!?;:](?:[）】》」’”]*)$/u;
export function phrases(text,groups){
  if(groups!==undefined){
    if(!Array.isArray(groups)||!groups.length||groups.some(s=>typeof s!=='string'||!s.trim())||groups.join('')!==text){
      throw Error('Manual caption groups must exactly reproduce the line, including punctuation.');
    }
    return groups.map(s=>{
      const part=captionPart(s);
      if(!part.body||displayLength(part.body)>13.3)throw Error('Use 1–13 full-width characters per caption.');
      return part;
    });
  }
  const tokens=words(text);
  const n=tokens.length,dp=Array(n+1).fill(Infinity),next=[];
  dp[n]=0;
  for(let i=n-1;i>=0;i--){
    let s='';
    for(let j=i;j<n;j++){
      s+=tokens[j];const width=displayLength(s.replace(/[，。；、]+$/u,''));
      if(width>13.3&&j>i)break;
      const breakHere=close.test(s),last=j===n-1;
      let cost=3+.11*(width-9.5)**2+max(0,4-width)*1.7;
      if(!last&&!breakHere)cost+=6;
      if(j>i&&/[。！？…].+/u.test(s))cost+=4;
      if(!last&&/^(了|着|的|地|得|吗|呢|啊|呀|吧|么|啦|嘛|过|里|上|下|个|块|元)[，。！？…、；：]?$/u.test(tokens[j+1]))cost+=9;
      if(!last&&!breakHere&&/^(把|在|向|我|你|从|就|还|只|可|才|一|第|每|给|让|再|是|有|那|这|不|和|都|要|可别)$/u.test(tokens[j]))cost+=9;
      if(!last&&/^(可|但是|可是|所以|结果|那就|你看|明明|现在|怎么|如果|因为)$/u.test(tokens[j+1]))cost-=2.4;
      cost+=dp[j+1];
      if(cost<dp[i]){dp[i]=cost;next[i]=j+1;}
      if(width>13.3)break;
    }
  }
  const out=[];
  for(let i=0;i<n;i=next[i]){
    const s=tokens.slice(i,next[i]).join('');
    const part=captionPart(s);
    if(part.body)out.push(part);
  }
  return out;
}
function captionPart(s){
  const body=s.replace(/[，。；、]+$/u,'').trim();
  const w=Array.from(s).reduce((n,c)=>n+(/[，、:：;；]/u.test(c)?1.25:/[。！？?!]/u.test(c)?1.7:/[\p{L}\p{N}]/u.test(c)?1:.24),0);
  return {body,weight:max(1,w),punctuation:close.test(s)};
}

// Analyse 10ms windows after gently rolling off sub-bass and high frequencies.
// Speech boundaries are estimates. Small isolated noises cannot move the outer
// boundaries on their own. Use a bounded local minimum to align phrase breaks.
function envelope(l,r,start,end){
  const a=[],levels=[];
  let low=0,top=0;
  for(let n=start;n<end;n+=STEP){
    const z=min(end,n+STEP);
    let energy=0,power=0;
    for(let i=n;i<z;i++){
      const m=(l[i]+r[i])*.5;low+=.017*(m-low);top+=.51*(m-top);
      energy+=(top-low)**2;power+=(l[i]*l[i]+r[i]*r[i])*.5;
    }
    a.push(Math.sqrt(energy/(z-n)));levels.push(Math.sqrt(power/(z-n)));
  }
  const v=a.map((x,i)=>(x*3+(a[i-1]??x)*2+(a[i+1]??x)*2+(a[i-2]??x)+(a[i+2]??x))/9);
  const sorted=v.slice().sort((a,b)=>a-b);
  const q=p=>sorted[Math.floor((sorted.length-1)*p)];
  const peak=q(.94),floor=q(.08),gate=clamp(floor*2.55,peak*.066,peak*.26);
  if(peak<.0004)throw Error('The selected shot has no audible speech. Check the original source.');
  let first=-1,last=-1,sq=0,count=0;
  for(let b=0;b<v.length;b++){
    if(v[b]<gate)continue;
    let active=0;
    for(let j=max(0,b-5);j<=min(v.length-1,b+5);j++)active+=v[j]>=gate?1:0;
    if(active<min(6,v.length))continue;
    if(first<0)first=b;last=b;sq+=levels[b]**2;count++;
  }
  if(count<3)throw Error('Only transient sounds were detected in a dialogue segment.');
  const duration=(end-start)/SR;
  return {v,peak,gate,duration,start:max(0,first*.01-.035),stop:min(duration,(last+1)*.01+.072),rms:Math.sqrt(sq/count),active:count*.01};
}
function align(text,profile,bounds,groups){
  const segments=phrases(text,groups);
  if(!segments.length)throw Error('Caption text is empty');
  const t0=bounds?.[0]??max(0,profile.start-.04),t1=bounds?.[1]??min(profile.duration,profile.stop+.075);
  if(!(Number.isFinite(t0)&&Number.isFinite(t1)&&t0>=0&&t1>t0&&t1<=profile.duration+.002))throw Error('Manual caption times must fall inside their shot.');
  const total=segments.reduce((n,x)=>n+x.weight,0);
  const {v,gate,peak}=profile;
  const minTime=min(.71,(t1-t0)/segments.length*.7);
  const begin=Math.floor(t0*100),end=min(v.length,Math.ceil(t1*100));
  let elapsed=0;
  const clock=[];
  for(let i=begin;i<end;i++){
    elapsed+=.26+.74*clamp((v[i]-gate*.5)/(peak*.22),0,1);
    clock.push(elapsed);
  }
  const cues=[];let at=t0,units=0;
  for(let j=0;j<segments.length;j++){
    const segment=segments[j];units+=segment.weight;
    let next=t1;
    if(j+1<segments.length){
      let target=clock.findIndex(x=>x>=elapsed*units/total);
      const lo=at+minTime,hi=t1-(segments.length-1-j)*minTime;
      const expect=clamp((begin+target)*.01,lo,hi);
      const window=min(segment.punctuation?.65:.45,(t1-t0)/segments.length*.33);
      let best=Infinity;
      next=expect;
      for(let n=Math.ceil(max(lo,expect-window)*100);n<=Math.floor(min(hi,expect+window)*100);n++){
        let energy=0;
        for(let x=n-4;x<=n+4;x++)energy+=min(1,v[x]??1);
        const distance=Math.abs(n*.01-expect)/window;
        const cost=distance**2*.88+Math.log1p(energy/max(.00001,gate*9))*.77;
        if(cost<best){best=cost;next=n*.01;}
      }
    }
    cues.push({start:at,end:next,text:segment.body});
    at=next;
  }
  return cues;
}
function srtTime(seconds){
  const t=Math.round(seconds*1000),two=n=>String(n).padStart(2,'0');
  return two(Math.floor(t/3600000))+':'+two(Math.floor(t/60000)%60)+':'+two(Math.floor(t/1000)%60)+','+String(t%1000).padStart(3,'0');
}
function srt(cues){
  return cues.map((c,i)=>[String(i+1),srtTime(c.start)+' --> '+srtTime(c.end),c.text,''].join('\r\n')).join('\r\n');
}
export function patchDialogue(dest,ref,begin,end,range){
  const {from,to,at}=range;
  if(![from,to,at].every(t=>Number.isFinite(t)&&t>=0))throw Error('Invalid reference time.');
  const first=stamp(from),count=stamp(to)-first,offset=begin+stamp(at);
  if(count<stamp(.04)||first+count>ref.length||offset+count>end||end>dest.length)throw Error('Reference phrase falls outside audio bounds.');
  const fade=stamp(.016);
  for(let i=0;i<count;i++){
    const gain=ease(min(i,count-1-i)/fade);
    dest[offset+i]+=gain*(ref[first+i]-dest[offset+i]);
  }
}
async function substitute(buffer,index,begin,end,onset,decoder){
  const res=await fetch('/media/ref'+String(index).padStart(2,'0')+'.mp3');
  if(!res.ok)throw Error('No reference for shot '+index);
  const src=await decoder.decodeAudioData(await res.arrayBuffer());
  if(src.sampleRate!==SR)throw Error('Reference did not decode to 48 kHz');
  const a=src.getChannelData(0),b=src.getChannelData(min(1,src.numberOfChannels-1));
  if(typeof onset==='object'){
    patchDialogue(buffer.getChannelData(0),a,begin,end,onset);
    patchDialogue(buffer.getChannelData(1),b,begin,end,onset);
    return;
  }
  const ref=envelope(a,b,0,src.length);
  // A specified onset means the audible start, excluding leading dead air.
  const first=stamp(ref.start),length=end-begin,offset=stamp(onset)-first;
  if(offset+stamp(ref.stop)>length+stamp(.03))throw Error('Shot '+index+' reference speech would be cut. Start at or before '+((length-(stamp(ref.stop)-first))/SR).toFixed(3)+' s.');
  const L=buffer.getChannelData(0),R=buffer.getChannelData(1);
  L.fill(0,begin,end);R.fill(0,begin,end);
  for(let n=max(0,-offset);n<min(src.length,length-offset);n++){
    const i=begin+offset+n;
    const gain=ease(min(n,src.length-n)/160);
    L[i]=a[n]*gain;R[i]=b[n]*gain;
  }
}
function balance(l,r,begin,end,profile){
  const gain=clamp(.114/max(1e-6,profile.rms),.25,4.2);
  const soft=v=>Math.abs(v)<=.72?v:Math.sign(v)*(.72+.148*Math.tanh((Math.abs(v)-.72)/.148));
  for(let i=begin;i<end;i++){
    const g=gain*ease(min(i-begin,end-i-1)/290);
    l[i]=soft(l[i]*g);r[i]=soft(r[i]*g);
  }
  return gain;
}

const font='"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
function paint(ctx,time,width,height,cues){
  const unit=min(width,height);
  ctx.save();
  ctx.lineJoin='round';ctx.textBaseline='middle';
  ctx.textAlign='right';ctx.font='500 '+Math.round(unit*.029)+'px '+font;
  ctx.fillStyle='rgba(255,255,255,.83)';ctx.shadowColor='rgba(12,15,20,.8)';ctx.shadowOffsetY=unit*.002;ctx.shadowBlur=unit*.009;
  ctx.strokeStyle='rgba(0,0,0,.32)';ctx.lineWidth=unit*.0025;
  const tag='AI生成·剧情演绎',tx=width*.945,ty=max(height*.042,unit*.045)+unit*.04;
  ctx.strokeText(tag,tx,ty);ctx.fillText(tag,tx,ty);
  const c=cues.find(c=>time>=c.start&&time<c.end);
  if(c){
    const x=width*.48,y=height*(height>width?.738:.828),maxWidth=width*.805;
    ctx.textAlign='center';
    let size=Math.round(unit*.060);
    ctx.font='700 '+size+'px '+font;
    const measured=ctx.measureText(c.text).width;
    if(measured>maxWidth){size=Math.floor(size*maxWidth/measured);ctx.font='700 '+size+'px '+font;}
    ctx.shadowColor='rgba(5,8,12,.70)';ctx.shadowOffsetY=size*.06;ctx.shadowBlur=size*.145;
    ctx.strokeStyle='rgba(11,13,19,.91)';ctx.lineWidth=size*.13;
    ctx.strokeText(c.text,x,y);ctx.shadowColor='transparent';
    ctx.fillStyle='#fffdf7';ctx.fillText(c.text,x,y);
  }
  ctx.restore();
}

export function prepareDirector(input,post){
  const {project,mixLines:lines,publicity:options}=input;
  const clips=project.clips.filter(c=>c.enabled!==false&&c.track==='video').sort((a,b)=>a.start-b.start);
  if(clips.length!==lines.length)throw Error('Each video shot must correspond to one line');
  if(typeof window.mixScore!=='function')throw Error('Score module not loaded');
  const cues=[],shots=[],performance=[];
  project.settings={...project.settings,auto_caption:false,show_title:false};
  const original=window.StudioEffects.createPresentation;
  window.StudioEffects.createPresentation=async(...args)=>{
    const stage=await original(...args);
    return {...stage,draw(ctx,t,w,h,opts){
      stage.draw(ctx,t,w,h,{...opts,caption:null,showTitle:false});
      paint(ctx,t,w,h,cues);
    }};
  };
  return {async mix(buffer){
    if(buffer.sampleRate!==SR||buffer.numberOfChannels!==2)throw Error('Unexpected export audio format');
    const l=buffer.getChannelData(0),r=buffer.getChannelData(1),decoder=new OfflineAudioContext(2,1,SR);
    for(let j=0;j<clips.length;j++){
      const clip=clips[j],number=j+1,begin=stamp(clip.start),end=min(buffer.length,stamp(clip.start+clip.duration));
      const onset=options.replaceAudio?.[number],line=lines[j];
      if(onset!==undefined)await substitute(buffer,number,begin,end,onset,decoder);
      let profile,bounds,local;
      try{
        profile=envelope(l,r,begin,end);bounds=options.timing?.[number];
        local=align(norm(line.text),profile,bounds,options.captionGroups?.[number]);
      }catch(e){throw Error('Shot '+number+' • '+e.message);}
      const gain=balance(l,r,begin,end,profile);
      performance.push({...line,index:j,time:clip.start,duration:clip.duration});
      for(const c of local)cues.push({shot:number,start:rounded(clip.start+c.start),end:rounded(clip.start+c.end),text:c.text});
      shots.push({shot:number,audio:onset!==undefined?'reference':'original',onset,start:rounded(profile.start),stop:rounded(profile.stop),active:rounded(profile.active),rms_dBFS:db(profile.rms),gain_dB:db(gain),captions:local.length,timing:bounds||'energy'});
    }
    for(let i=0;i<cues.length-1;i++)cues[i].end=min(cues[i].end,cues[i+1].start);
    if(cues.some(c=>!c.text||c.end<=c.start))throw Error('Invalid caption boundaries');
    window.mixScore(buffer,performance);
    let peak=0;
    for(let i=0;i<buffer.length;i++)peak=max(peak,Math.abs(l[i]),Math.abs(r[i]));
    if(!Number.isFinite(peak)||peak>.98)throw Error('Mixed audio failed peak check');
    await post('mix.json',JSON.stringify({peak,shots,cues},null,2));
    await post('subtitles.srt',srt(cues));
    await post('status',shots.length+' mixed shots, '+cues.length+' captions, peak '+db(peak)+' dBFS');
  }};
}

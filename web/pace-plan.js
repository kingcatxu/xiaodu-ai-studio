'use strict';
// All edit positions use the original film's clock, including after a previous speed change.
window.PacePlan=(()=>{
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const ms=t=>Math.round(t*1000)/1000;
  const presets=[
    ['normal','原速','保留现场的停顿和语气'],
    ['talk','利落口播','加快衔接，数字稍微放慢'],
    ['punch','追问反转','铺垫紧凑，重点留一点时间'],
    ['montage','快切踩点','快慢交替，适合动作镜头'],
    ['focus','高光慢放','中间减速，再回到快节奏']
  ];
  // Scale the curve and saturate its extrema gradually. Solve on the same
  // easing model as the encoder, never by assuming a mean playback rate.
  function fit(map,seconds){
    const min=Math.max(.2,map.duration/2.5),max=Math.min(150,map.duration*2);
    if(!Number.isFinite(seconds)||seconds<min-1e-8||seconds>max+1e-8)
      throw Error('这条片可调到 '+(Math.ceil(min*100)/100)+' 至 '+(Math.floor(max*100)/100)+' 秒。');
    let lo=.2,hi=5,points;
    for(let i=0;i<48;i++){
      const factor=(lo+hi)/2;
      points=map.points.map(p=>({t:p.t,rate:clamp(p.rate*factor,.5,2.5)}));
      const diff=window.PaceMap.create(map.duration,points).length-seconds;
      if(Math.abs(diff)<1e-10)break;
      if(diff>0)lo=factor;else hi=factor;
    }
    return points;
  }
  function key(map,t,rate){
    const points=map.points.map(p=>({...p}));
    const at=clamp(ms(t),0,map.duration);
    let i=points.findIndex(p=>p.t>=at);
    if(i>0&&at-points[i-1].t<points[i].t-at)i--;
    if(Math.abs(points[i].t-at)<.04){
      if(rate!=null)points[i].rate=rate;
    }else{
      if(points.length>=256)throw Error('最多 256 个变速点，先移除一个。');
      if(points[i].t<at)i++;
      points.splice(i,0,{t:at,rate:rate??map.speedAt(at)});
    }
    return {points,index:i};
  }
  function phrase(map,start,end,rate){
    if(end-start<.16-1e-9)throw Error('这句不足 0.16 秒，试试手动加点。');
    const nearEnd=map.duration-end<=.030001;
    const left=Math.max(0,ms(start-.16)),right=Math.min(map.duration,ms(end+.16));
    const points=map.points.filter(p=>p.t<left-.01||p.t>right+.01).map(p=>({...p}));
    if(start>.03)points.push({t:left,rate:map.speedAt(left)});
    points.push({t:start<=.03?0:start,rate},{t:nearEnd?map.duration:end,rate});
    if(!nearEnd)points.push({t:right,rate:map.speedAt(right)});
    points.sort((a,b)=>a.t-b.t);
    if(points[0].t<.011)points[0].t=0;
    if(points.at(-1).t>map.duration-.011)points.at(-1).t=map.duration;
    if(points.length>256)throw Error('超过 256 个变速点，先移除一些。');
    return points;
  }
  function pack(map,style){
    return JSON.stringify({format:'xiaodu-pace-1',duration:map.duration,points:map.points.map(({t,rate})=>[t,rate]),
      ...(style.marks?.length?{accents:window.AccentPlan.pack(style.marks,map.duration)}:{}),
      fx:style.fx,intensity:style.intensity,position:style.position,color:style.color});
  }
  function read(text,duration){
    const fail=()=>{throw Error('节奏方案不完整，请选用「存曲线」下载的文件。');};
    if(typeof text!=='string'||text.length>32768)fail();
    let obj;try{obj=JSON.parse(text);}catch{fail();}
    if(!obj||obj.format!=='xiaodu-pace-1'||!Array.isArray(obj.points)||obj.points.length>256||
      !window.PacePaint.effects.some(e=>e.id===obj.fx)||!Number.isFinite(obj.intensity)||obj.intensity<0||obj.intensity>100||
      !Number.isFinite(obj.position)||obj.position<15||obj.position>85||typeof obj.color!=='string'||!/^#[0-9a-f]{6}$/i.test(obj.color))fail();
    const points=obj.points.map(p=>{
      if(!Array.isArray(p)||p.length!==2)fail();
      return {t:p[0],rate:p[1]};
    });
    window.PaceMap.create(obj.duration,points);
    const scaled=points.map(({t,rate},i)=>({t:i===points.length-1?duration:t/obj.duration*duration,rate}));
    const {fx,intensity,color,position}=obj;
    if('accents' in obj&&obj.accents?.duration!==obj.duration)fail();
    const marks='accents' in obj?window.AccentPlan.read(obj.accents,duration):[];
    return {points:window.PaceMap.create(duration,scaled).points,fx,intensity,color,position,marks};
  }
  function srt(map,cues){
    return window.CaptionLab.encode(window.PaceMap.retime(map,cues).map(r=>({...r,start:Math.round(r.start*1000),end:Math.round(r.end*1000)})));
  }
  return {fit,key,phrase,presets,pack,read,srt};
})();

import {makeZip,douyinDraft} from './douyin-data.js';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={guide:'办事指南',answer:'常见解惑',tutorial:'跟做教学'};
const startLabels={guide:'先判断适用范围',answer:'先看你要办哪件事',tutorial:'开始前'};
const pad=n=>String(n).padStart(2,'0');
function officialLink(url){
  try{
    const v=new URL(url);
    if(v.protocol==='https:'&&!v.username&&!v.password&&!v.port&&/(?:^|\.)(?:gov\.cn|psbc\.com)$/.test(v.hostname))return v.href;
  }catch{}
  return '';
}
export function reader(script,knowledge=[]){
  const g=script?.practical,ids=script?.source_ids||[];
  if(!g||!Object.hasOwn(labels,g.mode)||!Array.isArray(g.steps)||g.steps.length<3||g.steps.length>5||
    g.steps.map(x=>script.casting?.actor_ids?.[0]+'：'+x?.say).join('\n')!==script.body)throw Error('口播已修改，请同步改写实用图文。');
  const links=new Map();
  for(const r of [...(Array.isArray(g.refs)?g.refs:[]),...knowledge.filter(k=>ids.includes(k.id)&&k.status==='verified')]){
    const url=officialLink(r?.url);
    if(url&&!links.has(url))links.set(url,{title:String(r.title||'官方参考'),version:String(r.version||r.region||''),url});
  }
  const refs=[...links.values()];
  const label=labels[g.mode],heading=startLabels[g.mode],title=script.title;
  const blocks=g.steps.map((row,i)=>({title:row.label,number:pad(i+1),text:row.detail,prompt:row.say,check:row.check}));
  const intro='<header><b>小都说财税　/　'+label+'</b><h1>'+escape(title)+'</h1><p>'+escape(g.audience)+'</p></header>';
  const items=blocks.map(b=>'<section><h2><span>'+b.number+'</span>'+escape(b.title)+'</h2><p>'+escape(b.text)+'</p><label><input type="checkbox"> <strong>核对</strong> '+escape(b.check)+'</label></section>').join('');
  const sources=refs.map(s=>'<p><a rel="noopener noreferrer" target="_blank" href="'+escape(s.url)+'">'+escape(s.title)+'</a> '+escape(s.version)+'</p>').join('');
  const caution=g.policy?'涉及政策的内容需结合主体、地区和有效日期核对原文。':'';
  const html='<article class="field-guide">'+intro+'<section class="kit"><h2>'+heading+'</h2><p>'+escape(g.prepare)+'</p></section>'+items+
    '<section class="trouble"><h2>卡住了怎么办？</h2><p>'+escape(g.trouble)+'</p><h2>最后一步</h2><p>'+escape(g.finish)+'</p></section>'+
    (sources||caution?'<footer><h2>核对依据</h2>'+sources+(caution?'<p>'+caution+'</p>':'')+'</footer>':'')+'</article>';
  const text=[title,g.audience,'准备工作\n'+g.prepare,...blocks.map(b=>b.number+'  '+b.title+'\n'+b.text+'\n□ '+b.check),
    '卡住了怎么办？\n'+g.trouble,'最后一步\n'+g.finish,...refs.map(s=>s.title+' '+s.version+'\n'+s.url),caution].filter(Boolean).join('\n\n');
  const slides=[{heading:label,title,text:g.audience,check:g.prepare,hint:'先准备'},
    ...blocks.map(b=>({heading:label+'   /   '+b.number,title:b.title,text:b.text,hint:'核对结果',check:b.check})),
    {heading:label+'   /   收尾',title:'卡住了怎么办？',text:g.trouble,hint:'最后一步',check:g.finish}];
  const {description,topics}=douyinDraft({script,settings:{content_type:'practical_guide',content_region:script.content_region}});
  const copy=[title,description,topics.join(' '),'','口播稿',...blocks.map(b=>b.prompt)].join('\n');
  return {label,title,html,text,slides,refs,caution,copy};
}
const sheet=`
*{box-sizing:border-box}body{margin:0;background:#edf2f1;color:#142e32;font:17px/1.85 system-ui,"Microsoft YaHei",sans-serif}article{max-width:730px;background:white;margin:auto;overflow-wrap:anywhere}header{background:#0c3b42;color:#fff;padding:34px 7% 22px}header b{letter-spacing:2px;color:#a6ecdc;font-size:14px}h1{font-size:clamp(25px,5vw,33px);line-height:1.4;margin:18px 0 8px}section,footer{padding:22px 7%;border-bottom:1px solid #d0dfdb;break-inside:avoid}h2{margin:0 0 8px;font-size:20px;line-height:1.55}p+h2{margin-top:22px}h2 span{color:#057267;font-variant-numeric:tabular-nums;margin-right:14px}p{margin:.45em 0}label{display:block;background:#edf9f4;padding:10px 15px;color:#14594d;border-radius:6px;margin-top:12px;cursor:pointer}label:has(:checked){background:#d8f3e2}input{width:18px;height:18px;accent-color:#00645e;vertical-align:middle}.kit{background:#e2f0ed}.trouble{background:#fff6e3}footer{font-size:15px;color:#476068}a{color:#00615b;text-underline-offset:3px}@media print{body{font-size:12pt;background:white}header,header b{background:white;color:black}a:after{content:" (" attr(href) ")"}section{padding-block:14px}}`;
export function documentHTML(view){
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>'+escape(view.title)+'</title><style>'+sheet+'</style></head><body>'+view.html+'</body></html>';
}

// Render the exact same strings as the accessible reading copy. No generated UI or screenshots.
function wrapped(ctx,text,width){
  const result=[];let current='';
  for(const ch of String(text)){
    if(current&&ctx.measureText(current+ch).width>width){
      // Keep closing punctuation off the left edge and short figures on one line.
      const carry=current.match(/[（“《【]$|[0-9A-Za-z.]+$/u)?.[0]||(/[，。！？；、：）”》】％%]/u.test(ch)?Array.from(current).at(-1):'');
      const split=carry&&carry.length<current.length&&ctx.measureText(carry+ch).width<=width?carry.length:0;
      result.push(current.slice(0,current.length-split));current=current.slice(current.length-split);
    }
    current+=ch;
  }
  if(current)result.push(current);
  return result;
}
export function paintCard(canvas,view,index){
  canvas.width=1080;canvas.height=1440;
  const c=canvas.getContext('2d'),card=view.slides[index],dark=index===0;
  const font=(size,bold=false)=>{c.font=(bold?'bold ':'')+size+'px "Microsoft YaHei","PingFang SC",sans-serif';};
  const box=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const write=(lines,x,y,size,color,bold=false)=>{
    font(size,bold);c.fillStyle=color;
    for(const row of lines){c.fillText(row,x,y,914);y+=Math.ceil(size*1.53);}
    return y;
  };
  const ink=dark?'#f9f7ed':'#11363c',teal=dark?'#a4ead6':'#00665c';
  box(0,0,1080,1440,dark?'#0c373d':'#fbfaf6');
  box(74,74,12,40,dark?'#f5be73':'#0a8171');
  write(['小都说财税    /    '+card.heading],106,108,34,teal,true);
  c.textAlign='right';write([pad(index+1)+' / '+pad(view.slides.length)],1000,108,33,teal);c.textAlign='left';
  box(74,164,930,3,dark?'#426663':'#c6dcd4');
  let size=dark?51:47,heading,body,check,titleSize,height;
  for(;size>=26;size--){
    titleSize=Math.round(size*(dark?1.62:1.38));
    font(titleSize,true);heading=wrapped(c,card.title,914);
    font(size);body=wrapped(c,card.text,914);
    font(size-3);check=wrapped(c,card.check,850);
    height=heading.length*Math.ceil(titleSize*1.53)+body.length*Math.ceil(size*1.53)+check.length*Math.ceil((size-3)*1.53);
    if(height<=875)break;
  }
  if(size<26)throw Error('图文过长，请用下载的网页阅读完整内容。');
  let y=write(heading,78,249,titleSize,ink,true);
  y=write(body,78,y+32,size,ink)+26;
  box(74,y,930,120+check.length*Math.ceil((size-3)*1.53),dark?'#174b50':'#e0f1eb');
  write([card.hint],110,y+59,33,teal,true);
  write(check,110,y+126,size-3,ink);
  const foot=view.caution||view.refs[0]?.version||'小都说财税  /  '+view.label;
  write([foot],74,1368,29,teal);
  c.textAlign='right';write(['子都财税'],1000,1368,29,teal,true);c.textAlign='left';
  for(let n=0;n<view.slides.length;n++)box(74+n*930/view.slides.length,1292,930/view.slides.length-8,7,n<=index?teal:dark?'#316363':'#c1dad1');
}
export async function picturePackage(view){
  const canvas=document.createElement('canvas');
  const parts=[['完整图文.html',documentHTML(view)],['图文文案.txt',view.text],['发布文案与口播.txt',view.copy]];
  for(let i=0;i<view.slides.length;i++){
    paintCard(canvas,view,i);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob)throw Error('未能绘制图文，请先下载网页版。');
    parts.push([pad(i+1)+'.png',new Uint8Array(await blob.arrayBuffer())]);
  }
  return makeZip(parts,{asBlob:true});
}

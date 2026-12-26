// Brand presets stay scoped to this account and device. Only the selected
// theme key belongs to a saved post. Reference pixels never leave this dialog.
window.BrandColors=(()=>{
  'use strict';
  const moods={mist:'浅色',night:'夜色',pop:'浓彩'};
  const defaults=[
    ['鸢尾','#6452DF','mist'],['深海','#2E74F3','night'],['柑橘','#FF9936','pop'],
    ['青竹','#138473','mist'],['玫瑰','#CE5076','pop'],['砂岩','#9E7144','night']
  ];
  const channel=n=>Math.max(0,Math.min(255,Math.round(n)));
  const hex=v=>'#'+v.map(n=>channel(n).toString(16).padStart(2,'0')).join('').toUpperCase();
  const valid=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v);
  const rgb=v=>[1,3,5].map(i=>parseInt(v.slice(i,i+2),16));
  const mix=(a,b,k)=>{const end=rgb(b);return hex(rgb(a).map((x,i)=>x*(1-k)+k*end[i]));};
  const luma=v=>rgb(v).reduce((s,c,i)=>{
    const x=c/255;return s+[.2126,.7152,.0722][i]*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  },0);
  const contrast=(a,b)=>{const x=luma(a),y=luma(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
  function parse(key){
    const m=typeof key==='string'&&/^brand:([A-Fa-f0-9]{6}):(mist|night|pop)$/.exec(key);
    return m?{color:'#'+m[1].toUpperCase(),mood:m[2]}:null;
  }
  const theme=(color,mood)=>valid(color)&&Object.hasOwn(moods,mood)?'brand:'+color.slice(1).toUpperCase()+':'+mood:null;
  function tones(key){
    const data=parse(key);if(!data)return null;
    const {mood,color}=data;
    // All gradients move monotonically towards either black or white.
    // Check both extremes rather than assuming light text works on a logo.
    const dark=mood==='night'||mood==='pop'&&luma(color)<.18;
    const base=mood==='mist'?mix(color,'#FFFFFF',.82):mood==='night'?mix(color,'#081123',.71):color;
    const top=mood==='mist'?mix(base,'#FFFFFF',.76):mood==='night'?mix(base,'#000000',.54):mix(base,dark?'#000000':'#FFFFFF',.21);
    const pole=dark?'#FFFFFF':'#000000';
    const legible=(ink,ratio)=>{
      for(let n=0;n<=20;n++){
        const v=mix(ink,pole,n/20);
        if(Math.min(contrast(v,base),contrast(v,top))>=ratio)return v;
      }
      return pole;
    };
    const title=legible(mix(color,pole,dark?.9:.8),7);
    const body=legible(mix(title,base,.13),5);
    const accent=legible(color,4.5);
    return {base,top,title,body,accent,color,dark};
  }
  // Quantize RGB into 32-level bins per channel and rank by area, weighted
  // toward saturated colors. Do not let a white/transparent margin win.
  function extract(bytes){
    const bins=new Map();
    for(let i=0;i+3<bytes.length;i+=4){
      const [r,g,b,a]=[bytes[i],bytes[i+1],bytes[i+2],bytes[i+3]];
      if(a<96)continue;
      const id=(r>>3)*1024+(g>>3)*32+(b>>3),v=bins.get(id)||[0,0,0,0];
      v[0]+=r;v[1]+=g;v[2]+=b;v[3]++;bins.set(id,v);
    }
    const groups=[...bins.values()].map(([r,g,b,count])=>{
      const v=[r/count,g/count,b/count];
      const chroma=Math.max(...v)-Math.min(...v);
      return {v,weight:Math.sqrt(count)*(.18+chroma/100)};
    }).sort((a,b)=>b.weight-a.weight);
    const result=[];
    for(const {v} of groups){
      if(result.every(x=>Math.hypot(...v.map((c,i)=>c-x[i]))>53))result.push(v);
      if(result.length===6)break;
    }
    return result.map(hex);
  }
  function key(space,account){
    return typeof space==='string'&&space&&typeof account==='string'&&account?
      'studio:palette:v1:'+JSON.stringify([space,account]):'';
  }
  function recent(id){
    if(!id)return [];
    try{
      const list=JSON.parse(localStorage.getItem(id)||'[]');
      return Array.isArray(list)?[...new Set(list.filter(parse))].slice(0,6):[];
    }catch{return [];}
  }
  function open(ctx){
    if(!ctx.valid()||document.getElementById('brandColors'))return;
    const store=key(ctx.space,ctx.account||ctx.space),{icon,post,draw}=ctx;
    const current=parse(post.theme)||{color:defaults[0][1],mood:defaults[0][2]};
    let {color,mood}=current,at=ctx.at||0,seq=0,raf=0,sampling=false;
    const dialog=document.createElement('dialog');dialog.id='brandColors';dialog.setAttribute('aria-labelledby','bcTitle');
    const q=s=>dialog.querySelector(s),all=s=>[...dialog.querySelectorAll(s)];
    const live=()=>dialog.open&&ctx.valid();
    const selected=()=>theme(color,mood);
    const btn=(action,label,attrs='')=>'<button type="button" data-bc="'+action+'" '+attrs+'>'+label+'</button>';
    const swatch=(v,label,attrs='')=>btn('color','<i style="--sample:'+v+'"></i>'+label,'data-color="'+v+'" '+attrs);
    const chip=(value,label)=>{const t=tones(value);return btn('preset','<i style="--bg:'+t.base+';--fg:'+t.title+';--dot:'+t.accent+'">Aa</i><span>'+label+'</span>','data-value="'+value+'"');};
    const preset=defaults.map(([name,v,mode])=>chip(theme(v,mode),name)).join('');
    dialog.innerHTML='<header><h2 id="bcTitle" tabindex="-1"><i class="bc-icon"></i>品牌配色</h2>'+
      btn('cancel',icon('close'),'aria-label="关闭品牌配色"')+'</header>'+
      '<div id="bcStatus" role="status" hidden></div><main><section class="bc-canvas"><div class="bc-frame"><canvas id="bcPage" role="img" aria-label="配色效果"></canvas></div>'+
      '<div class="bc-pager">'+btn('prev','上一页')+'<span id="bcCounter"></span>'+btn('next','下一页')+'</div></section>'+
      '<section class="bc-controls"><div class="bc-row"><h3>从图片取色</h3>'+btn('pick',icon('image')+'选图片')+
      '<input type="file" id="bcFile" accept="image/png,image/jpeg,image/webp" hidden aria-label="选择参考图"></div>'+
      '<small id="bcHint">把标志或照片拖进来，图片只在本机读取。</small>'+
      '<div id="bcReference" hidden><canvas id="bcImage" aria-label="参考图，点击取色"></canvas><div id="bcSamples"></div></div>'+
      '<div class="bc-row"><h3>主色</h3><input type="color" id="bcColor" aria-label="打开主色选择器"><input id="bcHex" aria-label="主色色号" spellcheck="false" maxlength="7" placeholder="#6452DF">'+
      btn('pin','加入常用')+'</div><div id="bcMoods">'+Object.entries(moods).map(([k,v])=>btn('mood','<i>Aa</i>'+v,'data-id="'+k+'"')).join('')+'</div>'+
      '<div id="bcTones"></div><h3>试试这些搭配</h3><div class="bc-palette">'+preset+'</div>'+
      '<div id="bcPinned" hidden><h3>常用配色</h3><div class="bc-palette" id="bcSaved"></div></div>'+
      '<small>最多留 6 套常用色，仅此浏览器的当前空间可用。换设备时，可从已保存图文里再取用。</small></section></main>'+
      '<footer><small>'+(ctx.home?'预览为示例。选好后用于这次新建的图文。':'整组一起换色。保留原有照片，可撤销。')+'</small>'+
      btn('apply',ctx.home?'用于新图文':'整组应用','class="bc-primary"')+'</footer>';
    document.body.append(dialog);
    const report=(msg='',bad=false)=>{if(!live())return;const el=q('#bcStatus');el.textContent=msg;el.hidden=!msg;el.classList.toggle('bc-error',bad);};
    const updateStorage=()=>{
      const set=recent(store),saved=q('#bcSaved');
      q('#bcPinned').hidden=!set.length;
      saved.innerHTML=set.map(v=>chip(v,moods[parse(v).mood])).join('');
      const added=set.includes(selected());
      q('[data-bc=pin]').textContent=added?'移除常用':'加入常用';
      q('[data-bc=pin]').setAttribute('aria-pressed',String(added));
      for(const b of all('[data-bc=preset]'))b.setAttribute('aria-pressed',String(b.dataset.value===selected()));
    };
    const paint=()=>{
      const value=selected(),t=tones(value);
      q('#bcColor').value=color;q('#bcHex').value=color;
      q('#bcHex').setAttribute('aria-invalid','false');
      q('[data-bc=apply]').disabled=sampling;q('[data-bc=pin]').disabled=false;
      for(const b of all('[data-bc=mood]')){
        const sw=tones(theme(color,b.dataset.id));
        const preview=b.querySelector('i');
        preview.style.setProperty('--bg',sw.base);preview.style.setProperty('--fg',sw.title);
        b.setAttribute('aria-pressed',String(b.dataset.id===mood));
      }
      q('#bcTones').innerHTML=[['底色',t.base],['标题',t.title],['正文',t.body]].map(([name,v])=>'<span><i style="--sample:'+v+'"></i>'+name+' <b>'+v+'</b></span>').join('');
      for(const b of all('[data-bc=color]'))b.setAttribute('aria-pressed',String(b.dataset.color===color));
      q('#bcCounter').textContent=(at+1)+' / '+post.pages.length;
      q('[data-bc=prev]').disabled=at===0;q('[data-bc=next]').disabled=at===post.pages.length-1;
      updateStorage();
      if(raf)cancelAnimationFrame(raf);
      raf=requestAnimationFrame(()=>{raf=0;if(live())void draw(q('#bcPage'),{...post,theme:value},at);});
    };
    const applyValue=value=>{
      const parsed=parse(value);if(!parsed)return;
      color=parsed.color;mood=parsed.mood;report();paint();
    };
    function pin(){
      if(!store)return report('当前未识别空间，仍可把配色用在图文里。',true);
      const value=selected(),set=recent(store),added=set.includes(value);
      if(!added&&set.length>=6)return report('已经有 6 套常用色。选中一套，点「移除常用」后再加。',true);
      try{
        localStorage.setItem(store,JSON.stringify(added?set.filter(s=>s!==value):[value,...set]));
        report(added?'已从本机常用配色移除。':'已加入本机常用配色。');
      }catch{report('浏览器未能保存常用色，仍可应用到本篇图文。',true);}
      updateStorage();
    }
    async function read(file){
      const ticket=++seq;
      const active=()=>live()&&ticket===seq;
      sampling=true;q('[data-bc=apply]').disabled=true;
      let objectURL;
      try{
        if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('请选 JPG、PNG 或 WebP 图片。');
        if(file.size>12*1024*1024)throw Error('参考图过大，请选 12 MB 以内的图片。');
        report('正在本机取色…');
        objectURL=URL.createObjectURL(file);
        const image=new Image();image.src=objectURL;
        await image.decode();if(!active())return;
        const scale=Math.min(1,280/image.naturalWidth,180/image.naturalHeight);
        const temp=document.createElement('canvas');
        temp.width=Math.max(1,Math.round(scale*image.naturalWidth));temp.height=Math.max(1,Math.round(scale*image.naturalHeight));
        const c=temp.getContext('2d',{willReadFrequently:true});
        c.drawImage(image,0,0,temp.width,temp.height);
        const picks=extract(c.getImageData(0,0,temp.width,temp.height).data);
        if(!picks.length)throw Error('没有找到不透明的颜色，请换张图片。');
        const canvas=q('#bcImage');canvas.width=temp.width;canvas.height=temp.height;
        canvas.getContext('2d',{willReadFrequently:true}).drawImage(temp,0,0);
        q('#bcHint').textContent='已提取 '+picks.length+' 个颜色。可点击参考图取色，原图不会上传。';
        q('#bcReference').hidden=false;
        q('#bcSamples').innerHTML=picks.map(v=>swatch(v,'','aria-label="选择 '+v+'" title="'+v+'"')).join('');
        applyValue(theme(picks[0],mood));
      }catch(e){if(active())report(e.name==='EncodingError'?'读不到这张图，请换个文件。':e.message,true);}
      finally{
        if(objectURL)URL.revokeObjectURL(objectURL);
        if(active()){sampling=false;q('[data-bc=apply]').disabled=q('#bcHex').getAttribute('aria-invalid')==='true';}
      }
    }
    const close=()=>{
      ++seq;observer.disconnect();window.removeEventListener('storage',updateStorage);
      if(raf)cancelAnimationFrame(raf);
      dialog.close();dialog.remove();
    };
    const observer=new MutationObserver(()=>{if(!live())close();});
    observer.observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
    window.addEventListener('storage',updateStorage);
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.addEventListener('click',e=>{
      e.stopPropagation();if(!live())return close();
      const b=e.target.closest('button[data-bc]');
      if(!b||b.disabled)return;
      const {bc:a,id,value,color:picked}=b.dataset;
      if(a==='cancel')return close();
      if(a==='apply'){const current=selected();close();if(ctx.valid())ctx.apply(current);return;}
      if(a==='pick'){q('#bcFile').click();return;}
      if(a==='pin')return pin();
      if(a==='prev'||a==='next'){
        at+=a==='prev'?-1:1;report();paint();return;
      }
      if(a==='mood')return applyValue(theme(color,id));
      if(a==='color')return applyValue(theme(picked,mood));
      if(a==='preset'){
        const saved=b.closest('#bcSaved');
        applyValue(value);
        if(saved)q('#bcSaved [aria-pressed=true]')?.focus({preventScroll:true});
      }
    });
    q('#bcFile').addEventListener('change',e=>{
      const file=e.target.files?.[0];e.target.value='';if(file&&live())void read(file);
    });
    q('#bcImage').addEventListener('click',e=>{
      if(!live())return;
      const canvas=e.target,rect=canvas.getBoundingClientRect(),x=Math.floor((e.clientX-rect.left)*canvas.width/rect.width),y=Math.floor((e.clientY-rect.top)*canvas.height/rect.height);
      const [r,g,b,a]=canvas.getContext('2d').getImageData(x,y,1,1).data;
      if(a<96)return report('这里是透明的，请点图案里面。');
      applyValue(theme(hex([r,g,b]),mood));
    });
    q('#bcColor').addEventListener('input',e=>{if(live())applyValue(theme(e.target.value,mood));});
    q('#bcHex').addEventListener('input',e=>{
      if(!live())return;
      const v='#'+e.target.value.trim().replace(/^#/,'');
      if(valid(v))applyValue(theme(v,mood));
      else{
        e.target.setAttribute('aria-invalid','true');
        q('[data-bc=apply]').disabled=true;q('[data-bc=pin]').disabled=true;
        report('色号需要 6 位数字或 A 到 F 的字母。',true);
      }
    });
    dialog.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.isComposing)return;
      if(e.key==='Escape'){e.preventDefault();if(!e.repeat)close();}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s')e.preventDefault();
    });
    dialog.addEventListener('dragover',e=>{e.preventDefault();e.stopPropagation();});
    dialog.addEventListener('drop',e=>{
      e.preventDefault();e.stopPropagation();
      const file=e.dataTransfer?.files?.[0];
      if(file&&live())void read(file);
    });
    dialog.showModal();q('#bcTitle').focus({preventScroll:true});paint();
  }
  return {open,parse,theme,tones,contrast,extract,key,recent};
})();

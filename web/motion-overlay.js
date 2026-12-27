'use strict';
// The main film stays on its own clock. Each inset has its own in-point,
// speed and matte. The studio owns history, resources and the main canvas.
window.MotionOverlay=(()=>{
  const layouts={
    inset:['画中画',40,73,26],circle:['圆形窗',36,74,24],wide:['横屏窗',84,50,25],
    fill:['切到全屏',100,50,50],split:['右半屏',100,75,50],band:['下半屏',100,50,75]
  };
  const modes={normal:'正常',screen:'滤色 · 去黑',multiply:'正片叠底',overlay:'叠加',lighten:'变亮',difference:'差值'};
  const ease={none:'直接出现',fade:'淡入淡出',pop:'弹出',slide:'上滑',wipe:'擦入'};
  const keys={none:'保留背景',green:'去掉绿色',blue:'去掉蓝色'};
  const ms=t=>Math.round(t*1000)/1000;
  function settings(l){
    if(!Number.isFinite(l.offset)||l.offset<0||l.offset>=300||!Number.isFinite(l.rate)||
      l.rate<.5||l.rate>2||typeof l.loop!=='boolean')throw Error('叠加视频的起点或速度不对。');
    return {...window.MotionBlend.read(l),offset:l.offset,rate:l.rate,loop:l.loop};
  }
  function layout(name){
    const [,strength,x,y]=layouts[name];
    return {layout:name,x,y,strength};
  }
  function check(layers){
    if(layers.length>24)throw Error('超过 24 层了，请少选几句或先移除几层。');
    const movies=layers.filter(l=>l.id==='overlay');
    for(const a of movies){
      if(movies.filter(b=>b.start<=a.start&&b.end>a.start).length>4)
        throw Error('同一时间最多叠 4 条视频，请把它们错开。隐藏的图层也占位置。');
    }
  }
  // Keep short reaction shots apart. Score only timing and text signals,
  // never guess that footage depicts a particular person or event.
  function suggest(cues,duration,limit=4){
    const scored=cues.map((r,i)=>{
      const s=r.text;
      const score=(/[0-9万亿千百]/.test(s)?4:0)+(/[?？!！]/.test(s)?3:0)+
        (/但是|没想到|结果|所以|却|原来|关键|看这里|发现|居然|竟然|最后/.test(s)?3:0)+
        (r.end-r.start>=1&&r.end-r.start<=4?2:0)+(r.start>=1&&r.end<duration-.5?2:0);
      return {i,score,...r};
    }).filter(r=>r.end-r.start>=.2).sort((a,b)=>b.score-a.score||a.i-b.i);
    const picked=[],gap=Math.min(5,duration/9);
    for(const r of scored){
      if(picked.length>=limit)break;
      if(!picked.some(p=>r.start<p.end+gap&&r.end>p.start-gap))picked.push(r);
    }
    return picked.map(p=>p.i).sort((a,b)=>a-b);
  }
  function inserts(l,rows){
    if(!rows.length)throw Error('先勾选一句台词。');
    const spans=[];
    for(const r of rows){
      const prev=spans.at(-1);
      if(prev&&ms(r.start)<=prev.end)prev.end=Math.max(prev.end,ms(r.end));
      else spans.push({start:ms(r.start),end:ms(r.end)});
    }
    let position=l.offset;
    return spans.map(({start,end})=>{
      if(ms(end-start)<.2)throw Error('选中的台词不足 0.2 秒，请换一句。');
      const part={...l,start,end,offset:position,hidden:false};
      delete part.path;
      if(l.to)part.to={...l.to};
      // Re-use this take from its chosen start for the next cutaway if spent.
      position=ms(position+(end-start)*l.rate);
      if(position>=l.media.duration-.04)position=l.offset;
      return part;
    });
  }
  const pick=(name,title,values)=>'<label>'+title+'<select data-ov="'+name+'">'+Object.entries(values).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label>';
  const slider=(name,title)=>'<label class="mx-slider"><span>'+title+'</span><input type="range" min="0" max="100" data-ov="'+name+'"><output></output></label>';
  function controls(btn){
    return '<section id="ovControls" hidden><div class="ov-info"><b></b><span></span></div>'+
      '<nav class="ov-tabs" aria-label="叠加视频参数">'+[['剪片',0],['时间',3],['混合抠像',1],['位置',2]].map(([title,i])=>btn('ov-tab',title,'data-pane="'+i+'" aria-pressed="'+(!i)+'"')).join('')+'</nav>'+
      '<div class="mx-pair">'+btn('ov-lines','按台词穿插')+btn('ov-front','放到最前')+'</div>'+
      '<div class="mx-range ov-time"><label>素材起点 · 秒<input type="number" min="0" step=".01" inputmode="decimal" data-ov="offset"></label>'+
      pick('rate','播放速度',{'0.5':'0.5 倍','0.75':'0.75 倍','1.0':'原速','1.25':'1.25 倍','1.5':'1.5 倍','2.0':'2 倍'})+'</div>'+
      '<div class="mx-range">'+pick('ease','进出动效',ease)+pick('loop','素材播完',{no:'定住尾帧',yes:'从起点循环'})+'</div>'+
      '<div class="mx-range ov-mix">'+pick('blend','画面混合',modes)+pick('key','绿幕 / 蓝幕',keys)+'</div>'+
      slider('tolerance','去色')+slider('opacity','不透明')+slider('border','白边')+
      '<div class="mx-pair">'+btn('ov-use','再放一段')+btn('ov-swap','换这层视频')+'</div></section>';
  }
  function update(node,l){
    node.hidden=l?.id!=='overlay';
    if(node.hidden)return;
    const {file,duration}=l.media;
    const txt=node.querySelector('b');
    txt.textContent=file.name;txt.title=file.name;
    node.querySelector('span').textContent=layouts[l.layout][0]+' · '+duration.toFixed(2)+' 秒 · 仅画面';
    for(const el of node.querySelectorAll('[data-ov]')){
      const key=el.dataset.ov,v=l[key];
      if(key==='offset')el.max=Math.max(0,Math.ceil(duration*100)/100-.01);
      if(key==='rate'&&![...el.options].some(o=>+o.value===v)){
        const option=document.createElement('option');option.value=v;option.textContent=v+' 倍';el.add(option);
      }
      el.value=key==='loop'?(v?'yes':'no'):key==='rate'?Array.from(el.options).find(o=>+o.value===v).value:v;
      if(el.type==='range')el.nextElementSibling.textContent=v+'%';
      if(key==='tolerance')el.closest('label').hidden=l.key==='none';
    }
  }
  function grid(node,base,l,layoutName,icon,library,hasFilm){
    const row=document.createElement('div');row.className='ov-import';
    row.innerHTML='<button type="button" data-mx="ov-add">'+icon('plus')+(hasFilm?'叠本机视频':'先选主视频')+'</button>'+
      (library?'<button type="button" data-mx="ov-shelf">'+icon('folder')+(hasFilm?'站内视频':'站内选片')+'</button>':'');
    node.append(row);
    const over=l?.media?.poster;
    for(const [name,[label]] of Object.entries(layouts)){
      const el=document.createElement('button');el.type='button';el.dataset.mx='ov-layout';el.dataset.layout=name;
      el.setAttribute('aria-pressed',String(layoutName===name));
      const tile=document.createElement('span');tile.className='ov-thumb';
      const film=document.createElement('canvas');film.width=base.width;film.height=base.height;
      film.getContext('2d').drawImage(base,0,0);
      const insert=document.createElement('i');
      if(over){
        const p=document.createElement('canvas');p.width=over.width;p.height=over.height;
        window.MotionBlend.paint(p.getContext('2d'),over,{
          ...l,hidden:false,layout:'inset',strength:100,start:0,end:1,x:50,y:50,opacity:100,border:0,blend:'normal',ease:'none'
        },.5);
        insert.classList.add('ov-film');insert.append(p);
      }
      tile.append(film,insert);el.append(tile,document.createTextNode(label));node.append(el);
    }
  }
  return {layouts,settings,layout,check,suggest,inserts,controls,update,grid};
})();

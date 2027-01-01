// Two existing cuts, one clock. No media is uploaded or regenerated here.
window.FilmRoom=(()=>{
  'use strict';
  const clock=t=>[Math.floor(t/60),Math.floor(t%60)].map(v=>String(v).padStart(2,'0')).join(':');
  function cuts(outputs,assets=[]){
    const rows=[],urls=new Set();
    for(const out of outputs){
      const r=out.result||{},url=r.video_url;
      if(!url||urls.has(url)||out.status!=='completed')continue;
      const ref=out.kind==='reference';
      if(ref?(!/^asset_\w+$/.test(out.id)||url!=='/media/uploads/'+out.id+'.mp4'):
        !/^\/media\/outputs\/[\w-]+\/[\w.-]+\.(?:webm|mp4)$/i.test(url))continue;
      const a=ref?assets.find(v=>v.id===out.id):null;
      const label=(ref?r.name:out.kind==='render'?'工作台导出':'生成原片')||'成片';
      const name=label.replace(/\.(mp4|webm)$/i,'');
      rows.push({id:out.id,url,name,ref,rev:r.stale?null:r.output_revision,duration:Number(r.duration),marks:a?.reference_shots||[]});
      urls.add(url);
    }
    return rows;
  }
  function spans(project,pair,limit){
    const marks=new Set(pair.flatMap(c=>c.marks));
    const times=project.script?.replay?.spans;
    if(pair.some(c=>c.rev!==project.revision)||!Array.isArray(times)||times.length!==project.scenes?.length)return [];
    let last=0;
    const rows=[];
    for(const [i,span] of times.entries()){
      if(!Array.isArray(span))return [];
      const [start,end]=span;
      if(!Number.isFinite(start)||!Number.isFinite(end)||start<last||end<=start)return [];
      last=end;
      if(start<limit)rows.push({start,end:Math.min(limit,end),number:i+1,text:String(project.scenes[i].text||''),marked:marks.has(i+1)});
    }
    return rows;
  }
  function issues(pair,tools,duration){
    const items=[];
    for(const [side,cut] of pair.entries()){
      for(const note of tools?.notes(cut)||[]){
        if(note.done||!Number.isInteger(note.start)||note.start<0||note.start>=duration*1000)continue;
        const end=Number.isInteger(note.end)&&note.end>note.start?Math.min(note.end,Math.round(duration*1000)):null;
        items.push({side,start:note.start,end,text:note.text});
      }
    }
    return items.sort((a,b)=>a.start-b.start||a.side-b.side);
  }
  function open({project,films,selected,at=0,api,valid,icon,onReturn,tools}){
    if(!valid()||films.length<2||document.querySelector('#filmRoom'))return;
    const origin=document.activeElement,d=document.createElement('dialog');
    d.id='filmRoom';d.setAttribute('aria-labelledby','frTitle');
    const q=s=>d.querySelector(s),all=s=>Array.from(d.querySelectorAll(s)),btn=k=>q('[data-fr="'+k+'"]');
    const make=(tag,label,cls='')=>{const el=document.createElement(tag);el.textContent=label;el.className=cls;return el;};
    const action=(k,title,glyph='',more='')=>'<button type="button" data-fr="'+k+'" '+more+'>'+(glyph?icon(glyph):'')+title+'</button>';
    d.innerHTML='<header><div><small>成片对比</small><h2 id="frTitle"></h2></div><div class="fr-switch">'+
      action('side','并排','','aria-pressed="true"')+action('wipe','滑动','','aria-pressed="false"')+'</div>'+
      action('close','','close','aria-label="关闭对比"')+'</header>'+
      '<main><section class="fr-left"><div class="fr-cuts">'+['A','B'].map((l,i)=>
        '<div><strong>'+l+'</strong><select aria-label="'+l+' 版视频"></select><a download aria-label="下载 '+l+' 版" title="下载 '+l+' 版">'+icon('download')+'</a></div>').join('')+
      '</div><div class="fr-screen"><div class="fr-pair">'+
      '<video playsinline preload="auto" aria-label="A 版"></video><video muted playsinline preload="auto" aria-label="B 版"></video>'+
      '<div class="fr-mask"><i></i><input type="range" min="0" max="100" value="50" aria-label="拖动分界线，对比左右画面"></div></div>'+
      '<p class="fr-loading" role="status">正在载入两版视频…</p></div>'+
      '<div class="fr-ruler"><div class="fr-pins"></div><input type="range" min="0" value="0" step="0.01" aria-label="两版同步进度"></div>'+
      '<div class="fr-controls">'+action('play','','play','aria-label="播放两版"')+'<output>00:00 / 00:00</output>'+
      '<select aria-label="播放速度" class="fr-rate">'+[.5,.75,1,1.25,1.5,2].map(n=>'<option '+(n===1?'selected':'')+' value="'+n+'">'+n+'×</option>').join('')+'</select>'+
      action('audio','听 A 版','audio','title="切换两版声音"')+
      '</div><div class="fr-bridge"><span></span>'+action('notes','记问题','edit','aria-haspopup="dialog"')+
      action('trim','试剪','scissors','aria-haspopup="dialog"')+action('extract','提取片段','download','aria-haspopup="dialog"')+
      '</div></section><aside><div class="fr-tabs">'+action('all','台词','','aria-pressed="true"')+action('marked','表演镜头','','aria-pressed="false"')+
      action('issues','待改','','aria-pressed="false" title="查看这两版在本机的待改笔记"')+
      action('loop','循环本镜','','aria-pressed="false"')+'</div><div class="fr-list" role="group" aria-label="按台词定位"></div>'+
      '<div class="fr-note"><div>'+action('save','记住这里','pin')+action('back','回到记录','','hidden')+'</div><p role="status"></p></div></aside></main>';
    q('#frTitle').textContent=project.script?.title||project.name;
    const [a,b]=all('video'),players=[a,b],selectors=all('.fr-cuts select'),links=all('.fr-cuts a');
    const seek=q('.fr-ruler input'),screen=q('.fr-screen'),info=q('.fr-note p'),list=q('.fr-list'),loading=q('.fr-loading');
    const path='/projects/'+encodeURIComponent(project.id)+'/film-place';
    const first=films.find(c=>c.id===selected)||films[0];
    let pair=[first,films.find(c=>c!==first)],duration=0,rows=[],current=-1,focusOnly=false,loop=false,audio=0;
    let pos=at,playing=false,frame=0,serial=0,read=0,place=null,pending=false,ended=false;
    let showIssues=false,tasks=[],pinned=null;
    const live=()=>!ended&&d.open&&valid()&&!document.body.hasAttribute('data-space-changed');
    const pressed=(k,on)=>btn(k).setAttribute('aria-pressed',String(on));
    const syncable=()=>pair.every(c=>c.ref&&c.rev===project.revision&&c.duration>0);
    const hasPlace=()=>place&&pair.every(c=>[place.asset_id,place.other_id].includes(c.id))&&place.at_ms/1000<duration;
    const message=t=>{info.textContent=t;};
    const target=()=>pair[audio];
    function paintBridge(){
      const bar=q('.fr-bridge'),row=rows[current],letter=audio?'B':'A';
      const ok=duration>0&&target().rev===project.revision&&!!tools;
      bar.hidden=!tools;
      const label=!duration?'载入中':!ok?'历史版本':pinned?'待改位置':row?'第 '+row.number+' 镜':'当前位置';
      const tag=bar.querySelector('span');
      tag.textContent=letter+' 版 · '+label;
      btn('trim').lastChild.textContent=(pinned?pinned.end!=null:row)?'试剪掉':'试剪';
      for(const k of ['notes','trim','extract']){
        btn(k).disabled=!ok;
        btn(k).title=ok?target().name+' · '+label+' · '+btn(k).textContent:'只处理与当前稿一致的成片';
      }
    }
    function handoff(kind){
      if(!tools||!duration||!live())return;
      pause();
      const row=rows[current],cut=target();
      const range=pinned?(pinned.end!==null?{start:pinned.start,end:pinned.end}:null):
        row?{start:Math.round(row.start*1000),end:Math.round(row.end*1000)}:null;
      const ms=pinned?pinned.start:Math.floor(a.currentTime*1000);
      const token=serial;
      try{
        tools.open(kind,cut,ms,range,()=>{
          if(!live()||token!==serial)return;
          pinned=null;
          paintRows();
        });
      }catch(e){message(e.message||'暂时打不开，请重新选择成片。');}
    }
    function paintPlace(){
      btn('save').hidden=!syncable();btn('save').disabled=!duration||pending;
      btn('back').hidden=!hasPlace();
      if(hasPlace())btn('back').textContent='回到 '+clock(place.at_ms/1000);
    }
    function note(){
      message(Math.abs(a.duration-b.duration)>.12?'两版时长不同，只比较共同时间段。':syncable()?'记下进度后，同一账号换设备也能接着看。':'两版共用一条进度条，点声音按钮切换试听。');
    }
    async function loadPlace(){
      const token=++read;
      try{
        const res=await api(path);
        if(live()&&token===read){place=res.place;paintPlace();}
      }catch{if(live()&&token===read)message('暂时读不到上次位置，可以继续对比。');}
    }
    async function save(){
      if(!live()||!duration||pending||!syncable())return;
      const at_ms=Math.min(Math.floor(a.currentTime*1000),...pair.map(c=>Math.floor(c.duration*1000)-1));
      const data={asset_id:pair[0].id,other_id:pair[1].id,at_ms,revision:project.revision};
      pending=true;++read;paintPlace();message('正在记下位置…');
      try{
        const res=await api(path,{method:'PUT',data});
        if(live()){place=res.place;message('已记住 '+clock(at_ms/1000)+'。下次点「回到」就能继续。');}
      }catch(e){if(live())message(e.message||'未能保存位置，请重试。');}
      finally{pending=false;if(live())paintPlace();}
    }
    function dispose(){
      if(ended)return;
      ended=true;document.removeEventListener('visibilitychange',hide);resize.disconnect();watch.disconnect();++serial;cancelAnimationFrame(frame);
      const restore=d.open&&valid()&&!document.body.hasAttribute('data-space-changed');
      const time=duration?a.currentTime:pos;
      for(const v of players){v.pause();v.removeAttribute('src');v.load();}
      if(d.open)d.close();d.remove();
      if(restore){onReturn?.(time);if(origin?.isConnected)origin.focus({preventScroll:true});}
    }
    const watch=new MutationObserver(()=>{if(!live())dispose();});
    function pause(){
      playing=false;cancelAnimationFrame(frame);
      for(const v of players)v.pause();
      btn('play').innerHTML=icon('play');btn('play').setAttribute('aria-label','播放两版');
    }
    function refresh(t,scroll=false){
      seek.value=String(t);seek.setAttribute('aria-valuetext',clock(t));
      seek.parentNode.style.setProperty('--at',(t*100/(duration||1))+'%');
      q('output').textContent=clock(t)+' / '+clock(duration);
      const index=rows.findIndex(r=>t>=r.start&&t<r.end);
      if(index!==current||scroll){
        current=index;
        paintBridge();
        for(const item of list.querySelectorAll('[data-index]')){
          const selected=Number(item.dataset.index)===index;
          item.setAttribute('aria-current',String(selected));
          if(selected&&!item.hidden&&(scroll||playing)){
            const delta=item.getBoundingClientRect().top-list.getBoundingClientRect().top;
            if(delta<0||delta+item.offsetHeight>list.clientHeight)list.scrollTop+=delta-8;
          }
        }
      }
    }
    function go(t){
      if(!duration||!Number.isFinite(t))return;
      if(pinned)for(const el of all('.fr-issue'))el.removeAttribute('aria-current');
      pinned=null;
      pos=Math.max(0,Math.min(t,duration-.001));
      for(const v of players)v.currentTime=pos;
      refresh(pos,true);
    }
    document.addEventListener('visibilitychange',hide);
    function hide(){if(document.hidden)pause();}
    function draw(){
      if(!live())return dispose();
      if(!playing)return;
      const t=a.currentTime,r=rows[current];
      if(loop&&r&&t>=r.end-.025){
        go(r.start);
        if(players.some(v=>v.paused)){pause();play();return;}
      }
      else if(t>=duration-.025||players.some(v=>v.ended)){pause();go(duration-.001);return;}
      else{
        if(players.some(v=>v.paused&&!v.seeking)){pause();return;}
        if(!b.seeking&&!a.seeking&&Math.abs(t-b.currentTime)>.085)b.currentTime=t;
        refresh(t);
      }
      frame=requestAnimationFrame(draw);
    }
    function play(){
      if(!duration||!live())return;
      pinned=null;paintBridge();
      if(a.currentTime>=duration-.03)go(0);
      const token=serial;
      playing=true;btn('play').innerHTML=icon('pause');btn('play').setAttribute('aria-label','暂停两版');
      Promise.all(players.map(v=>v.play())).catch(()=>{
        if(live()&&token===serial&&playing&&players.some(v=>v.paused)){pause();message('播放中断，请点播放重试。');}
      });
      frame=requestAnimationFrame(draw);
    }
    function paintRows(){
      list.replaceChildren();q('.fr-pins').replaceChildren();
      tasks=issues(pair,tools,duration);
      btn('issues').textContent='待改 '+tasks.length;
      btn('issues').hidden=!tools;
      pressed('issues',showIssues);
      if(!rows.length&&!showIssues)list.append(make('p','这两版没有可共用的台词时间。拖动进度条，直接对照画面。'));
      const marked=rows.filter(r=>r.marked).length;
      if(!marked)focusOnly=false;
      pressed('all',!focusOnly&&!showIssues);pressed('marked',focusOnly&&!showIssues);
      btn('marked').hidden=!marked;btn('marked').textContent='表演镜头 '+marked;
      btn('loop').disabled=showIssues||!rows.length;
      rows.forEach((row,i)=>{
        const b=make('button','','fr-line');
        b.type='button';b.dataset.index=String(i);b.hidden=focusOnly&&!row.marked;
        b.append(make('time',clock(row.start)),make('span',row.text||'第 '+row.number+' 镜'));
        b.title='第 '+row.number+' 镜，跳到 '+clock(row.start);
        if(row.marked)b.classList.add('fr-key');
        if(!showIssues)list.append(b);
        const tick=make('i','',row.marked?'fr-key':'');
        tick.style.left=(100*row.start/duration)+'%';q('.fr-pins').append(tick);
      });
      if(showIssues)list.append(make('p',tasks.length?'本机待改笔记 · 点一条回看对应版本':'本机还没有待改笔记。选好 A 或 B 版，点「记问题」。','fr-instructions'));
      tasks.forEach((n,i)=>{
        const dot=make('i','','fr-flag');
        dot.style.left=(100*n.start/(duration*1000))+'%';q('.fr-pins').append(dot);
        if(!showIssues)return;
        const button=make('button','','fr-issue');
        button.type='button';button.dataset.issue=String(i);button.dataset.side=String(n.side);
        button.append(make('b',n.side?'B':'A'),make('time',clock(n.start/1000)),make('span',n.text));
        list.append(button);
      });
      list.scrollTop=0;
      refresh(a.currentTime,true);
    }
    function setMode(wipe){
      pressed('side',!wipe);pressed('wipe',wipe);screen.classList.toggle('fr-wipe',wipe);
      size();
    }
    function size(){
      const rect=screen.getBoundingClientRect(),wipe=screen.classList.contains('fr-wipe');
      const ratio=wipe&&a.videoHeight?a.videoWidth/a.videoHeight:2*(a.videoWidth/a.videoHeight||9/16);
      const width=Math.min(rect.width,rect.height*ratio);
      const body=q('.fr-pair');
      body.style.width=width+'px';body.style.height=width/ratio+'px';
    }
    const resize=new ResizeObserver(size);
    function sound(){
      players.forEach((v,i)=>{if(i!==audio)v.muted=true;});
      players[audio].muted=false;
      btn('audio').innerHTML=icon('audio')+'听 '+(audio?'B':'A')+' 版';
      btn('audio').title='当前操作 '+(audio?'B':'A')+' 版，点击切换声音和操作对象';
      d.dataset.sound=String(audio);
      for(const [i,el] of all('.fr-pick').entries())el.setAttribute('aria-pressed',String(i===audio));
      paintBridge();
    }
    function load(t){
      pause();duration=0;current=-1;loop=false;rows=[];tasks=[];pinned=null;pressed('loop',false);
      loading.textContent='正在载入两版视频…';loading.hidden=false;
      seek.disabled=btn('play').disabled=btn('wipe').disabled=true;
      const token=++serial;
      list.replaceChildren();q('.fr-pins').replaceChildren();
      const ready=new Set();message('');paintPlace();
      const failure=()=>{
        if(token!==serial||!live())return;
        pause();duration=0;btn('play').disabled=seek.disabled=true;paintBridge();
        loading.hidden=false;loading.textContent='这版视频暂时打不开。请重新选择版本，或下载后查看。';paintPlace();
      };
      players.forEach((v,i)=>{
        const cut=pair[i],select=selectors[i],link=links[i];
        select.value=cut.id;select.title=cut.name;
        link.href=cut.url;link.download=cut.name+(/\.(?:mp4|webm)$/i.exec(cut.url)?.[0]||'.mp4');
        v.onloadedmetadata=()=>{
          if(token!==serial||!live()||v.currentSrc!==new URL(cut.url,location.href).href)return;
          if(!Number.isFinite(v.duration)||v.duration<=0||!v.videoHeight)return failure();
          ready.add(v);
          if(ready.size<2)return;
          duration=Math.min(a.duration,b.duration);
          seek.max=String(duration);
          rows=spans(project,pair,duration);
          const mismatch=Math.abs(a.videoWidth/a.videoHeight-b.videoWidth/b.videoHeight)>.01;
          btn('wipe').disabled=mismatch;
          btn('wipe').title=mismatch?'两版画幅不同，请用并排对比':'左右拖动分界线';
          if(mismatch)setMode(false);
          seek.disabled=btn('play').disabled=false;
          loading.hidden=true;size();paintRows();go(t);paintPlace();note();
        };
        v.onerror=failure;v.src=cut.url;v.playbackRate=Number(q('.fr-rate').value);
      });
      sound();
    }
    for(const [i,select] of selectors.entries()){
      const chip=make('button',i?'B':'A','fr-pick');
      chip.type='button';chip.dataset.pick=String(i);
      chip.title='选择 '+chip.textContent+' 版试听和编辑';
      chip.setAttribute('aria-label',chip.title);
      select.previousElementSibling.replaceWith(chip);
      for(const [j,c] of films.entries()){
        const name=c.name.split(/[-·]/).at(-1).trim()||c.name;
        select.append(new Option(films.filter(o=>o.name.endsWith(name)).length>1?name+' · '+(j+1):name,c.id));
      }
      select.onchange=()=>{
        const next=films.find(f=>f.id===select.value);
        if(!next||!live())return;
        if(next===pair[1-i])pair.reverse();else pair[i]=next;
        load(duration?a.currentTime:pos);
      };
    }
    q('.fr-rate').onchange=e=>{for(const v of players)v.playbackRate=Number(e.target.value);};
    q('.fr-mask input').oninput=e=>screen.style.setProperty('--split',e.target.value+'%');
    seek.oninput=()=>go(Number(seek.value));
    function toggle(){if(playing)pause();else play();}
    function loopIt(){
      if(!rows.length)return;
      pressed('loop',loop=!loop);
      if(loop){go((rows[current]||rows[0]).start);if(!playing)play();}
    }
    function pick(i){pinned=null;audio=i;sound();for(const el of all('.fr-issue'))el.removeAttribute('aria-current');}
    function mode(which){
      showIssues=which==='issues';focusOnly=which==='marked';pinned=null;
      if(showIssues){loop=false;pressed('loop',false);}
      if(duration)paintRows();
    }
    const actions={close:dispose,side:()=>setMode(false),wipe:()=>setMode(true),play:toggle,
      audio:()=>pick(1-audio),save,back:()=>{if(hasPlace())go(place.at_ms/1000);},
      loop:loopIt,all:()=>mode('all'),marked:()=>mode('marked'),issues:()=>mode('issues'),
      trim:()=>handoff('trim'),notes:()=>handoff('notes'),extract:()=>handoff('extract')};
    d.addEventListener('click',e=>{
      e.stopPropagation();if(!live())return dispose();
      const button=e.target.closest('button');
      if(!button||button.disabled)return;
      if(button.dataset.pick!==undefined)return pick(Number(button.dataset.pick));
      const task=tasks[Number(button.dataset.issue)];
      if(task){
        pause();pick(task.side);go(task.start/1000);pinned=task;
        button.setAttribute('aria-current','true');paintBridge();return;
      }
      const row=rows[Number(button.dataset.index)];
      if(row){go(row.start);return;}
      actions[button.dataset.fr]?.();
    });
    d.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,select'))return;
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(a.currentTime+(e.key==='ArrowRight'?1:-1));}
      if(e.key===' '&&!e.target.closest('button,a')){e.preventDefault();toggle();}
    });
    d.addEventListener('cancel',e=>{e.preventDefault();dispose();});
    d.addEventListener('close',dispose,{once:true});
    document.body.append(d);d.showModal();btn('close').focus();resize.observe(screen);
    for(const el of [document.documentElement,document.body])watch.observe(el,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
    watch.observe(document.body,{childList:true});
    load(at);
    if(films.filter(f=>f.ref).length>=2)void loadPlace();
  }
  return {open,cuts,spans,clock,issues};
})();

// Work on a snapshot of spoken lines. Publishing a new board is the only write.
window.ShotWall=(()=>{
  'use strict';
  const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(Math.floor(n%60)).padStart(2,'0');
  const pad=n=>String(n).padStart(2,'0');
  const human=s=>typeof s==='string'?s.trim():'';
  const own=(o,k)=>o&&Object.hasOwn(o,k)?o[k]:undefined;
  const clean=s=>human(s).replace(/[\r\n\t]+/gu,' ');
  const faceName=a=>a?.id==='owner'&&a.active_visual_version_id==='owner_noir_v8'&&a.name==='店主'?'老板':clean(a?.name).replace(/（[^（）]+）$/u,'')||'未命名演员';
  function local(url){
    if(typeof url!=='string'||!url.startsWith('/media/'))return '';
    try{
      const s=decodeURIComponent(url.slice(7));
      return /[\\?#%\u0000-\u001f\u007f]/u.test(s)||s.split('/').some(x=>!x||x==='.'||x==='..')?'':url;
    }catch{return '';}
  }
  function source({project,actors=[],assets=[]}){
    const images=new Map(assets.filter(a=>a.kind==='image'&&!a.deleted_at).map(a=>[a.id,local(a.url)]));
    const snapshots=project.settings?.actor_visual_snapshots;
    const cast=new Map(actors.filter(a=>a.id&&!a.deleted_at).map(a=>{
      const photo=images.get(own(snapshots,a.id)?.portrait_asset_id)||local(a.preview_url)||local(a.portrait_url)||images.get(a.portrait_asset_id)||'';
      const role=clean(own(project.script?.case_drama?.roles,a.id)),actor=faceName(a);
      return [a.id,{name:role||actor,label:role&&role!==actor?role+' · '+actor:actor,photo}];
    }));
    const lines=(project.scenes||[]).map((s,i)=>({
      number:i+1,text:clean(s.text)||clean(s.caption),actor_id:cast.has(s.actor_id)?s.actor_id:'',
      picture:!s.media_stale&&images.get(s.asset_id)||''
    }));
    const title=Array.from(clean(project.script?.title)||clean(project.name)||'新作品').slice(0,36).join('')+' · 重排版';
    return {cast,lines,title};
  }
  function change(lines,index,kind,to){
    if(!Number.isInteger(index)||!lines[index])return null;
    const next=lines.slice();
    if(kind==='remove'&&lines.length>1)next.splice(index,1);
    else if(kind==='copy'&&lines.length<60){
      next.splice(index+1,0,{...lines[index]});index++;
    }else if(kind==='move'&&Number.isInteger(to)&&to!==index&&lines[to]){
      next.splice(to,0,next.splice(index,1)[0]);index=to;
    }else return null;
    return {lines:next,index:Math.min(index,next.length-1)};
  }
  function plan(lines){
    const cast=new Set(lines.map(l=>l.actor_id).filter(Boolean));
    const format=cast.size===1?'口播':'短剧';
    const rhythm=window.ShotRhythm.plan(lines,format);
    let elapsed=0;
    const cues=lines.map((l,i)=>{
      const text=l.text.trim(),chars=Array.from(text.replace(/[^\p{L}\p{N}]/gu,'')).length;
      const length=Math.max(15,Math.round(10*(chars/4.6+(text.match(/[，。！？!?、,；：…]+/gu)||[]).length*.18)));
      const cue={...rhythm[i],start:elapsed/10,duration:length/10};
      if(cast.size>2)cue.framing='关系中景';
      elapsed+=length;return cue;
    });
    return {count:cast.size,format,total:elapsed/10,cues};
  }
  function prepare(title,lines,cast){
    if(!title.trim()||title.length>80||/[\r\n]/.test(title))throw Error('请填入 1 到 80 字的新版片名。');
    if(!lines.length||lines.length>60)throw Error('请保留 1 到 60 个镜头。');
    let size=0;
    const body=lines.map(({text,actor_id},i)=>{
      if(!cast.has(actor_id)||actor_id.length>100||/[\s:：]/u.test(actor_id))throw Error('请给第 '+(i+1)+' 镜选演员。');
      const spoken=text.trim();
      if(!spoken||spoken.length>120||/[\u0000-\u001f\u007f]|https?:\/\/|www\./iu.test(spoken))
        throw Error('请检查第 '+(i+1)+' 镜。每镜 1 到 120 字，只放台词。');
      size+=spoken.length;
      return {text:spoken,actor_id};
    });
    if(size>6000)throw Error('总台词超过 6000 字，请分集制作。');
    const count=new Set(body.map(l=>l.actor_id)).size;
    if(count>6)throw Error('一部短剧最多用 6 位演员。');
    if(count===1&&lines.length>10)throw Error('单人口播最多 10 镜，请合并或删减台词。');
    return {title:title.trim(),format:count===1?'口播':'短剧',lines:body};
  }
  // Distinct blocking diagrams for unavailable photos and for the framing view.
  const tones=[
    ['#34406c','#dc86ac','#ffe1c1','#191d3f'],
    ['#213d5f','#58b3be','#edffc7','#112e44'],
    ['#73394f','#f48762','#ffdb80','#371e39'],
    ['#333971','#817fd7','#ffcbad','#1e1b43']
  ];
  const silhouette='<path d="M-55 95V55Q-52 35-15 24L-12 9Q-24 3-25-15C-32-39 6-49 17-31L21-22 20-16 25-7 22-5 20 8Q19 14 7 13L9 25Q40 35 44 54L51 95Z"/>';
  function diagram(i,framing,tone){
    const [dark,light,sun,ink]=tones[tone%tones.length];
    const pair=framing==='双人中景'||framing==='关系中景',over=framing==='过肩近景';
    const scale=framing==='近景'?1.72:framing==='中近景'||over?1.24:1;
    const actor=(x,y,s)=>'<g transform="translate('+x+' '+y+') scale('+s+' '+Math.abs(s)+')">'+silhouette+'</g>';
    return '<svg class="sw-drawing" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+
      '<defs><linearGradient id="swSky'+i+'" x2=".4" y2="1"><stop stop-color="'+dark+'"/><stop offset=".72" stop-color="'+light+'"/><stop offset="1" stop-color="'+sun+'"/></linearGradient></defs>'+
      '<rect width="320" height="180" fill="url(#swSky'+i+')"/>'+
      '<circle cx="'+(i%2?70:236)+'" cy="87" r="36" fill="'+sun+'" opacity=".8"/>'+
      '<g fill="'+ink+'"><path opacity=".36" d="M0 130h22V77h16V54h28v51h12V91h36v32h39v-22h42v28h26v-12h10V94h14V75h36v18h19V58h20v122H0Z"/>'+
      '<path opacity=".5" d="M0 146h32v-23h32v10h36v-21h23v32h37v-16h18v-6h36v8h40v-14h25V96h41v84H0Z"/>'+
      '<path opacity=".65" d="M12 0h6v180h-6zM302 0h6v180h-6zM0 29h320v4H0zm0 120h320v5H0z"/>'+
      (pair?actor(92,90,1.04)+actor(228,92,-1):actor(over?204:i%2?193:126,90,(i%2?-1:1)*scale))+
      (over?actor(20,93,1.9):'')+'</g></svg>';
  }
  function open(ctx){
    if(document.getElementById('shotWall'))throw Error('分镜墙已在下层打开，请先回去完成这次试排。');
    const {valid,ask,esc,icon}=ctx;
    const data=source(ctx),{cast}=data;
    if(!valid())return;
    if(!data.lines.length)throw Error('这版还没有分镜。请先生成或用台词建分镜。');
    let lines=data.lines,title=data.title,index=0,map=plan(lines),busy=false,layer='wall',photo=true;
    let dragging=-1,suppressClick=0,raf=0,speed=1,at=0;
    const history=[],future=[],tickets=new Map(),initial=JSON.stringify([title,lines]);
    const d=document.createElement('dialog');
    d.id='shotWall';d.setAttribute('aria-labelledby','swHeading');
    const q=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)],current=()=>d.open&&valid();
    const btn=(key,label,img='',attrs='')=>'<button type="button" data-sw="'+key+'" '+attrs+'>'+(img?icon(img):'')+label+'</button>';
    const mini=(key,label,img)=>btn(key,'',img,'title="'+label+'" aria-label="'+label+'"');
    const active=key=>q('[data-sw="'+key+'"]');
    const speaker=l=>cast.get(l.actor_id)?.name||'待选角';
    const stamp=()=>JSON.stringify([title,lines]);
    let savedStamp='',savedId='';
    const saved=()=>savedId&&savedStamp===stamp();
    const touched=()=>initial!==stamp()&&!saved();
    const message=(text='',error=false)=>{
      if(!current())return;
      const n=q('#swNotice');n.hidden=!text;n.classList.toggle('sw-error',error);n.textContent=text;
    };
    function checkpoint(){
      history.push({lines,index,title});if(history.length>60)history.shift();future.length=0;
    }
    function patch(val){
      lines=lines.map((l,i)=>i===index?{...l,...val}:l);map=plan(lines);
    }
    function undo(back){
      const from=back?history:future,target=back?future:history;
      if(!from.length)return;
      target.push({lines,index,title});({lines,index,title}=from.pop());layout();
      message(back?'已撤销一步。':'已重做一步。');
    }
    function apply(kind,to,from=index){
      const result=change(lines,from,kind,to);if(!result)return;
      checkpoint();({lines,index}=result);layout();
      message(kind==='move'?'已移到第 '+(index+1)+' 镜。':kind==='copy'?'已在后面加了一镜。':'已删掉一镜，可以撤销。');
    }
    const photoOf=l=>photo&&(l.picture||cast.get(l.actor_id)?.photo);
    function visual(i){
      const l=lines[i],cue=map.cues[i],url=photoOf(l);
      return '<div class="sw-art">'+diagram(i,cue.framing,i)+
        (url?'<img loading="lazy" alt="" src="'+esc(url)+'">':'')+
        '<div class="sw-overlay"><span>'+pad(i+1)+'</span><small>'+cue.duration.toFixed(1)+'s</small></div>'+
        '<span class="sw-lens">'+esc(cue.framing)+'</span></div>';
    }
    const card=(l,i)=>'<button type="button" draggable="true" class="sw-tile" data-sw="pick" data-n="'+i+'" aria-pressed="'+(index===i)+'">'+
      visual(i)+'<span class="sw-meta"><b>'+esc(speaker(l))+'</b><small>'+esc(map.cues[i].beat)+'</small></span>'+
      '<span class="sw-line">'+esc(l.text||'请填写台词')+'</span></button>';
    function editor(){
      const l=lines[index];
      q('#swInspector').innerHTML='<div class="sw-between"><h2>第 '+(index+1)+' 镜</h2><small id="swClock"></small></div>'+
        '<label>演员<select id="swActor"><option value="" disabled'+(!l.actor_id?' selected':'')+'>请选择演员</option>'+
        [...cast].map(([key,a])=>'<option value="'+esc(key)+'"'+(key===l.actor_id?' selected':'')+'>'+esc(a.label)+'</option>').join('')+'</select></label>'+
        '<label>台词<textarea id="swLine" rows="4" placeholder="这句怎么说？">'+esc(l.text)+'</textarea></label>'+
        '<div class="sw-between"><small id="swCount"></small>'+btn('back','回到分镜墙','check')+'</div>'+
        '<div class="sw-cues"><b></b><p></p></div><small>图片仅作参考。改词、调序后会重新估算时长和演法。</small>';
      inspector();
    }
    function inspector(){
      const cue=map.cues[index],count=q('#swCount'),n=lines[index].text.trim().length;
      q('#swClock').textContent=clock(cue.start)+' 开始 · 约 '+cue.duration.toFixed(1)+' 秒';
      count.textContent=n+' / 120 字';count.classList.toggle('sw-error',n<1||n>120);
      q('.sw-cues b').textContent=cue.beat+' · '+cue.framing;
      q('.sw-cues p').textContent=cue.action;
    }
    function header(){
      if(active('save'))active('save').lastChild.textContent=saved()?'打开新版':'另建作品';
      q('#swTotal').textContent=map.format+' · '+lines.length+' 镜 · 约 '+map.total.toFixed(1)+' 秒';
      active('undo').disabled=!history.length;active('redo').disabled=!future.length;
      active('left').disabled=!index;active('right').disabled=index===lines.length-1;
      active('remove').disabled=lines.length===1;active('copy').disabled=lines.length>=60;
      q('#swIndex').textContent=pad(index+1)+' / '+pad(lines.length);
      active('photo').setAttribute('aria-pressed',String(photo));
      active('layout').setAttribute('aria-pressed',String(!photo));
    }
    function layout(focus=true){
      map=plan(lines);header();
      q('#swTitle').value=title;
      const box=q('#swBoard');box.innerHTML=lines.map(card).join('');
      editor();
      const tile=box.children[index];
      if(focus){
        if(layer==='edit')q('#swLine').focus({preventScroll:true});
        else tile.focus({preventScroll:true});
        tile.scrollIntoView({block:'nearest',inline:'nearest'});
      }
    }
    function wall(){
      stop();layer='wall';d.dataset.page=layer;
      q('#swBody').innerHTML='<div class="sw-bar"><div class="sw-switch">'+btn('photo','人物','image')+btn('layout','景别','layout')+'</div>'+
        '<small>拖动镜头调序，或选中后点前移、后移。</small>'+btn('play','顺序预演','play')+'</div>'+
        '<div class="sw-board-wrap"><div id="swBoard" aria-label="镜头顺序"></div><aside id="swInspector" aria-label="当前镜头"></aside></div>'+
        '<div class="sw-controls"><b id="swIndex"></b>'+btn('left','前移')+btn('right','后移')+btn('edit','改词','edit')+btn('copy','复制','copy')+btn('remove','删除','trash')+'</div>'+
        '<footer><label>新版片名<input id="swTitle" maxlength="80" aria-label="新版片名"></label>'+btn('download','下载镜头单','download')+btn('save','另建作品','slate','class="sw-main"')+'</footer>';
      layout();
    }
    function textChange(target){
      if(!current()||busy||layer==='play')return;
      if(target.id!=='swTitle'&&target.id!=='swLine')return;
      if(!target.dataset.begun||future.length){checkpoint();target.dataset.begun='1';}
      if(target.id==='swTitle')title=target.value;
      else{
        patch({text:target.value});
        const tiles=q('#swBoard').children;
        const tile=tiles[index];tile.querySelector('.sw-line').textContent=target.value||'请填写台词';
        tile.querySelector('.sw-overlay small').textContent=map.cues[index].duration.toFixed(1)+'s';
        // The new ending can change the next actor's response.
        for(const i of [index,index+1]){
          if(!tiles[i])break;
          tiles[i].querySelector('.sw-meta small').textContent=map.cues[i].beat;
          const lens=tiles[i].querySelector('.sw-lens');
          if(lens.textContent!==map.cues[i].framing)tiles[i].querySelector('.sw-art').outerHTML=visual(i);
        }
        inspector();
      }
      message();header();
    }
    function stop(){
      if(raf)cancelAnimationFrame(raf);
      raf=0;if(active('toggle'))active('toggle').innerHTML=icon('play')+(at>=map.total?'重播':'播放');
    }
    function stage(){
      layer='play';d.dataset.page=layer;at=map.cues[index].start;
      q('#swBody').innerHTML='<div id="swStage"><div id="swScreen"></div><div class="sw-reel">'+
        '<div class="sw-between"><h2>顺序预演</h2>'+btn('back','回到分镜墙')+'</div>'+
        '<small>按台词估时，无声预演。图片和景别仅供参考。</small>'+
        '<div class="sw-shots">'+lines.map((l,i)=>'<button type="button" data-sw="seek" data-n="'+i+'"><span>'+pad(i+1)+'</span><strong>'+
          esc(speaker(l))+'</strong><small>'+esc(l.text)+'</small></button>').join('')+'</div></div></div>'+
        '<footer class="sw-player"><div><output id="swPosition"></output><input id="swRange" aria-label="定位到预演秒数" type="range" min="0" max="'+map.total+'" step="0.1"></div>'+
        '<div>'+mini('prev','上一镜','skip-back')+btn('toggle','播放','play','class="sw-main"')+mini('next','下一镜','skip-forward')+
        '<select aria-label="预演速度" id="swRate">'+[.75,1,1.25,1.5].map(n=>'<option value="'+n+'"'+(n===speed?' selected':'')+'>'+n+' 倍</option>').join('')+'</select></div>'+
        btn('back','返回')+'</footer>';
      show(at,true);active('toggle').focus();play();
    }
    function show(time,force=false){
      at=Math.min(map.total,Math.max(0,time));
      const i=map.cues.findLastIndex(cue=>cue.start<=at);
      if(index!==i||force){
        index=i;
        q('#swScreen').innerHTML=visual(i)+'<strong>'+esc(speaker(lines[i]))+' · '+esc(map.cues[i].beat)+'</strong><div></div>';
        active('prev').disabled=!i;active('next').disabled=i===lines.length-1;
        const reel=q('.sw-shots');
        [...reel.children].forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
        const row=reel.children[i];
        reel.scrollTop=Math.max(0,row.offsetTop-(reel.clientHeight-row.offsetHeight)/2);
      }
      const words=Array.from(lines[index].text||'…'),cue=map.cues[index];
      const pages=Math.ceil(words.length/24),step=Math.min(pages-1,Math.floor((at-cue.start)/cue.duration*pages));
      q('#swScreen>div:last-child').textContent=words.slice(step*24,step*24+24).join('');
      q('#swPosition').textContent=clock(at)+' / '+clock(map.total);
      q('#swRange').value=at;
    }
    function play(){
      if(raf)return stop();
      if(at>=map.total)show(0);
      let now=performance.now();
      active('toggle').innerHTML=icon('pause')+'暂停';
      function tick(time){
        if(!current()||layer!=='play'||document.hidden)return stop();
        show(at+Math.max(0,time-now)*speed/1000);now=time;
        if(at>=map.total)stop();else raf=requestAnimationFrame(tick);
      }
      raf=requestAnimationFrame(tick);
    }
    function download(){
      const text=[title,'试排镜头单 · '+map.format+' · 约 '+map.total.toFixed(1)+' 秒'];
      lines.forEach((line,i)=>{
        const cue=map.cues[i];
        text.push('',pad(i+1)+'　'+clock(cue.start)+'　约 '+cue.duration.toFixed(1)+' 秒　'+cue.framing+'　'+cue.beat,
          speaker(line)+'：'+line.text,cue.action);
      });
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob(['\uFEFF',text.join('\r\n')],{type:'text/plain;charset=utf-8'}));
      a.download='试排镜头单.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6000);
    }
    const guard=e=>{if(busy||touched()){e.preventDefault();e.returnValue='';}};
    const watch=new MutationObserver(()=>{if(!valid()&&d.open)close();});
    const hidden=()=>{if(document.hidden)stop();};
    const compact=matchMedia('(max-width:835px),(max-height:560px)');
    function resized(){
      if(!current()||layer==='play')return;
      layer=compact.matches&&q('#swInspector').contains(document.activeElement)?'edit':'wall';
      d.dataset.page=layer;
    }
    function close(){
      stop();watch.disconnect();window.removeEventListener('beforeunload',guard);
      document.removeEventListener('visibilitychange',hidden);compact.removeEventListener('change',resized);d.close();d.remove();
    }
    async function leave(){
      stop();
      if(!busy&&(!touched()||await ask('关闭这次试排？','未另建作品的改动会丢失，原作品保持不变。','放弃并关闭'))&&d.open)close();
    }
    async function save(){
      if(saved())return ctx.openProject(savedId);
      const body=prepare(title,lines,cast),key=JSON.stringify(body);
      if(!await ask('另建一部'+body.format+'？','将用当前顺序、台词和演员重新生成 '+lines.length+' 个分镜。保留原作，不带入原画面、音轨和剪辑。无需调用模型。','另建作品'))return;
      if(!current())return;
      if(!tickets.has(key))tickets.set(key,ctx.id());
      busy=true;q('.sw-inner').inert=true;q('#swWait').hidden=false;
      try{
        const r=await ctx.api('/rework/board',{method:'POST',data:{...body,request_id:tickets.get(key)},signal:window.AbortSignal?.timeout?.(40000)});
        if(!current())return;
        if(!r?.id||r.count!==body.lines.length)throw Error('没收到完整的回执，请先在作品里核对。');
        savedId=r.id;savedStamp=stamp();header();
      }finally{
        busy=false;
        if(current()){q('.sw-inner').inert=false;q('#swWait').hidden=true;active('save').focus({preventScroll:true});}
      }
      if(current())await ctx.openProject(savedId);
    }
    async function act(k,n){
      if(!current()){close();return;}
      if(busy)return;
      message();
      if(k==='close')return leave();
      if(k==='back')return wall();
      if(layer==='play'){
        if(k==='toggle')return play();
        if(k==='prev'||k==='next'||k==='seek'){
          const cue=map.cues[k==='seek'?n:k==='prev'?index-1:index+1];
          if(cue)show(cue.start);
        }
        return;
      }
      if(k==='pick'&&lines[n]){
        if(performance.now()<suppressClick)return;
        const cards=q('#swBoard').children;
        cards[index].setAttribute('aria-pressed','false');index=n;
        cards[index].setAttribute('aria-pressed','true');header();editor();return;
      }
      if(k==='edit'){
        if(compact.matches){layer='edit';d.dataset.page=layer;}
        q('#swLine').focus();return;
      }
      if(k==='undo'||k==='redo')return undo(k==='undo');
      if(k==='left'||k==='right')return apply('move',index+(k==='left'?-1:1));
      if(k==='copy'||k==='remove')return apply(k);
      if(k==='photo'||k==='layout'){photo=k==='photo';layout(false);return;}
      if(k==='play')return stage();
      if(k==='download')return download();
      if(k==='save')return save();
    }
    function error(e){
      const text=e.name==='TimeoutError'?'还没收到回执。请先核对作品，重试同一份分镜会沿用上次的请求。':e.message;
      if(current())message(text,true);else if(valid())ctx.fail(text);
    }
    const escape=()=>{if(!busy)void act(layer==='wall'?'close':'back').catch(error);};
    d.addEventListener('keydown',e=>{
      e.stopPropagation();if(e.isComposing||e.keyCode===229||busy||!current())return;
      if(e.key==='Escape'){e.preventDefault();if(!e.repeat)escape();return;}
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){
        e.preventDefault();if(!e.repeat&&layer!=='play')void act('save').catch(error);return;
      }
      if(e.target.matches('input,textarea,select')||layer==='play')return;
      if((e.metaKey||e.ctrlKey)&&['z','y'].includes(e.key.toLowerCase())){
        e.preventDefault();undo(e.key.toLowerCase()==='z'&&!e.shiftKey);
      }
      if(e.altKey&&['ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();apply('move',index+(e.key==='ArrowLeft'?-1:1));
      }
    });
    d.addEventListener('cancel',e=>{e.preventDefault();escape();});
    d.addEventListener('click',e=>{
      e.stopPropagation();const b=e.target.closest('[data-sw]');
      if(b&&!b.disabled)void act(b.dataset.sw,Number(b.dataset.n)).catch(error);
    });
    d.addEventListener('input',e=>{
      e.stopPropagation();if(!current()||busy)return;
      if(e.target.id==='swRange'){stop();return show(Number(e.target.value));}
      if(!e.isComposing)textChange(e.target);
    });
    d.addEventListener('compositionend',e=>textChange(e.target));
    d.addEventListener('focusout',e=>{if(e.target.dataset)delete e.target.dataset.begun;});
    d.addEventListener('change',e=>{
      e.stopPropagation();if(!current()||busy)return;
      if(e.target.id==='swRate')speed=Number(e.target.value);
      if(e.target.id==='swActor'&&cast.has(e.target.value)){
        checkpoint();patch({actor_id:e.target.value,picture:''});message();layout(false);q('#swActor').focus();
      }
    });
    d.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.remove();},true);
    function clearDrag(){dragging=-1;all('.sw-drop,.sw-drag').forEach(b=>b.classList.remove('sw-drop','sw-drag'));}
    d.addEventListener('dragstart',e=>{
      const tile=e.target.closest('.sw-tile');
      if(!tile||busy||!current()||layer!=='wall')return e.preventDefault();
      dragging=Number(tile.dataset.n);e.dataTransfer.effectAllowed='move';
      e.dataTransfer.setData('text/plain',tile.dataset.n);tile.classList.add('sw-drag');
    });
    d.addEventListener('dragover',e=>{
      e.preventDefault();const tile=e.target.closest('.sw-tile');
      if(dragging<0||!tile||!current())return;
      e.dataTransfer.dropEffect='move';
      if(!tile.classList.contains('sw-drop')){
        q('.sw-drop')?.classList.remove('sw-drop');tile.classList.add('sw-drop');
      }
    });
    d.addEventListener('drop',e=>{
      e.preventDefault();e.stopPropagation();
      const tile=e.target.closest('.sw-tile'),from=dragging;
      clearDrag();
      if(from<0||!tile||busy||!current()||layer!=='wall')return;
      suppressClick=performance.now()+80;message();apply('move',Number(tile.dataset.n),from);
    });
    d.addEventListener('dragend',clearDrag);
    d.innerHTML='<div class="sw-inner"><header><h1 id="swHeading">'+icon('slate')+'分镜墙</h1><small id="swTotal"></small>'+
      mini('undo','撤销','undo')+mini('redo','重做','redo')+mini('close','关闭分镜墙','close')+'</header>'+
      '<div id="swNotice" role="status" hidden></div><div id="swBody"></div></div><div id="swWait" role="status" hidden>正在另建作品…</div>';
    document.body.append(d);watch.observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
    watch.observe(document.documentElement,{attributes:true,attributeFilter:['data-space-id']});
    window.addEventListener('beforeunload',guard);document.addEventListener('visibilitychange',hidden);
    compact.addEventListener('change',resized);d.showModal();wall();
  }
  return {open,source,change,plan,prepare};
})();

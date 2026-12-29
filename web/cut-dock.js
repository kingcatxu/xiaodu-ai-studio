'use strict';

// A parked editor keeps its own DOM, object URLs and history. Nothing is
// serialized. The close event of a native dialog is delivered asynchronously.
window.CutDock=(()=>{
  const edits=new Map(),guards=new Set(),limit=3;
  const apps={paceStudio:'PaceStudio',motionStudio:'MotionStudio',clipJoin:'ClipJoin',
    sceneSplit:'SceneSplit',transcriptCut:'TranscriptCut',pauseCut:'PauseCut'};
  const glyph='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18h14M7 7l5 5 5-5"/></svg>';
  const owner=()=>document.body.hasAttribute('data-space-changed')||!state.current_user||
    state.current_user.enabled===false||state.current_user.id!==workspaceIdentity()?null:workspaceIdentity();
  let top,menu,launcher,seq=0;
  const valid=e=>!!e.owner&&e.owner===owner()&&e.d.isConnected&&e.valid();
  const waiting=()=>[...edits.values()].filter(e=>e.at&&valid(e)).sort((a,b)=>b.at-a.at);
  const unsaved=()=>[...edits.values()].some(e=>valid(e)&&(e.at||e.dirty()))||
    [...guards].some(g=>g.d.isConnected&&(g.dirty()||g.busy()));
  const stamp=value=>{
    const t=Math.max(0,Math.floor(value||0));
    return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
  };
  function notice(){
    toast('正在处理，请稍等。要中断，请点工具里的取消按钮。');
  }
  function guard({d,title,dirty,busy,close,pause}){
    const g={d,dirty,busy,close};
    guards.add(g);
    let asking=false;
    async function back(){
      if(asking||!d.open||!guards.has(g))return;
      if(busy())return notice();
      if(!dirty())return close();
      asking=true;
      try{
        pause?.();
        const extra=edits.has(d.id)?'想等会儿接着改，点取消，再点顶部的收起。':'';
        const ok=await confirmAction('退出'+title+'？','这次的改动会丢失，原片不会变。'+extra,'放弃改动并退出');
        if(ok&&d.open&&guards.has(g)&&!busy())close();
      }finally{asking=false;}
    }
    return {back,remove:()=>guards.delete(g)};
  }
  function sync(active=top){
    top=active?.open?active:null;
    const n=waiting().length;
    const host=!top?document.querySelector('.topbar'):
      top.matches('#cutSuite')?top.querySelector('header>div:last-child'):
      top.matches('.studio-page-layer')?top.querySelector('.sl-bar'):
      top.matches('#workspaceDialog')&&state.dialogView!=='login'?top.querySelector('.dialog-head'):
      top.matches('#transcriptCut,#sceneSplit,#pauseCut')?top.querySelector('header'):null;
    if(!n||!host){launcher?.remove();return;}
    if(!launcher){
      launcher=document.createElement('button');launcher.type='button';launcher.dataset.cutList='';
      launcher.setAttribute('aria-haspopup','dialog');
      launcher.onclick=ev=>{ev.stopPropagation();open();};
    }
    if(launcher.dataset.count!==String(n)){
      launcher.dataset.count=String(n);
      launcher.title='接着剪 · '+n+' 个已收起的窗口，刷新会清空';
      launcher.setAttribute('aria-label',launcher.title);
      launcher.innerHTML=icon('scissors')+'<span>接着剪</span><b>'+n+'</b>';
    }
    if(launcher.parentElement!==host){
      const before=host.querySelector(':scope > .top-find,:scope > [data-cut-park],:scope > [data-layer-expand]');
      host.insertBefore(launcher,before||host.lastElementChild);
    }
  }
  function resume(e){
    if(!e.at||!valid(e)||!e.d.isConnected||e.d.open)return;
    // Pause any preview on the page we are leaving. A restored editor never autoplays.
    const parent=document.activeElement?.closest('dialog[open]');
    const active=parent&&edits.get(parent.id);
    active?.pause?.();
    for(const media of (parent||document).querySelectorAll('audio,video'))if(!media.paused)media.pause();
    parent?.dispatchEvent(new Event('cut-restore'));
    e.d.showModal();e.at=0;
    e.refresh?.();
    const restore=e.scroll;e.scroll=null;e.frame=null;
    e.button.focus({preventScroll:true});
    for(const [el,x,y] of restore||[])if(el.isConnected){el.scrollLeft=x;el.scrollTop=y;}
    sync(e.d);
  }
  function attach(config){
    const {d,before,title}=config;
    const e={...config,owner:owner(),at:0};
    const button=e.button=document.createElement('button');
    button.type='button';button.dataset.cutPark='';
    button.innerHTML=glyph+'<span>收起</span>';
    button.title='收起'+title+'，在当前页面接着剪';
    button.setAttribute('aria-label',button.title);
    before.before(button);
    edits.set(d.id,e);
    button.onclick=event=>{
      event.stopPropagation();
      if(!d.open||!valid(e)||e.at)return;
      if(!e.canPark())return toast('请先选好视频，等当前操作结束再收起。');
      e.pause();
      if(waiting().length>=limit)return open(e);
      e.frame=e.info();
      e.scroll=[d,...d.querySelectorAll('*')].filter(el=>el.scrollLeft||el.scrollTop)
        .map(el=>[el,el.scrollLeft,el.scrollTop]);
      e.at=++seq;
      d.close();
      queueMicrotask(()=>{
        if(e.at&&valid(e)){
          if(launcher?.isConnected)launcher.focus({preventScroll:true});
          launcher?.animate?.([{outline:'3px solid var(--accent)'},{outline:'3px solid transparent'}],{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:700});
        }
      });
    };
    return {parked:()=>!!e.at,remove:()=>{
      if(edits.get(d.id)!==e)return;
      edits.delete(d.id);e.scroll=e.frame=null;e.at=0;
      sync();
    }};
  }
  // Importing another source into the same tool needs an explicit choice. Do
  // not discard the first edit (or lose the new input by silently resuming).
  function reopen(id,opts={}){
    const e=edits.get(id);
    if(!e?.at)return false;
    if(!valid(e)){e.dispose();return false;}
    if(opts.valid&&!opts.valid())return true;
    const replacement=(opts.file&&opts.file!==e.frame.file)||opts.files?.length||opts.projectFile||opts.subtitleFile||
      opts.audioFile||opts.motionFile||opts.extraFile||opts.ranges;
    if(!replacement){resume(e);return true;}
    void confirmAction('要换掉收起的'+e.title+'吗？','换片会关闭「'+e.frame.name+'」，没保存的改动会丢失。取消可保留原剪辑。','放弃原剪辑并换片').then(ok=>{
      if(!ok||!e.at||!valid(e)||opts.valid&&!opts.valid())return;
      e.dispose();return window[apps[id]].open(opts);
    }).catch(err=>toast(err.message,'error'));
    return true;
  }
  function preview(host,source){
    if(!source)return;
    try{
      const canvas=document.createElement('canvas');
      const w=source.videoWidth||source.width,h=source.videoHeight||source.height;
      if(!w||!h)return;
      canvas.width=224;canvas.height=152;
      const scale=Math.max(canvas.width/w,canvas.height/h);
      canvas.getContext('2d').drawImage(source,(224-w*scale)/2,(152-h*scale)/2,w*scale,h*scale);
      host.replaceChildren(canvas);
    }catch{/* Decoders may release the paused frame on low-memory devices. */}
  }
  function open(pending){
    if(menu||!waiting().length)return;
    const d=menu=document.createElement('dialog');
    d.id='cutDockList';d.className='sl-sheet';d.setAttribute('aria-labelledby','cutDockTitle');
    d.innerHTML='<header><h2 id="cutDockTitle">'+icon('scissors')+'接着剪</h2>'+
      '<button type="button" data-sl-exit aria-label="关闭列表">'+icon('close')+'</button></header>'+
      '<section></section><footer>只在当前标签页保留，刷新或退出后清空。要长期留存，请先保存或导出。</footer>';
    const list=d.querySelector('section');
    if(pending){
      d.querySelector('h2').textContent='已收起 3 个剪辑窗口';
      d.querySelector('footer').textContent='点 × 关闭其中一个，就能收起当前的「'+pending.title+'」。也可以点开旧剪辑先保存。';
    }
    function close(){
      if(d.open)d.close();
      d.remove();if(menu===d)menu=null;
    }
    function render(index=0){
      const rows=waiting();
      if(!rows.length)return close();
      list.replaceChildren();
      for(const [i,e] of rows.entries()){
        const f=e.frame,row=document.createElement('div');
        const part=f.duration?stamp(f.time)+' / '+stamp(f.duration):'';
        const pct=f.duration?Math.min(100,Math.max(0,100*(f.time||0)/f.duration)):0;
        row.className='cd-row';
        row.innerHTML='<button type="button" data-cut-restore="'+e.d.id+'"><i aria-hidden="true">'+icon('video')+'</i>'+
          '<span><strong>'+esc(f.name||e.title)+'</strong><small><b>'+esc(e.title)+'</b> '+esc(part)+'</small>'+
          '<small>'+esc(f.detail||'')+'</small></span>'+icon('play')+'</button>'+
          '<button type="button" data-cut-drop aria-label="关闭收起的'+esc(e.title)+'" title="关闭这份剪辑">'+icon('close')+'</button>';
        const img=row.querySelector('i');
        preview(img,f.canvas);img.style.setProperty('--done',pct+'%');
        row.firstElementChild.onclick=()=>{
          if(!valid(e))return render();
          close();resume(e);
        };
        row.lastElementChild.onclick=async()=>{
          if(!await confirmAction('关闭这份'+e.title+'？','「'+(f.name||e.title)+'」没保存的修改会丢失。原文件不受影响。','关闭剪辑'))return;
          if(!d.open||!e.at||!valid(e))return;
          e.dispose();
          if(pending&&pending.d.open&&valid(pending)){close();pending.button.click();return;}
          render(i);
        };
        list.append(row);
      }
      if(d.open)list.children[Math.min(index,rows.length-1)]?.firstElementChild.focus({preventScroll:true});
    }
    d.querySelector('[data-sl-exit]').onclick=close;
    d.addEventListener('cancel',ev=>{ev.preventDefault();close();});
    d.addEventListener('close',close,{once:true});
    d.addEventListener('keydown',ev=>{
      if(ev.key==='Escape'&&!ev.isComposing){ev.preventDefault();ev.stopPropagation();if(!ev.repeat)close();}
    });
    document.body.append(d);render();d.showModal();
    list.querySelector('button')?.focus({preventScroll:true});
  }
  function reset(){
    if(menu){menu.close();menu.remove();menu=null;}
    for(const e of [...edits.values()])e.dispose();
    for(const g of [...guards])if(g.d.isConnected)g.close();
    edits.clear();guards.clear();launcher?.remove();
  }
  function init(){
    const watch=new MutationObserver(()=>{
      if(document.body.hasAttribute('data-space-changed')||[...edits.values()].some(e=>e.owner!==owner()))reset();
    });
    for(const el of [document.body,document.documentElement])
      watch.observe(el,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
    window.addEventListener('pagehide',reset);
  }
  return {attach,guard,init,reset,reopen,sync,unsaved,notice};
})();

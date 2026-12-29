'use strict';

// Parking keeps the original DOM and history. Only an explicit save writes a
// separate copy. A native dialog's close event is delivered asynchronously.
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
  const stored=e=>e.at&&e.savedId&&window.CutDrafts?.has(e.savedId);
  const unsaved=()=>!!window.CutDrafts?.busy()||
    [...edits.values()].some(e=>valid(e)&&!stored(e)&&(e.at||e.dirty()))||
    [...guards].some(g=>g.d.isConnected&&(!edits.has(g.d.id)||!stored(edits.get(g.d.id)))&&(g.dirty()||g.busy()));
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
        const extra=edits.has(d.id)?'想下次再改，点取消，再选「收起 → 接着剪 → 存到本机」。':'';
        const ok=await confirmAction('退出'+title+'？','这次的改动会丢失，原片不会变。'+extra,'放弃改动并退出');
        if(ok&&d.open&&guards.has(g)&&!busy())close();
      }finally{asking=false;}
    }
    return {back,remove:()=>guards.delete(g)};
  }
  function sync(active=top){
    top=active?.open?active:null;
    const parked=waiting().length;
    const drafts=parked||top?0:window.CutDrafts?.count()||0;
    const n=parked||drafts;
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
    const mode=drafts?'drafts':'parked';
    if(launcher.dataset.count!==String(n)||launcher.dataset.mode!==mode){
      launcher.dataset.mode=mode;
      launcher.dataset.count=String(n);
      launcher.title=drafts?'接着剪 · '+n+' 份本机草稿':'接着剪 · '+n+' 个收起的窗口，刷新前记得存到本机';
      launcher.setAttribute('aria-label',launcher.title);
      launcher.innerHTML=icon(drafts?'folder':'scissors')+'<span>接着剪</span><b>'+n+'</b>';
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
    e.d.showModal();e.at=0;e.savedId=null;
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
      menu?.dispatchEvent(new Event('cut-drafts-changed'));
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
    if(menu)return;
    if(!waiting().length)return window.CutDrafts?.open();
    const d=menu=document.createElement('dialog');
    d.id='cutDockList';d.className='sl-sheet';d.setAttribute('aria-labelledby','cutDockTitle');
    d.innerHTML='<header><h2 id="cutDockTitle">'+icon('scissors')+'接着剪</h2>'+
      '<button type="button" data-sl-exit aria-label="关闭列表">'+icon('close')+'</button></header>'+
      '<section></section><footer>只在当前标签页保留，刷新或退出后清空。要长期留存，请先保存或导出。</footer>';
    const list=d.querySelector('section'),footer=d.querySelector('footer');
    footer.innerHTML='<span>临时收起，刷新会清空。下次还要改，请先存到本机。</span><button type="button" data-cut-shelf aria-haspopup="dialog">'+icon('folder')+'本机草稿</button>';
    footer.querySelector('button').onclick=()=>window.CutDrafts.open();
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
          '<button type="button" data-cut-store aria-haspopup="dialog"></button>'+
          '<button type="button" data-cut-drop aria-label="关闭收起的'+esc(e.title)+'" title="关闭这份剪辑">'+icon('close')+'</button>';
        const img=row.querySelector('i');
        preview(img,f.canvas);img.style.setProperty('--done',pct+'%');
        const save=row.querySelector('[data-cut-store]');
        const saved=stored(e);
        save.innerHTML=icon(saved?'check':'download')+(saved?'已存':'存到本机');
        save.title=saved?'查看本机草稿':'保存一份可继续编辑的本机草稿';
        save.setAttribute('aria-label',e.title+' · '+save.title);
        save.onclick=()=>{
          if(!valid(e))return;
          if(stored(e))return window.CutDrafts.open();
          window.CutDrafts.save(e,img.querySelector('canvas'));
        };
        row.firstElementChild.onclick=()=>{
          if(!valid(e))return render();
          close();resume(e);
        };
        row.lastElementChild.onclick=async()=>{
          const message=stored(e)?'已保存的本机草稿会保留。':'「'+(f.name||e.title)+'」没保存的修改会丢失。原文件不受影响。';
          if(!await confirmAction('关闭这份'+e.title+'？',message,'关闭剪辑'))return;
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
    d.addEventListener('cut-drafts-changed',()=>{if(d.open&&!waiting().length)close();else if(d.open)render();});
    document.body.append(d);render();d.showModal();
    list.querySelector('button')?.focus({preventScroll:true});
  }
  function reset(){
    window.CutDrafts?.reset();
    if(menu){menu.close();menu.remove();menu=null;}
    for(const e of [...edits.values()])e.dispose();
    for(const g of [...guards])if(g.d.isConnected)g.close();
    edits.clear();guards.clear();launcher?.remove();
  }
  async function launch(item){
    const id=item.tool,existing=edits.get(id),user=owner();
    if(!user||!Object.hasOwn(apps,id))throw Error('无法打开这份草稿。');
    if(existing){
      if(!existing.at)throw Error('请先关闭当前的'+existing.title+'，再打开这份草稿。');
      if(existing.savedId!==item.id){
        const yes=await confirmAction(existing.title+'还有一份收起的剪辑','为保留之前的修改，先打开收起的剪辑。关闭它后就能打开本机草稿。','先打开收起的剪辑');
        if(!yes)return;
      }
      if(valid(existing)&&existing.at){
        resume(existing);
        menu?.dispatchEvent(new Event('cut-drafts-changed'));
      }
      return;
    }
    const ctx=editVideoContext(()=>owner()===user);
    if(!ctx.valid())return;
    await window[apps[id]].open({...ctx,cutDraft:{data:item.data,files:item.files}});
  }
  function init(){
    window.CutDrafts?.init({owner,launch,changed:()=>{
      sync();menu?.dispatchEvent(new Event('cut-drafts-changed'));
    }});
    const watch=new MutationObserver(()=>{
      if(document.body.hasAttribute('data-space-changed')||[...edits.values()].some(e=>e.owner!==owner()))reset();
    });
    for(const el of [document.body,document.documentElement])
      watch.observe(el,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
    window.addEventListener('pagehide',reset);
  }
  return {attach,guard,init,reset,reopen,sync,unsaved,notice};
})();

'use strict';

// A tab remembers only the last explicit shelf interaction. Opening an unfiltered
// list or refreshing its metrics must not replace the previous search.
window.LibraryResume=(()=>{
  const key='xiaodu:library-resume:1',age=24*60*60*1000;
  const id=value=>typeof value==='string'&&/^[\w.-]{1,128}$/.test(value);
  const orders=['','updated','created','views','inquiries'];
  const filters=['','构思中','有剧本','有分镜','制作中','有成片','有旧版','已填复盘','待填复盘'];
  let timer,active;
  function notify(){
    window.dispatchEvent?.(new Event('studio-library-change'));
  }
  function reset(){
    clearTimeout(timer);
    active=null;
    try{
      if(window.sessionStorage.getItem(key)!==null){
        window.sessionStorage.removeItem(key);notify();
      }
    }catch{}
  }
  function owner(){
    if(document.body.hasAttribute('data-space-changed')){reset();return;}
    const user=state.current_user;
    if(!user)return;
    if(!id(user.id)||user.enabled===false||user.id!==workspaceIdentity()){reset();return;}
    return user.id;
  }
  function expire(at){
    clearTimeout(timer);
    timer=setTimeout(reset,Math.max(1,at+age-Date.now()));
  }
  function read(){
    const user=owner();
    if(!user)return;
    try{
      const raw=window.sessionStorage.getItem(key);
      if(!raw)return;
      const r=raw.length<4096&&JSON.parse(raw);
      if(!r||r.user!==user||!Number.isSafeInteger(r.at)||r.at>Date.now()||r.at<=Date.now()-age||
        typeof r.text!=='string'||r.text.length>100||typeof r.mode!=='string'||r.mode.length>100||
        !orders.includes(r.order)||!filters.includes(r.filter)||typeof r.pinned!=='boolean'||
        !Number.isSafeInteger(r.page)||r.page<1||!Number.isSafeInteger(r.y)||r.y<0||
        !(r.anchor===''||id(r.anchor)))return reset();
      expire(r.at);
      return r;
    }catch{reset();}
  }
  function save(value){
    const user=owner();
    if(!user)return;
    const at=Date.now();
    try{
      const first=!window.sessionStorage.getItem(key);
      window.sessionStorage.setItem(key,JSON.stringify({...value,user,at}));
      expire(at);
      if(first)notify();
    }catch{}
  }
  function attach({shelf,projects,scroll,search,filter,mode,order,pins,current,space,entries,page,status,restore,resume}){
    if(!entries().length||!space||space!==owner())return;
    const bar=shelf.querySelector('#shelfHistory'),label=shelf.querySelector('#shelfHistoryText');
    const button=shelf.querySelector('#shelfResume'),forget=shelf.querySelector('#shelfForget');
    const valid=()=>current()&&space===owner();
    const paused=()=>window.WorkPlaces?.paused?.()===true;
    // A parked library can receive delayed scroll events while another one
    // restores its focus. Only a new interaction may reclaim this tab's record.
    const token=Symbol();
    active=token;
    const activate=()=>{if(valid())active=token;};
    for(const type of ['wheel','touchstart','pointerdown','keydown'])
      shelf.addEventListener(type,activate,{passive:true,capture:true});
    const pinned=()=>pins.getAttribute('aria-pressed')==='true';
    const top=()=>{
      const edge=scroll.getBoundingClientRect().top,filters=shelf.querySelector('.shelf-filters');
      return edge+(window.getComputedStyle?.(filters).position==='sticky'?filters.offsetHeight:0);
    };
    let pending=false,ignoredY=scroll.scrollTop;
    function remember(anchor=''){
      if(!valid())return;
      pending=false;
      if(paused())return;
      active=token;
      const y=Math.max(0,Math.round(scroll.scrollTop));
      ignoredY=scroll.scrollTop;
      const value={text:search.value.slice(0,100),filter:filter.value,mode:mode.value,order:order.value,
        pinned:pinned(),anchor,page:page(),y};
      if(!anchor&&!value.text&&!value.filter&&!value.mode&&!value.order&&!value.pinned&&value.page===1&&!y)
        return reset();
      save(value);
    }
    function changed(){
      if(!paused())bar.hidden=true;
      remember();
    }
    function apply(){
      if(!valid())return;
      const last=read();
      if(!last){bar.hidden=true;search.focus();return;}
      if(status()==='loading'){
        pending=true;label.textContent='正在读取复盘，稍后恢复…';return;
      }
      pending=false;
      if(status()==='error'&&(['views','inquiries'].includes(last.order)||['已填复盘','待填复盘'].includes(last.filter))){
        label.textContent='这次筛选需要复盘数据，请先重新读取复盘。';return;
      }
      search.value=last.text;filter.value=last.filter;order.value=last.order;
      mode.value=entries().some(row=>row.mode===last.mode)?last.mode:'';
      pins.setAttribute('aria-pressed',String(last.pinned));
      restore(last.page,last.anchor);
      const target=last.anchor&&Array.from(projects.querySelectorAll('.studio-title')).find(el=>el.dataset.id===last.anchor);
      button.hidden=true;
      label.textContent=target?'已回到上次查看的作品':last.anchor?'原作品不在结果里，已恢复筛选和页码。':'已恢复上次的筛选和位置';
      if(target){
        const card=target.closest('.shelf-work');
        card.setAttribute('data-shelf-restored','');
        const r=card.getBoundingClientRect(),start=top();
        const end=scroll.getBoundingClientRect().bottom;
        // On short screens the whole poster may not fit. Keep the title in view.
        const item=r.height>end-start?target.getBoundingClientRect():r;
        scroll.scrollTop+=item.top-start-Math.max(0,(end-start-item.height)/2);
        target.focus({preventScroll:true});
      }else{
        scroll.scrollTop=last.anchor?0:last.y;
        search.focus({preventScroll:true});
      }
      ignoredY=scroll.scrollTop;
    }
    const last=read();
    if(last){
      bar.hidden=false;
      const title=entries().find(r=>r.p.id===last.anchor)?.title;
      label.textContent=['上次',title||last.text&&'搜了「'+last.text+'」'||last.filter||'浏览位置','第 '+last.page+' 页'].join(' · ');
      button.addEventListener('click',apply);
      forget.addEventListener('click',()=>{
        if(!valid())return;
        pending=false;bar.hidden=true;reset();
        ignoredY=scroll.scrollTop;search.focus({preventScroll:true});
      });
      pending=resume;
    }
    shelf.addEventListener('click',e=>{
      const row=e.target.closest('.shelf-work');
      if(row)remember(row.querySelector('.studio-title')?.dataset.id||'');
    },true);
    const onScroll=()=>{
      if(active!==token||ignoredY===scroll.scrollTop||!valid())return;
      const edge=top();
      const first=Array.from(projects.querySelectorAll('.shelf-work')).find(el=>el.getBoundingClientRect().bottom>edge+12);
      remember(scroll.scrollTop>0&&first?.querySelector('.studio-title')?.dataset.id||'');
    };
    scroll.addEventListener('scroll',onScroll,{passive:true});
    scroll.closest('dialog')?.addEventListener('close',()=>scroll.removeEventListener('scroll',onScroll),{once:true});
    return {changed,ready:()=>{if(pending&&active===token)apply();}};
  }
  if(typeof MutationObserver!=='undefined'){
    new MutationObserver(reset).observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
  }
  return {attach,reset,available:()=>Boolean(read()&&state.projects?.some(p=>!p.deleted_at&&!state.deletedProjectIds?.has(p.id)))};
})();

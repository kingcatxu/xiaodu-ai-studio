// In-project search shares the quick-jump dialog. Only the visible project's
// saved content is indexed, in memory, for the lifetime of the dialog.
window.StudioLocator=(()=>{
  'use strict';
  const norm=s=>String(s??'').normalize('NFKC').replace(/\s+/gu,' ').trim().toLowerCase();
  function numeral(s){
    if(/^\d+$/.test(s))return Number(s);
    const digit=c=>'零一二三四五六七八九'.indexOf(c);
    s=s.replace(/两/g,'二').replace(/〇/g,'零');
    if(!s.includes('十'))return Number([...s].map(digit).join(''));
    const [a,b]=s.split('十');return (a?digit(a):1)*10+(b?digit(b):0);
  }
  function query(raw,scope){
    const text=norm(raw);
    const at=/^(\d{1,3}):([0-5]?\d)(?:\.(\d{1,3}))?$/.exec(text);
    const seconds=/^(\d+(?:\.\d+)?)\s*秒$/.exec(text);
    if(at||seconds)return {time:seconds?Number(seconds[1]):Number(at[1])*60+Number(at[2])+Number('0.'+(at[3]||0))};
    const num=/^(?:第\s*|#)?([0-9]{1,4}|[零〇一二两三四五六七八九十]{1,3})\s*(镜头?|句(?:台词)?)$/.exec(text);
    if(num)return {type:num[2].startsWith('镜')?'scenes':'script',index:numeral(num[1])};
    if(/^#\d{1,4}$/.test(text)||(scope!=='all'&&/^\d{1,3}$/.test(text)))
      return {type:scope==='script'?'script':'scenes',index:Number(text.replace('#',''))};
    return {words:text?text.split(' '):[]};
  }
  function find(data,raw,scope='all'){
    const q=query(raw,scope);
    return data.filter(r=>{
      if(scope!=='all'&&scope!==r.type)return false;
      if(q.type)return r.type===q.type&&r.index===q.index;
      if(q.time!==undefined)return r.type==='scenes'&&r.start<=q.time&&q.time<r.end;
      return q.words.every(w=>r.search.includes(w));
    });
  }
  const clock=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
  function entries(p){
    const lines=simpleScriptLines(p),read=writersRoom(p)?authoredReading(p,lines).lines:lines;
    let elapsed=0;
    const shots=(p.scenes||[]).map((s,i)=>{
      const start=elapsed;
      elapsed+=Math.max(0,Number(s.duration)||0);
      const a=state.actors.find(actor=>actor.id===s.actor_id);
      const speaker=caseRole(s.actor_id)||actorDisplayName(a)||s.title||'空镜';
      const status=s.media_stale?'待更新':sceneMedia(s)?'已有视频':'待拍';
      const text=s.text||s.direction?.action||s.title||'无台词镜头';
      return {type:'scenes',id:s.id,index:i+1,start,end:elapsed,text,speaker,status,
        search:norm([speaker,a?.name,a?.role,s.title,text,s.direction?.action,status].join(' '))};
    });
    const script=read.map(({text,speaker},i)=>({type:'script',index:i+1,speaker,text,search:norm([speaker,text].join(' '))}));
    return shots.concat(script);
  }
  const title=r=>r.type==='scenes'?'第 '+r.index+' 镜':'第 '+r.index+' 句';
  function label(r){
    const head=[title(r),r.speaker].filter(Boolean).join(' · ');
    const note=r.type==='scenes'?clock(r.start)+' · '+r.status:'剧本';
    return '<button type="button" data-jump="within" data-row="'+r.type+'-'+r.index+'"><span><b>'+esc(head)+'</b><small>'+esc(note)+'</small><span>'+esc(r.text)+'</span></span></button>';
  }
  function markup(data){
    if(!data.length)return '';
    const total=type=>data.filter(r=>r.type===type).length;
    return '<div class="locate-mode" role="group" aria-label="查找范围">'+[['all','全部'],['scenes','分镜'],['script','台词']].filter(([type])=>type==='all'||total(type))
      .map(([type,name])=>'<button type="button" data-locate="'+type+'">'+name+(type==='all'?'':' '+total(type))+'</button>').join('')+'</div>';
  }
  function reveal(node){
    const view=document.querySelector('.creative-canvas-content');
    if(!node||!view)return;
    for(const row of view.querySelectorAll('.is-located'))row.classList.remove('is-located');
    node.classList.add('is-located');
    const rect=node.getBoundingClientRect(),box=view.getBoundingClientRect();
    view.scrollTop+=rect.top-box.top-Math.max(8,(box.height-rect.height)/2);
    if(!node.hasAttribute('tabindex'))node.tabIndex=-1;
    node.focus({preventScroll:true});
  }
  function open(row,pid){
    if(!row||state.view!=='create'||state.project?.id!==pid||state.advancedEditor)return toast('作品已切换，请在当前作品里重新查找。');
    const current=entries(state.project).find(r=>r.type===row.type&&(r.type==='scenes'?r.id===row.id:r.index===row.index));
    if(!current||current.speaker!==row.speaker||current.text!==row.text)return toast('内容有变化，请重新查找。');
    window.StudioLayout?.panel('canvas');
    if(row.type==='scenes')return jumpDeskScene(row.id);
    state.chatResultView='script';refreshChatFragments();
    const node=document.querySelector('.creative-document [data-reading-row="'+row.index+'"]');
    if(node)reveal(node);else toast('当前正在显示另一版草稿，请等稿件同步后再查找。');
  }
  return {entries,find,label,markup,open,reveal};
})();

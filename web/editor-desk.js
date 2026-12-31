// Small view helpers. The project and the signed-in space remain the source of truth.
window.EditorDesk=(()=>{
  'use strict';
  const groups={
    write:['speech-edit','openings','rework','script-board','post-table','brand-colors'],
    make:['replay-studio','wall','record','voice-lab','finder','quiet','media-sets'],
    deliver:['plan-board','caption-lab','notes','cover','package','content-calendar']
  };
  function filters(){
    const tabs=[['all','全部'],['write','写稿'],['make','拍剪'],['deliver','发布']];
    return '<div class="ed-filters" role="group" aria-label="按用途找工具">'+tabs.map(([id,name])=>
      '<button type="button" data-action="tool-category" data-id="'+id+'" aria-pressed="'+(id==='all')+'">'+name+'</button>').join('')+'</div>';
  }
  function filter(button){
    const shell=button.closest('.launcher'),id=button.dataset.id;
    if(!shell||id!=='all'&&!Object.hasOwn(groups,id))return;
    for(const b of shell.querySelectorAll('[data-action=tool-category]'))b.setAttribute('aria-pressed',String(b===button));
    for(const b of shell.querySelectorAll('nav [data-tool]')){
      b.hidden=id!=='all'&&!groups[id].includes(b.dataset.tool);
    }
    shell.classList.toggle('ed-filtered',id!=='all');
  }
  function metrics(lines){
    const people=new Map();
    let duration=0;
    const rows=lines.map(({text,speaker},index)=>{
      const words=String(text||'').trim(),name=String(speaker||'主讲');
      const len=Array.from(words.replace(/[\s\p{P}]/gu,'')).length;
      const time=Math.max(.65,len/4.6+.18*(words.match(/[，。！？；,.?!…]/gu)||[]).length);
      if(!people.has(name))people.set(name,people.size%5);
      const item={index,name,time,tone:people.get(name),start:duration,words};
      duration+=time;
      return item;
    });
    return {rows,seconds:Math.round(duration*10)/10};
  }
  function track(lines,esc,context,icon){
    if(!lines?.length)return '';
    const {rows,seconds}=metrics(lines);
    const cells=rows.map(({index,name,time,tone,start,words})=>{
      const nameText='第 '+(index+1)+' 句 · '+name+' · 约 '+Number(start.toFixed(1))+' 秒开始　'+Array.from(words).slice(0,78).join('');
      return '<button type="button" data-action="jump-line" data-id="'+(index+1)+'" class="ed-voice-'+tone+'" style="flex-grow:'+time.toFixed(2)+'" title="'+esc(nameText)+'" aria-label="'+esc(nameText)+'"><i></i></button>';
    }).join('');
    return '<section class="ed-pulse" aria-label="台词节奏">'+
      '<div class="ed-lead"><strong>台词节奏</strong><span>'+rows.length+' 句 · 试读约 '+seconds+' 秒</span>'+
      '<button type="button" data-action="moments" aria-haspopup="dialog" '+context+'>'+icon('scissors')+'挑片段</button></div>'+
      '<div class="ed-track" role="group" aria-label="按说话人分色，点色条定位台词">'+cells+'</div>'+
      '<p class="ed-line">每格一句，越长说得越久。点一下找原句。</p></section>';
  }
  function point(button){
    const doc=button.closest('.creative-document'),n=Number(button.dataset.id);
    const row=doc?.querySelector('[data-reading-row="'+n+'"]');
    if(!row)return;
    for(const chosen of doc.querySelectorAll('.ed-selected'))chosen.classList.remove('ed-selected');
    row.classList.add('ed-selected');button.classList.add('ed-selected');
    if(!row.hasAttribute('tabindex'))row.tabIndex=-1;
    row.focus({preventScroll:true});
    row.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});
    const hint=doc.querySelector('.ed-line');
    if(hint)hint.textContent=button.title;
  }
  // Preview without committing a jump, including keyboard-only navigation.
  function hint(e){
    const b=e.target.closest?.('.ed-track [data-action=jump-line]');
    if(!b)return;
    const panel=b.closest('.ed-pulse');
    panel.querySelector('.ed-line').textContent=b.title;
  }
  if(typeof document!=='undefined'){
    document.addEventListener('focusin',hint);
    document.addEventListener('pointerover',hint);
  }
  return {groups,metrics,track,point,filters,filter};
})();

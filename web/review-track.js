// The parent owns playback and edits. This view only derives positions and sends
// user-initiated jumps back to the parent, never changes a note or stores text.
window.XiaoduReviewTrack=(()=>{
  'use strict';

  const norm=value=>String(value??'').normalize('NFKC').trim().toLowerCase();
  const pad=n=>String(n).padStart(2,'0');
  const clock=ms=>(ms>=3600000?Math.floor(ms/3600000)+':':'')+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0');
  const stamp=(n,timed)=>timed?clock(n.start):'第 '+(n.row+1)+' 句';
  const position=(n,timed)=>timed?n.start:n.row;
  const valid=n=>Number.isSafeInteger(n)&&n>=0;

  function transcript(data,timed,film){
    const {cues,rows}=data;
    const withCues=timed&&cues.length>0;
    // Repeated or trimmed video lines don't necessarily align to script rows.
    const aligned=withCues&&cues.length===rows.length&&cues.every((c,i)=>norm(c.text)===norm(rows[i].text));
    const entries=(withCues?cues:rows).map((c,i)=>{
      const speaker=(aligned?rows[i].speaker:c.speaker)||'';
      const label=withCues?clock(c.start):'第 '+(i+1)+' 句';
      return {i,label,speaker,text:c.text,search:norm([c.text,speaker,label].join(' '))};
    });
    const source=!withCues?(timed?'无字幕时间，台词仅供对照':'按台词顺序') :
      (!film||data.estimated?'稿件估时，需核对':'字幕时间');
    return {entries,source,seekable:withCues||!timed};
  }
  function match(entries,query){
    const words=norm(query).split(/\s+/u).filter(Boolean);
    return words.length?entries.filter(c=>words.every(w=>c.search.includes(w))):entries;
  }
  // Intervals are half-open just as they are in the note detail and export.
  function pending(data,timed,items){
    const open=items.filter(n=>!n.done);
    if(!timed){
      const counts=data.rows.map(()=>0);
      for(const n of open)if(valid(n.row)&&n.row<counts.length)counts[n.row]++;
      return counts;
    }
    return data.cues.map(c=>open.reduce((sum,n)=>sum+Number(valid(n.start)&&n.start<c.end&&
      (n.end==null?n.start>=c.start:n.end>c.start)),0));
  }
  function extent(data,timed,duration,items){
    if(!timed)return Math.max(0,data.rows.length-1);
    if(valid(duration)&&duration>0)return duration;
    let end=0;
    for(const c of data.cues)end=Math.max(end,c.end);
    for(const n of items)if(valid(n.start))end=Math.max(end,n.end??n.start);
    return end;
  }
  // Only group the hit targets. Exact note marks and timestamps are preserved.
  function clusters(items,timed,end,width){
    const points=items.filter(n=>valid(position(n,timed))&&position(n,timed)<=end)
      .sort((a,b)=>position(a,timed)-position(b,timed));
    const groups=[];
    for(const n of points){
      const ratio=end?position(n,timed)/end:0;
      const x=Math.max(16,Math.min(width-16,ratio*width));
      let last=groups.at(-1);
      if(!last||x-last.x>=32){last={x,notes:[]};groups.push(last);}
      last.notes.push(n);
    }
    return groups;
  }

  function mount({panel,rail,data,timed,film,onLine,onSeek,onNote}){
    const {entries,seekable,source}=transcript(data,timed,film);
    let items=[],end=0,counts=[],follow=true,active=-1,value=0,width=-1,disposed=false;
    const el=(tag,cls,text)=>{
      const node=document.createElement(tag);
      node.className=cls;
      if(text!=null)node.textContent=text;
      if(tag==='button')node.type='button';
      return node;
    };
    const root=el('div','rt-panel'),tools=el('div','rt-tools'),search=el('input','rt-search');
    search.type='search';search.placeholder='搜台词或角色';search.autocomplete='off';
    search.setAttribute('aria-label','搜索台词或角色');
    const toggle=el('button','rt-follow','跟随播放');
    toggle.hidden=!film||!seekable;
    toggle.setAttribute('aria-pressed','true');
    const info=el('div','rt-info'),total=el('small','rt-total');
    total.setAttribute('role','status');
    const list=el('div','rt-list');
    tools.append(search,toggle);info.append(el('small','rt-source',source),total);
    root.append(tools,info,list);panel.replaceChildren(root);
    tools.hidden=info.hidden=!entries.length;
    const buttons=new Map();

    function reveal(){
      const row=buttons.get(active);
      if(disposed||!row||!list.clientHeight)return;
      const a=list.getBoundingClientRect(),b=row.getBoundingClientRect();
      if(b.top<a.top||b.bottom>a.bottom)list.scrollTop+=b.top-a.top-Math.max(0,(a.height-b.height)/2);
    }
    function setFollow(on){
      follow=on;toggle.setAttribute('aria-pressed',String(on));
      if(on)reveal();
    }
    toggle.onclick=()=>setFollow(!follow);
    function browse(){
      if(!toggle.hidden&&follow)setFollow(false);
    }
    list.addEventListener('wheel',browse,{passive:true});
    list.addEventListener('touchmove',browse,{passive:true});
    function showLines(){
      const rows=match(entries,search.value);
      total.textContent=(rows.length===entries.length?'共 '+entries.length:rows.length+' / '+entries.length)+' 句';
      buttons.clear();list.replaceChildren();
      if(!rows.length){
        list.append(el('p','rt-empty',entries.length?'没找到这句，换个词试试。':'这一版还没有台词。'));
        return;
      }
      const fragment=document.createDocumentFragment();
      for(const {i,label,speaker,text} of rows){
        const line=el(seekable?'button':'article','rt-line');
        const meta=el('span','rt-meta');
        meta.append(el('span','rt-label',label));
        if(speaker)meta.append(el('span','rt-person',speaker));
        if(counts[i])meta.append(el('span','rt-pending',counts[i]+' 待改'));
        line.append(meta,el('span','rt-text',text));
        line.dataset.index=String(i);
        if(active===i)line.setAttribute('aria-current','true');
        if(seekable)line.onclick=()=>{if(!disposed)onLine(i);};
        buttons.set(i,line);fragment.append(line);
      }
      list.append(fragment);
    }
    search.oninput=()=>{showLines();list.scrollTop=0;};
    list.addEventListener('keydown',e=>{
      if(['PageUp','PageDown','ArrowDown','ArrowUp','Home','End'].includes(e.key))browse();
      const button=e.target.closest('button.rt-line');
      if(!button||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      const next=e.key==='ArrowDown'?button.nextElementSibling:e.key==='ArrowUp'?button.previousElementSibling:
        e.key==='Home'?list.firstElementChild:list.lastElementChild;
      next?.focus();
    });

    const strip=el('div','rt-strip'),track=el('div','rt-track'),bar=el('input','rt-bar');
    bar.type='range';bar.min='0';bar.step='1';
    bar.setAttribute('aria-label',timed?'按时间定位':'按句定位');
    const scale=el('div','rt-scale'),tail=el('span','rt-tail');
    const summary=el('span','rt-summary');
    scale.append(summary,tail);
    const flags=el('div','rt-flags'),ticks=el('div','rt-ticks'),picker=el('div','rt-picker');
    ticks.setAttribute('aria-hidden','true');
    picker.hidden=true;
    track.append(bar,ticks);
    strip.append(flags,track,scale,picker);
    rail.replaceChildren(strip);
    const display=n=>timed?clock(n):'第 '+(n+1)+' 句';
    const labelFor=n=>stamp(n,timed)+(n.end!=null?' – '+clock(n.end):'')+' · '+(n.done?'已处理':'待改')+' · '+n.text;
    const visibleItems=()=>items.filter(n=>valid(position(n,timed))&&position(n,timed)<=end);
    let opener;
    function dismiss(restore=false){
      picker.hidden=true;picker.replaceChildren();
      if(opener){
        opener.setAttribute('aria-expanded','false');
        if(restore)opener.focus({preventScroll:true});
        opener=null;
      }
    }
    function mark(n){if(!disposed)onNote(n);}
    function choose(button,notes){
      const again=opener===button;
      dismiss();if(again)return;
      if(notes.length===1)return mark(notes[0]);
      opener=button;button.setAttribute('aria-expanded','true');
      for(const n of notes){
        const pick=el('button','rt-choice',labelFor(n));
        pick.onclick=()=>{dismiss(true);mark(n);};
        picker.append(pick);
      }
      picker.hidden=false;
      picker.firstElementChild.focus({preventScroll:true});
    }
    strip.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!picker.hidden){
        e.preventDefault();e.stopPropagation();dismiss(true);
      }
    });
    function layout(){
      const w=flags.clientWidth;
      if(!w||disposed||w===width)return;
      width=w;dismiss();flags.replaceChildren();
      for(const group of clusters(items,timed,end,w)){
        const {notes}=group,first=notes[0],multi=notes.length>1;
        const button=el('button','rt-marker');
        button.style.left=group.x+'px';
        button.dataset.done=String(notes.every(n=>n.done));
        const text=multi?stamp(first,timed)+' 附近有 '+notes.length+' 条笔记，展开选择':labelFor(first);
        button.title=text;
        button.setAttribute('aria-label',text);
        if(multi)button.setAttribute('aria-expanded','false');
        button.append(el('span','rt-dot',multi?notes.length:''));
        button.onclick=()=>choose(button,notes);
        flags.append(button);
      }
    }
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(layout):null;
    observer?.observe(flags);
    function paintPosition(){
      const pos=Math.min(value,end);
      bar.value=String(pos);bar.setAttribute('aria-valuetext',display(pos));
      strip.style.setProperty('--rt-progress',(end?pos*100/end:0)+'%');
    }
    function jump(target){
      if(disposed)return;
      dismiss();
      if(timed)onSeek(target);else onLine(target);
      // Parent can decline a jump, for example to protect an unfinished edit.
      paintPosition();
    }
    bar.oninput=()=>jump(bar.valueAsNumber);
    bar.onkeydown=e=>{
      if(!timed||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      const direction=e.key==='ArrowLeft'||e.key==='ArrowDown'?-1:1;
      jump(Math.max(0,Math.min(end,Number(bar.value)+direction*(e.shiftKey?1000:100))));
    };
    function locate(ms,row){
      if(disposed)return;
      const pos=timed?ms:row;
      if(valid(pos)){value=pos;paintPosition();}
      const i=Number.isInteger(row)?row:timed?data.cues.findIndex(c=>c.start<=ms&&c.end>ms):-1;
      if(i===active)return;
      buttons.get(active)?.removeAttribute('aria-current');
      active=i;buttons.get(i)?.setAttribute('aria-current','true');
      if(follow&&document.activeElement!==search&&!list.contains(document.activeElement))reveal();
    }
    let priorItems,priorDuration;
    function sync({items:next=[],duration=null}={}){
      if(disposed)return;
      if(next===priorItems&&duration===priorDuration){layout();return;}
      priorItems=items=next;priorDuration=duration;
      end=extent(data,timed,duration,items);
      const nextCounts=pending(data,timed,items);
      if(!list.childElementCount||nextCounts.some((c,i)=>counts[i]!==c)){
        counts=nextCounts;const scroll=list.scrollTop;
        const focused=document.activeElement?.closest?.('.rt-line');
        showLines();list.scrollTop=scroll;
        if(focused&&focused.parentNode==null)buttons.get(Number(focused.dataset.index))?.focus({preventScroll:true});
      }
      const selected=visibleItems();
      strip.hidden=!end&&!selected.length;
      bar.disabled=!end;bar.max=String(end||1);
      flags.hidden=!selected.length;
      const mode=timed?(film?'成片':'稿件估时'):'按句';
      const open=selected.filter(n=>!n.done).length;
      summary.textContent=mode+(selected.length?' · '+selected.length+' 条笔记 · '+open+' 待改':'');
      tail.textContent=timed?clock(end):'共 '+(end+1)+' 句';
      ticks.replaceChildren();
      for(const n of selected){
        const tick=el('span','rt-tick');
        tick.style.left=(end?position(n,timed)*100/end:0)+'%';
        tick.dataset.done=String(n.done);
        if(timed&&end&&n.end!=null)tick.style.width=((Math.min(end,n.end)-n.start)*100/end)+'%';
        ticks.append(tick);
      }
      width=-1;layout();paintPosition();
    }
    function dispose(){
      disposed=true;observer?.disconnect();dismiss();buttons.clear();root.remove();strip.remove();
    }
    sync();
    return {locate,sync,reveal,dispose};
  }
  return {transcript,match,pending,extent,clusters,mount};
})();

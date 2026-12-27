// Scheduled dates are local calendar dates. This tool never posts to a platform.
window.ContentCalendar=(()=>{
  'use strict';
  const stages={idea:'想法',draft:'制作中',ready:'待发布',published:'已发布'};
  const kinds={video:'视频',post:'图文'};
  const week=['一','二','三','四','五','六','日'];
  const pad=n=>String(n).padStart(2,'0');
  const dateKey=d=>String(d.getFullYear()).padStart(4,'0')+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const fromKey=value=>new Date(value+'T12:00:00');
  function addDays(value,count){
    const d=fromKey(value);d.setDate(d.getDate()+count);return dateKey(d);
  }
  function monthStart(value,offset=0){
    const d=fromKey(value);d.setDate(1);d.setMonth(d.getMonth()+offset);return dateKey(d);
  }
  function dates(value){
    const first=monthStart(value),start=addDays(first,-((fromKey(first).getDay()+6)%7));
    const last=fromKey(first);last.setMonth(last.getMonth()+1,0);
    const count=Math.ceil((last.getDate()+(fromKey(first).getDay()+6)%7)/7)*7;
    return Array.from({length:count},(_,i)=>addDays(start,i));
  }
  const displayDate=d=>d?Number(d.slice(5,7))+' 月 '+Number(d.slice(8))+' 日 · 周'+week[(fromKey(d).getDay()+6)%7]:'未排期';
  const blank=()=>({title:'',brief:'',kind:'video',status:'idea',date:'',time:'',source_id:''});
  const values=row=>Object.fromEntries(Object.keys(blank()).map(k=>[k,row[k]||'']));
  const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().trim();
  function filtered(items,{term='',kind='',stage='',view='month'}={}){
    const words=normalize(term).split(/\s+/);
    return items.filter(r=>Boolean(r.deleted_at)===(view==='trash')&&
      (view!=='inbox'||!r.date)&&(!kind||r.kind===kind)&&(!stage||r.status===stage)&&
      words.every(w=>normalize([r.title,r.brief,r.date,r.time,stages[r.status],kinds[r.kind]].join(' ')).includes(w)))
      .sort((a,b)=>view==='trash'?b.deleted_at.localeCompare(a.deleted_at):
        Number(!a.date)-Number(!b.date)||a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||b.updated_at.localeCompare(a.updated_at));
  }
  function validate(r){
    if(!r.title.trim()||r.title.length>80)return '请写 1 到 80 字的标题。';
    if(r.brief.length>2000)return '创作要求超过 2000 字，请先精简。';
    if(r.date&&(!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||dateKey(fromKey(r.date))!==r.date||r.date<'0001-01-01'||r.date>'9999-12-31'))return '请检查日期。';
    if(r.time&&(!r.date||!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)))return '请先选择日期，再填写时间。';
    return '';
  }
  function writingText(r){
    const text=r.brief.trim();
    return text.startsWith(r.title)||!text?(text||r.title):r.title+'\n\n'+text;
  }
  // Fold by UTF-8 byte length, never through a Unicode code point.
  function calendarText(items,now=new Date()){
    const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
    const escape=s=>s.replaceAll('\\','\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,m=>'\\'+m);
    const output=['BEGIN:VCALENDAR','PRODID:-//Xiaodu//Content Calendar//ZH','VERSION:2.0','CALSCALE:GREGORIAN'];
    const encoder=new TextEncoder();
    for(const row of items){
      if(!row.date||row.deleted_at)continue;
      const date=row.date.replaceAll('-','');
      output.push('BEGIN:VEVENT','UID:'+row.id+'@xiaodu.zidutax.com','DTSTAMP:'+stamp,'SEQUENCE:'+row.revision,
        row.time?'DTSTART:'+date+'T'+row.time.replace(':','')+'00':'DTSTART;VALUE=DATE:'+date,
        'SUMMARY:'+escape('['+kinds[row.kind]+'] '+row.title),'DESCRIPTION:'+escape(row.brief),'END:VEVENT');
    }
    output.push('END:VCALENDAR');
    return output.map(s=>{
      let result='',bytes=0;
      for(const c of s){
        const n=encoder.encode(c).length;
        if(bytes+n>75){result+='\r\n ';bytes=1;}
        result+=c;bytes+=n;
      }
      return result;
    }).join('\r\n')+'\r\n';
  }
  const periods={'':'所有日期',late:'已过期',today:'今天',week:'今起七天',open:'未排期'};
  function boardPeriod(rows,period,today){
    const until=addDays(today,6);
    return rows.filter(r=>{
      if(r.deleted_at)return false;
      if(period==='late')return r.status!=='published'&&!!r.date&&r.date<today;
      if(period==='today')return r.date===today;
      if(period==='week')return r.date>=today&&r.date<=until;
      if(period==='open')return !r.date;
      return true;
    });
  }
  // Check the complete workspace calendar, including plans hidden by the user's filters.
  function nextOpenDay(rows,today){
    const taken=new Set(rows.filter(r=>r.date&&!r.deleted_at).map(r=>r.date));
    let day=today;
    while(taken.has(day)&&day<'9999-12-31')day=addDays(day,1);
    return taken.has(day)?'':day;
  }
  function boardChange(item,attrs){
    if(!item||item.deleted_at)return;
    if(Object.hasOwn(attrs,'status')){
      if(item.status===attrs.status||!Object.hasOwn(stages,attrs.status))return;
      return {patch:{status:attrs.status},revert:{status:item.status}};
    }
    if(!Object.hasOwn(attrs,'date'))return;
    const date=attrs.date,time=date?(attrs.time??item.time):'';
    if((date===item.date&&time===item.time)||validate({...item,date,time}))return;
    return {patch:{date,time},revert:{date:item.date,time:item.time}};
  }
  function open(ctx){
    if(!ctx.valid())return;
    if(document.getElementById('planner'))throw Error('日历已在下层打开，关闭当前窗口就能回去。');
    const {esc,icon,api,ask}=ctx;
    const dialog=document.createElement('dialog');
    dialog.id='planner';dialog.setAttribute('aria-labelledby','plTitle');
    document.body.append(dialog);
    const q=s=>dialog.querySelector(s),all=s=>[...dialog.querySelectorAll(s)];
    const today=dateKey(new Date());
    let activeLane='',period='',limits={},undo=null;
    let selected=today,view=ctx.view==='flow'?'flow':'month',mode='board',kind='',stage='',term='',page=0;
    let records=[],sources=[],sourceError=false,busy=false,draft=null,original='',conflict=false;
    let ideaText='',ideas=[],ideasText='',ideaDirty=false,ideaIndex=-1,returnMode='board';
    const live=()=>dialog.open&&ctx.valid();
    const check=()=>{if(!live())throw Error('空间已切换，请重新打开内容日历。');};
    const changed=()=>mode==='edit'&&JSON.stringify(values(draft))!==original;
    const row=id=>records.find(r=>r.id===id);
    const btn=(action,label,img='',props='')=>'<button type="button" data-pl="'+action+'" '+props+
      (['make','source','arrange'].includes(action)?' aria-haspopup="dialog"':'')+'>'+(img?icon(img):'')+label+'</button>';
    const tool=(action,label,img)=>btn(action,'',img,'class="pl-icon" aria-label="'+label+'" title="'+label+'"');
    const option=(id,name,value)=>'<option value="'+esc(id)+'"'+(id===value?' selected':'')+'>'+esc(name)+'</option>';
    const options=(dict,value)=>Object.entries(dict).map(([k,t])=>option(k,t,value)).join('');
    const attr=id=>'data-id="'+esc(id)+'"';
    const notice=(text,bad=false)=>{
      const n=q('#plNotice');if(!n)return;
      n.hidden=!text;n.classList.toggle('warning',bad);n.textContent=text;
    };
    function frame(title,actions,body){
      dialog.dataset.page=mode;
      dialog.innerHTML='<header class="pl-top">'+(mode==='board'?'<i>'+icon('calendar')+'</i>':tool('back','返回','chevron-right'))+
        '<h1 id="plTitle" tabindex="-1">'+title+'</h1><div class="pl-actions">'+actions+'</div>'+tool('close','关闭日历','close')+'</header>'+
        '<div id="plNotice" role="status" hidden></div><div id="plBody">'+body+'</div><div id="plWait" role="status" hidden></div>';
      q('#plTitle').focus({preventScroll:true});
    }
    async function run(label,fn){
      if(busy||!live())return;
      busy=true;
      const wait=q('#plWait'),locked=all('.pl-top,#plBody'),focus=document.activeElement;
      for(const el of locked)el.inert=true;
      wait.textContent=label;wait.hidden=false;
      try{await fn();}
      catch(e){if(live())notice(e.name==='TimeoutError'?'没有及时收到结果，请刷新核对后再决定是否重试。':e.message,true);}
      finally{
        busy=false;wait.hidden=true;for(const el of locked)el.inert=false;
        if(live()&&focus?.isConnected&&dialog.contains(focus)&&!dialog.contains(document.activeElement))focus.focus({preventScroll:true});
      }
    }
    const group=()=>filtered(records,{view,term,stage,kind});
    const badge=r=>'<span class="pl-badge" data-stage="'+r.status+'">'+stages[r.status]+'</span>';
    function card(r){
      const deleted=!!r.deleted_at;
      return '<article data-kind="'+r.kind+'" '+(!deleted?'draggable="true" data-drag="'+esc(r.id)+'"':'')+'>'+
        '<div class="pl-meta"><b>'+icon(r.kind==='post'?'image':'video')+kinds[r.kind]+'</b>'+
        '<time>'+esc(r.date?((view==='month'?'':r.date+' ')+(r.time||(view==='month'?'全天':''))):'未排期')+'</time>'+badge(r)+'</div>'+
        '<h3>'+esc(r.title)+'</h3>'+(r.brief?'<p>'+esc(r.brief)+'</p>':'')+
        (r.source_id?'<small>'+icon('file')+esc(sources.find(s=>s.id===r.source_id)?.title||(sourceError?'作品暂未加载':'关联作品不可用'))+'</small>':'')+
        '<div class="pl-card-actions">'+(deleted?btn('restore','恢复计划','history',attr(r.id)):
        btn('edit','编辑','edit',attr(r.id))+
        (r.source_id&&sources.some(s=>s.id===r.source_id)?btn('source','看原作','',attr(r.id)):'')+
        (r.kind==='video'&&r.brief?btn('arrange','原稿分镜','',attr(r.id)):'')+
        btn('make',r.kind==='video'?'写视频稿':'做图文','forward',attr(r.id)))+'</div></article>';
    }
    const laneIds=Object.keys(stages);
    const menuDay=d=>d?(d===today?'今天':d===addDays(today,1)?'明天':(d.slice(0,4)!==today.slice(0,4)?d.slice(0,4)+' 年 ':'')+Number(d.slice(5,7))+' 月 '+Number(d.slice(8))+' 日'):'未排期';
    const inBoard=()=>boardPeriod(group(),period,today);
    function boardCard(r){
      const late=r.date&&r.date<today&&r.status!=='published';
      const props=attr(r.id),source=sources.find(t=>t.id===r.source_id);
      const date=btn('quick',esc(menuDay(r.date)+(r.time?' '+r.time:'')),'calendar',props+' class="pf-date'+(late?' is-late':'')+
        '" aria-expanded="false" aria-label="'+esc('调整日期，'+(late?'已过期，':'')+menuDay(r.date)+' '+r.time)+'"');
      return '<article class="pf-card" data-kind="'+r.kind+'" draggable="true" data-drag="'+esc(r.id)+'">'+
        '<div class="pl-meta"><b>'+icon(r.kind==='post'?'image':'video')+kinds[r.kind]+'</b>'+
        (late?'<em>已过期</em>':'')+btn('edit','','edit',props+' class="pl-icon" aria-label="编辑计划" title="编辑计划"')+'</div>'+
        '<h3>'+btn('edit',esc(r.title),'',props+' class="pf-name" title="'+esc(r.title)+'"')+'</h3>'+
        (r.brief?'<p>'+esc(r.brief)+'</p>':'')+
        (source?btn('source','<span>'+esc(source.title)+'</span>','file',props+' class="pf-source" title="'+esc('看原作 · '+source.title)+'"'):'')+
        '<div class="pf-line">'+date+btn('shift','移到'+icon('chevron-right'),'',props+' aria-label="移动到其他进度" aria-expanded="false"')+'</div>'+
        '<div class="pf-quick" hidden></div>'+
        '<div class="pf-write">'+(r.kind==='video'&&r.brief?btn('arrange','原稿分镜','',props):'')+
          btn('make',r.kind==='video'?'写视频稿':'做图文','forward',props)+'</div></article>';
    }
    function quick(b,item){
      const expanded=b.getAttribute('aria-expanded')==='true';
      fold();
      if(expanded||!item||item.deleted_at)return;
      const target=b.closest('article').querySelector('.pf-quick'),props=attr(item.id);
      if(b.dataset.pl==='shift'){
        target.innerHTML='<strong>移到哪一步？</strong>'+laneIds.map(id=>btn('status',stages[id],'',props+' data-to="'+id+'"'+(id===item.status?' disabled':''))).join('');
      }else{
        const free=nextOpenDay(records,today),tomorrow=addDays(today,1);
        const when=(d,label)=>btn('slot',label,'',props+' data-to="'+d+'"'+(d===item.date?' disabled':''));
        target.innerHTML='<strong>改日期'+(item.time?' · 保留 '+esc(item.time):'')+'</strong>'+
          when(today,'今天')+when(tomorrow,'明天')+
          (free?'<div class="pf-slot">'+when(free,'最早空档 · '+menuDay(free))+'</div>':'')+
          (item.date?when('',item.time?'清空日期和时间':'暂不排期'):'')+btn('edit','自选日期和时间','',props);
      }
      target.hidden=false;b.setAttribute('aria-expanded','true');
      target.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
      target.scrollIntoView({block:'nearest'});
    }
    function fold(refocus=false){
      const b=q('.pf-card [aria-expanded=true]');
      if(!b)return false;
      b.setAttribute('aria-expanded','false');
      const slot=b.closest('article').querySelector('.pf-quick');
      slot.hidden=true;slot.replaceChildren();
      if(refocus)b.focus();
      return true;
    }
    function flow(main,clear){
      const items=inBoard(),byLane=Object.fromEntries(laneIds.map(k=>[k,items.filter(r=>r.status===k)]));
      if(!activeLane)activeLane=laneIds.find(k=>byLane[k].length)||(records.length?'idea':'');
      const chosen=activeLane||'idea';
      const free=nextOpenDay(records,today);
      if(undo&&row(undo.id)?.revision!==undo.revision)undo=null;
      const segment=k=>'<i></i>'+stages[k]+'<b>'+byLane[k].length+'</b>';
      main.innerHTML='<div class="pf-info"><span><b>'+items.length+'</b> 条选题</span>'+
        (free?'<span>最早空档 <b>'+menuDay(free)+'</b></span>':'')+
        (clear||period?btn('clear','清空筛选'):'')+
        (undo?btn('undo','撤销上一步','history','title="'+esc('撤销对「'+row(undo.id).title+'」的快速修改')+'"'):'')+
        '<small>可拖到另一栏，或点「移到」。只记进度，不会自动发布。</small></div>'+
        '<nav class="pf-tabs" aria-label="看板进度">'+laneIds.map(k=>btn('lane',segment(k),'',attr(k)+' data-bucket="'+k+'" aria-pressed="'+(k===chosen)+'"')).join('')+'</nav>'+
        '<div class="pf-grid">'+laneIds.map(k=>{
          const lane=byLane[k],limit=limits[k]||16;
          const add=btn('in-lane','','plus',attr(k)+' aria-label="在'+stages[k]+'新建计划" title="新建计划"');
          return '<section data-lane="'+k+'" data-bucket="'+k+'" class="pf-lane'+(k===chosen?' chosen':'')+'" aria-label="'+stages[k]+'">'+
            '<header><h2>'+segment(k)+'</h2>'+add+'</header><div class="pf-deck">'+lane.slice(0,limit).map(boardCard).join('')+
            (lane.length>limit?btn('reveal','再看 '+Math.min(16,lane.length-limit)+' 条','',attr(k)):btn('in-lane',lane.length?'添加选题':'添加'+stages[k]+'选题','plus',attr(k)))+
            '</div></section>';
        }).join('')+'</div>';
    }
    function locate(item){
      activeLane=item.status;
      const found=inBoard().filter(t=>t.status===activeLane).findIndex(t=>t.id===item.id);
      limits[activeLane]=Math.max(limits[activeLane]||16,found+1);
      const scroll=all('[data-lane] .pf-deck').map(s=>s.scrollTop);
      board();
      all('[data-lane] .pf-deck').forEach((s,i)=>{s.scrollTop=scroll[i]||0;});
      const card=all('[data-drag]').find(el=>el.dataset.drag===item.id);
      if(card){
        card.classList.add('pl-flash');
        card.querySelector('.pf-name').focus({preventScroll:true});
        card.scrollIntoView({block:'nearest'});
      }
      return !!card;
    }
    async function updateFlow(id,attrs,reverting=false){
      if(busy||!live()||mode!=='board'||view!=='flow')return;
      const r=row(id),change=boardChange(r,attrs);
      if(!change)return;
      if(reverting&&undo?.revision!==r.revision)return notice('进度有变化，请刷新核对。',true);
      await run('正在保存计划…',async()=>{
        const saved=await mutate(r,'edit',change.patch);
        undo=reverting?null:{id,revision:saved.revision,revert:change.revert};
        const shown=locate(saved);
        const message=reverting?'已撤销上次快速修改。':change.patch.status?
          '已移到「'+stages[saved.status]+'」。'+(saved.status==='published'?'没有向平台发出内容。':''):
          (saved.date?'已排在 '+menuDay(saved.date)+(saved.time?' '+saved.time:'')+'。':'已移除排期。');
        notice(message+(shown?'':'当前筛选已隐藏这条选题。'));
      });
    }
    function board(){
      mode='board';draft=null;ideaIndex=-1;
      frame('内容日历',tool('refresh','刷新计划','refresh')+btn('ideas','AI 想选题','spark')+btn('new','新计划','plus','class="pl-primary"'),
        '<div class="pl-filters"><nav aria-label="计划分类">'+
          Object.entries({month:'日历',flow:'看板',all:'全部',inbox:'未排期',trash:'已删除'}).map(([k,v])=>btn('view',v+'<span></span>','',attr(k))).join('')+
          '</nav><div class="pl-search"><label>'+icon('search')+'<input id="plFind" aria-label="搜索计划" placeholder="搜标题或内容" type="search" value="'+esc(term)+'"></label>'+
          '<select id="plKind" aria-label="筛选形式">'+options({'':'全部形式',...kinds},kind)+'</select>'+
          '<select id="plStage" aria-label="筛选状态">'+options({'':'全部状态',...stages},stage)+'</select>'+
          '<select hidden id="plPeriod" aria-label="筛选日期">'+options(periods,period)+'</select></div></div>'+
        '<main id="plBoard"></main>');
      paint();
    }
    function paint(){
      const main=q('#plBoard');if(!main)return;
      const inFlow=view==='flow';
      main.dataset.view=view;
      q('#plStage').hidden=inFlow;q('#plPeriod').hidden=!inFlow;
      q('#plStage').value=stage;q('#plPeriod').value=period;
      q('#plTitle').textContent=inFlow?'选题看板':'内容日历';
      q('[data-pl=close]').title=inFlow?'关闭看板':'关闭日历';
      q('[data-pl=close]').setAttribute('aria-label',inFlow?'关闭看板':'关闭日历');
      const items=group(),month=selected.slice(0,7),dated=items.filter(r=>r.date.startsWith(month));
      const inbox=records.filter(r=>!r.deleted_at&&!r.date).length;
      for(const b of all('[data-pl=view]')){
        b.setAttribute('aria-pressed',String(b.dataset.id===view));
        b.querySelector('span').textContent=b.dataset.id==='inbox'&&inbox?' '+inbox:'';
      }
      const monthly=view==='month',current=monthly?dated.filter(r=>r.date===selected):items;
      const clear=term||stage||kind?btn('clear','清空筛选'):'';
      if(inFlow)return flow(main,clear);
      let html='';
      if(monthly){
        const data=new Map();
        for(const r of items){if(!r.date)continue;if(!data.has(r.date))data.set(r.date,[]);data.get(r.date).push(r);}
        html='<section class="pl-month"><div class="pl-bar">'+
          '<h2>'+month.slice(0,4)+'年'+Number(month.slice(5))+'月</h2>'+
          '<span>共 '+dated.length+' 条</span>'+tool('prev','上个月','chevron-right')+
          btn('today','今天')+tool('next','下个月','chevron-right')+
          btn('ics','<span>导出本月</span>','download','aria-label="下载当月筛选后的计划" title="下载当月筛选后的日历文件"'+(!dated.length?' disabled':''))+'</div>'+
          '<div class="pl-week">'+week.map(w=>'<span>'+w+'</span>').join('')+'</div>'+
          '<div class="pl-month-grid">'+dates(selected).map(day=>{
            const jobs=data.get(day)||[],outside=!day.startsWith(month);
            const chips=jobs.slice(0,2).map(r=>'<span class="pl-chip" data-kind="'+r.kind+'" data-done="'+(r.status==='published')+'"><i></i><span>'+esc((r.time?r.time+' ':'')+r.title)+'</span></span>').join('');
            const title=displayDate(day)+'，'+jobs.length+' 条计划';
            return btn('day','<span class="pl-num">'+Number(day.slice(-2))+'</span><span class="pl-chips">'+chips+
              (jobs.length>2?'<small>+'+(jobs.length-2)+'</small>':'')+'</span>','',attr(day)+' class="pl-day'+(outside?' outside':'')+'" aria-pressed="'+(day===selected)+'" aria-label="'+title+'"'+(day===today?' aria-current="date"':''));
          }).join('')+'</div>'+
          '<div class="pl-legend"><span>视频</span><span>图文</span><span>已发布</span>'+clear+'</div></section>';
      }
      const total=Math.max(1,Math.ceil(current.length/18));page=Math.max(0,Math.min(total-1,page));
      const title=monthly?displayDate(selected):({all:'全部计划',trash:'已删除',inbox:'未排期'})[view];
      html+='<aside class="pl-daylist"><div class="pl-bar"><h2>'+title+'</h2><span>'+current.length+' 条</span>'+
        (monthly?tool('new','在选中日期添加计划','plus'):clear)+'</div><div id="plItems">'+
        (current.slice(page*18,page*18+18).map(card).join('')||
          '<div class="pl-empty">'+icon('calendar')+'<b>'+(clear?'没有匹配的计划':monthly?'这天还没安排':view==='trash'?'还没有删除的计划':'暂时没有计划')+'</b>'+
          (clear?btn('clear','清空筛选'):view==='trash'?'':btn('new',monthly?'安排这一天':'记个想法','plus'))+'</div>')+
        '</div>'+(total>1?'<div class="pl-pages">'+btn('less','上一页','',''+(!page?'disabled':''))+(page+1)+' / '+total+btn('more','下一页','',page+1===total?'disabled':'')+'</div>':'')+
        '<small class="pl-tip">'+(monthly?'选日期查看计划，电脑上可拖动改期。':'可搜索、编辑计划，或继续创作。')+' 排期不会自动发布。</small></aside>';
      main.dataset.view=view;main.innerHTML=html;
    }
    let boardAnchor=null;
    const scrollRegions=()=>all('#plBody,#plItems,.pl-month,.pf-deck');
    function rememberBoard(){
      if(mode!=='board')return;
      const origin=document.activeElement?.closest?.('[data-pl]');
      boardAnchor={action:origin?.dataset.pl,id:origin?.dataset.id,
        positions:scrollRegions().map(n=>[n.scrollLeft,n.scrollTop])};
    }
    function backToBoard(){
      const anchor=boardAnchor;boardAnchor=null;
      board();
      if(!anchor)return;
      scrollRegions().forEach((n,i)=>{
        const pos=anchor.positions[i];if(pos){n.scrollLeft=pos[0];n.scrollTop=pos[1];}
      });
      all('[data-pl]').find(b=>b.dataset.pl===anchor.action&&b.dataset.id===anchor.id)?.focus({preventScroll:true});
    }
    function edit(item=null,seed={}){
      rememberBoard();
      mode='edit';conflict=false;
      draft=item?{...item}:{...blank(),date:view==='month'?selected:'',...seed};
      original=JSON.stringify(values(draft));
      const linked=draft.source_id&&!sources.some(s=>s.id===draft.source_id);
      frame(item?'编辑计划':'新计划',btn('save','保存计划','check','class="pl-primary"'),
        '<section class="pl-editor"><div class="pl-writing"><label>标题<input id="plName" data-key="title" placeholder="给选题起个名字" value="'+esc(draft.title)+'"></label>'+
        '<label>创作要求<textarea id="plBrief" rows="8" data-key="brief" placeholder="想讲给谁听？准备用什么事开头？结尾想让人记住什么？">'+esc(draft.brief)+'</textarea></label>'+
        '<div class="pl-bar"><small id="plLength">'+draft.brief.length+' / 2000</small>'+(ctx.homeText?btn('import','用首页文字','copy'):'')+'</div></div>'+
        '<div class="pl-details"><fieldset><legend>内容形式</legend>'+Object.entries(kinds).map(([k,v])=>btn('kind',v,k==='video'?'video':'image',attr(k)+' aria-pressed="'+(draft.kind===k)+'"')).join('')+'</fieldset>'+
        '<div class="pl-schedule"><label>日期<input type="date" id="plDate" data-key="date" value="'+esc(draft.date)+'"></label>'+
        '<label>时间<input type="time" id="plTime" data-key="time" value="'+esc(draft.time)+'"'+(!draft.date?' disabled':'')+'></label></div>'+
        '<div class="pl-bar">'+btn('when','今天','',attr(today))+btn('when','明天','',attr(addDays(today,1)))+btn('when','暂不排期','','data-id=""')+'</div>'+
        '<label>进度<select data-key="status">'+options(stages,draft.status)+'</select></label>'+
        '<label>关联作品<select data-key="source_id">'+option('','不关联',draft.source_id)+(linked?option(draft.source_id,'原关联暂不可用',draft.source_id):'')+
          sources.map(s=>option(s.id,kinds[s.kind]+' · '+s.title,draft.source_id)).join('')+'</select></label>'+
        '<small>'+(sourceError?'部分作品暂时无法读取。':'')+'关联方便回看原作。进度由你手动更新，计划不会自动发布。</small>'+
        (item?'<div class="pl-bar">'+btn('remove','删除计划','trash','class="pl-danger"')+btn('duplicate','复制为新计划','copy')+'</div>':'')+
        '</div></section>');
      if(!item&&!draft.title)q('#plName').focus({preventScroll:true});
    }
    function inspiration(){
      rememberBoard();
      mode='ideas';draft=null;ideaIndex=-1;
      frame('AI 想选题','',
        '<section class="pl-ideas"><div class="pl-question"><h2>同一个题材，换三个角度讲</h2>'+
        '<label>选题材料<textarea id="plIdeaText" rows="4" placeholder="贴上真实材料，或说说你想帮谁解决什么问题。只有链接时，先补上正文。">'+esc(ideaText)+'</textarea></label>'+
        '<div class="pl-bar"><small>确认后使用本空间的文案模型，按用量计费。</small>'+btn('generate',ideas.length?'再想三个':'给我三个选题','spark','class="pl-primary"')+'</div></div>'+
        '<div id="plIdeas">'+ideas.map((item,i)=>
          '<article data-kind="'+item.kind+'"><div class="pl-meta"><b>'+icon(item.kind==='post'?'image':'video')+kinds[item.kind]+'</b><time>0'+(i+1)+'</time></div><h3>'+esc(item.title)+'</h3><p>'+esc(item.brief)+'</p>'+
          btn('choose',item.saved?'已保存':'安排这条','',attr(i)+(item.saved?' disabled':''))+'</article>').join('')+'</div>'+
        '<p class="pl-tip">'+(ideas.length?'选题来自上一次确认的材料。请先核实内容，再选喜欢的存入计划。':'材料不会自动发给模型。你也可以返回直接新建计划。')+'</p></section>');
    }
    const markDirty=()=>changed()||ideaDirty||ideas.some(item=>!item.saved);
    const guard=e=>{if(busy||markDirty()){e.preventDefault();e.returnValue='';}};
    const observer=new MutationObserver(()=>{if(!ctx.valid())close();});
    const close=()=>{
      observer.disconnect();window.removeEventListener('beforeunload',guard);
      if(dialog.open)dialog.close();
      dialog.remove();if(ctx.valid())ctx.finished?.();
    };
    observer.observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-space-id']});
    async function leave(exit){
      if(busy)return;
      const end=exit||mode==='board';
      if((end?markDirty():changed())&&!await ask('放弃未保存的内容？',end?'还没保存的编辑和备选题会丢失。':'这条计划的修改还没存。','放弃修改'))return;
      if(end)return close();
      if(mode==='edit'&&returnMode==='ideas')inspiration();else backToBoard();
    }
    const reset=()=>{term=stage=kind=period=activeLane='';limits={};page=0;};
    function showRow(r){
      if(r.date)selected=r.date;
      if(view==='flow'){
        if(!inBoard().some(t=>t.id===r.id))reset();
        locate(r);return;
      }
      reset();
      view=r.date?'month':'inbox';
      const subset=group().filter(t=>!r.date||t.date===selected);
      page=Math.max(0,Math.floor(subset.findIndex(t=>t.id===r.id)/18));
      board();
      const b=all('[data-pl=edit]').find(b=>b.dataset.id===r.id);
      if(b){b.closest('article').classList.add('pl-flash');b.scrollIntoView({block:'nearest'});}
    }
    async function fetchPlans(){
      const result=await api('/plans',{signal:window.AbortSignal?.timeout?.(16000)});
      check();records=result.items;
    }
    async function reload(){
      await run('正在读取计划…',async()=>{
        const read=url=>api(url,{signal:window.AbortSignal?.timeout?.(12000)}).catch(()=>null);
        const [,posts,projects]=await Promise.all([fetchPlans(),read('/posts'),read('/projects')]);
        check();
        sourceError=!posts||!projects;
        sources=[...(projects||[]).filter(p=>!p.deleted_at).map(p=>({id:p.id,kind:'video',title:ctx.videoTitle(p)})),
          ...(posts?.items||[]).filter(p=>!p.deleted_at).map(p=>({id:p.id,kind:'post',title:p.title}))];
        board();
        if(ctx.newToday){ctx.newToday=false;returnMode='board';edit();}
        else if(ctx.startId){
          const plan=row(ctx.startId);ctx.startId=null;
          if(plan&&!plan.deleted_at){showRow(plan);returnMode='board';edit(plan);}
          else notice('这条计划已经移走，请在日历里核对。',true);
        }
        if(sourceError)notice('部分作品未加载，刷新后可重新关联。',true);
      });
    }
    async function mutate(item,op,attrs={}){
      check();
      const url='/plans'+(item?'/'+encodeURIComponent(item.id)+(op==='restore'?'/restore':''):'');
      const data=item?{...attrs,expected_revision:item.revision}:attrs;
      try{
        const updated=await api(url,{data,method:op==='remove'?'DELETE':op==='edit'?'PATCH':'POST',signal:window.AbortSignal?.timeout?.(30000)});
        check();records=[updated,...records.filter(r=>r.id!==updated.id)];return updated;
      }catch(e){
        if([404,409].includes(e.status)&&live()){
          if(mode==='edit'){
            conflict=true;q('[data-pl=save]').textContent='另存副本';
            const del=q('[data-pl=remove]');if(del)del.disabled=true;
          }
          await fetchPlans().catch(()=>{});
          if(mode==='board'){activeLane='';paint();}
          throw Error(mode==='edit'?'别处已修改这条计划。你的内容还在，可以另存副本。':'计划有变化，请核对后重试。');
        }
        throw e;
      }
    }
    async function save(){
      const problem=validate(draft);if(problem)return notice(problem,true);
      if(q('#plDate').validity.badInput||q('#plTime').validity.badInput)return notice('请把日期或时间填完整。',true);
      await run('正在保存计划…',async()=>{
        const item=draft.id&&!conflict?draft:null;
        const saved=await mutate(item,item?'edit':'create',values(draft));
        if(ideaIndex>=0)ideas[ideaIndex].saved=true;
        const remaining=ideas.filter(r=>!r.saved).length;
        if(item&&boardAnchor)backToBoard();else showRow(saved);
        notice('计划已保存。'+(remaining?'点「AI 想选题」还能继续挑选 '+remaining+' 条。':''));
      });
    }
    async function movePlan(id,date){
      const item=row(id);
      if(!item||item.deleted_at||item.date===date||!live()||mode!=='board'||busy)return;
      if(validate({...item,date}))return;
      await run('正在改期…',async()=>{
        const moved=await mutate(item,'edit',{date});
        showRow(moved);notice('已改到 '+displayDate(date)+'，原时间保留。');
      });
    }
    function download(){
      const month=selected.slice(0,7),list=group().filter(r=>r.date.startsWith(month));
      if(!list.length)return;
      const url=URL.createObjectURL(new Blob([calendarText(list)],{type:'text/calendar;charset=utf-8'}));
      const a=document.createElement('a');a.download='内容计划-'+month+'.ics';a.href=url;
      dialog.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
      notice('已导出 '+list.length+' 条计划，可导入本地日历。未设时间的条目按全天显示。');
    }
    function setDay(date){
      if(!/^\d{4}-\d\d-\d\d$/.test(date)||date<'0001-01-01')return;
      selected=date;page=0;paint();
      const b=all('[data-pl=day]').find(b=>b.dataset.id===date);
      b?.focus({preventScroll:true});
      if(matchMedia('(max-width:760px)').matches){
        const list=q('.pl-daylist');
        if(list.getBoundingClientRect().top>innerHeight-140)list.scrollIntoView({block:'start'});
      }else b?.scrollIntoView({block:'nearest'});
    }
    async function act(b){
      if(busy)return;
      if(!live())return close();
      const {pl:a,id}=b.dataset,r=row(id);
      notice('');
      if(a==='close'||a==='back')return leave(a==='close');
      if(a==='refresh'){activeLane='';return reload();}
      if(a==='view'){
        if(view===id)return;
        view=id;page=0;
        if(view==='flow'){stage='';activeLane='';}
        else period='';
        paint();return;
      }
      if(view==='flow'&&mode==='board'){
        if(a==='in-lane'&&laneIds.includes(id)){
          returnMode='board';edit(null,{kind:kind||'video',status:id,date:period==='today'?today:''});return;
        }
        if(a==='lane'){
          activeLane=id;
          all('[data-lane]').forEach(s=>s.classList.toggle('chosen',s.dataset.lane===id));
          all('[data-pl=lane]').forEach(s=>s.setAttribute('aria-pressed',String(s===b)));
          return;
        }
        if(a==='reveal'){
          const n=limits[id]||16;limits[id]=n+16;paint();
          q('[data-lane="'+id+'"]')?.querySelectorAll('.pf-name')[n]?.focus();
          return;
        }
        if(a==='undo'&&undo)return updateFlow(undo.id,undo.revert,true);
        if(a==='quick'||a==='shift')return quick(b,r);
        if(a==='status')return updateFlow(id,{status:b.dataset.to});
        if(a==='slot')return updateFlow(id,{date:b.dataset.to});
      }
      if(a==='today'||a==='day')return setDay(id||today);
      if(a==='prev'||a==='next')return setDay(monthStart(selected,a==='prev'?-1:1));
      if(a==='less'||a==='more'){page+=a==='less'?-1:1;paint();q('#plItems button')?.focus();return;}
      if(a==='new'||a==='edit'&&r){returnMode='board';edit(a==='new'?null:r);return;}
      if(a==='clear'){reset();board();return;}
      if(a==='ics')return download();
      if(a==='save')return save();
      if(a==='when'){
        q('#plDate').value=draft.date=id;
        q('#plTime').disabled=!id;
        if(!id)q('#plTime').value=draft.time='';
        return;
      }
      if(a==='kind'){
        draft.kind=id;all('[data-pl=kind]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));return;
      }
      if(a==='import'){
        if(draft.brief&&draft.brief!==ctx.homeText&&!await ask('替换创作要求？','将换成首页输入框里的文字。','替换'))return;
        q('#plBrief').value=draft.brief=ctx.homeText;q('#plLength').textContent=draft.brief.length+' / 2000';return;
      }
      if(a==='duplicate'){
        const seed={...values(draft),status:'idea',date:'',time:''};
        edit(null,seed);original='';notice('已复制到新计划，请检查内容与日期再保存。');return;
      }
      if(a==='remove'){
        if(conflict||!draft.id||!await ask('删除这条计划？','已保存的版本可以恢复。未保存的改动会丢失，原作品不受影响。','删除计划'))return;
        return run('正在删除…',async()=>{await mutate(draft,'remove');backToBoard();notice('已移到「已删除」。');});
      }
      if(a==='restore'&&r?.deleted_at)return run('正在恢复…',async()=>{showRow(await mutate(r,'restore'));notice('计划已恢复。');});
      if(a==='ideas'){if(!ideaText&&!ideas.length)ideaText=ctx.homeText||'';return inspiration();}
      if(a==='choose'&&ideas[id]&&!ideas[id].saved){
        ideaIndex=Number(id);returnMode='ideas';edit(null,values({...blank(),date:view==='month'?selected:'',...ideas[id]}));return;
      }
      if(a==='generate'){
        if(!ctx.ready())throw Error('请先在模型设置里连接文案模型。');
        if(!ideaText.trim()||ideaText.length>2000)throw Error('先写下 1 到 2000 字的选题材料。');
        const before=ideaText;
        if(!await ask('让 AI 想三个选题？','材料将交给本空间的文案模型，按实际用量计费。'+(ideas.some(i=>!i.saved)?'成功后将替换上次未保存的选题。':'不会自动保存或发布。'),'确认生成'))return;
        if(!live()||before!==ideaText)return;
        return run('正在整理三个选题…',async()=>{
          const result=await api('/plans/ideas',{method:'POST',data:{brief:before},signal:window.AbortSignal?.timeout?.(120000)});
          check();ideas=result.items;ideaDirty=false;ideasText=before;
          inspiration();q('#plIdeas').scrollIntoView({block:'nearest'});
        });
      }
      if((a==='source'||a==='make'||a==='arrange')&&r&&!r.deleted_at){
        const source=sources.find(t=>t.id===r.source_id),text=writingText(r);
        if(a==='source'){
          if(!source)throw Error('找不到关联作品。');
          let available=false;
          await run('正在核对关联作品…',async()=>{
            const opts={signal:window.AbortSignal?.timeout?.(12000)};
            try{
              const item=source.kind==='video'?await api('/projects/'+encodeURIComponent(source.id),opts):
                (await api('/posts',opts)).items.find(t=>t.id===source.id);
              available=item?.id===source.id&&!item.deleted_at;
            }catch(e){if(e.status!==404)throw e;}
            if(!available)throw Error('原作已不在列表里，请先刷新计划。');
          });
          if(!available||!live())return;
        }
        if(a==='make'&&r.kind==='video'&&text.length>2000)throw Error('标题和要求合计超过 2000 字，请点编辑精简后再写稿。');
        check();
        if(a==='source')return ctx.openSource(source);
        if(a==='arrange')return ctx.arrange({title:r.title,text:r.brief});
        if(r.kind==='post')return ctx.post({title:r.title,text});
        return ctx.video(text);
      }
    }
    function fail(e){if(live())notice(e.message,true);else if(ctx.valid())ctx.fail(e.message);}
    let drag='';
    dialog.addEventListener('dragstart',e=>{
      const id=e.target.closest('[data-drag]')?.dataset.drag;
      if(!id||busy)return;
      drag=id;e.dataTransfer.setData('text/plain',id);e.dataTransfer.effectAllowed='move';
    });
    const unmark=()=>all('.pl-drop').forEach(b=>b.classList.remove('pl-drop'));
    dialog.addEventListener('dragover',e=>{
      const target=e.target.closest(view==='flow'?'[data-lane]':'[data-pl=day]');
      if(!drag||!target)return;
      e.preventDefault();unmark();target.classList.add('pl-drop');
    });
    dialog.addEventListener('dragend',()=>{drag='';unmark();});
    dialog.addEventListener('drop',e=>{
      e.preventDefault();
      if(view==='flow'){
        const dest=e.target.closest('[data-lane]')?.dataset.lane,id=drag;
        drag='';unmark();if(id&&dest)void updateFlow(id,{status:dest}).catch(fail);
        return;
      }
      const dest=e.target.closest('[data-pl=day]')?.dataset.id,id=drag;
      drag='';unmark();if(id&&dest)void movePlan(id,dest).catch(fail);
    });
    dialog.addEventListener('click',e=>{
      e.stopPropagation();const b=e.target.closest('[data-pl]');
      if(!e.target.closest('.pf-quick,.pf-line'))fold();
      if(b&&!b.disabled)void act(b).catch(fail);
    });
    function change(t){
      if(!live()||busy)return;
      if(t.id==='plPeriod'&&period!==t.value){period=t.value;activeLane='';paint();return;}
      if(t.id==='plFind'||t.id==='plStage'||t.id==='plKind'){
        if(term===q('#plFind').value&&stage===q('#plStage').value&&kind===q('#plKind').value)return;
        term=q('#plFind').value;kind=q('#plKind').value;stage=q('#plStage').value;page=0;activeLane='';paint();return;
      }
      if(t.id==='plIdeaText'){ideaText=t.value;ideaDirty=ideaText!==ideasText&&ideaText!==ctx.homeText;return;}
      if(!draft||!t.dataset.key)return;
      draft[t.dataset.key]=t.value;
      if(t.id==='plDate'){
        q('#plTime').disabled=!t.value;
        if(!t.value&&!t.validity.badInput)q('#plTime').value=draft.time='';
      }
      if(t.id==='plBrief')q('#plLength').textContent=t.value.length+' / 2000';
    }
    dialog.addEventListener('input',e=>{
      e.stopPropagation();
      if(!e.isComposing||e.target.id!=='plFind')change(e.target);
    });
    dialog.addEventListener('compositionend',e=>change(e.target));
    dialog.addEventListener('change',e=>{e.stopPropagation();change(e.target);});
    dialog.addEventListener('keydown',e=>{
      e.stopPropagation();if(e.isComposing||e.keyCode===229)return;
      if(e.key==='Escape'){e.preventDefault();if(!e.repeat&&!fold(true))void leave(false);return;}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(mode==='edit'&&!busy)void save();return;}
      const offset={ArrowLeft:-1,ArrowRight:1,ArrowDown:7,ArrowUp:-7}[e.key];
      if(offset&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.target.dataset.pl==='day'){
        e.preventDefault();setDay(addDays(e.target.dataset.id,offset));
      }
    });
    dialog.addEventListener('cancel',e=>{e.preventDefault();void leave(false);});
    window.addEventListener('beforeunload',guard);
    dialog.showModal();board();void reload();
  }
  return {open,dates,addDays,dateKey,monthStart,filtered,validate,writingText,calendarText,boardChange,boardPeriod,nextOpenDay};
})();

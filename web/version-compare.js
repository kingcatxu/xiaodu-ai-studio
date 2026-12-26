// A read-only comparison of two already-authorized manuscripts. No media
// requests, job submission, restoration or browser storage happen here.
window.XiaoduCompare=(()=>{
  'use strict';
  const text=v=>typeof v==='string'?v.trim():'';
  const list=v=>Array.isArray(v)?v.filter(Boolean):[];
  const html=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const graphemes=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null;
  const split=v=>graphemes?Array.from(graphemes.segment(v),s=>s.segment):Array.from(v);
  const revision=v=>Number.isSafeInteger(v)&&v>0?'第 '+v+' 稿':'';
  function stamp(value){
    const date=new Date(value);
    return value&&Number.isFinite(+date)?date.toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'未记录时间';
  }
  function history(project,versions){
    return list(versions).filter(v=>project?.id&&v.project_id===project.id&&v.snapshot&&
      (!v.snapshot.id||v.snapshot.id===project.id)&&(v.snapshot.script||Array.isArray(v.snapshot.scenes)))
      .sort((a,b)=>(Date.parse(b.created_at)||0)-(Date.parse(a.created_at)||0)||
        (Number(b.project_revision)||0)-(Number(a.project_revision)||0));
  }

  // Use one common set of actor aliases, but each version's actual role names.
  function manuscript(project,actors){
    const script=project.script||{},aliases=new Map(),labels=new Map();
    for(const actor of list(actors)){
      const base=text(actor.name),name=actor.id==='owner'&&actor.active_visual_version_id==='owner_noir_v8'&&base==='店主'
        ?'老板':base.replace(/（[^（）]+）$/u,'');
      if(!actor.id||!name)continue;
      labels.set(actor.id,name);
      for(const key of [base,name,actor.id])aliases.set(key,actor.id);
    }
    for(const [key,value] of Object.entries(script.case_drama?.roles||{})){
      if(!text(value))continue;
      labels.set(key,text(value));aliases.set(key,key);aliases.set(text(value),key);
    }
    function read(raw,id=''){
      const value=text(raw),match=/^([^:：\r\n]{1,80})[：:]\s*(.+)$/u.exec(value);
      const alias=match&&aliases.get(match[1].trim()),who=id||alias||'';
      return {who,speaker:labels.get(who)||'',text:alias&&alias===who?match[2]:value};
    }
    const shots=list(project.scenes).map((s,i)=>{
      const d=s.direction||{};
      const row=read(s.text,s.actor_id||d.actor_id);
      const visible=list(s.visible_actor_ids||d.visible_actor_ids);
      const fields={
        '时长':Number(s.duration)>0?Number(s.duration)+' 秒':'',
        '同框':visible.filter(id=>id!==row.who).map(id=>labels.get(id)||'未命名演员').join('、'),
        '场景':text(d.setting||s.setting),'机位':text(d.camera||s.camera),'景别':text(d.shot_size||s.shot_size),
        '动作':text(d.action||s.action),'站位':text(d.blocking||s.blocking),'反应':text(d.interaction||s.interaction),
        '字幕':text(s.caption)
      };
      return {...row,number:i+1,id:s.id,fields,media:s.video_asset_id||s.asset_id||'',stale:!!s.media_stale};
    });
    const lines=v=>text(v).split(/[\r\n]+/u).map(v=>read(v)).filter(r=>r.text);
    const body=lines(script.body),start=lines(script.hook),end=lines(script.cta);
    const repeated=(rows,row)=>shots.length<=body.length&&rows.length===1&&rows[0].text===row?.text&&
      (!row.speaker||!rows[0].speaker||rows[0].speaker===row.speaker);
    const board=shots.filter(s=>s.text);
    const draft=body.length||!board.length?[...(repeated(start,body[0])?[]:start),...body,...(repeated(end,body.at(-1))?[]:end)]:board;
    const matches=draft.length===board.length&&draft.every((r,i)=>r.text===board[i].text);
    const host=project.format==='口播'?project.settings?.presenter_actor_id:'';
    const spoken=[];
    draft.forEach((row,i)=>{
      const who=row.who||(matches?board[i].who:'')||host||'';
      const speaker=row.speaker||labels.get(who)||'';
      // Keep a dialogue turn intact. Split a long, single-paragraph narration
      // into sentences so adding a sentence doesn't mark the whole speech.
      const sentences=project.format==='口播'?row.text.split(/(?<=[。！？])(?=[^。！？…”’」』])/u):[row.text];
      for(const sentence of sentences)if(sentence.trim())spoken.push({who,speaker,text:sentence.trim(),number:spoken.length+1});
    });
    return {spoken,shots};
  }

  // Unchanged lines anchor the comparison. Bound the dynamic-programming
  // table; imported long scripts use a linear, monotone matching pass.
  function anchors(a,b){
    const n=a.length,m=b.length,pairs=[];
    if(!n||!m)return pairs;
    if(n*m>250000){
      const indexes=new Map();
      b.forEach((v,j)=>{if(!indexes.has(v))indexes.set(v,{next:0,at:[]});indexes.get(v).at.push(j);});
      let from=0;
      a.forEach((v,i)=>{
        const hit=indexes.get(v);if(!hit)return;
        while(hit.at[hit.next]<from)hit.next++;
        if(hit.next<hit.at.length){const j=hit.at[hit.next++];pairs.push([i,j]);from=j+1;}
      });
      return pairs;
    }
    const stride=m+1,dp=new Uint32Array((n+1)*stride);
    for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--){
      const k=i*stride+j;
      dp[k]=a[i]===b[j]?dp[k+stride+1]+1:Math.max(dp[k+1],dp[k+stride]);
    }
    for(let i=0,j=0;i<n&&j<m;){
      if(a[i]===b[j])pairs.push([i++,j++]);
      else if(dp[i*stride+j+1]>=dp[(i+1)*stride+j])j++;
      else i++;
    }
    return pairs;
  }
  function inline(before,after){
    if(before===after)return [html(before),html(after)];
    const a=split(before),b=split(after),out=['',''];
    let l=0,r=0;
    for(const [i,j] of [...anchors(a,b),[a.length,b.length]]){
      if(l<i)out[0]+='<del>'+html(a.slice(l,i).join(''))+'</del>';
      if(r<j)out[1]+='<ins>'+html(b.slice(r,j).join(''))+'</ins>';
      if(i<a.length){const same=html(a[i]);out[0]+=same;out[1]+=same;}
      l=i+1;r=j+1;
    }
    return out;
  }
  function align(before,after){
    const rows=[],common=new Set(after.map(r=>r.id).filter(Boolean));
    const shared=new Set(before.filter(r=>common.has(r.id)).map(r=>r.id));
    const key=r=>shared.has(r.id)?'id:'+r.id:'line:'+r.text;
    function pair(a,b){
      const changedFields=Object.keys(a?.fields||b?.fields||{}).filter(k=>a?.fields?.[k]!==b?.fields?.[k]);
      const media=a&&b&&(a.media!==b.media||a.stale!==b.stale);
      const speaker=a&&b&&(a.who!==b.who||a.speaker!==b.speaker);
      const status=!a?'add':!b?'remove':media||speaker||a.text!==b.text||changedFields.length?'edit':'same';
      rows.push({a,b,status,changedFields,media,speaker});
    }
    let x=0,y=0;
    function editsTo(i,j){
      while(x<i||y<j)pair(x<i?before[x++]:null,y<j?after[y++]:null);
    }
    for(const [i,j] of [...anchors(before.map(key),after.map(key)),[before.length,after.length]]){
      // A cut line beside a rewritten reply should not make the reply look
      // like a change of speaker. Prefer actors in unequal replacement runs.
      if(i>x&&j>y&&i-x!==j-y){
        const l=x,r=y;
        const people=anchors(before.slice(l,i).map(a=>a.who||null),after.slice(r,j).map(b=>b.who||undefined));
        for(const [u,v] of people){editsTo(l+u,r+v);pair(before[x++],after[y++]);}
      }
      editsTo(i,j);
      if(i<before.length)pair(before[i],after[j]);
      x=i+1;y=j+1;
    }
    return rows;
  }
  function compare(before,after,actors){
    const a=manuscript(before,actors),b=manuscript(after,actors);
    return {spoken:align(a.spoken,b.spoken),shots:align(a.shots,b.shots)};
  }

  const icons={
    compare:'M8 4H4v16h4M16 4h4v16h-4M12 2v20M5 12h4m-2-2v4m8-2h4',
    close:'M6 6l12 12M18 6 6 18',copy:'M8 8h12v13H8zM4 15V3h12',
    previous:'M6 15l6-6 6 6',next:'M6 9l6 6 6-6'
  };
  const icon=key=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[key]+'"/></svg>';
  const statusLabel={edit:'改动',add:'新增',remove:'删去',same:'相同'};
  const caption=(r,unit)=>'第 '+r.number+' '+unit;
  function renderRow(row,index,unit){
    const {a,b,status,changedFields,media,speaker}=row;
    const changed=inline(a?.text||'',b?.text||'');
    const side=(r,i)=>{
      if(!r)return '<div class="vc-missing" aria-label="这一稿没有对应内容">—</div>';
      const role=r.speaker||(r.who?'未命名演员':'');
      const labels=changedFields.length&&a&&b?changedFields:Object.keys(r.fields||{}).filter(k=>r.fields[k]);
      const details=labels.map(k=>'<div><dt>'+k+'</dt><dd>'+html(r.fields[k]||'未填写')+'</dd></div>').join('');
      const footage=media?'<div><dt>画面</dt><dd>'+(r.stale?'待更新':r.media?(a.media&&b.media&&a.media!==b.media?(i?'换了素材':'原素材'):'已关联素材'):'无素材')+'</dd></div>':'';
      return '<section class="vc-side"><div class="vc-line"><span class="vc-mobile">'+(i?'当前稿':'历史稿')+'</span>'+
        '<span>'+caption(r,unit)+'</span>'+(role?'<strong class="'+(speaker?'vc-role':'')+'">'+html(role)+'</strong>':'')+
        (status==='same'&&!i&&a.number!==b.number?'<span class="vc-mobile">→ '+caption(b,unit)+'</span>':'')+
        (!i&&r.text?'<button type="button" data-vc-line="'+index+'" aria-label="复制历史稿'+caption(r,unit)+'台词" title="复制这一句">'+icon('copy')+'</button>':'')+
        '</div>'+(r.text?'<p>'+changed[i]+'</p>':'')+((details||footage)?'<dl>'+details+footage+'</dl>':'')+(!r.text&&!details&&!footage?'<small>无台词</small>':'')+'</section>';
    };
    return '<article class="vc-pair vc-'+status+'" tabindex="-1"><span class="vc-badge">'+statusLabel[status]+'</span>'+side(a,0)+side(b,1)+'</article>';
  }
  const pageSize=32;
  let active=null;
  function close(){active?.close();}
  function open({project,versions,actors,versionId,workTitle}={}){
    close();
    if(!project?.id)return null;
    const origin=document.activeElement,dialog=document.createElement('dialog'),abort=new AbortController();
    const listen=(node,type,action)=>node.addEventListener(type,action,{signal:abort.signal});
    const records=history(project,versions);
    const label=v=>[revision(v.project_revision),!v.automatic&&text(v.label)].filter(Boolean).join(' · ')||text(v.label)||'已存版本';
    const initial=records.find(v=>v.id===versionId)||records.find(v=>v.project_revision<project.revision)||records[0];
    const $=s=>dialog.querySelector(s);
    const heading=html(text(workTitle)||text(project.script?.title)||text(project.name)||'当前作品');
    dialog.className='xd-compare';
    dialog.setAttribute('aria-labelledby','vc-title');
    dialog.innerHTML='<header>'+icon('compare')+'<h2 id="vc-title">版本对照</h2><span>'+heading+'</span>'+
      '<button type="button" class="vc-close" aria-label="关闭版本对照">'+icon('close')+'</button></header>';
    if(!initial){
      dialog.innerHTML+='<div class="vc-empty"><strong>还没有可对照的历史稿</strong><p>修改并保存这部作品后，再来看看哪几句改了。</p></div>';
    }else{
      dialog.innerHTML+='<div class="vc-sources"><div><label for="vc-pick">历史稿</label><select id="vc-pick">'+records.map((v,i)=>'<option value="'+i+'">'+html(label(v)+' · '+stamp(v.created_at))+'</option>').join('')+'</select></div>'+
        '<div><span>当前稿</span><strong>'+html([revision(project.revision),stamp(project.updated_at)].filter(Boolean).join(' · '))+'</strong></div></div>'+
        '<div class="vc-tools"><div class="vc-switch" role="group" aria-label="对照内容"><button type="button" data-vc-view="spoken">台词</button><button type="button" data-vc-view="shots">分镜</button></div>'+
        '<select id="vc-person" aria-label="按说话人筛选"></select><label><input type="checkbox" id="vc-changed">只看变化</label>'+
        '<button type="button" id="vc-whole">'+icon('copy')+'复制旧台词</button></div>'+
        '<div class="vc-results" role="region" tabindex="0" aria-label="逐句对照"></div>'+
        '<footer><div id="vc-count" role="status"></div><span id="vc-notice" aria-live="polite"></span><div class="vc-nav">'+
        '<button type="button" data-vc-move="-1" aria-label="上一处变化" title="上一处变化">'+icon('previous')+'</button>'+
        '<span id="vc-progress"></span><button type="button" data-vc-move="1" aria-label="下一处变化" title="下一处变化">'+icon('next')+'</button></div></footer>';
    }
    function dispose(){
      if(abort.signal.aborted)return;
      abort.abort();
      if(dialog.open)dialog.close();
      dialog.remove();
      active=null;
      if(origin?.isConnected)origin.focus({preventScroll:true});
    }
    const board=$('.vc-results'),pick=$('#vc-pick'),person=$('#vc-person'),only=$('#vc-changed'),notice=$('#vc-notice');
    let data,mode='spoken',rows=[],changes=[],page=0,cursor=-1;
    function paint(){
      const chunk=rows.slice(page*pageSize,(page+1)*pageSize);
      const pages=Math.ceil(rows.length/pageSize);
      const nav=pages>1?'<div class="vc-pages"><button type="button" data-vc-page="-1"'+(!page?' disabled':'')+'>上一页</button><span>'+(page+1)+' / '+pages+'</span><button type="button" data-vc-page="1"'+(page+1>=pages?' disabled':'')+'>下一页</button></div>':'';
      const empty=mode==='spoken'?'两稿都没有台词':'两稿都没有分镜';
      board.innerHTML=chunk.length?chunk.map((row,i)=>renderRow(row,i+page*pageSize,mode==='spoken'?'句':'镜')).join('')+nav:
        '<div class="vc-empty"><strong>'+(!data[mode].length?empty:'当前筛选下没有变化')+'</strong><p>'+(data[mode].length?'可以取消筛选，查看完整对照。':'可以切换对照内容或换一份历史稿。')+'</p></div>';
      board.scrollTop=0;
      progress();
    }
    function progress(){
      $('#vc-progress').textContent=(cursor<0?'':(cursor+1)+' / ')+changes.length+' 处';
      for(const btn of dialog.querySelectorAll('[data-vc-move]'))btn.disabled=!changes.length;
    }
    function render(){
      $('#vc-fallback')?.remove();
      const filtered=data[mode].filter(row=>!person.value||row.a?.speaker===person.value||row.b?.speaker===person.value);
      rows=filtered.filter(r=>!only.checked||r.status!=='same');
      const n={add:0,remove:0,edit:0,same:0};
      changes=[];
      rows.forEach((row,i)=>{n[row.status]++;if(row.status!=='same')changes.push(i);});
      $('#vc-count').textContent='改动 '+n.edit+'　新增 '+n.add+'　删去 '+n.remove;
      $('#vc-whole').disabled=!data[mode].some(row=>row.a?.text&&(!person.value||person.value===row.a.speaker));
      $('#vc-whole').title=person.value?'复制历史稿中该角色的全部台词':'复制历史稿的全部台词';
      page=0;cursor=-1;notice.textContent='';paint();
    }
    function chooseView(next){
      mode=next;
      for(const btn of dialog.querySelectorAll('[data-vc-view]'))btn.setAttribute('aria-pressed',String(btn.dataset.vcView===mode));
      board.setAttribute('aria-label',mode==='spoken'?'逐句对照':'分镜对照');
      const names=[...new Set(data[mode].flatMap(r=>[r.a?.speaker,r.b?.speaker]).filter(Boolean))];
      person.innerHTML='<option value="">全部角色</option>'+names.map(name=>'<option value="'+html(name)+'">'+html(name)+'</option>').join('');
      person.value='';person.disabled=!names.length;render();
    }
    function chooseVersion(){
      data=compare(records[Number(pick.value)].snapshot,project,actors);
      const hasChange=name=>data[name].some(row=>row.status!=='same');
      chooseView(!hasChange(mode)&&hasChange(mode==='spoken'?'shots':'spoken')?(mode==='spoken'?'shots':'spoken'):mode);
    }
    function jump(by){
      if(!changes.length)return;
      cursor=cursor<0?(by>0?0:changes.length-1):(cursor+by+changes.length)%changes.length;
      const target=changes[cursor],newPage=Math.floor(target/pageSize);
      if(newPage!==page){page=newPage;paint();}
      const nodes=board.querySelectorAll('.vc-pair');
      nodes.forEach((node,i)=>node.classList.toggle('vc-active',i===target%pageSize));
      nodes[target%pageSize]?.scrollIntoView({block:'center',behavior:'instant'});
      progress();
    }
    async function copy(value){
      if(!value)return;
      $('#vc-fallback')?.remove();
      const original=rows;
      try{
        await navigator.clipboard.writeText(value);
        if(!abort.signal.aborted&&original===rows)notice.textContent='已复制旧台词';
      }catch{
        if(abort.signal.aborted||original!==rows)return;
        $('#vc-fallback')?.remove();
        // The selection may span multiple pages. Offer the exact text
        // chosen by the user, even if clipboard access was declined.
        const field=document.createElement('textarea');
        field.id='vc-fallback';field.readOnly=true;field.rows=2;
        field.setAttribute('aria-label','手动复制旧台词');field.value=value;
        board.prepend(field);field.focus();field.select();
        notice.textContent='已选中文字，请手动复制';
      }
    }
    listen($('.vc-close'),'click',dispose);
    listen(dialog,'close',dispose);listen(dialog,'cancel',dispose);
    listen(window,'pagehide',dispose);
    listen(dialog,'keydown',e=>{
      e.stopPropagation();
      if(e.key==='Escape'&&!e.isComposing){e.preventDefault();dispose();}
    });
    if(initial){
      pick.value=String(records.indexOf(initial));only.checked=false;
      listen(pick,'change',chooseVersion);listen(person,'change',render);listen(only,'change',render);
      for(const btn of dialog.querySelectorAll('[data-vc-view]'))listen(btn,'click',()=>chooseView(btn.dataset.vcView));
      for(const btn of dialog.querySelectorAll('[data-vc-move]'))listen(btn,'click',()=>jump(Number(btn.dataset.vcMove)));
      listen($('#vc-whole'),'click',()=>copy(data[mode].map(row=>row.a).filter(r=>r?.text&&(!person.value||r.speaker===person.value))
        .map(r=>(r.speaker?r.speaker+'：':'')+r.text).join('\n')));
      listen(board,'click',e=>{
        const b=e.target.closest('button');if(!b||b.disabled)return;
        if(b.dataset.vcLine!=null)void copy(rows[Number(b.dataset.vcLine)]?.a?.text);
        if(b.dataset.vcPage){page+=Number(b.dataset.vcPage);cursor=-1;paint();board.focus();}
      });
      chooseVersion();
    }
    document.body.append(dialog);active={close:dispose};
    try{dialog.showModal();(pick||$('.vc-close')).focus();}catch(e){dispose();throw e;}
    return active;
  }
  return {open,close,compare,history};
})();

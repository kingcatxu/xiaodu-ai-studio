// Unsubmitted work stays in this page. Only an explicit save writes a named draft.
window.ReworkStudio=(()=>{
  'use strict';
  const names={video:'口播',post:'图文',follow:'双人短剧'},icons={video:'audio',post:'image',follow:'users'};
  const speaker=/^([^：:\r\n]{1,20}?)\s*[：:]\s*(.+)$/u;
  const hasURL=s=>/https?:\/\/|www\./i.test(s);
  const infer=s=>{
    const labels=s.split(/\r?\n/).filter(l=>l.trim()).map(l=>l.trim().match(speaker)?.[1]);
    return labels.length&&labels.every(label=>label&&!/^\d+$/.test(label))&&new Set(labels).size>1?'短剧':'口播';
  };
  function suggestCast(roles,actors,previous,host){
    const used=new Set(),result=new Map();
    // Respect explicit choices first; a generic part must not steal the
    // performer named later in the script.
    for(const match of [
      (a,r)=>previous.get(r)===a.id,
      (a,r)=>[a.label,a.name,a.id].includes(r),
      (a,r)=>r==='主讲人'&&host===a.id,
      (a,r)=>r.length>=2&&(a.role||'').includes(r),
      ()=>true
    ])for(const role of roles){
      if(result.has(role))continue;
      const a=actors.find(a=>!used.has(a.id)&&match(a,role));
      if(a){result.set(role,a.id);used.add(a.id);}
    }
    return result;
  }
  function splitLine(text,natural){
    if(!natural)return [text];
    const phrases=text.match(/[^。！？!?…]+[。！？!?…]*[”’）」』]*|[。！？!?…]+[”’）」』]*/gu)||[];
    const rows=[];
    for(const part of phrases){
      let rest=part.trim();
      while(rest.length>56){
        const start=rest.slice(0,52),comma=Math.max(...['、','，',',','；',';',' '].map(c=>start.lastIndexOf(c)));
        if(comma<14)break;
        rows.push(rest.slice(0,comma+1).trim());rest=rest.slice(comma+1).trim();
      }
      if(rest)rows.push(rest);
    }
    return rows;
  }
  function analyze(text,format,natural=true){
    if(!text.trim())throw Error('把写好的台词放进来，就能预览分镜。');
    if(text.length>6000)throw Error('台词超过 6000 字，建议拆成几集。');
    if(hasURL(text))throw Error('原稿分镜只读台词。请把链接换成需要说的原文。');
    const rows=[],roles=new Set();
    for(const [index,value] of text.split(/\r\n?|\n/).entries()){
      const line=value.trim();if(!line)continue;
      const match=line.match(speaker);
      if(format==='短剧'&&(!match||!match[2].trim()))throw Error('第 '+(index+1)+' 行缺角色或台词。请按「角色名：台词」填写。');
      const [role,words]=format==='短剧'?[match[1].trim(),match[2].trim()]:['主讲人',line];
      roles.add(role);
      for(const part of splitLine(words,natural)){
        if(part.length>120)throw Error('第 '+(index+1)+' 行太长，请在适合换气的地方换行。单镜最多 120 字。');
        rows.push({role,text:part});
      }
    }
    if(format==='短剧'&&(roles.size<2||roles.size>6))throw Error('短剧支持 2 到 6 个角色。只有一人时请改用口播，去掉角色名前缀。');
    const initial=rows.length;
    if(format==='口播'&&natural){
      // Merge adjacent short sentences first. Never truncate words or split a number.
      while(rows.length>10){
        let best=-1,shortest=121;
        for(let i=1;i<rows.length;i++){
          const size=rows[i-1].text.length+rows[i].text.length;
          if(size<shortest){best=i;shortest=size;}
        }
        if(best<0)break;
        rows[best-1].text+=rows[best].text;rows.splice(best,1);
      }
    }
    if(format==='口播'&&rows.length>10)throw Error('单条口播最多 10 镜。请'+(natural?'精简台词或分集拍摄。':'合并几行，或勾选按标点分镜。'));
    if(rows.length>60)throw Error('当前有 '+rows.length+' 镜，最多 60 镜。请合并几句或选择按行分镜。');
    return {roles:[...roles],rows,merged:initial-rows.length};
  }
  function castRows(rows,map){
    const lines=rows.map(({role,text})=>({actor_id:map.get(role),text}));
    if(lines.some(l=>!l.actor_id))throw Error('请给每个角色选演员。');
    if(new Set(lines.map(l=>l.actor_id)).size!==new Set(rows.map(l=>l.role)).size)throw Error('两个角色选了同一位演员，请分别选择。');
    return lines;
  }
  const sample='女儿：爸，我教你拍照，怎么相册里一张风景都没有？\n爸爸：有啊，你再往后翻翻。\n女儿：怎么全是我？还有这张，我都睡着了。\n爸爸：你一年回家两趟。那座山啊，我天天都看得见。';
  const fresh=(space,seed={})=>({space,text:seed.text||'',audience:'',purpose:'',result:null,active:'video',
    board:null,stored:{},sourceTitle:seed.title||'',generatedFrom:'',savedBoard:'',savedId:''});
  const boardDraft=(text,title='',format=infer(text))=>({text,title:title.slice(0,80),format,natural:true,cast:new Map(),request:'',last:''});
  const saveText=(name,text)=>{
    const url=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/plain;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=name+'.txt';document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
  };
  const signature=m=>JSON.stringify([m.text,m.audience,m.purpose]);
  function pack(m,mode){
    const b=m.board;
    return {text:m.text,sourceTitle:m.sourceTitle,audience:m.audience,purpose:m.purpose,mode,
      result:m.result,active:m.active,stale:!!m.result&&signature(m)!==m.generatedFrom,
      board:{title:b.title,text:b.text,format:b.format,natural:b.natural,cast:[...b.cast]}};
  }
  const fingerprint=m=>JSON.stringify({...pack(m,'write'),active:'video'});
  function unpack(space,record){
    const c=record.content,b=c.board,copy=record.current!==record.revision;
    const m={...fresh(space),text:c.text,sourceTitle:c.sourceTitle,audience:c.audience,purpose:c.purpose,result:c.result,active:c.active,
      board:{...boardDraft(b.text,b.title,b.format),natural:b.natural,cast:new Map(b.cast)},
      cloud:copy?null:{title:record.title,id:record.id,revision:record.revision},
      copyName:copy?record.title.slice(0,70)+' · 旧版':'',lastSaved:''};
    m.generatedFrom=c.stale?'':signature(m);
    if(!copy)m.lastSaved=fingerprint(m);
    return m;
  }
  let memory=null;
  const discard=()=>{memory=null;};
  async function open(ctx){
    if(document.getElementById('reworkDesk'))throw Error('一稿多用已在下层打开，请关闭当前窗口后继续。');
    const {esc,icon,api,ask,space}=ctx;
    if(memory?.space!==space)discard();
    const hasContent=m=>!!(m&&(m.result||m.text||m.board?.text||m.board?.title||m.purpose||m.audience));
    if(ctx.blank){
      if(hasContent(memory)&&memory.lastSaved!==fingerprint(memory)&&
        !await ask('新建空白稿？','会替换创作台里还没保存的内容。','新建'))return;
      if(!ctx.valid())return;
      discard();
    }
    if(ctx.restore){
      if(hasContent(memory)&&memory.lastSaved!==fingerprint(memory)&&
        !await ask('打开这份草稿？','会替换创作台里还没保存的内容。点取消可回去先保存。','打开草稿'))return;
      if(!ctx.valid())return;
      memory=unpack(space,ctx.restore);
    }
    if(ctx.fromOpening){
      if(hasContent(memory)&&memory.lastSaved!==fingerprint(memory)&&
        !await ask('用选好的版本分镜？','会替换创作台里还没保存的内容。点取消保留原稿，开头对比仍在本页。','继续分镜'))return;
      if(!ctx.valid())return;
      memory=fresh(space,ctx.seed);
      memory.board=boardDraft(ctx.seed.text,ctx.seed.title,ctx.seed.format);
    }
    if(ctx.seed&&hasContent(memory)&&ctx.seed.text!==memory.text){
      if(!await ask('换成这份材料？','将替换一稿多用里暂存的内容。已建的作品和计划会保留。','换材料'))return;
      if(!ctx.valid())return;
      discard();
    }
    let m=memory??=fresh(space,ctx.seed||{text:ctx.blank?'':ctx.home});
    let mode=ctx.restore?.content?.mode||ctx.mode||'write',busy=false,picker=false,sources=[],query='';
    if(!m.board)m.board=boardDraft(m.text,m.sourceTitle);
    if(!ctx.restore&&mode==='board'&&((ctx.seed&&ctx.seed.text!==m.board.text)||(!m.board.text&&m.text))){
      if(ctx.seed&&m.board.text&&!await ask('换成这份台词？','原稿分镜中的临时预览会被替换。已建作品不会改变。','替换'))return;
      if(!ctx.valid())return;
      m.board=boardDraft(m.text,m.sourceTitle);
    }
    const d=document.createElement('dialog');d.id='reworkDesk';d.setAttribute('aria-labelledby','rwTitle');
    document.body.append(d);
    const q=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)];
    const btn=(k,name,img='',attrs='')=>'<button type="button" data-rw="'+k+'" '+attrs+'>'+(img?icon(img):'')+name+'</button>';
    const tab=(action,id,name,img,active)=>btn(action,name,img,'data-id="'+id+'" aria-pressed="'+(active===id)+'"');
    const opt=(value,label,selected)=>'<option value="'+esc(value)+'"'+(selected===value?' selected':'')+'>'+esc(label)+'</option>';
    const live=()=>ctx.valid()&&d.open&&memory===m;
    const check=()=>{if(!live())throw Error('空间已切换，请重新打开。');};
    const notify=(msg,error=false)=>{
      if(!live())return;
      const el=q('#rwNote');el.hidden=!msg;el.classList.toggle('error',error);el.textContent=msg;
    };
    const guard=e=>{if(busy||hasContent(m)&&m.lastSaved!==fingerprint(m)){e.preventDefault();e.returnValue='';}};
    const close=()=>{observer.disconnect();window.removeEventListener('beforeunload',guard);d.close();d.remove();};
    const observer=new MutationObserver(()=>{if(!ctx.valid()){discard();close();}});
    observer.observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-space-id']});
    async function run(label,fn){
      if(!live()||busy)return;
      const curtain=q('#rwWait'),old=q('.rw-content'),focus=document.activeElement;
      busy=true;old.inert=true;curtain.textContent=label;curtain.hidden=false;
      try{await fn();}
      finally{old.inert=false;busy=false;curtain.hidden=true;if(live()&&focus?.isConnected&&d.contains(focus))focus.focus({preventScroll:true});}
    }
    const fields=()=>signature(m);
    function shelfStatus(){
      const el=q('#rwCloudStatus');if(!el)return;
      const synced=m.cloud&&m.lastSaved===fingerprint(m);
      el.textContent=m.cloud?(synced?'已保存':'有改动')+' · '+m.cloud.title:m.copyName?'旧版副本 · 未保存':'暂存在本页';
      el.title=el.textContent;
    }
    function offerSave(){
      if(!hasContent(m))return notify('先放入材料或台词。',true);
      const first=(mode==='board'?m.board.title:'')||m.result?.[m.active]?.title||m.sourceTitle||m.board.title||m.text||m.board.text||'创作草稿';
      const name=m.cloud?.title||m.copyName||Array.from(first.trim().split(/[\r\n]/)[0]).slice(0,30).join('');
      q('#rwSaveBar').innerHTML='<label>草稿名<input id="rwCloudName" maxlength="80" value="'+esc(name)+'"></label>'+
        '<small>原文、三份稿和选角一起存到当前空间，最多保留最近五版。</small><div>'+
        btn('dismiss','取消')+(m.cloud?btn('fork','另存一份'):'')+btn('sync',m.cloud?'更新草稿':'确认保存','check','class="rw-main"')+'</div>';
      q('#rwSaveBar').hidden=false;q('#rwCloudName').focus();q('#rwCloudName').select();
    }
    async function syncDraft(copy){
      const title=q('#rwCloudName')?.value.trim();if(!title)return notify('请先给草稿起个名字。',true);
      const content=pack(m,mode),cloud=!copy&&m.cloud;
      const data={title,content},stamp=JSON.stringify(data);
      if(cloud)data.expected_revision=cloud.revision;
      else{
        if(m.pending?.stamp!==stamp)m.pending={stamp,id:ctx.newDesk()};
        data.request_id=m.pending.id;
      }
      return run('正在保存到当前空间…',async()=>{
        try{
          const item=await api('/desks'+(cloud?'/'+cloud.id:''),{method:cloud?'PATCH':'POST',data,signal:window.AbortSignal?.timeout?.(25000)});
          check();m.cloud={id:item.id,revision:item.revision,title:item.title};
          m.pending=null;m.copyName='';m.lastSaved=fingerprint(m);
          q('#rwSaveBar').hidden=true;shelfStatus();q('[data-rw=cloud]')?.focus({preventScroll:true});
          notify('已存到「我的草稿」，在其他设备登录这个空间也能接着做。');ctx.updated?.();
        }catch(e){
          if([409,404,410].includes(e.status)&&live()&&cloud){
            q('[data-rw=sync]').disabled=true;throw Error('另一处改动了这份草稿。你的文字还在，点「另存一份」保留两份。');
          }
          throw e;
        }
      });
    }
    function render(focus=''){
      const board=mode==='board';
      d.dataset.page=picker?'pick':mode;
      d.innerHTML='<div class="rw-content"><header class="rw-top"><h1 id="rwTitle" tabindex="-1">'+icon('layers19')+'创作台</h1>'+
        (picker?btn('back','返回','chevron-right'):'<div class="rw-tabs">'+tab('mode','write','一稿多用','spark',mode)+tab('mode','board','原稿分镜','slate',mode)+'</div>')+
        btn('reset','<span>清空</span>','trash','title="清空临时内容" aria-label="清空临时内容"')+btn('close','','close','aria-label="收起创作台" title="收起创作台"')+
        '</header><div id="rwSaveBar" hidden></div><div id="rwNote" role="status" hidden></div><div class="rw-layout" id="rwScroll">'+
        (picker?sourcePanel():board?boardPanel():writing())+'</div><footer class="rw-bottom"><span id="rwCloudStatus"></span>'+
        (m.result?btn('all','下载三份稿','download'):'')+btn('cloud','存草稿','folder','title="保存至当前空间（Ctrl / ⌘ + S）"')+'</footer></div><div id="rwWait" role="status" hidden></div>';
      if(picker)sourceResults();else if(board)preview();else results();shelfStatus();
      (q(focus||'#rwTitle')||q('#rwTitle')).focus({preventScroll:true});
    }
    function sourcePanel(){
      return '<section class="rw-source"><h2>用哪份材料？</h2><label class="rw-field">在本空间查找<input id="rwFind" placeholder="搜片名、标题、台词或正文" type="search" value="'+esc(query)+'"></label><div id="rwList"></div></section>';
    }
    function sourceResults(){
      const words=query.normalize('NFKC').toLowerCase().trim().split(/\s+/);
      q('#rwList').innerHTML=sources.map(({title,text,kind},index)=>{
        const full=(title+' '+text).normalize('NFKC').toLowerCase();
        return words.every(w=>full.includes(w))?btn('use','<small>'+esc(kind)+'</small><strong>'+esc(title)+'</strong><span>'+esc(text.slice(0,92))+'</span>','','data-id="'+index+'"'):'';
      }).join('')||'<p>没有找到可用的稿件。可以返回粘贴原文。</p>';
    }
    async function pickSource(){
      await run('正在读取本空间的作品和计划…',async()=>{
        const read=path=>api(path,{signal:window.AbortSignal?.timeout?.(12000)}).catch(()=>null);
        const [plans,posts]=await Promise.all([read('/plans'),read('/posts')]);check();
        sources=[...(ctx.home?[{title:'首页输入框',text:ctx.home,kind:'未提交'}]:[]),...ctx.scripts,
          ...(posts?.items||[]).filter(p=>!p.deleted_at).map(p=>({kind:'图文',title:p.title,text:p.pages.map(t=>[t.title,t.body].filter(Boolean).join('\n')).join('\n\n')||p.caption})),
          ...(plans?.items||[]).filter(p=>!p.deleted_at).map(p=>({kind:'计划',title:p.title,text:p.brief||p.title}))].filter(p=>p.text?.trim());
        picker=true;query='';render('#rwFind');
        if(!plans||!posts)notify('部分资料未能读取，可以返回后再试。',true);
      });
    }
    const tools=()=>'<div class="rw-tools">'+btn('picker','选已有稿','folder')+btn('sample','试个例子','play')+'</div>';
    function writing(){
      return '<section class="rw-original"><div class="rw-row"><h2>一份材料，三种讲法</h2></div>'+tools()+
        '<label class="rw-field">原文或故事素材<textarea rows="8" id="rwText" placeholder="把事情的起因、经过、结果贴过来。请提供正文，只有链接写不准。">'+esc(m.text)+'</textarea></label>'+
        '<div class="rw-row"><small id="rwLength">'+m.text.length+' / 6000</small>'+btn('direct','已有台词，直接分镜','slate')+'</div>'+
        '<label class="rw-field">想说给谁听<input id="rwAudience" placeholder="例如，刚开店的年轻人" maxlength="100" value="'+esc(m.audience)+'"></label>'+
        '<label class="rw-field">这次想怎么讲<textarea rows="2" id="rwPurpose" maxlength="300" placeholder="比如，第一句就抛出问题，收尾给一个能照做的办法">'+esc(m.purpose)+'</textarea></label>'+
        '<div class="rw-run"><small>确认后用本空间的文案模型，按量计费。</small>'+btn('generate',m.result?'重新写三份':'一次写三份','spark','class="rw-main"')+'</div></section><section class="rw-preview" id="rwResults"></section>';
    }
    function results(){
      if(!m.result){
        q('#rwResults').innerHTML='<div class="rw-empty"><h2>这次会拿到什么？</h2>'+
          [['video','一条能直接念的口播','用一句话抓住人，接着把事讲透。'],['post','一篇能直接排版的图文','拆成小标题和正文，逐页讲清楚。'],['follow','一场能直接排练的对话','两个人一问一答，让事情在对白里往前走。']].map(([k,title,body],i)=>
          '<div class="rw-feature" data-type="'+k+'"><i>'+icon(icons[k])+'</i><div><b>'+title+'</b><p>'+body+'</p></div><strong>0'+(i+1)+'</strong></div>').join('')+
          '<p>可以分别修改、下载或存入日历。写好后再选演员和画面。</p></div>';
        return;
      }
      const k=m.active,r=m.result[k];
      q('#rwResults').innerHTML='<div class="rw-row"><div class="rw-tabs">'+Object.keys(names).map(id=>tab('output',id,names[id],icons[id],k)).join('')+'</div></div>'+
        '<small id="rwOld"'+(m.generatedFrom===fields()?' hidden':'')+'>材料已改动。下面仍是上次的稿子。</small>'+
        '<label class="rw-field">标题<input id="rwHeading" value="'+esc(r.title)+'"></label>'+
        '<label class="rw-field">正文<textarea rows="11" id="rwBody">'+esc(r.body)+'</textarea></label>'+
        '<div class="rw-row"><small id="rwCount"></small>'+btn('openings','开头对比','spark')+btn('copy','复制','copy')+'</div><div class="rw-run">'+btn('plan','存入日历','calendar')+
        btn('next',k==='post'?'排成图文':'选角分镜',k==='post'?'image':'slate','class="rw-main"')+'</div><small>请核对稿件里的数字、出处和事实，再使用。</small>';
      count();
    }
    function count(){
      const r=m.result[m.active],saved=m.stored[m.active]===JSON.stringify(r);
      q('#rwCount').textContent=r.body.length+' 字 · '+r.body.split(/\n+/).filter(t=>t.trim()).length+' 段';
      const b=q('[data-rw=plan]');b.disabled=saved;b.lastChild.textContent=saved?'已存入日历':'存入日历';
    }
    function boardPanel(){
      const b=m.board;
      return '<section class="rw-original"><div class="rw-row"><h2>按原稿分镜</h2><span class="rw-tag">分镜免费</span></div>'+tools()+
      '<label class="rw-field">片名<input id="rwName" placeholder="给这条作品起个名字" value="'+esc(b.title)+'"></label>'+
      '<div class="rw-tabs">'+['口播','短剧'].map(f=>tab('format',f,f==='口播'?'单人口播':'多人短剧',f==='口播'?'audio':'users',b.format)).join('')+'</div>'+
      '<label class="rw-field">'+(b.format==='口播'?'只粘贴要念的话，不写角色名':'一行一句，按「角色名：台词」填写')+
      '<textarea rows="7" id="rwScript" placeholder="'+(b.format==='口播'?'粘贴口播正文。想精确控制分镜，请换行后选按行分镜。':'爸爸：我拍了很多风景。\n女儿：怎么照片里全是我？')+'">'+esc(b.text)+'</textarea></label>'+
      '<div class="rw-row"><small id="rwChars">'+b.text.length+' / 6000</small><label class="rw-check"><input type="checkbox" id="rwNatural"'+(b.natural?' checked':'')+'>按标点分镜</label></div>'+
      '<div id="rwCast"></div><small>不勾选时按行分镜。点每镜下方的景别，看表演提示。只有台词会被念出来。</small></section>'+
      '<section class="rw-preview rw-board"><div class="rw-row"><h2>分镜预览</h2><span id="rwStats"></span></div><div id="rwShots"></div>'+
      '<div class="rw-run"><small>另建作品，不改原稿。生成视频时另计费。</small>'+btn('save','建作品','plus','class="rw-main"')+'</div></section>';
    }
    function preview(){
      const b=m.board,save=q('[data-rw=save]'),cast=q('#rwCast'),shots=q('#rwShots');
      q('#rwChars').textContent=b.text.length+' / 6000';
      let parsed;
      try{parsed=analyze(b.text,b.format,b.natural);}
      catch(e){
        cast.replaceChildren();q('#rwStats').textContent='';save.disabled=true;shots.innerHTML='<div class="rw-blank">'+icon('slate')+'<p>'+esc(e.message)+'</p></div>';return;
      }
      const {rows,roles}=parsed;
      b.cast=suggestCast(roles,ctx.actors,b.cast,ctx.host);
      cast.innerHTML=roles.map((role,i)=>'<label class="rw-field">'+esc(role)+'<select data-role="'+i+'">'+(b.cast.has(role)?'':opt('','请选择演员',''))+ctx.actors.map(a=>opt(a.id,a.label,b.cast.get(role))).join('')+'</select></label>').join('');
      q('#rwStats').textContent=(parsed.merged?'已合并相邻短句 · ':'')+roles.length+' 人 · '+rows.length+' 镜';
      const cues=window.ShotRhythm?.plan(rows,b.format);
      shots.innerHTML=rows.map(({role,text},i)=>{
        const a=ctx.actors.find(a=>a.id===b.cast.get(role));
        const cue=cues?.[i];
        const note=cue?'<details><summary>'+esc(roles.length>2?'关系中景':cue.framing)+' · '+esc(cue.beat)+'</summary><small>'+esc(cue.action)+'</small></details>':'';
        return '<article data-tone="'+(roles.indexOf(role)%3)+'"><b>'+String(i+1).padStart(2,'0')+'</b><div><small>'+esc((b.format==='短剧'?role+' · ':'')+(a?.label||'请选择演员'))+'</small><p>'+esc(text)+'</p>'+note+'</div></article>';
      }).join('');
      save.disabled=false;
      save.lastChild.textContent=m.savedId&&m.savedBoard===boardKey()?'打开作品':'建作品';
    }
    function boardKey(){
      const b=m.board;return JSON.stringify([b.title,b.format,b.text,b.natural,[...b.cast]]);
    }
    const goResult=()=>q('#rwResults')?.scrollIntoView({block:'start'});
    async function toBoard(text,title,format){
      if(m.board.text&&m.board.text!==text&&m.board.text!==m.text&&boardKey()!==m.savedBoard&&
        !await ask('换一份台词？','将替换原稿分镜里暂存的文字，已建作品不受影响。','换成这份'))return;
      check();if(text!==m.board.text||format!==m.board.format)m.board=boardDraft(text,title,format);
      mode='board';render();return true;
    }
    // 一稿多用 → 开头对比 → 分镜 reuses this desk so the three drafts survive the round-trip.
    d.useOpening=async row=>{
      if(!live()||busy)return false;
      return toBoard(row.text,row.title,row.format);
    };
    async function chooseSource(row){
      const current=mode==='write'?m.text:m.board.text;
      if(current&&current!==row.text&&!await ask('换成这份内容？','输入框里的文字会被替换，原作品会保留。','替换'))return;
      check();
      if(mode==='write'){m.text=row.text;m.sourceTitle=row.title;}
      else m.board=boardDraft(row.text,row.title);
      picker=false;render();
    }
    async function saveBoard(){
      const b=m.board,key=boardKey();
      if(!b.title.trim()||b.title.length>80){q('#rwName').focus();return notify('请填写 1 到 80 字的片名。',true);}
      const parsed=analyze(b.text,b.format,b.natural);
      const lines=castRows(parsed.rows,b.cast);
      await run('正在打开分镜…',async()=>{
        if(!m.savedId||key!==m.savedBoard){
          if(b.last!==key){b.last=key;b.request=ctx.id();}
          const result=await api('/rework/board',{method:'POST',data:{request_id:b.request,title:b.title.trim(),format:b.format,lines},signal:window.AbortSignal?.timeout?.(40000)});
          check();m.savedBoard=key;m.savedId=result.id;
        }
        check();q('[data-rw=save]').lastChild.textContent='打开作品';
      });
      check();await ctx.openProject(m.savedId);
    }
    function chosen(){
      const r=m.result[m.active];
      if(!r.title.trim()||r.title.length>80||!r.body.trim()||r.body.length>2000)throw Error('请填写 1 到 80 字标题、1 到 2000 字正文。');
      return r;
    }
    async function act(action,id){
      if(busy)return;if(!live())return close();
      notify('');
      if(action==='openings'){
        const row=m.result[m.active];
        if(!row.body.trim())throw Error('先写几句正文。');
        return ctx.openings({title:row.title,text:row.body,format:{video:'口播',post:'图文',follow:'短剧'}[m.active]});
      }
      if(action==='cloud')return offerSave();
      if(action==='dismiss'){q('#rwSaveBar').hidden=true;return q('[data-rw=cloud]').focus();}
      if(action==='sync'||action==='fork')return syncDraft(action==='fork');
      if(action==='close'){close();return;}
      if(action==='back'){picker=false;return render();}
      if(action==='reset'){
        if(hasContent(m)&&!await ask('清空暂存内容？','本页的材料、三份稿和分镜预览将清空。已保存的日历和作品不受影响。','清空'))return;
        check();memory=m=fresh(space);m.board=boardDraft('');picker=false;render();return;
      }
      if(action==='mode'){
        mode=id;
        if(id==='board'&&!m.board.text&&m.text)m.board=boardDraft(m.text,m.sourceTitle);
        if(id==='write'&&!m.text&&m.board.text){m.text=m.board.text;m.sourceTitle=m.board.title;}
        render('[data-rw=mode][aria-pressed=true]');return;
      }
      if(action==='picker')return pickSource();
      if(action==='sample'||action==='use')return chooseSource(action==='sample'?{title:'爸爸镜头里的风景',text:sample}:sources[id]);
      if(action==='direct')return toBoard(m.text,m.sourceTitle,infer(m.text));
      if(action==='format'){if(m.board.format!==id){m.board.format=id;m.board.cast.clear();}render('[data-rw=format][aria-pressed=true]');return;}
      if(action==='save')return saveBoard();
      if(action==='generate'){
        if(!m.text.trim()||m.text.length>6000)throw Error('请放入不超过 6000 字的材料。');
        if(hasURL(m.text)&&m.text.replace(/(?:https?:\/\/|www\.)\S+/gi,'').trim().length<16)throw Error('链接里讲了什么？先粘贴正文或字幕，避免写跑题。');
        if(!ctx.ready())throw Error('请先在模型设置里连接文案模型。原稿分镜可以直接用。');
        if(!await ask('确认写三份稿？','原文、受众和要求会交给本空间的文案模型，按量计费。'+(m.result?'成功后将替换现有三份稿，请先下载需要保留的内容。':'不会自动建作品或发布。'),'确认写稿'))return;
        check();return run('正在写口播、图文和双人短剧…',async()=>{
          const result=await api('/rework',{method:'POST',data:{text:m.text,audience:m.audience,purpose:m.purpose},signal:window.AbortSignal?.timeout?.(155000)});
          check();m.result=result;m.active='video';m.generatedFrom=fields();m.stored={};render();goResult();
        });
      }
      if(action==='output'){m.active=id;results();q('[data-rw=output][aria-pressed=true]').focus({preventScroll:true});return;}
      if(action==='all'){
        saveText('一稿多用',Object.keys(names).map(k=>'【'+names[k]+'】'+m.result[k].title+'\n\n'+m.result[k].body).join('\n\n────────\n\n'));return;
      }
      const r=chosen();
      if(action==='plan')return run('正在保存计划…',async()=>{
        await api('/plans',{method:'POST',data:{title:r.title,brief:r.body,kind:m.active==='post'?'post':'video',status:'draft'},signal:window.AbortSignal?.timeout?.(20000)});
        check();m.stored[m.active]=JSON.stringify(r);count();notify('已存到内容日历的「未排期」，随时可以改期。');
      });
      if(action==='copy'){
        try{await navigator.clipboard.writeText(r.title+'\n\n'+r.body);notify('标题和正文已复制。');}
        catch{q('#rwBody').select();notify('浏览器未允许复制，已选中正文，按复制键即可。',true);}
        return;
      }
      if(action==='next'){
        if(m.active==='post')return ctx.post({title:r.title,text:r.body});
        return toBoard(r.body,r.title,m.active==='follow'?'短剧':'口播');
      }
    }
    function input(t){
      if(!live()||busy)return;
      if(q('#rwNote').classList.contains('error'))notify('');
      if(t.id==='rwFind'){query=t.value;sourceResults();return;}
      if(t.id==='rwScript'||t.id==='rwName'||t.id==='rwNatural'){
        if(t.id==='rwScript')m.board.text=t.value;
        if(t.id==='rwName'){m.board.title=t.value;q('[data-rw=save]').lastChild.textContent='建作品';return;}
        if(t.id==='rwNatural')m.board.natural=t.checked;
        preview();return;
      }
      if(t.id==='rwHeading'||t.id==='rwBody'){
        m.result[m.active][t.id==='rwHeading'?'title':'body']=t.value;count();return;
      }
      if(t.id==='rwText'){m.text=t.value;m.sourceTitle='';q('#rwLength').textContent=m.text.length+' / 6000';}
      if(t.id==='rwAudience')m.audience=t.value;
      if(t.id==='rwPurpose')m.purpose=t.value;
      if(q('#rwOld'))q('#rwOld').hidden=m.generatedFrom===fields();
    }
    d.addEventListener('click',e=>{
      e.stopPropagation();const b=e.target.closest('[data-rw]');if(!b||b.disabled)return;
      void act(b.dataset.rw,b.dataset.id).catch(e=>{
        const msg=e.name==='TimeoutError'?'还没收到结果，请先核对，再决定是否重试。':e.message;
        if(live())notify(msg,true);else if(ctx.valid())ctx.fail(msg);
      }).finally(()=>{if(live())shelfStatus();});
    });
    d.addEventListener('input',e=>{e.stopPropagation();if(!e.isComposing){input(e.target);shelfStatus();}});
    d.addEventListener('compositionend',e=>{input(e.target);shelfStatus();});
    d.addEventListener('change',e=>{
      e.stopPropagation();const t=e.target;
      if(!live()||busy||!t.matches('[data-role]'))return;
      const b=m.board,{roles}=analyze(b.text,b.format,b.natural),role=roles[Number(t.dataset.role)];
      const prior=b.cast.get(role),other=roles.find(k=>k!==role&&b.cast.get(k)===t.value);
      if(other)b.cast.set(other,prior);
      b.cast.set(role,t.value);preview();q('[data-role="'+t.dataset.role+'"]')?.focus({preventScroll:true});
      shelfStatus();notify(other?'已对调两位演员，请核对分镜。':'');
    });
    const escape=()=>{if(!busy){if(!q('#rwSaveBar').hidden){q('#rwSaveBar').hidden=true;return q('[data-rw=cloud]').focus();}if(picker){picker=false;render();}else close();}};
    d.addEventListener('keydown',e=>{
      e.stopPropagation();if(e.isComposing||e.keyCode===229)return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(!busy&&!e.repeat)offerSave();return;}
      if(e.key==='Enter'&&e.target.id==='rwCloudName'){e.preventDefault();q('[data-rw=sync]')?.click();return;}
      if(e.key==='Escape'){e.preventDefault();if(!e.repeat)escape();}
    });
    d.addEventListener('cancel',e=>{e.preventDefault();escape();});
    window.addEventListener('beforeunload',guard);d.showModal();render();
  }
  return {open,discard,analyze,infer,castRows,splitLine,suggestCast,pack,unpack};
})();
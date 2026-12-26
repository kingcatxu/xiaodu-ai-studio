// The page editor owns a separate draft. Script import is read-only.
window.PostStudio=(()=>{
  'use strict';
  const themes={ink:'午夜蓝',mint:'青屿',sunset:'落日',paper:'书页'};
  const ratios=['3:4','1:1','9:16'];
  const page=(title='',body='')=>({title,body,image:'',layout:'auto',focus:50});
  const copy=o=>JSON.parse(JSON.stringify(o));
  const sample=()=>({title:'下班前，给明天留十分钟',caption:'试过好多待办清单，我最常用的只是一张纸。今天下班前，试着写下这三行。',tags:['工作日常','时间管理'],ratio:'3:4',theme:'mint',pages:[
    page('下班前，给明天留十分钟','只写三行字，明早坐下来就知道从哪件事开始。'),
    page('第一行，先做什么？','把“准备汇报”改成“打开上周报表，把销量最高的三款标出来”。明天一开电脑，就能直接开干。'),
    page('第二行，还在等谁？','同事答应明早给你报价。把他的名字和约好的时间写下来，省得一上班就在聊天记录里翻。'),
    page('最后，划掉一件事','那张没人再看的周报，先问问还有没有人需要。明天的清单，也可以比今天短一点。')
  ]});
  function local(brief,title){
    const text=brief.trim().replace(/\r\n?/g,'\n');
    if(!text)throw Error('先粘贴要排版的文字，或者直接新建空白图文。');
    const parts=[],lines=text.split(/\n+/).map(t=>t.trim()).filter(Boolean);
    const first=lines[0],isTitle=lines.length>1&&first.length<=30&&(title?first===title:!/[。；：:]/u.test(first));
    if(isTitle)lines.shift();
    const heading=title||(isTitle?first:first.match(/^[^。！？]+[！？]?/u)?.[0].trim()||first);
    for(const line of lines){
      const sentences=line.match(/[^。！？；]*[。！？；]+|[^。！？；]+$/gu)||[line];
      for(const sentence of sentences){
        let s=sentence;
        while(s){
          let piece='';
          for(const c of Array.from(s).slice(0,115)){if(piece.length+c.length>180)break;piece+=c;}
          if(!parts.length||parts.at(-1).length+piece.length>180||Array.from(parts.at(-1)+piece).length>116)parts.push(piece);
          else parts[parts.length-1]+=piece;
          s=s.slice(piece.length);
        }
      }
      if(parts.length&&parts.at(-1).length<62)parts[parts.length-1]+='\n';
      else parts.push('');
    }
    const pages=parts.map(s=>s.trim()).filter(Boolean).map(s=>page('',s));
    if(heading&&heading.length<=30&&(title||isTitle)){
      if(pages.length>1&&pages.length<12)pages.unshift(page(heading));
      else if(isTitle||heading!==pages[0]?.body)pages[0].title=heading;
    }
    if(!pages.length||pages.length>12||pages.some(p=>p.body.length>180))throw Error('这份材料直接排版会超过一组的容量。请分成几篇，或让 AI 提炼重点。原文还在。');
    return {title:Array.from(heading||'一篇新图文').slice(0,40).join(''),ratio:'3:4',theme:'ink',caption:text.length<=1800?text:'',tags:[],pages};
  }
  const fields=({title,ratio,theme,caption,tags,pages})=>copy({title,ratio,theme,caption,tags,pages});
  const tagsFrom=value=>[...new Set(value.split(/[\s#，,、]+/u).map(s=>s.trim()).filter(Boolean))];
  const publish=p=>[p.title,p.caption,p.tags.map(s=>'#'+s).join(' ')].filter(Boolean).join('\n\n');
  const normalize=s=>String(s||'').normalize('NFKC').toLowerCase();
  const query=(p,term)=>normalize(term).trim().split(/\s+/u).every(x=>normalize([p.title,p.caption,...p.tags,...p.pages.flatMap(a=>[a.title,a.body])].join(' ')).includes(x));
  const validText=p=>{
    if(!p.title.trim())return '请给这组图文起个标题。';
    if(p.tags.length>10||p.tags.some(t=>t.length>24))return '最多加 10 个话题，每个不超过 24 字。';
    if(p.title.length>80||p.caption.length>1800||p.pages.some(t=>t.title.length>36||t.body.length>180))return '有文字超长，请检查标题与正文。';
    return '';
  };
  // A slow library response can arrive after the user has saved a new post.
  // Trashed posts are included in the same collection, with a newer revision.
  function mergePosts(current,incoming){
    const rows=new Map(current.map(row=>[row.id,row]));
    for(const row of incoming){
      if((rows.get(row.id)?.revision??0)<row.revision)rows.set(row.id,row);
    }
    return [...rows.values()].sort((a,b)=>b.updated_at.localeCompare(a.updated_at));
  }
  let root;
  async function open(ctx){
    if(root?.open)return;
    const {esc,icon,api}=ctx,dialog=document.createElement('dialog');
    root=dialog;dialog.id='postStudio';dialog.setAttribute('aria-labelledby','psName');
    document.body.append(dialog);
    const $=s=>dialog.querySelector(s),$$=s=>[...dialog.querySelectorAll(s)];
    const themesList=Object.keys(themes);
    const btn=(act,text,img='',cls='',attrs='')=>'<button type="button" class="ps-btn '+cls+'" data-ps="'+act+'" '+attrs+'>'+(img?icon(img):'')+text+'</button>';
    const tool=(act,label,img,attr='')=>btn(act,'',img,'ps-tool','title="'+label+'" aria-label="'+label+'" '+attr);
    let doc=null,at=0,tab='write',list=[],trash=false,find='',brief='',sourceTitle='',mode='guide',count=5,view='start',busy=false,rev=0;
    let saved='',savedBrief='',usesBrief=false,loading=true,listError='',undo=[],redo=[],paintId=0,saveFailed=false;
    const cache=new Map(),art=window.PostArt;
    const live=()=>root===dialog&&dialog.open&&ctx.valid();
    const briefChanged=()=>!!brief.trim()&&brief!==savedBrief;
    const dirty=()=>doc?JSON.stringify(fields(doc))!==saved:briefChanged();
    const assertSpace=()=>{if(!live())throw Error('账号已变化，请重新打开图文创作。');};
    const notify=(text,bad=false)=>{
      const bar=$('#psNotice');if(!bar)return;
      bar.hidden=!text;bar.classList.toggle('ps-error',bad);bar.querySelector('span').textContent=text||'';
    };
    function layout(body,title,side=''){
      rev++;
      $('#psVideo')?.pause();
      dialog.dataset.view=view;
      dialog.innerHTML='<header class="ps-top">'+tool(doc?'back':'exit',doc?'返回图文库':'返回工作台','chevron-right','data-back')+
        '<h1 id="psName">'+esc(title)+'</h1>'+side+'</header><div id="psNotice" role="status" hidden><span></span>'+tool('dismiss','关闭提示','close')+'</div>'+body+
        '<div class="ps-wait" hidden role="status"><span></span></div>';
      $('#psName').tabIndex=-1;$('#psName').focus({preventScroll:true});
    }
    async function run(label,fn){
      if(busy||!live())return;
      busy=true;
      const wait=$('.ps-wait');wait.hidden=false;wait.querySelector('span').textContent=label;
      const surfaces=$$('.ps-top,.ps-surface');for(const node of surfaces)node.inert=true;
      try{await fn();}catch(e){if(live())notify(e.message||'操作没完成，请重试。',true);}
      finally{busy=false;wait.hidden=true;for(const node of surfaces)node.inert=false;}
    }
    function loadImage(id){
      if(!id)return Promise.resolve(null);
      const a=ctx.assets().find(a=>a.id===id);
      if(!a)return Promise.reject(Error('找不到原图，请重新选图。'));
      if(!cache.has(id)){
        const image=new Image();
        const job=new Promise((resolve,reject)=>{
          image.onload=()=>resolve(image);
          image.onerror=()=>{cache.delete(id);reject(Error('有图片没加载成功，请重新选图或刷新。'));};
          image.src=a.url;
        });
        cache.set(id,job);
        if(cache.size>16)cache.delete(cache.keys().next().value);
      }
      return cache.get(id);
    }
    async function draw(canvas,p,index,full=false){
      if(!canvas||!art||!p.pages[index])return;
      const page=p.pages[index],token=++paintId;canvas._paint=token;
      try{
        const image=page.image&&page.layout!=='text'?await loadImage(page.image):null;
        if(!canvas.isConnected||token!==canvas._paint)return;
        const out=full?canvas:document.createElement('canvas');
        const {warning}=art.draw(out,p,index,{image});
        if(!full){
          canvas.width=canvas.hasAttribute('data-demo')?680:canvas.hasAttribute('data-cover')?450:190;canvas.height=Math.round(canvas.width*out.height/out.width);
          canvas.getContext('2d').drawImage(out,0,0,canvas.width,canvas.height);
        }else if($('#psWarn'))$('#psWarn').textContent=warning||'';
      }catch(e){
        if(canvas.isConnected&&token===canvas._paint){
          canvas.width=canvas.width;
          if(full)notify(e.message,true);else canvas.parentElement.classList.add('ps-missing');
        }
      }
    }
    let observer;
    function covers(){
      observer?.disconnect();
      const local=visible(),example=sample();
      const paint=c=>{
        const p=c.dataset.cover==='sample'?example:local[Number(c.dataset.cover)];
        if(p)void draw(c,p,0);
      };
      observer=new IntersectionObserver(entries=>entries.filter(e=>e.isIntersecting).forEach(e=>{observer.unobserve(e.target);paint(e.target);}),{rootMargin:'100px'});
      $$('[data-cover]').forEach(c=>observer.observe(c));
    }
    const visible=()=>list.filter(p=>!!p.deleted_at===trash&&query(p,find));
    function cards(){
      const grid=$('#psCards');if(!grid)return;
      const items=visible();
      $('#psTotal').textContent=loading?'':items.length+' 篇';
      grid.innerHTML=(loading&&!items.length)?'<p class="ps-empty">正在打开图文库…</p>':(listError?'<div class="ps-empty">'+esc(listError)+btn('reload','重新加载')+'</div>':'')+(
        !items.length?listError?'':'<div class="ps-empty">'+(find?'没有匹配的图文。'+btn('clear','清除搜索'):trash?'暂时没有删除的图文。':'保存后，图文会出现在这里。')+'</div>':
        items.map((p,i)=>'<article class="ps-card"><button class="ps-cover" data-ps="'+(trash?'recover':'open')+'" data-id="'+esc(p.id)+'"><canvas data-cover="'+i+'" aria-hidden="true"></canvas><b>'+esc(p.title)+'</b></button><div><small>'+p.pages.length+' 页 · '+esc(p.ratio)+'</small>'+
          (trash?btn('recover','恢复','','','data-id="'+esc(p.id)+'"'):tool('duplicate','复制图文','copy','data-id="'+esc(p.id)+'"')+tool('delete','移到已删除','trash','data-id="'+esc(p.id)+'"'))+'</div></article>').join(''));
      covers();
    }
    async function reload(){
      loading=true;cards();
      try{
        const result=await api('/posts');assertSpace();list=mergePosts(list,result.items);listError='';
      }catch(e){listError=e.message||'图文库暂时无法打开。';}
      finally{loading=false;if(live())cards();}
    }
    function home(){
      observer?.disconnect();doc=null;view='start';saveFailed=false;
      const scripts=ctx.scripts();
      layout('<main class="ps-surface ps-home"><div class="ps-home-grid"><section class="ps-intro"><span class="ps-kicker">一组图 + 一篇配文</span>'+
        '<h2>想把什么事讲清楚？</h2><div class="ps-brief"><textarea id="psBrief" rows="5" aria-label="图文主题或原文" placeholder="给一句想法，让 AI 帮你写。已有稿子？粘贴原文就能直接排版。">'+esc(brief)+'</textarea>'+
        '<div class="ps-row">'+(scripts.length?'<select aria-label="导入剧本" id="psScript"><option value="">从剧本导入</option>'+scripts.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.title)+'</option>').join('')+'</select>':'')+
        (ctx.homeText?btn('import-home','用首页文字','','ps-plain'):'')+'<small id="psChars">'+brief.length+' / 4000</small></div></div>'+
        '<div class="ps-mode">'+[['guide','实用清单'],['story','讲个故事'],['opinion','聊个观点']].map(([id,name])=>btn('mode',name,'','','data-id="'+id+'" aria-pressed="'+(id===mode)+'"')).join('')+
        '<select aria-label="AI 生成页数" id="psCount">'+Array.from({length:9},(_,i)=>'<option value="'+(i+2)+'"'+(count===i+2?' selected':'')+'>'+(i+2)+' 页</option>').join('')+'</select></div>'+
        '<div class="ps-actions">'+btn('auto','AI 写图文','spark','ps-primary')+btn('local','原文排版','layout')+'</div>'+
        '<p class="ps-note">'+(ctx.ready()?'AI 写稿按模型用量计费，原文排版免费。':'原文排版免费。用 AI 写稿前，先连接文案模型。'+btn('settings','去设置','','ps-link'))+'</p></section>'+
        '<aside class="ps-demo"><div class="ps-stack"><canvas data-demo="2"></canvas><canvas data-demo="1"></canvas><canvas data-demo="0"></canvas></div>'+
        btn('sample','打开示例，试着改一改','edit','ps-plain')+'</aside></div>'+
        '<section class="ps-collection"><div class="ps-bar"><h2>我的图文</h2><small id="psTotal"></small>'+
        btn('trash',trash?'返回图文库':'已删除',trash?'folder':'trash','ps-plain')+
        '<input type="search" placeholder="搜标题、正文或话题" aria-label="搜索图文" id="psFind" value="'+esc(find)+'"></div><div id="psCards"></div></section></main>',
        '图文创作',btn('blank','空白图文','plus','ps-right'));
      const demo=sample();
      $$('[data-demo]').forEach(c=>void draw(c,demo,Number(c.dataset.demo)));
      cards();
    }
    function begin(item,fromBrief=false){
      usesBrief=fromBrief;
      observer?.disconnect();view='edit';doc=copy(item);at=0;tab='write';undo=[];redo=[];saveFailed=false;
      saved=item.id?JSON.stringify(fields(item)):'';
      renderEditor();
    }
    function stateLine(){
      if(!doc)return;
      $('#psStatus').textContent=saveFailed?'保存失败':dirty()?'未保存':'已保存';
      $('#psStatus').classList.toggle('ps-changed',dirty());
      $('[data-ps=undo]').disabled=!undo.length;$('[data-ps=redo]').disabled=!redo.length;
      $('[data-ps=save]').textContent=saveFailed?'另存副本':'保存';
      $('#psPageNo').textContent=(at+1)+' / '+doc.pages.length;
      const t=$('#psDocTitle');if(t&&t.value!==doc.title)t.value=doc.title;
    }
    function record(){
      const point={data:fields(doc),at};
      if(!undo.length||JSON.stringify(undo.at(-1))!==JSON.stringify(point))undo.push(point);
      if(undo.length>60)undo.shift();
      redo=[];
    }
    function travel(from,to){
      if(!from.length)return;
      to.push({data:fields(doc),at});const prior=from.pop();
      Object.assign(doc,prior.data);at=prior.at;renderEditor();
    }
    function preview(){
      stateLine();const sheet=$('#psPreview');
      if(!sheet)return;
      const [w,h]=doc.ratio.split(':').map(Number);
      $('#psArt').style.setProperty('--ratio',w/h);
      $('#psArt').dataset.ratio=doc.ratio;
      $('#psWarn').textContent='';
      void draw(sheet,doc,at,true);
      $$('[data-idx]').forEach(node=>{
        const i=Number(node.dataset.idx);
        node.setAttribute('aria-pressed',String(i===at));
        if(i===at||!node.dataset.painted){
          const p=doc.pages[i];node.dataset.painted='1';
          node.title='第 '+(i+1)+' 页 · '+(p.title||p.body).slice(0,42);
          void draw(node.querySelector('canvas'),doc,i);
        }
      });
    }
    const choice=(act,id,name,value)=>btn(act,name,'','','data-id="'+esc(id)+'" aria-pressed="'+(value===id)+'"');
    function field(name,label,value,max,rows){
      const input=' id="psF_'+name+'" data-field="'+name+'" maxlength="'+max+'"';
      return '<label class="ps-field"><span>'+label+'<small id="psC_'+name+'">'+value.length+' / '+max+'</small></span>'+
        (rows?'<textarea rows="'+rows+'"'+input+'>'+esc(value)+'</textarea>':'<input'+input+' value="'+esc(value)+'">')+'</label>';
    }
    function details(){
      const p=doc.pages[at],box=$('#psFields');
      $('#psVideo')?.pause();
      const movies=tab==='photo'?ctx.videos():[];
      $$('[data-ps=tab]').forEach(b=>b.setAttribute('aria-pressed',String(tab===b.dataset.id)));
      let html='';
      if(tab==='write')html='<div class="ps-row ps-between"><b>'+(at===0?'封面':'第 '+(at+1)+' 页')+'</b><small>修改后即时预览</small></div>'+
        field('title','页标题',p.title,36,2)+field('body','正文',p.body,180,5)+
        '<div class="ps-row ps-split">'+btn('split','在光标处分成两页','scissors','ps-plain')+'</div>'+
        '<div class="ps-row ps-step">'+btn('left','前移','','','aria-label="前移一页"'+(!at?' disabled':''))+btn('right','后移','','','aria-label="后移一页"'+(at===doc.pages.length-1?' disabled':''))+
        btn('clone','复制页','','',doc.pages.length>=12?'disabled':'')+tool('remove','移除本页','trash',doc.pages.length===1?'disabled':'')+'</div>';
      if(tab==='photo')html='<b>本页图片</b><div class="ps-choice">'+[['auto','图文'],['photo','大图'],['text','纯文字']].map(([id,label])=>choice('layout',id,label,p.layout)).join('')+'</div>'+
        '<label class="ps-upload">'+icon('upload')+'上传新图片<input type="file" id="psUpload" accept="image/png,image/jpeg,image/webp"></label>'+
        (p.image?'<label class="ps-field">裁剪位置<input id="psFocus" type="range" min="0" max="100" value="'+p.focus+'"></label>'+btn('clear-image','移除本页配图','trash','ps-plain'):'')+
        (movies.length?'<section class="ps-capture"><label for="psMovie">从已有视频选一帧</label><select id="psMovie"><option value="">选择成片或上传过的视频</option>'+
          movies.map((m,i)=>'<option value="'+i+'">'+esc(m.name)+'</option>').join('')+'</select><div id="psFrame"></div></section>':'')+
        '<small>图片保存在当前空间的素材库。只上传有权使用的图片。</small>'+
        '<div class="ps-pics">'+ctx.assets().map(a=>'<button type="button" data-ps="image" data-id="'+esc(a.id)+'" aria-pressed="'+(a.id===p.image)+'" title="'+esc(a.name)+'"><img loading="lazy" src="'+esc(a.url)+'" alt="'+esc(a.name||'素材')+'"></button>').join('')+'</div>';
      if(tab==='style')html='<b>整组配色</b><div class="ps-themes">'+themesList.map(t=>choice('theme',t,'<i class="ps-'+t+'">Aa</i>'+themes[t],doc.theme)).join('')+'</div><b>整组比例</b><div class="ps-choice">'+ratios.map(r=>choice('ratio',r,r,doc.ratio)).join('')+'</div><small>竖版 3:4、方形 1:1、全屏 9:16。每页导出宽度为 1080 像素。</small>';
      if(tab==='publish')html=field('headline','发布标题',doc.title,80)+field('caption','发布文案',doc.caption,1800,6)+field('tags','话题 · 空格分隔',doc.tags.join(' '),260,2)+
        btn('copy','复制标题、文案和话题','copy')+'<small>整组下载含所有 PNG 图片和发布文案。平台公开发布前请核对事实与配图。</small>';
      box.innerHTML=html;box.scrollTop=0;
      const select=$('#psMovie');
      if(select)select.onchange=()=>{
        $('#psVideo')?.pause();
        const movie=movies[select.value],frame=$('#psFrame');
        if(!movie){frame.innerHTML='';return;}
        frame.innerHTML='<video id="psVideo" aria-label="定位视频画面" playsinline muted controls preload="auto"></video>'+
          '<small>拖动进度条，停在你喜欢的画面上。</small>'+btn('capture','用这一帧','image','','disabled');
        const player=$('#psVideo'),grab=$('[data-ps=capture]');
        player.onloadeddata=player.onseeked=()=>{grab.disabled=player.readyState<2;};
        player.onseeking=()=>{grab.disabled=true;};
        player.onerror=()=>notify('这段视频暂时无法播放，请换一段试试。',true);
        player.src=movie.url;
      };
    }
    function renderEditor(){
      const wide=view==='proof';
      layout('<main class="ps-surface ps-work"><aside class="ps-strip" aria-label="图文各页">'+doc.pages.map((p,i)=>'<button type="button" aria-label="第 '+(i+1)+' 页" data-ps="goto" data-idx="'+i+'"><canvas aria-hidden="true"></canvas><span>'+(i?String(i+1).padStart(2,'0'):'封面')+'</span></button>').join('')+
          tool('add','在本页后加一页','plus',doc.pages.length>=12?'disabled':'')+'</aside>'+
        '<section class="ps-main"><div class="ps-proof"><div id="psArt"><canvas id="psPreview" role="img" aria-label="当前图文排版预览"></canvas></div></div>'+
        '<span id="psWarn" role="status"></span><div class="ps-row ps-pages">'+tool('prev','上一页','chevron-right','data-back'+(!at?' disabled':''))+
        '<strong id="psPageNo"></strong>'+tool('next','下一页','chevron-right',at===doc.pages.length-1?'disabled':'')+
        btn('proof',wide?'回到编辑':'大图预览',wide?'edit':'eye','ps-plain')+btn('png','下载本页','download','ps-plain')+'</div></section>'+
        '<aside class="ps-config"><nav aria-label="图文选项">'+[['write','文字'],['photo','配图'],['style','风格'],['publish','发布']].map(([id,label])=>choice('tab',id,label,tab)).join('')+'</nav><div id="psFields"></div></aside></main>',
        '图文编辑','<input id="psDocTitle" data-field="headline" maxlength="80" aria-label="图文名称与发布标题" value="'+esc(doc.title)+'"><small id="psStatus"></small>'+
        '<div class="ps-edit-buttons ps-row">'+tool('undo','撤销','undo')+tool('redo','重做','redo')+btn('save','保存')+btn('zip','整组下载','download','ps-primary')+'</div>');
      details();preview();$('[data-idx="'+at+'"]').scrollIntoView({block:'nearest',inline:'nearest'});
    }
    function put(row){list=[row,...list.filter(p=>p.id!==row.id)];}
    function back(){
      view='start';doc=null;undo=[];redo=[];trash=false;find='';home();
    }
    function guard(e){if(busy||dirty()||briefChanged()){e.preventDefault();e.returnValue='';}}
    function close(){
      $('#psVideo')?.pause();observer?.disconnect();window.removeEventListener('beforeunload',guard);
      cache.clear();dialog.close();dialog.remove();root=null;
    }
    const ask=(title,note,label)=>ctx.confirm(title,note,label);
    async function leave(exit){
      if(busy)return;
      if(dirty()&&!await ask(doc?'放弃未保存的图文？':'离开图文创作？',doc?'本次未保存的编辑会丢失。请先保存，或者选择放弃。':'输入框里的文字不会留在这里。','放弃并返回'))return;
      if(exit||!doc)close();else back();
    }
    async function save(){
      if(!ctx.valid())return close();
      const error=validText(doc);if(error)return notify(error,true);
      if(!dirty())return notify('这版已经保存。');
      await run('正在保存…',async()=>{
        const value=fields(doc),create=!doc.id||saveFailed;
        if(!create)value.expected_revision=doc.revision;
        let item;
        try{item=await api(create?'/posts':'/posts/'+encodeURIComponent(doc.id),{method:create?'POST':'PATCH',data:value});}
        catch(e){
          if(e.status===409||e.status===404){
            saveFailed=true;stateLine();throw Error('其他页面改过这篇图文。当前内容已保留，请另存副本。');
          }
          throw e;
        }
        assertSpace();put(item);Object.assign(doc,item);saved=JSON.stringify(fields(doc));saveFailed=false;
        if(usesBrief)savedBrief=brief;
        stateLine();notify('已保存到我的图文。');
      });
    }
    function importText(item){
      brief=item.text;sourceTitle=item.title||'';
      $('#psBrief').value=brief;$('#psChars').textContent=brief.length+' / 4000';
      $('#psBrief').focus();
      if(brief.length>4000)notify('原文超过 4000 字，已完整保留。请先精简。',true);
    }
    function saveFile({blob,filename}){
      const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;
      dialog.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    }
    async function act(b){
      if(!ctx.valid())return close();
      if(busy||!live())return;
      const a=b.dataset.ps,id=b.dataset.id,which=list.find(item=>item.id===id);
      notify('');
      if(a==='dismiss')return;
      if(a==='back'||a==='exit')return leave(a==='exit');
      if(a==='reload')return reload();
      if(a==='settings'){
        if(brief.trim()&&!await ask('先去连接文案模型？','离开后这段原文不会保留。','去设置'))return;
        close();return ctx.settings();
      }
      if(a==='mode'){mode=id;$$('[data-ps=mode]').forEach(node=>node.setAttribute('aria-pressed',String(node===b)));return;}
      if(a==='import-home'){
        if(brief.trim()&&!await ask('使用首页文字？','将替换图文输入框里的内容。首页原稿会保留。','替换文字'))return;
        return importText({text:ctx.homeText});
      }
      if(a==='clear'){find='';$('#psFind').value='';cards();return;}
      if(a==='trash'){trash=!trash;find='';home();$('.ps-collection').scrollIntoView({block:'start'});return;}
      if(a==='delete'||a==='recover'){
        if(!which)return;
        if(a==='delete'&&!await ask('把图文移到已删除？','「'+which.title+'」可在图文库的已删除里恢复，原视频不会改变。','移到已删除'))return;
        return run('正在更新图文库…',async()=>{
          const result=await api('/posts/'+encodeURIComponent(id)+(a==='recover'?'/restore':''),{method:a==='delete'?'DELETE':'POST',data:{expected_revision:which.revision}});
          assertSpace();put(result);cards();notify(a==='delete'?'已移到已删除。':'已恢复到图文库。');
        });
      }
      if(a==='open'&&which)return begin(which);
      if(a==='duplicate'&&which)return begin({...fields(which),title:(which.title+' · 副本').slice(0,80)});
      if(a==='blank')return begin({...sample(),title:'未命名图文',pages:[page()],caption:'',tags:[]});
      if(a==='sample')return begin(sample());
      if(a==='auto'||a==='local'){
        if(!brief.trim()||brief.length>4000)throw Error('请先输入 1 到 4000 字的内容。');
        const withoutLinks=brief.replace(/(?:https?:\/\/|(?:[a-z0-9-]+\.)*douyin\.com\/)\S+/gi,'');
        if(withoutLinks!==brief&&withoutLinks.trim().length<25)
          throw Error('这里不读取网页内容。请粘贴正文或先在首页核对链接，再导入剧本。');
        if(a==='local')return begin(local(brief,sourceTitle),true);
        if(!ctx.ready())throw Error('还没连接文案模型。可以先用原文排版，或在模型设置中连接。');
        if(!await ask('用 AI 写 '+count+' 页图文？','将把输入框里的文字交给本空间的文案模型，按实际用量计费。不会自动生成视频或发布。','确认写稿'))return;
        return run('正在写标题、正文和发布文案…',async()=>{
          const item=await api('/posts/write',{method:'POST',data:{brief,count,mode}});
          assertSpace();begin({...item,ratio:'3:4',theme:mode==='guide'?'mint':mode==='story'?'paper':'ink'},true);
          notify('文案和排版已生成。请核对事实，配图可在右侧或下方更换。');
        });
      }
      if(!doc)return;
      const p=doc.pages[at];
      if(a==='save')return save();
      if(a==='undo')return travel(undo,redo);
      if(a==='redo')return travel(redo,undo);
      if(a==='tab'){tab=id;details();return;}
      if(a==='copy'){
        const text=publish(doc);
        try{await navigator.clipboard.writeText(text);notify('已复制发布文案。');}
        catch{const field=document.createElement('textarea');field.readOnly=true;field.value=text;field.setAttribute('aria-label','手动复制发布文案');$('#psFields').prepend(field);field.select();notify('文案已选中，请手动复制。');}
        return;
      }
      if(a==='capture'){
        const player=$('#psVideo');
        if(!player||player.readyState<2||player.seeking)throw Error('请等画面加载完再截取。');
        player.pause();
        return run('正在提取画面…',async()=>{
          const canvas=document.createElement('canvas'),scale=Math.min(1,2160/Math.max(player.videoWidth,player.videoHeight));
          canvas.width=Math.round(player.videoWidth*scale);canvas.height=Math.round(player.videoHeight*scale);
          canvas.getContext('2d').drawImage(player,0,0,canvas.width,canvas.height);
          const file=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));
          if(!file)throw Error('取帧失败，请重试。');
          await attachImage(new File([file],'画面-'+Math.round(player.currentTime*1000)+'.jpg',{type:'image/jpeg'}));
        });
      }
      if(a==='png'||a==='zip'){
        const error=validText(doc);if(error)throw Error(error);
        return run('正在导出图片…',async()=>{
          const out=await art.export(fields(doc),{index:a==='png'?at:undefined,loadImage,progress:(n,total)=>{$('.ps-wait span').textContent='正在导出 '+n+' / '+total;}});
          assertSpace();saveFile(out);notify('已开始下载。'+(dirty()?'草稿还没保存。':''));
        });
      }
      if(a==='proof'){view=view==='proof'?'edit':'proof';return renderEditor();}
      if(a==='goto'||a==='prev'||a==='next'){
        at=Math.min(doc.pages.length-1,Math.max(0,a==='goto'?Number(b.dataset.idx):at+(a==='next'?1:-1)));return renderEditor();
      }
      if(['layout','theme','ratio','image','clear-image'].includes(a)){
        record();
        if(a==='theme')doc.theme=id;else if(a==='ratio')doc.ratio=id;else if(a==='layout')p.layout=id;
        else{p.image=id||'';if(!id||p.layout==='text')p.layout='auto';p.focus=50;}
        details();if(a==='theme'||a==='ratio')$$('[data-idx]').forEach(t=>delete t.dataset.painted);
        return preview();
      }
      if(['add','clone','split'].includes(a)){
        if(doc.pages.length>=12)throw Error('一组最多 12 页。');
        const caret=$('#psF_body')?.selectionStart;
        if(a==='split'&&(!caret||caret>=p.body.length))throw Error('先把光标放在正文中想要分开的位置。');
        record();
        const next=a==='clone'?copy(p):page();
        if(a==='split'){next.body=p.body.slice(caret);p.body=p.body.slice(0,caret);}
        doc.pages.splice(++at,0,next);tab='write';
      }else if(a==='remove'&&doc.pages.length>1){
        record();doc.pages.splice(at,1);at=Math.min(at,doc.pages.length-1);
      }else if(a==='left'||a==='right'){
        const n=at+(a==='right'?1:-1);if(!doc.pages[n])return;
        record();[doc.pages[n],doc.pages[at]]=[p,doc.pages[n]];at=n;
      }else return;
      renderEditor();
    }
    async function attachImage(file){
      assertSpace();
      const form=new FormData();form.append('file',file);
      const asset=await api('/assets/upload',{method:'POST',body:form});
      assertSpace();ctx.addAsset(asset);record();
      Object.assign(doc.pages[at],{image:asset.id,focus:50,layout:'auto'});details();preview();
    }
    async function change(t){
      if(!live()||busy)return;
      if(t.id==='psCount'){count=Number(t.value);return;}
      if(t.id==='psScript'){
        const row=ctx.scripts().find(p=>p.id===t.value);t.value='';
        if(row&&(!brief.trim()||await ask('导入这份剧本？','替换输入框里的文字，原剧本会保留。','导入剧本')))importText(row);
      }
      if(t.id==='psUpload'){
        const file=t.files[0];t.value='';if(!file)return;
        if(!['image/png','image/webp','image/jpeg'].includes(file.type)||file.size>12*1024*1024)throw Error('请选择 12 MB 以内的 PNG、JPG 或 WebP 图片。');
        await run('正在上传图片…',()=>attachImage(file));
      }
    }
    function input(t){
      if(busy)return;
      if(t.id==='psBrief'){
        brief=t.value;sourceTitle='';$('#psChars').textContent=brief.length+' / 4000';return;
      }
      if(t.id==='psFind'){find=t.value;cards();return;}
      if(!doc)return;
      const name=t.dataset.field;
      if(!name&&t.id!=='psFocus')return;
      if(!t._edited){record();t._edited=true;}
      if(t.id==='psFocus')doc.pages[at].focus=Number(t.value);
      else{
        if(name==='tags')doc.tags=tagsFrom(t.value);
        else if(name==='headline'){
          doc.title=t.value;
          const title=$('#psF_headline');if(title&&title!==t)title.value=t.value;
        }else if(name==='caption')doc.caption=t.value;
        else{
          const p=doc.pages[at];
          if(name==='title'&&at===0&&!doc.id&&(doc.title==='未命名图文'||doc.title===p.title.replace(/\s+/g,' ').trim()))
            doc.title=t.value.replace(/\s+/g,' ').trim()||'未命名图文';
          p[name]=t.value;
        }
        const meter=$('#psC_'+name);
        if(meter)meter.textContent=t.value.length+' / '+(name==='headline'?80:t.maxLength);
      }
      stateLine();
      if(!['headline','caption','tags'].includes(name)){
        const n=++rev;requestAnimationFrame(()=>{if(live()&&doc&&rev===n)preview();});
      }
    }
    const fail=e=>notify(e.message||'操作没有完成。',true);
    dialog.addEventListener('paste',e=>{
      const t=e.target;
      if(!t.dataset.field||!e.clipboardData||t.maxLength<=0)return;
      const text=e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n');
      if(t.value.length+t.selectionStart-t.selectionEnd+text.length>t.maxLength){
        e.preventDefault();
        notify('这段文字放不下，原内容已保留。这个输入框最多 '+t.maxLength+' 字，请分段粘贴。',true);
      }
    });
    dialog.addEventListener('focusout',e=>{delete e.target._edited;});
    dialog.addEventListener('click',e=>{
      e.stopPropagation();const b=e.target.closest('button[data-ps]');
      if(b&&!b.disabled)void act(b).catch(fail);
    });
    dialog.addEventListener('change',e=>{e.stopPropagation();void change(e.target).catch(fail);});
    dialog.addEventListener('input',e=>{e.stopPropagation();input(e.target);});
    dialog.addEventListener('cancel',e=>{e.preventDefault();if(view==='proof'&&!busy){view='edit';renderEditor();}else void leave(false);});
    dialog.addEventListener('keydown',e=>{
      e.stopPropagation();if(e.isComposing||busy)return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(doc)void save();return;}
      if(!doc||e.target.matches('input,textarea,select'))return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
        e.preventDefault();if(e.shiftKey)travel(redo,undo);else travel(undo,redo);
      }
      if(view==='proof'&&['ArrowRight','ArrowLeft'].includes(e.key)){
        e.preventDefault();const b=$('[data-ps='+(e.key==='ArrowRight'?'next':'prev')+']');if(!b.disabled)b.click();
      }
    });
    window.addEventListener('beforeunload',guard);
    if(ctx.source){brief=ctx.source.text;sourceTitle=ctx.source.title;}
    dialog.showModal();home();
    if(ctx.source){
      try{begin(local(brief,sourceTitle),true);notify('已按原剧本排版，未调用模型。返回图文库可以继续调整原文。');}
      catch(e){fail(e);}
    }
    await reload();
  }
  return {open,local,query,validText,publish,tagsFrom,mergePosts};
})();

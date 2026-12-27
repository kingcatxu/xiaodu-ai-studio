// The page editor owns a separate draft. Script import is read-only.
window.PostStudio=(()=>{
  'use strict';
  const themes={ink:'午夜蓝',mint:'青屿',sunset:'落日',paper:'书页'};
  const ratios=['3:4','1:1','9:16'];
  const page=(title='',body='')=>({title,body,image:'',layout:'auto',focus:50});
  const blank=image=>({title:'未命名图文',pages:[{...page(),image:image||''}],caption:'',tags:[],theme:'mint',ratio:'3:4'});
  function entry(ctx,list){
    if(ctx.postId){
      const doc=list.find(p=>p.id===ctx.postId&&!p.deleted_at);
      if(!doc)throw Error('当前空间找不到这篇图文。若刚刚删除，可从「已删除」里恢复。');
      return doc;
    }
    if(ctx.imageId){
      if(!ctx.assets().some(a=>a.id===ctx.imageId&&a.url))throw Error('这张图片在当前空间已不可用，请重新选择。');
      return blank(ctx.imageId);
    }
    return null;
  }
  function movePage(pages,from,to){
    if(![from,to].every(i=>Number.isInteger(i)&&i>=0&&i<pages.length))throw Error('页序有变化，请重新选择。');
    const reordered=pages.slice();
    reordered.splice(to,0,...reordered.splice(from,1));
    return reordered;
  }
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
      // Keep a paragraph that fits on one page together. Filling the previous
      // page sentence by sentence could strand its last sentence on a new page.
      if(parts.at(-1)&&line.length<=180&&Array.from(line).length<=116&&
         (parts.at(-1).length+line.length>180||Array.from(parts.at(-1)+line).length>116))parts.push('');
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
  const tagsFrom=value=>[...new Set(value.split(/[\s#＃，,、]+/u).map(s=>s.trim()).filter(Boolean))];
  const publish=p=>[p.title,p.caption,p.tags.map(s=>'#'+s).join(' ')].filter(Boolean).join('\n\n');
  const normalize=s=>String(s||'').normalize('NFKC').toLowerCase();
  const pageMatches=(p,term)=>{
    const content=normalize(p.title+' '+p.body);
    return normalize(term).trim().split(/\s+/u).every(word=>content.includes(word));
  };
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
    if(!ctx.valid())return;
    if(root?.open)throw Error('图文编辑已在下层打开，关闭当前窗口就能回去。');
    const fromParent=!!document.querySelector('dialog[open]');
    const direct=fromParent&&!!(ctx.postId||ctx.imageId||ctx.source);
    const {esc,icon,api}=ctx,dialog=document.createElement('dialog');
    root=dialog;dialog.id='postStudio';dialog.setAttribute('aria-labelledby','psName');
    document.body.append(dialog);
    const $=s=>dialog.querySelector(s),$$=s=>[...dialog.querySelectorAll(s)];
    const themesList=Object.keys(themes);
    let brand='';
    const paletteButton=value=>{
      const selected=window.BrandColors?.parse(value);
      return '<button type="button" class="ps-btn ps-brand" data-bc="open" aria-haspopup="dialog">'+
        '<i'+(selected?' style="--picked:'+selected.color+'"':'')+'></i>品牌配色'+
        (selected?'<small>'+selected.color+'</small>':'')+'</button>';
    };
    const btn=(act,text,img='',cls='',attrs='')=>'<button type="button" class="ps-btn '+cls+'" data-ps="'+act+'" '+attrs+'>'+(img?icon(img):'')+text+'</button>';
    const tool=(act,label,img,attr='')=>btn(act,'',img,'ps-tool','title="'+label+'" aria-label="'+label+'" '+attr);
    const tableButton='<button type="button" class="ps-btn ps-table" data-pt="open" aria-haspopup="dialog">'+icon('layout')+'批量排版</button>';
    let doc=null,at=0,tab='write',list=[],trash=false,find='',brief='',sourceTitle='',mode='guide',count=5,view='start',busy=false,rev=0;
    let saved='',savedBrief='',usesBrief=false,loading=true,listError='',undo=[],redo=[],paintId=0,saveFailed=false;
    let libraryAnchor=null,pageSearch='',pageIssues=false;
    let formatView=null,chosenRatios=new Set(ratios);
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
      dialog.innerHTML='<header class="ps-top">'+tool(doc?'back':'exit',view==='formats'?'回到编辑':doc&&!direct?'返回图文库':fromParent?'返回上一步':'返回工作台','chevron-right','data-back')+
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
      const thumb=canvas.parentElement?.matches('[data-idx]')?canvas.parentElement:null;
      if(thumb){thumb.classList.remove('ps-missing');delete thumb.dataset.warning;}
      try{
        const image=page.image&&page.layout!=='text'?await loadImage(page.image):null;
        if(!canvas.isConnected||token!==canvas._paint)return;
        const out=full?canvas:document.createElement('canvas');
        const {warning}=art.draw(out,p,index,{image});
        if(!full){
          canvas.width=canvas.id==='bcPage'?820:canvas.hasAttribute('data-demo')?680:canvas.hasAttribute('data-cover')?450:190;canvas.height=Math.round(canvas.width*out.height/out.width);
          canvas.getContext('2d').drawImage(out,0,0,canvas.width,canvas.height);
          if(thumb)markPage(thumb,index,warning);
        }else if($('#psWarn'))$('#psWarn').textContent=warning||'';
      }catch(e){
        if(canvas.isConnected&&token===canvas._paint){
          canvas.width=canvas.width;
          if(full)notify(e.message,true);else canvas.parentElement.classList.add('ps-missing');
          if(thumb)markPage(thumb,index,e.message||'图片加载失败。');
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
      layout('<main class="ps-surface ps-home"><div class="ps-home-grid"><section class="ps-intro"><div class="ps-palette-row"><span class="ps-kicker">一组图 + 一篇配文</span>'+paletteButton(brand)+
        (brand?'<button type="button" class="ps-btn ps-plain" data-bc="clear">还原</button>':'')+'</div>'+
        '<h2>想把什么事讲清楚？</h2><div class="ps-brief"><textarea id="psBrief" rows="5" aria-label="图文主题或原文" placeholder="给一句想法，让 AI 帮你写。已有稿子？粘贴原文就能直接排版。">'+esc(brief)+'</textarea>'+
        '<div class="ps-row">'+(scripts.length?'<select aria-label="导入剧本" id="psScript"><option value="">从剧本导入</option>'+scripts.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.title)+'</option>').join('')+'</select>':'')+
        (ctx.homeText?btn('import-home','用首页文字','','ps-plain'):'')+'<small id="psChars">'+brief.length+' / 4000</small></div></div>'+
        '<div class="ps-mode">'+[['guide','实用清单'],['story','讲个故事'],['opinion','聊个观点']].map(([id,name])=>btn('mode',name,'','','data-id="'+id+'" aria-pressed="'+(id===mode)+'"')).join('')+
        '<select aria-label="AI 生成页数" id="psCount">'+Array.from({length:9},(_,i)=>'<option value="'+(i+2)+'"'+(count===i+2?' selected':'')+'>'+(i+2)+' 页</option>').join('')+'</select></div>'+
        '<div class="ps-actions">'+btn('auto','AI 写图文','spark','ps-primary')+btn('local','原文排版','file')+tableButton+'</div>'+
        '<p class="ps-note">'+(ctx.ready()?'AI 写稿按模型用量计费，原文排版免费。':'原文排版免费。用 AI 写稿前，先连接文案模型。'+btn('settings','去设置','','ps-link','aria-haspopup="dialog"'))+'</p></section>'+
        '<aside class="ps-demo"><div class="ps-stack"><canvas data-demo="2"></canvas><canvas data-demo="1"></canvas><canvas data-demo="0"></canvas></div>'+
        btn('sample','打开示例，试着改一改','edit','ps-plain')+'</aside></div>'+
        '<section class="ps-collection"><div class="ps-bar"><h2>我的图文</h2><small id="psTotal"></small>'+
        btn('trash',trash?'返回图文库':'已删除',trash?'folder':'trash','ps-plain')+
        '<input type="search" placeholder="搜标题、正文或话题" aria-label="搜索图文" id="psFind" value="'+esc(find)+'"></div><div id="psCards"></div></section></main>',
        '图文创作',btn('blank','空白图文','plus','ps-right'));
      const demo=sample();if(brand)demo.theme=brand;
      $$('[data-demo]').forEach(c=>void draw(c,demo,Number(c.dataset.demo)));
      cards();
    }
    function begin(item,fromBrief=false,origin=''){
      const library=$('.ps-home');
      libraryAnchor=library?{id:origin,action:document.activeElement?.dataset?.ps,top:library.scrollTop}:null;
      chosenRatios=new Set(ratios);
      pageSearch='';pageIssues=false;
      usesBrief=fromBrief;
      observer?.disconnect();view='edit';doc=copy(item);at=0;tab='write';undo=[];redo=[];saveFailed=false;
      if(brand&&!item.id&&!origin)doc.theme=brand;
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
    // Reuse the renderer's verdict for each strip thumbnail. This avoids a
    // second render pass and catches both image failures and layout overflow.
    function markPage(thumb,i,warning){
      thumb.dataset.warning=warning||'';
      if(warning)thumb.title+=' · '+warning;
      const row=$('[data-page-row="'+i+'"]');
      if(row){
        row.querySelector('small').textContent=warning||'';
        filterPages();
      }
    }
    function filterPages(){
      let matched=0,checked=0,issues=0;
      $$('[data-page-row]').forEach(row=>{
        const i=Number(row.dataset.pageRow),warning=$('[data-idx="'+i+'"]').dataset.warning;
        if(warning!==undefined)checked++;
        if(warning)issues++;
        row.hidden=!pageMatches(doc.pages[i],pageSearch)||(pageIssues&&!warning);
        if(!row.hidden)matched++;
      });
      const pending=checked<doc.pages.length;
      $('#psPageMatches').textContent=(pending?'检查中 · ':'')+'显示 '+matched+' / '+doc.pages.length+' 页';
      $('#psIssueTotal').textContent='待处理 '+issues;
      const empty=$('#psNoPages');
      empty.hidden=!!matched;
      empty.textContent=pending?'正在检查排版…':pageSearch.trim()?'没找到匹配的页。':'没有需要处理的页面。';
    }
    function pageOverview(){
      return '<div class="ps-filter"><input type="search" id="psPageFind" placeholder="搜页标题或正文" aria-label="搜索各页文字" value="'+esc(pageSearch)+'">'+
        '<div class="ps-row ps-between"><small id="psPageMatches" role="status"></small><label><input type="checkbox" id="psIssues"'+(pageIssues?' checked':'')+'><span id="psIssueTotal"></span></label></div></div>'+
        '<div class="ps-page-list">'+doc.pages.map((p,i)=>{
          const title=(p.title||p.body).trim()||(p.image?'图片页':'空白页');
          const label=i===0?'封面':'第 '+(i+1)+' 页';
          return '<article data-page-row="'+i+'"'+(i===at?' aria-current="page"':'')+'>'+
            '<button type="button" data-ps="goto" data-jump="'+i+'" aria-label="编辑'+label+'，'+esc(title)+'"><b>'+(i?String(i+1).padStart(2,'0'):'封面')+'</b><span>'+esc(title)+'</span></button>'+
            '<select aria-label="把'+label+'移到" data-move-page="'+i+'"'+(doc.pages.length===1?' disabled':'')+'>'+
            '<option value="">移至</option>'+doc.pages.map((_,n)=>n===i?'':'<option value="'+n+'">'+(n?'第 '+(n+1)+' 页':'封面')+'</option>').join('')+'</select>'+
            '<small>'+esc($('[data-idx="'+i+'"]').dataset.warning||'')+'</small></article>';
        }).join('')+'<p id="psNoPages" hidden></p></div>';
    }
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
      if(tab==='pages')html=pageOverview();
      if(tab==='write')html='<div class="ps-row ps-between"><b>'+(at===0?'封面':'第 '+(at+1)+' 页')+'</b>'+tableButton+'</div>'+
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
      if(tab==='style')html=paletteButton(doc.theme)+'<b>整组配色</b><div class="ps-themes">'+themesList.map(t=>choice('theme',t,'<i class="ps-'+t+'">Aa</i>'+themes[t],doc.theme)).join('')+'</div><b>整组比例</b><div class="ps-choice">'+ratios.map(r=>choice('ratio',r,r,doc.ratio)).join('')+'</div><small>竖版 3:4、方形 1:1、全屏 9:16。每页导出宽度为 1080 像素。</small>';
      if(tab==='publish')html=field('headline','发布标题',doc.title,80)+field('caption','发布文案',doc.caption,1800,6)+field('tags','话题 · 空格分隔',doc.tags.join(' '),260,2)+
        btn('copy','复制标题、文案和话题','copy')+'<small>整组下载含所有 PNG 图片和发布文案。平台公开发布前请核对事实与配图。</small>';
      if(tab==='publish')html+='<button type="button" class="ps-btn" data-pt="export">'+icon('download')+'导出各页文字表格</button>';
      if(tab==='publish')html='<button type="button" class="ps-btn ps-film" data-pf-open aria-haspopup="dialog">'+icon('video')+'照片成片 · 导出 MP4</button>'+html;
      if(tab==='style'||tab==='publish')html=btn('formats','多尺寸导出','layout','ps-size-open')+html;
      box.innerHTML=html;box.scrollTop=0;
      if(tab==='pages')filterPages();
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
    // A separate proof sheet. Previewing or downloading alternate sizes
    // must never dirty the document, its ratio, current page or undo stack.
    function formats(){
      const snapshot=fields(doc),pages=snapshot.pages;
      view='formats';
      layout('<main class="ps-surface ps-sizes">'+
        '<div class="ps-row ps-format-nav">'+tool('prev','上一页','chevron-right','data-back')+
        '<select id="psFormatPage" aria-label="预览页码">'+pages.map((_,i)=>'<option value="'+i+'">第 '+(i+1)+' / '+pages.length+' 页</option>').join('')+'</select>'+
        tool('next','下一页','chevron-right')+'</div>'+
        '<div class="ps-formats">'+ratios.map((r,i)=>
          '<article data-size="'+r+'"><label><input type="checkbox" data-size-pick="'+r+'" aria-label="下载 '+r+' 尺寸"'+(chosenRatios.has(r)?' checked':'')+'>'+
          '<span><strong>'+['竖版','方形','全屏'][i]+' '+r+'</strong><small>1080 × '+art.heights[r]+'</small></span></label>'+
          btn('format-zoom','<canvas aria-hidden="true"></canvas>','','ps-format-canvas','data-id="'+r+'" aria-label="放大 '+r+' 预览"')+
          '<div class="ps-format-report"><small></small>'+btn('format-fix','去修改','','ps-plain','data-id="'+r+'" hidden')+'</div></article>'
        ).join('')+'</div>'+
        '<footer><div id="psFormatStatus" role="status"></div>'+btn('format-zip','打包下载','download','ps-primary','disabled')+'</footer></main>',
        '多尺寸导出','<small class="ps-right">原稿保持 '+snapshot.ratio+'</small>');
      const grid=$('.ps-formats'),cards=$$('[data-size]'),picker=$('#psFormatPage');
      const results=ratios.map(()=>Array(pages.length).fill(null));
      const current=()=>live()&&grid.isConnected;
      let index=at,zoom='',paint=0;
      const sync=()=>{
        const checked=results[0].filter(x=>x!==null).length;
        for(const [i,option] of [...picker.options].entries()){
          const note=results.some(list=>list[i])?' · 待改':'';
          const label='第 '+(i+1)+' / '+pages.length+' 页'+note;
          if(option.textContent!==label)option.textContent=label;
        }
        let blocked=false;
        for(const [n,card] of cards.entries()){
          const issues=results[n],first=issues.findIndex(Boolean),issue=issues[index]?index:first;
          const message=card.querySelector('.ps-format-report small');
          const edit=card.querySelector('[data-ps=format-fix]');
          edit.hidden=issue<0;
          card.classList.toggle('ps-bad-size',issue>=0);
          if(issue>=0){
            const count=issues.filter(Boolean).length;
            message.textContent=count>1?count+' 页待处理':/可用的图片|图片读取失败/.test(issues[issue])?'缺图':/文字或换行/.test(issues[issue])?'文字放不下':'待处理';
            edit.textContent='改第 '+(issue+1)+' 页';
            edit.dataset.page=String(issue);
            if(chosenRatios.has(ratios[n]))blocked=true;
          }else message.textContent=checked<pages.length?'检查中…':pages.length+' 页都能放下';
        }
        const status=!chosenRatios.size?'请选择下载尺寸。':blocked?(zoom?'返回三种尺寸，查看问题页。':'请修改问题页，或取消勾选对应尺寸。'):
          checked<pages.length?'已检查 '+checked+' / '+pages.length+' 页':
          (zoom?'已选 '+chosenRatios.size+' 种尺寸，':'')+'共 '+chosenRatios.size*pages.length+' 张 PNG 和 1 份发布文案';
        $('#psFormatStatus').textContent=status;
        $('[data-ps=format-zip]').disabled=blocked||!chosenRatios.size||checked<pages.length;
      };
      async function inspect(i,show){
        const p=pages[i],ticket=show?++paint:0;
        if(show)for(const c of cards){
          c.querySelector('canvas').width=1;
          c.querySelector('.ps-format-canvas').scrollTop=0;
        }
        let image,error='';
        if(p.image&&p.layout!=='text'){
          try{image=await loadImage(p.image);}
          catch{error='图片读取失败，请重新选图。';}
        }
        if(!current()||(show&&ticket!==paint))return;
        for(const [n,card] of cards.entries()){
          const canvas=show?card.querySelector('canvas'):scratch;
          try{
            results[n][i]=art.draw(canvas,{...snapshot,ratio:ratios[n]},i,{image,checkOnly:!show}).warning||error;
          }catch{results[n][i]='预览失败，请检查这页内容。';}
        }
        sync();
      }
      const scratch=document.createElement('canvas');scratch.width=scratch.height=1;
      const show=i=>{
        if(!pages[i])return;
        index=i;picker.value=String(index);
        $('[data-ps=prev]').disabled=!index;$('[data-ps=next]').disabled=index===pages.length-1;
        void inspect(i,true);
      };
      const zoomTo=id=>{
        zoom=zoom===id?'':id;
        grid.classList.toggle('ps-zoom',!!zoom);
        const back=$('[data-ps=back]');
        back.title=zoom?'返回三种尺寸':'回到编辑';
        back.setAttribute('aria-label',back.title);
        for(const card of cards){
          card.hidden=!!zoom&&zoom!==card.dataset.size;
          card.querySelector('[data-ps=format-zoom]').setAttribute('aria-label',zoom?'返回三种尺寸':'放大 '+card.dataset.size+' 预览');
        }
        grid.scrollTop=0;sync();
      };
      formatView={sync,zoomTo,show,step:step=>show(index+step),
        back:()=>{if(zoom)zoomTo('');else{view='edit';formatView=null;renderEditor();}},
        fix:(id,i)=>{
          const issue=results[ratios.indexOf(id)]?.[i];if(!issue)return;
          view='edit';formatView=null;at=i;tab=/可用的图片|图片读取失败/.test(issue)?'photo':'write';
          renderEditor();notify(id+' 第 '+(i+1)+' 页，'+issue,true);
        }};
      sync();
      void (async()=>{
        await document.fonts?.ready;
        if(!current())return;
        show(index);
        for(let i=0;i<pages.length;i++){
          if(!current())return;
          if(results[0][i]!==null)continue;
          await new Promise(resolve=>requestAnimationFrame(resolve));
          if(!current())return;
          if(results[0][i]===null)await inspect(i,false);
        }
      })();
    }
    function renderEditor(){
      const wide=view==='proof';
      layout('<main class="ps-surface ps-work"><aside class="ps-strip" aria-label="图文各页">'+doc.pages.map((p,i)=>'<button type="button" aria-label="第 '+(i+1)+' 页" data-ps="goto" data-idx="'+i+'"><canvas aria-hidden="true"></canvas><span>'+(i?String(i+1).padStart(2,'0'):'封面')+'</span></button>').join('')+
          tool('add','在本页后加一页','plus',doc.pages.length>=12?'disabled':'')+'</aside>'+
        '<section class="ps-main"><div class="ps-proof"><div id="psArt"><canvas id="psPreview" role="img" aria-label="当前图文排版预览"></canvas></div></div>'+
        '<span id="psWarn" role="status"></span><div class="ps-row ps-pages">'+tool('prev','上一页','chevron-right','data-back'+(!at?' disabled':''))+
        '<strong id="psPageNo"></strong>'+tool('next','下一页','chevron-right',at===doc.pages.length-1?'disabled':'')+
        btn('proof',wide?'回到编辑':'大图预览',wide?'edit':'eye','ps-plain')+btn('png','下载本页','download','ps-plain')+'</div></section>'+
        '<aside class="ps-config"><nav aria-label="图文选项">'+[['write','文字'],['photo','配图'],['style','风格'],['pages','总览'],['publish','发布']].map(([id,label])=>choice('tab',id,label,tab)).join('')+'</nav><div id="psFields"></div></aside></main>',
        '图文编辑','<input id="psDocTitle" data-field="headline" maxlength="80" aria-label="图文名称与发布标题" value="'+esc(doc.title)+'"><small id="psStatus"></small>'+
        '<div class="ps-edit-buttons ps-row">'+tool('undo','撤销','undo')+tool('redo','重做','redo')+btn('save','保存')+btn('zip','整组下载','download','ps-primary')+'</div>');
      details();preview();revealPage();
    }
    function revealPage(){
      if(view==='proof')return;
      $('[data-idx="'+at+'"]').scrollIntoView({block:'nearest',inline:'nearest'});
      const row=$('[data-page-row="'+at+'"]');
      if(row&&!row.hidden)row.scrollIntoView({block:'nearest'});
    }
    function navigate(index){
      if(!doc.pages[index])return;
      at=index;
      $('[data-ps=prev]').disabled=!at;
      $('[data-ps=next]').disabled=at===doc.pages.length-1;
      if(view!=='proof')details();
      preview();revealPage();
    }
    function put(row){list=[row,...list.filter(p=>p.id!==row.id)];}
    function back(){
      view='start';doc=null;undo=[];redo=[];
      if(!libraryAnchor){trash=false;find='';}
      home();
      if(libraryAnchor){
        $('.ps-home').scrollTop=libraryAnchor.top;
        const {id,action}=libraryAnchor;
        const origin=$$('[data-ps]').find(b=>b.dataset.ps===action&&(b.dataset.id||'')===id);
        const card=id&&$$('.ps-cover').find(b=>b.dataset.id===id);
        (origin||card||$('#psBrief')||$('#psFind'))?.focus({preventScroll:true});
      }
    }
    function guard(e){if(busy||dirty()||briefChanged()){e.preventDefault();e.returnValue='';}}
    const watchSpace=new MutationObserver(()=>{if(!ctx.valid())close();});
    watchSpace.observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
    watchSpace.observe(document.documentElement,{attributes:true,attributeFilter:['data-space-id']});
    function close(){
      watchSpace.disconnect();$('#psVideo')?.pause();observer?.disconnect();window.removeEventListener('beforeunload',guard);
      cache.clear();dialog.close();dialog.remove();root=null;
    }
    const ask=(title,note,label)=>ctx.confirm(title,note,label);
    async function leave(exit){
      if(busy)return;
      if(dirty()&&!await ask(doc?'放弃未保存的图文？':'离开图文创作？',doc?'本次未保存的编辑会丢失。请先保存，或者选择放弃。':'输入框里的文字不会留在这里。','放弃并返回'))return;
      if(exit||!doc||direct)close();else back();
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
            saveFailed=true;stateLine();void reload();
            throw Error('其他页面改过这篇图文。当前内容已保留，请另存副本。');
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
    function openPalette(){
      if(!live()||busy)return;
      const revision=rev,post=doc?fields(doc):sample();
      if(!doc&&brand)post.theme=brand;
      window.BrandColors.open({
        post,at:doc?at:0,home:!doc,draw,icon,space:ctx.space,account:ctx.account,valid:()=>live()&&rev===revision,
        apply:value=>{
          assertSpace();
          if(!doc){
            brand=value;home();
            notify('这次新建的图文会用这套颜色。原有图文和副本保持原样。');
          }else{
            if(doc.theme===value)return;
            record();doc.theme=value;tab='style';renderEditor();
            notify('整组图文已换色，可以撤销。点「保存」后其他设备也能看见。');
          }
        }
      });
    }
    function openTable(action='open'){
      if(!live()||busy)return;
      if(action==='export'&&doc)return saveFile(window.PostTable.file(doc.pages));
      const snapshot=doc?fields(doc):null;
      const revision=rev;
      window.PostTable.open({
        esc,icon,current:snapshot,valid:()=>live()&&rev===revision,confirm:ask,
        apply:(pages,append)=>{
          assertSpace();
          if(!doc){
            begin({...blank(),title:window.PostTable.heading(pages),pages});
          }else{
            record();
            at=append?doc.pages.length:0;
            if(!doc.id&&doc.title==='未命名图文')doc.title=window.PostTable.heading(pages);
            doc.pages=pages;
            tab='write';pageSearch='';pageIssues=false;renderEditor();
          }
          notify('已排好 '+pages.length+' 页。'+(snapshot?'可以撤销。':'')+'点「保存」后才会存到当前空间。');
        }
      });
    }
    async function act(b){
      if(!ctx.valid())return close();
      if(busy||!live())return;
      const a=b.dataset.ps,id=b.dataset.id,which=list.find(item=>item.id===id);
      notify('');
      if(a==='dismiss')return;
      if(a==='back'&&formatView)return formatView.back();
      if(a==='back'||a==='exit')return leave(a==='exit');
      if(a==='reload')return reload();
      if(a==='settings'){
        // The original textarea (including selection and undo history) stays mounted.
        window.StudioLayers?.returning(dialog,()=>{
          if(!live()||!ctx.ready()||!b.isConnected)return;
          const note=b.closest('.ps-note');
          if(note)note.textContent='文案模型已连接。AI 写稿按用量计费，原文排版免费。';
          $('#psBrief')?.focus({preventScroll:true});
        });
        return ctx.settings();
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
      if(a==='open'&&which)return begin(which,false,id);
      if(a==='duplicate'&&which)return begin({...fields(which),title:(which.title+' · 副本').slice(0,80)},false,id);
      if(a==='blank')return begin(blank());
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
      if(a==='formats')return formats();
      if(a==='format-zoom')return formatView.zoomTo(id);
      if(a==='format-fix')return formatView.fix(id,Number(b.dataset.page));
      if(formatView&&(a==='prev'||a==='next'))return formatView.step(a==='next'?1:-1);
      if(a==='save')return save();
      if(a==='undo')return travel(undo,redo);
      if(a==='redo')return travel(redo,undo);
      if(a==='tab'){
        if(id==='pages'&&tab!=='pages'){pageSearch='';pageIssues=false;}
        tab=id;details();revealPage();return;
      }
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
      if(a==='png'||a==='zip'||a==='format-zip'){
        const error=validText(doc);
        if(error){
          if(formatView){view='edit';formatView=null;tab='publish';renderEditor();}
          throw Error(error);
        }
        return run('正在导出图片…',async()=>{
          let out;
          try{
            const selected=a==='format-zip'?ratios.filter(r=>chosenRatios.has(r)):undefined;
            out=await art.export(fields(doc),{index:a==='png'?at:undefined,ratios:selected,loadImage,progress:(n,total)=>{$('.ps-wait span').textContent='正在导出 '+n+' / '+total;}});
          }catch(e){
            const n=Number(e.message?.match(/^第 (\d+) 页/)?.[1])-1;
            if(live()&&doc.pages[n]){
              tab=/可用的图片|图片读取失败/.test(e.message)?'photo':'write';
              view='edit';formatView=null;at=n;renderEditor();
            }
            throw e;
          }
          assertSpace();saveFile(out);notify('已开始下载。'+(dirty()?'草稿还没保存。':''));
        });
      }
      if(a==='proof'){view=view==='proof'?'edit':'proof';return renderEditor();}
      if(a==='goto'||a==='prev'||a==='next'){
        if(b.dataset.jump!==undefined){
          tab='write';navigate(Number(b.dataset.jump));$('#psF_title').focus({preventScroll:true});return;
        }
        return navigate(a==='goto'?Number(b.dataset.idx):at+(a==='next'?1:-1));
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
        record();doc.pages=movePage(doc.pages,at,n);at=n;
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
      if(t.dataset.sizePick){
        if(t.checked)chosenRatios.add(t.dataset.sizePick);
        else chosenRatios.delete(t.dataset.sizePick);
        formatView.sync();return;
      }
      if(t.id==='psFormatPage')return formatView.show(Number(t.value));
      if(t.id==='psIssues'){pageIssues=t.checked;filterPages();return;}
      if(t.dataset.movePage!==undefined&&t.value!==''){
        const dest=Number(t.value),next=movePage(doc.pages,Number(t.dataset.movePage),dest);
        record();doc.pages=next;at=dest;renderEditor();
        $('[data-move-page="'+at+'"]').focus({preventScroll:true});return;
      }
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
      if(t.id==='psPageFind'){pageSearch=t.value;filterPages();return;}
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
      const palette=e.target.closest('button[data-bc]');
      if(palette&&live()&&!busy){
        if(palette.dataset.bc==='clear'&&!doc){brand='';home();notify('已还原新图文配色。');}
        else openPalette();
        return;
      }
      if(e.target.closest('button[data-pf-open]')&&doc&&live()&&!busy){
        const revision=rev,snapshot=fields(doc);
        const valid=()=>live()&&revision===rev;
        notify('');
        window.PhotoFilm.open({icon,ask,valid,post:{
          title:snapshot.title,ratio:snapshot.ratio,count:snapshot.pages.length,
          async read(i){
            const page=snapshot.pages[i];
            if(!page.title.trim()&&!page.body.trim()&&!page.image)throw Error('第 '+(i+1)+' 页为空，请回到图文中补全。');
            const image=page.image&&page.layout!=='text'?await loadImage(page.image):null;
            if(!valid())throw Error('图文已变更，请重新打开。');
            const canvas=document.createElement('canvas');
            const {warning}=art.draw(canvas,snapshot,i,{image,film:true});
            if(warning)throw Error('第 '+(i+1)+' 页，'+warning);
            return {canvas,title:page.title||'图文第 '+(i+1)+' 页'};
          }
        }});
        return;
      }
      const table=e.target.closest('button[data-pt]');
      if(table&&!table.disabled)openTable(table.dataset.pt);
    });
    dialog.addEventListener('change',e=>{e.stopPropagation();void change(e.target).catch(fail);});
    dialog.addEventListener('input',e=>{e.stopPropagation();input(e.target);});
    const escape=()=>{if(formatView&&!busy)return formatView.back();if(view==='proof'&&!busy){view='edit';renderEditor();}else void leave(false);};
    dialog.addEventListener('cancel',e=>{e.preventDefault();escape();});
    dialog.addEventListener('keydown',e=>{
      e.stopPropagation();if(e.isComposing)return;
      if(e.key==='Escape'){e.preventDefault();if(!e.repeat)escape();return;}
      if(busy)return;
      if(formatView){
        if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s')e.preventDefault();
        if(!e.target.matches('input,select')&&['ArrowRight','ArrowLeft'].includes(e.key)){
          e.preventDefault();formatView.step(e.key==='ArrowRight'?1:-1);
        }
        return;
      }
      if(e.key==='Enter'&&e.target.id==='psPageFind'){
        e.preventDefault();$('[data-page-row]:not([hidden]) [data-jump]')?.click();return;
      }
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
    else if(ctx.planBrief){
      brief=String(ctx.planBrief.text||ctx.planBrief.title||'');
      sourceTitle=String(ctx.planBrief.title||'');savedBrief=brief;
    }
    dialog.showModal();home();
    if(ctx.palette){openPalette();return reload();}
    if(ctx.table){openTable();return reload();}
    if(ctx.postId){
      return run('正在打开图文…',async()=>{
        await reload();assertSpace();
        if(listError)throw Error(listError);
        begin(entry(ctx,list),false,ctx.postId);
      });
    }
    if(ctx.imageId){
      try{begin(entry(ctx,list));notify('已把图片放到封面，可以加上标题和正文。');}
      catch(e){fail(e);}
      return reload();
    }
    if(ctx.source){
      try{begin(local(brief,sourceTitle),true);notify('已按原剧本排版，未调用模型。'+(direct?'返回上一步可以继续调整原文。':'返回图文库可以继续调整原文。'));}
      catch(e){fail(e);}
    }else if(ctx.planBrief){
      notify(brief.length>4000?'计划原文超过 4000 字，已完整保留。请先精简。':'已带入计划，确认内容后可直接排版或让 AI 写稿。',brief.length>4000);
    }
    await reload();
    if(ctx.libraryOnly&&live()&&!doc&&document.activeElement===$('#psName')){
      $('.ps-collection').scrollIntoView({block:'start'});
      $('#psFind').focus({preventScroll:true});
    }
  }
  return {open,local,query,validText,publish,tagsFrom,mergePosts,entry,pageMatches,movePage};
})();

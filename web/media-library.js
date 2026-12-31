// The picker never submits a creative request. It appends to a specific
// composer only after the user confirms and the source space still matches.
window.MediaShelf=(()=>{
  'use strict';
  const labels={image:'图片',video:'视频',audio:'音频'};
  const normalize=value=>String(value||'').normalize('NFKC').toLowerCase().trim();
  function eligible(a){
    return a?.origin==='upload'&&Object.hasOwn(labels,a.kind)&&/^asset_[\da-f]{16}$/.test(a.id)&&
      /^\/media\/uploads\/[\w.-]+$/.test(a.url);
  }
  function filter(rows,query,kind,stars,order,metadata=null){
    const terms=normalize(query).split(/\s+/u).filter(Boolean);
    const matches=rows.filter(a=>eligible(a)&&(kind==='all'||(kind==='star'?stars.has(a.id):kind===a.kind))&&
      terms.every(t=>normalize(a.name+' '+labels[a.kind]+(metadata?' '+metadata(a):'')).includes(t)));
    return matches.sort((a,b)=>order==='name'?a.name.localeCompare(b.name,'zh'):
      order==='oldest'?String(a.created_at||'').localeCompare(b.created_at||''):
      order==='duration'?(b.duration||0)-(a.duration||0):
      order==='size'?b.size_bytes-a.size_bytes:String(b.created_at||'').localeCompare(a.created_at||''));
  }
  function size(n){
    if(!n)return '';
    return n<1024*1024?Math.ceil(n/1024)+' KB':(n/1024/1024).toFixed(1)+' MB';
  }
  function info(a){
    return [a.reference_project_id?'作品成片':labels[a.kind],a.width&&a.height?a.width+' × '+a.height:'',
      a.duration>0?Number(Number(a.duration).toFixed(1))+' 秒':'',size(a.size_bytes)].filter(Boolean).join(' · ');
  }
  function add(existing,picked,assets){
    const ids=[...new Set(picked)];
    const allowed=new Set(assets.filter(eligible).map(a=>a.id));
    if(!ids.length||ids.some(id=>!allowed.has(id)))throw Error('有素材已不可用，请重新选择。');
    const result=[...new Set([...existing,...ids])];
    if(result.length>4)throw Error('一次最多带 4 份参考，已有 '+existing.length+' 份。请少选一些。');
    return result;
  }
  const filmLimit=12*1024*1024;
  function checkPhoto(a){
    if(!eligible(a)||a.kind!=='image'||/\/\.{1,2}$/.test(a.url)||!['image/jpeg','image/png','image/webp'].includes(a.mime))throw Error('照片成片只支持本空间上传的 JPG、PNG 和 WebP 图片。');
    if(!(a.size_bytes>0&&a.size_bytes<=filmLimit))throw Error('照片成片需要单张不超过 12 MB 的图片。');
    if(a.width>16000||a.height>16000||a.width*a.height>50000000)throw Error('图片超过 5000 万像素或单边超过 16000 像素，请先缩小。');
  }
  async function readPhoto(a,space,signal){
    const response=await fetch(a.url,{signal,redirect:'error',cache:'no-store',credentials:'same-origin',headers:space?{'X-Xiaodu-Space':space}:{}});
    const mime=response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if(!response.ok||!response.body||mime!==a.mime||Number(response.headers.get('content-length'))>filmLimit){
      await response.body?.cancel();
      throw Error('图片已变化或过大，请重新打开素材库。');
    }
    const reader=response.body.getReader(),parts=[];let bytes=0;
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>filmLimit){await reader.cancel();throw Error('请使用单张不超过 12 MB 的照片。');}
      parts.push(value);
    }
    if(!bytes||bytes!==a.size_bytes)throw Error('没有读到完整图片，请重新打开素材库。');
    const file=new File(parts,a.name,{type:mime});
    const image=await createImageBitmap(file);
    try{checkPhoto({...a,width:image.width,height:image.height});}finally{image.close();}
    return file;
  }
  const accept='.jpg,.jpeg,.png,.webp,.gif,.avif,.mov,.mp4,.webm,.m4a,.mp3,.wav';
  function validate(file){
    if(!file.size||file.size>40*1024*1024)return '文件应大于 0 且不超过 40 MB';
    if(!file.name.includes('.')||!accept.split(',').includes('.'+file.name.split('.').pop().toLowerCase()))return '请用常见的图片、视频或音频格式';
    return '';
  }
  function open(initial='',{videos=false,sets=false}={}){
    if(document.getElementById('mediaShelf'))throw Error('素材库已在下层打开，关闭当前窗口就能回去。');
    const nested=window.StudioLayers?.hasOther()??!!document.activeElement?.closest?.('dialog[open]');
    const identity=workspaceIdentity(),user=state.current_user?.id;
    const key=!user||user===identity?scopedKey('xiaodu-media-stars'):scopedKey('xiaodu-media-stars:'+user);
    const ui=window.MediaSets,tool=ui.button;
    const fromActor=state.view==='actors'&&state.actorsFromCreate;
    const pid=(state.view==='create'||fromActor)&&!state.advancedEditor?state.project?.id:null;
    // A source tool can sit above the home composer. Do not replace or obscure its draft.
    const separate=!pid&&(state.view!=='home'||nested);
    const attached=()=>separate?[]:pid?state.chatReferences[pid]||[]:state.homeReferences||[];
    const stars=new Set(),picked=new Set(),newFrames=new Set();
    try{const ids=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(ids))ids.forEach(id=>stars.add(id));}catch{}
    let type=videos?'video':'all',page=0,active=null,pending=false,reading=null,originButton=null,refreshing=true;
    const dialog=document.createElement('dialog');
    const live=()=>dialog.open&&identity===workspaceIdentity()&&state.current_user?.id===user&&!document.body.hasAttribute('data-space-changed');
    const q=s=>dialog.querySelector(s),all=s=>[...dialog.querySelectorAll(s)];
    const btn=(action,label,symbol='',attrs='')=>'<button type="button" data-media="'+action+'" '+attrs+'>'+(symbol?icon(symbol):'')+label+'</button>';
    const film=()=>btn('film','做视频','video','aria-label="用选中的图片做视频" aria-haspopup="dialog" hidden');
    const arrow=(action,name)=>btn(action,'','chevron-right','title="'+name+'" aria-label="'+name+'"');
    dialog.id='mediaShelf';dialog.setAttribute('aria-labelledby','msTitle');
    dialog.innerHTML='<header><h1 id="msTitle">'+icon('folder')+'素材库</h1><small id="msTotal"></small>'+tool('organize','整理')+
      btn('upload','上传','plus')+btn('close','','close','aria-label="关闭素材库"')+
      '<input id="msInput" hidden multiple type="file" aria-label="上传本地文件" accept="'+accept+'"></header>'+
      '<div id="msNote" role="status" hidden></div>'+
      '<div id="msWorkspace"><aside id="msCatalog" aria-label="素材分组"></aside><section id="msList" aria-label="素材列表"><div class="ms-filter"><label>'+icon('search')+'<input type="search" id="msSearch" aria-label="搜索素材" placeholder="搜名称、分组或尺寸" maxlength="120"></label>'+
      '<select aria-label="素材排序" id="msOrder"><option value="recent">最近上传</option><option value="name">文件名称</option><option value="size">文件大小</option><option value="oldest">最早上传</option><option value="duration">时长优先</option></select>'+tool('view','','aria-label="切换到列表"')+'</div>'+
      '<div class="ms-scope">'+tool('folders','分组','aria-haspopup="dialog"')+'<nav aria-label="素材分类">'+[['all','全部'],['image','图片'],['video','视频'],['audio','音频'],['star','收藏']].map(([v,t])=>btn('kind',t,'','data-kind="'+v+'"')).join('')+'</nav></div>'+
      '<div id="msLocal" hidden>'+btn('local-video','本机视频找画面','video')+'<small><span>也可拖入一个视频。</span>不上传原片</small><input id="msMovie" type="file" aria-label="选择本机视频" accept="video/mp4,video/webm,video/quicktime,.mov" hidden></div>'+
      '<div id="msGrid"></div><div class="ms-count"><small id="msSummary" aria-live="polite"></small>'+arrow('prev','上一页')+arrow('next','下一页')+'</div></section></div>'+
      '<section id="msPreview" hidden></section>'+
      '<footer id="msPick">'+btn('clear','清空选择')+'<span id="msSelection" role="status"></span>'+film()+btn('attach',pid?'加入本片':separate?'用于新创作':'带到首页','plus',separate?'aria-haspopup="dialog"':'')+'</footer>'+
      '<footer id="msOrganize" hidden>'+tool('page','全选本页')+tool('clear','清空')+'<span id="msMarked" role="status"></span>'+film()+tool('remove','移出')+tool('assign','加入分组')+'</footer>';
    document.body.append(dialog);dialog.showModal();
    const note=(msg='',error=false)=>{const box=q('#msNote');box.textContent=msg;box.hidden=!msg;box.classList.toggle('warn',error);};
    const catalog=ui.create({q,all,esc,icon,space:identity,user,picked,live,eligible,rows:()=>state.assets,render,note});
    if(sets)catalog.begin();
    const assetById=id=>state.assets.find(a=>a.id===id&&eligible(a));
    function update(visible){
      catalog.update(visible);
      const selection=catalog.selection();
      const photos=selection.size>0&&selection.size<=12&&[...selection].every(id=>assetById(id)?.kind==='image');
      for(const el of all('footer [data-media=film]')){
        el.hidden=!photos||!!active;
        el.disabled=pending||refreshing;
      }
      const remaining=4-attached().length;
      q('#msSelection').textContent='已选 '+picked.size+' / '+remaining+' 份'+(attached().length?' · 已带 '+attached().length+' 份':'');
      q('[data-media=clear]').disabled=!picked.size||pending;
      q('[data-media=attach]').disabled=!picked.size||pending||refreshing;
      for(const el of all('[data-media=select]')){
        const id=el.dataset.id,on=catalog.selection().has(id),used=!catalog.mark()&&attached().includes(id);
        el.disabled=used||(!catalog.mark()&&!on&&picked.size>=remaining);
        el.setAttribute('aria-pressed',String(on||used));
        el.innerHTML=used?'已加入':on?icon('check')+'已选':'选择';
      }
    }
    const select=a=>btn('select','选择','','data-id="'+esc(a.id)+'" aria-label="选择 '+esc(a.name)+'"');
    const star=a=>btn('star','', 'pin','data-id="'+esc(a.id)+'" aria-pressed="'+stars.has(a.id)+'" title="本机收藏" aria-label="收藏 '+esc(a.name)+'"');
    const finder=a=>btn('find-frame','找画面','image','data-id="'+esc(a.id)+'" aria-label="从 '+esc(a.name)+' 找画面"');
    function render(reset=false,allTypes=false){
      if(allTypes)type='all';
      if(!live())return;
      const term=q('#msSearch').value,grid=q('#msGrid');
      const counted=state.assets.filter(eligible);
      const items=filter(catalog.narrow(counted),term,type,stars,q('#msOrder').value,catalog.metadata);
      q('#msTotal').textContent='本空间 · '+counted.length+' 份';
      const perPage=24,last=Math.max(0,Math.ceil(items.length/perPage)-1);
      page=reset?0:Math.min(page,last);
      q('#msLocal').hidden=type!=='video';
      const visible=items.slice(page*perPage,page*perPage+perPage);
      for(const b of all('[data-media=kind]'))b.setAttribute('aria-pressed',String(b.dataset.kind===type));
      grid.innerHTML=visible.map(a=>{
        const tags=catalog.groupsOf(a),when=String(a.created_at||'').slice(0,10);
        const card=tags.length?tags[0]+(tags.length>1?' +'+(tags.length-1):''):when;
        const image=a.kind==='image'?'<img alt="" src="'+esc(a.url)+'" loading="lazy">':icon(a.kind);
        return '<article data-kind="'+a.kind+'"><button class="ms-thumb" data-media="preview" data-id="'+esc(a.id)+'" title="'+esc(a.name)+'" aria-label="预览 '+esc(a.name)+'"><span>'+image+'</span>'+
          '<b>'+esc(a.name)+'</b><small>'+esc(info(a))+'</small><em title="'+esc(tags.join('、')||when)+'">'+esc(card)+'</em></button><div>'+star(a)+select(a)+'</div>'+(a.kind==='video'?finder(a):'')+'</article>';
      }).join('')||'<div class="ms-empty">'+icon('folder')+
        (refreshing?'正在读取素材…':term?'没有找到匹配的素材。'+btn('reset','清空筛选'):
        catalog.scoped()?'这个分组里还没有这样的素材。'+btn('reset','看全部素材'):
        type==='star'?'在素材下方点图钉，收藏到这台设备。':
        type==='video'?'素材库里还没有视频。<br>用上方的本机视频找画面，最大 512 MB。<br>支持浏览器能播放的 MP4、MOV 或 WebM。'+btn('upload','上传到素材库（限 40 MB）','plus'):
        '把常用的图片、视频或音频拖到这里<br>每个文件最多 40 MB'+btn('upload','选择文件','plus'))+'</div>';
      if(reset)grid.scrollTop=0;
      q('#msSummary').textContent=items.length+' 份'+(last?' · 第 '+(page+1)+' / '+(last+1)+' 页':'')+(type==='star'?' · 仅本机':'');
      q('[data-media=prev]').disabled=!page;q('[data-media=next]').disabled=page===last;
      if(active){
        const a=assetById(active),details=q('#msGroups');
        if(details&&a)details.textContent=catalog.groupsOf(a).join('、');
      }
      update(visible);
    }
    function stop(){for(const p of all('audio,video')){p.pause();p.removeAttribute('src');p.load();}}
    function preview(a){
      if(!a)throw Error('素材已变化，请重新选择。');
      stop();active=a.id;
      const url=esc(a.url),name=esc(a.name),box=q('#msPreview');
      const el=a.kind==='image'?'<img src="'+url+'" alt="'+name+'">':'<'+a.kind+' controls playsinline preload="metadata" aria-label="'+name+'" src="'+url+'"></'+a.kind+'>';
      q('#msWorkspace').hidden=true;box.hidden=false;
      q('[data-ms=organize]').hidden=true;
      box.innerHTML='<div class="ms-toolbar">'+btn('back','返回列表','chevron-right')+star(a)+
        '<a href="'+url+'" download="'+name+'">'+icon('download')+'下载</a></div><div class="ms-frame">'+el+'</div>'+
        '<div class="ms-meta"><b>'+name+'</b><small>'+esc(info(a))+'</small><small id="msGroups">'+esc(catalog.groupsOf(a).join('、'))+'</small></div>'+
        '<div class="ms-toolbar">'+(!catalog.mark()?tool('assign','加入分组','data-id="'+esc(a.id)+'"'):'')+(a.kind==='image'?btn('post','做图文','image','aria-haspopup="dialog"')+btn('film','做视频','video','aria-label="用这张图片做视频" aria-haspopup="dialog"'):(a.kind==='video'?finder(a)+btn('cut-suite','接着剪','scissors','aria-haspopup="dialog"')+btn('reframe','改画幅','video','aria-haspopup="dialog"'):'')+btn('voice-lab','人声精修','audio'))+select(a)+'</div>';
      box.querySelector('.ms-frame>*').onerror=()=>{if(active===a.id&&live())note('浏览器未能预览，可以下载原文件查看。',true);};
      update();q('[data-media=back]').focus({preventScroll:true});
    }
    function back(){
      active=null;stop();q('#msPreview').hidden=true;q('#msPreview').innerHTML='';q('#msWorkspace').hidden=false;q('[data-ms=organize]').hidden=false;
      if(originButton?.isConnected)originButton.focus({preventScroll:true});else q('#msSearch').focus({preventScroll:true});
      update();
    }
    function close(){
      reading?.abort();observer.disconnect();catalog.close();window.removeEventListener('beforeunload',leaving);stop();dialog.close();dialog.remove();
    }
    function check(){
      if(!live())throw Error('空间已切换，请重新打开素材库。');
      if(pid&&state.project?.id!==pid)throw Error('作品已切换，请重新选择参考。');
    }
    async function uploadOne(file){
      const invalid=validate(file);if(invalid)throw Error(invalid);
      const body=new FormData();body.append('file',file);
      const info=await CloudExport.inspectMedia(file);
      check();body.append('metadata',JSON.stringify(info));
      const row=await api('/assets/upload',{method:'POST',body,signal:window.AbortSignal?.timeout?.(120000)});
      check();if(!eligible(row))throw Error('没有收到文件信息，请重新打开确认');
      if(refreshing)newFrames.add(row.id);
      state.assets=[row,...state.assets.filter(a=>a.id!==row.id)];return row;
    }
    function refreshOnReturn(){
      const ids=state.assets.map(a=>a.id).join(',');
      window.StudioLayers?.returning(dialog,()=>{
        if(!live()||ids===state.assets.map(a=>a.id).join(','))return;
        const grid=q('#msGrid'),top=grid.scrollTop;
        const focused=grid.contains(document.activeElement)?document.activeElement.dataset:null;
        render();grid.scrollTop=top;
        if(focused)all('#msGrid button').find(b=>b.dataset.media===focused.media&&b.dataset.id===focused.id)?.focus({preventScroll:true});
      });
    }
    function findFrame(asset,file){
      check();
      if(!file&&asset?.kind!=='video')throw Error('这段视频已不在素材库，请重新选择。');
      if(!window.FrameFinder)throw Error('找画面还未加载，请刷新后重试。');
      q('#msPreview video')?.pause();
      refreshOnReturn();
      window.FrameFinder.open({asset,file,valid:()=>live()&&(!pid||pid===state.project?.id),
        confirm:confirmAction,picked:picked.size,upload:uploadOne,
        use:async imageId=>{check();await handleSimpleAction('post-studio',{dataset:{imageId}});}
      });
    }
    async function upload(files){
      if(!files.length||pending||refreshing)return;
      if(files.length>12)return note('一次最多上传 12 份，请分批选择。',true);
      check();if(active)back();
      pending=true;dialog.setAttribute('aria-busy','true');
      const lock=all('header button,section,footer,#msCatalog');for(const el of lock)el.inert=true;
      const failures=[];let saved=0;
      try{
        for(const file of files){
          check();
          note('正在上传 '+(saved+failures.length+1)+' / '+files.length+'　'+file.name);
          try{
            await uploadOne(file);saved++;
          }catch(e){failures.push(file.name+' · '+(e.name==='TimeoutError'?'等待超时，重新打开核对后再试':e.message));}
        }
        if(saved){
          q('#msSearch').value='';q('#msOrder').value='recent';catalog.reset();
          if(type!=='video'||!files.every(f=>f.type.startsWith('video/')))type='all';
          render(true);
        }
        note('上传成功 '+saved+' 份'+(failures.length?'，未成功或待核对 '+failures.length+' 份。'+failures.join('。'):'。可勾选后带回创作。'),!!failures.length);
       }finally{
        pending=false;dialog.removeAttribute('aria-busy');
        for(const el of lock)el.inert=false;
        update();q('[data-media=upload]').focus({preventScroll:true});
      }
    }
    async function makeFilm(){
      if(refreshing)throw Error('正在同步素材，请稍后再试。');
      if(!window.PhotoFilm)throw Error('照片成片还没加载好，请刷新后重试。');
      const ids=active?[active]:[...catalog.selection()];
      if(!ids.length||ids.length>12)throw Error('请选择 1 到 12 张图片。');
      const rows=ids.map(assetById);
      rows.forEach(checkPhoto);
      const valid=()=>live()&&(!pid||pid===state.project?.id)&&rows.every(a=>assetById(a.id)?.url===a.url);
      const files=[],request=reading=new AbortController(),timer=setTimeout(()=>request.abort('timeout'),60000);
      pending=true;dialog.setAttribute('aria-busy','true');
      try{
        for(const a of rows){
          if(!valid())throw Error('素材或空间已变化，请重新选择。');
          note('正在准备照片 '+(files.length+1)+' / '+ids.length+'，按 Esc 可取消。');
          files.push(await readPhoto(a,identity,request.signal));
        }
        request.signal.throwIfAborted();
        if(!valid())throw Error('素材或空间已变化，请重新选择。');
        note();
        window.PhotoFilm.open({valid,icon,esc,ask:confirmAction,fail:toast,files});
      }catch(error){
        if(request.signal.aborted){if(live())note(request.signal.reason==='timeout'?'读取超时，请重新选择。':'已取消。');return;}
        throw /[\u4e00-\u9fff]/u.test(error.message)?error:Error('图片无法打开，请检查图片和网络后再试。');
      }finally{
        clearTimeout(timer);pending=false;reading=null;dialog.removeAttribute('aria-busy');
        if(live())update();
      }
    }
    async function act(b){
      if(pending){if(b.dataset.media==='close')reading?.abort();return;}
      const {media:action,id,kind}=b.dataset;
      if(action==='close'||!live())return close();
      check();note();
      if(action==='back')return back();
      if(action==='film')return makeFilm();
      if(action==='reframe'||action==='cut-suite'){
        if(!window.Reframe)throw Error('视频改画幅还没加载好，请刷新后重试。');
        const a=assetById(active);
        if(!a||a.kind!=='video')throw Error('这段视频已不可用。');
        q('#msPreview video')?.pause();
        const valid=()=>live()&&(!pid||pid===state.project?.id)&&a.id===active&&assetById(active)?.url===a.url;
        if(action==='cut-suite')return openCutSuite({valid,start:{kind:'素材',url:a.url,name:a.name}});
        return window.Reframe.open({valid,icon,esc,ask:confirmAction,fail:toast,assets:[a],assetId:a.id});
      }
      if(action==='voice-lab'){
        const asset=assetById(active);
        if(!asset||!['audio','video'].includes(asset.kind))throw Error('这份声音已不可用。');
        if(!window.VoiceLab)throw Error('人声精修没有加载，请刷新后重试。');
        q('#msPreview :is(audio,video)')?.pause();
        const valid=()=>live()&&asset.id===active&&assetById(active)?.url===asset.url;
        return window.VoiceLab.open({valid,name:asset.name,read:async signal=>{
          const result=await fetch(asset.url,{signal,redirect:'error',cache:'no-store',headers:identity?{'X-Xiaodu-Space':identity}:{}});
          if(!result.ok||!valid())throw Error('无法读取这份素材，请重新打开素材库。');
          return result.blob();
        }});
      }
      if(action==='find-frame')return findFrame(assetById(id));
      if(action==='local-video'){q('#msMovie').click();return;}
      if(action==='upload'){if(refreshing)return note('正在同步素材，稍后就能上传。');q('#msInput').click();return;}
      if(action==='kind'||action==='reset'){
        type=kind||'all';if(!kind){q('#msSearch').value='';catalog.reset();}return render(true);
      }
      if(action==='prev'||action==='next'){
        page+=action==='prev'?-1:1;render();q('#msGrid').scrollTop=0;
        q('[data-media=preview]')?.focus({preventScroll:true});return;
      }
      if(action==='preview'){originButton=b;return preview(assetById(id));}
      if(action==='star'){
        const before=stars.has(id);
        if(before)stars.delete(id);else stars.add(id);
        try{localStorage.setItem(key,JSON.stringify([...stars]));}
        catch{if(before)stars.add(id);else stars.delete(id);throw Error('此浏览器不允许保存收藏。');}
        if(type==='star'&&before)render();
        all('[data-media=star]').filter(n=>n.dataset.id===id).forEach(n=>n.setAttribute('aria-pressed',String(!before)));
        note(before?'已取消收藏。':'已收藏到这台设备。');return;
      }
      if(action==='select'){
        if(catalog.mark()){
          const marked=catalog.selection();
          if(marked.has(id))marked.delete(id);else marked.add(id);
          update();return;
        }
        if(picked.has(id))picked.delete(id);
        else{
          add(attached(),[...picked,id],state.assets);picked.add(id);
          if(!active&&picked.size+attached().length===4&&[...picked].every(key=>assetById(key)?.kind==='image')){
            note('还要加照片？点「整理」可以选到 12 张做视频，已选图片会保留。');
          }
        }
        update();return;
      }
      if(action==='clear'){picked.clear();update();return;}
      if(action==='post'){
        if(!assetById(active))throw Error('图片不可用，请重新选择。');
        const imageId=active;
        refreshOnReturn();return handleSimpleAction('post-studio',{dataset:{imageId}});
      }
      if(action==='attach'){
        if(state.chatSending||state.homeSending||state.chatUploadBusy)throw Error('请等当前操作结束再添加。');
        const ids=[...picked],result=add(attached(),ids,state.assets);
        if(separate)return openStudioComposer({assetIds:ids});
        close();
        if(pid)state.chatReferences[pid]=result;
        else state.homeReferences=result;
        if(state.view==='create'||state.view==='home'){
          if(pid)window.StudioLayout?.panel('chat');
          refreshChatFragments();
          if(!nested)document.querySelector('#simpleChatInput')?.focus({preventScroll:true});
        }
        toast('已加入 '+ids.length+' 份参考，还没有发送。');
      }
    }
    const fail=e=>{if(live())note(e.message,true);else if(identity===workspaceIdentity()&&state.current_user?.id===user)toast(e.message);};
    const leaving=e=>{if(pending){e.preventDefault();e.returnValue='';}};
    const observer=new MutationObserver(()=>{if(!live())close();});
    observer.observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-space-id']});
    window.addEventListener('beforeunload',leaving);
    dialog.addEventListener('close',()=>window.removeEventListener('beforeunload',leaving),{once:true});
    dialog.addEventListener('click',e=>{
      e.stopPropagation();const tool=e.target.closest('button[data-ms]');
      if(tool&&!tool.disabled&&!pending){
        try{
          check();note();
          if(active&&catalog.mark())back();
          catalog.perform(tool);
        }catch(error){fail(error);}
        return;
      }
      const b=e.target.closest('button[data-media]');if(b&&!b.disabled)void act(b).catch(fail);
    });
    const escape=()=>{if(reading){reading.abort();return;}if(!pending){if(active){note();back();}else if(catalog.mark())catalog.perform(q('[data-ms=organize]'));else close();}};
    dialog.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.key==='Escape'&&!e.isComposing){e.preventDefault();if(!e.repeat)escape();}
    });
    dialog.addEventListener('cancel',e=>{e.preventDefault();escape();});
    dialog.addEventListener('dragover',e=>{e.preventDefault();e.stopPropagation();dialog.classList.add('ms-drop');});
    dialog.addEventListener('dragleave',e=>{if(!dialog.contains(e.relatedTarget))dialog.classList.remove('ms-drop');});
    dialog.addEventListener('drop',e=>{
      e.preventDefault();e.stopPropagation();dialog.classList.remove('ms-drop');
      if(type==='video'&&!active&&!pending){
        const files=e.dataTransfer.files;
        if(files.length!==1)return note('一次拖入一个视频找画面。批量上传请点右上角「上传」。',true);
        try{note();findFrame(null,files[0]);}catch(error){fail(error);}
        return;
      }
      if(refreshing||pending)return note('请等当前操作结束再拖入文件。',true);
      void upload([...e.dataTransfer.files]).catch(fail);
    });
    q('#msMovie').onchange=e=>{
      e.stopPropagation();const file=e.target.files[0];e.target.value='';
      if(file&&!pending){try{findFrame(null,file);}catch(error){fail(error);}}
    };
    q('#msInput').onchange=e=>{e.stopPropagation();const files=[...e.target.files];e.target.value='';void upload(files).catch(fail);};
    q('#msSearch').oninput=e=>{e.stopPropagation();if(!e.isComposing)render(true);};
    q('#msSearch').oncompositionend=()=>render(true);
    q('#msOrder').onchange=e=>{e.stopPropagation();render(true);};
    render();q('[data-media=close]').focus();
    void api('/assets',{signal:window.AbortSignal?.timeout?.(15000)}).then(rows=>{
      if(!live())return;
      // Local frame exports can finish during the opening refresh.
      const fresh=rows.filter(eligible);
      const latest=state.assets.filter(a=>a.origin!=='upload'||(newFrames.has(a.id)&&!fresh.some(f=>f.id===a.id)));
      state.assets=[...fresh,...latest];
      for(const id of picked)if(!assetById(id))picked.delete(id);
      if(active&&!assetById(active)){back();note('这份素材不在库中，请重新选择。',true);}
    }).catch(()=>{if(live())note('未能刷新，暂时显示上次加载的素材。',true);}).finally(()=>{
      if(!live())return;refreshing=false;render();
      if(initial&&!active){
        const a=assetById(initial);
        if(a)preview(a);else note('没找到这份素材，请重新选择。',true);
      }
    });
  }
  return {open,filter,eligible,info,add,validate,checkPhoto};
})();

// Browsing never starts playback, changes project selection or calls a provider.
window.Showroom=(()=>{
  'use strict';
  function layout(key){
    try{return localStorage.getItem(key)==='list'?'list':'covers';}
    catch{return 'covers';}
  }
  function selector(icon){
    return '<span class="sr-layout" role="group" aria-label="作品展示方式">'+
      '<button type="button" data-room="covers">'+icon('layout')+'封面</button>'+
      '<button type="button" data-room="list">'+icon('script')+'列表</button></span>';
  }
  function poster(row,cover,icon,esc,note=''){
    const {p,title,label,download}=row;
    const still=cover(p);
    const quote=note.trim().split(/(?<=[。！？!?])/u)[0];
    const tone=[...title].reduce((n,c)=>n+c.codePointAt(0),0)%5;
    return '<button class="sr-poster" data-tone="'+tone+'" type="button" data-room="preview" data-work="'+esc(p.id)+'" aria-haspopup="dialog" aria-label="预览'+esc(title)+'">'+
      (still?.url?'<img src="'+esc(still.url)+'" loading="lazy" alt=""'+(still.portrait?' data-portrait':'')+'>':'<span class="sr-fallback">'+icon('slate')+'</span>')+
      (quote?'<span class="sv-quote" aria-hidden="true">'+esc(quote)+'</span>':'')+
      '<span class="sr-label">'+esc(label)+'</span><span class="sr-see">'+icon(download?'play':'expand')+(download?'看成片':'看稿')+'</span>'+
      (still?.portrait?'<small>人物参考</small>':still?.url?'<small>分镜参考</small>':'')+'</button>';
  }
  function attach({shelf,key,entries,valid,icon,cover,esc,ask,fail,source,enter,check,cut,review,compare,canCompare}){
    const setup=(v,remember)=>{
      shelf.dataset.show=v;
      for(const b of shelf.querySelectorAll('.sr-layout button'))b.setAttribute('aria-pressed',String(v===b.dataset.room));
      if(remember)try{localStorage.setItem(key,v);}catch{fail('已切换视图，当前浏览器无法记住设置。');}
    };
    setup(layout(key),false);
    shelf.addEventListener('click',e=>{
      const b=e.target.closest('[data-room]');if(!b||!valid())return;
      if(['list','covers'].includes(b.dataset.room))return setup(b.dataset.room,true);
      if(b.dataset.room!=='preview')return;
      e.stopPropagation();
      const map=new Map(entries().map(r=>[r.p.id,r]));
      const page=Array.from(shelf.querySelectorAll('[data-room=preview]'),el=>map.get(el.dataset.work)).filter(Boolean);
      const index=page.findIndex(r=>r.p.id===b.dataset.work);
      if(index>=0)show(page,index);
    });
    function show(page,pos){
      if(!valid()||document.getElementById('roomPreview'))return;
      const d=document.createElement('dialog');d.id='roomPreview';d.setAttribute('aria-labelledby','srTitle');
      const q=s=>d.querySelector(s);
      const btn=(k,title,ic,hide='')=>'<button type="button" data-sr="'+k+'" aria-label="'+title+'" title="'+title+'">'+icon(ic)+(hide?'':title)+'</button>';
      d.innerHTML='<header><div><small id="srMeta"></small><h2 id="srTitle"></h2></div>'+btn('close','关闭预览','close',1)+'</header>'+
        '<main><div class="sr-media"></div><div class="sr-text" tabindex="0" aria-label="本版文稿"></div></main>'+
        '<footer>'+btn('prev','上一部','chevron-right',1)+'<b id="srNum"></b>'+btn('next','下一部','chevron-right',1)+
        '<span></span>'+btn('check','对照原文','search')+btn('crop','接着剪','scissors')+btn('enter','打开作品','forward')+'</footer>';
      const action=k=>q('[data-sr='+k+']'),origin=document.activeElement;
      const live=()=>d.open&&valid()&&!document.body.hasAttribute('data-space-changed');
      const stop=()=>{const v=q('video');if(v){v.pause();v.removeAttribute('src');v.load();}};
      const watch=new MutationObserver(()=>{if(!live())close();});
      function close(){
        if(!d.isConnected)return;
        watch.disconnect();stop();
        if(d.open)d.close();d.remove();
        const returnTo=[...shelf.querySelectorAll('[data-room=preview]')].find(el=>el.dataset.work===page[pos].p.id)||origin;
        if(valid()&&returnTo?.isConnected)returnTo.focus({preventScroll:true});
      }
      const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
      function paint(){
        stop();
        const {p,title,label,group,download}=page[pos],still=cover(p);
        const meta=[group,label,p.scenes?.length?p.scenes.length+' 镜':''].filter(Boolean);
        q('#srTitle').textContent=title;q('#srMeta').textContent=meta.join(' · ');
        const media=q('.sr-media'),text=q('.sr-text');media.replaceChildren();text.replaceChildren();
        if(download){
          const video=node('video','');video.controls=true;video.playsInline=true;video.preload='metadata';
          video.setAttribute('aria-label','当前成片');video.src=download;media.append(video);
          video.onerror=()=>{if(video.isConnected&&live())media.replaceChildren(node('p','本机无法预览，打开作品查看。'));};
        }else{
          if(still?.url){
            const img=node('img','');img.alt='';img.src=still.url;media.append(img);
          }
          media.append(node('small',still?.portrait?'人物参考':still?.url?'分镜参考':'还没有成片'));
        }
        const script=source(p);
        const top=node('div','');top.className='sr-reading';top.append(node('strong','当前稿'));
        if(compare&&canCompare?.(p)&&download){
          const both=node('button','两版对比');
          both.type='button';both.dataset.sr='compare';both.setAttribute('aria-haspopup','dialog');
          top.append(both);
        }
        if(review&&(script.text||download)){
          const notes=node('button','审片笔记');
          notes.type='button';notes.dataset.sr='notes';notes.setAttribute('aria-haspopup','dialog');
          top.append(notes);
        }
        text.append(top);
        for(const l of script.text.split(/\r?\n/).filter(Boolean))text.append(node('p',l));
        if(!script.text)text.append(node('p','还没有台词，可以打开作品继续写。'));
        text.scrollTop=0;
        q('#srNum').textContent=(pos+1)+' / '+page.length;
        action('prev').disabled=!pos;action('next').disabled=pos>=page.length-1;
        action('crop').hidden=!download;action('check').disabled=!script.text;
      }
      function move(step){
        if(pos+step<0||pos+step>=page.length)return;
        pos+=step;paint();
      }
      d.addEventListener('click',e=>{
        e.stopPropagation();
        const b=e.target.closest('[data-sr]');if(!b||b.disabled)return;
        const k=b.dataset.sr;
        if(k==='close'||!live())return close();
        if(k==='prev'||k==='next')return move(k==='prev'?-1:1);
        const {p,title,download}=page[pos];
        stopPlaying();
        const current=()=>live()&&p.id===page[pos].p.id;
        if(k==='compare'&&compare)return compare(p,q('video'),current);
        if(k==='notes'&&review){
          const video=q('video'),ms=video?Math.round(video.currentTime*1000):null;
          return review(page[pos],current,ms,at=>{
            if(current()&&video?.isConnected&&Number.isFinite(at))video.currentTime=at/1000;
          });
        }
        if(k==='crop'&&download)return cut(current,{kind:'成片',url:download,name:title,script:source(p).text});
        if(k==='check'){
          const seed=source(p);
          return check(seed).catch(e=>fail(e.message));
        }
        if(k==='enter'){
          return enter(p.id).catch(e=>fail(e.message));
        }
      });
      function stopPlaying(){q('video')?.pause();}
      d.addEventListener('keydown',e=>{
        e.stopPropagation();
        if(e.target.closest('video')||e.altKey||e.ctrlKey||e.metaKey)return;
        if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();move(e.key==='ArrowRight'?1:-1);}
      });
      d.addEventListener('cancel',e=>{e.preventDefault();close();});
      d.addEventListener('close',close,{once:true});
      paint();document.body.append(d);d.showModal();action('close').focus();
      for(const el of [document.documentElement,document.body])watch.observe(el,{attributes:true,attributeFilter:['data-space-changed','data-space-id']});
      watch.observe(shelf.parentNode,{childList:true});
    }
  }
  return {layout,selector,poster,attach};
})();

// Plain-speech review lives in this page, scoped to the current workspace.
// Only pressing AI and confirming sends text. The saved project is read-only.
window.SpeechEdit=(()=>{
  'use strict';
  const tones=['像聊天','更有劲','说短点'];
  const sample={title:'两张小票',format:'短剧',text:'顾客：我就买了一台冰箱，怎么给了我两张小票？\n店员：关于您刚刚所提到的这个问题，我们需要通过查看小票上的数字来进行确认。\n顾客：两张都是 3086。你们不会扣了两回钱吧？\n店员：建议您在手机上对付款记录进行核实，以便进一步确认实际扣款次数。\n顾客：还真就一笔。刚才吓我一跳！'};
  const words=s=>(s.match(/[\p{L}\p{N}]/gu)||[]).length;
  const invalid=/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u;
  function inspect(text){
    const chars=words(text),pauses=(text.match(/[，。！？；,;!?、…]+/gu)||[]).length;
    const longest=Math.max(...text.split(/[，。！？；,;!?、…]/u).map(words));
    const vague=text.match(/综上所述|值得注意的是|在此提醒广大|众所周知|不难发现|众所皆知|关于.{0,9}问题|切实做好|进一步|相关事宜|进行|所提到的|以便|予以|赋能|闭环|有效提升|在此之前|然后然后|就是说|怎么说呢/u)?.[0];
    const tips=[];
    if(vague)tips.push('可精简“'+vague+'”');
    if(longest>19)tips.push('一口气要念 '+longest+' 字，找个地方停一下');
    else if(chars>36)tips.push('这句有点长，试着拆成两句');
    return {chars,tips,seconds:chars/4.6+pauses*.2};
  }
  function parse(text,format){
    if(text.length>6000||invalid.test(text))throw Error('请检查原稿中的特殊字符，最多 6000 字。');
    if(!text.trim()||!words(text))throw Error('先贴上要念的原稿。');
    if(window.OpeningTools.hasLink(text))throw Error('请粘贴链接里的正文或字幕，把网址删掉再试。');
    const rows=[];
    function put(start,role,part){
      if(!part.trim())return;
      const body=part.trim();
      if(body.length>400)throw Error('第 '+(rows.length+1)+' 句超过 400 字，请分行。');
      if(!words(body))throw Error('第 '+(rows.length+1)+' 句缺少台词。');
      rows.push({start:start+part.indexOf(body),role,text:body,next:body,use:false,warning:''});
    }
    for(const line of text.matchAll(/[^\r\n\u2028\u2029]+/gu)){
      const s=line[0];if(!s.trim())continue;
      if(format==='短剧'){
        const m=s.match(/^\s*([^:：]{1,20})[:：](.*)$/u);
        if(!m||!/\p{L}/u.test(m[1])||!m[2].trim())throw Error('短剧第 '+(rows.length+1)+' 行请按「角色名：台词」写。');
        put(line.index+s.length-m[2].length,m[1].trim(),m[2]);
      }else{
        let start=0,quote='';
        const ends={'“':'”','「':'」','『':'』','(' :')','（':'）','"':'"'};
        for(let i=0;i<s.length;i++){
          if(quote){if(s[i]===quote)quote='';continue;}
          if(ends[s[i]]){quote=ends[s[i]];continue;}
          if(!/[。！？!?]/u.test(s[i]))continue;
          while(/[。！？!?…]/u.test(s[i+1]||''))i++;
          if(words(s.slice(start,i+1))&&words(s.slice(i+1))){put(line.index+start,'',s.slice(start,i+1));start=i+1;}
        }
        put(line.index+start,'',s.slice(start));
      }
    }
    if(format==='短剧'&&new Set(rows.map(r=>r.role)).size<2)throw Error('短剧请写两位或更多角色。单人稿可以选「口播」。');
    if(rows.length>60)throw Error('一次最多精修 60 句，请分段处理。');
    return rows;
  }
  function value(r){return r.use?r.next.trim():r.text;}
  function merge(text,rows){
    let copy='',cursor=0;
    for(const [i,r] of rows.entries()){
      const v=value(r);
      if(!words(v)||v.length>400||invalid.test(v)||/[\r\n\u2028\u2029]/u.test(v)||window.OpeningTools.hasLink(v)||
         r.role&&rows.some(({role})=>v!==r.text&&(v.includes(role+'：')||v.includes(role+':'))))
        throw Error('请检查第 '+(i+1)+' 句，填一行台词，最多 400 字，不加角色和链接。');
      copy+=text.slice(cursor,r.start)+v;
      cursor=r.start+r.text.length;
    }
    const full=copy+text.slice(cursor);
    if(full.length>6000)throw Error('定稿超过 6000 字，请缩短一点。');
    return full;
  }
  let memory;
  const fresh=(s={})=>{
    const text=s.text||'';
    return {text,title:(s.title||'').slice(0,80),format:s.format==='口播'?'口播':window.OpeningTools.infer(text),tone:tones[0],rows:[],key:'',ai:false};
  };
  async function open(ctx){
    if(!ctx.valid())return;
    if(document.querySelector('#speechEdit'))throw Error('逐句改稿已打开，关闭当前窗口就能回去。');
    if(!window.OpeningTools)throw Error('文字工具还没加载好，请刷新页面。');
    const {space,valid,esc,icon,ask}=ctx;
    if(memory?.space!==space)memory=null;
    if(memory&&ctx.seed&&(memory.m.text!==ctx.seed.text||memory.m.title!==ctx.seed.title)){
      if(memory.m.text.trim()&&!await ask('换成这份稿？','本页口语精修里暂存的改动会被替换。原作品保留。','换稿'))return;
      if(!valid())return;
      memory=null;
    }
    memory??={space,m:fresh(ctx.seed||{text:ctx.home})};
    let m=memory.m,busy=false,screen='',rate=1,timer,playing=false,where=0;
    const sources=[...(ctx.home?[{title:'首页输入框',text:ctx.home}]:[]),...(ctx.scripts||[])];
    const d=document.createElement('dialog');d.id='speechEdit';d.setAttribute('aria-labelledby','seHeading');document.body.append(d);
    const q=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)],live=()=>d.open&&valid()&&memory?.m===m;
    const btn=(k,label,attrs='')=>'<button type="button" data-se="'+k+'" '+attrs+'>'+label+'</button>';
    const action=(k,label,img)=>btn(k,icon(img)+label,'class="se-main"');
    const stamp=()=>JSON.stringify([m.text,m.format]);
    const changed=()=>m.rows.some(r=>r.next!==r.text);
    const times=t=>'约 '+Math.max(.1,t/rate).toFixed(1)+' 秒';
    const total=rows=>rows.reduce((n,r)=>n+inspect(value(r)).seconds,0);
    const say=(s='',warn=false)=>{
      const n=q('#seNotice');if(!n)return;n.textContent=s;n.hidden=!s;n.classList.toggle('se-alert',warn);
    };
    const stop=()=>{
      clearTimeout(timer);playing=false;
      if(q('[data-se=play]'))q('[data-se=play]').textContent='无声试读';
    };
    function close(){
      stop();watch.disconnect();window.removeEventListener('beforeunload',guard);
      if(!valid()&&memory?.m===m)memory=null;
      d.close();d.remove();
    }
    const watch=new MutationObserver(()=>{if(!valid())close();});
    watch.observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
    watch.observe(document.documentElement,{attributes:true,attributeFilter:['data-space-id']});
    const guard=e=>{if(busy||m.text.trim()||changed()){e.preventDefault();e.returnValue='';}};
    window.addEventListener('beforeunload',guard);
    const tone=()=>'<label class="se-tone">语气<select id="seTone">'+tones.map(t=>'<option'+(m.tone===t?' selected':'')+'>'+t+'</option>').join('')+'</select></label>';
    function source(){
      return '<div class="se-grid"><section class="se-sheet"><div class="se-row"><h2>要改哪段话？</h2>'+
        btn('sample','填个例子')+'</div><div id="seRestore" hidden>'+btn('restore','恢复上次改稿')+'</div><label class="se-file">已有剧本<select id="seSource"><option value="">从本空间选一份稿</option>'+
        sources.map((s,i)=>'<option value="'+i+'">'+esc((s.title||s.text).slice(0,32))+'</option>').join('')+
        '</select></label><input id="seTitle" aria-label="片名" maxlength="80" placeholder="片名（选填）">'+
        '<textarea id="seText" aria-label="原稿" placeholder="贴口播稿，或每行一句对白。比如&#10;店员：您还缺什么？&#10;顾客：刚才那张小票呢？"></textarea>'+
        '<div class="se-row"><label>形式<select id="seFormat"><option>口播</option><option>短剧</option></select></label><small id="seSize"></small></div></section>'+
        '<aside><div class="se-stats"><strong>读一遍要多久</strong><b id="seTime"></b><div id="seBars" aria-hidden="true"></div><small>按每秒 4.6 字，加标点停顿估算</small></div>'+
        '<section class="se-sheet"><h2>哪里念着费劲</h2><div id="seTips"></div></section>'+
        '<small>诊断在本机完成。确认 AI 精修后才调用文案模型，按量计费。改动暂存在本页，刷新前记得下载。</small></aside></div>';
    }
    function analyze(){
      q('#seSize').textContent=m.text.length+' / 6000';
      q('#seRestore').hidden=!(changed()&&m.key!==stamp());
      const box=q('#seTips'),bars=q('#seBars');
      let rows;
      try{rows=parse(m.text,m.format);}
      catch(e){
        box.textContent=m.text.trim()?e.message:'贴上原稿，看看哪里能少说几个字，哪里该停一下。';
        q('#seTime').textContent='— 秒';bars.replaceChildren();return;
      }
      q('#seTime').textContent=times(total(rows));
      const stats=rows.map(r=>inspect(r.text));
      bars.innerHTML=stats.map(s=>'<i class="'+(s.tips.length?'se-rough':'')+'" style="height:'+Math.min(100,14+s.seconds*9)+'%"></i>').join('');
      const tips=stats.flatMap((s,i)=>s.tips.length?[btn('jump','<b>第 '+(i+1)+' 句</b>'+esc(s.tips[0]),'data-i="'+i+'"')]:[]);
      box.innerHTML=tips.length?'<p>'+rows.length+' 句里有 '+tips.length+' 句可以再顺顺</p>'+tips.slice(0,3).join(''):'这 '+rows.length+' 句里，暂时没找到明显的长句和套话。';
    }
    function review(){
      return '<div class="se-row se-top"><div><h2>一句一句挑</h2><small>点原句换回去，改字自动选用。'+
        (m.ai?'请核对事实和数字。':'')+'</small></div><div class="se-row">'+btn('original','全用原句')+btn('accept','全用改稿')+'</div></div>'+
        m.rows.map((r,i)=>'<article class="se-sheet" data-i="'+i+'"><div class="se-row"><strong>'+String(i+1).padStart(2,'0')+
          '　'+esc(r.role||'口播')+'</strong><small class="se-hint">'+esc(r.warning?'AI 改稿已拦下，'+r.warning:inspect(r.text).tips.join('。'))+'</small></div>'+
          '<div class="se-pair"><div>'+btn('old','原句 · '+times(inspect(r.text).seconds),'data-i="'+i+'"')+'<p>'+esc(r.text)+'</p></div>'+
          '<div>'+btn('new','改稿','data-i="'+i+'"')+'<textarea aria-label="第 '+(i+1)+' 句改稿" data-line="'+i+'" rows="2"></textarea></div></div></article>').join('');
    }
    function sync(i){
      const r=m.rows[i],a=q('article[data-i="'+i+'"]');
      a.dataset.edited=String(r.use);
      a.querySelector('[data-se=old]').setAttribute('aria-pressed',String(!r.use));
      const b=a.querySelector('[data-se=new]');
      b.setAttribute('aria-pressed',String(r.use));
      b.textContent='改稿 · '+times(inspect(r.next).seconds);
      const field=a.querySelector('textarea');
      if(field.value!==r.next)field.value=r.next;
      field.style.height='auto';field.style.height=Math.min(230,field.scrollHeight+4)+'px';
    }
    function summary(){
      q('#seState').textContent='已改 '+m.rows.filter(r=>value(r)!==r.text).length+' / '+m.rows.length+' 句　'+times(total(m.rows));
    }
    function final(){
      const sum=total(m.rows);
      return '<div class="se-row se-top"><div><h2>'+esc(m.title||'我的定稿')+'</h2><small id="seRead">无声预演，停顿和时长按文字估算</small></div>'+
        '<div class="se-row">'+btn('play','无声试读')+btn('restart','从头读')+'<select id="seRate" aria-label="试读速度">'+
        [.85,1,1.15,1.3].map(n=>'<option value="'+n+'" '+(rate===n?'selected':'')+'>'+n+' 倍</option>').join('')+'</select></div></div>'+
        '<section class="se-sheet se-page"><div class="se-row"><strong>原稿 '+times(total(m.rows.map(r=>({...r,use:false}))))+'</strong><strong>定稿 '+times(sum)+'</strong></div>'+
        m.rows.map((r,i)=>btn('read','<small>'+esc(r.role||String(i+1).padStart(2,'0'))+'</small><span>'+esc(value(r))+'</span><small>'+times(inspect(value(r)).seconds)+'</small>','data-i="'+i+'"')).join('')+'</section>';
    }
    function play(){
      if(playing)return stop();
      playing=true;
      q('[data-se=play]').textContent='暂停';
      if(where>=m.rows.length)where=0;
      function tick(){
        if(!live()||screen!=='final')return stop();
        if(where>=m.rows.length){stop();return;}
        const b=all('[data-se=read]')[where];
        all('[data-se=read]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));
        b.scrollIntoView({block:'nearest'});
        timer=setTimeout(()=>{where++;tick();},inspect(value(m.rows[where])).seconds*1000/rate);
      }
      tick();
    }
    function frame(to,at){
      stop();screen=to;d.dataset.screen=screen;
      const start=to==='source',edit=to==='review';
      d.innerHTML='<div class="se-shell"><header><h1 id="seHeading" tabindex="-1">'+icon('edit')+'口语精修</h1><nav>'+
        [['source','原稿'],['review','逐句改'],['final','定稿']].map(([k,label])=>btn(k,label,'aria-pressed="'+(to===k)+'"')).join('')+'</nav>'+
        btn('close',icon('close'),'aria-label="收起口语精修" title="收起"')+'</header><div id="seNotice" role="status" hidden></div><main>'+
        (start?source():edit?review():final())+'</main><footer>'+
        (start?tone()+btn('review','手动改')+action('ai','AI 精修','spark'):
          edit?'<small id="seState"></small>'+btn('source','改原稿')+action('final','看定稿','forward'):
          btn('copy','复制')+btn('download','下载稿件')+action('carry','去分镜','slate'))+'</footer></div><div id="seWait" role="status" hidden>正在逐句改稿…</div>';
      q('#seHeading').focus({preventScroll:true});
      if(start){
        q('#seText').value=m.text;q('#seTitle').value=m.title;q('#seTone').value=m.tone;q('#seFormat').value=m.format;analyze();
      }else if(edit){
        m.rows.forEach((_,i)=>sync(i));summary();
        if(at!=null){const a=q('article[data-i="'+at+'"]');a.scrollIntoView({block:'start'});a.querySelector('textarea').focus({preventScroll:true});}
      }else where=0;
    }
    async function prepare(ai=false){
      const rows=parse(m.text,m.format);
      const same=m.key===stamp();
      if(same&&!ai)return true;
      if(ai){
        if(!ctx.ready())throw Error('文案模型还没配好，可以先点「手动改」。');
        if(m.text.length>3000)throw Error('AI 精修每次最多 3000 字，请分段或手动改。');
        if(!await ask('让 AI 逐句改一遍？','原稿将发给当前空间的文案模型，调用一次，按量计费。'+(changed()?'成功后替换上次的改稿。':'')+'原作品保留。','确认精修')||!live())return false;
        busy=true;q('.se-shell').inert=true;q('#seWait').hidden=false;
        try{
          const result=await ctx.api('/speech-edit',{method:'POST',data:{format:m.format,tone:m.tone,rows:rows.map(({role,text})=>({role,text}))},signal:window.AbortSignal?.timeout?.(120000)});
          if(!live())return false;
          if(!Array.isArray(result?.items)||result.items.length!==rows.length)throw Error('改稿不完整，保留原文。');
          rows.forEach((r,i)=>{
            const item=result.items[i];
            if(item?.id!==i+1||typeof item.text!=='string')throw Error('台词顺序不对，保留原文。');
            r.warning=item.warning||'';r.next=r.warning?r.text:item.text;r.use=r.next!==r.text;
          });
          merge(m.text,rows);
        }finally{
          busy=false;
          if(live()){q('.se-shell').inert=false;q('#seWait').hidden=true;}
        }
      }else if(changed()&&!await ask('重新拆句？','原稿有变，上次的逐句改动将被替换。点取消可保留两份文字。','重新拆句')){
        return false;
      }
      if(!live())return false;
      m.rows=rows;m.key=stamp();m.ai=ai;return true;
    }
    async function choose(s){
      if(!s)return;
      if((m.text.trim()||changed())&&!await ask('换一份原稿？','本页暂存的改动会被替换，已保存的作品不受影响。','换稿'))return;
      if(!live())return;
      m=memory.m=fresh(s);frame('source');
    }
    async function act(k,i){
      if(!live())return close();
      if(busy)return;
      say();
      if(k==='close')return close();
      if(k==='sample')return choose(sample);
      if(k==='restore'&&m.key){
        if(!await ask('恢复上一次的改稿？','将替换刚刚输入的文字，已保存的作品保留。','恢复改稿')||!live())return;
        [m.text,m.format]=JSON.parse(m.key);return frame('review');
      }
      if(k==='source')return frame('source');
      if(['review','jump','ai','final'].includes(k)){
        if(!await prepare(k==='ai')||!live())return;
        if(k==='final'){merge(m.text,m.rows);return frame('final');}
        frame('review',k==='jump'?i:null);
        if(k==='ai'){
          const n=m.rows.filter(r=>r.warning).length;
          if(n)say('有 '+n+' 句需核对，保留了原句。',true);
          else if(!changed())say('模型没有改动台词，可以直接手改。');
        }
        return;
      }
      if(['old','new','original','accept'].includes(k)){
        m.rows.forEach((r,j)=>{
          if(i!==undefined&&i!==j)return;
          r.use=k==='new'||k==='accept';sync(j);
        });
        summary();return;
      }
      if(k==='play')return play();
      if(k==='restart'||k==='read'){stop();where=i||0;return play();}
      const text=merge(m.text,m.rows);
      if(k==='copy'){
        try{await navigator.clipboard.writeText(text);if(live())say('已复制整份定稿。');}
        catch{throw Error('浏览器没有允许复制，可以点「下载稿件」。');}
      }
      if(k==='download'){
        const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/plain;charset=utf-8'}));a.download='口语精修稿.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
      }
      if(k==='carry'){
        const original={format:m.format,title:m.title.trim()||text.trim().slice(0,22).split(/[\r\n]/u)[0],text};
        stop();return ctx.carry(original);
      }
    }
    function error(e){if(live())say(e.message||'没能完成，请稍后再试。',true);else if(valid())ctx.fail(e.message);}
    d.addEventListener('click',e=>{
      e.stopPropagation();const b=e.target.closest('[data-se]')||e.target.closest('.se-pair p')?.previousElementSibling;if(b)act(b.dataset.se,b.hasAttribute('data-i')?Number(b.dataset.i):undefined).catch(error);
    });
    d.addEventListener('input',e=>{
      e.stopPropagation();if(busy||!live())return;
      const field=e.target;say();
      if(field.id==='seText'){
        m.text=field.value;
        if(!m.explicit&&m.text.length<=6000){m.format=window.OpeningTools.infer(m.text);q('#seFormat').value=m.format;}
        analyze();
      }
      if(field.id==='seTitle')m.title=field.value;
      if(field.hasAttribute('data-line')){
        const i=Number(field.dataset.line);m.rows[i].next=field.value;m.rows[i].use=true;sync(i);summary();
      }
    });
    d.addEventListener('change',e=>{
      e.stopPropagation();if(busy||!live())return;
      const field=e.target;
      if(field.id==='seSource'&&field.value!==''){const s=sources[Number(field.value)];field.value='';choose(s).catch(error);}
      if(field.id==='seFormat'){m.format=field.value;m.explicit=true;analyze();}
      if(field.id==='seTone')m.tone=field.value;
      if(field.id==='seRate'){rate=Number(field.value);frame('final');q('#seRate').focus();}
    });
    d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();if(!busy&&!e.repeat)close();}});
    d.addEventListener('cancel',e=>{e.preventDefault();if(!busy)close();});
    d.showModal();frame(m.rows.length&&m.key===stamp()?'review':'source');
  }
  return {open,inspect,parse,merge};
})();

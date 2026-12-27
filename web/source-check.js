// Per-dialog source comparison. The only external action is the explicitly
// confirmed AI request. No material is saved to browser or workspace storage.
window.SourceCheck=(()=>{
  'use strict';
  const sample={
    title:'千里接单的建筑公司之谜',
    source:'三家建筑公司注册在深圳，业务都在两千多公里外。跨地区接工程很常见。\n三家公司的年开票额都接近 500 万元，开票 IP 相同。稽查人员还发现注册地址是空壳，资金快进快出，扣掉手续费后流入税务代理的账户。\n税务代理被移送公安机关，139 家下游企业被立案检查。',
    text:'记者：三家建筑公司注册在深圳，业务都在两千多公里外。\n老周：跨地区接工程很常见。\n记者：那三家公司的年开票额都接近 600 万元？\n老周：再看钱去了哪儿。扣掉手续费后，钱进了税务代理的账户。\n记者：139 家下游企业被判有罪了？',
    format:'短剧'
  };
  const statuses={same:'原文一致',match:'AI 找到依据',number:'数字待核',conflict:'说法有出入',unclear:'需核实'};
  const problem=s=>!['same','match'].includes(s);
  const counts=s=>s.normalize('NFKC').replace(/\s+/gu,'').match(/[+-]?(?:\d+(?:[.,:]\d+)*[百千万亿]*|[零〇一二两三四五六七八九十百千万亿]+(?=年|月|日|天|个|家|份|张|公里|米|元|人|辆|件|次|倍|岁|笔|套|分钟|秒))(?:%|‰|年|月|日|天|个|家|份|张|公里|米|元|人|辆|件|次|倍|岁|笔|套|分钟|秒)?/gu)||[];
  const grams=s=>{
    const clean=Array.from(s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,''));
    return new Set(clean.slice(1).map((ch,i)=>clean[i]+ch));
  };
  function indexSource(source){
    if(!source.trim()||!/[\p{L}\p{N}]/u.test(source))throw Error('先贴原文、案例或字幕。');
    if(window.OpeningTools.hasLink(source))throw Error('读不到链接里的内容，请去掉网址，改贴正文或字幕。');
    if(source.length>12000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(source))throw Error('请检查原文中的特殊字符，原文最多 12000 字。');
    const parts=[];
    for(const m of source.matchAll(/[^\n\r。！？!?；;]+[。！？!?；;]*/gu)){
      const quote=m[0].trim();if(!quote)continue;
      const start=m.index+m[0].indexOf(quote);
      parts.push({quote,start,words:grams(quote),numbers:counts(quote)});
    }
    return {source,parts};
  }
  function compare(index,text,ai){
    const words=grams(text),nums=counts(text);
    let source='',start=-1,status='unclear',exact=false;
    if(ai){
      const q=ai.quote;
      if(typeof q==='string'&&q.trim().length>=2&&Number.isInteger(ai.start)&&ai.start>=0&&
         index.source.slice(ai.start,ai.start+q.length)===q&&['match','number','conflict','unclear'].includes(ai.status)){
        start=ai.start;source=q;status=ai.status;exact=true;
      }
    }else{
      let best=0;
      for(const part of index.parts){
        if(part.quote===text){source=part.quote;start=part.start;status='same';exact=true;break;}
        let hits=0;
        const small=part.words.size<words.size?part.words:words,big=small===words?part.words:words;
        for(const term of small)if(big.has(term))hits++;
        const numeric=nums.some(n=>part.numbers.includes(n));
        if(!numeric&&hits<Math.min(2,Math.max(1,words.size)))continue;
        const score=(hits+(numeric?1:0))/Math.max(1,Math.sqrt(part.words.size+words.size));
        if(score>best){best=score;source=part.quote;start=part.start;}
      }
    }
    const numbers=counts(source||index.source);
    const missing=nums.filter(n=>!numbers.includes(n));
    if(missing.length)status='number';
    return {status,source,start,missing,exact,ai:!!ai};
  }
  function readFile(name,text){
    text=text.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n');
    if(/\.(srt|vtt)$/iu.test(name)){
      const captions=[];
      for(const block of text.split(/\n(?:[ \t]*\n)+/u)){
        const lines=block.split('\n'),k=lines.findIndex(s=>/^(?:\d+:)?\d{2}:\d{2}[,.]\d{3}\s*-->\s*(?:\d+:)?\d{2}:\d{2}[,.]\d{3}/u.test(s.trim()));
        if(k>=0)captions.push(lines.slice(k+1).join('\n'));
      }
      text=captions.join('\n');
      if(!text.trim())throw Error('没有读到字幕内容，请检查时间码和空行。');
    }else if(!/\.(txt|md)$/iu.test(name))throw Error('请选择 TXT、MD、SRT 或 VTT 文件。');
    if(text.length>12000)throw Error('文件内容超过 12000 字，请分段贴入。');
    return text;
  }
  const clean=r=>r.use?r.next.trim():r.text;
  function open(ctx){
    if(!ctx.valid())return;
    if(document.querySelector('#sourceCheck'))throw Error('原文核对已打开，关闭当前窗口就能回去。');
    if(!window.SpeechEdit||!window.OpeningTools)throw Error('文字工具还没准备好，请刷新再试。');
    const {valid,icon,esc,ask}=ctx;
    const refs=ctx.scripts||[];
    const m={source:ctx.sourceText??ctx.home??'',text:ctx.seed?.text||'',title:ctx.seed?.title||'',format:ctx.seed?.format||window.OpeningTools.infer(ctx.seed?.text||''),
      rows:[],at:0,search:'',result:[],flags:false};
    let screen='start',busy=false,dirty=false,index,controller;
    const d=document.createElement('dialog');d.id='sourceCheck';d.setAttribute('aria-labelledby','scTitle');document.body.append(d);
    const live=()=>d.open&&valid();
    const q=s=>d.querySelector(s);
    const btn=(name,label,attr='')=>'<button type="button" data-sc="'+name+'" '+attr+'>'+label+'</button>';
    const primary=(name,label)=>btn(name,label,'class="sc-primary"');
    const closeButton=btn('close',icon('close'),'aria-label="关闭对照原文"');
    function say(text='',alert=false){
      const el=q('#scNotice');if(!el)return;
      el.textContent=text;el.hidden=!text;el.classList.toggle('sc-warn',alert);
    }
    function guard(e){if(dirty||busy){e.preventDefault();e.returnValue='';}}
    function close(){
      controller?.abort();observer.disconnect();window.removeEventListener('beforeunload',guard);
      d.close();d.remove();
    }
    const observer=new MutationObserver(()=>{if(!valid())close();});
    observer.observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-space-id']});
    window.addEventListener('beforeunload',guard);
    const changeOK=async()=>!dirty||await ask('换掉当前输入？','未下载的修改会丢失。已保存的作品不受影响。','继续替换');
    function shell(head,content,footer){
      d.innerHTML='<div class="sc-shell"><header><h2 id="scTitle">'+icon('book')+'对照原文</h2><span>'+head+'</span>'+closeButton+'</header>'+
        '<div id="scNotice" role="status" hidden></div><main>'+content+'</main><footer>'+footer+'</footer></div>'+
        '<div id="scWait" role="status" hidden>正在逐句找依据…</div>';
      q('.sc-shell').inert=busy;q('#scWait').hidden=!busy;
    }
    function start(){
      screen='start';
      shell('放入材料',
        '<div class="sc-pair"><section><div class="sc-head"><label for="scSource">原文材料</label>'+
        '<input type="file" id="scFile" accept=".txt,.md,.srt,.vtt" hidden>'+btn('file',icon('upload')+'从文件读入')+'</div>'+
        '<textarea id="scSource" placeholder="把真实案例或字幕贴在这儿。也能拖入 TXT、MD、SRT 或 VTT 文件。"></textarea>'+
        '<small id="scTotal"></small></section>'+
        '<section><div class="sc-head"><label for="scDraft">要核对的稿子</label>'+
        (refs.length?'<select id="scWorks" aria-label="选择已有剧本"><option value="">选剧本</option>'+refs.map((r,i)=>'<option value="'+i+'">'+esc(r.title||'未命名')+'</option>').join('')+'</select>':'')+
        '<select id="scFormat" aria-label="稿件类型"><option>口播</option><option>短剧</option></select></div>'+
        '<textarea id="scDraft" placeholder="粘贴口播或短剧。短剧按「角色名：台词」一人一行。"></textarea><small id="scCount"></small></section></div>'+
        '<div class="sc-demo">'+btn('sample','试试「千里接单」')+'<small>只比你给的文字，原文是真是假还得自己查。</small></div>',
        '<small>本机找相同词和数字。AI 会核对意思，确认后才计费。</small><div>'+btn('local','本机对照')+primary('ai',icon('spark')+'AI 逐句核对')+'</div>');
      q('#scSource').value=m.source;q('#scDraft').value=m.text;q('#scFormat').value=m.format;count();
    }
    function count(){
      q('#scTotal').textContent=m.source.length+' / 12000 字 · 请贴正文，去掉网址';
      q('#scCount').textContent=m.text.length+' / 6000 字 · 最多 60 句';
    }
    function result(i){
      const r=m.rows[i],text=clean(r);
      if(r.checked!==text){
        r.checked=text;r.evidence=compare(index,text,text===r.text?m.result[i]:null);
      }
      return r.evidence;
    }
    function remaining(){return m.rows.filter((_,i)=>problem(result(i).status)).length;}
    function quote(s,hit,len){
      if(hit<0)return esc(s);
      return esc(s.slice(0,hit))+'<mark>'+esc(s.slice(hit,hit+len))+'</mark>'+esc(s.slice(hit+len));
    }
    function details(){
      const row=m.rows[m.at],item=result(m.at),bad=problem(item.status);
      const msg=item.missing.length?'对照处找不到「'+item.missing.join('、')+'」，请核对数字、写法和单位。':
        ({same:'整句文字和原文相同，仍需核对语境。',match:'AI 认为原文支持这句话，请再读一眼上下文。',conflict:'请核对说的是谁、条件和结论是否一致。',number:'对照原文核实数量和单位。',unclear:'这些材料还不足以直接确认这句。'})[item.status];
      q('#scEvidence').innerHTML='<div class="sc-head"><strong class="sc-tag'+(bad?' sc-check':'')+'">'+statuses[item.status]+'</strong><small>'+
        (row.use?'已手改 · 本机对照':item.ai?'AI 核对':'本机对照')+'</small></div><p>'+esc(msg)+'</p>'+
        (item.start>=0?'<button type="button" class="sc-quote" data-sc="locate"><small>'+(item.exact?'原文摘录':'相似语句，供查找')+' · 第 '+index.source.slice(0,item.start).split('\n').length+' 行　查看上下文 ↗</small><span>'+esc(item.source)+'</span></button>':
          btn('locate','自己查原文 '+icon('search')));
      q('[data-sc=reset]').disabled=!row.use;
    }
    function neighbor(step){
      for(let i=m.at+step;m.rows[i];i+=step){
        if(!m.flags||problem(result(i).status))return i;
      }
      return m.at;
    }
    function list(){
      const items=m.rows.map((r,i)=>({r,i,s:result(i).status})),left=items.filter(({s})=>problem(s)).length;
      q('#scProgress').textContent=left+' 句待核 · 共 '+items.length+' 句';
      q('#scList').innerHTML=items.filter(({i,s})=>!m.flags||problem(s)||i===m.at).map(({r,i,s})=>
        btn('select','<small><b>'+String(i+1).padStart(2,'0')+'</b> '+esc(r.role||'口播')+'</small><em class="sc-tag'+(problem(s)?' sc-check':'')+'">'+statuses[s]+'</em><span>'+esc(clean(r)||'请填写台词')+'</span>',
          'data-i="'+i+'" aria-label="'+esc('第 '+(i+1)+' 句，'+statuses[s]+'，'+clean(r).slice(0,80))+'" aria-pressed="'+(m.at===i)+'"')).join('');
      q('[data-sc=filter]').setAttribute('aria-pressed',String(m.flags));
      q('[data-sc=filter]').textContent=m.flags?'显示全部':'只看待核';
      q('[data-sc=prev]').disabled=neighbor(-1)===m.at;
      q('[data-sc=next]').disabled=neighbor(1)===m.at;
      const active=q('#scList [aria-pressed=true]'),rail=q('#scList');
      if(active){
        if(active.offsetLeft<rail.scrollLeft||active.offsetLeft+active.offsetWidth>rail.scrollLeft+rail.clientWidth)
          rail.scrollLeft=active.offsetLeft;
        if(active.offsetTop<rail.scrollTop||active.offsetTop+active.offsetHeight>rail.scrollTop+rail.clientHeight)
          rail.scrollTop=active.offsetTop;
      }
    }
    function review(){
      screen='review';
      const i=m.at,r=m.rows[i];
      shell(m.result.length?'逐句核对':'本机对照',
        '<div class="sc-board"><aside><div class="sc-head"><b id="scProgress"></b>'+btn('filter','只看待核')+'</div><div id="scList"></div></aside>'+
        '<section><div class="sc-head"><label for="scLine">第 '+(i+1)+' 句 · '+esc(r.role||'口播')+'</label>'+btn('reset','恢复这句')+'</div>'+
        '<textarea rows="3" id="scLine"></textarea><div id="scEvidence"></div></section></div>',
        btn('back','回到材料')+'<div>'+btn('prev','上句',i?'':'disabled')+btn('next','下句',i===m.rows.length-1?'disabled':'')+primary('final','看定稿')+'</div>');
      q('#scLine').value=clean(r);list();details();
    }
    function locate(){
      screen='locate';const item=result(m.at);
      shell('第 '+(m.at+1)+' 句的上下文','<div class="sc-doc"><div class="sc-find"><input id="scFind" type="search" placeholder="在原文里找词或数字" aria-label="搜索原文">'+btn('search','查下一处')+'</div><div id="scRaw"></div></div>',
        '<small id="scHit">高亮文字均来自你提供的原文</small>'+primary('review','回到这句'));
      find(item.start,item.source.length);
    }
    function find(hit,len){
      q('#scRaw').innerHTML=quote(m.source,hit,len);
      q('#scRaw mark')?.scrollIntoView({block:'center'});
      m.cursor=hit+len;
    }
    function merge(){return window.SpeechEdit.merge(m.text,m.rows);}
    function final(){
      const text=merge(),left=remaining();screen='final';
      shell('定稿','<div class="sc-finish"><h3>修改了 '+m.rows.filter(r=>r.use).length+' 句</h3><p>还有 '+left+' 句需要核对。这里仅对照原文，请自行确认事实。</p>'+
        '<article>'+esc(text)+'</article>'+btn('report','下载核对单')+'</div>',
        btn('review','返回修改')+'<div>'+btn('copy','复制')+btn('download','下载稿件')+primary('carry','去分镜')+'</div>');
    }
    async function run(ai){
      const model=window.SpeechEdit,idx=indexSource(m.source),rows=model.parse(m.text,m.format);
      let items=[];
      if(ai){
        if(!ctx.ready())throw Error('先配好文案模型，或用本机对照。');
        if(m.source.length>8000||m.text.length>3000)throw Error('AI 每次最多核对 8000 字原文和 3000 字稿子。请分段或用本机对照。');
        if(!await ask('让 AI 逐句找出处？','原文和台词会发给当前空间的文案模型。调用一次，按量计费。原作品不变。','确认核对')||!live())return;
        controller=new AbortController();busy=true;
        q('.sc-shell').inert=true;q('#scWait').hidden=false;
        const timer=setTimeout(()=>controller.abort(),120000);
        try{
          const res=await ctx.api('/source-check',{method:'POST',data:{source:m.source,rows:rows.map(r=>r.text)},signal:controller.signal});
          if(!live())return;
          if(!Array.isArray(res.items)||res.items.length!==rows.length||res.items.some((s,i)=>s?.id!==i+1))
            throw Error('核对结果不完整，请用本机对照。');
          items=res.items;
        }finally{
          clearTimeout(timer);busy=false;
          if(live()){q('.sc-shell').inert=false;q('#scWait').hidden=true;}
        }
      }
      if(!live())return;
      index=idx;m.rows=rows;m.at=0;m.result=items;m.flags=false;review();
    }
    async function file(f){
      if(!f||!live()||screen!=='start'||busy)return;
      if(f.size>96*1024)throw Error('文件最多 96 KB，请先分段。');
      const text=readFile(f.name,new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()));
      if(!live()||screen!=='start'||busy)return;
      if(m.source.trim()&&!await ask('替换原文？','当前稿子不变。','读入文件'))return;
      if(!live()||screen!=='start'||busy)return;
      m.source=text;dirty=true;start();
    }
    async function act(k,b){
      if(!live()||busy)return;
      say();
      if(k==='close'){
        if(!dirty||await ask('要关闭对照吗？','关掉后，本次没有下载或复制的文字会丢失。原作品不变。','关闭'))close();
        return;
      }
      if(k==='sample'){
        if(!await changeOK()||!live())return;
        Object.assign(m,sample);dirty=false;start();return;
      }
      if(k==='file'){q('#scFile').click();return;}
      if(k==='local'||k==='ai')return run(k==='ai');
      if(k==='back'){
        if(m.rows.some(r=>r.use))m.text=merge();
        start();return;
      }
      if(k==='final'){final();return;}
      if(k==='locate'){locate();return;}
      if(k==='search'){
        const word=q('#scFind').value.trim();
        if(!word)throw Error('请输入要找的词。');
        const s=m.source;
        let hit=s.indexOf(word,word===m.search?m.cursor:0);
        if(hit<0)hit=s.indexOf(word);
        m.search=word;find(hit,word.length);
        q('#scHit').textContent=hit<0?'没有这个词':'找到第 '+s.slice(0,hit).split('\n').length+' 行';return;
      }
      if(k==='filter'){
        m.flags=!m.flags;
        const j=m.rows.findIndex((_,i)=>problem(result(i).status));
        if(m.flags&&j<0){m.flags=false;say('所有句子都有对照结果。');return;}
        if(m.flags&&!problem(result(m.at).status))m.at=j;
        review();return;
      }
      if(k==='reset'){const r=m.rows[m.at];r.next=r.text;r.use=false;review();return;}
      if(['prev','next','select','review'].includes(k)){
        if(k==='select')m.at=Number(b.dataset.i);
        if(k==='prev'||k==='next')m.at=neighbor(k==='prev'?-1:1);
        review();return;
      }
      const text=merge();
      if(k==='copy'){
        try{await navigator.clipboard.writeText(text);if(live())say('已复制稿件。');}
        catch{throw Error('无法复制，请下载稿件。');}
      }
      if(k==='report'||k==='download'){
        const report=k==='report',content=report?'本单仅对照提供的原文，不证明内容真实。\n\n'+m.rows.map((r,i)=>{
          const ev=result(i);return (i+1)+' · '+statuses[ev.status]+'\n'+(r.role?r.role+'：':'')+clean(r)+'\n'+
            (ev.start<0?'没找到依据':(ev.exact?'原文摘录':'相似语句')+' · 第 '+m.source.slice(0,ev.start).split('\n').length+' 行\n'+ev.source);
        }).join('\n\n'):text;
        const a=document.createElement('a'),url=URL.createObjectURL(new Blob(['\ufeff',content],{type:'text/plain;charset=utf-8'}));
        a.href=url;a.download=report?'原文核对单.txt':'核对稿.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
      }
      if(k==='carry'){
        if(remaining()&&!await ask('要带去分镜吗？','还有 '+remaining()+' 句待核。带入后可以继续修改，原作品保留。','带入稿件'))return;
        if(!live())return;
        const original={title:m.title||text.trim().split('\n')[0].slice(0,25),format:m.format,text};
        return ctx.carry(original);
      }
    }
    const error=e=>{if(live())say(e.name==='TypeError'?'请检查文件是否为 UTF-8 编码，或直接粘贴文字。':e.message,true);else if(valid())ctx.fail(e.message);};
    d.addEventListener('click',e=>{
      e.stopPropagation();const b=e.target.closest('[data-sc]');if(b)act(b.dataset.sc,b).catch(error);
    });
    d.addEventListener('change',async e=>{
      e.stopPropagation();if(!live()||busy)return;
      const f=e.target;
      if(f.id==='scFile'){const data=f.files[0];f.value='';file(data).catch(error);}
      if(f.id==='scFormat'){m.format=f.value;m.manual=true;}
      if(f.id==='scWorks'&&f.value!==''){
        const r=refs[Number(f.value)];f.value='';
        if(m.text.trim()&&!await ask('换一份稿子？','原文不动，当前稿子会替换。','换稿'))return;
        if(!live())return;
        m.text=r.text;m.title=r.title;m.format=r.format||window.OpeningTools.infer(m.text);dirty=true;start();
      }
    });
    d.addEventListener('input',e=>{
      e.stopPropagation();if(!live()||busy)return;
      const f=e.target;say();
      if(f.id==='scSource'){m.source=f.value;dirty=true;count();}
      if(f.id==='scDraft'){
        m.text=f.value;dirty=true;count();
        if(!m.manual&&m.text.length<=6000){m.format=window.OpeningTools.infer(m.text);q('#scFormat').value=m.format;}
      }
      if(f.id==='scLine'){
        const r=m.rows[m.at];r.next=f.value;r.use=r.next.trim()!==r.text;dirty=true;
        list();details();
      }
    });
    for(const type of ['dragover','drop'])d.addEventListener(type,e=>{
      if(!e.dataTransfer?.types.includes('Files'))return;
      e.stopPropagation();e.preventDefault();
      if(type==='drop')file(e.dataTransfer.files[0]).catch(error);
    });
    d.addEventListener('keydown',e=>{
      e.stopPropagation();if(e.isComposing)return;
      if(e.key==='Enter'&&e.target.id==='scFind'){e.preventDefault();act('search').catch(error);}
      if(e.key==='Escape'){e.preventDefault();if(!e.repeat)act('close').catch(error);}
    });
    d.addEventListener('cancel',e=>{e.preventDefault();act('close').catch(error);});
    d.showModal();start();
  }
  return {open,compare,indexSource,readFile};
})();

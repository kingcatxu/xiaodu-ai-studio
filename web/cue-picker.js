// Local suggestions always refer to complete, unmodified caption rows.
window.CuePicker=(()=>{
  'use strict';
  const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/\s+/gu,'');
  const clean=s=>s.replace(/\s+/gu,' ').trim();
  const clock=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
  function recommend(cues,seconds,focus=''){
    const terms=[...new Set(focus.trim().split(/[\s、，,]+/u).map(normalize).filter(Boolean))];
    if(![15,30,60].includes(seconds)||!cues.length)return [];
    const lines=cues.map(r=>{
      const text=normalize(r.text);
      return {
        hit:terms.some(w=>text.includes(w)),
        question:/[?？]|为什么|凭什么|怎么|谁|吗$|呢$|哪[里家个]/u.test(text),
        result:/原来|结果|这才|所以|后来|终于|决定|承认|记住|立案|移送|退回|发现|没想到|办法|说明|要先|只要/u.test(text),
        specific:/[0-9]|[一二三四五六七八九十百千万亿]+[张秒步种年家公里元个]/u.test(text),
        open:/[，、：:…]|[把跟和与为从在的也却]$/u.test(text.slice(-1)),
        intro:/^(欢迎|大家好|哈喽|请点赞|关注我)/u.test(text)
      };
    });
    const out=[];
    for(let a=0;a<cues.length;a++){
      let hit=0,details=0,results=0,speech=0,finish=0;
      const first=lines[a];
      for(let b=a;b<cues.length;b++){
        const c=cues[b],last=lines[b];
        if(b>a&&c.start-finish>2)break;
        speech+=Math.max(0,c.end-Math.max(finish,c.start));
        finish=Math.max(finish,c.end);
        const len=finish-cues[a].start;
        if(len>seconds+.001)break;
        hit+=Number(last.hit);details+=Number(last.specific);results+=Number(last.result);
        if(terms.length&&!hit||len<.2)continue;
        const score=7*len/seconds+speech/len+Number(first.question)*1.5+Math.min(1,results)+
          Math.min(2,details)*.45+Math.min(2,hit)*1.1-Number(first.intro)-Number(last.question)*.7-
          Number(last.open)*1.9-Number(last.hit&&a!==b&&b<cues.length-1)*1.75+Number(b===cues.length-1)*.65+Number(/[。！!]$/u.test(c.text))*.55;
        out.push({a,b,score,label:hit?'关键词命中':first.question?'问句开场':results?'有结果':details?'有细节':'连续片段'});
      }
    }
    const result=[];
    for(const item of out.sort((a,b)=>b.score-a.score||a.a-b.a)){
      if(result.some(m=>Math.min(m.b,item.b)-Math.max(m.a,item.a)+1>.55*Math.min(m.b-m.a+1,item.b-item.a+1)))continue;
      result.push({...item,indexes:Array.from({length:item.b-item.a+1},(_,i)=>item.a+i)});
      if(result.length===3)break;
    }
    return result;
  }
  function payload(cues,seconds,focus){
    const rows=cues.map(c=>({text:clean(c.text),start:Math.round(c.start*1000),end:Math.round(c.end*1000)}));
    if(rows.length>200||rows.reduce((n,c)=>n+c.text.length,0)>6000)throw Error('AI 每次最多看 200 句、6000 字。本机推荐不受影响。');
    return {rows,seconds,focus:clean(focus)};
  }
  function ranges(cues,ids){
    const spans=[];
    let prev=-2;
    for(const i of ids){
      if(!Number.isInteger(i)||!cues[i]||i<=prev)throw Error('片段不在原字幕范围内。');
      const c=cues[i];
      if(i>prev+1)spans.push({start:c.start,end:c.end,text:clean(c.text)});
      else{
        const last=spans.at(-1);
        last.end=Math.max(c.end,last.end);
        last.text+='  '+clean(c.text);
      }
      prev=i;
    }
    return spans;
  }
  function open({cues,apply,valid,icon,aiPick}){
    if(!valid()||document.getElementById('cuePicker'))return;
    const d=document.createElement('dialog'),original=document.activeElement;
    d.id='cuePicker';d.setAttribute('aria-labelledby','cpTitle');
    const q=s=>d.querySelector(s);
    const make=(tag,txt,cls)=>{const el=document.createElement(tag);el.textContent=txt;if(cls)el.className=cls;return el;};
    const action=(name,txt)=>'<button type="button" data-cp="'+name+'">'+txt+'</button>';
    const ctl=name=>q('[data-cp="'+name+'"]');
    d.innerHTML='<header><h2 id="cpTitle">'+icon('spark')+'帮我挑句</h2>'+action('close','关闭')+'</header>'+
      '<div class="cp-query"><label>想剪哪一段？<input id="cpFocus" type="search" maxlength="42" placeholder="输入关键词，如回单、工程款"></label>'+
      '<label>大约多长<select id="cpTime"><option value="15">15 秒</option><option value="30" selected>30 秒</option><option value="60">60 秒</option></select></label></div>'+
      '<div class="cp-info"><strong id="cpOrigin"></strong>'+action('ai',icon('spark')+'让 AI 挑')+action('local','回到本机推荐')+'</div>'+
      '<div id="cpConsent" hidden><p>将全部 '+cues.length+' 句字幕、起止时间、关键词和目标时长发给当前空间的文案模型，按量计费。视频留在本机。</p>'+
      action('back','暂不用')+action('confirm','确认调用一次')+'</div>'+
      '<p id="cpNote" role="status"></p><div id="cpList" role="group" aria-label="选择一份剪辑建议"></div>'+
      '<footer><small>选好再带回去试听，可继续改。实际时长会受留白影响。</small>'+action('apply','用这段')+'</footer>';
    const input=q('#cpFocus'),time=q('#cpTime'),list=q('#cpList');
    let selected=0,items=[],pending,closed=false;
    const alive=()=>!closed&&d.open&&valid();
    const notice=(text,bad=false)=>{q('#cpNote').textContent=text;q('#cpNote').classList.toggle('cp-error',bad);};
    function close(){
      if(closed)return;
      closed=true;pending?.abort();observer.disconnect();
      if(d.open)d.close();d.remove();
      if(original?.isConnected)original.focus({preventScroll:true});
    }
    function choose(n){
      selected=n;
      for(const [i,b] of [...list.children].entries())b.setAttribute('aria-pressed',String(i===n));
      ctl('apply').textContent=items.length?'带回 '+items[n].indexes.length+' 句':'带回已选';
      ctl('apply').disabled=!items.length||!!pending;
    }
    function display(next,ai=false){
      const nodes=[];
      for(const [j,item] of next.entries()){
        const spans=ranges(cues,item.indexes);
        const total=spans.reduce((n,r)=>n+r.end-r.start,0);
        const b=make('button',''),title=make('strong',String(j+1).padStart(2,'0')+'　'+item.label);
        b.dataset.cp='select';b.dataset.index=j;b.type='button';
        title.append(make('span',total.toFixed(1)+' 秒 · '+item.indexes.length+' 句'));
        b.append(title);
        for(const part of spans){
          const line=make('span','','cp-line');
          line.append(make('time',clock(part.start)+' – '+clock(part.end)),make('span',part.text));
          b.append(line);
        }
        nodes.push(b);
      }
      items=next;list.replaceChildren(...nodes);list.scrollTop=0;choose(0);
      ctl('local').hidden=!ai;ctl('ai').hidden=ai||!aiPick;
      q('#cpOrigin').textContent=ai?'AI 选出的原话':'本机推荐';
      notice(ai?'已按原顺序列出。请核对上下文和转折。':items.length?'按原顺序选连续台词，点「带回」才会替换勾选。':'没找到合适的连续台词，换个关键词或放宽时长。');
    }
    function local(){
      q('#cpConsent').hidden=true;
      display(recommend(cues,+time.value,input.value));
    }
    async function ask(){
      let data;
      try{data=payload(cues,+time.value,input.value);}
      catch(e){notice(e.message,true);return;}
      q('#cpConsent').hidden=true;
      const controller=pending=new AbortController();
      for(const el of [input,time,list,ctl('ai'),ctl('apply')])el.inert=true;
      notice('AI 正在读字幕，返回后由你选择是否采用。');
      try{
        const result=await aiPick(data,controller.signal);
        if(!alive()||controller.signal.aborted)return;
        if(!Array.isArray(result?.indexes)||!result.indexes.length)throw Error('没有收到可用的片段。');
        display([{label:'AI 挑句',indexes:result.indexes}],true);
      }catch(e){if(alive())notice(e.message||'这次没有收到结果，原选择仍在。',true);}
      finally{
        pending=null;
        if(alive()){
          for(const el of [input,time,list,ctl('ai'),ctl('apply')])el.inert=false;
          choose(selected);
        }
      }
    }
    const observer=new MutationObserver(()=>{if(!valid())close();});
    d.addEventListener('click',e=>{
      e.stopPropagation();const b=e.target.closest('[data-cp]');
      if(!b)return;
      const k=b.dataset.cp;
      if(k==='close'||!alive())return close();
      if(pending)return;
      if(k==='ai'){q('#cpConsent').hidden=false;ctl('confirm').focus();return;}
      if(k==='back'){q('#cpConsent').hidden=true;ctl('ai').focus();return;}
      if(k==='confirm'&&!q('#cpConsent').hidden)return ask();
      if(k==='local')return local();
      if(k==='select')return choose(Number(b.dataset.index));
      if(k==='apply'&&items.length){const indexes=items[selected].indexes;close();if(valid())apply(indexes);}
    });
    d.addEventListener('keydown',e=>e.stopPropagation());
    d.addEventListener('cancel',e=>{e.preventDefault();close();});
    d.addEventListener('close',close,{once:true});
    input.oninput=local;time.onchange=local;
    document.body.append(d);d.showModal();
    for(const el of [document.documentElement,document.body])observer.observe(el,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
    local();input.focus({preventScroll:true});
  }
  return {open,recommend,payload,ranges};
})();

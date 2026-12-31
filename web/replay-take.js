// One deliberate, bounded take per confirmation. The original project is never patched.
window.ReplayTake=(()=>{
  'use strict';
  function restore(project,sourceId,actors){
    const replay=project?.script?.replay,scenes=project?.scenes,spans=replay?.spans;
    if(!sourceId||replay?.version!==1||replay.source?.id!==sourceId||project.deleted_at||
      !Array.isArray(spans)||!Array.isArray(scenes)||!spans.length||spans.length!==scenes.length||spans.length>60)
      throw Error('作品的分镜数量或参考链接已变化。请打开已存作品查看。');
    const rows=scenes.map((s,i)=>{
      const f=s.direction?.reference_fx,range=spans[i];
      if(!actors.some(a=>a.id===s.actor_id))throw Error('第 '+(i+1)+' 镜的演员已不在本空间，请先恢复这位演员。');
      if(!s.text||!s.direction?.action||!f||!Array.isArray(range)||!range.every(Number.isFinite)||range.length!==2||
        range[0]<0||range[1]<=range[0]||range[1]>600||i&&range[0]<spans[i-1][1])
        throw Error('第 '+(i+1)+' 镜缺少时间或拍摄安排，请在原作品查看。');
      return {actor_id:s.actor_id,text:s.text,start:range[0],end:range[1],action:s.direction.action,visual:f.visual,sound:f.sound,at:f.at};
    });
    return {rows,source:{...replay.source},title:project.name,caption:replay.caption||'',ref:project.script.source_ids?.[0]||''};
  }
  function corrected(before,edits,max){
    if(!edits.length||edits.length!==before.length)throw Error('句子数量已变化，请重新校对。');
    if(edits.reduce((n,r)=>n+r.text.trim().length,0)>6000)throw Error('台词超出 6000 字，请先分集。');
    return edits.map(({text,start,end},i)=>{
      if(!text.trim()||text.trim().length>120||!Number.isFinite(start)||!Number.isFinite(end)||start<0||
        end<=start||end-start>45||end>600||max&&end>max+1||i&&start<edits[i-1].end)
        throw Error('第 '+(i+1)+' 镜超出范围，每镜最多 120 字、45 秒，请检查时间和台词。');
      return {...before[i],text:text.trim(),start,end};
    });
  }
  function dialogue(parent,{row,index,actor,visual,sound,valid,ready,submit,onEnter,oldTake}){
    if(!valid()||document.getElementById('replayTrial'))return;
    const d=document.createElement('dialog');d.id='replayTrial';d.setAttribute('aria-labelledby','rtTitle');
    const q=s=>d.querySelector(s),duration=Math.max(2,Math.min(45,Math.ceil(row.end-row.start)));
    d.innerHTML='<header><h2 id="rtTitle"></h2><button type="button" data-close>关闭</button></header>'+
      '<section><div class="rt-cast"><img alt=""><div><b></b><p></p></div></div><blockquote></blockquote>'+
      '<div class="rt-note"></div><p class="rt-fx"></p><label>视频秒数上限<input aria-label="视频秒数上限" type="number" min="2" max="45" step="1" required></label>'+
      '<p class="rt-cost"></p><p>按服务商计费。配音另计。对白太长会停在配音阶段，保留原片。成片的画面特效和拟音在合成时加入。</p></section>'+
      '<footer><span role="status"></span><button data-go type="button">确认文案，付费试拍</button><button data-open type="button" hidden>查看试拍作品</button></footer>';
    q('h2').textContent='只试拍第 '+(index+1)+' 镜';
    q('.rt-cast b').textContent=actor.name;
    if(actor.portrait)q('img').src=actor.portrait;else q('img').hidden=true;
    q('.rt-cast p').textContent=actor.voice+' · 720P 竖屏';
    q('blockquote').textContent=row.text;
    q('.rt-note').textContent=row.action;
    q('.rt-fx').textContent='合成效果　'+visual+' · '+sound;
    const cap=q('input'),go=q('[data-go]'),open=q('[data-open]'),status=q('footer span');
    cap.value=duration;
    let busy=false,work=oldTake;
    const live=()=>valid()&&parent.open&&d.open;
    const close=()=>{if(!busy){d.close();d.remove();observer.disconnect();}};
    const observer=new MutationObserver(()=>{if(!valid()||!parent.open){busy=false;close();}});
    function show(){
      const limit=cap.valueAsNumber;
      const invalid=!Number.isInteger(limit)||limit<duration||limit>45;
      cap.min=duration;
      go.disabled=busy||invalid||!ready();go.hidden=!!work;
      cap.disabled=busy||!!work;open.hidden=!work;
      q('.rt-cost').textContent=invalid?'本镜计划 '+duration+' 秒，上限可设 '+duration+'–45 秒。':'只新建 1 镜，最多提交 '+limit+' 秒视频。';
      status.textContent=work?'本次已提交。可在作品中查看进度。':ready()?'不会覆盖原作品。':'请先连接视频与配音模型。';
    }
    cap.oninput=show;
    go.onclick=async()=>{
      if(busy||go.disabled||work||!live())return;
      busy=true;show();q('[data-close]').disabled=true;status.textContent='正在核对这一镜和引用资料…';
      try{
        work=await submit(cap.valueAsNumber,live);
        if(!work)throw Error('没有收到制作回执。请在作品库核对进度。');
      }catch(e){
        if(live()){busy=false;show();status.textContent=e.message;}
      }finally{
        busy=false;if(live()){q('[data-close]').disabled=false;if(work)show();}
      }
    };
    open.onclick=async()=>{if(!live()||!work)return;try{await onEnter(work);}catch(e){status.textContent=e.message;}};
    q('[data-close]').onclick=close;
    d.oncancel=e=>{e.preventDefault();close();};
    document.body.append(d);d.showModal();show();
    for(const node of [document.body,document.documentElement,parent])observer.observe(node,{attributes:true,childList:true,attributeFilter:['open','data-space-id','data-space-changed']});
  }
  return {restore,corrected,dialogue};
})();

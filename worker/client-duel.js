// A performance direction for new client stories, independent of the host's
// appearance, the chosen industry, and the format of the published episode.
export const CloudClientDuel=(()=>{
  const clients=['owner','founderZhe','chefZhou','doctorTang','growerDu','operatorLan','clientXu'];
  const topic='只对新创作的经营剧情采用「霸总 × 小都」。先选观众能立刻站队的一笔生意。老板带着成功经验、面子或私心，自信地拍板一件看似划算却会吃亏的事。点出他正要做什么、谁会付代价、小都能凭哪项财税或工商本领当场叫停。看点是老板越有把握，交锋后转变越大。标题先露出老板的大胆决定或难堪处境。若一个道具谜底揭开后老板照旧做生意，或者补份材料就结束，直接换题。不同题要换老板的误判和小都扳回局面的手法。用户指定的业务、演员、结局优先。';
  const writing='霸总 × 小都，带喜感的经营对手戏。开场从老板的生意和委托讲起，顺势让他越过关键一步，急着签、付、许诺或下令。老板有本事，错在过于相信一次经验。夸张放在排场、自信、抢话和反差上，别夸张金额、法规、惩罚或顾问权限。'+
    '每次老板要把错误决定做实，小都必须主动打断这一步，拿回主动。她先做一个改变现场的动作，再用一句短话把问题反问回去。老板有理由反驳，小都当面验证关键事实，给出现在能办的替代办法。让老板自己收回或改掉刚才的命令，仍由老板签字和承担代价。不要让小都等出事才提醒、只递清单、抢客户手机或擅自操作账户。'+
    '让观众看见谁在带节奏。老板开头抢着替人说完，翻盘后等小都开口。结尾从老板的动作或一句意外的回话收住，不嘲笑人，不让演员自称霸总。别把每集写成同一句“等等”和翻两张表。短版只拍一次完整交锋。';
  const revision='保留老板原先想保住的东西和真实业务约束。把被动解释改成小都主动制止错误动作，演清她怎样反问、查实、提出可行替代，最后是谁改了先前的命令。';
  const skip=/不要(?:写|用|演|有|走)?霸总|(?:不想|不要|别|不用)(?:搞笑|演霸总|夸张(?=[，。！,!.、\s]|$|表演|风格|剧情|演戏))|不用霸总|取消霸总|别(?:写|用|演|搞)霸总|(?:不要|不用|不让|没有|去掉|不加)小都|只(?:写|演|拍)单人|逐字(?:保留|照搬)|保留原文|原文不动|一字不改|(?:只用|只演|只写|只有|指定|安排|改由|换成|让).{0,12}(?:陈姐|其他顾问|别的顾问)(?:.{0,10}(?:同框|当|办|演|顾问|出场|负责|对话|两人)|[。！,.，]|$)/;
  const wants=/霸总|小都.{0,8}(?:拿回主动|掌控局面|夺回主动|扳回|反制)/;
  function applies({project={},message='',original=false,solo=false,format,content,manualIds}={}){
    const settings=project.settings||{};
    if(solo||skip.test(message)||(content||settings.content_type||'business_story')!=='business_story'||
      !['短剧','情景剧','漫剧','小故事'].includes(format||project.format))return false;
    const cast=manualIds??(settings.casting_mode==='manual'?settings.cast_actor_ids:null);
    if(Array.isArray(cast)&&cast.length&&(!cast.includes('xiaodu')||!cast.some(id=>clients.includes(id))))return false;
    return !original||project.script?.client_duel===true||wants.test(message);
  }
  function direction(series){
    if(series?.id==='fork'||series?.dual)return '双结局保留两条路线的区别。小都在两条路上都及时提出制止。第一条让老板执意照旧并承担后果，回到抉择前，第二条让她凭证据改变决定，不能两次都收在同一结果。';
    if(series?.id==='choice')return '开放结局中，小都先叫停冒进的动作，摆出真实代价。老板停手，最终选哪条路仍留给观众。';
    return '开头的豪言或道具在结尾有新用法，让老板的改口具体可见。';
  }
  function guide(series){
    return 'pressure 标在老板要把冒失决定做实的那句，turn 标在小都主动扭转局势的那句，写出她可以验证的依据，payoff 拍出原行动停下或改变。三处分别落到真实的台词行，反应写入 interaction。'+direction(series);
  }
  function review(project,rows,add){
    if(project.script?.client_duel!==true||!rows.length)return;
    const byLine=new Map((project.script.story_design?.beats||[]).map(beat=>[beat.line,beat.role]));
    const cast=rows.map((row,i)=>{
      const scene=project.scenes?.[i],n=row.location.line;
      const id=scene?.actor_id||project.script.scene_directions?.find(d=>d.line===n)?.actor_id||row.speaker_id;
      const role=scene?.direction?.story_beat?.role||byLine.get(n);
      return {...row,id,role,words:row.spoken+' '+(scene?.direction?.action||'')};
    });
    // An advisory, never a charge, mutation or rejection. Explicit beat
    // mapping also works for a performance that relies on a silent gesture.
    const pressure=cast.findIndex(r=>clients.includes(r.id)&&(r.role==='pressure'||/我说了算|我拍板|我决定|给我|就这么定|今天就|直接|签了|划掉|全款|马上|立刻|照办|把.{1,8}(?:签|转|发|付|打)/u.test(r.words)));
    const turn=cast.findIndex((r,i)=>i>pressure&&r.id==='xiaodu'&&(r.role==='turn'||/先别|先不|不签|不能|不接|不办|慢着|暂停|叫停|停一下|等一下|按住|撤下|合上|打断|翻过来|拦住|抽走|遮住|反问|等会|核过|核对|先看/u.test(r.words)));
    // A second bad order after the first reversal needs its own response.
    const finalOrder=cast.findLastIndex(r=>clients.includes(r.id)&&r.role==='pressure');
    const finalTurn=cast.findLastIndex(r=>r.id==='xiaodu'&&r.role==='turn');
    const unanswered=turn>=0&&finalOrder>turn&&finalOrder>finalTurn;
    const payoff=cast.some((r,i)=>i>Math.max(finalOrder,turn)&&(r.role==='payoff'||clients.includes(r.id)&&/先不|不签|不转|不付|撤|改|停|收回|放下|合上|换|就按|退回|重来|重新|推回|收起|划掉|取消|缓一缓|作废/u.test(r.words)));
    const issue=pressure<0?'还没看出老板执意要做哪件事。':turn<0?'小都在哪一刻制止了老板？':unanswered?'老板又下了一道命令，小都这回怎么接招？':!payoff?'反转以后，原来的决定变了吗？':'';
    if(issue)add('CRAFT_CLIENT_DUEL','warning',issue,{...cast[unanswered?finalOrder:Math.max(0,turn,pressure)].location,
      suggestion:'让老板先下一个具体指令，再让小都用经得起追问的凭据叫停。收尾拍到老板把原指令收回或改掉。'});
  }
  return {clients,topic,writing,revision,applies,direction,guide,review};
})();

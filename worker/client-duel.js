// A performance direction for new client stories, independent of the host's
// appearance, the chosen industry, and the format of the published episode.
export const CloudClientDuel=(()=>{
  const clients=['owner','founderZhe','chefZhou','doctorTang','growerDu','operatorLan','clientXu'];
  const topic='新写经营剧情用「霸总 × 小都」。老板能做成这门生意，自有过人处。今天他的哪项长处遇到了例外？按他的办法办，眼前能保住什么，谁会付代价？小都受托后能做哪件外行做不到的事？若去掉她结局照旧，或换份表格就完事，自选题直接换题。用户指定的生意、演员与结局优先。';
  const writing='霸总 × 小都。强势可以藏在一个称呼、一句替别人作的决定里。开场认得出是哪笔委托，未必马上知道客户的真意。'+
    '让老板有充分理由坚持，让小都靠经办本领拿回主动，及时阻止冒进的做法。她可以听岔、受阻、等对方说完才找到办法。她听不到老板心里的话，证据只能解释它能证明的部分。想象两人各自最难出口的一句话，把它变成试探、回避或意外的坦白。'+
    '给老板留签字权和体面，让观众看到他改主意时要放弃什么。夸张反差，不夸张金额、法规、处罚或顾问权限。不要让演员自称霸总、扮傻、抢手机或擅自操作账户。';
  const revision='保留原稿人物、承诺、已知事实和作者指定的处理结果。仅在允许改动的地方，补上老板为何坚持、小都凭什么知道、老板何以改变做法。保留角色的弦外之音和未说完的句子，不追加规定动作。';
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
    return '结尾让人看见改口的分量。可以是一次经办落地、一个人愿意开口了，或关系有了微妙变化。别追加讲道理的尾声。';
  }
  function guide(series){
    return '按已写出的戏标注，pressure 对应委托背后的压力，turn 标出小都如何凭经办改变可选的路，payoff 记录实际后果。交锋可落在任一人的台词、对手动作或停顿上，反应写入 interaction，别为标签重排对白。'+direction(series);
  }
  function review(project,rows,add){
    if(project.script?.client_duel!==true||!rows.length||project.script.original_dialogue_restored)return;
    const beats=project.script.story_design?.beats;
    const byLine=new Map((Array.isArray(beats)?beats:[]).filter(Boolean).map(beat=>[beat.line,beat.role]));
    const cast=rows.map((row,i)=>{
      const scene=project.scenes?.[i],n=row.location.line;
      const id=scene?.actor_id||project.script.scene_directions?.find(d=>d.line===n)?.actor_id||row.speaker_id;
      const role=byLine.get(n)??scene?.direction?.story_beat?.role;
      return {...row,id,role};
    });
    // A silent response can be the turn during the other person's line.
    // Review explicit story beats, never reward an actor for a stock phrase.
    const pressure=cast.findLastIndex(r=>r.role==='pressure');
    const turn=cast.findLastIndex(r=>r.role==='turn');
    const payoff=cast.findLastIndex(r=>r.role==='payoff');
    if(Math.max(pressure,turn,payoff)<0)return;
    const issue=!cast.some(r=>clients.includes(r.id))?'这笔委托是哪位老板作的决定？':
      !cast.some(r=>r.id==='xiaodu')||turn<0&&payoff<0?'小都的经办让局面有了什么变化？':
      pressure>Math.max(turn,payoff)?'老板又下了一道命令，小都这回怎么接招？':
      payoff<0&&project.settings?.ending_strategy!=='none'?'这笔委托给老板留下了什么选择？':'';
    if(issue)add('CRAFT_CLIENT_DUEL','warning',issue,{...cast[Math.max(pressure,turn,payoff)].location,
      suggestion:'回看老板想保住的东西。拿掉小都的专业经办，事情还会这样发展吗？检查老板的反应、说出口的承诺和真正付出的代价。'});
  }
  return {clients,topic,writing,revision,applies,direction,guide,review};
})();

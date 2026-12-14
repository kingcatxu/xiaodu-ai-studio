// Original studio techniques. Source locations refer to research/sources.json.
// Never place upstream text, repo metadata or a prior customer's example into a model request.
export const CloudWriterKnowledge=(()=>{
  const sources={
    I:['IBSEN','OpenDFM/ibsen'],Z:['Zenstory','zenstory-ai/drama-skills'],
    E:['艾玛编剧','adoria111/emma-screenwriting-skills'],S:['Screenwriting Skills','jtydhr88/screenwriting-skills'],
    F:['Scriptforge','eastmoonzi/Scriptforge']
  };
  const z=name=>'skills/short-drama-'+name+'/SKILL.md';
  const e=name=>'skills/'+name+'/SKILL.md';
  const s=name=>'plugins/screenwriting/skills/sw-'+name+'/SKILL.md';
  const ref=(stage,topic)=>'skills/short-drama-'+stage+'/references/'+topic+'.md';
  const stages={topics:'选题',writer_draft:'主笔',writer_first:'试戏',writer_second:'试戏',writer_retake_first:'复演',writer_retake_second:'复演',writer_edit:'审稿',writer_stage:'分镜'};
  // The second reader is never given the first actor's goal, the order or the ending.
  const cards=[
    ['Z01','选题',ref('develop','story-and-character-craft'),9,'先找老板会付钱的委托','每个题写清谁经营什么、今天为什么来、子都能替他办完什么。拿掉代理服务仍成立的家庭纠纷淘汰。'],
    ['S01','选题',s('character-conflict'),68,'让双方都输得起也输不起','老板的办法有眼前好处，小都有证据拦下他。行业一换，误判和凭据也要变。'],
    ['E01','选题',e('em-expectation'),21,'观众想等到什么','先问老板最盼保住什么，再找一个能在现场看见的结果。标题直接交代处境，别拿孤零零的物件名或编号猜谜。'],
    ['Z02','主笔',ref('develop','episode-architecture'),24,'让老板带着旧办法上门','开场两句让没看过上集的人听懂生意、委托和眼前损失。老板的错招曾经让他赢过，让他有底气催小都照办。'],
    ['S02','主笔',s('scene-craft'),27,'把主动权交到小都手里','老板先压着小都办。小都拿客户能听懂、能复核的细节让他自己发现照办会毁掉什么。他还要挣扎一次，再亲手换掉眼前那步。'],
    ['E02','主笔',e('em-expectation'),26,'用行动兑现委托','结尾先让小都完成一件此刻能办的实事，再让老板作出有代价的决定。未回来的款、未批的申请，不能写成已经成功。'],
    ['Z03','主笔',z('write'),22,'保住原稿的声音','保住来稿的关键对话、动作和揭示顺序。只补观众听不明白的地方，尊重锁定行。',/原稿|原版|打磨|改编|精修/],
    ['F01','主笔','director_system.py',502,'续上已经发生的承诺','续集从本分支上次决定带来的新后果开场。重提旧事时让新观众也听得懂。',/续集|上集|系列|下一集/],
    ['S03','主笔',s('dialogue'),19,'让沉默也能还价','老板嘴上要快，手上却迟疑。让小都从眼前动作察觉他另有顾忌，别让老板直接朗读自己的心理分析。',/人情|师傅|面子|客户|关系|老友|怕/],
    ['E03','主笔',e('em-logic-chain'),19,'让差额有出处','只追同一笔生意。先说清是谁记的、何时算、算了哪些单，再让对方自己找到漏掉的那一项。差额不能直接当成税额或损失。',/款|对账|结算|收支|到账|差额|核销|借款|退款|利润/],
    ['I01','试戏','server/actor.py',229,'只接眼前这句','先用自己听见的那句话决定现在要争、要瞒或要问什么。没听见的事只能试探，别替对手下结论。'],
    ['S04','试戏',s('dialogue'),43,'用自己的习惯说话','把这一句说给眼前人听。可以岔开、讨价、借对方原话反问。表达意图时不要念角色履历。'],
    ['F02','试戏','memory_rag.py',218,'记住自己亲历的事','如果有亲历记忆，只挑与此刻要求有关的一件改变口气。没经历的往事不要现编。',/记忆/],
    ['I02','复演','server/director.py',173,'换办法再争一次','保留自己要争的东西。上一次说法碰了壁，换个实际做法，只回应刚才被卡住的一处。'],
    ['I03','复演','server/director.py',143,'让对手有话可接','接住对方刚刚改过的原话。对方没说明白，可以逼他具体说明，别忽然同意。'],
    ['E04','审稿',e('em-logic-chain'),119,'查清哪句话改变了决定','从结尾倒推，老板此刻多知道了什么，实际哪一行让他知道。只有先后顺序没有理由时，查能否用已有材料补上。'],
    ['E05','审稿',e('em-dialogue'),27,'查验原话和改口','在对白改动前后逐一核实人名、条件和不确定性。不能把可能写成肯定，把老板自述升级成官方结论。'],
    ['S05','审稿',s('dialogue'),74,'让接话改变下一步','逐句试着抽掉一句。若对手的行动完全不变，优先把空泛附和、宣传口号或办事流程换成具体接招，不删掉沉默的作用。'],
    ['E06','审稿',e('drama-humanizer'),138,'拆掉说教腔','先核对被标出的那句话是否只是给观众解释。确有问题才用当事人的口气改，让他用这句话去办事。',/待复核/],
    ['Z04','分镜',z('storyboard'),31,'接住上一个动作','同一场先交代两人方位。每次接镜沿用上一刻的站位、手里拿的东西和视线。说话人变了可以继续双人镜头。'],
    ['S06','分镜',s('dialogue'),75,'把变脸留给听的人','第一次露怯时让观众看见听者的手或眼睛慢半拍，给下一句留出动作时间。不要每句都切脸。'],
    ['F03','分镜','frontend/src/components/Editor/FountainEditor.tsx',29,'把对白和舞台动作分开','对白已经定稿，镜头动作跟随行号。动作由在场者完成，不得靠镜头外新人物补因果。'],
    ['Z05','分镜',ref('storyboard','stage-contract'),20,'让观众看懂关键凭据','证据第一次影响决定时，说明谁拿给谁看、手指停在哪里。关键事实必须听得懂，不依赖模型生成清晰小字。',/单|票|合同|账|表|屏|转账/]
  ].map(([id,stage,path,line,title,guide,trigger])=>({id,stage,path,line,title,guide,trigger,source:sources[id[0]][0],repo:sources[id[0]][1]}));
  function select(kind,payload={}){
    const stage=stages[kind];
    // Actor retrieval may only depend on the actor's own compartment.
    const match=stage==='主笔'?[payload.user_message,payload.topic?.title,payload.production_brief,payload.series_context?.previous?.length?'续集':''].join(' '):
      stage==='试戏'?(payload.memory?.length?'记忆':''):stage==='审稿'?(payload.check_lines?.length?'待复核':''):
      stage==='分镜'?(payload.numbered_lines||[]).map(x=>x.text).join(' '):'';
    return cards.filter(c=>c.stage===stage&&(!c.trigger||c.trigger.test(match))).slice(0,6);
  }
  function summary(ids){
    return [...new Set(ids)].map(id=>cards.find(c=>c.id===id)).filter(Boolean)
      .map(({id,title,source,stage})=>({id,title,source,stage}));
  }
  return {cards,select,summary};
})();

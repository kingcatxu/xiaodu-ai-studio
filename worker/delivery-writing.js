// Keep the direction out of the spoken text. Never splice a brief, a URL,
// or a model-provided style name into the system prompt.
export const CloudDeliveryWriting=(()=>{
  const styles={
    natural:'自然有松紧。像对面坐着一个熟人，顺着说，讲到自己在乎的那个词才放重，话说完就收。',
    lively:'明快有劲。第一句开口就进事，接着往前带。转折换一句短的，重音落在改变意思的词上，结尾干脆。',
    punchy:'激情带劲。开口有冲劲，短句紧跟，讲清来由时放松。最意外的地方反而压低一点，再把决定说实。'
  };
  const guard='跟着人物和事情走。难过、严肃的地方收住，数字和条件说清。别全程喊、堆感叹号或用省略号拖时间。';
  const respect='指定保留的原话、锁定行、事实、数字、否定和前提都要留。别为抢眼编事，也别为提速删掉来龙去脉。表演提示不写进台词，不上屏。';
  const dialogue='让人一边做事一边开口。有对手时，想想听见哪个词才变了主意。抓住那个词接话，上一句刚收就能接，别让两个人同时说。解释可以长，追问要短。';
  const host='先说观众碰过的具体麻烦或眼前的变化。挑一件事讲透，先说人怎么做，再说哪一步让结果变了。有参考材料就从里面找例子。用一句短话点破，最后讲清答案。长短句可以放在同一段，别把整篇压成几句口号。';
  const story='跟着眼前的动作讲，头一句就让人想知道接下来会怎样。事情有变化，句子的长短和语气也跟着变。';
  const practical='按这次要求直接给答案或演示第一步。讲过程顺着动作走，容易弄错的那一步用短句提醒。';
  const stageCue='只安排表演，定稿一个字都不动。哪句话让人改了主意？让听者在听到那个词时手上就有变化，说话人跟着换语气。普通句顺着接，关键处才短顿。让动作跟台词一起发生，不为动作单留空白。';
  function guide(project,options={},stage='script'){
    const settings=project?.settings||{};
    const key=settings.delivery_style;
    const style=typeof key==='string'&&Object.hasOwn(styles,key)?styles[key]:styles.lively;
    // Actor readings and ballots have separate contracts. Don't ask an actor
    // to plan later turns or a judge to write a fresh draft.
    if(/^writer_(retake_)?(first|second)$/.test(stage))
      return style+'只接眼前听到的话。想让对方做什么，那个动词就说得实一点。别猜后文，别在台词里标重音。';
    if(/vote/.test(stage))return '在忠实原意、事实和委托的前提下，选朗读起来有松紧、听得清重点的版本。'+style;
    if(stage==='writer_stage')return style+stageCue+guard;
    if(stage==='writer_edit'||/polish/.test(stage))return style+'连着念一遍。把没必要的铺垫让给具体动作，连着几句一个调时，挑真正改变意思的那一句收短。只动允许改的地方。'+guard+respect;
    if(/repair/.test(stage))return style+'只处理本轮指出的问题，保留原有轻重和说话人的口气。'+respect;
    const format=options?.format||project?.format||'口播';
    const drama=/^(writer_|case_|duo_)/.test(stage)||['短剧','情景剧','漫剧'].includes(format);
    const direction=stage==='practical'?practical:drama?dialogue:format==='口播'?host:story;
    return style+direction+guard+respect;
  }

  // Advisory, one-based notes for the editor. Never rewrite the user's
  // script, change shot boundaries, or expose any text from locked rows.
  function review(lines,locked=[]){
    const notes=[],skip=new Set(locked);
    let run=0;
    for(const [index,row] of lines.entries()){
      const line=index+1;
      const text=skip.has(line)?'':String(row?.text||'').replace(/[“「『‘"][^”」』’"]*[”」』’"]/gu,'').trim();
      const long=text.replace(/[\s\p{P}]/gu,'').length>=25&&!/[。？！!?]/.test(text.slice(0,-1));
      run=long?run+1:0;
      let cue;
      if(/(?:…+|\.{3,}).+(?:…+|\.{3,})/u.test(text))cue='一句里停了好几次。哪一处是真的犹豫？其他地方一口气说过去。';
      else if(/[！!]{2,}/.test(text))cue='试着只重读一个词。把着急劲放在动词上，别靠连打叹号。';
      else if(run===3)cue='连着三句都得一口气说很长。保留行号和说话人，在这一句里找个意思转弯的地方断开，重点单独说。';
      if(cue&&!notes.some(n=>n.cue===cue))notes.push({line,cue});
      if(notes.length===2)break;
    }
    return notes;
  }
  return {guide,review};
})();

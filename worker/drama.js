// Keep the source scene separate from the words sent to each voice. A part is
// a consecutive range of finished shots, never a summary of the source.
export const CloudDrama=(()=>{
  const net=value=>String(value||'').replace(/[\p{P}\s]/gu,'');
  const count=text=>Array.from(net(text)).length;
  // Only an instruction about the whole episode may replace the normal
  // multipart plan. A shot, scene, example or line of dialogue is not one.
  function requestedSeconds(text){
    if(typeof text!=='string')return null;
    const input=text.normalize('NFKC').replace(/[“「][^”」\n]*[”」]/gu,'').replace(/[^\S\n]+/g,'')
      .replace(/([二三四]?)十([一二三四五六七八九]?)(?=秒)/g,(_,t,u)=>String(('一二三四'.indexOf(t||'一')+1)*10+(u?'一二三四五六七八九'.indexOf(u)+1:0)));
    const local=/每一?(?:段|场|节|句)|每个?片段|单段|单镜|首镜|尾镜|片头|片尾|开头|开场|结尾|分镜|镜头|第.{1,3}[段幕场镜]|[前后第]$|字幕|配音|停顿|台词|倒计时|样本|参考片|分(?:钟)?$/u;
    const instruction=/(?:全片|整片|整条|整集|这集|本集|成片|视频|短剧|短片|时长|目标|改成|改为|改到|调整到|调整为|做到|做成|拍成|剪成|缩成|压到|缩到|缩短|压缩|精简|限时|限定|限在|限制|控制|最多|只要|只做|只拍|只写|写|拍|来|做|生成|按|要)(?:为|是|在|到|至|:)?(?:一[集个条段部])?(?:大约|大概|约)?$/u;
    let result=null;
    for(const match of input.matchAll(/(?<![\d.百千万])(\d{2})(?:秒钟?|s(?![a-z]))/gi)){
      const seconds=Number(match[1]);
      const before=input.slice(0,match.index).split(/[，,。；;！!？?\n]/u).at(-1);
      const after=input.slice(match.index+match[0].length).split(/[，,。；;！!？?\n]/u)[0];
      if(local.test(before.split(/全片|整片|整集|本集|总时长|成片/u).at(-1)))continue;
      if(/^(?:的|左右|为|作为|拍|做|切|分)?(?:一段|一镜|一场|每段|每镜|分段|开头|片头|片尾|开场|镜头|台词|配音|字幕|倒计时|后|前|以上|起步|不够|太短|太长|改成|改为|放不下)/u.test(after))continue;
      const prefix=before.replace(/(?:不要|不能|不得|不许|别|不)超过$/u,'最多');
      if(/不要|不能|不再|不必|不用|不想|无需|别|取消|并非|不是|不按|不做|不限定|不限制|不压|不控制|不改|不低于|不少于|至少|原来|之前|原稿是|原片是/u.test(prefix))continue;
      if(!before||instruction.test(prefix)
        ||/^(?:的)?(?:经营|财税|工商|情景)?(?:短剧|短片|视频|剧情版|精简版)/u.test(after)){
        result=seconds>=15&&seconds<=45?seconds:null;
      }
    }
    return result;
  }
  const name=value=>String(value||'').replace(/[（(][^）)]*[）)]/g,'').trim().replace(/^xiaodu$/,'小都');
  const field=/^(?:剧名|标题|片名|剧本|剧情|.*短剧|角色|人物|人物介绍|角色介绍|地点|时间|场景|场次|画面|动作|镜头|分镜|音效|字幕|旁白|导演|说明|道具|台词|对白|开场|开头|转场|结尾|尾声|片尾|备注|建议|创作思路|核心冲突|冲突|反转|主题|主角|配角|剧情主线|故事梗概|内容风格|转化设计|单集结构|第[一二三四五六七八九十\d]+幕)[一二三四五六七八九十\d]*$/u;
  const movement=/^(?:一愣|愣住|愣了|走到|走向|快步|拿起|放下|指着|低头|抬头|点头|推门|转身|伸手|掏出|拍了拍|凑近|看了看|看向|互看|对视|沉默|擦着)/;
  // Outline and branch headings are directions. A season outline must not
  // be adopted as a multi-speaker draft when the user approves one episode.
  const heading=/^(?:第[一二三四五六七八九十百零〇\d]+集|EP\d+|分集大纲|集名|本集冲突|本集|前情|上集|下集|伏笔|线索|代价|选择|后果|看点|转折|结局|人物关系|共同起点|同一时刻|回到起点|回到选择前|回到抉择前|(?:分支|结局|选择|路线|走向)[AB一二12甲乙]|第[一二12](?:种结局|条路))$/iu;
  // A brief can contain several colon-delimited facts. Keep these as
  // boundaries between speeches, without locking the brief as a screenplay.
  const briefHeading=/^(?:素材|案情|案例|参考资料|评论区|(?:案件|案例|案情|事件|故事|创作|素材|剧情|视频)?(?:背景|概述|简介|经过|梗概|摘要|要求)|(?:核查|调查|稽查|检查|查处|处罚|处理|判决|最终)?(?:结果|结论))$/u;
  const clueHeading=/^(?:(?:第?[一二三四五六七八九十\d]+个?)?(?:异常信号|信号|异常|疑点|线索|证据|要点|风险点|问题)[一二三四五六七八九十\d]*|[\p{Script=Han}A-Za-z]{2,16}(?:异常|卡线|脱节|回流|相同|一致|快进快出))$/u;
  const isHeading=label=>heading.test(label)||briefHeading.test(label)||clueHeading.test(label);
  const nonSpeaker=label=>field.test(label)||isHeading(label);
  // A labelled speech can be preceded by its own action paragraph. Match
  // the following speaker, not the preceding one. A wrapped line of actual
  // dialogue must retain its words, even if it mentions someone by name.
  function stageParagraphs(text){
    const blocks=String(text||'').split(/\r?\n[ \t]*\r?\n+/u);
    const cues=[];
    if(blocks.length<2)return {text:String(text||''),cues};
    const physical=/^(?:把|将|没有|一把|一愣|愣|拿|放|盯|猛|抬|抓|握|举|立刻|俯|松|笑|点|摇|慢慢|往|伸|竖|低|赶紧|快|推|压|转|收|摊|翻|皱|指|站|坐|停|靠|攥|拍|看|捏|递|掏|扑|沉默|张|捂|倒吸|深吸|长出)/u;
    for(let i=1;i<blocks.length;i++){
      const speech=blocks[i].trim().replace(/\*\*|__|\x60/g,'');
      const match=speech.match(/^([\p{Script=Han}·]{1,7}|[a-zA-Z][\w-]{0,79})(?:[（(][^）)\n]{1,40}[）)])?[ \t]*[：:][ \t]*(\S[^\r\n]*)$/u);
      if(!match||nonSpeaker(match[1]))continue;
      const action=blocks[i-1].trim().replace(/\*\*|__|\x60/g,'');
      if(!action||action.length>300||/[\r\n]/u.test(action)||/^[^：:]{1,25}[：:]/u.test(action))continue;
      const start=action.startsWith(match[1])?match[1]:/^[他她]/u.test(action)?action[0]:'';
      if(!start||!physical.test(action.slice(start.length)))continue;
      cues.push({speaker:name(match[1]),words:match[2].trim(),action});
      blocks[i-1]='';
    }
    return {text:blocks.join('\n\n'),cues};
  }
  function parse(text){
    const raw=stageParagraphs(text).text.replace(/\*\*|__|\x60/g,'')
      .replace(/\*([^*\n]+)\*/g,'$1')
      .replace(/^[ \t]*(?:[>#*+-]+|\d+[.、])[ \t]*/gm,'')
      .replace(/【([^：:\n】]{1,16})】(?=\s*[：:])/g,'$1')
      .replace(/^([^\r\n：:]{1,32})[：:]/gm,(head,label)=>{
        // Match the full heading before the token parser can mistake the
        // last word of a spaced label (e.g. “开票 IP 相同”) for a character.
        const tag=label.replace(/[\s\p{S}\uFE0F]/gu,'').replace(/^[一二三四五六七八九十\d]+[、.]/u,'');
        return isHeading(tag)?'场景：':head;
      });
    // Chat replies may contain newlines, markdown, or a whole scene on one line.
    const labels=[...raw.matchAll(/(?<![^\s。！？!?…；;】”」])([\p{Script=Han}·]{1,7}|[a-zA-Z][\w-]{0,79})[ \t]*(?:[（(][^）)\r\n]{1,50}[）)][ \t]*)?[：:]/gu)];
    const names=new Set(labels.map(m=>m[1]).filter(label=>!nonSpeaker(label)));
    const lines=[];
    for(const [i,m] of labels.entries()){
      if(!names.has(m[1]))continue;
      let words=raw.slice(m.index+m[0].length,labels[i+1]?.index).trim()
        .replace(/^(?:[（(【][^）)】\n]+[）)】]\s*)+/u,'');
      // A separate stage direction often follows the last spoken sentence.
      for(const cut of words.matchAll(/(?<=[。！？!?…])\s*|\s{2,}|\r?\n/g)){
        const rest=words.slice(cut.index+cut[0].length).trimStart();
        if(/^[（(【＊*]|^(?:镜头|画面)(?:切|定格|推近|转|落在)/.test(rest)||
           /^(?:两人|二人)(?:同时|相视|同框|对视)/.test(rest)||
           [...names].some(who=>rest.startsWith(who)&&movement.test(rest.slice(who.length)))){
          words=words.slice(0,cut.index);break;
        }
      }
      words=words.trim().replace(/\s*[\r\n]+\s*/g,' ');
      if(net(words))lines.push({speaker:name(m[1]),text:words});
    }
    return lines;
  }

  const MAX_LINE=50,MAX_SHOTS=60,MAX_TOTAL=600;
  const reject=message=>{throw Object.assign(new Error(message),{status:502,drama_requires_rewrite:true});};
  function split(lines){
    const output=[];
    for(const line of lines){
      const text=line.text;
      const starts=Array.from(text.matchAll(/[^\p{P}\s]/gu),m=>m.index);
      if(!starts.length)reject('短剧有空台词，请补上对白或改为镜头动作。');
      if(output.length+Math.ceil(starts.length/MAX_LINE)>MAX_SHOTS)reject('完整短剧超过 60 个镜头，请分集制作。原稿已保留。');
      let offset=0,from=0;
      // Minimize the size of the tail while preferring punctuation. Slice the
      // original UTF-16 ranges so concatenating the shots restores every byte.
      while(starts.length-offset>MAX_LINE){
        const left=starts.length-offset,shots=Math.ceil(left/MAX_LINE),target=left/shots;
        let best=Infinity,chosen=0;
        const min=Math.max(Math.ceil(target/2),left-MAX_LINE*(shots-1));
        for(let n=min;n<=Math.min(MAX_LINE,left-min);n++){
          const end=starts[offset+n],gap=text.slice(starts[offset+n-1],end);
          const punctuation=/[。！？!?…；;]/.test(gap)?30:/[，,、\s]/.test(gap)?15:0;
          const decimal=/\d[.]?$/.test(gap)&&/\d/.test(text[end]);
          const cost=Math.abs(target-n)-punctuation+(decimal?40:0);
          if(cost<best){best=cost;chosen=n;}
        }
        offset+=chosen;
        const end=starts[offset];
        output.push({...line,text:text.slice(from,end)});from=end;
      }
      output.push({...line,text:text.slice(from)});
    }
    return output;
  }
  function plan(lines){
    if(!lines.length)reject('请先写出短剧对白。');
    if(lines.length>MAX_SHOTS)reject('完整短剧超过 60 个镜头，请分集制作。原稿已保留。');
    const line_seconds=lines.map(({text},index)=>{
      const n=count(text);
      if(!n||n>MAX_LINE)reject('第 '+(index+1)+' 句需要按原文分镜，每镜保留 1 至 50 个净字。');
      return Math.max(2,Math.ceil(n/3.5+0.5));
    });
    const duration_seconds=line_seconds.reduce((a,b)=>a+b,0);
    if(duration_seconds>MAX_TOTAL)reject('完整短剧预计超过 600 秒，请分集制作。原稿已保留。');
    // Among plans with the fewest parts, prefer balanced lengths. Avoid
    // splitting one person's turn across two parts when alternatives exist.
    const best=[{parts:[],score:0}];
    for(let end=1;end<=lines.length;end++){
      let duration=0;
      for(let start=end-1;start>=Math.max(end-10,0);start--){
        duration+=line_seconds[start];
        if(duration>45)break;
        const prev=best[start],incumbent=best[end];
        const same=start>0&&lines[start-1].speaker===lines[start].speaker;
        const score=prev.score+duration**2+(same?40:0);
        if(!incumbent||prev.parts.length+1<incumbent.parts.length||
           prev.parts.length+1===incumbent.parts.length&&score<incumbent.score)
          best[end]={score,parts:[...prev.parts,{first_line:start+1,last_line:end,duration_seconds:duration}]};
      }
    }
    return {duration_seconds,parts:best.at(-1).parts,line_seconds};
  }

  // Preserve business details when the model spells numbers out for speech.
  function facts(value){
    const text=value.normalize('NFKC').replace(/\s+/g,'').replace(/两/g,'二').replace(/〇/g,'零')
      .replace(/百分之([零一二三四五六七八九十百千\d]+(?:[.点][零一二三四五六七八九\d]+)?)/g,'$1%')
      .replace(/[零一二三四五六七八九十百千]+/g,token=>{
        let sum=0,digit=0;
        for(const char of token){
          const unit={十:10,百:100,千:1000}[char];
          if(unit){sum+=(digit||1)*unit;digit=0;}
          else digit=digit*10+'零一二三四五六七八九'.indexOf(char);
        }
        return String(sum+digit);
      }).replace(/(\d+)(?:块|元)(\d+)(?:角|毛)?/g,'$1.$2元')
      .replace(/(\d+)点(\d+)/g,'$1.$2')
      .replace(/(\d+)成/g,(_,n)=>Number(n)*10+'%');
    const values=new Set();
    for(const m of text.matchAll(/(\d+(?:\.\d+)?)(%|单|斤|份|块|元|折|万|亿|件|公斤|克)/g)){
      if(Number(m[1])!==1||m[2]==='%')values.add(String(Number(m[1]))+(m[2]==='%'?'%':''));
    }
    return values;
  }
  function check(original,lines){
    const source=parse(original),bad=reason=>({ok:false,reason});
    if(source.length){
      const speakers=rows=>new Set(rows.map(r=>name(r.speaker)).filter(Boolean)).size;
      if(speakers(lines)<Math.min(3,speakers(source)))return bad('原稿有角色的对白被删掉，请保留各自发言和回应。');
      const text=rows=>rows.map(r=>r.text).join('\n');
      const before=text(source),after=text(lines);
      if(count(after)<0.8*count(before))return bad('对白比原稿缩短过多，请保留完整冲突、关键细节与收尾，按需要增加分镜。');
      const supplied=facts(after),missing=[...facts(before)].filter(n=>!supplied.has(n));
      if(missing.length)return bad('请核对并保留原稿中的业务数字（'+missing.join('、')+'）及对应细节。');
      const turns=rows=>rows.filter((r,i)=>!i||name(r.speaker)!==name(rows[i-1].speaker)).length;
      if(turns(lines)<turns(source)*2/3)return bad('原稿中的对话轮次减少过多，请保留人物之间的追问与回应。');
      // Catch an unrelated replacement even if it has a similar word count.
      const phrases=new Set(Array.from(net(before).matchAll(/(?=(\p{Script=Han}{2}))/gu),m=>m[1]));
      const result=net(after);
      if(phrases.size>=30&&[...phrases].filter(piece=>result.includes(piece)).length<phrases.size*0.18)
        return bad('改写与原稿内容相差过大，请沿用原来的人物、事件和结局。');
    }
    return {ok:true,reason:''};
  }
  return {parse,stageParagraphs,split,plan,check,requestedSeconds};
})();

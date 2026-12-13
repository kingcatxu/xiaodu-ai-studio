// Ark Chat Completions. The profile is selected by the application, never by
// a model response, a quoted instruction or a client-supplied API parameter.
export const CloudReasoning=(()=>{
  const defaults=Object.freeze({
    topics:'high',script:'high',rewrite:'high',storyboard:'high',
    performance:'high',review:'high',chat:'medium',edit:'low',
  });
  const levels=['disabled','low','medium','high'];
  const valid=(key,level)=>Object.hasOwn(defaults,key)&&levels.includes(level);
  function profiles(saved){
    return Object.fromEntries(Object.entries(defaults).map(([key,fallback])=>[key,valid(key,saved?.[key])?saved[key]:fallback]));
  }
  function metadata(value){
    const {reasoning_profile:key,reasoning_effort:level}=value||{};
    return valid(key,level)?{reasoning_profile:key,reasoning_effort:level}:{};
  }
  // The same creative endpoint accepts many kinds of instructions. Look at
  // this turn only. Explicit local text edits win over surrounding shot names.
  function openingFeedback(text){
    return /开头|开场|一上来|一开始|前情|前因|前面的事|开始.{0,8}突然/.test(text)&&/突兀|突然|没看懂|一头雾水|看不懂|听不懂|莫名其妙|怎么回事|没交代|不明白/.test(text);
  }
  function conversation(request,wholeStory=false){
    const text=String(request.question||'').trim();
    if(wholeStory)return 'rewrite';
    if(/(?:模型|豆包).{0,20}(?:设置|思考|强度|档位|怎么选|有问题)|(?:设置|选择|哪个|什么).{0,12}模型/.test(text))return 'chat';
    if(/^(?:请|麻烦|小都|你|帮我|给我|先|再|，|、|\s)*(?:写|构思|创作|生成|制作|编|来|做).{0,18}(?:短剧|剧本|口播|故事|服务介绍|文案|脚本)/.test(text)&&!/^(?:请|帮我|给我)*(?:写|做).{0,6}(?:选题|分镜|表演|审稿)/.test(text))return 'script';
    if(/(?:文案|对白|剧本|台词).{0,8}(?:口语|接地气|生活化|更自然|精简)|(?:改|写)得.{0,6}口语/.test(text))return 'rewrite';
    if(/字幕.{0,10}(?:一点|大小|位置|颜色|上移|下移|放在|放下|字体|字号)/.test(text))return 'edit';
    if(/错别字|错字|标点|拼写|语病|(?:改|换|删|润色|精简|替换).{0,8}(?:这句|这句话|这段话|一句|标题|字幕|简介|两个字)|(?:这句|这行|这段|一句|标题|字幕|简介).{0,8}(?:改|换|删|润色|精简|替换)/.test(text))return 'edit';
    if(/开头|开场|一上来|一开始|前情|前因/.test(text)){
      if(/(?:打磨|重写|改写|重新写|重做|修改|调整|补全|改下|改一改).{0,8}(?:开场|开头|前因|前情)|(?:开场|开头).{0,8}(?:改自然|改成|改一下|重新写|重写)/.test(text))return 'rewrite';
    }
    if(openingFeedback(text))return 'review';
    if(/审稿|审片|审剧本|审查|复盘|剧情漏洞|穿帮|逻辑.{0,6}(?:问题|通|错|合理|漏洞|矛盾)|(?:检查|评估|审核|评审|分析|看看|判断|挑).{0,20}(?:情节|剧本|剧情|逻辑|连贯|合理|问题|毛病|漏洞)|(?:剧情|情节|故事|剧本).{0,12}(?:说得通|讲得通|合理|连贯|看得懂|哪里有问题|漏洞|成立)/.test(text))return 'review';
    if(/表演|演技|动作设计|情绪|表情|神态|眼神|喜怒哀乐|语气|神情|肢体|停顿|反应戏|怎么演|演得|演出.{0,5}(?:感觉|愤怒|紧张)/.test(text))return 'performance';
    if(/分镜|调度|运镜|机位|景别|构图|同框|站位|转场|走位|特写|近景|远景|全景|切镜|镜头衔接|镜头语言|拍摄方案|怎么拍/.test(text))return 'storyboard';
    if(/(?:第.{1,5}|这)(?:个)?镜头.{0,8}(?:调整|换|改|变|删)|(?:改|调|换|删).{0,8}第.{1,5}镜头/.test(text)||request.target?.type==='scene'||request.quotes?.some(q=>q.editable)&&!request.read_only||/(?:第.{1,5}|这)(?:句|段|行|条台词).{0,12}(?:换|改|删|写)|只改|替换|文字修改/.test(text))return 'edit';
    if(/选题|热门话题|爆款分析|拆解|找热点|热点分析|同行分析|灵感|拍什么/.test(text))return 'topics';
    if(/打磨|润色|重写|改写|重构|改编|扩写|重编|改稿|重新写|再改|精修|优化.{0,8}(?:剧本|剧情|对白|故事|文案)/.test(text))return 'rewrite';
    if(/剧本|写稿|脚本|短剧|编个故事|(?:写|做|拍|来|出|创作|生成|制作|续写).{0,18}(?:文案|故事|一集|一条|一版|一稿|剧情|对白|首集|第.{1,3}集)|^(?:继续写|开始写|开写|写吧|先写一个)/.test(text))return 'script';
    return 'chat';
  }
  function script(kind,project,options){
    if(kind!=='initial')return 'rewrite';
    const text=String(project._drama_request||options.user_message||options.revision_note||'');
    if(/错别字|标点|只改(?:这句|这行|一句|标题|字幕)/.test(text))return 'edit';
    if(/新写|另写|换个故事|再写一集|下一集|新故事/.test(text))return 'script';
    if(project.script?.body&&options.revision_note||/打磨|润色|改写|重写|重构|改编|精修|改稿|优化剧本/.test(text))return 'rewrite';
    return 'script';
  }
  const supported=model=>/^doubao-seed-(?:2-1-(?:pro|lite|turbo)|2-0-(?:pro|lite|mini|code-preview)|character)(?:-\d{6})?$/.test(String(model).toLowerCase());
  const totalMs=540000;
  function apply(body,config,profile){
    if(!supported(config.model))return {};
    const level=Object.hasOwn(defaults,profile)?profiles(config.reasoning_profiles)[profile]:'disabled';
    body.thinking={type:level==='disabled'?'disabled':'enabled'};
    if(level!=='disabled'){
      body.reasoning_effort=level;
      // On Ark, max_tokens limits the answer only. Use a combined cap for
      // thought + JSON instead; the two fields are mutually exclusive.
      const long=body.max_tokens>=12000;
      delete body.max_tokens;
      body.max_completion_tokens=({low:[8192,16384],medium:[10240,20480],high:[16384,32768]})[level][long?1:0];
    }
    return metadata({reasoning_profile:profile,reasoning_effort:level});
  }
  return {defaults,valid,profiles,metadata,conversation,openingFeedback,script,apply,totalMs};
})();

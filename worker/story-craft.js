// Editorial rules are inspectable planning checks, never an audience forecast.
// The workflow and cast/speaker separation were informed by Open AI Canvas;
// this module is an independent implementation for the Worker runtime.
export const CloudStoryCraft = (() => {
  const FORMATS = ['漫剧','短剧','情景剧','口播','小故事'];
  const OPENINGS = ['auto','cold_open','question','brand_intro','none'];
  const ENDINGS = ['auto','payoff','cliffhanger','reflection','soft_cta','none'];
  const STYLES = {
    grounded:{label:'生活质感',direction:'真实工作场所、具体小事与人物利益，口语有分寸，靠行动和细节推进；避免霸总式逆袭、吼叫、说教与无来由的羞辱。'},
    warm:{label:'温情余味',direction:'让人物的难处和体面都被看见，情感通过具体动作表达，结尾留一个可以回味的选择；不煽情绑架。'},
    dry_comedy:{label:'冷幽默',direction:'用人物目标错位、信息差和克制反应制造幽默；不靠夸张鬼脸、辱骂或把配角写成傻子。'},
    suspense:{label:'生活悬疑',direction:'先给可观察的异常和观众的问题，再分步交付信息；反转回收已出现的线索，不靠凭空冒出的证据或梦境。'},
    satire:{label:'轻讽刺',direction:'讽刺流程或观念的荒诞，给每个人可信的动机；表达聪明克制，不污名化职业、地域或弱者。'},
    documentary:{label:'纪实观察',direction:'观察具体生活细节、停顿和真实交流，动作有因果；虚构演绎不得包装成真实采访、客户案例或新闻。'}
  };
  const text = (value,max=1000) => typeof value === 'string' ? value.replace(/\0/g,'').trim().slice(0,max) : '';
  const modern = project => Number(project?.settings?.story_workflow_version || project?.script?.story_workflow_version) >= 2;
  const narrative = (project,options={}) => (options.content_type || project?.settings?.content_type || project?.script?.content_type || 'business_story') === 'business_story' && (options.format || project?.format || '情景剧') !== '口播';
  function policy(project={},options={}) {
    const settings={...project.settings,...options},format=options.format||project.format||'情景剧',type=settings.content_type||project.script?.content_type||'business_story';
    const style=Object.hasOwn(STYLES,settings.narrative_style)?settings.narrative_style:'grounded';
    const requestedOpening=OPENINGS.includes(settings.opening_strategy)?settings.opening_strategy:'auto',requestedEnding=ENDINGS.includes(settings.ending_strategy)?settings.ending_strategy:'auto';
    const opening=requestedOpening==='auto'?(type==='brand_intro'?'brand_intro':format==='口播'||type==='knowledge_explainer'?'question':'cold_open'):requestedOpening;
    const ending=requestedEnding==='auto'?(format==='口播'||type!=='business_story'?'soft_cta':format==='小故事'?'reflection':'payoff'):requestedEnding;
    const formatDirection=type==='knowledge_explainer'?'表现方式只决定画面语言，内容仍以解释一个具体问题为目标；先说明适用条件，再交付有依据的答案，不另编剧情。':type==='brand_intro'?'表现方式服务真实品牌介绍，人物与场景克制自然，不增加虚构客户或戏剧冲突。':{
      '漫剧':'首画面给关系、动作或物件线索；镜头组保留人物反应与空间关系，漫画表达服务故事，不以角色轮流头像充当分镜。',
      '短剧':'从正在发生的冲突切入，建立谁要什么、谁挡住了谁；用关系镜头、动作和必要特写完成因果与转折。',
      '情景剧':'先建立共同空间和人物关系，在一件日常小事中呈现目标冲突、递进与回应；保留接话、听话和动作反应。',
      '口播':'用观众具体问题或可验证的反常识点开场，清楚交付一个价值；允许单人，以有用的结论或轻提醒收束。',
      '小故事':'让具体人物在一次选择里发生变化；开场给事件，收尾回收细节或留下情绪余味，不强塞品牌关注话术。'
    }[format]||'';
    const openingDirection={cold_open:'首句直接进入事件、关系或行动中的疑问，不先问好或报栏目名。',question:'开头提出一个具体问题或给出有依据的反差，随后兑现解释；不做夸大惊吓。',brand_intro:'自然介绍本片需要的品牌身份与服务，可以一句带过；不强制复用固定问好。',none:'不另加片头，第一句就是正文。'}[opening];
    const endingDirection={payoff:'结尾兑现开头承诺，回收此前线索，并让人物行动、关系或认知发生可见变化。',cliffhanger:'先兑现本集的一个信息点，再由已铺垫的因果留下下一问；不故意省去核心答案。',reflection:'通过动作、回看细节或克制的一句话留下余味，不追加说教。',soft_cta:'先交付可用的答案，再用与本片内容相关的一句轻提醒收束；无需每条都喊关注。',none:'在事件完成或观点交付处干净结束，不另加片尾。'}[ending];
    return {version:modern(project)?2:1,format,content_type:type,narrative:narrative(project,options),style,style_label:STYLES[style].label,opening,ending,bookends_seconds:modern(project)?0:7,direction:[formatDirection,openingDirection,endingDirection,STYLES[style].direction].filter(Boolean).join(' ')};
  }
  function visibleIds(scene) {
    const raw=Array.isArray(scene?.visible_actor_ids)?scene.visible_actor_ids:Array.isArray(scene?.direction?.visible_actor_ids)?scene.direction.visible_actor_ids:[scene?.actor_id];
    return [...new Set(raw.filter(id=>typeof id==='string'&&id))];
  }
  function directionPrompt(direction={}) {
    const visible=Array.isArray(direction.visible_actor_ids)?direction.visible_actor_ids:[];
    return [`竖屏 9:16；场景：${text(direction.setting,400)}`,`动作与反应：${text(direction.action,400)}`,`运镜：${text(direction.camera,250)}`,
      visible.length?`同一画面可见角色：${visible.join('、')}；${visible.length>1?'这些角色必须在同一连续构图里同时可见，不能替换成各自的单人轮切或分屏；当前说话人不等于唯一出镜人':'允许必要的单人特写，遵守前后关系镜头的空间方位'}`:'',
      direction.shot_size?`景别：${text(direction.shot_size,80)}`:'',direction.blocking?`站位与视线：${text(direction.blocking,400)}`:'',direction.interaction?`对手戏与反应：${text(direction.interaction,400)}`:'',
      direction.beat?`本镜叙事任务：${text(direction.beat,160)}`:'',direction.setup?`本镜铺垫：${text(direction.setup,400)}`:'',direction.payoff?`本镜兑现：${text(direction.payoff,400)}`:'',direction.continuity?`连续性：${text(direction.continuity,300)}`:'',direction.scene_cut?'这是换场或时间跳转，重新建立空间，不强接上一镜构图':'',direction.effect_hint?`特效意图：${text(direction.effect_hint,250)}`:'',
      '以上为导演说明，不作为台词朗读。'].filter(Boolean).join('；');
  }
  function design(raw={}) {
    const value=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
    return Object.fromEntries(['premise','stake','hook','setup','turn','payoff','ending','viewer_promise'].map(key=>[key,text(value[key],800)]));
  }
  function quality(project={}) {
    const p=policy(project),scenes=project.scenes||[],story=project.script?.story_design||{},checks=[];
    const add=(code,severity,message,extra={})=>checks.push({code,severity,message,...extra});
    if(!modern(project))return {version:1,checks,assessment:'legacy',forecast:false};
    if(!scenes.length)add('CRAFT_NO_SHOTS','warning','还没有可审阅的分镜。',{suggestion:'先完成剧本与分镜，再判断剧情是否成立。'});
    if(p.narrative){
      const multi=scenes.filter(scene=>visibleIds(scene).length>=2);
      if(scenes.length&&!multi.length)add('CRAFT_NO_RELATION_SHOT','error','剧情分镜没有多人同框的关系镜头。',{evidence:'所有镜头的可见角色都少于 2 人。',suggestion:'在开场、冲突或转折处安排双人/群像镜头，写清共同空间、站位和互动。'});
      else if(multi.length)add('CRAFT_RELATION_SHOTS','info',`已安排 ${multi.length} 个多人同镜分镜；实际生成后仍需逐镜核对。`,{evidence:multi.map(scene=>scene.title||scene.id).join('、')});
      for(const scene of multi){const d=scene.direction||{};if(!text(d.blocking||scene.blocking)||!text(d.interaction||scene.interaction))add('CRAFT_BLOCKING_MISSING','warning','多人镜头还缺少站位或角色互动说明。',{scene_id:scene.id,suggestion:'写清谁在前景/后景、谁看谁、谁递物或作出反应，避免只列人物名字。'});}
      if(!text(story.stake))add('CRAFT_STAKES_MISSING','warning','尚未说明人物得失，冲突可能显得空泛。',{suggestion:'用具体的时间、关系、承诺、机会或经营处境说明为什么人物现在必须行动。'});
      if(text(story.turn)&&!text(story.setup))add('CRAFT_TURN_WITHOUT_SETUP','warning','写了转折，但还没有明确前文伏笔。',{suggestion:'让观众在转折前看见可回溯的动作、物件或信息；不要临时添加解决一切的人物或证据。'});
      if(!text(story.turn)&&!text(story.payoff))add('CRAFT_NO_CHANGE','warning','尚未描述转折或结尾兑现。',{suggestion:'说明结尾改变了什么；温情、纪实也可以用行动或理解的变化兑现，不必强做惊天反转。'});
    }
    if(!text(story.hook)&&scenes.length)add('CRAFT_HOOK_UNREVIEWED','warning','尚未记录开场钩子给观众的问题或期待。',{suggestion:'写清第一画面/第一句话让观众想知道什么，结尾如何回应。'});
    const flat=scenes.map(scene=>text(scene.text)).join(' ');
    if(/(?:震惊|不看后悔|百分之百|百分百|稳赚|必爆|保证爆款|三天暴富|年入千万)/.test(flat))add('CRAFT_CLICHE_PROMISE','warning','对白含有夸张承诺或陈旧的吸引注意话术。',{evidence:flat.match(/(?:震惊|不看后悔|百分之百|百分百|稳赚|必爆|保证爆款|三天暴富|年入千万)/)?.[0],suggestion:'改成场景中的具体事实、人物代价或可验证的问题。'});
    add('CRAFT_HUMAN_REVIEW','info','剧情吸引力、表演质感、钩子兑现和传播效果需要人工看片与发布后的数据复盘。',{suggestion:'这份报告只检查已填写的结构与镜头安排，不是爆款概率，也不代表已验收生成画面。'});
    return {version:2,style:p.style,opening:p.opening,ending:p.ending,checks,assessment:checks.some(item=>item.severity==='error')?'needs_revision':checks.some(item=>item.severity==='warning')?'needs_review':'ready_for_review',forecast:false};
  }
  return {FORMATS,OPENINGS,ENDINGS,STYLES,modern,narrative,policy,visibleIds,directionPrompt,design,quality};
})();

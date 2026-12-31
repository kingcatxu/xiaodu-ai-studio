import { CloudClientDuel } from './client-duel.js';
import { CloudSeries } from './series.js';

// Editorial rules are inspectable planning checks, never an audience forecast.
// The workflow and cast/speaker separation were informed by Open AI Canvas;
// this module is an independent implementation for the Worker runtime.
export const CloudStoryCraft = (() => {
  const FORMATS = ['漫剧','短剧','情景剧','口播','小故事'];
  // A discussion is read-only. When the user adopts it, recover the chosen
  // format from the conversation before the writing task freezes its cast.
  function explicitFormat(value){
    const text=String(value||'').replace(/\s+/g,'');
    let selected='';
    for(const match of text.matchAll(/情景短剧|短剧|情景剧|漫剧|口播|双人对话|双人对戏|轻剧情/g)){
      const before=text.slice(0,match.index).split(/[。？！?！、，,；;]|而是/).at(-1);
      const after=text.slice(match.index+match[0].length);
      // A subject ("短剧行业") or a comparison is not a format selection.
      if(/^(?:行业|产业|公司|制作公司|平台|市场|培训|演员|从业者|的?税务|的?收入)/.test(after))continue;
      if(/^(?:还是|和|与|或者)(?:单人)?(?:短剧|情景剧|漫剧|口播)/.test(after)||
        /(?:短剧|情景剧|漫剧|口播)(?:和|与|或者|还是)(?:单人)?$/.test(before))continue;
      const prefix=before.split(/短剧|情景剧|漫剧|口播/).at(-1);
      if(/(?:不要|(?<!特)别|不用|不想|不是|不再|不做|不写|不拍|而非|取消|去掉|避免|拒绝).{0,9}$/.test(prefix))continue;
      if(/^(?:不要了|不合适|不行|就算了)/.test(after))continue;
      selected=FORMATS.includes(match[0])?match[0]:'短剧';
    }
    return selected;
  }
  function requestedFormat({user_message='',conversation_context=[],revision_note=''}={}){
    const current=explicitFormat(user_message);
    if(current)return current;
    const refer=/一集|第.{1,4}集|这集|下集|上集|照着|[按用照].{0,6}(?:刚才|前面|上面|这个|方案|建议)|就这样|继续写|开始写|照做/.test(user_message||revision_note);
    if(refer){
      const history=(conversation_context||[]).slice(-6).reverse();
      for(const turn of history)if(turn.role==='user'){
        const selected=explicitFormat(turn.content);if(selected)return selected;
      }
      // Consider a proposed format only for a follow-up accepting the plan.
      const proposal=history.find(turn=>turn.role==='assistant');
      const proposed=explicitFormat(proposal?.content);
      if(proposed)return proposed;
    }
    return explicitFormat(revision_note);
  }
  const OPENINGS = ['auto','cold_open','question','brand_intro','none'];
  const ENDINGS = ['auto','payoff','cliffhanger','reflection','soft_cta','none'];
  const BRIEF_FIELDS = Object.freeze(['audience_situation','viewer_question','opening_image','turn_or_change','payoff','production_note']);
  const DESIGN_FIELDS = Object.freeze(['premise','stake','hook','setup','turn','payoff','ending','viewer_promise','audience_situation']);
  const BEAT_ROLES = Object.freeze(['hook','setup','pressure','turn','payoff','bridge']);
  const STYLES = {
    grounded:{label:'生活质感',direction:'真实工作场所、具体小事与人物利益，口语有分寸，靠行动和细节推进；避免凭空翻身、吼叫、说教与无来由的羞辱。'},
    warm:{label:'温情余味',direction:'让人物的难处和体面都被看见，情感通过具体动作表达，结尾留一个可以回味的选择；不煽情绑架。'},
    dry_comedy:{label:'冷幽默',direction:'用人物目标错位、信息差和克制反应制造幽默；不靠夸张鬼脸、辱骂或把配角写成傻子。'},
    suspense:{label:'生活悬疑',direction:'先给可观察的异常和观众的问题，再分步交付信息；反转回收已出现的线索，不靠凭空冒出的证据或梦境。'},
    satire:{label:'轻讽刺',direction:'讽刺流程或观念的荒诞，给每个人可信的动机；表达聪明克制，不污名化职业、地域或弱者。'},
    documentary:{label:'纪实观察',direction:'观察具体生活细节、停顿和真实交流，动作有因果；虚构演绎不得包装成真实采访、客户案例或新闻。'}
  };
  const text = (value,max=1000) => typeof value === 'string' ? value.replace(/\0/g,'').trim().slice(0,max) : '';
  const modern = project => Number(project?.settings?.story_workflow_version || project?.script?.story_workflow_version) >= 2;
  const narrative = (project,options={}) => (options.content_type || project?.settings?.content_type || project?.script?.content_type || 'business_story') === 'business_story' && (options.format || project?.format || '情景剧') !== '口播';
  const replay=project=>project?.script?.replay?.version===1&&Array.isArray(project.script.replay.spans)&&
    project.script.replay.spans.length>0&&project.script.replay.spans.length<=60&&
    project.script.replay.spans.every(s=>Array.isArray(s)&&s.length===2&&s.every(Number.isFinite)&&s[0]>=0&&s[1]>s[0]&&s[1]<=600);
  const flexibleDrama = (project,options={}) => modern(project) && narrative(project,options) &&
    (options.creator_mode||project?.settings?.creator_mode)==='simple' && ['短剧','情景剧','漫剧'].includes(options.format||project?.format);
  const dualEnding=series=>series?.id==='fork'||series?.dual===true;
  const forkDirection='同一组角色回到同一时刻，起点、筹码和限制不变，只改一个选择。先演出第一条路的决定和后果，再用同一物件或动作回到决定之前，演出第二条路付出的代价与不同后果。两种结局各有兑现，不把第二条路写成第一条路的后续，也不许诺必然获利。';
  function policy(project={},options={}) {
    const settings={...project.settings,...options},format=options.format||project.format||'情景剧',type=settings.content_type||project.script?.content_type||'business_story';
    const style=Object.hasOwn(STYLES,settings.narrative_style)?settings.narrative_style:'grounded';
    const requestedOpening=OPENINGS.includes(settings.opening_strategy)?settings.opening_strategy:'auto',requestedEnding=ENDINGS.includes(settings.ending_strategy)?settings.ending_strategy:'auto';
    const opening=requestedOpening==='auto'?(type==='brand_intro'?'brand_intro':format==='口播'||type==='knowledge_explainer'?'question':'cold_open'):requestedOpening;
    const ending=requestedEnding==='auto'?(format==='口播'||type!=='business_story'?'soft_cta':format==='小故事'?'reflection':'payoff'):requestedEnding;
    const formatDirection=type==='knowledge_explainer'?'表现方式只决定画面语言，内容仍以解释一个具体问题为目标；给出有依据的答案，在观众需要时说明影响结论的适用条件，不另编剧情。':type==='brand_intro'?'表现方式服务真实品牌介绍，人物与场景克制自然，不增加虚构客户或戏剧冲突。':{
      '漫剧':'首画面让人认出人物在什么地方、遇上什么事。沿用本片演员的参考画风，镜头组保留人物反应与空间关系，通过视线、姿态和动作停顿表现潜台词，避免轮流展示头像。',
      '短剧':'先演当事人刚碰上的一件事。观众知道他为什么着急，才会替他捏把汗。',
      '情景剧':'先建立共同空间和人物关系，在一件日常小事中呈现目标冲突、递进与回应；保留接话、听话和动作反应。',
      '口播':'用观众具体问题或可验证的反常识点开场，清楚交付一个价值；允许单人，以有用的结论或轻提醒收束。',
      '小故事':'让具体人物在一次选择里发生变化；开场给事件，收尾回收细节或留下情绪余味，不强塞品牌关注话术。'
    }[format]||'';
    const openingDirection={cold_open:'从引发这场谈话的那件事开场，先给出缘由，给解决办法留悬念。',question:'问题里带出具体处境，让第一次听的人也知道在问什么。随后回应这个问题。',brand_intro:'自然介绍本片需要的品牌身份与服务，可以一句带过；不强制复用固定问好。',none:'不另加片头，第一句就是正文。'}[opening];
    const endingDirection={payoff:'结尾兑现开头承诺，回收此前线索，并让人物行动、关系或认知发生可见变化。',cliffhanger:'先兑现本集的一个信息点，再由已铺垫的因果留下下一问；不故意省去核心答案。',reflection:'通过动作、回看细节或克制的一句话留下余味，不追加说教。',soft_cta:'先交付可用的答案，再用与本片内容相关的一句轻提醒收束；无需每条都喊关注。',none:'在事件完成或观点交付处干净结束，不另加片尾。'}[ending];
    const plot=narrative(project,options);
    const direction=[formatDirection,openingDirection,endingDirection,STYLES[style].direction];
    if(plot&&dualEnding(settings.series))direction.push(forkDirection);
    return {version:modern(project)?2:1,format,content_type:type,narrative:plot,style,style_label:STYLES[style].label,opening,ending,bookends_seconds:modern(project)?0:7,direction:direction.filter(Boolean).join(' ')};
  }
  function visibleIds(scene) {
    const raw=Array.isArray(scene?.visible_actor_ids)?scene.visible_actor_ids:Array.isArray(scene?.direction?.visible_actor_ids)?scene.direction.visible_actor_ids:[scene?.actor_id];
    return [...new Set(raw.filter(id=>typeof id==='string'&&id))];
  }
  // Dialogue rows are sound cues. Establish the stage once per continuous
  // encounter; a new speaker alone never reverses the axis or cuts the scene.
  function stageDialogue(directions,rawByLine=new Map()){
    const staged=directions.slice();
    for(let start=0;start<directions.length;){
      if(!directions[start]){start++;continue;}
      let end=start+1;
      while(end<directions.length&&directions[end]&&!directions[end].scene_cut)end++;
      const group=directions.slice(start,end);
      const speakers=[...new Set(group.map(d=>d.actor_id))];
      const pair=group.find(d=>d.visible_actor_ids?.length===2&&speakers.every(id=>d.visible_actor_ids.includes(id)));
      const order=pair?.visible_actor_ids||speakers;
      const established=group.find(d=>d.setting&&d.source==='llm'&&rawByLine.get(d.line)?.setting)?.setting;
      const entered=new Set();
      for(let i=start;i<end;i++){
        const current=directions[i],raw=rawByLine.get(current.line);
        entered.add(current.actor_id);
        if(raw===current)continue; // saved or manually staged shot
        const d={...current},ids=visibleIds(d);
        const deliberateSolo=ids.length===1&&/特写|单人|独处|独自|独白|画外|空镜|电话另一端|尚未入场|出画/.test([raw?.camera,raw?.shot_size,raw?.blocking,raw?.action].join(' '));
        const fixed=raw?.blocking||deliberateSolo||ids.some(id=>!speakers.includes(id));
        if(speakers.length===2&&!fixed){
          d.visible_actor_ids=[...order];
          d.blocking=order[0]+'在画面左侧，'+order[1]+'在右侧，相互看得到对方；守住视线轴，换人说话时不交换位置';
          // The compact screenplay includes camera but no shot_size. Do not
          // contradict a deliberate push-in by labeling every shot "medium".
          if(!raw?.shot_size){
            const size=raw?.camera?.match(/(?:双人|两人)?(?:中远景|中近景|全景|中景|近景|远景)/gu)?.at(-1);
            d.shot_size=size?.replace(/^(?:双人|两人)?/u,'双人')||'双人中景';
          }
          if(!raw?.camera)d.camera='同一侧平视双人构图，保留听者的脸和双方的手，停在反应上';
          if(!raw?.interaction)d.interaction='说话时对方先看手上的动作，再抬眼接话；两人不重置姿势';
        }else if(speakers.length>2&&!fixed&&!raw?.visible_actor_ids){
          const onStage=speakers.slice(0,Math.max(2,entered.size));
          const partner=[...group.slice(0,i-start)].reverse().find(other=>other.actor_id!==d.actor_id);
          d.visible_actor_ids=onStage.length<=3?onStage:speakers.filter(id=>id===partner?.actor_id||id===d.actor_id);
          d.shot_size='关系中景';
          d.blocking='同一空间，已入场人物保持左右位置，新人从画面边缘入场，保留听者反应';
        }
        if(established&&(!raw?.setting||speakers.length===2&&!fixed))d.setting=established;
        staged[i]=d;
      }
      start=end;
    }
    return staged;
  }
  // Called with the full timeline even for one retake or concurrent shots.
  // Only physical state crosses a cut. Never include another line of dialogue.
  function physicalCue(value,spoken){
    let cue=text(value,400);
    if(!cue||/人物根据本句|当前说话人|说话者推动|听者保留上一拍|保持上镜结束时/.test(cue))return '';
    // A direction may include the words that triggered a reaction. A later
    // video request needs the gesture, not another actor's quoted dialogue.
    if(spoken===cue)return '';
    if(spoken.length>=4)cue=cue.replaceAll(spoken,'');
    cue=cue.replace(/(?:听到|听见|说到|念到|读到)?[「“‘"]([^」”’"\n]*)[」”’"](?:时|后|这句|几个字)?/gu,'')
      .replace(/(?:听到|听见|说到|念到|读到)[^，。！？；]{1,45}?(?:时|后|才|，)/gu,'')
      .replace(/(?:台词|旁白|对白|说|喊|念|读|问|答)\s*[：:].*$/u,'')
      .replace(/^[，。、\s]+|[，。、\s]+$/gu,'').trim();
    if(/[「“‘"」”’]|[！？]/u.test(cue))return '';
    return cue.slice(-75);
  }
  function shotHandoff(scenes,index){
    const current=scenes[index],previous=scenes[index-1];
    if(!current||!previous||current.brand_role||previous.brand_role||
       (current.scene_cut??current.direction?.scene_cut)||current.direction?.story_beat?.role==='bridge')return '';
    const ids=visibleIds(current),before=visibleIds(previous);
    if(!ids.length||ids.length!==before.length||!before.every(id=>ids.includes(id)))return '';
    const prior=previous.direction||{},spoken=text(previous.text,400);
    const motion=[previous.action??prior.action,previous.interaction??prior.interaction]
      .map(v=>physicalCue(v,spoken)).filter(Boolean).join('；');
    const pickup=current.actor_id&&current.actor_id===previous.actor_id
      ?'还是上一人开口，承接自己的呼吸和手势，不重复拿放物件。'
      :'从听者刚才的反应接起，换人开口不换景。';
    return '同场接戏，沿用上一镜的机位方向、服装、照明和道具归属。'+
      (motion?'上镜已完成的动作（只接末态，不重演、不朗读）：'+motion+'。':'')+pickup+
      '结尾留住这一拍的变化。';
  }
  // Working notes for a scene and the corresponding review card are derived
  // from the same approved board. Neither the collection of source material
  // nor the user's private brief belongs in a paid generation prompt.
  const names=new Map(CloudSeries.characters.map(c=>[c.id,c.name]));
  const idsByName=new Map(CloudSeries.characters.map(c=>[c.name,c.id]));
  const plainNames=cue=>cue.replace(/\b[A-Za-z_][A-Za-z0-9_]*\b/g,id=>names.get(id)||id);
  const resetAt=scene=>Boolean(scene?.scene_cut??scene?.direction?.scene_cut)||scene?.direction?.story_beat?.role==='bridge';
  function closeupJoin(scenes,index){
    const current=scenes[index],previous=scenes[index-1];
    if(!previous||previous.brand_role||resetAt(current))return '';
    const now=visibleIds(current),before=visibleIds(previous);
    const close=s=>/特写|单人近景|推近|过肩/.test([s.shot_size,s.direction.shot_size,s.direction.camera].join(' '));
    if(now.length===1&&before.length===2&&before.includes(now[0])&&close(current))
      return '沿原视线轴收近，保留手势和目光朝向，让观众感到对方仍在画外。';
    if(before.length===1&&now.length===2&&now.includes(before[0])&&close(previous))
      return '从近景回到两人原先的位置，接住刚才的表情，人物无需再次进场。';
    return '';
  }
  function actorSides(scene){
    const ids=visibleIds(scene),blocking=text(scene.blocking??scene.direction?.blocking,400);
    if(ids.length!==2||!blocking||/换位|换边|移到|交换左右|走到|转到|反打|越轴|绕到|走向|入场|出画|重置/.test(blocking))return null;
    // Only flag a reversal when BOTH actors are explicitly assigned sides.
    // An actor's left hand or a prop to the left is not a screen position.
    const sides=new Map();
    for(const part of blocking.split(/[，,。；;、\n]/u)){
      const match=part.trim().match(/^([^左右，。]{1,44}?)(?:站在|坐在|站|坐|居|在|靠)?(?:画面|构图|镜头)?([左右])(?:侧|边|方)?$/u);
      if(!match)continue;
      const id=ids.find(id=>match[1]===id||match[1]===names.get(id)||match[1]==='老板'&&['owner','founderZhe'].includes(id));
      if(id)sides.set(id,match[2]);
    }
    return sides.size===2&&new Set(sides.values()).size===2?sides:null;
  }
  const companyProject=project=>project?.settings?.brand_profile_version==='company-v1';
  function directorPlan(project){
    const company=companyProject(project);
    if(!modern(project)||!narrative(project)||!project.scenes?.length)return null;
    const beats=new Map((Array.isArray(project.script?.story_design?.beats)?project.script.story_design.beats:[])
      .filter(b=>b&&Number.isInteger(b.line)).map(b=>[b.line,b]));
    const scenes=project.scenes.map(scene=>{
      const direction={...scene.direction},beat=beats.get(direction.line);
      // A revision may have moved the reset since the board was generated.
      if(beat||Array.isArray(project.script?.story_design?.beats))direction.story_beat=beat;
      return {...scene,direction};
    });
    const total=scenes.length,shared=scenes.filter(s=>visibleIds(s).length>1).length;
    const saved=project.script?.drama_plan?.parts;
    const valid=Array.isArray(saved)&&saved.length>0&&saved.length<=total&&saved.at(-1)?.last_line===total&&
      saved.every((p,i)=>p&&Number.isInteger(p.last_line)&&p.first_line===(i?saved[i-1].last_line+1:1)&&p.last_line>=p.first_line);
    const ranges=valid?saved:[{first_line:1,last_line:total}];
    const cues=scenes.map(s=>{
      const d=s.direction,spoken=text(s.text,400);
      return [s.action??d.action,d.story_beat?.action,s.interaction??d.interaction,s.continuity??d.continuity]
        .map(field=>physicalCue(field,spoken)).find(Boolean)||'';
    });
    const cueText=company?value=>value.replace(/\b(?:xiaodu|owner|guestSong|guestZhou)\b/g,id=>scenes.find(s=>s.actor_id===id)?.actor_name||'演员'):plainNames;
    const parts=ranges.map(({first_line:first,last_line:last},i)=>{
      const start=scenes[first-1],end=scenes[last-1],cut=resetAt(start);
      const entry=cueText(cues[first-1])||(cut?'交代新时空和人物位置':i?'承接上一段的停顿':'让观众看清人物在什么地方遇上了什么事');
      const exit=cueText(cues[last-1])||(last===total?'核对结尾的动作和选择':'让动作停在下一镜能接住的位置');
      const watch=cut?'确认换场后人物、道具和情绪按本场重新建立。':
        i&&shotHandoff(scenes,first-1)?'回看第 '+(first-1)+'、'+first+' 镜。核对说话人、视线、手上物件和动作末态。':
        visibleIds(start).length>1||visibleIds(end).length>1?'检查开口者与听者能否分清，反应是否晚于触发它的动作。':
        '核对视线方向和对白起落，检查相邻镜头是否接得上。';
      return {number:i+1,first,last,entry,exit,watch};
    });
    const manual=[
      '遮住片名和说明，只听前两句能察觉在谈哪件事吗？配上画面再看，人物有没有替观众背背景？',
      shared?'静音看转折，听者何时有了反应？他此刻已经知道触发这次反应的事情吗？':'静音看转折，关键动作能否解释人物为什么改主意？',
      '戴耳机核对人声、口型、金额与停顿，尤其留意拼接点。',
      company?'看到结尾，能说出谁做了什么、事情有了什么变化吗？':'看到结尾，能否说出子都具体办了什么？拿掉这一步，老板还能作出同一个决定吗？'
    ];
    const summary={shots:total,shared,parts,manual,verified:false};
    const episode=project.settings?.series?.episode;
    function cue(index,segmented){
      const scene=scenes[index];
      if(!scene||scene.brand_role)return '';
      const part=parts.find(p=>index>=p.first-1&&index<p.last);
      const reset=resetAt(scene),first=index===0,end=index===total-1;
      const atStart=segmented||first;
      const phase=atStart&&Number.isSafeInteger(episode)&&episode>0?'第'+episode+'集。':'';
      const position=segmented&&parts.length>1?'本集第'+part.number+'/'+parts.length+'段，段落标记不入画。':'';
      const seam=segmented&&index+1===part.last&&!end&&!resetAt(scenes[index+1])?
        '这里只是制作分段，保留动作末态、余光和呼吸，不收场。':'';
      const pickup=segmented&&!reset?shotHandoff(scenes,index)||closeupJoin(scenes,index):'';
      const cut=reset&&scene.direction.story_beat?.role==='bridge'&&dualEnding(project.settings?.series)?
        '回到选择前，上一条路线的结果和道具变化到这里停止。':'';
      const visible=visibleIds(scene);
      const adviser=visible.find(id=>['xiaodu','accountantChen'].includes(id));
      const duel=project.script?.client_duel===true;
      const customer=visible.find(id=>(duel?CloudClientDuel.clients:['owner','founderZhe','chefZhou','doctorTang','growerDu']).includes(id));
      const meeting=!company&&atStart&&(duel||project.settings?.director_mode)&&adviser&&customer&&visible.length===2?
        adviser+'是受托的外部顾问，'+customer+'是来办事的客户，决定由客户做。'+(duel?'听者只对已听见或看到的事情作反应，别提前演出后文的情绪。':''):'';
      const attention=first?'首镜按原稿交代人物所在的环境和事情的起因，让人看清动作后再看反应。':
        end&&!scene.direction.story_beat&&project.settings?.director_mode==='leads'?(company?'拍下当事人看到结果时的反应，按原稿收尾。':'停在老板看到处理结果后的反应，按原稿收尾。'):'';
      return phase+position+meeting+cut+pickup+attention+seam;
    }
    return {summary,scenes,cue};
  }
  function directionPrompt(direction={}) {
    const visible=Array.isArray(direction.visible_actor_ids)?direction.visible_actor_ids:[];
    return [`竖屏 9:16；场景：${text(direction.setting,400)}`,`动作与反应：${text(direction.action,400)}`,`运镜：${text(direction.camera,250)}`,
      visible.length?`同一画面可见角色：${visible.join('、')}；${visible.length>1?'这些角色必须在同一连续构图里同时可见，不能替换成各自的单人轮切或分屏；当前说话人不等于唯一出镜人':'允许必要的单人特写，遵守前后关系镜头的空间方位'}`:'',
      direction.shot_size?`景别：${text(direction.shot_size,80)}`:'',direction.blocking?`站位与视线：${text(direction.blocking,400)}`:'',direction.interaction?`对手戏与反应：${text(direction.interaction,400)}`:'',
      direction.beat?`本镜叙事任务：${text(direction.beat,160)}`:'',direction.setup?`本镜铺垫：${text(direction.setup,400)}`:'',direction.payoff?`本镜兑现：${text(direction.payoff,400)}`:'',direction.continuity?`连续性：${text(direction.continuity,300)}`:'',direction.scene_cut?'这是换场或时间跳转，重新建立空间，不强接上一镜构图':'',direction.effect_hint?`特效意图：${text(direction.effect_hint,250)}`:'',
      '以上为导演说明，不作为台词朗读。'].filter(Boolean).join('；');
  }
  const object = value => value!==null&&typeof value==='object'&&!Array.isArray(value);
  function invalid(message,status) { throw Object.assign(new Error(message),{status,code:'EDITORIAL_SCHEMA'}); }
  function editorialBrief(raw,{status=502}={}) {
    if(raw===undefined)return {};
    if(!object(raw))invalid('选题创作提案须为文本字段对象。',status);
    const result={};
    for(const field of BRIEF_FIELDS)if(field in raw){
      if(typeof raw[field]!=='string'||raw[field].length>600||raw[field].includes('\0'))invalid(`选题创作提案 ${field} 须为最多 600 字的文本。`,status);
      result[field]=text(raw[field],600);
    }
    return result;
  }
  function design(raw={}, {status=502,lineCount}={}) {
    if(!object(raw))invalid('故事设计须为对象。',status);
    const result={};
    for(const field of DESIGN_FIELDS){
      if(field in raw&&(typeof raw[field]!=='string'||raw[field].length>800||raw[field].includes('\0')))invalid(`故事设计 ${field} 须为最多 800 字的文本。`,status);
      result[field]=text(raw[field],800);
    }
    // A missing beat sheet belongs to an older or unfinished draft. It is not
    // fabricated from dialogue. A supplied malformed sheet is never discarded.
    if('beats' in raw){
      if(!Array.isArray(raw.beats)||raw.beats.length>60)invalid('因果节拍须为最多 60 项的数组。',status);
      const seen=new Set();
      result.beats=raw.beats.map((beat,index)=>{
        if(!object(beat)||!Number.isInteger(beat.line)||beat.line<1||beat.line>60||seen.has(beat.line))invalid(`第 ${index+1} 个因果节拍的对白行号无效或重复。`,status);
        if(Number.isInteger(lineCount)&&beat.line>lineCount)invalid(`因果节拍引用第 ${beat.line} 句，但正文只有 ${lineCount} 句。`,status);
        if(!BEAT_ROLES.includes(beat.role))invalid(`第 ${index+1} 个因果节拍的叙事作用无效。`,status);
        seen.add(beat.line);
        const clean={line:beat.line,role:beat.role};
        for(const field of ['action','change','because']){
          if(field in beat&&(typeof beat[field]!=='string'||beat[field].length>600||beat[field].includes('\0')))invalid(`因果节拍 ${field} 须为最多 600 字的文本。`,status);
          clean[field]=text(beat[field],600);
        }
        return clean;
      }).sort((a,b)=>a.line-b.line);
    }
    return result;
  }
  function writingGuide(project={},options={}) {
    const p=policy(project,options);
    const series=project.settings?.series;
    return {
      ...(p.content_type==='business_story'?{
        client_service:'每集只办一笔委托。让观众从老板催进度或顾问回话听出找子都办什么，单人讲述也说清缘由。顾问核实差异再出手，遇违法要求明确拒绝并给合规做法。只演当下做到的结果，不虚构已挽回金额或办结。',
        trust:'可以让观众比老板早半拍看懂小都发现了什么，再看老板据此改变手上的动作。还缺证据时，交代谁去查、查到什么再决定。删掉自夸、关系背书和包办承诺。若邀请咨询，只问同类老板卡在哪一步，别让人公开单据或账号。'
      }:{}),
      ...(p.narrative&&series?.id?{
        episode:'围绕客户老板和子都受托顾问，沿用 series_context 记载的事实。续集让当事人顺口说出上次做了什么、今天出了什么事，让没看过上一集的人也能听懂。先兑现一条旧伏笔，再从本集后果里引出新委托。不把尚未发生的提案当事实。',
        ...(dualEnding(series)?{branches:'story_design.beats 至少标出共同起点、第一条路的 payoff、回到起点的 bridge、第二条路的 payoff，分属不同对白行。bridge 对应镜头 scene_cut=true，画面复现抉择前道具的位置和状态。两次 payoff 分别写出选择、代价与看得见的后果，分支标签不进台词。'}:{})
      }:{}),
      ...(p.narrative?{opening:options.original_drama_text?'保留原稿指定的开场与对白。只在允许调整处用现有事实补足前因。':'让初次观看的人从现场动作和一句自然的请求听懂在办哪笔生意，片名和简介不能代替对白。熟人不复述彼此都懂的背景。急着阻拦或报数须有缘由，难以启齿的动机可以以后才露出来。'}:{}),
      purpose:p.content_type==='brand_intro'?'用已给品牌事实回答一个具体认识问题；用明确展示、解释范围与自然收束建立认识。':p.content_type==='knowledge_explainer'?'从观众碰到的事问起。用听得懂的例子讲清答案、适用条件和下一步，结论有据可查。':p.narrative?'用人物的行动和后果兑现观众的期待；每句对白至少完成索取、拒绝、试探、选择或回应中的一件事。':'围绕一个具体经营处境讲清发生了什么、人物如何选择和结果如何改变；单人讲述也要有可见细节，不把经营故事自动改成政策课堂。',
      audience:'把“企业经营者”落到一个此刻的处境：他正在等什么、担心失去什么，为什么会认出画面里的小事。',
      causality:p.narrative?'先写可见的触发动作，再写人物的选择与后果；because 指向此前实际出现的动作或信息。转折使用已埋的线索，结尾用动作、关系或理解的变化兑现。':p.content_type==='business_story'?'通过同一经营事件的触发、行动和结果回应开头的问题。单人讲述允许用道具与小动作呈现变化，不为凑结构编政策结论或增加配角。':'先提出需要认识或解释的点，再交代条件、信息或品牌事实，最后给出与开头对应的回答；不要强加冲突、反转或配角。',
      dialogue:p.narrative?'老板用本行的说法，顾问把术语翻成手头这笔生意。遮住姓名试读，靠称呼、用词和各自回避的问题分出是谁。只回应当时听见或看见的事，允许短回答、停顿、答非所问、嘴硬或话到一半改口。别替人物把潜台词解释一遍。':'像给眼前一位经营者解释，用完整短句讲清事实和条件。停顿写在镜头说明里。',
      silence:'停顿、看向道具、递物、收回手或欲言又止写在 action；不要把导演说明塞进朗读台词。留白应改变人物反应或观众理解，不用空镜填时长。',
      style:p.direction,
      beat_contract:'beats 只标有作用的正文行；line 从 1 起且不重复。role 为 hook/setup/pressure/turn/payoff/bridge，action 写可见行动或展示，change 写这一句之后新增的信息/结果，because 写承接的前因（首句或过渡可空）。钩子、铺垫和兑现必须在实际正文及 scene_directions 中发生，不能只写在故事设计里。',
      shot_translation:'逐行把 beat.action 落到同一 line 的 scene_directions.action，把 change 落到人物可见反应、道具状态或信息展示，把 because 对应的前文线索保留在可回看的镜头里。站位、视线、递物和停顿服务这个变化；不要只有角色同框而无人回应，也不要把节拍标签当作实际动作。',
      review:'这是一份创作提案和可定位的结构记录，不是观看效果或爆款概率。未提供的用户、客户经历、事实、政策与数据不得补造。'
    };
  }
  // Prefer the actual dialogue after a shot edit. Inspect each sentence in
  // isolation so a customer's question can't become the consultant's promise.
  function spokenRows(lines,scenes){
    const shots=scenes.some(scene=>text(scene.text))?scenes:lines.map((value,index)=>({
      text:value,id:scenes.length===lines.length?scenes[index]?.id:undefined
    }));
    const rows=shots.map((scene,index)=>{
      const line=Number.isInteger(scene.direction?.line)&&scene.direction.line>0?scene.direction.line:index+1;
      const value=text(scene.text,10000);
      const spoken=value.replace(/^[^：:，。！？]{1,24}(?<!说|反例|举例|广告)[：:]/u,'').trim();
      const client=scene.actor_id==='owner'||/^(?:老板|店主|客户|owner)[：:]/u.test(value);
      const speaker=value.match(/^([^：:]{1,24})[：:]/u)?.[1];
      const speaker_id=scene.actor_id||(client?'owner':idsByName.get(speaker)||speaker);
      return {spoken,client,speaker_id,location:{field:'body',line,...(scene.id?{scene_id:scene.id}:{})}};
    }).filter(row=>row.spoken);
    for(const [i,row] of rows.entries()){
      // Quoted counterexamples, refusals and requests for assurances are
      // legitimate parts of these stories. Err on the side of leaving them in.
      const plain=row.spoken.replace(/\s+/gu,'').replace(/“[^”]*”|「[^」]*」|『[^』]*』|‘[^’]*’|"[^"]*"/gu,'');
      const sentences=plain.replace(/[，,](?:但是|但|然而|不过)/gu,'。').match(/[^。！？!?；;]+[。！？!?；;]?/gu)||[];
      row.claims=sentences.filter((sentence,j)=>{
        if(/[?？]|(?:吗|么|呢|行不行|对不对|是不是)[。！!；;]?$|能不能|能否|可不可以|敢不敢|是不是|怎么能|哪能|谁能/u.test(sentence))return false;
        if(/反例|举例|比如有人|听说|据说|(?:别人|有人|人家|对方|那家.{0,6}|他们)说|广告(?:里|上|说)|声称|号称|所谓|凡是|如果有人|这种话|这种说法|套路|骗局|骗子|虚假|别信|别听|当心|警惕|小心|不可信|信不得/u.test(sentence))return false;
        if(/不能|不会|不可|不得|不要|不许|不敢|不作|不做|不接|不承诺|不保证|不包|不保过|不等于|不代表|不是|不信|不靠谱|没有|并非|拒绝|禁止|避免|没法|无权|别(?:把|在|发|晒|贴|留|说|承诺|保证|公开)/u.test(sentence))return false;
        const reply=sentences[j+1]||rows[i+1]?.spoken||'';
        return !/^(?:这(?:话|事|种说法)?[，,]?|我(?:们)?|子都|小都){0,3}可?(?:不行|不做|不接|不敢|不能|不可能|不承诺|不保证|办不到|做不到|没法|别信|别发|别听|不可信|是骗局)/u.test(reply);
      });
    }
    return rows;
  }
  function publicDocuments(sentence){
    if(!/评论区|留言区|公屏|弹幕|公开(?:发|贴|晒|留|上传)/u.test(sentence)||/示例|样例|空白模板|打码|脱敏|遮住/u.test(sentence))return false;
    const document=/(?:发票|回单|流水|账单|合同|凭证|身份证|营业执照|账号|帐号|卡号|税号|手机号|电话号码)(?!问题|类型|种类|这.{0,3}字|两个字|怎么|异常)/u;
    if(!document.test(sentence))return false;
    // Distinguish “发票自己留好” from “评论区留账号”. The 发 in 发票
    // is never itself a request to post something.
    return /发(?!票|生|现|放)|贴|晒|留(?:下|个|出|一|在|#|言(?:你|您|本人|#))|打出|上传|公开|填上|写下|报出|公布/u.test(sentence.replace(document,'#'));
  }
  function emptySlogan(spoken){
    const value=spoken.replace(/[\p{P}\s]/gu,'');
    return value.length<=40&&/子都|小都|我们/u.test(value)&&/专业|靠谱|厉害|放心|省心|安心|可靠|值得信赖|值得信任/u.test(value)
      && !value.replace(/子都|小都|我们|财税|顾问|认准|就找|选择|找|选|最|真|很|更|太|才|是|就是|又|让您|让你|让人|专业|靠谱|厉害|放心|省心|安心|可靠|值得信赖|值得信任|了|的|啊|啦/gu,'');
  }
  const officialTies=/(?:官方|政府|税务局|市监局)指定(?:的)?(?:代理|机构|服务商|合作方|子都)|(?:税务局|税局|工商局|市监局|局里).{0,6}(?:有熟人|有关系|有人撑腰|内部关系|有内部渠道|打过招呼|有人(?:[，,。！!]|$))/u;
  const testimonials=/(?:服务过的|所有|全部|上万|几万|[一二三四五六七八九十百千万\d]{1,10}家)(?:客户|老板).{0,4}(?:都说好|一致好评|都推荐|都选子都)|(?:客户满意度|好评率)(?:高达|达到|是)?(?:百分之百|百分百|100[%％])|(?:客户|服务)零差评/u;
  const promisedResult=/包(?:办)?(?:上岸|成功|过审|办成)|(?:包过|保过)(?!去|程|期)|(?:保证(?!金)|保你|保您|承诺|一定能|百分之百|百分百|100[%％]|绝对).{0,10}(?:节税|省税|减税|避税|免税|免罚|不被查|合规|过审|通过审批|上岸|办下来|办结|退税)/u;
  function reviewTrust(rows,add){
    const seen=new Set();
    for(const row of rows){
      function warn(code,message,suggestion){
        row.reviewed=true;
        if(seen.has(code))return;
        seen.add(code);
        // Location alone is sufficient. Do not echo sensitive data in the report.
        add(code,'warning',message,{...row.location,evidence:`第 ${row.location.line} 句对白`,suggestion});
      }
      const claims=pattern=>row.claims.some(value=>pattern.test(value));
      if(row.claims.some(publicDocuments))
        warn('CRAFT_TRUST_PRIVACY','这句像是在请观众公开单据或个人信息。','只问老板在哪一步遇到了问题。公开交流时，让对方省略票据、账号和联系方式。');
      else if(claims(officialTies)||claims(testimonials))
        warn('CRAFT_TRUST_ENDORSEMENT','这里用了官方关系或客户口碑作背书，需核实。','没有可核实的依据就删掉。可以演小都怎么发现问题，让老板自己看懂关键差异。');
      else if(claims(promisedResult))
        warn('CRAFT_TRUST_PROMISE','这句把办理结果说得太满。','说清小都现在能替客户办哪一步，还有什么要等材料、回执或实际结果才能确定。');
      else if(row===rows.at(-1)&&!row.client&&row.claims.length&&emptySlogan(row.spoken))
        warn('CRAFT_TRUST_SLOGAN','收尾只剩品牌自夸，人物的事停住了。','试着删掉这句，停在老板改变决定的动作上。若想留下咨询入口，可以问同行哪一步也卡住了。');
    }
  }
  // Flag a narrow set of starts that sound like an answer to a missing line.
  // A short interruption is fine if the next speaker supplies the situation.
  // Use the heard lines alone, never a title, a direction or a later reveal.
  function reviewOpening(rows,add){
    if(!rows.length)return;
    const heard=rows.slice(0,2).map(row=>row.spoken.slice(0,140).replace(/[\s「」“”『』"']/gu,''));
    const first=heard[0].replace(/^(?:小都|老板|陈姐|师傅)[，,！!]?/u,'');
    const interruption=/^[你您]?先?(?:别拦|别催|别急|住手|等等|等一下|来不及了|快点|赶紧|别再?(?:转|签|付|打款)|停一下)/u.test(first);
    const money=/^[你您我他她这那就还差多少先要把才又再转付了共只剩给]{0,6}(?:[￥¥]?\d[\d,.，]{0,12}[万千百块元亿]|[￥¥]?\d{1,3}[,，]?\d{2,}|[一二两三四五六七八九十百千万零点]{1,8}[百千万亿块元])/u.test(first);
    const missingReferent=/^.{0,6}[这那](?:笔钱|笔款|钱|张单|一笔|个数|事|次|回).{0,18}[？?]/u.test(first);
    if(!interruption&&!money&&!missingReferent)return;
    const start=heard.join('。');
    // Concrete subjects and named transactions are counterexamples. Err on
    // the side of allowing an unusual but intelligible hook.
    const business=/工厂|厂里|车间|生产线|机器|设备|机子|店里|门店|网店|客户|顾客|买家|卖家|甲方|乙方|供应商|房东|合伙人|平台|经销商|税局|税务|市监|员工|工人/u;
    const event=/货款|房租|租金|工资|工程款|定金|押金|订单|合同|发票|开票|收据|纳税|申报|营业执照|注销|注册|停工|停产|断货|退货|退单|退款|发错|付重|重复扣|多扣|多收|少收/u;
    if(business.test(start)||event.test(start))return;
    add('CRAFT_OPENING_CONTEXT','warning','开头像是从半句话开始。观众可能还得猜他们在谈哪笔生意。',{
      ...rows[0].location,evidence:heard.length===1?'首句对白':'开头两句对白',
      suggestion:'先让老板用自己的话说一件刚发生的事，让顾问接着问清要帮什么忙。等观众听懂缘由，再引出金额或分歧。'
    });
  }
  // A deadline from a counterparty and an administrative filing can
  // coexist. A claimed dependency needs a source in the story.
  function reviewBusinessOutcome(rows,add){
    const text=rows.map(row=>row.spoken).join('\n');
    const postponement=rows.find(row=>!row.client&&/(?:客户|订单|交货|验厂|验货|发货).{0,7}(?:改期|延期|先停|暂停|往后推|推迟|取消)|(?:改期|延期|推迟|暂停).{0,7}(?:交货|验厂|验货|发货)/u.test(row.spoken));
    const dependency=/(?:合同|协议|条款|客户|对方|验收单|通知|采购方|验厂要求|约定).{0,18}(?:明确|写着|约好|要求|回复|指定|规定|确认|约定|原话|必须|得先|前提|才验|不验|不同意)/u;
    if(postponement&&/(?:登记|执照|变更|交件|注册|报送|申报)/u.test(text)&&!dependency.test(text)){
      add('CRAFT_BUSINESS_DEPENDENCY','warning','这笔生意必须等手续办完吗？',{
        ...postponement.location,suggestion:'让小都问清对方的验收条件。分开交代客户能否照常办事、哪些手续还在核实，别替老板直接取消或改期。'});
    }
    const closing=rows.slice(-5);
    const promises=closing.find(r=>!r.client&&/(?:我去|我会|再提交|再交件|再核实|我来办|我再查|回头查|到时再)/u.test(r.spoken));
    if(rows.length>=6&&promises&&/(?:委托|子都|小都|帮我|代账|顾问)/u.test(text)&&
       !closing.some(r=>/(?:已[经把]|查清|查到|核过|核完|复核了|对上了|确认了|办好|发你了|签好了|改好了|到账了|收到了|回执|回信|重发|新单|更正单|回复了|改回|调好|交上去了|我选|我决定|我不同意|那就按|照常|先不签|先不转|先别付)/u.test(r.spoken)))
      add('CRAFT_HANDOFF','warning','收尾还在说准备做什么。',{...promises.location,
        suggestion:'让老板看到子都已经交付的东西，作出一个具体决定。仍在等待的部分交代谁跟进，别虚构已办结。'});
  }
  function reviewMarket(rows,add){
    const flags=[
      ['OPENING',rows.slice(0,2).find(r=>/^(?:各位老板|老板们|各位朋友|家人们|大家好|朋友们|今天)[，,！!。 ]*(?:大家好[，,！!。 ]*)?(?:今天|欢迎|咱们|我来|给大家|我们|一起|来聊|一起来|给你|教你|讲一讲)/u.test(r.spoken)),
        '前两句还在报题，老板眼前的事可以先出现。','先让老板说出今天碰到的麻烦，再请顾问帮忙。'],
      ['TRACE',rows.find(r=>/参考样本\s*[：:]?\s*\d{17,20}|(?:同行|对标|爆款|市场)样本(?:编号|结构|数据|分析)|douyin\.com\/video\/\d+/iu.test(r.spoken)),
        '对白里出现了选样记录。','删掉参考编号和研究说明，让角色只说眼前这笔生意。'],
      ['RIDICULE',rows.find(r=>!r.client&&/你(?:连.{1,14}都不懂|这点.{0,8}都不懂|怎么当的老板)|这都不懂.{0,5}还(?:当|做|开)/u.test(r.spoken)&&!/别说|不能说|听说|[「“]/u.test(r.spoken)),
        '这句可能让委托人觉得自己在被嘲笑。','交代老板为什么会这样理解。让他自己看出差异，笑点留给误会。']
    ];
    for(const [key,row,message,suggestion] of flags)if(row){
      add('CRAFT_MARKET_'+key,'warning',message,{...row.location,evidence:'第 '+row.location.line+' 句对白',suggestion});
    }
  }
  function quality(project={}) {
    const p=policy(project),scenes=project.scenes||[],story=project.script?.story_design||{},checks=[];
    const add=(code,severity,message,extra={})=>checks.push({code,severity,message,stage:'script',...extra});
    if(!modern(project))return {version:1,checks,assessment:'legacy',forecast:false};
    const lines=String(project.script?.body||'').split(/[\r\n]+/).map(line=>line.trim()).filter(Boolean);
    const rows=spokenRows(lines,scenes);
    const company=companyProject(project);
    const advice=company?{
      CRAFT_TRUST_PRIVACY:'公开交流时，请对方省略单据、账号和联系方式。',
      CRAFT_TRUST_ENDORSEMENT:'没法核实的话就删掉。可以拍下解决问题的过程。',
      CRAFT_TRUST_PROMISE:'哪些事现在能做，哪些还得等结果，分开说清楚。',
      CRAFT_TRUST_SLOGAN:'删掉自夸的话，拍下人物最后的决定。'
    }:{};
    reviewTrust(rows,(code,severity,message,extra)=>add(code,severity,message,advice[code]?{...extra,suggestion:advice[code]}:extra));
    const plan=directorPlan(project);
    if(!scenes.length)add('CRAFT_NO_SHOTS','warning','还没有可审阅的分镜。',{stage:'storyboard',field:'scenes',suggestion:'先完成剧本与分镜，再判断剧情是否成立。'});
    if(p.narrative){
      if(!project.script?.original_dialogue_restored)reviewOpening(rows,add);
      if(!company&&!project.script?.original_dialogue_restored&&!dualEnding(project.settings?.series)&&project.settings?.series?.id!=='choice')reviewBusinessOutcome(rows,add);
      CloudClientDuel.review(project,rows,add);
      reviewMarket(rows,add);
      for(const [i,scene] of (plan?.scenes||[]).entries()){
        if(!i||resetAt(scene)||/换位|走到|换边|绕到|越轴|反打|环绕|移到|转到/.test([scene.direction.action,scene.direction.camera,plan.scenes[i-1].direction.action].join(' ')))continue;
        const sides=actorSides(scene),before=sides&&actorSides(plan.scenes[i-1]);
        if(!before||![...sides].every(([id,side])=>before.has(id)&&before.get(id)!==side))continue;
        add('CRAFT_AXIS_JUMP','warning','相邻双人镜头的左右站位对调了。',{stage:'storyboard',field:'direction.blocking',scene_id:scene.id,line:scene.direction.line||i+1,evidence:'第 '+i+'、'+(i+1)+' 镜',suggestion:'若两人仍在原位，沿用前一镜的左右关系。换位时给出走动、绕拍或换场。'});
        break;
      }
      const multi=scenes.filter(scene=>visibleIds(scene).length>=2);
      // A repeated change of scene partners in one position with no entrance
      // or scene change looks like a different person taking over mid-sentence.
      for(let i=2;i<scenes.length;i++){
        const run=scenes.slice(i-2,i+1),frames=run.map(visibleIds);
        if(frames.some(ids=>ids.length!==2)||run.slice(1).some(s=>s.scene_cut||s.direction?.scene_cut||
          /走进|入场|进门|离开|退场|进来|换班|转身走|出画/.test(s.direction?.action||'')))continue;
        const anchor=frames[0].find(id=>frames.every(ids=>ids.includes(id)));
        if(!anchor)continue;
        const [a,b,c]=frames.map(ids=>ids.find(id=>id!==anchor));
        if(a===b||b===c)continue;
        add('CRAFT_PARTNER_CHANGE','warning','连续三镜更换对戏人物，缺少交接动作。',{stage:'storyboard',field:'visible_actor_ids',scene_id:run[1].id,line:i,suggestion:'让当事人把这场争执演完。确需换人时，先交代谁进门、谁离开或何时换场。'});
        break;
      }
      if(scenes.length&&!multi.length)add('CRAFT_NO_RELATION_SHOT','error','剧情分镜没有多人同框的关系镜头。',{stage:'storyboard',field:'scenes',evidence:'所有镜头的可见角色都少于 2 人。',suggestion:'在开场、冲突或转折处安排双人/群像镜头，写清共同空间、站位和互动。'});
      else if(multi.length)add('CRAFT_RELATION_SHOTS','info',`已安排 ${multi.length} 个多人同镜分镜；实际生成后仍需逐镜核对。`,{stage:'storyboard',evidence:multi.map(scene=>scene.title||scene.id).join('、')});
      for(const scene of multi){const d=scene.direction||{};if(!text(d.blocking||scene.blocking)||!text(d.interaction||scene.interaction))add('CRAFT_BLOCKING_MISSING','warning','多人镜头还缺少站位或角色互动说明。',{stage:'storyboard',field:'direction.blocking',scene_id:scene.id,suggestion:'写清谁在前景/后景、谁看谁、谁递物或作出反应，避免只列人物名字。'});}
      if(!text(story.stake))add('CRAFT_STAKES_MISSING','warning','尚未说明人物得失，冲突可能显得空泛。',{field:'story_design.stake',suggestion:'用具体的时间、关系、承诺、机会或经营处境说明为什么人物现在必须行动。'});
      if(text(story.turn)&&!text(story.setup))add('CRAFT_TURN_WITHOUT_SETUP','warning','写了转折，但还没有明确前文伏笔。',{field:'story_design.setup',suggestion:'让观众在转折前看见可回溯的动作、物件或信息；不要临时添加解决一切的人物或证据。'});
      if(!text(story.turn)&&!text(story.payoff))add('CRAFT_NO_CHANGE','warning','尚未描述转折或结尾兑现。',{field:'story_design.payoff',suggestion:'说明结尾改变了什么；温情、纪实也可以用行动或理解的变化兑现，不必强做惊天反转。'});
    }
    if(!text(story.hook)&&scenes.length)add('CRAFT_HOOK_UNREVIEWED','warning','尚未记录开场钩子给观众的问题或期待。',{field:'story_design.hook',suggestion:'写清第一画面/第一句话让观众想知道什么，结尾如何回应。'});
    const flat=scenes.map(scene=>text(scene.text)).join(' ');
    const cliche=/震惊|不看后悔|百分之百|百分百|稳赚|必爆|保证爆款|三天暴富|年入千万/u;
    const hype=rows.find(row=>!row.reviewed&&row.claims.some(value=>cliche.test(value)));
    if(hype)add('CRAFT_CLICHE_PROMISE','warning','对白含有夸张承诺或陈旧的吸引注意话术。',{...hype.location,evidence:hype.claims.find(value=>cliche.test(value)).match(cliche)[0],suggestion:'改成场景中的具体事实、人物代价或可验证的问题。'});
    const brief=object(project.settings?.editorial_brief)?project.settings.editorial_brief:{};
    const lineCount=lines.length||scenes.length;
    const hasDraft=Boolean(lines.length||scenes.length);
    if(!company&&p.content_type==='business_story'&&hasDraft){
      // Inspect what the audience can hear. Casting and notes alone do not
      // establish that the consultant works for an outside agency.
      const spoken=flat.trim()||lines.map(line=>line.replace(/^[^：:]{1,24}[：:]/u,'')).join(' ');
      const relationship=/子都|委托|代账|代理记账|财税公司|财税代理|工商代办|顾问公司|代理公司|外包给|(?:托|找|请)你们.{0,8}(?:办|查|核|对|报|做)/u;
      const action=/对账|查了|核过|查过|核实|核对|对过|对了|比过|对上|逐笔|明细|回单|结算单|更正|补正|更改|申报|勾稽|变更|递交|受理|拒绝|不能开|不能做|不能报|不接|不能记|不能办|不能签/u;
      if(!relationship.test(spoken))add('CRAFT_COMMISSION_UNCLEAR','warning','对白里还听不出老板把什么事托给了外部财税公司。',{field:'body',suggestion:'让客户用自己的话说清找子都办什么。不要只在导演说明或片尾写身份。'});
      else if(!action.test(spoken))add('CRAFT_SERVICE_UNCLEAR','warning','请复核观众能否听懂子都实际做了什么。',{field:'body',suggestion:'展示顾问核实的一处差异、具体办理动作或拒绝违规后能采取的做法。'});
    }
    const rawBeats=Array.isArray(story.beats)?story.beats:[];
    const beats=rawBeats.filter(beat=>object(beat)&&Number.isInteger(beat.line)&&beat.line>0&&BEAT_ROLES.includes(beat.role)).slice().sort((a,b)=>a.line-b.line);
    const locate=line=>{
      const scene=scenes.find(item=>item.direction?.line===line)||(!scenes.some(item=>Number.isInteger(item.direction?.line))&&scenes.length===lineCount?scenes[line-1]:null);
      return {line,...(scene?.id?{scene_id:scene.id}:{}),evidence:text(scene?.text||lines[line-1],400)};
    };
    if(p.narrative&&hasDraft){
      // Warn on observable staging repetitions only. A reset, an explicitly
      // repeated gesture or two different people handling a prop are valid.
      const recent=new Map();
      for(const [i,scene] of scenes.entries()){
        const d=scene.direction||{},actor=scene.actor_id||d.actor_id,action=text(scene.action??d.action,400);
        if((scene.scene_cut??d.scene_cut)||d.story_beat?.role==='bridge')recent.clear();
        if(!actor||!/拿起|递给|推给|交给|抽出|掏出|放下|盖章|摁下|按下|签字|点确认|点击付款/u.test(action)||/又|再|重复|重新|第二次|另一/u.test(action))continue;
        const key=actor+'|'+action.replace(/[\p{P}\s]/gu,''),before=recent.get(key);
        if(before!==undefined&&i-before<=2){
          add('CRAFT_REPLAYED_ACTION','warning',`镜头 ${before+1} 和 ${i+1} 的人物重复做了同一动作。`,{stage:'storyboard',field:'direction.action',scene_id:scene.id,line:d.line||i+1,evidence:action,suggestion:'核对道具还在谁手上。若只是接着说话，保留上个动作的结果，改拍当事人的反应。'});
          break;
        }
        recent.set(key,i);
      }
      if(p.ending!=='soft_cta'){
        const promo=rows.slice(-2).findLast(row=>!row.reviewed&&row.claims.some(value=>/点赞关注|关注(?:我|小都|子都)|评论区(?:留言|打|扣)|私信(?:我|我们|小都|子都|领取)|扫码咨询/u.test(value)));
        if(promo)add('CRAFT_PROMO_ENDING','warning','结尾的推广话术可能打断人物正在做的决定。',{...promo.location,evidence:`第 ${promo.location.line} 句对白`,suggestion:company?'先让人物把事说完，推广的话可以放在置顶评论。':'让顾问把能办的事办到位，让老板亲自做出选择。咨询邀请可放到发布包的置顶评论。'});
      }
    }
    if(hasDraft&&!text(story.audience_situation)&&!text(brief.audience_situation))add('CRAFT_AUDIENCE_UNCLEAR','warning','还没有写清观众此刻的具体处境。',{stage:'topic',field:'settings.editorial_brief.audience_situation',suggestion:'说明谁正遇到这件小事、担心失去什么，以及他为什么会认出这个场景。'});
    const promise=text(story.viewer_promise)||text(brief.viewer_question);
    if(hasDraft&&promise&&!text(story.payoff)&&!text(story.ending))add('CRAFT_PROMISE_WITHOUT_PAYOFF','warning','已经记录观众期待，但没有记录结尾如何回应。',{field:'story_design.payoff',evidence:promise,suggestion:p.narrative?'把答案落到人物最后的动作、选择或关系变化里。':'用已给事实或适用依据回答开头的问题，不用关注口播代替答案。'});
    if(hasDraft&&!rawBeats.length)add('CRAFT_BEATS_UNREVIEWED','warning','关键句的因果节拍尚未标注，暂不能追踪铺垫与兑现。',{field:'story_design.beats',suggestion:'给关键对白行标记叙事作用、可见动作和新变化；旧稿可以逐步补充，不会自动改写。'});
    for(const beat of beats){
      const location=locate(beat.line);
      if(beat.line>lineCount){add('CRAFT_BEAT_LINE_MISSING','warning',`因果节拍仍引用第 ${beat.line} 句，当前正文只有 ${lineCount} 句。`,{field:'story_design.beats',line:beat.line,suggestion:'对白已调整，请重新关联这个节拍的行号，或移除不再使用的记录。'});continue;}
      if(!text(beat.action))add('CRAFT_BEAT_ACTION_MISSING','warning',`第 ${beat.line} 句只有节拍标签，还没有可见动作或展示。`,{field:'story_design.beats',...location,suggestion:'写出观众能看见的动作、物件、反应或信息展示，避免只写“推进剧情”。'});
      if(beat.role!=='bridge'&&!text(beat.change))add('CRAFT_BEAT_CHANGE_MISSING','warning',`第 ${beat.line} 句之后新增了什么信息或结果，还没有写清。`,{field:'story_design.beats',...location,suggestion:'说清这句话改变了谁的判断、筹码、行动或观众理解；没有变化时考虑合并。'});
      if(p.narrative&&beat.line>1&&['turn','payoff'].includes(beat.role)&&!text(beat.because))add('CRAFT_BEAT_CAUSE_MISSING','warning',`第 ${beat.line} 句的${beat.role==='turn'?'转折':'兑现'}还没有关联前因。`,{field:'story_design.beats',...location,suggestion:'指出前面已经出现的动作、信息或选择；让结尾可以回看，而不是临时增加答案。'});
    }
    const mapped=beats.filter(beat=>beat.line<=lineCount),firstHook=mapped.find(beat=>beat.role==='hook'),firstSetup=mapped.find(beat=>beat.role==='setup'),firstTurn=mapped.find(beat=>beat.role==='turn'),lastPayoff=mapped.filter(beat=>beat.role==='payoff').at(-1);
    if(p.narrative&&hasDraft&&dualEnding(project.settings?.series)){
      // Verify observable structure only. No inference that consequences are real.
      const first=mapped.find(beat=>beat.role==='payoff');
      const reset=mapped.find(beat=>beat.role==='bridge'&&beat.line>first?.line&&beat.line<lastPayoff?.line);
      if(!first||first===lastPayoff||!text(first.change)||!text(lastPayoff.change)||text(first.change)===text(lastPayoff.change)){
        add('CRAFT_FORK_OUTCOMES','warning','双结局还缺两次可区分的结果。',{field:'story_design.beats',suggestion:'在两处兑现镜头分别写明同一人做出的选择、付出的代价和可见后果。'});
      }else if(!reset){
        add('CRAFT_FORK_BRIDGE','warning','两种结果之间还没标出回到同一决定的镜头。',{field:'story_design.beats',suggestion:'让相同道具重现，标记过渡节拍，再演出另一个决定。'});
      }else{
        const marker=locate(reset.line);
        const cut=scenes.find(scene=>scene.id===marker.scene_id)?.direction??project.script?.scene_directions?.find(d=>d.line===reset.line);
        if(cut?.scene_cut!==true)add('CRAFT_FORK_CUT','warning','第二条路需要明确回到选择前的时刻。',{field:'direction.scene_cut',stage:'storyboard',...marker,suggestion:'勾选换场，重置人物、道具和表情。避免把第一个结局带入第二条路。'});
      }
    }
    if(firstHook?.line>1){
      const setup=p.narrative&&firstHook.line<=3;
      add('CRAFT_HOOK_LATE',setup?'info':'warning','看点标在第 '+firstHook.line+' 句。',{field:'story_design.beats',...locate(firstHook.line),suggestion:setup?'前面可以留给事情的起因和人物关系。':'检查开头是否交代了事情的来由。保留必要的前因，精简没有推进作用的部分。'});
    }
    if(p.narrative&&firstTurn?.line>1&&firstSetup&&firstSetup.line>firstTurn.line)add('CRAFT_SETUP_AFTER_TURN','warning','当前节拍把伏笔安排在转折之后。',{field:'story_design.beats',...locate(firstTurn.line),suggestion:'若不是有意倒叙，把可观察线索放在转折前；结果先行也应在后续补全因果。'});
    if(mapped.length&&p.ending!=='none'&&!lastPayoff)add('CRAFT_PAYOFF_BEAT_MISSING','warning','已有节拍表，但尚未标出回应开头的结尾。',{field:'story_design.beats',suggestion:p.narrative?'将最后的选择、动作或情绪落点标为兑现；连载也先交付本集的一点变化。':'将最后的答案、条件归纳或真实品牌信息标为兑现，不必编造反转。'});
    for(let i=0;i<mapped.length;i++)for(let j=i+1;j<mapped.length;j++){
      const a=mapped[i],b=mapped[j],compact=value=>text(value,600).replace(/[\p{P}\s]/gu,'');
      if(compact(a.change).length>=8&&compact(a.change)===compact(b.change)&&compact(a.action).length>=6&&compact(a.action)===compact(b.action))add('CRAFT_REPEATED_BEAT','warning',`第 ${a.line}、${b.line} 句记录了相同动作和结果。`,{field:'story_design.beats',...locate(b.line),suggestion:'检查是否只是在重复解释；需要停顿时标为过渡并写明反应的作用，否则合并或增加新的阻力。'});
    }
    for(const [index,scene]of scenes.entries())if(/^(?:人物根据本句对白自然交流|说话者推动本句行动)/.test(text(scene.direction?.action)))add('CRAFT_GENERIC_ACTION','warning',`镜头 ${index+1} 仍在使用通用动作说明。`,{stage:'storyboard',field:'direction.action',scene_id:scene.id,line:scene.direction?.line||index+1,evidence:text(scene.direction.action,400),suggestion:'改成当前故事里的具体动作与对手反应，让镜头真正承接这一句的因果。'});
    add('CRAFT_HUMAN_REVIEW','info','剧情吸引力、表演质感、钩子兑现和传播效果需要人工看片与发布后的数据复盘。',{suggestion:'这份报告只检查已填写的结构与镜头安排，不是爆款概率，也不代表已验收生成画面。'});
    return {version:3,style:p.style,opening:p.opening,ending:p.ending,checks,...(plan?{direction:plan.summary}:{}),coverage:{beat_count:beats.length,mapped_beat_count:mapped.length,dialogue_lines:lineCount,hook_line:firstHook?.line||null,payoff_line:lastPayoff?.line||null},assessment:checks.some(item=>item.severity==='error')?'needs_revision':checks.some(item=>item.severity==='warning')?'needs_review':'ready_for_review',forecast:false};
  }
  return {FORMATS,OPENINGS,ENDINGS,STYLES,BRIEF_FIELDS,DESIGN_FIELDS,BEAT_ROLES,modern,narrative,replay,flexibleDrama,dualEnding,forkDirection,policy,visibleIds,stageDialogue,shotHandoff,directorPlan,directionPrompt,editorialBrief,design,writingGuide,quality,requestedFormat};
})();

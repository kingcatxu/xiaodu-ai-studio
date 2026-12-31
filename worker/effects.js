// Scene-aware production directions and deterministic export accents.
// Model directions are requests, never an assertion that generated pixels passed review.
import { BRAND_PROFILE } from './brand-profile.js';
import { CloudBranding } from './branding.js';
import { CloudStoryCraft } from './story-craft.js';

export const CloudEffects = (() => {
  const styles = new Set(['auto', 'subtle', 'story', 'off']);
  const clean = (value, max = 1000) => String(value ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  const round = value => Math.round(value * 1000) / 1000;
  const safeDuration = value => Math.min(120, Math.max(.04, Number(value) || 4));
  // Only the explicit shot controls can enable these accents. No source
  // soundtrack, frame, transcript or model-authored command is evaluated.
  const visualCues=new Map([
    ['push_in',['缓推',1.65,.065]],['punch_zoom',['快推',.42,.095]],
    ['light_flash',['柔光',.42]],['glitch',['信号切换',.36]],
    ['spotlight',['聚焦暗角',1.1]],['sweep',['扫光',.68]]
  ]);
  const soundCues=new Map([
    ['whoosh',['掠过',.34,.14]],['chime',['轻铃',.33,.08]],
    ['tick',['咔哒',.1,.12]],['impact',['落点',.29,.14]],
    ['paper',['翻纸',.32,.145]],['shutter',['快门',.21,.12]]
  ]);
  function applyShotCue(cue,visible,duration,add){
    const at=Number.isFinite(cue.at)?Math.max(0,Math.min(1,cue.at)):.25;
    const extra={explicit:true,scope:'reference',at};
    // The selected point is the peak of a visual gesture. Percussive
    // sounds begin there; a whoosh crescendos into that same point.
    const emit=(key,bank,phase,description,options)=>{
      if(!bank.has(key))return;
      const [label,seconds]=bank.get(key);
      const len=Math.min(duration,seconds);
      const offset=Math.min(duration-len,Math.max(0,duration*at-len*phase));
      add(key,label,'export',description,'按本镜标记位置合成',offset,len,{...extra,phase,...options});
    };
    const crowded=visible.length>1&&['push_in','punch_zoom'].includes(cue.visual);
    const visual=crowded?'spotlight':cue.visual;
    emit(visual,visualCues,.5,crowded?'同框人物较多，保留完整画面，用暗角突出中心。':'跟随本镜位置添加画面效果。',{amount:visualCues.get(visual)?.[2]??0});
    emit(cue.sound,soundCues,cue.sound==='whoosh'?.5:0,'单独合成短音效，保留对白原声。',{gain:soundCues.get(cue.sound)?.[2]??0});
  }
  // A storyboard caches the formatted direction for display. It isn't a
  // second set of instructions. Strip only a matching generated copy, including
  // the old editor's prefixed copy, and preserve handwritten additions.
  function visualNote(scene) {
    const value=String(scene.prompt||'').trim(),d=scene.direction;
    if(!value||!d||!value.includes('竖屏 9:16；场景：'))return value;
    const generated=CloudStoryCraft.directionPrompt(d);
    const legacy=[d.setting,d.action,d.camera,generated].filter(Boolean).join('。');
    for(const template of [legacy,generated]){
      if(value.startsWith(template))return value.slice(template.length).trim();
    }
    return value;
  }
  const rules = [
    {kind:'portal',label:'烟雾传送',match:/瞬移|传送门|穿越到|走进门.*(?:来到|出现在)|烟雾转场/,description:'按明确剧情用一次柔和烟雾遮挡完成场景转换，人物从遮挡前的动作连续进入新场景，保留原人物身份；不附加闪烁或提示音。'},
    {kind:'occlusion',label:'遮挡转场',match:/遮挡转场|(?:遮住|挡住|盖住|遮满)(?:整个)?(?:镜头|画面|视野)/,description:'让剧本指定的手、书本或衣物自然遮满镜头，再揭开到下一场景，动作方向连续。'},
    {kind:'dissolve',label:'溶解转场',match:/溶解|叠化|回忆画面|回到过去|梦境/,description:'在场景转换处使用短溶解叠化，保持主体位置衔接，不在一句对白中间突兀换人。'},
    {kind:'day_night',label:'昼夜变化',match:/白天变黑夜|黑夜变白天|天亮了|夜幕降临|日夜切换|昼夜变化/,description:'用手势或环境光变化引出昼夜转换，天空与环境亮度渐变，人物身份和动作保持连续。'},
    {kind:'outfit',label:'动作换装',match:/换装|换衣服|换妆|一键变身|转圈变身/,description:'在拍手、转身或遮挡的明确动作节点完成指定服装或妆容变化，保留脸型、发型基线与角色身份。'},
    {kind:'stretch',label:'夸张伸手',match:/手臂拉伸|手臂伸长|身体变形|橡皮手/,description:'仅在剧本明确要求的喜剧动作中短暂拉伸手臂，动作完成后恢复参考角色正常比例，不改变脸部身份。'},
    {kind:'summon',label:'道具召回',match:/召唤.*(?:道具|锤子)|(?:锤子|东西|道具).*飞到.*手|伸手向天/,description:'按清晰的飞行轨迹让指定道具从远处缩放飞入角色手中，接住动作与物体归属连续。'},
    {kind:'speed_ramp',label:'动作变速',match:/变速|speed\s*ramp|慢动作|冲刺|追赶|快速奔跑/i,description:'只对无对白的动作间隙安排慢—快—慢与轻运动模糊，说话段保持原对白速度，不加速或拖慢人声。'},
    {kind:'freeze',label:'时间静止',match:/定格|时间静止|所有人都定住/,description:'在剧情要求的瞬间让环境和配角短暂停住，主角继续表演；对白不被截断或拉长。'},
    {kind:'reverse',label:'动作倒放',match:/倒放|水往上流|水倒流|东西飞回手里/,description:'只倒放指定物体或无对白动作，人物说话仍保持正向与原语速。'},
    {kind:'depth',label:'背景虚化',match:/背景虚化|浅景深|背景模糊/,description:'主体和关键道具清晰，背景柔和虚化，财税凭据的重要信息不被无意遮盖。'},
    {kind:'privacy_blur',label:'局部模糊',match:/局部马赛克|隐去.*(?:号码|姓名)|打码|隐私模糊/,description:'根据剧情描述给指定信息区域加入模糊或遮挡；这只是画面生成要求，不作为真实隐私信息已可靠脱敏的证明。'},
    {kind:'lighting',label:'剧情光影',match:/霓虹|漏光|投影特效|影子特效|光影变化/,description:'用与场景动机一致的霓虹、漏光或投影强化气氛，保持人脸清楚，避免连续强闪烁。'},
    {kind:'beauty',label:'柔和人像',match:/磨皮|瘦脸|大眼(?:特效|滤镜|效果)|美颜/,description:'使用轻度柔光和肤质整理，以参考人物的辨识度为优先，保留脸部比例和自然细节。'},
    {kind:'makeover',label:'发妆变化',match:/换发型|换脸|AI换妆|换妆容/,description:'根据剧本明确说明的造型变化调整发型或妆容，主体仍以已选演员身份为准，不凭空引入其他真人面孔。'},
    {kind:'clone',label:'角色分身',match:/分身|自己和自己对话|一人分饰两角/,description:'让同一参考角色以两个明确站位出现，服装或动作区分两个分身，每句只由指定一方说出，避免串音。'},
    {kind:'ar',label:'趣味贴饰',match:/猫耳|AR贴纸|动态妆容|戴上皇冠|墨镜特效/i,description:'按剧情给指定角色添加轻量猫耳、眼镜或皇冠贴饰，与头部运动保持一致，不遮挡眼睛和嘴部表演。'},
    {kind:'tracked_text',label:'动作文字',match:/文字跟踪|文字被手挡|文字从纸|重力下落/,description:'安排手势、纸张或视线为文字包装留出空间，画面本身不生成文字；可读关键词由工作台后期添加。'},
    {kind:'voice_character',label:'剧情变声',match:/机器人音|萝莉音|大叔音|变声/,description:'仅在剧本明确标出的扮演或机器音桥段请求声音变化，其余对白继续参考已绑定主声线；生成后核对可懂度与角色一致性。'},
    {kind:'reverb',label:'空间混响',match:/回声|混响|空旷大厅|空旷山谷/,description:'加入与空旷环境相符的轻微回声或混响，干声对白保持清楚，环境效果低于人声。'},
    {kind:'background_change',label:'场景切换',match:/AI换场景|背景.*变成|卧室.*海边|进入动漫世界/,description:'保持角色位置和身份连续，让背景按剧本切换，光线和脚下接触关系随新环境自然变化。'},
  ];
  // A prohibition may follow its subject (e.g. “声音不变声”) or another
  // request in the same sentence. Keep comma-separated requests independent.
  const negative = /不要|不需要|不必|无需|禁止|避免|取消|关闭|禁用|不用|不准|不能|不允许|不做|不加|不使用|不变声|不换声|别(?:做|用|加)|保持[^。；;，,!?！？]*不(?:变|换|加)/;
  const keywordRules = [
    [/退款/,'核对退款'],[/对账|台账/,'逐笔核对'],[/原始记录|凭据|凭证/,'保留原始凭据'],
    [/资料|材料/,'核对材料'],[/合同/,'看清合同'],[/发票/,'核对发票'],[/流程/,'按步骤办理'],
  ];
  function keyword(text) {
    const explicit = String(text).match(/[「“](.{2,12}?)[」”]/)?.[1];
    if(explicit) return clean(explicit, 12);
    return keywordRules.find(([re]) => re.test(text))?.[1] || '';
  }
  function plan(project, options = {}) {
    const requested=options.style ?? project.settings?.effects_style ?? 'auto';
    const style=styles.has(requested)?requested:'auto';
    const brief=clean(project.settings?.effects_brief, 1000);
    const fixedVoices=project.settings?.video_engine==='happywan'&&project.settings?.happywan_mode==='audio_track';
    const entries=(project.scenes||[]).slice(0,60);
    // Historical bookends retain their actor and dialogue, never their overlay.
    const branded=project.settings?.brand_bookends===true&&project.settings?.brand_bookends_version===1;
    const result={version:2,presentation_version:BRAND_PROFILE.presentation.version,style,timing:'script_estimate',voice_policy:fixedVoices?'reference_only':'scene_request',brand_policy:branded?'fixed_bookends':'none',scenes:[],notes:style==='off'?[branded?'剧情特效已关闭，保留旧稿首尾对白。':'本片不添加额外剧情特效。']:['特效只响应明确的镜头与导演要求，普通对白不自动推镜、弹字或加音效。','导出包装按剧本时段安排，未做逐字语音或物体跟踪。',...(fixedVoices?['本片保持各角色的参考声线，特效不改变人声音色、音高或语速。']:[])]};
    if(branded)result.notes.push('旧稿首尾保留自然表演，不叠加装饰或提示音。');
    let cursor=0,emphasisCount=0,soundCount=0,transitionCount=0;
    for(let i=0;i<entries.length;i++){
      const scene=entries[i],duration=safeDuration(scene.duration),start=round(cursor);cursor+=duration;
      const spoken=clean(scene.text||scene.caption,3000),direction=scene.direction||{},context=clean(visualNote(scene),3000);
      const visible=[...new Set((scene.visible_actor_ids||direction.visible_actor_ids||[scene.actor_id]).filter(Boolean))];
      const brandRole=branded&&scene.actor_id==='xiaodu'&&((i===0&&scene.brand_role==='intro')||(i===entries.length-1&&scene.brand_role==='outro'))?scene.brand_role:null;
      // Dialogue is not an effect command. Global creative requests are
      // assigned once, not blindly repeated on every shot.
      const requestedText=values=>values.map(value=>CloudBranding.cleanVisual(clean(value,3000))).join('。').split(/[。；;，,!?！？\n]/).filter(part=>!negative.test(part.trim())).join('。');
      const instructions=requestedText([direction.effect_hint,i===0?brief:'']);
      const positive=requestedText([instructions,context,direction.setting,direction.action,direction.camera]);
      const effects=[];
      const add=(kind,label,delivery,description,reason,relative=0,length=duration,extra={})=>{
        const local=Math.max(0,Math.min(duration-.04,relative));
        effects.push({kind,label,delivery,reason,description,start:round(start+local),duration:round(Math.max(.04,Math.min(length,duration-local))),...extra});
      };
      if(brandRole){
        const intro=brandRole==='intro';
        add(intro?'brand_entrance':'brand_farewell',intro?'自然问候':'自然收势','model',intro?'保留旧稿开场对白「大家好，我是小都。」；小都自然点头，手势克制。':'保留旧稿结束语「关注小都，企业经营不迷路。」；说完自然收势，留一个平静停顿，不额外指向按钮或做促销手势。','保留已写对白与自然表演',0,duration,{scope:'brand',brand_role:brandRole});
      }
      if(style!=='off'&&i===0)add('color_grade',style==='story'?'暖调故事感':'自然统一调色','model',style==='story'?'使用统一的柔和电影暖色，保持肤色、角色服装和凭据颜色准确。':'统一曝光与自然色彩，主体清晰、背景干净，保留固定人物材质。','全片统一画面质感');
      const cue=direction.reference_fx;
      if(style!=='off'&&!brandRole&&cue&&typeof cue==='object'&&!Array.isArray(cue)){
        // An explicit "none" is also a decision. Do not add keyword cards,
        // effects inferred from dialogue, or generic first-shot accents.
        applyShotCue(cue,visible,duration,add);
      }else if(style!=='off'&&!brandRole){
        // The fixed-IP B workflow never derives a voice transformation from
        // dialogue or a visual-effects brief. Background SFX remain available.
        const matching=rules.filter(rule=>(!fixedVoices||rule.kind!=='voice_character')&&rule.match.test(positive)).slice(0,style==='subtle'?1:2);
        for(const rule of matching)add(rule.kind,rule.label,'model',rule.description,'明确的剧情动作或场景要求',0,duration,{explicit:true});
        if(/轻推镜|缓慢推进|镜头推近|推近镜头|push\s*in/i.test(positive))
          add('push_in','有动机的镜头推进','model',visible.length>1?'只有在不裁掉任何同镜人物及关键道具时缓慢推进，优先维持关系镜的完整空间；无法兼顾时使用稳定构图。':'按本镜明确机位安排缓慢推进，人物和关键道具保持完整；不叠加后期中心裁切。','明确的机位要求',0,duration,{explicit:true});
        const phrase=keyword(instructions)||keyword(positive)||keyword(spoken),textLimit=style==='story'?2:1;
        // On-screen banking messages are story props, not a command to add
        // captions. Explicit overlay instructions still go to the exporter.
        const textRequest=/关键词(?:提示|标注|包装|卡)|文字(?:提示|标注|包装|跟踪)|打字机|(?:叠加|添加|包装|加上|制作)(?:一个)?(?:搜索框|聊天框|弹窗)/.test(positive)||
          /搜索框|聊天框|弹窗/.test(instructions);
        if(phrase&&CloudBranding.cleanVisual(phrase)===phrase&&textRequest&&emphasisCount<textLimit){
          emphasisCount++;
          const kind=/搜索框/.test(positive)?'search_box':/打字机|逐字|聊天框/.test(positive)?'typewriter':'keyword';
          add(kind,phrase,'export','在安全留白处克制显示一次短文字，不遮挡人物、嘴部或关键道具，时间按剧本估算。','明确的文字包装要求',Math.min(duration*.22,.8),Math.min(2.2,duration*.65),{text:phrase,explicit:true});
        }
        if(transitionCount<1&&/(?:故障(?:效果|转场)|glitch|信号干扰效果|雪花屏效果)/i.test(positive)){
          transitionCount++;
          add('glitch','克制光影过渡','export','仅在指定节点出现一次轻微静态光影过渡，不抖屏、不重复闪烁、不遮住同框关系。','明确的转场要求',Math.min(.3,duration*.1),.3,{explicit:true});
        }else if(transitionCount<1&&/(?:单次弱光|柔光过渡|弱闪光转场|light\s*flash)/i.test(positive)){
          transitionCount++;
          add('light_flash','柔光过渡','export','使用一次低强度柔光淡入淡出，不做强闪或频闪，保持人物可辨认。','明确的光影过渡要求',Math.min(.3,duration*.1),.3,{explicit:true});
        }
        const sound=/whoosh|气流音效|转场音效|掠过声/i.test(positive)?'whoosh':/轻提示音|提示音|轻铃音|\bchime\b/i.test(positive)?'chime':null;
        if(sound&&soundCount<1){soundCount++;add(sound,sound==='whoosh'?'一次轻气流声':'一次轻提示音','export','在明确指定的节点使用一次低音量音效，保留对白与环境声，不形成每镜节拍。','明确的音效要求',Math.min(.2,duration*.05),.28,{gain:.012,explicit:true});}
      }
      result.scenes.push({scene_id:scene.id,index:i+1,start,duration:round(duration),...(brandRole?{brand_role:brandRole}:{}),summary:effects.map(effect=>effect.label).join(' · ')||(style==='off'?'原始画面与声音':'保留自然表演'),effects});
    }
    result.duration=round(cursor);
    return result;
  }
  function apply(project) {
    project.settings ||= {};
    CloudBranding.presentation(project);
    const result=plan(project);
    project.settings.effects_style=result.style;
    project.settings.effects_plan=result;
    return project;
  }
  function generationInstructions(project) {
    // Re-plan at submission so older saved plans cannot reintroduce a voice
    // effect that is no longer allowed for this production mode.
    const value=plan(project);
    if(value.style==='off'&&value.brand_policy!=='fixed_bookends')return '特效安排：保留自然画面、动作与原声，不额外添加创意特效、文字包装或提示音。';
    const lines=value.scenes.map(scene=>{
      const effects=scene.effects.filter(effect=>effect.delivery==='model');
      return effects.length?`镜头${scene.index}（${scene.start.toFixed(2)}–${(scene.start+scene.duration).toFixed(2)}秒）：${effects.map(effect=>effect.description).join(' ')}`:'';
    }).filter(Boolean);
    const voiceConstraint=value.voice_policy==='reference_only'?'每位角色全片保持各自绑定参考声音的音色、音高与语速，不从动物外形、剧情情绪或画面特效重新设计声线，不使用变声；背景音效不处理或替换人声。':'仅在明确剧情中安排角色声音变化。';
    return `按场景安排特效：\n${lines.join('\n')}\n${value.style==='off'?'剧情特效关闭，仅保留旧稿首尾对白的自然表演。\n':''}导演约束：特效服务于剧情因果，不连续堆叠。主角身份以参考图为准；仅在明确剧情中安排变装或分身。${voiceConstraint}涉及变速、倒放、定格只作用于无对白动作，不改变人声音轨的速度和方向。不要生成可读字幕、搜索框、品牌文字或重复的提示音；只有明确要求的文字和独立音效由工作台导出时添加。${value.brand_policy==='fixed_bookends'?'保留小都两句完整对白，禁止生成角标、署名、促销按钮、贴饰或音效。':''}普通对白保持稳定构图；只有明确机位要求才推进，多人镜头保留全部可见演员和关键道具，不做无目的中心裁切。`;
  }
  return {plan,apply,generationInstructions,visualNote};
})();

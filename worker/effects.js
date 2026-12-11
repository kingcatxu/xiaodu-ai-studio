// Scene-aware production directions and deterministic export accents.
// Model directions are requests, never an assertion that generated pixels passed review.
export const CloudEffects = (() => {
  const styles = new Set(['auto', 'subtle', 'story', 'off']);
  const clean = (value, max = 1000) => String(value ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  const round = value => Math.round(value * 1000) / 1000;
  const safeDuration = value => Math.min(120, Math.max(.04, Number(value) || 4));
  const rules = [
    {kind:'portal',label:'烟雾传送',match:/瞬移|传送门|穿越到|走进门.*(?:来到|出现在)|烟雾转场/,description:'用一次短促烟雾或柔和闪光遮挡完成场景转换，人物从遮挡前的动作连续进入新场景，保留原人物身份。'},
    {kind:'occlusion',label:'遮挡转场',match:/遮挡转场|遮住镜头|挡住镜头|手掌盖住|书本遮|衣服遮/,description:'让剧本指定的手、书本或衣物自然遮满镜头，再揭开到下一场景，动作方向连续。'},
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
    {kind:'beauty',label:'柔和人像',match:/磨皮|瘦脸|大眼|美颜/,description:'使用轻度柔光和肤质整理，以参考人物的辨识度为优先，保留脸部比例和自然细节。'},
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
    // A separate opt-in keeps historical exports unchanged. Bookend effects
    // are part of the branded format, independent of optional story effects.
    const branded=project.settings?.brand_bookends===true&&project.settings?.brand_bookends_version===1;
    const result={version:1,style,timing:'script_estimate',voice_policy:fixedVoices?'reference_only':'scene_request',brand_policy:branded?'fixed_bookends':'none',scenes:[],notes:style==='off'?[branded?'剧情特效已关闭，固定片头片尾包装保留。':'本片不添加额外特效。']:['模型效果按镜头描述生成，成片效果需检查。','导出包装按剧本时段安排，未做逐字语音或物体跟踪。',...(fixedVoices?['本片保持各角色的参考声线，特效不改变人声音色、音高或语速。']:[])]};
    if(branded)result.notes.push('片头片尾按对应对白的预计时段包装，随实际成片时长调整；不改变人声。');
    let cursor=0,emphasisCount=0;
    for(let i=0;i<entries.length;i++){
      const scene=entries[i],duration=safeDuration(scene.duration),start=round(cursor);cursor+=duration;
      const spoken=clean(scene.text||scene.caption,3000),context=clean(scene.prompt,3000);
      const brandRole=branded&&scene.actor_id==='xiaodu'&&((i===0&&scene.brand_role==='intro')||(i===entries.length-1&&scene.brand_role==='outro'))?scene.brand_role:null;
      // Global creative requests are assigned once, not blindly repeated on every shot.
      const request=[spoken,context,i===0?brief:''].join('。');
      const positive=request.split(/[。；;，,!?！？\n]/).filter(part=>!negative.test(part.trim())).join('。');
      const effects=[];
      const add=(kind,label,delivery,description,reason,relative=0,length=duration,extra={})=>{
        const local=Math.max(0,Math.min(duration-.04,relative));
        effects.push({kind,label,delivery,reason,description,start:round(start+local),duration:round(Math.max(.04,Math.min(length,duration-local))),...extra});
      };
      if(brandRole){
        const intro=brandRole==='intro';
        add(intro?'brand_intro':'brand_outro',intro?'片头 · 小都署名卡':'片尾 · 关注小都','export',intro?'署名卡轻扫光入场，展示「大家好，我是小都」，保留人物脸部与嘴型。':'关注提示卡上浮出现，展示「关注小都」与「企业经营不迷路」，停留到收尾。','栏目固定片头片尾',0,duration,{scope:'brand',brand_role:brandRole,text:intro?'大家好，我是小都':'关注小都',subtitle:intro?'小都说财税':'企业经营不迷路'});
        add(intro?'whoosh':'chime',intro?'片头轻 Whoosh':'片尾轻提示音','export','低音量点缀，只叠加独立提示音，不改变或覆盖人声。','栏目出场与收尾',Math.min(.12,duration*.08),Math.min(intro?.32:.28,duration*.2),{scope:'brand',brand_role:brandRole,gain:.016});
        add(intro?'brand_entrance':'brand_farewell',intro?'小都向观众问好':'小都关注引导','model',intro?'开场由小都面向镜头，以轻微招手或点头自然说出「大家好，我是小都。」；留出画面下部空间给后期署名卡。':'结尾由小都面向镜头，完整说出「关注小都，企业经营不迷路。」并自然收势；让人物留在画面中，为后期关注提示卡留出下部空间。','栏目固定口播',0,duration,{scope:'brand',brand_role:brandRole});
      }
      if(style!=='off'&&i===0)add('color_grade',style==='story'?'暖调故事感':'自然统一调色','model',style==='story'?'使用统一的柔和电影暖色，保持肤色、角色服装和凭据颜色准确。':'统一曝光与自然色彩，主体清晰、背景干净，保留固定人物材质。','全片统一画面质感');
      if(style!=='off'&&!brandRole){
        // The fixed-IP B workflow never derives a voice transformation from
        // dialogue or a visual-effects brief. Background SFX remain available.
        const matching=rules.filter(rule=>(!fixedVoices||rule.kind!=='voice_character')&&rule.match.test(positive)).slice(0,style==='subtle'?1:3);
        for(const rule of matching)add(rule.kind,rule.label,'model',rule.description,'剧情动作或场景要求');
        if(!matching.some(rule=>['speed_ramp','freeze','reverse','portal','occlusion'].includes(rule.kind)))
          add('push_in','轻推镜','export','围绕画面中心缓慢推进，保持全段原声速度。','突出当前说话角色',0,duration,{amount:style==='story'?.045:.025});
        const emphasis=/找到了|原来|关键|记得|重点|别急|漏记|注意|就是/.test(spoken);
        const phrase=keyword(spoken);
        if(phrase&&emphasis&&emphasisCount<(style==='subtle'?1:3)){
          emphasisCount++;
          add('keyword',phrase,'export','在画面下方短暂显示关键词，不覆盖嘴部。','对白中的关键行动',Math.min(duration*.22,.8),Math.min(2.2,duration*.65),{text:phrase});
          if(style==='story')add('chime','轻提示音','export','在关键词出现时加入低音量提示音。','强调关键发现',Math.min(duration*.22,.8),.28,{gain:.025});
        }
        if(/(?:故障|glitch|信号干扰|雪花屏|系统报错)/i.test(positive)&&style!=='subtle')
          add('glitch','轻故障闪动','export','短暂色块与横线干扰，保留主体可辨识。','科技或故障桥段',Math.min(.3,duration*.1),.26);
        if(/打字机|搜索框|聊天框|弹窗/.test(positive)){
          const text=phrase||clean(spoken.replace(/[，。！？]/g,' '),12);
          if(text)add(/搜索框/.test(positive)?'search_box':'typewriter',/搜索框/.test(positive)?'搜索提示':'逐字提示','export','在底部展示短关键词包装，时间按剧本估算。','明确的文字包装要求',Math.min(.4,duration*.1),Math.min(2.4,duration*.75),{text});
        }
        if(matching.some(rule=>['portal','summon','occlusion','background_change'].includes(rule.kind))&&style==='story')
          add('whoosh','轻 Whoosh 音效','export','在计划动作节点加入短促低音量气流声。','配合场景或道具变化',Math.min(.2,duration*.05),.35,{gain:.025});
      }
      result.scenes.push({scene_id:scene.id,index:i+1,start,duration:round(duration),...(brandRole?{brand_role:brandRole}:{}),summary:effects.map(effect=>effect.label).join(' · ')||(style==='off'?'原始画面与声音':'保留自然表演'),effects});
    }
    result.duration=round(cursor);
    return result;
  }
  function apply(project) {
    project.settings ||= {};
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
    return `按场景安排特效：\n${lines.join('\n')}\n${value.style==='off'?'剧情特效关闭，仅保留固定片头问好与片尾关注引导的自然表演。\n':''}导演约束：特效服务于剧情因果，不连续堆叠。主角身份以参考图为准；仅在明确剧情中安排变装或分身。${voiceConstraint}涉及变速、倒放、定格只作用于无对白动作，不改变人声音轨的速度和方向。不要生成可读字幕、搜索框、品牌文字或重复的提示音；关键词与轻提示音由工作台导出时添加。${value.brand_policy==='fixed_bookends'?'片头署名卡、片尾关注提示卡和相应提示音同样由工作台导出时添加，不能替代小都说出这两句完整对白。':''}轻推镜由后期处理，普通对白保持稳定构图。`;
  }
  return {plan,apply,generationInstructions};
})();

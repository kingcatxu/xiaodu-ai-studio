import { CloudStoryCraft } from './story-craft.js';
import { CloudWorkflow } from './workflow.js';

// Natural language is interpreted by the configured model; only this bounded
// production vocabulary may change a saved project. No model code is executed.
export const CloudCreative = (() => {
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const copy=value=>structuredClone(value);
  const same=(a,b)=>CloudWorkflow.stable(a)===CloudWorkflow.stable(b);
  const fail=message=>{throw Object.assign(new Error(message),{status:502});};
  const text=(value,label,max=2000)=>{if(typeof value!=='string'||value.length>max||value.includes('\0'))fail(`${label}没有完整返回，请重新描述这处修改。`);return value.trim();};
  const fields=(value,keys,label)=>{if(!object(value)||Object.keys(value).some(key=>!keys.includes(key)))fail(`${label}包含不支持的操作，原作品未改动。`);return value;};
  const number=(value,min,max,label)=>{if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max)fail(`${label}超出可用范围，原作品未改动。`);return value;};
  const bool=(value,label)=>{if(typeof value!=='boolean')fail(`${label}须为布尔值。`);return value;};
  const choose=(value,values,label)=>{if(!values.includes(value))fail(`${label}不受支持。`);return value;};
  const bounded=(value,max=2000)=>typeof value==='string'?value.replace(/\0/g,'').slice(0,max):'';
  const VOICES={vivi2:{label:'Vivi 2.0',voiceId:'zh_female_vv_uranus_bigtts',model:'doubao-seed-tts-2.0',speed:1,volume:1,pitch:0},wanzi3:{label:'樱桃丸子 3.0',voiceId:'multi_female_yingtaowanzi_v3_uranus_bigtts',model:'doubao-seed-tts-3.0',speed:1.12,volume:1,pitch:0}};
  const SETTINGS={planned_duration:[15,45],subtitle_size:[20,100],subtitle_y:[-1000,1000]};
  const ENUMS={format:['口播','漫剧','情景剧','短剧','小故事'],narrative_style:['grounded','warm','dry_comedy','suspense','satire','documentary'],opening_strategy:['auto','cold_open','question','brand_intro','none'],ending_strategy:['auto','payoff','cliffhanger','reflection','soft_cta','none'],effects_style:['auto','subtle','story','off'],content_type:['business_story','knowledge_explainer','brand_intro'],aspect_ratio:['9:16','16:9','1:1']};
  const FLAGS=['auto_caption','brand_mark','show_title'];
  const TEXT_SETTINGS=['production_brief','business_goal','effects_brief'];
  const DIRECTION=['setting','action','camera','effect_hint','blocking','interaction','shot_size','beat','setup','payoff','continuity'];
  const STORY_SETTINGS=['presenter_actor_id','planned_duration','narrative_style','opening_strategy','ending_strategy','content_type','production_brief','business_goal'];
  const PROJECT_FIELDS=['name','format','topic_id','width','height','fps','script','scenes','clips','settings'];
  const SYSTEM='你是小都视频创作助手。用户只用自然语言创作，不能要求用户填写专业表单、打开高级编辑或提供 JSON。根据实际项目和用户要求给出简短回复，并用允许的 operations 完成具体编辑。正文 body 只写给用户看的正式回答，assistant_note 是一句可核验的处理说明，不输出内部推理或工具代码。创作靠真实模型，不保证爆款、涨粉、获客；不编政策、案例、资质、客户数据或素材。首次想法通常 intent=script；文案修改用 script 并保留全部要求，镜头、字幕、声音、剪辑设置直接用 edit，不要把这些变成文案重写。为什么/建议/先讨论/不要修改应 intent=discuss、operations=[]、next_action=null。只有用户明确说生成视频/重拍/重新合成才返回相应 next_action；不能因为修改字幕或画面参数就自动收费。新稿先准备文案，已有文案且只改镜头时保留所有未指定镜头与资产。每镜说话者和同框演员独立：口播可单人，剧情按需要多人同框，不强制每句换一个人。必须根据所提供的 ID 引用实际演员、镜头、素材与版本，不生成 ID。未知或暂不支持的要求解释限制，不假装已执行。上传附件只提供元数据，不能声称已看懂图像或转录音频；可按用户描述把原图绑定演员/镜头供视频模型参考，音频可作背景音乐。全局声音配置与服务凭证不能修改；voice 操作仅本作品。主机声音锁不妨碍作品级设置。流式回复发生在校验与保存前，因此描述待执行改动用‘准备’或‘正在’，不要提前说‘已保存/已完成/已修改’；真实改动结果由系统保存后给出。先输出 assistant_note，再输出 body，最后 intent、operations、next_action，只返回 JSON。';

  function readOnly(message){
    const source=String(message).trim(),clauses=source.split(/[，,。；;！!\n]/).map(s=>s.trim()).filter(Boolean);
    // Local prohibitions (keep the words, do not generate yet) constrain their
    // own operation. They must not erase an unrelated caption/voice/shot edit.
    if(/(?:先(?:只)?(?:讨论|聊聊|解释|分析|给建议)|只(?:讨论|解释|给建议)|(?:不要|别|先不)(?:进行|执行|做)?任何(?:修改|改动|操作)|什么都(?:不要|别|先不)改|(?:先别|不要)动(?:手|任何东西))/.test(source))return true;
    if(clauses.length&&clauses.every(clause=>/^(?:也|而且|另外)?(?:先|暂时)?(?:不要|别|不必|暂不|不用|不生成|不改|不做)/.test(clause)))return true;
    return /^(?:为什么|为何|为啥|怎么理解|如何理解|解释一下|你觉得|会不会|是不是|现在.*(?:模型|大模型)|目前.*(?:模型|大模型)|(?:你|这里|现在|目前)?(?:用的|使用的).{0,8}模型|能做什么|有什么功能|支持什么|生成视频要多久|生成视频多少钱)/.test(source)&&!/(?:帮我|请|直接)(?:改|调|换|恢复|还原|重排)|把.{0,40}(?:改成|调成|换成)/.test(source);
  }
  function forbidsScript(message){return /(?:不要|别|不必|暂不|先不|不用)(?:再)?(?:改|修改|重写)(?:稿|文案|剧本|台词)|(?:文案|剧本|台词)(?:不变|保持不变|保持原样|别动|不改|照旧)|(?:不要|别)(?:加|增加|添加)(?:角色)?(?:对白|台词)/.test(message);}
  function permitsMedia(message,type){
    if(readOnly(message))return false;
    const positive=type==='export'?/(?:重新|再次|现在|直接|帮我|请)?(?:合成|导出|下载)(?:视频|成片|这版|这一版)?/:/(?:生成|制作|重拍|重做|做成|出)(?:[这那一二三四五六七八九十第个条段版所选当前\d ]{0,12})(?:视频|成片|镜头|片段)|(?:只|重新|再次|请|帮我)(?:重拍|重做)(?:第?[一二三四五六七八九十\d]+个?)?(?:镜头|片段)|(?:镜头|片段).{0,8}(?:重拍|重做)/;
    const clauses=String(message).split(/[，,。；;！!\n]/).map(s=>s.trim()).filter(Boolean);
    return clauses.some(clause=>positive.test(clause)&&!/(?:不要|别|暂不|先不|不必|不用|不能|不想|不做).{0,12}(?:生成|制作|导出|重拍|重做|合成)/.test(clause)&&!/(?:能不能|可以|如何|怎么|为什么|多少钱|多久|会不会|是否).{0,14}(?:生成|制作|导出|重拍|重做|合成)/.test(clause));
  }
  function target(value,project,actors=[],versions=[]){
    if(value==null)return null;fields(value,['type','id'],'修改目标');choose(value.type,['scene','script','video','actor','version'],'修改目标');
    if(['scene','actor','version'].includes(value.type)){text(value.id,'修改目标',128);const list=value.type==='scene'?project.scenes||[]:value.type==='version'?versions.filter(v=>v.project_id===project.id):actors;if(!list.some(item=>item.id===value.id))fail('选中的修改目标已经不存在，请重新选择。');}
    else if(value.id!==undefined)text(value.id,'修改目标',128);
    return {type:value.type,...(value.id?{id:value.id}:{})};
  }
  function request(project,options={},context={}){
    const question=text(options.user_message,'消息',2000);if(!question)fail('请说说这条视频想做什么。');
    const selected=target(options.target,project,context.actors,context.versions),ids=options.reference_asset_ids||[];
    if(!Array.isArray(ids)||ids.length>4||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!context.assets?.some(asset=>asset.id===id)))fail('参考素材已变化，请重新选择。');
    const settings=project.settings||{},versions=(context.versions||[]).filter(item=>item.project_id===project.id).sort((a,b)=>Number(b.project_revision)-Number(a.project_revision)).slice(0,20);
    const output_schema={type:'object',properties:{assistant_note:{type:'string',maxLength:160},body:{type:'string',maxLength:4000},intent:{type:'string',enum:['discuss','edit','script','topics','video','export','restore']},operations:{type:'array',maxItems:24,items:{type:'object'}},next_action:{anyOf:[{type:'null'},{type:'object',properties:{type:{type:'string',enum:['script','topics','video','export']},options:{type:'object'}},required:['type'],additionalProperties:false}]}},required:['assistant_note','body','intent','operations','next_action'],additionalProperties:false};
    const enumText=values=>({type:'string',...(values.length?{enum:values}:{maxLength:160})}),short={type:'string',maxLength:1000},actorId=enumText((context.actors||[]).map(a=>a.id)),sceneId=enumText((project.scenes||[]).map(s=>s.id));
    const shape=(type,properties,required=Object.keys(properties))=>({type:'object',properties:{type:{type:'string',enum:[type]},...properties},required:['type',...required],additionalProperties:false});
    const values=properties=>({type:'object',properties,additionalProperties:false,minProperties:1});
    const settingProperties={...Object.fromEntries(Object.entries(SETTINGS).map(([key,[minimum,maximum]])=>[key,{type:'number',minimum,maximum}])),...Object.fromEntries(Object.entries(ENUMS).map(([key,items])=>[key,enumText(items)])),...Object.fromEntries(FLAGS.map(key=>[key,{type:'boolean'}])),...Object.fromEntries(TEXT_SETTINGS.map(key=>[key,short])),subtitle_color:{type:'string',pattern:'^#[a-fA-F0-9]{6}$'},presenter_actor_id:actorId};
    output_schema.properties.operations.items={oneOf:[
      shape('settings',{values:values(settingProperties)}),
      shape('scene',{id:sceneId,values:values({...Object.fromEntries(DIRECTION.map(key=>[key,{type:'string',maxLength:3000}])),text:{type:'string',maxLength:2000},actor_id:actorId,visible_actor_ids:{type:'array',items:actorId,minItems:1,maxItems:10,uniqueItems:true},scene_cut:{type:'boolean',description:'必须是 JSON true 或 false，不要引号。'},reference_asset_ids:{type:'array',items:enumText(ids),maxItems:4,uniqueItems:true}})}),
      shape('clip',{id:enumText((project.clips||[]).map(c=>c.id)),values:values({duration:{type:'number',minimum:.04,maximum:600},trim_start:{type:'number',minimum:0,maximum:86400},volume:{type:'number',minimum:0,maximum:3},enabled:{type:'boolean'},font_size:{type:'number',minimum:20,maximum:100},color:{type:'string',pattern:'^#[a-fA-F0-9]{6}$'},x:{type:'number',minimum:-4096,maximum:4096},y:{type:'number',minimum:-4096,maximum:4096},scale:{type:'number',minimum:.3,maximum:3}})}),
      shape('reorder',{scene_ids:{type:'array',items:sceneId,uniqueItems:true}}),
      shape('voice',{actor_id:actorId,preset:enumText(['current',...Object.keys(VOICES)]),values:values({speed:{type:'number',minimum:.5,maximum:2},volume:{type:'number',minimum:.5,maximum:2},pitch:{type:'number',minimum:-12,maximum:12},performance:{type:'string',maxLength:600}})},['actor_id']),
      shape('visual',{actor_id:actorId,asset_id:enumText(ids),look:short},['actor_id','asset_id']),
      shape('music',{asset_id:{anyOf:[{type:'null'},enumText((context.assets||[]).filter(a=>a.kind==='audio').map(a=>a.id))]},volume:{type:'number',minimum:0,maximum:1}},['asset_id']),
      shape('restore',{version_id:enumText(versions.map(v=>v.id))})
    ]};
    return {task:'理解这一条消息并只执行相关修改。输出可验证动作，不要求用户操作编辑器。',configured_script_model:context.configured_script_model||null,question,target:selected,read_only:readOnly(question),keep_script_unchanged:forbidsScript(question),conversation_context:(options.conversation_context||[]).slice(-6).filter(m=>m&&['user','assistant'].includes(m.role)).map(m=>({role:m.role,content:bounded(m.content)})),
      current_work:{id:project.id,title:project.script?.title||project.name,revision:project.revision,format:project.format,width:project.width,height:project.height,script:{title:bounded(project.script?.title,160),body:bounded([project.script?.hook,project.script?.body,project.script?.cta].filter(Boolean).join('\n'),14000),actual_model:bounded(project.script?.generation?.model,200)},settings:Object.fromEntries([...Object.keys(SETTINGS),...Object.keys(ENUMS),...FLAGS,...TEXT_SETTINGS,'subtitle_color','presenter_actor_id'].filter(key=>key in settings).map(key=>[key,settings[key]])),
        scenes:(project.scenes||[]).map((scene,index)=>({id:scene.id,index:index+1,actor_id:scene.actor_id,text:bounded(scene.text,2000),duration:scene.duration,visible_actor_ids:scene.visible_actor_ids||scene.direction?.visible_actor_ids||[scene.actor_id],direction:Object.fromEntries(DIRECTION.filter(k=>scene.direction?.[k]||scene[k]).map(k=>[k,bounded(scene.direction?.[k]||scene[k],500)])),scene_cut:scene.direction?.scene_cut??scene.scene_cut??false,has_video:!!scene.generated_video,media_stale:!!scene.media_stale})),
        clips:(project.clips||[]).slice(0,120).map(clip=>Object.fromEntries(['id','track','title','scene_id','asset_id','start','duration','trim_start','volume','enabled','font_size','x','y','scale','color'].filter(k=>k in clip).map(k=>[k,clip[k]])))},
      actors:(context.actors||[]).map(actor=>({id:actor.id,name:actor.name,role:bounded(actor.role,160),look:bounded(actor.look,600),performance:bounded(actor.performance,300),voice:{...Object.fromEntries(['label','voiceId','model','speed','volume','pitch'].filter(k=>k in(actor.voice||{})).map(k=>[k,actor.voice[k]])),...(settings.actor_voice_overrides?.[actor.id]||{})}})),
      references:ids.map(id=>{const asset=context.assets.find(item=>item.id===id);return {id:asset.id,name:bounded(asset.name,180),kind:asset.kind,duration:asset.duration||null,note:'仅元数据；没有进行视觉识别或语音转录，需按用户描述使用。'};}),
      available_audio:(context.assets||[]).filter(a=>a.kind==='audio').slice(-20).map(a=>({id:a.id,name:bounded(a.name,180),duration:a.duration})),
      versions:versions.map(item=>({id:item.id,revision:item.project_revision,label:bounded(item.label,120),title:bounded(item.snapshot?.name,160),script_excerpt:bounded(item.snapshot?.script?.body,1000)})),
      capabilities:{settings:{numeric:SETTINGS,enums:{...ENUMS,presenter_actor_id:(context.actors||[]).map(a=>a.id)},boolean:FLAGS,text:TEXT_SETTINGS,subtitle_color:'6位十六进制颜色'},operations:[
        {type:'settings',values:'仅 capabilities.settings 中的键；subtitle_y 是字幕相对默认位置的像素偏移，正数更低；format/aspect_ratio会映射到项目字段'},
        {type:'scene',id:'实际镜头ID',values:'可修改 text、actor_id、visible_actor_ids、scene_cut（JSON布尔值）、setting/action/camera/effect_hint/blocking/interaction/shot_size/beat/setup/payoff/continuity、reference_asset_ids（本次上传的图片ID）'},
        {type:'clip',id:'实际片段ID',values:'duration/trim_start/volume/enabled/font_size/color/x/y/scale；剪掉开头需同时减少duration'},
        {type:'reorder',scene_ids:'全部镜头ID的新排列，未删除镜头'},
        {type:'voice',actor_id:'实际演员ID',preset:'current/vivi2/wanzi3（可省略）',values:'speed 0.5–2、volume 0.5–2、pitch -12–12、performance（表演要求，不代表声音必然达到）'},
        {type:'visual',actor_id:'实际演员ID',asset_id:'本次上传的image ID',look:'用户描述的造型/服装要求，可省略'},
        {type:'music',asset_id:'实际audio ID或null关闭背景音乐',volume:'0–1，默认0.15'},
        {type:'restore',version_id:'提供的本项目历史版本ID；恢复不删除当前历史'}
      ],voice_presets:VOICES,limitations:['不支持修改服务密钥或模型配置，不执行外部发布。','音乐必须用实际已有或上传音频，不支持凭空生成音乐。','字幕时序按已保存对白估算，不声称完成语音识别。','当前单条视频最长45秒。','无法可靠识别附件内容时请用户一句话说明用途。']},output_schema};
  }
  function responseSnapshot(raw){
    if(!object(raw)||JSON.stringify(raw).length>100000)fail('本次创作回复格式异常，原作品未改动。');
    const safe=value=>Array.isArray(value)?value.map(safe):object(value)?Object.fromEntries(Object.entries(value).filter(([k])=>!k.startsWith('_')&&!['api_key','token','secret','credentials','path','reasoning','reasoning_content','chain_of_thought','__proto__','prototype','constructor'].includes(k)).map(([k,v])=>[k,safe(v)])):value;
    const result={...Object.fromEntries(['assistant_note','body','intent','operations','next_action'].filter(k=>k in raw).map(k=>[k,safe(raw[k])])),_generation:copy(raw._generation||{})};
    // Model-only compatibility boundary. Public API edits and apply() keep a
    // strict boolean contract; only finite equivalent encodings are repaired.
    for(const operation of Array.isArray(result.operations)?result.operations:[])if(operation?.type==='scene'&&object(operation.values)&&'scene_cut'in operation.values){const value=operation.values.scene_cut,key=typeof value==='string'?value.trim().toLowerCase():value;if([false,0,'0','false','no','否'].includes(key))operation.values.scene_cut=false;else if([true,1,'1','true','yes','是'].includes(key))operation.values.scene_cut=true;}
    return result;
  }
  function actorFor(project,actor){
    if(!actor)return actor;const voice=project?.settings?.actor_voice_overrides?.[actor.id],performance=project?.settings?.actor_performance_overrides?.[actor.id];
    return voice||performance?{...actor,voice:{...(actor.voice||{}),...(voice||{})},...(performance?{performance}:{})}:actor;
  }
  function captions(project){
    const s=project.settings||{};
    project.clips=(project.clips||[]).map(clip=>clip.track==='text'?{...clip,enabled:s.auto_caption===true,...(s.subtitle_size!==undefined?{font_size:s.subtitle_size}:{}),...(s.subtitle_color?{color:s.subtitle_color}:{}),...(s.subtitle_y!==undefined?{y:s.subtitle_y}:{})}:clip);
    return project;
  }
  function apply(project,raw,options,context={}){
    fields(raw,['assistant_note','body','intent','operations','next_action','_generation'],'创作回复');
    const body=text(raw.body,'回复',4000),note=text(raw.assistant_note||'','处理说明',160);if(!body)fail('回复没有完整返回，请重试。');
    choose(raw.intent,['discuss','edit','script','topics','video','export','restore'],'创作意图');
    if(!Array.isArray(raw.operations)||raw.operations.length>24)fail('修改内容过多，原作品未改动。');
    const message=options.user_message||'',scriptLocked=forbidsScript(message),selected=target(options.target,project,context.actors,context.versions),read_only=readOnly(message)||raw.intent==='discuss';
    if(read_only)return {reply:raw.operations.length?'这次先讨论，当前作品保持原样。可以继续告诉我你想了解哪一处安排。':body,assistant_note:raw.operations.length?'本次仅回复，没有执行修改。':note,changes:[],next_action:null};
    const next=copy(project);next.settings||={};next.scenes||=[];next.clips||=[];
    const changes=[],touchedScenes=new Set();let storyChanged=false,needsCaptions=false,restoredVersion=null,scriptOrderChanged=false;
    const actorIds=new Set((context.actors||[]).map(a=>a.id));
    const lookupActor=id=>{text(id,'演员',128);if(!actorIds.has(id))fail('这位人物还没有可用形象，请使用已有角色。');return context.actors.find(a=>a.id===id);};
    const inputReferences=new Set(options.reference_asset_ids||[]);
    const asset=id=>{text(id,'素材',160);const item=context.assets?.find(a=>a.id===id);if(!item)fail('这份素材已经不可用，请重新上传。');return item;};
    const imageReference=id=>{const item=asset(id);if(item.kind!=='image'||!inputReferences.has(id))fail('形象参考只能使用本次附上的图片。');return item;};
    const sceneLabel=id=>`第 ${next.scenes.findIndex(s=>s.id===id)+1} 个镜头`;
    function synchronizeScript(){
      const original=next.script||{},directions=next.scenes.map((scene,i)=>({...copy(scene.direction||{}),line:i+1,actor_id:scene.actor_id,visible_actor_ids:[...(scene.visible_actor_ids||scene.direction?.visible_actor_ids||[scene.actor_id])],scene_cut:scene.direction?.scene_cut??scene.scene_cut??false}));
      next.script={...original,scene_directions:directions};
      if(scriptOrderChanged||next.scenes.some(scene=>touchedScenes.has(scene.id)&&!same([scene.text,scene.actor_id],[(project.scenes||[]).find(s=>s.id===scene.id)?.text,(project.scenes||[]).find(s=>s.id===scene.id)?.actor_id]))){next.script.body=next.scenes.map(scene=>`${lookupActor(scene.actor_id).name}：${scene.text}`).join('\n');next.script.hook='';next.script.cta='';next.script.edited_via='conversation';}
      if(scriptOrderChanged&&next.script.story_design?.beats){const mapping=new Map((project.scenes||[]).map((scene,i)=>[i+1,next.scenes.findIndex(s=>s.id===scene.id)+1]));next.script.story_design={...next.script.story_design,beats:next.script.story_design.beats.map(beat=>({...beat,line:mapping.get(beat.line)||beat.line})).sort((a,b)=>a.line-b.line)};}
      next.scenes.forEach((scene,i)=>{if(scene.direction)scene.direction.line=i+1;});
      if(next.script.casting){const ids=[...new Set(next.scenes.flatMap(s=>[s.actor_id,...(s.visible_actor_ids||[])]))];next.script.casting={...next.script.casting,actor_ids:ids,reasons:ids.map(id=>({actor_id:id,reason:'按本次对话调整出镜安排'}))};}
    }
    for(const operation of raw.operations){
      if(!object(operation))fail('修改动作格式不完整。');
      if(operation.type==='settings'){
        fields(operation,['type','values'],'作品设置');fields(operation.values,[...Object.keys(SETTINGS),...Object.keys(ENUMS),...FLAGS,...TEXT_SETTINGS,'subtitle_color','presenter_actor_id'],'作品设置');
        for(const [key,value] of Object.entries(operation.values)){
          if(scriptLocked&&(STORY_SETTINGS.includes(key)||key==='format'))fail('你要求保留文案，本次不能同时改变内容安排，请重新描述要改的画面或字幕。');
          if(key==='presenter_actor_id')lookupActor(value);else if(key in SETTINGS)number(value,...SETTINGS[key],key);else if(key in ENUMS)choose(value,ENUMS[key],key);else if(FLAGS.includes(key))bool(value,key);else if(TEXT_SETTINGS.includes(key))text(value,key,1000);else if(key==='subtitle_color'&&(typeof value!=='string'||!/^#[a-f0-9]{6}$/i.test(value)))fail('字幕颜色格式不完整。');
          if(key==='format'){if(next.format!==value){next.format=value;storyChanged=true;changes.push(`内容形式调整为${value}`);}continue;}
          if(key==='aspect_ratio'){const size={'9:16':[1080,1920],'16:9':[1920,1080],'1:1':[1080,1080]}[value];if(next.width!==size[0]||next.height!==size[1]){[next.width,next.height]=size;changes.push(`画幅调整为 ${value}`);}continue;}
          if(same(next.settings[key],value))continue;next.settings[key]=value;
          if(STORY_SETTINGS.includes(key))storyChanged=true;
          if(['subtitle_size','subtitle_y','subtitle_color','auto_caption'].includes(key))needsCaptions=true;
          const labels={planned_duration:`目标时长调整为 ${value} 秒`,subtitle_size:`字幕字号调整为 ${value}`,subtitle_y:'已调整字幕位置',subtitle_color:'已调整字幕颜色',auto_caption:value?'已开启字幕':'已关闭字幕',brand_mark:value?'已显示品牌 Logo':'已隐藏品牌 Logo',brand_motto:value?'已显示品牌短句':'已隐藏品牌短句',show_title:value?'已显示标题':'已隐藏标题',narrative_style:'已更新叙事风格',opening_strategy:'已更新开场方式',ending_strategy:'已更新收尾方式',effects_style:'已更新画面特效',effects_brief:'已更新画面要求',production_brief:'已记录创作需求',business_goal:'已更新视频目标',content_type:'已更新内容方向',presenter_actor_id:'已更新本片主讲人物'};changes.push(labels[key]);
        }
      }else if(operation.type==='scene'){
        fields(operation,['type','id','values'],'镜头修改');text(operation.id,'镜头',128);const scene=next.scenes.find(s=>s.id===operation.id);if(!scene)fail('要修改的镜头已经不存在。');
        if(selected?.type==='scene'&&selected.id!==scene.id)fail('本次只能修改选中的镜头，请重新说明范围。');
        fields(operation.values,[...DIRECTION,'text','actor_id','visible_actor_ids','scene_cut','reference_asset_ids'],'镜头修改');
        const before=copy(scene);scene.direction||={};
        for(const [key,value] of Object.entries(operation.values)){
          if(scriptLocked&&['text','actor_id'].includes(key))fail('你要求保留文案和台词，本次未执行这些修改。');
          if(key==='actor_id'){lookupActor(value);scene.actor_id=value;scene.direction.actor_id=value;}
          else if(key==='visible_actor_ids'){if(!Array.isArray(value)||!value.length||value.length>10||new Set(value).size!==value.length)fail('同框人物名单格式不完整。');value.forEach(lookupActor);scene.visible_actor_ids=copy(value);scene.direction.visible_actor_ids=copy(value);}
          else if(key==='reference_asset_ids'){if(!Array.isArray(value)||value.length>4||new Set(value).size!==value.length)fail('每个镜头最多使用四张参考图。');value.forEach(imageReference);scene.reference_asset_ids=copy(value);}
          else if(key==='scene_cut'){scene.scene_cut=bool(value,'scene_cut');scene.direction.scene_cut=value;}
          else if(key==='text'){scene.text=text(value,'台词',2000);if(!scene.text)fail('镜头台词不能为空。');scene.caption=scene.text;}
          else{scene.direction[key]=text(value,'画面要求',3000);if(['blocking','interaction','shot_size','beat','setup','payoff','continuity'].includes(key))scene[key]=value;}
        }
        scene.visible_actor_ids||=copy(scene.direction.visible_actor_ids||[scene.actor_id]);if(!scene.visible_actor_ids.includes(scene.actor_id))fail('同框人物中需要保留当前说话的人。');
        scene.direction.visible_actor_ids=copy(scene.visible_actor_ids);scene.direction.actor_id=scene.actor_id;
        if(!same(before,scene)){scene.prompt=[scene.direction.setting,scene.direction.action,scene.direction.camera,CloudStoryCraft.directionPrompt(scene.direction)].filter(Boolean).join('。');touchedScenes.add(scene.id);changes.push(`已调整${sceneLabel(scene.id)}${scene.visible_actor_ids.length>1?'，安排人物同框':''}`);}
      }else if(operation.type==='voice'){
        fields(operation,['type','actor_id','preset','values'],'声音修改');const actor=lookupActor(operation.actor_id);if(selected?.type==='actor'&&selected.id!==actor.id)fail('本次修改的人物与选中人物不一致。');
        fields(operation.values||{},['speed','volume','pitch','performance'],'声音修改');const previous=actorFor(next,actor),voice=copy(previous.voice||{});
        if(operation.preset){choose(operation.preset,['current',...Object.keys(VOICES)],'音色');if(operation.preset==='current')Object.assign(voice,actor.voice||{});else Object.assign(voice,VOICES[operation.preset]);}
        for(const [key,value]of Object.entries(operation.values||{})){if(key==='performance'){text(value,'表演要求',600);next.settings.actor_performance_overrides={...next.settings.actor_performance_overrides,[actor.id]:value};}else voice[key]=number(value,key==='pitch'?-12:.5,key==='pitch'?12:2,key);}
        next.settings.actor_voice_overrides={...next.settings.actor_voice_overrides,[actor.id]:Object.fromEntries(['label','voiceId','model','speed','volume','pitch'].filter(k=>k in voice).map(k=>[k,voice[k]]))};
        changes.push(`已更新本片${actor.name}的声音与表演设置`);
      }else if(operation.type==='visual'){
        fields(operation,['type','actor_id','asset_id','look'],'人物形象');const actor=lookupActor(operation.actor_id),reference=imageReference(operation.asset_id);if(selected?.type==='actor'&&selected.id!==actor.id)fail('本次修改的人物与选中人物不一致。');
        const existing=next.settings.actor_visual_snapshots?.[actor.id]||{};next.settings.actor_visual_snapshots={...next.settings.actor_visual_snapshots,[actor.id]:{...existing,actor_id:actor.id,name:actor.name,portrait_asset_id:reference.id,visual_version_id:`reference_${reference.id}`,look:operation.look===undefined?existing.look||actor.look||'':text(operation.look,'人物造型',1000)}};changes.push(`已为本片${actor.name}使用这张形象参考图`);
      }else if(operation.type==='clip'){
        fields(operation,['type','id','values'],'剪辑修改');const clip=next.clips.find(c=>c.id===operation.id);if(!clip)fail('要修改的片段已经不存在。');
        if(selected?.type==='scene'&&clip.scene_id!==selected.id)fail('本次只能修改选中镜头的片段。');fields(operation.values,['duration','trim_start','volume','enabled','font_size','color','x','y','scale'],'剪辑修改');
        const oldClip=copy(clip);
        const ranges={duration:[.04,600],trim_start:[0,86400],volume:[0,3],font_size:[20,100],x:[-4096,4096],y:[-4096,4096],scale:[.3,3]};
        for(const [key,value]of Object.entries(operation.values)){if(key==='enabled')bool(value,key);else if(key==='color'){if(typeof value!=='string'||!/^#[a-f0-9]{6}$/i.test(value))fail('片段颜色格式不完整。');}else number(value,...ranges[key],key);clip[key]=value;}
        if(clip.asset_id){const source=asset(clip.asset_id);if(Number(source.duration)>0&&Number(clip.trim_start||0)+Number(clip.duration)>Number(source.duration)+.02)fail('裁剪范围超出了原素材长度。');}
        if(Number(clip.start||0)+Number(clip.duration)>600)fail('剪辑时长超出范围。');
        if(clip.track==='video'&&(clip.duration!==oldClip.duration||clip.trim_start!==oldClip.trim_start||clip.enabled===false&&oldClip.enabled!==false)){
          const oldStart=Number(oldClip.start||0),oldEnd=oldStart+Number(oldClip.duration),removed=clip.enabled===false&&oldClip.enabled!==false,delta=(removed?0:Number(clip.duration))-Number(oldClip.duration),trimDelta=Number(clip.trim_start||0)-Number(oldClip.trim_start||0),windowStart=oldStart+trimDelta,windowEnd=windowStart+(removed?0:Number(clip.duration));
          next.clips=next.clips.flatMap(item=>{
            if(item.id===clip.id)return [item];
            const start=Number(item.start||0),end=start+Number(item.duration);
            if(item.track==='text'&&item.scene_id===clip.scene_id&&start<oldEnd-.001&&end>oldStart+.001){const from=Math.max(start,windowStart),to=Math.min(end,windowEnd);return to-from<.04?[]:[{...item,start:Math.round((oldStart+from-windowStart)*1000)/1000,duration:Math.round((to-from)*1000)/1000}];}
            return [{...item,...(start>=oldEnd-.001?{start:Math.max(0,Math.round((start+delta)*1000)/1000)}:{})}];
          });
        }
        changes.push(`已调整${clip.track==='text'?'字幕':'视频或声音'}片段`);
      }else if(operation.type==='reorder'){
        fields(operation,['type','scene_ids'],'镜头顺序');const ids=operation.scene_ids;if(!Array.isArray(ids)||ids.length!==next.scenes.length||new Set(ids).size!==ids.length||ids.some(id=>!next.scenes.some(s=>s.id===id)))fail('镜头顺序必须保留现有全部镜头。');
        scriptOrderChanged=true;const bounds=new Map(next.scenes.map(scene=>{const videos=next.clips.filter(c=>c.track==='video'&&c.scene_id===scene.id&&c.enabled!==false);const start=videos.length?Math.min(...videos.map(c=>Number(c.start)||0)):0;const end=videos.length?Math.max(...videos.map(c=>Number(c.start||0)+Number(c.duration))):next.clips.some(c=>c.track==='video'&&c.scene_id===scene.id)?0:Number(scene.duration);return [scene.id,{start,length:end-start}];}));next.scenes=ids.map(id=>next.scenes.find(s=>s.id===id));let cursor=0;
        for(const scene of next.scenes){const bound=bounds.get(scene.id),offset=cursor-bound.start;for(const clip of next.clips.filter(c=>c.scene_id===scene.id))clip.start=Math.max(0,Math.round((Number(clip.start||0)+offset)*1000)/1000);cursor+=bound.length;touchedScenes.add(scene.id);}changes.push('已调整镜头顺序');
      }else if(operation.type==='music'){
        fields(operation,['type','asset_id','volume'],'背景音乐');next.clips=next.clips.filter(c=>c.role!=='background_music');
        if(operation.asset_id!==null){const audio=asset(operation.asset_id);if(audio.kind!=='audio'||!Number.isFinite(Number(audio.duration))||Number(audio.duration)<=0)fail('请上传有可读取时长的音频作为背景音乐。');const duration=Math.max(0,...next.clips.filter(c=>c.track==='video'&&c.enabled!==false).map(c=>Number(c.start||0)+Number(c.duration)));if(!duration)fail('先准备画面后，才能添加背景音乐。');next.clips.push({id:`music_${audio.id}`,track:'audio',role:'background_music',asset_id:audio.id,title:audio.name,start:0,duration:Math.min(duration,Number(audio.duration)),trim_start:0,enabled:true,volume:operation.volume===undefined?.15:number(operation.volume,0,1,'背景音乐音量')});changes.push('已使用上传音频作为背景音乐');}else changes.push('已移除背景音乐');
      }else if(operation.type==='restore'){
        fields(operation,['type','version_id'],'版本恢复');if(raw.operations.length!==1)fail('恢复版本时不同时执行其他修改。');if(selected?.type==='version'&&selected.id!==operation.version_id)fail('恢复目标与选中版本不一致。');const version=(context.versions||[]).find(v=>v.id===operation.version_id&&v.project_id===project.id);if(!version?.snapshot)fail('找不到这份历史版本，原作品未改动。');
        restoredVersion=version.id;for(const key of PROJECT_FIELDS)if(key in version.snapshot)next[key]=copy(version.snapshot[key]);next.settings={...next.settings,creator_mode:'simple',brand_ai_label:false};changes.push(`已恢复第 ${version.project_revision} 稿，原版本仍可找回`);
      }else fail('这项编辑暂时无法执行，原作品未改动。');
    }
    if(touchedScenes.size){synchronizeScript();const speakers=[...new Set(next.scenes.map(scene=>scene.actor_id))];if(next.format==='口播'&&speakers.length===1&&next.scenes.some(scene=>scene.actor_id!==(project.scenes||[]).find(old=>old.id===scene.id)?.actor_id))next.settings.presenter_actor_id=speakers[0];}if(needsCaptions)captions(next);
    if(storyChanged&&[next.script?.hook,next.script?.body,next.script?.cta].some(Boolean))next.settings.script_needs_rewrite=true;
    next.settings.brand_ai_label=false;
    let action=raw.next_action;
    if(action!=null){fields(action,['type','options'],'后续动作');choose(action.type,['script','topics','video','export'],'后续动作');fields(action.options||{},['revision_note','scene_ids','angle','count'],'后续动作参数');}
    if(['script','topics'].includes(raw.intent))action={type:raw.intent,options:action?.options||{}};
    if(storyChanged&&raw.intent!=='topics')action={type:'script',options:{revision_note:message.slice(0,1000)}};
    if(action?.type==='script'&&scriptLocked)action=null;
    if(action?.type==='script'){
      action={type:'script',options:{revision_note:text(action.options?.revision_note||message.slice(0,1000),'改稿要求',1000)}};
      if(!next.settings.production_brief&&!project.script?.body){next.settings.production_brief=message.slice(0,1000);changes.push('已记录这条视频的想法');}
    }else if(action?.type==='topics')action={type:'topics',options:{angle:message.slice(0,1000),count:3}};
    else if(action?.type==='video'){
      if(!permitsMedia(message,'video'))action=null;
      else if(!next.scenes.length||next.settings.script_needs_rewrite)action={type:'script',options:{revision_note:message.slice(0,1000)}};
      else{const ids=action.options?.scene_ids|| (selected?.type==='scene'?[selected.id]:touchedScenes.size?[...touchedScenes]:undefined);if(ids&&(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!next.scenes.some(s=>s.id===id))))fail('要生成的镜头范围不正确。');action={type:'video',options:ids?{scene_ids:ids}:{}};}
    }else if(action?.type==='export'){action=permitsMedia(message,'export')?{type:'export',options:{}}:null;}
    const patch=Object.fromEntries(PROJECT_FIELDS.filter(k=>k in next&&!same(next[k],project[k])).map(k=>[k,next[k]]));
    return {reply:body,assistant_note:note,changes:[...new Set(changes)].filter(Boolean),next_action:action||null,...(restoredVersion?{restored_version_id:restoredVersion}:{}),...(Object.keys(patch).length?{project_patch:patch}:{})};
  }
  return {SYSTEM,request,apply,responseSnapshot,actorFor,captions,readOnly,permitsMedia};
})();

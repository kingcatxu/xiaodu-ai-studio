import { CloudStoryCraft } from './story-craft.js';

// Read-only delivery checks and independently stored human revision notes.
// Findings describe saved inputs, never automatic visual or audience approval.
export const CloudProductionReview = (() => {
  const STAGES={topic:'选题',script:'剧本',storyboard:'分镜',generate:'镜头',edit:'剪辑',final:'成片'};
  const issueFields=new Set(['stage','scene_id','clip_id','time_seconds','severity','message']);
  const error=(status,message)=>Object.assign(new Error(message),{status});
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const finite=value=>Number.isFinite(Number(value));
  const stable=value=>JSON.stringify((function order(item){return Array.isArray(item)?item.map(order):object(item)?Object.fromEntries(Object.keys(item).sort().filter(key=>item[key]!==undefined).map(key=>[key,order(item[key])])):item;})(value));
  const clean=(value,label,max=2000)=>{
    if(typeof value!=='string'||!value.trim()||value.length>max||value.includes('\0'))throw error(400,`${label}须为 1–${max} 字符的有效文本。`);
    return value.trim();
  };
  const enabled=project=>(project.clips||[]).filter(clip=>clip.enabled!==false);
  const validTime=clip=>finite(clip.start??0)&&Number(clip.start??0)>=0&&finite(clip.duration)&&Number(clip.duration)>0;
  const end=clip=>Number(clip.start??0)+Number(clip.duration);
  const videoEnd=project=>Math.max(0,...enabled(project).filter(clip=>clip.track==='video'&&validTime(clip)).map(end));
  const sceneFor=(project,id)=>(project.scenes||[]).find(scene=>scene.id===id);
  const clipFor=(project,id)=>(project.clips||[]).find(clip=>clip.id===id);

  function validateIssue(raw,project){
    if(!object(raw)||Object.keys(raw).some(key=>!issueFields.has(key)))throw error(400,'审片问题包含未知字段。');
    if(!Object.hasOwn(STAGES,raw.stage))throw error(400,'请选择问题需要返回的制作阶段。');
    if(!['must_fix','note'].includes(raw.severity))throw error(400,'请选择必须修改或审阅备注。');
    const result={stage:raw.stage,severity:raw.severity,message:clean(raw.message,'问题描述')};
    for(const field of ['scene_id','clip_id'])if(raw[field]!==undefined&&raw[field]!==null&&raw[field]!==''){
      result[field]=clean(raw[field],field==='scene_id'?'镜头 ID':'片段 ID',128);
      if(!(field==='scene_id'?sceneFor(project,result[field]):clipFor(project,result[field])))throw error(400,field==='scene_id'?'该镜头不属于当前作品。':'该片段不属于当前剪辑。');
    }
    const clip=result.clip_id&&clipFor(project,result.clip_id);
    if(clip?.scene_id&&result.scene_id&&clip.scene_id!==result.scene_id)throw error(400,'片段与镜头的定位不一致。');
    if(clip?.scene_id&&!result.scene_id)result.scene_id=clip.scene_id;
    if(raw.time_seconds!==undefined&&raw.time_seconds!==null&&raw.time_seconds!==''){
      const time=raw.time_seconds,duration=videoEnd(project);
      if(typeof time!=='number'||!Number.isFinite(time)||time<0||duration<=0||time>duration+.001)throw error(400,'时间码须在当前视频剪辑范围内。');
      if(clip&&(!validTime(clip)||time<Number(clip.start??0)-.001||time>end(clip)+.001))throw error(400,'时间码不在所选片段内。');
      result.time_seconds=Math.round(time*1000)/1000;
    }
    return result;
  }

  function sceneInput(scene){
    if(!scene)return null;
    return Object.fromEntries(['id','actor_id','text','visible_actor_ids','direction','prompt','planned_duration','blocking','interaction','shot_size','beat','setup','payoff','scene_cut','continuity'].map(key=>[key,scene[key]]));
  }
  const clipInput=clip=>clip?Object.fromEntries(Object.entries(clip).filter(([key])=>!['created_at','updated_at'].includes(key))):null;
  const liveBeat=(project,scene)=>{
    const line=scene?.direction?.line,beats=project.script?.story_design?.beats;
    return Number.isInteger(line)&&Array.isArray(beats)?beats.find(beat=>beat.line===line):undefined;
  };
  function input(project,issue){
    const settings=project.settings||{},scene=issue.scene_id?sceneFor(project,issue.scene_id):null,clip=issue.clip_id?clipFor(project,issue.clip_id):null;
    const creativeSettings=Object.fromEntries(['production_brief','planned_duration','content_type','content_region','opening_strategy','ending_strategy','narrative_style','editorial_brief'].filter(key=>settings[key]!==undefined).map(key=>[key,settings[key]]));
    const story={name:project.name,topic_id:project.topic_id||null,format:project.format,settings:creativeSettings};
    if(issue.stage==='topic')return story;
    const beat=liveBeat(project,scene);
    if(issue.stage==='script')return scene?{scene_id:scene.id,text:scene.text,actor_id:scene.actor_id,format:project.format,content_type:settings.content_type,...(beat?{story_beat:beat}:{})}:{...story,script:project.script};
    const cast=new Set(scene?[scene.actor_id,...(scene.visible_actor_ids||scene.direction?.visible_actor_ids||[])]:[]);
    const visuals=Object.fromEntries(Object.entries(settings.actor_visual_snapshots||{}).filter(([id])=>!scene||cast.has(id)));
    // The beat sheet can change after scene_directions were first generated.
    // Follow the same current line mapping that drives the paid shot prompt;
    // an old scene.direction.story_beat snapshot is not the current intent.
    const directedInput=entry=>{const currentBeat=liveBeat(project,entry);return {...sceneInput(entry),...(currentBeat?{story_beat:currentBeat}:{})};};
    const board={scenes:scene?[directedInput(scene)]:(project.scenes||[]).map(directedInput),width:project.width,height:project.height,format:project.format,narrative_style:settings.narrative_style,visuals};
    if(issue.stage==='storyboard')return board;
    const media=entry=>({scene_id:entry?.id,asset_id:entry?.video_asset_id||entry?.asset_id,active_take_id:entry?.active_take_id,media_stale:entry?.media_stale});
    if(issue.stage==='generate')return {...board,media:scene?[media(scene)]:(project.scenes||[]).map(media)};
    const clips=issue.clip_id?[clipInput(clip)]:issue.scene_id?(project.clips||[]).filter(item=>item.scene_id===issue.scene_id).map(clipInput):(project.clips||[]).map(clipInput);
    const windows=clip?[clip]:issue.scene_id?(project.clips||[]).filter(item=>item.track==='video'&&item.scene_id===issue.scene_id):[];
    const overlays=windows.length?(project.clips||[]).filter(item=>item.enabled!==false&&
      (item.track!=='text'||settings.auto_caption!==false)&&
      (item.track!=='audio'||Number(item.volume??1)>0)&&
      windows.some(window=>item.id!==window.id&&Number(item.start??0)<end(window)&&end(item)>Number(window.start??0))).map(clipInput):[];
    const scoped=Boolean(issue.clip_id||issue.scene_id),sceneId=issue.scene_id||clip?.scene_id,firstSceneId=project.scenes?.[0]?.id;
    const localEffects=(settings.effects_plan?.scenes||[]).filter(item=>!scoped||item.scene_id===sceneId).map(item=>({scene_id:item.scene_id,effects:item.effects}));
    // A note on the second shot should not reopen because a first-shot-only
    // effect brief changed. Shared presentation choices still affect all clips.
    // The old stamp cannot change the rendered picture, even on restored drafts.
    const presentation={brand_mark:false,...Object.fromEntries(['auto_caption','show_title','subtitle_size','subtitle_color','subtitle_y','effects_style'].map(key=>[key,settings[key]])),...(!scoped||sceneId===firstSceneId?{effects_brief:settings.effects_brief}:{}),local_effects:localEffects};
    return {clips,overlays,width:project.width,height:project.height,fps:project.fps,settings:presentation};
  }
  async function signature(project,issue){
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stable(input(project,issue))));
    return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
  }
  async function createIssue(raw,project,{id,now}={}){
    const issue=validateIssue(raw,project),stamp=now||new Date().toISOString();
    if(typeof id!=='string'||!id||id.length>128)throw error(400,'审片问题缺少有效 ID。');
    return {...issue,id,status:'open',project_revision:project.revision,created_at:stamp,updated_at:stamp,_anchor_signature:await signature(project,issue)};
  }
  async function transitionIssue(issue,action,options={},project,{now}={}){
    if(!object(issue)||!issue.id)throw error(404,'审片问题不存在。');
    if(!['resolve','reopen'].includes(action))throw error(400,'问题操作无效。');
    if(!object(options)||Object.keys(options).some(key=>key!=='resolution'))throw error(400,'问题操作包含未知字段。');
    const next={...issue,updated_at:now||new Date().toISOString()};
    if(action==='resolve'){
      next.resolution=clean(options.resolution,'处理说明');next.status='resolved';next.resolved_at=next.updated_at;
      next.resolved_revision=project.revision;next._resolved_signature=await signature(project,issue);
    }else{
      if(options.resolution!==undefined&&options.resolution!=='')throw error(400,'重新打开问题无需提交处理说明。');
      next.status='open';delete next.resolved_at;delete next.resolved_revision;delete next._resolved_signature;
    }
    return next;
  }
  async function projectIssues(project,issues=[]){
    if(!Array.isArray(issues))throw error(400,'审片问题记录格式无效。');
    return Promise.all(issues.map(async issue=>{
      if(!object(issue)||typeof issue.id!=='string')throw error(400,'审片问题记录格式无效。');
      const fields=['id','stage','scene_id','clip_id','time_seconds','severity','message','status','project_revision','created_at','updated_at','resolution','resolved_at','resolved_revision'];
      const result=Object.fromEntries(fields.filter(key=>issue[key]!==undefined).map(key=>[key,issue[key]]));
      result.anchor_missing=Boolean(issue.scene_id&&!sceneFor(project,issue.scene_id)||issue.clip_id&&!clipFor(project,issue.clip_id)||issue.time_seconds!==undefined&&issue.time_seconds>videoEnd(project)+.001);
      result.display_status=issue.status==='resolved'?(issue._resolved_signature&&issue._resolved_signature===await signature(project,issue)?'resolved':'needs_recheck'):'open';
      return result;
    }));
  }

  function deliveryDirection(project,visible,clips,assetMap,known,add,locate){
    const summary=CloudStoryCraft.directorPlan(project)?.summary;
    if(!summary)return null;
    const scenes=project.scenes,byScene=new Map(scenes.map((s,i)=>[s.id,i]));
    const actual=visible.filter(c=>{
      const scene=scenes[byScene.get(c.scene_id)];
      return scene&&c.asset_id&&(known?assetMap.get(c.asset_id)?.kind==='video':scene.generated_video&&c.asset_id===(scene.video_asset_id||scene.asset_id));
    });
    const parts=summary.parts.map(part=>{
      const first=scenes[part.first-1],clip=actual.find(c=>c.scene_id===first.id);
      // Offsets are exact timeline positions when there is a real cut. The
      // internal edit points of a generated one-take video are unknown.
      return clip?{...part,...locate(clip)}:part;
    });
    if(project.settings?.generation_scope==='scenes'&&actual.length===scenes.length&&
       new Set(actual.map(c=>c.scene_id)).size===scenes.length){
      const reversed=actual.find((c,i)=>i>0&&byScene.get(c.scene_id)<byScene.get(actual[i-1].scene_id));
      if(reversed)add('DELIVERY_SCENE_ORDER','warning','剪辑中的对白顺序与分镜不同。','若有意倒叙请保留。回放这个切点，确认提问、回应和证据仍能衔接。',locate(reversed));
    }
    // A music bed does not prove a dialogue track is audible. Only identify
    // a mute on an originally voiced, uniquely placed shot, never a missing
    // audio event inferred from script duration or an unverified waveform.
    const audible=c=>Number(c.volume??(c.track==='audio'?1:0))>0&&assetMap.get(c.asset_id)?.has_audio!==false;
    for(const clip of actual){
      const scene=scenes[byScene.get(clip.scene_id)];
      const native=clip.native_audio===true||assetMap.get(clip.asset_id)?.pipeline_audio==='native_happywan';
      if(!scene.text||!native||audible(clip)||actual.some(c=>c!==clip&&c.scene_id===scene.id))continue;
      if(clips.some(c=>c.track==='audio'&&c.scene_id===scene.id&&validTime(c)&&audible(c)&&
        Number(c.start??0)<end(clip)&&end(c)>Number(clip.start??0)))continue;
      add('DELIVERY_DIALOGUE_MUTED','warning','这一镜的原声被静音或没有可用声轨。','回放本句，检查是否已换用配音。若只听到背景音乐，请恢复原声。',locate(clip));
    }
    return {...summary,parts};
  }
  async function report(project,{assets,issues=[]}={}){
    const checks=[],clips=enabled(project),videos=clips.filter(clip=>clip.track==='video'),scenes=project.scenes||[],metadataKnown=Array.isArray(assets),assetMap=new Map((assets||[]).map(asset=>[asset.id,asset]));
    const fps=finite(project.fps)&&Number(project.fps)>0?Number(project.fps):25,tolerance=Math.max(.025,1/fps)+.001;
    const duration=Math.max(0,...clips.filter(validTime).map(end)),videoDuration=videoEnd(project),visibleVideos=videos.filter(validTime).slice().sort((a,b)=>Number(a.start??0)-Number(b.start??0));
    const add=(code,level,message,suggestion,where={})=>checks.push({code,level,message,suggestion,stage:'edit',...where});
    const locate=clip=>({clip_id:clip.id,...(clip.scene_id?{scene_id:clip.scene_id}:{}),...(validTime(clip)?{time_seconds:Number(clip.start??0)}:{})});
    if(!videos.length)add('DELIVERY_NO_VIDEO','error','当前剪辑还没有启用的视频片段。','先完成镜头制作，再把实际视频加入剪辑。',{stage:'generate'});
    for(const clip of clips){
      if(!validTime(clip))add('DELIVERY_CLIP_TIME','error','片段的起点或时长无效。','重新设置该片段的起点和使用时长。',locate(clip));
      if(clip.track!=='video'&&clip.track!=='audio')continue;
      const asset=assetMap.get(clip.asset_id);
      if(metadataKnown&&!asset)add('DELIVERY_MISSING_MEDIA','error','片段引用的素材不存在。','重新选择已保存的素材；不要重新提交尚未确认失败的生成任务。',{...locate(clip),stage:'generate'});
      else if(metadataKnown&&clip.track==='video'&&asset.kind!=='video')add('DELIVERY_PLACEHOLDER','error','视频轨仍在使用人物参考图片或其他占位素材。','生成或选择实际视频后再确认成片。',{...locate(clip),stage:'generate'});
      else if(metadataKnown&&clip.track==='audio'&&!['audio','video'].includes(asset.kind))add('DELIVERY_AUDIO_KIND','error','声音轨引用的素材不是音频或视频。','为声音轨选择可播放的音频素材。',locate(clip));
      const offset=Number(clip.in??clip.trim_start??0);
      if(!Number.isFinite(offset)||offset<0)add('DELIVERY_SOURCE_OFFSET','error','源片起点无效。','将源片起点设置在源素材时长内。',locate(clip));
      else if(asset&&['video','audio'].includes(asset.kind)&&finite(asset.duration)&&Number(asset.duration)>0&&validTime(clip)&&offset+Number(clip.duration)>Number(asset.duration)+tolerance)add('DELIVERY_SOURCE_OVERRUN','error','使用时长加源片起点超过了源素材长度。','缩短当前片段，或将源片起点向前调整，避免尾部定格或声音中断。',locate(clip));
      if(clip.track==='video'&&(clip.stale||sceneFor(project,clip.scene_id)?.media_stale))add('DELIVERY_STALE_SHOT','error','这段画面对应的镜头内容已修改。','只重做这个镜头，或选回与当前输入匹配的素材版本。',{...locate(clip),stage:'generate'});
    }
    const direction=deliveryDirection(project,visibleVideos,clips,assetMap,metadataKnown,add,locate);
    if(Number(project.settings?.story_workflow_version)>=2)for(const scene of scenes){
      const whole=project.settings?.happywan_output_asset_id;
      const used=videos.filter(clip=>clip.scene_id===scene.id||
        (whole&&clip.asset_id===whole&&scene.generated_video&&scene.asset_id===whole));
      const actual=metadataKnown?used.some(clip=>assetMap.get(clip.asset_id)?.kind==='video'):used.some(clip=>clip.asset_id&&clip.asset_id===(scene.video_asset_id||scene.asset_id)&&scene.generated_video);
      if(!scene.generated_video&&!actual)add('DELIVERY_SHOT_PENDING','error',`“${scene.title||'此镜头'}”尚未制作成视频。`,'先完成该镜头，或明确从分镜和剪辑中移除不再需要的内容。',{stage:'generate',scene_id:scene.id});
      else if(!used.length)add('DELIVERY_SCENE_OMITTED','warning',`“${scene.title||'此镜头'}”未出现在当前剪辑中。`,'确认这是有意删去的内容，并检查铺垫或结尾是否因此缺失。',{stage:'edit',scene_id:scene.id});
    }
    let covered=0;
    for(const clip of visibleVideos){
      const start=Number(clip.start??0);
      if(start>covered+tolerance)add('DELIVERY_PICTURE_GAP','warning',`${covered.toFixed(2)}–${start.toFixed(2)} 秒没有视频画面。`,'若不是有意留黑，请前移片段或补入画面。',{...locate(clip),time_seconds:covered});
      else if(start<covered-tolerance)add('DELIVERY_PICTURE_OVERLAP','warning','这段视频与前一段画面在时间上重叠。','当前渲染会采用较晚开始的画面，请确认遮盖或裁短是有意安排。',locate(clip));
      covered=Math.max(covered,end(clip));
    }
    if(videoDuration>0&&duration>videoDuration+tolerance)add('DELIVERY_PICTURE_TAIL','warning','声音、文字或效果轨延伸到了最后一个视频画面之后。','缩短尾部轨道或补齐画面，避免成片末尾只剩黑底。',{time_seconds:videoDuration});
    const captions=project.settings?.auto_caption===false?[]:clips.filter(clip=>clip.track==='text'&&validTime(clip)).slice().sort((a,b)=>Number(a.start??0)-Number(b.start??0));
    let captionEnd=0;
    for(const caption of captions){
      const where=locate(caption),start=Number(caption.start??0),text=String(caption.text||'').trim();
      if(end(caption)>videoDuration+tolerance)add('DELIVERY_CAPTION_OUTSIDE','error','字幕超出了当前视频画面范围。','对齐字幕起点与结束时间，再确认成片。',where);
      if(start<captionEnd-tolerance)add('DELIVERY_CAPTION_OVERLAP','warning','此字幕与上一条字幕重叠。','当前渲染只显示较晚开始的一条，请核对是否漏字或提前切换。',where);
      captionEnd=Math.max(captionEnd,end(caption));
      if(!text)add('DELIVERY_CAPTION_EMPTY','warning','启用的字幕片段没有文字。','补入字幕文字或关闭这个空片段。',where);
      if(caption.timing_source==='script_estimate')add('DELIVERY_CAPTION_ESTIMATED','warning','这条字幕时间仍是按剧本估算的草稿。','对照实际声音校准文字起止时间。',where);
      const chars=Array.from(text.replace(/[\s\p{P}\p{S}]/gu,'')).length;
      if(chars/Number(caption.duration)>9)add('DELIVERY_CAPTION_DENSE','warning',`这条字幕每秒约 ${Math.round(chars/Number(caption.duration))} 字，可能来不及阅读。`,'这是可读性提示，请看片后延长显示、拆句或精简文字。',where);
    }
    if(metadataKnown&&videos.length){
      const audible=clips.some(clip=>{const asset=assetMap.get(clip.asset_id);return Number(clip.volume??(clip.track==='audio'?1:0))>0&&(clip.track==='audio'&&['audio','video'].includes(asset?.kind)||clip.track==='video'&&asset?.kind==='video'&&asset.has_audio===true&&(clip.native_audio===true||asset.pipeline_audio==='native_happywan'));});
      if(!audible)add('DELIVERY_NO_AUDIBLE_MEDIA','warning','当前没有检测到启用的素材声轨。','若本片需要对白，请检查原声音量；有意静默的段落可保留。',{stage:'edit'});
    }
    const projected=await projectIssues(project,issues);
    for(const issue of projected.filter(item=>item.display_status!=='resolved'))add(issue.display_status==='needs_recheck'?'DELIVERY_ISSUE_RECHECK':'DELIVERY_ISSUE_OPEN',issue.severity==='must_fix'?'error':'warning',issue.message,issue.display_status==='needs_recheck'?'相关内容又有修改，请复看后重新填写处理结论。':'按定位返回对应阶段修改，再填写处理说明。',{stage:issue.stage,issue_id:issue.id,...(issue.scene_id?{scene_id:issue.scene_id}:{}),...(issue.clip_id?{clip_id:issue.clip_id}:{}),...(issue.time_seconds!==undefined?{time_seconds:issue.time_seconds}:{})});
    const blocking=checks.filter(item=>item.level==='error').length,warnings=checks.filter(item=>item.level==='warning').length,openMustFix=projected.filter(item=>item.severity==='must_fix'&&item.display_status!=='resolved').length;
    return {version:1,findings:checks,...(direction?{direction}:{}),summary:{blocking,warnings,open_must_fix:openMustFix,blocking_count:blocking,warning_count:warnings,open_issues:projected.filter(item=>item.display_status==='open').length,needs_recheck:projected.filter(item=>item.display_status==='needs_recheck').length,must_fix_count:openMustFix},duration_seconds:duration,video_duration_seconds:videoDuration,assets_checked:metadataKnown,ready_for_final:!blocking,forecast:false,note:'这里只检查工程引用与审片记录。人物、表演、口型和故事感染力仍需实际看片。'};
  }
  return {STAGES,validateIssue,createIssue,transitionIssue,projectIssues,report};
})();

import { CloudStoryCraft } from './story-craft.js';
import { CloudMarket } from './market.js';
import { CloudProductionReview } from './production-review.js';

// Review decisions describe an exact creative input, independently of media and
// timeline revisions. A successful generation never silently approves a story.
export const CloudWorkflow = (() => {
  const enabled = project => Number(project?.settings?.story_workflow_version) >= 2;
  const stable = value => JSON.stringify((function order(item) {
    return Array.isArray(item) ? item.map(order) : item && typeof item === 'object'
      ? Object.fromEntries(Object.keys(item).sort().filter(key => item[key] !== undefined).map(key => [key, order(item[key])])) : item;
  })(value));
  const sceneInput = scene => ({
    id:scene.id, actor_id:scene.actor_id, text:scene.text || '',
    visible_actor_ids:scene.visible_actor_ids || scene.direction?.visible_actor_ids || [scene.actor_id],
    direction:scene.direction || null, prompt:scene.prompt || '',
    planned_duration:Number(scene.planned_duration ?? scene.happywan_planned_duration ?? scene.duration) || 0,
    ...Object.fromEntries(['blocking','interaction','shot_size','beat','setup','payoff','scene_cut','continuity'].map(key => [key, scene[key]]))
  });
  const sceneSignature = scene => stable(sceneInput(scene));
  const mediaInput = (scene,project) => {
    const settings=project.settings || {},cast=new Set([scene.actor_id,...(scene.visible_actor_ids || scene.direction?.visible_actor_ids || [])]),beat=project.script?.story_design?.beats?.find(item=>item.line===scene.direction?.line);
    return {scene:sceneInput(scene),format:project.format,width:project.width,height:project.height,
      ...(settings.delivery_style?{delivery_style:settings.delivery_style}:{}),
      ...(scene.reference_asset_ids?.length?{reference_asset_ids:scene.reference_asset_ids}:{}),
      ...(settings.actor_voice_overrides?.[scene.actor_id]?{voice:settings.actor_voice_overrides[scene.actor_id]}:{}),
      ...(Object.entries(settings.actor_performance_overrides||{}).some(([id])=>cast.has(id))?{performance:Object.fromEntries(Object.entries(settings.actor_performance_overrides).filter(([id])=>cast.has(id)))}:{}),
      style:settings.narrative_style || 'grounded',effects_style:settings.effects_style || 'auto',...(beat?{story_beat:beat}:{}),
      effects_brief:project.scenes?.[0]?.id===scene.id?(settings.effects_brief || ''):'',
      visuals:Object.fromEntries(Object.entries(settings.actor_visual_snapshots || {}).filter(([id])=>cast.has(id)))};
  };
  const mediaSignature = (scene,project) => stable(mediaInput(scene,project));
  function input(project, stage) {
    const settings=project.settings || {}, script=project.script || {};
    const story={name:project.name,format:project.format,topic_id:project.topic_id || null,
      settings:{...Object.fromEntries(['production_brief','business_goal','planned_duration','presenter_actor_id','content_type','content_region','opening_strategy','ending_strategy','narrative_style'].map(key => [key, settings[key]])),...(settings.editorial_brief?{editorial_brief:settings.editorial_brief}:{})},
      script:Object.fromEntries(['title','hook','body','cta','source_ids','story_design','casting'].map(key => [key, script[key]]))};
    if(stage==='script')return story;
    const cast=new Set((project.scenes||[]).flatMap(scene=>[scene.actor_id,...(scene.visible_actor_ids||scene.direction?.visible_actor_ids||[])]));
    const board={story,scenes:(project.scenes || []).map(sceneInput),width:project.width,height:project.height,
      effects:{style:settings.effects_style || 'auto',brief:settings.effects_brief || ''},
      visuals:Object.fromEntries(Object.entries(settings.actor_visual_snapshots||{}).filter(([id])=>cast.has(id)))};
    if(stage==='storyboard')return board;
    return {board,width:project.width,height:project.height,fps:project.fps,clips:project.clips || [],
      settings:Object.fromEntries(Object.entries(settings).filter(([key]) => !['theme','safe_area','timeline_zoom','playhead','library_collapsed','series','series_version'].includes(key)))};
  }
  async function fingerprint(project,stage) {
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stable(input(project,stage))));
    return Array.from(new Uint8Array(bytes),byte => byte.toString(16).padStart(2,'0')).join('');
  }
  function quality(project) {
    const report=CloudStoryCraft.quality(project) || {};
    const findings=(report.findings || report.checks || []).map(item => ({...item,level:item.level || item.severity || 'warning'}));
    for(const [index,scene] of (project.scenes || []).entries())if(scene.media_stale)findings.push({level:'warning',code:'SHOT_MEDIA_STALE',scene_id:scene.id,message:`镜头 ${index+1} 的画面来自上一稿，请重新生成或明确选用匹配版本。`,evidence:scene.text,suggestion:'只重做此镜头，其余已通过镜头保留。'});
    const plan=CloudMarket.plan?.(project);
    return {...report,...(plan?{plan}:{}),findings,probability:null,note:'结构检查与人工导演审阅分开记录；不代表真实观看效果或爆款概率。'};
  }
  async function describe(project) {
    const approvals=project.workflow?.approvals || {}, stages={};
    for(const stage of ['script','storyboard','final']) {
      const ready=stage==='script' ? Boolean([project.script?.hook,project.script?.body,project.script?.cta].some(Boolean) || project.scenes?.length)
        : stage==='storyboard' ? Boolean(project.scenes?.length) : Boolean(project.clips?.some(clip => clip.track==='video' && clip.enabled!==false));
      const decision=approvals[stage], matches=decision?.fingerprint===await fingerprint(project,stage);
      stages[stage]={status:!ready?'empty':decision?.status==='approved'?(matches?'approved':'stale'):'pending',approved_at:matches?decision?.approved_at:null,note:decision?.note || '',...(decision?.mode?{mode:decision.mode}:{})};
    }
    if(project.settings?.script_needs_rewrite){stages.script.status='stale';stages.storyboard.status='stale';stages.final.status='stale';}
    if(stages.script.status!=='approved' && stages.storyboard.status==='approved')stages.storyboard.status='stale';
    if((stages.storyboard.status!=='approved' || project.scenes?.some(scene => scene.media_stale)) && stages.final.status==='approved')stages.final.status='stale';
    return {version:2,approvals,stages,quality:quality(project)};
  }
  async function enrich(project){return enabled(project)?{...project,workflow:await describe(project)}:project;}
  async function requireApproved(project,stage='storyboard') {
    if(!enabled(project))return;
    const workflow=await describe(project),required=stage==='script'?['script']:['script','storyboard'];
    if(required.some(key => workflow.stages[key].status!=='approved'))throw Object.assign(new Error('请先审阅并通过当前剧本与分镜，再开始收费配音或镜头生成。修改内容后需要重新审阅对应阶段。'),{status:409});
  }
  function reconcile(current,next) {
    if(!enabled(next))return next;
    const previous=new Map((current.scenes || []).map(scene => [scene.id,scene]));
    next.scenes=(next.scenes || []).map(scene => {
      const old=previous.get(scene.id);
      if(!old)return scene;
      const changed=mediaSignature(old,current)!==mediaSignature(scene,next),sameVideo=(scene.video_asset_id || scene.asset_id)===(old.video_asset_id || old.asset_id);
      return changed && sameVideo && (old.generated_video || old.video_asset_id) ? {...scene,media_stale:true} : scene;
    });
    return next;
  }
  const productionReport=(project,context)=>CloudProductionReview.report(project,context);
  return {enabled,stable,sceneInput,sceneSignature,mediaSignature,fingerprint,quality,describe,enrich,requireApproved,reconcile,productionReport};
})();

import { CloudStoryCraft } from './story-craft.js';

// Legacy drafts retain their original fixed bookends. Version 2 keeps brand
// identity while allowing each story to earn its own opening and ending.
export const CloudBranding = (() => {
  const intro = '大家好，我是小都。';
  const outro = '关注小都，企业经营不迷路。';
  const legacyIntro = '我是小都，这里是小都说财税。';
  const normalize = value => String(value || '').trim().replace(/^【[^】]*】\s*/, '').replace(/^(?:小都|xiaodu)[：:]\s*/i, '').replace(/[\s，,。.!！?？；;：:]/g, '');
  const role = scene => scene?.brand_role === 'intro' || scene?.brand_role === 'outro' ? scene.brand_role : normalize(scene?.text) === normalize(intro) || normalize(scene?.text) === normalize(legacyIntro) ? 'intro' : normalize(scene?.text) === normalize(outro) ? 'outro' : null;
  const isB = project => project?.settings?.video_engine === 'happywan' && project?.settings?.happywan_mode === 'audio_track';
  // Ignore retired overlay switches from saved work and earlier clients.
  // Keep legacy spoken dialogue, clothing on reference actors and normal captions.
  const retiredFlags=Object.freeze(['brand_ai_label','brand_mark','brand_motto']);
  const retiredFlag=key=>retiredFlags.includes(key);
  // Discard only overlay instructions in visual notes. Never run this over
  // dialogue, caption tracks or media: those remain the author's own content.
  const overlay=/角标|(?:[左右上下四]角|画面|叠加|贴上|加上|添加|显示|印上|视频|整片|全程|常驻).{0,18}(?:水印|小字|logo|署名|台标)|(?:logo|品牌|蓝色)\s*(?:小尺寸|小)?(?:署名|短句|卡|水印)|AI\s*(?:情景|场景|数字人|动漫|剧情|模拟|虚拟人物)?\s*(?:演绎|生成(?:内容)?|合成|制作)|^(?:水印|台标|品牌署名|watermark)/iu;
  function cleanVisual(value) {
    return String(value??'').split(/(?<=[。！？；，,;!?\n])/u)
      .filter(part=>!overlay.test(part.trim())).join('').trim();
  }
  function presentation(project) {
    if(project.settings && retiredFlags.some(key=>project.settings[key]===true)){
      project.settings={...project.settings};
      for(const key of retiredFlags)if(project.settings[key]===true)project.settings[key]=false;
    }
    return project;
  }
  function activate(project) {
    presentation(project);
    if (CloudStoryCraft.modern(project)) {
      project.settings = {...project.settings, brand_bookends:false, brand_bookends_version:2};
      return project;
    }
    project.settings = { ...project.settings, brand_bookends:true, brand_bookends_version:1 };
    return project;
  }
  function script(input = {}, project = {}) {
    const body = Array.isArray(input.body) ? input.body.map(item => typeof item === 'object' ? item.text || '' : item).join('\n') : input.body;
    const lines = [input.hook, body, input.cta].filter(Boolean).join('\n').split(/[\r\n]+/).map(line => line.trim()).filter(Boolean).filter(line => !role({text:line}));
    if (CloudStoryCraft.modern(project)) {
      const spoken=[];
      for (const line of lines) if (!spoken.length || spoken[spoken.length-1]!==line) spoken.push(line);
      return {...input, hook:'', body:spoken.join('\n'), cta:'', story_workflow_version:2, brand_bookends_version:2};
    }
    return {...input, hook:`小都：${intro}`, body:lines.join('\n'), cta:`小都：${outro}`, brand_bookends_version:1};
  }
  function snapshotVisuals(project, ctx, actorIds = []) {
    const ids = new Set([...(project.settings?.brand_profile_version==='company-v1'?[]:['xiaodu']), ...actorIds, ...(project.scenes || []).flatMap(scene => [scene.actor_id,...CloudStoryCraft.visibleIds(scene)]), ...(project.settings?.actor_ids || [])]);
    const snapshots = {};
    for (const actor of ctx.actors || []) if (ids.has(actor.id)) snapshots[actor.id] = {portrait_asset_id:actor.portrait_asset_id || `portrait_${actor.id}`, visual_version_id:actor.active_visual_version_id || null, look:actor.look || ''};
    project.settings = {...project.settings, actor_visual_snapshots:snapshots};
    return project;
  }
  function retainVisuals(project, actorIds = []) {
    // Candidate snapshots belong to an in-flight planning draft. Only actors
    // actually used by the generated script/scenes enter the saved project.
    const ids = [...new Set([...(project.settings?.brand_profile_version==='company-v1'?[]:['xiaodu']), ...actorIds].filter(Boolean))];
    const snapshots = Object.fromEntries(Object.entries(project.settings?.actor_visual_snapshots || {}).filter(([id]) => ids.includes(id)));
    project.settings = {...project.settings, cast_actor_ids:ids, actor_visual_snapshots:snapshots};
    return project;
  }
  function ensure(project, ctx = {}, {scenes = true, snapshot = false, actorIds = []} = {}) {
    presentation(project);
    if (!isB(project)) return project;
    activate(project);
    if (snapshot) {
      const reviewed=CloudStoryCraft.modern(project)&&scenes?project.settings?.actor_visual_snapshots:null;
      snapshotVisuals(project, ctx, actorIds);
      if(reviewed)project.settings.actor_visual_snapshots={...project.settings.actor_visual_snapshots,...reviewed};
    }
    if (!scenes || !project.scenes?.length) return project;
    if (CloudStoryCraft.modern(project)) {
      const story=project.scenes.filter(scene=>!['intro','outro'].includes(scene.brand_role));
      const removedLegacyBookends=story.length!==project.scenes.length;
      const limit=CloudStoryCraft.flexibleDrama(project)||CloudStoryCraft.replay(project)?60:10;
      if(story.length>limit)throw Object.assign(new Error(limit===60?'每部短剧最多 60 个分镜。':'每段制作最多 10 段对白，请分段安排。'),{status:400});
      project.scenes=story.map(scene=>{const next={...scene};delete next.brand_role;delete next.brand_bookends_version;return next;});
      if(snapshot)for(const scene of project.scenes)if(!scene.generated_video)scene.asset_id=project.settings.actor_visual_snapshots?.[scene.actor_id]?.portrait_asset_id||scene.asset_id;
      project.script={...(project.script||{}),...(removedLegacyBookends?{hook:'',body:project.scenes.map(scene=>`${(ctx.actors||[]).find(item=>item.id===scene.actor_id)?.name||scene.actor_id}：${scene.text}`).join('\n'),cta:''}:{}),story_workflow_version:2,brand_bookends_version:2};
      return project;
    }
    const actor = (ctx.actors || []).find(item => item.id === 'xiaodu');
    if (!actor) throw Object.assign(new Error('固定片头片尾需要小都角色，请先恢复该角色。'), {status:400});
    const existing = project.scenes, story = existing.filter(scene => !role(scene));
    if (story.length > 8) throw Object.assign(new Error('固定片头片尾占 2 段对白，正文最多 8 段；请合并相邻台词后制作。'), {status:400});
    if (snapshot) for (const scene of story) scene.asset_id = project.settings.actor_visual_snapshots?.[scene.actor_id]?.portrait_asset_id || scene.asset_id;
    const make = which => {
      const text = which === 'intro' ? intro : outro;
      const previous = existing.find(scene => role(scene) === which && scene.actor_id === 'xiaodu' && scene.text === text);
      // A candidate is only a reference here. The job layer rechecks its full
      // speech profile/fingerprint before allowing any paid-request cache hit.
      const cached = !previous?.audio_asset_id && (ctx.assets || []).filter(asset => asset.actor_id === 'xiaodu' && asset.text === text && asset.kind === 'audio' && asset.voice_profile && asset.voice_fingerprint).sort((a,b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0];
      const visual = project.settings?.actor_visual_snapshots?.xiaodu;
      return {...(previous || {}), ...(cached?{audio_asset_id:cached.id,audio_duration:cached.duration}:{}), id:previous?.id || `brand_${which}_${String(project.id).replace(/[^\w-]/g,'').slice(-80)}`, title:which === 'intro' ? '小都固定开场' : '小都固定片尾', actor_id:'xiaodu', text, caption:text, duration:Math.max(2.5, Number(previous?.duration) || Number(cached?.duration) + .24 || (which === 'intro' ? 3 : 4)), prompt:which === 'intro' ? '保留旧稿开场对白。小都面向镜头自然点头介绍，手势克制；保持参考外观与声音。' : '保留旧稿结束语。小都完整说完后自然收势，目光停留片刻；保持原场景与声音，不额外指向按钮或做促销手势。', asset_id:visual?.portrait_asset_id || actor.portrait_asset_id || previous?.asset_id || 'portrait_xiaodu', brand_role:which, brand_bookends_version:1};
    };
    project.scenes = [make('intro'), ...story, make('outro')];
    const metadata = project.script || {};
    project.script = {...metadata, hook:`小都：${intro}`, body:story.map(scene => `${(ctx.actors || []).find(item => item.id === scene.actor_id)?.name || scene.actor_id}：${scene.text}`).join('\n'), cta:`小都：${outro}`, brand_bookends_version:1};
    return project;
  }
  return {intro, outro, role, activate, script, ensure, snapshotVisuals, retainVisuals, presentation, retiredFlag, retiredFlags, cleanVisual};
})();

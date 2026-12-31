import { CloudPractical } from './practical.js';
import { CloudNoirCast } from './noir-cast.js';
import { CloudGuestCast } from './guest-cast.js';
import { CloudSeries } from './series.js';
import { CloudDB } from './db.js';
import { CloudJobs } from './jobs.js';
import { CloudEffects } from './effects.js';
import { CloudBranding } from './branding.js';
import { CloudAppearance } from './appearance.js';
import { CloudPerformance } from './performance.js';
import { BRAND_PROFILE } from './brand-profile.js';
import { CloudWorkflow } from './workflow.js';
import { CloudMarket } from './market.js';
import { CloudStoryCraft } from './story-craft.js';
import { CloudProductionReview } from './production-review.js';
import { CloudJobEvents } from './job-events.js';
import { DouyinReference } from './douyin-reference.js';
import { CloudInspiration } from './inspiration.js';
import { CloudPosts } from './posts.js';
import { CloudPlans } from './plans.js';
import { CloudDesks } from './desks.js';
import { CloudShelfViews } from './shelf-views.js';
import { CloudFilmPlace } from './film-place.js';
import { CloudReviewCuts } from './review-cuts.js';
import { CloudNoteSnapshots } from './note-snapshots.js';
import { CloudCuePicker } from './cue-picker.js';
import { CloudSourceCheck } from './source-check.js';
import { CloudSpeechEdit } from './speech-edit.js';
import { CloudOpenings } from './openings.js';
import { CloudRework } from './rework.js';
import { CloudReplay } from './replay.js';
import { CloudReferenceRead } from './reference-read.js';
import { CloudWorkspaceWriting } from './workspace-writing.js';
import { CloudScriptBoard } from './script-board.js';
import { cleanDouyinSummary } from '../web/douyin-data.js';

export const CloudAPI = (() => {
  const MAX_UPLOAD = 40 * 1024 * 1024;
  const MAX_JSON = 4 * 1024 * 1024;
  const FORMATS = new Set(['口播', '漫剧', '情景剧', '短剧', '小故事']);
  const PROJECT_FIELDS = new Set(['name', 'format', 'topic_id', 'width', 'height', 'fps', 'script', 'scenes', 'clips', 'settings']);
  const TRACKS = new Set(['video', 'text', 'audio', 'fx']);
  const MIME = { png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',avif:'image/avif',bmp:'image/bmp',mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4',aac:'audio/aac',ogg:'audio/ogg',flac:'audio/flac',mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm',mkv:'video/x-matroska',m4v:'video/mp4' };
  const fail = (status, message) => { throw CloudDB.error(status, message); };
  const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(publicData(data)), { status, headers: { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store', ...extra } });
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const allowed = (value, fields, message) => { if (!object(value) || Object.keys(value).some(key => !fields.has(key))) fail(400, message); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function publicData(value) {
    if (Array.isArray(value)) return value.map(publicData);
    if (object(value)) return Object.fromEntries(Object.entries(value).filter(([key]) => !key.startsWith('_') && !['path', 'api_key', 'token', 'secret', 'credentials'].includes(key)).map(([key, child]) => [key, CloudBranding.retiredFlag(key)?false:publicData(child)]));
    return value;
  }
  function publicPresentation(value) {
    if(Array.isArray(value))return value.map(publicPresentation);
    if(object(value))return Object.fromEntries(Object.entries(value)
      .filter(([key,child])=>!key.startsWith('_')&&(!['path','api_key','token','secret','credentials'].includes(key)||['api_key','token'].includes(key)&&child===''))
      .map(([key,child])=>[key,CloudBranding.retiredFlag(key)?false:publicPresentation(child)]));
    return value;
  }
  async function jobResponse(request,env,ctx) {
    const response=await CloudJobs.handle(request,env,ctx);
    if(!response?.headers.get('content-type')?.includes('application/json'))return response;
    // Delegated caption/recovery routes can return old project snapshots too.
    // Use the same effective public settings without rewriting their storage.
    const headers=new Headers(response.headers);headers.delete('content-length');
    // Keep intentional empty credential placeholders while also protecting
    // nested old snapshots and cancelled-job records at the public boundary.
    return new Response(JSON.stringify(publicPresentation(await response.json())),{status:response.status,statusText:response.statusText,headers});
  }
  function text(value, label, max = 100000, required = false) {
    if (typeof value !== 'string' || value.length > max || value.includes('\0') || (required && !value.trim())) fail(400, `${label}须为有效文本（最多 ${max} 字符）。`);
    return value;
  }
  function number(value, label, min, max, integer = false) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) fail(400, `${label}须在 ${min}–${max} 之间${integer ? '且为整数' : ''}。`);
    return value;
  }
  async function body(request) {
    if ((Number(request.headers.get('content-length')) || 0) > MAX_JSON) fail(413, '请求 JSON 过大。');
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > MAX_JSON) fail(413, '请求 JSON 过大。');
    try { const value = raw ? JSON.parse(raw) : {}; if (!object(value)) fail(400, '请求须为 JSON 对象。'); return value; }
    catch (error) { if (error.status) throw error; fail(400, 'JSON 格式无效。'); }
  }
  async function get(env, collection, id, includeDeleted = false) {
    const value = await CloudDB.get(env, collection, id);
    if (!value) fail(404, '记录不存在。');
    if (collection === 'projects' && value.deleted_at && !includeDeleted) fail(410, '作品已移入已删除，请先恢复后再操作。');
    return value;
  }
  const actorPresentation=actor=>actor.company_actor?{...actor,aliases:[],relationship:'',acting_profile:{trait:actor.performance||'',voice:actor.voice?.label||''}}:({...actor,aliases:CloudGuestCast.aliases(actor.id),relationship:CloudSeries.relationship(actor.id),acting_profile:CloudNoirCast.active(actor)?CloudNoirCast.profile(actor.id):CloudPerformance.profile(actor.id)});
  async function projectPresentation(env, project) {
    const [enriched,conversation,actors]=await Promise.all([CloudWorkflow.enrich(project),CloudDB.get(env,'conversation_metadata',project.id),CloudDB.list(env,'actors')]);
    return {...CloudJobs.withPerformance(enriched,actors),series_memory:await historyFor(env,project),...CloudDB.conversationFields(conversation)};
  }
  async function projectListPresentation(env, projects) {
    const conversations=new Map((await CloudDB.list(env,'conversation_metadata')).map(row=>[row.project_id||row.id,row]));
    return projects.map(project=>({...project,...CloudDB.conversationFields(conversations.get(project.id))}));
  }
  function refs(project) {
    return { actor_ids: new Set(project.actors.map(row => row.id)), asset_ids: new Set(project.assets.map(row => row.id)), image_asset_ids:new Set(project.assets.filter(row=>row.kind==='image').map(row=>row.id)) };
  }
  async function validateProject(env, patch, complete = false) {
    allowed(patch, PROJECT_FIELDS, '项目包含未知字段。');
    if ('name' in patch) text(patch.name, '项目名', 200, true);
    if ('format' in patch && !FORMATS.has(patch.format)) fail(400, '不支持的内容形式。');
    if ('topic_id' in patch && patch.topic_id != null) { text(patch.topic_id, '选题 ID', 128); if (patch.topic_id && !await CloudDB.get(env, 'topics', patch.topic_id)) fail(400, '所选选题不存在。'); }
    for (const key of ['width', 'height']) if (key in patch) { number(patch[key], key, 240, 1920, true); if (patch[key] % 2) fail(400, '视频宽高须为偶数。'); }
    if ('fps' in patch && ![24, 25, 30, 50, 60].includes(patch.fps)) fail(400, '帧率须为 24、25、30、50 或 60。');
    if (patch.width * patch.height > 8294400) fail(400, '画面不能超过 4K 像素数。');
    if ('script' in patch) {
      const script = patch.script;
      if (!object(script)) fail(400, '脚本须为对象。');
      for (const key of ['title', 'hook', 'body', 'cta', 'note']) if (key in script) text(script[key], `脚本 ${key}`, 50000);
      if ('summary' in script) {
        const summary=cleanDouyinSummary(script.summary,script);
        if(summary)script.summary=summary;else delete script.summary;
      }
      if (script.source_ids && (!Array.isArray(script.source_ids) || script.source_ids.length > 100 || script.source_ids.some(id => typeof id !== 'string' || id.length > 128))) fail(400, '脚本来源须为 ID 列表。');
      if (!['local', 'ai', 'manual'].includes(script.mode || 'local')) fail(400, '未知脚本来源。');
      if ('story_design' in script) script.story_design=CloudStoryCraft.design(script.story_design,{status:400});
      if ('casting' in script) {
        const casting=script.casting;
        if(!object(casting)||!['auto','manual'].includes(casting.mode)||casting.source!=='llm'||!Array.isArray(casting.actor_ids)||!casting.actor_ids.length||casting.actor_ids.length>10||new Set(casting.actor_ids).size!==casting.actor_ids.length||(env.XIAODU_USER?.role!=='user'&&!casting.actor_ids.includes('xiaodu')))fail(400,'脚本选角记录格式无效。');
        const ids=new Set((await CloudDB.list(env,'actors')).map(actor=>actor.id));
        if(casting.actor_ids.some(id=>typeof id!=='string'||!ids.has(id)))fail(400,'脚本选角引用了不存在的演员。');
        if(!Array.isArray(casting.reasons)||casting.reasons.length>10||casting.reasons.some(item=>!object(item)||!casting.actor_ids.includes(item.actor_id)||typeof item.reason!=='string'||item.reason.length>500)||'inferred' in casting&&typeof casting.inferred!=='boolean')fail(400,'脚本选角理由格式无效。');
      }
    }
    if ('settings' in patch) {
      const settings = patch.settings;
      if(env.XIAODU_USER?.role==='user'&&(settings?.series||settings?.comedy_mode==='duo'))fail(400,'此系列使用小都专属角色，请使用本公司的自由创作。');
      if (!object(settings) || Object.keys(settings).length > 50 || JSON.stringify(Object.fromEntries(Object.entries(settings).filter(([key])=>key!=='effects_plan'))).length > 10000) fail(400, '项目设置无效或过大。');
      if (settings.theme && !['dark', 'light', 'creator'].includes(settings.theme)) fail(400, '未知主题。');
      if ('director_mode' in settings&&!CloudMarket.validMode(settings.director_mode)) fail(400,'请选择已有创作方向。');
      if ('creator_mode' in settings && !['simple','advanced'].includes(settings.creator_mode)) fail(400,'创作模式须为 simple 或 advanced。');
      if ('business_goal' in settings) text(settings.business_goal,'视频目标',1000);
      if ('casting_mode' in settings && !['auto','manual'].includes(settings.casting_mode)) fail(400,'选角模式须为 auto 或 manual。');
      if ('story_workflow_version' in settings && settings.story_workflow_version!==2) fail(400,'导演工作台版本须为 2。');
      if ('editorial_brief' in settings) settings.editorial_brief=CloudStoryCraft.editorialBrief(settings.editorial_brief,{status:400});
      for(const [key,values] of Object.entries({opening_strategy:['auto','cold_open','question','brand_intro','none'],ending_strategy:['auto','payoff','cliffhanger','reflection','soft_cta','none'],narrative_style:['grounded','warm','dry_comedy','suspense','satire','documentary']}))if(key in settings&&!values.includes(settings[key]))fail(400,`${key} 设置无效。`);
      if ('delivery_style' in settings) validateDelivery(settings.delivery_style);
      if ('content_type' in settings && !['business_story','knowledge_explainer','practical_guide','brand_intro'].includes(settings.content_type)) fail(400,'请选择经营故事、实用图文、知识讲解或品牌介绍。');
      if ('content_region' in settings && !['national','shenzhen'].includes(settings.content_region)) fail(400,'内容适用范围须为全国或深圳。');
      if('comedy_mode' in settings&&settings.comedy_mode!=='duo')fail(400,'请选择双人反转喜剧。');
      if('practical_mode' in settings&&!CloudPractical.valid(settings.practical_mode))fail(400,'请选择办事指南、常见解惑或跟做教学。');
      if ('cast_actor_ids' in settings) {
        const ids=new Set((await CloudDB.list(env,'actors')).map(actor=>actor.id));
        if(!Array.isArray(settings.cast_actor_ids)||settings.cast_actor_ids.length>25||settings.cast_actor_ids.some(id=>typeof id!=='string'||!ids.has(id))||new Set(settings.cast_actor_ids).size!==settings.cast_actor_ids.length)fail(400,'手动参演名单包含未知或重复演员。');
      }
      if ('effects_style' in settings && !['auto','subtle','story','off'].includes(settings.effects_style)) fail(400, '未知的场景特效风格。');
      if ('effects_brief' in settings) text(settings.effects_brief, '特效要求', 1000);
      if ('subtitle_size' in settings) number(settings.subtitle_size, '字幕字号', 20, 100);
      if ('subtitle_y' in settings) number(settings.subtitle_y,'字幕位置',-1000,1000);
      if (['presenter_actor_id','actor_voice_overrides','actor_performance_overrides'].some(key=>key in settings)) {
        const actors=new Map((await CloudDB.list(env,'actors')).map(actor=>[actor.id,actor]));
        if('presenter_actor_id'in settings&&!actors.has(settings.presenter_actor_id))fail(400,'主讲人物不存在。');
        if('actor_voice_overrides'in settings){
          if(!object(settings.actor_voice_overrides)||Object.keys(settings.actor_voice_overrides).length>25)fail(400,'本片声音配置无效。');
          for(const[id,voice]of Object.entries(settings.actor_voice_overrides)){
            if(!actors.has(id))fail(400,'本片声音引用了未知人物。');allowed(voice,new Set(['label','voiceId','model','speed','volume','pitch']),'本片声音配置包含未知字段。');
            for(const key of ['label','voiceId','model'])if(key in voice)text(voice[key],'声音参数',200);
            for(const key of ['speed','volume'])if(key in voice)number(voice[key],'声音参数',.5,2);
            if('pitch'in voice)number(voice.pitch,'声音音调',-12,12);
          }
        }
        if('actor_performance_overrides'in settings){if(!object(settings.actor_performance_overrides)||Object.keys(settings.actor_performance_overrides).length>25)fail(400,'本片表演配置无效。');for(const[id,value]of Object.entries(settings.actor_performance_overrides)){if(!actors.has(id))fail(400,'本片表演引用了未知人物。');text(value,'表演要求',600);}}
      }
      if ('subtitle_color' in settings && !/^#[0-9a-f]{6}$/i.test(settings.subtitle_color)) fail(400, '字幕颜色须为六位十六进制颜色。');
      for (const flag of ['safe_area', 'auto_caption', ...CloudBranding.retiredFlags, 'show_title', 'library_collapsed', 'script_needs_rewrite']) if (flag in settings && typeof settings[flag] !== 'boolean') fail(400, `${flag} 须为布尔值。`);
    }
    let references;
    if ('scenes' in patch || 'clips' in patch) {
      const [actors, assets] = await Promise.all([CloudDB.list(env, 'actors'), CloudDB.list(env, 'assets')]);
      references = refs({ actors, assets });
    }
    for (const collection of ['scenes', 'clips']) {
      if (!(collection in patch)) continue;
      const values = patch[collection];
      if (!Array.isArray(values) || values.length > (collection === 'scenes' ? 60 : 240) || values.some(value => !object(value))) fail(400, `${collection} 内容过多或格式无效。`);
      const ids = new Set();
      for (const item of values) {
        text(item.id, '片段 ID', 128, true); if (ids.has(item.id)) fail(400, '片段 ID 重复。'); ids.add(item.id);
        for (const key of ['title', 'text', 'caption', 'prompt']) if (key in item) text(item[key], key, 20000);
        number(item.duration, '时长', .04, collection === 'scenes' ? 120 : 600);
        if (collection === 'scenes') {
          if('reference_asset_ids'in item&&(!Array.isArray(item.reference_asset_ids)||item.reference_asset_ids.length>4||new Set(item.reference_asset_ids).size!==item.reference_asset_ids.length||item.reference_asset_ids.some(id=>!references.image_asset_ids.has(id))))fail(400,'镜头参考须为最多四张现有图片。');
          if (!references.actor_ids.has(item.actor_id)) fail(400, '镜头引用了不存在的演员。');
          for(const source of [item,item.direction].filter(Boolean)) {
            if(!object(source))fail(400,'镜头调度须为对象。');
            if(source.visible_actor_ids!==undefined&&(!Array.isArray(source.visible_actor_ids)||source.visible_actor_ids.length>10||!source.visible_actor_ids.length||new Set(source.visible_actor_ids).size!==source.visible_actor_ids.length||source.visible_actor_ids.some(id=>!references.actor_ids.has(id))))fail(400,'同镜演员须为 1–10 位已存在且不重复的演员。');
            if(source.visible_actor_ids&&!source.visible_actor_ids.includes(item.actor_id))fail(400,'当前发言人须包含在本镜可见演员中。');
            for(const key of ['blocking','interaction','shot_size','beat','setup','payoff','continuity','setting','action','camera','effect_hint'])if(key in source)text(source[key],`镜头 ${key}`,3000);
            if('scene_cut' in source&&typeof source.scene_cut!=='boolean')fail(400,'换场标记须为布尔值。');
            if('emotion' in source&&!CloudPerformance.emotions.includes(source.emotion))fail(400,'请选择有效的表演情绪。');
            if('intensity' in source)number(source.intensity,'情绪强度',1,5,true);
            if('motivation' in source)text(source.motivation,'人物动机',100);
          }
        }
        else {
          if (!TRACKS.has(item.track)) fail(400, '未知轨道。');
          number(item.start ?? 0, '起始时间', 0, 600);
          if ((item.start || 0) + item.duration > 600.001) fail(400, '每个项目最多 10 分钟。');
          if ('volume' in item) number(item.volume, '音量', 0, 3);
          for (const key of ['in', 'out', 'trim_start']) if (key in item) number(item[key], '素材裁剪时间', 0, 86400);
          if ('scale' in item) number(item.scale, '缩放', .3, 3);
          if (item.font_size != null) number(item.font_size, '字幕字号', 20, 100);
          if ('color' in item && !/^#[0-9a-f]{6}$/i.test(item.color)) fail(400, '片段颜色无效。');
          for (const key of ['x', 'y']) if (key in item) number(item[key], '位置', -4096, 4096);
          if ('enabled' in item && typeof item.enabled !== 'boolean') fail(400, '轨道启用状态须为布尔值。');
        }
        for (const key of ['asset_id', 'audio_asset_id']) if (item[key] && !references.asset_ids.has(item[key])) fail(400, '分镜或片段引用了不存在的素材，请先导入素材。');
      }
      if (collection === 'scenes' && values.reduce((sum, value) => sum + value.duration, 0) > 600.001) fail(400, '每个项目最多 10 分钟。');
    }
    if (complete) { const ids = new Set((patch.scenes || []).map(row => row.id)); if ((patch.clips || []).some(row => row.scene_id && !ids.has(row.scene_id))) fail(400, '片段引用了不存在的分镜。'); }
    return patch;
  }
  const projectFields = value => Object.fromEntries(Object.entries(value).filter(([key]) => PROJECT_FIELDS.has(key)));
  function episodeFields(value){
    if(value===null)return null;
    allowed(value,new Set(['id','episode','parent_id','facts','threads','branch']),'系列设定包含未知字段。');
    if(!CloudSeries.find(value.id))fail(400,'请选择现有系列。');
    const {id,episode=1,parent_id=null,facts='',threads=''}=value;
    number(episode,'集数',1,99999,true);
    if(episode>1)text(parent_id,'前作编号',128,true);
    else if(parent_id!==null)fail(400,'首集不能指定前作。');
    if(value.branch!==undefined&&(id!=='fork'||!parent_id||!['A','B'].includes(value.branch)))fail(400,'请选择有效的前集结局。');
    return {id,episode,parent_id,...(value.branch?{branch:value.branch}:{}),facts:text(facts,'本集事实',600).trim(),threads:text(threads,'待收伏笔',600).trim()};
  }
  const historyFor=(env,project)=>CloudSeries.memory(project,id=>CloudDB.get(env,'projects',id));
  function seriesRevision(current,expected){
    if(expected!==undefined&&expected!==(current.settings?.series_version||0))fail(409,'系列设定已经变更，请重新打开后再编辑。');
  }
  async function nextEpisode(env,sourceId,input){
    allowed(input,new Set(['request_id','expected_revision','expected_series_version','series_id','branch']),'续集参数无效。');
    if(typeof input.request_id!=='string'||!/^[-\w]{1,128}$/.test(input.request_id))fail(400,'缺少续集请求编号。');
    const source=await get(env,'projects',sourceId),prior=source.settings?.series;
    const series=CloudSeries.find(input.series_id??prior?.id);
    if(!series||prior&&series.id!==prior.id)fail(400,'请选择与前作相同的系列。');
    if(prior?.id==='fork'?!['A','B'].includes(input.branch):input.branch!==undefined)fail(400,'双结局续集需要指定从前作的结局甲或乙延续。');
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([sourceId,input.request_id])));
    const id='project_episode_'+Array.from(new Uint8Array(hash).slice(0,16),b=>b.toString(16).padStart(2,'0')).join('');
    const ensureReplay=project=>{
      if(project.deleted_at)fail(410,'续集已删除，请先恢复。');
      if(project.settings?.series?.parent_id!==sourceId||project.settings.series.id!==series.id||project.settings.series.branch!==input.branch)fail(409,'本次续集请求与原请求不一致。');
      return project;
    };
    const existing=await CloudDB.get(env,'projects',id);
    if(existing)return ensureReplay(existing);
    if(input.expected_revision!==source.revision)fail(409,'前作已有改动，请重新打开后再续写。');
    seriesRevision(source,input.expected_series_version);
    if(![source.script?.body,source.script?.hook,source.script?.cta,prior?.facts,prior?.threads].some(s=>typeof s==='string'&&s.trim())&&!source.scenes?.length)
      fail(400,'前作还没有剧情，先写正文或填入本集事实、伏笔。');
    const episode=(prior?.episode||1)+1;
    const settings={creator_mode:'simple',director_mode:'series',content_type:'business_story',content_region:source.settings?.content_region||'national',
      delivery_style:source.settings?.delivery_style||'lively',narrative_style:source.settings?.narrative_style||'grounded',opening_strategy:'auto',ending_strategy:'auto',
      production_brief:'续写《'+series.title+'》第'+episode+'集。接住前作留下的选择和代价，延续人物关系，演完这集的新冲突。',
      series:{id:series.id,episode,parent_id:source.id,...(input.branch?{branch:input.branch}:{}),facts:'',threads:''}};
    const draft=await newProject(env,{name:series.title+' · 第'+episode+'集',format:'短剧',settings,width:source.width,height:source.height,fps:source.fps},{idempotentId:id,episodeSource:source});
    return ensureReplay(draft);
  }
  async function applySeriesEdit(env,current,patch,expected){
    const s=patch.settings;
    if(!s)return;
    if('series_version' in s){
      if(s.series_version!==(current.settings?.series_version||0))fail(409,'系列设定已变更，请刷新作品。');
      delete s.series_version;
    }
    if(!('series' in s))return;
    const next=episodeFields(s.series),prior=current.settings?.series||null;
    if(same(next,prior)){delete s.series;return;}
    if(expected===undefined&&current.settings?.series_version)fail(428,'请刷新后再编辑系列设定。');
    seriesRevision(current,expected);
    if((next?.episode||1)!==(prior?.episode||1)||(next?.parent_id||null)!==(prior?.parent_id||null)||prior?.branch!==next?.branch||(prior?.parent_id&&prior.id!==next?.id))
      fail(400,'只能通过续写下一集关联前作，请勿改动已有分支。');
    if(next?.id!==prior?.id){
      const children=(await CloudDB.list(env,'projects')).filter(p=>!p.deleted_at&&p.settings?.series?.parent_id===current.id);
      if(children.some(p=>p.settings.series.id!==next?.id))fail(409,'这部作品已有续集，请保留原系列，避免中断续集记忆。');
    }
    s.series=next;
    s.series_version=(current.settings?.series_version||0)+1;
  }
  async function newProject(env, payload, { historicalImport = false, idempotentId = null, episodeSource = null, spokenLines = null } = {}) {
    const fields = projectFields(payload);
    if(fields.settings!==undefined&&!object(fields.settings))fail(400,'项目设置须为对象。');
    if(fields.settings){
      delete fields.settings.series_version;
      if('series' in fields.settings){
        const series=episodeFields(fields.settings.series);
        if(series?.parent_id&&!episodeSource&&!historicalImport)fail(400,'请通过续写下一集关联前作。');
        // Never follow a project identifier embedded in an uploaded file.
        fields.settings.series=historicalImport&&series?{id:series.id,episode:1,parent_id:null,facts:series.facts,threads:series.threads}:series;
      }
    }
    for(const flag of CloudBranding.retiredFlags)if(fields.settings&&flag in fields.settings&&typeof fields.settings[flag]!=='boolean')fail(400,`${flag} 须为布尔值。`);
    if (!historicalImport && (fields.settings?.video_engine && fields.settings.video_engine !== 'happywan' || fields.settings?.happywan_mode && fields.settings.happywan_mode !== 'audio_track')) fail(410, '工作台已统一为 HappyWan B 完整对白制作；历史作品可查看或另存为 B 版。');
    const base = CloudDB.createProject(fields.name || '未命名作品', fields.format || '情景剧');
    const project = { ...base, ...fields, ...(idempotentId?{id:idempotentId}:{}), settings:{ ...base.settings, ...(fields.settings || {}) } };
    if(historicalImport)delete project.cast_edition;
    if(project.settings?.content_type==='practical_guide')project.format='口播';
    else if(idempotentId&&!historicalImport&&project.settings.creator_mode==='simple'&&project.format==='口播'&&!project.settings.production_brief?.startsWith?.('【已核对参考内容】')){
      const requested=CloudStoryCraft.requestedFormat({user_message:project.settings.production_brief});
      if(requested)project.format=requested;
    }
    if (project.settings) delete project.settings.effects_plan;
    if (!historicalImport) project.settings = { ...project.settings, ...fields.settings, story_workflow_version:2,delivery_style:fields.settings?.delivery_style===undefined?'lively':fields.settings.delivery_style,opening_strategy:fields.settings?.opening_strategy||'auto',ending_strategy:fields.settings?.ending_strategy||'auto',narrative_style:fields.settings?.narrative_style||'grounded', content_type:fields.settings?.content_type===undefined?'business_story':fields.settings.content_type,content_region:fields.settings?.content_region===undefined?'national':fields.settings.content_region,brand_profile_version:BRAND_PROFILE.version,brand_ai_label:false,brand_motto:false,brand_mark:false, casting_mode:fields.settings?.casting_mode||'auto', video_engine:'happywan', happywan_mode:'audio_track', auto_caption:false, show_title:false, effects_style:fields.settings?.effects_style || 'auto', effects_brief:fields.settings?.effects_brief || '' };
    if(env.XIAODU_USER?.role==='user'){
      Object.assign(project.settings,{brand_mark:false,brand_motto:false,brand_bookends:false,brand_profile_version:'company-v1',story_workflow_version:2});
      if(!historicalImport&&project.format==='口播'&&!project.settings.presenter_actor_id)project.settings.presenter_actor_id=env.XIAODU_USER.profile?.presenter_actor_id||'xiaodu';
      delete project.cast_edition;
    }
    if(!historicalImport&&project.settings.comedy_mode==='duo'){
      if(project.settings.content_type!=='business_story')fail(400,'反转喜剧请使用经营短剧类型。');
      project.format='短剧';
      if(!fields.width&&!fields.height){project.width=1920;project.height=1080;}
      Object.assign(project.settings,{creator_mode:'simple',casting_mode:'manual',cast_actor_ids:['owner','xiaodu'],narrative_style:'dry_comedy',brand_bookends:false});
    }
    CloudBranding.presentation(project);
    if (!historicalImport) CloudBranding.ensure(project,{actors:await CloudDB.list(env,'actors'),assets:await CloudDB.list(env,'assets')},{snapshot:true,actorIds:spokenLines?.map(l=>l.actor_id)||[]});
    if(spokenLines)await CloudScriptBoard.apply(project,env,spokenLines);
    await validateProject(env, projectFields(project), true);
    if (!historicalImport || project.settings?.video_engine === 'happywan' && project.settings?.happywan_mode === 'audio_track') CloudEffects.apply(project);
    if(episodeSource){
      const record=CloudDB.stamp(project);
      await env.DB.prepare("INSERT OR IGNORE INTO records(collection,id,payload,created_at,updated_at) SELECT 'projects',?,?,?,? WHERE EXISTS(SELECT 1 FROM records WHERE collection='projects' AND id=? AND payload=? AND json_extract(payload,'$.deleted_at') IS NULL)")
        .bind(record.id,JSON.stringify(record),record.created_at,record.updated_at,episodeSource.id,JSON.stringify(episodeSource)).run();
      const saved=await CloudDB.get(env,'projects',record.id);
      if(!saved)fail(409,'前作已变更，请刷新再续写。');
      return saved;
    }
    if(idempotentId){const record=CloudDB.stamp(project);await CloudDB.putStatement(env,'projects',record,true).run();const saved=await CloudDB.get(env,'projects',idempotentId);if(saved.deleted_at)fail(410,'本次创建的作品已移入已删除，请先恢复或重新创建。');return saved;}
    return CloudDB.put(env, 'projects', project);
  }
  async function newRequestedProject(env,payload,spokenLines=null){
    if(!('request_id' in payload))return newProject(env,payload);
    if(typeof payload.request_id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(payload.request_id))fail(400,'创建请求编号须为 1–128 位字母、数字、下划线或短横线。');
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode((spokenLines?'original-board:':'home-create:')+payload.request_id)));
    const id='project_home_'+Array.from(digest).slice(0,16).map(value=>value.toString(16).padStart(2,'0')).join('');
    const previous=await CloudDB.get(env,'projects',id);
    if(previous){if(previous.deleted_at)fail(410,'本次创建的作品已移入已删除，请先恢复或重新创建。');return previous;}
    // The fixed hash is only derived server-side; clients cannot use it to
    // target an existing project. INSERT OR IGNORE also handles concurrent
    // retries without overwriting a script that has already started saving.
    return newProject(env,payload,{idempotentId:id,spokenLines});
  }
  // Changes to series metadata and approval state need not bump the creative
  // revision. Check the entire saved document again in the write statement.
  async function insertFromCurrent(env,collection,record,source){
    return env.DB.prepare(`INSERT OR IGNORE INTO records(collection,id,payload,created_at,updated_at)
      SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM records WHERE collection='projects'
        AND id=? AND payload=? AND json_extract(payload,'$.deleted_at') IS NULL)`)
      .bind(collection,record.id,JSON.stringify(record),record.created_at,record.updated_at,source.id,JSON.stringify(source)).run();
  }
  // Read the saved document in this account's DB. Scene and clip IDs are local
  // to the project; retaining them keeps cuts, captions and take ranges linked.
  const forkOmit=new Set([
    'request_id','request_ids','job_id','source_job_id','task_id','provider_task_id','provider_tasks',
    'comparison_id','comparison_source_project_id','comparison_source_revision','input_revision',
    'access_token','refresh_token','apiKey','password','authorization','api_secret','client_secret',
    'approvals','approval','review_status','approved_at','jobs','messages','publications','chat_history'
  ]);
  function forkFields(source){
    const fields=JSON.parse(JSON.stringify(publicData(projectFields(source)),(key,value)=>forkOmit.has(key)?undefined:value));
    const settings=fields.settings||{};
    delete settings.effects_plan;
    delete settings.series_version;
    // A copy can start its own series. Never add a second child to the
    // original episode, or pull later changes to earlier episodes into it.
    if(settings.series){
      const {id,facts,threads}=episodeFields(settings.series);
      settings.series={id,episode:1,parent_id:null,facts,threads};
    }
    return fields;
  }
  const deliveryStyles=['natural','lively','punchy'];
  function validateDelivery(style){
    if(!deliveryStyles.includes(style))fail(400,'请选择自然、明快或激情。');
  }
  async function forkProject(env,sourceId,input){
    allowed(input,new Set(['request_id','expected_revision','name','delivery_style']),'请检查复制作品的参数。');
    if('delivery_style' in input)validateDelivery(input.delivery_style);
    if(!('expected_revision' in input))fail(428,'请先保存当前作品，再复制。');
    const revision=number(input.expected_revision,'作品版本',1,100000000,true);
    if(typeof input.request_id!=='string'||!/^[-\w]{1,128}$/.test(input.request_id))fail(400,'请提供有效的复制请求编号。');
    const name='name' in input?text(input.name,'副本名称',200,true).trim():null;
    const source=await get(env,'projects',sourceId);
    const key=JSON.stringify([env.XIAODU_USER?.id||'',source.id,input.request_id]);
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
    const id='project_fork_'+Array.from(new Uint8Array(hash).slice(0,16),b=>b.toString(16).padStart(2,'0')).join('');
    const replay=record=>{
      if(!record)fail(409,'复制过程中原稿发生了变化，请刷新后再试。');
      if(record.deleted_at)fail(410,'副本已删除，请先恢复。');
      if(record._fork?.revision!==revision||record._fork.name!==name||record._fork.delivery_style!==input.delivery_style)fail(409,'本次复制请求有变化，请重新复制。');
      return record;
    };
    const existing=await CloudDB.get(env,'projects',id);
    if(existing)return replay(existing);
    if(source.revision!==revision)fail(409,'原稿已有改动，请刷新后再复制。');
    const fields=forkFields(source);
    // Rerecord in a separate project. Keep the source timeline and its takes intact.
    if(input.delivery_style){
      fields.settings.delivery_style=input.delivery_style;
      delete fields.settings.happywan_output_asset_id;
      fields.clips=[];
      for(const scene of fields.scenes||[]){
        scene.duration=scene.planned_duration??scene.happywan_planned_duration??scene.duration;
        if(scene.generated_video||scene.video_asset_id||scene.video_duration)delete scene.asset_id;
        for(const key of ['video_asset_id','audio_asset_id','reference_audio_asset_id','audio_duration','video_duration',
          'generated_video','media_stale','takes','active_take_id','pipeline_audio','happywan_planned_duration'])delete scene[key];
      }
    }
    const suffix=' · 副本';
    fields.name=name||source.name.slice(0,200-suffix.length).replace(/[\uD800-\uDBFF]$/u,'')+suffix;
    await validateProject(env,fields,true);
    const copy=CloudDB.stamp({...CloudDB.createProject(fields.name,fields.format),...fields,id,
      cast_edition:source.cast_edition,_fork:{revision,name,delivery_style:input.delivery_style}});
    if(copy.settings.video_engine==='happywan'&&copy.settings.happywan_mode==='audio_track')CloudEffects.apply(copy);
    // A retry after a lost response must not replace edits to an existing copy.
    await insertFromCurrent(env,'projects',copy,source);
    return replay(await CloudDB.get(env,'projects',id));
  }
  // Save only deliberately chosen creative inputs. No media URLs, provider
  // settings, company identifiers or job history travel with a recipe.
  async function recipes(request,env,id){
    const method=request.method;
    if(!id&&method==='GET')return json({items:(await CloudDB.list(env,'recipes')).sort((a,b)=>b.updated_at.localeCompare(a.updated_at))});
    if(id?!['PATCH','DELETE'].includes(method):method!=='POST')fail(405,'不支持这个操作。');
    const input=await body(request),deleting=method==='DELETE';
    const keys=['name','brief','shape','tone','kind','cast','delivery_style'];
    allowed(input,new Set([...(deleting?[]:keys),...(id?['revision']:[])]),'请检查拍法内容。');
    const previous=id?await get(env,'recipes',id):null;
    if(id&&input.revision!==previous.revision)fail(409,'拍法有更新，请重新打开。');
    let result,record;
    if(deleting){
      result=await env.DB.prepare("DELETE FROM records WHERE collection='recipes' AND id=? AND json_extract(payload,'$.revision')=?")
        .bind(id,input.revision).run();
    }else{
      const name=text(input.name,'拍法名字',48,true).trim(),brief=text(input.brief,'创作要求',2000).trim();
      const {shape,tone,kind,cast}=input;
      if('delivery_style' in input)validateDelivery(input.delivery_style);
      if(!['auto','portrait','landscape','square'].includes(shape)||!['auto','grounded','warm','dry_comedy','suspense','documentary'].includes(tone)||
        !['auto','短剧','口播','小故事','漫剧'].includes(kind))fail(400,'请重新选择形式、画幅和风格。');
      const ids=new Set((await CloudDB.list(env,'actors')).map(a=>a.id));
      if(!Array.isArray(cast)||cast.length>(kind==='口播'?1:6)||new Set(cast).size!==cast.length||
        cast.some(key=>!ids.has(key))||cast.length&&(kind==='auto'||kind!=='口播'&&cast.length<2))fail(400,'请在当前空间重新选择演员。');
      record=CloudDB.stamp({id:id||CloudDB.uid('recipe'),created_at:previous?.created_at,revision:(previous?.revision||0)+1,name,brief,shape,tone,kind,cast,delivery_style:input.delivery_style});
      if(id){
        result=await env.DB.prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='recipes' AND id=? AND json_extract(payload,'$.revision')=?")
          .bind(JSON.stringify(record),record.updated_at,id,input.revision).run();
      }else{
        result=await env.DB.prepare("INSERT INTO records(collection,id,payload,created_at,updated_at) SELECT 'recipes',?,?,?,? WHERE (SELECT count(*) FROM records WHERE collection='recipes')<60")
          .bind(record.id,JSON.stringify(record),record.created_at,record.updated_at).run();
      }
    }
    if(!result.meta.changes)fail(409,id?'这份拍法刚刚改过，请重新打开。':'最多保存 60 份拍法，先清理不用的。');
    return json(record||{ok:true},id?200:201);
  }
  async function companyProfile(env){
    const record=await CloudDB.get(env,'workspace','profile');
    return {about:record?.about||'',audience:record?.audience||'',style:record?.style||'',presenter_actor_id:record?.presenter_actor_id||'xiaodu'};
  }
  async function saveCompanyProfile(env,payload){
    if(env.XIAODU_USER?.role!=='user')fail(403,'当前工作区使用固定的公司资料。');
    allowed(payload,new Set(['about','audience','style','presenter_actor_id']),'请只填写公司、观众和说话方式。');
    const profile={};
    for(const [field,label,limit] of [['about','公司介绍',1000],['audience','主要观众',300],['style','说话方式',300]]){
      profile[field]=text(payload[field],label,limit).trim();
    }
    profile.presenter_actor_id=text(payload.presenter_actor_id||'xiaodu','主讲人',128,true);
    await get(env,'actors',profile.presenter_actor_id);
    await CloudDB.put(env,'workspace',CloudDB.stamp({id:'profile',...profile}));
    return profile;
  }
  async function createActor(env,payload){
    if(!env.XIAODU_USER)fail(403,'请登录公司空间。');
    allowed(payload,new Set(['name','role','portrait_asset_id','voice_actor_id','look','scenes','performance']),'演员资料中有未知字段。');
    const name=text(payload.name,'演员名',32,true).trim(),role=text(payload.role,'角色',100,true).trim();
    if(/[：:\r\n]/.test(name))fail(400,'演员名里不能有冒号或换行。');
    const portrait=await get(env,'assets',text(payload.portrait_asset_id,'人物图',128,true));
    if(portrait.kind!=='image'||!portrait.url?.startsWith('/media/'))fail(400,'请先选择本空间的人物图片。');
    const template=await get(env,'actors',text(payload.voice_actor_id||'xiaodu','声音模板',128,true));
    const fields={};
    for(const key of ['look','scenes','performance'])fields[key]=text(payload[key]||'','表演资料',500).trim();
    const actor=CloudDB.stamp({id:CloudDB.uid('actor'),name,role,...fields,company_actor:true,asset_version:1,
      portrait_asset_id:portrait.id,preview_asset_id:portrait.id,portrait_url:portrait.url,preview_url:portrait.url,
      voice:{...template.voice,revision:1,locked:false,audition_status:'pending'}});
    const result=await env.DB.prepare(`INSERT INTO records(collection,id,payload,created_at,updated_at)
      SELECT 'actors',?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM records WHERE collection='actors'
      AND lower(trim(json_extract(payload,'$.name')))=lower(?))`).bind(actor.id,JSON.stringify(actor),actor.created_at,actor.updated_at,name).run();
    if(!result.meta.changes)fail(409,'这个名字已经用过，换个名字再试。');
    return actorPresentation(actor);
  }
  async function brandProfile(env){
    const hostId=env.XIAODU_USER?.role==='user'&&env.XIAODU_USER.profile?.presenter_actor_id||'xiaodu';
    const host=await CloudDB.get(env,'actors',hostId);
    if(env.XIAODU_USER?.role==='user'){
      const name=env.XIAODU_USER.company;
      return {version:'company-v1',company:{name},brand:{name,host_actor_id:hostId},current_host:host?{name:host.name,actor_id:host.id,portrait_url:host.portrait_url}:null};
    }
    return {...BRAND_PROFILE,logo_url:BRAND_PROFILE.visual.logo_url,current_host:host?{actor_id:host.id,name:host.name,visual_version_id:host.active_visual_version_id,portrait_url:host.portrait_url,voice_label:host.voice?.label||null,voice_id:host.voice?.voiceId||null,voice_model:host.voice?.model||null,voice_locked:Boolean(host.voice?.locked),appearance_status:'trial_ready'}:null};
  }
  async function newBrandIntro(env,requestId){
    text(requestId,'创建请求编号',128,true);
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('brand-intro:'+requestId)));
    const id='project_brand_'+Array.from(hash).slice(0,16).map(v=>v.toString(16).padStart(2,'0')).join('');
    const previous=await CloudDB.get(env,'projects',id);if(previous){if(previous.deleted_at)fail(410,'本次创建的品牌作品已移入已删除，请先恢复或重新创建。');return previous;}
    if(env.XIAODU_USER?.role==='user'){
      const title=env.XIAODU_USER.company+' · 公司介绍';
      return newProject(env,{name:title,format:'口播',settings:{creator_mode:'simple',content_type:'brand_intro',production_brief:'根据本公司提供的资料，介绍'+env.XIAODU_USER.company+'。'}},{idempotentId:id});
    }
    const lines=['这里是深圳市子都信息咨询有限公司。','我们提供财税代理和工商代办服务。','经营遇到难题，别让专业问题绕着你。','我是小都，把财税讲明白，让经营少走弯路。'];
    return newProject(env,{name:'EP000｜小都说财税 · 品牌介绍',format:'口播',script:{title:'小都说财税 · 品牌介绍',hook:'',body:lines.map(line=>'小都：'+line).join('\n'),cta:'',mode:'manual',source_ids:[],notes:'来自漫剧启动包 EP000 的企业品牌草稿，结合用户提供的公司正式名称调整；非模型生成，无具体税法结论。',scene_directions:lines.map((line,index)=>({line:index+1,actor_id:'xiaodu',setting:'简洁的现代咨询办公室，按本作品的小都形象统一材质与光影，背景留白',action:index===0?'小都正面半身微笑介绍，手自然放下，左胸蓝色工服标识可见':'小都保持正面半身，用轻微点头和有限手势解释，手不遮挡左胸蓝色工服标识',camera:'稳定正面半身，保持同一机位与角色身份',effect_hint:'自然光与稳定构图，保留人物和环境空间',source:'brand_template'}))},settings:{content_type:'brand_intro',content_region:'national',brand_profile_version:BRAND_PROFILE.version||'1.0.0',template_id:'EP000',template_source:'starter_v0.1_adapted',production_brief:'深圳市子都信息咨询有限公司旗下“小都说财税”品牌介绍。仅小都单人口播，专业亲和、说人话。主营财税代理、工商代办；不增加未经核实的资质、税率、优惠或保证。品牌定位：把财税讲明白，让经营少走弯路。专业准确是底线，表达顺序服从观众理解；不强制固定开场和关注口播。',planned_duration:30,casting_mode:'auto',effects_style:'subtle',brand_ai_label:false,brand_motto:false}}, {idempotentId:id});
  }
  function validateTopic(value, partial = false) {
    allowed(value, new Set(['title', 'angle', 'format', 'audience', 'status', 'source_ids', 'editorial_brief']), '未知选题字段。');
    if ('editorial_brief' in value) value.editorial_brief=CloudStoryCraft.editorialBrief(value.editorial_brief,{status:400});
    if (!partial || 'title' in value) text(value.title, '选题标题', 300, true);
    for (const key of ['angle', 'audience']) if (key in value) text(value[key], key, 10000);
    if ('format' in value && !FORMATS.has(value.format)) fail(400, '不支持的内容形式。');
    if ('status' in value && !['idea', 'selected', 'archived'].includes(value.status)) fail(400, '未知选题状态。');
    if ('source_ids' in value && (!Array.isArray(value.source_ids) || value.source_ids.length > 100 || value.source_ids.some(id => typeof id !== 'string' || id.length > 128))) fail(400, '选题来源须为 ID 列表。');
  }
  function validateKnowledge(value, partial = false) {
    allowed(value, new Set(['title', 'content', 'url', 'region', 'effective_date', 'expiry_date', 'status']), '未知知识字段。');
    if (!partial || 'title' in value) text(value.title, '知识标题', 300, true);
    if (!partial || 'content' in value) text(value.content, '知识正文', 100000, true);
    if ('status' in value && !['unverified', 'verified'].includes(value.status)) fail(400, '未知知识核验状态。');
    for (const key of ['url', 'region', 'effective_date', 'expiry_date']) if (key in value) text(value[key], key, 2048);
    if (value.url) { let link; try { link = new URL(value.url); } catch { fail(400, '知识来源须为 HTTP/HTTPS URL。'); } if (!['http:', 'https:'].includes(link.protocol) || link.username || link.password) fail(400, '知识来源须为 HTTP/HTTPS URL。'); }
    for (const key of ['effective_date', 'expiry_date']) if (value[key] && (!/^\d{4}-\d{2}-\d{2}$/.test(value[key]) || Number.isNaN(Date.parse(value[key])) || new Date(value[key]).toISOString().slice(0, 10) !== value[key])) fail(400, '日期须为有效的 YYYY-MM-DD。');
    if (value.effective_date && value.expiry_date && value.expiry_date < value.effective_date) fail(400, '失效日期不能早于生效日期。');
  }
  function security(request) {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) return;
    const origin = request.headers.get('origin');
    if ((origin && origin !== new URL(request.url).origin) || request.headers.get('sec-fetch-site') === 'cross-site') fail(403, '已阻止跨站写入请求。');
    const size = Number(request.headers.get('content-length')) || 0;
    const maxFile = new URL(request.url).pathname==='/api/jobs/client-render' ? 96*1024*1024 : MAX_UPLOAD;
    const limit = request.headers.get('content-type')?.includes('multipart/form-data') ? maxFile + 1024 * 1024 : MAX_JSON;
    if (size > limit) fail(413, `请求过大，单文件最多 ${maxFile / 1024 / 1024} MB。`);
  }
  async function media(request, env, path) {
    if (!['GET', 'HEAD'].includes(request.method)) return json({ detail:'请求方法不受支持。' }, 405);
    if (!env.BUCKET) fail(503, '文件存储尚未连接。');
    const key = path.slice('/media/'.length);
    if (!/^(uploads|outputs)\/[\w/.-]+$/.test(key) || key.split('/').some(part => part === '.' || part === '..')) fail(404, '文件不存在。');
    const meta = await env.BUCKET.head(key);
    if (!meta) fail(404, '文件不存在。');
    const headers = new Headers({ 'Content-Type':meta.httpMetadata?.contentType || 'application/octet-stream', 'Accept-Ranges':'bytes', 'Cache-Control':'private, max-age=60', 'X-Content-Type-Options':'nosniff', 'ETag':meta.httpEtag || meta.etag });
    if (meta.httpMetadata?.contentDisposition) headers.set('Content-Disposition', meta.httpMetadata.contentDisposition);
    let range;
    const rangeHeader = request.headers.get('range');
    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
      if (!match || (!match[1] && !match[2])) return new Response(null, { status:416, headers:{ 'Content-Range':`bytes */${meta.size}` } });
      let start, end;
      if (!match[1]) { const tail = Number(match[2]); start = Math.max(0, meta.size - tail); end = meta.size - 1; }
      else { start = Number(match[1]); end = match[2] ? Math.min(Number(match[2]), meta.size - 1) : meta.size - 1; }
      if (!Number.isSafeInteger(start) || start < 0 || start > end || start >= meta.size) return new Response(null, { status:416, headers:{ 'Content-Range':`bytes */${meta.size}` } });
      range = { offset:start, length:end - start + 1 };
      headers.set('Content-Range', `bytes ${start}-${end}/${meta.size}`);
    }
    headers.set('Content-Length', String(range?.length ?? meta.size));
    if (request.method === 'HEAD') return new Response(null, { status:range ? 206 : 200, headers });
    const file = await env.BUCKET.get(key, range ? { range } : undefined);
    if (!file) fail(404, '文件不存在。');
    return new Response(file.body, { status:range ? 206 : 200, headers });
  }
  function sniff(bytes, extension) {
    const ascii = (start, count) => String.fromCharCode(...bytes.slice(start, start + count));
    const word = (a,b) => bytes[0] === a && bytes[1] === b;
    const ebml = bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
    const mp4 = ['ftyp','moov','mdat','wide','free'].includes(ascii(4,4));
    if (extension === 'png') return bytes[0] === 137 && ascii(1,3) === 'PNG';
    if (['jpg','jpeg'].includes(extension)) return word(0xff,0xd8);
    if (extension === 'webp') return ascii(0,4) === 'RIFF' && ascii(8,4) === 'WEBP';
    if (extension === 'gif') return ['GIF87a','GIF89a'].includes(ascii(0,6));
    if (extension === 'bmp') return ascii(0,2) === 'BM';
    if (extension === 'avif') return ascii(4,4) === 'ftyp' && /avif|avis/.test(ascii(8,24));
    if (['mp4','mov','m4v','m4a'].includes(extension)) return mp4;
    if (['webm','mkv'].includes(extension)) return ebml;
    if (extension === 'mp3') return ascii(0,3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
    if (extension === 'wav') return ascii(0,4) === 'RIFF' && ascii(8,4) === 'WAVE';
    if (extension === 'aac') return bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0;
    if (extension === 'ogg') return ascii(0,4) === 'OggS';
    if (extension === 'flac') return ascii(0,4) === 'fLaC';
    return false;
  }
  async function upload(request, env) {
    if (!env.BUCKET) fail(503, '文件存储尚未连接。');
    let form; try { form = await request.formData(); } catch { fail(400, '请使用文件上传表单。'); }
    const file = form.get('file');
    if (!file || typeof file.arrayBuffer !== 'function' || typeof file.name !== 'string') fail(400, '未选择素材文件。');
    if (!file.size || file.size > MAX_UPLOAD) fail(413, '单个文件须大于 0 且不超过 40 MB。');
    const original = file.name.split(/[\\/]/).pop().replace(/\0/g,'').slice(0,200);
    const extension = original.split('.').pop().toLowerCase();
    const mime = MIME[extension];
    if (!mime) fail(400, '支持 PNG/JPG/WebP/GIF/AVIF 图片、MP4/MOV/WebM 视频、MP3/WAV/M4A 音频。');
    const bytes = new Uint8Array(await file.slice(0,64).arrayBuffer());
    if (!sniff(bytes, extension)) fail(400, '文件头与扩展名不匹配，无法导入。');
    let metadata = {};
    if (form.get('metadata')) { try { metadata = JSON.parse(String(form.get('metadata'))); } catch { fail(400, '素材元数据格式无效。'); } if (!object(metadata)) fail(400, '素材元数据格式无效。'); }
    for (const key of ['width','height']) if (key in metadata) number(metadata[key], key, 0, 16000, true);
    if ('duration' in metadata) number(metadata.duration, '素材时长', 0, 86400);
    if ((metadata.width || 0) * (metadata.height || 0) > 50000000) fail(400, '图片尺寸过大（上限 5000 万像素）。');
    if ('has_audio' in metadata && typeof metadata.has_audio !== 'boolean') fail(400, '音频状态须为布尔值。');
    const id = CloudDB.uid('asset'), key = `uploads/${id}.${extension}`;
    const kind = mime.split('/')[0];
    const record = { id, name:original, kind, mime, url:`/media/${key}`, _object_key:key, duration:metadata.duration || 0, width:metadata.width || 0, height:metadata.height || 0, origin:'upload', size_bytes:file.size, has_audio:kind === 'audio' || metadata.has_audio === true, metadata_status:Object.keys(metadata).length ? 'browser' : 'header_only' };
    let referenceSourceId;
    if (metadata.reference_project_id!==undefined) {
      if (mime!=='video/mp4'||typeof metadata.reference_project_id!=='string'||!/^project_[a-zA-Z0-9_-]{1,100}$/.test(metadata.reference_project_id))
        fail(400,'只能关联当前空间内复拍作品的 MP4。');
      const related=await get(env,'projects',metadata.reference_project_id);
      if(related.script?.replay?.version!==1||!related.script.replay.source?.id)fail(400,'这份作品没有参考链接。');
      if(metadata.reference_revision!==undefined&&metadata.reference_revision!==related.revision)
        fail(409,'复拍稿已修改，请确认要保存的版本。');
      referenceSourceId=related.script.replay.source.id;
      record.reference_project_id=related.id;
      record.reference_revision=related.revision;
      if(metadata.reference_shots!==undefined){
        const marks=metadata.reference_shots;
        if(!Array.isArray(marks)||marks.length>60||new Set(marks).size!==marks.length||
          marks.some(i=>!Number.isInteger(i)||i<1||i>related.scenes.length))fail(400,'请检查演绎镜头编号。');
        record.reference_shots=marks.slice().sort((a,b)=>a-b);
      }
    }
    if (metadata.cut_version!==undefined) {
      // Save only the two user-entered labels. Do not store editing state, scripts or client paths.
      const entry=metadata.cut_version;
      if(kind!=='video'||!object(entry)||typeof entry.series!=='string'||typeof entry.label!=='string'||
         !entry.series.trim()||!entry.label.trim()||entry.series.length>60||entry.label.length>30||
         /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(entry.series+entry.label))
        fail(400,'请检查剪辑名称和版本名。');
      record.cut_version={series:entry.series.trim(),label:entry.label.trim()};
    }
    if (extension === 'png' && bytes.length >= 24) { const view = new DataView(bytes.buffer); record.width = view.getUint32(16); record.height = view.getUint32(20); }
    if (extension === 'gif' && bytes.length >= 10) { record.width = bytes[6] | bytes[7] << 8; record.height = bytes[8] | bytes[9] << 8; }
    if (record.width * record.height > 50000000) fail(400, '图片尺寸过大（上限 5000 万像素）。');
    await env.BUCKET.put(key, file.stream(), { httpMetadata:{ contentType:mime, cacheControl:'private, max-age=60' } });
    try {
      if(!record.reference_project_id)return json(await CloudDB.put(env,'assets',record),201);
      // The file can finish writing after an edit or a trip to the recycle bin.
      // Check the creative revision in the actual insert, not in a second read.
      const film=CloudDB.stamp(record);
      const saved=await env.DB.prepare(`INSERT INTO records(collection,id,payload,created_at,updated_at)
        SELECT 'assets',?,?,?,? FROM records WHERE collection='projects' AND id=?
          AND json_extract(payload,'$.deleted_at') IS NULL AND json_extract(payload,'$.revision')=?
          AND json_extract(payload,'$.script.replay.source.id')=?`)
        .bind(film.id,JSON.stringify(film),film.created_at,film.updated_at,
          film.reference_project_id,film.reference_revision,referenceSourceId).run();
      if(saved.meta?.changes!==1)fail(409,'上传时作品已修改或移到回收站，成片未保存。请刷新后核对版本。');
      return json(film,201);
    }
    catch (error) { await env.BUCKET.delete(key); throw error; }
  }
  // Publication totals belong to the work across edits, never to its creative
  // revision. Keep them out of model context, project snapshots and exports.
  const outcomeFields={views:'累计播放',inquiries:'有效咨询',appointments:'预约',contracts:'签约'};
  function outcomeTotals(row){
    const totals={};
    for(const [key,label] of Object.entries(outcomeFields)){
      totals[key]=number(row[key],label,0,Number.MAX_SAFE_INTEGER,true);
    }
    return totals;
  }
  async function projectOutcomes(env,id){
    const rows=await env.DB.prepare(`SELECT o.id,o.payload FROM records AS o JOIN records AS p
      ON p.collection='projects' AND p.id=o.id
      WHERE o.collection='project_outcomes' AND json_extract(p.payload,'$.deleted_at') IS NULL
      ORDER BY o.updated_at DESC,o.id`).all();
    const reports=(rows.results||[]).map(row=>{
      const data=JSON.parse(row.payload);
      return {project_id:row.id,version:data.version,...outcomeTotals(data)};
    });
    if(id===undefined)return {reports};
    const current=reports.find(row=>row.project_id===id)||
      {project_id:id,version:0,views:0,inquiries:0,appointments:0,contracts:0};
    return {...current,others:reports.filter(row=>row.project_id!==id)};
  }
  async function saveProjectOutcomes(env,id,payload){
    allowed(payload,new Set(['expected_version',...Object.keys(outcomeFields)]),'作品复盘只接受四项累计数字和版本号。');
    const expected=number(payload.expected_version,'复盘版本',0,Number.MAX_SAFE_INTEGER-1,true);
    const totals=outcomeTotals(payload),stamp=CloudDB.now();
    const next={project_id:id,version:expected+1,...totals};
    const serialized=JSON.stringify({...next,id,updated_at:stamp});
    const active="EXISTS(SELECT 1 FROM records AS p WHERE p.collection='projects' AND p.id=? AND json_extract(p.payload,'$.deleted_at') IS NULL)";
    const write=expected===0
      ?env.DB.prepare("INSERT OR IGNORE INTO records(collection,id,payload,created_at,updated_at) SELECT 'project_outcomes',?,?,?,? WHERE "+active)
        .bind(id,serialized,stamp,stamp,id)
      :env.DB.prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='project_outcomes' AND id=? AND json_extract(payload,'$.version')=? AND "+active)
        .bind(serialized,stamp,id,expected,id);
    if((await write.run()).meta?.changes!==1)fail(409,'复盘数据或作品状态已变化，请重新打开作品复盘后核对。');
    return next;
  }
  function productionReviewState(project,record){
    if(record==null)return {issues:[],revision:0};
    // A damaged saved review must never turn into an empty, approved review.
    // Removed scene/clip anchors remain valid historical notes and are checked
    // by projectIssues rather than discarded here.
    const validText=value=>typeof value==='string'&&value.trim()&&value.length<=2000&&!value.includes('\0');
    if(!object(record)||record.id!==project.id||record.project_id!==project.id||!Number.isInteger(record.revision)||record.revision<1||!Array.isArray(record.issues)||
      record.issues.some(issue=>!object(issue)||typeof issue.id!=='string'||!issue.id||issue.id.length>128||!Object.hasOwn(CloudProductionReview.STAGES,issue.stage)||!['open','resolved'].includes(issue.status)||!['must_fix','note'].includes(issue.severity)||!validText(issue.message))||
      new Set(record.issues.map(issue=>issue.id)).size!==record.issues.length)fail(400,'审片记录格式异常，不能确认成片；请重新载入并检查已保存的记录。');
    return {issues:record.issues,revision:record.revision};
  }
  async function productionReviewResponse(env,project,record){
    const {issues,revision}=productionReviewState(project,record),assets=await CloudDB.list(env,'assets');
    return {project_id:project.id,project_revision:project.revision,review_revision:revision,
      issues:await CloudProductionReview.projectIssues(project,issues),
      report:await CloudProductionReview.report(project,{assets,issues}),workflow:await CloudWorkflow.describe(project)};
  }
  async function updateProductionReview(env,project,payload){
    allowed(payload,new Set(['expected_revision','expected_review_revision','action','issue','issue_id','resolution']),'审片记录参数无效。');
    number(payload.expected_revision,'作品版本',1,100000000,true);
    number(payload.expected_review_revision,'审片记录版本',0,100000000,true);
    if(payload.expected_revision!==project.revision)fail(409,'作品已变化，请保存并重新载入当前作品后再记录审片意见。');
    if(!['add','resolve','reopen'].includes(payload.action))fail(400,'请选择新增、解决或重新打开审片问题。');
    const previous=await CloudDB.get(env,'production_reviews',project.id),state=productionReviewState(project,previous);
    if(state.revision!==payload.expected_review_revision)fail(409,'审片记录已有更新，请重新载入后再操作。');
    const issues=structuredClone(state.issues),stamp=CloudDB.now();let changed;
    if(payload.action==='add'){
      if(payload.issue_id!==undefined||payload.resolution!==undefined)fail(400,'新增问题无需问题编号或处理说明。');
      if(issues.length>=200)fail(400,'本作品已达到 200 条审片记录，请在已有问题中继续处理。');
      changed=await CloudProductionReview.createIssue(payload.issue,project,{id:CloudDB.uid('issue'),now:stamp});issues.push(changed);
    }else{
      if(payload.issue!==undefined)fail(400,'处理已有问题无需重新提交问题内容。');
      text(payload.issue_id,'问题编号',128,true);
      const index=issues.findIndex(issue=>issue.id===payload.issue_id);if(index<0)fail(404,'审片问题不存在。');
      changed=await CloudProductionReview.transitionIssue(issues[index],payload.action,{resolution:payload.resolution},project,{now:stamp});issues[index]=changed;
    }
    const record={id:project.id,project_id:project.id,revision:state.revision+1,issues,created_at:previous?.created_at||stamp,updated_at:stamp},serialized=JSON.stringify(record);
    const projectGuard="EXISTS(SELECT 1 FROM records AS p WHERE p.collection='projects' AND p.id=? AND CAST(json_extract(p.payload,'$.revision') AS INTEGER)=? AND json_extract(p.payload,'$.deleted_at') IS NULL)";
    const write=previous
      ?env.DB.prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='production_reviews' AND id=? AND payload=? AND "+projectGuard).bind(serialized,stamp,project.id,JSON.stringify(previous),project.id,project.revision)
      :env.DB.prepare("INSERT OR IGNORE INTO records(collection,id,payload,created_at,updated_at) SELECT 'production_reviews',?,?,?,? WHERE "+projectGuard).bind(project.id,serialized,stamp,stamp,project.id,project.revision);
    const statements=[write];
    // Review notes have their own revision. A required correction withdraws
    // final approval atomically, without invalidating paid generation inputs.
    if(changed.severity==='must_fix'&&payload.action!=='resolve')statements.push(env.DB.prepare("UPDATE records SET payload=json_set(json_remove(payload,'$.workflow.approvals.final'),'$.updated_at',?),updated_at=? WHERE collection='projects' AND id=? AND EXISTS(SELECT 1 FROM records AS r WHERE r.collection='production_reviews' AND r.id=? AND r.payload=?)").bind(stamp,stamp,project.id,project.id,serialized));
    const results=await env.DB.batch(statements);
    if(results[0].meta?.changes!==1)fail(409,'作品或审片记录刚有更新，请重新载入后再操作。');
    return productionReviewResponse(env,await get(env,'projects',project.id),record);
  }
  async function handle(request, env, ctx) {
    const url = new URL(request.url), path = decodeURIComponent(url.pathname), method = request.method;
    if (!path.startsWith('/api/') && !/^\/media\/(uploads|outputs)\//.test(path)) return null;
    security(request);
    if (path.startsWith('/media/')) return media(request, env, path);
    const account=env.XIAODU_USER;
    const placeRoute=/^\/api\/projects\/([^/]+)\/film-place$/.exec(path);
    if(placeRoute)return json(await CloudFilmPlace.route(env,placeRoute[1],method,()=>body(request)));
    const cutsRoute=/^\/api\/projects\/([^/]+)\/review-cuts$/.exec(path);
    if(cutsRoute)return json(await CloudReviewCuts.route(env,method,cutsRoute[1],url.searchParams,()=>body(request)));
    const noteRoute=/^\/api\/projects\/([^/]+)\/note-snapshot$/.exec(path);
    if(noteRoute)return json(await CloudNoteSnapshots.route(env,method,noteRoute[1],url.searchParams,()=>body(request)));
    const archiveRoute=/^\/api\/projects\/([^/]+)\/note-archive(\/item)?$/.exec(path);
    if(archiveRoute)return json(await CloudNoteSnapshots.archive(env,method,archiveRoute[1],Boolean(archiveRoute[2]),url.searchParams,()=>body(request)));
    const recipeRoute=/^\/api\/recipes(?:\/(recipe_[a-f0-9]{16}))?$/.exec(path);
    if(recipeRoute)return recipes(request,env,recipeRoute[1]);
    const shelfRoute=/^\/api\/shelf-views(?:\/(view_[a-f0-9]{16}))?$/.exec(path);
    if(shelfRoute)return json(await CloudShelfViews.route(env,method,shelfRoute[1],()=>body(request)),method==='POST'?201:200);
    if(path==='/api/space-profile'&&method==='PATCH')return json(await saveCompanyProfile(env,await body(request)));
    if(account?.role==='user'&&(method!=='GET'||path==='/api/bootstrap')){
      env={...env,XIAODU_USER:{...account,profile:await companyProfile(env)}};
    }
    if(path==='/api/desks'||path.startsWith('/api/desks/'))return json(await CloudDesks.route(env,path,method,url,()=>body(request)));
    if((path==='/api/reference-read'||path==='/api/reference-board')&&method==='POST')await CloudDB.ensureSeed(env);
    if(path==='/api/reference-read'&&method==='POST')
      return json(await CloudReferenceRead.write(env,await body(request)));
    if(path==='/api/reference-board'&&method==='POST'){
      const data=await body(request),payload=CloudReplay.prepare(data);
      for(const sid of payload.script.source_ids)if(!await CloudDB.get(env,'knowledge',sid))fail(400,'所选依据在当前空间中不存在。');
      const p=await newRequestedProject(env,payload,data.lines);
      if(p.name!==payload.name||p.script?.body!==payload.script.body||
        !same(p.script?.replay,payload.script.replay)||!same(p.script?.source_ids,payload.script.source_ids)||p.scenes?.length!==data.lines.length||
        p.scenes.some((s,i)=>{
          const l=data.lines[i],fx=s.direction?.reference_fx;
          return s.text!==l.text.trim()||s.actor_id!==l.actor_id||s.direction.action!==l.action.trim()||
            fx?.visual!==l.visual||fx?.sound!==l.sound||fx?.at!==l.at;
        }))fail(409,'这份分镜已变化，请到作品库核对后重试。');
      return json({id:p.id,count:p.scenes.length},201);
    }
    if(path==='/api/rework/board'){
      if(method!=='POST')return json({detail:'请先预览分镜。'},405,{Allow:'POST'});
      const data=await body(request),payload=CloudScriptBoard.prepare(data);
      const project=await newRequestedProject(env,payload,data.lines);
      if(project.name!==payload.name||project.format!==payload.format||project.script?.body!==payload.script.body)
        fail(409,'这个请求已创建过作品且内容有变化，请先去作品库查看。');
      return json({id:project.id,count:project.scenes.length},201);
    }
    if(path==='/api/cue-picker'){
      if(method!=='POST')return json({detail:'请从按字幕剪确认挑句。'},405,{Allow:'POST'});
      return json(await CloudCuePicker.write(env,await body(request)));
    }
    if(path==='/api/source-check'){
      if(method!=='POST')return json({detail:'请先确认要核对的资料和稿子。'},405,{Allow:'POST'});
      return json(await CloudSourceCheck.write(env,await body(request)));
    }
    if(path==='/api/speech-edit'){
      if(method!=='POST')return json({detail:'请先在口语精修中确认改稿。'},405,{Allow:'POST'});
      return json(await CloudSpeechEdit.write(env,await body(request)));
    }
    if(path==='/api/openings'){
      if(method!=='POST')return json({detail:'请从开头对比确认改稿。'},405,{Allow:'POST'});
      return json(await CloudOpenings.write(env,await body(request)));
    }
    if(path==='/api/rework'){
      if(method!=='POST')return json({detail:'请从一稿多用确认写稿。'},405,{Allow:'POST'});
      return json(await CloudRework.write(env,await body(request)));
    }
    if(path==='/api/plans'){
      if(method==='GET')return json(await CloudPlans.list(env));
      if(method==='POST')return json(await CloudPlans.save(env,'create',null,await body(request)),201);
      return json({detail:'请从内容日历操作。'},405,{Allow:'GET, POST'});
    }
    if(path==='/api/plans/ideas'){
      if(method!=='POST')return json({detail:'请确认后再生成选题。'},405,{Allow:'POST'});
      return json(await CloudPlans.ideas(env,await body(request)));
    }
    const planRoute=/^\/api\/plans\/(plan_[a-f0-9]{16})(\/restore)?$/.exec(path);
    if(planRoute){
      const restore=Boolean(planRoute[2]);
      if(restore?method!=='POST':!['PATCH','DELETE'].includes(method))
        return json({detail:'不支持这个日历操作。'},405,{Allow:restore?'POST':'PATCH, DELETE'});
      const operation=restore?'restore':method==='PATCH'?'edit':'trash';
      return json(await CloudPlans.save(env,operation,planRoute[1],await body(request)));
    }
    if(path.startsWith('/api/plans/'))fail(404,'计划地址不存在。');
    if(path==='/api/posts'){
      if(method==='GET')return json(await CloudPosts.list(env));
      if(method==='POST')return json(await CloudPosts.save(env,'create',null,await body(request)),201);
      return json({detail:'请从图文工作台操作。'},405,{Allow:'GET, POST'});
    }
    if(path==='/api/posts/write'){
      if(method!=='POST')return json({detail:'请点击图文写稿。'},405,{Allow:'POST'});
      return json(await CloudPosts.write(env,await body(request)));
    }
    const postRoute=/^\/api\/posts\/(post_[a-f0-9]{16})(\/restore)?$/.exec(path);
    if(postRoute){
      const restore=Boolean(postRoute[2]);
      if(restore?method!=='POST':!['PATCH','DELETE'].includes(method))
        return json({detail:'不支持这个图文操作。'},405,{Allow:restore?'POST':'PATCH, DELETE'});
      const operation=restore?'restore':method==='PATCH'?'edit':'trash';
      return json(await CloudPosts.save(env,operation,postRoute[1],await body(request)));
    }
    if(path.startsWith('/api/posts/'))fail(404,'图文地址不存在。');
    if(path==='/api/douyin-reference'){
      if(method!=='POST')return json({detail:'请从创作框提交参考链接。'},405,{Allow:'POST'});
      const input=await body(request);
      allowed(input,new Set(['url']),'只接收一条抖音链接。');
      await CloudDB.ensureSeed(env);
      return json(await DouyinReference.resolve(env,input.url));
    }
    if (path === '/api/inspiration') {
      // GETs, link previews and prefetches must never trigger model charges.
      if (method !== 'POST') return json({detail:'请通过灵感参考生成新内容。'},405,{Allow:'POST'});
      const input=await body(request);
      allowed(input,new Set(['avoid','series_id','industry_id','previous_industries','director_mode','practical_mode','comedy_mode']),'灵感请求参数无效。');
      return json(await CloudInspiration.feed(env,input));
    }
    const jobEventsMatch=/^\/api\/jobs\/([^/]+)\/events$/.exec(path);
    if(jobEventsMatch&&method==='GET')return CloudJobEvents.open(request,env,jobEventsMatch[1]);
    await CloudDB.ensureSeed(env);
    if(path==='/api/market-examples'){
      if(method!=='GET')return json({detail:'同行样本仅供查阅。'},405,{Allow:'GET'});
      const reports=await env.DB.prepare(`SELECT json_extract(p.payload,'$.settings.production_brief') AS brief,o.payload
        FROM records AS o JOIN records AS p ON p.collection='projects' AND p.id=o.id
        WHERE o.collection='project_outcomes' AND json_extract(p.payload,'$.deleted_at') IS NULL`).all();
      const results=CloudMarket.aggregate((reports.results||[]).map(row=>({...JSON.parse(row.payload),brief:row.brief})));
      return json({...CloudMarket.catalog(),results});
    }
    if (/^\/api\/(jobs|batches|publications|settings)(\/|$)/.test(path)) return jobResponse(request, env, ctx);
    if (/^\/api\/projects\/[^/]+\/captions\/rebuild$/.test(path)) return jobResponse(request, env, ctx);
    if (/^\/api\/projects\/[^/]+\/happywan-(compare|b)$/.test(path)) return jobResponse(request, env, ctx);
    if (path === '/api/health' && method === 'GET') {
      const capabilities = await CloudJobs.capabilities(env);
      if(env.XIAODU_STANDALONE===true)return json({ok:true,version:'43.0.0',studio_mode:'happywan_b',runtime:'Node.js',storage:'SQLite + filesystem',ffmpeg:false,ffprobe:false,providers:capabilities,auth_required:true,access:'private_account',scheduler:env.XIAODU_MEDIA_QUEUE===true?'server_media':'browser'});
      return json({ ok:true, version:'6.0.0-xiaodu-comic', studio_mode:'happywan_b', runtime:'Cloudflare Workers', storage:'D1 + R2', ffmpeg:false, ffprobe:false, providers:capabilities, auth_required:false, access:'private_chatgpt_owner', scheduler:'生产任务由打开的工作台推进；关闭后保留进度，重新打开可继续。' });
    }
    if (path === '/api/session' && method === 'POST') return json({ ok:true, auth:env.XIAODU_STANDALONE===true?'private_account':'chatgpt-sites' });
    if (path === '/api/brand-profile' && method === 'GET') return json(await brandProfile(env));
    if (path === '/api/projects/brand-intro' && method === 'POST') {
      const payload=await body(request);allowed(payload,new Set(['request_id']),'品牌介绍创建仅接受请求编号。');
      return json(await projectPresentation(env,await newBrandIntro(env,payload.request_id)),201);
    }
    if (path === '/api/bootstrap' && method === 'GET') {
      const collections = ['projects','actors','assets','topics','knowledge','jobs','reviews','publications','versions','batches'];
      const values = await Promise.all(collections.map(collection => CloudDB.list(env, collection)));
      const state = Object.fromEntries(collections.map((collection,index) => [collection,values[index]]));
      if(env.XIAODU_STANDALONE===true){state.privateAccount=true;state.server_media_queue=env.XIAODU_MEDIA_QUEUE===true;}
      state.projects = await projectListPresentation(env,state.projects.filter(project => !project.deleted_at));
      const requested = url.searchParams.get('project_id');
      state.project = state.projects.find(project => project.id === requested) || state.projects.find(p => p.settings?.video_engine === 'happywan' && p.settings?.happywan_mode === 'audio_track') || state.projects[0] || null;
      state.jobs = CloudJobs.shelfJobs(state.jobs,state.projects);
      state.reviews = state.project ? state.reviews.filter(row => row.project_id === state.project.id) : [];
      state.versions = state.project ? state.versions.filter(row => row.project_id === state.project.id) : [];
      [state.settings,state.capabilities] = await Promise.all([CloudJobs.settings(env),CloudJobs.capabilities(env)]);
      if(account)state.current_user=account;
      if(account?.role==='user')state.space_profile=env.XIAODU_USER.profile;
      state.brand_profile = await brandProfile(env);
      state.acting_emotions=CloudPerformance.emotions;
      state.series_catalog=account?.role==='user'?[]:CloudSeries.catalog;
      state.industry_catalog=CloudInspiration.industries;
      state.actors=state.actors.map(actorPresentation);
      if(state.project)state.project=CloudJobs.withPerformance(await CloudWorkflow.enrich(state.project),state.actors);
      if(state.project){
        const byId=new Map(state.projects.map(row=>[row.id,row]));
        state.project.series_memory=await CloudSeries.memory(state.project,id=>byId.get(id));
      }
      state.jobs=state.jobs.map(job=>job.result?{...job,result:{...job.result,stale:Boolean(job.result.stale||state.project&&job.project_id===state.project.id&&job.result.output_revision&&job.result.output_revision!==state.project.revision)}}:job);
      return json(state);
    }
    if (path === '/api/projects') {
      if (method === 'GET') { const scope = url.searchParams.get('scope') || 'active'; if (!['active','deleted'].includes(scope)) fail(400,'作品范围须为 active 或 deleted。'); return json(await projectListPresentation(env,(await CloudDB.list(env,'projects')).filter(project => Boolean(project.deleted_at) === (scope === 'deleted')))); }
      if (method === 'POST') { const payload = await body(request); allowed(payload,new Set([...PROJECT_FIELDS,'request_id']),'项目包含未知字段。'); return json(await projectPresentation(env,await newRequestedProject(env,payload)),201); }
    }
    if (path === '/api/projects/import' && method === 'POST') {
      let form; try { form = await request.formData(); } catch { fail(400,'请上传工程 JSON 文件。'); }
      const file = form.get('file'); if (!file || typeof file.text !== 'function') fail(400,'未选择工程文件。'); if (file.size > MAX_JSON) fail(413,'工程 JSON 过大。');
      let payload; try { payload = JSON.parse((await file.text()).replace(/^\uFEFF/,'')); } catch { fail(400,'请导入有效 UTF-8 工程 JSON。'); }
      if (!object(payload) || !object(payload.project || payload)) fail(400,'工程格式无效。');
      const fields = projectFields(payload.project || payload); fields.name = (fields.name || '导入项目').slice(0,190) + '（导入）';
      return json(await projectPresentation(env,await newProject(env,fields,{historicalImport:true})),201);
    }
    const deliveryMatch=/^\/api\/projects\/([^/]+)\/delivery$/.exec(path);
    if(deliveryMatch&&method==='GET'){
      const project=await get(env,'projects',deliveryMatch[1]),actors=await CloudDB.list(env,'actors');
      const styles=Object.fromEntries(deliveryStyles.map(style=>{
        const draft={...project,settings:{...project.settings,delivery_style:style}};
        const plan=CloudJobs.withPerformance(draft,actors).workflow.performance_plan;
        return [style,plan.map(({scene_id,tone,tts,delivery})=>({scene_id,tone,tts,delivery}))];
      }));
      return json({revision:project.revision,styles});
    }
    const forkMatch=/^\/api\/projects\/([^/]+)\/fork$/.exec(path);
    if(forkMatch&&method==='POST')return json(await projectPresentation(env,await forkProject(env,forkMatch[1],await body(request))),201);
    const episodeMatch=/^\/api\/projects\/([^/]+)\/next-episode$/.exec(path);
    if(episodeMatch&&method==='POST')return json(await projectPresentation(env,await nextEpisode(env,episodeMatch[1],await body(request))),201);
    if(path==='/api/outcomes'&&method==='GET')return json(await projectOutcomes(env));
    const outcomesMatch=/^\/api\/projects\/([^/]+)\/outcomes$/.exec(path);
    if(outcomesMatch){
      if(!['GET','PATCH'].includes(method))return json({detail:'请使用 GET 或 PATCH。'},405,{Allow:'GET, PATCH'});
      const project=await get(env,'projects',outcomesMatch[1]);
      return json(method==='GET'?await projectOutcomes(env,project.id):await saveProjectOutcomes(env,project.id,await body(request)));
    }
    const conversationMatch=/^\/api\/projects\/([^/]+)\/conversation$/.exec(path);
    if(conversationMatch&&method==='PATCH'){
      const payload=await body(request);
      allowed(payload,new Set(['title','pinned','expected_version']),'对话设置只接受标题、置顶状态和预期版本。');
      if(!('expected_version' in payload))fail(428,'保存对话设置需要 expected_version。');
      number(payload.expected_version,'对话预期版本',0,1000000000,true);
      if(!('title' in payload)&&!('pinned' in payload))fail(400,'请选择要修改的标题或置顶状态。');
      const patch={};
      if('title' in payload){
        const title=text(payload.title,'对话标题',160,true).replace(/\s+/g,' ').trim();
        if(Array.from(title).length>80||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(title))fail(400,'对话标题须为 1–80 个可见字符。');
        patch.title=title;
      }
      if('pinned' in payload){if(typeof payload.pinned!=='boolean')fail(400,'置顶状态须为布尔值。');patch.pinned=payload.pinned;}
      return json({project_id:conversationMatch[1],...await CloudDB.updateConversation(env,conversationMatch[1],patch,payload.expected_version)});
    }
    const simplePrepareMatch=/^\/api\/projects\/([^/]+)\/simple-prepare$/.exec(path);
    if(simplePrepareMatch&&method==='POST'){
      const project=await get(env,'projects',simplePrepareMatch[1]),payload=await body(request);
      allowed(payload,new Set(['expected_revision','accept_script','delegate_visuals']),'视频制作确认参数无效。');
      if(!('expected_revision' in payload))fail(428,'请先保存当前文案，再开始制作。');
      number(payload.expected_revision,'预期版本',1,100000000,true);
      if(payload.expected_revision!==project.revision)fail(409,'文案已变化，请重新载入后再生成视频。');
      if(payload.accept_script!==true||payload.delegate_visuals!==true)fail(400,'请确认使用当前文案，并授权 AI 安排画面、配音和剪辑。');
      if(!CloudWorkflow.enabled(project))fail(409,'这份旧稿需要先另存一版，才能继续制作。');
      if(project.settings?.script_needs_rewrite)fail(409,'视频要求已经改动，请先让 AI 更新文案，再生成视频。');
      if(!CloudJobs.scriptText(project.script||{}).trim()||!project.scenes?.length)fail(409,'请先生成文案，AI 会一起准备画面。');
      const hasActive=async()=>Boolean((await CloudDB.list(env,'jobs')).some(job=>job.project_id===project.id&&['queued','running'].includes(job.status)));
      if(await hasActive())fail(409,'这条视频正在制作，请等待完成或先停止当前任务。');
      const [actors,assets,knowledge]=await Promise.all(['actors','assets','knowledge'].map(collection=>CloudDB.list(env,collection))),context={actors,assets,knowledge,workspace:CloudWorkspaceWriting.current(env)};
      // Compare the actual spoken plan to the text the owner just accepted.
      // Rebuilding this in memory never changes or discards saved shots/takes.
      const planned=CloudJobs.storyboard(structuredClone(project),context,{format:project.format,duration:project.settings?.planned_duration||30});
      const speech=rows=>(rows||[]).map(scene=>[scene.actor_id,String(scene.text||'').replace(/\s/g,'')]);
      if(!same(speech(planned.scenes),speech(project.scenes)))fail(409,'文案与待制作内容还未同步，请先让 AI 更新画面安排。');
      const report=await CloudJobs.checkProject(project,env,context),workflow=await CloudWorkflow.describe(project);
      const failures=[...report.findings,...workflow.quality.findings].filter(item=>item.level==='error');
      if(failures.length)fail(422,failures.map(item=>item.message).join('；'));
      const fingerprints={script:await CloudWorkflow.fingerprint(project,'script'),storyboard:await CloudWorkflow.fingerprint(project,'storyboard')};
      const isAccepted=current=>['script','storyboard'].every(stage=>{
        const approval=current?.workflow?.approvals?.[stage];
        return approval?.status==='approved'&&approval.fingerprint===fingerprints[stage]&&approval.mode===(stage==='script'?'user_confirmed':'delegated');
      });
      if(isAccepted(project))return json(await projectPresentation(env,project));
      const approved_at=CloudDB.now(),base={status:'approved',approved_at,project_revision:project.revision};
      const approvals={...project.workflow?.approvals,
        script:{...base,fingerprint:fingerprints.script,mode:'user_confirmed',reviewer:'站点所有者',note:'用户确认当前文案用于视频制作。'},
        storyboard:{...base,fingerprint:fingerprints.storyboard,mode:'delegated',reviewer:'站点所有者授权 AI 安排画面',note:'用户确认文案，并委托 AI 安排画面、配音和剪辑；未记录人工逐镜审阅。'}
      };
      const next={...project,workflow:{version:2,approvals},updated_at:approved_at};
      // Approval and a concurrently queued job may share a creative revision.
      // Guard the exact project payload and the task state in the same write.
      const result=await env.DB.prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='projects' AND id=? AND payload=? AND NOT EXISTS(SELECT 1 FROM records AS jobs WHERE jobs.collection='jobs' AND json_extract(jobs.payload,'$.project_id')=? AND json_extract(jobs.payload,'$.status') IN ('queued','running'))")
        .bind(JSON.stringify(next),next.updated_at,project.id,JSON.stringify(project),project.id).run();
      if(result.meta?.changes!==1){
        const current=await get(env,'projects',project.id);
        if(current.revision===project.revision&&isAccepted(current)&&!(await hasActive())&&await CloudWorkflow.fingerprint(current,'script')===fingerprints.script&&await CloudWorkflow.fingerprint(current,'storyboard')===fingerprints.storyboard)return json(await projectPresentation(env,current));
        fail(409,'文案或制作状态已变化，请重新载入后再生成视频。');
      }
      return json(await projectPresentation(env,next));
    }
    const productionReviewMatch=/^\/api\/projects\/([^/]+)\/production-review$/.exec(path);
    if(productionReviewMatch){
      const project=await get(env,'projects',productionReviewMatch[1]);
      if(method==='GET')return json(await productionReviewResponse(env,project,await CloudDB.get(env,'production_reviews',project.id)));
      if(method==='POST')return json(await updateProductionReview(env,project,await body(request)));
    }
    let workflowMatch=/^\/api\/projects\/([^/]+)\/workflow$/.exec(path);
    if(workflowMatch) {
      const project=await get(env,'projects',workflowMatch[1]);
      if(!CloudWorkflow.enabled(project))fail(409,'请先另存为导演稿，再使用分阶段审阅。');
      if(method==='GET')return json(await CloudWorkflow.describe(project));
      if(method==='POST') {
        const payload=await body(request);
        allowed(payload,new Set(['expected_revision','action','stage','note','acknowledge_requirements']),'阶段审阅参数无效。');
        if(payload.expected_revision!==project.revision)fail(409,'内容已变化，请保存并重新载入后再审阅。');
        if(!['approve','reopen'].includes(payload.action)||!['script','storyboard','final'].includes(payload.stage))fail(400,'请选择有效的审阅阶段与操作。');
        if('acknowledge_requirements' in payload&&(typeof payload.acknowledge_requirements!=='boolean'||payload.stage!=='script'||payload.action!=='approve'))fail(400,'新的创作要求只能在明确确认剧本时接受。');
        const acknowledging=payload.acknowledge_requirements===true&&project.settings?.script_needs_rewrite===true;
        const reviewed=acknowledging?{...project,settings:{...project.settings,script_needs_rewrite:false}}:project;
        const note=text(payload.note||'','审阅意见',2000),workflow=await CloudWorkflow.describe(reviewed);
        let reviewRecord;
        if(payload.action==='approve') {
          if(workflow.stages[payload.stage].status==='empty')fail(409,'这个阶段还没有内容，请先准备内容再审阅。');
          if(reviewed.settings?.script_needs_rewrite)fail(409,'故事要求已变化，请先完成新稿，或明确确认已按新的创作要求手工改稿并核对。');
          if(payload.stage!=='script'&&workflow.stages.script.status!=='approved')fail(409,'请先通过当前剧本。');
          if(payload.stage==='final'&&workflow.stages.storyboard.status!=='approved')fail(409,'请先通过当前分镜。');
          const contentReport=await CloudJobs.checkProject(reviewed,env);
          const failures=contentReport.findings.filter(item=>item.level==='error'&&(!['NO_RELATION_SHOT'].includes(item.code)||payload.stage!=='script'));
          if(payload.stage!=='script')failures.push(...workflow.quality.findings.filter(item=>item.level==='error'));
          if(payload.stage==='final') {
            if(project.scenes.some(scene=>scene.media_stale||!scene.generated_video))failures.push({message:'尚有未生成或已过期的镜头，请先完成镜头制作。'});
            const allAssets=await CloudDB.list(env,'assets'),assets=new Map(allAssets.map(asset=>[asset.id,asset]));
            if(!(project.clips||[]).some(clip=>clip.track==='video'&&clip.enabled!==false)||project.clips.some(clip=>clip.track==='video'&&clip.enabled!==false&&assets.get(clip.asset_id)?.kind!=='video'))failures.push({message:'时间轴仍包含占位图片，请换成实际视频并预览。'});
            reviewRecord=await CloudDB.get(env,'production_reviews',project.id);
            const production=await CloudProductionReview.report(reviewed,{assets:allAssets,issues:productionReviewState(reviewed,reviewRecord).issues});
            failures.push(...production.findings.filter(item=>item.level==='error'));
          }
          if(failures.length)fail(422,failures.map(item=>item.message).join('；'));
        }
        const approvals={...(project.workflow?.approvals||{})};
        if(payload.action==='approve')approvals[payload.stage]={status:'approved',fingerprint:await CloudWorkflow.fingerprint(reviewed,payload.stage),approved_at:CloudDB.now(),project_revision:project.revision,note,reviewer:'站点所有者',...(acknowledging?{requirements_reviewed:true}:{})};
        else for(const stage of ['script','storyboard','final'].slice(['script','storyboard','final'].indexOf(payload.stage)))delete approvals[stage];
        const next={...reviewed,workflow:{version:2,approvals},updated_at:CloudDB.now()};
        let approvalSQL="UPDATE records SET payload=?,updated_at=? WHERE collection='projects' AND id=? AND payload=?",approvalArgs=[JSON.stringify(next),next.updated_at,project.id,JSON.stringify(project)];
        if(payload.action==='approve'&&payload.stage==='final'){
          approvalSQL+=reviewRecord?" AND EXISTS(SELECT 1 FROM records AS r WHERE r.collection='production_reviews' AND r.id=? AND r.payload=?)":" AND NOT EXISTS(SELECT 1 FROM records AS r WHERE r.collection='production_reviews' AND r.id=?)";
          approvalArgs.push(project.id);if(reviewRecord)approvalArgs.push(JSON.stringify(reviewRecord));
        }
        const result=await env.DB.prepare(approvalSQL).bind(...approvalArgs).run();
        if(result.meta?.changes!==1)fail(409,'审阅期间作品已变化，请重新载入后再操作。');
        return json(await projectPresentation(env,next));
      }
    }
    const takeMatch=/^\/api\/projects\/([^/]+)\/takes$/.exec(path);
    if(takeMatch&&method==='POST') {
      const project=await get(env,'projects',takeMatch[1]),payload=await body(request);
      allowed(payload,new Set(['expected_revision','scene_id','take_id']),'镜头版本参数无效。');
      if(!CloudWorkflow.enabled(project)||payload.expected_revision!==project.revision)fail(409,'请保存并重新载入当前导演稿。');
      if((await CloudDB.list(env,'jobs')).some(job=>job.project_id===project.id&&['queued','running'].includes(job.status)))fail(409,'请先完成或停止当前制作任务再切换镜头版本。');
      const draft=structuredClone(project),scene=draft.scenes.find(scene=>scene.id===payload.scene_id),take=scene?.takes?.find(take=>take.id===payload.take_id);
      if(!take)fail(404,'镜头版本不存在。');
      const asset=await get(env,'assets',take.asset_id);if(asset.kind!=='video')fail(400,'此版本不是视频。');
      scene.video_asset_id=asset.id;scene.asset_id=asset.id;scene.generated_video=true;const length=take.slice_start===undefined?asset.duration:take.duration;
      if(take.slice_start!==undefined&&(!Number.isFinite(take.slice_start)||take.slice_start<0||!(length>=.04)||take.slice_start+length>asset.duration+.001))fail(400,'连拍片段范围无效。');
      scene.video_duration=length;scene.duration=length;scene.active_take_id=take.id;scene.media_stale=take.source_signature!==CloudWorkflow.mediaSignature(scene,draft);
      CloudJobs.assembleShots(draft,{assets:await CloudDB.list(env,'assets')},new Set([scene.id]));
      return json(await projectPresentation(env,await CloudDB.updateProject(env,project.id,{scenes:draft.scenes,clips:draft.clips,settings:draft.settings},payload.expected_revision,true)));
    }
    let match = /^\/api\/projects\/([^/]+)$/.exec(path);
    if (match) {
      const current = await get(env,'projects',match[1],method === 'DELETE');
      if (method === 'DELETE') {
        const payload = await body(request); allowed(payload,new Set(['expected_revision','stop_pending_exports']),'删除作品参数无效。');
        if ('stop_pending_exports' in payload && typeof payload.stop_pending_exports !== 'boolean') fail(400,'停止待导出任务的选项须为布尔值。');
        if (!('expected_revision' in payload)) fail(428,'删除作品需要 expected_revision。');
        number(payload.expected_revision,'预期版本',1,100000000,true);
        const project = await CloudDB.setProjectDeleted(env,current.id,payload.expected_revision,true,{stopPendingExports:payload.stop_pending_exports});
        const remaining = (await CloudDB.list(env,'projects')).filter(item => !item.deleted_at);
        return json({ok:true,project:await projectPresentation(env,project),next_project_id:remaining.find(item => item.settings?.video_engine === 'happywan' && item.settings?.happywan_mode === 'audio_track')?.id || remaining[0]?.id || null});
      }
      if (method === 'GET') return json(await projectPresentation(env,current));
      if (method === 'PATCH') {
        const payload = await body(request); if (!('expected_revision' in payload)) fail(428,'保存项目需要 expected_revision。');
        number(payload.expected_revision,'预期版本',1,100000000,true);
        const { expected_revision,expected_series_version,...patch } = payload;
        await validateProject(env,patch);
        await applySeriesEdit(env,current,patch,expected_series_version);
        const editingSeries=Boolean(patch.settings&&'series_version' in patch.settings);
        const nonCreativeSettings=new Set(['series','series_version','theme','safe_area','timeline_zoom','playhead','library_collapsed',...CloudBranding.retiredFlags,'effects_plan']);
        // Old read projections already disable the retired overlays. Echoing that
        // effective value or refreshing a derived plan alone must not make an
        // in-flight creative job stale. Real export choices still count.
        const contentChange=Object.entries(patch).some(([key,value])=>key==='settings'
          ?Object.entries(value).some(([setting,item])=>!nonCreativeSettings.has(setting)&&!same(item,current.settings?.[setting]))
          :!same(key==='topic_id'?value||null:value,key==='topic_id'?current[key]||null:current[key]));
        // A small preferences PATCH must not drop the director workflow,
        // provider mode, reviewed visual snapshots or other saved settings.
        if(patch.settings)patch.settings={...current.settings,...patch.settings};
        if(patch.settings||CloudBranding.retiredFlags.some(key=>current.settings?.[key]===true)){
          patch.settings={...current.settings,...patch.settings};
          CloudBranding.presentation(patch);
        }
        if(patch.script){
          // A previous table read only applies to the lines it reviewed.
          delete patch.script.writers_room;
          if(current.script?.writers_room&&['body','hook','cta'].every(key=>(patch.script[key]||'')===(current.script[key]||'')))
            patch.script.writers_room=current.script.writers_room;
        }
        // Story identity is authoritative on the server too: an older open tab
        // cannot relabel saved dialogue and accidentally charge for the old plot.
        const isB=current.settings?.video_engine==='happywan'&&current.settings?.happywan_mode==='audio_track';
        const hasDraft=Boolean(current.scenes?.length||[current.script?.hook,current.script?.body,current.script?.cta].some(value=>String(value||'').trim()));
        const storyChanged=['name','topic_id','format'].some(key=>key in patch&&!same(patch[key]||null,current[key]||null))||['production_brief','business_goal','practical_mode','comedy_mode','planned_duration','presenter_actor_id','content_type','content_region','opening_strategy','ending_strategy','narrative_style','editorial_brief'].some(key=>patch.settings&&key in patch.settings&&!same(patch.settings[key],current.settings?.[key]));
        if(isB&&hasDraft&&(storyChanged||current.settings?.script_needs_rewrite===true))patch.settings={...current.settings,...(patch.settings||{}),script_needs_rewrite:true};
        if(patch.script?.practical&&(!CloudPractical.matches(patch.script)||!same(current.script?.practical,patch.script.practical)))delete patch.script.practical;
        // Effect plans are derived by the server. A client may choose style/brief,
        // but cannot inject a different executable plan through a project save.
        if (patch.settings) {
          delete patch.settings.effects_plan;
          if (current.settings?.effects_plan) patch.settings.effects_plan = current.settings.effects_plan;
        }
        // Rebuild when creative inputs change, not merely because an older
        // plan exists: a theme-only save must not invalidate an in-flight job.
        const effectInputsChanged = 'scenes' in patch && !same(patch.scenes,current.scenes) || 'script' in patch && !same(patch.script,current.script) || patch.settings && ['effects_style','effects_brief','brand_bookends','brand_bookends_version',...CloudBranding.retiredFlags].some(key => key in patch.settings && !same(patch.settings[key],current.settings?.[key]));
        if (current.settings?.video_engine === 'happywan' && current.settings?.happywan_mode === 'audio_track' && effectInputsChanged) {
          const planned = { ...current, ...patch, settings:{ ...current.settings, ...(patch.settings || {}) } };
          if(CloudWorkflow.enabled(planned)) {
            const retained=planned.settings.actor_visual_snapshots||{};
            CloudBranding.snapshotVisuals(planned,{actors:await CloudDB.list(env,'actors')});
            planned.settings.actor_visual_snapshots={...planned.settings.actor_visual_snapshots,...retained};
          }
          CloudEffects.apply(planned); patch.settings = planned.settings;
        }
        await validateProject(env,projectFields({...current,...patch}),true);
        return json(await projectPresentation(env,await CloudDB.updateProject(env,current.id,patch,expected_revision,contentChange,editingSeries)));
      }
    }
    match = /^\/api\/projects\/([^/]+)\/restore$/.exec(path);
    if (match && method === 'POST') {
      const payload = await body(request); allowed(payload,new Set(['expected_revision']),'恢复作品只接受预期版本。');
      if (!('expected_revision' in payload)) fail(428,'恢复作品需要 expected_revision。');
      number(payload.expected_revision,'预期版本',1,100000000,true);
      return json(await projectPresentation(env,await CloudDB.setProjectDeleted(env,match[1],payload.expected_revision,false)));
    }
    match = /^\/api\/projects\/([^/]+)\/download$/.exec(path);
    if (match && method === 'GET') {
      const project = await get(env,'projects',match[1]);
      return json({schema_version:1,application:'xiaodu-studio',project},200,{'Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(project.name.slice(0,80)+'.xiaodu.json')}`});
    }
    match = /^\/api\/projects\/([^/]+)\/versions$/.exec(path);
    if (match) {
      const project = await get(env,'projects',match[1]);
      if (method === 'GET') return json((await CloudDB.list(env,'versions')).filter(row => row.project_id === project.id));
      if (method === 'POST') {
        const payload=await body(request);
        allowed(payload,new Set(['expected_revision','label']),'保存版本只能指定作品版本和版本名称。');
        if('expected_revision' in payload){
          number(payload.expected_revision,'作品版本',1,100000000,true);
          if(payload.expected_revision!==project.revision)fail(409,'原稿已有改动，请刷新后再保存版本。');
        }
        const label=text(payload.label||`版本 ${project.revision}`,'版本名称',200,true);
        const record=CloudDB.stamp({id:CloudDB.uid('version'),project_id:project.id,label,project_revision:project.revision,snapshot:project});
        const result=await insertFromCurrent(env,'versions',record,project);
        if(result.meta?.changes!==1)fail(409,'保存时原稿发生了变化，请刷新后再试。');
        return json(record,201);
      }
    }
    match = /^\/api\/projects\/([^/]+)\/versions\/([^/]+)\/restore$/.exec(path);
    if (match && method === 'POST') {
      const payload=await body(request),version=await get(env,'versions',match[2]); if(version.project_id!==match[1])fail(404,'该版本不属于当前项目。');
      if(!('expected_revision' in payload))fail(428,'恢复版本需要 expected_revision。');number(payload.expected_revision,'预期版本',1,100000000,true);
      const patch=projectFields(version.snapshot);CloudBranding.presentation(patch);await validateProject(env,patch,true);
      // Historical plans are derived output, not immutable executable input.
      if(patch.settings?.video_engine==='happywan'&&patch.settings?.happywan_mode==='audio_track')CloudEffects.apply(patch);
      return json(await projectPresentation(env,await CloudDB.updateProject(env,match[1],patch,payload.expected_revision)));
    }
    match = /^\/api\/projects\/([^/]+)\/review$/.exec(path);
    if (match && method === 'POST') {
      const payload=await body(request),project=await get(env,'projects',match[1]);
      if(!['approved','rejected'].includes(payload.decision))fail(400,'审核决定须为 approved 或 rejected。');
      if(payload.expected_revision!==project.revision)fail(409,'项目版本已变化，请重新检查当前版本。');
      const reviewer=text(payload.reviewer||'站点所有者','审核人',100,true),note=text(payload.note||'','审核备注',10000);
      const check=await CloudJobs.checkProject(project,env),findings=[...(check.findings||[])];
      if(!project.scenes?.length&&!findings.some(row=>row.code==='NO_SCENES'))findings.push({level:'error',code:'NO_SCENES',message:'项目没有分镜。'});
      if(!project.clips?.length&&!findings.some(row=>row.code==='NO_CLIPS'))findings.push({level:'error',code:'NO_CLIPS',message:'项目时间轴为空。'});
      if(payload.decision==='approved'&&findings.some(row=>row.level==='error'))fail(409,'存在阻断问题：'+findings.filter(row=>row.level==='error').map(row=>row.message).join('；'));
      const review=CloudDB.stamp({id:CloudDB.uid('review'),project_id:project.id,project_revision:project.revision,status:payload.decision,findings,reviewer,note});
      const insert=env.DB.prepare("INSERT INTO records(collection,id,payload,created_at,updated_at) SELECT 'reviews',?,?,?,? WHERE EXISTS(SELECT 1 FROM records WHERE collection='projects' AND id=? AND CAST(json_extract(payload,'$.revision') AS INTEGER)=? AND json_extract(payload,'$.deleted_at') IS NULL)").bind(review.id,JSON.stringify(review),review.created_at,review.updated_at,project.id,project.revision);
      const update=env.DB.prepare("UPDATE records SET payload=json_set(payload,'$.review_status',?,'$.updated_at',?),updated_at=? WHERE collection='projects' AND id=? AND CAST(json_extract(payload,'$.revision') AS INTEGER)=? AND json_extract(payload,'$.deleted_at') IS NULL").bind(payload.decision,review.updated_at,review.updated_at,project.id,project.revision);
      const results=await env.DB.batch([insert,update]);if(results[0].meta?.changes!==1||results[1].meta?.changes!==1)fail(409,'审核过程中项目已更新，请重新审核。');
      return json(review);
    }
    if(path==='/api/actors'&&method==='POST')return json(await createActor(env,await body(request)),201);
    if(path==='/api/actors'&&method==='GET')return json((await CloudDB.list(env,'actors')).map(actorPresentation));
    match=/^\/api\/actors\/([^/]+)\/appearance$/.exec(path);
    if(match&&method==='POST')return json(actorPresentation(await CloudAppearance.activate(env,CloudDB,match[1],await body(request))));
    match=/^\/api\/actors\/([^/]+)$/.exec(path);
    if(match&&method==='PATCH') {
      const payload=await body(request),actor=await get(env,'actors',match[1]);
      allowed(payload,new Set(['name','role','look','scenes','performance','voice','unlock_voice','portrait_asset_id','preview_asset_id','sample_asset_id']),'未知演员字段。');
      for(const field of ['name','role','look','scenes','performance'])if(field in payload)actor[field]=text(payload[field],field,5000,field==='name');
      actor.voice ||= {};
      let voiceChanged=false;
      if(payload.unlock_voice===true)actor.voice.locked=false;
      if('voice' in payload) {
        const voice=payload.voice;allowed(voice,new Set(['provider','model','voiceId','speed','volume','pitch','locked','label','audition_status']),'音色配置无效。');
        const changed=Object.entries(voice).some(([key,value])=>key!=='audition_status'&&!same(value,actor.voice[key]));
        if(actor.voice.locked&&changed&&payload.unlock_voice!==true)fail(409,'此演员音色已锁定，请先明确解锁再修改。');
        for(const key of ['provider','model','voiceId','label','audition_status'])if(key in voice)text(voice[key],key,300);
        for(const [key,label,lo,hi]of [['speed','参考配音语速',.5,2],['volume','参考配音音量',.5,2],['pitch','参考配音音调',-12,12]])if(key in voice)number(voice[key],label,lo,hi,key==='pitch');
        if('locked'in voice&&typeof voice.locked!=='boolean')fail(400,'音色锁定状态须为布尔值。');
        voiceChanged=['provider','model','voiceId','speed','volume','pitch'].some(key=>key in voice&&!same(voice[key],actor.voice[key]));
        actor.voice={...actor.voice,...voice,revision:(actor.voice.revision||1)+1};
        if(voiceChanged){
          actor.voice.audition_status='pending';
          if(actor.sample_asset_id===CloudNoirCast.find(actor.id)?.sample.id&&actor.sample_asset_id){
            actor.sample_asset_id=null;actor.sample_url='';actor.sample=null;
          }
        }
      }
      for(const field of ['portrait','preview','sample']) {
        const aid=payload[field+'_asset_id'];if(!aid)continue;
        const asset=await get(env,'assets',aid);if(asset.kind!==(field==='sample'?'audio':'image'))fail(400,'演员素材类型不匹配。');
        actor[field+'_url']=asset.url;actor[field+'_asset_id']=aid;
        if(field==='sample')actor.sample={text:asset.text||'',duration_seconds:asset.duration||0,kind:'用户选择的音频素材；仅在台词一致时用于配音'};
      }
      const updated=CloudDB.stamp(actor),statements=[CloudDB.putStatement(env,'actors',updated)];
      // The connection test uses XiaoDu. An old successful voice/model test
      // cannot validate a newly selected voice; keep saved media untouched.
      if(actor.id==='xiaodu'&&voiceChanged)statements.push(env.DB.prepare("DELETE FROM records WHERE collection='settings_verification' AND id='tts'"));
      await CloudDB.invalidateAffected(env,{actor_id:actor.id},statements);return json(actorPresentation(updated));
    }
    if(path==='/api/assets'&&method==='GET')return json(await CloudDB.list(env,'assets'));
    if(path==='/api/assets/upload'&&method==='POST')return upload(request,env);
    match=/^\/api\/assets\/([^/]+)$/.exec(path);
    if(match&&method==='DELETE') {
      const asset=await get(env,'assets',match[1]);if(asset.origin!=='upload')fail(409,'原始演员资产和生成任务产物不能在素材库直接删除。');
      // Replay films, including older cuts, are the actual deliverables.
      // Trashed projects also need them when the user restores the work.
      if(asset.reference_project_id)fail(409,'这是复拍作品的成片，不能从素材库直接删除。');
      for(const project of await CloudDB.list(env,'projects'))if([...(project.scenes||[]),...(project.clips||[])].some(row=>row.asset_id===asset.id||row.audio_asset_id===asset.id||row.reference_asset_ids?.includes(asset.id))||Object.values(project.settings?.actor_visual_snapshots||{}).some(visual=>visual.portrait_asset_id===asset.id))fail(409,'素材仍被项目使用，请先移除引用。');
      for(const actor of await CloudDB.list(env,'actors'))if(['portrait_asset_id','preview_asset_id','sample_asset_id'].some(key=>actor[key]===asset.id))fail(409,'素材仍被演员使用。');
      const key=asset._object_key || asset.url?.replace(/^\/media\//,'');if(!/^uploads\/[\w.-]+$/.test(key||''))fail(403,'不允许删除该文件。');
      // Keep an archival object until references can no longer race a delete.
      // R2 lifecycle cleanup can remove objects with no D1 asset record later.
      await CloudPosts.removeAsset(env,asset.id);return json({ok:true});
    }
    if(path==='/api/topics') {
      if(method==='GET')return json(await CloudDB.list(env,'topics'));
      if(method==='POST'){const payload=await body(request);validateTopic(payload);return json(await CloudDB.put(env,'topics',{id:CloudDB.uid('topic'),angle:'',format:'口播',audience:'中小企业经营者',status:'idea',source_ids:[],...payload}),201);}
    }
    match=/^\/api\/topics\/([^/]+)$/.exec(path);
    if(match){const current=await get(env,'topics',match[1]);if(method==='PATCH'){const payload=await body(request);validateTopic(payload,true);return json(await CloudDB.put(env,'topics',{...current,...payload}));}
      if(method==='DELETE'){const stamp=CloudDB.now();await env.DB.batch([env.DB.prepare("UPDATE records SET payload=json_set(payload,'$.topic_id',NULL,'$.updated_at',?),updated_at=? WHERE collection='projects' AND json_extract(payload,'$.topic_id')=?").bind(stamp,stamp,current.id),env.DB.prepare("DELETE FROM records WHERE collection='topics' AND id=?").bind(current.id)]);return json({ok:true});}}
    if(path==='/api/knowledge') {
      if(method==='GET')return json(await CloudDB.list(env,'knowledge'));
      if(method==='POST'){const payload=await body(request);validateKnowledge(payload);return json(await CloudDB.put(env,'knowledge',{id:CloudDB.uid('knowledge'),url:'',region:'',effective_date:'',expiry_date:'',status:'unverified',...payload}),201);}
    }
    match=/^\/api\/knowledge\/([^/]+)$/.exec(path);
    if(match){const current=await get(env,'knowledge',match[1]);if(method==='PATCH'){const payload=await body(request);validateKnowledge(payload,true);const updated={...current,...payload};validateKnowledge(Object.fromEntries(['title','content','url','region','effective_date','expiry_date','status'].map(key=>[key,updated[key]||''])));const stamped=CloudDB.stamp(updated);await CloudDB.invalidateAffected(env,{knowledge_id:current.id},[CloudDB.putStatement(env,'knowledge',stamped)]);return json(stamped);}
      if(method==='DELETE'){const result=await env.DB.prepare("DELETE FROM records WHERE collection='knowledge' AND id=? AND NOT EXISTS(SELECT 1 FROM records AS p,json_each(p.payload,'$.script.source_ids') AS s WHERE p.collection='projects' AND s.value=?)").bind(current.id,current.id).run();if(result.meta?.changes!==1)fail(409,'该知识仍被脚本引用，请先解除引用。');return json({ok:true});}}
    return null;
  }
  return { handle, json, validateProject, publicData };
})();

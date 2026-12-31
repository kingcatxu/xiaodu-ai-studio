import { ShotRhythm } from '../web/shot-rhythm.js';
import { CloudDB } from './db.js';
import { CloudJobs } from './jobs.js';
import { CloudWorkspaceWriting } from './workspace-writing.js';

// Accept only the spoken lines and the user's casting, never a saved project
// or model-generated settings. Construct and verify the complete board before
// inserting anything, so a failed casting attempt leaves no empty project.
export const CloudScriptBoard=(()=>{
  const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
  const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
  function prepare(data,replay=false){
    if(!exact(data,['title','format','lines','request_id'])||typeof data.request_id!=='string'||!/^board_[a-z0-9_-]{8,100}$/i.test(data.request_id))fail('请重新打开原稿分镜再保存。');
    if(typeof data.title!=='string'||!data.title.trim()||data.title.length>80||/[\r\n]/.test(data.title))fail('请填写 1 到 80 字的片名。');
    const {format,lines,request_id}=data,name=data.title.trim();
    if(!['口播','短剧'].includes(format)||!Array.isArray(lines)||!lines.length||lines.length>60)fail('请保留 1 到 60 个镜头，选择口播或短剧。');
    let length=0;
    const body=lines.map((line,i)=>{
      if(!exact(line,['text','actor_id'])||typeof line.actor_id!=='string'||!line.actor_id||line.actor_id.length>100||/[\s：:]/u.test(line.actor_id))fail('请为第 '+(i+1)+' 镜选一位演员。');
      if(typeof line.text!=='string'||!line.text.trim()||line.text.length>120||/[\u0000-\u001f\u007f]/u.test(line.text)||/https?:\/\/|www\./i.test(line.text))fail('请检查第 '+(i+1)+' 镜，每镜 1 到 120 字，只放台词。');
      length+=line.text.length;
      return line.actor_id+'：'+line.text.trim();
    }).join('\n');
    if(length>6000)fail('台词超过 6000 字，请分集制作。');
    const cast=[...new Set(lines.map(l=>l.actor_id))],solo=format==='口播';
    if(solo?cast.length!==1:cast.length<2||cast.length>6)fail('口播选一位主讲，短剧选 2 到 6 位不同的演员。');
    if(!replay&&solo&&lines.length>10)fail('单条口播最多 10 镜，请合并几句或分集拍摄。');
    const duration=Math.max(15,Math.min(45,Math.round(length/5.2)));
    return {request_id,name,format,script:{title:name,body,hook:'',cta:'',mode:'manual'},
      settings:{creator_mode:'simple',director_mode:'single',video_engine:'happywan',happywan_mode:'audio_track',
        ...(solo?{presenter_actor_id:cast[0],casting_mode:'auto'}:{cast_actor_ids:cast,casting_mode:'manual'}),
        planned_duration:duration,story_workflow_version:2,delivery_style:'lively',content_type:'business_story',
        brand_mark:false,brand_ai_label:false,brand_bookends:false,brand_motto:false,auto_caption:false,show_title:false,effects_style:'subtle'}};
  }
  async function apply(project,env,lines){
    const [actors,assets,knowledge]=await Promise.all(['actors','assets','knowledge'].map(k=>CloudDB.list(env,k)));
    const ids=new Set(actors.map(a=>a.id));
    if(lines.some(l=>!ids.has(l.actor_id)))fail('有演员已不在本空间，请刷新后重新选角。');
    const ctx={actors,assets,knowledge,workspace:CloudWorkspaceWriting.current(env)};
    const rhythm=ShotRhythm.plan(lines,project.format),solo=project.format==='口播';
    const cast=[...new Set(lines.map(l=>l.actor_id))];
    const place='按片名和对白还原同一处真实场景，环境符合人物身份。片名仅供理解，不在画面中写字。';
    project.script.scene_directions=lines.map(({actor_id},i)=>{
      const {beat,action,framing}=rhythm[i];
      const size=cast.length>2?'关系中景':framing;
      return {line:i+1,actor_id,source:'brief',setting:place,action,beat,shot_size:size,
        camera:'竖屏 9:16，'+size+'，以说话者为焦点，机位稳定',
        ...(solo?{visible_actor_ids:[actor_id],blocking:'主讲人面向镜头，保持同一机位方向',interaction:'按说话节奏做小幅手势'}:
          cast.length===2?{visible_actor_ids:[...cast],blocking:cast[0]+'在画面左侧，'+cast[1]+'在右侧，视线相对，换拍摄角度时不交换位置',
            interaction:'对方用目光和细微表情回应，给正在说话的人留出空间'}:{}),
        scene_cut:false,continuity:'承接上一镜的视线、动作和物件位置，服装与光线一致'};
    });
    if(project.script.replay?.version===1)project.script.scene_directions.forEach((d,i)=>{
      const {action,visual,sound,at}=lines[i];
      d.action=action.trim();
      d.reference_fx={visual,sound,at};
      const ref=project.script.replay.source;
      d.setting=(ref.kind==='chapters'&&ref.id==='7724990645533756723'?'暖木书房，左侧虚化书架，右侧暖橘墙和绿植，木桌右边一摞书。主讲人着深色西装、浅色内搭，正对镜头。':'')+'按动作描述布置真实场景，保留本片演员形象，不画文字、数字、水印或标志。';
    });
    const patch=CloudJobs.storyboard(project,ctx,{format:project.format,duration:project.settings.planned_duration});
    if(patch.scenes.length!==lines.length||patch.scenes.some((s,i)=>s.actor_id!==lines[i].actor_id||s.text!==lines[i].text.trim()))
      fail('分镜与原稿不一致，已停止保存。请检查角色与分行。',422);
    Object.assign(project,patch);
    // Keep the staged eyelines and both actors' positions when revalidating.
    project.script.scene_directions=project.scenes.map(s=>structuredClone(s.direction));
  }
  return {prepare,apply};
})();

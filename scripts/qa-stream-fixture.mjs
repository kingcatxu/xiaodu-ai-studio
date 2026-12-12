// One disposable local QA project. Never imported by the production bundle.
import {CloudDB} from '../worker/db.js';
import {CloudJobs} from '../worker/jobs.js';

export async function prepareSceneQuoteFixture(env,worker){
  if(env.XIAODU_LLM_MODEL!=='qa-stream-fixture')throw new Error('Scene fixture requires the isolated local QA environment.');
  const request=async(path,data,method='POST')=>{
    const response=await worker.fetch(new Request('http://local-qa.example'+path,{method,headers:{'content-type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})}),env,{waitUntil(){}});
    const result=await response.json();if(!response.ok)throw new Error(result.detail||'本地示例准备失败。');return result;
  };
  const lines=[
    '找财税服务，先把你最头疼的事说清楚。',
    '这里是深圳市子都信息咨询有限公司，帮你理清经营中的财税问题。',
    '先看清每月服务范围，再比较价格，沟通会更省心。',
    '把你想问的问题留给小都，我们从具体事情聊起。'
  ];
  const title='镜头与引用检查 · 四段口播';
  const script={title,hook:'',body:lines.map(line=>'小都：'+line).join('\n'),cta:'',source_ids:[],mode:'ai',assistant_note:'按四段自然口播整理：先提问题，再介绍服务，最后邀请观众从一件具体事情聊起。',generation:{model:'qa-stream-fixture',request_id:'qa-scene-source',usage:{prompt_tokens:0,completion_tokens:0,total_tokens:0}},scene_directions:lines.map((_,index)=>({line:index+1,actor_id:'xiaodu',visible_actor_ids:['xiaodu'],setting:'明亮的工作桌旁',action:'面对观众自然讲述',camera:'稳定半身',scene_cut:false}))};
  const created=await request('/api/projects',{name:title,format:'口播',script,settings:{creator_mode:'simple',story_workflow_version:2,content_type:'brand_intro',content_region:'national',production_brief:'向第一次了解公司的经营者介绍服务。',business_goal:'让合适的客户了解服务',planned_duration:40,script_needs_rewrite:false,video_engine:'happywan',happywan_mode:'audio_track',auto_caption:false,show_title:false,brand_bookends:false,brand_ai_label:false,opening_strategy:'auto',ending_strategy:'auto'}});
  const initial=await CloudDB.get(env,'projects',created.id),context={actors:await CloudDB.list(env,'actors'),assets:await CloudDB.list(env,'assets')};
  const plan=CloudJobs.storyboard(initial,context,{duration:40});
  if(plan.scenes?.length!==4)throw new Error('本地示例必须保留四个独立镜头。');
  await request(`/api/projects/${created.id}`,{...plan,settings:{...initial.settings,...plan.settings,script_needs_rewrite:false},expected_revision:initial.revision},'PATCH');
  const project=await CloudDB.get(env,'projects',created.id),at=new Date().toISOString(),jobId=CloudDB.uid('job');
  const job={id:jobId,project_id:project.id,project_revision:project.revision,kind:'script',options:{mode:'ai',creator_mode:'simple',user_message:'帮我写一份四段口播，介绍子都的服务。'},status:'completed',phase:'completed',progress:100,message:'本地 QA 示例稿已准备。',error:null,created_at:at,updated_at:at,completed_at:at,steps:[{kind:'script',status:'completed',completed_at:at},{kind:'storyboard',status:'completed',completed_at:at}],step_index:2,result:{mode:'ai',output_revision:project.revision,stale:false,awaiting_browser_render:false,assistant_note:script.assistant_note,project_patch:{script:project.script,scenes:project.scenes,clips:project.clips,format:project.format,settings:project.settings}},model_usage:{model:'qa-stream-fixture',request_id:'qa-scene-source',usage:{prompt_tokens:0,completion_tokens:0,total_tokens:0}}};
  await CloudDB.put(env,'jobs',job);
  return {project_id:project.id,project_name:project.name,job_id:job.id,revision:project.revision,scene_ids:project.scenes.map(scene=>scene.id),scene2_text:project.scenes[1].text,quote_text:'服务范围',replacement:'具体服务事项'};
}

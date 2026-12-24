'use strict';
// Build a throwaway edit decision list. Never PUT a rough cut into a live project.
window.XiaoduLocalCut=(()=>{
  const offset=c=>Number(c.in??c.trim_start??0);
  const usable=url=>typeof url==='string'&&/^\/media\/(?:uploads|outputs)\//.test(url)&&!url.includes('..')&&!url.includes('\\');
  const inside=(s,d,lower,length)=>Number.isFinite(lower)&&Number.isFinite(length)&&s>=lower-.002&&s+d<=lower+length+.002;
  function build({project:p,assets=[],output},segments){
    if(!Array.isArray(segments)||!segments.length||segments.length>600)throw Error('先选好要保留的镜头。');
    const sources=new Map(assets.map(a=>[a.id,a]));
    const tracks=(p.clips||[]).filter(c=>c.enabled!==false),video=tracks.filter(c=>c.track==='video');
    const original=new Map((p.scenes||[]).map(s=>[s.id,s]));
    const final=segments[0].source==='output',render=output?.result;
    if(final){
      if(!output||output.status!=='completed'||output.project_id!==p.id||render?.stale||
        Number(render?.output_revision)!==Number(p.revision)||!usable(render?.video_url))throw Error('成片和当前稿不一致，请重新打开最新作品。');
      sources.set('cut-final',{id:'cut-final',kind:'video',url:render.video_url,name:'当前成片'});
    }
    const clips=[],used=new Set();
    let cursor=0;
    for(const [i,seg] of segments.entries()){
      const {sceneId,start,duration}=seg,scene=original.get(sceneId);
      if(!scene||(!final&&scene.media_stale)||seg.source!==(final?'output':'timeline')||
        !Number.isFinite(start)||start<0||!Number.isFinite(duration)||duration<.01||cursor+duration>600.01)throw Error('第 '+(i+1)+' 段时间或素材有变化，请重新选取。');
      const slot={id:'v'+i,scene_id:sceneId,track:'video',start:cursor,duration,enabled:true};
      if(final){
        if(Number(render.duration)>0&&start+duration>Number(render.duration)+.1)throw Error('选取范围超出当前成片。');
        clips.push({...slot,asset_id:'cut-final',in:start,native_audio:true,volume:1});
        used.add('cut-final');
      }else{
        const src=video.find(c=>(c.scene_id===sceneId||video.length===1&&c.asset_id&&c.asset_id===p.settings?.happywan_output_asset_id)&&(!seg.clipId||seg.clipId===c.id)&&inside(start,duration,Number(c.start),Number(c.duration)));
        const media=sources.get(src?.asset_id);
        if(!src||src.stale||!media||media.kind!=='video'||!usable(media.url)||!(offset(src)>=0))throw Error('第 '+(i+1)+' 段没有匹配的视频，请先合成当前版本。');
        const sound=src.native_audio===true||media.pipeline_audio==='native_happywan';
        clips.push({...src,...slot,in:offset(src)+Math.max(0,start-Number(src.start)),volume:src.volume??(sound?1:0)});
        used.add(src.asset_id);
        // Carry only the existing enabled audio at the same source time, including split voice tracks.
        for(const c of tracks){
          if(c.track!=='audio'||(c.volume??1)<=0)continue;
          const a=Math.max(start,+c.start),b=Math.min(start+duration,+c.start+(+c.duration));
          if(!(b>a+.00001))continue;
          const asset=sources.get(c.asset_id);
          if(c.stale||!usable(asset?.url)||!(offset(c)>=0))throw Error('配音素材需要更新，暂不能导出这一版。');
          clips.push({...c,id:'a'+clips.length,start:cursor+a-start,in:offset(c)+a-(+c.start),duration:b-a});
          used.add(c.asset_id);
        }
      }
      cursor+=duration;
    }
    // A final file already contains its overlays. Raw shot cuts are deliberately clean.
    const settings={creator_mode:'simple',story_workflow_version:2,content_type:'business_story',brand_mark:false,brand_bookends:false,show_title:false,auto_caption:false,effects_style:'off'};
    const project={format:p.format,width:p.width||1080,height:p.height||1920,fps:p.fps||25,settings,clips,scenes:[]};
    return {project,assets:[...used].map(id=>sources.get(id)),actors:[]};
  }
  async function download(input,{segments,signal,onProgress},stillCurrent){
    if(signal?.aborted||!stillCurrent())throw Error('作品有更新，请重新打开粗剪。');
    const snap=build(input,segments);
    if(!window.CloudExport?.frameSupport())throw Error('这个浏览器暂不能导出粗剪 MP4。请用新版 Chrome 或 Edge 打开，或先下载剪辑清单。');
    const out=await window.CloudExport.record(snap,{engine:'frame',localCut:true,signal,onProgress});
    if(signal?.aborted||!stillCurrent())throw Error('导出已停止，当前作品有变化。');
    if(!out.blob?.size||out.container!=='mp4')throw Error('浏览器没有生成有效的 MP4。');
    const link=document.createElement('a'),url=URL.createObjectURL(out.blob);
    const name=String(input.workTitle||input.project.script?.title||input.project.name||'作品').replace(/[\\/:*?"<>|\u0000-\u001f]/g,' ').trim();
    link.href=url;link.download=name.slice(0,64)+'-粗剪.mp4';
    try{document.body.append(link);link.click();onProgress?.({progress:100,message:'已生成 MP4，请查看浏览器下载。'});}
    finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
  }
  return {build,download};
})();

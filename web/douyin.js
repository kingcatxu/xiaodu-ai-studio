import {cleanDouyinSummary,douyinDraft,makeZip} from './douyin-data.js';

const sizes={
  landscape:[[1440,1080,'4:3'],[1920,1080,'16:9']],
  portrait:[[1080,1440,'3:4'],[1080,1920,'9:16']]
};
const labels={landscape:'横版封面',portrait:'竖版封面'};

export function topicsFrom(text){
  return [...new Set(text.split(/[\s#＃,，、;；]+/u).map(item=>item.trim()).filter(Boolean))].map(word=>'#'+word);
}

export function draftFor(job,project){
  const revision=job.result.output_revision??job.project_revision;
  const current=job.project_id===project?.id&&!job.result.stale&&revision===project?.revision;
  const source=job.result.douyin_draft;
  if(source){
    // Older exports could freeze the entire script in this field. Keep valid
    // snapshots as-is. Only the exact same revision may supply replacement copy.
    if(cleanDouyinSummary(source.description,current?project.script||{}:{}))return {draft:source,current};
    const description=current?douyinDraft(project).description:'';
    return {draft:{...source,description},current};
  }
  if(current)return {draft:douyinDraft(project),current:true};
  const name=job.result.assets?.[0]?.name?.replace(/\.(mp4|webm)$/i,'');
  return {draft:{title:name||'',description:'',topics:[]},current:false};
}

export function videoContainer(data){
  if(data.length>=12&&String.fromCharCode(...data.subarray(4,8))==='ftyp')return 'mp4';
  if(data.length>=4&&data[0]===0x1a&&data[1]===0x45&&data[2]===0xdf&&data[3]===0xa3)return 'webm';
  throw new Error('成片内容不完整，请重新下载视频。');
}

export function cropWindow(width,height,targetW,targetH,position=.5){
  const scale=Math.max(targetW/width,targetH/height);
  const w=targetW/scale,h=targetH/scale;
  return [(width-w)*position,(height-h)*position,w,h];
}

// Use the finished video's public copy only, never a later revision or private script.
export function suggestedComment({title='',description=''}){
  if(!description)return '';
  const text=title+' '+description;
  const topics=[
    [/登记住所|登记地址|注册地址|迁址|搬办公室|地址变更|住所变更/,'公司搬迁后，谁核对过营业执照上的地址？','迁址'],
    [/货代|跨境.{0,20}(?:运费|保证金|舱位|发票)/,'你们跟货代结算时，运费、预付和保证金能分开核对吗？','货代'],
    [/股东变更|股权转让|变更股东|变更法定代表人/,'你们的变更办到哪一步了？签完协议，还是已核对登记信息？','变更'],
    [/公司注销|注销公司|注销登记/,'准备注销时，你们先碰到的是账务问题，还是登记问题？','注销'],
    [/质保金|保修金|质保款/,'你们合同里留的质保金，结算单和到账记录能逐笔对上吗？','质保金'],
    [/网店|电商|平台结算|平台扣费|直播带货|平台报送|投流费/,'你家店做账时，除了银行到账，还会交订单、退款和平台扣费明细吗？','网店对账'],
    [/工程款|工程结算|装修增项/,'你们项目的增项签证、结算单和实际收款，哪一步最容易对不上？','工程对账'],
    [/模具费|开模费|加工费/,'你们开模和量产分开结算吗？哪笔款最难和订单对上？','工厂对账'],
    [/个人码|私户收款|个人账户收款/,'店里不同收款渠道的货款，月底怎样跟销售记录核对？','收款'],
    [/发票|开票/,'你们遇到的开票问题，卡在业务内容、金额还是购买方信息？','开票'],
    [/代收货款|运费结算|运单/,'你们按运单核过代收款和运费吗？','运单'],
    [/团购核销|外卖账单|外卖结算/,'店里的核销记录和平台结算单，你们一般怎么对？','门店对账']
  ];
  const match=topics.find(([pattern])=>pattern.test(text));
  return match?match[1]+' 想咨询子都可私信「'+match[2]+'」，只说行业和难点，不发账号或单据。':'';
}

export function douyinZip({video,covers,title,description,topicText,pinnedComment=''}){
  title=title.trim();description=description.trim();
  const topics=topicsFrom(topicText);
  if(!title||!description||!topics.length)throw new Error('请填写作品标题、作品简介和话题。');
  const videoName='成片.'+videoContainer(video);
  const entries=[[videoName,video]];
  const metadata={platform:'抖音',title,description,topics,video:videoName,covers:{}};
  const comment=pinnedComment.trim();
  if(comment)metadata.pinned_comment=comment;
  for(const kind of ['landscape','portrait']){
    const cover=covers[kind],bytes=cover?.bytes;
    if(!bytes||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)
      throw new Error('请重新选择'+labels[kind]+'。');
    const file=labels[kind]+'.jpg';
    entries.push([file,bytes]);
    metadata.covers[kind]={file,width:cover.width,height:cover.height};
  }
  entries.push(['抖音发布文案.txt',['作品标题',title,'','作品简介',description,'',topics.join(' '),...(comment?['','置顶评论',comment]:[])].join('\r\n')],
    ['发布信息.json',JSON.stringify(metadata,null,2)]);
  return makeZip(entries,{asBlob:true});
}

function coverHtml(kind){
  const label=labels[kind];
  return `<section class="dy-cover" data-cover="${kind}">
    <div class="dy-top"><h3>${label}</h3><button type="button" class="text-btn" data-upload>换图</button></div>
    <div class="dy-preview"><canvas aria-label="${label}预览" hidden></canvas><span>正在读取成片…</span></div>
    <select aria-label="${label}比例与分辨率">${sizes[kind].map(([w,h,ratio],i)=>`<option value="${i}">${ratio} · ${w} × ${h}</option>`).join('')}</select>
    <div class="dy-seek"><label><span>选帧</span><output></output><input type="range" min="0" max="1" step="0.01" value="0" aria-label="${label}选帧" disabled></label></div>
    <button type="button" class="text-btn" data-reset hidden>恢复视频画面</button>
    <label data-position hidden><span>取景位置</span><input type="range" aria-label="${label}取景位置" min="0" max="100" value="50"></label>
    <input type="file" accept="image/png,image/jpeg,image/webp" hidden>
    <p role="alert" hidden></p>
  </section>`;
}

function coverControl(root,kind,changed){
  const find=selector=>root.querySelector(selector);
  const video=document.createElement('video'),canvas=find('canvas'),placeholder=find('.dy-preview span');
  const time=find('.dy-seek input'),pan=find('[data-position] input'),file=find('input[type=file]');
  const reset=find('[data-reset]'),error=find('[role=alert]'),ratio=find('select');
  video.muted=true;video.playsInline=true;video.preload='auto';
  let image=null,valid=false,closed=false,request=0,loading=false,disabled=false,timeout;
  function report(message=''){error.textContent=message;error.hidden=!message;}
  function ready(value){
    valid=value;canvas.hidden=!value;placeholder.hidden=value;
    changed();
  }
  function paint(){
    if(closed)return;
    const source=image||video,w=image?.width||video.videoWidth,h=image?.height||video.videoHeight;
    if(!w||!h||!image&&(video.readyState<2||video.seeking))return;
    clearTimeout(timeout);
    const [targetW,targetH]=sizes[kind][Number(ratio.value)];
    canvas.width=targetW;canvas.height=targetH;
    const crop=cropWindow(w,h,targetW,targetH,Number(pan.value)/100);
    find('[data-position]').hidden=Math.abs(targetW/targetH-w/h)<.001;
    const context=canvas.getContext('2d',{alpha:false});
    context.fillStyle='#17191f';context.fillRect(0,0,targetW,targetH);
    context.drawImage(source,...crop,0,0,targetW,targetH);
    report();ready(true);
  }
  function cannotRead(){
    if(image||closed)return;
    clearTimeout(timeout);disabled=true;time.disabled=true;
    placeholder.textContent='请上传封面';ready(false);
  }
  function seek(){
    if(closed||image||disabled)return;
    const seconds=Number(time.value);
    find('output').textContent=seconds.toFixed(2)+' 秒';
    if(video.readyState>=2&&!video.seeking&&Math.abs(video.currentTime-seconds)<.005){paint();return;}
    valid=false;changed();clearTimeout(timeout);timeout=setTimeout(cannotRead,15000);
    try{video.currentTime=seconds;}catch{cannotRead();}
  }
  video.onloadedmetadata=()=>{
    const duration=video.duration;
    if(Number.isFinite(duration)&&duration>0){
      time.max=String(Math.max(0,duration-.05));time.value=String(duration*.16);time.disabled=false;
      seek();
    }
  };
  video.onloadeddata=video.onseeked=()=>{if(!image&&!disabled)paint();};
  video.onerror=cannotRead;
  time.oninput=seek;pan.oninput=ratio.onchange=paint;
  find('[data-upload]').onclick=()=>file.click();
  file.onchange=async()=>{
    const chosen=file.files?.[0];file.value='';
    if(!chosen)return;
    const id=++request;loading=true;changed();report();
    try{
      if(!['image/jpeg','image/png','image/webp'].includes(chosen.type)||chosen.size>20*1024*1024)
        throw Error('请上传 20 MB 以内的 JPG、PNG 或 WebP。');
      const next=await createImageBitmap(chosen).catch(()=>null);
      if(!next)throw Error('无法读取图片，请重新选择。');
      if(closed||id!==request){next.close();return;}
      if(next.width*next.height>50000000){next.close();throw Error('图片尺寸过大，请换一张。');}
      image?.close();image=next;pan.value='50';
      find('.dy-seek').hidden=true;reset.hidden=disabled;
      paint();
    }catch(e){report(e.message);}
    finally{if(!closed&&id===request){loading=false;changed();}}
  };
  reset.onclick=()=>{
    request++;loading=false;image?.close();image=null;pan.value='50';
    reset.hidden=true;find('.dy-seek').hidden=false;placeholder.textContent='正在读取成片…';ready(false);seek();
  };
  return {
    load(url){video.src=url;timeout=setTimeout(cannotRead,15000);},
    ready:()=>valid&&!loading,
    async export(){
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.93));
      if(!blob)throw Error(labels[kind]+'生成失败，请重新选择。');
      return {bytes:new Uint8Array(await blob.arrayBuffer()),width:canvas.width,height:canvas.height};
    },
    close(){
      closed=true;clearTimeout(timeout);image?.close();
      video.onloadedmetadata=video.onloadeddata=video.onseeked=video.onerror=null;
      video.removeAttribute('src');video.load();
    }
  };
}

export async function openDouyinPackage({job,project}){
  const path=job.result?.video_url;
  if(!/^\/media\/outputs\/[\w-]+\/[\w.-]+\.(mp4|webm)$/i.test(path||''))throw Error('未找到已保存的成片。');
  if(document.getElementById('douyinPackage'))return;
  const {draft,current}=draftFor(job,project);
  const dialog=document.createElement('dialog');
  dialog.id='douyinPackage';dialog.className='dialog';dialog.setAttribute('aria-labelledby','dyHeading');
  dialog.innerHTML=`<div class="dialog-head"><h2 id="dyHeading">抖音发布包</h2>
    <button type="button" class="icon-btn" data-close aria-label="关闭">×</button></div>
    <form id="dyForm" class="dialog-body">
      <fieldset><div class="dy-copy">
        ${current?'':'<p class="dy-warning">正在打包此前保存的成片，请核对发布文案。</p>'}
        <div class="field"><label for="dyTitle">作品标题</label><input id="dyTitle" name="title" required autofocus></div>
        <div class="field"><label for="dyDescription">作品简介</label><textarea id="dyDescription" rows="3" required placeholder="用一两句话点出冲突，给观众留个悬念"></textarea></div>
        <div class="field"><label for="dyTopics">添加话题</label><input id="dyTopics" required placeholder="#小都说财税 #企业经营"><div class="dy-topics"></div></div>
        <div class="field"><label for="dyComment">置顶评论（选填）</label><textarea id="dyComment" rows="3" placeholder="问同行一个具体问题，可留空"></textarea></div>
      </div><div class="dy-covers">${coverHtml('landscape')}${coverHtml('portrait')}</div></fieldset>
    </form>
    <div class="dialog-footer"><span role="status"></span><button type="button" class="btn" data-close>取消</button>
      <button class="btn primary" type="submit" form="dyForm" disabled>打包下载 ZIP</button></div>`;
  const find=selector=>dialog.querySelector(selector),form=find('form'),submit=find('[type=submit]'),status=find('[role=status]');
  const controller=new AbortController();
  let video=null,src='',busy=false;
  const covers={};
  function changed(){
    submit.disabled=busy||!video||!Object.values(covers).every(control=>control.ready());
  }
  for(const kind of Object.keys(sizes))covers[kind]=coverControl(find('[data-cover='+kind+']'),kind,changed);
  const title=find('#dyTitle'),description=find('#dyDescription'),topics=find('#dyTopics');
  title.value=draft.title;description.value=draft.description;topics.value=draft.topics.join(' ');
  const comment=find('#dyComment');
  comment.value=suggestedComment(draft);
  function showTopics(){
    const tags=topicsFrom(topics.value);
    find('.dy-topics').replaceChildren(...tags.map(tag=>{
      const chip=document.createElement('button');chip.type='button';chip.textContent=tag+' ×';chip.setAttribute('aria-label','移除话题 '+tag);
      chip.onclick=()=>{topics.value=tags.filter(item=>item!==tag).join(' ');showTopics();topics.focus();};
      return chip;
    }));
  }
  topics.oninput=showTopics;showTopics();
  for(const button of dialog.querySelectorAll('[data-close]'))button.onclick=()=>dialog.close();
  dialog.onclose=()=>{
    controller.abort();Object.values(covers).forEach(control=>control.close());
    if(src)URL.revokeObjectURL(src);dialog.remove();
  };
  form.onsubmit=async event=>{
    event.preventDefault();event.stopPropagation();
    if(submit.disabled)return;
    busy=true;changed();find('fieldset').disabled=true;status.textContent='正在打包…';
    try{
      const [landscape,portrait]=await Promise.all([covers.landscape.export(),covers.portrait.export()]);
      if(!dialog.open)return;
      const blob=douyinZip({title:title.value,description:description.value,topicText:topics.value,pinnedComment:comment.value,video,covers:{landscape,portrait}});
      const link=document.createElement('a');
      link.download=Array.from(title.value.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g,'_')).slice(0,60).join('')+'_抖音发布包.zip';
      link.href=URL.createObjectURL(blob);dialog.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      dialog.close();
    }catch(error){status.textContent=error.message||'打包失败，请重试。';}
    finally{busy=false;find('fieldset').disabled=false;changed();}
  };
  document.body.append(dialog);dialog.showModal();
  status.textContent='正在读取成片…';
  try{
    const response=await fetch(path,{cache:'no-store',signal:controller.signal});
    if(!response.ok)throw Error('无法读取成片，请重新打开发布包。');
    video=new Uint8Array(await response.arrayBuffer());
    if(!dialog.open)return;
    const format=videoContainer(video);
    src=URL.createObjectURL(new Blob([video],{type:'video/'+format}));
    Object.values(covers).forEach(control=>control.load(src));
    status.textContent=format.toUpperCase()+' 成片、发布文案和两张 JPG 封面';
  }catch(error){
    if(!dialog.open)return;
    video=null;changed();status.textContent=error.message;
    for(const label of dialog.querySelectorAll('.dy-preview span'))label.textContent='成片加载失败';
  }
}

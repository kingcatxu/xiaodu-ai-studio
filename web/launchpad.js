// Home intake is entirely transient. Import never writes a library file or starts a model.
window.LaunchPad=(()=>{
  'use strict';
  const mb=1024*1024;
  const options={
    'accent-studio':['声画卡点','跟着台词和节拍加音效、动效','audio'],
    'pace-studio':['节奏剪辑','分段调速、卡时长、动态字幕','audio'],
    'motion-studio':['动效剪辑','调色、特效、动态文字','spark'],
    'transcript-cut':['按字幕剪','选台词出短片，字幕跟着走','scissors'],
    'video-cards':['视频转图文','挑画面，加标题，导出套图','image'],
    'scene-split':['智能拆镜','找出画面切换点','slate'],
    'pause-cut':['剪停顿','把长停顿剪短','audio'],
    'cut-suite':['视频剪辑','拼片、配音、加字幕','scissors'],
    'clip-join':['拼视频','剪头尾、加转场','scissors'],
    'voice-over':['配旁白','录音、调原声','audio'],
    'subtitle-film':['加字幕','调样式、压进视频','script'],
    'photo-film':['照片成片','把照片排成一条视频','image'],
    reframe:['视频改画幅','重新取景，导出短片','video'],
    'source-check':['对照原文','查数字、找出处','search'],
    'import-file':['从文件开始','点选或拖到这里','folder'],
    'voice-lab':['人声精修','试听、截取、调整音量','audio'],
    'speech-edit':['口语精修','对照原稿逐句改','edit'],
    'script-board':['原稿分镜','按台词排镜头和选演员','slate'],
    'caption-lab':['字幕精修','校正时间、分句和断行','script']
  };
  function editHero(icon){
    return '<section class="lp-director" aria-label="从成片开始"><div>'+
      '<h1>让镜头跟着声音走</h1><p>对白说到重点，镜头和音效一起到。</p>'+
      '<div class="lp-links"><button type="button" data-action="pace-studio" aria-haspopup="dialog">'+icon('audio')+'节奏剪辑</button><button type="button" data-action="transcript-cut" aria-haspopup="dialog">'+icon('scissors')+'按字幕剪</button>'+
      '<button type="button" data-action="video-cards" aria-haspopup="dialog">'+icon('image')+'视频转图文</button></div></div>'+
      '<button type="button" class="lp-accent" data-action="accent-studio" aria-haspopup="dialog"><span>声画卡点 '+icon('forward')+'</span><i aria-hidden="true">'+Array.from({length:44},(_,i)=>'<b style="height:'+Math.round(15+78*Math.pow(Math.abs(Math.sin(i*.24+.33)*Math.cos(i*.73)),.72))+'%"></b>').join('')+'</i></button></section>'+
      '<section class="lp-director lp-movie"><div><h1>让两个镜头同框</h1><p>边讲边演，重点切个特写。</p><div class="lp-links"><button type="button" data-action="motion-studio" data-fx="director" aria-haspopup="dialog">'+icon('spark')+'智能编排</button><button type="button" data-action="motion-studio" data-fx="overlay" aria-haspopup="dialog">'+icon('video')+'叠视频</button><button type="button" data-action="motion-studio" aria-haspopup="dialog">自己调</button></div></div><div class="lp-shots" aria-hidden="true"><i></i><i></i><i></i></div></section>';
  }
  let mode='main';
  function markup(icon){
    const art={
      'cut-suite':'<i></i><i></i><i></i><b>'+icon('scissors')+'</b>',
      'photo-film':'<i></i><i></i><i>'+icon('play')+'</i>',
      reframe:'<i></i><b></b>',
      'source-check':'<i></i><i></i><b>'+icon('check')+'</b>',
      'import-file':'<i>'+icon('plus')+'</i>',
      'scene-split':'<i></i><i></i><b></b>',
      'pause-cut':'<i></i><i></i><b>'+icon('scissors')+'</b>',
      'clip-join':'<i></i><i></i><b>'+icon('plus')+'</b>',
      'voice-over':'<i>'+icon('mic')+'</i><b></b>',
      'subtitle-film':'<i></i><b>字</b>'
    };
    const tab=(key,label)=>'<button type="button" data-lp-mode="'+key+'" aria-pressed="'+(mode===key)+'">'+label+'</button>';
    return '<nav id="launchPad" data-mode="'+mode+'" aria-label="快捷创作"><div class="lp-switch" role="group" aria-label="选择工具组">'+tab('main','常用')+tab('edit','剪片')+tab('fx','动效')+'</div>'+Object.keys(art).map((k,i)=>{
      const [label,desc]=options[k];
      return '<button type="button" data-action="'+k+'" data-bank="'+(i<5?'main':'edit')+'" aria-haspopup="dialog">'+
        '<span class="lp-art" aria-hidden="true">'+art[k]+'</span><span><strong>'+(k==='reframe'?'改画幅':k==='import-file'?'导入文件':label)+'</strong><small>'+desc+'</small></span></button>';
    }).join('')+[ ['look','调色','选电影色调',''],['camera','运镜','推进、拉远','video'],['effect','特效','漏光、聚光','spark'],['style','风格','光斑、拖影','spark'],['title','动效字','输入标题',''],['photo','画中图','贴图、跟踪','image'] ].map(([key,label,help,glyph])=>'<button type="button" data-bank="fx" data-fx="'+key+'" data-action="motion-studio" aria-haspopup="dialog"><span class="lp-art" aria-hidden="true"><i>'+(glyph?icon(glyph):'')+'</i></span><span><strong>'+label+'</strong><small>'+help+'</small></span></button>').join('')+'</nav>';
  }
  function kind(f){
    const ext=String(f.name||'').split('.').pop().toLowerCase();
    if(ext==='xdmotion')return 'motion';
    if(ext==='xdcut')return 'project';
    if(/^(jpe?g|webp|png)$/.test(ext))return 'photo';
    if(/^(mov|mp4|m4v|webm)$/.test(ext))return 'film';
    if(/^(wav|aac|mp3|ogg|flac|m4a)$/.test(ext))return 'voice';
    if(/^(txt|md)$/.test(ext))return 'text';
    if(ext==='srt'||ext==='vtt')return 'captions';
    return '';
  }
  function classify(files){
    if(!files.length||files.some(f=>!f.size))throw Error('请选择有内容的文件。');
    const type=kind(files[0]);
    if(!type)throw Error('还不支持这个格式，请按上方提示选文件。');
    if(files.some(f=>kind(f)!==type))throw Error('请先选同一类文件。做照片视频时，可以进编辑器后再加旁白。');
    if(type==='film'&&files.length>1){
      if(files.length>8||files.some(f=>f.size>240*mb)||files.reduce((s,f)=>s+f.size,0)>360*mb)throw Error('一次最多 8 条视频，每条 240 MB 以内，合计不超过 360 MB。');
      return 'clips';
    }
    if(type!=='photo'&&files.length!==1)throw Error('请一次选一个文件，照片和视频可以多选。');
    if(type==='photo'&&(files.length>12||files.some(f=>f.size>12*mb)))throw Error('照片最多 12 张，每张不超过 12 MB。');
    if(type==='motion'&&files[0].size>483*mb)throw Error('动效工程过大，素材合计应在 480 MB 以内。');
    if(type==='project'&&files[0].size>360*mb+65536)throw Error('工程文件过大，原片合计应在 360 MB 以内。');
    if(type==='text'&&files[0].size>96*1024)throw Error('请选 96 KB 以内的 UTF-8 文本。');
    if(type==='captions'&&files[0].size>mb)throw Error('字幕文件请控制在 1 MB 以内。');
    if(type==='voice'&&files[0].size>160*mb)throw Error('声音文件请控制在 160 MB 以内。');
    if(type==='film'&&files[0].size>240*mb)throw Error('视频文件请控制在 240 MB 以内。');
    return type;
  }
  async function plan(files){
    if(files.length===3&&['voice','film','captions'].every(k=>files.some(f=>kind(f)===k))){
      const pick=k=>files.find(f=>kind(f)===k);
      const file=pick('film'),audioFile=pick('voice'),subtitleFile=pick('captions');
      classify([file]);classify([audioFile]);await plan([subtitleFile]);
      if(audioFile.size>30*mb)throw Error('伴音最大 30 MB。');
      return [['accent-studio',{file,audioFile,subtitleFile}]];
    }
    if(files.length===2&&files.some(f=>kind(f)==='film')){
      const file=files.find(f=>kind(f)==='film'),extra=files.find(f=>f!==file);
      if(extra&&kind(extra)==='captions'){
        classify([file]);const [[,{cues,titleText}]]=await plan([extra]);
        return [['subtitle-film',{file,cues,titleText}],['transcript-cut',{file,subtitleFile:extra}],['video-cards',{file,subtitleFile:extra}],['motion-studio',{file,subtitleFile:extra}],['pace-studio',{file,subtitleFile:extra}]];
      }
      if(extra&&kind(extra)==='voice'){
        classify([file]);classify([extra]);
        if(extra.size>30*mb)throw Error('录音或伴音最大 30 MB。');
        const item={file,audioFile:extra};
        return [...(file.size<=180*mb?[['voice-over',item]]:[]),['accent-studio',item]];
      }
    }
    const type=classify(files),file=files[0];
    const title=file.name.replace(/\.[^.]+$/,'').slice(0,72);
    if(type==='motion')return [['motion-studio',{motionFile:file}]];
    if(type==='project')return [['clip-join',{projectFile:file}]];
    if(type==='photo')return [['photo-film',{files}]];
    if(type==='voice')return [['voice-lab',{file}]];
    if(type==='clips'){
      const choices=[['clip-join',{files}],['cut-suite',{files}]];
      if(files.length===2&&files[1].size<=120*mb)choices.push(['motion-studio',{file,extraFile:files[1]}]);
      return choices;
    }
    if(type==='film'){
      const routes=[['cut-suite',{files}],['motion-studio',{file}],['reframe',{file}],['subtitle-film',{file}]];
      routes.push(['scene-split',{file}],['transcript-cut',{file}],['video-cards',{file}]);
      if(file.size<=160*mb)routes.push(['pause-cut',{file}]);
      if(file.size<=180*mb)routes.push(['voice-over',{file}]);
      if(file.size<=160*mb)routes.push(['voice-lab',{file}]);
      routes.push(['pace-studio',{file}]);
      return routes;
    }
    let text;
    try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()).trim();}
    catch{throw Error('读不到正文，请另存成 UTF-8 再打开。');}
    if(!text||text.includes('\0'))throw Error('没找到可用的文字。请检查文件内容。');
    if(type==='captions'){
      const vtt=/\.vtt$/i.test(file.name)||/^WEBVTT\b/.test(text);
      const cues=vtt?window.TranscriptCut.parse(text).map(c=>({text:c.text,start:Math.round(c.start*1000),end:Math.round(c.end*1000)})):window.CaptionLab.parse(text);
      return [['caption-lab',{cues,titleText:title}],['transcript-cut',{subtitleFile:file}]];
    }
    if(text.length>12000)throw Error('文本超过 12000 字，请分段导入。');
    const list=[['source-check',{sourceText:text}]];
    if(text.length<=6000)list.push(['speech-edit',{original:{text,title}}]);
    if(text.length<=6000)list.push(['script-board',{original:{text,title},fromOpening:true}]);
    return list;
  }
  const types='.png,.jpg,.jpeg,.webp,.mp4,.mov,.m4v,.webm,.mp3,.aac,.m4a,.ogg,.wav,.flac,.srt,.vtt,.txt,.md,.xdcut,.xdmotion';
  function bind(run){
    document.addEventListener('click',e=>{
      const tab=e.target.closest?.('#launchPad [data-lp-mode]');
      if(!tab)return;
      mode=tab.dataset.lpMode;
      const pad=tab.closest('#launchPad');pad.dataset.mode=mode;
      for(const b of pad.querySelectorAll('[data-lp-mode]'))b.setAttribute('aria-pressed',String(tab===b));
    });
    const home=()=>!document.querySelector('dialog[open]:not(.studio-page-layer)')&&document.querySelector('#launchPad');
    // Leave native text drops, uploads in the composer and other editors alone.
    const accept=e=>home()&&e.target.closest?.('.creative-workspace.is-welcome')&&!e.target.closest('#simpleChatForm,input,textarea,select')&&Array.from(e.dataTransfer?.types||[]).includes('Files');
    let touched,expiry;
    function reset(){
      clearTimeout(expiry);touched?.classList.remove('lp-over');touched=null;
    }
    document.addEventListener('dragover',e=>{
      if(!accept(e)){reset();return;}
      e.preventDefault();e.dataTransfer.dropEffect='copy';
      touched=home();touched.classList.add('lp-over');clearTimeout(expiry);expiry=setTimeout(reset,360);
    });
    document.addEventListener('drop',e=>{
      reset();if(!accept(e))return;
      e.preventDefault();run([...e.dataTransfer.files]);
    });
    document.addEventListener('dragend',reset);
  }
  function open({valid,icon,files,carry,fail}){
    if(!valid()||document.querySelector('#fileIntake'))return;
    const d=document.createElement('dialog');d.id='fileIntake';d.setAttribute('aria-labelledby','lpTitle');
    const $=s=>d.querySelector(s);
    d.innerHTML='<header><h2 id="lpTitle">从文件开始</h2><button type="button" data-lp="close" aria-label="关闭导入">'+icon('close')+'</button></header>'+
      '<div class="lp-body"><button type="button" data-lp="pick">'+icon('folder')+'<strong>选择文件或拖到这里</strong>'+
      '<span>可选 12 张照片、8 条视频，或给视频配上字幕、录音或两者</span></button>'+
      '<input type="file" hidden multiple accept="'+types+'">'+
      '<p id="lpNote" role="status">打开文件只在本机读取，不会自动生成或上传。</p>'+
      '<div id="lpOptions" aria-label="可以接着做什么"></div>'+
      '<div id="lpHints"><p>工程　.xdcut 拼接 / .xdmotion 动效</p><p>照片　JPG / PNG / WebP</p><p>视频　MP4 / MOV / WebM / M4V</p>'+
      '<p>声音　MP3 / M4A / WAV / AAC / FLAC / OGG</p><p>文稿　UTF-8 的 TXT / MD / SRT / VTT</p></div></div>';
    let choices=[],version=0,leaving=false,opening=false;
    const observer=new MutationObserver(()=>{if(!valid())close();});
    const alive=()=>d.open&&valid()&&!leaving;
    function close(){leaving=true;choices=[];version++;observer.disconnect();if(d.open)d.close();d.remove();}
    async function select(selected){
      const batch=++version;
      const note=$('#lpNote'),list=$('#lpOptions'),hints=$('#lpHints');
      list.replaceChildren();choices=[];hints.hidden=false;note.textContent='正在检查文件…';note.removeAttribute('data-error');
      try{
        const next=await plan(selected);
        if(!alive()||batch!==version)return;
        choices=next;hints.hidden=true;
        note.textContent=selected[0].name+(selected.length>1?' 等 '+selected.length+' 个文件':'')+'　·　已在本机读取';
        choices.forEach(([k],i)=>{
          const [label,help,img]=next[i][1]?.motionFile?['打开动效工程','恢复原片、叠加视频、贴图与字幕','folder']:next[i][1]?.extraFile?['两条视频同框','第一条做主片，第二条叠在上面','video']:next[i][1]?.projectFile?['打开拼接工程','恢复片段、顺序和剪辑设置','folder']:options[k],b=document.createElement('button');
          b.type='button';b.dataset.lp='open';b.dataset.index=i;b.setAttribute('aria-haspopup','dialog');
          b.innerHTML=icon(img)+'<span><strong>'+label+'</strong><small>'+help+'</small></span>'+icon('forward');
          list.append(b);
        });
      }catch(e){if(alive()&&batch===version){note.textContent=e.message;note.dataset.error='true';}}
    }
    d.addEventListener('click',async e=>{
      e.stopPropagation();
      const b=e.target.closest('button');if(!b)return;
      if(b.dataset.lp==='close'||!alive())return close();
      if(b.dataset.lp==='pick')return $('input').click();
      const chosen=choices[Number(b.dataset.index)];
      if(!chosen||opening)return;
      // Keep this picker and its File objects alive until the user closes it.
      opening=true;b.focus({preventScroll:true});
      try{await carry(...chosen);}
      catch(err){if(alive())fail(err.message);}
      finally{opening=false;}
    });
    d.addEventListener('keydown',e=>e.stopPropagation());
    d.addEventListener('cancel',e=>{e.preventDefault();close();});
    d.addEventListener('close',close,{once:true});
    d.addEventListener('dragover',e=>{e.preventDefault();e.stopPropagation();});
    d.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();if(alive())select([...e.dataTransfer.files]);});
    $('input').onchange=e=>{const selected=[...e.target.files];e.target.value='';if(selected.length&&alive())select(selected);};
    document.body.append(d);d.showModal();
    for(const el of [document.body,document.documentElement])observer.observe(el,{attributes:true,attributeFilter:['data-space-changed','data-space-id']});
    if(files?.length)select(files);
    $('[data-lp=pick]').focus();
  }
  return {open,bind,plan,classify,markup,editHero};
})();

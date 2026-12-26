// Keep original line offsets so a preview error can select the offending row.
// File contents only enter the post editor after the user reviews and applies them.
window.PostTable=(()=>{
  'use strict';
  const EXAMPLE=[
    {title:'面包店还没开门',body:'每天清晨五点，店里就亮了灯。'},
    {title:'今天的第一炉',body:'先看面团鼓了多高，再决定要不要进炉。'},
    {title:'玻璃柜里少了两只',body:'老板笑了，“门口已经有人在等了。”'}
  ];
  const heading=pages=>Array.from((pages[0].title||pages[0].body).replace(/\s+/gu,' ').trim()).slice(0,36).join('')||'未命名图文';
  const quote=value=>{
    // Excel and similar readers may evaluate formulas even in quoted CSV.
    // Double a leading apostrophe so our own files can round-trip it too.
    if(/^(?:'|[\t\r\n]|[\s\u200B-\u200F]*[=\-+@＝－＋＠])/u.test(value))value="'"+value;
    return '"'+value.replace(/"/g,'""').replace(/\r\n?|\n/g,'\r\n')+'"';
  };
  const csv=pages=>'\uFEFF"页标题","正文"\r\n'+pages.map(p=>quote(p.title)+','+quote(p.body)).join('\r\n')+'\r\n';
  const file=pages=>({blob:new Blob([csv(pages||EXAMPLE)],{type:'text/csv;charset=utf-8'}),filename:pages?'图文各页文字.csv':'图文排版样表.csv'});
  // Only count delimiters outside quoted fields. A tab from a spreadsheet
  // takes priority over a comma that may be part of its text.
  function separator(raw){
    let quoted=false;
    for(let i=0;i<raw.length;i++){
      const c=raw[i];
      if(c==='"'){
        if(quoted&&raw[i+1]==='"')i++;
        else if(quoted||!i||/[\n,\t]/.test(raw[i-1]))quoted=!quoted;
      }else if(!quoted&&c==='\t')return '\t';
    }
    return ',';
  }
  function parse(raw,options={}){
    if(typeof raw!=='string'||raw.length>65536)throw Error('表格太大，请分组粘贴。每组最多 12 页。');
    const text=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    if(/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(text))throw Error('表格里有看不见的控制字符。请从表格软件中重新复制两列文字。');
    const sep=options.format==='csv'?',':options.format==='tsv'?'\t':separator(text);
    const rows=[];
    let line=1,from=0,column='',cells=[],quoted=false,closed=false,error='',first=1,skipped=0;
    for(let i=0;i<=text.length;i++){
      const c=text[i];
      if(c===undefined&&quoted){error='双引号没有配对。';quoted=false;}
      if(quoted){
        if(c==='"'){
          if(text[i+1]==='"'){column+='"';i++;}
          else{quoted=false;closed=true;}
        }else{if(c==='\n')line++;column+=c;}
      }else if(c===sep||c==='\n'||c===undefined){
        cells.push(column);
        column='';closed=false;
        if(c===sep)continue;
        if(cells.length===1&&!cells[0].trim()&&!error){
          if(c!==undefined||from<i)skipped++;
        }else{
          if(rows.length>=128)throw Error('行数太多，每组最多 12 页。请只选本次要用的行。');
          rows.push({cells,from,to:i,line:first,error});
        }
        cells=[];from=i+1;first=++line;error='';
      }else if(closed){
        error='引号结束后应当换列或换行。';
      }else if(c==='"'&&!column)quoted=true;
      else column+=c;
    }
    const top=rows[0],header=top?.cells.map(v=>v.trim().toLowerCase());
    const recognized=top&&!top.error&&header.length===2&&['标题','页标题','title'].includes(header[0])&&['正文','内容','body'].includes(header[1]);
    const hasHeader=!!top&&(options.header==='yes'||(options.header!=='no'&&!!recognized));
    // Never hide malformed data just because the first line is a heading.
    if(hasHeader&&!top.error&&header.length===2)rows.shift();
    const own=hasHeader&&sep===','&&text.startsWith('"页标题","正文"\n');
    const unguard=s=>own&&/^'(?:'|[\t\r\n]|[\s\u200B-\u200F]*[=\-+@＝－＋＠])/u.test(s)?s.slice(1):s;
    let count=0;
    for(const row of rows){
      const [a='',b='']=row.cells;
      row.title=unguard(a);row.body=unguard(b);
      if(row.cells.length!==2)row.error||='读到 '+row.cells.length+' 列，只需标题和正文两列。';
      else if(!row.title.trim()&&!row.body.trim())row.error||='标题和正文不能同时留空。';
      else if(row.title.length>36)row.error||='标题超出 '+(row.title.length-36)+' 字。';
      else if(row.body.length>180)row.error||='正文超出 '+(row.body.length-180)+' 字。';
      if(row.error)count++;
    }
    return {rows,sep,hasHeader,skipped,errors:count};
  }
  function arrange(parsed,current,mode){
    if(!parsed.rows.length||parsed.errors)throw Error('请先检查表格内容。');
    if(!['append','replace','keep'].includes(mode))throw Error('请选择排版方式。');
    if(!current&&mode!=='replace')throw Error('请先打开图文。');
    if(mode==='keep'&&current.length!==parsed.rows.length)throw Error('原稿有 '+current.length+' 页，表格需要 '+current.length+' 行，行数和页数要一致。');
    const start=mode==='append'?current.length:0;
    const n=start+parsed.rows.length;
    if(n>12)throw Error('排完有 '+n+' 页，一组最多 12 页。请减少 '+(n-12)+' 行。');
    const next=parsed.rows.map(({title,body},i)=>mode==='keep'?{...current[i],title,body}:{title,body,layout:'auto',image:'',focus:50});
    return start?[...current,...next]:next;
  }
  async function read(file){
    if(!file||!/\.(csv|tsv)$/i.test(file.name))throw Error('请选择 CSV 或 TSV 文件。也可以在 Excel 里选中两列，复制后粘贴。');
    if(file.size>65536)throw Error('文件超过 64 KB，请分成几组。每组最多 12 页。');
    try{return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()).replace(/\r\n?/g,'\n');}
    catch{throw Error('没读出文字，请在表格软件中另存为 CSV UTF-8 或直接复制两列。');}
  }
  function open(ctx){
    if(!ctx.valid()||document.querySelector('#postTable'))return;
    const {esc,icon,current}=ctx,original=current?.pages||null,old=original?.length||0;
    const blank=old===1&&!original[0].title&&!original[0].body&&!original[0].image;
    let mode=old&&!blank&&old<12?'append':'replace',target=null,step=0;
    const d=document.createElement('dialog');
    d.id='postTable';d.setAttribute('aria-labelledby','ptTitle');
    document.body.append(d);
    const q=s=>d.querySelector(s);
    const btn=(key,label,img='',extra='')=>'<button type="button" data-pt="'+key+'" '+extra+'>'+(img?icon(img):'')+label+'</button>';
    const select=(key,label,values)=>'<label>'+label+'<select id="'+key+'">'+values.map(([v,n])=>'<option value="'+v+'">'+n+'</option>').join('')+'</select></label>';
    d.innerHTML='<header><h1 id="ptTitle" tabindex="-1">'+icon('layout')+'批量排版</h1><span>在本机处理</span>'+
      btn('close','','close','aria-label="关闭批量排版"')+'</header>'+
      '<div class="pt-wrap"><section class="pt-edit"><h2><i>1</i>放入两列文字</h2>'+
      '<p>从 Excel 或在线表格复制两列，第一列放标题，第二列放正文。每行排成一页。</p>'+
      '<div class="pt-buttons">'+btn('load','选文件','upload')+btn('example','试填示例')+
      btn('template','下载样表','download')+'<input type="file" id="ptFile" accept=".csv,.tsv" hidden aria-label="选 CSV 或 TSV"></div>'+
      '<small>支持 UTF-8 编码的 CSV、TSV，最多 64 KB。</small>'+
      '<label class="pt-label" for="ptInput">粘贴表格</label>'+
      '<textarea id="ptInput" rows="8" placeholder="选中两列后粘贴到这里。也可以输入英文逗号分隔的两列文字。" spellcheck="false"></textarea>'+
      '<div class="pt-options">'+select('ptFormat','分隔符',[['auto','自动识别'],['tsv','制表符'],['csv','英文逗号']])+
      select('ptHeader','首行',[['auto','自动识别'],['yes','用作表头'],['no','排成一页']])+'</div>'+
      (current?'<div class="pt-local">'+btn('export','导出当前 '+old+' 页文字','download')+
       '<small>只导出标题和正文，配图和发布文案留在原稿。</small></div>':'')+
      '</section><section class="pt-review"><h2><i>2</i>核对页面<span id="ptCount"></span></h2>'+
      (current?'<div class="pt-modes" aria-label="排版方式" role="group">'+
       btn('append','追加到末尾')+btn('replace','替换全部页')+btn('keep','只换文字')+'</div><p id="ptModeHelp"></p>':'')+
      '<div id="ptRows"></div></section></div>'+
      '<footer><div id="ptCheck" role="status"></div>'+btn('review','看预览','','hidden')+btn('cancel','取消')+btn('apply','排成图文','check','disabled')+'</footer>';
    const field=q('#ptInput'),status=q('#ptCheck'),apply=q('[data-pt=apply]'),list=q('#ptRows');
    const live=()=>d.open&&ctx.valid();
    const observer=new MutationObserver(()=>{if(!ctx.valid())close();});
    const guard=e=>{if(field.value.trim()){e.preventDefault();e.returnValue='';}};
    function close(){
      observer.disconnect();window.removeEventListener('beforeunload',guard);
      d.close();d.remove();
    }
    const msg=(s,bad=false)=>{status.textContent=s;status.classList.toggle('pt-error',bad);};
    const cut=s=>s.length<=182?s:Array.from(s).slice(0,182).join('')+'…';
    let rows=[];
    function preview(){
      target=null;apply.disabled=true;apply.textContent='排成图文';
      if(current){
        for(const b of d.querySelectorAll('.pt-modes button'))b.setAttribute('aria-pressed',String(mode===b.dataset.pt));
        q('#ptModeHelp').textContent=({
          append:'原来的 '+old+' 页都保留，还能加 '+(12-old)+' 页。',
          replace:'替换原来 '+old+' 页的文字和配图。整组风格和发布文案会保留。',
          keep:'按当前的页序改文字，配图和版式都保留。需要 '+old+' 行。'
        })[mode];
      }
      const jump=q('[data-pt=review]');jump.hidden=true;
      let parsed;rows=[];
      q('#ptCount').textContent='';
      list.innerHTML='<div class="pt-intro">'+icon('file')+'<b>每组最多 12 页</b><p>每页标题最多 36 字，正文最多 180 字。只写标题或正文时，另一格留空。</p></div>';
      if(!field.value.trim()){
        msg('放入表格后，先看看每页讲什么。');
        return;
      }
      try{parsed=parse(field.value,{format:q('#ptFormat').value,header:q('#ptHeader').value});}
      catch(e){msg(e.message,true);return;}
      rows=parsed.rows;
      if(!rows.length){msg('表头下面还没有内容。只有一行时，可把首行改成「排成一页」。',true);return;}
      jump.hidden=false;
      const start=mode==='append'?old:0;
      q('#ptCount').textContent=(rows.length+start)+' / 12 页';
      list.innerHTML='<small>'+(parsed.sep==='\t'?'制表符':'英文逗号')+' · '+(parsed.hasHeader?'跳过表头':'含首行')+
        (parsed.skipped?' · 已略过 '+parsed.skipped+' 行空白':'')+' · 点一页定位原文</small>'+
        rows.map((r,i)=>'<button type="button" class="pt-row'+(r.error?' pt-bad':'')+'" data-row="'+i+'">'+
          '<i>'+String(start+i+1).padStart(2,'0')+'</i><span>'+
          (r.error?'<strong>第 '+r.line+' 行 · '+esc(r.error)+'</strong>':'')+
          (r.title?'<b>'+esc(cut(r.title))+'</b>':'')+(r.body?'<span>'+esc(cut(r.body))+'</span>':'')+
          '</span>'+icon('edit')+'</button>').join('');
      if(parsed.errors){
        msg('有 '+parsed.errors+' 行需要调整。点标出的行，回到原文修改。',true);
        return;
      }
      try{target=arrange(parsed,original,mode);}
      catch(e){msg(e.message,true);return;}
      apply.textContent=({keep:'更新 ',append:'添加 ',replace:current&&!blank?'替换为 ':'排成 '})[mode]+rows.length+' 页';
      apply.disabled=false;
      msg(current?'排好后可以撤销，原稿要点保存才会更新。':'先进入编辑页，调整配色、比例和配图。');
    }
    async function replace(text,type){
      if(!live())return;
      if(field.value===text&&q('#ptFormat').value===type)return;
      if(field.value.trim()&&!await ctx.confirm('替换表格里的文字？','当前粘贴的内容将被覆盖，已排好的图文不受影响。','替换文字'))return;
      if(!live())return;
      field.value=text;q('#ptFormat').value=type;q('#ptHeader').value='auto';
      preview();list.scrollTop=0;
    }
    function download(pages){
      const {blob,filename}=file(pages);
      const a=document.createElement('a'),url=URL.createObjectURL(blob);
      a.href=url;a.download=filename;d.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    }
    async function leave(){
      if(!live()||!field.value.trim()||await ctx.confirm('关闭批量排版？','表格里的临时文字不会保留，原图文不受影响。','关闭'))close();
    }
    async function act(b){
      if(!live())return close();
      const key=b.dataset.pt;
      if(key==='cancel'||key==='close')return leave();
      if(b.dataset.row!=null){
        const r=rows[Number(b.dataset.row)];if(!r)return;
        field.focus();field.setSelectionRange(r.from,r.to);field.scrollIntoView({block:'nearest'});return;
      }
      if(key==='review'){
        q('.pt-review').scrollIntoView({block:'start'});
        const item=list.querySelector('.pt-bad')||list.querySelector('button');
        item?.focus({preventScroll:true});
        if(item?.classList.contains('pt-bad'))item.scrollIntoView({block:'nearest'});
        return;
      }
      if(key==='load')return q('#ptFile').click();
      if(key==='example')return replace(EXAMPLE.map(r=>r.title+'\t'+r.body).join('\n'),'auto');
      if(key==='template'||key==='export')return download(key==='export'?original:null);
      if(['append','replace','keep'].includes(key)){mode=key;preview();return;}
      if(key==='apply'){
        preview();if(!target)return;
        if(current&&!blank&&mode!=='append'&&!await ctx.confirm('更新这 '+old+' 页图文？',
          mode==='keep'?'按原来的页序换文字，配图和版式保留。更新后可以撤销。':
          '原来各页的文字和配图会被 '+target.length+' 页新内容替换。可以撤销，素材库不会改变。','确认更新'))return;
        if(!live())return;
        close();ctx.apply(target,mode==='append');
      }
    }
    function fail(e){if(live())msg(e.message||'没能完成操作，请重试。',true);}
    async function load(f){
      const id=++step;
      try{
        const text=await read(f);if(!live()||id!==step)return;
        if(!text.trim())throw Error('文件是空的，请换一个文件。');
        await replace(text,/\.tsv$/i.test(f.name)?'tsv':'csv');
      }catch(e){if(id===step)fail(e);}
    }
    d.addEventListener('click',e=>{
      e.stopPropagation();
      const b=e.target.closest('button');
      if(!b||b.disabled)return;
      step++;void act(b).catch(fail);
    });
    d.addEventListener('input',e=>{
      e.stopPropagation();
      if(e.target===field){step++;preview();}
    });
    d.addEventListener('change',e=>{
      e.stopPropagation();
      if(e.target.id==='ptFile'){
        const f=e.target.files[0];e.target.value='';
        if(f)void load(f);
      }else if(e.target.matches('select')){step++;preview();}
    });
    d.addEventListener('keydown',e=>{
      e.stopPropagation();if(e.isComposing||e.keyCode===229)return;
      if(e.key==='Escape'){e.preventDefault();if(!e.repeat)void leave();}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s')e.preventDefault();
    });
    d.addEventListener('cancel',e=>{e.preventDefault();void leave();});
    observer.observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
    window.addEventListener('beforeunload',guard);
    d.showModal();preview();q('#ptTitle').focus({preventScroll:true});
  }
  return {open,read,parse,file,csv,arrange,heading};
})();

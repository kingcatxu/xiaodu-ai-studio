// A read-only snapshot of the storyboard. Nothing from the job payload, media
// library, raw prompts or template settings should be serialized into the file.
(() => {
  'use strict';

  const list = value => Array.isArray(value) ? value : [];
  const text = value => typeof value === 'string' ? value : '';
  const pad = n => String(n).padStart(2, '0');
  const esc = value => text(value).replace(/[&<>"']/g, char =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);
  const levels = ['', '几乎不露', '轻微', '清楚可见', '明显', '强烈后收住'];
  const seconds = ms => ms === null ? '待定' : ms / 1000 + ' 秒';
  function clock(ms) {
    if (ms === null) return '待定';
    const fraction = String(ms % 1000).padStart(3, '0').replace(/0+$/, '');
    return pad(Math.floor(ms / 60000)) + ':' + pad(Math.floor(ms / 1000) % 60) + (fraction ? '.' + fraction : '');
  }

  // Don't attach an old illustration or instruction to a changed line.
  function matchingGuide(project) {
    const s = project.script, guide = s?.practical, steps = list(guide?.steps);
    if (project.settings?.script_needs_rewrite || steps.length !== project.scenes.length) return null;
    const id = s?.casting?.actor_ids?.[0];
    if (!id || !steps.every((step,i) => step?.say && step.say === project.scenes[i].text)) return null;
    return steps.map(step => id + '：' + step.say).join('\n') === s.body ? guide : null;
  }

  function makeFile({project, actors} = {}) {
    const scenes = list(project?.scenes);
    if (!scenes.length || scenes.some(row => !row || typeof row !== 'object')) {
      throw new Error('请先准备好分镜，再下载拍摄单。');
    }
    const script = project.script || {}, guide = matchingGuide(project);
    const roles = script.case_drama?.roles || {};
    const actorMap = new Map(list(actors).filter(a => a?.id).map(a => [a.id, a]));
    const plans = new Map(list(project.workflow?.performance_plan).filter(p => p?.scene_id).map(p => [p.scene_id, p]));
    const cast = new Map();
    const portrait = project.height > project.width ? '竖屏' : project.width > project.height ? '横屏' : project.width ? '方屏' : '';
    const title = text(script.title).trim() || text(project.name).trim() || '未命名作品';
    let hidden = false;
    function publicText(value) {
      const raw = text(value);
      const safe = raw.replace(/(?:\b(?:https?|file|ftp):\/\/|\bwww\.|(?:[a-z]:[\\/]|\\\\|\/(?:media|api|home|opt|var|tmp|Users)\/))[^\s<>"'，。！？；、]*/giu, '〔地址已隐藏〕');
      if (safe !== raw) hidden = true;
      return safe;
    }
    const print = value => esc(publicText(value));
    function person(id) {
      if (!cast.has(id)) {
        const a = actorMap.get(id);
        const name = a?.id === 'owner' && a.active_visual_version_id === 'owner_noir_v8' && a.name === '店主'
          ? '老板' : text(a?.name).trim();
        const role = Object.hasOwn(roles, id) ? text(roles[id]).trim() : '';
        const label = role || name || '演员 ' + (cast.size + 1);
        cast.set(id, {label, name: name !== label ? name : '', count: 0});
      }
      return cast.get(id);
    }
    const direction = value => text(value).trim().replace(/\b[A-Za-z][\w-]*\b/g, id => cast.get(id)?.label || id);
    let elapsed = 0;
    const shots = scenes.map(scene => {
      const id = scene.actor_id || scene.direction?.actor_id;
      const visible = list(scene.visible_actor_ids).length ? scene.visible_actor_ids : list(scene.direction?.visible_actor_ids);
      const speaker = id || text(scene.text).trim() ? person(id) : null;
      const people = [...new Set([id, ...visible].filter(Boolean))].map(person);
      if (speaker && !id) people.unshift(speaker);
      for (const member of people) member.count++;
      // Round each stored duration only once, then sum integer milliseconds.
      const start = elapsed, n = Number(scene.duration);
      const ms = Number.isFinite(n) && n >= .001 && n <= 600 ? Math.round(n * 1000) : null;
      elapsed = start === null || ms === null ? null : start + ms;
      return {scene, speaker, others: people.filter(p => p !== speaker), start, end: elapsed, ms};
    });
    const roster = Array.from(cast.values(), p =>
      '<li><strong>' + print(p.label) + '</strong>' + (p.name ? ' · ' + print(p.name) + ' 饰' : '') + '<small>' + p.count + ' 镜</small></li>').join('');

    function shot({scene, speaker, others, start, end, ms}, index) {
      const d = scene.direction || {}, plan = plans.get(scene.id) || {}, step = guide?.steps[index];
      const field = key => direction(d[key] ?? scene[key]);
      const dialogue = text(scene.text);
      const mood = field('emotion') || direction(plan.emotion);
      const strength = levels[Number(d.intensity ?? scene.intensity ?? plan.intensity)];
      const frame = [...new Set([field('shot_size'), field('camera')].filter(Boolean))].join(' · ');
      const notes = [
        ['地点', field('setting')],
        ['机位', frame],
        ['动作', field('action') || direction(step?.visual) || direction(plan.action)],
        ['站位', field('blocking')],
        ['回应', field('interaction') || direction(plan.reaction)],
        ['衔接', field('continuity')],
        ['步骤', step?.detail],
        ['看看', step?.check]
      ].filter(([,v]) => text(v).trim() && v !== dialogue)
        .map(([label,v]) => '<div><dt>' + label + '</dt><dd>' + print(v) + '</dd></div>').join('');
      const cut = (d.scene_cut ?? scene.scene_cut) === true;
      return '<article>' +
        '<div class="cue"><b>镜 ' + pad(index + 1) + '</b><span>' + clock(start) + ' – ' + clock(end) + '</span>' +
        '<strong>' + seconds(ms) + '</strong>' + (cut ? '<em>换场</em>' : '') +
        '<label><input type="checkbox" aria-label="第 ' + (index + 1) + ' 镜已拍好">拍好</label></div>' +
        '<div class="take"><div class="line">' +
        (step?.label ? '<div class="step">第 ' + (index + 1) + ' 步 · ' + print(step.label) + '</div>' : '') +
        (speaker ? '<h2>' + print(speaker.label) + '</h2>' : '') +
        (mood ? '<span class="mood">' + print(mood) + (strength ? ' · ' + strength : '') + '</span>' : '') +
        (dialogue.trim() ? '<p class="words">' + print(dialogue) + '</p>' : '<p class="silent">无台词</p>') +
        (others.length ? '<p class="peers">' + (speaker ? '同框' : '出镜') + '　' + others.map(p => print(p.label)).join('、') + '</p>' : '') +
        '</div>' + (notes ? '<dl>' + notes + '</dl>' : '') + '</div></article>';
    }

    const body = shots.map(shot).join('');
    const cleanTitle = publicText(title);
    const heading = esc(cleanTitle);
    const byline = [guide ? '图文教程' : script.case_drama ? '普法短剧' : text(project.format), portrait, scenes.length + ' 个镜头'].filter(Boolean);
    const prepare = guide?.prepare ? '<p class="prepare"><strong>开拍前</strong>　' + print(guide.prepare) + '</p>' : '';
    const html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">' +
      '<title>' + heading + ' · 拍摄单</title><style>' + styles + '</style></head>' +
      '<body><main><header><div><div class="mark">小都创作空间　/　拍摄单</div><h1>' + heading + '</h1>' +
      '<p>' + print(byline.join('　·　')) + '</p></div><div class="total">分镜总时长<b>' + seconds(elapsed) + '</b></div></header>' +
      (roster ? '<ul aria-label="出镜角色">' + roster + '</ul>' : '') + prepare +
      '<aside>时间按分镜顺序计算。' + (hidden ? '文中的地址已隐藏。' : '') +
      '<span>用浏览器的「打印」可以存成 PDF。</span></aside>' +
      body + '</main></body></html>';
    const stem = Array.from(cleanTitle.replace(/[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '_')).slice(0, 56).join('');
    return {html, filename: stem + '-拍摄单.html'};
  }

  function download(options) {
    const {html, filename} = makeFile(options);
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([html], {type: 'text/html;charset=utf-8'}));
    try {
      link.href = url;
      link.download = filename;
      link.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  }

  const styles = `
    *{box-sizing:border-box}
    body{margin:0;background:#edf3f5;color:#11283e;font:15px/1.65 "PingFang SC","Microsoft YaHei",sans-serif;overflow-wrap:anywhere}
    main{max-width:1032px;padding:32px;margin:0 auto}
    h1,h2,p,dl,dd,ul{margin:0}
    header{display:flex;align-items:center;justify-content:space-between;gap:24px;background:#102a40;color:#fff;padding:32px;border-radius:18px 18px 0 0}
    .mark{color:#8debd9;font-weight:700;letter-spacing:.08em;font-size:14px}
    h1{font-size:clamp(24px,4vw,36px);line-height:1.35;margin:10px 0}
    header p{color:#d2e1eb}
    .total{color:#d2e1eb;flex-shrink:0;border-left:1px solid #47667b;padding-left:25px}
    .total b{display:block;font-size:26px;font-variant-numeric:tabular-nums;color:#8debd9}
    ul{display:flex;flex-wrap:wrap;list-style:none;padding:16px 28px;gap:6px 28px;background:white;border-radius:0 0 14px 14px}
    small,.mood,.peers,.silent,aside{color:#50677a;font-size:14px}
    small,.mood{margin-left:10px}
    .prepare{padding:15px 20px;background:#d7f5ee;border-radius:12px;margin-top:14px}
    aside{display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;margin:18px 4px 10px}
    article{background:white;border:1px solid #d8e3e8;border-radius:14px;margin-bottom:16px;break-inside:avoid}
    .cue{padding:10px 22px;display:flex;align-items:center;gap:8px 20px;flex-wrap:wrap;border-bottom:1px solid #e3edf0;font-variant-numeric:tabular-nums}
    .cue b,.step,h2{color:#006357;font-weight:750}
    .cue b{font-size:16px}
    .cue span{font-size:14px;letter-spacing:.03em}
    .cue em{background:#d7f5ee;padding:1px 9px;border-radius:5px;font-size:13px;font-style:normal}
    label{display:flex;align-items:center;gap:8px;margin-left:auto;cursor:pointer;font-size:14px;min-height:32px}
    input{margin:0;width:18px;height:18px;accent-color:#006357}
    label:focus-within{outline:2px solid #007b6d;outline-offset:3px}
    .take{display:grid;grid-template-columns:1fr 1fr;gap:28px;padding:22px}
    .line:only-child{grid-column:1/-1}
    h2{display:inline;font-size:17px}
    .step{margin-bottom:5px}
    .words{font-size:clamp(18px,2.1vw,21px);line-height:1.65;font-weight:550;white-space:pre-wrap;margin:8px 0 2px}
    .peers{margin-top:10px}
    dl{padding-left:22px;border-left:1px solid #dee7ed}
    dl div{display:grid;grid-template-columns:3em 1fr;break-inside:avoid}
    dl div+div{margin-top:5px}
    dt{color:#50677a}
    @media screen and (max-width:740px){
      main{padding:12px}
      header{padding:20px;gap:12px;align-items:flex-start;flex-direction:column}
      .total{padding:0;border:0;display:flex;align-items:center;gap:12px}
      .total b{font-size:18px}
      ul,.cue,.take{padding:12px 16px;gap:8px 14px}
      .cue{padding-block:6px;gap:2px 12px}
      label{min-height:42px}
      .take{grid-template-columns:1fr;gap:14px}
      dl{padding:12px 0 0;border:0;border-top:1px solid #dee7ed}
    }
    @page{size:A4 portrait;margin:14mm}
    @media print{
      body{background:white;font-size:10pt;line-height:1.5}
      main{max-width:none;padding:0}
      header{padding:0 0 3mm;border-bottom:2pt solid #102a40;break-after:avoid}
      header,header p,.total,.total b,.mark{background:white;color:#102a40}
      h1{font-size:18pt;margin:3pt 0}
      .total b{font-size:16pt}
      small,.mood,.peers,.silent,aside,.cue span,label{font-size:9pt}
      ul,.prepare,aside{padding:2mm 0;margin:0;break-inside:avoid}
      aside span{display:none}
      article{border-radius:0;margin:0 0 3mm;border-color:#97a8b6}
      .cue{padding:1.5mm 3mm}
      label{min-height:0}
      .cue b,h2{font-size:11pt}
      .take{padding:3mm;gap:4mm}
      .words{font-size:12pt}
      dl{padding-left:3mm}
      dl div+div{margin-top:1mm}
    }`;
  window.XiaoduShootingSheet = Object.freeze({download});
})();

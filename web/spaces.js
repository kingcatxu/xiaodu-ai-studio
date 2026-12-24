'use strict';

// Identity comes from the authenticated server. Never pick a workspace from a
// query string or browser storage. Only load the directory on an admin click.
window.XiaoduSpaces = (() => {
  const $ = selector => document.querySelector(selector);
  const element = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  function button(text, cls, fn) {
    const el = element('button', cls, text);
    el.type = 'button';
    el.addEventListener('click', fn);
    return el;
  }
  let current, manager, checking, switching = false;
  const role = user => user.role === 'admin' ? '超级管理员' : '普通用户';
  function switchSession() {
    if (switching) return;
    switching = true;
    manager?.dispose();
    window.XiaoduPaperCut?.close?.();
    window.XiaoduCompare?.close?.();
    window.XiaoduRehearsal?.close?.();
    window.XiaoduDeliveryKit?.close?.();
    window.XiaoduShotPreview?.close?.();
    // If the browser's unsaved-work warning cancels the navigation, the old
    // company must stay hidden and the user must have a way to continue.
    document.body.style.visibility = 'hidden';
    window.XiaoduTempo?.close();
    document.body.setAttribute('data-space-changed','');
    const notice = element('dialog','space-manager space-changed');
    notice.setAttribute('aria-label','重新打开创作空间');
    const go = ()=>window.location.replace('/');
    notice.append(element('p','','登录状态有变化，请重新打开创作空间。'),button('重新打开','space-btn space-primary',go));
    notice.addEventListener('cancel',event=>event.preventDefault());
    document.body.append(notice);
    notice.showModal();
    go();
  }
  async function checkIdentity() {
    if (!current || document.hidden || switching || checking) return;
    const previous = current;
    checking = true;
    try {
      const res = await fetch('/account/me', {cache:'no-store', headers:{Accept:'application/json'},
        signal:window.AbortSignal?.timeout?.(15000)});
      if (res.status === 401 || res.status === 403) return switchSession();
      if (!res.ok) return;
      const {user} = await res.json();
      if (!user || !user.enabled || user.id !== previous.id || user.role !== previous.role) switchSession();
    } catch {
      // A temporary network error must not discard an unsent draft.
    } finally {
      checking = false;
    }
  }
  document.addEventListener('visibilitychange', checkIdentity);
  window.addEventListener('focus', checkIdentity);
  window.addEventListener('pageshow', event => { if (event.persisted) checkIdentity(); });

  function directoryButton(inAccount) {
    const el = button('', inAccount ? 'space-entry' : 'nav-item space-entry', openDirectory);
    el.setAttribute('aria-haspopup', 'dialog');
    el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M18 7v8m-4-4h8"/></svg><span>用户管理</span>';
    return el;
  }
  function sync(user) {
    if (!current && !user) return;
    if (!user?.id || !user.enabled || (current && (current.id !== user.id || current.role !== user.role))) return switchSession();
    if (current && current.company === user.company && current.username === user.username) return;
    current = {...user};
    const admin = user.role === 'admin', account = $('#privateAccount');
    const brand = $('#workspaceSidebar .brand');
    if (!admin && brand) {
      brand.classList.add('space-brand');
      brand.setAttribute('aria-label', user.company+'创作首页');
      brand.title = user.company;
      brand.querySelector('.brand-wordmark strong').textContent = user.company;
      brand.querySelector('.brand-mark').textContent = Array.from(user.company)[0];
      document.title = user.company+' · 创作空间';
    }
    const row = $('#accountDialog .account-row');
    const username = $('#accountForm [name="username"]');
    // The host resets the form each time it opens.
    username.defaultValue = username.value = user.username;
    row.querySelector('strong').textContent = user.username;
    for (const el of document.querySelectorAll('.space-identity,.space-entry')) el.remove();
    for (const [anchor, inAccount] of [[account, false], [row, true]]) {
      const info = element('div','space-identity');
      const name = element('strong','',user.company);
      name.title = user.company;
      const meta = element('div','space-identity-meta');
      const label = element('span','',user.username);
      label.title = user.username;
      meta.append(label, element('small','',role(user)));
      info.append(name,meta);
      const parent = anchor.parentElement;
      parent.insertBefore(info, inAccount ? row : parent.firstElementChild);
      if (admin) parent.insertBefore(directoryButton(inAccount), anchor);
    }
  }

  function openDirectory() {
    if (manager || switching || current?.role !== 'admin') return;
    const dialog = element('dialog', 'space-manager');
    dialog.setAttribute('aria-labelledby','spaceManagerHeading');
    const heading = element('h2','','用户管理');
    heading.id = 'spaceManagerHeading';
    const frame = element('header');
    const close = button('×','space-close',dispose);
    close.setAttribute('aria-label','关闭用户管理');
    frame.append(heading,close);
    const pane = element('div','space-pane');
    const message = element('p','space-message');
    message.setAttribute('role','status');
    const error = element('p','space-error');
    error.setAttribute('role','alert');
    const content = element('div','space-content');
    pane.append(message,error,content);
    dialog.append(frame,pane);
    const controller = new AbortController();
    let users = [], sending = false, filter = '';
    const alive = () => !controller.signal.aborted;
    function dispose() {
      if (!alive()) return;
      controller.abort();
      content.replaceChildren();
      manager = null;
      if (dialog.open) dialog.close();
      dialog.remove();
    }
    function screen(title, note = '') {
      heading.textContent = title;
      message.textContent = note;
      error.textContent = '';
      content.replaceChildren();
      pane.scrollTop = 0;
    }
    async function request(body) {
      const pending = new AbortController();
      const cancel = ()=>pending.abort();
      controller.signal.addEventListener('abort',cancel,{once:true});
      const timeout = setTimeout(cancel,30000);
      try {
        const res = await fetch('/account/users',{
          method:body ? 'POST' : 'GET', body, cache:'no-store',
          headers:{Accept:'application/json','X-Xiaodu-Space':current.id},
          signal:pending.signal
        });
        if (res.status === 401 || res.status === 403) {
          switchSession();
          return;
        }
        const result = await res.json();
        if (!res.ok) {
          error.textContent = result.detail || '操作未完成，请重试。';
          pane.scrollTop = 0;
          return;
        }
        return result;
      } finally {
        clearTimeout(timeout);
        controller.signal.removeEventListener('abort',cancel);
      }
    }
    async function load() {
      screen('用户管理','正在读取账号…');
      try {
        const result = await request();
        if (!alive()) return;
        if (Array.isArray(result?.users)) {
          users = result.users;
          list();
          return;
        }
      } catch {
        if (!alive()) return;
      }
      message.textContent = '';
      if (!error.textContent) error.textContent = '暂时读不到用户列表，请检查网络。';
      content.append(button('重新加载','space-btn',load));
    }
    function list(note = '') {
      screen('用户管理',note);
      const toolbar = element('div','space-toolbar');
      const search = element('input','space-search');
      search.type = 'search';
      search.placeholder = '搜公司或账号';
      search.maxLength = 80;
      search.setAttribute('aria-label',search.placeholder);
      search.value = filter;
      const create = button('＋ 创建用户','space-btn space-primary',()=>edit('create'));
      toolbar.append(search,create);
      const summary = element('p','space-hint');
      const rows = element('ul','space-rows');
      function render() {
        filter = search.value;
        const query = filter.trim().toLowerCase();
        const shown = users.filter(u=>[u.username,u.company].some(v=>v.toLowerCase().includes(query)));
        summary.textContent = query ? '找到 '+shown.length+' 个账号' : '共 '+users.length+' 个账号。每个账号有自己的演员、剧本、作品和模型设置。';
        rows.replaceChildren();
        for (const u of shown) {
          const line = element('li','space-user');
          const identity = element('div','space-person');
          const detail = element('div','space-details');
          detail.append(element('strong','',u.company),element('span','',u.username));
          identity.append(element('span','space-initial',Array.from(u.company)[0]),detail);
          const admin = u.role === 'admin';
          identity.append(element('small',admin?'space-admin':u.enabled?'space-on':'space-off',admin?'超级管理员':u.enabled?'已启用':'已停用'));
          line.append(identity);
          if (!admin && u.id !== current.id) {
            const controls = element('div','space-actions');
            for (const [action,label] of [['rename','改公司名'],['reset','重置密码'],u.enabled?['disable','停用']:['enable','启用']]) {
              const btn = button(label,'space-btn',()=>edit(action,u));
              btn.setAttribute('aria-label',label+'，账号 '+u.username);
              btn.dataset.kind = action;
              controls.append(btn);
            }
            line.append(controls);
          }
          rows.append(line);
        }
      }
      search.addEventListener('input',render);
      content.append(toolbar,summary,rows);
      render();
      create.focus({preventScroll:true});
    }
    function edit(action,target) {
      if (sending || target?.role === 'admin' || target?.id === current.id) return;
      const title = {create:'创建用户',rename:'修改公司名',reset:'重置密码',disable:'停用账号',enable:'启用账号'}[action];
      screen(title);
      const hints = {
        create:'这个账号会有独立的创作空间。就算公司同名，不同账号也不能互看作品。',
        rename:'只改公司显示名称。登录账号、原来的演员和作品都会保留。',
        reset:'重置后，这个账号会退出所有设备。请私下把新密码交给本人。',
        disable:'停用后，这个账号会退出所有设备，不能再登录。演员、剧本和作品都会保留。',
        enable:'重新启用后，这个账号可以用原密码登录，继续使用自己的作品和演员。'
      };
      if (target) content.append(element('strong','space-target',target.company+' · '+target.username));
      content.append(element('p','space-hint',hints[action]));
      const form = element('form','space-form');
      form.method = 'post';
      form.autocomplete = 'off';
      const controls = new Map();
      function add(name,label,max,options={}) {
        const field = element('label','space-field',label);
        const input = element('input');
        Object.assign(input,{name,required:true,maxLength:max,...options});
        field.append(input);
        controls.set(name,input);
        form.append(field);
      }
      if (action === 'create' || action === 'rename') {
        add('company','公司名称',80,{value:target?.company||'',placeholder:'填写公司全称'});
      }
      if (action === 'create') {
        add('username','登录账号',32,{minLength:3,autocapitalize:'none',spellcheck:false,placeholder:'例如 huaxing01'});
        form.append(element('small','space-hint','3 至 32 位，用英文字母或数字开头，可用点、下划线和短横线。大写会转成小写。'));
      }
      if (action === 'create' || action === 'reset') {
        const password = {type:'password',autocomplete:'new-password',minLength:12};
        add('password',target?'新密码':'初始密码',128,{...password,placeholder:'12 至 128 位'});
        add('confirm','再输一次密码',128,password);
      }
      const footer = element('div','space-footer');
      const back = button('取消','space-btn',()=>list());
      const save = element('button','space-btn '+(action==='disable'?'space-danger':'space-primary'),action==='rename'?'保存公司名':title);
      save.type = 'submit';
      footer.append(back,save);
      form.append(footer);
      content.append(form);
      function invalid(name,text) {
        error.textContent = text;
        controls.get(name).focus();
      }
      form.addEventListener('submit',async event=>{
        event.preventDefault();
        event.stopPropagation();
        if (!alive() || sending || current?.role !== 'admin') return;
        error.textContent = '';
        const body = new URLSearchParams({action});
        if (target) body.set('id',target.id);
        for (const [name,input] of controls) body.set(name,['company','username'].includes(name)?input.value.trim():input.value);
        if (body.has('company') && !body.get('company')) return invalid('company','请填写公司名称。');
        if (body.has('username') && !/^[A-Za-z0-9][A-Za-z0-9_.-]{2,31}$/.test(body.get('username'))) return invalid('username','账号格式不对，请按提示修改。');
        if (body.has('password') && !body.get('password').trim()) return invalid('password','密码不能全是空格。');
        if (body.get('confirm') !== body.get('password')) return invalid('confirm','两次输入的密码不一致。');
        sending = true;
        const buttons = [close,back,save,...controls.values()];
        buttons.forEach(el=>{el.disabled=true;});
        const previous = save.textContent;
        save.textContent = '正在保存…';
        try {
          const result = await request(body);
          if (!alive() || !result) return;
          if (!result.ok || !result.user?.id) throw Error();
          const u = result.user;
          users = [u,...users.filter(x=>x.id!==u.id)];
          filter = '';
          const done = {create:'已创建，可以登录了。',reset:'的密码已重置。',enable:'已启用。',disable:'已停用，作品已保留。',rename:'的公司名已更新。'};
          list('账号 '+u.username+' '+done[action]);
        } catch {
          if (alive()) {
            error.textContent = '暂时无法确认是否保存成功。请关闭后重新打开用户管理，核对账号状态。';
            pane.scrollTop = 0;
          }
        } finally {
          body.delete('password');body.delete('confirm');
          buttons.forEach(el=>{el.disabled=false;});
          save.textContent = previous;
          sending = false;
        }
      });
      (controls.values().next().value||back).focus();
    }
    manager = {dispose};
    dialog.addEventListener('cancel', event=>{ if (sending) event.preventDefault(); });
    dialog.addEventListener('close',dispose);
    for (const type of ['click','keydown','change','input']) dialog.addEventListener(type,event=>event.stopPropagation());
    document.body.append(dialog);
    dialog.showModal();
    load();
  }
  return {sync};
})();

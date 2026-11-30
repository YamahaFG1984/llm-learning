/* ================================================================
   后端工程师的大模型实战路线 · 共享脚本
   侧边栏、目录、多语言代码切换与高亮（Python / JS·TS / Java / Go）、主题、进度记忆
   ================================================================ */
// 保持经典 <script> 而不是 type="module"：直接双击打开 file:// 时同样可用。
(() => {
  'use strict';

  const PROJECTS = [
    {
      n: 1, id: 'P01', t: '命令行聊天机器人',
      d: 'API 调用、messages、多轮对话、流式输出、token',
      meta: '1 周 · ⭐ · 用上 HTTP / 异步流',
      part: '阶段一 · 会用 API'
    },
    {
      n: 2, id: 'P02', t: '智能日志分析器',
      d: 'Prompt 工程、结构化输出、Few-shot、预处理与评测',
      meta: '1 周 · ⭐⭐ · 用上日志 / 正则 / 排障经验'
    },
    {
      n: 3, id: 'P03', t: '运维 Agent',
      d: 'Function Calling、手写 Agent 循环、工具安全与沙箱',
      meta: '1～2 周 · ⭐⭐⭐ · 用上 Linux 命令 / 权限控制',
      part: '阶段二 · 搭 AI 应用'
    },
    {
      n: 4, id: 'P04', t: '文档问答 RAG',
      d: 'Embedding、向量库、切块策略、引用溯源与 RAG 评测',
      meta: '2 周 · ⭐⭐⭐ · 用上数据库 / 索引思维'
    },
    {
      n: 5, id: 'P05', t: 'AI 后端服务化',
      d: '异步 Web、SSE 流式转发、会话落库、限流与计费',
      meta: '1～2 周 · ⭐⭐⭐ · 用上后端开发全套'
    },
    {
      n: 6, id: 'P06', t: '本地模型部署与压测',
      d: 'Ollama / vLLM、量化与内存估算、Prefill/Decode 压测',
      meta: '1 周 · ⭐⭐⭐ · 用上 Linux / Docker / 性能调优',
      part: '阶段三 · 工程与基础设施'
    },
    {
      n: 7, id: 'P07', t: 'MCP 工具服务器',
      d: 'MCP 协议、Tools / Resources / Prompts、动态工具发现',
      meta: '1 周 · ⭐⭐⭐ · 用上写接口 / 写服务'
    },
    {
      n: 8, id: 'P08', t: '原理实验室',
      d: 'Tokenizer、Embedding、Attention、CPU 训练迷你 GPT',
      meta: '2 周 · ⭐⭐⭐⭐ · 写代码验证原理 + 重读教材',
      part: '阶段四 · 回头补原理'
    },
    {
      n: 9, id: 'P09', t: '智能值班助手',
      d: '综合实战：故障靶场、告警排查、人工审批、模型路由',
      meta: '2～3 周 · ⭐⭐⭐⭐⭐ · 毕业作品集项目',
      part: '毕业项目'
    }
  ];

  const LANGS = [
    { key: 'python', short: 'Py',    label: 'Python' },
    { key: 'ts',     short: 'JS/TS', label: 'JS / TS' },
    { key: 'java',   short: 'Java',  label: 'Java' },
    { key: 'go',     short: 'Go',    label: 'Go' }
  ];
  const LANG_KEY = 'llm-roadmap-lang';

  const pad = (n) => String(n).padStart(2, '0');
  const href = (n) => `p${pad(n)}.html`;
  const normLang = (l) => {
    if (l === 'py') return 'python';
    if (l === 'js' || l === 'javascript' || l === 'typescript') return 'ts';
    return l || 'python';
  };

  let activeLang = 'python';
  try {
    const savedLang = localStorage.getItem(LANG_KEY);
    if (savedLang && LANGS.some((x) => x.key === savedLang)) activeLang = savedLang;
  } catch {}

  const cur = Number.parseInt(document.body.dataset.project || '0', 10);

  /* ---------- 侧边栏（含全局示例语言切换） ---------- */
  const side = document.getElementById('sidebar');
  if (side) {
    const brand = '<a class="brand" href="index.html"><span class="flame">&#9889;</span>' +
      '<span>大模型实战路线<small>写给后端与运维工程师</small></span></a>';
    const switcher =
      '<div class="lang-switcher" aria-label="切换全局示例代码语言">' +
      '<div class="ls-label">示例代码语言</div>' +
      '<div class="ls-btns">' +
      LANGS.map(({ key, short, label }) =>
        `<button type="button" data-switch-lang="${key}" title="切换到 ${label}">${short}</button>`
      ).join('') +
      '</div></div>';
    const home = `<a class="ch${cur === 0 ? ' active' : ''}" href="index.html"><span class="n">00</span><span>总路线与学习指南</span></a>`;
    const links = PROJECTS.map(({ n, id, t, part }) =>
      (part ? `<div class="part">${part}</div>` : '') +
      `<a class="ch${n === cur ? ' active' : ''}" href="${href(n)}"><span class="n">${id}</span><span>${t}</span></a>`
    );
    side.innerHTML = brand + switcher + home + links.join('');
    const active = side.querySelector('a.ch.active');
    if (active) setTimeout(() => active.scrollIntoView({ block: 'center' }), 0);
  }

  /* ---------- 移动端菜单 ---------- */
  const btn = Object.assign(document.createElement('button'), {
    id: 'menu-btn',
    type: 'button',
    innerHTML: '&#9776;',
    onclick: () => document.body.classList.toggle('nav-open')
  });
  btn.setAttribute('aria-label', '打开导航目录');
  document.body.appendChild(btn);
  document.addEventListener('click', (e) => {
    if (document.body.classList.contains('nav-open') &&
        side && !side.contains(e.target) && e.target !== btn) {
      document.body.classList.remove('nav-open');
    }
  });

  /* ---------- 主题切换 ---------- */
  const THEME_KEY = 'llm-roadmap-theme';
  const tbtn = Object.assign(document.createElement('button'), {
    id: 'theme-btn',
    type: 'button',
    innerHTML: '&#9789;',
    onclick: () => {
      const root = document.documentElement;
      const now = root.getAttribute('data-theme');
      const dark = now ? now === 'dark'
        : window.matchMedia('(prefers-color-scheme: dark)').matches;
      const next = dark ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem(THEME_KEY, next); } catch {}
    }
  });
  tbtn.setAttribute('aria-label', '切换深浅色主题');
  document.body.appendChild(tbtn);
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved) document.documentElement.setAttribute('data-theme', saved);
  } catch {}

  /* ---------- SVG 箭头 marker（全局一次） ---------- */
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  defs.setAttribute('width', '0');
  defs.setAttribute('height', '0');
  defs.setAttribute('style', 'position:absolute');
  const marker = (id, fill) =>
    `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">` +
    `<path d="M0,0 L10,5 L0,10 z" fill="${fill}"/></marker>`;
  defs.innerHTML = `<defs>${marker('ar', 'var(--fg-faint)')}${marker('ar-a', 'var(--accent)')}${marker('ar-b', 'var(--blue)')}${marker('ar-g', 'var(--green)')}${marker('ar-r', 'var(--red)')}${marker('ar-p', 'var(--purple)')}</defs>`;
  document.body.appendChild(defs);

  /* ---------- 章节内目录 ---------- */
  const main = document.querySelector('main');
  const slot = document.getElementById('chapter-toc');
  if (slot && main) {
    const hs = [...main.querySelectorAll('h2')];
    if (hs.length > 2) {
      const items = hs.map((h, i) => {
        if (!h.id) h.id = `sec-${i + 1}`;
        return `<li><a href="#${h.id}">${h.textContent}</a></li>`;
      });
      slot.className = 'toc';
      slot.innerHTML = `<div class="h">本页导航</div><ol>${items.join('')}</ol>`;
    }
  }

  /* ---------- 可交互进度清单（本地持久化） ---------- */
  document.querySelectorAll('ul.checklist').forEach((list, listIdx) => {
    const key = `llm-roadmap-ck-p${pad(cur)}-${listIdx}`;
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(key) || '{}'); } catch {}

    const badgeId = list.dataset.progress;
    const badge = badgeId ? document.getElementById(badgeId) : null;

    const items = [...list.querySelectorAll(':scope > li')];
    const updateBadge = () => {
      if (!badge) return;
      const done = items.filter((li) => li.classList.contains('checked')).length;
      badge.textContent = `${done} / ${items.length}`;
    };

    items.forEach((li, i) => {
      const html = li.innerHTML;
      const checked = Boolean(saved[i]);
      li.innerHTML = `<label><input type="checkbox"${checked ? ' checked' : ''}><span>${html}</span></label>`;
      if (checked) li.classList.add('checked');
      const cb = li.querySelector('input[type="checkbox"]');
      cb.addEventListener('change', () => {
        li.classList.toggle('checked', cb.checked);
        saved[i] = cb.checked;
        try { localStorage.setItem(key, JSON.stringify(saved)); } catch {}
        updateBadge();
      });
    });
    updateBadge();
  });

  /* ---------- 语法高亮规则 ---------- */
  const PY_KW = ('and|as|assert|async|await|break|class|continue|def|del|elif|else|except|' +
    'False|finally|for|from|global|if|import|in|is|lambda|None|nonlocal|not|or|pass|' +
    'raise|return|True|try|while|with|yield').split('|');

  const RE_PY = new RegExp([
    /(#[^\n]*)/.source,
    /("""[\s\S]*?"""|'''[\s\S]*?'''|f?"(?:\\[\s\S]|[^\\"\n])*"|f?'(?:\\[\s\S]|[^\\'\n])*')/.source,
    /(@[A-Za-z_][\w.]*)/.source,
    String.raw`\b(${PY_KW.join('|')})\b`,
    /\b([A-Z][A-Za-z0-9_]*)\b/.source,
    /\b(\d+(?:\.\d+)?)\b/.source,
    /\b([a-z_][a-zA-Z0-9_]*)(?=\()/.source
  ].join('|'), 'g');
  const PY_CLASSES = ['tk-cm', 'tk-st', 'tk-fn', 'tk-kw', 'tk-tp', 'tk-nm', 'tk-fn'];

  const TS_KW = ('const|let|var|function|return|if|else|await|async|import|from|export|default|new|class|' +
    'extends|implements|for|while|of|in|do|try|catch|finally|throw|switch|case|break|continue|' +
    'type|interface|enum|as|typeof|instanceof|void|yield|public|private|readonly|protected|' +
    'null|undefined|true|false|this|super|static').split('|');

  const RE_TS = new RegExp([
    /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)/.source,
    /(`(?:\\[\s\S]|[^\\`])*`|'(?:\\[\s\S]|[^\\'\n])*'|"(?:\\[\s\S]|[^\\"\n])*")/.source,
    String.raw`\b(${TS_KW.join('|')})\b`,
    /\b([A-Z][A-Za-z0-9_]*)\b/.source,
    /\b(\d+(?:\.\d+)?)\b/.source,
    /\b([a-zA-Z_$][\w$]*)(?=\()/.source
  ].join('|'), 'g');
  const TS_CLASSES = ['tk-cm', 'tk-st', 'tk-kw', 'tk-tp', 'tk-nm', 'tk-fn'];

  const JAVA_KW = ('abstract|boolean|break|byte|case|catch|char|class|continue|default|do|double|else|' +
    'enum|extends|final|finally|float|for|if|implements|import|instanceof|int|interface|long|' +
    'new|null|package|private|protected|public|record|return|sealed|short|static|super|switch|' +
    'synchronized|this|throw|throws|true|false|try|var|void|while|yield').split('|');

  const RE_JAVA = new RegExp([
    /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)/.source,
    /("""[\s\S]*?"""|"(?:\\.|[^"\\\n])*")/.source,
    /(@[A-Za-z_][\w.]*)/.source,
    String.raw`\b(${JAVA_KW.join('|')})\b`,
    /\b([A-Z][A-Za-z0-9_]*)\b/.source,
    /\b(\d+(?:\.\d+)?[lLfFdD]?)\b/.source,
    /\b([a-z_][a-zA-Z0-9_]*)(?=\()/.source
  ].join('|'), 'g');
  const JAVA_CLASSES = ['tk-cm', 'tk-st', 'tk-fn', 'tk-kw', 'tk-tp', 'tk-nm', 'tk-fn'];

  const GO_KW = ('break|case|chan|const|continue|default|defer|else|fallthrough|for|func|go|goto|if|' +
    'import|interface|map|package|range|return|select|struct|switch|type|var|true|false|nil|iota|' +
    'any|error|string|int|int64|float64|bool|byte|rune|make|len|cap|append|close|delete').split('|');

  const RE_GO = new RegExp([
    /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)/.source,
    /(`[^`]*`|"(?:\\.|[^"\\\n])*")/.source,
    String.raw`\b(${GO_KW.join('|')})\b`,
    /\b([A-Z][A-Za-z0-9_]*)\b/.source,
    /\b(\d+(?:\.\d+)?)\b/.source,
    /\b([a-zA-Z_][\w]*)(?=\()/.source
  ].join('|'), 'g');
  const GO_CLASSES = ['tk-cm', 'tk-st', 'tk-kw', 'tk-tp', 'tk-nm', 'tk-fn'];

  const RE_JSON = new RegExp([
    /("(?:\\.|[^"\\])*")(?=\s*:)/.source,
    /("(?:\\.|[^"\\])*")/.source,
    /\b(true|false|null)\b/.source,
    /(-?\d+(?:\.\d+)?)/.source
  ].join('|'), 'g');
  const JSON_CLASSES = ['tk-fn', 'tk-st', 'tk-kw', 'tk-nm'];

  const RE_SH = /(#[^\n]*)|('(?:\\[\s\S]|[^\\'])*'|"(?:\\[\s\S]|[^\\"])*")|\b(uv|python|pip|git|cd|mkdir|curl|export|docker|systemctl|ollama|npx|mcp|journalctl|tail|free|df|ps|ss|htop|npm|pnpm|go|mvn|gradle|java)\b/g;
  const SH_CLASSES = ['tk-cm', 'tk-st', 'tk-kw'];

  const RE_HTTP = new RegExp([
    /\b(GET|POST|PUT|DELETE|PATCH|HTTP\/[\d.]+)\b/.source,
    /(^[A-Za-z-]+(?=:))/.source,
    /("(?:\\.|[^"\\])*")/.source,
    /\b(\d+(?:\.\d+)?)\b/.source
  ].join('|'), 'gm');
  const HTTP_CLASSES = ['tk-kw', 'tk-fn', 'tk-st', 'tk-nm'];

  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function paint(src, re, classes) {
    let out = '';
    let last = 0;
    for (const m of src.matchAll(re)) {
      out += esc(src.slice(last, m.index));
      const g = m.findIndex((v, i) => i > 0 && v !== undefined);
      out += `<span class="${classes[g - 1]}">${esc(m[g])}</span>`;
      last = m.index + m[0].length;
    }
    return out + esc(src.slice(last));
  }

  function highlight(pre, lang) {
    const code = pre.textContent.replace(/^\n/, '').replace(/\s+$/, '');
    const l = normLang(lang);
    if (l === 'python') pre.innerHTML = paint(code, RE_PY, PY_CLASSES);
    else if (l === 'ts') pre.innerHTML = paint(code, RE_TS, TS_CLASSES);
    else if (l === 'java') pre.innerHTML = paint(code, RE_JAVA, JAVA_CLASSES);
    else if (l === 'go') pre.innerHTML = paint(code, RE_GO, GO_CLASSES);
    else if (l === 'json') pre.innerHTML = paint(code, RE_JSON, JSON_CLASSES);
    else if (l === 'bash' || l === 'sh' || l === 'shell') pre.innerHTML = paint(code, RE_SH, SH_CLASSES);
    else if (l === 'http') pre.innerHTML = paint(code, RE_HTTP, HTTP_CLASSES);
    else pre.textContent = code;
  }

  /* ---------- 普通独立代码块 ---------- */
  document.querySelectorAll('.code').forEach((box) => {
    const pre = box.querySelector('pre');
    if (!pre) return;
    const { lang = '', file = '' } = box.dataset;
    highlight(pre, lang);

    // 属于 .code-tabs 的代码块由 tab 栏统一提供文件名与复制按钮
    if (box.closest('.code-tabs')) return;

    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.innerHTML = `<span class="tag">${esc(file || lang || 'code')}</span>`;
    const cp = Object.assign(document.createElement('button'), {
      className: 'copy',
      type: 'button',
      textContent: '复制'
    });
    cp.onclick = () => {
      navigator.clipboard?.writeText(pre.textContent);
      cp.textContent = '已复制';
      setTimeout(() => { cp.textContent = '复制'; }, 1400);
    };
    bar.appendChild(cp);
    box.insertBefore(bar, pre);
  });

  /* ---------- 多语言切换代码卡片 (.code-tabs) ---------- */
  const tabGroups = [];

  document.querySelectorAll('.code-tabs').forEach((group) => {
    const panes = [...group.querySelectorAll(':scope > .code')];
    if (!panes.length) return;

    const bar = document.createElement('div');
    bar.className = 'tab-bar';
    const tabsWrap = document.createElement('div');
    tabsWrap.className = 'tabs';

    const right = document.createElement('div');
    right.className = 'tab-right';
    const fileTag = document.createElement('span');
    fileTag.className = 'tag';
    const cp = Object.assign(document.createElement('button'), {
      className: 'copy',
      type: 'button',
      textContent: '复制'
    });
    right.append(fileTag, cp);
    bar.append(tabsWrap, right);
    group.insertBefore(bar, panes[0]);

    const items = panes.map((pane) => {
      const langKey = normLang(pane.dataset.lang);
      const label = pane.dataset.label || (LANGS.find((x) => x.key === langKey)?.label) || langKey;
      const tabBtn = Object.assign(document.createElement('button'), {
        className: 'tab-btn',
        type: 'button',
        textContent: label
      });
      tabBtn.onclick = () => setGlobalLang(langKey);
      tabsWrap.appendChild(tabBtn);
      return { langKey, pane, tabBtn, file: pane.dataset.file || '' };
    });

    const activate = (langKey) => {
      const target = items.find((it) => it.langKey === langKey) || items[0];
      items.forEach((it) => {
        const on = it === target;
        it.pane.classList.toggle('active', on);
        it.tabBtn.classList.toggle('active', on);
      });
      fileTag.textContent = target.file;
      cp.onclick = () => {
        const pre = target.pane.querySelector('pre');
        if (pre) navigator.clipboard?.writeText(pre.textContent);
        cp.textContent = '已复制';
        setTimeout(() => { cp.textContent = '复制'; }, 1400);
      };
    };

    tabGroups.push({ activate });
  });

  function setGlobalLang(langKey) {
    activeLang = normLang(langKey);
    try { localStorage.setItem(LANG_KEY, activeLang); } catch {}
    tabGroups.forEach((g) => g.activate(activeLang));
    document.querySelectorAll('[data-switch-lang]').forEach((b) => {
      b.classList.toggle('active', b.dataset.switchLang === activeLang);
    });
  }

  document.querySelectorAll('[data-switch-lang]').forEach((b) => {
    b.onclick = () => setGlobalLang(b.dataset.switchLang);
  });
  setGlobalLang(activeLang);

  /* ---------- 上一个项目 / 下一个项目 ---------- */
  const pager = document.getElementById('pager');
  if (pager && cur) {
    const prev = PROJECTS.find((p) => p.n === cur - 1);
    const next = PROJECTS.find((p) => p.n === cur + 1);
    const prevLink = prev
      ? `<a class="prev" href="${href(prev.n)}"><span>&larr; 上一个项目</span>${prev.id} · ${prev.t}</a>`
      : '<a class="prev" href="index.html"><span>&larr; 返回</span>总路线首页</a>';
    const nextLink = next
      ? `<a class="next" href="${href(next.n)}"><span>下一个项目 &rarr;</span>${next.id} · ${next.t}</a>`
      : '<a class="next" href="index.html"><span>完成全部项目 &rarr;</span>回到总路线</a>';
    pager.className = 'pager';
    pager.innerHTML = prevLink + nextLink;
  }

  /* ---------- 首页项目卡片网格 ---------- */
  const grid = document.getElementById('toc-grid');
  if (grid) {
    grid.className = 'toc-grid';
    grid.innerHTML = PROJECTS.map(({ n, id, t, d, meta }) =>
      `<a class="toc-card" href="${href(n)}">` +
      `<div class="top"><span class="n">${id}</span><span class="stars">${meta.split(' · ')[1] || ''}</span></div>` +
      `<div class="t">${t}</div>` +
      `<div class="d">${d}</div>` +
      `<div class="meta">${meta.split(' · ')[0]} · ${meta.split(' · ')[2] || ''}</div></a>`
    ).join('');
  }
})();

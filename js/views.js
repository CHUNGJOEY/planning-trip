(function () {
  'use strict';
  const TP = window.TP;
  const Core = TP.Core;
  const DATA = TP.DATA;
  const S = TP.Services;
  const Cloud = TP.Cloud;

  const Views = {};
  let itineraryMode = 'timeline';
  let budgetFilter = { category: '', dateFrom: '', dateTo: '', member: '' };
  let aiChatHistory = [];
  let weatherCacheUI = null;

  const TABS = [
    { key: 'overview', label: '總覽', icon: '🏠' },
    { key: 'stays', label: '住宿', icon: '🏨' },
    { key: 'flights', label: '航班', icon: '✈️' },
    { key: 'itinerary', label: '行程', icon: '🗓️' },
    { key: 'budget', label: '預算', icon: '💰' },
    { key: 'packing', label: '行李', icon: '🧳' },
    { key: 'weather', label: '天氣', icon: '🌤️' },
    { key: 'logs', label: '日誌', icon: '📓' },
    { key: 'ai', label: 'AI 助手', icon: '🤖' },
    { key: 'settings', label: '設定', icon: '⚙️' }
  ];

  Views.field = function (f, val) {
    const id = 'f_' + f.key + '_' + Math.random().toString(36).slice(2, 6);
    const v = val == null ? '' : val;
    const label = `<label for="${id}">${Core.esc(f.label)}${f.req ? ' <span class="req">*</span>' : ''}</label>`;
    let input = '';
    if (f.type === 'textarea') {
      input = `<textarea id="${id}" name="${f.key}" placeholder="${Core.esc(f.placeholder || '')}">${Core.esc(v)}</textarea>`;
    } else if (f.type === 'select') {
      input = `<select id="${id}" name="${f.key}">` +
        (f.options || []).map(o =>
          `<option value="${Core.esc(o.value)}" ${String(o.value) === String(v) ? 'selected' : ''}>${Core.esc(o.label)}</option>`
        ).join('') + `</select>`;
    } else if (f.type === 'checkbox') {
      return `<div class="field ${f.full ? 'field-full' : ''}">
        <label class="check"><input type="checkbox" name="${f.key}" ${v ? 'checked' : ''}> ${Core.esc(f.label)}</label>
      </div>`;
    } else {
      input = `<input id="${id}" name="${f.key}" type="${f.type || 'text'}"
        value="${Core.esc(v)}" placeholder="${Core.esc(f.placeholder || '')}"
        ${f.min != null ? `min="${f.min}"` : ''} ${f.step ? `step="${f.step}"` : ''}>`;
    }
    return `<div class="field ${f.full ? 'field-full' : ''}">${label}${input}
      ${f.hint ? `<div class="hint">${Core.esc(f.hint)}</div>` : ''}</div>`;
  };

  Views.formModal = function ({ title, fields, values = {}, size = '', onSubmit, okText = '儲存', extraHtml = '', onMount }) {
    const body = `<form id="modal-form" class="form-grid">` +
      fields.map(f => Views.field(f, values[f.key])).join('') +
      extraHtml + `</form>`;
    return Core.showModal({
      title, body, size,
      footer: `<button class="btn" data-close-modal>取消</button>
               <button class="btn btn-primary" data-submit>${Core.esc(okText)}</button>`,
      onMount(el, close) {
        if (onMount) onMount(el, close);
        el.querySelector('[data-submit]').onclick = async () => {
          const form = el.querySelector('#modal-form');
          const data = {};
          fields.forEach(f => {
            const inp = form.elements[f.key];
            if (!inp) return;
            if (f.type === 'checkbox') data[f.key] = inp.checked;
            else if (f.type === 'number') data[f.key] = inp.value === '' ? '' : Number(inp.value);
            else data[f.key] = inp.value;
          });
          for (const f of fields) {
            if (f.req && (data[f.key] === '' || data[f.key] == null)) {
              Core.toast(`請填寫「${f.label}」`, 'warn');
              return;
            }
          }
          close();
          await onSubmit(data);
        };
      }
    });
  };

  /* ============================================================
     Dashboard
     ============================================================ */
  Views.dashboard = function () {
    const f = Core.state.ui.dashboardFilter;
    const all = f.archived ? Core.archivedProjects() : Core.activeProjects();
    const q = (f.query || '').toLowerCase();
    const filtered = all.filter(p => {
      if (q) {
        const hay = [p.name, p.destination, ...(p.tags || [])].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (f.tag && !(p.tags || []).includes(f.tag)) return false;
      return true;
    });

    const allTags = Array.from(new Set(Core.state.projects.flatMap(p => p.tags || []))).sort();
    const sync = Core.syncLabel();

    return `
    <div class="page">
      <div class="hero">
        <div>
          <h1>✈️ 我的旅遊規劃</h1>
          <p class="sub muted">建立、規劃，與朋友即時協作</p>
        </div>
        <div class="row wrap">
          <span class="${sync.cls}">${sync.text}</span>
          <button class="btn btn-sm" data-action="cloud-settings">☁️ 連線設定</button>
          <button class="btn btn-sm" data-action="theme-settings">🎨 主題</button>
          <button class="btn btn-primary" data-action="new-project">＋ 建立新 Project</button>
        </div>
      </div>

      <div class="toolbar">
        <div class="search">
          <span>🔍</span>
          <input type="text" placeholder="搜尋名稱、目的地、標籤…" data-action="dash-search" value="${Core.esc(f.query || '')}">
        </div>
        <select data-action="dash-tag">
          <option value="">全部標籤</option>
          ${allTags.map(t => `<option value="${Core.esc(t)}" ${f.tag === t ? 'selected' : ''}>${Core.esc(t)}</option>`).join('')}
        </select>
        <button class="chip clickable ${f.archived ? 'active' : ''}" data-action="dash-archived">
          ${f.archived ? '🗂️ 已封存' : '📁 進行中'}
        </button>
        ${Cloud.enabled ? `<button class="btn btn-sm" data-action="pull-cloud">↻ 同步雲端列表</button>` : ''}
      </div>

      ${filtered.length
        ? `<div class="grid grid-auto">${filtered.map(Views.projectCard).join('')}</div>`
        : `<div class="empty">
            <div class="big">🧳</div>
            <h3>還沒有旅遊 Project</h3>
            <p class="muted">點右上角「建立新 Project」開始規劃你的旅程。</p>
          </div>`}
    </div>`;
  };

  Views.projectCard = function (p) {
    const today = Core.todayISO();
    let cd = '未定', cdCls = 'countdown';
    if (p.startDate) {
      if (today < p.startDate) {
        const d = Core.daysBetween(today, p.startDate);
        cd = `還有 ${d} 天`;
        if (d <= 7) cdCls += ' soon';
      } else if (today > (p.endDate || p.startDate)) {
        cd = '已結束'; cdCls += ' done';
      } else {
        cd = '旅程進行中'; cdCls += ' live';
      }
    }

    const budget = S.Budget.summary(p);
    const cur = p.currency || 'TWD';
    const pct = budget.totalBudget > 0 ? Math.min(100, Math.round(budget.usedTotal / budget.totalBudget * 100)) : 0;
    const pcls = pct >= 100 ? 'danger' : pct >= 80 ? 'warn' : '';
    const cover = p.cover ? `style="background-image:url('${Core.esc(p.cover)}')"` : '';

    return `
    <div class="project-card">
      <div class="cover" ${cover}>
        <span class="${cdCls}">${cd}</span>
      </div>
      <div class="body">
        <h3>${Core.esc(p.name || '未命名')}</h3>
        <div class="meta">
          <span>📍 ${Core.esc(p.destination || '未定')}</span>
          ${p.startDate ? `<span>📅 ${Core.esc(p.startDate)} → ${Core.esc(p.endDate || '')}</span>` : ''}
          <span>👥 ${p.travelers || 1} 人</span>
        </div>
        ${(p.tags || []).length ? `<div class="tag-list">${p.tags.map(t => `<span class="chip plain">${Core.esc(t)}</span>`).join('')}</div>` : ''}
        <div class="mt8">
          <div class="row between tiny"><span>預算使用</span><span class="mono">${Core.fmtMoney(budget.usedTotal, cur)} / ${Core.fmtMoney(budget.totalBudget, cur)}</span></div>
          <div class="progress ${pcls} mt8"><span style="width:${pct}%"></span></div>
        </div>
      </div>
      <div class="foot">
        <button class="btn btn-sm" data-action="open-project" data-id="${p.id}">開啟</button>
        <button class="btn btn-sm" data-action="edit-project" data-id="${p.id}">編輯</button>
        <button class="btn btn-sm" data-action="archive-project" data-id="${p.id}">${p.archived ? '取消封存' : '封存'}</button>
        <button class="btn btn-sm btn-danger" data-action="delete-project" data-id="${p.id}">刪除</button>
      </div>
    </div>`;
  };

  /* ============================================================
     Project Shell
     ============================================================ */
  Views.projectShell = function (p, tab) {
    const sync = Core.syncLabel();
    const today = Core.todayISO();
    let cd = '';
    if (p.startDate) {
      if (today < p.startDate) cd = `還有 ${Core.daysBetween(today, p.startDate)} 天`;
      else if (today > (p.endDate || p.startDate)) cd = '已結束';
      else cd = '旅程進行中';
    }
    const isOwner = !p.ownerId || p.ownerId === Cloud.uid || !Cloud.enabled;
    return `
    <div class="project-header">
      <div class="inner">
        <div class="ph-top">
          <button class="btn btn-ghost btn-sm" data-action="back-dashboard">← 首頁</button>
          <div class="ph-title">
            <h1>${Core.esc(p.name || '未命名')}</h1>
            <div class="meta">
              <span>📍 ${Core.esc(p.destination || '')}</span>
              ${p.startDate ? `<span>📅 ${Core.esc(p.startDate)} → ${Core.esc(p.endDate || '')}</span>` : ''}
              <span>👥 ${p.travelers || 1} 人</span>
              ${cd ? `<span>⏳ ${cd}</span>` : ''}
              <span class="badge">${isOwner ? 'Owner' : 'Editor'}</span>
            </div>
          </div>
          <div class="ph-badges">
            <span class="${sync.cls}">${sync.text}</span>
            <button class="btn btn-sm" data-action="open-search">🔍 搜尋</button>
            <button class="btn btn-sm" data-action="share-project">🔗 分享</button>
          </div>
        </div>
        <div class="tabs">
          ${TABS.map(t => `
            <button class="tab ${tab === t.key ? 'active' : ''}" data-action="goto-tab" data-tab="${t.key}">
              ${t.icon} ${t.label}
            </button>`).join('')}
        </div>
      </div>
    </div>
    <div class="page" id="tab-content">${Views.renderTab(p, tab)}</div>
    <div class="quick-add" id="quick-add">${Views.quickAdd(p)}</div>`;
  };

  Views.renderTab = function (p, tab) {
    switch (tab) {
      case 'stays': return Views.tabStays(p);
      case 'flights': return Views.tabFlights(p);
      case 'itinerary': return Views.tabItinerary(p);
      case 'budget': return Views.tabBudget(p);
      case 'packing': return Views.tabPacking(p);
      case 'weather': return Views.tabWeather(p);
      case 'logs': return Views.tabLogs(p);
      case 'ai': return Views.tabAI(p);
      case 'settings': return Views.tabSettings(p);
      default: return Views.tabOverview(p);
    }
  };

  Views.quickAdd = function () {
    return `
      <div class="menu hide" id="quick-menu">
        <button class="btn btn-sm" data-action="add-stay">🏨 新增住宿</button>
        <button class="btn btn-sm" data-action="add-flight">✈️ 新增航班</button>
        <button class="btn btn-sm" data-action="add-itinerary">🗓️ 新增行程</button>
        <button class="btn btn-sm" data-action="add-budget">💰 新增消費</button>
      </div>
      <button class="fab" data-action="toggle-quick" aria-label="快速新增">＋</button>`;
  };

  /* ============================================================
     總覽
     ============================================================ */
  Views.tabOverview = function (p) {
    const today = Core.todayISO();
    const nextIt = (p.itinerary || [])
      .filter(i => i.date >= today)
      .sort((a, b) => (a.date + (a.startTime || '')).localeCompare(b.date + (b.startTime || '')))[0];
    const stay = (p.stays || [])[0];
    const budget = S.Budget.summary(p);
    const pack = S.Packing.progress(p);
    const cur = p.currency || 'TWD';
    const pct = budget.totalBudget > 0 ? Math.min(100, Math.round(budget.usedTotal / budget.totalBudget * 100)) : 0;

    return `
      <div class="grid grid-2 mb16">
        <div class="stat">
          <div class="label">下一個即將發生的行程</div>
          <div class="value">${nextIt ? Core.esc(nextIt.name || '行程') : '尚無安排'}</div>
          <div class="sub">${nextIt ? `${Core.formatDate(nextIt.date)} ${nextIt.startTime || ''}` : '點右下角 ＋ 新增'}</div>
        </div>
        <div class="stat">
          <div class="label">預算使用進度</div>
          <div class="value">${pct}%</div>
          <div class="sub">${Core.fmtMoney(budget.usedTotal, cur)} / ${Core.fmtMoney(budget.totalBudget, cur)}</div>
          <div class="progress ${pct >= 100 ? 'danger' : pct >= 80 ? 'warn' : ''} mt8"><span style="width:${pct}%"></span></div>
        </div>
        <div class="stat">
          <div class="label">行李完成度</div>
          <div class="value">${pack.percent}%</div>
          <div class="sub">${pack.done} / ${pack.total} 項</div>
          <div class="progress mt8"><span style="width:${pack.percent}%"></span></div>
        </div>
        <div class="stat">
          <div class="label">住宿與航班摘要</div>
          <div class="value">${(p.stays || []).length} 住宿 · ${(p.flights || []).length} 航班</div>
          <div class="sub">${stay ? Core.esc(stay.name || '住宿') : '尚未新增住宿'}</div>
        </div>
      </div>

      <div class="grid grid-2">
        <div class="card">
          <div class="card-title"><h3>🏨 住宿摘要</h3>
            <button class="btn btn-sm" data-action="goto-tab" data-tab="stays">管理</button></div>
          ${(p.stays || []).slice(0, 3).map(s => `
            <div class="item">
              <div class="item-icon">🏨</div>
              <div class="item-main">
                <div class="item-title">${Core.esc(s.name || '住宿')}</div>
                <div class="item-sub">${Core.esc(s.checkIn || '')} → ${Core.esc(s.checkOut || '')} · ${Core.fmtMoney(s.price, s.currency || cur)}</div>
              </div>
            </div>`).join('') || `<p class="muted">尚未新增住宿。</p>`}
        </div>
        <div class="card">
          <div class="card-title"><h3>✈️ 航班摘要</h3>
            <button class="btn btn-sm" data-action="goto-tab" data-tab="flights">管理</button></div>
          ${(p.flights || []).slice(0, 3).map(f => `
            <div class="item">
              <div class="item-icon">✈️</div>
              <div class="item-main">
                <div class="item-title">${Core.esc(f.airline || '')} ${Core.esc(f.flightNo || '')}</div>
                <div class="item-sub">${Core.esc(f.fromAirport || '')} → ${Core.esc(f.toAirport || '')} · ${Core.esc(f.departDate || '')}</div>
              </div>
            </div>`).join('') || `<p class="muted">尚未新增航班。</p>`}
        </div>
      </div>

      <div class="card mt16">
        <div class="card-title"><h3>📅 每日天氣</h3>
          <button class="btn btn-sm" data-action="goto-tab" data-tab="weather">詳細</button></div>
        <div id="overview-weather" class="muted">載入中…</div>
      </div>

      <div class="card mt16">
        <div class="card-title"><h3>🕒 近期更新</h3></div>
        <p class="muted">最後更新：${p.updatedAt ? new Date(p.updatedAt).toLocaleString('zh-TW') : '—'}</p>
      </div>`;
  };

  /* ============================================================
     住宿
     ============================================================ */
  Views.tabStays = function (p) {
    const cur = p.currency || 'TWD';
    return `
      <div class="page-head">
        <div><h2>🏨 住宿</h2><p class="sub muted">共 ${(p.stays || []).length} 筆（可拖放排序）</p></div>
        <button class="btn btn-primary" data-action="add-stay">＋ 新增住宿</button>
      </div>
      ${(p.stays || []).length ? (p.stays || []).map(s => `
        <div class="item" draggable="true" data-stay-id="${s.id}">
          <div class="item-icon">🏨</div>
          <div class="item-main">
            <div class="item-title">${Core.esc(s.name || '未命名')}</div>
            <div class="item-sub">
              ${s.address ? `📍 ${Core.esc(s.address)}<br>` : ''}
              ${Core.esc(s.checkIn || '')} ${Core.esc(s.checkInTime || '')} → ${Core.esc(s.checkOut || '')} ${Core.esc(s.checkOutTime || '')}
              ${s.platform ? ` · ${Core.esc(s.platform)}` : ''}
              ${s.orderNo ? ` · 單號 ${Core.esc(s.orderNo)}` : ''}
            </div>
            ${s.attachment ? `<img src="${s.attachment}" style="max-height:80px; border-radius:8px; margin-top:6px">` : ''}
          </div>
          <div class="item-side mono">${Core.fmtMoney(s.price, s.currency || cur)}</div>
          <div class="item-actions">
            <button class="icon-btn" data-action="edit-stay" data-id="${s.id}" title="編輯">✏️</button>
            <button class="icon-btn" data-action="del-stay" data-id="${s.id}" title="刪除">🗑️</button>
          </div>
        </div>`).join('') : `<div class="empty"><div class="big">🏨</div><h3>還沒有住宿資料</h3><p class="muted">新增第一筆住宿，價格會自動計入預算。</p></div>`}`;
  };

  /* ============================================================
     航班
     ============================================================ */
  Views.tabFlights = function (p) {
    const cur = p.currency || 'TWD';
    const segLabel = { outbound: '去程', return: '回程', transfer: '轉機' };
    return `
      <div class="page-head">
        <div><h2>✈️ 航班</h2><p class="sub muted">共 ${(p.flights || []).length} 筆</p></div>
        <button class="btn btn-primary" data-action="add-flight">＋ 新增航班</button>
      </div>
      ${(p.flights || []).length ? (p.flights || []).map(f => `
        <div class="item">
          <div class="item-icon">✈️</div>
          <div class="item-main">
            <div class="item-title">${Core.esc(f.airline || '')} ${Core.esc(f.flightNo || '')}
              <span class="badge">${segLabel[f.segment] || '航班'}</span></div>
            <div class="item-sub">
              ${Core.esc(f.fromAirport || '')} ${f.fromTerminal ? `(T${Core.esc(f.fromTerminal)})` : ''}
              → ${Core.esc(f.toAirport || '')} ${f.toTerminal ? `(T${Core.esc(f.toTerminal)})` : ''}
              <br>${Core.esc(f.departDate || '')} ${Core.esc(f.departTime || '')} → ${Core.esc(f.arriveDate || '')} ${Core.esc(f.arriveTime || '')}
              ${f.seat ? ` · 座位 ${Core.esc(f.seat)}` : ''}
              ${f.baggage ? ` · 行李 ${Core.esc(f.baggage)}` : ''}
            </div>
          </div>
          <div class="item-side mono">${Core.fmtMoney(f.price, f.currency || cur)}</div>
          <div class="item-actions">
            <button class="icon-btn" data-action="edit-flight" data-id="${f.id}">✏️</button>
            <button class="icon-btn" data-action="del-flight" data-id="${f.id}">🗑️</button>
          </div>
        </div>`).join('') : `<div class="empty"><div class="big">✈️</div><h3>還沒有航班資料</h3><p class="muted">分別記錄去程、回程及轉機。</p></div>`}`;
  };

  /* ============================================================
     行程
     ============================================================ */
  Views.tabItinerary = function (p) {
    const dates = Core.eachDate(p.startDate, p.endDate);
    const cur = p.currency || 'TWD';
    const modeBtns = `
      <div class="row">
        <button class="chip clickable ${itineraryMode === 'timeline' ? 'active' : ''}" data-action="it-mode" data-mode="timeline">時間軸</button>
        <button class="chip clickable ${itineraryMode === 'calendar' ? 'active' : ''}" data-action="it-mode" data-mode="calendar">日曆</button>
        <button class="chip clickable ${itineraryMode === 'list' ? 'active' : ''}" data-action="it-mode" data-mode="list">清單</button>
      </div>`;

    let body = '';
    if (itineraryMode === 'calendar') {
      body = Views.itineraryCalendar(p, dates);
    } else if (itineraryMode === 'list') {
      body = (p.itinerary || []).length
        ? (p.itinerary || []).slice().sort((a, b) =>
            (a.date + (a.startTime || '')).localeCompare(b.date + (b.startTime || ''))
          ).map(it => Views.itineraryListItem(p, it, cur)).join('')
        : `<div class="empty"><div class="big">🗓️</div><h3>還沒有行程</h3><p class="muted">新增行程或使用 AI 一鍵生成。</p></div>`;
    } else {
      body = dates.length
        ? dates.map((d, i) => Views.itineraryDay(p, d, i + 1, cur)).join('')
        : `<div class="empty"><div class="big">🗓️</div><h3>請先設定旅行日期</h3></div>`;
    }

    return `
      <div class="page-head">
        <div><h2>🗓️ 行程</h2><p class="sub muted">共 ${(p.itinerary || []).length} 個項目</p></div>
        <div class="row wrap">
          ${modeBtns}
          <button class="btn" data-action="ai-generate-itinerary">🤖 AI 生成</button>
          <button class="btn btn-primary" data-action="add-itinerary">＋ 新增行程</button>
        </div>
      </div>
      ${body}`;
  };

  Views.itineraryDay = function (p, date, dayNum, cur) {
    const items = (p.itinerary || []).filter(it => it.date === date)
      .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
    return `
      <div class="day-block" data-date="${date}">
        <div class="day-head">
          <h3><span class="num">${dayNum}</span>${Core.formatDate(date)}</h3>
          <span class="muted tiny">${items.length} 項</span>
        </div>
        ${items.length ? items.map(it => Views.itineraryTimelineItem(p, it, cur)).join('') : `<p class="muted tiny">這天還沒有安排。</p>`}
      </div>`;
  };

  Views.itineraryTimelineItem = function (p, it, cur) {
    const t = DATA.ITEM_TYPES.find(x => x.key === it.type) || DATA.ITEM_TYPES[0];
    return `
      <div class="tl-item" data-it-id="${it.id}" draggable="true">
        <div class="tl-time">${Core.esc(it.startTime || '--:--')}</div>
        <div class="tl-card type-${t.key}">
          <div class="t-head">
            <span class="t-title">${t.icon} ${Core.esc(it.name || '行程')}</span>
            ${it.needsVerify ? `<span class="badge need">需要核實</span>` : ''}
            <span class="grow"></span>
            <button class="icon-btn" data-action="edit-it" data-id="${it.id}">✏️</button>
            <button class="icon-btn" data-action="del-it" data-id="${it.id}">🗑️</button>
          </div>
          <div class="t-meta">
            ${it.endTime ? `${Core.esc(it.startTime || '')}–${Core.esc(it.endTime)} · ` : ''}
            ${it.address ? `📍 ${Core.esc(it.address)} · ` : ''}
            ${it.transportMode ? `🚌 ${Core.esc(it.transportMode)} · ` : ''}
            ${it.budget ? `💰 ${Core.fmtMoney(it.budget, it.currency || cur)}` : ''}
          </div>
          ${it.description ? `<div class="t-meta">${Core.esc(it.description)}</div>` : ''}
          ${it.attachment ? `<img src="${it.attachment}" style="max-height:70px; border-radius:8px; margin-top:6px">` : ''}
        </div>
      </div>`;
  };

  Views.itineraryListItem = function (p, it, cur) {
    const t = DATA.ITEM_TYPES.find(x => x.key === it.type) || DATA.ITEM_TYPES[0];
    return `
      <div class="item" data-it-id="${it.id}" draggable="true">
        <div class="item-icon">${t.icon}</div>
        <div class="item-main">
          <div class="item-title">${Core.esc(it.name || '行程')} ${it.needsVerify ? '<span class="badge need">需要核實</span>' : ''}</div>
          <div class="item-sub">${Core.formatDate(it.date)} ${Core.esc(it.startTime || '')}–${Core.esc(it.endTime || '')} · ${Core.esc(it.address || '')}</div>
        </div>
        <div class="item-side mono">${it.budget ? Core.fmtMoney(it.budget, it.currency || cur) : ''}</div>
        <div class="item-actions">
          <button class="icon-btn" data-action="edit-it" data-id="${it.id}">✏️</button>
          <button class="icon-btn" data-action="del-it" data-id="${it.id}">🗑️</button>
        </div>
      </div>`;
  };

  Views.itineraryCalendar = function (p, dates) {
    if (!dates.length) return `<div class="empty"><h3>請先設定旅行日期</h3></div>`;
    const first = new Date(dates[0] + 'T00:00:00');
    const last = new Date(dates[dates.length - 1] + 'T00:00:00');
    const cells = [];
    for (let i = 0; i < first.getDay(); i++) cells.push('<div class="cell empty"></div>');
    const cur = new Date(first);
    while (cur <= last) {
      const iso = Core.toISODate(cur);
      const items = (p.itinerary || []).filter(i => i.date === iso);
      cells.push(`<div class="cell in-range" data-action="cal-add" data-date="${iso}">
        <div class="d">${cur.getDate()}</div>
        ${items.slice(0, 3).map(i => `<span class="ev">${Core.esc(i.name || '')}</span>`).join('')}
        ${items.length > 3 ? `<span class="tiny">+${items.length - 3}</span>` : ''}
      </div>`);
      cur.setDate(cur.getDate() + 1);
    }
    return `
      <div class="cal">
        ${['日', '一', '二', '三', '四', '五', '六'].map(d => `<div class="dow">${d}</div>`).join('')}
        ${cells.join('')}
      </div>`;
  };

  /* ============================================================
     預算
     ============================================================ */
  Views.tabBudget = function (p) {
    const sum = S.Budget.summary(p, budgetFilter);
    const cur = sum.baseCurrency;
    const total = sum.byCategory.reduce((s, c) => s + c.total, 0) || 1;
    let acc = 0;
    const gradient = sum.byCategory.map(c => {
      const from = Math.round(acc / total * 100);
      acc += c.total;
      const to = Math.round(acc / total * 100);
      return `${c.color} ${from}% ${to}%`;
    }).join(', ');
    const maxCat = Math.max(...sum.byCategory.map(c => c.total), 1);
    const members = S.Members.list(p);
    const pct = sum.totalBudget > 0 ? Math.min(100, Math.round(sum.usedTotal / sum.totalBudget * 100)) : 0;

    return `
      <div class="page-head">
        <div><h2>💰 預算</h2><p class="sub muted">基準幣別：${Core.esc(cur)}</p></div>
        <div class="row wrap">
          <button class="btn" data-action="budget-rates">💱 匯率設定</button>
          <button class="btn btn-primary" data-action="add-budget">＋ 新增消費</button>
        </div>
      </div>

      <div class="grid grid-4 mb16">
        <div class="stat"><div class="label">總預算</div><div class="value">${Core.fmtMoney(sum.totalBudget, cur)}</div></div>
        <div class="stat"><div class="label">預計費用</div><div class="value">${Core.fmtMoney(sum.estTotal, cur)}</div></div>
        <div class="stat"><div class="label">實際費用</div><div class="value">${Core.fmtMoney(sum.actTotal, cur)}</div></div>
        <div class="stat"><div class="label">剩餘預算</div><div class="value" style="color:${sum.remaining < 0 ? 'var(--danger)' : 'var(--ok)'}">${Core.fmtMoney(sum.remaining, cur)}</div></div>
      </div>

      <div class="card mb16">
        <div class="card-title"><h3>總體進度</h3><span class="mono">${pct}%</span></div>
        <div class="progress ${pct >= 100 ? 'danger' : pct >= 80 ? 'warn' : ''}"><span style="width:${pct}%"></span></div>
      </div>

      <div class="card mb16">
        <div class="toolbar" style="margin-bottom:0">
          <select data-action="budget-filter-cat">
            <option value="">全部分類</option>
            ${DATA.CATEGORIES.map(c => `<option value="${c.key}" ${budgetFilter.category === c.key ? 'selected' : ''}>${c.label}</option>`).join('')}
          </select>
          <select data-action="budget-filter-member">
            <option value="">全部成員</option>
            ${members.map(m => `<option value="${Core.esc(m)}" ${budgetFilter.member === m ? 'selected' : ''}>${Core.esc(m)}</option>`).join('')}
          </select>
          <input type="date" value="${Core.esc(budgetFilter.dateFrom)}" data-action="budget-filter-from">
          <input type="date" value="${Core.esc(budgetFilter.dateTo)}" data-action="budget-filter-to">
          <button class="btn btn-sm" data-action="budget-filter-clear">清除篩選</button>
        </div>
      </div>

      <div class="grid grid-2 mb16">
        <div class="card">
          <div class="card-title"><h3>分類佔比</h3></div>
          <div class="donut-wrap">
            <div class="donut" style="background: conic-gradient(${gradient || 'var(--surface-2) 0 100%'})">
              <div class="donut-label"><div><b>${Core.fmtMoney(sum.usedTotal, cur)}</b>已使用</div></div>
            </div>
            <div class="legend">
              ${sum.byCategory.map(c => `
                <div class="legend-item">
                  <span class="dot" style="background:${c.color}"></span>
                  <span>${c.label}</span>
                  <span class="val">${Core.fmtMoney(c.total, cur)}</span>
                </div>`).join('') || `<p class="muted">尚無分類資料</p>`}
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-title"><h3>各分類長條圖</h3></div>
          ${sum.byCategory.map(c => `
            <div class="bar-row">
              <div class="bar-name">${c.label}</div>
              <div class="bar-track"><div class="bar-fill" style="width:${Math.round(c.total / maxCat * 100)}%; background:${c.color}"></div></div>
              <div class="bar-val">${Core.fmtMoney(c.total, cur)}</div>
            </div>`).join('') || `<p class="muted">尚無資料</p>`}
        </div>
      </div>

      <div class="card mb16">
        <div class="card-title"><h3>個人付款及平均分攤結果</h3></div>
        <div class="tbl-wrap">
          <table class="tbl">
            <thead><tr><th>成員</th><th class="num">已付</th><th class="num">應分攤</th><th class="num">差額</th></tr></thead>
            <tbody>
              ${S.Budget.settlement(p).map(r => `
                <tr>
                  <td>${Core.esc(r.name)}</td>
                  <td class="num">${Core.fmtMoney(r.paid, cur)}</td>
                  <td class="num">${Core.fmtMoney(r.share, cur)}</td>
                  <td class="num" style="color:${r.balance >= 0 ? 'var(--ok)' : 'var(--danger)'}">${Core.fmtMoney(r.balance, cur)}</td>
                </tr>`).join('') || `<tr><td colspan="4" class="muted">尚未有消費紀錄。</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-title"><h3>費用明細（自動彙整，避免重複計算）</h3></div>
        ${sum.items.length ? sum.items.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(i => `
          <div class="item">
            <div class="item-icon">${(DATA.CATEGORIES.find(c => c.key === i.category) || {}).label || '💰'}</div>
            <div class="item-main">
              <div class="item-title">${Core.esc(i.title)} <span class="badge">${Core.esc((DATA.CATEGORIES.find(c => c.key === i.category) || {}).label || '')}</span></div>
              <div class="item-sub">${Core.esc(i.date || '')}${i.note ? ' · ' + Core.esc(i.note) : ''}${i.payer ? ' · 付款人：' + Core.esc(i.payer) : ''}</div>
            </div>
            <div class="item-side mono">
              ${i.actualBase != null ? `實際 ${Core.fmtMoney(i.actualBase, cur)}` : `預計 ${Core.fmtMoney(i.budgetBase, cur)}`}
            </div>
          </div>`).join('') : `<p class="muted">尚未有任何費用。</p>`}
      </div>`;
  };

  /* ============================================================
     行李
     ============================================================ */
  Views.tabPacking = function (p) {
    const lists = p.packing || [];
    const prog = S.Packing.progress(p);
    return `
      <div class="page-head">
        <div><h2>🧳 行李清單</h2><p class="sub muted">整體完成度 ${prog.percent}%（${prog.done}/${prog.total}）</p></div>
        <div class="row wrap">
          <button class="btn" data-action="packing-ai">🤖 AI 建議清單</button>
          <button class="btn" data-action="packing-template">📋 從模板新增</button>
          <button class="btn btn-primary" data-action="add-packing-list">＋ 新增清單</button>
        </div>
      </div>
      ${lists.length ? lists.map(l => {
        const lp = S.Packing.listProgress(l);
        return `
        <div class="checklist" data-list-id="${l.id}">
          <div class="checklist-head">
            <h3>${Core.esc(l.name)}</h3>
            <span class="muted tiny">${lp.done}/${lp.total} · ${lp.percent}%</span>
            <div class="progress" style="width:90px"><span style="width:${lp.percent}%"></span></div>
            <button class="icon-btn" data-action="del-packing-list" data-id="${l.id}">🗑️</button>
          </div>
          ${(l.items || []).map(it => `
            <div class="pack-item ${it.done ? 'done' : ''}">
              <input type="checkbox" ${it.done ? 'checked' : ''} data-action="toggle-pack" data-list-id="${l.id}" data-id="${it.id}">
              <span class="pack-name">${Core.esc(it.name)} ${it.qty > 1 ? `×${it.qty}` : ''}
                <span class="badge">${Core.esc(it.category || '其他')}</span>
                ${it.owner ? `<span class="tiny">負責：${Core.esc(it.owner)}</span>` : ''}
                ${it.note ? `<span class="tiny">· ${Core.esc(it.note)}</span>` : ''}
              </span>
              <button class="icon-btn" data-action="del-pack-item" data-list-id="${l.id}" data-id="${it.id}">🗑️</button>
            </div>`).join('')}
          <div class="pack-item">
            <button class="btn btn-sm" data-action="add-pack-item" data-list-id="${l.id}">＋ 新增項目</button>
          </div>
        </div>`;
      }).join('') : `<div class="empty"><div class="big">🧳</div><h3>還沒有行李清單</h3><p class="muted">建立「我的行李」「共用物品」等清單。</p></div>`}`;
  };

  /* ============================================================
     天氣與穿搭
     ============================================================ */
  Views.tabWeather = function (p) {
    return `
      <div class="page-head">
        <div><h2>🌤️ 天氣與穿搭</h2><p class="sub muted">${Core.esc(p.destination || '')}</p></div>
        <button class="btn" data-action="weather-refresh">↻ 重新整理</button>
      </div>
      <div id="weather-content"><p class="muted">載入天氣中…</p></div>`;
  };

  Views.renderWeatherContent = function (p, data) {
    const el = document.getElementById('weather-content');
    if (!el) return;
    if (!data || !data.days || !data.days.length) {
      el.innerHTML = `<div class="banner warn">${Core.esc((data && data.note) || '無法取得天氣資料')}</div>`;
      return;
    }
    const isClimate = data.mode === 'climate';
    el.innerHTML = `
      ${isClimate
        ? `<div class="banner warn mb16">⚠️ ${Core.esc(data.note)}</div>`
        : `<div class="banner mb16">☁️ ${Core.esc(data.note)}</div>`}
      <div class="grid grid-auto mb16">
        ${data.days.map(d => `
          <div class="wx-card">
            <div class="date">${Core.formatDate(d.date)}</div>
            <div class="icon">${d.icon}</div>
            <div class="temp">${d.max}° <small>/ ${d.min}°</small></div>
            <div class="tiny">${Core.esc(d.label)}</div>
            <div class="pop">💧 ${d.pop || 0}%</div>
            <div class="tiny">體感 ${d.apparentMax ?? d.max}° / ${d.apparentMin ?? d.min}°</div>
            ${d.uv != null ? `<div class="tiny">☀️ UV ${d.uv}</div>` : ''}
          </div>`).join('')}
      </div>
      <div class="card">
        <div class="card-title"><h3>👕 AI 穿搭建議</h3></div>
        <div class="grid grid-2">
          ${data.days.slice(0, 6).map(d => {
            const adv = S.Weather.outfitAdvice(d);
            return `
              <div class="card pad-sm">
                <h4>${Core.formatDate(d.date)}</h4>
                <p class="tiny">上衣：${Core.esc(adv.top)}</p>
                <p class="tiny">下身：${Core.esc(adv.bottom)}</p>
                <p class="tiny">外套：${Core.esc(adv.outer)}</p>
                <p class="tiny">鞋履：${Core.esc(adv.shoes)}</p>
                <p class="tiny">雨具：${Core.esc(adv.rain)}</p>
                <p class="tiny">防曬：${Core.esc(adv.sun)}</p>
                <p class="tiny">其他：${Core.esc(adv.other)}</p>
              </div>`;
          }).join('')}
        </div>
      </div>`;
  };

  /* ============================================================
     日誌
     ============================================================ */
  Views.tabLogs = function (p) {
    const cur = p.currency || 'TWD';
    const logs = (p.logs || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return `
      <div class="page-head">
        <div><h2>📓 旅遊日誌</h2><p class="sub muted">共 ${logs.length} 篇</p></div>
        <button class="btn btn-primary" data-action="add-log">＋ 新增日誌</button>
      </div>
      ${logs.length ? logs.map(lg => `
        <div class="card mb16">
          <div class="row between">
            <h3>${Core.formatDate(lg.date)} ${lg.time ? `· ${Core.esc(lg.time)}` : ''}</h3>
            <div class="row">
              <button class="icon-btn" data-action="edit-log" data-id="${lg.id}">✏️</button>
              <button class="icon-btn" data-action="del-log" data-id="${lg.id}">🗑️</button>
            </div>
          </div>
          ${lg.place ? `<p class="tiny">📍 ${Core.esc(lg.place)}</p>` : ''}
          ${lg.food ? `<p class="tiny">🍽️ ${Core.esc(lg.food)}</p>` : ''}
          ${lg.mood ? `<p class="tiny">${Core.esc(lg.mood)} ${lg.rating ? '· ' + '⭐'.repeat(Number(lg.rating)) : ''}</p>` : ''}
          ${lg.text ? `<p class="mt8">${Core.esc(lg.text)}</p>` : ''}
          ${lg.photo ? `<img src="${lg.photo}" style="max-width:100%; border-radius:10px; margin-top:10px">` : ''}
          ${lg.amount ? `<p class="tiny mt8">💰 ${Core.fmtMoney(lg.amount, lg.currency || cur)} · ${Core.esc((DATA.CATEGORIES.find(c => c.key === lg.category) || {}).label || '')} · 付款人：${Core.esc(lg.payer || '')}</p>` : ''}
          ${(lg.participants || []).length ? `<p class="tiny">參與者：${lg.participants.map(Core.esc).join('、')}</p>` : ''}
          ${(lg.tags || []).length ? `<div class="tag-list mt8">${lg.tags.map(t => `<span class="chip plain">${Core.esc(t)}</span>`).join('')}</div>` : ''}
        </div>`).join('') : `<div class="empty"><div class="big">📓</div><h3>還沒有日誌</h3><p class="muted">記錄每一天的所見所聞。</p></div>`}`;
  };

  /* ============================================================
     AI 助手
     ============================================================ */
  Views.tabAI = function () {
    return `
      <div class="page-head">
        <div><h2>🤖 AI 助手</h2><p class="sub muted">可讀取目前 Project 內容，所有變更需你確認</p></div>
      </div>
      <div class="card">
        <div class="chat">
          <div class="chat-body" id="chat-body">
            ${aiChatHistory.length
              ? aiChatHistory.map(m => `<div class="msg ${m.role}">${Core.esc(m.text)}</div>`).join('')
              : `<div class="msg bot">你好！我可以幫你查詢行程、預算、天氣，或提出新增餐廳、生成行李清單等建議。</div>`}
          </div>
          <div class="suggestions">
            <span class="suggestion" data-action="ai-suggest">明天有甚麼行程？</span>
            <span class="suggestion" data-action="ai-suggest">預算還剩多少？</span>
            <span class="suggestion" data-action="ai-suggest">哪一天的行程太密集？</span>
            <span class="suggestion" data-action="ai-suggest">下雨時可以怎樣調整？</span>
            <span class="suggestion" data-action="ai-suggest">幫我加入一間餐廳</span>
            <span class="suggestion" data-action="ai-suggest">幫我生成行李清單</span>
          </div>
          <div class="chat-foot">
            <input type="text" id="chat-input" placeholder="輸入訊息…">
            <button class="btn btn-primary" data-action="ai-send">送出</button>
          </div>
        </div>
      </div>`;
  };

  /* ============================================================
     Project 設定
     ============================================================ */
  Views.tabSettings = function (p) {
    return `
      <div class="page-head"><div><h2>⚙️ Project 設定</h2></div></div>
      <div class="card">
        <div class="card-title"><h3>基本資料</h3>
          <button class="btn btn-sm" data-action="edit-project" data-id="${p.id}">編輯</button></div>
        <p class="muted">名稱：${Core.esc(p.name)}</p>
        <p class="muted">目的地：${Core.esc(p.destination || '')}</p>
        <p class="muted">出發地：${Core.esc(p.origin || '')}</p>
        <p class="muted">日期：${Core.esc(p.startDate || '')} → ${Core.esc(p.endDate || '')}</p>
        <p class="muted">人數：${p.travelers || 1} · 幣別：${Core.esc(p.currency || '')}</p>
        <p class="muted">時區：${Core.esc(p.timezone || '')}</p>
        <p class="muted">總預算：${Core.fmtMoney(p.totalBudget, p.currency)}</p>
        <p class="muted">標籤：${(p.tags || []).join('、') || '無'}</p>
      </div>
      <div class="card mt16">
        <div class="card-title"><h3>成員與平均分攤</h3>
          <button class="btn btn-sm" data-action="edit-members">編輯</button></div>
        <div class="tag-list">${S.Members.list(p).map(m => `<span class="chip">${Core.esc(m)}</span>`).join('')}</div>
      </div>
      <div class="card mt16">
        <div class="card-title"><h3>匯率設定</h3></div>
        <p class="muted">基準幣別：${Core.esc(p.currency || 'TWD')}</p>
        <div class="tag-list mt8">
          ${Object.entries(p.rates || {}).length
            ? Object.entries(p.rates).map(([k, v]) => `<span class="chip plain">${Core.esc(k)} → ${v}</span>`).join('')
            : `<span class="muted">使用系統預設匯率</span>`}
        </div>
        <button class="btn btn-sm mt8" data-action="budget-rates">調整匯率</button>
      </div>
      <div class="card mt16">
        <div class="card-title"><h3>危險區域</h3></div>
        <button class="btn btn-danger" data-action="delete-project" data-id="${p.id}">刪除 Project</button>
      </div>`;
  };

  /* ============================================================
     表單：Project
     ============================================================ */
  Views.openProjectForm = function (editId) {
    const p = editId ? Core.getProject(editId) : null;
    const fields = [
      { key: 'name', label: 'Project 名稱', type: 'text', req: true, full: true },
      { key: 'destination', label: '目的地', type: 'text', req: true },
      { key: 'origin', label: '出發地', type: 'text' },
      { key: 'startDate', label: '出發日期', type: 'date', req: true },
      { key: 'endDate', label: '結束日期', type: 'date', req: true },
      { key: 'travelers', label: '旅行人數', type: 'number', min: 1 },
      { key: 'currency', label: '主要幣別', type: 'select', options: DATA.CURRENCIES.map(c => ({ value: c.code, label: c.label })) },
      { key: 'timezone', label: '時區', type: 'text', placeholder: 'Asia/Tokyo' },
      { key: 'totalBudget', label: '總預算', type: 'number', min: 0, step: 'any' },
      { key: 'tags', label: '標籤（逗號分隔）', type: 'text', full: true },
      { key: 'cover', label: '封面圖片網址（或下方上傳）', type: 'text', full: true }
    ];
    const values = p
      ? { ...p, tags: (p.tags || []).join(', ') }
      : { currency: 'TWD', travelers: 2, timezone: 'Asia/Taipei', totalBudget: 30000 };

    const extraHtml = `
      <div class="field field-full">
        <label>上傳封面圖片</label>
        <input type="file" id="cover-file" accept="image/*">
        <div class="image-preview" id="cover-preview">${p && p.cover ? `<img src="${p.cover}">` : ''}</div>
      </div>`;

    Views.formModal({
      title: p ? '編輯 Project' : '建立新 Project',
      fields, values, extraHtml, size: 'modal-lg',
      onMount(el) {
        const file = el.querySelector('#cover-file');
        const preview = el.querySelector('#cover-preview');
        let uploaded = '';
        file.onchange = async () => {
          try {
            uploaded = await Core.readImageFile(file.files[0], 900, 0.72);
            preview.innerHTML = `<img src="${uploaded}">`;
          } catch (e) { Core.toast(e.message, 'error'); }
        };
        el._getUploadedCover = () => uploaded;
      },
      onSubmit: async (data) => {
        const modalEl = document.querySelector('.modal-backdrop:last-child');
        const uploaded = modalEl && modalEl._getUploadedCover ? modalEl._getUploadedCover() : '';
        if (uploaded) data.cover = uploaded;
        data.tags = Core.parseTags(data.tags);
        data.travelers = Math.max(1, Number(data.travelers) || 1);
        data.totalBudget = Number(data.totalBudget) || 0;

        if (p) {
          await Core.mutate(p.id, x => { Object.assign(x, data); });
          Core.toast('已更新', 'ok');
        } else {
          const members = Array.from({ length: data.travelers }, (_, i) => `成員${i + 1}`);
          const np = Core.normalizeProject({
            id: Core.uid('prj'),
            ...data,
            members,
            ownerId: Cloud.uid || '',
            archived: false,
            updatedAt: Date.now()
          });
          Core.state.projects.push(np);
          if (!Core.state.myProjectIds.includes(np.id)) Core.state.myProjectIds.push(np.id);
          Core.saveLocal();
          if (Cloud.enabled) {
            try { await Cloud.saveProject(np); }
            catch { Core.toast('雲端建立失敗，已存本機', 'warn'); }
          }
          Core.render();
          Core.toast('已建立', 'ok');
        }
      }
    });
  };

  /* ============================================================
     表單：住宿
     ============================================================ */
  Views.openStayForm = function (projectId, editId) {
    const p = Core.getProject(projectId); if (!p) return;
    const s = editId ? (p.stays || []).find(x => x.id === editId) : null;
    const cur = p.currency || 'TWD';
    const fields = [
      { key: 'name', label: '飯店名稱', type: 'text', req: true, full: true },
      { key: 'address', label: '飯店地址', type: 'text', full: true },
      { key: 'checkIn', label: '入住日期', type: 'date' },
      { key: 'checkInTime', label: '入住時間', type: 'time' },
      { key: 'checkOut', label: '退房日期', type: 'date' },
      { key: 'checkOutTime', label: '退房時間', type: 'time' },
      { key: 'price', label: '價格', type: 'number', min: 0, step: 'any' },
      { key: 'actualPrice', label: '實際價格（選填）', type: 'number', min: 0, step: 'any' },
      { key: 'currency', label: '幣別', type: 'select', options: DATA.CURRENCIES.map(c => ({ value: c.code, label: c.label })) },
      { key: 'phone', label: '電話', type: 'text' },
      { key: 'platform', label: '預訂平台', type: 'text' },
      { key: 'orderNo', label: '訂單編號', type: 'text' },
      { key: 'link', label: '預訂連結', type: 'text', full: true },
      { key: 'notes', label: '備註', type: 'textarea', full: true },
      { key: 'payer', label: '付款人', type: 'select', options: [{ value: '', label: '未指定' }, ...S.Members.list(p).map(m => ({ value: m, label: m }))] },
      { key: 'excludeBudget', label: '不計入預算', type: 'checkbox' }
    ];
    const extraHtml = `
      <div class="field field-full">
        <label>附件或訂單截圖</label>
        <input type="file" id="stay-file" accept="image/*">
        <div class="image-preview" id="stay-preview">${s && s.attachment ? `<img src="${s.attachment}">` : ''}</div>
      </div>`;
    Views.formModal({
      title: s ? '編輯住宿' : '新增住宿',
      fields, values: s || { currency: cur, checkIn: p.startDate, checkOut: p.endDate },
      extraHtml, size: 'modal-lg',
      onMount(el) {
        const file = el.querySelector('#stay-file');
        const preview = el.querySelector('#stay-preview');
        let uploaded = '';
        file.onchange = async () => {
          try {
            uploaded = await Core.readImageFile(file.files[0]);
            preview.innerHTML = `<img src="${uploaded}">`;
          } catch (e) { Core.toast(e.message, 'error'); }
        };
        el._getUploaded = () => uploaded;
      },
      onSubmit: async (data) => {
        const modalEl = document.querySelector('.modal-backdrop:last-child');
        const uploaded = modalEl && modalEl._getUploaded ? modalEl._getUploaded() : '';
        if (uploaded) data.attachment = uploaded;
        await Core.mutate(projectId, x => {
          if (!x.stays) x.stays = [];
          if (s) Object.assign(s, data);
          else x.stays.push({ id: Core.uid('stay'), ...data });
        });
        Core.toast(s ? '已更新' : '已新增', 'ok');
      }
    });
  };

  /* ============================================================
     表單：航班
     ============================================================ */
  Views.openFlightForm = function (projectId, editId) {
    const p = Core.getProject(projectId); if (!p) return;
    const f = editId ? (p.flights || []).find(x => x.id === editId) : null;
    const cur = p.currency || 'TWD';
    const fields = [
      { key: 'segment', label: '航段', type: 'select', options: [
        { value: 'outbound', label: '去程' }, { value: 'return', label: '回程' }, { value: 'transfer', label: '轉機' }
      ]},
      { key: 'airline', label: '航空公司', type: 'text', req: true },
      { key: 'flightNo', label: '航班編號', type: 'text', req: true },
      { key: 'fromAirport', label: '出發機場', type: 'text' },
      { key: 'toAirport', label: '抵達機場', type: 'text' },
      { key: 'departDate', label: '出發日期', type: 'date' },
      { key: 'departTime', label: '出發時間', type: 'time' },
      { key: 'arriveDate', label: '抵達日期', type: 'date' },
      { key: 'arriveTime', label: '抵達時間', type: 'time' },
      { key: 'fromTerminal', label: '出發航廈', type: 'text' },
      { key: 'toTerminal', label: '抵達航廈', type: 'text' },
      { key: 'price', label: '機票價格', type: 'number', min: 0, step: 'any' },
      { key: 'actualPrice', label: '實際價格（選填）', type: 'number', min: 0, step: 'any' },
      { key: 'currency', label: '幣別', type: 'select', options: DATA.CURRENCIES.map(c => ({ value: c.code, label: c.label })) },
      { key: 'platform', label: '購票平台', type: 'text' },
      { key: 'orderNo', label: '訂單編號', type: 'text' },
      { key: 'link', label: '訂單連結', type: 'text', full: true },
      { key: 'seat', label: '座位', type: 'text' },
      { key: 'baggage', label: '行李額度', type: 'text' },
      { key: 'notes', label: '備註', type: 'textarea', full: true },
      { key: 'payer', label: '付款人', type: 'select', options: [{ value: '', label: '未指定' }, ...S.Members.list(p).map(m => ({ value: m, label: m }))] },
      { key: 'excludeBudget', label: '不計入預算', type: 'checkbox' }
    ];
    Views.formModal({
      title: f ? '編輯航班' : '新增航班',
      fields, values: f || { segment: 'outbound', currency: cur, departDate: p.startDate },
      size: 'modal-lg',
      onSubmit: async (data) => {
        await Core.mutate(projectId, x => {
          if (!x.flights) x.flights = [];
          if (f) Object.assign(f, data);
          else x.flights.push({ id: Core.uid('fl'), ...data });
        });
        Core.toast(f ? '已更新' : '已新增', 'ok');
      }
    });
  };

  /* ============================================================
     表單：行程（含類型專屬欄位）
     ============================================================ */
  Views.openItineraryForm = function (projectId, editId, presetDate) {
    const p = Core.getProject(projectId); if (!p) return;
    const it = editId ? (p.itinerary || []).find(x => x.id === editId) : null;
    const cur = p.currency || 'TWD';
    const typeOptions = DATA.ITEM_TYPES.map(t => ({ value: t.key, label: `${t.icon} ${t.label}` }));

    const fields = [
      { key: 'date', label: '日期', type: 'date', req: true },
      { key: 'type', label: '類型', type: 'select', options: typeOptions },
      { key: 'name', label: '名稱', type: 'text', req: true, full: true },
      { key: 'startTime', label: '開始時間', type: 'time' },
      { key: 'endTime', label: '結束時間', type: 'time' },
      { key: 'duration', label: '預計時長（分鐘）', type: 'number', min: 0 },
      { key: 'address', label: '地址', type: 'text', full: true },
      { key: 'transportMode', label: '交通方式', type: 'text' },
      { key: 'budget', label: '預算費用', type: 'number', min: 0, step: 'any' },
      { key: 'actual', label: '實際費用', type: 'number', min: 0, step: 'any' },
      { key: 'currency', label: '幣別', type: 'select', options: DATA.CURRENCIES.map(c => ({ value: c.code, label: c.label })) },
      { key: 'description', label: '簡介', type: 'textarea', full: true },
      { key: 'tags', label: '標籤（逗號分隔）', type: 'text', full: true },
      { key: 'booking', label: '預約連結', type: 'text', full: true },
      { key: 'notes', label: '備註', type: 'textarea', full: true }
    ];

    const initType = it ? it.type : 'attraction';
    const extraFields = (DATA.TYPE_EXTRA_FIELDS[initType] || []).map(f => ({ ...f, key: 'x_' + f.key }));
    const values = it
      ? { ...it, tags: (it.tags || []).join(', '), ...Object.fromEntries(Object.entries(it).map(([k, v]) => ['x_' + k, v])) }
      : { date: presetDate || p.startDate, type: 'attraction', currency: cur };

    const extraHtml = `
      <div class="field field-full">
        <label>附件或圖片</label>
        <input type="file" id="it-file" accept="image/*">
        <div class="image-preview" id="it-preview">${it && it.attachment ? `<img src="${it.attachment}">` : ''}</div>
      </div>
      <div class="field-full" id="type-extra-wrap"></div>`;

    Views.formModal({
      title: it ? '編輯行程' : '新增行程',
      fields, values, extraHtml, size: 'modal-lg',
      onMount(el) {
        const form = el.querySelector('#modal-form');
        const wrap = el.querySelector('#type-extra-wrap');
        const typeSel = form.elements['type'];
        const file = el.querySelector('#it-file');
        const preview = el.querySelector('#it-preview');
        let uploaded = '';
        file.onchange = async () => {
          try {
            uploaded = await Core.readImageFile(file.files[0]);
            preview.innerHTML = `<img src="${uploaded}">`;
          } catch (e) { Core.toast(e.message, 'error'); }
        };
        el._getUploaded = () => uploaded;

        const renderExtra = () => {
          const t = typeSel.value;
          const defs = DATA.TYPE_EXTRA_FIELDS[t] || [];
          wrap.innerHTML = `<div class="form-grid">` + defs.map(f => {
            const key = 'x_' + f.key;
            const val = it ? it[f.key] : '';
            return Views.field({ ...f, key }, val);
          }).join('') + `</div>`;
        };
        typeSel.addEventListener('change', renderExtra);
        renderExtra();
      },
      onSubmit: async (data) => {
        const modalEl = document.querySelector('.modal-backdrop:last-child');
        const uploaded = modalEl && modalEl._getUploaded ? modalEl._getUploaded() : '';
        if (uploaded) data.attachment = uploaded;

        const extraDefs = DATA.TYPE_EXTRA_FIELDS[data.type] || [];
        const clean = { ...data };
        extraDefs.forEach(f => {
          const k = 'x_' + f.key;
          clean[f.key] = clean[k];
          delete clean[k];
        });
        clean.tags = Core.parseTags(clean.tags);

        await Core.mutate(projectId, x => {
          if (!x.itinerary) x.itinerary = [];
          if (it) Object.assign(it, clean);
          else x.itinerary.push({ id: Core.uid('it'), ...clean });
        });
        Core.toast(it ? '已更新' : '已新增', 'ok');
      }
    });
  };

  /* ============================================================
     表單：預算額外消費
     ============================================================ */
  Views.openBudgetForm = function (projectId) {
    const p = Core.getProject(projectId); if (!p) return;
    const cur = p.currency || 'TWD';
    const fields = [
      { key: 'title', label: '項目名稱', type: 'text', req: true, full: true },
      { key: 'category', label: '分類', type: 'select', options: DATA.CATEGORIES.map(c => ({ value: c.key, label: c.label })) },
      { key: 'date', label: '日期', type: 'date' },
      { key: 'amount', label: '金額', type: 'number', min: 0, step: 'any', req: true },
      { key: 'currency', label: '幣別', type: 'select', options: DATA.CURRENCIES.map(c => ({ value: c.code, label: c.label })) },
      { key: 'payer', label: '付款人', type: 'select', options: [{ value: '', label: '未指定' }, ...S.Members.list(p).map(m => ({ value: m, label: m }))] },
      { key: 'actual', label: '已實際支出（否則為預計）', type: 'checkbox' },
      { key: 'note', label: '備註', type: 'textarea', full: true }
    ];
    Views.formModal({
      title: '新增消費',
      fields, values: { currency: cur, date: Core.todayISO(), category: 'other', actual: true },
      size: 'modal-lg',
      onSubmit: async (data) => {
        await Core.mutate(projectId, x => {
          if (!x.budgetExtra) x.budgetExtra = [];
          x.budgetExtra.push({ id: Core.uid('bx'), ...data });
        });
        Core.toast('已新增', 'ok');
      }
    });
  };

  Views.openRatesForm = function (projectId) {
    const p = Core.getProject(projectId); if (!p) return;
    const base = p.currency || 'TWD';
    const rates = Object.assign({}, DATA.DEFAULT_RATES, p.rates || {});
    const fields = DATA.CURRENCIES.filter(c => c.code !== base).map(c => ({
      key: c.code, label: `1 ${c.code} = ? ${base}`, type: 'number', step: 'any', min: 0,
      hint: `系統預設：${rates[c.code]}`
    }));
    const values = {};
    fields.forEach(f => values[f.key] = rates[f.key]);
    Views.formModal({
      title: `匯率設定（基準：${base}）`,
      fields, values, size: 'modal-lg',
      onSubmit: async (data) => {
        await Core.mutate(projectId, x => { x.rates = data; });
        Core.toast('匯率已更新', 'ok');
      }
    });
  };

  /* ============================================================
     行李表單
     ============================================================ */
  Views.openPackingListForm = function (projectId) {
    Views.formModal({
      title: '新增行李清單',
      fields: [{ key: 'name', label: '清單名稱', type: 'text', req: true, full: true }],
      values: { name: '' },
      onSubmit: async (data) => {
        await Core.mutate(projectId, x => {
          if (!x.packing) x.packing = [];
          x.packing.push({ id: Core.uid('pl'), name: data.name, items: [] });
        });
        Core.toast('已新增清單', 'ok');
      }
    });
  };

  Views.openPackingTemplate = function (projectId) {
    const keys = Object.keys(DATA.PACKING_TEMPLATES);
    const body = keys.map(k => `
      <div class="item">
        <div class="item-icon">📋</div>
        <div class="item-main">
          <div class="item-title">${Core.esc(DATA.PACKING_TEMPLATES[k].name)}</div>
          <div class="item-sub">${DATA.PACKING_TEMPLATES[k].items.length} 項</div>
        </div>
        <button class="btn btn-sm btn-primary" data-use-tpl="${k}">使用</button>
      </div>`).join('');
    Core.showModal({
      title: '從模板新增清單',
      body,
      onMount(el, close) {
        el.querySelectorAll('[data-use-tpl]').forEach(btn => {
          btn.onclick = async () => {
            close();
            const list = S.Packing.createFromTemplate(btn.dataset.useTpl);
            if (!list) return;
            await Core.mutate(projectId, x => {
              if (!x.packing) x.packing = [];
              x.packing.push(list);
            });
            Core.toast('已新增清單', 'ok');
          };
        });
      }
    });
  };

  Views.openPackItemForm = function (projectId, listId) {
    const fields = [
      { key: 'name', label: '項目名稱', type: 'text', req: true, full: true },
      { key: 'qty', label: '數量', type: 'number', min: 1 },
      { key: 'category', label: '分類', type: 'select', options: DATA.PACKING_CATEGORIES.map(c => ({ value: c, label: c })) },
      { key: 'owner', label: '負責人', type: 'text' },
      { key: 'note', label: '備註', type: 'textarea', full: true }
    ];
    Views.formModal({
      title: '新增清單項目',
      fields, values: { qty: 1, category: '其他' },
      onSubmit: async (data) => {
        await Core.mutate(projectId, x => {
          const l = (x.packing || []).find(l => l.id === listId);
          if (l) l.items.push({ id: Core.uid('pi'), ...data, done: false });
        });
        Core.toast('已新增', 'ok');
      }
    });
  };

  /* ============================================================
     日誌表單
     ============================================================ */
  Views.openLogForm = function (projectId, editId) {
    const p = Core.getProject(projectId); if (!p) return;
    const lg = editId ? (p.logs || []).find(x => x.id === editId) : null;
    const cur = p.currency || 'TWD';
    const fields = [
      { key: 'date', label: '日期', type: 'date', req: true },
      { key: 'time', label: '時間', type: 'time' },
      { key: 'place', label: '去過的地方', type: 'text', full: true },
      { key: 'food', label: '吃過的食物', type: 'text', full: true },
      { key: 'text', label: '文字內容', type: 'textarea', full: true },
      { key: 'mood', label: '心情', type: 'select', options: DATA.MOODS.map(m => ({ value: m, label: m })) },
      { key: 'rating', label: '評分（1-5）', type: 'number', min: 1 },
      { key: 'tags', label: '標籤（逗號分隔）', type: 'text', full: true },
      { key: 'amount', label: '實際消費', type: 'number', min: 0, step: 'any' },
      { key: 'currency', label: '幣別', type: 'select', options: DATA.CURRENCIES.map(c => ({ value: c.code, label: c.label })) },
      { key: 'category', label: '消費分類', type: 'select', options: DATA.CATEGORIES.map(c => ({ value: c.key, label: c.label })) },
      { key: 'payer', label: '付款人', type: 'select', options: [{ value: '', label: '未指定' }, ...S.Members.list(p).map(m => ({ value: m, label: m }))] },
      { key: 'participants', label: '參與者（逗號分隔）', type: 'text' },
      { key: 'syncBudget', label: '同步至預算頁面', type: 'checkbox' }
    ];
    const extraHtml = `
      <div class="field field-full">
        <label>照片</label>
        <input type="file" id="log-file" accept="image/*">
        <div class="image-preview" id="log-preview">${lg && lg.photo ? `<img src="${lg.photo}">` : ''}</div>
      </div>`;
    const values = lg
      ? { ...lg, tags: (lg.tags || []).join(', '), participants: (lg.participants || []).join(', ') }
      : { date: p.startDate, currency: cur, category: 'other', syncBudget: true };

    Views.formModal({
      title: lg ? '編輯日誌' : '新增日誌',
      fields, values, extraHtml, size: 'modal-lg',
      onMount(el) {
        const file = el.querySelector('#log-file');
        const preview = el.querySelector('#log-preview');
        let uploaded = '';
        file.onchange = async () => {
          try {
            uploaded = await Core.readImageFile(file.files[0]);
            preview.innerHTML = `<img src="${uploaded}">`;
          } catch (e) { Core.toast(e.message, 'error'); }
        };
        el._getUploaded = () => uploaded;
      },
      onSubmit: async (data) => {
        const modalEl = document.querySelector('.modal-backdrop:last-child');
        const uploaded = modalEl && modalEl._getUploaded ? modalEl._getUploaded() : '';
        if (uploaded) data.photo = uploaded;
        data.tags = Core.parseTags(data.tags);
        data.participants = Core.parseTags(data.participants);

        await Core.mutate(projectId, x => {
          if (!x.logs) x.logs = [];
          const logId = lg ? lg.id : Core.uid('lg');
          const record = { id: logId, ...data };
          if (lg) Object.assign(lg, record);
          else x.logs.push(record);

          if (!x.budgetExtra) x.budgetExtra = [];
          let synced = x.budgetExtra.find(b => b.sourceLogId === logId);
          if (data.syncBudget && data.amount) {
            const payload = {
              title: `日誌：${data.place || data.food || data.date}`,
              category: data.category || 'other',
              date: data.date,
              amount: Number(data.amount),
              currency: data.currency || cur,
              payer: data.payer || '',
              participants: data.participants || [],
              actual: true,
              sourceLogId: logId
            };
            if (synced) Object.assign(synced, payload);
            else x.budgetExtra.push({ id: Core.uid('bx'), ...payload });
          } else if (synced) {
            x.budgetExtra = x.budgetExtra.filter(b => b.sourceLogId !== logId);
          }
        });
        Core.toast(lg ? '已更新' : '已新增', 'ok');
      }
    });
  };

  /* ============================================================
     AI 一鍵生成行程與草稿預覽
     ============================================================ */
  Views.openAIGenerateItinerary = function (projectId) {
    const p = Core.getProject(projectId); if (!p) return;
    const fields = [
      { key: 'destination', label: '目的地', type: 'text', req: true, full: true },
      { key: 'startDate', label: '開始日期', type: 'date', req: true },
      { key: 'endDate', label: '結束日期', type: 'date', req: true },
      { key: 'travelers', label: '人數', type: 'number', min: 1 },
      { key: 'budget', label: '預算', type: 'number', min: 0, step: 'any' },
      { key: 'preferences', label: '旅行偏好（逗號分隔）', type: 'text', full: true },
      { key: 'wants', label: '想去的景點', type: 'textarea', full: true },
      { key: 'diet', label: '飲食偏好', type: 'text' },
      { key: 'dislikes', label: '不感興趣的活動', type: 'text' },
      { key: 'dayStart', label: '每日出發時間', type: 'time' },
      { key: 'dayEnd', label: '每日返回時間', type: 'time' },
      { key: 'transport', label: '交通偏好', type: 'select', options: [
        { value: '大眾運輸', label: '大眾運輸' },
        { value: '步行', label: '步行為主' },
        { value: '計程車', label: '計程車／自駕' },
        { value: '混合', label: '混合' }
      ]},
      { key: 'density', label: '行程密度', type: 'select', options: [
        { value: 'relaxed', label: '輕鬆' },
        { value: 'normal', label: '適中' },
        { value: 'dense', label: '緊湊' }
      ]}
    ];
    const values = {
      destination: p.destination || '',
      startDate: p.startDate || '',
      endDate: p.endDate || '',
      travelers: p.travelers || 1,
      budget: p.totalBudget || 0,
      dayStart: '09:00',
      dayEnd: '20:00',
      transport: '大眾運輸',
      density: 'normal'
    };
    Views.formModal({
      title: 'AI 一鍵生成行程（草稿預覽）',
      fields, values, size: 'modal-lg', okText: '生成草稿',
      onSubmit: async (data) => {
        const draft = S.AI.generateDraft(p, data);
        Views.previewDraft(projectId, draft);
      }
    });
  };

  Views.previewDraft = function (projectId, draft) {
    const body = `
      <div class="banner mb16">以下為 AI 生成的<b>預覽草稿</b>，尚未寫入正式行程。無法確認的資訊已標示「需要核實」。</div>
      ${draft.days.map((d, i) => `
        <div class="day-block">
          <div class="day-head">
            <h3><span class="num">${i + 1}</span>${Core.formatDate(d.date)}</h3>
            <div class="row wrap">
              <button class="btn btn-sm" data-regen-day="${i}" data-mode="cheaper">更省錢</button>
              <button class="btn btn-sm" data-regen-day="${i}" data-mode="less-walk">減少步行</button>
              <button class="btn btn-sm" data-regen-day="${i}" data-mode="denser">更密集</button>
              <button class="btn btn-sm" data-regen-day="${i}" data-mode="normal">重新生成當天</button>
            </div>
          </div>
          ${d.items.map(it => `
            <div class="tl-item" data-draft-item="${it.id}">
              <div class="tl-time">${Core.esc(it.startTime || '')}</div>
              <div class="tl-card type-${it.type}">
                <div class="t-head">
                  <span class="t-title">${(DATA.ITEM_TYPES.find(t => t.key === it.type) || {}).icon || ''} ${Core.esc(it.name)}</span>
                  <span class="badge need">需要核實</span>
                  <span class="grow"></span>
                  <button class="icon-btn" data-draft-edit="${i}|${it.id}">✏️</button>
                  <button class="icon-btn" data-draft-del="${i}|${it.id}">🗑️</button>
                </div>
                <div class="t-meta">${Core.esc(it.description || '')}</div>
              </div>
            </div>`).join('')}
        </div>`).join('')}
      ${(draft.transportTips || []).length ? `<div class="banner mt16">交通提示：${draft.transportTips.map(Core.esc).join('；')}</div>` : ''}`;

    const footer = `
      <button class="btn" data-close-modal>取消</button>
      <button class="btn" data-regen-all>重新生成全部</button>
      <button class="btn btn-primary" data-accept>確認寫入正式行程</button>`;

    Core.showModal({
      title: 'AI 行程草稿預覽',
      body, footer, size: 'modal-xl',
      onMount(el, close) {
        el.querySelector('[data-accept]').onclick = async () => {
          close();
          await Core.mutate(projectId, x => {
            if (!x.itinerary) x.itinerary = [];
            draft.days.forEach(d => d.items.forEach(it => x.itinerary.push(it)));
          });
          Core.toast('已寫入正式行程', 'ok');
        };
        el.querySelector('[data-regen-all]').onclick = () => {
          close();
          Views.openAIGenerateItinerary(projectId);
        };
        el.querySelectorAll('[data-regen-day]').forEach(btn => {
          btn.onclick = () => {
            const idx = Number(btn.dataset.regenDay);
            const mode = btn.dataset.mode;
            S.AI.regenerateDay(draft, idx, mode);
            close();
            Views.previewDraft(projectId, draft);
          };
        });
        el.querySelectorAll('[data-draft-del]').forEach(btn => {
          btn.onclick = () => {
            const [di, itemId] = btn.dataset.draftDel.split('|');
            const day = draft.days[Number(di)];
            if (day) day.items = day.items.filter(it => it.id !== itemId);
            close();
            Views.previewDraft(projectId, draft);
          };
        });
        el.querySelectorAll('[data-draft-edit]').forEach(btn => {
          btn.onclick = () => {
            const [di, itemId] = btn.dataset.draftEdit.split('|');
            const day = draft.days[Number(di)];
            const it = day && day.items.find(x => x.id === itemId);
            if (!it) return;
            close();
            Views.formModal({
              title: '修改草稿項目',
              fields: [
                { key: 'name', label: '名稱', type: 'text', req: true, full: true },
                { key: 'startTime', label: '開始時間', type: 'time' },
                { key: 'endTime', label: '結束時間', type: 'time' },
                { key: 'budget', label: '預算', type: 'number', min: 0, step: 'any' },
                { key: 'description', label: '說明（需核實）', type: 'textarea', full: true }
              ],
              values: it,
              onSubmit: async (data) => {
                Object.assign(it, data);
                Views.previewDraft(projectId, draft);
              }
            });
          };
        });
      }
    });
  };

  /* ============================================================
     AI 聊天
     ============================================================ */
  Views.handleAISend = async function (projectId) {
    const input = document.getElementById('chat-input');
    if (!input) return;
    const msg = input.value.trim();
    if (!msg) return;
    input.value = '';
    aiChatHistory.push({ role: 'user', text: msg });
    Views.refreshChatUI();
    const p = Core.getProject(projectId);
    if (!p) return;
    try {
      const res = await S.AI.chat(p, msg);
      aiChatHistory.push({ role: 'bot', text: res.reply || '（無回應）' });
      Views.refreshChatUI();
      if (res.proposal) await Views.handleAIProposal(projectId, res.proposal);
    } catch (e) {
      aiChatHistory.push({ role: 'bot', text: '發生錯誤：' + e.message });
      Views.refreshChatUI();
    }
  };

  Views.refreshChatUI = function () {
    const body = document.getElementById('chat-body');
    if (!body) return;
    body.innerHTML = aiChatHistory.map(m => `<div class="msg ${m.role}">${Core.esc(m.text)}</div>`).join('');
    body.scrollTop = body.scrollHeight;
  };

  Views.handleAIProposal = async function (projectId, proposal) {
    if (proposal.action === 'addItineraryItem') {
      const it = proposal.item;
      const ok = await Core.confirm({
        title: 'AI 提議新增行程',
        message: `日期：${Core.esc(it.date)} ${Core.esc(it.startTime)}<br>名稱：${Core.esc(it.name)}<br>類型：飲食<br><br>價格與營業時間需要核實。是否加入正式行程？`,
        okText: '確認加入'
      });
      if (!ok) { aiChatHistory.push({ role: 'bot', text: '已取消加入。' }); Views.refreshChatUI(); return; }
      await Core.mutate(projectId, x => {
        if (!x.itinerary) x.itinerary = [];
        x.itinerary.push(it);
      });
      aiChatHistory.push({ role: 'bot', text: '已加入行程。' });
      Views.refreshChatUI();
      Core.toast('已加入行程', 'ok');
    }

    if (proposal.action === 'addPackingList') {
      const list = proposal.list;
      const ok = await Core.confirm({
        title: 'AI 提議新增行李清單',
        message: `清單名稱：${Core.esc(list.name)}<br>項目數：${list.items.length}<br><br>是否加入？`,
        okText: '確認加入'
      });
      if (!ok) { aiChatHistory.push({ role: 'bot', text: '已取消加入。' }); Views.refreshChatUI(); return; }
      await Core.mutate(projectId, x => {
        if (!x.packing) x.packing = [];
        x.packing.push({ id: Core.uid('pl'), ...list });
      });
      aiChatHistory.push({ role: 'bot', text: '已加入行李清單。' });
      Views.refreshChatUI();
      Core.toast('已加入行李清單', 'ok');
    }
  };

  /* ============================================================
     全 Project 搜尋
     ============================================================ */
  Views.openSearchModal = function (projectId) {
    const p = Core.getProject(projectId); if (!p) return;
    const members = S.Members.list(p);
    const body = `
      <div class="form-grid">
        <div class="field field-full"><label>關鍵字</label><input id="s-query" type="text" placeholder="搜尋住宿、航班、景點、餐廳、購物、交通、行李、日誌"></div>
        <div class="field"><label>日期起</label><input id="s-from" type="date"></div>
        <div class="field"><label>日期迄</label><input id="s-to" type="date"></div>
        <div class="field"><label>類型</label><select id="s-type">
          <option value="">全部</option>
          <option value="stays">住宿</option>
          <option value="flights">航班</option>
          <option value="itinerary">行程（景點／餐廳／購物／交通）</option>
          <option value="packing">行李</option>
          <option value="logs">日誌</option>
        </select></div>
        <div class="field"><label>成員</label><select id="s-member">
          <option value="">全部</option>
          ${members.map(m => `<option value="${Core.esc(m)}">${Core.esc(m)}</option>`).join('')}
        </select></div>
        <div class="field"><label>標籤</label><input id="s-tag" type="text" placeholder="例：美食"></div>
        <div class="field"><label>預算最小</label><input id="s-bmin" type="number" min="0"></div>
        <div class="field"><label>預算最大</label><input id="s-bmax" type="number" min="0"></div>
      </div>
      <div class="mt16" id="s-results"><p class="muted">輸入條件開始搜尋</p></div>`;

    Core.showModal({
      title: '全 Project 搜尋',
      body, size: 'modal-xl',
      onMount(el) {
        const run = () => {
          const filters = {
            dateFrom: el.querySelector('#s-from').value,
            dateTo: el.querySelector('#s-to').value,
            type: el.querySelector('#s-type').value,
            member: el.querySelector('#s-member').value,
            tag: el.querySelector('#s-tag').value.trim(),
            budgetMin: el.querySelector('#s-bmin').value,
            budgetMax: el.querySelector('#s-bmax').value
          };
          const q = el.querySelector('#s-query').value;
          const results = S.Search.search(p, q, filters);
          const box = el.querySelector('#s-results');
          box.innerHTML = results.length ? results.map(r => `
            <div class="item">
              <div class="item-icon">${r.icon}</div>
              <div class="item-main">
                <div class="item-title">${Core.esc(r.title)} <span class="badge">${Core.esc(r.kindLabel)}</span></div>
                <div class="item-sub">${Core.esc(r.sub)}</div>
              </div>
            </div>`).join('') : `<p class="muted">找不到符合條件的結果。</p>`;
        };
        el.querySelectorAll('input, select').forEach(i => i.addEventListener('input', run));
        run();
      }
    });
  };

  /* ============================================================
     分享 / 雲端設定 / 主題設定 / 成員
     ============================================================ */
  Views.shareProject = function (p) {
    const url = `${location.origin}${location.pathname}#/project/${p.id}/overview`;
    const body = `
      <p class="muted">把連結傳給朋友，他們打開後會自動以 Editor 身份加入，並即時看到你的修改。</p>
      <div class="field mt16">
        <label>分享連結</label>
        <input type="text" value="${Core.esc(url)}" readonly id="share-url" onclick="this.select()">
      </div>
      ${Cloud.enabled
        ? `<div class="banner ok mt16">已啟用 Supabase 即時同步。</div>`
        : `<div class="banner warn mt16">目前是本機模式，朋友打開連結不會看到你的資料。請先到首頁「連線設定」設定 Supabase。</div>`}`;
    Core.showModal({
      title: '分享 Project',
      body,
      footer: `<button class="btn btn-primary" data-copy>複製連結</button>`,
      onMount(el) {
        el.querySelector('[data-copy]').onclick = async () => {
          const inp = el.querySelector('#share-url');
          try {
            await navigator.clipboard.writeText(inp.value);
            Core.toast('已複製連結', 'ok');
          } catch {
            inp.select();
            document.execCommand('copy');
            Core.toast('已複製連結', 'ok');
          }
        };
      }
    });
  };

  Views.openCloudSettings = function () {
    const cur = Cloud.resolveConfig() || { url: '', anonKey: '' };
    const body = `
      <div class="banner mb16">Vercel 可用環境變數 <b>SUPABASE_URL</b> 與 <b>SUPABASE_ANON_KEY</b> 自動注入；也可在下方手動填入並覆寫。</div>
      <div class="field mb16">
        <label>Supabase URL</label>
        <input id="sb-url" type="text" value="${Core.esc(cur.url || '')}" placeholder="https://xxxx.supabase.co">
      </div>
      <div class="field">
        <label>Supabase Anon Key</label>
        <textarea id="sb-key" style="min-height:90px; font-family:monospace; font-size:.82rem">${Core.esc(cur.anonKey || '')}</textarea>
      </div>
      <div class="banner warn mt16">儲存後重新載入頁面以套用。</div>`;
    Core.showModal({
      title: 'Supabase 連線設定',
      body, size: 'modal-lg',
      footer: `
        <button class="btn" data-clear>清除覆寫</button>
        <button class="btn btn-primary" data-save>儲存並重新載入</button>`,
      onMount(el, close) {
        el.querySelector('[data-save]').onclick = () => {
          const url = el.querySelector('#sb-url').value.trim();
          const anonKey = el.querySelector('#sb-key').value.trim();
          if (!url || !anonKey) { Core.toast('請填寫 URL 與 Anon Key', 'warn'); return; }
          Cloud.setOverrideConfig({ url, anonKey });
          close();
          Core.toast('已儲存，重新載入中…', 'ok');
          setTimeout(() => location.reload(), 500);
        };
        el.querySelector('[data-clear]').onclick = () => {
          Cloud.setOverrideConfig(null);
          close();
          Core.toast('已清除，重新載入', 'ok');
          setTimeout(() => location.reload(), 500);
        };
      }
    });
  };

  Views.openThemeSettings = function () {
    const t = Core.state.settings.theme;
    const body = `
      <div class="form-grid">
        <div class="field"><label>自訂主色</label>
          <input type="color" id="th-primary" value="${Core.esc(t.primary || '#60A5FA')}" style="height:44px;padding:2px"></div>
        <div class="field"><label>自訂輔助色</label>
          <input type="color" id="th-accent" value="${Core.esc(t.accent || '#EFF6FF')}" style="height:44px;padding:2px"></div>
        <div class="field field-full"><label>模式</label>
          <select id="th-mode">
            <option value="light" ${t.mode !== 'dark' ? 'selected' : ''}>淺色模式</option>
            <option value="dark" ${t.mode === 'dark' ? 'selected' : ''}>深色模式</option>
          </select></div>
      </div>`;
    Core.showModal({
      title: '主題設定',
      body,
      footer: `<button class="btn btn-primary" data-save>套用並儲存</button>`,
      onMount(el, close) {
        el.querySelector('[data-save]').onclick = () => {
          Core.state.settings.theme = {
            primary: el.querySelector('#th-primary').value,
            accent: el.querySelector('#th-accent').value,
            mode: el.querySelector('#th-mode').value
          };
          Core.saveLocal();
          Core.applyTheme();
          close();
          Core.toast('主題已套用', 'ok');
          Core.render();
        };
      }
    });
  };

  Views.openMembersForm = function (projectId) {
    const p = Core.getProject(projectId); if (!p) return;
    Views.formModal({
      title: '編輯成員（每行一個）',
      fields: [{ key: 'members', label: '成員名單', type: 'textarea', full: true }],
      values: { members: S.Members.list(p).join('\n') },
      onSubmit: async (data) => {
        const list = data.members.split('\n').map(s => s.trim()).filter(Boolean);
        await Core.mutate(projectId, x => { x.members = list; });
        Core.toast('已更新', 'ok');
      }
    });
  };

  /* ============================================================
     綁定事件（由 app.js 統一委派）
     ============================================================ */
  Views.bindDashboard = function (onAction) {
    /* 由 app.js 統一處理 */
  };

  Views.bindProject = function (onAction) {
    /* 由 app.js 統一處理 */
  };

  Views.afterMountProject = function (projectId, tab) {
    const p = Core.getProject(projectId);
    if (!p) return;
    if (tab === 'overview') {
      const el = document.getElementById('overview-weather');
      if (el) S.Weather.getForProject(p).then(w => {
        if (!w.days.length) { el.innerHTML = `<p class="muted">${Core.esc(w.note)}</p>`; return; }
        el.innerHTML = `<div class="grid grid-auto">${w.days.slice(0, 7).map(d => `
          <div class="wx-card">
            <div class="date">${Core.formatDate(d.date)}</div>
            <div class="icon">${d.icon}</div>
            <div class="temp">${d.max}° <small>/ ${d.min}°</small></div>
            <div class="tiny">${Core.esc(d.label)}</div>
          </div>`).join('')}</div>
          ${w.mode === 'climate' ? `<div class="banner warn mt8">⚠️ ${Core.esc(w.note)}</div>` : ''}`;
      });
    }
    if (tab === 'weather') {
      S.Weather.getForProject(p).then(w => Views.renderWeatherContent(p, w));
    }
  };

  TP.Views = Views;
})();
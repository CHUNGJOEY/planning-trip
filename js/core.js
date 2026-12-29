(function () {
  'use strict';
  const TP = window.TP;
  const STORAGE_KEY = 'tp_state_v2';

  const Core = {
    state: null,
    _renderQueued: false,
    _onRender: null,

    uid(prefix = 'id') {
      return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    },

    esc(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },

    toISODate(d) {
      if (!d) return '';
      if (typeof d === 'string') return d.slice(0, 10);
      const dt = new Date(d);
      if (isNaN(dt)) return '';
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    },

    todayISO() { return Core.toISODate(new Date()); },

    addDays(iso, n) {
      const d = new Date(iso + 'T00:00:00');
      d.setDate(d.getDate() + n);
      return Core.toISODate(d);
    },

    daysBetween(a, b) {
      if (!a || !b) return 0;
      return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
    },

    eachDate(start, end) {
      const out = [];
      if (!start || !end) return out;
      let cur = start, guard = 0;
      while (cur <= end && guard < 366) {
        out.push(cur);
        cur = Core.addDays(cur, 1);
        guard++;
      }
      return out;
    },

    formatDate(iso, withWeek = true) {
      if (!iso) return '';
      const d = new Date(iso + 'T00:00:00');
      if (isNaN(d)) return iso;
      const w = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'][d.getDay()];
      return withWeek
        ? `${d.getMonth() + 1}/${d.getDate()} (${w})`
        : `${d.getMonth() + 1}/${d.getDate()}`;
    },

    nowTime() {
      const d = new Date();
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    },

    fmtMoney(amount, currency) {
      const n = Number(amount || 0);
      return `${n.toLocaleString('zh-TW', { maximumFractionDigits: 2 })} ${currency || ''}`.trim();
    },

    convert(amount, from, to, rates) {
      const num = Number(amount || 0);
      if (!num || from === to) return num;
      const r = Object.assign({}, TP.DATA.DEFAULT_RATES, rates || {});
      const fr = r[from] != null ? r[from] : 1;
      const tr = r[to] != null ? r[to] : 1;
      return (num * fr) / tr;
    },

    parseTags(str) {
      return String(str || '')
        .split(/[,，、\s]+/)
        .map(s => s.trim())
        .filter(Boolean);
    },

    $(sel, root = document) { return root.querySelector(sel); },
    $$(sel, root = document) { return Array.from(root.querySelectorAll(sel)); },

    showModal({ title, body, footer, size = '', onMount }) {
      const root = document.getElementById('modal-root');
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.innerHTML = `
        <div class="modal ${size}" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${Core.esc(title || '')}</h3>
            <button class="icon-btn" data-close-modal aria-label="關閉">✕</button>
          </div>
          <div class="modal-body">${body || ''}</div>
          ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
        </div>`;
      root.appendChild(backdrop);

      const close = () => {
        backdrop.remove();
        document.removeEventListener('keydown', onKey);
      };
      const onKey = (e) => { if (e.key === 'Escape') close(); };
      document.addEventListener('keydown', onKey);

      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop || e.target.closest('[data-close-modal]')) close();
      });

      if (typeof onMount === 'function') onMount(backdrop, close);
      return { el: backdrop, close };
    },

    confirm({ title = '請確認', message = '', okText = '確定', cancelText = '取消', danger = false }) {
      return new Promise((resolve) => {
        const m = Core.showModal({
          title,
          body: `<div class="confirm-text">${message}</div>`,
          footer: `
            <button class="btn" data-cancel>${Core.esc(cancelText)}</button>
            <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${Core.esc(okText)}</button>`,
          onMount(el, close) {
            el.querySelector('[data-cancel]').onclick = () => { close(); resolve(false); };
            el.querySelector('[data-ok]').onclick = () => { close(); resolve(true); };
          }
        });
        m.el.addEventListener('click', (e) => {
          if (e.target === m.el) resolve(false);
        });
      });
    },

    toast(msg, type = '') {
      const root = document.getElementById('toast-root');
      const el = document.createElement('div');
      el.className = `toast ${type}`;
      el.textContent = msg;
      root.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(8px)';
        el.style.transition = '.25s';
        setTimeout(() => el.remove(), 260);
      }, 2400);
    },

    readImageFile(file, maxSize = 760, quality = 0.72) {
      return new Promise((resolve, reject) => {
        if (!file) return resolve('');
        if (!/^image\//.test(file.type)) return reject(new Error('請選擇圖片檔案'));
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('讀取檔案失敗'));
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            let { width, height } = img;
            if (width > maxSize || height > maxSize) {
              const sc = Math.min(maxSize / width, maxSize / height);
              width = Math.round(width * sc);
              height = Math.round(height * sc);
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            canvas.getContext('2d').drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', quality));
          };
          img.onerror = () => reject(new Error('圖片解析失敗'));
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    },

    defaultSettings() {
      return {
        theme: { primary: '#60A5FA', accent: '#EFF6FF', mode: 'light' },
        aiEndpoint: '',
        aiKey: '',
        aiModel: 'gpt-4o-mini'
      };
    },

    defaultState() {
      return {
        projects: [],
        myProjectIds: [],
        settings: Core.defaultSettings(),
        ui: { dashboardFilter: { query: '', tag: '', archived: false } }
      };
    },

    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
          Core.state = Core.defaultState();
        } else {
          const parsed = JSON.parse(raw);
          Core.state = Object.assign(Core.defaultState(), parsed);
          Core.state.settings = Object.assign(Core.defaultSettings(), parsed.settings || {});
          Core.state.settings.theme = Object.assign(
            Core.defaultSettings().theme,
            (parsed.settings && parsed.settings.theme) || {}
          );
        }
      } catch (e) {
        console.warn('載入失敗', e);
        Core.state = Core.defaultState();
      }
      Core.applyTheme();
      return Core.state;
    },

    saveLocal() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(Core.state));
        return true;
      } catch (e) {
        console.error(e);
        Core.toast('本機儲存失敗：空間可能已滿（圖片附件過大）', 'error');
        return false;
      }
    },

    applyTheme() {
      const t = (Core.state && Core.state.settings && Core.state.settings.theme) || Core.defaultSettings().theme;
      const root = document.documentElement;
      root.style.setProperty('--primary', t.primary || '#60A5FA');
      root.style.setProperty('--primary-600', t.primary || '#3B82F6');
      root.style.setProperty('--primary-soft', Core.hexToSoft(t.primary || '#60A5FA'));
      root.style.setProperty('--accent', t.accent || '#EFF6FF');
      if (t.mode === 'dark') root.setAttribute('data-theme', 'dark');
      else root.removeAttribute('data-theme');
    },

    hexToSoft(hex) {
      const h = (hex || '#60A5FA').replace('#', '');
      if (h.length !== 6) return '#DBEAFE';
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, 0.16)`;
    },

    getProject(id) {
      return Core.state.projects.find(p => p.id === id) || null;
    },

    activeProjects() { return Core.state.projects.filter(p => !p.archived); },
    archivedProjects() { return Core.state.projects.filter(p => p.archived); },

    parseHash() {
      const hash = location.hash || '#/';
      if (hash.startsWith('#/project/')) {
        const parts = hash.split('/');
        return { view: 'project', projectId: parts[2] || '', tab: parts[3] || 'overview' };
      }
      return { view: 'dashboard', projectId: '', tab: '' };
    },

    go(hash) {
      if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
      else location.hash = hash;
    },

    queueRender() {
      if (Core._renderQueued) return;
      Core._renderQueued = true;
      requestAnimationFrame(() => {
        Core._renderQueued = false;
        if (typeof Core._onRender === 'function') Core._onRender();
      });
    },

    render() { Core.queueRender(); },

    async mutate(projectId, fn) {
      const p = Core.getProject(projectId);
      if (!p) return;
      fn(p);
      p.updatedAt = Math.max(Date.now(), (p.updatedAt || 0) + 1);
      Core.saveLocal();
      Core.render();
      if (TP.Cloud && TP.Cloud.enabled) {
        try {
          await TP.Cloud.saveProject(p);
        } catch (e) {
          console.warn('[Cloud] save failed', e);
          Core.toast('雲端同步失敗，已暫存本機', 'warn');
        }
      }
    },

    applyRemote(project) {
      if (!project || !project.id) return;
      const idx = Core.state.projects.findIndex(p => p.id === project.id);
      const local = idx >= 0 ? Core.state.projects[idx] : null;
      const remoteTs = Number(project.updatedAt || 0);
      const localTs = local ? Number(local.updatedAt || 0) : 0;
      if (local && remoteTs <= localTs) return;

      const normalized = Core.normalizeProject(project);
      if (idx >= 0) Core.state.projects[idx] = normalized;
      else Core.state.projects.push(normalized);

      if (!Core.state.myProjectIds.includes(normalized.id)) {
        Core.state.myProjectIds.push(normalized.id);
      }
      Core.saveLocal();
      Core.render();
    },

    normalizeProject(p) {
      return Object.assign({
        id: Core.uid('prj'),
        name: '未命名',
        destination: '',
        origin: '',
        startDate: '',
        endDate: '',
        travelers: 1,
        currency: 'TWD',
        timezone: 'Asia/Taipei',
        totalBudget: 0,
        cover: '',
        tags: [],
        archived: false,
        ownerId: '',
        members: [],
        rates: {},
        stays: [],
        flights: [],
        itinerary: [],
        budgetExtra: [],
        packing: [],
        logs: [],
        updatedAt: 0
      }, p);
    },

    syncLabel() {
      const c = TP.Cloud;
      if (!c || !c.enabled) return { text: '💾 本機模式', cls: 'chip plain' };
      if (c.status === 'syncing') return { text: '☁️ 同步中…', cls: 'chip' };
      if (c.status === 'error') return { text: '⚠️ 同步異常', cls: 'chip plain' };
      return { text: '☁️ 已同步', cls: 'chip' };
    }
  };

  TP.Core = Core;
})();
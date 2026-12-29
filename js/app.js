(function () {
  'use strict';
  const TP = window.TP;
  const Core = TP.Core;
  const Cloud = TP.Cloud;
  const Views = TP.Views;
  const S = TP.Services;

  const App = {
    currentTab: 'overview',

    async init() {
      Core.load();
      const res = await Cloud.init();
      if (res.mode === 'cloud') {
        Core.toast('已連接 Supabase 即時同步', 'ok');
      } else {
        console.warn('[App] 本機模式');
      }

      Core._onRender = () => App.render();
      window.addEventListener('hashchange', () => App.render());

      Cloud.subscribeAll(
        (project) => {
          if (Core.state.myProjectIds.includes(project.id)) {
            Core.applyRemote(project);
          }
        },
        (id) => {
          Core.state.projects = Core.state.projects.filter(p => p.id !== id);
          Core.state.myProjectIds = Core.state.myProjectIds.filter(x => x !== id);
          Core.saveLocal();
          Core.render();
        }
      );

      document.addEventListener('click', App.onGlobalClick);
      document.addEventListener('change', App.onGlobalChange);
      document.addEventListener('input', App.onGlobalInput);

      App.setupDragAndDrop();
      App.render();
      App.syncMyProjects();
      setInterval(() => App.syncMyProjects(), 30000);
    },

    async syncMyProjects() {
      if (!Cloud.enabled) return;
      const ids = Core.state.myProjectIds || [];
      if (!ids.length) return;
      try {
        const list = await Cloud.fetchProjectsByIds(ids);
        let changed = false;
        list.forEach(p => {
          const idx = Core.state.projects.findIndex(x => x.id === p.id);
          if (idx < 0) { Core.state.projects.push(p); changed = true; }
          else if ((Core.state.projects[idx].updatedAt || 0) < (p.updatedAt || 0)) {
            Core.state.projects[idx] = p;
            changed = true;
          }
        });
        if (changed) { Core.saveLocal(); Core.render(); }
      } catch (e) {
        console.warn('syncMyProjects failed', e);
      }
    },

    async pullAllCloudProjects() {
      if (!Cloud.enabled) { Core.toast('請先啟用 Supabase', 'warn'); return; }
      try {
        const list = await Cloud.fetchAllProjects();
        list.forEach(p => {
          if (!Core.state.myProjectIds.includes(p.id)) Core.state.myProjectIds.push(p.id);
          const idx = Core.state.projects.findIndex(x => x.id === p.id);
          if (idx < 0) Core.state.projects.push(p);
          else if ((Core.state.projects[idx].updatedAt || 0) < (p.updatedAt || 0)) Core.state.projects[idx] = p;
        });
        Core.saveLocal();
        Core.render();
        Core.toast(`已同步 ${list.length} 個雲端 Project`, 'ok');
      } catch (e) {
        Core.toast('同步失敗：' + e.message, 'error');
      }
    },

    async render() {
      const route = Core.parseHash();
      const app = document.getElementById('app');
      if (!app) return;

      if (route.view === 'project' && route.projectId) {
        App.currentTab = route.tab;
        let p = Core.getProject(route.projectId);

        if (!p && Cloud.enabled) {
          try {
            const remote = await Cloud.fetchProject(route.projectId);
            if (remote) {
              Core.state.projects.push(remote);
              if (!Core.state.myProjectIds.includes(remote.id)) Core.state.myProjectIds.push(remote.id);
              Core.saveLocal();
              p = remote;
            }
          } catch (e) {
            console.warn('fetchProject failed', e);
          }
        }

        if (!p) {
          app.innerHTML = `
            <div class="page"><div class="empty">
              <div class="big">🔍</div>
              <h3>找不到這個 Project</h3>
              <p class="muted">可能是連結錯誤，或尚未同步。</p>
              <p class="mt16"><a class="btn btn-primary" href="#/">回到首頁</a></p>
            </div></div>`;
          return;
        }

        if (!Core.state.myProjectIds.includes(p.id)) {
          Core.state.myProjectIds.push(p.id);
          Core.saveLocal();
        }

        app.innerHTML = Views.projectShell(p, route.tab);
        Views.afterMountProject(p.id, route.tab);
      } else {
        app.innerHTML = Views.dashboard();
      }
    },

    /* ============================================================
       全域事件委派
       ============================================================ */
    async onGlobalClick(e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;

      const act = btn.dataset.action;
      const route = Core.parseHash();
      const projectId = route.view === 'project' ? route.projectId : '';
      const p = projectId ? Core.getProject(projectId) : null;

      /* ---------- 儀表板 ---------- */
      if (act === 'new-project') return Views.openProjectForm();
      if (act === 'edit-project') return Views.openProjectForm(btn.dataset.id);
      if (act === 'open-project') return Core.go(`#/project/${btn.dataset.id}/overview`);
      if (act === 'dash-archived') {
        const f = Core.state.ui.dashboardFilter;
        f.archived = !f.archived;
        Core.saveLocal();
        Core.render();
        return;
      }
      if (act === 'cloud-settings') return Views.openCloudSettings();
      if (act === 'theme-settings') return Views.openThemeSettings();
      if (act === 'pull-cloud') return App.pullAllCloudProjects();

      if (act === 'archive-project') {
        const target = Core.getProject(btn.dataset.id);
        if (!target) return;
        await Core.mutate(target.id, x => { x.archived = !x.archived; });
        Core.toast(target.archived ? '已封存' : '已取消封存', 'ok');
        return;
      }

      if (act === 'delete-project') {
        const target = Core.getProject(btn.dataset.id);
        if (!target) return;
        const ok = await Core.confirm({
          title: '刪除 Project',
          message: `確定要刪除「${Core.esc(target.name)}」嗎？此操作無法復原。`,
          okText: '刪除', danger: true
        });
        if (!ok) return;
        Core.state.projects = Core.state.projects.filter(x => x.id !== target.id);
        Core.state.myProjectIds = (Core.state.myProjectIds || []).filter(id => id !== target.id);
        Core.saveLocal();
        if (Cloud.enabled) {
          try { await Cloud.deleteProject(target.id); } catch {}
        }
        if (projectId === target.id) Core.go('#/');
        else Core.render();
        Core.toast('已刪除', 'ok');
        return;
      }

      /* ---------- Project 導覽 ---------- */
      if (act === 'back-dashboard') return Core.go('#/');
      if (act === 'goto-tab') {
        return Core.go(`#/project/${projectId}/${btn.dataset.tab}`);
      }
      if (act === 'share-project' && p) return Views.shareProject(p);
      if (act === 'open-search' && p) return Views.openSearchModal(p.id);
      if (act === 'toggle-quick') {
        const menu = document.getElementById('quick-menu');
        if (menu) menu.classList.toggle('hide');
        return;
      }

      if (!p) return;

      /* ---------- 住宿 ---------- */
      if (act === 'add-stay') return Views.openStayForm(projectId);
      if (act === 'edit-stay') return Views.openStayForm(projectId, btn.dataset.id);
      if (act === 'del-stay') {
        const ok = await Core.confirm({ title: '刪除住宿', message: '確定刪除這筆住宿？', danger: true });
        if (!ok) return;
        await Core.mutate(projectId, x => { x.stays = (x.stays || []).filter(s => s.id !== btn.dataset.id); });
        Core.toast('已刪除', 'ok');
        return;
      }

      /* ---------- 航班 ---------- */
      if (act === 'add-flight') return Views.openFlightForm(projectId);
      if (act === 'edit-flight') return Views.openFlightForm(projectId, btn.dataset.id);
      if (act === 'del-flight') {
        const ok = await Core.confirm({ title: '刪除航班', message: '確定刪除這筆航班？', danger: true });
        if (!ok) return;
        await Core.mutate(projectId, x => { x.flights = (x.flights || []).filter(s => s.id !== btn.dataset.id); });
        Core.toast('已刪除', 'ok');
        return;
      }

      /* ---------- 行程 ---------- */
      if (act === 'it-mode') {
        window.TP._itineraryMode = btn.dataset.mode;
        Core.render();
        return;
      }
      if (act === 'add-itinerary') return Views.openItineraryForm(projectId);
      if (act === 'ai-generate-itinerary') return Views.openAIGenerateItinerary(projectId);
      if (act === 'edit-it') return Views.openItineraryForm(projectId, btn.dataset.id);
      if (act === 'cal-add') return Views.openItineraryForm(projectId, null, btn.dataset.date);
      if (act === 'del-it') {
        const ok = await Core.confirm({ title: '刪除行程', message: '確定刪除這個行程項目？', danger: true });
        if (!ok) return;
        await Core.mutate(projectId, x => { x.itinerary = (x.itinerary || []).filter(s => s.id !== btn.dataset.id); });
        Core.toast('已刪除', 'ok');
        return;
      }

      /* ---------- 預算 ---------- */
      if (act === 'add-budget') return Views.openBudgetForm(projectId);
      if (act === 'budget-rates') return Views.openRatesForm(projectId);
      if (act === 'budget-filter-clear') {
        window.TP._budgetFilter = { category: '', dateFrom: '', dateTo: '', member: '' };
        Core.render();
        return;
      }

      /* ---------- 行李 ---------- */
      if (act === 'add-packing-list') return Views.openPackingListForm(projectId);
      if (act === 'packing-template') return Views.openPackingTemplate(projectId);
      if (act === 'packing-ai') {
        const w = await S.Weather.getForProject(p);
        const list = S.AI.generatePackingList(p, w);
        const ok = await Core.confirm({
          title: 'AI 建議行李清單',
          message: `將新增「${Core.esc(list.name)}」，共 ${list.items.length} 項。是否確認？`,
          okText: '加入清單'
        });
        if (!ok) return;
        await Core.mutate(projectId, x => {
          if (!x.packing) x.packing = [];
          x.packing.push(list);
        });
        Core.toast('已加入行李清單', 'ok');
        return;
      }
      if (act === 'del-packing-list') {
        const ok = await Core.confirm({ title: '刪除清單', message: '確定刪除這份行李清單？', danger: true });
        if (!ok) return;
        await Core.mutate(projectId, x => { x.packing = (x.packing || []).filter(l => l.id !== btn.dataset.id); });
        Core.toast('已刪除', 'ok');
        return;
      }
      if (act === 'add-pack-item') return Views.openPackItemForm(projectId, btn.dataset.listId);
      if (act === 'del-pack-item') {
        await Core.mutate(projectId, x => {
          const l = (x.packing || []).find(l => l.id === btn.dataset.listId);
          if (l) l.items = l.items.filter(i => i.id !== btn.dataset.id);
        });
        Core.toast('已刪除', 'ok');
        return;
      }

      /* ---------- 天氣 ---------- */
      if (act === 'weather-refresh') {
        S.Weather._cache.clear();
        Views.afterMountProject(projectId, 'weather');
        Core.toast('已重新整理天氣', 'ok');
        return;
      }

      /* ---------- 日誌 ---------- */
      if (act === 'add-log') return Views.openLogForm(projectId);
      if (act === 'edit-log') return Views.openLogForm(projectId, btn.dataset.id);
      if (act === 'del-log') {
        const ok = await Core.confirm({ title: '刪除日誌', message: '確定刪除這篇日誌？（同步的預算項目也會移除）', danger: true });
        if (!ok) return;
        await Core.mutate(projectId, x => {
          x.logs = (x.logs || []).filter(l => l.id !== btn.dataset.id);
          x.budgetExtra = (x.budgetExtra || []).filter(b => b.sourceLogId !== btn.dataset.id);
        });
        Core.toast('已刪除', 'ok');
        return;
      }

      /* ---------- AI ---------- */
      if (act === 'ai-suggest') {
        const input = document.getElementById('chat-input');
        if (input) {
          input.value = btn.textContent.trim();
          Views.handleAISend(projectId);
        }
        return;
      }
      if (act === 'ai-send') return Views.handleAISend(projectId);

      /* ---------- 設定 ---------- */
      if (act === 'edit-members') return Views.openMembersForm(projectId);
    },

    async onGlobalChange(e) {
      const el = e.target;
      const act = el.dataset && el.dataset.action;
      const route = Core.parseHash();
      const projectId = route.view === 'project' ? route.projectId : '';
      const p = projectId ? Core.getProject(projectId) : null;

      if (act === 'dash-tag') {
        Core.state.ui.dashboardFilter.tag = el.value;
        Core.saveLocal();
        Core.render();
        return;
      }

      if (act === 'toggle-pack' && p) {
        const listId = el.dataset.listId;
        const itemId = el.dataset.id;
        await Core.mutate(projectId, x => {
          const l = (x.packing || []).find(l => l.id === listId);
          const it = l && (l.items || []).find(i => i.id === itemId);
          if (it) it.done = el.checked;
        });
        return;
      }

      if (act === 'budget-filter-cat') { window.TP._budgetFilter.category = el.value; Core.render(); return; }
      if (act === 'budget-filter-member') { window.TP._budgetFilter.member = el.value; Core.render(); return; }
      if (act === 'budget-filter-from') { window.TP._budgetFilter.dateFrom = el.value; Core.render(); return; }
      if (act === 'budget-filter-to') { window.TP._budgetFilter.dateTo = el.value; Core.render(); return; }
    },

    onGlobalInput(e) {
      const el = e.target;
      if (el.dataset && el.dataset.action === 'dash-search') {
        Core.state.ui.dashboardFilter.query = el.value;
        const pos = el.selectionStart;
        Core.saveLocal();
        Core.queueRender();
        setTimeout(() => {
          const again = document.querySelector('[data-action="dash-search"]');
          if (again) {
            again.focus();
            try { again.setSelectionRange(pos, pos); } catch {}
          }
        }, 20);
      }
    },

    setupDragAndDrop() {
      let dragEl = null;

      document.addEventListener('dragstart', (e) => {
        const item = e.target.closest('[draggable="true"]');
        if (!item) return;
        dragEl = item;
        item.classList.add('dragging');
        try { e.dataTransfer.setData('text/plain', item.dataset.itId || item.dataset.stayId || ''); } catch {}
      });

      document.addEventListener('dragend', () => {
        if (dragEl) dragEl.classList.remove('dragging');
        dragEl = null;
      });

      document.addEventListener('dragover', (e) => {
        const target = e.target.closest('[data-it-id], [data-stay-id], .tl-item');
        if (target && dragEl && target !== dragEl) {
          e.preventDefault();
        }
      });

      document.addEventListener('drop', async (e) => {
        const target = e.target.closest('[data-it-id], [data-stay-id], .tl-item');
        if (!target || !dragEl) return;
        e.preventDefault();

        const route = Core.parseHash();
        const projectId = route.view === 'project' ? route.projectId : '';
        const p = projectId ? Core.getProject(projectId) : null;
        if (!p) return;

        const draggedItId = dragEl.dataset.itId;
        const targetItId = target.dataset.itId || target.closest('[data-it-id]')?.dataset.itId;
        if (draggedItId && targetItId && draggedItId !== targetItId) {
          const targetDate = target.closest('.day-block')?.dataset.date || target.closest('.tl-item')?.closest('.day-block')?.dataset.date;
          await Core.mutate(projectId, x => {
            const arr = x.itinerary || [];
            const fromIdx = arr.findIndex(i => i.id === draggedItId);
            const toIdx = arr.findIndex(i => i.id === targetItId);
            if (fromIdx < 0 || toIdx < 0) return;
            const [moved] = arr.splice(fromIdx, 1);
            if (targetDate) moved.date = targetDate;
            const newToIdx = arr.findIndex(i => i.id === targetItId);
            arr.splice(newToIdx, 0, moved);
          });
          return;
        }

        const draggedStayId = dragEl.dataset.stayId;
        const targetStayId = target.dataset.stayId || target.closest('[data-stay-id]')?.dataset.stayId;
        if (draggedStayId && targetStayId && draggedStayId !== targetStayId) {
          await Core.mutate(projectId, x => {
            const arr = x.stays || [];
            const fromIdx = arr.findIndex(s => s.id === draggedStayId);
            const toIdx = arr.findIndex(s => s.id === targetStayId);
            if (fromIdx < 0 || toIdx < 0) return;
            const [moved] = arr.splice(fromIdx, 1);
            arr.splice(toIdx, 0, moved);
          });
        }
      });
    }
  };

  TP.App = App;
  document.addEventListener('DOMContentLoaded', () => App.init());
})();
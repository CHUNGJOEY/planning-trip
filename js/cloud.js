(function () {
  'use strict';
  const TP = window.TP;
  const CFG_KEY = 'tp_supabase_override';

  const Cloud = {
    enabled: false,
    status: 'local',
    client: null,
    uid: null,
    _channel: null,
    _saveQueue: new Map(),
    _realtimeHandler: null,

    getInjectedConfig() {
      return window.__SUPABASE_CONFIG__ || { url: '', anonKey: '' };
    },

    getOverrideConfig() {
      try { return JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); }
      catch { return null; }
    },

    setOverrideConfig(cfg) {
      if (cfg && cfg.url && cfg.anonKey) localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
      else localStorage.removeItem(CFG_KEY);
    },

    resolveConfig() {
      const ov = Cloud.getOverrideConfig();
      if (ov && ov.url && ov.anonKey) return ov;
      const inj = Cloud.getInjectedConfig();
      if (inj && inj.url && inj.anonKey &&
          !inj.url.includes('__SUPABASE') && !inj.anonKey.includes('__SUPABASE')) {
        return inj;
      }
      return null;
    },

    async init() {
      const cfg = Cloud.resolveConfig();
      if (!cfg || !window.supabase || typeof window.supabase.createClient !== 'function') {
        Cloud.enabled = false;
        Cloud.status = 'local';
        return { mode: 'local' };
      }

      try {
        Cloud.client = window.supabase.createClient(cfg.url, cfg.anonKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });

        try {
          const { data: sessData } = await Cloud.client.auth.getSession();
          if (!sessData.session) {
            await Cloud.client.auth.signInAnonymously();
          }
          const { data: userData } = await Cloud.client.auth.getUser();
          Cloud.uid = userData.user ? userData.user.id : '';
        } catch (authErr) {
          console.warn('[Cloud] anonymous auth unavailable, continuing with anon key:', authErr);
        }

        Cloud.enabled = true;
        Cloud.status = 'ready';
        return { mode: 'cloud', uid: Cloud.uid };
      } catch (e) {
        console.warn('[Cloud] init failed, fallback local:', e);
        Cloud.enabled = false;
        Cloud.status = 'error';
        return { mode: 'local', error: e.message };
      }
    },

    rowToProject(row) {
      if (!row) return null;
      const data = Object.assign({}, row.data || {});
      data.id = row.id;
      data.name = row.name || data.name || '未命名';
      data.destination = row.destination || data.destination || '';
      data.startDate = row.start_date || data.startDate || '';
      data.endDate = row.end_date || data.endDate || '';
      data.archived = Boolean(row.archived);
      data.ownerId = row.owner_id || data.ownerId || '';
      data.updatedAt = Number(row.updated_at || data.updatedAt || 0);
      return TP.Core.normalizeProject(data);
    },

    projectToRow(project) {
      return {
        id: project.id,
        name: project.name || '未命名',
        destination: project.destination || '',
        start_date: project.startDate || null,
        end_date: project.endDate || null,
        archived: Boolean(project.archived),
        owner_id: project.ownerId || Cloud.uid || '',
        updated_at: Number(project.updatedAt || Date.now()),
        data: project
      };
    },

    async saveProject(project) {
      if (!Cloud.enabled || !Cloud.client) return;
      Cloud.status = 'syncing';
      try {
        const row = Cloud.projectToRow(project);
        const { error } = await Cloud.client.from('projects').upsert(row, { onConflict: 'id' });
        if (error) throw error;
        Cloud.status = 'ready';
      } catch (e) {
        Cloud.status = 'error';
        throw e;
      }
    },

    async fetchProject(id) {
      if (!Cloud.enabled || !Cloud.client) return null;
      const { data, error } = await Cloud.client.from('projects').select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      return data ? Cloud.rowToProject(data) : null;
    },

    async fetchProjectsByIds(ids) {
      if (!Cloud.enabled || !Cloud.client || !ids || !ids.length) return [];
      const out = [];
      for (let i = 0; i < ids.length; i += 40) {
        const chunk = ids.slice(i, i + 40);
        const { data, error } = await Cloud.client.from('projects').select('*').in('id', chunk);
        if (error) throw error;
        (data || []).forEach(row => out.push(Cloud.rowToProject(row)));
      }
      return out;
    },

    async fetchAllProjects() {
      if (!Cloud.enabled || !Cloud.client) return [];
      const { data, error } = await Cloud.client.from('projects').select('*').order('updated_at', { ascending: false }).limit(200);
      if (error) throw error;
      return (data || []).map(row => Cloud.rowToProject(row));
    },

    async deleteProject(id) {
      if (!Cloud.enabled || !Cloud.client) return;
      const { error } = await Cloud.client.from('projects').delete().eq('id', id);
      if (error) throw error;
    },

    subscribeAll(onProjectChange, onDelete) {
      if (!Cloud.enabled || !Cloud.client) return;
      if (Cloud._channel) {
        try { Cloud.client.removeChannel(Cloud._channel); } catch {}
      }
      Cloud._channel = Cloud.client
        .channel('travel-planner-projects')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = payload.old && payload.old.id;
            if (oldId && onDelete) onDelete(oldId);
          } else if (payload.new) {
            const p = Cloud.rowToProject(payload.new);
            if (p && onProjectChange) onProjectChange(p);
          }
        })
        .subscribe();
    },

    subscribeProject(projectId, onProjectChange, onDelete) {
      if (!Cloud.enabled || !Cloud.client) return;
      if (Cloud._channel) {
        try { Cloud.client.removeChannel(Cloud._channel); } catch {}
      }
      Cloud._channel = Cloud.client
        .channel('travel-planner-project-' + projectId)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'projects',
          filter: `id=eq.${projectId}`
        }, (payload) => {
          if (payload.eventType === 'DELETE') {
            if (onDelete) onDelete(projectId);
          } else if (payload.new) {
            const p = Cloud.rowToProject(payload.new);
            if (p && onProjectChange) onProjectChange(p);
          }
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') Cloud.status = 'ready';
        });
    }
  };

  TP.Cloud = Cloud;
})();
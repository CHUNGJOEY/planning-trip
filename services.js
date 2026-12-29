(function () {
  'use strict';
  const TP = window.TP;
  const Core = TP.Core;
  const DATA = TP.DATA;

  const Services = {
    Budget: {
      getRates(project) {
        return Object.assign({}, DATA.DEFAULT_RATES, project.rates || {});
      },

      toBase(amount, currency, project) {
        const base = project.currency || 'TWD';
        return Core.convert(amount, currency || base, base, Services.Budget.getRates(project));
      },

      collect(project) {
        const base = project.currency || 'TWD';
        const items = [];

        (project.stays || []).forEach(s => {
          if (s.excludeBudget) return;
          const c = s.currency || base;
          const hasActual = s.actualPrice !== '' && s.actualPrice != null;
          items.push({
            id: `stay_${s.id}`,
            source: 'stay',
            sourceId: s.id,
            title: s.name || '住宿',
            category: 'stay',
            date: s.checkIn || project.startDate,
            currency: c,
            budget: Number(s.price || 0),
            actual: hasActual ? Number(s.actualPrice) : null,
            budgetBase: Services.Budget.toBase(s.price || 0, c, project),
            actualBase: hasActual ? Services.Budget.toBase(s.actualPrice, c, project) : null,
            payer: s.payer || '',
            participants: s.participants || [],
            note: s.platform ? `平台：${s.platform}` : ''
          });
        });

        (project.flights || []).forEach(f => {
          if (f.excludeBudget) return;
          const c = f.currency || base;
          const hasActual = f.actualPrice !== '' && f.actualPrice != null;
          items.push({
            id: `flight_${f.id}`,
            source: 'flight',
            sourceId: f.id,
            title: `${f.airline || ''} ${f.flightNo || '航班'}`.trim(),
            category: 'transport',
            date: f.departDate || project.startDate,
            currency: c,
            budget: Number(f.price || 0),
            actual: hasActual ? Number(f.actualPrice) : null,
            budgetBase: Services.Budget.toBase(f.price || 0, c, project),
            actualBase: hasActual ? Services.Budget.toBase(f.actualPrice, c, project) : null,
            payer: f.payer || '',
            participants: f.participants || [],
            note: f.segment === 'outbound' ? '去程' : f.segment === 'return' ? '回程' : '轉機'
          });
        });

        (project.itinerary || []).forEach(it => {
          const t = DATA.ITEM_TYPES.find(x => x.key === it.type) || DATA.ITEM_TYPES[0];
          const c = it.currency || base;
          const budgetVal = Number(it.budget || 0);
          const hasActual = it.actual !== '' && it.actual != null;
          const actualVal = hasActual ? Number(it.actual) : null;
          if (!budgetVal && !hasActual) return;
          items.push({
            id: `it_${it.id}`,
            source: 'itinerary',
            sourceId: it.id,
            title: it.name || t.label,
            category: t.category,
            date: it.date,
            currency: c,
            budget: budgetVal,
            actual: actualVal,
            budgetBase: Services.Budget.toBase(budgetVal, c, project),
            actualBase: hasActual ? Services.Budget.toBase(actualVal, c, project) : null,
            payer: it.payer || '',
            participants: it.participants || [],
            note: it.address || ''
          });
        });

        (project.budgetExtra || []).forEach(e => {
          const c = e.currency || base;
          const isActual = e.actual !== false;
          items.push({
            id: `extra_${e.id}`,
            source: e.sourceLogId ? 'log' : 'manual',
            sourceId: e.id,
            title: e.title || '額外消費',
            category: e.category || 'other',
            date: e.date || project.startDate,
            currency: c,
            budget: isActual ? 0 : Number(e.amount || 0),
            actual: isActual ? Number(e.amount || 0) : null,
            budgetBase: isActual ? 0 : Services.Budget.toBase(e.amount || 0, c, project),
            actualBase: isActual ? Services.Budget.toBase(e.amount || 0, c, project) : null,
            payer: e.payer || '',
            participants: e.participants || [],
            note: e.note || ''
          });
        });

        return items;
      },

      summary(project, filters = {}) {
        let items = Services.Budget.collect(project);
        if (filters.category) items = items.filter(i => i.category === filters.category);
        if (filters.dateFrom) items = items.filter(i => (i.date || '') >= filters.dateFrom);
        if (filters.dateTo) items = items.filter(i => (i.date || '') <= filters.dateTo);
        if (filters.member) items = items.filter(i => i.payer === filters.member);

        const totalBudget = Number(project.totalBudget || 0);
        const estTotal = items.reduce((s, i) => s + (i.budgetBase || 0), 0);
        const actTotal = items.reduce((s, i) => s + (i.actualBase != null ? i.actualBase : 0), 0);
        const usedTotal = actTotal > 0 ? actTotal : estTotal;
        const remaining = totalBudget - usedTotal;

        const byCategory = DATA.CATEGORIES.map(cat => {
          const list = items.filter(i => i.category === cat.key);
          const est = list.reduce((s, i) => s + (i.budgetBase || 0), 0);
          const act = list.reduce((s, i) => s + (i.actualBase || 0), 0);
          return {
            key: cat.key,
            label: cat.label,
            color: cat.color,
            est,
            act,
            total: act > 0 ? act + est : est,
            count: list.length
          };
        }).filter(c => c.count > 0 || c.est > 0 || c.act > 0);

        return {
          items,
          totalBudget,
          estTotal,
          actTotal,
          usedTotal,
          remaining,
          byCategory,
          baseCurrency: project.currency || 'TWD'
        };
      },

      settlement(project) {
        const items = Services.Budget.collect(project);
        const people = Services.Members.list(project);
        const paid = {};
        const share = {};
        people.forEach(p => { paid[p] = 0; share[p] = 0; });

        items.forEach(i => {
          const amount = i.actualBase != null ? i.actualBase : i.budgetBase;
          if (!amount) return;
          const payer = i.payer || people[0] || '未指定';
          if (!(payer in paid)) paid[payer] = 0;
          paid[payer] += amount;

          const parts = (i.participants && i.participants.length) ? i.participants : people;
          if (parts.length) {
            const per = amount / parts.length;
            parts.forEach(p => {
              if (!(p in share)) share[p] = 0;
              share[p] += per;
            });
          }
        });

        const names = Array.from(new Set([...Object.keys(paid), ...Object.keys(share)]));
        return names.map(name => ({
          name,
          paid: paid[name] || 0,
          share: share[name] || 0,
          balance: (paid[name] || 0) - (share[name] || 0)
        })).sort((a, b) => b.balance - a.balance);
      }
    },

    Members: {
      list(project) {
        if (project.members && project.members.length) return project.members;
        const n = Math.max(1, Number(project.travelers || 1));
        return Array.from({ length: n }, (_, i) => `成員${i + 1}`);
      }
    },

    Packing: {
      progress(project) {
        let total = 0, done = 0;
        (project.packing || []).forEach(l => {
          (l.items || []).forEach(it => {
            total++;
            if (it.done) done++;
          });
        });
        return { total, done, percent: total ? Math.round(done / total * 100) : 0 };
      },

      listProgress(list) {
        const items = list.items || [];
        const done = items.filter(i => i.done).length;
        return { total: items.length, done, percent: items.length ? Math.round(done / items.length * 100) : 0 };
      },

      createFromTemplate(templateKey) {
        const tpl = DATA.PACKING_TEMPLATES[templateKey];
        if (!tpl) return null;
        return {
          id: Core.uid('pl'),
          name: tpl.name,
          items: tpl.items.map(it => ({
            id: Core.uid('pi'),
            name: it.name,
            qty: it.qty || 1,
            category: it.category || '其他',
            owner: '',
            note: '',
            done: false
          }))
        };
      }
    },

    Weather: {
      _cache: new Map(),

      async fetchJSON(url, timeout = 9000) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeout);
        try {
          const res = await fetch(url, { signal: ctrl.signal });
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return await res.json();
        } finally {
          clearTimeout(timer);
        }
      },

      matchKB(destination) {
        const q = String(destination || '').toLowerCase();
        for (const kb of DATA.DESTINATION_KB) {
          for (const k of kb.keys) {
            if (q.includes(k.toLowerCase())) return kb;
          }
        }
        return null;
      },

      async geocode(destination) {
        const kb = Services.Weather.matchKB(destination);
        if (kb) return { name: kb.name, lat: kb.lat, lon: kb.lon, kb };
        try {
          const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(destination)}&count=1&language=zh&format=json`;
          const data = await Services.Weather.fetchJSON(url);
          const r = data.results && data.results[0];
          if (r) return { name: r.name, lat: r.latitude, lon: r.longitude, kb: null };
        } catch {}
        return null;
      },

      historicalDays(kb, start, end) {
        const dates = Core.eachDate(start, end);
        return dates.map(d => {
          const month = new Date(d + 'T00:00:00').getMonth();
          const c = kb.climate[month] || [25, 18, 30];
          return {
            date: d,
            code: 2,
            icon: '⛅',
            label: '歷史氣候參考',
            max: c[0],
            min: c[1],
            apparentMax: c[0] + 1,
            apparentMin: c[1] - 1,
            pop: c[2],
            humidity: 65,
            wind: 12,
            uv: 6
          };
        });
      },

      async getForProject(project) {
        const start = project.startDate;
        const end = project.endDate;
        if (!project.destination || !start || !end) {
          return { mode: 'none', days: [], note: '請先設定目的地與旅行日期。' };
        }
        const cacheKey = `${project.destination}|${start}|${end}`;
        if (Services.Weather._cache.has(cacheKey)) {
          return Services.Weather._cache.get(cacheKey);
        }

        const today = Core.todayISO();
        const maxForecastDate = Core.addDays(today, 15);
        const geo = await Services.Weather.geocode(project.destination);

        if (geo && end <= ßmaxForecastDate) {
          try {
            const url = `https://api.open-meteo.com/v1/forecast?latitude=${geo.lat}&longitude=${geo.lon}` +
              `&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,` +
              `precipitation_probability_max,relative_humidity_2m_mean,wind_speed_10m_max,uv_index_max` +
	      `&temperature_unit=fahrenheit` +
              `&timezone=auto&start_date=${start}&end_date=${end}`;
            const data = await Services.Weather.fetchJSON(url);
            const d = data.daily;
            if (d && d.time && d.time.length) {
              const days = d.time.map((date, i) => {
                const code = d.weather_code ? d.weather_code[i] : 2;
                const wc = DATA.WEATHER_CODES[code] || { icon: '⛅', label: '多雲' };
                return {
                  date,
                  code,
                  icon: wc.icon,
                  label: wc.label,
                  max: d.temperature_2m_max ? d.temperature_2m_max[i] : null,
                  min: d.temperature_2m_min ? d.temperature_2m_min[i] : null,
                  apparentMax: d.apparent_temperature_max ? d.apparent_temperature_max[i] : null,
                  apparentMin: d.apparent_temperature_min ? d.apparent_temperature_min[i] : null,
                  pop: d.precipitation_probability_max ? d.precipitation_probability_max[i] : 0,
                  humidity: d.relative_humidity_2m_mean ? d.relative_humidity_2m_mean[i] : null,
                  wind: d.wind_speed_10m_max ? d.wind_speed_10m_max[i] : null,
                  uv: d.uv_index_max ? d.uv_index_max[i] : null
                };
              });
              const result = {
                mode: 'forecast',
                days,
                note: `即時天氣預報（Open-Meteo，${geo.name}）`
              };
              Services.Weather._cache.set(cacheKey, result);
              return result;
            }
          } catch {}
        }

        const kb = geo && geo.kb ? geo.kb : Services.Weather.matchKB(project.destination);
        if (kb) {
          const days = Services.Weather.historicalDays(kb, start, end);
          const result = {
            mode: 'climate',
            days,
            note: '所選日期超出天氣 API 可預測範圍（約 16 天內），以下為歷史氣候參考，並非即時天氣預報。'
          };
          Services.Weather._cache.set(cacheKey, result);
          return result;
        }

        return {
          mode: 'none',
          days: [],
          note: '目前無法取得該目的地的天氣資料，請稍後重試或手動參考氣象網站。'
        };
      },

      outfitAdvice(day) {
        if (!day) return null;
        const max = day.max != null ? day.max : 25;
        const min = day.min != null ? day.min : 18;
        const pop = Number(day.pop || 0);
        const uv = Number(day.uv || 5);
        return {
          top: max >= 28 ? '短袖排汗上衣、透氣材質' : max >= 22 ? '短袖或薄長袖（洋蔥式穿法）' : max >= 16 ? '長袖上衣＋薄毛衣' : '保暖內搭＋厚長袖',
          bottom: max >= 25 ? '輕薄長褲或短褲' : max >= 15 ? '長褲、牛仔褲' : '保暖長褲',
          outer: min >= 22 ? '不需外套，備薄襯衫防曬' : min >= 14 ? '薄外套或風衣' : min >= 8 ? '保暖外套、針織衫' : '羽絨或厚外套、圍巾',
          shoes: pop >= 50 ? '防水／防滑鞋' : '好走的運動鞋或休閒鞋',
          rain: pop >= 50 ? '摺疊傘或輕便雨衣必備' : pop >= 30 ? '建議帶摺疊傘備用' : '雨具可免，仍建議看當天預報',
          sun: uv >= 7 ? '高係數防曬、帽子、太陽眼鏡' : uv >= 4 ? '基本防曬、帽子' : '防曬需求低',
          other: [
            day.humidity >= 75 ? '濕度較高，注意透氣與換洗衣物' : '',
            day.wind >= 30 ? '風勢較強，帽子與輕薄外套注意' : ''
          ].filter(Boolean).join('；') || '無特別注意事項'
        };
      }
    },

    AI: {
      matchDestination(dest) {
        return Services.Weather.matchKB(dest) || {
          name: dest || '目的地',
          spots: [],
          transportTips: ['交通班次與票價需要核實']
        };
      },

      estimateMealCost(project, kind) {
        const base = Number(project.totalBudget || 0);
        const days = Math.max(1, Core.daysBetween(project.startDate, project.endDate) + 1);
        const perDay = base ? base / days : 1200;
        if (kind === 'lunch') return Math.round(Math.min(800, Math.max(200, perDay * 0.12)));
        if (kind === 'dinner') return Math.round(Math.min(1500, Math.max(300, perDay * 0.2)));
        return Math.round(Math.min(400, Math.max(80, perDay * 0.06)));
      },

      addMinutes(t, mins) {
        const [h, m] = t.split(':').map(Number);
        const total = h * 60 + m + mins;
        const hh = Math.floor((total % 1440) / 60);
        const mm = total % 60;
        return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      },

      generateDraft(project, params) {
        const kb = Services.AI.matchDestination(params.destination || project.destination);
        const dates = Core.eachDate(params.startDate || project.startDate, params.endDate || project.endDate);
        const currency = project.currency || 'TWD';
        const dayStart = params.dayStart || '09:00';
        const dayEnd = params.dayEnd || '20:00';
        const density = params.density || 'normal';
        const transport = params.transport || '大眾運輸';
        const dislikes = (params.dislikes || '').toLowerCase();

        let spots = (kb.spots || []).filter(s => {
          if (dislikes && (s.name + (s.note || '')).toLowerCase().includes(dislikes)) return false;
          return true;
        });

        const attractions = spots.filter(s => s.type === 'attraction');
        const foods = spots.filter(s => s.type === 'food');
        const shoppings = spots.filter(s => s.type === 'shopping');

        const fallbackAttr = [
          { name: `${kb.name}市區散步`, type: 'attraction', cost: 0, note: '依體力調整；資訊需要核實' },
          { name: `${kb.name}地標景點`, type: 'attraction', cost: 500, note: '開放時間與票價需要核實' }
        ];
        const fallbackFood = [
          { name: `${kb.name}當地小吃`, type: 'food', cost: 400, note: '價格與營業時間需要核實' },
          { name: `${kb.name}人氣餐廳`, type: 'food', cost: 900, note: '評價與價格需要核實' }
        ];
        const fallbackShop = [
          { name: `${kb.name}商店街`, type: 'shopping', cost: 1500, note: '營業時間需要核實' }
        ];

        const A = attractions.length ? attractions : fallbackAttr;
        const F = foods.length ? foods : fallbackFood;
        const SH = shoppings.length ? shoppings : fallbackShop;

        const itemsPerDay = density === 'dense' ? 5 : density === 'relaxed' ? 2 : 3;
        let ai = 0, fi = 0, si = 0;
        const days = [];

        dates.forEach((date, di) => {
          const items = [];
          let cursor = dayStart;

          const push = (type, name, start, dur, cost, note, extra = {}) => {
            const end = Services.AI.addMinutes(start, dur);
            items.push({
              id: Core.uid('it'),
              date,
              startTime: start,
              endTime: end,
              duration: dur,
              type,
              name,
              address: extra.address || '',
              transportMode: transport,
              budget: cost,
              actual: '',
              currency,
              description: note,
              tags: Core.parseTags(params.preferences || '').slice(0, 2),
              booking: extra.booking || '',
              notes: 'AI 草稿：價格、營業時間、交通班次需要核實',
              needsVerify: true,
              source: extra.source || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`,
              ...extra
            });
            return end;
          };

          if (itemsPerDay >= 2) {
            const a1 = A[ai++ % A.length];
            cursor = push('attraction', a1.name, cursor, 120, Number(a1.cost || 0), a1.note || '需要核實', { source: a1.source });
            cursor = Services.AI.addMinutes(cursor, 20);
          }

          if (itemsPerDay >= 2) {
            const f1 = F[fi++ % F.length];
            const lunchStart = cursor >= '12:00' ? cursor : '12:00';
            cursor = push('food', f1.name, lunchStart, 75, Services.AI.estimateMealCost(project, 'lunch'), f1.note || '價格與營業時間需要核實');
          }

          if (itemsPerDay >= 3) {
            if (di % 2 === 0) {
              const s1 = SH[si++ % SH.length];
              cursor = push('shopping', s1.name, Services.AI.addMinutes(cursor, 15), 110, Number(s1.cost || 0), s1.note || '營業時間需要核實');
            } else {
              const a2 = A[ai++ % A.length];
              cursor = push('attraction', a2.name, Services.AI.addMinutes(cursor, 15), 110, Number(a2.cost || 0), a2.note || '需要核實', { source: a2.source });
            }
          }

          if (itemsPerDay >= 5) {
            const a3 = A[ai++ % A.length];
            cursor = push('attraction', a3.name, Services.AI.addMinutes(cursor, 15), 90, Number(a3.cost || 0), a3.note || '需要核實', { source: a3.source });
          }

          if (itemsPerDay >= 4) {
            cursor = push('transport', `${transport}移動`, Services.AI.addMinutes(cursor, 10), 35, 150, '實際路線、班次與費用需要核實', {
              transportMode: transport,
              fromPlace: '上一站',
              toPlace: '下一站',
              routeDetail: `建議使用 ${transport}；班次與轉乘資訊需要核實`
            });
          }

          if (itemsPerDay >= 2) {
            const f2 = F[fi++ % F.length];
            const dinnerStart = cursor >= '18:00' ? cursor : '18:00';
            cursor = push('food', f2.name, dinnerStart, 80, Services.AI.estimateMealCost(project, 'dinner'), f2.note || '建議預約；價格需要核實');
          }

          days.push({
            date,
            items: items.filter(it => it.startTime <= dayEnd)
          });
        });

        return {
          id: Core.uid('draft'),
          params,
          kbName: kb.name,
          transportTips: kb.transportTips || [],
          days
        };
      },

      regenerateDay(draft, dayIdx, mode) {
        const day = draft.days[dayIdx];
        if (!day) return draft;
        if (mode === 'normal') {
          const fresh = Services.AI.generateDraft(
            { totalBudget: draft.params.budget || 0, startDate: draft.days[0].date, endDate: draft.days[draft.days.length - 1].date, destination: draft.params.destination, currency: draft.params.currency || 'TWD' },
            draft.params
          );
          draft.days[dayIdx] = fresh.days[dayIdx] || day;
          return draft;
        }
        const factor = mode === 'cheaper' ? 0.6 : mode === 'less-walk' ? 0.8 : 1.15;
        let items = day.items.map(it => ({
          ...it,
          budget: Math.round(Number(it.budget || 0) * factor),
          notes: `已依「${mode}」調整；價格與時間需要核實`
        }));
        if (mode === 'less-walk') {
          items = items.filter((it, idx) => idx % 2 === 0 || it.type === 'food');
        }
        if (mode === 'denser') {
          items.push({
            id: Core.uid('it'),
            date: day.date,
            startTime: '19:30',
            endTime: '20:30',
            duration: 60,
            type: 'attraction',
            name: '夜間散步／自由活動',
            address: '',
            transportMode: draft.params.transport || '大眾運輸',
            budget: 0,
            actual: '',
            currency: draft.params.currency || 'TWD',
            description: '依當天體力決定；資訊需要核實',
            tags: ['彈性'],
            notes: 'AI 草稿：需要核實',
            needsVerify: true
          });
        }
        day.items = items;
        return draft;
      },

      generatePackingList(project, weather) {
        const days = Math.max(1, Core.daysBetween(project.startDate, project.endDate) + 1);
        const wDays = (weather && weather.days) || [];
        const maxT = wDays.length ? Math.max(...wDays.map(d => Number(d.max || 20))) : 22;
        const minT = wDays.length ? Math.min(...wDays.map(d => Number(d.min || 15))) : 15;
        const rainy = wDays.some(d => Number(d.pop || 0) >= 50);

        const items = [
          { name: '護照／身分證', category: '證件', qty: 1 },
          { name: '電子機票／訂位代號', category: '證件', qty: 1 },
          { name: '信用卡／現金', category: '證件', qty: 1 },
          { name: `上衣（約 ${Math.max(2, Math.ceil(days / 2))} 件）`, category: '衣物', qty: Math.max(2, Math.ceil(days / 2)) },
          { name: `內衣褲／襪子（約 ${days} 套）`, category: '衣物', qty: days },
          { name: '手機＋充電線', category: '電子產品', qty: 1 },
          { name: '行動電源', category: '電子產品', qty: 1 },
          { name: '常備藥物', category: '藥物', qty: 1 }
        ];
        if (minT <= 15) items.push({ name: '保暖外套', category: '衣物', qty: 1 });
        if (maxT >= 28) items.push({ name: '透氣短袖衣物', category: '衣物', qty: Math.ceil(days / 2) });
        if (rainy) items.push({ name: '摺疊傘／輕便雨衣', category: '其他', qty: 1 });
        if (maxT >= 26) items.push({ name: '防曬乳／帽子', category: '其他', qty: 1 });
        items.push({ name: '轉接插頭', category: '電子產品', qty: 1 });

        return {
          id: Core.uid('pl'),
          name: `${project.destination || '旅遊'} AI 建議清單`,
          items: items.map(it => ({
            id: Core.uid('pi'),
            name: it.name,
            qty: it.qty,
            category: it.category,
            owner: '',
            note: 'AI 建議，請依個人需求調整',
            done: false
          }))
        };
      },

      async chat(project, message) {
        const text = String(message || '').trim();
        const today = Core.todayISO();
        const tomorrow = Core.addDays(today, 1);
        const dates = Core.eachDate(project.startDate, project.endDate);

        if (/明天|明日/.test(text)) {
          const items = (project.itinerary || []).filter(i => i.date === tomorrow)
            .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
          return {
            reply: items.length
              ? `明天（${tomorrow}）行程：\n` + items.map(i => `• ${i.startTime || ''}–${i.endTime || ''} ${i.name}（${(DATA.ITEM_TYPES.find(t => t.key === i.type) || {}).label || i.type}）`).join('\n')
              : `明天（${tomorrow}）目前沒有安排行程。`
          };
        }

        if (/預算|花費|剩多少/.test(text)) {
          const sum = Services.Budget.summary(project);
          const cur = project.currency || 'TWD';
          return {
            reply: `總預算：${Core.fmtMoney(sum.totalBudget, cur)}\n預計：${Core.fmtMoney(sum.estTotal, cur)}\n實際：${Core.fmtMoney(sum.actTotal, cur)}\n剩餘：${Core.fmtMoney(sum.remaining, cur)}`
          };
        }

        if (/密集|太趕|太鬆/.test(text)) {
          const counts = dates.map(d => ({
            date: d,
            count: (project.itinerary || []).filter(i => i.date === d).length
          })).sort((a, b) => b.count - a.count);
          const avg = counts.reduce((s, c) => s + c.count, 0) / Math.max(1, counts.length);
          const busy = counts[0];
          return {
            reply: busy && busy.count > avg + 1
              ? `${busy.date} 最密集（${busy.count} 項），平均每天 ${avg.toFixed(1)} 項。建議把部分項目移到較空的日子。`
              : `目前行程平均每天 ${avg.toFixed(1)} 項，分布平均。`
          };
        }

        if (/下雨|雨天/.test(text)) {
          const w = await Services.Weather.getForProject(project);
          const rainy = (w.days || []).filter(d => Number(d.pop || 0) >= 50);
          return {
            reply: rainy.length
              ? `降雨機率較高：${rainy.map(d => d.date + '（' + d.pop + '%）').join('、')}。建議改室內備案、帶雨具並預留交通時間。`
              : '目前沒有明顯高降雨機率的日子；若臨時下雨可改室內博物館、商場或咖啡廳。'
          };
        }

        if (/加入.*餐廳|加一間餐廳|餐廳/.test(text)) {
          const nameMatch = text.match(/(?:加入|加)\s*([^\s，,。]+)/);
          const name = nameMatch ? nameMatch[1].replace(/餐廳$/, '') + '餐廳' : `${project.destination || ''}推薦餐廳`;
          const date = dates[0] || today;
          const proposal = {
            action: 'addItineraryItem',
            item: {
              id: Core.uid('it'),
              date,
              startTime: '18:30',
              endTime: '19:45',
              duration: 75,
              type: 'food',
              name,
              address: '',
              transportMode: '大眾運輸',
              budget: 800,
              actual: '',
              currency: project.currency || 'TWD',
              description: 'AI 助手提議加入；價格、營業時間與評價需要核實',
              tags: ['AI 加入'],
              notes: '需要核實',
              needsVerify: true
            }
          };
          return {
            reply: `我準備新增餐廳行程：${date} 18:30「${name}」（需要核實價格與營業時間）。請確認是否加入。`,
            proposal
          };
        }

        if (/行李清單|生成行李/.test(text)) {
          const w = await Services.Weather.getForProject(project);
          const list = Services.AI.generatePackingList(project, w);
          return {
            reply: `已生成建議行李清單「${list.name}」，共 ${list.items.length} 項（天氣依據：${w.mode === 'forecast' ? '即時預報' : '歷史氣候參考'}）。請確認是否加入。`,
            proposal: { action: 'addPackingList', list }
          };
        }

        return {
          reply: `我可以查詢行程、預算、天氣，或提議新增餐廳、生成行李清單。試試：「明天有甚麼行程？」「預算還剩多少？」「哪一天的行程太密集？」「下雨時可以怎樣調整？」「幫我加入一間餐廳」「幫我生成行李清單」。`
        };
      }
    },

    Search: {
      search(project, query, filters = {}) {
        const q = String(query || '').trim().toLowerCase();
        const out = [];
        const match = (s) => !q || String(s || '').toLowerCase().includes(q);
        const inDate = (d) => {
          if (filters.dateFrom && (!d || d < filters.dateFrom)) return false;
          if (filters.dateTo && (!d || d > filters.dateTo)) return false;
          return true;
        };
        const inBudget = (v) => {
          const n = Number(v || 0);
          if (filters.budgetMin !== '' && filters.budgetMin != null && n < Number(filters.budgetMin)) return false;
          if (filters.budgetMax !== '' && filters.budgetMax != null && n > Number(filters.budgetMax)) return false;
          return true;
        };
        const tagOk = (tags) => {
          if (!filters.tag) return true;
          return (tags || []).includes(filters.tag);
        };
        const typeOk = (kind) => {
          if (!filters.type) return true;
          return filters.type === kind;
        };
        const memberOk = (payer, participants) => {
          if (!filters.member) return true;
          if (payer === filters.member) return true;
          return (participants || []).includes(filters.member);
        };

        if (typeOk('stays')) {
          (project.stays || []).forEach(s => {
            if (match(s.name) || match(s.address) || match(s.notes)) {
              if (inDate(s.checkIn) && inBudget(s.price) && tagOk(s.tags) && memberOk(s.payer, s.participants)) {
                out.push({
                  kind: 'stays', kindLabel: '住宿', icon: '🏨',
                  title: s.name || '住宿',
                  sub: `${s.checkIn || ''} · ${Core.fmtMoney(s.price, s.currency || project.currency)}`,
                  date: s.checkIn
                });
              }
            }
          });
        }

        if (typeOk('flights')) {
          (project.flights || []).forEach(f => {
            if (match(f.airline) || match(f.flightNo) || match(f.fromAirport) || match(f.toAirport)) {
              if (inDate(f.departDate) && inBudget(f.price) && memberOk(f.payer, f.participants)) {
                out.push({
                  kind: 'flights', kindLabel: '航班', icon: '✈️',
                  title: `${f.airline || ''} ${f.flightNo || ''}`,
                  sub: `${f.fromAirport || ''} → ${f.toAirport || ''} · ${f.departDate || ''}`,
                  date: f.departDate
                });
              }
            }
          });
        }

        if (typeOk('itinerary')) {
          (project.itinerary || []).forEach(it => {
            if (match(it.name) || match(it.address) || match(it.description) || match(it.notes)) {
              if (inDate(it.date) && inBudget(it.budget) && tagOk(it.tags) && memberOk(it.payer, it.participants)) {
                const t = DATA.ITEM_TYPES.find(x => x.key === it.type) || { label: '行程', icon: '📍' };
                out.push({
                  kind: 'itinerary', kindLabel: t.label, icon: t.icon,
                  title: it.name || '行程',
                  sub: `${it.date || ''} ${it.startTime || ''} · ${it.address || ''}`,
                  date: it.date
                });
              }
            }
          });
        }

        if (typeOk('packing')) {
          (project.packing || []).forEach(l => {
            (l.items || []).forEach(it => {
              if (match(it.name) || match(it.note) || match(it.owner)) {
                out.push({
                  kind: 'packing', kindLabel: '行李', icon: '🧳',
                  title: it.name,
                  sub: `${l.name} · ${it.category || ''}${it.owner ? ' · ' + it.owner : ''}`,
                  date: ''
                });
              }
            });
          });
        }

        if (typeOk('logs')) {
          (project.logs || []).forEach(lg => {
            if (match(lg.text) || match(lg.place) || match(lg.food) || match((lg.tags || []).join(' '))) {
              if (inDate(lg.date) && inBudget(lg.amount) && tagOk(lg.tags) && memberOk(lg.payer, lg.participants)) {
                out.push({
                  kind: 'logs', kindLabel: '日誌', icon: '📓',
                  title: `${lg.date || ''} ${lg.place || '旅遊日誌'}`,
                  sub: (lg.text || '').slice(0, 60),
                  date: lg.date
                });
              }
            }
          });
        }

        return out;
      }
    }
  };

  TP.Services = Services;
})();
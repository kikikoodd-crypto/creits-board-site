/* Read-only browser adapter for a single authenticated snapshot generation. */
(() => {
  'use strict';
  window.REITS_READONLY = true;
  // Date-only arithmetic is in UTC, independent of DST in the reader's time zone.
  const dayMs = 86400000;
  const addDays = (s, days) => new Date(Date.parse(s) + days * dayMs).toISOString().slice(0, 10);
  const daysBetween = (a, b) => (Date.parse(a) - Date.parse(b)) / dayMs;
  function checkDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s.startsWith('0000') ||
        !Number.isFinite(Date.parse(s)) || addDays(s, 0) !== s) throw Error('日期应为 YYYY-MM-DD');
  }

  // Python round() and toFixed() differ at exact ties (e.g. 1/64 at five places).
  function rounded(x, places) {
    const twice = x * 2 ** (places + 1);
    if (Number.isInteger(twice) && twice % 2) {
      const scale = 10 ** places, floor = Math.floor(x * scale);
      return (floor + Math.abs(floor % 2)) / scale;
    }
    return +x.toFixed(places);
  }

  function lifecycle(row, today) {
    const total = row.current_total_shares_yi, schedule = row.unlock_schedule;
    const pending = schedule.filter(e => e.date > today);
    const released = schedule.filter(e => !e.estimated && row.weekly_date < e.date && e.date <= today);
    const shares = rows => rows.reduce((sum, e) => sum + e.shares_yi, 0);
    const floating = Math.min(total, (row.weekly_float ?? row.float_shares_yi) + shares(released));
    const next = pending.map(e => e.date).sort()[0] || null;
    const amount = next ? shares(pending.filter(e => e.date === next)) : null;
    const scheduled = total && schedule.length ? shares(pending) * 100 / total : null;
    const locked = total ? Math.max(0, 100 * (1 - floating / total)) : null;
    return {
      float_shares_yi:floating,
      remaining_tenor_years:row.maturity_date ? rounded(daysBetween(row.maturity_date, today) / 365.25, 2) : null,
      next_unlock_date:next, next_unlock_days:next ? daysBetween(next, today) : null,
      next_unlock_shares_yi:amount, next_unlock_float_impact_pct:amount && floating ? 100 * amount / floating : null,
      locked_pct:locked, scheduled_locked_pct:scheduled,
      check_unlock:locked == null || (scheduled == null ? locked > .001 :
        Math.abs(locked - scheduled) > 2 || (row.dm_asof >= row.weekly_date && Math.abs(row.dm_locked_pct - scheduled) > 2))
    };
  }

  function mean(values) {
    // Compensated summation, excluding the same missing observations as fmean().
    let sum = 0, correction = 0, count = 0;
    for (const x of values) {
      if (x == null) continue;
      const next = sum + x;
      correction += Math.abs(sum) >= Math.abs(x) ? (sum - next) + x : (x - next) + sum;
      sum = next;
      count++;
    }
    return count ? (sum + correction) / count : null;
  }

  function indexStats(dates, values, ids, end, rf) {
    let high = ids[0], low = high, maxDD = 0;
    const moves = [];
    for (let j = 1; j < ids.length; j++) {
      const i = ids[j], price = values[i];
      if (price > values[high]) high = i;
      if (price < values[low]) low = i;
      maxDD = Math.min(maxDD, price / values[high] - 1);
      moves.push(price / values[ids[j - 1]] - 1);
    }
    const avg = mean(moves), n = moves.length;
    const vol = n > 1 ? Math.sqrt(252) * Math.sqrt(moves.reduce((s, r) => s + (r - avg) ** 2, 0) / (n - 1)) : null;
    const start = ids[0], last = ids.at(-1), total = values[last] / values[start] - 1;
    // Distance from the high includes prices before the requested interval.
    const peak = Math.max(...values.slice(0, end).filter(x => x != null));
    return {
      start:dates[start], end:dates[last], total, max_dd:maxDD, drawdown:values[last] / peak - 1,
      high_date:dates[high], low_date:dates[low], vol,
      sharpe:vol && rf != null ? (avg * 252 - rf) / vol : null,
      annual:n > 1 && total < 10 ? (1 + total) ** (252 / n) - 1 : null
    };
  }

  function interval(panel, q = {}) {
    const {dates, series} = panel, preset = q.preset;
    const last = q.end && q.end < dates.at(-1) ? q.end : dates.at(-1);
    checkDate(last);
    const end = dates.findLastIndex(day => day <= last) + 1;
    const month = +last.slice(5, 7), quarter = Math.floor((month - 1) / 3) * 3 + 1;
    const starts = {
      wtd:addDays(last, -((new Date(last).getUTCDay() + 6) % 7)), mtd:last.slice(0, 7) + '-01',
      qtd:last.slice(0, 5) + String(quarter).padStart(2, '0') + '-01', ytd:last.slice(0, 4) + '-01-01',
      '1y':addDays(last, -365), '3y':addDays(last, -1095), '20d':dates[Math.max(0, end - 20)]
    };
    const start = q.start || (Object.hasOwn(starts, preset) ? starts[preset] : dates[0]);
    checkDate(start);
    const first = dates.findIndex(day => day >= start);
    if (first < 0 || end <= first) throw Error('区间内没有交易日');
    // For calendar resets and 20 sessions, use prior close for return calculations only.
    const anchor = !q.start && ['wtd','mtd','qtd','ytd','20d'].includes(preset);
    const a = anchor && first > 0 ? first - 1 : first;
    const raw = q.mode === 'raw', bench = series['932047'].values;
    const result = {cutoff:panel.cutoff, lines:{}, stats:[], mode:raw ? 'raw' : 'pct',
      amount:series['全市场'].amount.slice(a, end)};
    for (const key of ['dates','sentiment','ma20','source']) result[key] = panel[key].slice(a, end);

    // JSON.parse enumerates integer keys first. Restore the snapshot order for tied ranks.
    const names = Object.keys(series).filter(name => !['932047','932006'].includes(name));
    names.push('932047');
    if (series['932006']) names.push('932006');
    for (const name of names) {
      const {values, amount, turnover, count} = series[name], sessions = [];
      for (let i = first; i < end; i++) if (values[i] != null) sessions.push(i);
      const ids = sessions.length && a < first && values[a] != null ? [a, ...sessions] : sessions;
      const base = values[ids[0]];
      result.lines[name] = values.slice(a, end).map(p =>
        base == null || p == null ? null : rounded(raw ? p : (p / base - 1) * 100, 5));
      const item = {name, count};
      if (ids.length) {
        const average = data => mean(sessions.map(i => data[i]));
        Object.assign(item, indexStats(dates, values, ids, end, average(panel.rate)), {
          avg_amount:average(amount), avg_turnover:average(turnover)
        });
        const common = ids.filter(i => bench[i]);
        if (common.length > 1) {
          const i = common[0], j = common.at(-1);
          Object.assign(item, {excess:values[j] / values[i] - bench[j] / bench[i],
            excess_start:dates[i], excess_end:dates[j]});
        }
      }
      result.stats.push(item);
    }
    result.stats.sort((x, y) => (y.total ?? -2) - (x.total ?? -2));
    return result;
  }

  function crossView(data, q = {}) {
    const year = q.year || data.date.slice(0, 4);
    if (!Object.hasOwn(data.views, year)) throw Error('年份尚无快照');
    const view = data.views[year], bench = q.bench === 'cicc_all' ? 'cicc_all' : '932047';
    // The snapshot already contains overlapping returns, risk statistics and rolling pairs.
    const rows = view.rows.map(({relative, ...row}) => {
      if (q.mode === 'excess') row.values = relative[bench];
      return row;
    });
    const correlation = {};
    for (const [window, groups] of Object.entries(data.correlation)) {
      correlation[window] = Object.fromEntries(Object.entries(groups).map(([k, pairs]) =>
        [k, pairs.filter(([day]) => year === 'multi' || day.slice(0, 4) === year)]));
    }
    return {...view, rows, bench, date:data.date, anchor_date:data.anchor_date, correlation};
  }

  function valuation(data, q = {}) {
    const starts = {'2024':'2024-01-01', '1y':addDays(data.date, -365), ytd:data.date.slice(0, 4) + '-01-01'};
    const start = q.start || (Object.hasOwn(starts, q.range) ? starts[q.range] : '');
    const end = q.end || data.date;
    const history = Object.fromEntries(Object.entries(data.history).map(([name, rows]) =>
      [name, rows.filter(([day]) => start <= day && day <= end)]));
    return {...data, history};
  }

  function scenario(defaults, q) {
    const params = {...defaults};
    for (const key of Object.keys(params)) {
      if (!Object.hasOwn(q, key) || q[key] === '') continue;
      const n = Number(q[key]);
      if (!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(String(q[key]).trim()) ||
          !Number.isFinite(n) || n < 0 || n > 1 || (key === 'pnl' && n !== 0 && n !== 1)) {
        throw Error('参数应在 0–1 之间，盈亏开关限 0 或 1');
      }
      params[key] = n;
    }
    const parsed = JSON.parse(q.months || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error('请按项目名指定月份');
    const months = {...parsed};
    if (q.project && q.override_month) {
      Object.defineProperty(months, q.project, {value:q.override_month, enumerable:true});
    }
    if (Object.keys(months).length > 300) throw Error('请按项目名指定月份，最多 300 项');
    for (const [name, month] of Object.entries(months)) {
      if (!name.trim() || [...name].length > 160 || typeof month !== 'string') throw Error('项目名或指定月份格式错误');
      checkDate(month + '-01');
    }
    return {params, months, events:[]};
  }

  function monthNumber(day) {
    return +day.slice(0, 4) * 12 + +day.slice(5, 7) - 1;
  }

  function schedule(ref, row, params, manual) {
    const offset = day => monthNumber(day) - monthNumber(ref);
    if (manual) return [[offset(manual), 1]];
    if (row.stage === '已发售待上市') {
      return row.sale && daysBetween(ref, row.sale) > 30 ? [[1, .7], [2, .3]] : [[0, .5], [1, .5]];
    }
    if (row.stage === '已询价待发售') return [[1, .6], [2, .4]];
    if (row.stage === '已注册未询价' && row.reg_date) {
      const [start, end] = [60, 180].map(n => Math.max(1, offset(addDays(row.reg_date, n))));
      const count = end - start + 1;
      return Array.from({length:count}, (_, i) => [start + i, 2 * (i + 1) / (count * (count + 1))]);
    }
    if (row.stage === '已回复问询' || row.stage === '已问询') {
      const replied = row.stage === '已回复问询';
      return Array.from({length:4}, (_, i) => [(replied ? 3 : 5) + i, (replied ? params.replied : params.asked) / 4]);
    }
    return [];
  }

  function calendarWeights(ref) {
    const weights = {};
    // Prorate exposure over the next 30 days, excluding today.
    for (let i = 1; i <= 30; i++) {
      const day = new Date(Date.parse(ref) + i * dayMs);
      const month = day.toISOString().slice(0, 7);
      day.setUTCMonth(day.getUTCMonth() + 1, 0);
      const length = day.getUTCDate() - (month === ref.slice(0, 7) ? +ref.slice(8) : 0);
      weights[month] = (weights[month] || 0) + 1 / length;
    }
    return weights;
  }

  function aggregate(item, bucket, row) {
    item[bucket] += row.pressure;
    const sector = row.sector || '未分类';
    const group = item.sectors[sector] ??= {sector, primary:0, unlock:0, gross:0};
    group[bucket] += row.pressure;
    if (bucket === 'unlock') {
      item.unlocks.push(row);
      group.gross += row.gross;
      item.gross += row.gross;
    } else item.projects.push(row);
  }

  function pressureSignal(days, score) {
    if (days == null || score == null) return '数据不足';
    if (days >= 3 && score >= 65) return '共振高危';
    if (days >= 3 || score >= 65) return '高压预警';
    if (days >= 1 || score >= 40) return '温和承压';
    return '宽松';
  }

  function calculate(inputs, q = {}) {
    const {as_of:ref, adv20, fragility, pipeline, pipeline_date, expansion, investor_structure, notes} = inputs;
    const overrides = scenario(inputs.defaults, q), {params} = overrides;
    const weights = calendarWeights(ref), cutoff = addDays(ref, 30);
    const ratio = (x, y) => y ? x / y : null;
    const byDate = (x, y) => x.date.localeCompare(y.date);
    const gaps = [...inputs.gaps], months = {};
    let primary = 0, unlock = 0;
    for (let offset = -6; offset <= 12; offset++) {
      const index = monthNumber(ref) + offset;
      const month = Math.floor(index / 12) + '-' + String(index % 12 + 1).padStart(2, '0');
      const base = inputs.baseline[month];
      months[month] = {month, offset, primary:0, unlock:0, gross:0,
        adv20:offset < 0 ? base?.adv20 ?? null : adv20, index:base?.index ?? null,
        projects:[], unlocks:[], sectors:Object.create(null)};
    }
    const buckets = Object.values(months);
    const overlapFor = row => row.commercial ? params.commercial : params.infra;
    for (const row of inputs.projects) {
      const overlap = overlapFor(row);
      const pressure = row.amount * row.float_ratio * row.turnover * overlap;
      aggregate(months[row.date.slice(0, 7)], 'primary', {...row, pressure, overlap});
    }
    for (const row of pipeline) {
      let manual = Object.hasOwn(overrides.months, row.name) ? overrides.months[row.name] : null;
      if (manual && manual < ref.slice(0, 7)) {
        gaps.push(row.name + ' 指定月份已过，恢复阶段分布');
        manual = null;
      }
      if (manual && monthNumber(manual) > monthNumber(ref) + 12) gaps.push(row.name + ' 指定月份在预测窗口之外');
      const overlap = overlapFor(row), {float_ratio, turnover} = params;
      let exposure = row.amount * float_ratio * turnover * overlap;
      if (row.private) exposure *= params.private_expansion;
      for (const [offset, probability] of schedule(ref, row, params, manual)) {
        const item = buckets[offset + 6];
        if (!item) continue;
        const pressure = exposure * probability;
        aggregate(item, 'primary', {...row, probability, pressure, overlap, float_ratio, turnover, estimated:true});
        primary += pressure * (weights[item.month] || 0);
      }
    }
    for (const row of inputs.unlocks) {
      const multiplier = !params.pnl || row.gain == null ? 1 : row.gain > .15 ? 1.15 : row.gain < -.15 ? .90 : 1;
      const sell = params[row.holder_type], pressure = row.gross * sell * multiplier;
      aggregate(months[row.date.slice(0, 7)], 'unlock', {...row, pressure, sell, multiplier});
      if (ref < row.date && row.date <= cutoff) unlock += pressure;
    }
    for (const item of buckets) {
      item.sectors = Object.values(item.sectors).sort((a, b) => (b.primary + b.unlock) - (a.primary + a.unlock));
      item.projects.sort((a, b) => b.pressure - a.pressure);
      item.unlocks.sort(byDate);
      item.primary_days = ratio(item.primary, item.adv20);
      item.unlock_days = ratio(item.unlock, item.adv20);
      item.total_days = ratio(item.primary + item.unlock, item.adv20);
    }
    return {as_of:ref, adv20, primary_days:ratio(primary, adv20), unlock_days:ratio(unlock, adv20), primary, unlock,
      fragility, signal:pressureSignal(ratio(primary + unlock, adv20), fragility.score), months:buckets,
      pipeline, pipeline_date, overrides, events:[...inputs.events].sort(byDate), expansion, investor_structure, gaps, notes};
  }

  // Restore alternate views before passing them to the unchanged read-only API.
  function unpack(core) {
    const {market_geo: geo, cross_price: price, cross_tr: tr, valuation_10y: short, valuation_30y: long} = core;
    if (!short.columns) return core;
    function restore(view, base) {
      view.rows = view.rows.map((row, i) => row.delta ? {...base.rows[i], ...row.delta} : row);
    }
    restore(core.market_add, geo);
    restore(short, geo);
    restore(long, short);
    for (const [year, view] of Object.entries(price.views)) restore(view, tr.views[year]);
    price.correlation ??= tr.correlation;
    const {dates, rates} = short.columns;
    for (const [name, series] of Object.entries(short.history)) {
      if (long.history[name] !== null) continue;
      if (Array.isArray(series)) {
        long.history[name] = series;
        continue;
      }
      [short, long].forEach((panel, k) => {
        const rows = [];
        series.yields.forEach((y, i) => {
          const rate = rates[k][i];
          if (y != null) rows.push([dates[i], y, rate, rate == null ? null : (y - rate) * 10000]);
        });
        panel.history[name] = rows;
      });
    }
    delete short.columns;
    return core;
  }

  const byId = id => document.getElementById(id);
  const from64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const decoder = new TextDecoder();
  const profiles = new Map();
  let manifest, embedded, core, key;

  async function request(path) {
    const response = await fetch(path, {mode:'same-origin', credentials:'omit', cache:'no-store', redirect:'error'});
    if (!response.ok) throw Error('数据暂不可用，请稍后刷新');
    return response;
  }

  async function openFile(path, activeKey) {
    const raw = embedded ? from64(embedded[path]) :
      new Uint8Array(await (await request(path + '?v=' + manifest.build_id)).arrayBuffer());
    const gzip = await crypto.subtle.decrypt({name:'AES-GCM', iv:raw.subarray(0, 12)}, activeKey, raw.subarray(12));
    const stream = new Blob([gzip]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).json();
  }

  function today() {
    const d = new Date();
    return [d.getFullYear(), d.getMonth()+1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  }

  async function api(path, body) {
    if (!key || !core) throw Error('请先解锁面板');
    if (body !== undefined) throw Error('只读面板不支持写入');
    const [route, query] = path.split('?'), q = Object.fromEntries(new URLSearchParams(query));
    const current = today();
    const withDates = r => ({...r, ...lifecycle(r, current)});
    switch (route) {
      case 'status': return core.status;
      case 'catalog': return {...core.catalog, listed:core.catalog.listed.map(withDates)};
      case 'market': return {...(q.adj === 'add' ? core.market_add : core.market_geo),
        group:q.group === 'flat' ? 'flat' : 'sector'};
      case 'indices': return interval(core.indices, q);
      case 'cross-asset': return crossView(q.basis === 'price' ? core.cross_price : core.cross_tr, q);
      case 'valuation': return valuation(q.rate === '30y' ? core.valuation_30y : core.valuation_10y, q);
      case 'stress': return calculate(core.stress, q);
    }
    const code = route.match(/^reit\/(\d{6}\.(?:SH|SZ))$/)?.[1];
    if (!code || !core.catalog.listed.some(r => r.security_id === code)) throw Error('未找到该证券');
    const activeKey = key;
    if (!profiles.has(code)) profiles.set(code, openFile('data/reits/' + code + '.enc', activeKey));
    try {
      const {prices, ...data} = await profiles.get(code);
      if (key !== activeKey) throw Error();
      return {...data, bars:prices, info:withDates(data.info)};
    } catch {
      if (key === activeKey) profiles.delete(code);
      throw Error('档案读取失败，数据可能已更新，请刷新页面后重试');
    }
  }
  window.ReitsStaticClient = Object.freeze({api});

  const cacheKey = 'creits.unlock.v1', themeKey = 'creits.theme';
  function storage(area, name, value) {
    // Some private browsing and local-file contexts disable storage entirely.
    try {
      if (value === undefined) return window[area].getItem(name);
      if (value === null) window[area].removeItem(name);
      else window[area].setItem(name, value);
    } catch { return null; }
  }
  function forget() {
    for (const area of ['sessionStorage','localStorage']) storage(area, cacheKey, null);
  }
  function theme(dark) {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    byId('theme').textContent = dark ? '浅色模式' : '深色模式';
    dispatchEvent(new CustomEvent('yzquant:theme'));
  }
  function showBoard(visible) {
    byId('gate').hidden = visible;
    for (const id of ['reits-public-root','board-name','lock']) byId(id).hidden = !visible;
  }
  function lock() {
    forget();
    key = core = null;
    profiles.clear();
    window.CodexReitsPublic.unmount();
    showBoard(false);
    byId('unlock').reset();
    byId('message').textContent = '';
    byId('password').focus();
  }
  async function verify(candidate) {
    const {iv_b64, ct_b64} = manifest.check;
    const check = await crypto.subtle.decrypt({name:'AES-GCM', iv:from64(iv_b64)}, candidate, from64(ct_b64));
    if (decoder.decode(check) !== 'creits-ok-v1') throw Error();
  }
  async function enter(candidate, remember) {
    const data = unpack(await openFile('data/core.enc', candidate));
    if (remember !== undefined) {
      const raw = new Uint8Array(await crypto.subtle.exportKey('raw', candidate));
      const entry = {salt:manifest.kdf.salt_b64, raw:btoa(String.fromCharCode(...raw))};
      if (remember) entry.expires = Date.now() + 7 * dayMs;
      forget();
      storage(remember ? 'localStorage' : 'sessionStorage', cacheKey, JSON.stringify(entry));
    }
    key = candidate;
    core = data;
    showBoard(true);
    await window.CodexReitsPublic.mount();
  }
  async function restore() {
    for (const area of ['sessionStorage','localStorage']) {
      if (!storage(area, cacheKey)) continue;
      let candidate;
      try {
        const cached = JSON.parse(storage(area, cacheKey));
        if (cached.salt !== manifest.kdf.salt_b64 || (area === 'localStorage' && !(cached.expires > Date.now()))) {
          throw Error();
        }
        candidate = await crypto.subtle.importKey('raw', from64(cached.raw), 'AES-GCM', false, ['decrypt']);
        await verify(candidate);
      } catch {
        storage(area, cacheKey, null);
        continue;
      }
      await enter(candidate);
      return;
    }
  }

  async function boot() {
    theme(storage('localStorage', themeKey) === 'dark');
    byId('theme').onclick = () => {
      theme(document.documentElement.dataset.theme !== 'dark');
      storage('localStorage', themeKey, document.documentElement.dataset.theme);
    };
    byId('lock').onclick = lock;
    const button = byId('enter'), input = byId('password'), message = byId('message');
    byId('unlock').onsubmit = async event => {
      event.preventDefault();
      if (button.disabled || key) return;
      button.disabled = true;
      button.textContent = '正在解锁…';
      message.textContent = '';
      let verified = false;
      try {
        const raw = new TextEncoder().encode(input.value);
        input.value = '';
        const password = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey']);
        raw.fill(0);
        const candidate = await crypto.subtle.deriveKey({name:'PBKDF2', hash:'SHA-256',
          iterations:manifest.kdf.iterations, salt:from64(manifest.kdf.salt_b64)},
          password, {name:'AES-GCM', length:256}, true, ['decrypt']);
        await verify(candidate);
        verified = true;
        button.textContent = '正在加载…';
        await enter(candidate, byId('remember').checked);
      } catch {
        if (verified) {
          lock();
          message.textContent = '数据包无法读取，请刷新页面后重试';
        } else {
          message.textContent = '密码错误，请重试';
          input.focus();
          await new Promise(resolve => setTimeout(resolve, 600));
        }
      } finally {
        button.disabled = false;
        button.textContent = '进入面板';
      }
    };
    if (!crypto.subtle || !window.DecompressionStream) {
      message.textContent = '请使用支持安全解密的新版浏览器，并通过 HTTPS 或本地文件打开';
      return;
    }
    try {
      const offline = byId('offline');
      embedded = offline ? JSON.parse(offline.content.textContent) : null;
      manifest = embedded ? embedded.manifest : await (await request('data/manifest.json')).json();
      if (manifest.schema !== 1 || manifest.kdf.alg !== 'PBKDF2-SHA256' || manifest.kdf.iterations !== 200000 ||
          !/^\d{14}$/.test(manifest.build_id) || from64(manifest.kdf.salt_b64).length !== 16) throw Error();
      checkDate(manifest.data_date);
      byId('as-of').textContent = '数据更新至 ' + manifest.data_date + ' · 请输入访问密码';
      await restore();
      button.disabled = false;
    } catch {
      lock();
      message.textContent = '数据加载失败，请刷新页面后重试';
    }
  }
  addEventListener('DOMContentLoaded', boot, {once:true});
})();

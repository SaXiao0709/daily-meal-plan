import { windowFor, forecast, advice, mode, preferred, summary, shortDate, drive, rank, todayCN, weekendDates, strenuous } from './weekend.mjs';

const el = id => document.getElementById(id);
const panel = el('panel-weekend');
const wishKey = 'weekend.wishes.v1';
const stored = loadJSON(wishKey, {});
const wishes = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
const pending = new Set();

const CAT_LABELS = {
  pick: '✨ 智能精选',
  all: '全部',
  event: '当季活动',
  hiking: '徒步吸氧',
  scenic: '常驻好去处',
  indoor: '雨天室内暖游'
};
const KIND_BADGE = {
  event: '当季活动',
  hiking: '徒步吸氧',
  scenic: '常驻好去处',
  indoor: '雨天室内'
};

let weather, day, catalog, page = 0, activeCat = 'pick', rest = false;
let loading, lastRefresh = 0, dateSelected = false;

function wishId(id) { return day.date + '/' + id; }

function wishButton(s) {
  const key = wishId(s.id);
  const w = wishes[key];
  const label = pending.has(key) ? '正在发送心愿…'
    : !w ? '💗 我想去这个'
    : w.state === 'sent' ? '💗 已发送心愿 · 已同步日期'
    : w.state === 'unknown' ? '💗 已提交 · 回执待确认'
    : (w.saved ? '已存本机' : '未能保存') + (getWebhook() ? ' · 点此重发' : ' · 绑定通道后点此重发');
  return `<button class="wish" type="button" data-wish="${esc(s.id)}" aria-pressed="${!!w}" ${pending.has(key) || ['sent', 'unknown'].includes(w?.state) ? 'disabled' : ''}>${label}</button>`;
}

function matchInfo(s) {
  if (s.verify && mode(day) !== 'wet') return { text: '出发前确认开放', cls: 'tag-warn' };
  if (s.type === 'indoor' || s.inside) return { text: '室内避风雨', cls: 'tag-good' };
  if (mode(day) === 'wet') return { text: s.hike ? '路滑 · 雨天不走' : '等天晴再去', cls: 'tag-warn' };
  if (mode(day) === 'cold') return { text: s.warm ? '室内可暖手' : '户外注意保暖', cls: s.warm ? 'tag-good' : 'tag-warn' };
  return { text: mode(day) === 'sun' ? '室外 · 适合晒太阳' : '室外 · 晴天更佳', cls: 'tag-good' };
}

function card(s) {
  const hike = s.hike;
  const m = matchInfo(s);
  return `<article class="trip">
    <div class="tripMeta"><b>${KIND_BADGE[s.type] || '好去处'}</b><span class="num">${esc(drive(s))}</span></div>
    <h3>${esc(s.name)}</h3>
    <p class="trip-desc">${esc(s.highlight)}</p>
    ${s.start ? `<p class="tripDate num">${esc(shortDate(s.start))}–${esc(shortDate(s.end))} · ${esc(s.schedule)}</p>` : ''}
    <div class="tripTags">
      <span class="${m.cls}">${m.text}</span>
      <span>${strenuous(s) ? '体力要求高' : esc(s.effort)}</span>
      <span>洗手间 · ${esc(s.toilet)}</span>
    </div>
    <div class="trip-info-block">
      <p class="tripNote">${esc(s.rest)}</p>
      ${hike ? `<p class="tripNote num">徒步约 ${esc(hike.km)} km · 爬升 ${esc(hike.up)} m · ${esc(hike.time)}（${esc(hike.surface)}，雨后湿滑风险${esc(hike.slip)}）</p>` : ''}
      <p class="tripSnack">肠胃友好随车带 · ${esc(s.snack)}</p>
    </div>
    ${wishButton(s)}
  </article>`;
}

function renderPlan(candidates, spots) {
  const saved = spots.filter(s => wishes[wishId(s.id)]);
  const stops = candidates.slice(0, 2).map((s, i) =>
    `<button type="button" data-stop="${esc(s.id)}"><small>${i ? '备选' : '下一站'} · 自驾 ${esc(s.minutes)} 分</small>${esc(s.name)} ›</button>`
  ).join('');
  el('tripPlan').innerHTML = `
    <div class="plan-head"><h2>双人周末 · ${shortDate(day.date)}</h2>
      <button type="button" data-cat="${activeCat === 'wishes' ? 'pick' : 'wishes'}">${activeCat === 'wishes' ? '回到精选' : '当天心愿 · ' + saved.length} ›</button>
    </div>
    ${stops ? `<div class="stops">${stops}</div>` : '<button type="button" data-cat="all">暂无合适推荐，查看全部去处 ›</button>'}
    <p>${windowFor(day)}${candidates.length === 1 ? ' · 暂无备选' : ''}</p>
    <p class="budget">双人预算待确认 · 暂无票价和往返交通费</p>`;
}

function render() {
  if (!day || !panel) return;
  const wMode = mode(day);
  el('tripDays').innerHTML = weather.days.map((d, i) =>
    `<button type="button" data-day="${i}" aria-pressed="${d === day}" ${d.date < todayCN() ? 'disabled' : ''}>${d.label} · ${shortDate(d.date)}<small class="num">${summary(d)}</small></button>`
  ).join('');

  const bar = el('tripWeatherBar');
  if (bar) bar.className = 'wk-weather-bar ' + wMode;
  el('tripAdvice').textContent = advice[wMode] + (wMode === 'wet' && day.high <= 9 ? ' 噜噜陪你进屋暖暖手。' : '');
  el('tripRest').setAttribute('aria-pressed', String(rest));

  el('tripTypes').innerHTML = Object.entries(CAT_LABELS).map(([id, name]) =>
    `<button type="button" data-cat="${id}" aria-pressed="${id === activeCat}">${name}</button>`
  ).join('');

  if (!catalog) {
    el('tripPlan').textContent = '暂无行程与预算信息，请重新加载去处清单。';
    el('tripNext').hidden = true;
    el('tripList').innerHTML = '<div class="wk-empty">暂时读不到周末去处清单。<br/><button class="wk-retry" id="tripRetry" type="button">重新加载</button></div>';
    return;
  }

  const spots = rank(catalog.spots, day, rest);
  const candidates = spots.filter(s =>
    !strenuous(s) && !s.verify &&
    (!rest || (s.easyToilet && s.effort === '轻松' && !s.hike)) &&
    (wMode !== 'wet' || s.inside || s.type === 'indoor') &&
    (wMode !== 'cold' || s.inside || s.type === 'indoor' || s.warm)
  );

  let list;
  if (activeCat === 'pick') {
    const start = (page * 3) % (Math.ceil(candidates.length / 3) * 3 || 1);
    list = candidates.slice(start).concat(candidates.slice(0, start)).slice(0, 3);
    el('tripNext').hidden = false;
    el('tripNext').disabled = candidates.length <= 3;
  } else {
    el('tripNext').hidden = true;
    list = activeCat === 'all' ? spots : spots.filter(s => s.type === activeCat);
  }

  if (activeCat === 'wishes') list = spots.filter(s => wishes[wishId(s.id)]);
  renderPlan(activeCat === 'pick' ? list : candidates, spots);
  el('tripList').innerHTML = activeCat === 'wishes' && !list.length
    ? '<div class="wk-empty">当天暂无可展示的心愿。<br><button class="wk-retry" type="button" data-cat="pick">去看精选</button></div>'
    : list.map(card).join('') || '<div class="wk-empty">这一天该分类暂无匹配去处，换个分类或日期看看吧。</div>';
  el('tripFoot').textContent = `杭州余杭 · Open-Meteo · ${weather.status} · 清单更新于 ${catalog.updated}。车程为距家估算，出发前复核路况与开放情况；随车零食按无麸质 × 低 FODMAP × 无牛奶搭配（约 300 kcal）。`;
}

async function wish(id) {
  const spot = catalog?.spots.find(s => s.id === id);
  if (!spot) return;
  const key = wishId(id);
  if (pending.has(key) || ['sent', 'unknown'].includes(wishes[key]?.state)) return;
  const payload = { type: 'weekend_wish', date: day.date, spotId: id, spotName: spot.name, note: '' };
  const item = wishes[key] = { payload, state: 'local' };
  function persist() {
    try { item.saved = true; localStorage.setItem(wishKey, JSON.stringify(wishes)); }
    catch { item.saved = false; }
    render();
  }
  pending.add(key);
  persist();
  try {
    const res = await postWebhook(payload);
    if (res.ok) {
      item.state = res.opaque ? 'unknown' : 'sent';
      if (typeof showToast === 'function') showToast('💗 已把「' + spot.name + '」加入周末心愿单');
    } else if (res.reason === 'no_url' && typeof showToast === 'function') {
      showToast('心愿已存本机，点右上角「提建议 → 通道设置」绑定后可同步');
    }
  } finally { pending.delete(key); persist(); }
}

async function load() {
  const fallback = loadJSON('weekend.catalog.v1', null);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const places = fetch('./weekend.json', { cache: 'no-cache', signal: controller.signal })
    .then(r => r.ok ? r.json() : null).catch(() => null);
  const weatherRequest = forecast();
  const data = await places;
  clearTimeout(timer);
  if (Array.isArray(data?.spots)) {
    catalog = data;
    try { localStorage.setItem('weekend.catalog.v1', JSON.stringify(data)); } catch {}
  } else if (Array.isArray(fallback?.spots)) catalog = fallback;

  const dates = weekendDates();
  if (!day || !dates.includes(day.date) || day.date < todayCN()) {
    dateSelected = false;
    weather = { status: '正在更新', days: dates.map((date, i) => ({ date, label: i ? '周日' : '周六' })) };
    day = preferred(weather.days);
    render();
    if (el('tripAdvice')) el('tripAdvice').textContent = '噜噜正在看余杭周末天气，先看看轻松好去处吧。';
  }
  weather = await weatherRequest;
  day = (dateSelected && weather.days.find(d => d.date === day.date)) || preferred(weather.days);
  lastRefresh = Date.now();
  render();
}

function refresh() {
  if (!loading) loading = load().finally(() => { loading = null; });
}

window.refreshWeekendTab = function () {
  if (!catalog || !day || Date.now() - lastRefresh >= 1800000 || !weekendDates().includes(day.date) || day.date < todayCN()) {
    refresh();
  }
};

if (panel) {
  panel.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'tripRetry') return refresh();
    if (!day) return;
    if (b.dataset.stop) {
      activeCat = 'pick';
      render();
      const target = Array.from(panel.querySelectorAll('[data-wish]')).find(x => x.dataset.wish === b.dataset.stop);
      target?.closest('article').scrollIntoView({block:'start'});
      return;
    }
    if (b.dataset.wish) return wish(b.dataset.wish);
    if (b.dataset.day != null) { dateSelected = true; day = weather.days[b.dataset.day]; page = 0; render(); return; }
    if (b.dataset.cat != null) {
      activeCat = b.dataset.cat;
      page = 0;
      render();
      if (activeCat === 'wishes') el('tripList').scrollIntoView({block:'start'});
      return;
    }
    if (b.id === 'tripRest') { rest = !rest; page = 0; render(); return; }
    if (b.id === 'tripNext') { page += 1; render(); return; }
  });
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - lastRefresh >= 1800000) refresh();
});
refresh();

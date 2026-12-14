import { kinds, forecast, advice, mode, preferred, summary, shortDate, drive, rank, todayCN, weekendDates, strenuous } from './weekend.mjs';

const el = id => document.getElementById(id);
const dialog = el('trips');
const wishKey = 'weekend.wishes.v1';
const stored = loadJSON(wishKey, {});
const wishes = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
const pending = new Set();
let weather, day, catalog, page = 0, all = false, filter = '', rest = false;
let loading, lastRefresh = 0, dateSelected = false;

function wishId(id) { return day.date + '/' + id; }
function wishButton(s) {
  const key = wishId(s.id);
  const w = wishes[key];
  const label = pending.has(key) ? '正在发送…' : !w ? '💛 我想去这个'
    : w.state === 'sent' ? '💛 已发送心愿' : w.state === 'unknown' ? '💛 已提交 · 回执待确认'
    : (w.saved ? '已存本机' : '未能保存') + (getWebhook() ? ' · 点此重发' : ' · 绑定后点此重发');
  return `<button class="wish" data-wish="${esc(s.id)}" aria-pressed="${!!w}" ${pending.has(key) || ['sent','unknown'].includes(w?.state) ? 'disabled' : ''}>${label}</button>`;
}
function match(s) {
  if (s.verify && mode(day) !== 'wet') return '先确认开放';
  if (s.type === 'indoor' || s.inside) return '室内避风雨';
  if (mode(day) === 'wet') return s.hike ? '路滑 · 雨天不走' : '等天晴再去';
  if (mode(day) === 'cold') return s.warm ? '可进屋暖一暖' : '寒冷 · 注意保暖';
  return mode(day) === 'sun' ? '适合晒太阳' : '晴天更好';
}
function card(s) {
  const hike = s.hike;
  return `<article class="trip">
    <div class="tripMeta"><b>${kinds[s.type]}</b><span>${esc(drive(s))}</span></div>
    <h3>${esc(s.name)}</h3><p>${esc(s.highlight)}</p>
    ${s.start ? `<p class="tripDate">${esc(shortDate(s.start))}–${esc(shortDate(s.end))} · ${esc(s.schedule)}</p>` : ''}
    <div class="tripTags"><span>${match(s)}</span><span>${strenuous(s) ? '体力要求高' : esc(s.effort)}</span><span>洗手间 · ${esc(s.toilet)}</span></div>
    <p class="tripNote">${esc(s.rest)}</p>
    ${hike ? `<p class="tripNote">约 ${esc(hike.km)} km · 爬升 ${esc(hike.up)} m · ${esc(hike.time)}<br>${esc(hike.surface)} · 雨后风险${esc(hike.slip)}</p>` : ''}
    <p class="tripSnack">随车带上 · ${esc(s.snack)}</p>${wishButton(s)}
  </article>`;
}
function hint() {
  el('tripHint').textContent = `${day.label} · ${summary(day)} · ${mode(day) === 'wet' ? '室内暖游' : '看精选'}`;
}
function render() {
  if (!day) return;
  hint();
  el('tripDays').innerHTML = weather.days.map((d, i) =>
    `<button data-day="${i}" aria-pressed="${d === day}" ${d.date < todayCN() ? 'disabled' : ''}>${d.label} · ${shortDate(d.date)}<small>${summary(d)}</small></button>`).join('');
  el('tripAdvice').textContent = advice[mode(day)] + (mode(day) === 'wet' && day.high <= 9 ? '。噜噜陪你进屋暖暖手。' : '');
  el('tripRest').setAttribute('aria-pressed', String(rest));
  el('tripMode').textContent = all ? '全部去处' : '为你精选';
  el('tripAll').textContent = all ? '回到精选' : '看全部 4 类';
  el('tripNext').hidden = all;
  el('tripTypes').hidden = !all;
  el('tripTypes').innerHTML = Object.entries({ '': '全部', ...kinds }).map(([id, name]) =>
    `<button data-kind="${id}" aria-pressed="${id === filter}">${name}</button>`).join('');
  if (!catalog) {
    el('tripList').innerHTML = '暂时读不到去处。<button id="tripRetry">重新加载</button>';
    return;
  }
  const spots = rank(catalog.spots, day, rest);
  const candidates = spots.filter(s => !strenuous(s) && !s.verify && (!rest || (s.easyToilet && s.effort === '轻松' && !s.hike))
    && (mode(day) !== 'wet' || s.inside || s.type === 'indoor')
    && (mode(day) !== 'cold' || s.inside || s.type === 'indoor' || s.warm));
  const start = (page * 3) % (Math.ceil(candidates.length / 3) * 3 || 1);
  const batch = candidates.slice(start).concat(candidates.slice(0, start)).slice(0, 3);
  const list = all ? spots.filter(s => !filter || s.type === filter) : batch;
  el('tripNext').disabled = candidates.length <= 3;
  el('tripList').innerHTML = list.map(card).join('') || '<p>这一天暂无匹配去处，换个分类看看吧。</p>';
  el('tripFoot').textContent = `杭州余杭 · Open-Meteo · ${weather.status}。清单更新于 ${catalog.updated}。车程为估算，出发前再查路况和目的地天气。随车包按无麸质 × 低 FODMAP 搭配，约 300 千卡，核对标签、按耐受分次吃，熟蛋冷藏携带。`;
}
async function wish(id) {
  const spot = catalog.spots.find(s => s.id === id);
  if (!spot) return;
  const key = wishId(id);
  if (pending.has(key) || ['sent','unknown'].includes(wishes[key]?.state)) return;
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
    if (res.ok) item.state = res.opaque ? 'unknown' : 'sent';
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
    weather = { status: '正在更新', days: dates.map((date,i) => ({ date, label: i ? '周日' : '周六' })) };
    day = preferred(weather.days);
    render();
    el('tripAdvice').textContent = '噜噜正在看天气，先看看轻松的去处吧。';
  }
  weather = await weatherRequest;
  day = (dateSelected && weather.days.find(d => d.date === day.date)) || preferred(weather.days);
  lastRefresh = Date.now();
  render();
}
function refresh() {
  if (!loading) loading = load().finally(() => { loading = null; });
}
el('tripEntry').onclick = () => {
  dialog.showModal();
  dialog.scrollTop = 0;
  if (!catalog || !day || Date.now() - lastRefresh >= 1800000 || !weekendDates().includes(day.date) || day.date < todayCN()) refresh();
};
dialog.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'tripClose') return dialog.close();
  if (b.id === 'tripRetry') return refresh();
  if (!day) return;
  dateSelected = true;
  if (b.dataset.wish) return wish(b.dataset.wish);
  if (b.dataset.day != null) day = weather.days[b.dataset.day];
  if (b.dataset.kind != null) filter = b.dataset.kind;
  if (b.id === 'tripRest') rest = !rest;
  if (b.id === 'tripAll') { all = !all; filter = ''; }
  page = b.id === 'tripNext' ? page + 1 : 0;
  render();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - lastRefresh >= 1800000) refresh();
});
refresh();

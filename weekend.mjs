export const kinds = { event: '限时活动', hiking: '徒步', scenic: '景点', indoor: '室内雨天' };
export const todayCN = () => new Date(Date.now() + 28800000).toISOString().slice(0, 10);
export const drive = s => `距家约 ${s.km} km · 自驾约 ${s.minutes} 分钟`;
export const shortDate = date => date.slice(5).replace('-', '/');

export function weekendDates(date = todayCN()) {
  const weekday = new Date(date).getUTCDay();
  // Sunday still belongs to the current weekend.
  const delta = weekday ? 6 - weekday : -1;
  return [delta, delta + 1].map(n => new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10));
}

const cacheKey = 'weekend.yuhang.forecast.v1';
// Regional forecast grid, independent of the device location.
const url = 'https://api.open-meteo.com/v1/forecast?latitude=30.35&longitude=120.00&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max&hourly=temperature_2m,precipitation_probability,weather_code&timezone=Asia%2FShanghai&forecast_days=8&past_days=1';
export function mode(day) {
  if (!day || day.code == null) return 'unknown';
  if (day.rain >= 45 || day.code >= 51) return 'wet';
  if (day.high <= 9) return 'cold';
  if (day.high >= 12 && day.high <= 26 && day.code <= 2) return 'sun';
  return 'mild';
}
export const advice = {
  wet: '雨天路滑已为你切换室内暖心方案',
  cold: '噜噜说，晒一小会儿太阳，就进屋暖暖手吧。',
  sun: '阳光正好，挑一条能随时坐下来的小路吧。',
  mild: '慢慢走，累了就找个窗边坐一会儿。',
  unknown: '暂时没有预报，先挑个轻松的去处，出发前再看天气。'
};
function readDays(data, dates) {
  const d = data?.daily, h = data?.hourly;
  return dates.map((date, i) => {
    const j = Array.isArray(d?.time) ? d.time.indexOf(date) : -1;
    const day = { date, label: i ? '周日' : '周六' };
    const values = [d?.temperature_2m_min?.[j], d?.temperature_2m_max?.[j], d?.precipitation_probability_max?.[j], d?.weather_code?.[j]];
    if (!values.every(Number.isFinite)) return day;
    [day.low, day.high, day.rain, day.code] = values;
    day.hours = [];
    for (let hour = 9; hour < 17; hour++) {
      const t = Array.isArray(h?.time) ? h.time.indexOf(date + 'T' + String(hour).padStart(2, '0') + ':00') : -1;
      const temp = h?.temperature_2m?.[t], rain = h?.precipitation_probability?.[t], code = h?.weather_code?.[t];
      if ([temp, rain, code].every(Number.isFinite)) day.hours.push({ hour, temp, rain, code });
    }
    return day;
  });
}
export async function forecast() {
  const dates = weekendDates();
  let cached;
  try { cached = JSON.parse(localStorage.getItem(cacheKey)); } catch {}
  const old = readDays(cached?.data, dates);
  const age = Date.now() - cached?.time;
  if (age >= 0 && age < 1800000 && old.every(d => d.code != null)) return { days: old, status: '30 分钟内缓存' };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  try {
    const res = await fetch(url, { signal: controller.signal, referrerPolicy: 'no-referrer' });
    if (!res.ok) throw Error();
    const data = await res.json(), days = readDays(data, dates);
    if (!days.some(d => d.code != null)) throw Error();
    try { localStorage.setItem(cacheKey, JSON.stringify({ time: Date.now(), data })); } catch {}
    return { days, status: '最新预报' };
  } catch {
    if (age >= 0 && age < 86400000 && old.some(d => d.code != null)) return { days: old, status: '离线旧预报 · 请复核' };
    return { days: readDays(null, dates), status: '预报暂缺' };
  } finally { clearTimeout(timeout); }
}
export function summary(day) {
  if (day.code == null) return '天气待更新';
  const c = day.code;
  const label = c <= 3 ? ['晴','少云','多云','阴'][c] : c < 51 ? '雾' : c >= 95 ? '雷雨'
    : (c >= 71 && c <= 77) || c === 85 || c === 86 ? '雪' : '雨';
  return `${label} ${Math.round(day.low)}–${Math.round(day.high)}° · 降水 ${day.rain}%`;
}
export function preferred(days, now = todayCN()) {
  const score = d => ({ sun: 4, mild: 3, cold: 2, wet: 1, unknown: 0 })[mode(d)];
  return days.filter(d => d.date >= now).sort((a,b) => score(b) - score(a) || a.rain - b.rain)[0] || days.at(-1);
}
export function windowFor(day, now = new Date(Date.now() + 28800000)) {
  const date = now.toISOString().slice(0, 10);
  if (day.date < date) return '已过';
  const hours = (day.hours || []).filter(h => day.date !== date || h.hour > now.getUTCHours());
  const slots = [];
  for (let i = 1; i < hours.length; i++) {
    const a = hours[i-1], b = hours[i];
    if (b.hour !== a.hour + 1 || [a,b].some(h => h.code >= 51 || h.rain >= 45)) continue;
    slots.push({ start: a.hour, score: [a,b].reduce((s,h) => s + Math.abs(h.temp - 20) + h.rain / 5 + h.code, 0) });
  }
  const best = slots.sort((a,b) => a.score - b.score)[0];
  if (!best) return day.hours?.length ? '无合适的连续两小时，优先室内' : '小时预报暂缺';
  return `${best.start}:00–${best.start+2}:00${mode(day) === 'wet' ? ' 趁雨歇转场' : ' 较适宜'}`;
}
export function strenuous(s) {
  return s.effort === '费力' || s.hike?.km > 8 || s.hike?.up > 400;
}
export function rank(spots, day, rest = false) {
  const weather = mode(day);
  const score = s => {
    const inside = s.type === 'indoor' || s.inside;
    let n = (s.easyToilet ? 5 : 0) + (s.effort === '轻松' ? 6 : 0) - s.minutes / 10;
    if (s.type === 'event') n += 4;
    if (weather === 'wet') n += s.type === 'indoor' ? 90 : inside ? 60 : s.hike ? -70 : 0;
    if (weather === 'cold') n += (inside || s.warm ? 38 : 0) - s.minutes / 2 - (s.hike ? 30 : 0);
    if (weather === 'sun') n += inside ? 0 : s.hike ? 42 : 35;
    if (weather === 'unknown' || weather === 'mild') n += inside ? 10 : 0;
    if (s.verify) n -= 40;
    if (strenuous(s)) n -= 130;
    if (rest) n += (s.easyToilet ? 28 : 0) - (s.hike || s.effort !== '轻松' ? 90 : 0);
    return n;
  };
  return spots.filter(s => !s.start || (s.start <= day.date && day.date <= s.end))
    .sort((a,b) => score(b) - score(a));
}

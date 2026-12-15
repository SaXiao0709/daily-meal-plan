import { kinds, drive, forecast, mode, advice, preferred, rank, summary, weekendDates, windowFor, strenuous } from '../weekend.mjs';
const $ = id => document.getElementById(id);
const storageKey = 'tianshiyun.husband.aes';
const escapeText = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => n == null ? '—' : String(+n.toFixed(2));
const short = date => date.slice(5).replace('-', '/');
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const dateAt = (end, n) => new Date(Date.parse(end) + n * 86400000).toISOString().slice(0, 10);
const target = d => d.workoutDay ? 2320 : 2050;
const tone = (n, goal) => n == null ? 'muted' : n >= goal ? 'good' : n >= goal * .8 ? 'near' : 'low';

function section(title, caption, html, className = '') {
  return `<section class="${className}"><div class="row"><h2>${title}</h2><small>${caption}</small></div>${html}</section>`;
}
function meter(label, n, goal, unit) {
  const color = tone(n, goal);
  const percent = Math.min(100, (n ?? 0) / goal * 100);
  return `<div class="meter ${color}"><small>${label} · ${unit}</small>
    <b>${fmt(n)}</b> / ${goal}
    <div class="bar"><svg aria-hidden="true"><rect width="${percent}%" height="6" fill="currentColor"/></svg></div>
    <small>${n == null ? '待记录' : n >= goal ? '已达标' : '还差 ' + fmt(goal - n) + ' ' + unit}</small></div>`;
}
function nutrition(week) {
  const d = week[0];
  const status = d.workoutDay == null ? '暂按休息日' : d.workoutDay ? '运动日' : '休息日';
  const cell = (n, goal) => n == null ? '<span class="muted">—</span>' : `<b class="${tone(n, goal)}">${fmt(n)}</b>`;
  const rows = week.map((day, i) => `<div class="days">
    <span>${i ? short(day.date) : '今天'}${day.partial ? '*' : ''}</span>
    ${cell(day.kcal, target(day))}${cell(day.protein, 90)}
    <span class="muted">${day.workoutDay == null ? '—' : day.workoutDay ? '运动' : '休息'}</span></div>`).join('');
  const complete = week.filter(day => !day.partial && day.kcal != null && day.protein != null);
  const met = complete.filter(day => day.kcal >= target(day) && day.protein >= 90);
  return section('今日概览', status, `<div class="meters">
    ${meter('热量', d.kcal, target(d), '千卡')}${meter('蛋白质', d.protein, 90, '克')}</div>
    <div class="row"><strong>最近 7 天</strong><small>${complete.length ? '完整记录 ' + complete.length + ' 天，双达标 ' + met.length + ' 天' : '暂无完整记录'}</small></div>
    <div class="days title"><span>日期</span><span>热量 / 千卡</span><span>蛋白 / 克</span><span>日型</span></div>${rows}
    <p class="legend"><span class="good">● 达标</span>　<span class="near">● 达到 80%</span>　<span class="low">● 低于 80%</span>　— 未记录<br>
    休息日 2050 千卡，运动日 2320 千卡，蛋白 90 克。${week.some(d => d.partial) ? '<br>* 仅记录部分餐次，估算区间取中值。' : ''}</p>`);
}

function weight(days, fortnight) {
  const weights = days.filter(d => d.weightKg != null);
  const goal = '阶段目标 53–55 公斤';
  if (!weights.length) return section('晨重趋势', goal, '<p>暂无晨重记录</p>');
  const mean = group => {
    const values = group.filter(d => d.weightKg != null);
    return values.length ? values.reduce((s, d) => s + d.weightKg, 0) / values.length : null;
  };
  const current = mean(fortnight.slice(0, 7)), previous = mean(fortnight.slice(7));
  const change = current == null || previous == null ? null : current - previous;
  const last = weights.at(-1);
  const points = weights.filter(d => d.date >= dateAt(last.date, -29));
  const min = Math.floor(Math.min(53, ...points.map(d => d.weightKg))) - 1;
  const max = Math.ceil(Math.max(55, ...points.map(d => d.weightKg))) + 1;
  const y = kg => 12 + (max - kg) / (max - min) * 120;
  const start = Date.parse(points[0].date);
  const x = date => points.length === 1 ? 164 : 34 + (Date.parse(date) - start) / (Date.parse(last.date) - start) * 268;
  const line = points.map(d => x(d.date) + ',' + y(d.weightKg)).join(' ');
  return section('晨重趋势', goal, `<div class="row"><strong>${fmt(last.weightKg)} 公斤</strong><small>${short(last.date)} 最新记录</small></div>
    <svg class="chart" viewBox="0 0 328 160" role="img" aria-label="最近一次晨重及之前 30 天内的记录，绿色为目标区间">
      <rect x="28" y="${y(55)}" width="286" height="${y(53) - y(55)}" fill="#e5ebdf" rx="5"/>
      ${[55,53,min].map(n => `<text x="2" y="${y(n)+4}">${n}</text>`).join('')}
      <path d="M28 132H314" stroke="#ece5da"/>
      <polyline points="${line}" stroke="#bc6744" stroke-width="2.5" stroke-linejoin="round" fill="none"/>
      ${points.map(d => `<circle cx="${x(d.date)}" cy="${y(d.weightKg)}" r="4" stroke="white" stroke-width="1.5" fill="#bc6744"><title>${short(d.date)} · ${fmt(d.weightKg)} 公斤</title></circle>`).join('')}
      <text text-anchor="middle" x="${x(points[0].date)}" y="151">${short(points[0].date)}</text>
      ${points.length > 1 ? `<text text-anchor="middle" x="302" y="151">${short(last.date)}</text>` : ''}
    </svg>
    <p>近 7 天均重 ${fmt(current)} 公斤 · ${change == null ? '两周记录不足，暂无法比较' : '较前 7 天 ' + (change > 0 ? '+' : '') + fmt(change) + ' 公斤'}</p>`);
}

function period(log) {
  const hour = Number(log.time?.split(':')[0]);
  if (Number.isFinite(hour)) return Math.floor(hour / 6);
  return ['凌晨', '上午', '下午', '夜间'].indexOf(log.period);
}
function timeline(days) {
  const rows = days.map((d, index) => {
    const bad = d.gutLogs.filter(log => log.unwell);
    const cells = [0, 1, 2, 3].map(i => {
      const n = bad.filter(log => period(log) === i).length;
      return `<span class="${n > 1 ? 'many' : n ? 'one' : d.gutLogs.length ? 'zero' : ''}">${n || ''}</span>`;
    }).join('');
    return `<button type="button" class="heat" data-day="${index}" aria-expanded="false" aria-pressed="false"><span>${short(d.date)}</span>${cells}<b>${d.gutLogs.length ? bad.length : '—'}</b></button>`;
  }).join('');
  return section('肠胃时间轴', '最近 14 天', `<p>点击日期查看当天详情。橘色越深，不适记录越多。</p>
    <div class="heat muted"><span>日期</span><span>0–6</span><span>6–12</span><span>12–18</span><span>18–24</span><span>次数</span></div>
    ${rows}<p class="legend">— 未记录 · 0 已记录且无不适 · 时间不详仅计入总数</p>`);
}
function details(day) {
  const lines = day.gutLogs.map(log =>
    [log.time || log.period || '时间未填', log.feeling, log.note].filter(Boolean).join(' · '));
  if (!lines.length) lines.push('当天暂无体感记录');
  if (day.weightKg != null) lines.push('晨重 ' + fmt(day.weightKg) + ' 公斤');
  if (day.kcal != null || day.protein != null) {
    const amount = field => day[field + 'Range']?.join('–') || fmt(day[field]);
    lines.push(`${day.partial ? '部分餐次' : '饮食'} · ${amount('kcal')} 千卡 · 蛋白 ${amount('protein')} 克`);
  }
  lines.push(...day.meals, ...day.notes);
  if (day.suspectTriggers.length) lines.push('疑似诱因 · ' + day.suspectTriggers.join('、'));
  return `<div id="detail"><strong>${day.date}</strong>${lines.map(line => '<div>' + escapeText(line) + '</div>').join('')}</div>`;
}
function optional(value, fallback) {
  if (value == null || value === '') return '<p>' + fallback + '</p>';
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  return '<div class="copy">' + escapeText(text) + '</div>';
}
function guide(s, day) {
  const d = s.detail, h = s.hike;
  const rows = [
    ['导航', d.navigation], ['停车', d.parking], ['门票与预约', d.ticket],
    ['出发', d.departure], ['避峰', d.crowds], ['洗手间与休息', d.facilities],
    ['无麸质 × 低 FODMAP 点餐', d.meal], ['随车补给 · 约 300 千卡', s.snack + '。核对无麸质标识，按耐受分次吃，熟蛋用冷藏包。'],
    ['Plan B', d.planB]
  ];
  if (h) rows.splice(0,0, ['徒步估算', `${h.route}。约 ${h.km} km，爬升 ${h.up} m，${h.time}，${h.surface}。雨后湿滑风险${h.slip}`]);
  const warnings = [s.verify && '先核开放', strenuous(s) && '体力门槛高', h && mode(day) === 'wet' && '雨天不走', s.end && day.date > s.end && '活动已结束'].filter(Boolean);
  return `<details class="guide">
    <summary><b>${escapeText(s.name)}</b><small>${kinds[s.type]} · ${escapeText(drive(s))}</small>
    <small>${escapeText(s.effort)} · 洗手间${escapeText(s.toilet)}</small>
    ${warnings.length ? '<small class="low">' + warnings.join(' · ') + '</small>' : ''}</summary>
    <p>${escapeText(s.highlight)}</p>
    ${s.start ? `<p>${escapeText(s.start)} 至 ${escapeText(s.end)} · ${escapeText(s.schedule)}
      <a href="${escapeText(s.source)}" target="_blank" rel="noopener noreferrer">查活动来源</a></p>` : ''}
    <dl>${rows.map(([k,v]) => `<dt>${k}</dt><dd>${escapeText(v)}</dd>`).join('')}</dl>
    </details>`;
}

function weekendBlock(w, asOf) {
  if (!w?.spots) return section('周末游玩', '', optional(w, '等待清单更新'));
  const options = Object.entries(kinds).map(([k,v]) => `<option value="${k}">${v}</option>`).join('');
  return section('伴侣周末出游作战室', '清单 ' + short(w.updated), `
    <div id="wishes" class="weekNote"></div>
    <div class="weekNote"><strong>体感提醒 · 截至 ${short(asOf)}</strong>${w.notes.map(n => '<p>' + escapeText(n) + '</p>').join('')}
      ${w.memo ? optional(w.memo, '') : ''}</div>
    <div id="weekDays" class="row"></div>
    <p id="weekWeather" aria-live="polite"></p>
    <div class="weekFilters">
      <select id="ring" aria-label="自驾圈层"><option value="">所有车程</option><option value="15">15 分钟内</option><option value="60">15 分钟至 1 小时</option><option value="120">1 至 2 小时</option></select>
      <select id="kind" aria-label="游玩类型"><option value="">所有类型</option>${options}</select>
    </div>
    <p id="weekCount" aria-live="polite"></p><div id="guides"></div>
    <p class="legend">路线为短线规划估算，车程不含换乘。出发前核对目的地天气、限行、开放和票价，导航超过两小时就换近线。停车预留为预算。</p>
  `, 'weekend');
}

function initWeekend(w) {
  if (!w?.spots) return;
  const host = $('guides');
  let days = weekendDates().map((date,i) => ({date, label:i ? '周日' : '周六'}));
  let day = preferred(days), status = '预报读取中', chosen = false;
  const byId = new Map(w.spots.map(s => [s.id,s]));
  const wishes = w.wishes.filter(v => v.date >= today());
  $('wishes').innerHTML = '<strong>💛 她想去</strong>' + (wishes.map(v => {
    const s = byId.get(v.spotId);
    return `<div>${escapeText(v.date)} · ${escapeText(s?.name || v.spotName || v.spotId)}
      ${v.note ? '<p>' + escapeText(v.note) + '</p>' : ''}${s ? guide(s, {date:v.date}) : '<p>已移出当前清单，先核实开放情况。</p>'}</div>`;
  }).join('') || '<p>还没有同步到接下来的出游心愿。</p>');
  function draw() {
    const recommended = preferred(days);
    $('weekDays').innerHTML = days.map((d,i) => `<button data-slot="${i}" aria-pressed="${day === d}" ${d.date < today() ? 'disabled' : ''}>
      <b>${d.label} · ${short(d.date)}</b><small>${summary(d)}</small><small>${windowFor(d)}</small></button>`).join('');
    $('weekWeather').textContent = '余杭 · Open-Meteo · ' + status + '。' + (recommended.code != null ? '建议' + recommended.label + '。' : '') + advice[mode(day)];
    const spots = rank(w.spots, day, w.rest).filter(s => (!$('ring').value || s.ring === +$('ring').value) &&
      (!$('kind').value || s.type === $('kind').value));
    $('weekCount').textContent = day.label + '可选 ' + spots.length + ' 条 · 全库 ' + w.spots.length + ' 条';
    const open = new Set([...host.querySelectorAll('details[open]')].map(el => el.dataset.id));
    host.innerHTML = spots.map(s => guide(s,day)).join('') || '<p>当天没有匹配的去处，试试其他条件。</p>';
    [...host.children].forEach((el,i) => {
      if (!spots[i]) return;
      el.dataset.id = spots[i].id;
      el.open = open.has(spots[i].id);
    });
  }
  $('ring').onchange = $('kind').onchange = draw;
  $('weekDays').onclick = e => {
    const btn = e.target.closest('button');
    if (btn) { chosen = true; day = days[btn.dataset.slot]; draw(); }
  };
  draw();
  forecast().then(f => {
    if (!host.isConnected) return;
    days = f.days;
    status = f.status;
    day = (chosen && days.find(d => d.date === day.date)) || preferred(days);
    draw();
  });
}

function render(data) {
  const end = today();
  const days = data.days.filter(day => day.date <= end);
  const byDate = new Map(days.map(day => [day.date, day]));
  const fortnight = Array.from({ length: 14 }, (_, i) => {
    const date = dateAt(end, -i);
    return byDate.get(date) || { date, gutLogs: [], meals: [], notes: [], suspectTriggers: [] };
  });
  const week = fortnight.slice(0, 7);
  const active = week.filter(day => day.workoutDay);
  const snack = value => value == null ? '未记录' : value ? '已加餐' : '未加餐';
  const exercise = active.map(d => `<div class="row item"><strong>${short(d.date)}</strong><span>练前 · ${snack(d.preSnack)}</span><span>练后 · ${snack(d.postSnack)}</span></div>`).join('');
  const triggers = data.triggers.map(([name, n]) => `<div class="row item"><span>${escapeText(name)}</span><b>${n} 次</b></div>`).join('');
  const alerts = data.alerts.map(text => '<div class="item">' + escapeText(text) + '</div>').join('');
  const hasWeekend = !!data.weekend?.spots;
  $('board').innerHTML = `<div class="intro"><h1>她的健康手记</h1><p>${short(end)} 今天 · ${days.length ? '最近记录 ' + short(days.at(-1).date) : '等待第一条记录'}</p></div>`
    + (hasWeekend ? `<div class="h-seg" id="hSeg" data-active="0" role="tablist" aria-label="看板分区">
        <i class="h-seg-thumb" aria-hidden="true"></i>
        <button type="button" role="tab" data-hpanel="health" aria-selected="true">📊 健康趋势与预警</button>
        <button type="button" role="tab" data-hpanel="weekend" aria-selected="false">🚗 周末自驾全攻略</button>
      </div>` : '')
    + `<div id="hPanelHealth">`
    + nutrition(week)
    + section('预警列表', '更新于 ' + short(data.asOf), alerts || '<p>已有记录中暂无预警</p>', alerts ? 'warning' : '')
    + weight(days, fortnight)
    + timeline(fortnight)
    + section('疑似诱因', '全部记录 · 仅供观察', triggers || '<p>暂无</p>')
    + section('运动与加餐', '近 7 天有运动记录 ' + active.length + ' 天', exercise || '<p>暂无运动记录</p>')
    + section('每周小结', '', optional(data.weeklySummary, '暂无'))
    + `</div>`
    + `<div id="hPanelWeekend"${hasWeekend ? ' hidden' : ''}>`
    + weekendBlock(data.weekend, data.asOf)
    + `</div>`;
  initWeekend(data.weekend);
  const seg = $('hSeg');
  if (seg) {
    seg.onclick = e => {
      const btn = e.target.closest('button[data-hpanel]');
      if (!btn) return;
      const isWeekend = btn.dataset.hpanel === 'weekend';
      seg.dataset.active = isWeekend ? '1' : '0';
      seg.querySelectorAll('button[data-hpanel]').forEach(b => b.setAttribute('aria-selected', String(b === btn)));
      $('hPanelHealth').hidden = isWeekend;
      $('hPanelWeekend').hidden = !isWeekend;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  }
  $('board').onclick = event => {
    const button = event.target.closest('button[data-day]');
    if (!button) return;
    const selected = button.getAttribute('aria-expanded') === 'true';
    $('detail')?.remove();
    for (const b of $('board').querySelectorAll('button[data-day]')) {
      b.setAttribute('aria-expanded', String(!selected && b === button));
      b.setAttribute('aria-pressed', String(!selected && b === button));
    }
    if (!selected) button.insertAdjacentHTML('afterend', details(fortnight[button.dataset.day]));
  };
}

function lock() {
  $('board').replaceChildren();
  $('board').onclick = null;
  $('forget').hidden = $('board').hidden = true;
  $('gate').hidden = false;
  $('login').reset();
  $('error').textContent = '';
  window.scrollTo(0, 0);
}
function forget() {
  lock();
  try { localStorage.removeItem(storageKey); }
  catch { $('error').textContent = '无法清除本地存储，请在浏览器中清除此站点的数据。'; }
}
async function unlock(savedKey) {
  if ($('enter').disabled) return;
  $('error').textContent = '';
  $('enter').disabled = true;
  $('enter').textContent = '正在解锁…';
  let box;
  try {
    const res = await fetch('./data.enc.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('fetch');
    box = await res.json();
    const raw = savedKey || await privateData.derive(box, $('phrase').value.trim());
    const data = await privateData.open(box, raw, 'pbkdf2');
    render(data);
    if (!savedKey && $('remember').checked) {
      try { localStorage.setItem(storageKey, raw); }
      catch { $('board').insertAdjacentHTML('afterbegin', '<p>此设备无法记住密钥，关闭页面后请重新输入口令。</p>'); }
    }
    $('login').reset();
    $('gate').hidden = true;
    $('board').hidden = $('forget').hidden = false;
  } catch (err) {
    if (savedKey && box) forget();
    $('error').textContent = !box ? '暂时无法读取手记，请稍后再试。'
      : savedKey ? '请重新输入口令。'
      : err.name === 'OperationError' ? '口令不正确，请检查拼写后重试。'
      : '暂时无法解锁，请用新版浏览器通过 HTTPS 打开。';
  } finally {
    $('enter').disabled = false;
    $('enter').textContent = '解锁手记';
  }
}
$('login').addEventListener('submit', event => {
  event.preventDefault();
  unlock();
});
$('forget').onclick = forget;
window.addEventListener('storage', e => { if ((!e.key || e.key === storageKey) && !e.newValue) lock(); });
function restore() {
  let raw;
  try { raw = localStorage.getItem(storageKey); } catch {}
  if (raw) unlock(raw);
}
window.addEventListener('pagehide', lock);
window.addEventListener('pageshow', e => { if (e.persisted) restore(); });
restore();

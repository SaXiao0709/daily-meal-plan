import { calendar, config, distance, mergeCycle, phaseAt, today, validDate } from './cycle.mjs';
import { drawChart, guides, guideText } from './cycle-chart.mjs';

const $ = suffix => document.getElementById('cycle'+suffix);
const storage = 'tianshiyun.cycle.v1';
const short = date => date.slice(5).replace('-','/');
const countdown = date => {
  const days = distance(today(),date);
  return days > 0 ? days+' 天后' : days === 0 ? '今天' : '进行中';
};
const moods = ['😤 烦躁别惹我','🥺 委屈想抱抱','😶‍🌫️ 莫名焦虑/低落','😴 嗜睡没力气','🍫 超馋甜食/碳水'];
const symptoms = ['🎈 经前/经期微胀气','😣 小肚子坠痛/怕冷','🫄 胸胀/水肿'];
const dates = $('Dates'), settings = $('Settings');
const uid = () => crypto.randomUUID();
const iso = () => new Date().toISOString();
let data = mergeCycle(loadJSON(storage,null) || {},INBOX_DATA?.cycleData || {});
let selected, editing, renderedDay, sending = false;

function persist() {
  try {
    localStorage.setItem(storage,JSON.stringify(data));
    return true;
  } catch {
    showToast('本机空间不足，记录只保留在当前页面');
    return false;
  }
}

function plot() {
  const current = phaseAt(data), model = calendar(data,data.cycles.at(-1));
  const marker = current && current.key !== 'pending' ? current.dayInCycle : null;
  const key = selected || (marker ? current.key : 'menstrual');
  $('Plot').innerHTML = drawChart(model,marker,key);
  for (const el of $('Phases').children) el.setAttribute('aria-pressed',el.dataset.phase === key);
  const range = marker && key === 'ovulation' ?
    '预计窗口 '+short(current.ovulationStart)+' – '+short(current.ovulationEnd) : '';
  const {guide,food} = guideText(key,range);
  $('Guide').innerHTML = guide;
  $('Food').innerHTML = food;
}

function render() {
  renderedDay = today();
  const current = phaseAt(data), last = data.cycles.at(-1);
  const pending = current?.key === 'pending';
  $('Date').textContent = short(renderedDay)+' · 今天';
  $('Brief').textContent = !current ? '周期小档案 · 记录第一次经期' :
    pending ? '预计来潮日已到 · 等待新记录' : current.label+' · '+guides[current.key][3];
  if (!current || pending) {
    $('Now').innerHTML = pending ?
      `<h2>等你更新这一轮</h2><p>上次记录后第 ${current.dayInCycle} 天，原预计 ${short(current.nextPeriodDate)} 来潮。等你确认后再更新预测。</p>` :
      '<h2>从第一次记录开始</h2><p>还没有记录。记下来潮首日，或展开下方补录，看看自己的周期节奏。</p>';
  } else {
    const stat = (label,date) => `<div><span>${label}</span><b>${short(date)}</b><small>${countdown(date)}</small></div>`;
    $('Now').innerHTML = `<div class="cy-row"><h2>${guides[current.key][0]} ${current.label}</h2>
      <small>周期第 ${current.dayInCycle} 天</small></div><p>${current.hormones} · ${guides[current.key][3]}</p>
      <div class="cy-stats">${stat('预计排卵日',current.nextOvulationDate)}
      ${stat('经前窗口',current.nextPmsStartDate)}${stat('下次经期',current.nextPeriodDate)}</div>`;
  }
  $('Punch').disabled = last?.endDate === renderedDay;
  $('Punch').textContent = $('Punch').disabled ? '🌸 今天已记录结束' :
    current?.key === 'menstrual' ? '🌸 大姨妈今天结束啦' : '🩸 今天大姨妈来了';
  dates.elements.start.max = dates.elements.end.max = renderedDay;
  $('History').innerHTML = data.cycles.map((c,i) =>
    `<div class="cy-row"><span>${c.startDate} 至 ${c.endDate || '未填结束日'}</span>
      <button data-edit="${i}">修改</button><button data-delete="${i}">删除</button></div>`).reverse().join('') ||
    '<p>还没有经期记录</p>';
  for (const field of settings.querySelectorAll('select')) field.value = data[field.name];
  $('Auto').checked = data.autoRemind;
  $('Logs').replaceChildren();
  for (const log of data.pmsLogs.slice().reverse()) {
    const line = document.createElement('p');
    line.textContent = [log.date,log.time,log.remindHusband ? '护驾提醒' : '心情',
      log.moods,log.symptoms,log.message || log.note].filter(Boolean).join(' ');
    $('Logs').append(line);
  }
  if (!data.pmsLogs.length) $('Logs').textContent = '还没有心情记录';
  plot();
}

async function sync(action,pmsAlert) {
  const saved = persist();
  selected = null;
  render();
  const now = new Date(Date.now()+8*3600000).toISOString();
  const payload = {
    type:'cycle_log',action,date:now.slice(0,10),time:now.slice(11,16),appVersion:'4.1',
    updatedAt:data.updatedAt,configAt:data.configAt,cycleConfig:config(data),
    cycles:data.cycles.map(({id,startDate,endDate,periodLengthDays,updatedAt}) =>
      ({id,startDate,endDate:endDate || null,periodLengthDays,updatedAt})),
    deletedStarts:data.deletedStarts,currentPhase:phaseAt(data),pmsAlert
  };
  const notify = pmsAlert?.remindHusband;
  const prefix = saved ? '本机已记好' : '仅暂存本页';
  if (pmsAlert) $('Feedback').textContent = prefix+'，正在提交…';
  const result = /^https:\/\//i.test(getWebhook()) ?
    await (notify ? sendForReply(payload) : postWebhook(payload)) : {ok:false,reason:'no_url'};
  const message = !result.ok ? prefix+(result.reason === 'no_url' ? '，请先绑定安全互动通道再同步' : '，同步失败，请稍后重试') :
    result.opaque ? prefix+'，已发出请求，暂无法确认送达' :
    notify ? '💌 '+prefix+'，护驾请求已提交，去「今日」等回复吧！' : prefix+'，同步请求已提交';
  if (pmsAlert) $('Feedback').textContent = message;
  showToast(message);
  return result;
}

function savePeriod(startDate,endDate,original,action) {
  if (!validDate(startDate) || startDate > today() ||
      (endDate && (!validDate(endDate) || endDate < startDate || endDate > today()))) {
    return showToast('请检查起止日期，不能晚于今天');
  }
  const previous = data.cycles.find(c => c.startDate === original);
  if (original && !previous) return showToast('记录已变更，请重新选择');
  const others = data.cycles.filter(c => c !== previous);
  if (others.some(c => c.startDate <= (endDate || startDate) && (c.endDate || c.startDate) >= startDate))
    return showToast('和已有记录重叠啦，请直接修改那一条');
  const updatedAt = iso();
  if (original && original !== startDate) data.deletedStarts[original] = updatedAt;
  delete data.deletedStarts[startDate];
  others.push({...previous,id:previous?.id || uid(),startDate,endDate,updatedAt,
    periodLengthDays:endDate ? distance(startDate,endDate)+1 : data.defaultPeriodLength});
  data.cycles = others.sort((a,b) => a.startDate.localeCompare(b.startDate));
  data.updatedAt = updatedAt;
  dates.reset();
  sync(action).then(checkWindow);
}

$('Punch').onclick = () => {
  const last = data.cycles.at(-1);
  if (phaseAt(data)?.key === 'menstrual') savePeriod(last.startDate,today(),last.startDate,'period_end');
  else savePeriod(today(),null,null,'period_start');
};
dates.onreset = () => { editing = null; $('Save').textContent = '补录经期'; };
dates.onsubmit = e => {
  e.preventDefault();
  savePeriod(dates.elements.start.value,dates.elements.end.value || null,editing,editing ? 'cycle_update':'period_start');
};
$('History').onclick = e => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const c = data.cycles[btn.dataset.edit ?? btn.dataset.delete];
  if (btn.hasAttribute('data-edit')) {
    editing = dates.elements.start.value = c.startDate;
    dates.elements.end.value = c.endDate || '';
    $('Save').textContent = '保存修改';
    dates.scrollIntoView({block:'center'});
  } else if (confirm('删除 '+c.startDate+' 开始的记录？')) {
    data.updatedAt = data.deletedStarts[c.startDate] = iso();
    data.cycles = data.cycles.filter(item => item !== c);
    dates.reset();
    sync('cycle_update').then(checkWindow);
  }
};
for (const [name,min,max] of [['defaultCycleLength',21,40],['defaultPeriodLength',3,8],['pmsLeadDays',5,7]]) {
  for (let i=min;i<=max;i++) settings.elements[name].add(new Option(i+' 天',i));
}
settings.onsubmit = e => {
  e.preventDefault();
  for (const field of settings.querySelectorAll('select')) data[field.name] = Number(field.value);
  data.configAt = data.updatedAt = iso();
  const last = data.cycles.at(-1);
  if (last && !last.endDate) {
    last.periodLengthDays = data.defaultPeriodLength;
    last.updatedAt = data.updatedAt;
  }
  sync('cycle_update').then(checkWindow);
};
$('Auto').onchange = () => {
  data.autoRemind = $('Auto').checked;
  data.configAt = data.updatedAt = iso();
  sync('cycle_update').then(checkWindow);
};
$('Phases').innerHTML = Object.entries(guides).map(([key,[icon,label,color]]) =>
  `<button data-phase="${key}" style="--tint:${color}">${icon}<br>${label}</button>`).join('');
$('Plot').onclick = $('Phases').onclick = e => {
  const key = e.target.closest('[data-phase]')?.dataset.phase;
  if (key) { selected = key; plot(); }
};
for (const label of [...moods,...symptoms]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-pressed','false');
  button.onclick = () => button.setAttribute('aria-pressed',button.getAttribute('aria-pressed') !== 'true');
  $('Tags').append(button);
}

async function record(force,windowStart) {
  if (sending) return;
  const checked = windowStart ? [] : [...$('Tags').querySelectorAll('[aria-pressed=true]')];
  const chosen = checked.map(el => el.textContent);
  const message = windowStart ? '经前窗口到了，这几天请温柔一点。' : $('Note').value.trim();
  if (!force && !chosen.length && !message) return showToast('先选一项心情或写句话吧');
  const updatedAt = iso();
  const current = phaseAt(data);
  const log = {
    id:windowStart ? 'pms-'+windowStart : uid(),updatedAt,date:today(),
    time:new Date(Date.now()+8*3600000).toISOString().slice(11,16),
    phase:current?.key,dayInCycle:current?.dayInCycle,windowStart,
    remindHusband:force || (data.autoRemind && chosen.includes(moods[0])),
    moods:moods.filter(m => chosen.includes(m)),symptoms:symptoms.filter(s => chosen.includes(s)),message
  };
  data.updatedAt = updatedAt;
  data.pmsLogs.push(log);
  sending = $('Alert').disabled = $('Log').disabled = true;
  try {
    const response = await sync(log.remindHusband ? 'pms_alert':'cycle_update',log);
    if (response.ok && !windowStart) {
      checked.forEach(el => el.setAttribute('aria-pressed','false'));
      if ($('Note').value.trim() === message) $('Note').value = '';
    }
  } finally { sending = $('Alert').disabled = $('Log').disabled = false; }
}
$('Alert').onclick = () => record(true);
$('Log').onclick = () => record(false);
function checkWindow() {
  const current = phaseAt(data);
  if (document.hidden || !data.autoRemind || current?.key !== 'pms' || !/^https:\/\//i.test(getWebhook())) return;
  if (!data.pmsLogs.some(log => log.remindHusband && log.date >= current.nextPmsStartDate && log.date <= today()))
    record(true,current.nextPmsStartDate);
}
function receive(archive) {
  const merged = mergeCycle(data,archive);
  if (JSON.stringify(merged) !== JSON.stringify(data)) {
    data = merged;
    persist();
    render();
  }
  checkWindow();
}
window.addEventListener('cycle-inbox',e => receive(e.detail));
window.addEventListener('storage',e => {
  if (e.key === storage && e.newValue) receive(loadJSON(storage,{}));
});
function refresh() {
  if (document.hidden) return;
  if (renderedDay !== today()) { selected = null; render(); }
  checkWindow();
}
document.addEventListener('visibilitychange',refresh);
setInterval(refresh,60000);
if (INBOX_DATA?.cycleData) persist();
render();
checkWindow();

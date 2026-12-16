// All calendar arithmetic uses date-only ISO strings. Day 1 is a recorded start.
const day = 86400000;
export const shift = (date, delta) => new Date(Date.parse(date) + delta * day).toISOString().slice(0, 10);
export const distance = (a,b) => (Date.parse(b) - Date.parse(a)) / day;
export const validDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) && shift(d,0) === d;
export const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0,10);
const bounded = (value,min,max,fallback) => Number.isInteger(value) && value >= min && value <= max ? value : fallback;
export function config(data = {}) {
  return {
    defaultCycleLength: bounded(data.defaultCycleLength,21,40,28),
    defaultPeriodLength: bounded(data.defaultPeriodLength,3,8,5),
    pmsLeadDays: bounded(data.pmsLeadDays,5,7,5),
    autoRemind: data.autoRemind !== false
  };
}

const stamp = value => Date.parse(value) || 0;
const rows = value => Array.isArray(value) ? value : [];
// Old archives have a document timestamp only. Freeze it onto each row before
// merging, so a subsequent settings edit never makes every old row newer.
export function mergeCycle(local = {}, remote = {}) {
  const cycles = new Map(), logs = new Map(), deleted = {};
  for (const data of [remote,local]) {
    for (const [date,at] of Object.entries(data.deletedStarts || {})) {
      if (validDate(date) && stamp(at) > stamp(deleted[date])) deleted[date] = at;
    }
    function keep(map,key,row) {
      const updatedAt = row.updatedAt || data.updatedAt || '';
      if (stamp(updatedAt) >= stamp(map.get(key)?.updatedAt)) map.set(key,{...row,updatedAt});
    }
    for (const row of rows(data.cycles)) {
      if (validDate(row?.startDate) && (!row.endDate || (validDate(row.endDate) && row.endDate >= row.startDate)))
        keep(cycles,row.startDate,row);
    }
    for (const row of rows(data.pmsLogs)) {
      if (validDate(row?.date)) keep(logs,row.id || JSON.stringify([row.date,row.time,row.moods,row.symptoms,
        row.note || row.message,row.remindHusband]),row);
    }
  }
  const updatedAt = stamp(local.updatedAt) >= stamp(remote.updatedAt) ? local.updatedAt : remote.updatedAt;
  const settings = stamp(local.configAt || local.updatedAt) >= stamp(remote.configAt || remote.updatedAt)
    ? {...remote,...local} : {...local,...remote};
  return {
    ...config(settings), updatedAt:updatedAt || '', configAt:settings.configAt || settings.updatedAt || '',
    deletedStarts:deleted,
    cycles:[...cycles.values()].filter(r => !deleted[r.startDate] || stamp(r.updatedAt) > stamp(deleted[r.startDate]))
      .sort((a,b) => a.startDate.localeCompare(b.startDate)),
    pmsLogs:[...logs.values()].sort((a,b) => a.date.localeCompare(b.date) ||
      String(a.time || '').localeCompare(String(b.time || '')) || stamp(a.updatedAt)-stamp(b.updatedAt))
  };
}

export const phases = {
  menstrual:['经期','雌激素和孕激素都较低'],
  follicular:['卵泡期','雌激素逐渐回升，孕激素较低'],
  ovulation:['排卵期','雌激素先达峰，随后出现 LH 峰'],
  luteal:['黄体平稳期','孕激素升高，雌激素有小高峰'],
  pms:['经前 PMS 敏感期','孕激素和雌激素逐渐回落']
};
export function calendar(data,record) {
  const {defaultCycleLength:length,defaultPeriodLength,pmsLeadDays} = config(data);
  const bleeding = record?.endDate ? distance(record.startDate,record.endDate)+1 : defaultPeriodLength;
  const ovulation = length-14+1, pms = length-pmsLeadDays+1;
  const keys = Array.from({length},(_,i) => {
    const d = i+1;
    if (d <= bleeding) return 'menstrual';
    if (d < ovulation-3) return 'follicular';
    if (d <= ovulation+1) return 'ovulation';
    return d < pms ? 'luteal' : 'pms';
  });
  return {length,bleeding,ovulation,pms,keys};
}

export function phaseAt(data,asOf = today()) {
  const record = data.cycles.filter(c => c.startDate <= asOf).at(-1);
  if (!record) return null;
  const {length,keys,ovulation,pms} = calendar(data,record);
  const dayInCycle = distance(record.startDate,asOf)+1;
  const date = n => shift(record.startDate,n-1);
  const nextPeriodDate = date(length+1);
  // Don't fabricate a new period or automatically alert from stale predictions.
  if (dayInCycle > length) return {key:'pending',label:'等待新记录',dayInCycle,nextPeriodDate};
  const key = keys[dayInCycle-1];
  const windowDay = dayInCycle > ovulation+1 ? ovulation+length : ovulation;
  return {key,label:key === 'menstrual' ? '经期第 '+dayInCycle+' 天' : phases[key][0],
    dayInCycle,hormones:phases[key][1],nextPeriodDate,
    nextOvulationDate:date(dayInCycle > ovulation ? ovulation+length : ovulation),
    ovulationStart:date(windowDay-3),ovulationEnd:date(windowDay+1),
    nextPmsStartDate:date(pms),pmsEnd:date(length)};
}

export function radar(data,asOf = today()) {
  const currentPhase = phaseAt(data,asOf);
  const recent = data.pmsLogs.filter(log => log.date <= asOf && distance(log.date,asOf) <= 6);
  const alert = recent.filter(log => log.remindHusband === true && distance(log.date,asOf) <= 1).at(-1);
  const high = !!alert || currentPhase?.key === 'pms' ||
    (currentPhase?.key === 'menstrual' && currentPhase.dayInCycle <= 2);
  return {currentPhase,high,alert,recent:recent.slice(-3)};
}

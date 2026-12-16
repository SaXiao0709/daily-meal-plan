import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { localDir, parse } from './crypto.mjs';
import { config, mergeCycle, radar, shift, validDate } from '../cycle.mjs';

export async function readCycle(directory = localDir) {
  const path = join(directory,'menstrual_cycle.json');
  try {
    const data = parse(await readFile(path,'utf8'),path);
    if (!Array.isArray(data?.cycles) || data.cycles.some(c => !validDate(c?.startDate) ||
        (c.endDate != null && (!validDate(c.endDate) || c.endDate < c.startDate))) ||
        (data.pmsLogs != null && (!Array.isArray(data.pmsLogs) || data.pmsLogs.some(l => !validDate(l?.date)))))
      throw Error('周期档案格式错误，请检查周期及心情记录');
    return data;
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

export function buildRadar(archive,days,asOf) {
  const starts = [];
  for (const {date,menstruation:m} of days) {
    if (!m || date > asOf) continue;
    if (validDate(m.startDate)) starts.push({startDate:m.startDate,endDate:m.endDate});
    else if (m.status === 'start' || m.status === 'period_start') starts.push({startDate:date});
    else if (Number.isInteger(m.day) && m.day >= 1 && m.day <= 14) {
      starts.push({startDate:shift(date,1-m.day),endDate:['end','period_end'].includes(m.status) ? date : null});
    }
  }
  // A corrected or deleted start in the dedicated archive takes precedence over diary hints.
  const latest = mergeCycle(archive).cycles.at(-1);
  const fallback = starts.filter(c => !latest || c.startDate > latest.startDate);
  const data = mergeCycle(archive,{cycles:fallback});
  const last = data.cycles.filter(c => c.startDate <= asOf).at(-1);
  const cycles = last ? [{startDate:last.startDate,endDate:last.endDate || null}] : [];
  const pmsLogs = data.pmsLogs.filter(l => l.date <= asOf && l.date >= shift(asOf,-6)).map(
    ({date,time,moods,symptoms,note,message,remindHusband}) => ({date,time,moods,symptoms,message:message || note,remindHusband}));
  const snapshot = {...config(data),cycles,pmsLogs};
  return {...snapshot,...radar(snapshot,asOf)};
}

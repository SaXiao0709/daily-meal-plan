import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cli, localDir, root, readKeys, parse, publish } from './crypto.mjs';

const dayMs = 86400000;
const offset = (date, n) => new Date(Date.parse(date) + n * dayMs).toISOString().slice(0, 10);
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const snackFields = ['preSnack', 'postSnack'];

function addRecord(day, row, line) {
  const invalid = field => { throw new Error('健康日志第 ' + line + ' 行的 ' + field + ' 格式错误'); };
  for (const field of ['weightKg', 'protein', 'kcal']) {
    if (row[field] == null) continue;
    if (!Number.isFinite(row[field]) || row[field] < 0) invalid(field);
    if (field === 'weightKg') day.weightKg = row.weightKg;
    else day[field] = (day[field] ?? 0) + row[field];
  }
  for (const field of ['partial', 'workoutDay', ...snackFields]) {
    if (row[field] == null) continue;
    if (typeof row[field] !== 'boolean') invalid(field);
    day[field] = row[field];
  }
  if (row.kind === 'exercise' && row.workoutDay == null) day.workoutDay = true;
  for (const field of ['meals', 'suspectTriggers', 'gutLogs']) {
    if (row[field] == null) continue;
    if (!Array.isArray(row[field])) invalid(field);
    for (const item of row[field]) {
      if (field === 'gutLogs') {
        if (typeof item?.feeling !== 'string' ||
            (item.unwell != null && typeof item.unwell !== 'boolean') ||
            (item.time != null && typeof item.time !== 'string') ||
            (row.time != null && typeof row.time !== 'string')) invalid(field);
        const feeling = item.feeling.trim();
        if (!feeling || feeling === '未填') continue;
        day.gutLogs.push({ time: item.time || row.time, period: item.period, feeling, note: item.note,
          unwell: item.unwell ?? !/^(很舒服|舒服|正常|无不适|无明显不适|无胀气)$/.test(feeling) });
      } else {
        if (typeof item !== 'string') invalid(field);
        if (item.trim()) day[field].push(item.trim());
      }
    }
  }
  if (row.note) day.notes.push(row.note);
  for (const field of ['kcalRange', 'proteinRange']) {
    if (row[field] == null) continue;
    if (!Array.isArray(row[field]) || row[field].length !== 2 || !row[field].every(Number.isFinite)) invalid(field);
    day[field] = row[field];
  }
}

function alertsFor(days, asOf) {
  const alerts = [];
  const byDate = new Map(days.map(day => [day.date, day]));
  const recent = days.filter(day => day.date >= offset(asOf, -6) && day.date <= asOf);
  const low = d => d && !d.partial && d.kcal != null && d.kcal < 1500;
  const pair = recent.slice().reverse().find(d => low(d) && low(byDate.get(offset(d.date, -1))));
  if (pair) alerts.push('截至 ' + pair.date.slice(5) + '，连续两天记录的热量低于 1500 千卡。');
  const latest = recent.filter(day => day.weightKg != null).at(-1);
  if (latest) {
    const previous = byDate.get(offset(latest.date, -7));
    if (previous?.weightKg - latest.weightKg > 0.5) {
      alerts.push(latest.date.slice(5) + ' 的晨重比一周前下降超过 0.5 公斤。');
    }
  }
  const previous = days.filter(day => day.date >= offset(asOf, -13) && day.date < offset(asOf, -6));
  const bloating = group => group.flatMap(day => day.gutLogs).filter(log => log.unwell && /胀/.test(log.feeling)).length;
  const now = bloating(recent), before = bloating(previous);
  if (previous.some(day => day.gutLogs.length) && now >= 3 && now >= 2 * before && now - before >= 2) {
    alerts.push('最近 7 天记录胀气 ' + now + ' 次，前 7 天为 ' + before + ' 次。');
  }
  return alerts;
}

export function summarize(text, asOf = today()) {
  const grouped = new Map(), counts = new Map();
  let weeklySummary, weekend;
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    if (!raw.trim()) continue;
    const row = parse(raw, '健康日志第 ' + (i + 1) + ' 行');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row?.date) || !Number.isFinite(Date.parse(row.date)) || offset(row.date, 0) !== row.date) {
      throw new Error('健康日志第 ' + (i + 1) + ' 行需要有效日期 YYYY-MM-DD');
    }
    const day = grouped.get(row.date) || { date: row.date, gutLogs: [], meals: [], suspectTriggers: [], notes: [] };
    addRecord(day, row, i + 1);
    grouped.set(row.date, day);
    if ('weeklySummary' in row) weeklySummary = row.weeklySummary;
    if ('weekend' in row) weekend = row.weekend;
  }
  const days = [...grouped.values()].sort((a, b) => a.date.localeCompare(b.date));
  for (const d of days) {
    for (const food of d.suspectTriggers) counts.set(food, (counts.get(food) || 0) + 1);
    d.gutLogs.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
    if (d.workoutDay) {
      for (const [index, field] of snackFields.entries()) {
        const match = index ? /(?:练|训练|运动|课)后.*加餐/ : /(?:练|训练|运动|课)前.*加餐/;
        if (d[field] == null && d.meals.some(m => match.test(m) && !/未|没有|没吃|跳过/.test(m))) d[field] = true;
      }
    }
  }
  return { asOf, days, triggers: [...counts].sort((a, b) => b[1] - a[1]),
    weeklySummary, weekend, alerts: alertsFor(days, asOf) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await cli(`node tools/build_husband.mjs  汇总 ~/.local/share/tianshiyun/health_log.jsonl 并加密至 husband/data.enc.json。
同日 kcal / protein 按增量相加，晨重和布尔字段取当日最后一次填写。部分日填 partial:true，补全后填 false。
加餐用 preSnack / postSnack 布尔值。weeklySummary / weekend 取最后提供的值，用 null 清空。`, async () => {
    const path = join(root, 'husband/data.enc.json');
    const data = summarize(await readFile(join(localDir, 'health_log.jsonl'), 'utf8'));
    // One random salt per dashboard keeps a remembered derived key valid across rebuilds.
    // AES-GCM still uses a fresh 96-bit IV for every publication.
    let salt;
    try { salt = parse(await readFile(path, 'utf8'), path).salt; }
    catch (err) { if (err.code !== 'ENOENT') throw err; }
    await publish(path, data, (await readKeys()).husbandPassphrase, 'pbkdf2', salt);
    console.log('汇总 ' + data.days.length + ' 天记录');
  });
}

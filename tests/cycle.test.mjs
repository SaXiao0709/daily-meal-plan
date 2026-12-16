import test from 'node:test';
import assert from 'node:assert/strict';
import { calendar, config, distance, mergeCycle, phaseAt, radar, shift } from '../cycle.mjs';
import { drawChart } from '../cycle-chart.mjs';
import { buildRadar } from '../tools/cycle.mjs';
import { summarize } from '../tools/build_husband.mjs';
import { encrypt, decrypt, random } from '../tools/crypto.mjs';

const start = '2032-02-18';
const at = day => shift(start,day-1);
const model = (extra = {}) => mergeCycle({cycles:[{startDate:start}],...extra});
const phase = day => phaseAt(model(),at(day));

test('empty, future, overdue and invalid records never create a period', () => {
  assert.equal(phaseAt(mergeCycle(),start),null);
  assert.equal(phase(0),null);
  assert.equal(phase(29).key,'pending');
  assert.equal(phase(57).key,'pending');
  assert.equal(mergeCycle({cycles:[{startDate:'2031-02-29'},{startDate:start,endDate:at(0)}]}).cycles.length,0);
  assert.equal(shift('2031-12-31',1),'2032-01-01');
  assert.equal(shift('2032-02-28',1),'2032-02-29');
});

test('phase starts, explicit end and calendar predictions across leap February', () => {
  for (const [key,days] of Object.entries({
    menstrual:[1,5],follicular:[6,11],ovulation:[12,15,16],luteal:[17,23],pms:[24,28]
  })) for (const d of days) {
    assert.equal(phase(d).key,key);
    assert.equal(phase(d).dayInCycle,d);
  }
  const c = phase(1);
  assert.equal(c.nextOvulationDate,'2032-03-03');
  assert.equal(c.ovulationStart,'2032-02-29');
  assert.equal(c.ovulationEnd,'2032-03-04');
  assert.equal(c.nextPmsStartDate,'2032-03-12');
  assert.equal(c.nextPeriodDate,'2032-03-17');
  assert.equal(phase(16).nextOvulationDate,at(43));
  assert.equal(phase(17).ovulationStart,at(40));
  assert.equal(phaseAt(model({cycles:[{startDate:start,endDate:at(3)}]}),at(4)).key,'follicular');
  assert.equal(phaseAt(model({cycles:[{startDate:start},{startDate:at(25)}]}),at(25)).dayInCycle,1);
});

test('every allowed cycle and PMS duration has a bounded chart, five-day window and correct countdown', () => {
  for (let length=21;length<=40;length++) for (let lead=5;lead<=7;lead++) {
    const data = model({defaultCycleLength:length,pmsLeadDays:lead,defaultPeriodLength:8});
    const chart = calendar(data), c = phaseAt(data,start);
    assert.equal(chart.keys.length,length);
    assert.equal(distance(start,c.nextPeriodDate),length);
    assert.equal(distance(c.nextOvulationDate,c.nextPeriodDate),14);
    assert.equal(distance(c.ovulationStart,c.ovulationEnd),4);
    assert.equal(distance(c.nextPmsStartDate,c.nextPeriodDate),lead);
    assert.equal(phaseAt(data,at(8)).key,'menstrual'); // recorded bleeding takes priority on overlap
    assert.equal(phaseAt(data,c.nextPmsStartDate).key,'pms');
    assert.equal(phaseAt(data,c.pmsEnd).key,'pms');
    const svg = drawChart(chart,length,'pms');
    assert.equal(svg.match(/<circle /g).length,2);
    assert.doesNotMatch(svg,/NaN|Infinity|undefined/);
  }
  assert.deepEqual(config({defaultCycleLength:45,defaultPeriodLength:2,pmsLeadDays:-2}),config());
});

test('encrypted archive merge preserves replies, local edits, distinct logs and deletion markers', async () => {
  const early = start+'T01:00:00Z', late = start+'T03:00:00Z';
  const archive = {updatedAt:early,cycles:[{startDate:start},{startDate:at(-27)}],
    pmsLogs:[{date:start,time:'08:20',note:'A'}]};
  const raw = {messages:[{id:'test'}],lastReplyAt:early,cycleData:archive};
  const key = random(32), box = await encrypt(raw,key,'raw');
  assert(!JSON.stringify(box).includes(start));
  const opened = await decrypt(box,key);
  assert.deepEqual(opened,raw);
  const local = {updatedAt:late,defaultCycleLength:32,cycles:[{startDate:start,endDate:at(3)}],
    pmsLogs:[{date:start,time:'08:20',note:'B'}],deletedStarts:{[at(-27)]:late}};
  const data = mergeCycle(local,opened.cycleData);
  assert.equal(data.cycles.length,1);
  assert.equal(data.cycles[0].endDate,at(3));
  assert.equal(data.defaultCycleLength,32);
  assert.equal(data.pmsLogs.length,2);
  assert.deepEqual(mergeCycle(data,archive),data);
  assert.equal(mergeCycle(data,{updatedAt:late,cycles:[{startDate:start}]}).cycles[0].endDate,at(3));
  assert.equal(mergeCycle(data,{updatedAt:at(2),cycles:[{startDate:start,endDate:at(4)}]}).cycles[0].endDate,at(4));
});

test('radar elevates only early days, PMS and recent explicit alerts, including before first period', () => {
  for (const d of [1,2,24,28]) assert(radar(model(),at(d)).high);
  for (const d of [3,22,23,29]) assert(!radar(model(),at(d)).high);
  const data = mergeCycle({pmsLogs:[{date:start,remindHusband:true}]});
  assert(radar(data,start).high);
  assert(radar(data,at(2)).high);
  assert(!radar(data,at(3)).high);
  assert(!radar(data,at(0)).high);
});

test('dashboard uses diary day numbers only as fallback and honors corrections', () => {
  const {days} = summarize(JSON.stringify({date:at(2),menstruation:{day:2,status:'ongoing'}}),at(2));
  assert.equal(buildRadar(undefined,days,at(2)).currentPhase.dayInCycle,2);
  assert.equal(buildRadar({cycles:[{startDate:at(-27)}]},days,at(2)).currentPhase.dayInCycle,2);
  assert.equal(buildRadar({cycles:[],deletedStarts:{[start]:at(2)}},days,at(2)).currentPhase,null);
  assert.equal(buildRadar({cycles:[{startDate:at(2)}]},days,at(2)).currentPhase.dayInCycle,1);
});

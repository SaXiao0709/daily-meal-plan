import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildWeekend, summarize } from '../tools/build_husband.mjs';
import { weekendDates, mode, rank, preferred, windowFor, forecast } from '../weekend.mjs';

const catalog = JSON.parse(await readFile(new URL('../weekend.json',import.meta.url)));
const sun = { date:'2026-12-19', code:2, high:12, rain:44 };
const rain = { ...sun, date:'2026-12-20', rain:45 };
const cold = { ...sun, high:9 };

test('Shanghai weekend stays on Sunday and crosses years', () => {
  for (const date of ['2026-12-14','2026-12-19','2026-12-20']) {
    assert.deepEqual(weekendDates(date), [sun.date,rain.date]);
  }
  assert.deepEqual(weekendDates('2026-12-31'), ['2027-01-02','2027-01-03']);
  assert.equal(preferred([sun,rain],rain.date),rain);
  assert.equal(preferred([sun,rain],sun.date),sun);
});

test('weather priority, outdoor effort and event eligibility', () => {
  assert.equal(mode(sun),'sun');
  assert.equal(mode({...sun,high:26}),'sun');
  assert.equal(mode({...cold,code:71}),'wet');
  assert.equal(mode(rain),'wet');
  assert.equal(mode(cold),'cold');
  assert.equal(mode({}),'unknown');
  const spots = [
    { type:'hiking', hike:{km:9,up:100}, minutes:5 },
    { type:'hiking', hike:{km:4,up:401}, minutes:5 },
    { type:'indoor', minutes:30 },
    { type:'hiking', hike:{km:8,up:400}, minutes:20 },
    { type:'scenic', effort:'轻松', easyToilet:true, warm:true, minutes:10 },
    { type:'event', start:sun.date, end:sun.date, minutes:45 }
  ];
  assert.equal(rank(spots,rain)[0],spots[2]);
  assert.equal(rank(spots,cold)[0],spots[4]);
  assert.equal(rank(spots,sun,true)[0],spots[4]);
  assert(rank(spots,sun).slice(0,2).includes(spots[3]));
  assert(rank(spots,sun).includes(spots[5]));
  assert(!rank(spots,rain).includes(spots[5]));
});

test('hourly window requires adjacent future hours with low rain risk', () => {
  const now = new Date('2026-12-19T10:00Z');
  const hours = [9,10,11,13,14,15].map(hour => ({hour,temp:20,code:hour===13?61:1,rain:20}));
  assert.match(windowFor({...sun,hours},now),/14:00–16:00/);
  assert.match(windowFor({...sun,hours:hours.slice(0,5)},now),/无合适/);
});

test('catalog includes all four types and three rings, public records contain no private guide', () => {
  assert(catalog.spots.length >= 16);
  assert.equal(new Set(catalog.spots.map(s=>s.type)).size,4);
  assert.equal(new Set(catalog.spots.map(s=>s.ring)).size,3);
  for (const s of catalog.spots) {
    assert(!('detail' in s || 'navigation' in s || 'meal' in s || 'note' in s));
    assert(s.snack && s.rest && s.toilet);
  }
});

test('private join validates guides and wishes, partial days are not calorie warnings', () => {
  const one = {...catalog,spots:catalog.spots.slice(0,1)};
  const spotId = one.spots[0].id;
  const details = {[spotId]:Object.fromEntries(['navigation','parking','ticket','departure','crowds','facilities','meal','planB'].map(k=>[k,'测试']))};
  const data = row => summarize(JSON.stringify({date:sun.date,kcal:1200,...row}),sun.date);
  const wish = {date:rain.date,spotId,note:'测试'};
  assert.equal(buildWeekend(data({partial:true}),one,details).rest,false);
  const w = buildWeekend(data(),one,details,{wishes:[wish]});
  assert(w.rest);
  assert.equal(w.wishes[0].spotId,spotId);
  assert.equal(w.spots[0].detail.ticket,'测试');
  assert.throws(()=>buildWeekend(data(),one,{}));
  assert.throws(()=>buildWeekend(data(),one,details,[{}]));
  assert.throws(()=>buildWeekend(data(),{...one,spots:[...one.spots,...one.spots]},details));
});

test('weather cache expires after 30 minutes, stale data is labeled and expires after a day', async t => {
  const dates = weekendDates();
  const data = {daily:{time:dates,temperature_2m_min:[4,5],temperature_2m_max:[16,17],weather_code:[0,1],precipitation_probability_max:[5,6]}};
  let saved, calls = 0;
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>saved,setItem:(_,v)=>{saved=v;}}});
  t.after(()=>{if(oldStorage) Object.defineProperty(globalThis,'localStorage',oldStorage);else delete globalThis.localStorage;});
  t.mock.method(globalThis,'fetch',async()=>{if(calls++) throw Error('offline');return {ok:true,json:async()=>data};});
  assert.equal((await forecast()).days[1].high,17);
  await forecast();
  assert.equal(calls,1);
  saved = JSON.stringify({time:Date.now()-31*60000,data});
  assert.match((await forecast()).status,/离线/);
  saved = JSON.stringify({time:Date.now()-86400000,data});
  assert.equal(mode((await forecast()).days[0]),'unknown');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../tools/build_husband.mjs';
import { random, encrypt, decrypt } from '../tools/crypto.mjs';

const summary = rows => summarize(rows.map(row => JSON.stringify(row)).join('\n'), '2030-01-14');

test('raw and derived encryption authenticate ciphertext and use fresh IVs', async () => {
  for (const kdf of ['raw', 'pbkdf2']) {
    const secret = random(32);
    const data = { message: '测试' };
    const box = await encrypt(data, secret, kdf);
    assert.deepEqual(await decrypt(box, secret), data);
    await assert.rejects(decrypt(box, random(32)));
    const again = await encrypt(data, secret, kdf, box.salt);
    assert.notEqual(again.iv, box.iv);
    assert.deepEqual(await decrypt(again, secret), data);
    const bytes = Buffer.from(box.ct, 'base64url');
    bytes[0] ^= 1;
    await assert.rejects(decrypt({ ...box, ct: bytes.toString('base64url') }, secret));
  }
});

test('recent alerts require comparable records and consecutive dates', () => {
  const bloat = { feeling: '胀气' };
  const base = { date: '2030-01-07', weightKg: 70, gutLogs: [bloat] };
  const lunch = { date: '2030-01-13', kcal: 1200 };
  const end = { date: '2030-01-14', kcal: 1499, weightKg: 69, gutLogs: [bloat, bloat, bloat] };
  assert.equal(summary([base, lunch, end]).alerts.length, 3);
  assert.equal(summary([end]).alerts.length, 0);
  assert.equal(summary([base, { ...lunch, partial: true },
    { ...end, weightKg: 69.5, gutLogs: [bloat, bloat] }]).alerts.length, 0);
  assert.equal(summary([{ ...lunch, date: '2030-01-12' }, end]).alerts.length, 0);
  assert.equal(summary([lunch, { ...end, kcal: 1500 }]).alerts.length, 0);
});

test('daily aggregation, exercise, optional fields and triggers', () => {
  const date = '2030-01-14';
  const data = summary([
    { date, kind: 'exercise', meals: ['练后加餐'], preSnack: false, kcal: 100, suspectTriggers: ['A', 'B'] },
    { date, kcal: 300, weeklySummary: '周报', weekend: '计划', suspectTriggers: ['B'], gutLogs: [{ feeling: '很舒服' }] }
  ]);
  assert.equal(data.days.length, 1);
  const [d] = data.days;
  assert.equal(d.kcal, 400);
  assert.equal(d.protein, undefined);
  assert.equal(d.workoutDay, true);
  assert.equal(d.preSnack, false);
  assert.equal(d.postSnack, true);
  assert.equal(d.gutLogs[0].unwell, false);
  assert.equal(data.weeklySummary, '周报');
  assert.equal(data.weekend, '计划');
  assert.deepEqual(data.triggers, [['B', 2], ['A', 1]]);
  assert.throws(() => summary([{ date: '2030-02-30' }]), /日期/);
});

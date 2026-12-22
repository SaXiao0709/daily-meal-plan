import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, stat, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { encrypt, decrypt, random } from '../tools/crypto.mjs';
import {
  validateTravelRequest,
  validateTravelReply,
  mergeTravelReply,
  readTravelInbox,
  recordTravelReply
} from '../tools/travel_inbox.mjs';

test('validateTravelRequest strips unknown fields and enforces travel_chat schema', () => {
  const c = randomUUID(), q = randomUUID();
  const clean = validateTravelRequest({
    type: 'travel_chat',
    conversationId: c,
    questionId: q,
    parentId: null,
    text: '  周六双人苏州一日游，预算1000元  ',
    sentAt: '2026-12-22T08:00:00.000Z',
    healthRecord: 'SHOULD_BE_DROPPED',
    gutLogs: ['bloating']
  });
  assert.deepEqual(clean, {
    type: 'travel_chat',
    conversationId: c,
    questionId: q,
    parentId: null,
    text: '周六双人苏州一日游，预算1000元',
    sentAt: '2026-12-22T08:00:00.000Z'
  });
  assert.equal('healthRecord' in clean, false);
  assert.equal('gutLogs' in clean, false);

  assert.throws(() => validateTravelRequest({ type: 'diary_chat', conversationId: c, questionId: q, parentId: null, text: 'hi' }));
  assert.throws(() => validateTravelRequest({ type: 'travel_chat', conversationId: 'bad', questionId: q, parentId: null, text: 'hi' }));
  assert.throws(() => validateTravelRequest({ type: 'travel_chat', conversationId: c, questionId: q, parentId: null, text: '   ' }));
  assert.throws(() => validateTravelRequest({ type: 'travel_chat', conversationId: c, questionId: q, parentId: null, text: 'a'.repeat(801) }));
  assert.throws(() => validateTravelRequest({ type: 'travel_chat', conversationId: c, questionId: q, parentId: null, text: 'bad\x00char' }));
});

test('mergeTravelReply deduplicates idempotently, rejects conflicts and supports multi-turn chains', () => {
  const c = randomUUID(), q1 = randomUUID(), q2 = randomUUID(), qDupBranch = randomUUID();
  const r1 = {
    type: 'travel_chat',
    conversationId: c,
    questionId: q1,
    parentId: null,
    title: '苏州周末轻松游',
    body: '建议上午拙政园，下午平江路，双人合计约 680 元。',
    tip: '提前在官网预约门票。',
    repliedAt: '2026-12-22T08:02:00.000Z'
  };
  const first = mergeTravelReply(null, r1);
  assert.equal(first.changed, true);
  assert.equal(first.duplicate, false);
  assert.equal(first.store.replies.length, 1);

  // Idempotent retry with identical content
  const dup = mergeTravelReply(first.store, r1);
  assert.equal(dup.changed, false);
  assert.equal(dup.duplicate, true);
  assert.equal(dup.store.replies.length, 1);

  // Conflict: same questionId, different body
  assert.throws(() => mergeTravelReply(first.store, { ...r1, body: '篡改后的回复' }));

  // Conflict: duplicate branch on same conversationId + parentId with different questionId
  assert.throws(() => mergeTravelReply(first.store, { ...r1, questionId: qDupBranch }));

  // Round 2 follow-up with parentId = q1
  const r2 = {
    type: 'travel_chat',
    conversationId: c,
    questionId: q2,
    parentId: q1,
    title: '周六下午雨天室内版',
    body: '保留已订酒店，下午改为苏州博物馆西馆与室内茶馆，少走路防雨。',
    tip: '打车直达正门更省力。',
    repliedAt: '2026-12-22T08:05:00.000Z'
  };
  const second = mergeTravelReply(first.store, r2);
  assert.equal(second.changed, true);
  assert.equal(second.store.replies.length, 2);
  assert.equal(second.store.replies[1].parentId, q1);
});

test('recordTravelReply persists atomically with mode 600 and encrypts cleanly for original client', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'travel-inbox-test-'));
  try {
    assert.equal(await readTravelInbox(dir), undefined);
    const c = randomUUID(), q = randomUUID();
    const reply = validateTravelReply({
      conversationId: c,
      questionId: q,
      parentId: null,
      title: '测试行程',
      body: '双人合计约 520 元，来源：https://example.invalid/suzhou',
      tip: '注意避开午间高峰。'
    });
    const res = await recordTravelReply(reply, dir);
    assert.equal(res.changed, true);
    assert.equal(res.count, 1);

    const fileStat = await stat(join(dir, 'travel_inbox.json'));
    assert.equal(fileStat.mode & 0o777, 0o600);

    const loaded = await readTravelInbox(dir);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].questionId, q);

    // Encrypt with inboxKey and verify original client decrypts while wrong key fails
    const inboxKey = random(32);
    const wrongKey = random(32);
    const payload = { messages: [], lastReplyAt: '2026-12-22T08:00:00+08:00', travelReplies: loaded };
    const box = await encrypt(payload, inboxKey, 'raw');
    const opened = await decrypt(box, inboxKey);
    assert.equal(opened.travelReplies.length, 1);
    assert.equal(opened.travelReplies[0].title, '测试行程');
    await assert.rejects(() => decrypt(box, wrongKey));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('travel.mjs maintains strict privacy isolation from health and husband modules', async () => {
  const src = await readFile(new URL('../travel.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /APP_DATA|gutLogs|menstrual|cycleData|health_log|weekend_wishes|husband/i);
  const husbandSrc = await readFile(new URL('../tools/build_husband.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(husbandSrc, /travel_inbox|travelReplies|travel_chat/);
});

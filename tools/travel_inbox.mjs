import { readFile, rename, writeFile, rm, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cli, localDir, parse, random } from './crypto.mjs';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_REPLIES = 100;
const hasControlChars = s => /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s);

export function validateTravelRequest(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('travel_chat 请求必须是 JSON 对象');
  const { type, conversationId, questionId, parentId, text, sentAt } = raw;
  if (type !== 'travel_chat') throw new Error('请求类型必须是 travel_chat');
  if (typeof conversationId !== 'string' || !UUID_RE.test(conversationId)) throw new Error('conversationId 无效');
  if (typeof questionId !== 'string' || !UUID_RE.test(questionId)) throw new Error('questionId 无效');
  if (parentId !== null && (typeof parentId !== 'string' || !UUID_RE.test(parentId))) throw new Error('parentId 无效');
  if (typeof text !== 'string' || !text.trim() || text.length > 800 || hasControlChars(text)) {
    throw new Error('旅行问题文本无效或超长');
  }
  if (sentAt != null && (typeof sentAt !== 'string' || !Number.isFinite(Date.parse(sentAt)))) {
    throw new Error('sentAt 格式无效');
  }
  return {
    type: 'travel_chat',
    conversationId,
    questionId,
    parentId,
    text: text.trim(),
    ...(sentAt ? { sentAt } : {})
  };
}

export function validateTravelReply(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('旅行回复必须是 JSON 对象');
  const { type = 'travel_chat', conversationId, questionId, parentId = null, title, body, tip = '', repliedAt } = raw;
  if (type !== 'travel_chat') throw new Error('回复类型必须是 travel_chat');
  if (typeof conversationId !== 'string' || !UUID_RE.test(conversationId)) throw new Error('conversationId 无效');
  if (typeof questionId !== 'string' || !UUID_RE.test(questionId)) throw new Error('questionId 无效');
  if (parentId !== null && (typeof parentId !== 'string' || !UUID_RE.test(parentId))) throw new Error('parentId 无效');
  if (typeof title !== 'string' || !title.trim() || title.length > 200 || hasControlChars(title)) {
    throw new Error('回复 title 无效');
  }
  if (typeof body !== 'string' || !body.trim() || body.length > 5000 || hasControlChars(body)) {
    throw new Error('回复 body 无效');
  }
  if (typeof tip !== 'string' || tip.length > 5000 || hasControlChars(tip)) {
    throw new Error('回复 tip 无效');
  }
  const ts = repliedAt == null ? new Date().toISOString() : repliedAt;
  if (typeof ts !== 'string' || !Number.isFinite(Date.parse(ts))) throw new Error('repliedAt 格式无效');
  return {
    type: 'travel_chat',
    conversationId,
    questionId,
    parentId,
    title: title.trim(),
    body: body.trim(),
    tip: tip.trim(),
    repliedAt: ts
  };
}

export function mergeTravelReply(existing, rawReply) {
  const reply = validateTravelReply(rawReply);
  const replies = Array.isArray(existing?.replies) ? existing.replies.map(validateTravelReply) : [];
  const prev = replies.find(r => r.questionId === reply.questionId);
  if (prev) {
    if (prev.conversationId === reply.conversationId && prev.parentId === reply.parentId &&
        prev.title === reply.title && prev.body === reply.body && prev.tip === reply.tip) {
      return { changed: false, duplicate: true, store: { version: 1, replies } };
    }
    throw new Error('questionId 重复且回复内容冲突：' + reply.questionId);
  }
  const branchConflict = replies.find(r => r.conversationId === reply.conversationId && r.parentId === reply.parentId);
  if (branchConflict) {
    throw new Error('同一对话父节点已存在回复，拒绝重复投递：' + reply.conversationId);
  }
  const next = [...replies, reply].slice(-MAX_REPLIES);
  return { changed: true, duplicate: false, store: { version: 1, replies: next } };
}

export async function readTravelInbox(directory = localDir) {
  const path = join(directory, 'travel_inbox.json');
  try {
    const data = parse(await readFile(path, 'utf8'), path);
    if (!Array.isArray(data?.replies)) throw new Error('旅行收件箱格式错误：缺少 replies 数组');
    return data.replies.map(validateTravelReply);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

export async function recordTravelReply(rawReply, directory = localDir) {
  const path = join(directory, 'travel_inbox.json');
  let existing = null;
  try {
    existing = parse(await readFile(path, 'utf8'), path);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const result = mergeTravelReply(existing, rawReply);
  if (!result.changed) return { ...result, count: result.store.replies.length };
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const tmp = path + '.' + random(8) + '.tmp';
  try {
    await writeFile(tmp, JSON.stringify(result.store, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    await rename(tmp, path);
  } finally {
    await rm(tmp, { force: true });
  }
  return { ...result, count: result.store.replies.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await cli('node tools/travel_inbox.mjs record  从 stdin 读取一条 travel_chat 回复 JSON，去重后原子写入 ~/.local/share/tianshiyun/travel_inbox.json。', async () => {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    const raw = parse(Buffer.concat(chunks).toString('utf8'), 'stdin');
    const res = await recordTravelReply(raw);
    console.log(res.duplicate ? '已存在相同回复，幂等跳过' : '已写入旅行回复，当前共 ' + res.count + ' 条');
  }, 'record');
}

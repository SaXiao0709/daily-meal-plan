import { webcrypto, randomBytes } from 'node:crypto';
import { readFile, rename, writeFile, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { subtle } = webcrypto;
const decode = s => Buffer.from(s, 'base64url');
export const random = n => randomBytes(n).toString('base64url');
export const keysPath = join(homedir(), '.config/tianshiyun/keys.json');
export const localDir = join(homedir(), '.local/share/tianshiyun');
export const root = fileURLToPath(new URL('../', import.meta.url));

export function parse(text, context) {
  try { return JSON.parse(text); }
  catch { throw new Error(context + ' 的 JSON 无效，请检查语法'); }
}
export async function readKeys() {
  let content;
  try { content = await readFile(keysPath, 'utf8'); }
  catch { throw new Error('无法读取 ' + keysPath + '，首次使用请执行 node tools/keys.mjs init'); }
  const keys = parse(content, keysPath);
  if (!/^[\w-]{43}$/.test(keys?.inboxKey) || typeof keys.husbandPassphrase !== 'string' || !keys.husbandPassphrase) {
    throw new Error('密钥文件不完整，请从备份恢复');
  }
  return keys;
}

async function keyFor({ kdf, salt, iter }, secret) {
  const alg = { name: 'AES-GCM', length: 256 };
  const usage = ['encrypt', 'decrypt'];
  if (kdf === 'raw' && decode(secret).length === 32) {
    return subtle.importKey('raw', decode(secret), alg, false, usage);
  }
  if (kdf !== 'pbkdf2' || !Number.isInteger(iter) || iter < 310000 || iter > 2000000 || decode(salt).length < 16) {
    throw new Error('密钥或派生参数无效');
  }
  const material = await subtle.importKey('raw', Buffer.from(secret), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', salt: decode(salt), iterations: iter, hash: 'SHA-256' },
    material, alg, false, usage);
}

export async function encrypt(data, secret, kdf, salt = random(16)) {
  const raw = kdf === 'raw';
  const box = { v: 1, alg: 'AES-GCM', kdf, salt: raw ? '' : salt, iter: raw ? 0 : 600000, iv: random(12) };
  const ct = await subtle.encrypt({ name: box.alg, iv: decode(box.iv) }, await keyFor(box, secret), Buffer.from(JSON.stringify(data)));
  return { ...box, ct: Buffer.from(ct).toString('base64url') };
}

export async function decrypt(box, secret) {
  if (box.v !== 1 || box.alg !== 'AES-GCM') throw new Error('不支持的密文版本');
  const plain = await subtle.decrypt({ name: box.alg, iv: decode(box.iv) }, await keyFor(box, secret), decode(box.ct));
  return parse(Buffer.from(plain).toString(), '解密结果');
}

export async function publish(path, data, secret, kdf, salt) {
  const box = await encrypt(data, secret, kdf, salt);
  if (JSON.stringify(await decrypt(box, secret)) !== JSON.stringify(data)) throw new Error('加密回读校验失败');
  const tmp = path + '.' + random(8) + '.tmp';
  try {
    await writeFile(tmp, JSON.stringify(box) + '\n', { flag: 'wx' });
    await rename(tmp, path);
  } finally { await rm(tmp, { force: true }); }
  console.log('已加密并校验 ' + path);
}

export async function cli(help, run, command) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) return console.log(help);
  try {
    if (!run || args.length !== (command ? 1 : 0) || args[0] !== command) throw new Error(help);
    await run();
  } catch (err) {
    console.error('操作失败：' + (err.code === 'ENOENT' ? '找不到文件 ' + err.path : err.message));
    process.exitCode = 1;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await cli('工具库：encrypt(data, secret, "raw" | "pbkdf2") 和 decrypt(box, secret)。运行 keys.mjs init 初始化，再用 publish_inbox.mjs 或 build_husband.mjs 生成密文。');
}

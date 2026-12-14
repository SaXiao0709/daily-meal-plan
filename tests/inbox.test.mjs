import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { random } from '../tools/crypto.mjs';

const source = readFileSync(new URL('../unlock.js', import.meta.url), 'utf8');
const { inboxLink, parsePaste } = runInNewContext(source + '\nprivateData', { URL, URLSearchParams });
const key = random(32);
const channel = 'https://example.invalid/hook?one=1&two=a+b';
const sync = encodeURIComponent(channel);

test('fragment and query credentials are removed without losing unrelated parameters', () => {
  for (const link of [
    '?lang=zh#sync=' + sync + '&k=' + key + '&tab=1',
    '?k=' + key + '&sync=' + sync + '&lang=zh#tab=1',
    '?lang=zh&sync=' + sync + '#tab=1&k=' + key
  ]) {
    const url = new URL(link, 'https://example.invalid/');
    const result = inboxLink(url);
    assert.equal(result.key, key);
    assert.equal(result.sync, channel);
    assert.equal(url.search + url.hash, '?lang=zh#tab=1');
  }
});

test('pasted messages support bare keys, both link forms and Chinese punctuation', () => {
  assert.equal(parsePaste('  ' + key + '\n').key, key);
  for (const separator of ['?', '#']) {
    const result = parsePaste('老公发来的链接：\nhttps://example.invalid/' + separator + 'sync=' + sync + '&k=' + key + '，点这里～');
    assert.equal(result.key, key);
    assert.equal(result.sync, channel);
    assert.equal(parsePaste('“https://example.invalid/' + separator + 'k=' + key + '”').key, key);
  }
});

test('reject truncated, extended and unrelated tokens and never combine different links', () => {
  for (const text of ['#k=' + key.slice(1), '?k=' + key + 'x', '备注 ' + key, '#sync=' + sync]) {
    assert.equal(parsePaste(text), null);
  }
  assert.equal(parsePaste('https://example.invalid/#sync=' + sync + ' https://example.invalid/?k=' + key).sync, '');
  assert.equal(parsePaste('#k=' + key + '&sync=javascript:alert(1)').sync, '');
});

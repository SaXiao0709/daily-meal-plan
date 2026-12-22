import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../',import.meta.url));
function files(path) {
  return readdirSync(path,{withFileTypes:true}).flatMap(item => {
    if (item.name.startsWith('.') || item.name === 'node_modules') return [];
    const name = join(path,item.name);
    return item.isDirectory() ? files(name) : [name];
  });
}

test('public tree excludes private originals, credentials and personal cycle examples', () => {
  const patterns = [
    /\bou_[a-f\d]{16,}\b/i, /(?:[?#&]k=|[?#&]sync=)[\w%-]{25,}/i,
    /(?:inboxKey|husbandPassphrase|open_id|api_key|access_token)["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i,
    /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
    /(?:startDate|endDate)["']?\s*:\s*["']20[12]\d-\d\d-\d\d/,
    /(?:经期|经前|来潮|排卵).{0,20}20[12]\d-\d\d-\d\d/,
    /https:\/\/[^/\s"']+\/(?:[^/\s"']+\/)*(?:webhook|hook)\/[A-Za-z0-9_-]{12,}/
  ];
  for (const file of files(root)) {
    assert(!/\/(?:keys|agent_inbox|menstrual_cycle|health_log|weekend_detail|weekend_wishes|travel_inbox)\.jsonl?$/.test(file),file);
    if (!/\.(?:html|m?js|json|css|md|svg)$/.test(file)) continue;
    const content = readFileSync(file,'utf8');
    if (file.endsWith('.enc.json')) {
      const box = JSON.parse(content);
      assert.deepEqual(Object.keys(box).sort(),['alg','ct','iter','iv','kdf','salt','v']);
      assert.equal(box.alg,'AES-GCM');
      assert.match(box.ct,/^[\w-]+$/);
    } else {
      for (const [i,re] of patterns.entries()) assert(!re.test(content),file+' privacy pattern '+i);
    }
  }
});

test('new guidance has no excluded foods, weigh-ins or calendar literals', () => {
  for (const name of ['cycle-ui.mjs','cycle-chart.mjs','cycle.mjs','index.html']) {
    const content = readFileSync(join(root,name),'utf8');
    assert(!/weightInput|称重|晨重|体重/.test(content),name);
    if (name.startsWith('cycle')) {
      assert(!/红枣|桂圆|枸杞|阿胶|燕麦|红豆|牛奶|\d{4}-\d\d-\d\d/.test(content),name);
    }
  }
});

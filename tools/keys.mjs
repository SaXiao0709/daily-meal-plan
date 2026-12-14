import { randomInt } from 'node:crypto';
import { mkdir, chmod, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { random, keysPath, cli } from './crypto.mjs';

// Six independent words plus six digits, generated locally with the system CSPRNG.
const words = `
apple apricot banana berry cherry coconut grape lemon mango melon orange peach pear plum lime kiwi
almond bean bread butter cake cocoa cookie cream coffee honey jam milk mint olive rice sugar
basil carrot cheese corn ginger ice juice maple noodle onion pepper pizza salad salt soup toast
beach brook cave cliff coast coral desert dune field forest garden hill island lake meadow ocean
palm park pond river rock sand sea shell sky snow star stone sun tree wave wood
autumn breeze cloud dawn dew dusk frost moon night rain rainbow shade spring storm summer winter
bear bird bunny cat cow deer dog duck eagle fish fox frog horse lion mouse otter
panda parrot puppy rabbit robin sheep shark snail swan tiger turtle whale wolf zebra bee crab
amber blue brown gold gray green jade lilac pink purple red rose silver violet white yellow
boat bus bike car road train plane ship taxi truck wheel sail engine wing bridge kite
book bell card clock coin cup dish drum flag gift glass key lamp map pen phone
bed bench bowl box chair desk door floor gate home house pillow roof room table window
boot coat dress glove hat jacket ring scarf shirt shoe sock watch bag belt button pocket
ball dance dream game happy heart hug laugh light love luck music peace sing smile wish
brave calm clean cool fast fresh good kind loud quiet soft sweet tiny warm wild young
bamboo bloom branch cedar daisy flower grass leaf lotus pine seed stem tulip willow lily orchid
`.trim().split(/\s+/);

await cli('node tools/keys.mjs init  首次在 ~/.config/tianshiyun/ 创建密钥，不覆盖已有文件。', async () => {
  const dir = dirname(keysPath);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await chmod(dir, 0o700);
  const parts = Array.from({ length: 6 }, () => words[randomInt(words.length)]);
  parts.push(String(randomInt(1000000)).padStart(6, '0'));
  const keys = { inboxKey: random(32), husbandPassphrase: parts.join('-') };
  try {
    await writeFile(keysPath, JSON.stringify(keys, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    console.log('已创建 ' + keysPath + '，请安全备份，切勿提交。');
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    console.log('密钥已存在，未覆盖。');
  }
}, 'init');

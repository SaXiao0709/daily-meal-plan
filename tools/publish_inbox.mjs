import { readCycle } from './cycle.mjs';
import { readTravelInbox } from './travel_inbox.mjs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cli, localDir, root, parse, readKeys, publish } from './crypto.mjs';

await cli('node tools/publish_inbox.mjs  从 ~/.local/share/tianshiyun/agent_inbox.json 生成 agent_inbox.enc.json，不执行 git 操作。', async () => {
  const path = join(localDir, 'agent_inbox.json');
  const data = parse(await readFile(path, 'utf8'), path);
  if (!Array.isArray(data?.messages)) throw new Error('助手回复需要 messages 数组');
  const cycleData = await readCycle();
  if (cycleData) data.cycleData = cycleData;
  const travelReplies = await readTravelInbox();
  if (travelReplies?.length) data.travelReplies = travelReplies;
  await publish(join(root, 'agent_inbox.enc.json'), data, (await readKeys()).inboxKey, 'raw');
});

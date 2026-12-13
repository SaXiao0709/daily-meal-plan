#!/usr/bin/env node
/* 开发用：离线挑选 100 关的种子并写回 game/shelf.js（手机端不加载本文件）。
 *   node game/tools/verify_levels.js --search   # 每关试 3000 个种子，挑开局空位最接近目标的，写回 LEVEL_SEEDS
 *   node game/tools/verify_levels.js            # 校验：逐关按固化种子生成，把倒推得到的解按游戏规则逐步重放，必须清空
 *   node game/tools/verify_levels.js --solver   # 另外再用内置求解器（DFS + 束搜索）独立求解一遍，看各关能否被独立解出
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const FILE = path.join(__dirname, '..', 'shelf.js');
const SEED_RE = /\/\*SEEDS\*\/[\s\S]*?\/\*END\*\//;

function loadGame(noSeeds) {
  let src = fs.readFileSync(FILE, 'utf8');
  if (noSeeds) src = src.replace(SEED_RE, '/*SEEDS*/[]/*END*/');
  const ctx = { window: {}, console, Math, JSON, Date, Set, Map };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return ctx.window.ShelfGame._debug;
}
const mode = process.argv[2];

if (mode === '--search') {
  const G = loadGame(true);
  const out = [];
  for (let n = 1; n <= G.LEVEL_COUNT; n++) {
    const P = G.levelParams(n);
    let best = null;
    for (let a = 0; a < 3000; a++) {
      const seed = G.seedFor(n, a);
      const b = G.buildLevel(n, seed);
      if (!b || !G.replay(b.slots, b.sol)) continue;
      const d = Math.abs(b.free - P.free);
      if (!best || d < best.d) best = { d, seed, par: b.sol.length, free: b.free };
      if (d === 0) break;
    }
    if (!best) { console.error('第', n, '关生成失败'); process.exit(1); }
    out.push([best.seed, best.par]);
    process.stderr.write(`${n}:空${best.free}/${P.free} `);
  }
  const src = fs.readFileSync(FILE, 'utf8');
  fs.writeFileSync(FILE, src.replace(SEED_RE, `/*SEEDS*/[${out.map(x => `[${x[0]},${x[1]}]`).join(',')}]/*END*/`));
  console.error('\n已写回', out.length, '关种子');
  process.exit(0);
}

const G = loadGame(false);
if (G.LEVEL_SEEDS.length !== G.LEVEL_COUNT) { console.error('种子数量不对', G.LEVEL_SEEDS.length); process.exit(1); }
let bad = 0, solved = 0;
for (let n = 1; n <= G.LEVEL_COUNT; n++) {
  const [seed, par] = G.LEVEL_SEEDS[n - 1];
  const b = G.buildLevel(n, seed);
  const okReplay = !!b && b.sol.length === par && G.replay(b.slots, b.sol);
  if (!okReplay) { bad++; console.error('第', n, '关重放失败'); continue; }
  let s = '';
  if (mode === '--solver') { const sol = G.solve(b.slots, 20000, 150); if (sol && G.replay(b.slots, sol)) { solved++; s = `\t求解器 ${sol.length} 步`; } else s = '\t求解器未解出'; }
  const P = G.levelParams(n);
  const depth = Math.max(...b.slots.map(x => x.layers.length));
  console.log(`${n}${P.boss ? '★' : ''}\t${b.slots.length} 格\t${depth} 层\t${P.types} 种\t${G.itemCount(b.slots)} 件\t开局空位 ${b.free}\t解 ${par} 步\t限时 ${G.timeLimitSec(n)}s${s}`);
}
console.log(bad ? `✗ ${bad} 关验证失败` : `✓ ${G.LEVEL_COUNT} 关全部可解：每关的解都按游戏规则逐步重放并清空货架`);
if (mode === '--solver') console.log(`内置求解器独立解出 ${solved} / ${G.LEVEL_COUNT} 关`);
process.exit(bad ? 1 : 0);

/* 天使云的小世界 v3.6 · 货架消消乐（原创、无广告、可离线）
 * 玩法：把前排商品挪到别的格子，同一格前排凑齐 3 个相同就消除，后排随即前移。
 * 100 关：关卡由带种子的生成器生成；每关的种子都已在开发时用内置求解器离线验证可解
 * （见 game/tools/verify_levels.js），手机上只按种子摆货，不再现算。
 * 每关限时，但时间到不判失败：可无限次免费加时。
 */
(function () {
  'use strict';

  const STORE_KEY = 'xiaoshiguang_shelf_v2';
  const OLD_STORE_KEY = 'xiaoshiguang_shelf_v1';   // v3.4 的 40 关存档：只读不删
  const LEVEL_COUNT = 100;
  const PROPS_PER_LEVEL = { undo: 10, shuffle: 3, slot: 2 };   // 每关补满；加时无限
  const ADD_TIME_SEC = 30;
  const WARN_SEC = 10;

  // 离线验证过的种子与求解步数：[seed, par]，第 i 项是第 i+1 关
  const LEVEL_SEEDS = /*SEEDS*/[[112665,20],[15855,20],[547419,22],[1393170,25],[877444,23],[47531,24],[55450,27],[272827,29],[176017,25],[1231226,38],[191855,32],[95045,29],[521880,30],[1367631,29],[1270821,32],[1174011,32],[1077201,37],[1399307,35],[150478,38],[1100958,47],[1423064,39],[1640441,42],[1438902,41],[2703569,41],[3444591,42],[1253201,44],[318559,43],[1059581,45],[229668,47],[1703793,61],[769151,50],[2033818,49],[366073,49],[583450,52],[5932548,52],[2484410,54],[921394,56],[5851576,56],[2193980,58],[22938241,70],[1895631,61],[542073,59],[1492553,63],[1605201,62],[4754990,64],[1935226,63],[8331614,64],[1322690,69],[1016422,68],[8250642,88],[2184279,69],[13084014,73],[2933220,70],[9329608,74],[1587581,73],[1909687,80],[6630411,79],[7476162,83],[2561818,85],[83001609,93],[4358049,83],[2166659,84],[3536055,83],[4381806,86],[10254549,94],[78022131,92],[5452853,95],[6612791,91],[5468691,95],[49672248,107],[44757904,93],[4445158,93],[3405787,95],[2994790,108],[13161422,96],[5314666,107],[36950743,105],[6273065,101],[19895754,108],[163591861,130],[25566958,108],[47986883,110],[48099531,113],[18364414,116],[3081899,112],[77028492,116],[221667160,127],[145327638,114],[10654063,124],[56638013,135],[57483764,121],[81684082,130],[71742746,132],[87460015,128],[7978623,129],[19506732,128],[17524800,132],[3917949,135],[5496803,139],[4247974,153]]/*END*/;

  // ───────── 低 FODMAP 安心食材（g：长得像的分到同组，同一关只出现一个） ─────────
  const FOODS = [
    { name: '草莓', tip: '低 FODMAP 水果，一次一小把（约 5 颗）刚刚好' },
    { name: '蓝莓', g: 'berry', tip: '低 FODMAP，一小碗当加餐很合适' },
    { name: '橙子', g: 'citrus', tip: '一次 1 个中等大小，属于安心水果' },
    { name: '猕猴桃', tip: '一次 1～2 个小的，还能帮肠道动一动' },
    { name: '偏青香蕉', tip: '挑偏硬带点青的，熟透的反而不友好' },
    { name: '菠萝', tip: '一小碗是安全量，饭后来几块很清爽' },
    { name: '鸡蛋', tip: '优质蛋白，几乎不含 FODMAP' },
    { name: '米饭团', g: 'rice', tip: '米饭天然无麸质，馅料避开洋葱就好' },
    { name: '米饼', tip: '原味米饼是安心零食，留意配料别有小麦' },
    { name: '土豆', tip: '土豆不含 FODMAP，蒸煮烤都友好' },
    { name: '胡萝卜', tip: '生熟都是低 FODMAP，放心吃' },
    { name: '虾', tip: '海鲜蛋白本身不含 FODMAP，别用蒜蓉就行' },
    { name: '鱼', tip: '清蒸鱼很友好，调味用葱绿代替葱白' },
    { name: '花生', g: 'nut', tip: '低 FODMAP 坚果，一小把（约 30 颗）' },
    { name: '黄瓜', g: 'cuke', tip: '清爽低 FODMAP，凉拌少放蒜' },
    { name: '核桃', g: 'nut', tip: '一次约 10 个半边核桃仁是安心量' },
    { name: '夏威夷果', tip: '一次 20 颗以内，香香脆脆' },
    { name: '硬奶酪', tip: '切达这类硬奶酪乳糖很低' },
    { name: '葡萄', g: 'berry', tip: '一小串（约 1 杯）是安心量' },
    { name: '哈密瓜', tip: '一小碗（约 120 克）刚好，别一次吃太多' },
    { name: '西葫芦', g: 'cuke', tip: '清炒西葫芦很友好，一顿小半根就够' },
    { name: '菠菜', tip: '嫩菠菜低 FODMAP，焯一下拌着吃' },
    { name: '鸡腿', g: 'meat', tip: '肉类本身不含 FODMAP，腌料别放蒜粉洋葱粉' },
    { name: '牛肉', g: 'meat', tip: '牛肉不含 FODMAP，清炖或煎都可以' },
    { name: '老豆腐', tip: '老豆腐（北豆腐）是低 FODMAP，嫩豆腐要少吃' },
    { name: '米饭', g: 'rice', tip: '白米饭是安心主食，一碗刚刚好' },
    { name: '米粉', tip: '选纯米做的米粉，汤底别放洋葱蒜' },
    { name: '番茄', tip: '番茄低 FODMAP，炒蛋煮汤都行' },
    { name: '螃蟹', tip: '蟹肉不含 FODMAP，蘸姜醋比蒜蓉更友好' },
    { name: '茄子', tip: '一小碗茄子是安心量，少油更舒服' },
    { name: '甜椒', tip: '甜椒适量吃没问题，红椒半个刚好' },
    { name: '柠檬', g: 'citrus', tip: '挤点柠檬汁调味，代替蒜和洋葱提香' }
  ];
  const CHEERS = [
    '噜噜给你鼓掌，货架整整齐齐！',
    '好厉害，一口气理完啦～',
    '眼疾手快，噜噜都看呆了',
    '休息一下眼睛，喝口温水再继续～',
    '整理货架小能手就是你！',
    '今天也很棒，奖励自己一颗草莓',
    '慢慢来也很好，噜噜陪着你',
    '清空啦！心情也跟着清爽了'
  ];

  // ───────── 种子随机数 ─────────
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffleArr(arr, r) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }

  // ───────── 规则核心（游戏与求解器共用） ─────────
  const isEmptyLayer = l => l[0] == null && l[1] == null && l[2] == null;
  const isTriple = l => l[0] != null && l[0] === l[1] && l[1] === l[2];
  const clone = slots => slots.map(s => ({ temp: !!s.temp, layers: s.layers.map(l => l.slice()) }));
  function emptyIdx(slot) { return slot.layers[0].indexOf(null); }
  // 结算：凑齐 3 个就消除；前排空了就让后排前移（可能连锁）
  function settle(slots) {
    const cleared = [], revealed = [];
    let changed = true;
    while (changed) {
      changed = false;
      slots.forEach((s, i) => {
        const f = s.layers[0];
        if (isTriple(f)) { f[0] = f[1] = f[2] = null; cleared.push(i); changed = true; }
        if (s.layers.length > 1 && isEmptyLayer(s.layers[0])) { s.layers.shift(); revealed.push(i); changed = true; }
      });
    }
    return { cleared, revealed };
  }
  function place(slots, a, ai, b, bi) {
    const t = slots[a].layers[0][ai];
    slots[a].layers[0][ai] = null;
    slots[b].layers[0][bi] = t;
  }
  // 按规则逐步重放一个解，检查每一步都合法且最后清空（离线校验用）
  function replay(slots, sol) {
    const st = clone(slots);
    for (const m of sol) {
      const A = st[m.a], B = st[m.b];
      if (!A || !B || m.a === m.b || A.layers[0][m.ai] == null || B.layers[0][m.bi] != null) return false;
      place(st, m.a, m.ai, m.b, m.bi);
      settle(st);
    }
    return isWon(st);
  }
  function isWon(slots) { return slots.every(s => s.layers.every(isEmptyLayer)); }
  function itemCount(slots) { let n = 0; slots.forEach(s => s.layers.forEach(l => l.forEach(x => { if (x != null) n++; }))); return n; }
  function stateKey(slots) {
    return slots.map(s => s.layers.map(l => l.filter(x => x != null).sort((p, q) => p - q).join(',')).join('|')).sort().join('/');
  }
  function legalMoves(slots) {
    const moves = [];
    slots.forEach((A, a) => {
      const f = A.layers[0], seen = new Set();
      const aCnt = f.filter(x => x != null).length;
      f.forEach((t, ai) => {
        if (t == null || seen.has(t)) return;
        seen.add(t);
        const sameInA = f.filter(x => x === t).length;
        let emptyTried = false;
        slots.forEach((B, b) => {
          if (b === a) return;
          const bi = emptyIdx(B);
          if (bi < 0) return;
          const bf = B.layers[0];
          const bEmpty = bf.every(x => x == null);
          if (bEmpty) { if (emptyTried) return; emptyTried = true; }   // 空格子之间等价，只试一个
          const same = bf.filter(x => x === t).length;
          let score = same * 40;
          if (same === 2) score += 200;
          if (aCnt === 1 && A.layers.length > 1) score += 60;   // 腾空前排、露出后排
          if (aCnt === 1 && A.layers.length === 1) score += 25;
          if (bEmpty) score -= 30;                                // 尽量别占空格子
          if (sameInA >= 2) score -= 80;                          // 别拆已成对的
          if (same === 0 && !bEmpty && bf.some(x => x != null)) score -= 10;
          moves.push({ a, ai, b, bi, score });
        });
      });
    });
    moves.sort((p, q) => q.score - p.score);
    return moves;
  }
  // 求解：先 DFS（小关卡很快），不行再用束搜索（大关卡）
  function solve(slots, limit, beamWidth) {
    limit = limit || 60000;
    const items = itemCount(slots);
    const caps = [Math.ceil(items * 0.8) + 2, items * 2 + 10];
    for (const cap of caps) {
      const r = solveCapped(slots, Math.ceil(limit / caps.length), cap);
      if (r) return r;
    }
    return solveBeam(slots, beamWidth || 60, items * 3 + 20);
  }
  // 局面评估：剩得越少、前排成对越多、空位越集中越好（数值越小越好）。按格缓存，束搜索里只重算变动的两格
  function slotEval(s) {
    if (s._h != null) return s._h;
    let h = 0;
    for (const l of s.layers) for (const x of l) if (x != null) h += 10;
    const f = s.layers[0];
    const e = (f[0] == null) + (f[1] == null) + (f[2] == null);
    if (e === 3) h -= 7;
    else if (e === 0) { if (f[0] !== f[1] && f[1] !== f[2] && f[0] !== f[2]) h += 3; }
    else {
      const a = f.filter(x => x != null);
      if (a.length === 2 && a[0] === a[1]) h -= 9;          // 差一个就三连
      else if (a.length === 1) h -= 4;                       // 快腾空了
      else h -= e * 1.5;
    }
    s._h = h;
    s._k = s.layers.map(l => l.filter(x => x != null).sort((p, q) => p - q).join(',')).join('|');
    return h;
  }
  function settleOne(s) {
    let changed = true;
    while (changed) {
      changed = false;
      const f = s.layers[0];
      if (isTriple(f)) { f[0] = f[1] = f[2] = null; changed = true; }
      if (s.layers.length > 1 && isEmptyLayer(s.layers[0])) { s.layers.shift(); changed = true; }
    }
  }
  const cloneSlot = s => ({ temp: !!s.temp, layers: s.layers.map(l => l.slice()) });
  function solveBeam(slots, width, maxSteps) {
    const start = clone(slots);
    start.forEach(slotEval);
    const keyOf = st => st.map(x => x._k).sort().join('/');
    let beam = [{ st: start, path: null }];
    const seen = new Set([keyOf(start)]);
    for (let d = 0; d < maxSteps; d++) {
      const cand = new Map();
      for (const node of beam) {
        const st = node.st;
        let base = 0;
        for (const x of st) base += slotEval(x);
        for (const m of legalMoves(st)) {
          const A = cloneSlot(st[m.a]), B = cloneSlot(st[m.b]);
          B.layers[0][m.bi] = A.layers[0][m.ai];
          A.layers[0][m.ai] = null;
          settleOne(A); settleOne(B);
          const nx = st.slice();
          nx[m.a] = A; nx[m.b] = B;
          const path = { m, prev: node.path };
          const h = base - slotEval(st[m.a]) - slotEval(st[m.b]) + slotEval(A) + slotEval(B);
          if (isWon(nx)) { const out = []; for (let p = path; p; p = p.prev) out.push(p.m); return out.reverse(); }
          const k = keyOf(nx);
          if (seen.has(k) || cand.has(k)) continue;
          cand.set(k, { st: nx, path, h: h - m.score * 0.01 });
        }
      }
      if (!cand.size) return null;
      beam = [...cand.entries()].sort((p, q) => p[1].h - q[1].h).slice(0, width).map(([k, v]) => { seen.add(k); return v; });
    }
    return null;
  }
  function solveCapped(slots, limit, maxDepth) {
    const seen = new Map();
    const path = [];
    let nodes = 0;
    function dfs(st) {
      if (isWon(st)) return true;
      if (++nodes > limit || path.length >= maxDepth) return false;
      const k = stateKey(st);
      const prev = seen.get(k);
      if (prev != null && prev <= path.length) return false;
      seen.set(k, path.length);
      const ms = legalMoves(st);
      for (const m of ms) {
        const nx = clone(st);
        place(nx, m.a, m.ai, m.b, m.bi);
        settle(nx);
        path.push(m);
        if (dfs(nx)) return true;
        path.pop();
        if (nodes > limit) return false;
      }
      return false;
    }
    const ok = dfs(clone(slots));
    return ok ? path.slice() : null;
  }

  // ───────── 关卡参数（100 关，平滑递增，每 10 关一个小 Boss） ─────────
  function levelParams(n) {
    const t = (n - 1) / (LEVEL_COUNT - 1);
    const boss = n % 10 === 0;
    const triples = Math.round(12 + 0.42 * (n - 1)) + (boss ? 3 : 0);             // 36 件 → 约 170 件
    const layers = Math.min(6, 3 + Math.floor((n - 1) / 25) + (boss ? 1 : 0));    // 最深 3 → 6 层
    const slotsN = Math.max(6, Math.min(13, Math.ceil(triples * 3 / ((layers - 0.4) * 2.1))));
    const types = Math.min(24, 6 + Math.floor((n - 1) / 6) + (boss ? 2 : 0));     // 6 → 24 种
    const free = Math.max(4, Math.round(slotsN * 3 * (0.33 - 0.15 * t)) - (boss ? 1 : 0)); // 开局前排空位：约 1/3 → 1/6
    const mix = Math.min(1.6, 0.7 + 0.9 * t + (boss ? 0.2 : 0));                  // 每组三连额外打乱几步
    return { n, boss, triples, layers, slotsN, types, free, mix };
  }

  // 「先摆好解再打乱」：从清空的货架倒着推——每一步都是某个正向操作的逆操作，
  // 所以倒推出的开局一定能按记录的步骤（正序）全部消完。
  function buildLevel(n, seed) {
    const P = levelParams(n);
    const r = rng(seed);
    const pick = arr => arr[Math.floor(r() * arr.length)];
    const order = shuffleArr(FOODS.map((_, i) => i), r);
    const pool = [], groups = new Set();
    for (const i of order) {
      const g = FOODS[i].g;
      if (g && groups.has(g)) continue;
      if (g) groups.add(g);
      pool.push(i);
      if (pool.length === P.types) break;
    }
    const trip = [];
    for (let k = 0; k < P.triples; k++) trip.push(pool[k % pool.length]);
    shuffleArr(trip, r);
    const S = P.slotsN, L = P.layers;
    const slots = [];
    for (let s = 0; s < S; s++) slots.push({ temp: false, layers: [[null, null, null]] });
    const rev = [];                                 // 逆序记录的正向步骤
    const cnt = l => (l[0] != null) + (l[1] != null) + (l[2] != null);
    // 把物品 t 逆向“搬回” A：填进 A 前排空位，或压成 A 的新前排（正向＝A 前排只剩它，搬走后后排露出来）
    function targets(t, X) {
      const out = [];
      slots.forEach((A, a) => {
        if (a === X) return;
        const f = A.layers[0], c = cnt(f);
        for (let q = 0; q < 3; q++) {
          if (f[q] != null) continue;
          if (c === 2 && f.filter(x => x === t).length === 2) continue;   // 不能逆推出现成三连
          out.push({ a, q, bury: false, w: 1 });
        }
        if (c > 0 && A.layers.length < L) out.push({ a, q: Math.floor(r() * 3), bury: true, w: c === 3 ? 3 : late ? 0 : c === 2 ? 0.45 : 0.04 });
      });
      return out;
    }
    function choose(list) {
      let tot = 0; list.forEach(x => { tot += x.w; });
      let v = r() * tot;
      for (const x of list) { v -= x.w; if (v <= 0) return x; }
      return list[list.length - 1];
    }
    function unmove(X, p) {                         // X 前排 p 位的物品逆向搬回某个 A
      const t = slots[X].layers[0][p];
      const ts = targets(t, X);
      if (!ts.length) return false;
      const c = choose(ts);
      slots[X].layers[0][p] = null;
      const A = slots[c.a];
      if (c.bury) { const l = [null, null, null]; l[c.q] = t; A.layers.unshift(l); }
      else A.layers[0][c.q] = t;
      rev.push({ a: c.a, ai: c.q, b: X, bi: p });
      return true;
    }
    let late = false;
    for (let k = 0; k < trip.length; k++) {
      const t = trip[k];
      late = k >= trip.length * 0.7;   // 收尾阶段少压单个，让开局前排更满
      // 逆向“取消消除”：X 前排出现 t,t,t（X 原来有货就压到后排）
      const xs = slots.map((s, i) => i).filter(i => {
        const s = slots[i];
        return cnt(s.layers[0]) === 0 && s.layers.length === 1 || cnt(s.layers[0]) > 0 && s.layers.length < L;
      });
      if (!xs.length) return null;
      // 优先落在空格子或满前排上，让后排尽量满、层数可控
      const X = choose(xs.map(i => { const c = cnt(slots[i].layers[0]); return { a: i, w: c === 0 ? 3 : c === 3 ? 2 : c === 2 ? 0.3 : 0.05 }; })).a;
      const sx = slots[X];
      if (cnt(sx.layers[0]) === 0) sx.layers[0] = [t, t, t];
      else sx.layers.unshift([t, t, t]);
      if (!unmove(X, Math.floor(r() * 3))) return null;
      // 额外打乱：随机把前排物品逆向搬走（正向时这些是“腾挪”步）
      let m = Math.floor(P.mix) + (r() < P.mix % 1 ? 1 : 0);
      for (let guard = 0; m > 0 && guard < 30; guard++) {
        const Y = Math.floor(r() * S), f = slots[Y].layers[0], c = cnt(f);
        if (!c) continue;
        if (c === 1 && slots[Y].layers.length > 1) continue;   // 正向不会出现“前排空了后排没补上”
        const ps = [0, 1, 2].filter(i => f[i] != null);
        if (unmove(Y, pick(ps))) m--;
      }
    }
    let free = 0;
    slots.forEach(s => { free += 3 - cnt(s.layers[0]); });
    if (slots.some(s => s.layers.some(isTriple))) return null;
    if (slots.some(s => s.layers.length > 1 && isEmptyLayer(s.layers[0]))) return null;
    const sol = rev.reverse();
    return { slots, sol, free };
  }
  function seedFor(n, attempt) { return (Math.imul(n, 7919) + Math.imul(attempt, 104729) + 17) >>> 0; }
  const levelCache = {};
  function generateLevel(n) {
    if (levelCache[n]) return levelCache[n];
    const fixed = LEVEL_SEEDS[n - 1];
    if (fixed) {
      const b = buildLevel(n, fixed[0]);
      if (b) return (levelCache[n] = { slots: b.slots, par: b.sol.length });
    }
    // 兜底：种子表缺失时现场找一个（倒推生成本身就可解，只需几毫秒）
    for (let a = 0; a < 5000; a++) {
      const b = buildLevel(n, seedFor(n, a));
      if (b && replay(b.slots, b.sol)) return (levelCache[n] = { slots: b.slots, par: b.sol.length });
    }
    return null;
  }
  // 限时：按商品数和层数估算，认真玩大概够用，但要专注（时间到也不判负，可无限免费加时）
  function timeLimitSec(n) {
    const g = generateLevel(n);
    const P = levelParams(n);
    return Math.ceil((20 + itemCount(g.slots) * 1.6 + P.layers * 5) / 10) * 10;
  }


  // ───────── 存档（含 v3.4 旧存档折算） ─────────
  const DEFAULT_DB = () => ({ ver: 2, cur: 1, unlocked: 1, stars: {}, best: {}, muted: true, save: null, migratedFrom: 0 });
  function load() {
    try {
      const o = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (o && typeof o === 'object') {
        const d = Object.assign(DEFAULT_DB(), o);
        d.stars = d.stars && typeof d.stars === 'object' ? d.stars : {};
        d.best = d.best && typeof d.best === 'object' ? d.best : {};
        d.unlocked = Math.max(1, Math.min(LEVEL_COUNT, d.unlocked | 0));
        d.cur = Math.max(1, Math.min(LEVEL_COUNT, d.cur | 0));
        return d;
      }
    } catch (e) {}
    const d = DEFAULT_DB();
    try {
      // 旧版 40 关：新版第 1 关≈旧版第 15～20 关的难度，所以通关到旧版第 c 关就解锁到新版第 1+⌊(c-18)/2⌋ 关
      const old = JSON.parse(localStorage.getItem(OLD_STORE_KEY) || 'null');
      if (old && typeof old === 'object') {
        const starKeys = Object.keys(old.stars || {}).map(Number).filter(x => x > 0);
        const cleared = Math.max(0, (old.unlocked | 0) - 1, starKeys.length ? Math.max(...starKeys) : 0);
        d.migratedFrom = cleared;
        d.unlocked = cleared >= 20 ? Math.min(LEVEL_COUNT, 1 + Math.floor((cleared - 18) / 2)) : 1;
        d.cur = d.unlocked;
        if (typeof old.muted === 'boolean') d.muted = old.muted;
      }
    } catch (e) {}
    return d;
  }
  let DB = load();
  function persist() { try { localStorage.setItem(STORE_KEY, JSON.stringify(DB)); } catch (e) {} }

  // ───────── 声音与震动 ─────────
  // 声音设置独立于关卡存档。首页入口的点击事件同步解锁 iOS 音频。
  const SOUND_KEY = 'shelf_audio_v36';
  let sound = { music: true, effects: true };
  try {
    const saved = JSON.parse(localStorage.getItem(SOUND_KEY));
    if (saved) sound = { music: saved.music !== false, effects: saved.effects !== false };
  } catch (e) {}
  let ctx, musicBus, fxBus, beat = 0, nextBeat = 0, scheduler = 0;
  // 原创八小节，112 BPM。旋律为八分音符，0 留空，和弦用短拨弦分解。
  const tune = [
    [76,0,79,81,0,79,76,0], [74,0,71,74,79,0,0,0],
    [72,76,0,79,81,0,84,0], [81,0,79,76,74,0,0,0],
    [76,0,79,81,0,84,83,0], [81,0,76,0,72,0,74,76],
    [77,0,81,0,79,77,74,0], [72,0,0,67,72,0,0,0]
  ];
  const chords = [[48,64,55,67],[43,62,50,59],[45,60,52,64],[41,60,48,65],
                  [48,64,55,67],[45,64,52,60],[43,65,50,59],[48,64,55,67]];
  function note(bus, hz, t, length, volume, type = 'sine') {
    const osc = ctx.createOscillator(), env = ctx.createGain();
    osc.type = type;
    osc.frequency.value = hz;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(volume, t + .009);
    env.gain.exponentialRampToValueAtTime(.0001, t + length);
    osc.connect(env); env.connect(bus);
    osc.start(t); osc.stop(t + length + .01);
  }
  function schedule() {
    const hz = n => 440 * 2 ** ((n - 69) / 12);
    nextBeat = Math.max(nextBeat, ctx.currentTime + .01);
    while (nextBeat < ctx.currentTime + .16) {
      const bar = Math.floor(beat / 8), i = beat % 8, n = tune[bar][i];
      if (n) {
        note(musicBus, hz(n), nextBeat, .53, .045);
        note(musicBus, hz(n) * 3.01, nextBeat, .09, .007);
      }
      if (i % 2 === 0) note(musicBus, hz(chords[bar][i/2]), nextBeat, .43, .034, 'triangle');
      beat = (beat + 1) % 64;
      nextBeat += 30 / 112;
    }
  }
  function syncSound(active = isOpen() && !document.hidden) {
    if (!ctx) return;
    fxBus.gain.value = active && sound.effects ? 1 : 0;
    if (!active || !sound.music) {
      clearInterval(scheduler); scheduler = 0;
      musicBus.gain.value = 0;
    } else if (!scheduler) {
      musicBus.gain.value = 1;
      nextBeat = ctx.currentTime + .03;
      schedule();
      scheduler = setInterval(schedule, 80);
    }
    if (!active || (!sound.music && !sound.effects)) ctx.suspend().catch(() => {});
    else if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  function unlockAudio(context) {
    try {
      if (!ctx) {
        ctx = context || new (window.AudioContext || window.webkitAudioContext)();
        musicBus = ctx.createGain(); musicBus.connect(ctx.destination);
        fxBus = ctx.createGain(); fxBus.connect(ctx.destination);
      }
      syncSound();
    } catch (e) {} // 不支持音频时仍可正常游戏
  }
  function tone(freqs, dur, type, vol) {
    if (!ctx || !sound.effects || !isOpen() || document.hidden) return;
    freqs.forEach((f,i) => note(fxBus, f, ctx.currentTime + i * .078, dur, vol, type));
  }
  const sfx = {
    pick: () => tone([660], .12, 'triangle', .065),
    drop: () => tone([392], .13, 'triangle', .065),
    clear: () => tone([784, 988, 1175], .22, 'sine', .075),
    combo: () => tone([988, 1175, 1568, 1976], .25, 'sine', .065),
    prop: () => tone([440, 660, 880], .2, 'triangle', .065),
    win: () => tone([523, 659, 784, 1047, 1319, 1568], .46, 'sine', .08),
    tick: () => tone([880], .09, 'sine', .055),
    bell: () => tone([659, 523], .3, 'sine', .05)
  };
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  // ───────── 界面 ─────────
  let root = null, opts = {};
  let S = null;          // 当前局 { level, slots, moves, props, par, history, total, elapsed, limit, base, used, timeUp, won }
  let selected = null;   // { a, ai }
  let busy = false;
  let drag = null;
  const $ = sel => root.querySelector(sel);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // 原创食材图集。只建一次轮廓和渐变，货架、拖动影像及奖励卡共用。
  function artwork() {
    const colors = {
      red: 'ff9573 f5393b b81039', orange: 'ffdb57 ff9525 e54619', yellow: 'fffba0 ffda27 e98c12',
      lime: 'e2ff66 9ed832 499429', leaf: '96f453 45ba46 0b783b', pine: '7aebad 18a778 096052',
      blue: 'abf6ff 3fbcf5 2761ca', berry: '96caff 5c77e8 3a2b91', plum: 'efa9ff a64cf2 6226ac',
      white: 'ffffff fffbe9 e7c5a6', beige: 'ffefa2 f7bb63 c67739', nut: 'ffc581 c57b43 874019',
      pink: 'ffbbaa ff7657 e84434', dark: '67758e 344567 222843', gold: 'fff9ad ffc331 f99018'
    };
    const gradients = Object.entries(colors).map(([id, stops]) =>
      `<radialGradient id="sg-${id}" cx="34%" cy="25%" r="79%">${stops.split(' ').map((v,i) => `<stop offset="${[0,.59,1][i]}" stop-color="#${v}"/>`).join('')}</radialGradient>`
    ).join('');
    const fill = c => c.startsWith('#') ? c : `url(#sg-${c})`;
    const path = (c,d) => `<path fill="${fill(c)}" d="${d}"/>`;
    const line = (c,d,w=2) => `<path fill="none" stroke="${c}" stroke-width="${w}" d="${d}"/>`;
    const dot = (c,x,y,r,h=r) => `<ellipse fill="${fill(c)}" cx="${x}" cy="${y}" rx="${r}" ry="${h}"/>`;
    const shine = (x,y) => `<g opacity=".82" stroke="none" transform="translate(${x} ${y}) rotate(38)">${dot('#fff',0,0,2.5,4.5)}${dot('#fff',1,7,1.4)}</g>`;
    const leaves = path('leaf','M31 19Q18 26 10 17L22 13 19 6 31 11Q31 1 37 3L36 11 48 7 44 14 55 17Q47 24 36 19L30 26Z');
    const pips = (c,pts,r=1.5) => `<g stroke="none">${pts.map(([x,y])=>dot(c,x,y,r)).join('')}</g>`;
    const bowl = c => path(c,'M5 32H59Q58 50 42 56L40 60H24L22 56Q6 50 5 32Z') +
      line('#fff','M8 37Q32 42 56 37M20 51Q32 56 44 51',3);
    const grain = path('white','M7 32Q6 24 12 23Q11 15 19 15Q22 9 28 11Q33 5 40 12Q48 11 49 19Q57 20 57 32Q31 39 7 32Z') +
      line('#ebc592','M16 26l3-2M27 19l2 2M38 16l3 2M43 27l3-2M29 29l3-2',2.4);
    const stick = (c,w) => path(c,`M${32-w} 15Q32 -3 ${32+w} 15V51Q32 67 ${32-w} 51Z`);
    const bunch = (c,pts,r) => pts.map(([x,y])=>dot(c,x,y,r)+shine(x-4,y-4)).join('');
    const drawings = {
      '草莓': path('red','M7 28Q7 10 32 12T57 28Q55 45 37 58Q32 62 26 58Q9 46 7 28Z')+leaves+shine(16,26)+pips('#ffef84',[[25,31],[39,28],[49,31],[19,38],[32,40],[43,39],[32,51]],1.9),
      '蓝莓': path('leaf','M35 22Q35 3 55 4Q54 22 35 22Z')+bunch('berry',[[29,22],[19,42],[44,40]],16)+path('#30306a','M48 31L50 36 55 38 50 41 48 46 45 41 39 38 45 36Z'),
      '橙子': dot('orange',32,35,27,25)+path('leaf','M31 15Q35 0 54 7Q49 19 31 15Z')+shine(17,23)+pips('#ed7611',[[45,40],[41,48],[50,45]]),
      '猕猴桃': dot('nut',32,33,28)+dot('lime',30,32,24)+dot('white',30,32,8,10)+pips('#463526',Array.from({length:12},(_,i)=>[30+14*Math.sin(i*Math.PI/6),32+15*Math.cos(i*Math.PI/6)]),1.7)+shine(14,22),
      '偏青香蕉': path('lime','M45 5L54 5Q51 44 14 55L4 48Q37 42 45 5Z')+path('yellow','M45 14L54 14Q65 60 15 58L7 53 8 47Q42 48 45 14Z')+line('#fffbc0','M19 51Q42 50 49 28',3)+dot('nut',8,50,3),
      '菠萝': path('leaf','M23 28L10 9 25 16 31 2 38 15 54 7 41 29Z')+dot('gold',32,40,20,21)+line('#d58719','M16 28L43 55M13 41L32 60M26 21L50 45M48 28L21 55M51 41L32 60M38 21L14 45')+shine(20,30),
      '鸡蛋': path('white','M32 4C53 4 70 60 32 60S11 4 32 4Z')+dot('gold',32,38,15)+shine(25,32),
      '米饭团': path('white','M5 45L22 13Q32 -1 42 13L59 45Q64 58 49 59H15Q0 58 5 45Z')+path('dark','M21 59V35H43V59Z')+line('#a0c39a','M26 41H38M26 47H38')+pips('#d4a05e',[[21,28],[32,18],[37,25]],2),
      '米饼': dot('beige',32,33,27)+dot('yellow',32,30,23)+pips('#b17528',[[20,22],[33,16],[43,25],[28,28],[18,36],[49,36]],2)+path('pine','M20 57V37H44V57Q32 63 20 57Z'),
      '土豆': path('beige','M9 31C15 13 46 -1 56 18Q68 40 42 53T9 31Z')+pips('#ac6333',[[20,39],[30,45],[49,32],[40,18],[32,29]],2)+shine(22,25),
      '胡萝卜': path('leaf','M36 21L34 4Q44 1 43 13Q56 -4 55 11L50 16Q66 12 60 22L44 29Z')+path('orange','M6 55Q17 17 30 15Q49 14 51 32Q50 46 11 60Q4 62 6 55Z')+line('#da6022','M17 33L24 38M33 49L29 44M39 21L43 26',3)+shine(27,24),
      '虾': path('pink','M31 48Q63 40 30 27Q20 23 17 34Q3 34 5 21C10 -3 57 5 58 32Q59 57 31 56Z')+path('orange','M33 51Q21 31 11 41L19 49 10 55Q16 65 33 54Z')+line('#fff4ce','M31 10L28 25M49 17L40 29M55 34L45 35M49 49L41 43',3.6)+dot('dark',15,20,3.4)+shine(21,14),
      '鱼': path('blue','M47 25L60 15 59 48 47 40Q23 63 4 33Q21 3 47 25Z')+path('berry','M20 18Q31 0 41 19ZM25 37L38 29 36 42Z')+dot('#fff',17,30,6)+dot('dark',16,30,3.3)+line('#c0ffff','M23 24Q30 31 24 39'),
      '花生': path('beige','M9 35C18 29 24 34 26 20C31 -6 73 9 54 31C45 41 41 32 35 49C27 73 -6 52 9 35Z')+line('#b06b32','M32 18L48 33M42 13L53 23M30 29L45 14M39 33L54 19M13 39L28 54M23 36L32 45M11 46L20 37M18 54L31 41')+shine(34,14),
      '黄瓜': `<g transform="rotate(36 32 32)">${stick('leaf',13)}${line('#caff76','M26 16V47M34 11L35 51',3)}${pips('#107840',[[39,18],[27,32],[40,45]],2)}</g>`,
      '核桃': path('nut','M32 8C14 2 5 21 8 32Q3 56 32 60Q60 57 56 32Q59 4 32 8Z')+line('#723921','M32 9V57M18 18Q28 23 17 31T20 48M45 19Q35 27 47 33T43 49',4)+shine(21,14),
      '夏威夷果': dot('nut',32,33,27)+path('white','M8 28Q35 39 49 13Q63 30 47 46Q15 65 8 28Z')+dot('beige',30,30,17)+shine(22,22),
      '硬奶酪': path('yellow','M5 31L42 9Q59 16 59 27V50L6 56Z')+path('orange','M5 31L59 27V50L6 56Z')+pips('#c45918',[[18,41],[37,47],[48,36]],4)+dot('#f7aa0d',38,21,5,3),
      '葡萄': path('leaf','M31 17Q29 2 50 4L47 16 58 20 38 24Z')+line('#76523c','M31 20L22 5',4)+bunch('plum',[[32,51],[22,38],[42,38],[13,23],[32,24],[51,23]],10),
      '哈密瓜': dot('leaf',32,35,26)+line('#cbf98b','M12 19L46 55M6 34L29 59M30 10L56 37M51 18L16 54M57 34L32 59M34 10L8 37',3)+line('#527b28','M32 13V6M21 5L42 6',5)+shine(18,22),
      '西葫芦': `<g transform="rotate(30 32 32)">${stick('pine',13)}${line('#a5eb69','M29 15L26 46',3)}${dot('lime',32,49,13,10)}${dot('white',32,49,8,6)}</g>`,
      '菠菜': path('leaf','M27 58Q-4 36 9 22L17 23Q12 4 31 6Q47 6 44 22Q67 10 56 39L35 57Z')+line('#e5ff96','M31 19L32 58M14 30L32 49 49 29',4)+shine(23,14),
      '鸡腿': path('white','M14 39L26 47 19 56Q14 66 9 57Q-3 54 7 46Z')+path('nut','M11 37C18 20 20 7 39 6Q61 4 59 28C57 44 41 45 26 52Q15 52 11 37Z')+dot('orange',36,23,13,10)+shine(29,18),
      '牛肉': path('red','M10 26C24 -4 67 11 58 42Q51 64 33 53L14 51Q0 44 10 26Z')+line('#ffd6b7','M12 34Q26 9 46 19Q62 34 49 45Q37 55 31 29L14 41',4)+dot('white',42,32,6),
      '老豆腐': path('white','M6 18L34 6 58 19V46L32 58 6 46Z')+path('#ffefbe','M6 18L32 30V58L6 46Z')+path('beige','M32 30L58 19V46L32 58Z')+pips('#b2794a',[[14,33],[19,42],[46,37]],2),
      '米饭': grain+bowl('blue')+path('white','M32 41L35 45 40 46 35 49 32 53 29 49 24 46 29 45Z'),
      '米粉': line('#864119','M30 30L45 4M40 29L57 7',4)+dot('white',32,32,27,8)+line('#f5ae23','M11 32Q11 16 22 23T37 25T52 32M18 32Q27 20 33 31T46 29',4)+pips('#479933',[[12,26],[27,18],[43,27]],3)+bowl('red')+line('#fff1a0','M19 42V47M26 43V48M33 43V48M40 43V48M47 42V47',3),
      '番茄': path('red','M32 15C67 5 69 60 34 59C-2 63 -6 4 32 15Z')+leaves+shine(14,27),
      '螃蟹': line('#c6382c','M22 41L7 40 4 45M19 47L10 49 8 54M44 42L57 40 60 45M45 47L54 49 56 54',4)+path('red','M14 32Q-3 28 6 10L14 20 20 10Q29 21 14 32ZM50 32Q67 28 58 10L50 20 44 10Q35 21 50 32Z')+dot('red',32,42,21,15)+[24,40].map(x=>dot('#fff',x,29,7)+dot('dark',x,30,3.4)).join('')+line('#681626','M25 43Q32 51 39 43',3)+pips('#ffac83',[[18,40],[46,40]],3),
      '茄子': path('plum','M41 11Q58 12 55 29Q45 66 15 57Q-7 39 26 28Z')+path('leaf','M30 18L40 10 48 10 53 2 57 6 53 15 59 27 46 21 38 25 39 18Z')+shine(18,39),
      '甜椒': path('leaf','M32 15L38 3 44 6 39 18Z')+path('lime','M32 16Q53 6 57 27Q55 62 37 56Q31 63 25 56Q8 60 7 25Q12 7 32 16Z')+line('#62a22e','M23 22Q17 34 25 54M40 22Q47 32 37 54',3)+shine(15,23),
      '柠檬': path('yellow','M11 31Q17 11 42 10Q50 2 54 15Q68 38 40 53Q30 58 20 55Q7 63 9 49Q3 42 11 31Z')+path('leaf','M42 12Q29 -2 14 10Q23 21 42 12Z')+shine(21,25)+pips('#f59816',[[45,34],[41,43],[37,39]])
    };
    return `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${gradients}
      ${FOODS.map((f,i)=>`<symbol id="sg-food-${i}" viewBox="0 0 64 64"><g stroke="#673122" stroke-opacity=".58" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">${drawings[f.name]}</g></symbol>`).join('')}
      <symbol id="sg-star" viewBox="0 0 64 64"><path fill="url(#sg-gold)" stroke="#c46c17" stroke-width="3" d="M28 7Q32 0 36 7L43 20 57 22Q64 23 59 30L48 40 51 55Q52 62 44 58L32 51 19 58Q12 61 13 54L16 40 5 30Q0 23 8 22L22 20Z"/>${line('#fffac1','M12 27L26 25 32 12',4)}</symbol>
    </defs></svg>`;
  }
  const star = '<svg aria-hidden="true" viewBox="0 0 64 64"><use href="#sg-star"/></svg>';
  function foodHTML(t) { return `<svg class="sg-svg" aria-hidden="true" viewBox="0 0 64 64"><use href="#sg-food-${t}"/></svg>`; }
  const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const fmtUsed = ms => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const usedTotal = u => (u.undo | 0) + (u.shuffle | 0) + (u.slot | 0) + (u.time | 0);

  const ICON = {
    undo: '<svg viewBox="0 0 24 24"><path d="M9 7 4.5 11.5 9 16"/><path d="M5 11.5h9.5a5 5 0 0 1 0 10H12"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24"><path d="M4 7h3.5c4.5 0 5.5 10 10 10H20M4 17h3.5c1.6 0 2.7-1.2 3.6-2.8M14 9.8c.9-1.6 2-2.8 3.5-2.8H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/></svg>',
    slot: '<svg viewBox="0 0 24 24"><rect x="3.5" y="6.5" width="17" height="11" rx="2.5"/><path d="M12 9.5v5M9.5 12h5"/></svg>',
    time: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.3 1.6M10 3.5h4M19 6.5l1.3-1.3"/></svg>',
    restart: '<svg viewBox="0 0 24 24"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4.2l2.6 1.6"/></svg>'
  };

  function ensureRoot(container) {
    if (root) {
      if (container && root.parentElement !== container) container.appendChild(root);
      return;
    }
    root = document.createElement('div');
    root.id = 'shelfGame';
    root.className = 'sg';
    root.setAttribute('role', container ? 'region' : 'dialog');
    root.setAttribute('aria-label', '货架消消乐');
    root.innerHTML = `
      ${artwork()}
      <div class="sg-sky" aria-hidden="true">
        <svg viewBox="0 0 400 690" preserveAspectRatio="none">
          <path fill="#fffdeb" d="M0 104Q27 87 43 111Q81 93 92 126Q111 123 122 144H0ZM400 230Q369 200 338 235Q315 222 305 250Q276 239 263 267H400Z"/>
          <path fill="#a9dc77" d="M0 457Q106 377 226 490Q342 396 400 427V690H0Z"/>
          <path fill="#78c886" d="M0 505Q64 456 139 494Q254 413 400 537V690H0Z"/>
          <path fill="#5eb594" d="M0 540Q115 472 240 541Q338 499 400 514V690H0Z"/>
          <path fill="#ffe3ab" d="M0 600Q178 572 400 600V690H0Z"/>
        </svg>
      </div>
      <header class="sg-head">
        <button class="sg-ico" type="button" data-act="close" aria-label="返回天使云的小世界"><svg viewBox="0 0 24 24"><path d="M15 5 8 12l7 7"/></svg></button>
        <button class="sg-ico" type="button" data-act="levels" aria-label="选关"><svg viewBox="0 0 24 24"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/></svg></button>
        <div class="sg-title"><b id="sgLevel"></b><small id="sgSub"></small></div>
        <button class="sg-ico" type="button" data-act="restart" aria-label="重开本关">${ICON.restart}</button>
        <button class="sg-ico" type="button" data-act="settings" aria-label="设置"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.5 5.5 7 7m10 10 1.5 1.5M5.5 18.5 7 17M17 7l1.5-1.5"/></svg></button>
      </header>
      <div class="sg-stat">
        <span class="sg-timer" id="sgTimer" role="timer" aria-live="off">${ICON.clock}<b id="sgTime">0:00</b></span>
        <div class="sg-meter">
          <div class="sg-prog"><i id="sgProg"></i>${[1,2,3].map(i=>`<span style="left:${i*32}%">${star}</span>`).join('')}</div>
          <div class="sg-count"><span>剩余 <b id="sgLeft">0</b> 件</span><span><b id="sgMoves">0</b> 步</span></div>
        </div>
      </div>
      <div class="sg-board" id="sgBoard"></div>
      <div class="sg-guide">
        <img src="./assets/lulu/lulu_01.jpg" alt="水豚噜噜" width="48" height="48">
        <div class="sg-tip" id="sgTip"></div>
      </div>
      <footer class="sg-tools">
        <button type="button" data-act="undo">${ICON.undo}<span>撤销</span><em id="sgUndo">0</em></button>
        <button type="button" data-act="shuffle">${ICON.shuffle}<span>洗牌</span><em id="sgShuffle">0</em></button>
        <button type="button" data-act="slot">${ICON.slot}<span>加空格</span><em id="sgSlot">0</em></button>
        <button type="button" data-act="addtime" class="sg-addtime">${ICON.time}<span>加时</span><em>∞</em></button>
      </footer>
      <div class="sg-modal" id="sgSettings" hidden>
        <div class="sg-card sg-settings">
          <h3>声音设置</h3>
          <button role="switch" type="button" data-act="music" aria-label="音乐">音乐<b></b></button>
          <button role="switch" type="button" data-act="effects" aria-label="音效">音效<b></b></button>
          <button type="button" class="sg-btn" data-act="resume">继续游戏</button>
          <p class="sg-small">货架消消乐 v3.6</p>
        </div>
      </div>
      <div id="sgFx" aria-hidden="true"></div>
      <div class="sg-modal" id="sgWin" hidden></div>
      <div class="sg-modal" id="sgTimeUp" hidden></div>
      <div class="sg-modal" id="sgLevels" hidden></div>
      <div class="sg-ghost" id="sgGhost" hidden></div>`;
    (container || document.body).appendChild(root);
    root.addEventListener('click', onClick);
    root.addEventListener('pointerdown', () => {
      if (!ctx || ctx.state !== 'running') unlockAudio();
    }, true);
    const board = $('#sgBoard');
    board.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('resize', () => { if (isOpen()) layout(); });
    board.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    board.addEventListener('contextmenu', e => e.preventDefault());
    // 切到后台 / 锁屏 / 切走标签页：暂停计时；回来继续
    document.addEventListener('visibilitychange', () => { syncSound(); if (document.hidden && S) { timerStop(); saveProgress(); } else syncTimer(); });
    window.addEventListener('pageshow', () => { syncSound(); syncTimer(); });
    window.addEventListener('pagehide', () => { syncSound(false); if (S) { timerStop(); saveProgress(); } });
  }
  const isOpen = () => !!(root && root.classList.contains('open'));
  const anyModal = () => !!root && ['#sgWin', '#sgTimeUp', '#sgLevels', '#sgSettings'].some(id => !$(id).hidden);

  // ───────── 计时 ─────────
  let running = false, lastT = 0, tickId = 0, lastSave = 0, lastWarnSec = -1;
  const now = () => (window.performance && performance.now) ? performance.now() : Date.now();
  const remaining = () => S ? S.limit - S.elapsed : 0;
  function accumulate() { const t = now(); if (running) S.elapsed += t - lastT; lastT = t; }
  function syncTimer() {
    const should = !!S && isOpen() && !document.hidden && !anyModal() && !S.won && !S.timeUp;
    if (should && !running) { running = true; lastT = now(); tickId = setInterval(onTick, 250); }
    else if (!should && running) timerStop();
    renderTimer();
  }
  function timerStop() {
    if (!running) return;
    accumulate();
    running = false;
    clearInterval(tickId);
    renderTimer();
  }
  function onTick() {
    if (!S) return timerStop();
    accumulate();
    if (remaining() <= 0) { S.elapsed = S.limit; timerStop(); timeUp(); return; }
    const t = now();
    if (t - lastSave > 5000) { lastSave = t; saveProgress(); }
    renderTimer();
  }
  function renderTimer() {
    if (!root || !S) return;
    const rem = remaining();
    $('#sgTime').textContent = fmt(rem);
    const warn = !S.won && rem <= WARN_SEC * 1000;
    $('#sgTimer').classList.toggle('warn', warn && rem > 0);
    $('#sgTimer').classList.toggle('out', rem <= 0 && !S.won);
    $('#sgTimer').classList.toggle('paused', !running && !S.won && rem > 0);
    const sec = Math.ceil(rem / 1000);
    if (warn && running && sec !== lastWarnSec && sec > 0) {
      lastWarnSec = sec;
      if (sec === WARN_SEC) tip('还剩 10 秒～ 不够也没关系，可以免费加时');
      if (sec <= 5) sfx.tick();
    }
  }
  function timeUp() {
    S.timeUp = true;
    selected = null;
    saveProgress();
    sfx.bell(); buzz([12, 60, 12]);
    const m = $('#sgTimeUp');
    const cnt = S.used.time | 0;
    m.innerHTML = `<div class="sg-card sg-timecard">
      <div class="sg-time-ico">${ICON.time}</div>
      <h3>时间到啦</h3>
      <p class="sg-time-txt">不算失败～ 已经清掉 <b>${S.total - itemCount(S.slots)}</b> / ${S.total} 件了。<br>想继续就免费加 ${ADD_TIME_SEC} 秒，加几次都可以。</p>
      <div class="sg-row">
        <button type="button" class="sg-btn ghost" data-act="restart">重开本关</button>
        <button type="button" class="sg-btn" data-act="addtime">免费 +${ADD_TIME_SEC} 秒</button>
      </div>
      <p class="sg-small">${cnt ? `本关已加时 ${cnt} 次 · ` : ''}不看广告，也不扣任何东西</p>
    </div>`;
    showModal(m);
  }
  function addTime() {
    if (!S || S.won) return;
    sfx.prop();
    S.limit = Math.max(S.limit, S.elapsed) + ADD_TIME_SEC * 1000;
    S.used.time = (S.used.time | 0) + 1;
    S.timeUp = false;
    lastWarnSec = -1;
    if (!$('#sgTimeUp').hidden) closeModal('#sgTimeUp');
    tip(`加了 ${ADD_TIME_SEC} 秒，慢慢来～`);
    saveProgress();
    renderProps();
    syncTimer();
    const el = $('#sgTimer'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }

  // ───────── 关卡开始 / 存档 ─────────
  function startLevel(n, fresh) {
    timerStop();
    $('#sgFx').replaceChildren();
    lastClear = -Infinity;
    n = Math.max(1, Math.min(LEVEL_COUNT, n | 0));
    DB.cur = n;
    const sv = DB.save;
    if (!fresh && sv && sv.level === n && Array.isArray(sv.slots)) {
      S = {
        level: n, slots: sv.slots, moves: sv.moves | 0, props: sv.props || Object.assign({}, PROPS_PER_LEVEL), par: sv.par, history: [], total: sv.total,
        elapsed: +sv.elapsed || 0, limit: +sv.limit || timeLimitSec(n) * 1000, base: +sv.base || timeLimitSec(n) * 1000,
        used: Object.assign({ undo: 0, shuffle: 0, slot: 0, time: 0 }, sv.used || {}), timeUp: false, won: false
      };
    } else {
      const g = generateLevel(n);
      const lim = timeLimitSec(n) * 1000;
      S = {
        level: n, slots: clone(g.slots), moves: 0, props: Object.assign({}, PROPS_PER_LEVEL), par: g.par, history: [], total: itemCount(g.slots),
        elapsed: 0, limit: lim, base: lim, used: { undo: 0, shuffle: 0, slot: 0, time: 0 }, timeUp: false, won: false
      };
    }
    selected = null; busy = false; lastWarnSec = -1;
    saveProgress();
    render(true);
    const P = levelParams(n);
    let msg = '';
    if (n === 1 && !DB.stars[1]) msg = DB.migratedFrom && DB.unlocked > 1
      ? `新版 100 关难度重新设计了～ 旧版进度已折算，第 1～${DB.unlocked} 关都可以直接玩`
      : '点选或拖到空位，同格凑齐 3 个就消除！';
    else if (P.boss && !DB.stars[n]) msg = '挑战关！货架更深，时间也更充裕。';
    tip(msg);
    if (remaining() <= 0) { S.elapsed = S.limit; timeUp(); } else syncTimer();
  }
  function saveProgress() {
    if (S && S.won) { DB.save = null; persist(); return; }
    if (S && running) accumulate();
    DB.save = S ? { level: S.level, slots: S.slots, moves: S.moves, props: S.props, par: S.par, total: S.total, elapsed: Math.round(S.elapsed), limit: S.limit, base: S.base, used: S.used } : null;
    persist();
  }
  function tip(msg) {
    const el = $('#sgTip');
    el.textContent = msg || '凑齐 3 个相同食材，后排就会补上来。';
  }

  function layout() {
    const board = $('#sgBoard');
    const n = S.slots.length;
    const W = board.clientWidth - 4, H = board.clientHeight;
    // 末行居中。货架按实际可用高度等分，提示、选中和飞星均不参与格子定位。
    const gap = H < 410 ? 6 : 10;
    const cols = n <= 10 && H / Math.ceil(n/2) >= 86 ? 2 : W > H * 1.3 ? 4 : 3;
    const rows = Math.ceil(n / cols);
    const width = Math.floor((W - gap * (cols-1)) / cols);
    const height = Math.min(Math.floor((H - gap * (rows-1)) / rows), Math.round(width * .77));
    board.style.setProperty('--gap', gap + 'px');
    board.style.setProperty('--shelf-w', width + 'px');
    board.style.setProperty('--shelf-h', height + 'px');
    board.style.setProperty('--cell', Math.min((width-12)/3, (height-12)/1.45) + 'px');
  }

  function renderProps() {
    $('#sgUndo').textContent = S.props.undo;
    $('#sgShuffle').textContent = S.props.shuffle;
    $('#sgSlot').textContent = S.props.slot;
    root.querySelector('[data-act="undo"]').disabled = !S.props.undo || !S.history.length;
    root.querySelector('[data-act="shuffle"]').disabled = !S.props.shuffle;
    root.querySelector('[data-act="slot"]').disabled = !S.props.slot;
  }

  function render(first) {
    const P = levelParams(S.level);
    $('#sgLevel').innerHTML = `第 ${S.level} 关${P.boss ? '<i class="sg-boss">小 Boss</i>' : ''}`;
    $('#sgSub').textContent = `${P.types} 种食材 · ${P.layers} 层货架 · 限时 ${fmt(S.base)}`;
    $('#sgMoves').textContent = S.moves;
    const left = itemCount(S.slots);
    $('#sgLeft').textContent = left;
    const cleared = S.total - left;
    $('#sgProg').style.width = (S.total ? 100 * cleared / S.total : 0) + '%';
    root.querySelectorAll('.sg-prog span').forEach((el, i) => el.classList.toggle('on', cleared * 3 >= S.total * (i + 1)));
    renderProps();
    renderTimer();
    const board = $('#sgBoard');
    board.innerHTML = S.slots.map((s, a) => {
      const back = s.layers[1];
      const more = s.layers.length - 1;
      const front = s.layers[0].map((t, ai) => {
        const sel = selected && selected.a === a && selected.ai === ai;
        return `<div class="sg-cell${t == null ? ' empty' : ''}" data-a="${a}" data-ai="${ai}">${t == null ? '' : `<div class="sg-item${sel ? ' sel' : ''}" data-a="${a}" data-ai="${ai}" aria-label="${esc(FOODS[t].name)}">${foodHTML(t)}</div>`}</div>`;
      }).join('');
      const backRow = back ? back.map(t => `<div class="sg-bk">${t == null ? '' : foodHTML(t)}</div>`).join('') : '';
      return `<div class="sg-slot${s.temp ? ' temp' : ''}${first ? ' in' : ''}" data-a="${a}" style="--d:${Math.min(a, 16) * 22}ms">
        <div class="sg-back-row">${backRow}</div>
        ${more > 0 ? `<span class="sg-more">+${more}</span>` : ''}
        <div class="sg-front">${front}</div>
      </div>`;
    }).join('');
    layout();
  }

  // 动效在独立图层播放，货架重绘不会中断飞星或改变落点。
  let combo = 0, lastClear = -Infinity;
  function effect(name, x, y, dx, dy, content = '', delay = 0) {
    const el = document.createElement('i');
    el.className = name;
    el.style.cssText = `left:${x}px;top:${y}px;--dx:${dx}px;--dy:${dy}px;animation-delay:${delay}ms`;
    el.innerHTML = content;
    $('#sgFx').appendChild(el);
    el.addEventListener('animationend', () => el.remove(), { once: true });
  }
  function sparkle(slot) {
    const t = now();
    combo = t - lastClear < 4000 ? combo + 1 : 1;
    lastClear = t;
    if (combo > 1) sfx.combo(); else sfx.clear();
    const rect = $(`.sg-slot[data-a="${slot}"] .sg-front`).getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const meter = $('.sg-prog').getBoundingClientRect();
    effect('sg-flash', x, y, 0, 0);
    for (let i=0; i<12; i++) {
      const angle = Math.PI*i/6;
      const d = (i%2 ? .4 : .62)*rect.width;
      effect('sg-spark', x, y, d*Math.cos(angle), d*Math.sin(angle));
    }
    for (let i=-1; i<=1; i++) {
      const start = x+i*rect.width/3;
      effect('sg-fly', start, y, meter.left + meter.width*(.64+i*.32)-start, meter.top-y, star, (i+1)*68);
    }
    if (combo > 1) {
      const label = combo === 2 ? 'Good!' : combo === 3 ? 'Great!' : 'Excellent!';
      effect('sg-combo', Math.max(90,Math.min(innerWidth-90,x)), y-28, 0, -48, label);
    }
  }
  function celebrate() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (let i=0; i<50; i++) {
      effect('sg-ribbon', Math.random()*innerWidth, -20, Math.random()*150-75, innerHeight+50, '', Math.random()*750);
    }
  }
  function renderSettings() {
    for (const key of ['music','effects']) {
      const button = $(`[data-act="${key}"]`);
      button.setAttribute('aria-checked', String(sound[key]));
      button.querySelector('b').textContent = sound[key] ? '开' : '关';
    }
  }

  function snapshot() {
    S.history.push(JSON.stringify({ slots: S.slots, moves: S.moves }));
    if (S.history.length > 80) S.history.shift();
  }

  // 执行一步（UI 动画版）
  function doMove(a, ai, b, bi) {
    if (busy || S.timeUp || S.won) return false;
    const A = S.slots[a], B = S.slots[b];
    if (!A || !B || a === b || A.layers[0][ai] == null) return false;
    if (bi == null || B.layers[0][bi] != null) bi = emptyIdx(B);
    if (bi < 0) return false;
    snapshot();
    place(S.slots, a, ai, b, bi);
    S.moves++;
    selected = null;
    sfx.drop();
    const tripleAt = S.slots.map((s, i) => isTriple(s.layers[0]) ? i : -1).filter(i => i >= 0);
    render(false);
    if (tripleAt.length) {
      busy = true;
      tripleAt.forEach(i => root.querySelectorAll(`.sg-slot[data-a="${i}"] .sg-front .sg-item`).forEach(el => el.classList.add('pop')));
      tripleAt.forEach(sparkle); buzz(15);
      setTimeout(() => { busy = false; finishSettle(tripleAt.length); }, 300);
    } else {
      finishSettle();
      const landed = $(`.sg-item[data-a="${b}"][data-ai="${bi}"]`);
      if (landed) landed.classList.add('land');
    }
    return true;
  }
  function finishSettle(animated) {
    const r = settle(S.slots);
    render(false);
    r.revealed.forEach(i => { const el = root.querySelector(`.sg-slot[data-a="${i}"] .sg-front`); if (el) el.classList.add('reveal'); });
    if (r.cleared.length > (animated || 0)) { r.cleared.slice(animated || 0).forEach(sparkle); buzz(12); }   // 后排露出来直接凑成三连
    if (isWon(S.slots)) { win(); return; }
    saveProgress();
    if (!S.slots.some(s => emptyIdx(s) >= 0)) tip('货架摆满啦～可以撤销一步、洗牌、加个空格，或者重开，不着急');
    else if (remaining() > WARN_SEC * 1000) tip('');
  }

  function propsLine(u) {
    return `撤销 ${u.undo | 0} 次 · 洗牌 ${u.shuffle | 0} 次 · 加空格 ${u.slot | 0} 次 · 加时 ${u.time | 0} 次`;
  }
  function propsNote(u) {
    const tot = usedTotal(u);
    if (!tot) return '一个道具都没用，稳稳的～';
    if (u.time && tot === u.time) return '多给自己一点时间也很好，慢慢理才不容易乱';
    if (tot <= 3) return '道具用得刚刚好，该出手时就出手';
    return '道具就是来帮忙的，按自己的节奏来就好';
  }

  function win() {
    timerStop();
    busy = true;
    S.won = true;
    const n = S.level;
    const u = S.used, tot = usedTotal(u);
    const elapsed = Math.round(S.elapsed);
    const stars = tot === 0 && elapsed <= S.base ? 3 : tot <= 3 ? 2 : 1;
    DB.stars[n] = Math.max(DB.stars[n] || 0, stars);
    const prev = DB.best[n];
    const rec = { t: prev ? Math.min(prev.t, elapsed) : elapsed, p: prev ? Math.min(prev.p, tot) : tot };
    const newTime = !prev || elapsed < prev.t, newProps = prev && tot < prev.p;
    DB.best[n] = rec;
    DB.unlocked = Math.max(DB.unlocked || 1, Math.min(LEVEL_COUNT, n + 1));
    const next = n < LEVEL_COUNT ? n + 1 : n;
    DB.cur = next;
    DB.save = null;
    persist();
    sfx.win(); buzz([20, 40, 20]);
    const used = new Set();
    generateLevel(n).slots.forEach(s => s.layers.forEach(l => l.forEach(t => { if (t != null) used.add(t); })));
    const pool = [...used];
    const fi = pool[Math.floor(Math.random() * pool.length)] || 0;
    const food = FOODS[fi];
    const cheer = CHEERS[Math.floor(Math.random() * CHEERS.length)];
    const pic = pickLulu();
    const m = $('#sgWin');
    const recTxt = !prev ? '' : newTime && newProps ? '新纪录：更快，道具也更少！' : newTime ? '新纪录：比上次更快！' : newProps ? '新纪录：道具用得更少！' : `本关最佳 ${fmtUsed(rec.t)} · 最少道具 ${rec.p} 个`;
    m.innerHTML = `<div class="sg-card sg-wincard">
      <div class="sg-stars">${[1, 2, 3].map(i => `<span class="${i <= stars ? 'on' : ''}" style="--d:${i * 200}ms">${star}</span>`).join('')}</div>
      <h3>第 ${n} 关 完成${n === LEVEL_COUNT ? ' · 全部通关！' : ''}</h3>
      <div class="sg-sum" id="sgSum">
        <div><b>${fmtUsed(elapsed)}</b><small>用时${elapsed > S.base ? '' : ' · 限时内'}</small></div>
        <div><b>${S.moves}</b><small>步数</small></div>
        <div><b>${tot}</b><small>道具</small></div>
      </div>
      <p class="sg-props" id="sgPropsUsed">${propsLine(u)}</p>
      <p class="sg-note">${esc(propsNote(u))}${recTxt ? ` · ${esc(recTxt)}` : ''}</p>
      <div class="sg-lulu">${pic ? `<img id="sgLuluImg" src="${esc(pic.file)}" alt="${esc(pic.caption || '水豚噜噜')}" />` : ''}</div>
      <p class="sg-cheer">${esc(cheer)}</p>
      <div class="sg-fact"><span class="sg-fact-ico">${foodHTML(fi)}</span><div><b>安心食材 · ${esc(food.name)}</b><small>${esc(food.tip)}</small></div></div>
      <div class="sg-row">
        <button type="button" class="sg-btn ghost" data-act="levels">选关</button>
        <button type="button" class="sg-btn" data-act="next">${n < LEVEL_COUNT ? '下一关' : '再玩一次'}</button>
      </div>
      <p class="sg-small">星星按用时和道具数算，用了道具也照样过关～</p>
    </div>`;
    showModal(m);
    celebrate();
    if (!pic) loadGallery().then(p => { if (p && !m.hidden) { const box = m.querySelector('.sg-lulu'); if (box && !box.innerHTML) box.innerHTML = `<img id="sgLuluImg" src="${esc(p.file)}" alt="${esc(p.caption || '水豚噜噜')}" />`; } });
  }
  let galleryCache = null;
  function pickFrom(list) { return list && list.length ? list[Math.floor(Math.random() * list.length)] : null; }
  function pickLulu() {
    let list = [];
    try { if (opts.gallery) list = opts.gallery() || []; } catch (e) {}
    if (!list.length && galleryCache) list = galleryCache;
    if (!list.length) loadGallery();
    return pickFrom(list.filter(x => x && typeof x.file === 'string'));
  }
  function loadGallery() {
    return fetch('./lulu_gallery.json', { cache: 'no-cache' }).then(r => r.json()).then(j => {
      galleryCache = [...(j.sunny || []), ...(j.cozy || [])].filter(x => x && typeof x.file === 'string');
      return pickFrom(galleryCache);
    }).catch(() => null);
  }
  function showModal(m) {
    m.hidden = false;
    requestAnimationFrame(() => m.classList.add('show'));
    syncTimer();
  }
  function closeModal(id) { const m = $(id); m.classList.remove('show'); m.hidden = true; }

  function showLevels() {
    const m = $('#sgLevels');
    let html = '';
    for (let i = 1; i <= LEVEL_COUNT; i++) {
      const lock = i > (DB.unlocked || 1);
      const st = DB.stars[i] || 0;
      const b = DB.best[i];
      const boss = i % 10 === 0;
      html += `<button type="button" class="sg-lv${lock ? ' lock' : ''}${boss ? ' boss' : ''}${S && S.level === i ? ' cur' : ''}" ${lock ? 'disabled' : `data-act="go" data-n="${i}"`} aria-label="第 ${i} 关${boss ? ' 小 Boss' : ''}">
        ${boss ? '<i>Boss</i>' : ''}<b>${i}</b><small class="st">${lock ? '<svg width="13" height="15" viewBox="0 0 16 18" fill="currentColor"><path d="M3 8V6a5 5 0 0 1 10 0v2h1v9H2V8Zm2 0h6V6a3 3 0 0 0-6 0Z"/></svg>' : '★'.repeat(st) + '☆'.repeat(3 - st)}</small>${b ? `<small class="rec">${fmtUsed(b.t)} · ${b.p}道具</small>` : ''}</button>`;
    }
    const cleared = Object.keys(DB.stars).length;
    m.innerHTML = `<div class="sg-card sg-lvcard"><div class="sg-lvhead"><h3>选关</h3><span class="sg-lvsum">已通关 ${cleared} / ${LEVEL_COUNT}</span><button type="button" class="sg-ico" data-act="closeLevels" aria-label="关闭"><svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div><div class="sg-lvgrid" id="sgLvGrid">${html}</div><p class="sg-small">格子下方是本关最佳：最少用时 · 最少道具。撤销/洗牌/加空格每关补满，加时不限次数，不用看广告～</p></div>`;
    showModal(m);
    const cur = m.querySelector('.sg-lv.cur') || m.querySelector(`.sg-lv[data-n="${DB.unlocked}"]`);
    if (cur) requestAnimationFrame(() => { const g = m.querySelector('.sg-card'); g.scrollTop = Math.max(0, cur.offsetTop - g.clientHeight / 2); });
  }

  function useUndo() {
    if (!S.props.undo || !S.history.length || busy || S.won) return;
    const h = JSON.parse(S.history.pop());
    S.slots = h.slots; S.moves = h.moves; S.props.undo--; S.used.undo++; sfx.prop();
    selected = null; tip(''); saveProgress(); render(false);
  }
  function useShuffle() {
    if (!S.props.shuffle || busy || S.won) return;
    snapshot();
    const pos = [], vals = [];
    S.slots.forEach((s, a) => s.layers.forEach((l, li) => l.forEach((t, i) => { if (t != null) { pos.push([a, li, i]); vals.push(t); } })));
    const r = rng((Date.now() ^ (S.moves * 2654435761)) >>> 0);
    for (let k = 0; k < 30; k++) {
      shuffleArr(vals, r);
      pos.forEach(([a, li, i], j) => { S.slots[a].layers[li][i] = vals[j]; });
      if (!S.slots.some(s => s.layers.some(isTriple))) break;
    }
    S.props.shuffle--; S.used.shuffle++; sfx.prop();
    selected = null; tip('');
    render(false);
    root.querySelectorAll('.sg-item').forEach(el => el.classList.add('shuf'));
    saveProgress();
  }
  function useSlot() {
    if (!S.props.slot || busy || S.won) return;
    snapshot();
    S.slots.push({ temp: true, layers: [[null, null, null]] });
    S.props.slot--; S.used.slot++; sfx.prop();
    tip(''); saveProgress(); render(false);
    const el = root.querySelector(`.sg-slot[data-a="${S.slots.length - 1}"]`);
    if (el) el.classList.add('in');
  }

  function onClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    if (act === 'close') close();
    else if (act === 'settings') { renderSettings(); showModal($('#sgSettings')); }
    else if (act === 'resume') { closeModal('#sgSettings'); syncTimer(); }
    else if (act === 'music' || act === 'effects') {
      sound[act] = !sound[act];
      try { localStorage.setItem(SOUND_KEY, JSON.stringify(sound)); } catch (e) {}
      renderSettings();
      unlockAudio();
      if (act === 'effects') sfx.pick();
    }
    else if (act === 'levels') { closeModal('#sgWin'); busy = false; showLevels(); }
    else if (act === 'closeLevels') { closeModal('#sgLevels'); if (S && S.won) startLevel(DB.cur, true); else syncTimer(); }
    else if (act === 'go') { closeModal('#sgLevels'); busy = false; startLevel(+btn.dataset.n, +btn.dataset.n !== (DB.save && DB.save.level)); }
    else if (act === 'next') { closeModal('#sgWin'); busy = false; startLevel(DB.cur, true); }
    else if (act === 'undo') useUndo();
    else if (act === 'shuffle') useShuffle();
    else if (act === 'slot') useSlot();
    else if (act === 'addtime') addTime();
    else if (act === 'restart') { if (!busy || S.timeUp) { closeModal('#sgTimeUp'); startLevel(S.level, true); } }
  }

  // ───────── 点选 + 拖动 ─────────
  function slotAt(x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el || !root.contains(el)) return null;
    const cell = el.closest('.sg-cell');
    const slot = el.closest('.sg-slot');
    if (!slot) return null;
    return { b: +slot.dataset.a, bi: cell ? +cell.dataset.ai : null };
  }
  function onDown(e) {
    if (busy || e.button > 0 || !S || S.timeUp || S.won) return;
    const item = e.target.closest('.sg-item');
    if (item) {
      e.preventDefault();
      drag = { a: +item.dataset.a, ai: +item.dataset.ai, x: e.clientX, y: e.clientY, el: item, moving: false, id: e.pointerId };
      return;
    }
    const tgt = slotAt(e.clientX, e.clientY);
    if (selected && tgt) {
      e.preventDefault();
      if (!doMove(selected.a, selected.ai, tgt.b, tgt.bi)) { selected = null; render(false); }
    }
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moving && dx * dx + dy * dy > 49) {
      drag.moving = true;
      const g = $('#sgGhost');
      const t = S.slots[drag.a].layers[0][drag.ai];
      g.innerHTML = foodHTML(t);
      const r = drag.el.getBoundingClientRect();
      g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
      g.hidden = false;
      drag.el.classList.add('lift');
      selected = null;
      sfx.pick();
    }
    if (drag.moving) {
      e.preventDefault();
      const g = $('#sgGhost');
      g.style.transform = `translate(${e.clientX - g.offsetWidth / 2}px, ${e.clientY - g.offsetHeight * 0.7}px) scale(1.12)`;
      root.querySelectorAll('.sg-slot.hover').forEach(x => x.classList.remove('hover'));
      const t = slotAt(e.clientX, e.clientY);
      if (t && t.b !== drag.a && emptyIdx(S.slots[t.b]) >= 0) root.querySelector(`.sg-slot[data-a="${t.b}"]`).classList.add('hover');
    }
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    const g = $('#sgGhost'); g.hidden = true;
    root.querySelectorAll('.sg-slot.hover').forEach(x => x.classList.remove('hover'));
    if (d.moving) {
      const t = slotAt(e.clientX, e.clientY);
      if (!(t && doMove(d.a, d.ai, t.b, t.bi))) render(false);
      return;
    }
    // 点选
    if (selected && selected.a === d.a && selected.ai === d.ai) { selected = null; render(false); return; }
    if (selected && selected.a !== d.a && emptyIdx(S.slots[d.a]) >= 0) { doMove(selected.a, selected.ai, d.a, null); return; }
    selected = { a: d.a, ai: d.ai };
    sfx.pick(); buzz(6);
    render(false);
  }
  function onCancel() { if (drag) { drag = null; $('#sgGhost').hidden = true; render(false); } }

  // ───────── 打开 / 关闭 ─────────
  let pushed = false, selfPops = 0, popBound = false;
  // close() 自己调用的 history.back() 也会触发 popstate；记下来忽略，避免“关了马上再开”被这次回退又关掉
  function onPop() {
    if (selfPops > 0) {
      selfPops--;
      if (!selfPops && isOpen() && !pushed) pushEntry();   // 等上一次回退落地后再补一条记录
      return;
    }
    if (isOpen()) { pushed = false; close(true); }
  }
  function pushEntry() { try { history.pushState({ shelfGame: 1 }, ''); pushed = true; } catch (e) {} }
  function open(o) {
    opts = o || {};
    const embedded = !!opts.embedded && !!opts.container;
    ensureRoot(embedded ? opts.container : null);
    root.classList.toggle('embedded', embedded);
    DB = load();
    persist();
    root.classList.add('open');
    if (opts.audio) unlockAudio(opts.audio);
    if (!embedded) document.documentElement.classList.add('sg-lock');
    busy = false;
    startLevel(DB.cur || 1, false);
    requestAnimationFrame(() => { if (isOpen()) layout(); });
    if (!embedded) {
      if (!pushed && !selfPops) pushEntry();
      if (!popBound) { window.addEventListener('popstate', onPop); popBound = true; }
    }
  }
  function pause() {
    if (!root || !isOpen()) return;
    timerStop();
    if (S) saveProgress();
    root.classList.remove('open');
    syncSound(false);
    $('#sgFx').replaceChildren();
    document.documentElement.classList.remove('sg-lock');
    ['#sgWin', '#sgLevels', '#sgTimeUp', '#sgSettings'].forEach(closeModal);
  }
  function close(fromPop) {
    if (!root) return;
    const embedded = root.classList.contains('embedded');
    timerStop();
    if (S) saveProgress();
    root.classList.remove('open');
    syncSound(false);
    $('#sgFx').replaceChildren();
    document.documentElement.classList.remove('sg-lock');
    ['#sgWin', '#sgLevels', '#sgTimeUp', '#sgSettings'].forEach(closeModal);
    if (!embedded && !fromPop && pushed) { pushed = false; try { selfPops++; history.back(); } catch (e) { selfPops = 0; } }
    if (opts.onClose) try { opts.onClose(); } catch (e) {}
  }

  // 调试/测试钩子：按求解器自动走一步（解一次、按计划走，局面变了再重算）
  let plan = null;
  function autoStep() {
    if (busy || !S || S.won || S.timeUp || isWon(S.slots)) return false;
    if (!plan || plan.key !== stateKey(S.slots) || !plan.moves.length) {
      const sol = solve(S.slots, 60000, 200);
      if (!sol || !sol.length) return false;
      const st = clone(S.slots), keys = [];
      sol.forEach(m => { place(st, m.a, m.ai, m.b, m.bi); settle(st); keys.push(stateKey(st)); });
      plan = { moves: sol, keys, key: stateKey(S.slots) };
    }
    const m = plan.moves.shift();
    plan.key = plan.keys.shift();
    return doMove(m.a, m.ai, m.b, m.bi);
  }

  window.ShelfGame = {
    open, close, pause, layout: () => { if (isOpen()) layout(); },
    _debug: {
      solve, replay, buildLevel, generateLevel, levelParams, timeLimitSec, seedFor, itemCount, autoStep, addTime, syncTimer,
      state: () => S, running: () => running, FOODS, LEVEL_COUNT, LEVEL_SEEDS
    }
  };
})();

/* 天使云的小世界 v3.5 · 货架消消乐（原创、无广告、可离线）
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
  const SVG_WALNUT = '<svg viewBox="0 0 40 40" aria-hidden="true"><ellipse cx="20" cy="21" rx="14" ry="13" fill="#A9774A"/><path d="M20 8.5v25M12 14c3 2 3 5 0 7s-3 5 0 7M28 14c-3 2-3 5 0 7s3 5 0 7" fill="none" stroke="#7A5232" stroke-width="2" stroke-linecap="round"/><ellipse cx="14" cy="15" rx="3" ry="2" fill="#C9986A" opacity=".7"/></svg>';
  const SVG_MACA = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="21" r="13" fill="#EED9B0"/><circle cx="20" cy="21" r="13" fill="none" stroke="#C9A877" stroke-width="2"/><circle cx="15" cy="16" r="4" fill="#FFF6E2" opacity=".9"/><path d="M26 27c-1.5 1.5-3.5 2.2-6 2.2" stroke="#C9A877" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  const SVG_ZUC = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8.6 30.4c-2.4-2.4-1.6-5.6 1.4-8.2L24.6 9.8c2.8-2.3 6-2.4 7.6-.6 1.7 1.9 1 4.9-1.6 7.2L17 29.6c-2.8 2.4-6.2 2.9-8.4.8Z" fill="#4F7F34"/><path d="M12.5 25.8 27.5 13" fill="none" stroke="#8DBB5E" stroke-width="2" stroke-linecap="round"/><path d="M31.6 9.4c1-1.6 2.3-2.5 3.8-2.8" fill="none" stroke="#7A6A3A" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="29" r="2.4" fill="#E7C55C"/></svg>';
  const SVG_TOFU = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M7 15.5 20 9l13 6.5v12L20 34 7 27.5Z" fill="#EFE3C4"/><path d="M7 15.5 20 9l13 6.5L20 22Z" fill="#FFF9EA"/><path d="M20 22v12M7 15.5 20 22l13-6.5" fill="none" stroke="#CDB88A" stroke-width="2" stroke-linejoin="round"/><circle cx="14" cy="26" r="1.3" fill="#D9C79C"/><circle cx="26.5" cy="27" r="1.3" fill="#D9C79C"/></svg>';
  const FOODS = [
    { name: '草莓', e: '🍓', bg: '#FBE3E1', tip: '低 FODMAP 水果，一次一小把（约 5 颗）刚刚好' },
    { name: '蓝莓', e: '🫐', bg: '#E2E6F4', g: 'berry', tip: '低 FODMAP，一小碗当加餐很合适' },
    { name: '橙子', e: '🍊', bg: '#FCE8D2', g: 'citrus', tip: '一次 1 个中等大小，属于安心水果' },
    { name: '猕猴桃', e: '🥝', bg: '#E6EFD6', tip: '一次 1～2 个小的，还能帮肠道动一动' },
    { name: '偏青香蕉', e: '🍌', bg: '#FBF1C9', tip: '挑偏硬带点青的，熟透的反而不友好' },
    { name: '菠萝', e: '🍍', bg: '#F8EDC8', tip: '一小碗是安全量，饭后来几块很清爽' },
    { name: '鸡蛋', e: '🥚', bg: '#F6EFE3', tip: '优质蛋白，几乎不含 FODMAP' },
    { name: '米饭团', e: '🍙', bg: '#EEF0EA', g: 'rice', tip: '米饭天然无麸质，馅料避开洋葱就好' },
    { name: '米饼', e: '🍘', bg: '#F3E4CF', tip: '原味米饼是安心零食，留意配料别有小麦' },
    { name: '土豆', e: '🥔', bg: '#EFE2CC', tip: '土豆不含 FODMAP，蒸煮烤都友好' },
    { name: '胡萝卜', e: '🥕', bg: '#FBE1CF', tip: '生熟都是低 FODMAP，放心吃' },
    { name: '虾', e: '🦐', bg: '#FBE0D8', tip: '海鲜蛋白本身不含 FODMAP，别用蒜蓉就行' },
    { name: '鱼', e: '🐟', bg: '#DDEBF1', tip: '清蒸鱼很友好，调味用葱绿代替葱白' },
    { name: '花生', e: '🥜', bg: '#F1E3CC', g: 'nut', tip: '低 FODMAP 坚果，一小把（约 30 颗）' },
    { name: '黄瓜', e: '🥒', bg: '#E1EEDC', g: 'cuke', tip: '清爽低 FODMAP，凉拌少放蒜' },
    { name: '核桃', svg: SVG_WALNUT, bg: '#EEE1D2', g: 'nut', tip: '一次约 10 个半边核桃仁是安心量' },
    { name: '夏威夷果', svg: SVG_MACA, bg: '#F5ECDA', tip: '一次 20 颗以内，香香脆脆' },
    { name: '硬奶酪', e: '🧀', bg: '#FBF0C8', tip: '切达这类硬奶酪乳糖很低' },
    { name: '葡萄', e: '🍇', bg: '#ECE0F1', g: 'berry', tip: '一小串（约 1 杯）是安心量' },
    { name: '哈密瓜', e: '🍈', bg: '#E9F2D8', tip: '一小碗（约 120 克）刚好，别一次吃太多' },
    { name: '西葫芦', svg: SVG_ZUC, bg: '#E3EEDA', g: 'cuke', tip: '清炒西葫芦很友好，一顿小半根就够' },
    { name: '菠菜', e: '🥬', bg: '#DFEEDD', tip: '嫩菠菜低 FODMAP，焯一下拌着吃' },
    { name: '鸡腿', e: '🍗', bg: '#F6E2CC', g: 'meat', tip: '肉类本身不含 FODMAP，腌料别放蒜粉洋葱粉' },
    { name: '牛肉', e: '🥩', bg: '#F7DCD8', g: 'meat', tip: '牛肉不含 FODMAP，清炖或煎都可以' },
    { name: '老豆腐', svg: SVG_TOFU, bg: '#F2EEE2', tip: '老豆腐（北豆腐）是低 FODMAP，嫩豆腐要少吃' },
    { name: '米饭', e: '🍚', bg: '#EDF0F2', g: 'rice', tip: '白米饭是安心主食，一碗刚刚好' },
    { name: '米粉', e: '🍜', bg: '#F5EAD6', tip: '选纯米做的米粉，汤底别放洋葱蒜' },
    { name: '番茄', e: '🍅', bg: '#FADCD7', tip: '番茄低 FODMAP，炒蛋煮汤都行' },
    { name: '螃蟹', e: '🦀', bg: '#FBDCD3', tip: '蟹肉不含 FODMAP，蘸姜醋比蒜蓉更友好' },
    { name: '茄子', e: '🍆', bg: '#E6DEF0', tip: '一小碗茄子是安心量，少油更舒服' },
    { name: '甜椒', e: '🫑', bg: '#DDEDD5', tip: '甜椒适量吃没问题，红椒半个刚好' },
    { name: '柠檬', e: '🍋', bg: '#FBF3C4', g: 'citrus', tip: '挤点柠檬汁调味，代替蒜和洋葱提香' }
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
  let actx = null;
  function tone(freqs, dur, type, vol) {
    if (DB.muted) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const t0 = actx.currentTime;
      freqs.forEach((f, i) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = type || 'sine'; o.frequency.value = f;
        const st = t0 + i * 0.07;
        g.gain.setValueAtTime(0.0001, st);
        g.gain.exponentialRampToValueAtTime(vol || 0.08, st + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
        o.connect(g); g.connect(actx.destination);
        o.start(st); o.stop(st + dur + 0.02);
      });
    } catch (e) {}
  }
  const sfx = {
    pick: () => tone([660], 0.09, 'triangle', 0.05),
    drop: () => tone([440], 0.1, 'triangle', 0.05),
    clear: () => tone([784, 988, 1175], 0.18, 'sine', 0.07),
    win: () => tone([523, 659, 784, 1047], 0.35, 'sine', 0.08),
    tick: () => tone([520], 0.06, 'sine', 0.025),
    bell: () => tone([659, 523], 0.3, 'sine', 0.05)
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
  function foodHTML(t) { const f = FOODS[t]; return f.svg ? `<span class="sg-svg">${f.svg}</span>` : `<span class="sg-emo">${f.e}</span>`; }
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

  function ensureRoot() {
    if (root) return;
    root = document.createElement('div');
    root.id = 'shelfGame';
    root.className = 'sg';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', '货架消消乐');
    root.innerHTML = `
      <header class="sg-head">
        <button class="sg-back" type="button" data-act="close" aria-label="返回天使云的小世界"><svg viewBox="0 0 24 24"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg><span>返回</span></button>
        <div class="sg-title"><b id="sgLevel">第 1 关</b><small id="sgSub">货架消消乐</small></div>
        <div class="sg-head-r">
          <button class="sg-ico" type="button" data-act="mute" id="sgMute" aria-label="音效开关"></button>
          <button class="sg-ico" type="button" data-act="levels" aria-label="选关"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/></svg></button>
        </div>
      </header>
      <div class="sg-stat">
        <span class="sg-pill sg-timer" id="sgTimer" role="timer" aria-live="off">${ICON.clock}<b id="sgTime">0:00</b></span>
        <span class="sg-pill">步数 <b id="sgMoves">0</b></span>
        <div class="sg-prog"><i id="sgProg"></i></div>
        <span class="sg-pill">剩 <b id="sgLeft">0</b></span>
      </div>
      <div class="sg-tip" id="sgTip"></div>
      <div class="sg-board" id="sgBoard"></div>
      <footer class="sg-tools">
        <button type="button" data-act="undo">${ICON.undo}<span>撤销</span><em id="sgUndo">0</em></button>
        <button type="button" data-act="shuffle">${ICON.shuffle}<span>洗牌</span><em id="sgShuffle">0</em></button>
        <button type="button" data-act="slot">${ICON.slot}<span>加空格</span><em id="sgSlot">0</em></button>
        <button type="button" data-act="addtime" class="sg-addtime">${ICON.time}<span>加时</span><em>∞</em></button>
        <button type="button" data-act="restart">${ICON.restart}<span>重开</span></button>
      </footer>
      <div class="sg-modal" id="sgWin" hidden></div>
      <div class="sg-modal" id="sgTimeUp" hidden></div>
      <div class="sg-modal" id="sgLevels" hidden></div>
      <div class="sg-ghost" id="sgGhost" hidden></div>`;
    document.body.appendChild(root);
    root.addEventListener('click', onClick);
    const board = $('#sgBoard');
    board.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('resize', () => { if (isOpen()) layout(); });
    board.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    board.addEventListener('contextmenu', e => e.preventDefault());
    // 切到后台 / 锁屏 / 切走标签页：暂停计时；回来继续
    document.addEventListener('visibilitychange', () => { if (document.hidden && S) { timerStop(); saveProgress(); } else syncTimer(); });
    window.addEventListener('pagehide', () => { if (S) { timerStop(); saveProgress(); } });
  }
  const isOpen = () => !!(root && root.classList.contains('open'));
  const anyModal = () => !!root && ['#sgWin', '#sgTimeUp', '#sgLevels'].some(id => !$(id).hidden);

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
      : '点一下商品再点空位，或者直接拖过去～ 同一格凑齐 3 个就消除，后排会补上来';
    else if (P.boss && !DB.stars[n]) msg = '小 Boss 关：层数更深、空位更紧，时间也多给了一些';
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
    el.textContent = msg || '';
    el.classList.toggle('show', !!msg);
  }

  function layout() {
    const board = $('#sgBoard');
    const n = S.slots.length;
    const W = board.clientWidth - 4, H = board.clientHeight - 4;
    const dense = n > 9;
    const gap = dense ? 7 : 10, pad = dense ? 12 : 16, vpad = dense ? 18 : 22;
    // 选一个让格子最大的列数（手指好点、不拥挤）
    let cols = 1, cell = 0;
    for (let c = 1; c <= Math.min(4, n); c++) {
      const rows = Math.ceil(n / c);
      const byW = (W - (c - 1) * gap - c * pad) / (3 * c);
      const byH = (H - (rows - 1) * gap - rows * vpad) / (rows * 1.42);
      const v = Math.min(68, Math.floor(Math.min(byW, byH)));
      if (v > cell + 1) { cell = v; cols = c; }
    }
    cell = Math.max(26, cell);
    board.classList.toggle('dense', dense);
    board.style.setProperty('--cell', cell + 'px');
    board.style.setProperty('--cols', cols);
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
    $('#sgProg').style.width = (S.total ? (100 * (S.total - left) / S.total) : 0) + '%';
    renderProps();
    renderTimer();
    $('#sgMute').innerHTML = DB.muted
      ? '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>';
    const board = $('#sgBoard');
    board.innerHTML = S.slots.map((s, a) => {
      const back = s.layers[1];
      const more = s.layers.length - 1;
      const front = s.layers[0].map((t, ai) => {
        const sel = selected && selected.a === a && selected.ai === ai;
        return `<div class="sg-cell${t == null ? ' empty' : ''}" data-a="${a}" data-ai="${ai}">${t == null ? '' : `<div class="sg-item${sel ? ' sel' : ''}" style="--bg:${FOODS[t].bg}" data-a="${a}" data-ai="${ai}" aria-label="${esc(FOODS[t].name)}">${foodHTML(t)}</div>`}</div>`;
      }).join('');
      const backRow = back ? back.map(t => `<div class="sg-bk">${t == null ? '' : foodHTML(t)}</div>`).join('') : '';
      return `<div class="sg-slot${s.temp ? ' temp' : ''}${first ? ' in' : ''}" data-a="${a}" style="--d:${Math.min(a, 16) * 22}ms">
        <div class="sg-back-row${back ? '' : ' none'}">${backRow}</div>
        ${more > 0 ? `<span class="sg-more">+${more}</span>` : ''}
        <div class="sg-front">${front}</div>
      </div>`;
    }).join('');
    layout();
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
    const landed = root.querySelector(`.sg-item[data-a="${b}"][data-ai="${bi}"]`);
    if (landed) landed.classList.add('land');
    if (tripleAt.length) {
      busy = true;
      tripleAt.forEach(i => root.querySelectorAll(`.sg-slot[data-a="${i}"] .sg-front .sg-item`).forEach(el => el.classList.add('pop')));
      sfx.clear(); buzz(15);
      setTimeout(() => { busy = false; finishSettle(tripleAt.length); }, 300);
    } else finishSettle();
    return true;
  }
  function finishSettle(animated) {
    const r = settle(S.slots);
    render(false);
    r.revealed.forEach(i => { const el = root.querySelector(`.sg-slot[data-a="${i}"] .sg-front`); if (el) el.classList.add('reveal'); });
    if (r.cleared.length > (animated || 0)) { sfx.clear(); buzz(12); }   // 后排露出来直接凑成三连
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
      <div class="sg-stars">${[1, 2, 3].map(i => `<span class="${i <= stars ? 'on' : ''}" style="--d:${i * 120}ms">★</span>`).join('')}</div>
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
        ${boss ? '<i>Boss</i>' : ''}<b>${i}</b><small class="st">${lock ? '🔒' : '★'.repeat(st) + '☆'.repeat(3 - st)}</small>${b ? `<small class="rec">${fmtUsed(b.t)} · ${b.p}道具</small>` : ''}</button>`;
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
    S.slots = h.slots; S.moves = h.moves; S.props.undo--; S.used.undo++;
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
    S.props.shuffle--; S.used.shuffle++;
    selected = null; tip('');
    render(false);
    root.querySelectorAll('.sg-item').forEach(el => el.classList.add('shuf'));
    saveProgress();
  }
  function useSlot() {
    if (!S.props.slot || busy || S.won) return;
    snapshot();
    S.slots.push({ temp: true, layers: [[null, null, null]] });
    S.props.slot--; S.used.slot++;
    tip(''); saveProgress(); render(false);
    const el = root.querySelector(`.sg-slot[data-a="${S.slots.length - 1}"]`);
    if (el) el.classList.add('in');
  }

  function onClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    if (act === 'close') close();
    else if (act === 'mute') { DB.muted = !DB.muted; persist(); render(false); if (!DB.muted) sfx.pick(); }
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
      g.style.setProperty('--bg', FOODS[t].bg);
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
    ensureRoot();
    DB = load();
    persist();
    root.classList.add('open');
    document.documentElement.classList.add('sg-lock');
    busy = false;
    startLevel(DB.cur || 1, false);
    if (!pushed && !selfPops) pushEntry();
    if (!popBound) { window.addEventListener('popstate', onPop); popBound = true; }
  }
  function close(fromPop) {
    if (!root) return;
    timerStop();
    if (S) saveProgress();
    root.classList.remove('open');
    document.documentElement.classList.remove('sg-lock');
    ['#sgWin', '#sgLevels', '#sgTimeUp'].forEach(closeModal);
    if (!fromPop && pushed) { pushed = false; try { selfPops++; history.back(); } catch (e) { selfPops = 0; } }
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
    open, close,
    _debug: {
      solve, replay, buildLevel, generateLevel, levelParams, timeLimitSec, seedFor, itemCount, autoStep, addTime, syncTimer,
      state: () => S, running: () => running, FOODS, LEVEL_COUNT, LEVEL_SEEDS
    }
  };
})();

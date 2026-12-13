/* 小食光 v3.4 · 货架消消乐（原创、无广告、可离线）
 * 玩法：把前排商品挪到别的格子，同一格前排凑齐 3 个相同就消除，后排随即前移。
 * 关卡由带种子的随机生成器生成，并用内置求解器验证可解后才交给玩家。
 */
(function () {
  'use strict';

  const STORE_KEY = 'xiaoshiguang_shelf_v1';
  const LEVEL_COUNT = 40;
  const PROPS_PER_LEVEL = { undo: 5, shuffle: 2, slot: 1 };

  // ───────── 低 FODMAP 安心食材 ─────────
  const NUT_WALNUT = '<svg viewBox="0 0 40 40" aria-hidden="true"><ellipse cx="20" cy="21" rx="14" ry="13" fill="#A9774A"/><path d="M20 8.5v25M12 14c3 2 3 5 0 7s-3 5 0 7M28 14c-3 2-3 5 0 7s3 5 0 7" fill="none" stroke="#7A5232" stroke-width="2" stroke-linecap="round"/><ellipse cx="14" cy="15" rx="3" ry="2" fill="#C9986A" opacity=".7"/></svg>';
  const NUT_MACA = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="21" r="13" fill="#EED9B0"/><circle cx="20" cy="21" r="13" fill="none" stroke="#C9A877" stroke-width="2"/><circle cx="15" cy="16" r="4" fill="#FFF6E2" opacity=".9"/><path d="M26 27c-1.5 1.5-3.5 2.2-6 2.2" stroke="#C9A877" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  const FOODS = [
    { name: '草莓', e: '🍓', bg: '#FBE3E1', tip: '低 FODMAP 水果，一次一小把（约 5 颗）刚刚好' },
    { name: '蓝莓', e: '🫐', bg: '#E2E6F4', tip: '低 FODMAP，一小碗当加餐很合适' },
    { name: '橙子', e: '🍊', bg: '#FCE8D2', tip: '一次 1 个中等大小，属于安心水果' },
    { name: '猕猴桃', e: '🥝', bg: '#E6EFD6', tip: '一次 1～2 个小的，还能帮肠道动一动' },
    { name: '偏青香蕉', e: '🍌', bg: '#FBF1C9', tip: '挑偏硬带点青的，熟透的反而不友好' },
    { name: '菠萝', e: '🍍', bg: '#F8EDC8', tip: '一小碗是安全量，饭后来几块很清爽' },
    { name: '鸡蛋', e: '🥚', bg: '#F6EFE3', tip: '优质蛋白，几乎不含 FODMAP' },
    { name: '米饭团', e: '🍙', bg: '#EEF0EA', tip: '米饭天然无麸质，馅料避开洋葱就好' },
    { name: '米饼', e: '🍘', bg: '#F3E4CF', tip: '原味米饼是安心零食，留意配料别有小麦' },
    { name: '土豆', e: '🥔', bg: '#EFE2CC', tip: '土豆不含 FODMAP，蒸煮烤都友好' },
    { name: '胡萝卜', e: '🥕', bg: '#FBE1CF', tip: '生熟都是低 FODMAP，放心吃' },
    { name: '虾', e: '🦐', bg: '#FBE0D8', tip: '海鲜蛋白本身不含 FODMAP，别用蒜蓉就行' },
    { name: '鱼', e: '🐟', bg: '#DDEBF1', tip: '清蒸鱼很友好，调味用葱绿代替葱白' },
    { name: '花生', e: '🥜', bg: '#F1E3CC', tip: '低 FODMAP 坚果，一小把（约 30 颗）' },
    { name: '黄瓜', e: '🥒', bg: '#E1EEDC', tip: '清爽低 FODMAP，凉拌少放蒜' },
    { name: '核桃', svg: NUT_WALNUT, bg: '#EEE1D2', tip: '一次约 10 个半边核桃仁是安心量' },
    { name: '夏威夷果', svg: NUT_MACA, bg: '#F5ECDA', tip: '一次 20 颗以内，香香脆脆' },
    { name: '硬奶酪', e: '🧀', bg: '#FBF0C8', tip: '切达这类硬奶酪乳糖很低' }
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
  function isWon(slots) { return slots.every(s => s.layers.every(isEmptyLayer)); }
  function itemCount(slots) { let n = 0; slots.forEach(s => s.layers.forEach(l => l.forEach(x => { if (x != null) n++; }))); return n; }
  function stateKey(slots) {
    return slots.map(s => s.layers.map(l => l.filter(x => x != null).sort((p, q) => p - q).join(',')).join('|')).sort().join('/');
  }
  function legalMoves(slots) {
    const moves = [];
    slots.forEach((A, a) => {
      const f = A.layers[0], seen = new Set();
      f.forEach((t, ai) => {
        if (t == null || seen.has(t)) return;
        seen.add(t);
        slots.forEach((B, b) => {
          if (b === a) return;
          const bi = emptyIdx(B);
          if (bi < 0) return;
          const bf = B.layers[0];
          const same = bf.filter(x => x === t).length;
          const aCnt = f.filter(x => x != null).length;
          let score = same * 40;
          if (same === 2) score += 200;
          if (aCnt === 1 && A.layers.length > 1) score += 60;   // 腾空前排、露出后排
          if (aCnt === 1 && A.layers.length === 1) score += 25;
          if (bf.every(x => x == null)) score -= 30;              // 尽量别占空格子
          const sameInA = f.filter(x => x === t).length;
          if (sameInA >= 2) score -= 80;                           // 别拆已成对的
          moves.push({ a, ai, b, bi, score });
        });
      });
    });
    moves.sort((p, q) => q.score - p.score);
    return moves;
  }
  // DFS 求解（带记忆 + 启发式排序 + 节点上限）
  function solve(slots, limit) {
    limit = limit || 60000;
    const items = itemCount(slots);
    const caps = [Math.ceil(items * 0.8) + 2, Math.ceil(items * 1.2) + 4, items * 2 + 10];
    for (const cap of caps) {
      const r = solveCapped(slots, Math.ceil(limit / caps.length), cap);
      if (r) return r;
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

  // ───────── 关卡生成 ─────────
  function levelParams(n) {
    const types = Math.min(16, 3 + Math.floor((n - 1) / 3));
    const layers = n <= 2 ? 1 : n <= 8 ? 2 : n <= 22 ? 3 : 4;
    const triples = types + (n >= 8 ? Math.floor(n / 7) : 0);
    const items = triples * 3;
    const free = n <= 3 ? 3 : n <= 15 ? 4 : 5;
    const slotsN = Math.min(15, Math.max(Math.ceil((items + free) / (3 * layers)), 4 + Math.floor(n / 6)));
    return { types, layers, triples, items, slotsN };
  }
  function buildLevel(n, attempt, extraSlots) {
    const P = levelParams(n);
    const r = rng(n * 7919 + attempt * 104729 + 17);
    const pool = shuffleArr(FOODS.map((_, i) => i), r).slice(0, P.types);
    const items = [];
    for (let k = 0; k < P.triples; k++) { const t = pool[k % pool.length]; items.push(t, t, t); }
    const S = P.slotsN + (extraSlots || 0);
    const cap = S * P.layers * 3;
    const cells = new Array(cap).fill(null);
    // 前排至少留 1 个空位且每格前排至少 1 件，其余随机分配
    const order = shuffleArr(cells.map((_, i) => i), r);
    shuffleArr(items, r).forEach((t, i) => { cells[order[i]] = t; });
    const slots = [];
    for (let s = 0; s < S; s++) {
      const layers = [];
      for (let l = 0; l < P.layers; l++) {
        const base = (s * P.layers + l) * 3;
        layers.push([cells[base], cells[base + 1], cells[base + 2]]);
      }
      // 去掉空层，保持“前排有货后排才有货”
      const kept = layers.filter(l => !isEmptyLayer(l));
      slots.push({ temp: false, layers: kept.length ? kept : [[null, null, null]] });
    }
    // 开局不出现现成的三连，也不能一开局就满到动不了
    if (slots.some(s => s.layers.some(isTriple))) return null;
    if (!slots.some(s => emptyIdx(s) >= 0)) return null;
    return slots;
  }
  const levelCache = {};
  function generateLevel(n) {
    if (levelCache[n]) return levelCache[n];
    let extra = 0;
    for (let attempt = 0; attempt < 400; attempt++) {
      if (attempt && attempt % 40 === 0) extra++;   // 实在难解就多给一个格子
      const slots = buildLevel(n, attempt, extra);
      if (!slots) continue;
      const sol = solve(slots, 25000);
      if (sol) { levelCache[n] = { slots, par: sol.length }; return levelCache[n]; }
    }
    // 兜底（理论上不会走到）：每种商品单独一格
    const P = levelParams(n);
    const slots = [];
    for (let k = 0; k < P.triples; k++) slots.push({ temp: false, layers: [[k % FOODS.length, k % FOODS.length, null]] }, { temp: false, layers: [[null, null, k % FOODS.length]] });
    levelCache[n] = { slots, par: P.triples };
    return levelCache[n];
  }

  // ───────── 存档 ─────────
  function load() {
    try { const o = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); if (o && typeof o === 'object') return Object.assign({ cur: 1, unlocked: 1, stars: {}, muted: true, save: null }, o); } catch (e) {}
    return { cur: 1, unlocked: 1, stars: {}, muted: true, save: null };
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
    win: () => tone([523, 659, 784, 1047], 0.35, 'sine', 0.08)
  };
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  // ───────── 界面 ─────────
  let root = null, opts = {};
  let S = null;          // 当前局 { level, slots, moves, props, par, history }
  let selected = null;   // { a, ai }
  let busy = false;
  let drag = null;
  const $ = sel => root.querySelector(sel);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function foodHTML(t) { const f = FOODS[t]; return f.svg ? `<span class="sg-svg">${f.svg}</span>` : `<span class="sg-emo">${f.e}</span>`; }

  function ensureRoot() {
    if (root) return;
    root = document.createElement('div');
    root.id = 'shelfGame';
    root.className = 'sg';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', '货架消消乐');
    root.innerHTML = `
      <header class="sg-head">
        <button class="sg-back" type="button" data-act="close" aria-label="返回小食光"><svg viewBox="0 0 24 24"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg><span>返回</span></button>
        <div class="sg-title"><b id="sgLevel">第 1 关</b><small id="sgSub">货架消消乐</small></div>
        <div class="sg-head-r">
          <button class="sg-ico" type="button" data-act="mute" id="sgMute" aria-label="音效开关"></button>
          <button class="sg-ico" type="button" data-act="levels" aria-label="选关"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/></svg></button>
        </div>
      </header>
      <div class="sg-stat">
        <span class="sg-pill">步数 <b id="sgMoves">0</b></span>
        <div class="sg-prog"><i id="sgProg"></i></div>
        <span class="sg-pill">剩 <b id="sgLeft">0</b></span>
      </div>
      <div class="sg-tip" id="sgTip"></div>
      <div class="sg-board" id="sgBoard"></div>
      <footer class="sg-tools">
        <button type="button" data-act="undo"><svg viewBox="0 0 24 24"><path d="M9 7 4.5 11.5 9 16"/><path d="M5 11.5h9.5a5 5 0 0 1 0 10H12"/></svg><span>撤销</span><em id="sgUndo">0</em></button>
        <button type="button" data-act="shuffle"><svg viewBox="0 0 24 24"><path d="M4 7h3.5c4.5 0 5.5 10 10 10H20M4 17h3.5c1.6 0 2.7-1.2 3.6-2.8M14 9.8c.9-1.6 2-2.8 3.5-2.8H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/></svg><span>洗牌</span><em id="sgShuffle">0</em></button>
        <button type="button" data-act="slot"><svg viewBox="0 0 24 24"><rect x="3.5" y="6.5" width="17" height="11" rx="2.5"/><path d="M12 9.5v5M9.5 12h5"/></svg><span>加空格</span><em id="sgSlot">0</em></button>
        <button type="button" data-act="restart"><svg viewBox="0 0 24 24"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4"/></svg><span>重开</span></button>
      </footer>
      <div class="sg-modal" id="sgWin" hidden></div>
      <div class="sg-modal" id="sgLevels" hidden></div>
      <div class="sg-ghost" id="sgGhost" hidden></div>`;
    document.body.appendChild(root);
    root.addEventListener('click', onClick);
    const board = $('#sgBoard');
    board.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('resize', () => { if (root.classList.contains('open')) layout(); });
    board.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    board.addEventListener('contextmenu', e => e.preventDefault());
  }

  function startLevel(n, fresh) {
    n = Math.max(1, Math.min(LEVEL_COUNT, n | 0));
    DB.cur = n;
    const sv = DB.save;
    if (!fresh && sv && sv.level === n && Array.isArray(sv.slots)) {
      S = { level: n, slots: sv.slots, moves: sv.moves | 0, props: sv.props, par: sv.par, history: [], total: sv.total };
    } else {
      const g = generateLevel(n);
      S = { level: n, slots: clone(g.slots), moves: 0, props: Object.assign({}, PROPS_PER_LEVEL), par: g.par, history: [], total: itemCount(g.slots) };
    }
    selected = null;
    saveProgress();
    render(true);
    tip(n === 1 && !DB.stars[1] ? '点一下商品再点空位，或者直接拖过去～ 同一格凑齐 3 个就消除' : '');
  }
  function saveProgress() {
    DB.save = S ? { level: S.level, slots: S.slots, moves: S.moves, props: S.props, par: S.par, total: S.total } : null;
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
    const gap = 10, pad = 14;
    // 选一个让格子最大的列数（手指好点、不拥挤）
    let cols = 1, cell = 0;
    for (let c = 1; c <= Math.min(4, n); c++) {
      const rows = Math.ceil(n / c);
      const byW = (W - (c - 1) * gap - c * pad) / (3 * c);
      const byH = (H - (rows - 1) * gap - rows * 22) / (rows * 1.42);
      const v = Math.min(68, Math.floor(Math.min(byW, byH)));
      if (v > cell + 1) { cell = v; cols = c; }
    }
    cell = Math.max(26, cell);
    board.style.setProperty('--cell', cell + 'px');
    board.style.setProperty('--cols', cols);
  }

  function render(first) {
    $('#sgLevel').textContent = `第 ${S.level} 关`;
    const P = levelParams(S.level);
    $('#sgSub').textContent = `${P.types} 种食材 · ${P.layers} 层货架`;
    $('#sgMoves').textContent = S.moves;
    const left = itemCount(S.slots);
    $('#sgLeft').textContent = left;
    $('#sgProg').style.width = (S.total ? (100 * (S.total - left) / S.total) : 0) + '%';
    $('#sgUndo').textContent = S.props.undo;
    $('#sgShuffle').textContent = S.props.shuffle;
    $('#sgSlot').textContent = S.props.slot;
    root.querySelector('[data-act="undo"]').disabled = !S.props.undo || !S.history.length;
    root.querySelector('[data-act="shuffle"]').disabled = !S.props.shuffle;
    root.querySelector('[data-act="slot"]').disabled = !S.props.slot;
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
      return `<div class="sg-slot${s.temp ? ' temp' : ''}${first ? ' in' : ''}" data-a="${a}" style="--d:${a * 25}ms">
        <div class="sg-back-row${back ? '' : ' none'}">${backRow}</div>
        ${more > 0 ? `<span class="sg-more">+${more}</span>` : ''}
        <div class="sg-front">${front}</div>
      </div>`;
    }).join('');
    layout();
  }

  function snapshot() {
    S.history.push(JSON.stringify({ slots: S.slots, moves: S.moves }));
    if (S.history.length > 60) S.history.shift();
  }

  // 执行一步（UI 动画版）
  function doMove(a, ai, b, bi) {
    if (busy) return false;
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
    saveProgress();
    if (isWon(S.slots)) { win(); return; }
    if (!S.slots.some(s => emptyIdx(s) >= 0)) tip('货架摆满啦～可以撤销一步、洗牌、加个空格，或者重开，不着急');
    else tip('');
  }

  function win() {
    busy = true;
    const n = S.level, par = S.par || 1;
    const stars = S.moves <= par + Math.ceil(par * 0.15) + 1 ? 3 : S.moves <= Math.ceil(par * 1.6) + 2 ? 2 : 1;
    DB.stars[n] = Math.max(DB.stars[n] || 0, stars);
    DB.unlocked = Math.max(DB.unlocked || 1, Math.min(LEVEL_COUNT, n + 1));
    const next = n < LEVEL_COUNT ? n + 1 : n;
    DB.cur = next;
    DB.save = null;
    persist();
    sfx.win(); buzz([20, 40, 20]);
    const used = new Set();
    generateLevel(n).slots.forEach(s => s.layers.forEach(l => l.forEach(t => { if (t != null) used.add(t); })));
    const pool = [...used];
    const food = FOODS[pool[Math.floor(Math.random() * pool.length)] || 0];
    const cheer = CHEERS[Math.floor(Math.random() * CHEERS.length)];
    const pic = pickLulu();
    const m = $('#sgWin');
    m.innerHTML = `<div class="sg-card sg-wincard">
      <div class="sg-stars">${[1, 2, 3].map(i => `<span class="${i <= stars ? 'on' : ''}" style="--d:${i * 120}ms">★</span>`).join('')}</div>
      <h3>第 ${n} 关 完成${n === LEVEL_COUNT ? ' · 全部通关！' : ''}</h3>
      <div class="sg-lulu">${pic ? `<img id="sgLuluImg" src="${esc(pic.file)}" alt="${esc(pic.caption || '水豚噜噜')}" />` : ''}</div>
      ${pic && pic.caption ? `<p class="sg-cap">${esc(pic.caption)}</p>` : ''}
      <p class="sg-cheer">${esc(cheer)}</p>
      <div class="sg-fact"><span class="sg-fact-ico">${foodHTML(FOODS.indexOf(food))}</span><div><b>安心食材 · ${esc(food.name)}</b><small>${esc(food.tip)}</small></div></div>
      <div class="sg-row">
        <button type="button" class="sg-btn ghost" data-act="levels">选关</button>
        <button type="button" class="sg-btn" data-act="next">${n < LEVEL_COUNT ? '下一关' : '再玩一次'}</button>
      </div>
      <p class="sg-small">${S.moves} 步完成 · 道具已补满</p>
    </div>`;
    m.hidden = false;
    requestAnimationFrame(() => m.classList.add('show'));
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
  function closeModal(id) { const m = $(id); m.classList.remove('show'); m.hidden = true; }

  function showLevels() {
    const m = $('#sgLevels');
    let html = '';
    for (let i = 1; i <= LEVEL_COUNT; i++) {
      const lock = i > (DB.unlocked || 1);
      const st = DB.stars[i] || 0;
      html += `<button type="button" class="sg-lv${lock ? ' lock' : ''}${S && S.level === i ? ' cur' : ''}" ${lock ? 'disabled' : `data-act="go" data-n="${i}"`}><b>${i}</b><small>${lock ? '🔒' : '★'.repeat(st) + '☆'.repeat(3 - st)}</small></button>`;
    }
    m.innerHTML = `<div class="sg-card sg-lvcard"><div class="sg-lvhead"><h3>选关</h3><button type="button" class="sg-ico" data-act="closeLevels" aria-label="关闭"><svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div><div class="sg-lvgrid">${html}</div><p class="sg-small">每关道具都会补满，不用看广告～</p></div>`;
    m.hidden = false;
    requestAnimationFrame(() => m.classList.add('show'));
  }

  function useUndo() {
    if (!S.props.undo || !S.history.length || busy) return;
    const h = JSON.parse(S.history.pop());
    S.slots = h.slots; S.moves = h.moves; S.props.undo--;
    selected = null; tip(''); saveProgress(); render(false);
  }
  function useShuffle() {
    if (!S.props.shuffle || busy) return;
    snapshot();
    const pos = [], vals = [];
    S.slots.forEach((s, a) => s.layers.forEach((l, li) => l.forEach((t, i) => { if (t != null) { pos.push([a, li, i]); vals.push(t); } })));
    const r = rng((Date.now() ^ (S.moves * 2654435761)) >>> 0);
    for (let k = 0; k < 30; k++) {
      shuffleArr(vals, r);
      pos.forEach(([a, li, i], j) => { S.slots[a].layers[li][i] = vals[j]; });
      if (!S.slots.some(s => s.layers.some(isTriple))) break;
    }
    S.props.shuffle--;
    selected = null; tip('');
    render(false);
    root.querySelectorAll('.sg-item').forEach(el => el.classList.add('shuf'));
    saveProgress();
  }
  function useSlot() {
    if (!S.props.slot || busy) return;
    snapshot();
    S.slots.push({ temp: true, layers: [[null, null, null]] });
    S.props.slot--;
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
    else if (act === 'closeLevels') { closeModal('#sgLevels'); if (S && isWon(S.slots)) startLevel(DB.cur, true); }
    else if (act === 'go') { closeModal('#sgLevels'); busy = false; startLevel(+btn.dataset.n, +btn.dataset.n !== (DB.save && DB.save.level)); }
    else if (act === 'next') { closeModal('#sgWin'); busy = false; startLevel(DB.cur, true); }
    else if (act === 'undo') useUndo();
    else if (act === 'shuffle') useShuffle();
    else if (act === 'slot') useSlot();
    else if (act === 'restart') { if (!busy) startLevel(S.level, true); }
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
    if (busy || e.button > 0) return;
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
  let pushed = false;
  function onPop() { if (root && root.classList.contains('open')) { pushed = false; close(true); } }
  function open(o) {
    opts = o || {};
    ensureRoot();
    DB = load();
    root.classList.add('open');
    document.documentElement.classList.add('sg-lock');
    busy = false;
    startLevel(DB.cur || 1, false);
    try { if (!pushed) { history.pushState({ shelfGame: 1 }, ''); pushed = true; } } catch (e) {}
    window.addEventListener('popstate', onPop);
  }
  function close(fromPop) {
    if (!root) return;
    root.classList.remove('open');
    document.documentElement.classList.remove('sg-lock');
    ['#sgWin', '#sgLevels'].forEach(closeModal);
    window.removeEventListener('popstate', onPop);
    if (!fromPop && pushed) { pushed = false; try { history.back(); } catch (e) {} }
    if (opts.onClose) try { opts.onClose(); } catch (e) {}
  }

  // 调试/测试钩子：按求解器自动走一步
  function autoStep() {
    if (busy || !S || isWon(S.slots)) return false;
    const sol = solve(S.slots, 60000);
    if (!sol || !sol.length) return false;
    const m = sol[0];
    return doMove(m.a, m.ai, m.b, m.bi);
  }

  window.ShelfGame = {
    open, close,
    _debug: { solve, generateLevel, levelParams, autoStep, state: () => S, LEVEL_COUNT }
  };
})();

/* 方塊堆疊 Block Stack — 手機網頁版落下方塊遊戲 */
(() => {
  'use strict';

  // ---------- 常數 ----------
  const COLS = 10;
  const ROWS = 20;
  const LOCK_DELAY = 500;      // 觸地後鎖定延遲 (ms)
  const MAX_LOCK_RESETS = 15;  // 觸地後最多可重置鎖定次數
  const CLEAR_ANIM = 200;      // 消行動畫時間 (ms)
  const DAS = 170;             // 長按開始連續移動的延遲 (ms)
  const ARR = 50;              // 連續移動間隔 (ms)
  const SOFT_DROP_INTERVAL = 35;
  const BEST_KEY = 'blockstack-best';

  const SHAPES = {
    I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
    O: [[1, 1], [1, 1]],
    T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
    S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
    Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
    J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
    L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
  };
  const TYPES = Object.keys(SHAPES);
  const COLORS = {
    I: '#5ad1ff',
    O: '#ffd45a',
    T: '#c77dff',
    S: '#5ee88a',
    Z: '#ff6b7a',
    J: '#5b8cff',
    L: '#ffa24c',
  };
  // 旋轉時嘗試的位移（簡易牆踢）
  const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1]];
  const LINE_SCORES = [0, 100, 300, 500, 800];

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const boardCanvas = $('board');
  const ctx = boardCanvas.getContext('2d');
  const holdCanvas = $('hold');
  const nextCanvas = $('next');
  const boardWrap = $('boardWrap');
  const overlay = $('overlay');
  const ovTitle = $('ovTitle');
  const ovBody = $('ovBody');
  const ovBtn = $('ovBtn');
  const led = $('led');
  const elScore = $('score');
  const elBest = $('best');
  const elLevel = $('level');
  const elLines = $('lines');

  // ---------- 狀態 ----------
  let board, cur, queue, holdType, canHold;
  let score, lines, level, best;
  let dropAcc, lockTimer, lockResets, softDrop;
  let state = 'menu'; // menu | play | pause | clearing | over
  let clearingRows = [];
  let clearTimer = 0;
  let cell = 24;
  let dpr = 1;

  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch (e) { best = 0; }
  elBest.textContent = best;

  // ---------- 工具 ----------
  const clone = (m) => m.map((r) => r.slice());

  function rotate(m, dir) {
    const n = m.length;
    const r = Array.from({ length: n }, () => Array(n).fill(0));
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (dir > 0) r[y][x] = m[n - 1 - x][y];
        else r[y][x] = m[x][n - 1 - y];
      }
    }
    return r;
  }

  function collides(m, px, py) {
    for (let y = 0; y < m.length; y++) {
      for (let x = 0; x < m[y].length; x++) {
        if (!m[y][x]) continue;
        const bx = px + x;
        const by = py + y;
        if (bx < 0 || bx >= COLS || by >= ROWS) return true;
        if (by >= 0 && board[by][bx]) return true;
      }
    }
    return false;
  }

  function refillQueue() {
    // 7 種方塊一袋，隨機排序，避免長時間不出某種方塊
    const bag = TYPES.slice();
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    queue.push(...bag);
  }

  function gravityInterval() {
    const t = 1000 * Math.pow(0.8 - (level - 1) * 0.007, level - 1);
    return Math.max(t, 16);
  }

  function vibrate(ms) {
    if (navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (e) { /* ignore */ }
    }
  }

  // ---------- 遊戲流程 ----------
  function newGame() {
    board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    queue = [];
    refillQueue();
    holdType = null;
    canHold = true;
    score = 0;
    lines = 0;
    level = 1;
    softDrop = false;
    clearingRows = [];
    updateHud();
    spawn();
    state = 'play';
    hideOverlay();
    led.classList.add('on');
  }

  function spawnType(type) {
    const m = clone(SHAPES[type]);
    cur = {
      type,
      m,
      x: Math.floor((COLS - m.length) / 2),
      y: type === 'I' ? -1 : 0,
    };
    dropAcc = 0;
    lockTimer = 0;
    lockResets = 0;
    if (collides(cur.m, cur.x, cur.y)) {
      gameOver();
    }
  }

  function spawn() {
    if (queue.length < 7) refillQueue();
    spawnType(queue.shift());
    canHold = true;
    drawPreviews();
  }

  function tryMove(dx, dy) {
    if (state !== 'play') return false;
    if (!collides(cur.m, cur.x + dx, cur.y + dy)) {
      cur.x += dx;
      cur.y += dy;
      onMoved();
      return true;
    }
    return false;
  }

  function tryRotate(dir) {
    if (state !== 'play' || cur.type === 'O') return false;
    const m = rotate(cur.m, dir);
    for (const [kx, ky] of KICKS) {
      if (!collides(m, cur.x + kx, cur.y + ky)) {
        cur.m = m;
        cur.x += kx;
        cur.y += ky;
        onMoved();
        return true;
      }
    }
    return false;
  }

  function onMoved() {
    // 觸地時移動或旋轉可重置鎖定計時（有次數上限）
    if (collides(cur.m, cur.x, cur.y + 1) && lockResets < MAX_LOCK_RESETS) {
      lockTimer = 0;
      lockResets++;
    }
  }

  function ghostY() {
    let gy = cur.y;
    while (!collides(cur.m, cur.x, gy + 1)) gy++;
    return gy;
  }

  function hardDrop() {
    if (state !== 'play') return;
    const gy = ghostY();
    score += (gy - cur.y) * 2;
    cur.y = gy;
    lock();
    boardWrap.classList.remove('shake');
    void boardWrap.offsetWidth;
    boardWrap.classList.add('shake');
  }

  function doHold() {
    if (state !== 'play' || !canHold) return;
    const t = cur.type;
    if (holdType) {
      const h = holdType;
      holdType = t;
      spawnType(h);
    } else {
      holdType = t;
      if (queue.length < 7) refillQueue();
      spawnType(queue.shift());
    }
    canHold = false;
    drawPreviews();
  }

  function lock() {
    let above = false;
    for (let y = 0; y < cur.m.length; y++) {
      for (let x = 0; x < cur.m[y].length; x++) {
        if (!cur.m[y][x]) continue;
        const by = cur.y + y;
        if (by < 0) { above = true; continue; }
        board[by][cur.x + x] = cur.type;
      }
    }
    if (above) {
      gameOver();
      return;
    }
    const full = [];
    for (let y = 0; y < ROWS; y++) {
      if (board[y].every((c) => c)) full.push(y);
    }
    if (full.length) {
      const n = full.length;
      score += LINE_SCORES[n] * level;
      lines += n;
      level = Math.floor(lines / 10) + 1;
      clearingRows = full;
      clearTimer = CLEAR_ANIM;
      state = 'clearing';
      cur = null;
      vibrate(n >= 4 ? [30, 40, 30] : 25);
    } else {
      spawn();
    }
    updateHud();
  }

  function finishClear() {
    for (const y of clearingRows) {
      board.splice(y, 1);
      board.unshift(Array(COLS).fill(null));
    }
    clearingRows = [];
    state = 'play';
    spawn();
  }

  function gameOver() {
    state = 'over';
    led.classList.remove('on');
    softDrop = false;
    vibrate([60, 50, 60]);
    if (score > best) {
      best = score;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* ignore */ }
    }
    updateHud();
    showOverlay(
      '遊戲結束',
      `<p>本局分數</p><strong>${score}</strong><p>消除 ${lines} 行・等級 ${level}</p><p>最高分 ${best}</p>`,
      '再玩一次'
    );
  }

  function togglePause() {
    if (state === 'play' || state === 'clearing') {
      state = 'pause';
      softDrop = false;
      showOverlay('已暫停', '<p>休息一下吧！</p>', '繼續遊戲');
    } else if (state === 'pause') {
      resume();
    }
  }

  function resume() {
    state = clearingRows.length ? 'clearing' : 'play';
    hideOverlay();
  }

  function showOverlay(title, html, btn) {
    ovTitle.textContent = title;
    ovBody.innerHTML = html;
    ovBtn.textContent = btn;
    overlay.classList.remove('hidden');
  }

  function hideOverlay() {
    overlay.classList.add('hidden');
  }

  function updateHud() {
    elScore.textContent = score;
    elLevel.textContent = level;
    elLines.textContent = lines;
    elBest.textContent = Math.max(best, score);
  }

  // ---------- 主迴圈 ----------
  function update(dt) {
    if (state === 'clearing') {
      clearTimer -= dt;
      if (clearTimer <= 0) finishClear();
      return;
    }
    if (state !== 'play') return;

    const interval = softDrop ? Math.min(SOFT_DROP_INTERVAL, gravityInterval()) : gravityInterval();
    dropAcc += dt;
    while (dropAcc >= interval) {
      if (!collides(cur.m, cur.x, cur.y + 1)) {
        cur.y++;
        dropAcc -= interval;
        if (softDrop) score += 1;
      } else {
        dropAcc = 0;
        break;
      }
    }

    if (collides(cur.m, cur.x, cur.y + 1)) {
      lockTimer += dt;
      if (lockTimer >= LOCK_DELAY) lock();
    } else {
      lockTimer = 0;
    }
    if (softDrop) updateHud();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(now - last, 100);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // ---------- 繪圖 ----------
  function drawBlock(c, x, y, size, type, alpha = 1) {
    const color = COLORS[type];
    const pad = Math.max(1, size * 0.06);
    const r = size * 0.18;
    const s = size - pad * 2;
    const px = x + pad;
    const py = y + pad;
    c.save();
    c.globalAlpha = alpha;
    const g = c.createLinearGradient(px, py, px, py + s);
    g.addColorStop(0, shade(color, 0.25));
    g.addColorStop(1, shade(color, -0.15));
    c.fillStyle = g;
    roundRect(c, px, py, s, s, r);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.28)';
    roundRect(c, px + s * 0.15, py + s * 0.12, s * 0.7, s * 0.16, s * 0.08);
    c.fill();
    c.restore();
  }

  function drawGhost(c, x, y, size, type) {
    const pad = Math.max(1, size * 0.1);
    const s = size - pad * 2;
    c.save();
    c.strokeStyle = COLORS[type];
    c.globalAlpha = 0.45;
    c.lineWidth = Math.max(1, size * 0.07);
    roundRect(c, x + pad, y + pad, s, s, size * 0.16);
    c.stroke();
    c.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const f = (v) => Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt));
    r = f(r); g = f(g); b = f(b);
    return `rgb(${r},${g},${b})`;
  }

  function draw() {
    const w = COLS * cell;
    const h = ROWS * cell;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 格線
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < COLS; x++) {
      ctx.moveTo(x * cell + 0.5, 0);
      ctx.lineTo(x * cell + 0.5, h);
    }
    for (let y = 1; y < ROWS; y++) {
      ctx.moveTo(0, y * cell + 0.5);
      ctx.lineTo(w, y * cell + 0.5);
    }
    ctx.stroke();

    if (!board) return;

    // 已固定的方塊
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const t = board[y][x];
        if (t) drawBlock(ctx, x * cell, y * cell, cell, t);
      }
    }

    // 消行閃光
    if (state === 'clearing' || (state === 'pause' && clearingRows.length)) {
      const p = Math.max(0, clearTimer / CLEAR_ANIM);
      for (const y of clearingRows) {
        ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.6 * p})`;
        const shrink = (1 - p) * w * 0.5;
        ctx.fillRect(shrink, y * cell, w - shrink * 2, cell);
      }
    }

    // 目前方塊與落點預覽
    if (cur && state !== 'over') {
      const gy = ghostY();
      for (let y = 0; y < cur.m.length; y++) {
        for (let x = 0; x < cur.m[y].length; x++) {
          if (!cur.m[y][x]) continue;
          if (gy !== cur.y && gy + y >= 0) drawGhost(ctx, (cur.x + x) * cell, (gy + y) * cell, cell, cur.type);
        }
      }
      // 觸地時方塊輕微閃爍提示即將鎖定
      const grounded = collides(cur.m, cur.x, cur.y + 1);
      const a = grounded ? 0.75 + 0.25 * Math.cos((lockTimer / LOCK_DELAY) * Math.PI * 4) : 1;
      for (let y = 0; y < cur.m.length; y++) {
        for (let x = 0; x < cur.m[y].length; x++) {
          if (!cur.m[y][x] || cur.y + y < 0) continue;
          drawBlock(ctx, (cur.x + x) * cell, (cur.y + y) * cell, cell, cur.type, a);
        }
      }
    }
  }

  function drawPreview(canvas, type, dim) {
    const c = canvas.getContext('2d');
    const cw = 64, ch = 44;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, cw, ch);
    if (!type) return;
    const m = SHAPES[type];
    // 計算方塊實際範圍以置中
    let minX = 9, maxX = -1, minY = 9, maxY = -1;
    m.forEach((row, y) => row.forEach((v, x) => {
      if (v) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    }));
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const size = Math.min(14, Math.floor(Math.min((cw - 6) / bw, (ch - 6) / bh)));
    const ox = (cw - bw * size) / 2;
    const oy = (ch - bh * size) / 2;
    m.forEach((row, y) => row.forEach((v, x) => {
      if (v) drawBlock(c, ox + (x - minX) * size, oy + (y - minY) * size, size, type, dim ? 0.35 : 1);
    }));
  }

  function drawPreviews() {
    drawPreview(nextCanvas, queue && queue[0]);
    drawPreview(holdCanvas, holdType, !canHold);
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    const rect = boardWrap.getBoundingClientRect();
    cell = Math.max(8, Math.floor(Math.min(rect.width / COLS, rect.height / ROWS)));
    const w = cell * COLS;
    const h = cell * ROWS;
    boardCanvas.style.width = w + 'px';
    boardCanvas.style.height = h + 'px';
    boardCanvas.width = Math.round(w * dpr);
    boardCanvas.height = Math.round(h * dpr);
    for (const cv of [holdCanvas, nextCanvas]) {
      cv.width = Math.round(64 * dpr);
      cv.height = Math.round(44 * dpr);
    }
    drawPreviews();
    draw();
  }

  // ---------- 按鈕控制 ----------
  const repeatTimers = new Map();

  function startRepeat(btn, fn) {
    fn();
    const t = { timeout: null, interval: null };
    t.timeout = setTimeout(() => {
      t.interval = setInterval(fn, ARR);
    }, DAS);
    repeatTimers.set(btn, t);
  }

  function stopRepeat(btn) {
    const t = repeatTimers.get(btn);
    if (t) {
      clearTimeout(t.timeout);
      clearInterval(t.interval);
      repeatTimers.delete(btn);
    }
  }

  function press(action, btn) {
    switch (action) {
      case 'left': startRepeat(btn, () => tryMove(-1, 0)); break;
      case 'right': startRepeat(btn, () => tryMove(1, 0)); break;
      case 'down': softDrop = true; break;
      case 'cw': tryRotate(1); break;
      case 'ccw': tryRotate(-1); break;
      case 'drop': hardDrop(); break;
      case 'hold': doHold(); break;
      case 'start':
        if (state === 'menu' || state === 'over') newGame();
        else togglePause();
        break;
    }
  }

  function release(action, btn) {
    stopRepeat(btn);
    if (action === 'down') softDrop = false;
    btn.classList.remove('pressed');
  }

  document.querySelectorAll('[data-action]').forEach((btn) => {
    const action = btn.dataset.action;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      btn.classList.add('pressed');
      press(action, btn);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) =>
      btn.addEventListener(ev, () => release(action, btn))
    );
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  ovBtn.addEventListener('click', () => {
    if (state === 'pause') resume();
    else newGame();
  });

  // ---------- 手勢控制（在遊戲區上滑動 / 點擊） ----------
  let gesture = null;

  boardWrap.addEventListener('pointerdown', (e) => {
    if (state !== 'play' && state !== 'clearing') return;
    if (e.target.closest('.overlay')) return;
    e.preventDefault();
    try { boardWrap.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    gesture = {
      id: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      lx: e.clientX,
      ly: e.clientY,
      t: performance.now(),
      moved: false,
      dropped: false,
      vy: 0,
      lt: performance.now(),
    };
  });

  boardWrap.addEventListener('pointermove', (e) => {
    if (!gesture || e.pointerId !== gesture.id || state !== 'play') return;
    const step = Math.max(cell * 0.9, 16);
    const now = performance.now();
    const dyInst = e.clientY - gesture.ly;
    const dtInst = Math.max(1, now - gesture.lt);
    gesture.vy = dyInst / dtInst;
    gesture.lt = now;

    // 水平移動：每滑過約一格移動一次
    let dx = e.clientX - gesture.lx;
    while (Math.abs(dx) >= step) {
      const dir = Math.sign(dx);
      tryMove(dir, 0);
      gesture.lx += dir * step;
      dx = e.clientX - gesture.lx;
      gesture.moved = true;
    }
    // 向下慢拖：逐格下移
    let dy = e.clientY - gesture.ly;
    while (dy >= step) {
      if (tryMove(0, 1)) score += 1;
      gesture.ly += step;
      dy = e.clientY - gesture.ly;
      gesture.moved = true;
      updateHud();
    }
    if (dy <= -step * 1.5) {
      gesture.ly = e.clientY;
      gesture.moved = true;
      gesture.up = true;
    }
  });

  function endGesture(e) {
    if (!gesture || e.pointerId !== gesture.id) return;
    const g = gesture;
    gesture = null;
    if (state !== 'play') return;
    const dt = performance.now() - g.t;
    const totalX = e.clientX - g.sx;
    const totalY = e.clientY - g.sy;
    const dist = Math.hypot(totalX, totalY);

    if (!g.moved && dist < 12 && dt < 300) {
      tryRotate(1); // 點擊旋轉
      return;
    }
    // 快速往下滑 → 直接落底
    if (totalY > 40 && g.vy > 0.6 && Math.abs(totalY) > Math.abs(totalX) * 1.2) {
      hardDrop();
      return;
    }
    // 往上滑 → 保留
    if (g.up && -totalY > Math.abs(totalX) * 1.2) {
      doHold();
    }
  }
  boardWrap.addEventListener('pointerup', endGesture);
  boardWrap.addEventListener('pointercancel', () => { gesture = null; });

  // ---------- 鍵盤控制（桌機） ----------
  const KEY_REPEAT = new Set(['ArrowLeft', 'ArrowRight']);
  document.addEventListener('keydown', (e) => {
    if (state === 'menu' || state === 'over') {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); newGame(); }
      return;
    }
    if (e.repeat && !KEY_REPEAT.has(e.key)) return;
    switch (e.key) {
      case 'ArrowLeft': tryMove(-1, 0); break;
      case 'ArrowRight': tryMove(1, 0); break;
      case 'ArrowDown': softDrop = true; break;
      case 'ArrowUp': case 'x': case 'X': tryRotate(1); break;
      case 'z': case 'Z': tryRotate(-1); break;
      case ' ': hardDrop(); break;
      case 'c': case 'C': case 'Shift': doHold(); break;
      case 'p': case 'P': case 'Escape': case 'Enter': togglePause(); break;
      default: return;
    }
    e.preventDefault();
  });
  document.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowDown') softDrop = false;
  });

  // ---------- 其他 ----------
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (state === 'play' || state === 'clearing')) togglePause();
  });
  window.addEventListener('blur', () => {
    if (state === 'play' || state === 'clearing') togglePause();
  });
  // 阻止 iOS 雙指縮放
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(boardWrap);

  resize();
  requestAnimationFrame(frame);
})();

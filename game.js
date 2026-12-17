/*
 * Lights Out game shell: UI, input, timers, sound, storage.
 * All puzzle/math/scoring logic lives in core.js (DOM-free).
 */
(function () {
  'use strict';

  var C = window.LightsOutCore;

  /* ------------------------------------------------------------------ *
   * DOM refs
   * ------------------------------------------------------------------ */

  function $(id) { return document.getElementById(id); }

  var dom = {
    screenHome: $('screen-home'),
    screenGame: $('screen-game'),
    modeGrid: $('mode-grid'),
    btnMuteHome: $('btn-mute-home'),
    muteDotHome: document.querySelector('#btn-mute-home .sound-dot'),
    muteTextHome: $('mute-text-home'),
    btnMuteGame: $('btn-mute-game'),
    muteDotGame: $('mute-dot-game'),
    btnBack: $('btn-back'),
    hudMode: $('hud-mode'),
    hudK1: $('hud-k1'), hudV1: $('hud-v1'),
    hudK2: $('hud-k2'), hudV2: $('hud-v2'),
    hudK3: $('hud-k3'), hudV3: $('hud-v3'),
    timerbar: $('timerbar'), timerfill: $('timerfill'),
    banner: $('banner'),
    boardFrame: $('board-frame'),
    colLabels: $('col-labels'), rowLabels: $('row-labels'),
    board: $('board'),
    toastLayer: $('toast-layer'),
    actions: $('actions'), btnUndo: $('btn-undo'), btnHint: $('btn-hint'),
    hintline: $('hud-note'),
    diffPanel: $('difficulty-panel'),
    diffBest: { easy: $('diff-best-easy'), normal: $('diff-best-normal'), hard: $('diff-best-hard') },
    btnDiffCancel: $('btn-diff-cancel'),
    overlay: $('overlay'),
    overBadge: $('over-badge'),
    overTitle: $('over-title'),
    overNum: $('over-main-num'),
    overUnit: $('over-main-unit'),
    overSub: $('over-sub'),
    overStats: $('over-stats'),
    btnAgain: $('btn-again'),
    btnHome: $('btn-home')
  };

  /* ------------------------------------------------------------------ *
   * Mode metadata
   * ------------------------------------------------------------------ */

  var MODE_ORDER = ['arcade', 'survival', 'pattern', 'classic', 'zen', 'daily', 'challenge'];

  var MODES = {
    arcade: {
      name: '街机 60 秒', tag: '无尽 · 计分', color: '#53e6ff',
      desc: '60 秒限时连解，每解一题 +4 秒；正好用最优步数解题可叠连击',
      mini: [1, 0, 1, 0, 1, 0, 1, 0, 1]
    },
    survival: {
      name: '生存模式', tag: '无尽 · 计分', color: '#ff8a5c',
      desc: '每题只有有限步数，用超即淘汰，看看能撑到第几关',
      mini: [1, 1, 0, 1, 0, 0, 0, 0, 1]
    },
    pattern: {
      name: '复刻模式', tag: '逐步进阶', color: '#b98bff',
      desc: '目标图案一直显示（金点）：从全灭点亮成它，第一关超简单，越往后越难',
      mini: [1, 0, 1, 0, 1, 0, 1, 1, 0]
    },
    classic: {
      name: '经典闯关', tag: '三档难度', color: '#ffcf5c',
      desc: '自选 3×3 / 4×4 / 5×5 逐关闯，和最优步数比一比',
      mini: [0, 1, 0, 1, 1, 1, 0, 1, 0]
    },
    zen: {
      name: '禅模式', tag: '休闲', color: '#7dffc4',
      desc: '不限时、无压力，可撤销可提示，无限题目慢慢想',
      mini: [1, 0, 0, 0, 1, 0, 0, 0, 1]
    },
    daily: {
      name: '每日挑战', tag: '每日一题', color: '#ff6b8e',
      desc: '每天固定一题，所有人题目相同，记录今日最少步数',
      mini: [1, 1, 0, 0, 1, 1, 1, 0, 1]
    },
    challenge: {
      name: '挑战模式', tag: '直接最难', color: '#ff4d5e',
      desc: '复刻玩法直接上最难的 5×5，没有提示、没有撤销，看看能连过几关',
      mini: [1, 0, 1, 1, 1, 0, 0, 1, 1]
    }
  };

  var DIFF_NAMES = { easy: '简单', normal: '普通', hard: '困难' };
  var DIFF_SIZE = { easy: '3×3', normal: '4×4', hard: '5×5' };

  /* ------------------------------------------------------------------ *
   * Storage (wrapped so a WeChat mini-game can swap it for wx.*StorageSync)
   * ------------------------------------------------------------------ */

  var STORE_KEY = 'lightsout.v1';

  function defaultData() {
    return {
      arcade: { best: 0 },
      survival: { best: 0 },
      pattern: { best: 0 },
      challenge: { best: 0 },
      classic: {
        easy: { best: 0 },
        normal: { best: 0 },
        hard: { best: 0 }
      },
      zen: { bestSolved: 0 },
      daily: {},
      settings: { muted: false }
    };
  }

  function loadData() {
    var base = defaultData();
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return base;
      var d = JSON.parse(raw);
      if (d && typeof d === 'object') {
        if (d.arcade && typeof d.arcade.best === 'number') base.arcade.best = d.arcade.best;
        if (d.survival && typeof d.survival.best === 'number') base.survival.best = d.survival.best;
        if (d.pattern && typeof d.pattern.best === 'number') base.pattern.best = d.pattern.best;
        if (d.challenge && typeof d.challenge.best === 'number') base.challenge.best = d.challenge.best;
        if (d.classic && typeof d.classic === 'object') {
          ['easy', 'normal', 'hard'].forEach(function (k) {
            if (d.classic[k] && typeof d.classic[k].best === 'number') base.classic[k].best = d.classic[k].best;
          });
        }
        if (d.zen && typeof d.zen.bestSolved === 'number') base.zen.bestSolved = d.zen.bestSolved;
        if (d.daily && typeof d.daily === 'object') base.daily = d.daily;
        if (d.settings && typeof d.settings.muted === 'boolean') base.settings.muted = d.settings.muted;
      }
      return base;
    } catch (e) {
      return base;
    }
  }

  function saveData() {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch (e) { /* storage unavailable: keep playing in memory */ }
  }

  var data = defaultData();

  /* ------------------------------------------------------------------ *
   * Sound (WebAudio, no asset files)
   * ------------------------------------------------------------------ */

  var Sound = {
    ctx: null,
    init: function () {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          try { this.ctx.resume(); } catch (e) { /* ignore */ }
        }
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch (e) { this.ctx = null; }
    },
    tone: function (freq, dur, type, vol, delay, slideTo) {
      if (!this.ctx || data.settings.muted) return;
      var ctx = this.ctx;
      var t0 = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.06, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.04);
    },
    click: function () { this.tone(520, 0.05, 'triangle', 0.035); },
    toggle: function (nowOn, cell) {
      var base = nowOn ? 392 : 294;
      this.tone(base * Math.pow(1.03, cell % 5), 0.07, 'triangle', 0.05);
    },
    win: function () {
      var self = this;
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        self.tone(f, 0.09, 'triangle', 0.055, i * 0.07);
      });
    },
    combo: function (n) {
      this.tone(660 * Math.pow(1.06, Math.min(n, 8)), 0.09, 'square', 0.026);
    },
    fail: function () {
      this.tone(300, 0.28, 'sawtooth', 0.04, 0, 90);
      this.tone(200, 0.42, 'sine', 0.05, 0.1, 60);
    }
  };

  /* ------------------------------------------------------------------ *
   * Game state
   * ------------------------------------------------------------------ */

  var state = {
    mode: null,
    difficulty: 'normal',
    running: false,
    n: 0,
    board: 0,
    target: 0,
    opt: 0,
    stage: 0,
    score: 0,
    combo: 0,
    bestCombo: 0,
    moves: 0,
    movesLeft: 0,
    timeLeft: 0,
    timeTotal: 1,
    locked: true,
    solved: 0,
    history: [],
    hint: -1,
    dailyKey: '',
    dailyNewBest: false,
    runId: 0,
    rng: Math.random
  };

  function resetState() {
    state.runId++;
    state.mode = null;
    state.difficulty = 'normal';
    state.running = false;
    state.n = 0;
    state.board = 0;
    state.target = 0;
    state.opt = 0;
    state.stage = 0;
    state.score = 0;
    state.combo = 0;
    state.bestCombo = 0;
    state.moves = 0;
    state.movesLeft = 0;
    state.timeLeft = 0;
    state.timeTotal = 1;
    state.locked = true;
    state.solved = 0;
    state.history = [];
    state.hint = -1;
    state.dailyKey = '';
    state.dailyNewBest = false;
    state.rng = Math.random;
  }

  /* ------------------------------------------------------------------ *
   * Helpers
   * ------------------------------------------------------------------ */

  function fmtNum(x) {
    return String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function todayKey() {
    return C.dateKey(new Date());
  }

  function comboMultText(combo, step, cap) {
    var mult = 1 + step * Math.min(combo, cap);
    return String(Math.round(mult * 100) / 100);
  }

  function cellName(n, i) {
    return (i % n + 1) + 'abcde'.charAt(Math.floor(i / n));
  }

  /* copy modes: pattern & challenge - target stays visible, player builds it from all-off */
  function isCopyMode() {
    return state.mode === 'pattern' || state.mode === 'challenge';
  }

  /* modes with undo / hint buttons */
  function canAssist() {
    return state.mode === 'zen' || state.mode === 'classic' || state.mode === 'pattern';
  }

  /* ------------------------------------------------------------------ *
   * Main loop (rAF drives both countdowns and the timer bar)
   * ------------------------------------------------------------------ */

  var rafId = 0;
  var lastT = 0;

  function loop(t) {
    rafId = 0;
    if (!state.running) return;
    var dt = Math.min(100, Math.max(0, t - lastT));
    lastT = t;
    tick(dt);
    if (state.running) {
      renderTimer();
      rafId = window.requestAnimationFrame(loop);
    }
  }

  function startLoop() {
    if (rafId) return;
    lastT = window.performance.now();
    rafId = window.requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function tick(dt) {
    if (state.mode === 'arcade') {
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        finishRun('时间到', 'fail');
      }
    }
  }

  /* only the 60s arcade mode has a countdown bar */
  function renderTimer() {
    var show = state.mode === 'arcade';
    var frac = show && state.timeTotal > 0 ? state.timeLeft / state.timeTotal : 0;
    dom.timerbar.classList.toggle('show', show);
    dom.timerbar.classList.toggle('low', show && frac < 0.25);
    dom.timerfill.style.transform = 'scaleX(' + Math.max(0, Math.min(1, frac)).toFixed(4) + ')';
  }

  /* ------------------------------------------------------------------ *
   * Board rendering
   * ------------------------------------------------------------------ */

  function buildBoardDom() {
    var n = state.n;
    if (dom.board.dataset.n === String(n)) return;

    dom.board.dataset.n = String(n);
    dom.board.style.setProperty('--n', n);
    dom.boardFrame.style.setProperty('--n', n);
    dom.board.innerHTML = '';
    dom.colLabels.innerHTML = '';
    dom.rowLabels.innerHTML = '';

    var i, b, sp;
    for (i = 0; i < n * n; i++) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'cell';
      b.dataset.i = String(i);
      b.style.setProperty('--i', String(i));
      b.setAttribute('aria-label', cellName(n, i));
      b.addEventListener('pointerdown', onCellPointerDown);
      dom.board.appendChild(b);
    }
    for (i = 0; i < n; i++) {
      sp = document.createElement('span');
      sp.textContent = String(i + 1);
      dom.colLabels.appendChild(sp);
    }
    for (i = 0; i < n; i++) {
      sp = document.createElement('span');
      sp.textContent = 'abcde'.charAt(i);
      dom.rowLabels.appendChild(sp);
    }

    var w = n === 3 ? 'min(68vw, 34dvh, 300px)'
          : n === 4 ? 'min(82vw, 43dvh, 390px)'
          : 'min(90vw, 52dvh, 470px)';
    dom.board.style.width = w;
  }

  function syncBoardDom() {
    var cells = dom.board.children;
    var copy = isCopyMode();
    var goal = state.target;
    for (var i = 0; i < cells.length; i++) {
      var on = ((state.board >> i) & 1) === 1;
      var wanted = copy && ((goal >> i) & 1) === 1;
      cells[i].classList.toggle('on', on);
      cells[i].classList.toggle('goal', copy && wanted && !on);   // target lit, player not yet
      cells[i].classList.toggle('extra', copy && !wanted && on);  // player lit, not in target
    }
  }

  function popCell(i) {
    var el = dom.board.children[i];
    if (!el) return;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  function clearHint() {
    if (state.hint >= 0) {
      var el = dom.board.children[state.hint];
      if (el) el.classList.remove('hint');
      state.hint = -1;
    }
  }

  /* ------------------------------------------------------------------ *
   * HUD
   * ------------------------------------------------------------------ */

  function setBox(idx, k, v, warn) {
    var kEl = dom['hudK' + idx];
    var vEl = dom['hudV' + idx];
    if (kEl.textContent !== k) kEl.textContent = k;
    if (vEl.textContent !== v) vEl.textContent = v;
    vEl.classList.toggle('warn', !!warn);
  }

  function updateHUD() {
    var m = state.mode;
    var k1 = '', v1 = '', k2 = '', v2 = '', k3 = '', v3 = '';
    var warn3 = false;

    if (m === 'arcade') {
      k1 = '分数'; v1 = fmtNum(state.score);
      k2 = '关卡'; v2 = String(state.stage + 1);
      k3 = '连击'; v3 = '×' + comboMultText(state.combo, C.RULES.arcade.comboStep, C.RULES.arcade.comboCap);
    } else if (m === 'survival') {
      k1 = '分数'; v1 = fmtNum(state.score);
      k2 = '关卡'; v2 = String(state.stage + 1);
      k3 = '剩余步数'; v3 = state.movesLeft + ' 步';
      warn3 = state.movesLeft <= 1;
    } else if (m === 'pattern' || m === 'challenge') {
      k1 = '分数'; v1 = fmtNum(state.score);
      k2 = '关卡'; v2 = String(state.stage + 1);
      k3 = '连击'; v3 = '×' + comboMultText(state.combo, C.RULES.pattern.comboStep, C.RULES.pattern.comboCap);
    } else if (m === 'classic') {
      k1 = '分数'; v1 = fmtNum(state.score);
      k2 = '关卡'; v2 = String(state.stage + 1);
      k3 = '步数'; v3 = String(state.moves);
    } else if (m === 'zen') {
      k1 = '已完成'; v1 = String(state.solved);
      k2 = '题号'; v2 = String(state.stage + 1);
      k3 = '步数'; v3 = String(state.moves);
    } else if (m === 'daily') {
      k1 = '步数'; v1 = String(state.moves);
      k2 = '最优'; v2 = state.opt + ' 步';
      k3 = '日期'; v3 = state.dailyKey.slice(5);
    }

    setBox(1, k1, v1, false);
    setBox(2, k2, v2, false);
    setBox(3, k3, v3, warn3);

    var note = '';
    if (m === 'classic' || m === 'zen') {
      note = '最优 <b>' + state.opt + '</b> 步 · 已用 <b>' + state.moves + '</b> 步';
    } else if (m === 'daily') {
      note = '今日一题 · 最优 <b>' + state.opt + '</b> 步';
    } else if (m === 'pattern') {
      note = '金点 = 待点亮 · 蓝 = 对了 · 红 = 多余 · 最优 <b>' + state.opt + '</b> 步';
    } else if (m === 'challenge') {
      note = '最难 5×5 · 无提示无撤销 · 最优 <b>' + state.opt + '</b> 步';
    } else if (m === 'survival') {
      note = '点一格：自己 + 上下左右一起翻转';
    }
    if (dom.hintline.dataset.html !== note) {
      dom.hintline.dataset.html = note;
      dom.hintline.innerHTML = note;
    }

    var assist = canAssist();
    dom.actions.classList.toggle('off', !assist);
    dom.btnUndo.disabled = !assist || state.history.length === 0 || state.locked;
    dom.btnHint.disabled = !assist || state.locked;
  }

  /* ------------------------------------------------------------------ *
   * Toast
   * ------------------------------------------------------------------ */

  function showToast(text, cls) {
    var el = document.createElement('div');
    el.className = 'toast' + (cls ? ' ' + cls : '');
    el.textContent = text;
    dom.toastLayer.appendChild(el);
    window.setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 920);
  }

  /* ------------------------------------------------------------------ *
   * Game flow
   * ------------------------------------------------------------------ */

  function showScreen(which) {
    dom.screenHome.classList.toggle('active', which === 'home');
    dom.screenGame.classList.toggle('active', which === 'game');
    document.body.classList.toggle('in-game', which === 'game');
    window.scrollTo(0, 0);
  }

  function startMode(mode, difficulty) {
    Sound.init();
    stopLoop();
    hideOverlay();
    hideDifficulty();
    resetState();

    state.mode = mode;
    state.difficulty = difficulty || 'normal';
    state.running = true;

    if (mode === 'daily') {
      var now = new Date();
      state.dailyKey = C.dateKey(now);
      state.rng = C.mulberry32(C.dateSeed(now));
    } else {
      state.rng = Math.random;
    }

    dom.hudMode.textContent = MODES[mode].name +
      (mode === 'classic' ? ' · ' + DIFF_NAMES[state.difficulty] : '');

    if (mode === 'arcade') {
      state.timeLeft = C.RULES.arcade.startMs;
      state.timeTotal = C.RULES.arcade.startMs;
    }

    showScreen('game');
    nextPuzzle();
    renderTimer();
    startLoop();
  }

  function nextPuzzle() {
    var mode = state.mode;
    var spec = C.specFor(mode, state.stage, state.difficulty);
    var pz = C.generatePuzzle(spec.n, spec.lo, spec.hi, state.rng);

    clearHint();
    state.n = pz.n;
    state.opt = pz.optimal;
    state.moves = 0;
    state.history = [];
    state.board = 0;
    state.target = 0;

    if (isCopyMode()) {
      // target stays visible (gold marks); player starts from the all-off board
      state.target = pz.board;
    } else {
      state.board = pz.board;
      if (mode === 'survival') {
        state.movesLeft = pz.optimal + C.survivalSlack(state.stage);
      }
    }
    state.locked = false;

    dom.board.classList.remove('win');
    buildBoardDom();
    syncBoardDom();
    updateHUD();
    renderTimer();
  }

  function onCellPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    var i = parseInt(e.currentTarget.dataset.i, 10);
    handleCell(i);
  }

  function handleCell(i) {
    if (!state.running || state.locked) return;

    var solver = C.getSolver(state.n);
    var prev = state.board;
    state.board ^= solver.toggle[i];
    state.moves++;
    if (canAssist()) state.history.push(prev);

    var nowOn = ((state.board >> i) & 1) === 1;
    Sound.toggle(nowOn, i);
    popCell(i);
    clearHint();
    syncBoardDom();

    var goal = isCopyMode() ? state.target : 0;
    if (state.board === goal) {
      winPuzzle();
      return;
    }

    if (state.mode === 'survival') {
      state.movesLeft--;
      if (state.movesLeft <= 0) {
        updateHUD();
        finishRun('步数用尽', 'fail');
        return;
      }
    }

    updateHUD();
  }

  function winPuzzle() {
    state.locked = true;
    state.solved++;

    var mode = state.mode;
    var perfect = state.moves === state.opt;
    var pts = 0;
    var res;

    if (mode === 'arcade') {
      res = C.arcadeSolve(state.n, state.opt, state.moves, state.combo);
      state.combo = res.combo;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.score += res.points;
      pts = res.points;
      state.timeLeft = Math.min(C.RULES.arcade.maxMs, state.timeLeft + C.RULES.arcade.bonusMs);
      showToast('+' + pts + '分  +' + (C.RULES.arcade.bonusMs / 1000) + 's', res.perfect ? 'perfect' : '');
    } else if (mode === 'survival') {
      res = C.survivalSolve(state.n, state.opt, state.moves, state.combo);
      state.combo = res.combo;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.score += res.points;
      pts = res.points;
      showToast('+' + pts + '分', res.perfect ? 'perfect' : '');
    } else if (isCopyMode()) {
      res = C.patternSolve(state.n, state.opt, state.moves, state.combo);
      state.combo = res.combo;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.score += res.points;
      pts = res.points;
      showToast('+' + pts + '分', res.perfect ? 'perfect' : '');
    } else if (mode === 'classic') {
      pts = C.classicSolve(state.opt, state.moves);
      state.score += pts;
      showToast('+' + pts + '分', perfect ? 'perfect' : '');
    } else if (mode === 'daily') {
      pts = C.dailySolve(state.opt, state.moves);
      state.score = pts;
      showToast(perfect ? '完美！' : '完成', perfect ? 'perfect' : '');
    } else if (mode === 'zen') {
      showToast('完成', 'perfect');
    }

    dom.board.classList.remove('win');
    void dom.board.offsetWidth;
    dom.board.classList.add('win');
    Sound.win();
    if ((mode === 'arcade' || mode === 'survival' || isCopyMode()) && state.combo >= 2) {
      Sound.combo(state.combo);
    }

    updateHUD();

    var myRun = state.runId;

    if (mode === 'daily') {
      recordDaily(pts, perfect);
      window.setTimeout(function () {
        if (state.runId === myRun && state.mode === 'daily' && state.running) {
          finishRun('挑战完成', 'quiet');
        }
      }, 700);
      return;
    }

    state.stage++;
    var delay = (mode === 'zen' || mode === 'classic') ? 520 : 430;
    window.setTimeout(function () {
      if (state.runId !== myRun || !state.running) return;
      if (state.mode !== mode) return;
      nextPuzzle();
    }, delay);
  }

  function recordDaily(points, perfect) {
    var key = state.dailyKey;
    var rec = data.daily[key];
    var cur = { moves: state.moves, points: points, optimal: state.opt, perfect: perfect };
    var isNew = !rec || cur.moves < rec.moves ||
      (cur.moves === rec.moves && cur.points > rec.points);
    if (isNew) {
      data.daily[key] = cur;
      saveData();
    }
    state.dailyNewBest = isNew;
  }

  function finishRun(title, kind) {
    if (!state.running) return;
    state.running = false;
    state.locked = true;
    stopLoop();
    clearHint();
    dom.board.classList.remove('win');
    dom.timerbar.classList.remove('show');
    dom.banner.textContent = '';

    var m = state.mode;
    var d = data;
    var num = 0, unit = '分', sub = '', badge = false;
    var stats = [];

    if (m === 'arcade') {
      badge = state.score > d.arcade.best;
      if (badge) d.arcade.best = state.score;
      num = state.score;
      sub = '解出 ' + state.solved + ' 题';
      stats.push(['解出题数', state.solved + ' 题']);
      stats.push(['最高连击倍率', '×' + comboMultText(state.bestCombo, C.RULES.arcade.comboStep, C.RULES.arcade.comboCap)]);
      stats.push(['历史最高', fmtNum(d.arcade.best) + ' 分', 'gold']);
    } else if (m === 'survival') {
      badge = state.score > d.survival.best;
      if (badge) d.survival.best = state.score;
      num = state.score;
      sub = '通过 ' + state.solved + ' 关';
      stats.push(['通过关卡', state.solved + ' 关']);
      stats.push(['最高连击', state.bestCombo + ' 连']);
      stats.push(['历史最高', fmtNum(d.survival.best) + ' 分', 'gold']);
    } else if (m === 'pattern') {
      badge = state.score > d.pattern.best;
      if (badge) d.pattern.best = state.score;
      num = state.score;
      sub = '成功复刻 ' + state.solved + ' 题';
      stats.push(['复刻成功', state.solved + ' 题']);
      stats.push(['最高连击', state.bestCombo + ' 连']);
      stats.push(['历史最高', fmtNum(d.pattern.best) + ' 分', 'gold']);
    } else if (m === 'challenge') {
      badge = state.score > d.challenge.best;
      if (badge) d.challenge.best = state.score;
      num = state.score;
      sub = '最难 5×5 · 通过 ' + state.solved + ' 关';
      stats.push(['通过关卡', state.solved + ' 关']);
      stats.push(['最高连击', state.bestCombo + ' 连']);
      stats.push(['历史最高', fmtNum(d.challenge.best) + ' 分', 'gold']);
    } else if (m === 'classic') {
      var bk = d.classic[state.difficulty];
      badge = state.score > bk.best;
      if (badge) bk.best = state.score;
      num = state.score;
      sub = '难度：' + DIFF_NAMES[state.difficulty] + ' · 通过 ' + state.solved + ' 关';
      stats.push(['通过关卡', state.solved + ' 关']);
      stats.push(['难度', DIFF_NAMES[state.difficulty] + ' ' + DIFF_SIZE[state.difficulty]]);
      stats.push(['该难度最高', fmtNum(bk.best) + ' 分', 'gold']);
    } else if (m === 'zen') {
      badge = state.solved > d.zen.bestSolved;
      if (badge) d.zen.bestSolved = state.solved;
      num = state.solved;
      unit = '题';
      sub = '本轮完成 ' + state.solved + ' 题';
      stats.push(['本轮完成', state.solved + ' 题']);
      stats.push(['最多完成', d.zen.bestSolved + ' 题', 'gold']);
    } else if (m === 'daily') {
      var rec = d.daily[state.dailyKey];
      num = state.moves;
      unit = '步';
      sub = state.moves === state.opt
        ? '完美！正好是最优步数'
        : '比最优步数多 ' + (state.moves - state.opt) + ' 步';
      stats.push(['得分', fmtNum(state.score) + ' 分', 'cy']);
      stats.push(['最优步数', state.opt + ' 步']);
      stats.push(['今日最佳', rec ? rec.moves + ' 步' : '—', 'gold']);
      badge = !!state.dailyNewBest;
    }

    dom.overBadge.classList.toggle('hidden', !badge);
    dom.overTitle.textContent = title;
    dom.overNum.textContent = fmtNum(num);
    dom.overUnit.textContent = unit;
    dom.overSub.textContent = sub;

    var html = '';
    for (var i = 0; i < stats.length; i++) {
      var row = stats[i];
      html += '<div class="stat-row"><span>' + row[0] + '</span><b' +
        (row[2] ? ' class="' + row[2] + '"' : '') + '>' + row[1] + '</b></div>';
    }
    dom.overStats.innerHTML = html;
    dom.overlay.classList.remove('hidden');

    saveData();
    if (kind === 'fail') Sound.fail();
    else if (kind === 'done') Sound.click();
  }

  /* ------------------------------------------------------------------ *
   * Assist buttons (zen / classic / pattern)
   * ------------------------------------------------------------------ */

  function doHint() {
    if (!state.running || state.locked) return;
    if (!canAssist()) return;
    var solver = C.getSolver(state.n);
    // copy modes: the mask needed to go from the current board to the target
    var diff = isCopyMode() ? (state.board ^ state.target) : state.board;
    var sol = solver.optimalPress(diff);
    if (sol < 0) return;
    var bit = C.lowestBit(sol);
    var i = 31 - Math.clz32(bit);
    clearHint();
    state.hint = i;
    var el = dom.board.children[i];
    if (el) el.classList.add('hint');
    Sound.click();
  }

  function doUndo() {
    if (!state.running || state.locked) return;
    if (!canAssist()) return;
    if (!state.history.length) return;
    state.board = state.history.pop();
    state.moves = Math.max(0, state.moves - 1);
    clearHint();
    syncBoardDom();
    Sound.click();
    updateHUD();
  }

  /* ------------------------------------------------------------------ *
   * Home screen
   * ------------------------------------------------------------------ */

  function buildHome() {
    var grid = dom.modeGrid;
    grid.innerHTML = '';

    MODE_ORDER.forEach(function (id) {
      var m = MODES[id];

      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'mode-card' + (id === 'challenge' ? ' wide' : '');
      card.dataset.mode = id;
      card.style.setProperty('--mc', m.color);

      var top = document.createElement('div');
      top.className = 'card-top';

      var mini = document.createElement('div');
      mini.className = 'mini-board';
      m.mini.forEach(function (on) {
        var c = document.createElement('i');
        if (on) c.className = 'on';
        mini.appendChild(c);
      });

      var tag = document.createElement('span');
      tag.className = 'card-tag';
      tag.textContent = m.tag;

      top.appendChild(mini);
      top.appendChild(tag);

      var name = document.createElement('div');
      name.className = 'card-name';
      name.textContent = m.name;

      var desc = document.createElement('div');
      desc.className = 'card-desc';
      desc.textContent = m.desc;

      var best = document.createElement('div');
      best.className = 'card-best';
      best.id = 'best-' + id;

      var main = document.createElement('div');
      main.className = 'card-main';
      main.appendChild(name);
      main.appendChild(desc);
      main.appendChild(best);

      card.appendChild(top);
      card.appendChild(main);

      card.addEventListener('click', function () {
        Sound.init();
        Sound.click();
        if (id === 'classic') showDifficulty();
        else startMode(id);
      });

      grid.appendChild(card);
    });
  }

  function setBest(id, text) {
    var el = document.getElementById('best-' + id);
    if (el) el.textContent = text;
  }

  function renderHome() {
    var d = data;
    setBest('arcade', d.arcade.best > 0 ? '最高分 ' + fmtNum(d.arcade.best) : '尚未挑战');
    setBest('survival', d.survival.best > 0 ? '最高分 ' + fmtNum(d.survival.best) : '尚未挑战');
    setBest('pattern', d.pattern.best > 0 ? '最高分 ' + fmtNum(d.pattern.best) : '尚未挑战');
    setBest('challenge', d.challenge.best > 0 ? '最高分 ' + fmtNum(d.challenge.best) : '尚未挑战');
    var cb = Math.max(d.classic.easy.best, d.classic.normal.best, d.classic.hard.best);
    setBest('classic', cb > 0 ? '最高分 ' + fmtNum(cb) : '尚未挑战');
    setBest('zen', d.zen.bestSolved > 0 ? '最多完成 ' + d.zen.bestSolved + ' 题' : '尚未挑战');
    var today = d.daily[todayKey()];
    setBest('daily', today ? '今日最佳 ' + today.moves + ' 步' : '今日未挑战');
  }

  function showDifficulty() {
    dom.diffBest.easy.textContent = data.classic.easy.best > 0 ? '最高 ' + fmtNum(data.classic.easy.best) : '尚无记录';
    dom.diffBest.normal.textContent = data.classic.normal.best > 0 ? '最高 ' + fmtNum(data.classic.normal.best) : '尚无记录';
    dom.diffBest.hard.textContent = data.classic.hard.best > 0 ? '最高 ' + fmtNum(data.classic.hard.best) : '尚无记录';
    dom.diffPanel.classList.remove('hidden');
  }

  function hideDifficulty() {
    dom.diffPanel.classList.add('hidden');
  }

  function hideOverlay() {
    dom.overlay.classList.add('hidden');
  }

  function goHome() {
    stopLoop();
    hideOverlay();
    state.running = false;
    state.locked = true;
    showScreen('home');
    renderHome();
    renderMute();
  }

  /* ------------------------------------------------------------------ *
   * Mute
   * ------------------------------------------------------------------ */

  function renderMute() {
    var off = !!data.settings.muted;
    dom.muteTextHome.textContent = off ? '音效 关' : '音效 开';
    dom.muteDotHome.classList.toggle('off', off);
    dom.muteDotGame.classList.toggle('off', off);
  }

  function toggleMute() {
    Sound.init();
    data.settings.muted = !data.settings.muted;
    saveData();
    renderMute();
    if (!data.settings.muted) Sound.click();
  }

  /* ------------------------------------------------------------------ *
   * Events
   * ------------------------------------------------------------------ */

  function bindEvents() {
    dom.btnUndo.addEventListener('click', doUndo);
    dom.btnHint.addEventListener('click', doHint);

    dom.btnMuteHome.addEventListener('click', toggleMute);
    dom.btnMuteGame.addEventListener('click', toggleMute);

    dom.btnBack.addEventListener('click', function () {
      if (!state.running) { goHome(); return; }
      finishRun('已结束', 'done');
    });

    dom.btnAgain.addEventListener('click', function () {
      Sound.init();
      Sound.click();
      startMode(state.mode, state.difficulty);
    });

    dom.btnHome.addEventListener('click', function () {
      Sound.init();
      Sound.click();
      goHome();
    });

    dom.btnDiffCancel.addEventListener('click', function () {
      Sound.click();
      hideDifficulty();
    });

    var diffBtns = document.querySelectorAll('.diff-btn');
    for (var i = 0; i < diffBtns.length; i++) {
      diffBtns[i].addEventListener('click', function (e) {
        var diff = e.currentTarget.dataset.diff;
        Sound.init();
        Sound.click();
        startMode('classic', diff);
      });
    }
  }

  /* ------------------------------------------------------------------ *
   * Init
   * ------------------------------------------------------------------ */

  function init() {
    data = loadData();
    buildHome();
    renderHome();
    renderMute();
    bindEvents();
  }

  init();

  /* Small read-only hook for debugging / automated tests */
  window.LightsOutGame = {
    state: state,
    startMode: startMode,
    finishRun: finishRun
  };
})();

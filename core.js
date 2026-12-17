/*
 * Lights Out core - pure logic, no DOM / no browser API.
 * Works as a plain <script> (window.LightsOutCore) and as a CommonJS module
 * (module.exports), so it can be reused later inside a WeChat mini-game.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LightsOutCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Bit helpers. n x n boards have at most 25 cells -> 32-bit ints fit.
   * cell index = row * n + col (row 0 = a, col 0 = 1)
   * ------------------------------------------------------------------ */

  function popcount(x) {
    var c = 0;
    while (x) { x &= x - 1; c++; }
    return c;
  }

  function lowestBit(x) {
    return x ? (x & -x) : 0;
  }

  /* Toggle mask for every cell: pressing cell i flips itself + 4 neighbours. */
  function buildToggle(n) {
    var t = [];
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var m = 1 << (r * n + c);
        if (r > 0) m |= 1 << ((r - 1) * n + c);
        if (r < n - 1) m |= 1 << ((r + 1) * n + c);
        if (c > 0) m |= 1 << (r * n + c - 1);
        if (c < n - 1) m |= 1 << (r * n + c + 1);
        t.push(m);
      }
    }
    return t;
  }

  /* ------------------------------------------------------------------ *
   * GF(2) solver, cached per board size.
   * Verified facts: 3x3 rank 9 nullity 0 | 4x4 rank 12 nullity 4 | 5x5 rank 23 nullity 2
   * ------------------------------------------------------------------ */

  var solverCache = {};

  function getSolver(n) {
    if (solverCache[n]) return solverCache[n];

    var cells = n * n;
    var toggle = buildToggle(n);
    var echelon = [];   // { lead, vec, press }
    var nulls = [];
    var i, k;

    for (i = 0; i < cells; i++) {
      var v = toggle[i];
      var press = 1 << i;
      for (k = 0; k < echelon.length; k++) {
        var e = echelon[k];
        if ((v >> e.lead) & 1) { v ^= e.vec; press ^= e.press; }
      }
      if (v === 0) {
        nulls.push(press);
      } else {
        echelon.push({ lead: 31 - Math.clz32(v), vec: v, press: press });
        echelon.sort(function (a, b) { return b.lead - a.lead; });
      }
    }

    // all vectors of the null space: press patterns that change nothing
    var cosets = [0];
    for (i = 0; i < nulls.length; i++) {
      var len = cosets.length;
      for (k = 0; k < len; k++) cosets.push(cosets[k] ^ nulls[i]);
    }

    var solver = {
      n: n,
      cells: cells,
      toggle: toggle,
      rank: echelon.length,
      nullity: nulls.length,

      /* one press pattern that clears `mask`, or -1 when impossible */
      solve: function (mask) {
        var v = mask, press = 0;
        for (var j = 0; j < echelon.length; j++) {
          var e = echelon[j];
          if ((v >> e.lead) & 1) { v ^= e.vec; press ^= e.press; }
        }
        return v === 0 ? press : -1;
      },

      /* minimum number of presses needed to clear `mask`, -1 if impossible */
      minMoves: function (mask) {
        var p = this.solve(mask);
        if (p < 0) return -1;
        var best = popcount(p);
        for (var j = 1; j < cosets.length; j++) {
          var w = popcount(p ^ cosets[j]);
          if (w < best) best = w;
        }
        return best;
      },

      /* shortest press pattern (bitmask) that clears `mask`, -1 if impossible */
      optimalPress: function (mask) {
        var p = this.solve(mask);
        if (p < 0) return -1;
        var best = p, bw = popcount(p);
        for (var j = 1; j < cosets.length; j++) {
          var q = p ^ cosets[j], w = popcount(q);
          if (w < bw) { best = q; bw = w; }
        }
        return best;
      }
    };

    solverCache[n] = solver;
    return solver;
  }

  /* ------------------------------------------------------------------ *
   * Deterministic RNG (mulberry32) - used by daily challenge & tests.
   * ------------------------------------------------------------------ */

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* YYYYMMDD integer of a local date */
  function dateSeed(date) {
    return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  }

  /* 'YYYY-MM-DD' key of a local date */
  function dateKey(date) {
    var m = date.getMonth() + 1, d = date.getDate();
    return date.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (d < 10 ? '0' + d : d);
  }

  /* ------------------------------------------------------------------ *
   * Puzzle generation: always start from the all-off board and press a
   * random pattern -> every generated puzzle is guaranteed solvable.
   * ------------------------------------------------------------------ */

  function generatePuzzle(n, lo, hi, rng) {
    var s = getSolver(n);
    var cells = s.cells;
    var fallback = null;
    var fallbackDist = Infinity;
    var attempt, i;

    for (attempt = 0; attempt < 400; attempt++) {
      var press = 0;
      for (i = 0; i < cells; i++) if (rng() < 0.5) press |= 1 << i;
      var board = 0;
      for (i = 0; i < cells; i++) if ((press >> i) & 1) board ^= s.toggle[i];
      if (board === 0) continue;
      var opt = s.minMoves(board);
      if (opt >= lo && opt <= hi) return { n: n, board: board, optimal: opt };
      var dist = opt < lo ? lo - opt : opt - hi;
      if (dist < fallbackDist) {
        fallbackDist = dist;
        fallback = { n: n, board: board, optimal: opt };
      }
    }
    return fallback;
  }

  /* ------------------------------------------------------------------ *
   * Difficulty curves. `stage` is the 0-based puzzle index of the run.
   * { n: board size, lo..hi: optimal-move range }
   * ------------------------------------------------------------------ */

  var CURVES = {
    arcade: [
      { until: 2,     n: 3, lo: 2, hi: 3 },
      { until: 4,     n: 3, lo: 4, hi: 5 },
      { until: 7,     n: 4, lo: 3, hi: 5 },
      { until: 10,    n: 4, lo: 5, hi: 7 },
      { until: 15,    n: 5, lo: 5, hi: 7 },
      { until: 20,    n: 5, lo: 7, hi: 9 },
      { until: 1e9,   n: 5, lo: 9, hi: 12 }
    ],
    survival: [
      { until: 2,     n: 3, lo: 2, hi: 4 },
      { until: 4,     n: 4, lo: 3, hi: 5 },
      { until: 7,     n: 4, lo: 4, hi: 6 },
      { until: 10,    n: 5, lo: 4, hi: 6 },
      { until: 13,    n: 5, lo: 5, hi: 7 },
      { until: 16,    n: 5, lo: 6, hi: 8 },
      { until: 1e9,   n: 5, lo: 8, hi: 11 }
    ],
    pattern: [
      { until: 1,     n: 3, lo: 1, hi: 2 },   // stage 0: 1~2 moves, very easy
      { until: 2,     n: 3, lo: 2, hi: 3 },
      { until: 3,     n: 3, lo: 3, hi: 4 },
      { until: 4,     n: 3, lo: 4, hi: 5 },
      { until: 5,     n: 4, lo: 2, hi: 3 },
      { until: 6,     n: 4, lo: 3, hi: 4 },
      { until: 7,     n: 4, lo: 4, hi: 5 },
      { until: 8,     n: 4, lo: 5, hi: 6 },
      { until: 9,     n: 4, lo: 6, hi: 7 },
      { until: 10,    n: 5, lo: 5, hi: 7 },
      { until: 11,    n: 5, lo: 6, hi: 8 },
      { until: 12,    n: 5, lo: 7, hi: 9 },
      { until: 13,    n: 5, lo: 8, hi: 10 },
      { until: 1e9,   n: 5, lo: 9, hi: 12 }
    ],
    challenge: [
      { until: 1e9,   n: 5, lo: 9, hi: 12 }   // always the hardest 5x5 tier
    ],
    classic: {
      easy: [   // 3x3
        { until: 3,   n: 3, lo: 2, hi: 3 },
        { until: 6,   n: 3, lo: 3, hi: 4 },
        { until: 10,  n: 3, lo: 4, hi: 5 },
        { until: 1e9, n: 3, lo: 5, hi: 7 }
      ],
      normal: [ // 4x4
        { until: 3,   n: 4, lo: 3, hi: 4 },
        { until: 6,   n: 4, lo: 4, hi: 5 },
        { until: 10,  n: 4, lo: 5, hi: 6 },
        { until: 1e9, n: 4, lo: 6, hi: 7 }
      ],
      hard: [   // 5x5
        { until: 3,   n: 5, lo: 4, hi: 6 },
        { until: 6,   n: 5, lo: 6, hi: 8 },
        { until: 10,  n: 5, lo: 8, hi: 10 },
        { until: 1e9, n: 5, lo: 10, hi: 12 }
      ]
    }
  };

  /* zen cycles 3x3 -> 4x4 -> 5x5 forever */
  var ZEN_CYCLE = [
    { n: 3, lo: 2, hi: 4 },
    { n: 4, lo: 3, hi: 5 },
    { n: 5, lo: 5, hi: 8 }
  ];

  var DAILY_SPEC = { n: 5, lo: 6, hi: 10 };

  function pickStage(table, stage) {
    for (var i = 0; i < table.length; i++) {
      if (stage < table[i].until) return table[i];
    }
    return table[table.length - 1];
  }

  function specFor(mode, stage, difficulty) {
    if (mode === 'zen') return ZEN_CYCLE[stage % ZEN_CYCLE.length];
    if (mode === 'daily') return DAILY_SPEC;
    if (mode === 'classic') return pickStage(CURVES.classic[difficulty || 'normal'], stage);
    return pickStage(CURVES[mode], stage);
  }

  /* ------------------------------------------------------------------ *
   * Rules & scoring (all pure, unit-testable).
   * ------------------------------------------------------------------ */

  var RULES = {
    arcade:   { startMs: 60000, maxMs: 60000, bonusMs: 4000, comboStep: 0.25, comboCap: 12 },
    survival: { slackEarly: 3, slackMid: 2, slackLate: 1 },
    pattern:  { comboStep: 0.2, comboCap: 10 },
    classic:  { pointsMin: 50, pointsBase: 100, perOpt: 40, perExtraMove: 20 },
    daily:    { pointsMin: 100, pointsBase: 500, perExtraMove: 30 }
  };

  /* survival: allowed extra moves above the optimal count */
  function survivalSlack(stage) {
    if (stage < 2) return RULES.survival.slackEarly;
    if (stage < 5) return RULES.survival.slackMid;
    return RULES.survival.slackLate;
  }

  function arcadeBase(n, optimal) {
    return 40 + 15 * optimal + 20 * (n - 3) * (n - 3);
  }

  /* arcade: solving a puzzle. perfect = used exactly the optimal moves */
  function arcadeSolve(n, optimal, moves, comboBefore) {
    var perfect = moves === optimal;
    var combo = perfect ? comboBefore + 1 : 0;
    var mult = 1 + RULES.arcade.comboStep * Math.min(combo, RULES.arcade.comboCap);
    var points = Math.round(arcadeBase(n, optimal) * mult);
    return { perfect: perfect, combo: combo, points: points };
  }

  function survivalSolve(n, optimal, moves, comboBefore) {
    var perfect = moves === optimal;
    var combo = perfect ? comboBefore + 1 : 0;
    var base = 50 + 20 * optimal + 15 * n;
    var mult = 1 + 0.1 * Math.min(combo, 10);
    return { perfect: perfect, combo: combo, points: Math.round(base * mult) };
  }

  /* pattern / challenge: copy the always-visible target. perfect = used the optimal move count */
  function patternSolve(n, optimal, moves, comboBefore) {
    var perfect = moves === optimal;
    var combo = perfect ? comboBefore + 1 : 0;
    var base = 80 + 30 * optimal + 20 * (n - 3);
    var mult = 1 + RULES.pattern.comboStep * Math.min(combo, RULES.pattern.comboCap);
    return { perfect: perfect, combo: combo, points: Math.round(base * mult) };
  }

  function classicSolve(optimal, moves) {
    var extra = Math.max(0, moves - optimal);
    return Math.max(RULES.classic.pointsMin,
      RULES.classic.pointsBase + RULES.classic.perOpt * optimal - RULES.classic.perExtraMove * extra);
  }

  function dailySolve(optimal, moves) {
    var extra = Math.max(0, moves - optimal);
    return Math.max(RULES.daily.pointsMin,
      RULES.daily.pointsBase - RULES.daily.perExtraMove * extra);
  }

  /* daily puzzle is deterministic for a given date */
  function dailyPuzzle(date) {
    var rng = mulberry32(dateSeed(date));
    return generatePuzzle(DAILY_SPEC.n, DAILY_SPEC.lo, DAILY_SPEC.hi, rng);
  }

  return {
    popcount: popcount,
    lowestBit: lowestBit,
    buildToggle: buildToggle,
    getSolver: getSolver,
    mulberry32: mulberry32,
    dateSeed: dateSeed,
    dateKey: dateKey,
    generatePuzzle: generatePuzzle,
    specFor: specFor,
    RULES: RULES,
    ZEN_CYCLE: ZEN_CYCLE,
    DAILY_SPEC: DAILY_SPEC,
    survivalSlack: survivalSlack,
    arcadeBase: arcadeBase,
    arcadeSolve: arcadeSolve,
    survivalSolve: survivalSolve,
    patternSolve: patternSolve,
    classicSolve: classicSolve,
    dailySolve: dailySolve,
    dailyPuzzle: dailyPuzzle
  };
});

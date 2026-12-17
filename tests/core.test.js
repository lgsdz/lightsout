/*
 * Node test for LightsOutCore (no DOM needed).
 * Run:  node tests/core.test.js
 */
'use strict';

var path = require('path');
var C = require(path.join(__dirname, '..', 'core.js'));

var passed = 0;
var failed = 0;

function ok(cond, msg) {
  if (cond) { passed++; }
  else { failed++; console.error('  FAIL: ' + msg); }
}

function eq(a, b, msg) {
  ok(a === b, msg + ' (got ' + a + ', expected ' + b + ')');
}

function section(name) { console.log('\n== ' + name); }

/* RNG helper for deterministic tests */
function seeded(seed) { return C.mulberry32(seed >>> 0); }

/* apply a press bitmask to a board */
function applyPress(n, board, press) {
  var t = C.buildToggle(n);
  for (var i = 0; i < n * n; i++) {
    if ((press >> i) & 1) board ^= t[i];
  }
  return board;
}

/* ------------------------------------------------------------------ */
section('toggle masks');

[3, 4, 5].forEach(function (n) {
  var t = C.buildToggle(n);
  eq(t.length, n * n, 'toggle count n=' + n);

  // corner a1 (index 0): self + right + down
  eq(t[0], (1 << 0) | (1 << 1) | (1 << n), 'corner mask n=' + n);

  // center cell of odd boards has 5 bits
  if (n % 2 === 1) {
    var c = (n * n - 1) / 2;
    eq(C.popcount(t[c]), 5, 'center toggles 5 cells n=' + n);
  }

  // degree distribution: corners 3, edges 4, interior 5
  var expect = {};
  for (var r = 0; r < n; r++) {
    for (var col = 0; col < n; col++) {
      var d = 1;
      if (r > 0) d++;
      if (r < n - 1) d++;
      if (col > 0) d++;
      if (col < n - 1) d++;
      var should = 1 << (r * n + col);
      if (r > 0) should |= 1 << ((r - 1) * n + col);
      if (r < n - 1) should |= 1 << ((r + 1) * n + col);
      if (col > 0) should |= 1 << (r * n + col - 1);
      if (col < n - 1) should |= 1 << (r * n + col + 1);
      eq(t[r * n + col], should, 'mask exact n=' + n + ' cell=' + r + ',' + col);
      eq(C.popcount(t[r * n + col]), d, 'degree n=' + n + ' cell=' + r + ',' + col);
    }
  }
});

/* pressing the same cell twice cancels */
[3, 4, 5].forEach(function (n) {
  var t = C.buildToggle(n);
  var b = 0;
  var i = 2;
  b ^= t[i]; b ^= t[i];
  eq(b, 0, 'double press cancels n=' + n);
});

/* ------------------------------------------------------------------ */
section('solver facts (rank / nullity verified by python too)');

eq(C.getSolver(3).rank, 9, '3x3 rank');
eq(C.getSolver(3).nullity, 0, '3x3 nullity');
eq(C.getSolver(4).rank, 12, '4x4 rank');
eq(C.getSolver(4).nullity, 4, '4x4 nullity');
eq(C.getSolver(5).rank, 23, '5x5 rank');
eq(C.getSolver(5).nullity, 2, '5x5 nullity');

[3, 4, 5].forEach(function (n) {
  var s = C.getSolver(n);
  var rng = seeded(12345 + n);
  var cells = n * n;
  var i, k;

  // reachable boards (built from random presses) must be solvable
  for (i = 0; i < 300; i++) {
    var press = 0;
    for (k = 0; k < cells; k++) if (rng() < 0.5) press |= 1 << k;
    var board = applyPress(n, 0, press);

    var sol = s.solve(board);
    ok(sol >= 0, 'reachable board solvable n=' + n);
    eq(applyPress(n, board, sol), 0, 'solve() actually clears board n=' + n);

    var mm = s.minMoves(board);
    ok(mm >= 0 && mm <= C.popcount(sol), 'minMoves <= solution weight n=' + n);

    var op = s.optimalPress(board);
    eq(C.popcount(op), mm, 'optimalPress weight == minMoves n=' + n);
    eq(applyPress(n, board, op), 0, 'optimalPress clears board n=' + n);

    // brute-force check on 3x3: minMoves really is the minimum
    if (n === 3) {
      var best = Infinity;
      for (var m = 0; m < 512; m++) {
        if (C.popcount(m) < best && applyPress(n, board, m) === 0) best = C.popcount(m);
      }
      eq(mm, best, '3x3 minMoves matches brute force');
    }
  }

  // unsolvable boards: 3x3 -> none exist; 4x4 -> 15/16; 5x5 -> 3/4
  var unsolvable = 0, total = 1200;
  for (i = 0; i < total; i++) {
    // random arbitrary board (not derived from presses)
    var b = 0;
    for (k = 0; k < cells; k++) if (rng() < 0.5) b |= 1 << k;
    if (s.solve(b) < 0) {
      unsolvable++;
      eq(s.minMoves(b), -1, 'minMoves -1 on unsolvable n=' + n);
      eq(s.optimalPress(b), -1, 'optimalPress -1 on unsolvable n=' + n);
    }
  }
  if (n === 3) eq(unsolvable, 0, '3x3 all boards solvable');
  if (n === 4) ok(unsolvable > total * 0.85 && unsolvable < total * 0.98, '4x4 ~15/16 unsolvable (got ' + unsolvable + '/' + total + ')');
  if (n === 5) ok(unsolvable > total * 0.65 && unsolvable < total * 0.85, '5x5 ~3/4 unsolvable (got ' + unsolvable + '/' + total + ')');
});

/* known: 5x5 empty board -> 0 moves */
eq(C.getSolver(5).minMoves(0), 0, 'empty board needs 0 moves');
eq(C.getSolver(5).solve(0), 0, 'empty board solve');

/* ------------------------------------------------------------------ */
section('puzzle generation: always solvable, optimal in range');

function checkSpec(label, spec, seed) {
  var rng = seeded(seed);
  var s = C.getSolver(spec.n);
  for (var i = 0; i < 25; i++) {
    var pz = C.generatePuzzle(spec.n, spec.lo, spec.hi, rng);
    if (!pz) { ok(false, label + ' returned null'); continue; }
    ok(pz.board !== 0, label + ' board not empty');
    eq(pz.n, spec.n, label + ' board size');
    ok(s.solve(pz.board) >= 0, label + ' generated board solvable');
    eq(s.minMoves(pz.board), pz.optimal, label + ' optimal value matches minMoves');
    ok(pz.optimal >= spec.lo && pz.optimal <= spec.hi,
      label + ' optimal ' + pz.optimal + ' in [' + spec.lo + ',' + spec.hi + ']');
  }
}

var STAGES = [0, 1, 2, 3, 4, 6, 7, 9, 10, 12, 14, 15, 17, 20, 25];
['arcade', 'survival', 'pattern', 'challenge'].forEach(function (mode) {
  STAGES.forEach(function (stage, idx) {
    checkSpec(mode + ' stage ' + stage, C.specFor(mode, stage), 1000 + idx * 13 + mode.length);
  });
});
['easy', 'normal', 'hard'].forEach(function (diff) {
  STAGES.forEach(function (stage, idx) {
    checkSpec('classic ' + diff + ' stage ' + stage, C.specFor('classic', stage, diff), 2000 + idx * 17);
  });
});
[0, 1, 2, 3, 4, 5].forEach(function (stage) {
  checkSpec('zen stage ' + stage, C.specFor('zen', stage), 3000 + stage);
});
checkSpec('daily', C.specFor('daily', 0), 4000);

/* ------------------------------------------------------------------ */
section('difficulty curves');

eq(C.specFor('arcade', 0).n, 3, 'arcade stage0 n');
eq(C.specFor('arcade', 21).n, 5, 'arcade stage21 n');
eq(C.specFor('arcade', 21).lo, 9, 'arcade stage21 lo');
eq(C.specFor('survival', 0).n, 3, 'survival stage0 n');
eq(C.specFor('survival', 100).n, 5, 'survival late n');
eq(C.specFor('pattern', 0).n, 3, 'pattern stage0 n');
eq(C.specFor('pattern', 0).lo, 1, 'pattern stage0 lo');
eq(C.specFor('pattern', 0).hi, 2, 'pattern stage0 hi');
eq(C.specFor('pattern', 4).n, 4, 'pattern stage4 n');
eq(C.specFor('pattern', 4).lo, 2, 'pattern stage4 lo');
eq(C.specFor('pattern', 9).n, 5, 'pattern stage9 n');
eq(C.specFor('pattern', 9).lo, 5, 'pattern stage9 lo');
eq(C.specFor('pattern', 25).n, 5, 'pattern late n');
eq(C.specFor('pattern', 25).lo, 9, 'pattern late lo');
eq(C.specFor('challenge', 0).n, 5, 'challenge stage0 n');
eq(C.specFor('challenge', 0).lo, 9, 'challenge stage0 lo');
eq(C.specFor('challenge', 0).hi, 12, 'challenge stage0 hi');
eq(C.specFor('challenge', 99).n, 5, 'challenge stage99 n');
eq(C.specFor('challenge', 99).lo, 9, 'challenge stage99 lo');
eq(C.specFor('classic', 0, 'easy').n, 3, 'classic easy n');
eq(C.specFor('classic', 0, 'normal').n, 4, 'classic normal n');
eq(C.specFor('classic', 0, 'hard').n, 5, 'classic hard n');
eq(C.specFor('zen', 0).n, 3, 'zen cycle 0');
eq(C.specFor('zen', 1).n, 4, 'zen cycle 1');
eq(C.specFor('zen', 2).n, 5, 'zen cycle 2');
eq(C.specFor('zen', 3).n, 3, 'zen cycle wraps');
eq(C.specFor('daily', 0).n, 5, 'daily is 5x5');

/* ------------------------------------------------------------------ */
section('rules & scoring');

eq(C.survivalSlack(0), 3, 'slack stage0');
eq(C.survivalSlack(1), 3, 'slack stage1');
eq(C.survivalSlack(2), 2, 'slack stage2');
eq(C.survivalSlack(4), 2, 'slack stage4');
eq(C.survivalSlack(5), 1, 'slack stage5');
eq(C.survivalSlack(99), 1, 'slack stage99');

// arcade: base(3,3)=40+45=85; perfect with combo 1 -> x1.25 -> 106.25 -> 106
var r = C.arcadeSolve(3, 3, 3, 0);
eq(r.perfect, true, 'arcade perfect');
eq(r.combo, 1, 'arcade combo 1');
eq(r.points, 106, 'arcade points 106');

// not perfect -> combo resets, no multiplier
r = C.arcadeSolve(5, 8, 9, 5);
eq(r.perfect, false, 'arcade not perfect');
eq(r.combo, 0, 'arcade combo reset');
eq(C.arcadeBase(5, 8), 40 + 120 + 80, 'arcade base 5x5 opt8');
eq(r.points, 240, 'arcade points 240');

// combo cap 12
r = C.arcadeSolve(3, 2, 2, 50);
eq(r.combo, 51, 'arcade combo increments unbounded');
eq(r.points, Math.round((40 + 30) * (1 + 0.25 * 12)), 'arcade combo multiplier capped at 12');

// survival: base 50+60+45=155 ; combo 1 -> x1.1 = 170.5 -> 171
r = C.survivalSolve(3, 3, 3, 0);
eq(r.points, 171, 'survival points');
r = C.survivalSolve(3, 3, 4, 2);
eq(r.perfect, false, 'survival not perfect');
eq(r.combo, 0, 'survival combo reset');
eq(r.points, 155, 'survival no-combo points');

// pattern / challenge: base = 80 + 30*opt + 20*(n-3), no time bonus any more
r = C.patternSolve(5, 5, 5, 0);
// base 270, combo 1 -> x1.2 = 324
eq(r.perfect, true, 'pattern perfect');
eq(r.combo, 1, 'pattern combo');
eq(r.points, 324, 'pattern perfect points');
r = C.patternSolve(5, 5, 6, 3);
eq(r.perfect, false, 'pattern not perfect');
eq(r.combo, 0, 'pattern combo reset');
eq(r.points, 270, 'pattern not-perfect points');
r = C.patternSolve(3, 2, 2, 0);
eq(r.points, Math.round((80 + 60) * 1.2), 'pattern easy points');
r = C.patternSolve(5, 9, 9, 50);
eq(r.points, Math.round((80 + 270 + 40) * (1 + 0.2 * 10)), 'pattern combo capped');

// classic
eq(C.classicSolve(8, 8), 100 + 320, 'classic perfect');
eq(C.classicSolve(8, 12), 100 + 320 - 80, 'classic extra moves');
eq(C.classicSolve(3, 20), 50, 'classic floor 50');
eq(C.classicSolve(3, 1), 100 + 120, 'classic never penalises below optimal');

// daily
eq(C.dailySolve(8, 8), 500, 'daily perfect');
eq(C.dailySolve(8, 12), 500 - 120, 'daily extra moves');
eq(C.dailySolve(8, 30), 100, 'daily floor 100');

/* ------------------------------------------------------------------ */
section('dates & daily puzzle');

var d = new Date(2026, 11, 17); // 2026-12-17 local
eq(C.dateSeed(d), 20261217, 'dateSeed');
eq(C.dateKey(d), '2026-12-17', 'dateKey');
var d2 = new Date(2026, 0, 5);
eq(C.dateSeed(d2), 20260105, 'dateSeed pads month/day');
eq(C.dateKey(d2), '2026-01-05', 'dateKey pads month/day');

var p1 = C.dailyPuzzle(d);
var p2 = C.dailyPuzzle(new Date(2026, 11, 17, 23, 59));
eq(p1.board, p2.board, 'daily puzzle identical on same date');
eq(p1.optimal, p2.optimal, 'daily optimal identical on same date');
var p3 = C.dailyPuzzle(new Date(2026, 11, 18));
ok(p1.board !== p3.board, 'daily puzzle differs next day');
ok(p1.optimal >= 5 && p1.optimal <= 11, 'daily optimal sane (' + p1.optimal + ')');
ok(C.getSolver(5).solve(p1.board) >= 0, 'daily puzzle solvable');

/* mulberry32 determinism */
var r1 = C.mulberry32(42), r2 = C.mulberry32(42);
var same = true;
for (var q = 0; q < 20; q++) if (r1() !== r2()) same = false;
ok(same, 'mulberry32 deterministic');
ok(r1() >= 0 && r1() < 1, 'mulberry32 range');

/* ------------------------------------------------------------------ */
console.log('\n----------------------------------------');
console.log('passed: ' + passed + '   failed: ' + failed);
if (failed > 0) process.exit(1);

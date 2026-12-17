# -*- coding: utf-8 -*-
"""Fast GF(2) facts for Lights Out on small boards: rank, nullity, optimal-move range."""
import random

def build(n):
    cells = n * n
    toggle = []
    for r in range(n):
        for c in range(n):
            m = 1 << (r * n + c)
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                rr, cc = r + dr, c + dc
                if 0 <= rr < n and 0 <= cc < n:
                    m |= 1 << (rr * n + cc)
            toggle.append(m)
    return toggle

def make_solver(n):
    toggle = build(n)
    # echelon: list of (lead, vec, press_combo)
    echelon = []
    nulls = []
    for i, m in enumerate(toggle):
        v, press = m, 1 << i
        for lead, ev, pc in echelon:
            if (v >> lead) & 1:
                v ^= ev
                press ^= pc
        if v == 0:
            nulls.append(press)
        else:
            echelon.append((v.bit_length() - 1, v, press))
            echelon.sort(key=lambda t: -t[0])

    def solve(target):
        v, press = target, 0
        for lead, ev, pc in echelon:
            if (v >> lead) & 1:
                v ^= ev
                press ^= pc
        return None if v else press

    def min_moves(target):
        p = solve(target)
        if p is None:
            return None
        best = bin(p).count("1")
        # enumerate 2^nullity coset reps
        combos = [0]
        for nb in nulls:
            combos = combos + [c ^ nb for c in combos]
        for c in combos[1:]:
            w = bin(p ^ c).count("1")
            if w < best:
                best = w
        return best

    return echelon, nulls, solve, min_moves

rng = random.Random(20261217)
for n in (3, 4, 5):
    echelon, nulls, solve, min_moves = make_solver(n)
    rank = len(echelon)
    print("n=%d: rank=%d nullity=%d  reachable=%d/%d (1/%d)  solutions/config=%d"
          % (n, rank, len(nulls), 1 << rank, 1 << (n * n), (1 << (n * n)) // (1 << rank), 1 << len(nulls)))
    # sample random reachable configurations, find optimal-move distribution
    tg = build(n)
    hist = {}
    samples = 3000
    for _ in range(samples):
        x = rng.getrandbits(n * n)
        # random press pattern -> reachable config
        cfg = 0
        for i in range(n * n):
            if (x >> i) & 1:
                cfg ^= tg[i]
        mm = min_moves(cfg)
        hist[mm] = hist.get(mm, 0) + 1
    print("   optimal moves over %d random reachable configs: min=%d max=%d"
          % (samples, min(hist), max(hist)))
    print("   dist:", " ".join("%d:%d" % (k, hist[k]) for k in sorted(hist)))

// 95% interval of a hit rate with the round as the unit. No network, no files.
//
// Tickets of one round are not independent draws: a wallet usually takes the same side on every market of a round,
// wallets act together, and the markets of one round mostly move the same way. Fifty picks in one round are closer to
// one draw than to fifty. So the hit rate is treated as a ratio over rounds (right tickets / decided tickets): its
// standard error is the cluster-robust one with rounds as clusters, and the quantile is Student's t with
// (rounds - 1) degrees of freedom.
//
// The result is never narrower than the Wilson interval, which treats every ticket as its own draw: where the round
// interval is the narrower one (a wallet that was right every time, or sides assigned evenly inside each round), the
// Wilson bound is kept on that side.
const T975 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042];
export const t975 = (df) => (df < 1 ? null : df <= 30 ? T975[df - 1] : 1.96 + 2.4 / df);

export function wilson95(won, n) {
  if (!n) return null;
  const z = 1.96, p = won / n, c = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
  const m = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
  return [c - m, c + m];
}

// A round of one round length, all markets together: "BTC 6h" round 83148 and "ETH 6h" round 83148 are one unit.
export const roundOf = (t) => t.m.split(' ')[1] + '|' + t.round;

// decided: tickets with a result, each { m: 'BTC 6h', round, status: 'won' | 'lost' }.
// Returns { lo, hi, rounds, tickets: [lo, hi] } as fractions, or null without a decided ticket.
export function interval95(decided, unitOf = roundOf) {
  const by = new Map(); let n = 0, k = 0;
  for (const t of decided) { const u = unitOf(t); let c = by.get(u); if (!c) by.set(u, (c = [0, 0])); c[0]++; n++; if (t.status === 'won') { c[1]++; k++; } }
  if (!n) return null;
  const w = wilson95(k, n), G = by.size;
  if (G < 2) return { lo: w[0], hi: w[1], rounds: G, tickets: w };
  const p = k / n; let ss = 0; for (const [nc, kc] of by.values()) ss += (kc - p * nc) ** 2;
  const h = (t975(G - 1) * Math.sqrt((G / (G - 1)) * ss)) / n;
  return { lo: Math.max(0, Math.min(w[0], p - h)), hi: Math.min(1, Math.max(w[1], p + h)), rounds: G, tickets: w };
}

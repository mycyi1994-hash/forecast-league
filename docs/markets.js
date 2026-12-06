// The short-round markets and the chain reads behind markets.html. Read-only: every read is an eth_call through
// Multicall3. Works in the browser (window.Markets) and in Node 18+ (module.exports) for testing.
//
// What is read, and what is computed here:
//   open and locked rounds   totalSupply(), roundMinted(round) and ticket(id) on each market
//   result of a round that has tickets
//                            resultOf(round) when the round is settled on chain; otherwise the market's own
//                            settle(round) followed by resultOf(round) inside one read-only call ("expected": it is what
//                            the market writes when anyone settles or claims)
//   result of a round without tickets
//                            the contract stores none. It is computed here with the contract's rule (_priceAt and
//                            _settle in src/ShortRounds.sol): the price at a time is the latest feed round updated at
//                            or before it; the round is void when that feed round is older than the market's limit
//                            or its answer is not positive; up when the price at the result time is above the price at
//                            the lock time, down when below, push when equal. Marked "feed".
(function (root) {
  'use strict';
  const MC = '0xcA11bde05977b3631167028862bE2a173976CA11';
  const REGISTRY = '0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F';
  // asset, round length, seconds, oldest feed price accepted (seconds), contract, Chainlink USD feed.
  // The same rows as keeper/shortmarkets.mjs, plus the hourly markets of BTC, ETH and BNB (src/Rounds.sol, limit 30
  // minutes). tests/markets.test.mjs compares them.
  const TABLE = [
    ['BTC','5m',300,150,'0x5694aAd8D13cb647691E51e135E80F93Db7c389f','0x264990fbd0A4796A3E3d8E37C4d5F87a3aCa5Ebf'],
    ['BTC','15m',900,450,'0x35c66A705e3a6028D51bb52C93F3C37c1aC66bEF','0x264990fbd0A4796A3E3d8E37C4d5F87a3aCa5Ebf'],
    ['BTC','30m',1800,900,'0x91c4D15D822e13091607e81ca30d223FAA582DE3','0x264990fbd0A4796A3E3d8E37C4d5F87a3aCa5Ebf'],
    ['BTC','1h',3600,1800,'0x09A645aa6cc6b0eB320dCF3982bcaA6A22b32629','0x264990fbd0A4796A3E3d8E37C4d5F87a3aCa5Ebf'],
    ['ETH','5m',300,150,'0x1458f205DF93BeE0ABd8538Fe336e966644b01f5','0x9ef1B8c0E4F7dc8bF5719Ea496883DC6401d5b2e'],
    ['ETH','15m',900,450,'0x2063A4001ED889E42382Df341269AE37764dC34c','0x9ef1B8c0E4F7dc8bF5719Ea496883DC6401d5b2e'],
    ['ETH','30m',1800,900,'0x242dFEDb5c60a9253B6589D51174Dfb7f831Bf4b','0x9ef1B8c0E4F7dc8bF5719Ea496883DC6401d5b2e'],
    ['ETH','1h',3600,1800,'0x8b998abA2BeeebF7ceBf565bC53BC575693c07a4','0x9ef1B8c0E4F7dc8bF5719Ea496883DC6401d5b2e'],
    ['BNB','5m',300,150,'0x5Fd872159AE2Adb8ab21a875b6316944B9d19862','0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE'],
    ['BNB','15m',900,450,'0xF8f085082fad67eC8D41091E6cB4e653059bfC6f','0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE'],
    ['BNB','30m',1800,900,'0xfee951682A63E177266c64e3014B2745A4c783D5','0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE'],
    ['BNB','1h',3600,1800,'0x66613fD9a2c70d4cB56D920bDd0D56bA95BD2736','0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE'],
    ['DOGE','5m',300,150,'0x6BB9Fa30a1453E0B4762180217EAE30b7d1c23B5','0x3AB0A0d137D4F946fBB19eecc6e92E64660231C8'],
    ['DOGE','15m',900,450,'0x0BB0056FA02905B6180442B19336B7cf7A493507','0x3AB0A0d137D4F946fBB19eecc6e92E64660231C8'],
    ['DOGE','30m',1800,900,'0x1A8915Bc28A1D037123670128108504d24177675','0x3AB0A0d137D4F946fBB19eecc6e92E64660231C8'],
    ['DOGE','1h',3600,1800,'0x42fc86857d58c2dFA25Cc799d775042583F6016D','0x3AB0A0d137D4F946fBB19eecc6e92E64660231C8'],
    ['CAKE','5m',300,150,'0x6dacA36802B386503aEC59aBc9b52d2262eEf92A','0xB6064eD41d4f67e353768aA239cA86f4F73665a1'],
    ['CAKE','15m',900,450,'0xEf939A83cB0048130643Ee35C8D4294b5Df22ffB','0xB6064eD41d4f67e353768aA239cA86f4F73665a1'],
    ['CAKE','30m',1800,900,'0x55678aAd3a126f994580911DAb4d814510bD6961','0xB6064eD41d4f67e353768aA239cA86f4F73665a1'],
    ['CAKE','1h',3600,1800,'0xB242aaEC144F4052f3bBa24d723565eB57ce08Ef','0xB6064eD41d4f67e353768aA239cA86f4F73665a1'],
    ['SOL','5m',300,900,'0x928a867D46f2535Fc6A999118E0ba35d933De193','0x0E8a53DD9c13589df6382F13dA6B3Ec8F919B323'],
    ['SOL','15m',900,900,'0x91A77DE579F9CDAC446a455E7D21177416aa5E8F','0x0E8a53DD9c13589df6382F13dA6B3Ec8F919B323'],
    ['SOL','30m',1800,900,'0x4c2A0b1d3E72f593e6408FAAECee79A214eCD8f6','0x0E8a53DD9c13589df6382F13dA6B3Ec8F919B323'],
    ['SOL','1h',3600,1800,'0xF432d66175cDe5503bCA743652975D66C7ae8972','0x0E8a53DD9c13589df6382F13dA6B3Ec8F919B323'],
    ['XRP','5m',300,900,'0x417887183e83800f44Bf4Dc766d755B69047D0d7','0x93A67D414896A280bF8FFB3b389fE3686E014fda'],
    ['XRP','15m',900,900,'0x84254510F4948874B987b0E4035995e83b895BA2','0x93A67D414896A280bF8FFB3b389fE3686E014fda'],
    ['XRP','30m',1800,900,'0x94d22CdD3229D7C9de1992c5846fA171950F286D','0x93A67D414896A280bF8FFB3b389fE3686E014fda'],
    ['XRP','1h',3600,1800,'0xc97adb71bEBA9183d8E8Cd8652254Eaee67e82cd','0x93A67D414896A280bF8FFB3b389fE3686E014fda'],
    ['ADA','5m',300,900,'0x56a5Ed211cC0D98207CDb27CB3653d129EB7e579','0xa767f745331D267c7751297D982b050c93985627'],
    ['ADA','15m',900,900,'0x45De29a4F35dC0852157316c5aDEa361F4494570','0xa767f745331D267c7751297D982b050c93985627'],
    ['ADA','30m',1800,900,'0x7EFa1d60482D5c1E931F8db714B1F4a41220e7B6','0xa767f745331D267c7751297D982b050c93985627'],
    ['ADA','1h',3600,1800,'0xB59D85f847fe4771FFA15f8eb4701627617dFa89','0xa767f745331D267c7751297D982b050c93985627'],
    ['LINK','5m',300,900,'0xaE2dd94982D4a9685D964B932E9002075112095B','0xca236E327F629f9Fc2c30A4E95775EbF0B89fac8'],
    ['LINK','15m',900,900,'0x2ba01D3EE4043515C9C76a0aC31b915d22636641','0xca236E327F629f9Fc2c30A4E95775EbF0B89fac8'],
    ['LINK','30m',1800,900,'0x8209A96E9fE0EEdB285EeDe200153950AB3981b1','0xca236E327F629f9Fc2c30A4E95775EbF0B89fac8'],
    ['LINK','1h',3600,1800,'0x7FAbbbf255f4f56B9e89646F59476739191feA23','0xca236E327F629f9Fc2c30A4E95775EbF0B89fac8'],
    ['DOT','5m',300,900,'0xaFC95802Bc20d55fe3e079f69C209AcE7990C670','0xC333eb0086309a16aa7c8308DfD32c8BBA0a2592'],
    ['DOT','15m',900,900,'0xfaE91b6594F85cD39a4A1Bc9a8dc715c60bF69A9','0xC333eb0086309a16aa7c8308DfD32c8BBA0a2592'],
    ['DOT','30m',1800,900,'0xE0Dc20A705733dD12535a24B97Ae28748fC9D2b8','0xC333eb0086309a16aa7c8308DfD32c8BBA0a2592'],
    ['DOT','1h',3600,1800,'0x57C44Fa5fDFd401117D4C9EC71015168DD3dCa3C','0xC333eb0086309a16aa7c8308DfD32c8BBA0a2592'],
  ];
  // When each short market was created (unix seconds). Written by launch/short_rounds/verify.mjs --set-from from the
  // deployment record; empty before the deployment. A round that locked before its market existed is not shown.
  const OPENED = {};
  const ASSETS = [...new Set(TABLE.map((r) => r[0]))];
  const FRAMES = ['5m', '15m', '30m', '1h'];
  const SEL = { now: '0x0f28c97d', latest: '0xfeaf968c', roundData: '0x9a6fc8f5', supply: '0x18160ddd', minted: '0xc31ef0f6', ticket: '0xc129ff32', resultOf: '0xcdd20022', settle: '0x61a6287f', todo: '0x624f6da5', pickOf: '0xc53b35c8', balanceOf: '0x70a08231', up: '0xd5a49e01', down: '0xd8337928', claim: '0x4e71d92d' };
  const OUTCOME = ['', 'up', 'down', 'push', 'void'];
  const U64 = 0xffffffffffffffffn;

  const w = (n) => BigInt(n).toString(16).padStart(64, '0');
  const num = (h, i) => Number(BigInt('0x' + h.slice(2 + i * 64, 66 + i * 64)));
  const int = (h, i) => BigInt.asIntN(256, BigInt('0x' + h.slice(2 + i * 64, 66 + i * 64)));
  // Multicall3 aggregate3((address target, bool allowFailure, bytes callData)[]) with allowFailure true.
  function encode(calls) {
    let head = '', body = '', off = calls.length * 32;
    for (const [to, d] of calls) { const b = d.slice(2); const it = w(to) + w(1) + w(96) + w(b.length / 2) + b.padEnd(Math.ceil(b.length / 64) * 64, '0'); head += w(off); off += it.length / 2; body += it; }
    return '0x82ad56cb' + w(32) + w(calls.length) + head + body;
  }
  // One entry per call: the returned bytes as hex, or null when the call failed or returned nothing (no contract there).
  function decode(r) {
    const h = r.slice(2), word = (i) => h.slice(i * 2, i * 2 + 64), n = Number(BigInt('0x' + word(32))), out = [];
    for (let i = 0; i < n; i++) { const p = 64 + Number(BigInt('0x' + word(64 + i * 32))); const ok = BigInt('0x' + word(p)) === 1n, len = Number(BigInt('0x' + word(p + 64))); out.push(ok && len > 0 ? '0x' + h.slice((p + 96) * 2, (p + 96 + len) * 2) : null); }
    return out;
  }

  function create(opt) {
    opt = opt || {};
    const RPCS = opt.rpcs || ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org', 'https://bsc-dataseed.binance.org'];
    const doFetch = opt.fetch || ((u, o) => fetch(u, o));
    const clock = opt.now || (() => Date.now() / 1000);
    const CAP = opt.ticketCap || 60; // tickets read per market for the open and the locked round
    const state = { time: 0, offset: 0, calls: 0, error: null };
    let rpcI = 0;
    async function ethCall(data) {
      for (let a = 0; a < RPCS.length * 2; a++) {
        const u = RPCS[(rpcI + a) % RPCS.length];
        try {
          const r = await (await doFetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: MC, data }, 'latest'] }), signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined })).json();
          if (typeof r.result === 'string' && r.result.length > 2) { rpcI = (rpcI + a) % RPCS.length; state.calls++; return r.result; }
        } catch (e) { /* next node */ }
      }
      throw new Error('no answer from the chain');
    }
    async function multi(list, chunk) { const n = chunk || 240, out = []; for (let i = 0; i < list.length; i += n) out.push(...decode(await ethCall(encode(list.slice(i, i + n))))); return out; }

    const feeds = {};
    const markets = TABLE.map(([asset, frame, seconds, maxLag, contract, feed]) => {
      if (!feeds[feed]) feeds[feed] = { address: feed, asset, phase: null, latest: 0, latestAt: 0, answer: null, rounds: new Map(), sorted: [], found: new Map(), bad: new Set() };
      return { key: asset + ' ' + frame, asset, frame, seconds, maxLag, contract, feed, hourly: frame === '1h' && seconds === 3600 && maxLag === 1800 && ['BTC', 'ETH', 'BNB'].includes(asset), opened: OPENED[asset + ' ' + frame] || 0, live: null, supply: 0, round: 0, minted: {}, tickets: new Map(), results: new Map() };
    });
    const byKey = Object.fromEntries(markets.map((m) => [m.key, m]));
    const feedList = Object.values(feeds);

    // ---- the feed's rounds, kept sorted by round number (their update times rise with it)
    function put(f, k, at, answer) {
      if (f.rounds.has(k)) return;
      f.rounds.set(k, [at, answer]);
      let lo = 0, hi = f.sorted.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (f.sorted[mid] < k) lo = mid + 1; else hi = mid; }
      f.sorted.splice(lo, 0, k);
    }
    // a: the highest known round updated at or before T; b: the lowest known round updated after T.
    function bracket(f, T) {
      const s = f.sorted; let lo = 0, hi = s.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (f.rounds.get(s[mid])[0] <= T) lo = mid + 1; else hi = mid; }
      return { a: lo > 0 ? s[lo - 1] : null, b: lo < s.length ? s[lo] : null };
    }
    const pace = (f) => { const s = f.sorted; if (s.length < 2) return 60; const a = s[0], b = s[s.length - 1]; return Math.min(3600, Math.max(3, (f.rounds.get(b)[0] - f.rounds.get(a)[0]) / (b - a))); };
    // For every [feed, T] (T at or before the chain's time): the feed round that was the latest at T, into feed.found.
    // found: the round number; -1 when the feed's current phase has no round that old; -2 when it could not be read.
    async function findTimes(queries) {
      let open = queries.filter(([f, T]) => !f.found.has(T));
      for (let it = 0; it < 18 && open.length; it++) {
        const probes = new Map(), next = [];
        for (const [f, T] of open) {
          if (f.found.has(T)) continue;
          if (!f.latest || f.phase == null) { next.push([f, T]); continue; }
          if (f.latestAt <= T) { f.found.set(T, f.latest); continue; }
          const { a, b } = bracket(f, T); let p = [];
          if (a != null && b === a + 1) { f.found.set(T, a); continue; }
          if (a == null) {
            if (b == null) p = [f.latest];
            else if (b <= 1) { f.found.set(T, -1); continue; }
            else p = [Math.max(1, b - Math.ceil((f.rounds.get(b)[0] - T) / pace(f)) - 2)];
          } else if (b == null) p = [f.latest];
          else if (b - a <= 8) { for (let k = a + 1; k < b; k++) p.push(k); }
          else { const atA = f.rounds.get(a)[0], atB = f.rounds.get(b)[0]; const e = Math.min(b - 1, Math.max(a + 1, a + Math.round(((T - atA) / (atB - atA)) * (b - a)))); p = [e, Math.min(b - 1, e + 1), Math.max(a + 1, e - 1), (a + b) >> 1]; }
          let s = probes.get(f); if (!s) probes.set(f, (s = new Set()));
          let added = 0; for (const k of p) if (!f.rounds.has(k) && !f.bad.has(k)) { s.add(k); added++; }
          if (!added) { f.found.set(T, -2); continue; } // every round it would read next could not be read
          next.push([f, T]);
        }
        const list = []; for (const [f, s] of probes) for (const k of s) list.push([f, k]);
        if (!list.length) break;
        const r = await multi(list.map(([f, k]) => [f.address, SEL.roundData + w((f.phase << 64n) | BigInt(k))]), 300);
        list.forEach(([f, k], i) => { const x = r[i]; if (x && x.length >= 322 && num(x, 3) > 0) put(f, k, num(x, 3), int(x, 1)); else f.bad.add(k); });
        open = next;
      }
      for (const [f, T] of open) if (!f.found.has(T)) { const { a, b } = bracket(f, T); f.found.set(T, f.latestAt && f.latestAt <= T ? f.latest : a != null && b === a + 1 ? a : -2); }
    }
    // The contract's _priceAt: null when not known yet; { ok: false } when void; else { ok, v, at }.
    function priceAt(f, T, lag) {
      const k = f.found.get(T); if (k == null || k === -2) return null; if (k === -1) return { ok: false };
      const [at, answer] = f.rounds.get(k);
      return T - at > lag || answer <= 0n || answer > U64 ? { ok: false, at } : { ok: true, v: answer, at };
    }
    // The contract's _settle, from the feed.
    function mirror(m, r) {
      const f = feeds[m.feed], a = priceAt(f, (r + 1) * m.seconds, m.maxLag), b = priceAt(f, (r + 2) * m.seconds, m.maxLag);
      if (!a || !b) return null; if (!a.ok || !b.ok) return { outcome: 4, p0: 0n, p1: 0n };
      return { outcome: b.v > a.v ? 1 : b.v < a.v ? 2 : 3, p0: a.v, p1: b.v };
    }

    // ---- 1. now: the chain's time, the feeds' latest rounds, every market's ticket count and the tickets of its
    //         open and locked rounds
    async function readNow() {
      const est = Math.floor(clock() + state.offset);
      const list = [[MC, SEL.now]]; for (const f of feedList) list.push([f.address, SEL.latest]);
      for (const m of markets) { const e = Math.floor(est / m.seconds); list.push([m.contract, SEL.supply], [m.contract, SEL.minted + w(e - 1)], [m.contract, SEL.minted + w(e)], [m.contract, SEL.minted + w(e + 1)]); }
      const r = await multi(list, 400);
      if (!r[0]) throw new Error('no answer from the chain');
      const t = Number(BigInt(r[0])); state.offset = t - clock(); state.time = t;
      feedList.forEach((f, i) => { const x = r[1 + i]; if (!x || x.length < 322) return; const id = BigInt('0x' + x.slice(2, 66)); f.phase = id >> 64n; f.latest = Number(id & U64); f.latestAt = num(x, 3); f.answer = int(x, 1); put(f, f.latest, f.latestAt, f.answer); });
      markets.forEach((m, i) => {
        const b = 1 + feedList.length + i * 4, sup = r[b];
        m.live = !!sup; if (!sup) return;
        m.supply = Number(BigInt(sup)); m.round = Math.floor(t / m.seconds);
        const e = Math.floor(est / m.seconds); [e - 1, e, e + 1].forEach((rd, k) => { if (r[b + 1 + k]) m.minted[rd] = Number(BigInt(r[b + 1 + k])); });
      });
      // Ticket ids rise with time, so the tickets of the open and the locked round are the newest ones.
      const want = [];
      for (const m of markets) if (m.live) { const n = Math.min(CAP, (m.minted[m.round] || 0) + (m.minted[m.round - 1] || 0)); for (let id = m.supply; id > m.supply - n && id >= 1; id--) if (!m.tickets.has(id)) want.push([m, id]); }
      await readTickets(want);
      // The price at the lock time of every locked round, for "since the lock".
      await findTimes(markets.filter((m) => m.live && t >= m.round * m.seconds + 3).map((m) => [feeds[m.feed], m.round * m.seconds]));
      return state;
    }
    async function readTickets(want) {
      if (!want.length) return;
      const tr = await multi(want.map(([m, id]) => [m.contract, SEL.ticket + w(id)]));
      want.forEach(([m, id], i) => { const x = tr[i]; if (x && x.length >= 322) m.tickets.set(id, { id, holder: '0x' + x.slice(26, 66), round: num(x, 1), up: num(x, 2) === 1 }); });
    }
    // Tickets of one round, as far as they have been read: { n (from roundMinted), up, down, list }.
    function side(m, r) {
      const list = []; for (const t of m.tickets.values()) if (t.round === r) list.push(t);
      list.sort((a, b) => a.id - b.id);
      return { n: m.minted[r] != null ? m.minted[r] : list.length, up: list.filter((t) => t.up).length, down: list.filter((t) => !t.up).length, list };
    }
    // The locked round so far: the price at its lock and the feed's latest price.
    function sinceLock(m) {
      const f = feeds[m.feed], p = priceAt(f, m.round * m.seconds, m.maxLag);
      if (!p || !p.ok || f.answer == null || f.answer <= 0n) return p && !p.ok ? { void: true } : null;
      return { p0: Number(p.v) / 1e8, now: Number(f.answer) / 1e8, pct: (Number(f.answer - p.v) / Number(p.v)) * 100 };
    }

    // ---- 2. results of the last n finished rounds of every live market (or of one market)
    async function readResults(n, only) {
      const t = state.time; if (!t) return;
      const rounds = [];
      for (const m of markets) { if (!m.live || (only && m !== only)) continue; const last = Math.floor((t - 5) / m.seconds) - 2; for (let r = last; r > last - n && r >= 0 && (r + 1) * m.seconds > m.opened; r--) { const x = m.results.get(r); if (!x || (only && x.src === 'expected')) rounds.push([m, r]); } }
      if (!rounds.length) return;
      // tickets per round (final once the round has locked)
      const need = rounds.filter(([m, r]) => m.minted[r] == null);
      const mr = await multi(need.map(([m, r]) => [m.contract, SEL.minted + w(r)]), 400);
      need.forEach(([m, r], i) => { if (mr[i]) m.minted[r] = Number(BigInt(mr[i])); });
      // with tickets: the market's answer
      const withT = rounds.filter(([m, r]) => m.minted[r] > 0);
      const onChain = await multi(withT.map(([m, r]) => [m.contract, SEL.resultOf + w(r)]), 400);
      const sim = [];
      withT.forEach(([m, r], i) => { const x = onChain[i]; const o = x && x.length >= 194 ? num(x, 2) : 0; if (o) m.results.set(r, { outcome: o, p0: BigInt('0x' + x.slice(2, 66)), p1: BigInt('0x' + x.slice(66, 130)), src: 'chain' }); else sim.push([m, r]); });
      for (let i = 0; i < sim.length; i += 20) {
        const part = sim.slice(i, i + 20); let out = [];
        try { out = decode(await ethCall(encode(part.flatMap(([m, r]) => [[m.contract, SEL.settle + w(r)], [m.contract, SEL.resultOf + w(r)]])))); } catch (e) { /* the feed's rule below stands in */ }
        part.forEach(([m, r], k) => { const x = out[k * 2 + 1]; const o = x && x.length >= 194 ? num(x, 2) : 0; if (o) m.results.set(r, { outcome: o, p0: BigInt('0x' + x.slice(2, 66)), p1: BigInt('0x' + x.slice(66, 130)), src: 'expected' }); });
      }
      // every round: the same rule from the feed. It is the result of a round without tickets, and a check on the others.
      const q = []; for (const [m, r] of rounds) q.push([feeds[m.feed], (r + 1) * m.seconds], [feeds[m.feed], (r + 2) * m.seconds]);
      await findTimes(q);
      for (const [m, r] of rounds) {
        const x = mirror(m, r), have = m.results.get(r);
        if (have) { if (x && x.outcome !== have.outcome) have.differs = OUTCOME[x.outcome]; continue; }
        if (x) m.results.set(r, { ...x, src: 'feed' });
      }
    }
    // Reads the tickets of the last n finished rounds of one market (for its detail table), newest first, at most cap.
    async function readPastTickets(m, n, cap) {
      const last = Math.floor((state.time - 5) / m.seconds) - 2; let total = (m.minted[m.round] || 0) + (m.minted[m.round - 1] || 0);
      for (let r = last; r > last - n; r--) total += m.minted[r] || 0;
      total = Math.min(total, cap || 200); const want = [];
      for (let id = m.supply; id > m.supply - total && id >= 1; id--) if (!m.tickets.has(id)) want.push([m, id]);
      await readTickets(want);
    }
    // One wallet on every live market: can it take a ticket now, its side in the open and the locked round, results to claim.
    async function wallet(address) {
      const a = address.toLowerCase().replace(/^0x/, '').padStart(64, '0'), live = markets.filter((m) => m.live);
      const r = await multi([[REGISTRY, SEL.balanceOf + a], ...live.flatMap((m) => [[m.contract, SEL.todo + a], [m.contract, SEL.pickOf + a + w(m.round)], [m.contract, SEL.pickOf + a + w(m.round - 1)]])], 150);
      const out = { agentId: r[0] ? BigInt(r[0]) > 0n : null, markets: {} };
      live.forEach((m, i) => { const td = r[1 + i * 3], o = r[2 + i * 3], l = r[3 + i * 3]; out.markets[m.key] = { canMint: td ? num(td, 1) === 1 : null, claimable: td ? num(td, 2) : 0, open: o ? num(o, 0) : 0, locked: l ? num(l, 0) : 0 }; });
      return out;
    }
    const now = () => clock() + state.offset;
    return { state, markets, byKey, feeds, readNow, readResults, readPastTickets, wallet, side, sinceLock, mirror, priceAt, findTimes, now };
  }

  const api = { TABLE, OPENED, ASSETS, FRAMES, SEL, OUTCOME, MC, REGISTRY, encode, decode, create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Markets = api;
})(typeof window !== 'undefined' ? window : globalThis);

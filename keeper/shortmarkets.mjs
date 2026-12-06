// The short-round markets (src/ShortRounds.sol): ten assets, rounds of 5, 15, 30 and 60 minutes.
//
// One contract per market. Each is created through the CREATE2 factory 0x4e59b44847b379578588920cA78FbF26c0B4956C with
// salt 0, so its address follows from the code and the constructor arguments and is known before it exists. BTC, ETH
// and BNB have no 60-minute market here: their hourly markets are the older ones (src/Rounds.sol).
//
// maxLag is the oldest feed update a market accepts as the price at a reference time (MAX_LAG in the contract).
// Chainlink's BTC, ETH, BNB, DOGE and CAKE feeds on BNB Chain update about once a minute: the limit is half a round.
// The SOL, XRP, ADA, LINK and DOT feeds update when the price moves 0.2% and at least every 10 minutes: the limit is
// 15 minutes (30 for hourly rounds). Measured over 72 hours to 6 Dec 2026: with these limits no round of any length
// was void; in the 5-minute rounds of the slower feeds about one round in ten had the same price at the lock and at
// the result (a push: no win, no loss).
//
// A market is listed anywhere only once its contract answers on chain (liveShort): before that nothing reads it.
export const SHORT = [
  { market: 'BTC 5m', asset: 'BTC', frame: '5m', seconds: 300, maxLag: 150, contract: '0x5694aAd8D13cb647691E51e135E80F93Db7c389f', feed: '0x264990fbd0A4796A3E3d8E37C4d5F87a3aCa5Ebf', pace: 'minute' },
  { market: 'BTC 15m', asset: 'BTC', frame: '15m', seconds: 900, maxLag: 450, contract: '0x35c66A705e3a6028D51bb52C93F3C37c1aC66bEF', feed: '0x264990fbd0A4796A3E3d8E37C4d5F87a3aCa5Ebf', pace: 'minute' },
  { market: 'BTC 30m', asset: 'BTC', frame: '30m', seconds: 1800, maxLag: 900, contract: '0x91c4D15D822e13091607e81ca30d223FAA582DE3', feed: '0x264990fbd0A4796A3E3d8E37C4d5F87a3aCa5Ebf', pace: 'minute' },
  { market: 'ETH 5m', asset: 'ETH', frame: '5m', seconds: 300, maxLag: 150, contract: '0x1458f205DF93BeE0ABd8538Fe336e966644b01f5', feed: '0x9ef1B8c0E4F7dc8bF5719Ea496883DC6401d5b2e', pace: 'minute' },
  { market: 'ETH 15m', asset: 'ETH', frame: '15m', seconds: 900, maxLag: 450, contract: '0x2063A4001ED889E42382Df341269AE37764dC34c', feed: '0x9ef1B8c0E4F7dc8bF5719Ea496883DC6401d5b2e', pace: 'minute' },
  { market: 'ETH 30m', asset: 'ETH', frame: '30m', seconds: 1800, maxLag: 900, contract: '0x242dFEDb5c60a9253B6589D51174Dfb7f831Bf4b', feed: '0x9ef1B8c0E4F7dc8bF5719Ea496883DC6401d5b2e', pace: 'minute' },
  { market: 'BNB 5m', asset: 'BNB', frame: '5m', seconds: 300, maxLag: 150, contract: '0x5Fd872159AE2Adb8ab21a875b6316944B9d19862', feed: '0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE', pace: 'minute' },
  { market: 'BNB 15m', asset: 'BNB', frame: '15m', seconds: 900, maxLag: 450, contract: '0xF8f085082fad67eC8D41091E6cB4e653059bfC6f', feed: '0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE', pace: 'minute' },
  { market: 'BNB 30m', asset: 'BNB', frame: '30m', seconds: 1800, maxLag: 900, contract: '0xfee951682A63E177266c64e3014B2745A4c783D5', feed: '0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE', pace: 'minute' },
  { market: 'DOGE 5m', asset: 'DOGE', frame: '5m', seconds: 300, maxLag: 150, contract: '0x6BB9Fa30a1453E0B4762180217EAE30b7d1c23B5', feed: '0x3AB0A0d137D4F946fBB19eecc6e92E64660231C8', pace: 'minute' },
  { market: 'DOGE 15m', asset: 'DOGE', frame: '15m', seconds: 900, maxLag: 450, contract: '0x0BB0056FA02905B6180442B19336B7cf7A493507', feed: '0x3AB0A0d137D4F946fBB19eecc6e92E64660231C8', pace: 'minute' },
  { market: 'DOGE 30m', asset: 'DOGE', frame: '30m', seconds: 1800, maxLag: 900, contract: '0x1A8915Bc28A1D037123670128108504d24177675', feed: '0x3AB0A0d137D4F946fBB19eecc6e92E64660231C8', pace: 'minute' },
  { market: 'DOGE 1h', asset: 'DOGE', frame: '1h', seconds: 3600, maxLag: 1800, contract: '0x42fc86857d58c2dFA25Cc799d775042583F6016D', feed: '0x3AB0A0d137D4F946fBB19eecc6e92E64660231C8', pace: 'minute' },
  { market: 'CAKE 5m', asset: 'CAKE', frame: '5m', seconds: 300, maxLag: 150, contract: '0x6dacA36802B386503aEC59aBc9b52d2262eEf92A', feed: '0xB6064eD41d4f67e353768aA239cA86f4F73665a1', pace: 'minute' },
  { market: 'CAKE 15m', asset: 'CAKE', frame: '15m', seconds: 900, maxLag: 450, contract: '0xEf939A83cB0048130643Ee35C8D4294b5Df22ffB', feed: '0xB6064eD41d4f67e353768aA239cA86f4F73665a1', pace: 'minute' },
  { market: 'CAKE 30m', asset: 'CAKE', frame: '30m', seconds: 1800, maxLag: 900, contract: '0x55678aAd3a126f994580911DAb4d814510bD6961', feed: '0xB6064eD41d4f67e353768aA239cA86f4F73665a1', pace: 'minute' },
  { market: 'CAKE 1h', asset: 'CAKE', frame: '1h', seconds: 3600, maxLag: 1800, contract: '0xB242aaEC144F4052f3bBa24d723565eB57ce08Ef', feed: '0xB6064eD41d4f67e353768aA239cA86f4F73665a1', pace: 'minute' },
  { market: 'SOL 5m', asset: 'SOL', frame: '5m', seconds: 300, maxLag: 900, contract: '0x928a867D46f2535Fc6A999118E0ba35d933De193', feed: '0x0E8a53DD9c13589df6382F13dA6B3Ec8F919B323', pace: 'tenMinutes' },
  { market: 'SOL 15m', asset: 'SOL', frame: '15m', seconds: 900, maxLag: 900, contract: '0x91A77DE579F9CDAC446a455E7D21177416aa5E8F', feed: '0x0E8a53DD9c13589df6382F13dA6B3Ec8F919B323', pace: 'tenMinutes' },
  { market: 'SOL 30m', asset: 'SOL', frame: '30m', seconds: 1800, maxLag: 900, contract: '0x4c2A0b1d3E72f593e6408FAAECee79A214eCD8f6', feed: '0x0E8a53DD9c13589df6382F13dA6B3Ec8F919B323', pace: 'tenMinutes' },
  { market: 'SOL 1h', asset: 'SOL', frame: '1h', seconds: 3600, maxLag: 1800, contract: '0xF432d66175cDe5503bCA743652975D66C7ae8972', feed: '0x0E8a53DD9c13589df6382F13dA6B3Ec8F919B323', pace: 'tenMinutes' },
  { market: 'XRP 5m', asset: 'XRP', frame: '5m', seconds: 300, maxLag: 900, contract: '0x417887183e83800f44Bf4Dc766d755B69047D0d7', feed: '0x93A67D414896A280bF8FFB3b389fE3686E014fda', pace: 'tenMinutes' },
  { market: 'XRP 15m', asset: 'XRP', frame: '15m', seconds: 900, maxLag: 900, contract: '0x84254510F4948874B987b0E4035995e83b895BA2', feed: '0x93A67D414896A280bF8FFB3b389fE3686E014fda', pace: 'tenMinutes' },
  { market: 'XRP 30m', asset: 'XRP', frame: '30m', seconds: 1800, maxLag: 900, contract: '0x94d22CdD3229D7C9de1992c5846fA171950F286D', feed: '0x93A67D414896A280bF8FFB3b389fE3686E014fda', pace: 'tenMinutes' },
  { market: 'XRP 1h', asset: 'XRP', frame: '1h', seconds: 3600, maxLag: 1800, contract: '0xc97adb71bEBA9183d8E8Cd8652254Eaee67e82cd', feed: '0x93A67D414896A280bF8FFB3b389fE3686E014fda', pace: 'tenMinutes' },
  { market: 'ADA 5m', asset: 'ADA', frame: '5m', seconds: 300, maxLag: 900, contract: '0x56a5Ed211cC0D98207CDb27CB3653d129EB7e579', feed: '0xa767f745331D267c7751297D982b050c93985627', pace: 'tenMinutes' },
  { market: 'ADA 15m', asset: 'ADA', frame: '15m', seconds: 900, maxLag: 900, contract: '0x45De29a4F35dC0852157316c5aDEa361F4494570', feed: '0xa767f745331D267c7751297D982b050c93985627', pace: 'tenMinutes' },
  { market: 'ADA 30m', asset: 'ADA', frame: '30m', seconds: 1800, maxLag: 900, contract: '0x7EFa1d60482D5c1E931F8db714B1F4a41220e7B6', feed: '0xa767f745331D267c7751297D982b050c93985627', pace: 'tenMinutes' },
  { market: 'ADA 1h', asset: 'ADA', frame: '1h', seconds: 3600, maxLag: 1800, contract: '0xB59D85f847fe4771FFA15f8eb4701627617dFa89', feed: '0xa767f745331D267c7751297D982b050c93985627', pace: 'tenMinutes' },
  { market: 'LINK 5m', asset: 'LINK', frame: '5m', seconds: 300, maxLag: 900, contract: '0xaE2dd94982D4a9685D964B932E9002075112095B', feed: '0xca236E327F629f9Fc2c30A4E95775EbF0B89fac8', pace: 'tenMinutes' },
  { market: 'LINK 15m', asset: 'LINK', frame: '15m', seconds: 900, maxLag: 900, contract: '0x2ba01D3EE4043515C9C76a0aC31b915d22636641', feed: '0xca236E327F629f9Fc2c30A4E95775EbF0B89fac8', pace: 'tenMinutes' },
  { market: 'LINK 30m', asset: 'LINK', frame: '30m', seconds: 1800, maxLag: 900, contract: '0x8209A96E9fE0EEdB285EeDe200153950AB3981b1', feed: '0xca236E327F629f9Fc2c30A4E95775EbF0B89fac8', pace: 'tenMinutes' },
  { market: 'LINK 1h', asset: 'LINK', frame: '1h', seconds: 3600, maxLag: 1800, contract: '0x7FAbbbf255f4f56B9e89646F59476739191feA23', feed: '0xca236E327F629f9Fc2c30A4E95775EbF0B89fac8', pace: 'tenMinutes' },
  { market: 'DOT 5m', asset: 'DOT', frame: '5m', seconds: 300, maxLag: 900, contract: '0xaFC95802Bc20d55fe3e079f69C209AcE7990C670', feed: '0xC333eb0086309a16aa7c8308DfD32c8BBA0a2592', pace: 'tenMinutes' },
  { market: 'DOT 15m', asset: 'DOT', frame: '15m', seconds: 900, maxLag: 900, contract: '0xfaE91b6594F85cD39a4A1Bc9a8dc715c60bF69A9', feed: '0xC333eb0086309a16aa7c8308DfD32c8BBA0a2592', pace: 'tenMinutes' },
  { market: 'DOT 30m', asset: 'DOT', frame: '30m', seconds: 1800, maxLag: 900, contract: '0xE0Dc20A705733dD12535a24B97Ae28748fC9D2b8', feed: '0xC333eb0086309a16aa7c8308DfD32c8BBA0a2592', pace: 'tenMinutes' },
  { market: 'DOT 1h', asset: 'DOT', frame: '1h', seconds: 3600, maxLag: 1800, contract: '0x57C44Fa5fDFd401117D4C9EC71015168DD3dCa3C', feed: '0xC333eb0086309a16aa7c8308DfD32c8BBA0a2592', pace: 'tenMinutes' },
];
// The block of the first deployment: where the ticket ledger (keeper/shortpicks.mjs) starts reading mint logs. Set when
// the markets are created; while it is null the ledger starts about three hours before its first run.
export const SHORT_FROM = 137728412;
export const SHORT_ASSETS = [...new Set(SHORT.map((m) => m.asset))];
export const SHORT_FRAMES = ['5m', '15m', '30m', '1h'];
// Hourly markets of BTC, ETH and BNB (src/Rounds.sol, live since November 2026), for tables that show all four round lengths.
export const HOURLY = { BTC: '0x09A645aa6cc6b0eB320dCF3982bcaA6A22b32629', ETH: '0x8b998abA2BeeebF7ceBf565bC53BC575693c07a4', BNB: '0x66613fD9a2c70d4cB56D920bDd0D56bA95BD2736' };

const MC = '0xcA11bde05977b3631167028862bE2a173976CA11';
// One Multicall3 aggregate3 read: for every market currentRound() and totalSupply(). Returns the markets that answer,
// each with { round, tickets }. `ethCall(to, data)` must return the hex result of an eth_call, or null.
export async function liveShort(ethCall) {
  const w = (n) => BigInt(n).toString(16).padStart(64, '0');
  const calls = SHORT.flatMap((m) => [[m.contract, '0x8a19c8bc'], [m.contract, '0x18160ddd']]);
  let data = '0x82ad56cb' + w(32) + w(calls.length);
  const items = calls.map(([to, d]) => { const b = d.slice(2); return w(BigInt(to)) + w(1) + w(96) + w(b.length / 2) + b.padEnd(Math.ceil(b.length / 64) * 64, '0'); });
  let off = calls.length * 32; for (const it of items) { data += w(off); off += it.length / 2; }
  data += items.join('');
  const r = await ethCall(MC, data); if (!r || r.length < 130) return [];
  const h = r.slice(2); const word = (i) => h.slice(i * 2, i * 2 + 64); const n = Number(BigInt('0x' + word(32)));
  const res = [];
  for (let i = 0; i < n; i++) { const p = 64 + Number(BigInt('0x' + word(64 + i * 32))); const ok = BigInt('0x' + word(p)) === 1n; const len = Number(BigInt('0x' + word(p + 64))); res.push(ok && len >= 32 ? '0x' + h.slice((p + 96) * 2, (p + 96 + len) * 2) : null); }
  const live = [];
  SHORT.forEach((m, i) => { const cur = res[i * 2], sup = res[i * 2 + 1]; if (cur && sup) live.push({ ...m, round: Number(BigInt(cur)), tickets: Number(BigInt(sup)) }); });
  return live;
}

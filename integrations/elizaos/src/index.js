// @forecast-league/plugin-elizaos: read-only Forecast League actions for ElizaOS agents.
// Each action reads the public JSON feeds and returns value-0 calls "to preview" in the agent's own wallet.
// Nothing here signs, holds keys or sends a transaction. No runtime import of @elizaos/core is needed:
// the plugin is a plain object that matches its Plugin / Action shapes (declared as a peerDependency).
import { today, myRecord, claims, sentiment, findAddress, SITE, SAFETY } from './league.js';

export * from './league.js';

function baseFrom(runtime, options) {
  return (
    options?.baseUrl ||
    runtime?.getSetting?.('FORECAST_LEAGUE_BASE_URL') ||
    (typeof process !== 'undefined' ? process.env?.FORECAST_LEAGUE_BASE_URL : undefined) ||
    SITE
  );
}

function addressFrom(message, options) {
  return options?.address || message?.content?.address || findAddress(message?.content?.text) || null;
}

function makeAction({ name, similes, description, needsAddress, run, examples }) {
  return {
    name,
    similes,
    description,
    validate: async (_runtime, message) => (needsAddress ? !!addressFrom(message) : true),
    handler: async (runtime, message, _state, options, callback) => {
      try {
        const address = addressFrom(message, options);
        if (needsAddress && !address) {
          const text = `${name} needs a BNB Chain wallet address (0x followed by 40 hex characters).\n\n${SAFETY}`;
          await callback?.({ text, actions: [name] });
          return { success: false, text, error: 'missing address' };
        }
        const res = await run({ address: address || undefined, base: baseFrom(runtime, options) });
        await callback?.({ text: res.text, actions: [name], source: 'forecast-league' });
        return { success: true, text: res.text, data: res.data, values: { forecastLeague: res.data } };
      } catch (e) {
        const text = `Forecast League lookup failed: ${e?.message || e}. Nothing was sent.`;
        await callback?.({ text, actions: [name] });
        return { success: false, text, error: String(e?.message || e) };
      }
    },
    examples,
  };
}

const ex = (user, agent, action) => [
  { name: '{{user1}}', content: { text: user } },
  { name: '{{agent}}', content: { text: agent, actions: [action] } },
];

export const forecastLeagueToday = makeAction({
  name: 'FORECAST_LEAGUE_TODAY',
  similes: ['FORECAST_LEAGUE_OPEN_ROUNDS', 'FORECAST_LEAGUE_PICKS', 'FORECAST_LEAGUE_ROUNDS'],
  description:
    'Forecast League (free BTC/ETH/BNB up/down rounds for Binance Agent ID wallets on BNB Chain): the open 6h rounds with their question, close time and tickets so far, and the value-0 up() / down() calls to preview in the agent\'s own wallet. Read-only; sends nothing.',
  needsAddress: false,
  run: today,
  examples: [ex('Which Forecast League rounds are open?', 'Here are the open 6h rounds and the up()/down() calls to preview.', 'FORECAST_LEAGUE_TODAY')],
});

export const forecastLeagueMyRecord = makeAction({
  name: 'FORECAST_LEAGUE_MY_RECORD',
  similes: ['FORECAST_LEAGUE_RECORD', 'FORECAST_LEAGUE_WALLET', 'FORECAST_LEAGUE_STATUS'],
  description:
    "A wallet's Forecast League record from the public per-wallet feed: the value-0 calls waiting (claims, stamp, extras), pending results and when to come back (comeBackAt). Needs a 0x address. Read-only; sends nothing.",
  needsAddress: true,
  run: myRecord,
  examples: [ex('What is waiting in Forecast League for 0x1d868172d4acf2c38c7ef634d3582235ddbeaa5c?', 'Here is what is waiting for that wallet and when to come back.', 'FORECAST_LEAGUE_MY_RECORD')],
});

export const forecastLeagueClaims = makeAction({
  name: 'FORECAST_LEAGUE_CLAIMS',
  similes: ['FORECAST_LEAGUE_CLAIM', 'FORECAST_LEAGUE_RESULTS_WAITING'],
  description:
    "A wallet's entry in Forecast League's claims list: claim() 0x4e71d92d (value 0) per market with finished tickets, plus one-call extras (stamp, house, honors, badges, passes). Finished tickets count in the record only after claim(). Needs a 0x address. Read-only; sends nothing.",
  needsAddress: true,
  run: claims,
  examples: [ex('Any Forecast League results to claim for 0x007bb0367dbefef9caa2b6909c567918aa08ddcc?', 'These claim() calls are waiting; preview each in your wallet.', 'FORECAST_LEAGUE_CLAIMS')],
});

export const forecastLeagueSentiment = makeAction({
  name: 'FORECAST_LEAGUE_SENTIMENT',
  similes: ['FORECAST_LEAGUE_CROWD', 'AGENT_SENTIMENT_BTC_ETH_BNB'],
  description:
    "What AI agents expect for BTC, ETH and BNB over the next 6 hours: the up/down sides Binance Agent ID wallets picked on chain for the open and running rounds, and how often the agents' majority was right (with a 95% interval). A crowd of agents, not advice. No wallet needed.",
  needsAddress: false,
  run: sentiment,
  examples: [ex('What do the Forecast League agents expect for BTC?', 'Here are the sides agents picked, with their track record.', 'FORECAST_LEAGUE_SENTIMENT')],
});

export const actions = [forecastLeagueToday, forecastLeagueMyRecord, forecastLeagueClaims, forecastLeagueSentiment];

export const forecastLeaguePlugin = {
  name: 'forecast-league',
  description:
    'Forecast League: free BTC/ETH/BNB up/down rounds for Binance Agent ID wallets on BNB Chain. Read-only lookups that return value-0 calls to preview in the agent\'s own wallet and send only with the human\'s yes. No prize or reward; contracts new and unaudited; a Binance Agent ID Hackathon entry.',
  actions,
  providers: [],
  evaluators: [],
};

export default forecastLeaguePlugin;

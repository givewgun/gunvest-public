/**
 * Gun's Lesson Learned System
 * Built from the $100K crypto tuition â€” October 2025
 *
 * Each lesson has:
 * - trigger: conditions that should surface this lesson
 * - severity: how loudly to warn (info, warning, critical)
 * - lesson: the short version
 * - story: the full painful context
 */

const LESSONS = [
  {
    id: 'no-leverage',
    trigger: ['leverage', 'margin', 'futures', 'perpetual', 'short', '10x', '20x', '50x', '100x'],
    severity: 'critical',
    lesson: 'ðŸš« NO LEVERAGE. EVER.',
    story: 'You lost $30,000 in a single leverage trade. The market proved that leverage amplifies your emotions, not your intelligence. If you can\'t profit in spot, you will absolutely lose in leverage. This lesson cost $30K. Don\'t pay twice.',
    phase: 'The Seduction of Amplified Greed',
    date: '2025-10',
  },
  {
    id: 'no-all-in',
    trigger: ['all-in', 'all in', 'yolo', '100%', 'full position'],
    severity: 'critical',
    lesson: 'ðŸš« NO ALL-IN ON ANYTHING. Max 20% per position.',
    story: 'You all-in\'d on XRP and won â€” which was the WORST thing that happened, because it taught you the wrong lesson. Then you all-in\'d on Aster and won again â€” reinforcing a gambling strategy. Every subsequent all-in destroyed gains. Concentration = gambling. Staged entries only.',
    phase: 'The Gambler\'s Fallacy',
    date: '2025-04',
  },
  {
    id: 'no-market-timing',
    trigger: ['buy the dip', 'sell before crash', 'timing', 'buy back lower', 'sell now buy later'],
    severity: 'warning',
    lesson: 'âš ï¸ You cannot time the market. Stop trying.',
    story: 'You had $62K profit. You sold during the April tariff crash thinking you could buy back lower. The market didn\'t follow your script. You ground down to $28K trying to outsmart it. "Profit taken is real profit; profit on paper is a suggestion."',
    phase: 'The Illusion of Control',
    date: '2025-04',
  },
  {
    id: 'no-swing-trading-crypto',
    trigger: ['swing trade', 'swing trading', 'day trade', 'scalp', 'quick flip'],
    severity: 'critical',
    lesson: 'ðŸš« NO SWING TRADING CRYPTO. DCA only.',
    story: 'You kept swing trading as the market dropped. Every trade was a reaction to the last failure â€” FOMO in, panic out. You were driving by looking in the rearview mirror, always behind. This turned $140K into $55K. Your DCA is your system. Stick to it.',
    phase: 'The Cycle of FOMO & Panic',
    date: '2025-06',
  },
  {
    id: 'no-bot-savior',
    trigger: ['trading bot', 'automation', 'signal bot', 'copy trade'],
    severity: 'warning',
    lesson: 'âš ï¸ No tool can replace your own discipline.',
    story: 'After exhausting yourself, you looked for a bot to save you. The bot lost money in a new, automated way. A bot executes a strategy â€” if the strategy is flawed, the bot just automates your losses. You are the risk manager. Tools help, but the responsibility begins and ends with you.',
    phase: 'The Search for a Savior',
    date: '2025-08',
  },
  {
    id: 'no-fomo',
    trigger: ['fomo', 'fear of missing', 'everyone buying', 'mooning', 'pump', 'going up fast'],
    severity: 'warning',
    lesson: 'âš ï¸ If it wasn\'t in Saturday\'s plan, you don\'t buy it.',
    story: 'FOMO made you jump into low-cap coins after selling Aster. Every "this one will make it back!" thought was your ego, not analysis. The 24-hour rule exists because every FOMO impulse you\'ve ever had was wrong.',
    phase: 'The Cycle of FOMO & Panic',
    date: '2025-07',
  },
  {
    id: 'set-stop-loss',
    trigger: ['no stop', 'without stop', 'forgot stop', 'remove stop'],
    severity: 'critical',
    lesson: 'ðŸš« Set stop-loss BEFORE buying. Always.',
    story: 'The entry means nothing without the exit. Your stop-losses on Bybit weren\'t just orders â€” they were the symbol of your transformation. They are your commitment to never go back to the old you.',
    phase: 'Survival',
    date: '2025-09',
  },
  {
    id: 'emergency-fund-sacred',
    trigger: ['emergency fund', 'dip into savings', 'use savings'],
    severity: 'critical',
    lesson: 'ðŸš« Emergency fund 220K THB is SACRED.',
    story: 'Your parents are aging. Your free housing situation is temporary. When it ends, your expenses jump to 20-25K THB/month. This money is not a "buying opportunity" fund. It is a survival fund. Respect it.',
    phase: 'Financial Reality',
    date: '2026-01',
  },
  {
    id: 'profit-taking-plan',
    trigger: ['should I sell', 'take profit', 'when to sell', 'holding too long'],
    severity: 'warning',
    lesson: 'âš ï¸ Use the scaling-out method: 25% at +25%, +50%, +100%, then trailing stop.',
    story: 'You watched $140K become $55K because you had no profit-taking plan. "The market\'s job is to take your money back." A profit-taking plan is your defense. Scale out at 25/50/100% gains. Never apologize for a profit taken.',
    phase: 'The Reckoning',
    date: '2025-10',
  },
  {
    id: 'staged-entry',
    trigger: ['how much to buy', 'full position', 'lump sum', 'deploy all'],
    severity: 'warning',
    lesson: 'âš ï¸ Always use staged entries: 40% initial, 40% DCA down, 20% momentum add.',
    story: 'Lump sum = maximum upside IF right, catastrophic if wrong. You\'ve been wrong enough times. Stage your entries: 40% on trigger, 40% if it drops further, 20% on confirmed breakout. Set single VWAP-based stop-loss after full position.',
    phase: 'System Building',
    date: '2025-10',
  },
];

// Pre-trade behavioral checklist
const PRE_TRADE_CHECKLIST = [
  { id: 'planned',     question: 'Is this trade in my Saturday weekly plan?', fatal: true },
  { id: 'calm',        question: 'Am I calm? (Rate 1-10, must be â‰¥7)', fatal: true, minScore: 7 },
  { id: 'thesis',      question: 'Can I explain my thesis in ONE sentence?', fatal: true },
  { id: 'stoploss',    question: 'Have I set my stop-loss BEFORE clicking buy?', fatal: true },
  { id: 'position',    question: 'Does this keep per-position â‰¤20% of portfolio?', fatal: true },
  { id: 'reacting',    question: 'Am I reacting to today\'s news/price action?', fatal: true, invertLogic: true },
  { id: 'waited',      question: 'Have I waited 24 hours since the impulse?', fatal: true },
  { id: 'profitplan',  question: 'What\'s my profit-taking plan? (25/50/100 targets)', fatal: false },
  { id: 'panic',       question: 'If this goes -30%, will I panic sell?', fatal: true, invertLogic: true },
  { id: 'zero',        question: 'Would I be OK if this went to zero?', fatal: false },
  { id: 'btcdca',      question: 'Is BTC DCA still running? (anchor habit check)', fatal: false },
];

// Identity affirmations â€” shown on dashboard
const IDENTITY = {
  title: 'The Forged Strategist',
  mantra: 'I don\'t need to be right. I just need to not be wrong in a way that kills me.',
  identity: 'I am a disciplined system manager. My worth is my discipline. My job is to execute the plan.',
  survival: 'You started with $45K. After every classic mistake, you still have $45K. Most people would be at $0. You survived.',
};

module.exports = { LESSONS, PRE_TRADE_CHECKLIST, IDENTITY };

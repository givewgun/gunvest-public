const axios = require('axios');
const { getMarketOverview } = require('../market/priceService');
const cache = require('../../utils/cache');
const logger = require('../../utils/logger');

// ─────────────────────────────────────────────────────────────────────────────
// Macro Configuration & Thresholds
// ─────────────────────────────────────────────────────────────────────────────
// Centralizing these prevents contradictions between risk calculation and UI descriptions.
const RISK_LEVELS = {
  LOW: 'low',
  MODERATE: 'moderate',
  HIGH: 'high',
  EXTREME: 'extreme',
};

const THRESHOLDS = {
  VIX: { EXTREME: 30, HIGH: 22, MODERATE: 16, COMPLACENCY: 15 },
  TNX: { HIGH_RISK: 5.0, ATTRACTING: 4.5, ACCOMMODATIVE: 3.5 },
  SP500_PCT: { EXTREME_DROP: -3.0, RISK_OFF: -2.0, RISK_ON: 1.5 },
  DXY_PCT: { SHOCK: 1.0, STRONG: 0.5, WEAK: -0.5 },
  BTC_MA_DEV: { ELEVATED: 0.20, SUPPRESSED: -0.20 } // 20% above/below moving average
};

// ─────────────────────────────────────────────────────────────────────────────
// getMacroSnapshot
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Macro environment snapshot.
 *
 * Returns the shape Macro.jsx expects:
 * {
 * riskEnvironment: { level, description, signals },
 * indicators: { vix: { value, level }, yields: { ten_year } },
 * macroAnalysis: string,
 * timestamp
 * }
 */
async function getMacroSnapshot() {
  return cache.getOrFetch('macro:snapshot', async () => {
    const overview = await getMarketOverview();

    // 1. DANGEROUS FALLBACK FIX: Fail closed. 
    // If critical data is missing, throw an error to prevent blind DCA execution based on a "VIX = 0" assumption.
    if (overview.vix?.price === undefined || overview.treasury10y?.price === undefined) {
      throw new Error("Critical macro data (VIX/TNX) is missing. Halting risk assessment to prevent blind entries.");
    }

    const vix = overview.vix.price;
    const tnx = overview.treasury10y.price;
    const sp500ChangePct = overview.sp500?.changePct || 0;
    const dxyChangePct = overview.dxy?.changePct || 0;

    // Risk level: derived from VIX, TNX, S&P drops, AND DXY shocks
    const riskLevel = deriveRiskLevel(vix, tnx, sp500ChangePct, dxyChangePct);
    const { description, signals } = describeRisk(riskLevel, vix, tnx, sp500ChangePct, dxyChangePct);

    // VIX semantic label using centralized thresholds
    let vixLevel = 'Low';
    if (vix > THRESHOLDS.VIX.EXTREME) vixLevel = 'Extreme Fear';
    else if (vix > THRESHOLDS.VIX.HIGH) vixLevel = 'High';
    else if (vix > THRESHOLDS.VIX.MODERATE) vixLevel = 'Moderate';

    return {
      riskEnvironment: {
        level: riskLevel,
        description,
        signals,
      },
      indicators: {
        vix: { value: vix, level: vixLevel },
        yields: { ten_year: tnx },
      },
      macroAnalysis: buildMacroAnalysis(riskLevel, vix, tnx, overview),
      timestamp: new Date().toISOString(),
    };
  }, 180);
}

function deriveRiskLevel(vix, tnx, sp500ChangePct, dxyChangePct) {
  // EXTREME: VIX over 30 or S&P 500 dropping > 3%
  if (vix > THRESHOLDS.VIX.EXTREME || sp500ChangePct < THRESHOLDS.SP500_PCT.EXTREME_DROP) {
    return RISK_LEVELS.EXTREME;
  }
  
  // HIGH: VIX over 22, 10Y Yield over 5%, or a massive Dollar shock (> 1% in a day)
  if (vix > THRESHOLDS.VIX.HIGH || tnx > THRESHOLDS.TNX.HIGH_RISK || dxyChangePct > THRESHOLDS.DXY_PCT.SHOCK) {
    return RISK_LEVELS.HIGH;
  }
  
  // MODERATE: VIX over 16
  if (vix > THRESHOLDS.VIX.MODERATE) {
    return RISK_LEVELS.MODERATE;
  }
  
  return RISK_LEVELS.LOW;
}

function describeRisk(level, vix, tnx, sp500ChangePct, dxyChangePct) {
  const signalList = [];

  // VIX Signals
  if (vix > THRESHOLDS.VIX.EXTREME) signalList.push(`VIX ${vix.toFixed(1)} — extreme fear`);
  else if (vix > THRESHOLDS.VIX.HIGH) signalList.push(`VIX ${vix.toFixed(1)} — elevated`);
  else if (vix < THRESHOLDS.VIX.COMPLACENCY) signalList.push(`VIX ${vix.toFixed(1)} — complacency risk`);
  else signalList.push(`VIX ${vix.toFixed(1)} — normal`);

  // TNX Signals
  if (tnx > THRESHOLDS.TNX.HIGH_RISK) signalList.push(`10Y yield ${tnx.toFixed(2)}% — bonds competing heavily with equities`);
  else if (tnx < THRESHOLDS.TNX.ACCOMMODATIVE) signalList.push(`10Y yield ${tnx.toFixed(2)}% — accommodative`);

  // Equities Signals
  if (sp500ChangePct < THRESHOLDS.SP500_PCT.RISK_OFF) signalList.push(`S&P 500 ${sp500ChangePct.toFixed(1)}% today — risk-off`);
  else if (sp500ChangePct > THRESHOLDS.SP500_PCT.RISK_ON) signalList.push(`S&P 500 +${sp500ChangePct.toFixed(1)}% today — risk-on`);

  // DXY Signals
  if (dxyChangePct > THRESHOLDS.DXY_PCT.STRONG) signalList.push(`Strong USD (+${dxyChangePct.toFixed(1)}%) — headwind for risk assets`);
  else if (dxyChangePct < THRESHOLDS.DXY_PCT.WEAK) signalList.push(`Weak USD (${dxyChangePct.toFixed(1)}%) — tailwind for liquidity`);

  const descriptions = {
    [RISK_LEVELS.LOW]: 'Markets are calm. Execute plan as designed. Normal DCA schedule.',
    [RISK_LEVELS.MODERATE]: 'Elevated uncertainty. Stick to plan, avoid large new entries.',
    [RISK_LEVELS.HIGH]: 'High volatility. DCA only. No new large positions. Review stop-losses.',
    [RISK_LEVELS.EXTREME]: 'Extreme market stress. Capital preservation mode. No new entries.',
  };

  return { description: descriptions[level], signals: signalList };
}

function buildMacroAnalysis(level, vix, tnx, overview) {
  const parts = [
    `Current risk environment: ${level.toUpperCase()}.`,
    `VIX at ${vix.toFixed(1)} (${vix > THRESHOLDS.VIX.HIGH ? 'fear territory' : vix < THRESHOLDS.VIX.COMPLACENCY ? 'complacency zone' : 'normal range'}).`,
    `10Y Treasury at ${tnx.toFixed(2)}% — ${tnx > THRESHOLDS.TNX.ATTRACTING ? 'bonds are attracting capital from equities' : 'equity risk premium remains supportive'}.`,
  ];

  // 1. S&P 500 ANALYSIS
  const sp500 = overview.sp500;
  if (sp500?.price > 0) {
    const spPrice = sp500.price;
    const spChange = sp500.changePct || 0;
    const rangeHigh = sp500.fiftyTwoWeekHigh || 0;
    const rangeLow = sp500.fiftyTwoWeekLow || 0;

    let spNarrative = `S&P 500 is at ${spPrice.toLocaleString()} (${spChange >= 0 ? '+' : ''}${spChange.toFixed(2)}%).`;
    
    if (rangeHigh > 0 && rangeLow > 0) {
      const percentOfRange = ((spPrice - rangeLow) / (rangeHigh - rangeLow)) * 100;
      
      let trend = 'consolidating in mid-range';
      if (percentOfRange > 90) trend = 'testing yearly highs (overextended)';
      else if (percentOfRange < 20) trend = 'in a significant correction/oversold territory';
      
      spNarrative += ` The index is ${trend}, trading at ${percentOfRange.toFixed(0)}% of its yearly range.`;
    }
    parts.push(spNarrative);
  }

  // 2. BTC ANALYSIS
  const btc = overview.btc;
  const btcPrice = btc?.price || 0;

  if (btcPrice > 0) {
    const rangeHigh = btc.fiftyTwoWeekHigh || 0;
    const rangeLow = btc.fiftyTwoWeekLow || 0;
    
    let sentimentStr = "";
    if (rangeHigh > 0 && rangeLow > 0) {
      const percentOfRange = ((btcPrice - rangeLow) / (rangeHigh - rangeLow)) * 100;
      
      let relativePosition = "mid-range";
      if (percentOfRange > 85) relativePosition = "near yearly highs (heated)";
      else if (percentOfRange < 25) relativePosition = "near yearly lows (oversold)";
      
      sentimentStr = ` trading at ${percentOfRange.toFixed(0)}% of its 52-week range — ${relativePosition}.`;
    }
    parts.push(`BTC at $${btcPrice.toLocaleString()}${sentimentStr}`);
  }

  // 3. ACTIONABLE RECOMMENDATION
  const recommendation = {
    [RISK_LEVELS.LOW]: 'Conditions support executing your weekly plan. Normal position sizing.',
    [RISK_LEVELS.MODERATE]: 'Use staged entries only (40/40/20). Avoid FOMO.',
    [RISK_LEVELS.HIGH]: 'DCA mode only. No new large entries. Review all stop-losses.',
    [RISK_LEVELS.EXTREME]: `Do not add new positions. Protect capital. Wait for VIX to stabilize.`,
  };
  
  parts.push(recommendation[level]);

  return parts.join(' ');
}

// ─────────────────────────────────────────────────────────────────────────────
// getFedWatchData
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fed rate-cut probability data.
 *
 * Returns the shape Macro.jsx expects:
 * { probabilities: { cut, hold, hike }, analysis }
 *
 * Probabilities are in 0–1 range (frontend multiplies by 100 for bar width,
 * and fmtPct converts to percentage string).
 *
 * Data source: CME FedWatch via unofficial endpoint with mock fallback.
 */
async function getFedWatchData() {
  return cache.getOrFetch('macro:fedwatch', async () => {
    try {
      // CME publishes FOMC probabilities — attempt open endpoint
      const { data } = await axios.get(
        'https://www.cmegroup.com/CmeWS/mvc/MarketData/getFedWatchFomc',
        {
          timeout: 8000,
          headers: {
            'User-Agent': 'Mozilla/5.0',
            Accept: 'application/json',
          },
        }
      );

      // CME response shape varies; extract next-meeting probabilities if available
      if (data?.meetings?.length) {
        const nextMeeting = data.meetings[0];
        const probs = nextMeeting?.probabilities || [];
        if (probs.length >= 2) {
          const cut = (probs.find(p => p.changeLabel?.toLowerCase().includes('cut'))?.probability || 0) / 100;
          const hold = (probs.find(p => p.changeLabel?.toLowerCase().includes('hold') || p.changeLabel === '0')?.probability || 0) / 100;
          const hike = Math.max(0, 1 - cut - hold);
          return buildFedWatchResponse(cut, hold, hike);
        }
      }
    } catch (err) {
      logger.debug('CME FedWatch fetch failed, using fallback:', err);
    }

    return getMockFedWatch();
  }, 3600); // Fed Watch changes slowly — cache 1 hour
}

function buildFedWatchResponse(cut, hold, hike) {
  const dominant = cut > hold && cut > hike ? 'cut' : hike > hold ? 'hike' : 'hold';
  const analyses = {
    cut: `Market pricing in a ${(cut * 100).toFixed(0)}% probability of a rate cut. Dovish signal — supportive for growth equities.`,
    hold: `Market pricing in a ${(hold * 100).toFixed(0)}% probability of no change. Neutral — focus on earnings and macro data.`,
    hike: `Market pricing in a ${(hike * 100).toFixed(0)}% probability of a rate hike. Hawkish — headwind for high-multiple stocks.`,
  };
  return {
    probabilities: { cut, hold, hike },
    analysis: analyses[dominant],
  };
}

function getMockFedWatch() {
  // Reasonable static mock for when the CME endpoint is unavailable
  return {
    probabilities: { cut: 0.35, hold: 0.58, hike: 0.07 },
    analysis: 'Market pricing ~35% probability of a cut. Fed remains data-dependent. Watch CPI and jobs reports.',
  };
}

module.exports = { getMacroSnapshot, getFedWatchData };

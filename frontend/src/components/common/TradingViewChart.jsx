import { useEffect, useRef } from 'react';

// ─── Symbol resolution ────────────────────────────────────────────────────────

const MACRO_SYMBOLS = {
  VIX:    'CBOE:VIX',
  TNX:    'TVC:US10Y',
  DXY:    'TVC:DXY',
  SP500:  'SP:SPX',
  GOLD:   'TVC:GOLD',
  OIL:    'TVC:USOIL',
  BTC:    'COINBASE:BTCUSD',
  ETH:    'COINBASE:ETHUSD',
  NASDAQ: 'NASDAQ:NDX',
};

const CRYPTO_SYMBOLS = {
  BTC:   'COINBASE:BTCUSD',
  ETH:   'COINBASE:ETHUSD',
  SOL:   'COINBASE:SOLUSD',
  DOGE:  'BINANCE:DOGEUSDT',
  ADA:   'BINANCE:ADAUSDT',
  XRP:   'BINANCE:XRPUSDT',
  AVAX:  'BINANCE:AVAXUSDT',
  MATIC: 'BINANCE:MATICUSDT',
};

function getTvSymbol(ticker, assetType) {
  const t = ticker.toUpperCase();
  if (assetType === 'macro')  return MACRO_SYMBOLS[t] || t;
  if (assetType === 'crypto') return CRYPTO_SYMBOLS[t] || `BINANCE:${t}USDT`;
  return t;
}

// ─── Default studies: 20/50/100/200 EMA + RSI + MACD ─────────────────────────

const DEFAULT_STUDIES = [
  { id: 'EMA@tv-basicstudies', inputs: { length: 20 } },
  { id: 'EMA@tv-basicstudies', inputs: { length: 50 } },
  { id: 'EMA@tv-basicstudies', inputs: { length: 100 } },
  { id: 'EMA@tv-basicstudies', inputs: { length: 200 } },
  'RSI@tv-basicstudies',
  'MACD@tv-basicstudies',
];

// ─── Component ────────────────────────────────────────────────────────────────

/**
 * Embeds a TradingView Advanced Chart via the external-embedding widget.
 * Uses TradingView's free, no-login-required website embed method.
 *
 * Props:
 *   ticker    — symbol key (e.g. "AAPL", "BTC", "VIX")
 *   assetType — 'stock' | 'crypto' | 'macro'  (default: 'stock')
 *   height    — container height in px         (default: 500)
 */
export default function TradingViewChart({ ticker, assetType = 'stock', height = 500 }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Clear previous widget
    container.innerHTML = '';

    const symbol = getTvSymbol(ticker, assetType);

    // Inner div that the widget script targets
    const widgetDiv = document.createElement('div');
    widgetDiv.className = 'tradingview-widget-container__widget';
    widgetDiv.style.height = '100%';
    widgetDiv.style.width = '100%';
    container.appendChild(widgetDiv);

    // External-embedding script — free, no TradingView login required
    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.src =
      'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: false,
      width: '100%',
      height,
      symbol,
      interval: 'D',
      timezone: 'Etc/UTC',
      theme: 'dark',
      style: '1',
      locale: 'en',
      enable_publishing: false,
      withdateranges: true,
      hide_side_toolbar: false,
      allow_symbol_change: false,
      save_image: false,
      studies: DEFAULT_STUDIES,
    });
    container.appendChild(script);

    return () => {
      container.innerHTML = '';
    };
  }, [ticker, assetType]);

  return (
    <div
      ref={containerRef}
      className="tradingview-widget-container w-full rounded-lg overflow-hidden border border-gray-700/50 bg-[#131722]"
      style={{ height }}
    />
  );
}

import { useApi } from '@/hooks/useApi';
import { Loader, SentimentBar } from '@/components/common';
import { fmt, clrClass } from '@/utils/formatters';
import { useState } from 'react';
import clsx from 'clsx';

// Individual stock tickers
const STOCK_TICKERS = ['NVDA', 'MSFT', 'META', 'TSM', 'AVGO', 'AMZN', 'APP', 'PLTR'];

// Market/index proxies — SPY tracks S&P 500, QQQ tracks NASDAQ 100
const MARKET_TICKERS = ['SPY', 'QQQ', 'GLD', 'ARKK'];

// Simple horizontal bar gauge with arrow indicator (0-100 scale).
const FearGreedGauge = ({ value, label }) => {
  const v = Math.max(0, Math.min(100, value ?? 50));
  const pct = v; // 0–100 maps directly to 0–100%

  const color = v >= 60 ? '#10b981' : v >= 40 ? '#3b82f6' : v >= 25 ? '#f59e0b' : '#ef4444';

  return (
    <div className="w-full max-w-xs">
      {/* Score + label */}
      <div className="text-center mb-4">
        <div className="text-5xl font-bold" style={{ color }}>{Math.round(v)}</div>
        <div className="text-base font-semibold mt-1" style={{ color }}>{label}</div>
      </div>

      {/* Arrow indicator */}
      <div className="relative w-full mb-1" style={{ paddingLeft: `${pct}%` }}>
        <div
          className="w-0 h-0 -translate-x-1/2"
          style={{
            borderLeft: '6px solid transparent',
            borderRight: '6px solid transparent',
            borderTop: `8px solid ${color}`,
          }}
        />
      </div>

      {/* Color bar */}
      <div className="w-full h-4 rounded-full overflow-hidden flex">
        <div className="flex-none" style={{ width: '25%', background: '#ef4444' }} />
        <div className="flex-none" style={{ width: '20%', background: '#f59e0b' }} />
        <div className="flex-none" style={{ width: '10%', background: '#3b82f6' }} />
        <div className="flex-none" style={{ width: '20%', background: '#86efac' }} />
        <div className="flex-none" style={{ width: '25%', background: '#10b981' }} />
      </div>

      {/* Scale labels */}
      <div className="flex justify-between text-xs text-gray-500 mt-1">
        <span>0</span>
        <span>Extreme Fear</span>
        <span>50</span>
        <span>Extreme Greed</span>
        <span>100</span>
      </div>
    </div>
  );
};

const Sentiment = () => {
  const [selectedTicker, setSelectedTicker] = useState('SPY');
  const [activeGroup, setActiveGroup] = useState('market'); // 'stocks' | 'market'

  const allTickers = activeGroup === 'market' ? MARKET_TICKERS : STOCK_TICKERS;

  const { data: cryptoFearGreedData, loading: cryptoLoading } = useApi('/sentiment/crypto/fear-greed');
  const { data: stockFearGreedData, loading: stockFGLoading } = useApi('/sentiment/stock/fear-greed');
  const { data: tickerSentimentData, loading: tickerLoading } = useApi(
    selectedTicker ? `/sentiment/${selectedTicker}` : null
  );
  const { data: socialBuzzData, loading: socialLoading } = useApi(
    selectedTicker ? `/sentiment/social/${selectedTicker}` : null
  );

  const isLoading = cryptoLoading || stockFGLoading || tickerLoading || socialLoading;

  if (isLoading) return <Loader />;

  const formatDateTime = (datetime) => {
    if (!datetime) return '';
    const date = new Date(datetime);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const cryptoValue = cryptoFearGreedData?.value ?? 50;
  const cryptoLabel = cryptoFearGreedData?.label ?? 'Neutral';

  // Stock F&G from CNN; fall back to composite sentiment converted to 0-100
  const sentiment = tickerSentimentData || {};
  const stockFGValue = stockFearGreedData?.value ?? Math.round(((sentiment.composite ?? 0) + 1) / 2 * 100);
  const stockFGLabel = stockFearGreedData?.label ?? sentiment.label ?? 'Neutral';
  const stockFGSource = stockFearGreedData?.source ?? 'Estimated';

  const socialBuzz = socialBuzzData || {};

  const handleGroupSwitch = (group) => {
    setActiveGroup(group);
    setSelectedTicker(group === 'market' ? MARKET_TICKERS[0] : STOCK_TICKERS[0]);
  };

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-white p-6">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-4xl font-bold mb-8">Sentiment Analysis</h1>

        {/* Top Grid: Crypto F&G | Stock Market F&G */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">

          {/* Left: Crypto Fear & Greed */}
          <div className="card border border-[#1e2d45] p-8 flex flex-col items-center">
            <h2 className="text-xl font-bold mb-2">Crypto Fear & Greed</h2>
            <p className="text-xs text-gray-500 mb-6">Source: alternative.me</p>
            <FearGreedGauge value={cryptoValue} label={cryptoLabel} />

            {/* 7-day history */}
            {cryptoFearGreedData?.history?.length > 1 && (
              <div className="mt-6 w-full max-w-xs">
                <p className="text-xs text-gray-400 mb-2">7-Day History</p>
                <div className="flex gap-1 items-end h-10">
                  {cryptoFearGreedData.history.slice(0, 7).reverse().map((d, i) => {
                    const barColor = d.value >= 60 ? '#10b981' : d.value >= 40 ? '#3b82f6' : d.value >= 25 ? '#f59e0b' : '#ef4444';
                    return (
                      <div key={i} className="flex-1">
                        <div
                          className="w-full rounded-sm"
                          style={{
                            height: `${(d.value / 100) * 32 + 4}px`,
                            background: barColor,
                            opacity: 0.65 + i * 0.05,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right: Stock Market Fear & Greed (CNN) */}
          <div className="card border border-[#1e2d45] p-8 flex flex-col items-center">
            <h2 className="text-xl font-bold mb-2">Stock Market Fear & Greed</h2>
            <p className="text-xs text-gray-500 mb-6">
              Source: {stockFGSource}
              {stockFearGreedData?.source === 'CNN' ? ' · Updated daily' : ' · Estimated from sentiment signals'}
            </p>
            <FearGreedGauge value={stockFGValue} label={stockFGLabel} />

            {/* History if CNN returned it */}
            {stockFearGreedData?.history?.length > 1 && (
              <div className="mt-6 w-full max-w-xs">
                <p className="text-xs text-gray-400 mb-2">Recent History</p>
                <div className="flex gap-1 items-end h-10">
                  {stockFearGreedData.history.slice(0, 7).reverse().map((d, i) => {
                    const barColor = d.value >= 60 ? '#10b981' : d.value >= 40 ? '#3b82f6' : d.value >= 25 ? '#f59e0b' : '#ef4444';
                    return (
                      <div key={i} className="flex-1">
                        <div
                          className="w-full rounded-sm"
                          style={{
                            height: `${(d.value / 100) * 32 + 4}px`,
                            background: barColor,
                            opacity: 0.65 + i * 0.05,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Ticker Sentiment Detail */}
        <div className="card border border-[#1e2d45] p-8 mb-8">
          {/* Group switcher */}
          <div className="flex gap-2 mb-5">
            <button
              onClick={() => handleGroupSwitch('stocks')}
              className={clsx(
                'px-3 py-1 rounded text-sm font-medium transition-colors',
                activeGroup === 'stocks'
                  ? 'bg-[#3b82f6] text-white'
                  : 'bg-[#111827] text-gray-400 border border-[#1e2d45]'
              )}
            >
              Portfolio Stocks
            </button>
            <button
              onClick={() => handleGroupSwitch('market')}
              className={clsx(
                'px-3 py-1 rounded text-sm font-medium transition-colors',
                activeGroup === 'market'
                  ? 'bg-[#3b82f6] text-white'
                  : 'bg-[#111827] text-gray-400 border border-[#1e2d45]'
              )}
            >
              Market Indices
            </button>
          </div>

          <h2 className="text-xl font-bold mb-1">
            {activeGroup === 'market' ? 'Market Index Sentiment' : 'Stock Sentiment by Ticker'}
          </h2>
          {activeGroup === 'market' && (
            <p className="text-xs text-gray-500 mb-4">
              SPY = S&amp;P 500 proxy · QQQ = NASDAQ 100 proxy
            </p>
          )}

          {/* Ticker selector */}
          <div className="flex flex-wrap gap-2 mb-6 mt-3">
            {allTickers.map((ticker) => (
              <button
                key={ticker}
                onClick={() => setSelectedTicker(ticker)}
                className={clsx(
                  'px-3 py-1 rounded text-sm font-medium transition-colors',
                  selectedTicker === ticker
                    ? 'bg-[#3b82f6] text-white'
                    : 'bg-[#111827] text-gray-300 border border-[#1e2d45] hover:border-[#3b82f6]'
                )}
              >
                {ticker}
              </button>
            ))}
          </div>

          {/* Composite score */}
          <div className="text-center mb-6 py-3 bg-[#111827] rounded border border-[#1e2d45]">
            <div className="text-sm text-gray-400 mb-1">Composite Sentiment — {selectedTicker}</div>
            <div className={clsx('text-4xl font-bold', clrClass(sentiment.composite))}>
              {sentiment.composite != null ? fmt(sentiment.composite) : '—'}
            </div>
            {sentiment.label && (
              <div className="text-sm text-gray-500 mt-1">{sentiment.label}</div>
            )}
          </div>

          {/* Per-source bars */}
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-gray-400">Finnhub News <span className="text-gray-600 text-xs">(40%)</span></span>
                <span className={clsx('font-semibold', clrClass(sentiment.finnhub))}>
                  {sentiment.finnhub != null ? fmt(sentiment.finnhub) : '—'}
                </span>
              </div>
              <SentimentBar score={sentiment.finnhub ?? 0} />
            </div>

            <div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-gray-400">StockTwits <span className="text-gray-600 text-xs">(40%)</span></span>
                <span className={clsx('font-semibold', clrClass(sentiment.stocktwits))}>
                  {sentiment.stocktwits != null ? fmt(sentiment.stocktwits) : '—'}
                </span>
              </div>
              <SentimentBar score={sentiment.stocktwits ?? 0} />
            </div>

            <div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-gray-400">Reddit <span className="text-gray-600 text-xs">(20%)</span></span>
                <span className={clsx('font-semibold', clrClass(sentiment.reddit))}>
                  {sentiment.reddit != null ? fmt(sentiment.reddit) : '—'}
                </span>
              </div>
              <SentimentBar score={sentiment.reddit ?? 0} />
            </div>
          </div>
        </div>

        {/* Reddit Buzz */}
        <div className="card border border-[#1e2d45] p-6 mb-8">
          <div className="flex items-center gap-3 mb-6">
            <h2 className="text-xl font-bold">Reddit Buzz — {selectedTicker}</h2>
            <span className="text-xs text-orange-400 bg-orange-900/20 border border-orange-900/40 px-2 py-0.5 rounded">r/reddit</span>
            <span className="text-xs text-gray-500">sorted by upvotes · last 12h</span>
          </div>

          <div className="grid grid-cols-3 gap-4 mb-8">
            <div className="bg-[#111827] border border-[#1e2d45] rounded p-4 text-center">
              <div className="text-sm text-gray-400 mb-1">Bullish</div>
              <div className="text-3xl font-bold text-green-400">{socialBuzz.bullCount || 0}</div>
            </div>
            <div className="bg-[#111827] border border-[#1e2d45] rounded p-4 text-center">
              <div className="text-sm text-gray-400 mb-1">Bearish</div>
              <div className="text-3xl font-bold text-red-400">{socialBuzz.bearCount || 0}</div>
            </div>
            <div className="bg-[#111827] border border-[#1e2d45] rounded p-4 text-center">
              <div className="text-sm text-gray-400 mb-1">Total Posts</div>
              <div className="text-3xl font-bold text-blue-400">{socialBuzz.totalMessages || 0}</div>
            </div>
          </div>

          {socialBuzz.messages && socialBuzz.messages.length > 0 ? (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wide">Top Threads</h3>
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {socialBuzz.messages.slice(0, 10).map((msg, idx) => (
                  <div key={idx} className="bg-[#111827] border border-[#1e2d45] rounded p-3">
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs text-orange-400 shrink-0">{msg.subreddit || 'reddit'}</span>
                        <span className="text-xs text-gray-500">u/{msg.username}</span>
                      </div>
                      <span className={clsx(
                        'text-xs px-2 py-0.5 rounded shrink-0 ml-2',
                        msg.sentiment === 'bullish'
                          ? 'bg-green-900/30 text-green-400'
                          : msg.sentiment === 'bearish'
                          ? 'bg-red-900/30 text-red-400'
                          : 'bg-gray-900/30 text-gray-400'
                      )}>
                        {msg.sentiment}
                      </span>
                    </div>
                    <p className="text-sm text-gray-300 line-clamp-2 mb-2">{msg.body}</p>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 text-xs text-gray-500">
                        <span>▲ {msg.score ?? 0}</span>
                        <span>💬 {msg.numComments ?? 0}</span>
                        <span>{formatDateTime(msg.datetime)}</span>
                      </div>
                      {msg.url && (
                        <a
                          href={msg.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                        >
                          View on Reddit →
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              No recent Reddit threads for {selectedTicker}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Sentiment;

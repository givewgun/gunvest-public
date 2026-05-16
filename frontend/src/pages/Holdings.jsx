import { useState } from 'react';
import { useApi } from '@/hooks/useApi';
import { Loader, Badge, FinancialMetrics, TradingViewChart } from '@/components/common';
import { fmtUSD, fmtPct, fmtK, clrClass } from '@/utils/formatters';
import clsx from 'clsx';

const TABS = ['Chart', 'Financials', 'News', 'Sentiment'];

// ─── Expanded detail panel for a single holding ──────────────────────────────

function HoldingDetail({ ticker, assetType, activeTab, onTabChange }) {
  const isCrypto = assetType === 'crypto';

  const { data: fundamentals, loading: fundLoading } = useApi(
    activeTab === 'Financials' && !isCrypto ? `/stocks/${ticker}/fundamentals` : null
  );
  const { data: news, loading: newsLoading } = useApi(
    activeTab === 'News' ? `/news/${ticker}` : null
  );
  const { data: sentiment, loading: sentLoading } = useApi(
    activeTab === 'Sentiment' ? `/sentiment/${ticker}` : null
  );

  return (
    <div className="mt-4 border-t border-gray-800 pt-4">
      {/* Tab bar */}
      <div className="flex gap-1 mb-4">
        {TABS.map((tab) => {
          const disabled = tab === 'Financials' && isCrypto;
          return (
            <button
              key={tab}
              disabled={disabled}
              onClick={() => onTabChange(tab)}
              className={clsx(
                'px-3 py-1.5 text-xs rounded-md transition-colors',
                disabled && 'opacity-30 cursor-not-allowed',
                !disabled && activeTab === tab
                  ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40'
                  : !disabled && 'text-gray-500 hover:text-gray-300 hover:bg-gray-800'
              )}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      {activeTab === 'Chart' && (
        <TradingViewChart ticker={ticker} assetType={isCrypto ? 'crypto' : 'stock'} height={700} />
      )}

      {activeTab === 'Financials' && (
        <FinancialMetrics data={fundamentals} loading={fundLoading} />
      )}

      {activeTab === 'News' && (
        <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
          {newsLoading && <div className="text-sm text-gray-500 py-4 text-center">Loading news…</div>}
          {!newsLoading && news?.length === 0 && (
            <div className="text-sm text-gray-600 py-4 text-center">No recent news found</div>
          )}
          {!newsLoading && news?.map((article, i) => (
            <a
              key={i}
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block p-3 rounded-lg bg-gray-800/50 hover:bg-gray-800 transition-colors"
            >
              <p className="text-sm text-gray-200 font-medium leading-snug mb-1">
                {article.headline}
              </p>
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <span>{article.source}</span>
                <span>·</span>
                <span>{new Date(article.datetime).toLocaleDateString()}</span>
                {article.sentiment && (
                  <>
                    <span>·</span>
                    <span className={clsx(
                      article.sentiment === 'positive' ? 'text-emerald-400' :
                      article.sentiment === 'negative' ? 'text-red-400' : 'text-gray-400'
                    )}>
                      {article.sentiment}
                    </span>
                  </>
                )}
              </div>
            </a>
          ))}
        </div>
      )}

      {activeTab === 'Sentiment' && (
        <div>
          {sentLoading && <div className="text-sm text-gray-500 py-4 text-center">Loading sentiment…</div>}
          {!sentLoading && sentiment && (
            <div className="space-y-4">
              {/* Overall score */}
              <div className="flex items-center gap-4">
                <div className="text-4xl font-bold text-white">{sentiment.score ?? '—'}</div>
                <div>
                  <p className={clsx(
                    'text-lg font-semibold',
                    sentiment.label === 'Bullish' ? 'text-emerald-400' :
                    sentiment.label === 'Bearish' ? 'text-red-400' : 'text-yellow-400'
                  )}>
                    {sentiment.label ?? 'Neutral'}
                  </p>
                  <p className="text-xs text-gray-500">Composite sentiment score (0–100)</p>
                </div>
              </div>

              {/* Source breakdown */}
              {sentiment.sources && (
                <div className="grid grid-cols-2 gap-3">
                  {sentiment.sources.finnhub_recommendation && (
                    <div className="card p-3">
                      <p className="text-[11px] text-gray-500 uppercase mb-1">Analyst Rec.</p>
                      <p className="text-sm font-semibold text-white capitalize">
                        {sentiment.sources.finnhub_recommendation}
                      </p>
                    </div>
                  )}
                  {sentiment.sources.reddit_wsb?.mentions != null && (
                    <div className="card p-3">
                      <p className="text-[11px] text-gray-500 uppercase mb-1">Reddit Mentions</p>
                      <p className="text-sm font-semibold text-white">
                        {sentiment.sources.reddit_wsb.mentions}
                        <span className="text-xs text-gray-500 ml-1">
                          ({sentiment.sources.reddit_wsb.trend})
                        </span>
                      </p>
                    </div>
                  )}
                  {sentiment.sources.stocktwits?.bullish != null && (
                    <div className="card p-3">
                      <p className="text-[11px] text-gray-500 uppercase mb-1">StockTwits</p>
                      <p className="text-sm font-semibold">
                        <span className="text-emerald-400">{sentiment.sources.stocktwits.bullish}% bull</span>
                        {' / '}
                        <span className="text-red-400">{sentiment.sources.stocktwits.bearish}% bear</span>
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {!sentLoading && !sentiment && (
            <div className="text-sm text-gray-600 py-4 text-center">Sentiment unavailable</div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Holdings page ───────────────────────────────────────────────────────

export default function Holdings() {
  const { data: portfolio, loading } = useApi('/portfolio', 60000);
  const [expanded, setExpanded] = useState(null);   // ticker or null
  const [activeTab, setActiveTab] = useState({});    // { [ticker]: tabName }

  if (loading) return <Loader />;

  const positions = portfolio?.positions ?? [];

  const toggle = (ticker) => {
    if (expanded === ticker) {
      setExpanded(null);
    } else {
      setExpanded(ticker);
      setActiveTab((prev) => ({ ...prev, [ticker]: prev[ticker] ?? 'Chart' }));
    }
  };

  const handleTabChange = (ticker, tab) => {
    setActiveTab((prev) => ({ ...prev, [ticker]: tab }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Holdings</h1>
          <p className="mt-1 text-sm text-gray-400">
            {positions.length} positions · Total {fmtK(portfolio?.totalValue)}
          </p>
        </div>
        <div className="text-right">
          <p className={clsx('text-lg font-semibold', clrClass(portfolio?.unrealizedPLPct))}>
            {fmtPct(portfolio?.unrealizedPLPct)} unrealized
          </p>
          <p className="text-xs text-gray-500">
            Daily {fmtK(portfolio?.dailyPL)} ({fmtPct(portfolio?.dailyPLPct)})
          </p>
        </div>
      </div>

      {/* Position cards */}
      <div className="space-y-3">
        {positions.length === 0 && (
          <div className="card p-12 text-center text-gray-500">No holdings yet</div>
        )}

        {positions.map((pos) => {
          const isOpen = expanded === pos.ticker;
          const plPct = pos.plPct ?? 0;
          const dailyPct = pos.dailyPct ?? 0;

          return (
            <div
              key={pos.ticker}
              className={clsx(
                'card p-5 transition-colors',
                isOpen && 'border-blue-500/40'
              )}
            >
              {/* Main row */}
              <div className="flex items-center justify-between gap-4">
                {/* Left: ticker + badges */}
                <div className="flex items-center gap-3 min-w-0">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold text-white">{pos.ticker}</h2>
                      <Badge text={pos.asset_type} className="text-[10px] px-1.5 py-0.5" />
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {pos.shares} shares · avg {fmtUSD(pos.avgCost)}
                    </p>
                  </div>
                </div>

                {/* Middle: price + P/L */}
                <div className="hidden sm:flex items-center gap-8">
                  <div className="text-right">
                    <p className="text-base font-semibold text-white">{fmtUSD(pos.price)}</p>
                    <p className={clsx('text-xs', clrClass(dailyPct))}>
                      {fmtPct(dailyPct)} today
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={clsx('text-base font-semibold', clrClass(plPct))}>
                      {fmtPct(plPct)}
                    </p>
                    <p className={clsx('text-xs', clrClass(pos.pl))}>
                      {pos.pl >= 0 ? '+' : ''}{fmtK(pos.pl)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-300">{pos.weight?.toFixed(1)}%</p>
                    <p className="text-xs text-gray-500">weight</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-300">{fmtK(pos.value)}</p>
                    <p className="text-xs text-gray-500">value</p>
                  </div>
                </div>

                {/* Right: expand button */}
                <button
                  onClick={() => toggle(pos.ticker)}
                  className={clsx(
                    'btn flex-shrink-0 text-xs px-3 py-1.5',
                    isOpen ? 'btn-primary' : 'btn-ghost'
                  )}
                >
                  {isOpen ? 'Close' : 'Details'}
                </button>
              </div>

              {/* Mobile price row */}
              <div className="flex sm:hidden items-center justify-between mt-3 text-sm">
                <span className="text-white font-semibold">{fmtUSD(pos.price)}</span>
                <span className={clrClass(plPct)}>{fmtPct(plPct)}</span>
                <span className="text-gray-400">{pos.weight?.toFixed(1)}% weight</span>
              </div>

              {/* Health flags */}
              {(pos.trimHit || pos.nearTrim) && (
                <div className={clsx(
                  'mt-2 px-3 py-1.5 rounded text-xs font-medium',
                  pos.trimHit
                    ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                    : 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/30'
                )}>
                  {pos.trimHit
                    ? `TRIM TRIGGER HIT — consider selling 25% (trim at ${fmtUSD(pos.trimPrice)})`
                    : `Near trim target (${fmtUSD(pos.trimPrice)}) — +15% away`}
                </div>
              )}

              {/* Expanded detail panel */}
              {isOpen && (
                <HoldingDetail
                  ticker={pos.ticker}
                  assetType={pos.asset_type}
                  activeTab={activeTab[pos.ticker] ?? 'Financials'}
                  onTabChange={(tab) => handleTabChange(pos.ticker, tab)}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

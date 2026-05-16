import { useApi } from '@/hooks/useApi';
import { Loader, Badge, TradingViewChart } from '@/components/common';
import { fmtUSD, fmtPct, clrClass } from '@/utils/formatters';
import { useState, useRef, useEffect } from 'react';
import clsx from 'clsx';

// ─── Macro Gauge (pure display — no hooks) ──────────────────────────────────

const MacroGauge = ({
  title, value, unit = '', min, max, segments, zones,
  referenceLabel, referenceUrl, criteriaLabel, criteriaUrl, displayFn,
  tvSymbol, activeChart, onChartToggle,
}) => {
  const valid = value != null && !isNaN(value);
  const clampedValue = valid ? Math.max(min, Math.min(max, value)) : min;
  const pct = ((clampedValue - min) / (max - min)) * 100;
  const isActive = activeChart === tvSymbol;

  const currentSegment = valid
    ? segments.find(s => clampedValue <= s.upTo) || segments[segments.length - 1]
    : null;
  const currentColor = currentSegment?.color || '#6b7280';
  const displayValue = !valid ? '—' : displayFn ? displayFn(value) : `${value}${unit}`;

  return (
    <div className={clsx('card border p-4', isActive ? 'border-blue-500/40' : 'border-[#1e2d45]')}>
      {/* Header */}
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-sm text-gray-300">{title}</span>
          {/* ℹ info tooltip */}
          <div className="relative group">
            <span className="text-[10px] text-gray-500 border border-gray-600 rounded-full w-4 h-4 flex items-center justify-center cursor-help hover:border-gray-400 select-none leading-none">
              i
            </span>
            <div className="absolute left-0 top-5 z-50 hidden group-hover:flex flex-col w-72 bg-[#0f1929] border border-[#1e2d45] rounded-lg p-3 shadow-2xl text-xs">
              <div className="font-semibold text-white mb-2">Industry Standard Thresholds</div>
              <div className="space-y-1.5 mb-3">
                {zones.map((z, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className="text-gray-500 w-20 shrink-0 font-mono">{z.range}</span>
                    <span>
                      <span className="font-medium" style={{ color: z.color }}>{z.label}</span>
                      <span className="text-gray-400"> — {z.meaning}</span>
                    </span>
                  </div>
                ))}
              </div>
              <div className="border-t border-[#1e2d45] pt-2 mt-1 space-y-1">
                <div className="text-gray-500 uppercase tracking-wide text-[9px] font-semibold mb-1">References</div>
                <a
                  href={referenceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-blue-400 hover:text-blue-300 underline"
                >
                  {referenceLabel}
                </a>
                {criteriaUrl && (
                  <a
                    href={criteriaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-blue-400 hover:text-blue-300 underline"
                  >
                    {criteriaLabel}
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="text-lg font-bold tabular-nums" style={{ color: currentColor }}>
          {displayValue}
        </div>
      </div>

      {/* Zone label */}
      <div className="text-xs font-medium mb-2 h-4" style={{ color: currentColor }}>
        {currentSegment?.label || ''}
      </div>

      {/* Arrow indicator */}
      {valid && (
        <div className="relative w-full mb-1" style={{ paddingLeft: `${Math.max(1, Math.min(pct, 97))}%` }}>
          <div
            className="w-0 h-0 -translate-x-1/2"
            style={{
              borderLeft: '5px solid transparent',
              borderRight: '5px solid transparent',
              borderTop: `7px solid ${currentColor}`,
            }}
          />
        </div>
      )}

      {/* Color bar */}
      <div className="w-full h-3 rounded-full overflow-hidden flex">
        {segments.map((seg, i) => {
          const segMin = i === 0 ? min : segments[i - 1].upTo;
          const segWidth = ((seg.upTo - segMin) / (max - min)) * 100;
          return <div key={i} style={{ width: `${segWidth}%`, background: seg.color }} />;
        })}
      </div>

      {/* Scale labels + chart button */}
      <div className="flex justify-between items-center text-[10px] text-gray-600 mt-1">
        <span>{min}{unit}</span>
        {segments.slice(0, -1).map((seg, i) => (
          <span key={i}>{seg.upTo}{unit}</span>
        ))}
        <span>{max}{unit}+</span>
        {tvSymbol && (
          <button
            onClick={() => onChartToggle(tvSymbol)}
            className={clsx(
              'ml-2 text-[10px] border rounded px-1.5 py-0.5 transition-colors flex-shrink-0',
              isActive
                ? 'text-blue-300 border-blue-500/50 bg-blue-600/10'
                : 'text-gray-500 border-gray-700 hover:text-blue-400 hover:border-blue-500/50'
            )}
          >
            {isActive ? 'Viewing' : 'Chart'}
          </button>
        )}
      </div>
    </div>
  );
};

// ─── Gauge configs (industry-standard thresholds + official references) ───────

const GAUGE_SYMBOL_LABELS = {
  VIX:    'VIX — Fear Index',
  TNX:    '10Y Treasury Yield',
  DXY:    'DXY — Dollar Index',
  SP500:  'S&P 500',
  GOLD:   'Gold',
  OIL:    'Oil (Crude)',
  BTC:    'Bitcoin',
  ETH:    'Ethereum',
  NASDAQ: 'NASDAQ',
};

const VIX_CONFIG = {
  title: 'VIX — Fear Index',
  min: 0,
  max: 50,
  unit: '',
  segments: [
    { label: 'Complacency', color: '#f59e0b', upTo: 12 },
    { label: 'Normal Range', color: '#10b981', upTo: 20 },
    { label: 'Elevated Fear', color: '#f97316', upTo: 30 },
    { label: 'Extreme Fear', color: '#ef4444', upTo: 50 },
  ],
  zones: [
    { range: '< 12', label: 'Complacency', color: '#f59e0b', meaning: 'Markets overconfident; limited hedging — sudden reversals are common' },
    { range: '12 – 20', label: 'Normal', color: '#10b981', meaning: 'Historical average ~19. Healthy market environment.' },
    { range: '20 – 30', label: 'Elevated Fear', color: '#f97316', meaning: 'Uncertainty rising. Institutional hedging increasing.' },
    { range: '> 30', label: 'Extreme Fear', color: '#ef4444', meaning: 'Market stress. Historically signals near-term capitulation.' },
  ],
  referenceLabel: 'CBOE VIX Methodology',
  referenceUrl: 'https://www.cboe.com/tradable_products/vix/',
  criteriaLabel: 'Investopedia — Understanding VIX Levels',
  criteriaUrl: 'https://www.investopedia.com/terms/v/vix.asp',
  displayFn: v => v?.toFixed(1) ?? '—',
};

const TNX_CONFIG = {
  title: '10Y Treasury Yield',
  min: 0,
  max: 6,
  unit: '%',
  segments: [
    { label: 'Ultra-Low / Recession Signal', color: '#f59e0b', upTo: 2 },
    { label: 'Neutral — Supportive', color: '#10b981', upTo: 3.5 },
    { label: 'Elevated — Competing', color: '#f97316', upTo: 5 },
    { label: 'Restrictive', color: '#ef4444', upTo: 6 },
  ],
  zones: [
    { range: '< 2%', label: 'Ultra-Low', color: '#f59e0b', meaning: 'Flight to safety or Fed easing. Often signals recession risk.' },
    { range: '2 – 3.5%', label: 'Neutral', color: '#10b981', meaning: 'Historically supportive for equities. Balanced conditions.' },
    { range: '3.5 – 5%', label: 'Elevated', color: '#f97316', meaning: 'Bonds compete with equities. Watch valuation compression.' },
    { range: '> 5%', label: 'Restrictive', color: '#ef4444', meaning: 'Significant headwind. Capital shifts to fixed income.' },
  ],
  referenceLabel: 'US Treasury Yield Curve Data',
  referenceUrl: 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/',
  criteriaLabel: 'Investopedia — How Bond Yields Affect the Stock Market',
  criteriaUrl: 'https://www.investopedia.com/articles/investing/100913/explaining-inverted-yield-curve.asp',
  displayFn: v => v != null ? `${v.toFixed(2)}%` : '—',
};

const DXY_CONFIG = {
  title: 'DXY — Dollar Index',
  min: 80,
  max: 115,
  unit: '',
  segments: [
    { label: 'Weak USD — Tailwind', color: '#10b981', upTo: 92 },
    { label: 'Neutral', color: '#3b82f6', upTo: 100 },
    { label: 'Strong USD — Headwind', color: '#f97316', upTo: 107 },
    { label: 'Very Strong USD', color: '#ef4444', upTo: 115 },
  ],
  zones: [
    { range: '< 92', label: 'Weak USD', color: '#10b981', meaning: 'Tailwind for commodities, gold, emerging markets & risk assets.' },
    { range: '92 – 100', label: 'Neutral', color: '#3b82f6', meaning: 'Balanced. Limited currency headwinds or tailwinds.' },
    { range: '100 – 107', label: 'Strong USD', color: '#f97316', meaning: 'Headwind for multinationals, commodities, and EM currencies.' },
    { range: '> 107', label: 'Very Strong USD', color: '#ef4444', meaning: 'Significant USD strength. EM stress risk and commodity pressure.' },
  ],
  referenceLabel: 'ICE US Dollar Index',
  referenceUrl: 'https://www.theice.com/index/usd-dollar-index',
  criteriaLabel: 'Investopedia — US Dollar Index (DXY) Explained',
  criteriaUrl: 'https://www.investopedia.com/terms/u/usdx.asp',
  displayFn: v => v?.toFixed(2) ?? '—',
};

const SP500_CHANGE_CONFIG = {
  title: 'S&P 500 Daily Move',
  min: -5,
  max: 5,
  unit: '%',
  segments: [
    { label: 'Extreme Risk-Off', color: '#dc2626', upTo: -3 },
    { label: 'Risk-Off', color: '#ef4444', upTo: -1 },
    { label: 'Neutral', color: '#3b82f6', upTo: 1 },
    { label: 'Risk-On', color: '#86efac', upTo: 3 },
    { label: 'Strong Risk-On', color: '#10b981', upTo: 5 },
  ],
  zones: [
    { range: '< -3%', label: 'Extreme Risk-Off', color: '#dc2626', meaning: 'Major selloff. Market in fear mode. Avoid new entries.' },
    { range: '-3 to -1%', label: 'Risk-Off', color: '#ef4444', meaning: 'Bearish day. Risk assets under pressure.' },
    { range: '-1 to +1%', label: 'Neutral', color: '#3b82f6', meaning: 'Normal daily variance. No strong directional signal.' },
    { range: '+1 to +3%', label: 'Risk-On', color: '#86efac', meaning: 'Bullish day. Risk appetite healthy.' },
    { range: '> +3%', label: 'Strong Risk-On', color: '#10b981', meaning: 'Strong rally. Often follows oversold conditions or catalysts.' },
  ],
  referenceLabel: 'S&P Dow Jones Indices — S&P 500',
  referenceUrl: 'https://www.spglobal.com/spdji/en/indices/equity/sp-500/',
  criteriaLabel: 'SEC — Market-Wide Circuit Breaker Rules (halt at -7%, -13%, -20%)',
  criteriaUrl: 'https://www.sec.gov/investor/alerts/circuitbreakersbulletin.htm',
  displayFn: v => v != null ? `${v > 0 ? '+' : ''}${v.toFixed(2)}%` : '—',
};

// ─── Main Component ───────────────────────────────────────────────────────────

const Macro = () => {
  const { data: macroData, loading: macroLoading } = useApi('/macro');
  const { data: marketData, loading: marketLoading } = useApi('/market');
  const { data: fedWatchData, loading: fedWatchLoading } = useApi('/macro/fed-watch');

  // Single shared state: which symbol's chart is currently open (null = none)
  const [activeChart, setActiveChart] = useState(null);
  const chartPanelRef = useRef(null);

  const toggleChart = (symbol) =>
    setActiveChart(prev => (prev === symbol ? null : symbol));

  // Scroll to chart panel when a chart is opened
  useEffect(() => {
    if (activeChart && chartPanelRef.current) {
      chartPanelRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [activeChart]);

  if (macroLoading || marketLoading || fedWatchLoading) return <Loader />;

  const riskEnv = macroData?.riskEnvironment || {};
  const indicators = macroData?.indicators || {};
  const marketPrices = marketData || {};
  const fedWatch = fedWatchData || {};

  const getRiskColor = (level) => {
    const l = level?.toLowerCase() || '';
    if (l === 'low') return '#10b981';
    if (l === 'moderate') return '#f59e0b';
    if (l === 'high') return '#ef4444';
    if (l === 'extreme') return '#dc2626';
    return '#6b7280';
  };

  const getRiskBgClass = (level) => {
    const l = level?.toLowerCase() || '';
    if (l === 'low') return 'bg-green-900/20 border-green-700/50';
    if (l === 'moderate') return 'bg-yellow-900/20 border-yellow-700/50';
    if (l === 'high') return 'bg-red-900/20 border-red-700/50';
    if (l === 'extreme') return 'bg-red-950/30 border-red-700/50';
    return 'bg-gray-800/20 border-gray-700/50';
  };

  const getRiskIcon = (level) => {
    const l = level?.toLowerCase() || '';
    if (l === 'low') return '✓';
    if (l === 'moderate') return '⚠';
    if (l === 'high') return '⚠';
    if (l === 'extreme') return '☠';
    return '?';
  };

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-white p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <h1 className="text-4xl font-bold mb-8">Macro Environment</h1>

        {/* Risk Environment Card */}
        <div className={clsx('card border mb-8 p-6', getRiskBgClass(riskEnv.level))}>
          <div className="flex items-start gap-6">
            <div className="text-7xl font-bold leading-none" style={{ color: getRiskColor(riskEnv.level) }}>
              {getRiskIcon(riskEnv.level)}
            </div>
            <div className="flex-1">
              <div className="text-2xl font-bold mb-2">{riskEnv.level || 'Unknown'}</div>
              <p className="text-gray-400 mb-4">{riskEnv.description || 'No data available'}</p>
              {riskEnv.signals && riskEnv.signals.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {riskEnv.signals.map((signal, idx) => (
                    <Badge key={idx} label={signal} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── Macro Indicator Gauges ───────────────────────────────────────── */}
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-4">
            <h2 className="text-xl font-bold">Macro Indicator Gauges</h2>
            <span className="text-xs text-gray-500">Hover the i icon for industry-standard thresholds &amp; official sources</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <MacroGauge {...VIX_CONFIG}          value={indicators.vix?.value}         tvSymbol="VIX"   activeChart={activeChart} onChartToggle={toggleChart} />
            <MacroGauge {...TNX_CONFIG}          value={indicators.yields?.ten_year}   tvSymbol="TNX"   activeChart={activeChart} onChartToggle={toggleChart} />
            <MacroGauge {...DXY_CONFIG}          value={marketPrices.dxy?.price}       tvSymbol="DXY"   activeChart={activeChart} onChartToggle={toggleChart} />
            <MacroGauge {...SP500_CHANGE_CONFIG} value={marketPrices.sp500?.changePct} tvSymbol="SP500"  activeChart={activeChart} onChartToggle={toggleChart} />
          </div>
        </div>

        {/* Two Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Key Indicators */}
          <div className="card border border-[#1e2d45] p-6">
            <h2 className="text-xl font-bold mb-6">Key Indicators</h2>
            <div className="space-y-0">
              {[
                { key: 'GOLD',   label: 'Gold',     data: marketPrices.gold },
                { key: 'OIL',    label: 'Oil',      data: marketPrices.oil },
                { key: 'BTC',    label: 'Bitcoin',  data: marketPrices.btc },
                { key: 'ETH',    label: 'Ethereum', data: marketPrices.eth },
                { key: 'NASDAQ', label: 'NASDAQ',   data: marketPrices.nasdaq },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex justify-between items-center py-3 border-b border-[#1e2d45] last:border-b-0"
                >
                  <span className="text-gray-300">{item.label}</span>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="font-semibold">{fmtUSD(item.data?.price)}</div>
                      <div className={clrClass(item.data?.changePct, 'text-sm')}>
                        {fmtPct(item.data?.changePct)}
                      </div>
                    </div>
                    <button
                      onClick={() => toggleChart(item.key)}
                      className={clsx(
                        'text-[11px] border rounded px-2 py-0.5 transition-colors',
                        activeChart === item.key
                          ? 'text-blue-300 border-blue-500/50 bg-blue-600/10'
                          : 'text-gray-500 border-gray-700 hover:text-blue-400 hover:border-blue-500/50'
                      )}
                    >
                      {activeChart === item.key ? 'Viewing' : 'Chart'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Fed Watch & Analysis */}
          <div className="space-y-6">
            {/* Fed Watch Section */}
            <div className="card border border-[#1e2d45] p-6">
              <h2 className="text-xl font-bold mb-6">Fed Watch</h2>
              <div className="space-y-4 mb-6">
                {fedWatch.probabilities &&
                  Object.entries(fedWatch.probabilities).slice(0, 3).map(([key, value], idx) => (
                    <div key={idx}>
                      <div className="flex justify-between text-sm mb-2">
                        <span className="text-gray-400 capitalize">{key}</span>
                        <span className="font-semibold">{fmtPct(value)}</span>
                      </div>
                      <div className="w-full bg-[#0a0e1a] rounded-full h-2 border border-[#1e2d45]">
                        <div
                          className="bg-gradient-to-r from-[#3b82f6] to-[#8b5cf6] h-full rounded-full"
                          style={{ width: `${Math.min(value * 100, 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
              {fedWatch.analysis && <p className="text-sm text-gray-400">{fedWatch.analysis}</p>}
            </div>

            {/* Macro Analysis Box */}
            {macroData?.macroAnalysis && (
              <div className="card border border-[#1e2d45] p-6">
                <h3 className="font-bold mb-3">Macro Analysis</h3>
                <p className="text-sm text-gray-400 leading-relaxed">{macroData.macroAnalysis}</p>
              </div>
            )}
          </div>
        </div>

        {/* ── Dedicated full-width chart panel ─────────────────────────────── */}
        {activeChart && (
          <div ref={chartPanelRef} className="mt-8 card border border-blue-500/30 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-200">
                {GAUGE_SYMBOL_LABELS[activeChart] || activeChart}
              </h2>
              <button
                onClick={() => setActiveChart(null)}
                className="text-xs text-gray-400 hover:text-white border border-gray-600 hover:border-gray-400 rounded px-3 py-1 transition-colors"
              >
                Close
              </button>
            </div>
            <TradingViewChart ticker={activeChart} assetType="macro" height={600} />
          </div>
        )}
      </div>
    </div>
  );
};

export default Macro;

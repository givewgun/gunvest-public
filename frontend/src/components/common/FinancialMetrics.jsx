import { useState } from 'react';
import clsx from 'clsx';

// ─── Metric definitions ────────────────────────────────────────────────────
// Each entry: label, format fn, rating fn (returns 'good'|'neutral'|'caution'|null),
// criteria text, and optional reference URL.

const pct = (v) => (v == null ? '—' : (v * 100).toFixed(1) + '%');
const x = (v) => (v == null ? '—' : v.toFixed(1) + 'x');
const num = (v, d = 2) => (v == null ? '—' : Number(v).toLocaleString('en-US', { maximumFractionDigits: d }));
const large = (v) => {
  if (v == null) return '—';
  if (Math.abs(v) >= 1e12) return '$' + (v / 1e12).toFixed(2) + 'T';
  if (Math.abs(v) >= 1e9) return '$' + (v / 1e9).toFixed(1) + 'B';
  if (Math.abs(v) >= 1e6) return '$' + (v / 1e6).toFixed(0) + 'M';
  return '$' + v.toLocaleString();
};

const METRIC_DEFS = [
  {
    key: 'trailingPE',
    label: 'P/E (TTM)',
    format: x,
    rate: (v) => {
      if (v <= 0) return 'neutral';
      if (v < 15) return 'good';
      if (v < 30) return 'neutral';
      return 'caution';
    },
    criteria: '< 15: value territory · 15–30: fair · > 30: growth premium (may be rich)',
    ref: 'https://www.investopedia.com/terms/p/price-earningsratio.asp',
  },
  {
    key: 'forwardPE',
    label: 'Forward P/E',
    format: x,
    rate: (v) => {
      if (v <= 0) return 'neutral';
      if (v < 15) return 'good';
      if (v < 25) return 'neutral';
      return 'caution';
    },
    criteria: 'Based on next-12-month earnings estimates. Lower = cheaper relative to future growth.',
    ref: 'https://www.investopedia.com/terms/f/forwardpe.asp',
  },
  {
    key: 'pegRatio',
    label: 'PEG Ratio',
    format: x,
    rate: (v) => {
      if (v == null || v <= 0) return null;
      if (v < 1) return 'good';
      if (v < 2) return 'neutral';
      return 'caution';
    },
    criteria: '< 1: potentially undervalued · 1–2: fairly valued · > 2: expensive vs growth',
    ref: 'https://www.investopedia.com/terms/p/pegratio.asp',
  },
  {
    key: 'priceToSales',
    label: 'P/S Ratio',
    format: x,
    rate: (v) => {
      if (v == null) return null;
      if (v < 2) return 'good';
      if (v < 5) return 'neutral';
      return 'caution';
    },
    criteria: '< 2: attractive · 2–5: moderate · > 5: high (justified for high-growth)',
    ref: 'https://www.investopedia.com/terms/p/price-to-salesratio.asp',
  },
  {
    key: 'priceToBook',
    label: 'P/B Ratio',
    format: x,
    rate: (v) => {
      if (v == null) return null;
      if (v < 1) return 'good';
      if (v < 3) return 'neutral';
      return 'caution';
    },
    criteria: '< 1: below book value · 1–3: fair · > 3: premium (common for tech/high-ROE)',
    ref: 'https://www.investopedia.com/terms/p/price-to-bookratio.asp',
  },
  {
    key: 'evToEbitda',
    label: 'EV/EBITDA',
    format: x,
    rate: (v) => {
      if (v == null || v <= 0) return null;
      if (v < 10) return 'good';
      if (v < 20) return 'neutral';
      return 'caution';
    },
    criteria: '< 10: cheap · 10–20: fair · > 20: expensive (high for fast-growing companies)',
    ref: 'https://www.investopedia.com/terms/e/ev-ebitda.asp',
  },
  {
    key: 'profitMargins',
    label: 'Profit Margin',
    format: pct,
    rate: (v) => {
      if (v == null) return null;
      if (v > 0.2) return 'good';
      if (v > 0.05) return 'neutral';
      if (v < 0) return 'caution';
      return 'neutral';
    },
    criteria: '> 20%: excellent · 5–20%: healthy · < 5%: thin · negative: unprofitable',
    ref: 'https://www.investopedia.com/terms/p/profitmargin.asp',
  },
  {
    key: 'operatingMargins',
    label: 'Operating Margin',
    format: pct,
    rate: (v) => {
      if (v == null) return null;
      if (v > 0.15) return 'good';
      if (v > 0.05) return 'neutral';
      return 'caution';
    },
    criteria: '> 15%: strong · 5–15%: acceptable · < 5%: thin',
    ref: 'https://www.investopedia.com/terms/o/operatingmargin.asp',
  },
  {
    key: 'returnOnEquity',
    label: 'ROE',
    format: pct,
    rate: (v) => {
      if (v == null) return null;
      if (v > 0.2) return 'good';
      if (v > 0.1) return 'neutral';
      return 'caution';
    },
    criteria: '> 20%: excellent · 10–20%: good · < 10%: below average',
    ref: 'https://www.investopedia.com/terms/r/returnonequity.asp',
  },
  {
    key: 'revenueGrowth',
    label: 'Revenue Growth',
    format: pct,
    rate: (v) => {
      if (v == null) return null;
      if (v > 0.2) return 'good';
      if (v > 0.05) return 'neutral';
      if (v < 0) return 'caution';
      return 'neutral';
    },
    criteria: '> 20% YoY: high growth · 5–20%: healthy · < 5%: slow · negative: shrinking',
    ref: 'https://www.investopedia.com/terms/r/revenue.asp',
  },
  {
    key: 'earningsGrowth',
    label: 'Earnings Growth',
    format: pct,
    rate: (v) => {
      if (v == null) return null;
      if (v > 0.15) return 'good';
      if (v > 0) return 'neutral';
      return 'caution';
    },
    criteria: '> 15% YoY: strong · 0–15%: positive · negative: declining earnings',
    ref: 'https://www.investopedia.com/terms/e/eps.asp',
  },
  {
    key: 'debtToEquity',
    label: 'Debt / Equity',
    format: (v) => (v == null ? '—' : (v / 100).toFixed(2) + 'x'),
    rate: (v) => {
      if (v == null) return null;
      const ratio = v / 100;
      if (ratio < 0.5) return 'good';
      if (ratio < 1.5) return 'neutral';
      return 'caution';
    },
    criteria: '< 0.5x: low debt · 0.5–1.5x: moderate · > 1.5x: high leverage',
    ref: 'https://www.investopedia.com/terms/d/debtequityratio.asp',
  },
  {
    key: 'currentRatio',
    label: 'Current Ratio',
    format: x,
    rate: (v) => {
      if (v == null) return null;
      if (v > 2) return 'good';
      if (v >= 1) return 'neutral';
      return 'caution';
    },
    criteria: '> 2: strong liquidity · 1–2: adequate · < 1: may struggle to cover short-term debt',
    ref: 'https://www.investopedia.com/terms/c/currentratio.asp',
  },
  {
    key: 'beta',
    label: 'Beta',
    format: (v) => (v == null ? '—' : v.toFixed(2)),
    rate: (v) => {
      if (v == null) return null;
      if (v >= 0.8 && v <= 1.2) return 'neutral';
      if (v > 1.5) return 'caution';
      return 'neutral';
    },
    criteria: '~1.0: moves with market · > 1: more volatile · < 1: less volatile than market',
    ref: 'https://www.investopedia.com/terms/b/beta.asp',
  },
  {
    key: 'trailingEps',
    label: 'EPS (TTM)',
    format: (v) => (v == null ? '—' : '$' + v.toFixed(2)),
    rate: (v) => {
      if (v == null) return null;
      if (v > 0) return 'good';
      return 'caution';
    },
    criteria: 'Positive = profitable. Compare to peers and prior quarters for trend.',
    ref: 'https://www.investopedia.com/terms/e/eps.asp',
  },
  {
    key: 'totalRevenue',
    label: 'Revenue (TTM)',
    format: large,
    rate: () => null,
    criteria: 'Trailing 12-month total revenue.',
    ref: 'https://www.investopedia.com/terms/r/revenue.asp',
  },
  {
    key: 'freeCashflow',
    label: 'Free Cash Flow',
    format: large,
    rate: (v) => {
      if (v == null) return null;
      if (v > 0) return 'good';
      return 'caution';
    },
    criteria: 'Positive FCF = company generates cash after capex. Key for sustainability.',
    ref: 'https://www.investopedia.com/terms/f/freecashflow.asp',
  },
];

const RATING_STYLES = {
  good:    'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  neutral: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  caution: 'bg-red-500/20 text-red-400 border-red-500/30',
};

const RATING_DOT = {
  good:    'bg-emerald-400',
  neutral: 'bg-yellow-400',
  caution: 'bg-red-400',
};

function MetricRowWrapped({ def, value }) {
  const [showTip, setShowTip] = useState(false);
  const rating = value != null && def.rate ? def.rate(value) : null;
  const formatted = def.format(value);

  return (
    <div className="relative flex items-center justify-between py-2.5 border-b border-gray-800 last:border-0 gap-4">
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="text-sm text-gray-400 truncate">{def.label}</span>
        <button
          className="text-gray-600 hover:text-gray-300 flex-shrink-0 text-[11px] leading-none"
          onClick={() => setShowTip((p) => !p)}
        >
          ⓘ
        </button>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        {rating && (
          <span className={clsx('w-2 h-2 rounded-full flex-shrink-0', RATING_DOT[rating])} />
        )}
        <span className={clsx(
          'text-sm font-semibold px-2 py-0.5 rounded border',
          rating ? RATING_STYLES[rating] : 'text-gray-300 border-transparent'
        )}>
          {formatted}
        </span>
      </div>

      {showTip && (
        <div
          className="absolute right-0 top-full z-20 mt-1 p-3 bg-gray-900 border border-gray-700 rounded-lg shadow-xl text-xs text-gray-300 w-72"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="mb-1.5 leading-relaxed">{def.criteria}</p>
          {def.ref && (
            <a
              href={def.ref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-400 hover:underline"
            >
              Investopedia →
            </a>
          )}
          <button
            className="absolute top-1 right-2 text-gray-500 hover:text-gray-300"
            onClick={() => setShowTip(false)}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

export default function FinancialMetrics({ data, loading }) {
  if (loading) {
    return (
      <div className="py-6 text-center text-gray-500 text-sm">Loading financials…</div>
    );
  }

  if (!data || data.error) {
    return (
      <div className="py-4 text-center text-gray-600 text-sm">
        {data?.error ?? 'Financial data unavailable'}
      </div>
    );
  }

  // Group metrics
  const valuationKeys  = ['trailingPE', 'forwardPE', 'pegRatio', 'priceToSales', 'priceToBook', 'evToEbitda'];
  const qualityKeys    = ['profitMargins', 'operatingMargins', 'returnOnEquity', 'revenueGrowth', 'earningsGrowth'];
  const healthKeys     = ['debtToEquity', 'currentRatio', 'freeCashflow', 'beta'];
  const sizeKeys       = ['trailingEps', 'totalRevenue'];

  const renderGroup = (title, keys) => {
    const defs = keys.map(k => METRIC_DEFS.find(d => d.key === k)).filter(Boolean);
    return (
      <div>
        <p className="text-[11px] uppercase tracking-wider text-gray-600 mb-1 px-1">{title}</p>
        <div className="card p-0 overflow-hidden">
          {defs.map(def => (
            <div key={def.key} className="px-4">
              <MetricRowWrapped def={def} value={data[def.key]} />
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {data._partial && (
        <p className="text-xs text-yellow-600/80 bg-yellow-500/10 border border-yellow-500/20 rounded px-3 py-1.5">
          Limited data available — margins, growth & balance sheet require full Yahoo Finance access
        </p>
      )}
      {(data.sector || data.industry) && (
        <p className="text-xs text-gray-500">
          {[data.sector, data.industry].filter(Boolean).join(' · ')}
        </p>
      )}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-4">
          {renderGroup('Valuation', valuationKeys)}
          {renderGroup('Size', sizeKeys)}
        </div>
        <div className="space-y-4">
          {renderGroup('Quality & Growth', qualityKeys)}
          {renderGroup('Health & Risk', healthKeys)}
        </div>
      </div>
      <p className="text-[10px] text-gray-600 text-right">
        Click ⓘ on any metric for criteria & reference. Data via Yahoo Finance.
      </p>
    </div>
  );
}

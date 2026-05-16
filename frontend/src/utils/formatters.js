export const fmt = (n, d = 2) =>
  n == null ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export const fmtUSD = (n) => (n == null ? '—' : '$' + fmt(n, 2));

export const fmtPct = (n) =>
  n == null ? '—' : (n >= 0 ? '+' : '') + fmt(n, 2) + '%';

export const fmtK = (n) =>
  n >= 1e6 ? '$' + fmt(n / 1e6, 2) + 'M'
  : n >= 1e3 ? '$' + fmt(n / 1e3, 1) + 'K'
  : fmtUSD(n);

export const clr = (n) => (n >= 0 ? '#10b981' : '#ef4444');
export const clrClass = (n) => (n >= 0 ? 'text-emerald-400' : 'text-red-400');

export const CHART_COLORS = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#ec4899', '#f97316'];

import { useApi } from '@/hooks/useApi';
import { Loader, Badge } from '@/components/common';
import { fmtUSD } from '@/utils/formatters';
import clsx from 'clsx';

export default function Earnings() {
  const { data: earnings, loading } = useApi('/earnings');

  const getDaysDiff = (dateStr) => {
    const earningsDate = new Date(dateStr);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = Math.ceil((earningsDate - today) / (1000 * 60 * 60 * 24));
    return diff;
  };

  const getBorderColor = (daysUntil) => {
    if (daysUntil <= 7) return 'border-l-4 border-l-red-500';
    if (daysUntil <= 21) return 'border-l-4 border-l-yellow-500';
    return 'border-l-4 border-l-blue-500';
  };

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric'
    });
  };

  if (loading) return <Loader />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-white">Earnings Calendar</h1>
      </div>

      {/* Earnings Cards */}
      <div className="space-y-3">
        {earnings && earnings.length > 0 ? (
          earnings.map((item, idx) => {
            const daysUntil = getDaysDiff(item.date);

            return (
              <div
                key={idx}
                className={clsx(
                  'card p-6',
                  'flex items-center justify-between',
                  'hover:border-blue-500/50 transition-colors',
                  getBorderColor(daysUntil)
                )}
              >
                {/* Left: Days Until */}
                <div className="text-center min-w-fit pr-6">
                  <p className="text-3xl font-bold text-white">
                    {daysUntil}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {formatDate(item.date)}
                  </p>
                </div>

                {/* Center: Ticker & Details */}
                <div className="flex-1 px-6 border-l border-r border-gray-600">
                  <div className="flex items-center gap-4 mb-2">
                    <h2 className="text-2xl font-bold text-white">
                      {item.ticker}
                    </h2>
                    {item.inPortfolio && (
                      <Badge text="In Portfolio" />
                    )}
                  </div>
                  <div className="flex gap-4 text-sm text-gray-400">
                    <span className="capitalize">{item.timing}</span>
                    <span>•</span>
                    <span>{item.quarter}</span>
                  </div>
                </div>

                {/* Right: EPS Estimate */}
                <div className="text-right pl-6">
                  <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">
                    EPS Estimate
                  </p>
                  <p className="text-lg font-semibold text-white">
                    {fmtUSD(item.epsEstimate)}
                  </p>
                </div>
              </div>
            );
          })
        ) : (
          <div className="card p-12 text-center">
            <p className="text-gray-400">No upcoming earnings</p>
          </div>
        )}
      </div>
    </div>
  );
}

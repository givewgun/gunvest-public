import { useApi } from '@/hooks/useApi';
import { Loader, KpiCard, Badge, Modal } from '@/components/common';
import { fmt, fmtUSD, fmtPct, fmtK, clr, clrClass, CHART_COLORS } from '@/utils/formatters';
import { useState, useMemo } from 'react';
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import clsx from 'clsx';

const PORTFOLIO_TARGET = 1000000;

export default function Overview() {
  const { data: portfolio, loading: portfolioLoading, lastUpdated: portfolioUpdated } = useApi(
    '/portfolio',
    60000
  );
  const { data: health, loading: healthLoading } = useApi('/portfolio/health', 120000);
  const { data: history, loading: historyLoading } = useApi('/portfolio/history', 120000);
  const { data: market, loading: marketLoading } = useApi('/market', 120000);

  const allLoading = portfolioLoading || historyLoading || marketLoading;

  // Calculate metrics
  const metrics = useMemo(() => {
    if (!portfolio) return null;
    const remaining = Math.max(0, PORTFOLIO_TARGET - portfolio.totalValue);
    const progressPct = Math.min(100, (portfolio.totalValue / PORTFOLIO_TARGET) * 100);
    return {
      remaining,
      progressPct,
      unrealizedGain: portfolio.totalValue - portfolio.totalCost,
    };
  }, [portfolio]);

  // Prepare allocation data for pie chart
  const allocationData = useMemo(() => {
    if (!portfolio?.positions) return [];
    return portfolio.positions.map((pos) => ({
      name: pos.ticker,
      value: pos.value,
    }));
  }, [portfolio]);

  // Market grid data
  const marketRows = useMemo(() => {
    if (!market) return [];
    return [
      { label: 'S&P 500', ...market.sp500 },
      { label: 'NASDAQ', ...market.nasdaq },
      { label: 'VIX', ...market.vix },
      { label: 'Gold', ...market.gold },
      { label: 'Bitcoin', ...market.btc },
    ];
  }, [market]);

  const formatLastUpdated = (timestamp) => {
    if (!timestamp) return 'Never';
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    return date.toLocaleDateString();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Portfolio Command Center</h1>
          <p className="mt-1 text-sm text-gray-400">
            Last updated: {formatLastUpdated(portfolioUpdated)} | Target: {fmtUSD(PORTFOLIO_TARGET)}
          </p>
        </div>
      </div>

      {/* Alert Flags */}
      {health?.flags && health.flags.length > 0 && (
        <div className="space-y-2">
          {health.flags.map((flag, idx) => (
            <div
              key={idx}
              className={clsx(
                'px-4 py-3 rounded-lg border text-sm font-medium',
                flag.type === 'warning'
                  ? 'bg-red-950 border-red-700 text-red-200'
                  : flag.type === 'info'
                    ? 'bg-blue-950 border-blue-700 text-blue-200'
                    : 'bg-yellow-950 border-yellow-700 text-yellow-200'
              )}
            >
              {flag.message}
            </div>
          ))}
        </div>
      )}

      {/* KPI Cards Row */}
      {allLoading ? (
        <div className="flex justify-center py-8">
          <Loader />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              label="Total Portfolio"
              value={fmtUSD(portfolio?.totalValue || 0)}
              delta={portfolio?.dailyPLPct || 0}
              trend={portfolio?.dailyPL || 0 > 0 ? 'up' : 'down'}
            />
            <KpiCard
              label="Today's P/L"
              value={fmtUSD(portfolio?.dailyPL || 0)}
              delta={portfolio?.dailyPLPct || 0}
              trend={portfolio?.dailyPL || 0 > 0 ? 'up' : 'down'}
            />
            <KpiCard
              label="Unrealized Gain"
              value={fmtUSD(metrics?.unrealizedGain || 0)}
              delta={metrics?.unrealizedGain && portfolio?.totalCost ? (((metrics.unrealizedGain) / portfolio.totalCost) * 100).toFixed(2) : 0}
              trend={metrics?.unrealizedGain || 0 > 0 ? 'up' : 'down'}
            />
            <KpiCard
              label="To $1M Goal"
              value={fmtUSD(metrics?.remaining || 0)}
              delta={metrics?.progressPct?.toFixed(1) || 0}
              trend="neutral"
              info={`${metrics?.progressPct?.toFixed(1) || 0}% of target`}
            />
          </div>

          {/* Progress Bar to Target */}
          <div className="card">
            <div className="card-inner">
              <h3 className="text-sm font-semibold text-gray-300 mb-2">Progress to $1M</h3>
              <div className="relative h-3 bg-gray-800 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${metrics?.progressPct || 0}%`,
                    background: `linear-gradient(90deg, #3b82f6, #8b5cf6)`,
                  }}
                />
              </div>
              <div className="flex justify-between items-center mt-2">
                <span className="text-xs text-gray-400">
                  {fmtUSD(portfolio?.totalValue || 0)}
                </span>
                <span className="text-xs font-semibold text-blue-400">
                  {metrics?.progressPct?.toFixed(1) || 0}%
                </span>
                <span className="text-xs text-gray-400">{fmtUSD(PORTFOLIO_TARGET)}</span>
              </div>
            </div>
          </div>

          {/* Holdings & Allocation Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Holdings Table */}
            <div className="lg:col-span-2 card">
              <div className="card-inner">
                <h3 className="text-lg font-semibold text-white mb-4">Current Holdings</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-700">
                        <th className="text-left py-2 px-3 text-gray-400 font-medium">Ticker</th>
                        <th className="text-right py-2 px-3 text-gray-400 font-medium">Shares</th>
                        <th className="text-right py-2 px-3 text-gray-400 font-medium">Avg Cost</th>
                        <th className="text-right py-2 px-3 text-gray-400 font-medium">Price</th>
                        <th className="text-right py-2 px-3 text-gray-400 font-medium">Daily %</th>
                        <th className="text-right py-2 px-3 text-gray-400 font-medium">Value</th>
                        <th className="text-right py-2 px-3 text-gray-400 font-medium">P/L</th>
                      </tr>
                    </thead>
                    <tbody>
                      {portfolio?.positions && portfolio.positions.length > 0 ? (
                        portfolio.positions.map((pos) => (
                          <tr key={pos.ticker} className="border-b border-gray-800 hover:bg-gray-800/30">
                            <td className="py-3 px-3">
                              <span className="font-semibold text-white">{pos.ticker}</span>
                            </td>
                            <td className="text-right py-3 px-3 text-gray-300">
                              {fmt(pos.shares, 'number')}
                            </td>
                            <td className="text-right py-3 px-3 text-gray-300">
                              {fmtUSD(pos.avgCost)}
                            </td>
                            <td className="text-right py-3 px-3 text-gray-300">
                              {fmtUSD(pos.price)}
                            </td>
                            <td
                              className={clsx(
                                'text-right py-3 px-3 font-medium',
                                pos.dailyPct >= 0 ? 'text-green-400' : 'text-red-400'
                              )}
                            >
                              {fmtPct(pos.dailyPct)}
                            </td>
                            <td className="text-right py-3 px-3 text-white font-medium">
                              {fmtUSD(pos.value)}
                            </td>
                            <td
                              className={clsx(
                                'text-right py-3 px-3 font-medium',
                                pos.pl >= 0 ? 'text-green-400' : 'text-red-400'
                              )}
                            >
                              {fmtUSD(pos.pl)} ({fmtPct(pos.plPct)})
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="7" className="py-6 px-3 text-center text-gray-500">
                            No positions
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Right Column */}
            <div className="space-y-6">
              {/* Allocation Pie Chart */}
              <div className="card">
                <div className="card-inner">
                  <h3 className="text-lg font-semibold text-white mb-4">Allocation</h3>
                  {allocationData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={250}>
                      <PieChart>
                        <Pie
                          data={allocationData}
                          cx="50%"
                          cy="50%"
                          labelLine={false}
                          label={({ name, percent }) =>
                            `${name} ${(percent * 100).toFixed(0)}%`
                          }
                          outerRadius={70}
                          fill="#8884d8"
                          dataKey="value"
                        >
                          {allocationData.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={CHART_COLORS[index % CHART_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => fmtUSD(value)} />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-[250px] flex items-center justify-center text-gray-500">
                      No data
                    </div>
                  )}
                </div>
              </div>

              {/* Market Snapshot */}
              <div className="card">
                <div className="card-inner">
                  <h3 className="text-lg font-semibold text-white mb-4">Market</h3>
                  <div className="space-y-2">
                    {marketRows.map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between py-2 px-3 rounded hover:bg-gray-800/30"
                      >
                        <span className="text-sm text-gray-400">{row.label}</span>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-medium text-white">
                            {fmtUSD(row.price)}
                          </span>
                          <span
                            className={clsx(
                              'text-sm font-semibold',
                              row.changePct >= 0 ? 'text-green-400' : 'text-red-400'
                            )}
                          >
                            {fmtPct(row.changePct)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Portfolio Value History Chart */}
          {history && history.length > 0 && (
            <div className="card">
              <div className="card-inner">
                <h3 className="text-lg font-semibold text-white mb-4">Portfolio Value History</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={history}>
                    <defs>
                      <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e2d45" />
                    <XAxis
                      dataKey="date"
                      stroke="#6b7280"
                      tick={{ fontSize: 12 }}
                    />
                    <YAxis
                      stroke="#6b7280"
                      tick={{ fontSize: 12 }}
                      tickFormatter={(value) => fmtK(value)}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111827',
                        border: '1px solid #1e2d45',
                        borderRadius: '6px',
                      }}
                      formatter={(value) => fmtUSD(value)}
                      labelStyle={{ color: '#e5e7eb' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="totalValue"
                      stroke="#3b82f6"
                      fillOpacity={1}
                      fill="url(#colorValue)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

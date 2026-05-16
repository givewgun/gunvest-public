import { useState } from 'react';
import { useApi } from '@/hooks/useApi';
import { Loader } from '@/components/common';
import clsx from 'clsx';

const REC_STYLE = {
  BUY:  'bg-green-900/30 text-green-400 border border-green-900/50',
  SELL: 'bg-red-900/30 text-red-400 border border-red-900/50',
  HOLD: 'bg-yellow-900/30 text-yellow-400 border border-yellow-900/50',
};

const INVERSE_STYLE = {
  BUY:  'bg-green-500/20 text-green-300 border border-green-500/40 font-bold',
  SELL: 'bg-red-500/20 text-red-300 border border-red-500/40 font-bold',
  HOLD: 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 font-bold',
};

const Badge = ({ label, style }) => (
  <span className={clsx('px-2 py-0.5 rounded text-xs', style)}>{label}</span>
);

function sourceIcon(url) {
  if (!url) return '🔗';
  if (url.includes('youtube.com') || url.includes('youtu.be')) return '▶';
  if (url.includes('reddit.com')) return '🟠';
  if (url.includes('thestreet.com')) return '📰';
  return '🔗';
}

export default function InverseCramer() {
  const [filter, setFilter] = useState('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState(null);

  const { data, loading, refetch } = useApi('/cramer');

  const picks = (data?.picks || []).slice().sort((a, b) => {
    const da = a.episodeDate || a.fetchedAt || '';
    const db = b.episodeDate || b.fetchedAt || '';
    return db.localeCompare(da);
  });
  const stats = data?.stats || { BUY: 0, SELL: 0, HOLD: 0, total: 0 };

  const filtered = filter === 'ALL' ? picks : picks.filter(p => p.recommendation === filter);

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshMsg(null);
    try {
      const res = await fetch('/api/cramer/refresh', { method: 'POST' });
      const json = await res.json();
      setRefreshMsg(json.newPicks > 0
        ? `Fetched ${json.newPicks} new pick${json.newPicks !== 1 ? 's' : ''}`
        : 'No new picks found — try again later or check server logs'
      );
      refetch?.();
    } catch {
      setRefreshMsg('Refresh failed — check server logs');
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) return <Loader />;

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-white p-6">
      <div className="max-w-5xl mx-auto">

        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div>
            <h1 className="text-4xl font-bold flex items-center gap-3">
              Inverse Cramer
              <span className="text-2xl">📺</span>
            </h1>
            <p className="text-gray-500 text-sm mt-1">
              Jim Cramer says BUY → we say SELL. Sources: CNBC YouTube · Reddit · TheStreet
            </p>
          </div>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="px-4 py-2 rounded bg-accent text-black font-semibold text-sm hover:opacity-90 disabled:opacity-50 transition-opacity shrink-0 mt-1"
          >
            {refreshing ? 'Fetching...' : 'Refresh Now'}
          </button>
        </div>

        {/* Refresh message */}
        {refreshMsg && (
          <div className="mb-4 text-xs px-3 py-2 rounded bg-[#111827] border border-[#1e2d45] text-gray-400">
            {refreshMsg}
          </div>
        )}

        {/* Stats row */}
        <div className="grid grid-cols-4 gap-4 mb-6">
          {[
            { label: 'Total Picks', value: stats.total, color: 'text-white' },
            { label: 'Cramer BUYs → we SELL', value: stats.BUY, color: 'text-red-400' },
            { label: 'Cramer SELLs → we BUY', value: stats.SELL, color: 'text-green-400' },
            { label: 'HOLDs', value: stats.HOLD, color: 'text-yellow-400' },
          ].map(({ label, value, color }) => (
            <div key={label} className="card border border-[#1e2d45] p-4 text-center">
              <div className={clsx('text-3xl font-bold', color)}>{value}</div>
              <div className="text-xs text-gray-500 mt-1">{label}</div>
            </div>
          ))}
        </div>

        {/* Empty state */}
        {picks.length === 0 && (
          <div className="card border border-[#1e2d45] p-12 text-center text-gray-500">
            No picks yet — hit <strong className="text-white">Refresh Now</strong> to fetch from YouTube, Reddit &amp; TheStreet
          </div>
        )}

        {/* Filter tabs */}
        {picks.length > 0 && (
          <div className="flex gap-2 mb-4">
            {['ALL', 'BUY', 'SELL', 'HOLD'].map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={clsx(
                  'px-3 py-1 rounded text-sm font-medium transition-colors',
                  filter === f
                    ? 'bg-accent text-black'
                    : 'bg-[#111827] text-gray-400 border border-[#1e2d45] hover:text-white'
                )}
              >
                {f === 'ALL' ? `All (${picks.length})` : `Cramer ${f} (${stats[f]})`}
              </button>
            ))}
          </div>
        )}

        {/* Picks table */}
        {filtered.length > 0 && (
          <div className="card border border-[#1e2d45] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#1e2d45] text-gray-500 text-xs uppercase tracking-wide">
                    <th className="text-left px-4 py-3 w-20">Ticker</th>
                    <th className="text-left px-4 py-3 w-28">Cramer Says</th>
                    <th className="text-left px-4 py-3 w-28">Our Signal</th>
                    <th className="text-left px-4 py-3 w-24">Date</th>
                    <th className="text-left px-4 py-3">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2d45]">
                  {filtered.map((pick) => (
                    <tr key={pick.id} className="hover:bg-[#111827] transition-colors">
                      <td className="px-4 py-3 font-bold text-accent">{pick.ticker}</td>
                      <td className="px-4 py-3">
                        <Badge label={pick.recommendation} style={REC_STYLE[pick.recommendation]} />
                      </td>
                      <td className="px-4 py-3">
                        <Badge label={`↑ ${pick.inverse}`} style={INVERSE_STYLE[pick.inverse]} />
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                        {pick.episodeDate || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {pick.sourceUrl ? (
                          <a
                            href={pick.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1.5 text-blue-400 hover:text-blue-300 transition-colors group"
                          >
                            <span className="shrink-0">{sourceIcon(pick.sourceUrl)}</span>
                            <span className="truncate max-w-[280px] group-hover:underline" title={pick.sourceTitle}>
                              {pick.sourceTitle || pick.sourceUrl}
                            </span>
                          </a>
                        ) : (
                          <span className="text-gray-600">{pick.sourceTitle || '—'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <p className="text-xs text-gray-700 mt-6 text-center">
          Inverse Cramer is a meme strategy. Not financial advice. Sorted by newest episode date.
        </p>
      </div>
    </div>
  );
}

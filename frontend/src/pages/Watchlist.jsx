import { useState } from 'react';
import { useApi } from '@/hooks/useApi';
import { Loader, Badge, Modal, FinancialMetrics, TradingViewChart } from '@/components/common';
import { fmtUSD, fmtPct, clrClass } from '@/utils/formatters';
import clsx from 'clsx';

const CONVICTION_COLORS = {
  HIGH: 'bg-green-600/20 text-green-400 border-green-500/30',
  MEDIUM: 'bg-yellow-600/20 text-yellow-400 border-yellow-500/30',
  LOW: 'bg-red-600/20 text-red-400 border-red-500/30'
};

const CATEGORIES = [
  'AI', 'Semiconductor', 'Defense', 'Space', 'Robotics',
  'Cloud', 'Biotech', 'Crypto', 'Other'
];

const DETAIL_TABS = ['Chart', 'Financials', 'News'];

// ─── Expandable detail panel for a watchlist item ────────────────────────────

function WatchlistDetail({ ticker, activeTab, onTabChange }) {
  const { data: fundamentals, loading: fundLoading } = useApi(
    activeTab === 'Financials' ? `/stocks/${ticker}/fundamentals` : null
  );
  const { data: news, loading: newsLoading } = useApi(
    activeTab === 'News' ? `/news/${ticker}` : null
  );

  return (
    <div className="mt-4 border-t border-gray-800 pt-4">
      <div className="flex gap-1 mb-4">
        {DETAIL_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => onTabChange(tab)}
            className={clsx(
              'px-3 py-1.5 text-xs rounded-md transition-colors',
              activeTab === tab
                ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40'
                : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800'
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === 'Chart' && (
        <TradingViewChart ticker={ticker} assetType="stock" height={700} />
      )}

      {activeTab === 'Financials' && (
        <FinancialMetrics data={fundamentals} loading={fundLoading} />
      )}

      {activeTab === 'News' && (
        <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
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
    </div>
  );
}

// ─── Main Watchlist page ──────────────────────────────────────────────────────

export default function Watchlist() {
  const { data: watchlist, loading, refetch } = useApi('/watchlist');
  const [showModal, setShowModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [activeTab, setActiveTab] = useState({});
  const [formData, setFormData] = useState({
    ticker: '',
    thesis: '',
    conviction: 'MEDIUM',
    category: 'AI'
  });

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    try {
      await fetch('/api/watchlist/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      setFormData({ ticker: '', thesis: '', conviction: 'MEDIUM', category: 'AI' });
      setShowModal(false);
      refetch();
    } catch (error) {
      console.error('Failed to add ticker:', error);
    }
  };

  const handleDelete = async (ticker) => {
    try {
      await fetch(`/api/watchlist/db/${ticker}`, { method: 'DELETE' });
      setDeleteTarget(null);
      if (expanded === ticker) setExpanded(null);
      refetch();
    } catch (error) {
      console.error('Failed to delete ticker:', error);
    }
  };

  const toggle = (ticker) => {
    if (expanded === ticker) {
      setExpanded(null);
    } else {
      setExpanded(ticker);
      setActiveTab((prev) => ({ ...prev, [ticker]: prev[ticker] ?? 'Chart' }));
    }
  };

  if (loading) return <Loader />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-white">Watchlist</h1>
        <button onClick={() => setShowModal(true)} className="btn btn-primary">
          + Add Ticker
        </button>
      </div>

      {/* Watchlist Cards */}
      <div className="grid gap-4">
        {watchlist && watchlist.length > 0 ? (
          watchlist.map((item) => {
            const isOpen = expanded === item.ticker;
            return (
              <div
                key={item.ticker}
                className={clsx(
                  'card p-6 transition-colors',
                  isOpen && 'border-blue-500/40'
                )}
              >
                {/* Main row */}
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-4 mb-2">
                      <h2 className="text-2xl font-bold text-white">{item.ticker}</h2>
                      <Badge
                        text={item.conviction}
                        className={CONVICTION_COLORS[item.conviction]}
                      />
                      <Badge text={item.category} />
                    </div>
                    <p className="text-gray-400 text-sm">{item.thesis}</p>
                  </div>

                  <div className="flex items-center gap-4 ml-4 flex-shrink-0">
                    <div className="text-right">
                      <p className="text-xl font-semibold text-white">
                        {fmtUSD(item.currentPrice)}
                      </p>
                      <p className={clsx('text-sm font-medium', clrClass(item.changePct))}>
                        {fmtPct(item.changePct)}
                      </p>
                    </div>

                    <button
                      onClick={() => toggle(item.ticker)}
                      className={clsx(
                        'btn text-xs px-3 py-1.5',
                        isOpen ? 'btn-primary' : 'btn-ghost'
                      )}
                    >
                      {isOpen ? 'Close' : 'Details'}
                    </button>

                    <button
                      onClick={() => setDeleteTarget(item.ticker)}
                      className="btn btn-danger"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                {/* Expanded detail panel */}
                {isOpen && (
                  <WatchlistDetail
                    ticker={item.ticker}
                    activeTab={activeTab[item.ticker] ?? 'Financials'}
                    onTabChange={(tab) =>
                      setActiveTab((prev) => ({ ...prev, [item.ticker]: tab }))
                    }
                  />
                )}
              </div>
            );
          })
        ) : (
          <div className="card p-12 text-center">
            <p className="text-gray-400">No tickers in watchlist</p>
          </div>
        )}
      </div>

      {/* Add Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Add Ticker"
      >
        <form onSubmit={handleAddSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Ticker</label>
            <input
              type="text"
              className="input w-full"
              placeholder="NVDA"
              value={formData.ticker}
              onChange={(e) => setFormData({ ...formData, ticker: e.target.value.toUpperCase() })}
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Thesis</label>
            <textarea
              className="input w-full h-24"
              placeholder="Why are you watching this ticker?"
              value={formData.thesis}
              onChange={(e) => setFormData({ ...formData, thesis: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Conviction</label>
              <select
                className="input w-full"
                value={formData.conviction}
                onChange={(e) => setFormData({ ...formData, conviction: e.target.value })}
              >
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Category</label>
              <select
                className="input w-full"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <button type="submit" className="btn btn-primary flex-1">Add to Watchlist</button>
            <button type="button" onClick={() => setShowModal(false)} className="btn btn-ghost flex-1">Cancel</button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Remove Ticker"
      >
        <p className="text-gray-300 mb-6">
          Are you sure you want to remove <strong>{deleteTarget}</strong> from your watchlist?
        </p>
        <div className="flex gap-3">
          <button onClick={() => handleDelete(deleteTarget)} className="btn btn-danger flex-1">Remove</button>
          <button onClick={() => setDeleteTarget(null)} className="btn btn-ghost flex-1">Cancel</button>
        </div>
      </Modal>
    </div>
  );
}

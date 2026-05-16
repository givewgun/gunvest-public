import { useState, useCallback } from 'react';
import { useApi } from '@/hooks/useApi';
import { Loader } from '@/components/common';
import clsx from 'clsx';

// ─── Constants ───────────────────────────────────────────────────────────────

const SeverityColors = {
  critical: { bg: 'bg-red-950/40', border: 'border-red-700/60', text: 'text-red-400', dot: '#ef4444' },
  high:     { bg: 'bg-orange-950/30', border: 'border-orange-700/50', text: 'text-orange-400', dot: '#f97316' },
  medium:   { bg: 'bg-yellow-950/20', border: 'border-yellow-700/40', text: 'text-yellow-400', dot: '#eab308' },
  low:      { bg: 'bg-gray-800/20', border: 'border-gray-700/40', text: 'text-gray-400', dot: '#6b7280' },
};

const ThreatLevelConfig = {
  LOW:      { color: '#10b981', bg: 'bg-emerald-950/30', border: 'border-emerald-700/50', icon: '🟢' },
  ELEVATED: { color: '#eab308', bg: 'bg-yellow-950/30', border: 'border-yellow-700/50', icon: '🟡' },
  HIGH:     { color: '#f97316', bg: 'bg-orange-950/30', border: 'border-orange-700/50', icon: '🟠' },
  SEVERE:   { color: '#ef4444', bg: 'bg-red-950/30', border: 'border-red-700/50', icon: '🔴' },
  CRITICAL: { color: '#dc2626', bg: 'bg-red-950/50', border: 'border-red-700/70', icon: '⚫' },
};

const CategoryLabels = {
  us_executive: 'US Executive', us_military: 'US Military',
  us_diplomacy: 'US Diplomacy', us_legislative: 'US Legislative',
  conflict: 'Conflict', sanctions: 'Sanctions', trade: 'Trade',
  nuclear: 'Nuclear', terrorism: 'Terrorism', crisis: 'Crisis', general: 'General',
};

const RegionLabels = {
  us: { flag: '🇺🇸', name: 'United States' },
  middle_east: { flag: '🕌', name: 'Middle East' },
  europe: { flag: '🇪🇺', name: 'Europe' },
  asia_pacific: { flag: '🌏', name: 'Asia-Pacific' },
  global: { flag: '🌍', name: 'Global' },
};

const DirectionEmoji = { bearish: '📉', bullish: '📈', neutral: '📊' };

const Pages = [
  { key: 'overview',     label: 'Home',                icon: '🎯' },
  { key: 'trump',        label: 'Trump Watch',         icon: '🇺🇸' },
  { key: 'world',        label: 'World Events',        icon: '🌍' },
  { key: 'high-impact',  label: 'High Impact',         icon: '⚡' },
];

const TrumpSources = new Set(['truthSocial', 'trumpNews', 'whitehouse']);
const WorldSources = new Set(['aljazeera', 'bbc', 'npr', 'gdelt']);

// ─── Shared helpers ───────────────────────────────────────────────────────────

const timeAgo = (dateStr) => {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
};

const SourceLabel = {
  whitehouse: 'White House', pentagon: 'Pentagon', stateDept: 'State Dept',
  treasury: 'Treasury', congress: 'Congress', fedReserve: 'Fed Reserve',
  aljazeera: 'Al Jazeera', bbc: 'BBC', npr: 'NPR',
  gdelt: 'GDELT', truthSocial: 'Truth Social', trumpNews: 'Trump News',
};

// ─── Shared Components ────────────────────────────────────────────────────────

const SeverityBadge = ({ severity }) => {
  const cfg = SeverityColors[severity] || SeverityColors.low;
  return (
    <span className={clsx('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide border', cfg.bg, cfg.border, cfg.text)}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: cfg.dot }} />
      {severity}
    </span>
  );
};

const CategoryBadge = ({ category }) => (
  <span className="inline-block px-2 py-0.5 rounded text-[10px] font-medium bg-[#1e2d45]/60 text-gray-300 border border-[#1e2d45]">
    {CategoryLabels[category] || category}
  </span>
);

const ImpactBar = ({ score }) => {
  if (!score) return null;
  const color = score >= 7 ? '#ef4444' : score >= 4 ? '#f97316' : '#10b981';
  return (
    <div className="flex items-center gap-1.5">
      <div className="w-12 h-1.5 rounded-full bg-[#1e2d45] overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${(score / 10) * 100}%`, background: color }} />
      </div>
      <span className="text-[10px] font-bold" style={{ color }}>{score}/10</span>
    </div>
  );
};

const EventCard = ({ event, expanded, onToggle }) => {
  const cfg = SeverityColors[event.severity] || SeverityColors.low;
  return (
    <div
      className={clsx('border-l-[3px] rounded-r-lg px-4 py-3 cursor-pointer transition-colors hover:brightness-110', cfg.bg)}
      style={{ borderLeftColor: cfg.dot }}
      onClick={() => onToggle(event.id)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <SeverityBadge severity={event.severity} />
            <CategoryBadge category={event.category} />
            {event.impact && <ImpactBar score={event.impact.score} />}
          </div>
          <h3 className="text-sm font-medium text-gray-200 leading-snug">{event.title}</h3>
          <div className="flex items-center gap-2 mt-1.5 text-[10px] text-gray-500">
            <span>{SourceLabel[event.source] || event.source}</span>
            <span>·</span>
            <span>{timeAgo(event.publishedAt)}</span>
            {event.region && event.region !== 'global' && (
              <><span>·</span><span>{RegionLabels[event.region]?.name || event.region}</span></>
            )}
          </div>
        </div>
      </div>
      {expanded && (
        <div className="mt-3 pt-3 border-t border-[#1e2d45] space-y-2">
          {event.impact ? (
            <>
              <div className="flex items-center gap-4 text-xs">
                <span className="text-gray-500">Direction:</span>
                <span className="font-semibold">{DirectionEmoji[event.impact.marketDirection]} {event.impact.marketDirection}</span>
                <span className="text-gray-500">Horizon:</span>
                <span className="font-semibold text-gray-300">{event.impact.timeHorizon}</span>
              </div>
              {event.impact.affectedSectors?.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] text-gray-500">Sectors:</span>
                  {event.impact.affectedSectors.map(s => (
                    <span key={s} className="px-1.5 py-0.5 rounded text-[10px] bg-blue-900/30 text-blue-300 border border-blue-800/40">{s}</span>
                  ))}
                </div>
              )}
              {event.impact.affectedTickers?.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] text-gray-500">Tickers:</span>
                  {event.impact.affectedTickers.map(t => (
                    <span key={t} className="px-1.5 py-0.5 rounded text-[10px] bg-purple-900/30 text-purple-300 border border-purple-800/40 font-mono">{t}</span>
                  ))}
                </div>
              )}
              {event.impact.reasoning && <p className="text-xs text-gray-400 leading-relaxed">{event.impact.reasoning}</p>}
            </>
          ) : (
            event.summary && <p className="text-xs text-gray-400 leading-relaxed">{event.summary}</p>
          )}
          {event.sourceUrl && (
            <a href={event.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-block text-xs text-blue-400 hover:text-blue-300 underline">
              Read source ↗
            </a>
          )}
        </div>
      )}
    </div>
  );
};

const PAGE_SIZE = 15;

const EventFeed = ({ events, expandedId, onToggle, emptyMsg = 'No events. Click Refresh Feeds.' }) => {
  const [page, setPage] = useState(1);
  const total = events?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Reset to page 1 when the event list changes (tab switch / refresh)
  const listKey = total;
  useState(() => { setPage(1); }, [listKey]);

  const slice = (events || []).slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (total === 0) {
    return (
      <div className="card border border-[#1e2d45] p-12 text-center">
        <div className="text-3xl mb-2">📡</div>
        <div className="text-gray-400 text-sm">{emptyMsg}</div>
        <div className="text-xs text-gray-600 mt-1">Auto-refreshes every 5–15 min via cron jobs.</div>
      </div>
    );
  }

  return (
    <div>
      {/* Results info */}
      <div className="flex items-center justify-between mb-3 text-xs text-gray-500">
        <span>
          Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total} events
        </span>
        {totalPages > 1 && (
          <span>Page {page} / {totalPages}</span>
        )}
      </div>

      {/* Event cards */}
      <div className="space-y-2 mb-4">
        {slice.map(e => (
          <EventCard key={e.id} event={e} expanded={expandedId === e.id} onToggle={onToggle} />
        ))}
      </div>

      {/* Pagination controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-1 pt-2">
          <button
            onClick={() => setPage(1)}
            disabled={page === 1}
            className="px-2 py-1 rounded text-xs text-gray-500 hover:text-gray-300 hover:bg-[#1e2d45] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            «
          </button>
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-3 py-1 rounded text-xs text-gray-500 hover:text-gray-300 hover:bg-[#1e2d45] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            ‹ Prev
          </button>

          {/* Page number buttons — show up to 7 around current */}
          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter(n => n === 1 || n === totalPages || Math.abs(n - page) <= 2)
            .reduce((acc, n, idx, arr) => {
              if (idx > 0 && n - arr[idx - 1] > 1) acc.push('…');
              acc.push(n);
              return acc;
            }, [])
            .map((n, i) =>
              n === '…'
                ? <span key={`ellipsis-${i}`} className="px-1 text-xs text-gray-600">…</span>
                : (
                  <button
                    key={n}
                    onClick={() => setPage(n)}
                    className={clsx(
                      'w-8 h-7 rounded text-xs font-medium transition-colors',
                      page === n
                        ? 'bg-blue-600/30 text-blue-300 border border-blue-700/50'
                        : 'text-gray-500 hover:text-gray-300 hover:bg-[#1e2d45]'
                    )}
                  >
                    {n}
                  </button>
                )
            )
          }

          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-3 py-1 rounded text-xs text-gray-500 hover:text-gray-300 hover:bg-[#1e2d45] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Next ›
          </button>
          <button
            onClick={() => setPage(totalPages)}
            disabled={page === totalPages}
            className="px-2 py-1 rounded text-xs text-gray-500 hover:text-gray-300 hover:bg-[#1e2d45] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            »
          </button>
        </div>
      )}
    </div>
  );
};

// ─── Page: Home ──────────────────────────────────────────────────────────────

const OverviewPage = ({ threatLevel, stats, regions, allEvents, expandedId, onToggle }) => {
  const cfg = ThreatLevelConfig[threatLevel?.level] || ThreatLevelConfig.LOW;
  const [severity, setSeverity]     = useState(null);
  const [region, setRegion]         = useState(null);
  const [category, setCategory]     = useState(null);
  const [sourceGroup, setSourceGroup] = useState(null); // 'trump' | 'world' | 'high-impact'

  const filtered = (allEvents || []).filter(e => {
    if (severity && e.severity !== severity) return false;
    if (region && e.region !== region) return false;
    if (category && e.category !== category) return false;
    if (sourceGroup === 'trump' && !TrumpSources.has(e.source)) return false;
    if (sourceGroup === 'world' && !WorldSources.has(e.source)) return false;
    if (sourceGroup === 'high-impact' && !(e.impact?.score >= 7)) return false;
    return true;
  });

  const feedKey = `${severity}-${region}-${category}-${sourceGroup}`;
  const catMax  = Math.max(...(stats?.byCategory || []).map(c => c.count), 1);
  const sevMax  = Math.max(...(stats?.bySeverity  || []).map(s => s.count), 1);
  const anyFilter = severity || region || category || sourceGroup;

  const FilterBtn = ({ label, icon, isActive, onClick }) => (
    <button onClick={onClick}
      className={clsx('w-full flex items-center gap-2 px-2 py-1.5 rounded text-left transition-colors',
        isActive ? 'bg-blue-600/20 border border-blue-700/40' : 'hover:bg-[#1e2d45]/50'
      )}
    >
      {icon && <span className="text-sm w-5 shrink-0">{icon}</span>}
      <span className="text-[11px] text-gray-400 flex-1">{label}</span>
    </button>
  );

  return (
    <div className="flex gap-6 items-start">

      {/* ── Left: sticky filter panel ── */}
      <div className="w-[300px] shrink-0 self-start sticky top-6 space-y-3">

        {/* Threat Level */}
        <div className={clsx('card border p-4', cfg.bg, cfg.border)}>
          <div className="text-[10px] uppercase tracking-widest text-gray-500 mb-2">Global Threat Level</div>
          <div className="flex items-center gap-3">
            <span className="text-4xl leading-none">{cfg.icon}</span>
            <div>
              <div className="text-xl font-black tracking-wider" style={{ color: cfg.color }}>{threatLevel?.level || '—'}</div>
              <div className="text-[11px] text-gray-400 mt-0.5 leading-snug">{threatLevel?.description}</div>
            </div>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Today',       value: stats?.todayCount    ?? 0, color: 'text-blue-400' },
            { label: 'Crises',      value: stats?.activeCrises  ?? 0, color: stats?.activeCrises  > 0 ? 'text-red-400'    : 'text-gray-400' },
            { label: 'High Impact', value: stats?.highImpactCount ?? 0, color: stats?.highImpactCount > 0 ? 'text-orange-400' : 'text-gray-400' },
          ].map(({ label, value, color }) => (
            <div key={label} className="card border border-[#1e2d45] p-2.5 text-center">
              <div className={clsx('text-xl font-bold tabular-nums', color)}>{value}</div>
              <div className="text-[9px] text-gray-500 uppercase tracking-wide mt-0.5">{label}</div>
            </div>
          ))}
        </div>

        {/* Source Group filter */}
        <div className="card border border-[#1e2d45] p-3">
          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">Source Group</div>
          <div className="space-y-0.5">
            <FilterBtn label="Trump & White House" icon="🇺🇸" isActive={sourceGroup === 'trump'}       onClick={() => setSourceGroup(sourceGroup === 'trump'       ? null : 'trump')} />
            <FilterBtn label="World Events"        icon="🌍" isActive={sourceGroup === 'world'}       onClick={() => setSourceGroup(sourceGroup === 'world'       ? null : 'world')} />
            <FilterBtn label="High Impact (≥7)"   icon="⚡" isActive={sourceGroup === 'high-impact'} onClick={() => setSourceGroup(sourceGroup === 'high-impact' ? null : 'high-impact')} />
          </div>
        </div>

        {/* Region filter */}
        <div className="card border border-[#1e2d45] p-3">
          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">Region</div>
          <div className="space-y-0.5">
            {Object.entries(RegionLabels).map(([key, { flag, name }]) => {
              const d = regions?.find(r => r.region === key) || { total: 0, critical: 0, high: 0 };
              const dotColor = d.critical > 0 ? '#ef4444' : d.high > 0 ? '#f97316' : d.total > 0 ? '#3b82f6' : '#374151';
              return (
                <button key={key} onClick={() => setRegion(region === key ? null : key)}
                  className={clsx('w-full flex items-center gap-2 px-2 py-1.5 rounded text-left transition-colors',
                    region === key ? 'bg-blue-600/20 border border-blue-700/40' : 'hover:bg-[#1e2d45]/50'
                  )}
                >
                  <span className="text-sm w-5">{flag}</span>
                  <span className="text-[11px] text-gray-400 flex-1">{name}</span>
                  <div className="flex items-center gap-1 text-[10px]">
                    {d.critical > 0 && <span className="text-red-400">{d.critical}🔴</span>}
                    {d.high > 0 && <span className="text-orange-400">{d.high}🟠</span>}
                    <span className="font-bold tabular-nums" style={{ color: dotColor }}>{d.total}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Category filter — clickable bars */}
        <div className="card border border-[#1e2d45] p-3">
          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">Category</div>
          <div className="space-y-0.5">
            {(stats?.byCategory || []).map(({ category: cat, count }) => (
              <button key={cat} onClick={() => setCategory(category === cat ? null : cat)}
                className={clsx('w-full flex items-center gap-2 px-2 py-1.5 rounded transition-colors',
                  category === cat ? 'bg-blue-600/20 border border-blue-700/40' : 'hover:bg-[#1e2d45]/50'
                )}
              >
                <span className="text-[11px] text-gray-400 w-[88px] shrink-0 truncate text-left">{CategoryLabels[cat] || cat}</span>
                <div className="flex-1 h-1.5 rounded-full bg-[#1e2d45] overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-blue-400" style={{ width: `${(count / catMax) * 100}%` }} />
                </div>
                <span className="text-[11px] font-semibold text-gray-300 tabular-nums w-4 text-right">{count}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Severity filter — clickable bars */}
        <div className="card border border-[#1e2d45] p-3">
          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">Severity</div>
          <div className="space-y-0.5">
            {(stats?.bySeverity || []).map(({ severity: sev, count }) => {
              const c = SeverityColors[sev] || SeverityColors.low;
              return (
                <button key={sev} onClick={() => setSeverity(severity === sev ? null : sev)}
                  className={clsx('w-full flex items-center gap-2 px-2 py-1.5 rounded transition-colors',
                    severity === sev ? 'bg-blue-600/20 border border-blue-700/40' : 'hover:bg-[#1e2d45]/50'
                  )}
                >
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: c.dot }} />
                  <span className="text-[11px] text-gray-400 capitalize w-12">{sev}</span>
                  <div className="flex-1 h-1.5 rounded-full bg-[#1e2d45] overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${(count / sevMax) * 100}%`, background: c.dot }} />
                  </div>
                  <span className="text-[11px] font-semibold text-gray-300 tabular-nums w-4 text-right">{count}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Right: filterable paginated feed ── */}
      <div className="flex-1 min-w-0">
        {/* Active filter chips */}
        <div className="flex flex-wrap items-center gap-2 mb-3 min-h-[26px]">
          <span className="text-xs text-gray-500">
            {filtered.length} event{filtered.length !== 1 ? 's' : ''}
            {anyFilter ? ' — filtered' : ''}
          </span>
          {sourceGroup && (
            <button onClick={() => setSourceGroup(null)} className="px-2 py-0.5 rounded-full text-[10px] bg-blue-900/30 text-blue-300 border border-blue-700/40 hover:opacity-80">
              {sourceGroup === 'trump' ? '🇺🇸 Trump' : sourceGroup === 'world' ? '🌍 World' : '⚡ High Impact'} ✕
            </button>
          )}
          {region && (
            <button onClick={() => setRegion(null)} className="px-2 py-0.5 rounded-full text-[10px] bg-blue-900/30 text-blue-300 border border-blue-700/40 hover:opacity-80">
              {RegionLabels[region]?.flag} {RegionLabels[region]?.name} ✕
            </button>
          )}
          {category && (
            <button onClick={() => setCategory(null)} className="px-2 py-0.5 rounded-full text-[10px] bg-blue-900/30 text-blue-300 border border-blue-700/40 hover:opacity-80">
              {CategoryLabels[category] || category} ✕
            </button>
          )}
          {severity && (
            <button onClick={() => setSeverity(null)} className="px-2 py-0.5 rounded-full text-[10px] bg-blue-900/30 text-blue-300 border border-blue-700/40 hover:opacity-80">
              {severity} ✕
            </button>
          )}
          {anyFilter && (
            <button onClick={() => { setSeverity(null); setRegion(null); setCategory(null); setSourceGroup(null); }}
              className="text-[10px] text-gray-500 hover:text-gray-300 underline">
              Clear all
            </button>
          )}
        </div>
        <EventFeed key={feedKey} events={filtered} expandedId={expandedId} onToggle={onToggle} emptyMsg="No events match this filter." />
      </div>
    </div>
  );
};

// ─── Page: Trump Watch ────────────────────────────────────────────────────────

const TrumpPage = ({ events, expandedId, onToggle }) => (
  <div className="space-y-4">
    <div className="card border border-orange-700/30 bg-orange-950/10 p-4">
      <div className="flex items-start gap-3">
        <span className="text-3xl">🇺🇸</span>
        <div>
          <div className="text-base font-bold text-orange-300">Trump & White House Monitor</div>
          <div className="text-xs text-gray-400 mt-1">
            Real-time monitoring of Truth Social posts, White House statements, executive orders,
            and Trump-related news. Market-sensitive — moves stocks and crypto.
          </div>
          <div className="flex gap-3 mt-2 text-[10px] text-gray-500">
            <span>Sources: Truth Social · White House · trumpstruth.org · Google News</span>
          </div>
        </div>
      </div>
    </div>
    <EventFeed events={events} expandedId={expandedId} onToggle={onToggle} emptyMsg="No Trump/White House posts yet. Click Refresh Feeds." />
  </div>
);

// ─── Page: World Events ───────────────────────────────────────────────────────

const WorldPage = ({ events, expandedId, onToggle }) => {
  const [severity, setSeverity] = useState(null);
  const [region, setRegion] = useState(null);

  const filtered = (events || []).filter(e => {
    if (severity && e.severity !== severity) return false;
    if (region && e.region !== region) return false;
    return true;
  });

  // key trick: changing key resets EventFeed's internal page state
  const feedKey = `${severity}-${region}`;

  const severities = ['critical', 'high', 'medium', 'low'];

  return (
    <div className="space-y-4">
      {/* Filter bar */}
      <div className="card border border-[#1e2d45] p-4">
        <div className="flex flex-wrap gap-4 items-center text-xs">
          <div className="flex items-center gap-1">
            <span className="text-gray-500 mr-1">Severity:</span>
            <button onClick={() => setSeverity(null)} className={clsx('px-2 py-1 rounded transition-colors', !severity ? 'bg-blue-600/30 text-blue-300 border border-blue-700/50' : 'text-gray-500 hover:text-gray-300')}>All</button>
            {severities.map(s => (
              <button key={s} onClick={() => setSeverity(s === severity ? null : s)}
                className={clsx('px-2 py-1 rounded capitalize transition-colors', severity === s ? 'bg-blue-600/30 text-blue-300 border border-blue-700/50' : 'text-gray-500 hover:text-gray-300')}
              >{s}</button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <span className="text-gray-500 mr-1">Region:</span>
            <button onClick={() => setRegion(null)} className={clsx('px-2 py-1 rounded transition-colors', !region ? 'bg-blue-600/30 text-blue-300 border border-blue-700/50' : 'text-gray-500 hover:text-gray-300')}>All</button>
            {Object.entries(RegionLabels).map(([key, { flag, name }]) => (
              <button key={key} onClick={() => setRegion(key === region ? null : key)}
                className={clsx('px-2 py-1 rounded transition-colors', region === key ? 'bg-blue-600/30 text-blue-300 border border-blue-700/50' : 'text-gray-500 hover:text-gray-300')}
              >{flag} {name}</button>
            ))}
          </div>
        </div>
        <div className="text-[10px] text-gray-600 mt-2">
          Showing {filtered.length} of {events?.length ?? 0} events · Sources: Al Jazeera · BBC · NPR · GDELT
        </div>
      </div>

      <EventFeed key={feedKey} events={filtered} expandedId={expandedId} onToggle={onToggle} emptyMsg="No world events found with current filters." />
    </div>
  );
};

// ─── Page: High Impact ────────────────────────────────────────────────────────

const HighImpactPage = ({ events, expandedId, onToggle }) => (
  <div className="space-y-4">
    <div className="card border border-red-700/30 bg-red-950/10 p-4">
      <div className="flex items-start gap-3">
        <span className="text-3xl">⚡</span>
        <div>
          <div className="text-base font-bold text-red-300">High-Impact Events</div>
          <div className="text-xs text-gray-400 mt-1">
            Events with AI-assessed market impact score ≥ 7/10. These are the ones most likely to
            move markets, affect your holdings, and warrant immediate attention.
          </div>
          <div className="text-[10px] text-gray-500 mt-1">
            Analyzed hourly by Gemini AI — falls back to keyword analysis when API is unavailable.
          </div>
        </div>
      </div>
    </div>

    {events?.length > 0 && (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-2">
        {[9, 8, 7].map(threshold => {
          const cnt = events.filter(e => (e.impact?.score || 0) >= threshold).length;
          return (
            <div key={threshold} className="card border border-[#1e2d45] p-3 text-center">
              <div className="text-2xl font-bold tabular-nums" style={{ color: threshold >= 9 ? '#ef4444' : threshold >= 8 ? '#f97316' : '#eab308' }}>{cnt}</div>
              <div className="text-[10px] text-gray-500 mt-1">Score ≥ {threshold}</div>
            </div>
          );
        })}
        <div className="card border border-[#1e2d45] p-3 text-center">
          <div className="text-2xl font-bold tabular-nums text-purple-400">{events.length}</div>
          <div className="text-[10px] text-gray-500 mt-1">Total (≥7)</div>
        </div>
      </div>
    )}

    <EventFeed events={events} expandedId={expandedId} onToggle={onToggle} emptyMsg="No high-impact events yet. AI analysis runs hourly — check back soon." />
  </div>
);

// ─── Main Component ───────────────────────────────────────────────────────────

const WarRoom = () => {
  const [activePage, setActivePage] = useState('overview');
  const [expandedId, setExpandedId] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const { data: allEvents,    loading: l1, refetch: r1 } = useApi('/geopolitical/events?limit=500', { interval: 30 });
  const { data: trumpEvents,  loading: l2, refetch: r2 } = useApi('/geopolitical/events/trump',    { interval: 30 });
  const { data: worldEvents,  loading: l3, refetch: r3 } = useApi('/geopolitical/events?limit=100',{ interval: 30 });
  const { data: highImpact,   loading: l4, refetch: r4 } = useApi('/geopolitical/events/high-impact?limit=30', { interval: 60 });
  const { data: threatLevel,  loading: l5 } = useApi('/geopolitical/threat-level', { interval: 60 });
  const { data: stats,        loading: l6 } = useApi('/geopolitical/stats',        { interval: 60 });
  const { data: regions,      loading: l7 } = useApi('/geopolitical/regions',      { interval: 120 });

  const handleToggle = useCallback(id => setExpandedId(p => p === id ? null : id), []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetch('/api/geopolitical/refresh', { method: 'POST' });
      await Promise.all([r1(), r2(), r3(), r4()]);
    } catch { /* ignore */ }
    setRefreshing(false);
  };

  if (l1 || l2 || l3 || l4 || l5 || l6 || l7) return <Loader />;

  const cfg = ThreatLevelConfig[threatLevel?.level] || ThreatLevelConfig.LOW;

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-white flex flex-col">
      {/* ── Top nav bar ── */}
      <div className="border-b border-[#1e2d45] bg-[#080d17] px-6 py-3 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-4">
          <div>
            <span className="text-lg font-bold">🎯 War Room</span>
            <span className="text-xs text-gray-500 ml-2">Geopolitical Intelligence</span>
          </div>
          {/* Threat pill */}
          <div className={clsx('flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold', cfg.bg, cfg.border)} style={{ color: cfg.color }}>
            <span>{cfg.icon}</span>
            <span>{threatLevel?.level || '—'}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600/20 text-blue-300 border border-blue-700/50 hover:bg-blue-600/30 transition-colors disabled:opacity-50"
          >
            {refreshing ? 'Refreshing...' : '⟳ Refresh Feeds'}
          </button>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs text-emerald-400 font-medium">LIVE</span>
          </div>
        </div>
      </div>

      {/* ── Page tabs ── */}
      <div className="border-b border-[#1e2d45] bg-[#080d17] px-6 flex items-center gap-1 shrink-0">
        {Pages.map(({ key, label, icon }) => {
          // Badge counts per tab
          const badge = key === 'trump' && trumpEvents?.length
            ? trumpEvents.length
            : key === 'high-impact' && highImpact?.length
              ? highImpact.length
              : null;

          return (
            <button
              key={key}
              onClick={() => { setActivePage(key); setExpandedId(null); }}
              className={clsx(
                'flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-all -mb-px relative',
                activePage === key
                  ? 'border-accent text-accent'
                  : 'border-transparent text-gray-500 hover:text-gray-300 hover:border-gray-600'
              )}
            >
              <span>{icon}</span>
              <span>{label}</span>
              {badge != null && (
                <span className={clsx(
                  'ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold',
                  key === 'high-impact' ? 'bg-red-900/50 text-red-300' : 'bg-orange-900/40 text-orange-300'
                )}>
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── Page content ── sticky works because this div has a fixed height via flex-1 + overflow-y-auto */}
      <div className="flex-1 overflow-y-auto" style={{ height: 0 }}>
        <div className="max-w-6xl mx-auto p-6">
          {activePage === 'overview' && (
            <OverviewPage
              threatLevel={threatLevel}
              stats={stats}
              regions={regions}
              allEvents={allEvents}
              expandedId={expandedId}
              onToggle={handleToggle}
            />
          )}
          {activePage === 'trump' && (
            <TrumpPage events={trumpEvents} expandedId={expandedId} onToggle={handleToggle} />
          )}
          {activePage === 'world' && (
            <WorldPage events={worldEvents} expandedId={expandedId} onToggle={handleToggle} />
          )}
          {activePage === 'high-impact' && (
            <HighImpactPage events={highImpact} expandedId={expandedId} onToggle={handleToggle} />
          )}
        </div>
      </div>
    </div>
  );
};

export default WarRoom;

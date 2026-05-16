import { NavLink } from 'react-router-dom';
import clsx from 'clsx';

const NAV_ITEMS = [
  { to: '/',           icon: '🏠', label: 'Overview' },
  { to: '/holdings',   icon: '💼', label: 'Holdings' },
  { to: '/portfolio',  icon: '📒', label: 'Transactions' },
  { to: '/macro',      icon: '🌍', label: 'Macro' },
  { to: '/war-room',   icon: '🎯', label: 'War Room' },
  { to: '/news',       icon: '📰', label: 'News' },
  { to: '/sentiment',  icon: '🧠', label: 'Sentiment' },
  { to: '/watchlist',  icon: '👁️', label: 'Watchlist' },
  { to: '/earnings',   icon: '📅', label: 'Earnings' },
  { to: '/lessons',    icon: '📚', label: 'Lessons' },
  { to: '/checklist',  icon: '✅', label: 'Checklist' },
  { to: '/inverse-cramer', icon: '📺', label: 'Inv. Cramer' },
];

export default function Sidebar({ connected, lastUpdate }) {
  return (
    <aside className="w-[220px] min-h-screen bg-[#080d17] border-r border-border flex flex-col shrink-0 max-md:w-[60px]">
      {/* Logo */}
      <div className="px-3 py-4 border-b border-border">
        <div className="font-extrabold text-base text-accent">💰 GunVest</div>
        <div className="text-[10px] text-gray-500 mt-0.5 max-md:hidden">Portfolio Command Center</div>
        <div className="flex items-center gap-1 mt-1.5">
          <span className={clsx('w-1.5 h-1.5 rounded-full', connected ? 'bg-emerald-500' : 'bg-gray-500')} />
          <span className="text-[10px] text-gray-500">{connected ? 'Live' : 'Offline'}</span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-2 space-y-0.5">
        {NAV_ITEMS.map(({ to, icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-2.5 px-4 py-2.5 mx-2 rounded-lg text-sm transition-all duration-150',
                isActive
                  ? 'bg-card2 text-accent border-l-[3px] border-accent'
                  : 'text-gray-500 hover:bg-card2 hover:text-slate-200'
              )
            }
          >
            <span className="text-base">{icon}</span>
            <span className="max-md:hidden">{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Footer */}
      <div className="px-3 py-3 border-t border-border text-[10px] text-gray-600">
        {/* <div>🎯 $10,000 → $1M</div>
        <div className="mt-0.5">CAGR needed: ~25%</div> */}
        {lastUpdate && (
          <div className="mt-1 text-emerald-500">
            ⟳ {lastUpdate.toLocaleTimeString()}
          </div>
        )}
      </div>
    </aside>
  );
}

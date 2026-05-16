import clsx from 'clsx';

export default function KpiCard({ label, value, sub, subColor, icon, onClick, className }) {
  return (
    <div
      className={clsx('card', onClick && 'cursor-pointer hover:border-accent', className)}
      onClick={onClick}
    >
      <div className="flex justify-between items-start">
        <div>
          <p className="text-[11px] text-gray-500 uppercase tracking-wider mb-1">{label}</p>
          <p className="text-[22px] font-bold tracking-tight">{value}</p>
          {sub && (
            <p className="text-xs mt-1" style={{ color: subColor || '#6b7280' }}>
              {sub}
            </p>
          )}
        </div>
        {icon && <span className="text-2xl opacity-70">{icon}</span>}
      </div>
    </div>
  );
}

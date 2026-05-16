import { fmt } from '@/utils/formatters';

export default function SentimentBar({ score, label }) {
  const pct = Math.max(0, Math.min(100, (score + 1) * 50));
  const color = score > 0.3 ? '#10b981' : score < -0.3 ? '#ef4444' : '#f59e0b';

  return (
    <div className="mb-1.5">
      <div className="flex justify-between text-[11px] mb-1">
        <span className="text-gray-400">{label}</span>
        <span style={{ color }}>{fmt(score, 2)}</span>
      </div>
      <div className="h-2 bg-border rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${pct}%`, background: color }}
        />
      </div>
    </div>
  );
}

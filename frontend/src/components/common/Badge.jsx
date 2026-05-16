import clsx from 'clsx';

const variants = {
  green:  'bg-emerald-900/60 text-emerald-300',
  red:    'bg-red-900/60 text-red-300',
  yellow: 'bg-amber-900/60 text-amber-300',
  blue:   'bg-blue-900/40 text-blue-300',
  purple: 'bg-purple-900/60 text-purple-300',
};

export default function Badge({ type = 'blue', children, className }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold',
        variants[type] || variants.blue,
        className
      )}
    >
      {children}
    </span>
  );
}

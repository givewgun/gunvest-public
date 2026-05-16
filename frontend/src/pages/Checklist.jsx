import { useState } from 'react';
import { useApi } from '@/hooks/useApi';
import { Loader } from '@/components/common';
import clsx from 'clsx';

export default function Checklist() {
  const { data: checklistData, loading } = useApi('/checklist');
  const [checked, setChecked] = useState({});
  const [notes, setNotes] = useState('');

  const checklist = checklistData?.checklist || [];
  const totalItems = checklist.length;
  const checkedCount = Object.values(checked).filter(Boolean).length;
  const allChecked = totalItems > 0 && checkedCount === totalItems;

  const toggleCheck = (index) => {
    setChecked((prev) => ({
      ...prev,
      [index]: !prev[index]
    }));
  };

  const resetChecklist = () => {
    setChecked({});
    setNotes('');
  };

  if (loading) return <Loader />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-white">Pre-Trade Checklist</h1>
      </div>

      {/* Warning Banner */}
      <div className="card bg-yellow-900/20 border-l-4 border-l-yellow-500 p-6">
        <div className="flex items-start gap-3">
          <span className="text-2xl flex-shrink-0">⚠️</span>
          <div>
            <p className="font-semibold text-yellow-300">Slow down. Answer honestly.</p>
            <p className="text-yellow-200/80 text-sm mt-1">
              No trade until all boxes checked.
            </p>
          </div>
        </div>
      </div>

      {/* Checklist Items */}
      <div className="space-y-3">
        {checklist.length > 0 ? (
          checklist.map((item, idx) => (
            <button
              key={idx}
              onClick={() => toggleCheck(idx)}
              className={clsx(
                'card p-6 text-left',
                'flex items-start gap-4',
                'hover:border-blue-500/50 transition-colors',
                'cursor-pointer'
              )}
            >
              {/* Checkbox */}
              <div className={clsx(
                'w-6 h-6 rounded border-2 flex-shrink-0 flex items-center justify-center mt-1',
                checked[idx]
                  ? 'bg-green-600 border-green-500'
                  : 'border-gray-600 hover:border-gray-500'
              )}>
                {checked[idx] && (
                  <svg
                    className="w-4 h-4 text-white"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={3}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                )}
              </div>

              {/* Content */}
              <div className="flex-1">
                <p className="font-semibold text-white text-lg">
                  {item.question}
                </p>
                <p className="text-gray-400 text-sm mt-2">
                  {item.rationale}
                </p>
              </div>
            </button>
          ))
        ) : (
          <div className="card p-12 text-center">
            <p className="text-gray-400">No checklist items available</p>
          </div>
        )}
      </div>

      {/* Trade Notes */}
      {totalItems > 0 && (
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-3">
            Trade Notes
          </label>
          <textarea
            className="input w-full h-24"
            placeholder="Document your thinking, plan, and risk management..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      )}

      {/* Progress Bar & Status */}
      {totalItems > 0 && (
        <div className="space-y-4">
          {/* Progress Bar */}
          <div>
            <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
              <div
                className={clsx(
                  'h-full transition-all duration-300',
                  allChecked ? 'bg-green-500' : 'bg-blue-500'
                )}
                style={{
                  width: `${(checkedCount / totalItems) * 100}%`
                }}
              />
            </div>
            <p className="text-right text-xs text-gray-400 mt-2">
              {checkedCount} of {totalItems} complete
            </p>
          </div>

          {/* Status Badge */}
          <div className="flex items-center justify-between">
            <div className={clsx(
              'px-4 py-2 rounded font-semibold text-sm',
              allChecked
                ? 'bg-green-600/20 text-green-400 border border-green-500/30'
                : 'bg-gray-600/20 text-gray-400 border border-gray-500/30'
            )}>
              {allChecked ? '✓ CLEARED TO TRADE' : '○ NOT READY'}
            </div>

            <button
              onClick={resetChecklist}
              className="btn btn-ghost"
            >
              Reset
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

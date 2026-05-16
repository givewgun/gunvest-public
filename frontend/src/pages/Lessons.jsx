import { useState } from 'react';
import { useApi } from '@/hooks/useApi';
import { Loader, Badge } from '@/components/common';
import clsx from 'clsx';

const CATEGORY_COLORS = {
  mindset: 'bg-purple-600/20 text-purple-400 border-purple-500/30',
  risk: 'bg-red-600/20 text-red-400 border-red-500/30',
  behavior: 'bg-yellow-600/20 text-yellow-400 border-yellow-500/30',
  tax: 'bg-blue-600/20 text-blue-400 border-blue-500/30',
  system: 'bg-green-600/20 text-green-400 border-green-500/30'
};

export default function Lessons() {
  const { data: lessonsData, loading } = useApi('/lessons');
  const { data: rulesData } = useApi('/rules');
  const [expandedLesson, setExpandedLesson] = useState(null);

  if (loading) return <Loader />;

  const lessons = lessonsData?.lessons || [];
  const identity = lessonsData?.identity || [];
  const rules = rulesData?.rules || {};

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-white">Lessons & Rules</h1>
      </div>

      {/* Identity Affirmations */}
      {identity.length > 0 && (
        <div className={clsx(
          'card p-8 bg-gradient-to-br',
          'from-purple-900/30 to-blue-900/30',
          'border border-purple-500/20'
        )}>
          <h2 className="text-xl font-bold text-white mb-4">My Identity</h2>
          <div className="space-y-3">
            {identity.map((affirmation, idx) => (
              <div key={idx} className="flex items-start gap-3">
                <span className="text-green-400 mt-0.5">✓</span>
                <p className="text-gray-200">{affirmation}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lessons */}
      <div className="space-y-3">
        <h2 className="text-xl font-bold text-white">Lessons</h2>
        {lessons.length > 0 ? (
          lessons.map((lesson, idx) => (
            <div
              key={idx}
              className="card overflow-hidden"
            >
              <button
                onClick={() =>
                  setExpandedLesson(
                    expandedLesson === idx ? null : idx
                  )
                }
                className={clsx(
                  'w-full p-6',
                  'flex items-center justify-between',
                  'hover:bg-gray-800/50 transition-colors',
                  'text-left'
                )}
              >
                <div className="flex-1 flex items-center gap-4">
                  <span className="text-2xl">{lesson.icon}</span>
                  <div>
                    <h3 className="font-bold text-white text-lg">
                      {lesson.title}
                    </h3>
                    <p className="text-gray-400 text-sm mt-1">
                      {lesson.trigger}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge
                    text={lesson.category}
                    className={CATEGORY_COLORS[lesson.category] || CATEGORY_COLORS.system}
                  />
                  <svg
                    className={clsx(
                      'w-5 h-5 text-gray-400 transition-transform',
                      expandedLesson === idx && 'rotate-180'
                    )}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 14l-7 7m0 0l-7-7m7 7V3"
                    />
                  </svg>
                </div>
              </button>

              {/* Expanded Content */}
              {expandedLesson === idx && (
                <div className="border-t border-gray-700 bg-gray-900/50 p-6 space-y-4">
                  <div>
                    <p className="text-gray-300 leading-relaxed">
                      {lesson.lesson}
                    </p>
                  </div>
                  <div className="bg-blue-900/20 border border-blue-500/30 rounded p-4">
                    <p className="text-xs uppercase text-blue-400 font-semibold mb-2">
                      Action
                    </p>
                    <p className="text-gray-200 text-sm">
                      {lesson.action}
                    </p>
                  </div>
                </div>
              )}
            </div>
          ))
        ) : (
          <div className="card p-8 text-center">
            <p className="text-gray-400">No lessons recorded</p>
          </div>
        )}
      </div>

      {/* Portfolio Rules */}
      {Object.keys(rules).length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xl font-bold text-white">Portfolio Rules</h2>
          <div className="card p-6">
            <div className="grid gap-4">
              {Object.entries(rules).map(([key, value]) => (
                <div
                  key={key}
                  className="flex items-start justify-between p-4 bg-gray-900/50 rounded border border-gray-700"
                >
                  <span className="font-medium text-gray-300 flex-1">
                    {key
                      .replace(/([A-Z])/g, ' $1')
                      .replace(/^./, str => str.toUpperCase())}
                  </span>
                  <span className="text-white font-semibold text-lg ml-4">
                    {typeof value === 'number'
                      ? value.toLocaleString('en-US', {
                          maximumFractionDigits: 2
                        })
                      : String(value)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

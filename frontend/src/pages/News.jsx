import { useApi } from '@/hooks/useApi';
import { Loader, Badge } from '@/components/common';
import { useState } from 'react';
import clsx from 'clsx';

const News = () => {
  const [activeTab, setActiveTab] = useState('market');
  const [searchTicker, setSearchTicker] = useState('');
  const [searchSubmitted, setSearchSubmitted] = useState(false);

  // API calls based on active tab
  const { data: marketNewsData, loading: marketLoading } = useApi(
    activeTab === 'market' ? '/news' : null
  );
  const { data: macroNewsData, loading: macroLoading } = useApi(
    activeTab === 'macro' ? '/news/macro/overview' : null
  );
  const { data: tickerNewsData, loading: tickerLoading } = useApi(
    activeTab === 'ticker' && searchSubmitted && searchTicker ? `/news/${searchTicker}` : null
  );

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchTicker.trim()) {
      setSearchSubmitted(true);
    }
  };

  // Get current news data based on active tab
  const getNewsData = () => {
    if (activeTab === 'market') return marketNewsData || [];
    if (activeTab === 'macro') return macroNewsData || [];
    if (activeTab === 'ticker') return tickerNewsData || [];
    return [];
  };

  const getCurrentLoading = () => {
    if (activeTab === 'market') return marketLoading;
    if (activeTab === 'macro') return macroLoading;
    if (activeTab === 'ticker') return tickerLoading;
    return false;
  };

  const newsItems = getNewsData();
  const isLoading = getCurrentLoading();

  // Sentiment emoji mapping
  const getSentimentEmoji = (sentiment) => {
    const sentimentLower = sentiment?.toLowerCase() || '';
    if (sentimentLower === 'positive' || sentimentLower === 'bullish') return '😊';
    if (sentimentLower === 'negative' || sentimentLower === 'bearish') return '😟';
    return '😐';
  };

  // Truncate text to word count
  const truncateText = (text, maxWords = 25) => {
    if (!text) return '';
    const words = text.split(' ');
    if (words.length > maxWords) {
      return words.slice(0, maxWords).join(' ') + '...';
    }
    return text;
  };

  // Format datetime
  const formatDateTime = (datetime) => {
    if (!datetime) return '';
    const date = new Date(datetime);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const handleNewsCardClick = (url) => {
    if (url) {
      window.open(url, '_blank');
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-white p-6">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <h1 className="text-4xl font-bold mb-8">News Feed</h1>

        {/* Tabs */}
        <div className="flex gap-4 mb-6 border-b border-[#1e2d45]">
          {['market', 'macro', 'ticker'].map((tab) => (
            <button
              key={tab}
              onClick={() => {
                setActiveTab(tab);
                setSearchSubmitted(false);
                setSearchTicker('');
              }}
              className={clsx(
                'px-4 py-3 font-medium transition-colors border-b-2',
                activeTab === tab
                  ? 'border-[#3b82f6] text-[#3b82f6]'
                  : 'border-transparent text-gray-400 hover:text-gray-300'
              )}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        {/* Search for Ticker Tab */}
        {activeTab === 'ticker' && (
          <form onSubmit={handleSearch} className="mb-6 flex gap-2">
            <input
              type="text"
              placeholder="Enter ticker (e.g., AAPL, NVDA)"
              value={searchTicker}
              onChange={(e) => setSearchTicker(e.target.value.toUpperCase())}
              className="input flex-1 px-4 py-2 bg-[#111827] border border-[#1e2d45] rounded text-white placeholder-gray-500 focus:outline-none focus:border-[#3b82f6]"
            />
            <button
              type="submit"
              className="btn btn-primary px-6 py-2"
            >
              Search
            </button>
          </form>
        )}

        {/* Loading State */}
        {isLoading && <Loader />}

        {/* No Data State */}
        {!isLoading && newsItems.length === 0 && (
          <div className="text-center py-12">
            <p className="text-gray-400">
              {activeTab === 'ticker' && !searchSubmitted
                ? 'Enter a ticker to search for news'
                : 'No news available'}
            </p>
          </div>
        )}

        {/* News Cards */}
        <div className="space-y-4">
          {newsItems.map((article, idx) => (
            <div
              key={idx}
              onClick={() => handleNewsCardClick(article.url)}
              className="card border border-[#1e2d45] p-6 cursor-pointer hover:border-[#3b82f6] hover:bg-[#111827]/50 transition-all"
            >
              {/* Headline */}
              <h3 className="text-lg font-bold mb-3 line-clamp-2 text-white">
                {article.headline || 'Untitled'}
              </h3>

              {/* Source, Datetime & Sentiment */}
              <div className="flex items-center justify-between mb-3 text-sm text-gray-400">
                <div className="flex items-center gap-4">
                  <span>{article.source || 'Unknown Source'}</span>
                  <span>•</span>
                  <span>{formatDateTime(article.datetime)}</span>
                </div>
                <span className="text-xl">{getSentimentEmoji(article.sentiment)}</span>
              </div>

              {/* Summary */}
              <p className="text-gray-300 text-sm leading-relaxed">
                {truncateText(article.summary, 25)}
              </p>

              {/* Click Hint */}
              <div className="text-xs text-gray-500 mt-3">
                Click to read full article →
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default News;

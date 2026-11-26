import { useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { ProviderInfo, QuoteRecord, QuoteSourceId } from '../types/quote.ts';

interface HistoryArchiveProps {
  quotes: QuoteRecord[];
  activeQuoteId: number | null;
  providers: ProviderInfo[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  favoriteOnly: boolean;
  onFavoriteOnlyChange: (favoriteOnly: boolean) => void;
  sourceFilter: 'all' | QuoteSourceId;
  onSourceFilterChange: (source: 'all' | QuoteSourceId) => void;
  onSelectQuote: (quote: QuoteRecord) => void;
  onToggleFavorite: (id: number) => void;
  onDeleteQuote: (id: number) => void;
  onClearHistory: (includeFavorites: boolean) => void;
  isLoading: boolean;
  totalCount: number;
}

function formatShortDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export default function HistoryArchive({
  quotes,
  activeQuoteId,
  providers,
  searchQuery,
  onSearchChange,
  favoriteOnly,
  onFavoriteOnlyChange,
  sourceFilter,
  onSourceFilterChange,
  onSelectQuote,
  onToggleFavorite,
  onDeleteQuote,
  onClearHistory,
  isLoading,
  totalCount,
}: HistoryArchiveProps) {
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [confirmClearMode, setConfirmClearMode] = useState<'none' | 'prompt'>('none');

  const handleCopy = async (quote: QuoteRecord) => {
    try {
      await navigator.clipboard.writeText(`"${quote.text}" — ${quote.author}`);
      setCopiedId(quote.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === quote.id ? null : current));
      }, 1800);
    } catch {
      // Ignore clipboard permission denials
    }
  };

  return (
    <section id="history" className="bg-[#FBF9F5]">
      <div className="mx-auto max-w-6xl px-6 py-12 lg:py-16">
        {/* Section Heading */}
        <div className="flex flex-col gap-4 border-b border-stone-200 pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-serif text-2xl font-medium tracking-tight text-stone-900 lg:text-3xl">
              Saved Quote History
            </h2>
            <p className="mt-1.5 text-sm text-stone-600">
              Every quote fetched from an external API is recorded chronologically in SQLite for search, inspection, and recall.
            </p>
          </div>

          {totalCount > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {confirmClearMode === 'none' ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearMode('prompt')}
                  className="inline-flex min-h-[40px] items-center gap-2 border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 transition-colors hover:border-stone-400 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear History</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 border border-stone-300 bg-white px-3 py-1.5">
                  <span className="text-xs text-stone-700">Clear saved records?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearHistory(false);
                      setConfirmClearMode('none');
                    }}
                    className="min-h-[34px] bg-stone-900 px-3 py-1 text-xs font-medium text-white hover:bg-stone-800 whitespace-nowrap shrink-0"
                  >
                    Keep Favorites
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearHistory(true);
                      setConfirmClearMode('none');
                    }}
                    className="min-h-[34px] border border-red-300 bg-red-50 px-3 py-1 text-xs font-medium text-red-800 hover:bg-red-100 whitespace-nowrap shrink-0"
                  >
                    Delete All
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearMode('none')}
                    aria-label="Cancel clearing history"
                    className="min-h-[34px] px-2 py-1 text-xs text-stone-600 hover:text-stone-900 whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Search & Filter Controls */}
        <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Search Input */}
          <div className="relative w-full lg:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search quote text or author..."
              aria-label="Search quote text or author"
              className="min-h-[42px] w-full border border-stone-300 bg-white py-2 pr-9 pl-10 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#1E3A8A] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Segmented Filters */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex border border-stone-200 bg-[#F7F4EE] p-1" role="tablist" aria-label="View scope">
              <button
                type="button"
                role="tab"
                aria-selected={!favoriteOnly}
                onClick={() => onFavoriteOnlyChange(false)}
                className={`min-h-[34px] px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  !favoriteOnly
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                All Saved
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={favoriteOnly}
                onClick={() => onFavoriteOnlyChange(true)}
                className={`min-h-[34px] px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  favoriteOnly
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Favorites
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by API source">
              <button
                type="button"
                onClick={() => onSourceFilterChange('all')}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  sourceFilter === 'all'
                    ? 'bg-stone-900 text-white'
                    : 'border border-stone-200 bg-white text-stone-600 hover:text-stone-900'
                }`}
              >
                All APIs
              </button>
              {providers.map((provider) => (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => onSourceFilterChange(provider.id)}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    sourceFilter === provider.id
                      ? 'bg-stone-900 text-white'
                      : 'border border-stone-200 bg-white text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {provider.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* History List / Grid */}
        <div className="mt-8">
          {isLoading ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {[1, 2, 3, 4].map((placeholder) => (
                <div key={placeholder} className="border border-stone-200 bg-white p-6">
                  <div className="h-3 w-36 bg-stone-200/70" />
                  <div className="mt-4 h-5 w-full bg-stone-200/70" />
                  <div className="mt-2 h-5 w-4/5 bg-stone-200/70" />
                  <div className="mt-6 h-4 w-32 bg-stone-200/70" />
                </div>
              ))}
            </div>
          ) : quotes.length === 0 ? (
            <div className="border border-stone-200 bg-white px-6 py-14 text-center">
              <p className="font-serif text-xl text-stone-900">
                {totalCount === 0
                  ? 'No quotes archived yet'
                  : 'No matching quotes found'}
              </p>
              <p className="mx-auto mt-2 max-w-md text-sm text-stone-600">
                {totalCount === 0
                  ? 'Fetch a random quote above to start building your persistent history.'
                  : 'Adjust your search terms or source filter to view other saved quotes.'}
              </p>
              {(searchQuery || favoriteOnly || sourceFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    onFavoriteOnlyChange(false);
                    onSourceFilterChange('all');
                  }}
                  className="mt-5 min-h-[40px] border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-800 hover:bg-stone-50"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {quotes.map((item) => {
                const isActive = item.id === activeQuoteId;
                const isItemCopied = copiedId === item.id;
                return (
                  <article
                    key={item.id}
                    className={`flex flex-col justify-between border bg-white p-6 transition-colors ${
                      isActive
                        ? 'border-[#1E3A8A]'
                        : 'border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <div>
                      {/* Unboxed Metadata Line */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono tabular-nums text-stone-700">
                            #{String(item.id).padStart(4, '0')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.sourceLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatShortDate(item.createdAt)}</span>
                        </div>
                        {isActive && (
                          <span className="font-medium text-[#1E3A8A]">
                            Active in Folio
                          </span>
                        )}
                      </div>

                      {/* Quote Text */}
                      <blockquote className="mt-4 font-serif text-lg leading-relaxed text-stone-900">
                        “{item.text}”
                      </blockquote>

                      <p className="mt-3 text-sm font-medium text-stone-700">
                        — {item.author}
                      </p>
                    </div>

                    {/* Action Row */}
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-4">
                      <button
                        type="button"
                        onClick={() => onSelectQuote(item)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-semibold text-[#1E3A8A] hover:text-[#172554] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap shrink-0"
                      >
                        <span>Load in Folio</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(item.id)}
                          aria-label={item.isFavorite ? 'Remove from favorites' : 'Save to favorites'}
                          aria-pressed={item.isFavorite}
                          className={`inline-flex min-h-[38px] min-w-[38px] items-center justify-center border px-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                            item.isFavorite
                              ? 'border-[#1E3A8A] bg-blue-50/70 text-[#1E3A8A]'
                              : 'border-transparent text-stone-500 hover:border-stone-200 hover:text-stone-900'
                          }`}
                        >
                          <Bookmark
                            className={`h-4 w-4 ${item.isFavorite ? 'fill-current' : ''}`}
                            aria-hidden="true"
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopy(item)}
                          aria-label="Copy quote"
                          className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center border border-transparent px-2.5 text-stone-500 transition-colors hover:border-stone-200 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
                        >
                          {isItemCopied ? (
                            <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                          ) : (
                            <Copy className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteQuote(item.id)}
                          aria-label="Delete quote from history"
                          className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center border border-transparent px-2.5 text-stone-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

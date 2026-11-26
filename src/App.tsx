import { useCallback, useEffect, useState } from 'react';
import HistoryArchive from './components/HistoryArchive.tsx';
import QuoteFolio from './components/QuoteFolio.tsx';
import type {
  FetchQuoteResponse,
  HistoryResponse,
  HistoryStats,
  ProviderInfo,
  QuoteProviderSelection,
  QuoteRecord,
  QuoteSourceId,
} from './types/quote.ts';

const DEFAULT_PROVIDERS: ProviderInfo[] = [
  {
    id: 'dummyjson',
    label: 'DummyJSON',
    endpoint: 'https://dummyjson.com/quotes/random',
    description: 'Curated literary, philosophical, and historical aphorisms.',
  },
  {
    id: 'zenquotes',
    label: 'ZenQuotes',
    endpoint: 'https://zenquotes.io/api/random',
    description: 'Contemplative maxims and classic reflections.',
  },
  {
    id: 'stoic',
    label: 'Stoic Quotes',
    endpoint: 'https://stoic-quotes.com/api/quote',
    description: 'Passages from Seneca, Epictetus, and Marcus Aurelius.',
  },
  {
    id: 'favqs',
    label: 'FavQs',
    endpoint: 'https://favqs.com/api/qotd',
    description: 'Community-curated quotation of the day with topic tags.',
  },
];

const EMPTY_STATS: HistoryStats = {
  totalCount: 0,
  favoriteCount: 0,
  uniqueAuthors: 0,
  sourceBreakdown: {
    dummyjson: 0,
    zenquotes: 0,
    stoic: 0,
    favqs: 0,
  },
};

export default function App() {
  const [providers, setProviders] = useState<ProviderInfo[]>(DEFAULT_PROVIDERS);
  const [selectedProvider, setSelectedProvider] = useState<QuoteProviderSelection>('auto');

  const [activeQuote, setActiveQuote] = useState<QuoteRecord | null>(null);
  const [historyQuotes, setHistoryQuotes] = useState<QuoteRecord[]>([]);
  const [stats, setStats] = useState<HistoryStats>(EMPTY_STATS);

  const [searchQuery, setSearchQuery] = useState('');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<'all' | QuoteSourceId>('all');

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isHistoryLoading, setIsHistoryLoading] = useState(true);
  const [isFetchingQuote, setIsFetchingQuote] = useState(false);
  const [fetchDurationMs, setFetchDurationMs] = useState<number | null>(null);
  const [fallbackUsed, setFallbackUsed] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showInspector, setShowInspector] = useState(false);

  const loadHistory = useCallback(
    async (opts?: { search?: string; favorite?: boolean; source?: 'all' | QuoteSourceId }) => {
      const search = opts?.search ?? searchQuery;
      const favorite = opts?.favorite ?? favoriteOnly;
      const source = opts?.source ?? sourceFilter;

      const params = new URLSearchParams();
      if (search.trim()) {
        params.set('search', search.trim());
      }
      if (favorite) {
        params.set('favorite', 'true');
      }
      if (source !== 'all') {
        params.set('source', source);
      }

      setIsHistoryLoading(true);
      try {
        const res = await fetch(`/api/quotes/history?${params.toString()}`);
        if (!res.ok) {
          throw new Error(`Failed to load quote history (HTTP ${res.status})`);
        }
        const data = (await res.json()) as HistoryResponse;
        setHistoryQuotes(data.quotes);
        setStats(data.stats);
        return data;
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unable to load history.';
        setErrorMessage(msg);
        return null;
      } finally {
        setIsHistoryLoading(false);
      }
    },
    [favoriteOnly, searchQuery, sourceFilter],
  );

  const fetchNewQuote = useCallback(
    async (providerOverride?: QuoteProviderSelection) => {
      const provider = providerOverride ?? selectedProvider;
      setIsFetchingQuote(true);
      setErrorMessage(null);

      try {
        const params = new URLSearchParams({ source: provider });
        const res = await fetch(`/api/quotes/random?${params.toString()}`);
        const body = (await res.json()) as FetchQuoteResponse | { error?: string };

        if (!res.ok || !('quote' in body)) {
          throw new Error(('error' in body && body.error) || `Upstream error (HTTP ${res.status})`);
        }

        setActiveQuote(body.quote);
        setFetchDurationMs(body.durationMs);
        setFallbackUsed(body.fallbackUsed);
        await loadHistory();
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : 'Failed to fetch quote from external API.';
        setErrorMessage(msg);
      } finally {
        setIsFetchingQuote(false);
        setIsInitialLoading(false);
      }
    },
    [loadHistory, selectedProvider],
  );

  // Initial load: fetch provider metadata and existing SQLite history;
  // if the archive is empty on first run, automatically fetch an opening quote from an external API.
  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        const providersPromise = fetch('/api/providers')
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);

        const historyRes = await fetch('/api/quotes/history');
        const providersData = (await providersPromise) as { providers?: ProviderInfo[] } | null;

        if (!cancelled && providersData?.providers?.length) {
          setProviders(providersData.providers);
        }

        if (historyRes.ok) {
          const historyData = (await historyRes.json()) as HistoryResponse;
          if (!cancelled) {
            setHistoryQuotes(historyData.quotes);
            setStats(historyData.stats);
            setIsHistoryLoading(false);

            if (historyData.quotes.length > 0) {
              setActiveQuote(historyData.quotes[0]);
              setIsInitialLoading(false);
            } else {
              await fetchNewQuote('auto');
            }
          }
          return;
        }
      } catch {
        // Fallback to fetching a quote directly
      }

      if (!cancelled) {
        setIsHistoryLoading(false);
        await fetchNewQuote('auto');
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refresh filtered list from SQLite when search or filter state changes (after initial mount)
  useEffect(() => {
    if (isInitialLoading) return;
    const timer = window.setTimeout(() => {
      void loadHistory({ search: searchQuery, favorite: favoriteOnly, source: sourceFilter });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [favoriteOnly, isInitialLoading, loadHistory, searchQuery, sourceFilter]);

  const handleToggleFavorite = async (id: number) => {
    try {
      const res = await fetch(`/api/quotes/${id}/favorite`, {
        method: 'PATCH',
      });
      if (!res.ok) {
        throw new Error(`Unable to update favorite status (HTTP ${res.status})`);
      }
      const data = (await res.json()) as { quote: QuoteRecord; stats: HistoryStats };
      setStats(data.stats);
      setActiveQuote((prev) => (prev && prev.id === id ? data.quote : prev));
      setHistoryQuotes((prev) => {
        if (favoriteOnly && !data.quote.isFavorite) {
          return prev.filter((item) => item.id !== id);
        }
        return prev.map((item) => (item.id === id ? data.quote : item));
      });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to update favorite.');
    }
  };

  const handleDeleteQuote = async (id: number) => {
    try {
      const res = await fetch(`/api/quotes/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        throw new Error(`Unable to delete quote (HTTP ${res.status})`);
      }
      const data = (await res.json()) as { deletedId: number; stats: HistoryStats };
      setStats(data.stats);
      const remaining = historyQuotes.filter((item) => item.id !== id);
      setHistoryQuotes(remaining);
      setActiveQuote((prev) => {
        if (prev && prev.id === id) {
          return remaining[0] ?? null;
        }
        return prev;
      });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to delete quote.');
    }
  };

  const handleClearHistory = async (includeFavorites: boolean) => {
    try {
      const res = await fetch(
        `/api/quotes/history?includeFavorites=${includeFavorites ? 'true' : 'false'}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        throw new Error(`Unable to clear history (HTTP ${res.status})`);
      }
      const refreshed = await loadHistory();
      if (refreshed) {
        setActiveQuote((prev) => {
          if (!prev) return refreshed.quotes[0] ?? null;
          const stillExists = refreshed.quotes.find((item) => item.id === prev.id);
          return stillExists ?? refreshed.quotes[0] ?? null;
        });
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to clear history.');
    }
  };

  const handleSelectQuoteFromHistory = (quote: QuoteRecord) => {
    setActiveQuote(quote);
    setFetchDurationMs(null);
    setFallbackUsed(false);
    document.getElementById('folio')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleNavFavorites = () => {
    setFavoriteOnly(true);
    document.getElementById('history')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleNavInspector = () => {
    setShowInspector(true);
    window.setTimeout(() => {
      document.getElementById('api-inspector-panel')?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  };

  const activeProviderLabel =
    selectedProvider === 'auto'
      ? 'Auto Rotate'
      : providers.find((p) => p.id === selectedProvider)?.label ?? selectedProvider;

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-stone-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-[#FBF9F5]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Single-line Brand wordmark */}
          <a
            href="#folio"
            className="font-serif text-xl font-semibold tracking-tight text-stone-900 whitespace-nowrap shrink-0"
          >
            Commonplace
          </a>

          {/* Zone 2: Concise single-line nav links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600"
          >
            <a
              href="#folio"
              className="transition-colors hover:text-stone-900 whitespace-nowrap shrink-0"
            >
              Current Folio
            </a>
            <a
              href="#history"
              onClick={() => setFavoriteOnly(false)}
              className="transition-colors hover:text-stone-900 whitespace-nowrap shrink-0"
            >
              History Archive
            </a>
            <button
              type="button"
              onClick={handleNavFavorites}
              className="transition-colors hover:text-stone-900 whitespace-nowrap shrink-0"
            >
              Favorites
            </button>
            <button
              type="button"
              onClick={handleNavInspector}
              className="transition-colors hover:text-stone-900 whitespace-nowrap shrink-0"
            >
              API Payload
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => void fetchNewQuote()}
              disabled={isFetchingQuote}
              className="min-h-[40px] bg-[#1E3A8A] px-4 py-2 text-xs font-semibold tracking-wide text-white transition-colors hover:bg-[#172554] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isFetchingQuote ? 'Fetching…' : 'New Quote'}
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Folio Stage */}
        <QuoteFolio
          quote={activeQuote}
          providers={providers}
          selectedProvider={selectedProvider}
          onSelectProvider={setSelectedProvider}
          onFetchNewQuote={() => void fetchNewQuote()}
          onToggleFavorite={(id) => void handleToggleFavorite(id)}
          isFetching={isFetchingQuote}
          isInitialLoading={isInitialLoading}
          fetchDurationMs={fetchDurationMs}
          fallbackUsed={fallbackUsed}
          errorMessage={errorMessage}
          onDismissError={() => setErrorMessage(null)}
          showInspector={showInspector}
          onToggleInspector={() => setShowInspector((prev) => !prev)}
        />

        {/* Full-Width 4-Column Operational Summary Strip */}
        <section
          aria-label="Archive summary"
          className="border-b border-stone-200 bg-[#F7F4EE]"
        >
          <div className="mx-auto grid max-w-6xl grid-cols-2 divide-y divide-stone-200 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="px-6 py-5">
              <p className="text-xs tracking-wider uppercase text-stone-500">Quotes Saved</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-stone-900">
                {stats.totalCount}
              </p>
            </div>
            <div className="px-6 py-5">
              <p className="text-xs tracking-wider uppercase text-stone-500">Unique Authors</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-stone-900">
                {stats.uniqueAuthors}
              </p>
            </div>
            <div className="px-6 py-5">
              <p className="text-xs tracking-wider uppercase text-stone-500">Favorites</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-stone-900">
                {stats.favoriteCount}
              </p>
            </div>
            <div className="px-6 py-5">
              <p className="text-xs tracking-wider uppercase text-stone-500">Active Source</p>
              <p className="mt-1 truncate font-serif text-xl font-medium text-stone-900">
                {activeProviderLabel}
              </p>
            </div>
          </div>
        </section>

        {/* Database History Archive */}
        <HistoryArchive
          quotes={historyQuotes}
          activeQuoteId={activeQuote?.id ?? null}
          providers={providers}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          favoriteOnly={favoriteOnly}
          onFavoriteOnlyChange={setFavoriteOnly}
          sourceFilter={sourceFilter}
          onSourceFilterChange={setSourceFilter}
          onSelectQuote={handleSelectQuoteFromHistory}
          onToggleFavorite={(id) => void handleToggleFavorite(id)}
          onDeleteQuote={(id) => void handleDeleteQuote(id)}
          onClearHistory={(includeFavorites) => void handleClearHistory(includeFavorites)}
          isLoading={isHistoryLoading}
          totalCount={stats.totalCount}
        />
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-stone-200 bg-[#F7F4EE]">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-6 text-xs text-stone-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Commonplace · Archival Quote Generator powered by external quote APIs and local SQLite persistence.
          </p>
          <p>
            Sources: DummyJSON · ZenQuotes · Stoic Quotes · FavQs
          </p>
        </div>
      </footer>
    </div>
  );
}

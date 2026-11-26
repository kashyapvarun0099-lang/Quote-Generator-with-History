import { useState } from 'react';
import {
  Bookmark,
  Check,
  Code2,
  Copy,
  RefreshCw,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  ProviderInfo,
  QuoteProviderSelection,
  QuoteRecord,
} from '../types/quote.ts';

interface QuoteFolioProps {
  quote: QuoteRecord | null;
  providers: ProviderInfo[];
  selectedProvider: QuoteProviderSelection;
  onSelectProvider: (provider: QuoteProviderSelection) => void;
  onFetchNewQuote: () => void;
  onToggleFavorite: (id: number) => void;
  isFetching: boolean;
  isInitialLoading: boolean;
  fetchDurationMs: number | null;
  fallbackUsed: boolean;
  errorMessage: string | null;
  onDismissError: () => void;
  showInspector: boolean;
  onToggleInspector: () => void;
}

function formatTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function formatAccession(id: number): string {
  return `ACC. ${String(id).padStart(4, '0')}`;
}

export default function QuoteFolio({
  quote,
  providers,
  selectedProvider,
  onSelectProvider,
  onFetchNewQuote,
  onToggleFavorite,
  isFetching,
  isInitialLoading,
  fetchDurationMs,
  fallbackUsed,
  errorMessage,
  onDismissError,
  showInspector,
  onToggleInspector,
}: QuoteFolioProps) {
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const handleCopy = async () => {
    if (!quote) return;
    const formatted = `"${quote.text}" — ${quote.author}`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedId(quote.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === quote.id ? null : current));
      }, 2000);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  const isCopied = quote !== null && copiedId === quote.id;

  const normalizedRecordPreview = quote
    ? JSON.stringify(
        {
          id: quote.id,
          text: quote.text,
          author: quote.author,
          sourceApi: quote.sourceApi,
          endpoint: quote.endpoint,
          externalId: quote.externalId,
          tags: quote.tags,
          isFavorite: quote.isFavorite,
          createdAt: quote.createdAt,
        },
        null,
        2,
      )
    : '';

  return (
    <section id="folio" className="border-b border-stone-200 bg-[#FBF9F5]">
      <div className="mx-auto max-w-6xl px-6 py-12 lg:py-16">
        {/* Section Kicker */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
          <div className="flex flex-wrap items-center gap-2 text-xs tracking-widest uppercase text-stone-500">
            <span>Current Folio</span>
            {quote && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-stone-700">
                  {formatAccession(quote.id)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{quote.sourceLabel}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-stone-500">
            <span>External API Source:</span>
            <span className="font-medium text-stone-800">
              {selectedProvider === 'auto'
                ? 'Auto Rotate (4 APIs)'
                : providers.find((p) => p.id === selectedProvider)?.label ?? selectedProvider}
            </span>
            {fetchDurationMs !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{fetchDurationMs} ms</span>
              </>
            )}
          </div>
        </div>

        {/* Inline Error Notice */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-8 flex flex-wrap items-center justify-between gap-4 border border-red-300 bg-red-50/70 px-5 py-4 text-sm text-red-900"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
              <div>
                <p className="font-medium">Unable to reach external quote API</p>
                <p className="mt-0.5 text-xs text-red-800">{errorMessage}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onFetchNewQuote}
                className="min-h-[40px] border border-red-300 bg-white px-4 py-2 text-xs font-medium text-red-900 transition-colors hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900 whitespace-nowrap shrink-0"
              >
                Retry Fetch
              </button>
              <button
                type="button"
                onClick={onDismissError}
                className="min-h-[40px] px-3 py-2 text-xs font-medium text-red-800 hover:text-red-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900 whitespace-nowrap shrink-0"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {fallbackUsed && !errorMessage && (
          <div className="mb-6 border border-stone-200 bg-[#F7F4EE] px-4 py-3 text-xs text-stone-700">
            The selected provider timed out or was temporarily unavailable; an alternate external API supplied this quote automatically.
          </div>
        )}

        {/* Primary Quote Display */}
        <div className="py-6 lg:py-10">
          {isInitialLoading && !quote ? (
            <div className="space-y-4 py-8" aria-live="polite">
              <div className="h-9 w-11/12 max-w-3xl bg-stone-200/70" />
              <div className="h-9 w-8/12 max-w-2xl bg-stone-200/70" />
              <div className="mt-6 h-5 w-44 bg-stone-200/70" />
            </div>
          ) : quote ? (
            <figure className="max-w-4xl">
              <blockquote className="font-serif text-[clamp(1.75rem,3.3vw,2.75rem)] leading-[1.3] font-normal tracking-[-0.01em] text-stone-900 [text-wrap:balance]">
                “{quote.text}”
              </blockquote>

              <figcaption className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 pt-5">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-serif text-lg font-medium italic text-stone-900">
                    — {quote.author}
                  </span>
                  <span className="text-xs text-stone-500">
                    Saved {formatTimestamp(quote.createdAt)}
                    {quote.tags.length > 0 ? ` · ${quote.tags.join(', ')}` : ''}
                  </span>
                </div>

                <div className="text-xs text-stone-500">
                  Stored in SQLite history
                </div>
              </figcaption>
            </figure>
          ) : (
            <div className="border border-stone-200 bg-white px-6 py-12 text-center">
              <p className="font-serif text-2xl text-stone-900">Your commonplace folio is empty</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-stone-600">
                Fetch a quote from an external API to display it here and archive it automatically in the database.
              </p>
              <button
                type="button"
                onClick={onFetchNewQuote}
                disabled={isFetching}
                className="mt-6 inline-flex min-h-[42px] items-center gap-2 bg-[#1E3A8A] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#172554] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{isFetching ? 'Fetching Quote…' : 'Fetch First Quote'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Provider Selector & Folio Actions Toolbar */}
        <div className="mt-4 flex flex-col gap-4 border-t border-stone-200 pt-6 lg:flex-row lg:items-center lg:justify-between">
          {/* Interactive Segmented Control for External APIs */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="External Quote API Provider">
            <button
              type="button"
              onClick={() => onSelectProvider('auto')}
              className={`min-h-[40px] px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap shrink-0 ${
                selectedProvider === 'auto'
                  ? 'bg-stone-900 text-white'
                  : 'border border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:text-stone-900'
              }`}
            >
              Auto Rotate
            </button>
            {providers.map((provider) => (
              <button
                key={provider.id}
                type="button"
                onClick={() => onSelectProvider(provider.id)}
                className={`min-h-[40px] px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap shrink-0 ${
                  selectedProvider === provider.id
                    ? 'bg-stone-900 text-white'
                    : 'border border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:text-stone-900'
                }`}
              >
                {provider.label}
              </button>
            ))}
          </div>

          {/* Primary & Utility Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onFetchNewQuote}
              disabled={isFetching}
              className="inline-flex min-h-[40px] items-center gap-2 bg-[#1E3A8A] px-5 py-2 text-xs font-semibold tracking-wide text-white transition-colors hover:bg-[#172554] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isFetching ? 'Fetching…' : 'Fetch New Quote'}</span>
            </button>

            {quote && (
              <>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(quote.id)}
                  aria-pressed={quote.isFavorite}
                  className={`inline-flex min-h-[40px] items-center gap-2 border px-4 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap shrink-0 ${
                    quote.isFavorite
                      ? 'border-[#1E3A8A] bg-blue-50/70 text-[#1E3A8A]'
                      : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
                  }`}
                >
                  <Bookmark
                    className={`h-3.5 w-3.5 ${quote.isFavorite ? 'fill-current' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{quote.isFavorite ? 'Favorited' : 'Favorite'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex min-h-[40px] items-center gap-2 border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-800 transition-colors hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap shrink-0"
                >
                  {isCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{isCopied ? 'Copied' : 'Copy'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleInspector}
                  aria-expanded={showInspector}
                  aria-controls="api-inspector-panel"
                  className="inline-flex min-h-[40px] items-center gap-2 border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-800 transition-colors hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap shrink-0"
                >
                  <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>API Payload</span>
                  {showInspector ? (
                    <ChevronUp className="h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Collapsible External API Data & Normalization Inspector */}
        {quote && showInspector && (
          <div
            id="api-inspector-panel"
            className="mt-8 border border-stone-200 bg-white p-6"
          >
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
              <div>
                <h2 className="font-serif text-lg font-medium text-stone-900">
                  External API Integration &amp; Schema Normalization
                </h2>
                <p className="mt-1 text-xs text-stone-600">
                  Upstream endpoint:{' '}
                  <span className="font-mono text-stone-800">{quote.endpoint}</span>
                </p>
              </div>
              <div className="text-xs text-stone-500 font-mono tabular-nums">
                Row ID #{quote.id} · SQLite persisted
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 text-xs font-semibold tracking-wider uppercase text-stone-500">
                  1. Raw External API JSON ({quote.sourceLabel})
                </h3>
                <pre className="max-h-64 overflow-auto border border-stone-200 bg-[#F7F4EE] p-4 font-mono text-xs leading-relaxed text-stone-800">
                  {quote.rawPayload}
                </pre>
              </div>
              <div>
                <h3 className="mb-2 text-xs font-semibold tracking-wider uppercase text-stone-500">
                  2. Normalized SQLite Record
                </h3>
                <pre className="max-h-64 overflow-auto border border-stone-200 bg-[#F7F4EE] p-4 font-mono text-xs leading-relaxed text-stone-800">
                  {normalizedRecordPreview}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

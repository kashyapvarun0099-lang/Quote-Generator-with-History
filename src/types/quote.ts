export type QuoteSourceId = 'dummyjson' | 'zenquotes' | 'stoic' | 'favqs';

export type QuoteProviderSelection = 'auto' | QuoteSourceId;

export interface ProviderInfo {
  id: QuoteSourceId;
  label: string;
  endpoint: string;
  description: string;
}

export interface QuoteRecord {
  id: number;
  text: string;
  author: string;
  sourceApi: QuoteSourceId;
  sourceLabel: string;
  endpoint: string;
  externalId: string | null;
  tags: string[];
  rawPayload: string;
  isFavorite: boolean;
  createdAt: string;
}

export interface HistoryStats {
  totalCount: number;
  favoriteCount: number;
  uniqueAuthors: number;
  sourceBreakdown: Record<QuoteSourceId, number>;
}

export interface FetchQuoteResponse {
  quote: QuoteRecord;
  durationMs: number;
  fallbackUsed: boolean;
  requestedSource: QuoteProviderSelection;
}

export interface HistoryResponse {
  quotes: QuoteRecord[];
  stats: HistoryStats;
}

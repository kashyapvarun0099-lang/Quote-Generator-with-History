import type { ProviderInfo, QuoteProviderSelection, QuoteSourceId } from '../src/types/quote.ts';

export const QUOTE_PROVIDERS: ReadonlyArray<ProviderInfo> = [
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

export interface NormalizedExternalQuote {
  text: string;
  author: string;
  sourceApi: QuoteSourceId;
  sourceLabel: string;
  endpoint: string;
  externalId: string | null;
  tags: string[];
  rawPayload: string;
}

function sanitizePlainText(input: unknown, fallback = ''): string {
  if (typeof input !== 'string') {
    return fallback;
  }
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
}

async function fetchJsonWithTimeout(url: string): Promise<unknown> {
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'Commonplace-Quote-Archive/1.0',
    },
    signal: AbortSignal.timeout(6000),
  });

  if (!response.ok) {
    throw new Error(`Upstream API returned HTTP ${response.status}`);
  }

  return response.json();
}

async function fetchFromDummyJson(): Promise<NormalizedExternalQuote> {
  const endpoint = 'https://dummyjson.com/quotes/random';
  const payload = await fetchJsonWithTimeout(endpoint);
  if (!payload || typeof payload !== 'object') {
    throw new Error('DummyJSON returned an unexpected response shape.');
  }

  const record = payload as Record<string, unknown>;
  const text = sanitizePlainText(record.quote);
  const author = sanitizePlainText(record.author, 'Unknown') || 'Unknown';
  if (!text) {
    throw new Error('DummyJSON returned an empty quote.');
  }

  return {
    text,
    author,
    sourceApi: 'dummyjson',
    sourceLabel: 'DummyJSON',
    endpoint,
    externalId: record.id !== undefined && record.id !== null ? String(record.id) : null,
    tags: [],
    rawPayload: JSON.stringify(payload, null, 2),
  };
}

async function fetchFromZenQuotes(): Promise<NormalizedExternalQuote> {
  const endpoint = 'https://zenquotes.io/api/random';
  const payload = await fetchJsonWithTimeout(endpoint);
  if (!Array.isArray(payload) || payload.length === 0 || !payload[0] || typeof payload[0] !== 'object') {
    throw new Error('ZenQuotes returned an unexpected response shape.');
  }

  const first = payload[0] as Record<string, unknown>;
  const text = sanitizePlainText(first.q);
  const author = sanitizePlainText(first.a, 'Unknown') || 'Unknown';
  if (!text) {
    throw new Error('ZenQuotes returned an empty quote.');
  }

  const cleanSnapshot = {
    q: text,
    a: author,
  };

  return {
    text,
    author,
    sourceApi: 'zenquotes',
    sourceLabel: 'ZenQuotes',
    endpoint,
    externalId: null,
    tags: [],
    rawPayload: JSON.stringify(cleanSnapshot, null, 2),
  };
}

async function fetchFromStoic(): Promise<NormalizedExternalQuote> {
  const endpoint = 'https://stoic-quotes.com/api/quote';
  const payload = await fetchJsonWithTimeout(endpoint);
  if (!payload || typeof payload !== 'object') {
    throw new Error('Stoic Quotes returned an unexpected response shape.');
  }

  const record = payload as Record<string, unknown>;
  const text = sanitizePlainText(record.text);
  const author = sanitizePlainText(record.author, 'Unknown') || 'Unknown';
  if (!text) {
    throw new Error('Stoic Quotes returned an empty quote.');
  }

  return {
    text,
    author,
    sourceApi: 'stoic',
    sourceLabel: 'Stoic Quotes',
    endpoint,
    externalId: null,
    tags: ['stoicism'],
    rawPayload: JSON.stringify(payload, null, 2),
  };
}

async function fetchFromFavQs(): Promise<NormalizedExternalQuote> {
  const endpoint = 'https://favqs.com/api/qotd';
  const payload = await fetchJsonWithTimeout(endpoint);
  if (!payload || typeof payload !== 'object') {
    throw new Error('FavQs returned an unexpected response shape.');
  }

  const root = payload as Record<string, unknown>;
  const quoteObj = root.quote;
  if (!quoteObj || typeof quoteObj !== 'object') {
    throw new Error('FavQs response did not contain a quote object.');
  }

  const quoteRecord = quoteObj as Record<string, unknown>;
  const text = sanitizePlainText(quoteRecord.body);
  const author = sanitizePlainText(quoteRecord.author, 'Unknown') || 'Unknown';
  if (!text) {
    throw new Error('FavQs returned an empty quote.');
  }

  const tags = Array.isArray(quoteRecord.tags)
    ? quoteRecord.tags
        .map((tag) => sanitizePlainText(tag))
        .filter((tag) => tag.length > 0)
        .slice(0, 5)
    : [];

  const cleanSnapshot = {
    qotd_date: typeof root.qotd_date === 'string' ? root.qotd_date : undefined,
    quote: {
      id: quoteRecord.id ?? null,
      author,
      body: text,
      tags,
    },
  };

  return {
    text,
    author,
    sourceApi: 'favqs',
    sourceLabel: 'FavQs',
    endpoint,
    externalId: quoteRecord.id !== undefined && quoteRecord.id !== null ? String(quoteRecord.id) : null,
    tags,
    rawPayload: JSON.stringify(cleanSnapshot, null, 2),
  };
}

const fetchers: Record<QuoteSourceId, () => Promise<NormalizedExternalQuote>> = {
  dummyjson: fetchFromDummyJson,
  zenquotes: fetchFromZenQuotes,
  stoic: fetchFromStoic,
  favqs: fetchFromFavQs,
};

let autoRotationIndex = 0;
const AUTO_ROTATION_ORDER: QuoteSourceId[] = ['dummyjson', 'stoic', 'zenquotes', 'favqs'];

export async function fetchQuoteFromExternalApi(
  selection: QuoteProviderSelection,
): Promise<{ quote: NormalizedExternalQuote; fallbackUsed: boolean }> {
  let primaryOrder: QuoteSourceId[];

  if (selection === 'auto') {
    const start = autoRotationIndex % AUTO_ROTATION_ORDER.length;
    autoRotationIndex = (autoRotationIndex + 1) % AUTO_ROTATION_ORDER.length;
    primaryOrder = [
      ...AUTO_ROTATION_ORDER.slice(start),
      ...AUTO_ROTATION_ORDER.slice(0, start),
    ];
  } else {
    primaryOrder = [
      selection,
      ...AUTO_ROTATION_ORDER.filter((id) => id !== selection),
    ];
  }

  const errors: string[] = [];

  for (let i = 0; i < primaryOrder.length; i++) {
    const sourceId = primaryOrder[i];
    try {
      const normalized = await fetchers[sourceId]();
      return {
        quote: normalized,
        fallbackUsed: selection !== 'auto' && i > 0,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`${sourceId}: ${message}`);
    }
  }

  throw new Error(`Unable to fetch a quote from external APIs (${errors.join('; ')})`);
}

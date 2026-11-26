import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  clearHistory,
  deleteQuoteById,
  getHistoryStats,
  insertQuote,
  listQuotes,
  toggleFavoriteQuote,
} from './server/db.ts';
import { QUOTE_PROVIDERS, fetchQuoteFromExternalApi } from './server/quoteProviders.ts';
import type { QuoteProviderSelection } from './src/types/quote.ts';

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

function parseProviderSelection(raw: unknown): QuoteProviderSelection {
  if (
    raw === 'auto' ||
    raw === 'dummyjson' ||
    raw === 'zenquotes' ||
    raw === 'stoic' ||
    raw === 'favqs'
  ) {
    return raw;
  }
  return 'auto';
}

function parsePositiveId(raw: string): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    return null;
  }
  return num;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/providers', (_req, res) => {
    res.json({ providers: QUOTE_PROVIDERS });
  });

  app.get('/api/quotes/random', async (req, res) => {
    const requestedSource = parseProviderSelection(req.query.source);
    const startedAt = Date.now();

    try {
      const { quote: normalized, fallbackUsed } = await fetchQuoteFromExternalApi(requestedSource);
      const saved = insertQuote(normalized);
      const durationMs = Date.now() - startedAt;

      res.status(201).json({
        quote: saved,
        durationMs,
        fallbackUsed,
        requestedSource,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to fetch quote from external API.';
      res.status(502).json({
        error: message,
      });
    }
  });

  app.get('/api/quotes/history', (req, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 120) : '';
      const source = typeof req.query.source === 'string' ? req.query.source : '';
      const favoriteOnly = req.query.favorite === 'true';

      const quotes = listQuotes({
        search,
        source,
        favoriteOnly,
        limit: 200,
      });
      const stats = getHistoryStats();

      res.json({ quotes, stats });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load quote history.';
      res.status(500).json({ error: message });
    }
  });

  app.patch('/api/quotes/:id/favorite', (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid quote ID.' });
      return;
    }

    try {
      const updated = toggleFavoriteQuote(id);
      if (!updated) {
        res.status(404).json({ error: 'Quote not found in history.' });
        return;
      }
      res.json({ quote: updated, stats: getHistoryStats() });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update favorite status.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/quotes/history', (req, res) => {
    try {
      const includeFavorites = req.query.includeFavorites === 'true';
      const deletedCount = clearHistory(includeFavorites);
      res.json({ deletedCount, stats: getHistoryStats() });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to clear quote history.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/quotes/:id', (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid quote ID.' });
      return;
    }

    try {
      const deleted = deleteQuoteById(id);
      if (!deleted) {
        res.status(404).json({ error: 'Quote not found in history.' });
        return;
      }
      res.json({ deletedId: id, stats: getHistoryStats() });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to delete quote.';
      res.status(500).json({ error: message });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Commonplace server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { HistoryStats, QuoteRecord, QuoteSourceId } from '../src/types/quote.ts';

interface QuoteRow {
  id: number;
  text: string;
  author: string;
  source_api: string;
  source_label: string;
  endpoint: string;
  external_id: string | null;
  tags_json: string;
  raw_payload: string;
  is_favorite: number;
  created_at: string;
}

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'commonplace.db');
const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS quotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL,
    author TEXT NOT NULL,
    source_api TEXT NOT NULL,
    source_label TEXT NOT NULL,
    endpoint TEXT NOT NULL,
    external_id TEXT,
    tags_json TEXT NOT NULL DEFAULT '[]',
    raw_payload TEXT NOT NULL,
    is_favorite INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  CREATE INDEX IF NOT EXISTS idx_quotes_created_at ON quotes(created_at DESC, id DESC);
  CREATE INDEX IF NOT EXISTS idx_quotes_source_api ON quotes(source_api);
  CREATE INDEX IF NOT EXISTS idx_quotes_favorite ON quotes(is_favorite);
`);

function parseTags(tagsJson: string): string[] {
  try {
    const parsed: unknown = JSON.parse(tagsJson);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string').slice(0, 8);
    }
  } catch {
    // Ignore malformed JSON and return empty tags
  }
  return [];
}

function normalizeSourceId(value: string): QuoteSourceId {
  if (value === 'dummyjson' || value === 'zenquotes' || value === 'stoic' || value === 'favqs') {
    return value;
  }
  return 'dummyjson';
}

function mapRow(row: QuoteRow): QuoteRecord {
  return {
    id: row.id,
    text: row.text,
    author: row.author,
    sourceApi: normalizeSourceId(row.source_api),
    sourceLabel: row.source_label,
    endpoint: row.endpoint,
    externalId: row.external_id,
    tags: parseTags(row.tags_json),
    rawPayload: row.raw_payload,
    isFavorite: row.is_favorite === 1,
    createdAt: row.created_at,
  };
}

export interface InsertQuoteInput {
  text: string;
  author: string;
  sourceApi: QuoteSourceId;
  sourceLabel: string;
  endpoint: string;
  externalId: string | null;
  tags: string[];
  rawPayload: string;
}

const insertStmt = db.prepare(`
  INSERT INTO quotes (
    text,
    author,
    source_api,
    source_label,
    endpoint,
    external_id,
    tags_json,
    raw_payload
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

const selectByIdStmt = db.prepare(`
  SELECT id, text, author, source_api, source_label, endpoint, external_id, tags_json, raw_payload, is_favorite, created_at
  FROM quotes
  WHERE id = ?
`);

export function insertQuote(input: InsertQuoteInput): QuoteRecord {
  const result = insertStmt.run(
    input.text,
    input.author,
    input.sourceApi,
    input.sourceLabel,
    input.endpoint,
    input.externalId,
    JSON.stringify(input.tags),
    input.rawPayload,
  );
  const insertedId = Number(result.lastInsertRowid);
  const row = selectByIdStmt.get(insertedId) as QuoteRow | undefined;
  if (!row) {
    throw new Error('Failed to retrieve newly saved quote from SQLite.');
  }
  return mapRow(row);
}

export interface ListQuotesFilter {
  search?: string;
  source?: string;
  favoriteOnly?: boolean;
  limit?: number;
}

export function listQuotes(filter: ListQuotesFilter = {}): QuoteRecord[] {
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (filter.favoriteOnly) {
    conditions.push('is_favorite = 1');
  }

  if (
    filter.source &&
    (filter.source === 'dummyjson' ||
      filter.source === 'zenquotes' ||
      filter.source === 'stoic' ||
      filter.source === 'favqs')
  ) {
    conditions.push('source_api = ?');
    params.push(filter.source);
  }

  const trimmedSearch = filter.search?.trim();
  if (trimmedSearch) {
    conditions.push('(text LIKE ? OR author LIKE ?)');
    const pattern = `%${trimmedSearch}%`;
    params.push(pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const limitValue = typeof filter.limit === 'number' && filter.limit > 0 && filter.limit <= 500
    ? Math.floor(filter.limit)
    : 200;
  params.push(limitValue);

  const sql = `
    SELECT id, text, author, source_api, source_label, endpoint, external_id, tags_json, raw_payload, is_favorite, created_at
    FROM quotes
    ${whereClause}
    ORDER BY id DESC
    LIMIT ?
  `;

  const stmt = db.prepare(sql);
  const rows = stmt.all(...params) as unknown as QuoteRow[];
  return rows.map(mapRow);
}

const statsTotalsStmt = db.prepare(`
  SELECT
    COUNT(*) AS total_count,
    COALESCE(SUM(CASE WHEN is_favorite = 1 THEN 1 ELSE 0 END), 0) AS favorite_count,
    COUNT(DISTINCT LOWER(TRIM(author))) AS unique_authors
  FROM quotes
`);

const statsSourcesStmt = db.prepare(`
  SELECT source_api, COUNT(*) AS cnt
  FROM quotes
  GROUP BY source_api
`);

export function getHistoryStats(): HistoryStats {
  const totals = statsTotalsStmt.get() as
    | { total_count: number; favorite_count: number; unique_authors: number }
    | undefined;

  const breakdown: Record<QuoteSourceId, number> = {
    dummyjson: 0,
    zenquotes: 0,
    stoic: 0,
    favqs: 0,
  };

  const sourceRows = statsSourcesStmt.all() as unknown as Array<{ source_api: string; cnt: number }>;
  for (const row of sourceRows) {
    if (
      row.source_api === 'dummyjson' ||
      row.source_api === 'zenquotes' ||
      row.source_api === 'stoic' ||
      row.source_api === 'favqs'
    ) {
      breakdown[row.source_api] = Number(row.cnt);
    }
  }

  return {
    totalCount: Number(totals?.total_count ?? 0),
    favoriteCount: Number(totals?.favorite_count ?? 0),
    uniqueAuthors: Number(totals?.unique_authors ?? 0),
    sourceBreakdown: breakdown,
  };
}

const toggleFavoriteStmt = db.prepare(`
  UPDATE quotes
  SET is_favorite = CASE WHEN is_favorite = 1 THEN 0 ELSE 1 END
  WHERE id = ?
`);

export function toggleFavoriteQuote(id: number): QuoteRecord | null {
  const existing = selectByIdStmt.get(id) as QuoteRow | undefined;
  if (!existing) {
    return null;
  }
  toggleFavoriteStmt.run(id);
  const updated = selectByIdStmt.get(id) as QuoteRow | undefined;
  return updated ? mapRow(updated) : null;
}

const deleteByIdStmt = db.prepare(`
  DELETE FROM quotes
  WHERE id = ?
`);

export function deleteQuoteById(id: number): boolean {
  const result = deleteByIdStmt.run(id);
  return Number(result.changes) > 0;
}

const clearNonFavoritesStmt = db.prepare(`
  DELETE FROM quotes
  WHERE is_favorite = 0
`);

const clearAllStmt = db.prepare(`
  DELETE FROM quotes
`);

export function clearHistory(includeFavorites: boolean): number {
  const result = includeFavorites ? clearAllStmt.run() : clearNonFavoritesStmt.run();
  return Number(result.changes);
}

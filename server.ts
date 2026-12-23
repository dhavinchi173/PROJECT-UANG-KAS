import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '8mb' }));

// Load Firebase projectId from firebase-applet-config.json for cryptographic JWT verification (zero IAM needed)
let FIREBASE_PROJECT_ID = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
  FIREBASE_PROJECT_ID = raw.projectId || '';
} catch {
  FIREBASE_PROJECT_ID = '';
}

// --- Cryptographic Firebase ID Token Verification (RS256 via Google Public JWKS) ---
interface JwkKey {
  kid: string;
  kty: string;
  alg?: string;
  n: string;
  e: string;
  use?: string;
}
let cachedJwks: { keys: JwkKey[]; expiresAt: number } | null = null;

async function getGoogleJwks(): Promise<JwkKey[]> {
  if (cachedJwks && Date.now() < cachedJwks.expiresAt) {
    return cachedJwks.keys;
  }
  const res = await fetch(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
    { signal: AbortSignal.timeout(5000) },
  );
  if (!res.ok) throw new Error('Failed to fetch Google public JWKS');
  const body = (await res.json()) as { keys?: JwkKey[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  cachedJwks = { keys, expiresAt: Date.now() + 60 * 60 * 1000 }; // 1 hour cache
  return keys;
}

function base64UrlDecode(str: string): Buffer {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

interface AuthedRequest extends Request {
  authUid?: string;
  authEmail?: string;
}

async function verifyFirebaseBearer(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi login diperlukan untuk mengakses layanan ini.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    res.status(401).json({ error: 'Format token autentikasi tidak valid.' });
    return;
  }

  try {
    const header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8')) as { alg?: string; kid?: string };
    const payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8')) as {
      iss?: string;
      aud?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) {
      res.status(401).json({ error: 'Algoritma token tidak didukung.' });
      return;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= nowSec || !payload.iat || payload.iat > nowSec + 300) {
      res.status(401).json({ error: 'Token sesi telah kedaluwarsa. Silakan muat ulang halaman.' });
      return;
    }
    if (!FIREBASE_PROJECT_ID || payload.aud !== FIREBASE_PROJECT_ID) {
      res.status(401).json({ error: 'Audiens token tidak sesuai dengan aplikasi.' });
      return;
    }
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
      res.status(401).json({ error: 'Penerbit token tidak valid.' });
      return;
    }
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
      res.status(401).json({ error: 'Identitas pengguna tidak valid.' });
      return;
    }

    const keys = await getGoogleJwks();
    const jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
      res.status(401).json({ error: 'Kunci verifikasi sesi tidak ditemukan.' });
      return;
    }

    const pubKey = crypto.createPublicKey({ key: jwk as unknown as crypto.JsonWebKey, format: 'jwk' });
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const signatureValid = verifier.verify(pubKey, base64UrlDecode(parts[2]));
    if (!signatureValid) {
      res.status(401).json({ error: 'Tanda tangan token sesi tidak valid.' });
      return;
    }

    req.authUid = payload.sub;
    req.authEmail = payload.email;
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Gagal memverifikasi sesi login. Silakan masuk kembali.' });
  }
}

// --- Rate Limiter (keyed by verified UID or IP) ---
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(req: AuthedRequest, res: Response, maxPerMin = 25): boolean {
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'local';
  const key = req.authUid ? `uid:${req.authUid}` : `ip:${ip}`;
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= maxPerMin) {
    res.status(429).json({ error: 'Terlalu banyak permintaan dalam satu menit. Silakan coba lagi sebentar.' });
    return false;
  }
  bucket.count += 1;
  return true;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum tersedia di Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function handleAiError(err: unknown, res: Response) {
  console.error('AI API Error:', err);
  const message = err instanceof Error ? err.message : 'Layanan AI sedang tidak tersedia.';
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('GEMINI_API_KEY')) {
    res.status(503).json({
      error: 'Konfigurasi kunci API AI belum valid. Periksa pengaturan di Settings > Secrets.',
    });
    return;
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    res.status(429).json({
      error: 'Kuota layanan AI sedang penuh. Silakan coba kembali beberapa saat lagi.',
    });
    return;
  }
  res.status(500).json({ error: 'Gagal memproses permintaan AI. Anda tetap dapat mencatat transaksi secara manual.' });
}

// --- Health & Capability Status ---
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    app: 'UANG KAS',
    timezone: 'Asia/Jakarta',
    capabilities: {
      ai: Boolean(process.env.GEMINI_API_KEY),
      fx: true,
      fxProvider: 'Frankfurter (European Central Bank reference rates)',
      licensedMarketNews: Boolean(process.env.MARKET_DATA_API_KEY),
      authVerification: Boolean(FIREBASE_PROJECT_ID),
    },
  });
});

// --- Multi-Model & Platform Provider Status (Booleans only, never exposes secrets) ---
app.get('/api/providers/status', (_req, res) => {
  res.json({
    providers: [
      {
        id: 'gemini',
        name: 'Google Gemini (gemini-helium)',
        role: 'Orchestrator AI utama, NL parser, OCR struk & edukasi',
        available: Boolean(process.env.GEMINI_API_KEY),
        mode: process.env.GEMINI_API_KEY ? 'live' : 'unconfigured',
        note: process.env.GEMINI_API_KEY
          ? 'Terhubung server-side melalui Interactions API (store: false).'
          : 'GEMINI_API_KEY belum tersedia di Settings > Secrets.',
      },
      {
        id: 'anthropic',
        name: 'Claude Opus (Anthropic)',
        role: 'Opsional tinjauan arsitektur & penalaran lanjutan',
        available: Boolean(process.env.ANTHROPIC_API_KEY),
        mode: process.env.ANTHROPIC_API_KEY ? 'live' : 'unconfigured',
        note: process.env.ANTHROPIC_API_KEY
          ? 'Kunci terdeteksi (adapter siap).'
          : 'Belum dikonfigurasi (memerlukan ANTHROPIC_API_KEY di server).',
      },
      {
        id: 'elevenlabs',
        name: 'ElevenLabs Voice TTS',
        role: 'Ringkasan suara berkualitas studio',
        available: Boolean(process.env.ELEVENLABS_API_KEY),
        mode: process.env.ELEVENLABS_API_KEY ? 'live' : 'fallback',
        note: process.env.ELEVENLABS_API_KEY
          ? 'Kunci terdeteksi (adapter suara siap).'
          : 'Fallback opsional ke Web Speech API browser (diputar hanya atas klik pengguna).',
      },
      {
        id: 'higgsfield',
        name: 'Higgsfield Media',
        role: 'Produksi video/visual promosi opsional',
        available: Boolean(process.env.HIGGSFIELD_API_KEY),
        mode: process.env.HIGGSFIELD_API_KEY ? 'live' : 'unconfigured',
        note: 'Bukan pengganti animasi runtime aplikasi; hanya untuk aset media kampanye.',
      },
      {
        id: 'market_data',
        name: 'Licensed Market News / Tick API',
        role: 'Feed berita pasar & tick bursa real-time',
        available: Boolean(process.env.MARKET_DATA_API_KEY),
        mode: process.env.MARKET_DATA_API_KEY ? 'live' : 'fallback',
        note: process.env.MARKET_DATA_API_KEY
          ? 'Kunci penyedia berlisensi terdeteksi.'
          : 'Aktif menggunakan Frankfurter ECB (kurs harian) + widget resmi TradingView.',
      },
      {
        id: 'supabase',
        name: 'Supabase PostgreSQL',
        role: 'Target migrasi RDBMS opsional',
        available: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY),
        mode: process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY ? 'live' : 'unconfigured',
        note: 'Blueprint SQL DDL tersedia di /docs/SUPABASE_MIGRATION_BLUEPRINT.sql (belum dideploy).',
      },
    ],
  });
});

// --- Verified Official Institutional RSS Feeds (Strict host allowlist, zero SSRF, zero fake headlines) ---
const OFFICIAL_RSS_ALLOWLIST: Array<{
  id: string;
  publisher: string;
  country: string;
  category: string;
  url: string;
}> = [
  {
    id: 'fed-press',
    publisher: 'Federal Reserve',
    country: 'Amerika Serikat',
    category: 'Bank Sentral',
    url: 'https://www.federalreserve.gov/feeds/press_monetary.xml',
  },
  {
    id: 'boj-whatsnew',
    publisher: 'Bank of Japan',
    country: 'Jepang',
    category: 'Bank Sentral',
    url: 'https://www.boj.or.jp/en/rss/whatsnew.xml',
  },
];

let macroFeedCache: { fetchedAt: number; items: Array<Record<string, string>>; errors: string[] } | null = null;
const MACRO_TTL_MS = 30 * 60 * 1000;

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, '')
    .trim();
}

function parseSimpleRssItems(
  xml: string,
  meta: { id: string; publisher: string; country: string; category: string },
  retrievedAt: string,
): Array<Record<string, string>> {
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  return itemMatches.slice(0, 6).map((block, idx) => {
    const title = decodeXmlEntities((block.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
    const link = decodeXmlEntities((block.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || '');
    const pubDate = decodeXmlEntities((block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1] || '');
    const desc = decodeXmlEntities((block.match(/<description[^>]*>([\s\S]*?)<\/description>/i) || [])[1] || '');
    const safeUrl = /^https:\/\//i.test(link) ? link : '';
    const isHigh = /rate|monetary|policy|inflation|cpi|fomc|interest/i.test(title);
    return {
      id: `${meta.id}_${idx}`,
      title: title.slice(0, 200),
      publisher: meta.publisher,
      country: meta.country,
      url: safeUrl,
      publishedAt: pubDate || '',
      retrievedAt,
      category: meta.category,
      impact: isHigh ? 'High Impact' : 'Informational',
      sentiment: 'Neutral',
      verification: safeUrl ? 'VERIFIED' : 'UNVERIFIED',
      summary: desc.slice(0, 260) || 'Ringkasan resmi tersedia pada tautan institusi asli.',
    };
  }).filter((it) => Boolean(it.title));
}

app.get('/api/macro/feeds', async (_req, res) => {
  const now = Date.now();
  if (macroFeedCache && now - macroFeedCache.fetchedAt < MACRO_TTL_MS) {
    res.json({
      status: macroFeedCache.items.length > 0 ? 'Updated recently' : 'Offline',
      fetchedAt: new Date(macroFeedCache.fetchedAt).toISOString(),
      timezone: 'Asia/Jakarta',
      items: macroFeedCache.items,
      errors: macroFeedCache.errors,
      cached: true,
    });
    return;
  }

  const retrievedAt = new Date(now).toISOString();
  const collected: Array<Record<string, string>> = [];
  const errors: string[] = [];

  await Promise.all(
    OFFICIAL_RSS_ALLOWLIST.map(async (src) => {
      try {
        const upstream = await fetch(src.url, {
          headers: { 'User-Agent': 'UANG-KAS-Research-Reader/2.0' },
          signal: AbortSignal.timeout(5000),
        });
        if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
        const xml = await upstream.text();
        collected.push(...parseSimpleRssItems(xml, src, retrievedAt));
      } catch (err) {
        errors.push(`${src.publisher}: tidak dapat dijangkau (${err instanceof Error ? err.message : 'timeout'})`);
      }
    }),
  );

  macroFeedCache = { fetchedAt: now, items: collected, errors };
  res.json({
    status: collected.length > 0 ? 'Delayed' : 'Offline',
    fetchedAt: retrievedAt,
    timezone: 'Asia/Jakarta',
    items: collected,
    errors,
    cached: false,
  });
});

// --- Global Currency Intelligence Proxy (Frankfurter ECB Reference Rates, Zero Fake Numbers!) ---
interface CachedFx {
  sourceDate: string;
  fetchedAt: number;
  IDR: number;
  JPY: number;
}
let fxCache: CachedFx | null = null;
const FX_TTL_MS = 30 * 60 * 1000; // 30 min cache

app.get('/api/fx/rates', async (_req, res) => {
  const now = Date.now();
  if (fxCache && now - fxCache.fetchedAt < FX_TTL_MS) {
    res.json({
      status: 'Updated recently',
      provider: 'Frankfurter (ECB reference)',
      sourceDate: fxCache.sourceDate,
      fetchedAt: new Date(fxCache.fetchedAt).toISOString(),
      timezone: 'Asia/Jakarta',
      base: 'USD',
      rates: { IDR: fxCache.IDR, JPY: fxCache.JPY, USD: 1 },
      cached: true,
    });
    return;
  }

  try {
    const upstream = await fetch('https://api.frankfurter.app/latest?from=USD&to=IDR,JPY', {
      signal: AbortSignal.timeout(6000),
    });
    if (!upstream.ok) {
      throw new Error(`FX HTTP ${upstream.status}`);
    }
    const data = (await upstream.json()) as {
      date?: string;
      rates?: { IDR?: number; JPY?: number };
    };
    const idr = Number(data.rates?.IDR);
    const jpy = Number(data.rates?.JPY);
    if (!Number.isFinite(idr) || idr <= 0 || !Number.isFinite(jpy) || jpy <= 0) {
      throw new Error('Invalid FX rate payload');
    }

    fxCache = {
      sourceDate: data.date || new Date().toISOString().slice(0, 10),
      fetchedAt: now,
      IDR: idr,
      JPY: jpy,
    };

    res.json({
      status: 'Delayed', // ECB reference rates are daily reference rates, not real-time tick quotes
      provider: 'Frankfurter (ECB reference)',
      sourceDate: fxCache.sourceDate,
      fetchedAt: new Date(fxCache.fetchedAt).toISOString(),
      timezone: 'Asia/Jakarta',
      base: 'USD',
      rates: { IDR: fxCache.IDR, JPY: fxCache.JPY, USD: 1 },
      cached: false,
    });
  } catch (err) {
    console.error('FX Fetch Error:', err);
    if (fxCache) {
      res.json({
        status: 'Stale',
        provider: 'Frankfurter (ECB reference - cache lama)',
        sourceDate: fxCache.sourceDate,
        fetchedAt: new Date(fxCache.fetchedAt).toISOString(),
        timezone: 'Asia/Jakarta',
        base: 'USD',
        rates: { IDR: fxCache.IDR, JPY: fxCache.JPY, USD: 1 },
        cached: true,
        error: 'Gagal memperbarui kurs terbaru. Menampilkan snapshot terakhir.',
      });
      return;
    }
    res.status(503).json({
      status: 'Offline',
      provider: 'Frankfurter (ECB reference)',
      sourceDate: '',
      fetchedAt: new Date().toISOString(),
      timezone: 'Asia/Jakarta',
      base: 'USD',
      rates: { IDR: null, JPY: null, USD: 1 },
      cached: false,
      error: 'Layanan kurs mata uang sedang tidak dapat dijangkau dari server.',
    });
  }
});

const FxHistoryQuery = z.object({
  base: z.enum(['USD', 'JPY', 'IDR']).default('USD'),
  quote: z.enum(['USD', 'JPY', 'IDR']).default('IDR'),
  days: z.coerce.number().int().min(7).max(90).default(30),
});

const fxHistoryCache = new Map<string, { fetchedAt: number; points: Array<{ date: string; rate: number }>; provider: string }>();

app.get('/api/fx/history', async (req, res) => {
  const parsed = FxHistoryQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Parameter histori kurs tidak valid.' });
    return;
  }
  const { base, quote, days } = parsed.data;
  if (base === quote) {
    res.json({ points: [], provider: 'Identity', status: 'Live' });
    return;
  }

  const cacheKey = `${base}_${quote}_${days}`;
  const hit = fxHistoryCache.get(cacheKey);
  if (hit && Date.now() - hit.fetchedAt < 60 * 60 * 1000) {
    res.json({ points: hit.points, provider: hit.provider, status: 'Updated recently', cached: true });
    return;
  }

  const end = new Date();
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
  const startStr = start.toISOString().slice(0, 10);
  const endStr = end.toISOString().slice(0, 10);

  try {
    const url = `https://api.frankfurter.app/${startStr}..${endStr}?from=${base}&to=${quote}`;
    const upstream = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!upstream.ok) throw new Error(`FX History HTTP ${upstream.status}`);
    const data = (await upstream.json()) as { rates?: Record<string, Record<string, number>> };
    const points = Object.entries(data.rates || {})
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, obj]) => ({ date, rate: Number(obj[quote]) }))
      .filter((p) => Number.isFinite(p.rate) && p.rate > 0);

    const provider = 'Frankfurter (ECB reference)';
    fxHistoryCache.set(cacheKey, { fetchedAt: Date.now(), points, provider });
    res.json({ points, provider, status: 'Delayed', cached: false });
  } catch (err) {
    console.error('FX History Error:', err);
    if (hit) {
      res.json({ points: hit.points, provider: hit.provider, status: 'Stale', cached: true });
      return;
    }
    res.status(503).json({
      points: [],
      provider: 'Frankfurter (ECB reference)',
      status: 'Offline',
      error: 'Histori kurs sementara tidak tersedia.',
    });
  }
});

// 1. Natural Language Indonesian Transaction Parser (Protected)
const ParseTxSchema = z.object({
  text: z.string().min(2).max(500),
  todayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  walletNames: z.array(z.string().max(60)).max(30).optional().default([]),
  categoryNames: z.array(z.string().max(60)).max(60).optional().default([]),
});

app.post('/api/ai/parse-transaction', verifyFirebaseBearer, async (req: AuthedRequest, res) => {
  if (!checkRateLimit(req, res)) return;
  const parsed = ParseTxSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Input kalimat transaksi tidak valid.' });
    return;
  }

  try {
    const ai = getGeminiClient();
    const { text, todayDate, walletNames, categoryNames } = parsed.data;
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `Anda adalah parser transaksi keuangan Indonesia untuk aplikasi UANG KAS.
Tugas Anda mengekstrak struktur transaksi dari bahasa alami Indonesia.
Aturan normalisasi Rupiah:
- "1,5jt" / "1.5 juta" -> 1500000
- "500rb" / "500k" / "500 ribu" -> 500000
- "25 rebu" -> 25000
- "2M" -> 2000000 jika konteksnya jelas dua juta rupiah.
- Jangan mengarang angka. Jika nominal tidak jelas atau tidak disebut, kembalikan amount: null dan confidence: "low" serta catat di ambiguousNotes.
- Gunakan tanggal default ${todayDate} jika pengguna tidak menyebutkan tanggal.
- Jenis hanya boleh: "income", "expense", atau "transfer".
- Cocokkan nama kategori terdekat dari daftar: ${categoryNames.join(', ') || 'Gaji, Makanan & Minuman, Transportasi, Belanja Kebutuhan, Utilitas & Listrik, Hiburan, Langganan, Lainnya'}.
- Cocokkan nama dompet terdekat dari daftar: ${walletNames.join(', ') || '(belum ada dompet)'}.
- Output WAJIB JSON sesuai skema.`,
      input: `Teks pengguna: "${text}"`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['income', 'expense', 'transfer'] },
            amount: { type: ['integer', 'null'] },
            categoryName: { type: 'string' },
            walletHint: { type: 'string' },
            toWalletHint: { type: 'string' },
            merchant: { type: 'string' },
            description: { type: 'string' },
            date: { type: 'string' },
            confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
            ambiguousNotes: { type: 'array', items: { type: 'string' } },
          },
          required: ['type', 'amount', 'categoryName', 'walletHint', 'merchant', 'description', 'date', 'confidence', 'ambiguousNotes'],
        },
      },
    });

    const jsonStr = interaction.output_text?.trim();
    if (!jsonStr) {
      res.status(502).json({ error: 'Respons AI kosong.' });
      return;
    }
    res.json({ draft: JSON.parse(jsonStr) });
  } catch (err) {
    handleAiError(err, res);
  }
});

// 2. Receipt OCR & Vision Extractor (Protected)
const ScanReceiptSchema = z.object({
  imageBase64: z.string().min(50).max(6_500_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  todayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  categoryNames: z.array(z.string().max(60)).max(60).optional().default([]),
});

app.post('/api/ai/scan-receipt', verifyFirebaseBearer, async (req: AuthedRequest, res) => {
  if (!checkRateLimit(req, res, 12)) return;
  const parsed = ScanReceiptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Format gambar struk tidak didukung. Gunakan JPG, PNG, atau WEBP maksimal 5 MB.' });
    return;
  }

  try {
    const ai = getGeminiClient();
    const { imageBase64, mimeType, todayDate, categoryNames } = parsed.data;
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `Anda adalah sistem OCR/vision ekstraksi struk belanja Indonesia untuk UANG KAS.
Aturan ketat:
- Ekstrak data hanya yang benar-benar terbaca pada gambar. JANGAN mengarang angka, tanggal, atau item.
- Semua nominal dikembalikan sebagai bilangan bulat Rupiah (integer).
- Jika grandTotal atau tanggal tidak terbaca jelas, kembalikan null dan cantumkan field tersebut di uncertainFields.
- Tanggal default kosong/null jika tidak terbaca (konteks hari ini: ${todayDate}).
- Pilih suggestedCategory terdekat dari: ${categoryNames.join(', ') || 'Makanan & Minuman, Belanja Kebutuhan, Transportasi, Utilitas & Listrik, Kesehatan, Lainnya'}.`,
      input: [
        { type: 'image', mime_type: mimeType, data: imageBase64 },
        { type: 'text', text: 'Ekstrak informasi merchant, tanggal, daftar item, subtotal, pajak, diskon, grand total, metode pembayaran, dan kategori dari struk ini.' },
      ],
      generation_config: { thinking_level: 'medium' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            merchant: { type: 'string' },
            date: { type: ['string', 'null'] },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  qty: { type: 'number' },
                  price: { type: 'integer' },
                },
                required: ['name', 'qty', 'price'],
              },
            },
            subtotal: { type: ['integer', 'null'] },
            tax: { type: ['integer', 'null'] },
            discount: { type: ['integer', 'null'] },
            grandTotal: { type: ['integer', 'null'] },
            paymentMethod: { type: 'string' },
            suggestedCategory: { type: 'string' },
            confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
            uncertainFields: { type: 'array', items: { type: 'string' } },
          },
          required: ['merchant', 'date', 'items', 'subtotal', 'tax', 'discount', 'grandTotal', 'paymentMethod', 'suggestedCategory', 'confidence', 'uncertainFields'],
        },
      },
    });

    const jsonStr = interaction.output_text?.trim();
    if (!jsonStr) {
      res.status(502).json({ error: 'Ekstraksi struk tidak menghasilkan data.' });
      return;
    }
    res.json({ extraction: JSON.parse(jsonStr) });
  } catch (err) {
    handleAiError(err, res);
  }
});

// 2b. V4 Hybrid OCR Classification (Text-only! No raw image uploaded unless user chooses Vision fallback)
const ClassifyReceiptSchema = z.object({
  ocrText: z.string().min(4).max(4000),
  expenseCategories: z.array(z.string().max(60)).max(40).optional().default([]),
  incomeCategories: z.array(z.string().max(60)).max(30).optional().default([]),
});

app.post('/api/ai/classify-receipt', verifyFirebaseBearer, async (req: AuthedRequest, res) => {
  if (!checkRateLimit(req, res, 20)) return;
  const parsed = ClassifyReceiptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Teks OCR tidak valid untuk diklasifikasikan.' });
    return;
  }
  try {
    const ai = getGeminiClient();
    const { ocrText, expenseCategories, incomeCategories } = parsed.data;
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `Anda adalah klasifikator transaksi finansial Indonesia untuk UANG KAS.
Tugas: klasifikasikan TEKS hasil OCR lokal ke jenis transaksi dan kategori.
Aturan ketat:
- JANGAN mengarang nominal, merchant, atau tanggal baru yang tidak tertulis di teks OCR.
- Bedakan tegas antara pembelian (expense), transfer antar rekening/tabungan keluarga (transfer), dan pemasukan/refund/gaji (income).
- Kategori expense yang tersedia: ${expenseCategories.join(', ') || 'Makanan & Minuman, Belanja Kebutuhan, Transportasi, Utilitas & Listrik, Kesehatan, Hiburan, Pendidikan, Lainnya'}.
- Kategori income yang tersedia: ${incomeCategories.join(', ') || 'Gaji, Bisnis, Freelance, Refund, Pemasukan Lainnya'}.`,
      input: ocrText,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            transactionType: { type: 'string', enum: ['income', 'expense', 'transfer'] },
            category: { type: 'string' },
            merchantHint: { type: ['string', 'null'] },
            reasoning: { type: 'string' },
            confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          },
          required: ['transactionType', 'category', 'merchantHint', 'reasoning', 'confidence'],
        },
      },
    });
    const jsonStr = interaction.output_text?.trim();
    if (!jsonStr) {
      res.status(502).json({ error: 'Klasifikasi AI tidak menghasilkan output.' });
      return;
    }
    res.json({ classification: JSON.parse(jsonStr) });
  } catch (err) {
    handleAiError(err, res);
  }
});

// 2c. V4 Creative Design Agent — Isolated Theme Proposal (never modifies source code directly)
const DesignProposalSchema = z.object({
  command: z.string().min(4).max(300),
});

app.post('/api/ai/design-proposal', verifyFirebaseBearer, async (req: AuthedRequest, res) => {
  if (!checkRateLimit(req, res, 15)) return;
  const parsed = DesignProposalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Perintah desain minimal 4 dan maksimal 300 karakter.' });
    return;
  }
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `Anda adalah UANG KAS Creative Design Agent (Institutional Fintech x Editorial Brutalism).
Buat proposal palet warna & tipografi terisolasi sesuai perintah pengguna.
Aturan ketat:
- Pastikan kontras teks terhadap canvas & surface sangat tinggi (mudah dibaca untuk angka keuangan).
- Semua kode warna wajib format hex 6 digit #RRGGBB.
- Hindari warna neon menyilaukan.`,
      input: parsed.data.command,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            rationale: { type: 'string' },
            density: { type: 'string', enum: ['compact', 'comfortable'] },
            tokens: {
              type: 'object',
              properties: {
                canvas: { type: 'string' },
                surface: { type: 'string' },
                surfaceMuted: { type: 'string' },
                border: { type: 'string' },
                text: { type: 'string' },
                muted: { type: 'string' },
                accent: { type: 'string' },
                accentText: { type: 'string' },
                radiusPx: { type: 'integer' },
                fontPreset: { type: 'string', enum: ['jakarta_dm', 'mono_terminal', 'editorial_jp', 'archivo_inter'] },
                shadowStyle: { type: 'string', enum: ['flat', 'subtle', 'elevated'] },
                isDarkBase: { type: 'boolean' },
              },
              required: ['canvas', 'surface', 'surfaceMuted', 'border', 'text', 'muted', 'accent', 'accentText', 'radiusPx', 'fontPreset', 'shadowStyle', 'isDarkBase'],
            },
          },
          required: ['title', 'rationale', 'density', 'tokens'],
        },
      },
    });
    const jsonStr = interaction.output_text?.trim();
    if (!jsonStr) {
      res.status(502).json({ error: 'Design Agent tidak menghasilkan proposal.' });
      return;
    }
    res.json({ proposal: JSON.parse(jsonStr) });
  } catch (err) {
    handleAiError(err, res);
  }
});

// 3. Contextual AI Financial Advisor (Protected, backwards compatible)
const SnapshotSchema = z.object({
  monthKey: z.string().max(10),
  totalBalance: z.number(),
  liquidBalance: z.number(),
  monthlyIncome: z.number(),
  monthlyExpense: z.number(),
  monthlyEssentialExpense: z.number(),
  monthlyNetCashFlow: z.number(),
  savingsRate: z.number().nullable(),
  postedTxCount: z.number(),
  topCategories: z.array(z.object({ name: z.string(), amount: z.number(), share: z.number() })).max(10),
  goalsSummary: z.array(z.object({ name: z.string(), current: z.number(), target: z.number(), targetDate: z.string() })).max(10),
  budgetSummary: z.array(z.object({ name: z.string(), limit: z.number(), spent: z.number() })).max(12),
  savingsStrategy: z.string().max(40),
  fxContext: z.string().max(240).optional(),
  sharedSavingsContext: z.string().max(240).optional(),
});

const AnalyzeSchema = z.object({
  question: z.string().min(2).max(1200),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(2000) }))
    .max(12)
    .optional()
    .default([]),
  snapshot: SnapshotSchema,
});

app.post('/api/ai/analyze', verifyFirebaseBearer, async (req: AuthedRequest, res) => {
  if (!checkRateLimit(req, res)) return;
  const parsed = AnalyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Format pertanyaan atau ringkasan keuangan tidak valid.' });
    return;
  }

  try {
    const ai = getGeminiClient();
    const { question, history, snapshot } = parsed.data;
    const contextText = JSON.stringify(snapshot);
    const historyBlock = history.map((m) => `${m.role === 'user' ? 'Pengguna' : 'Asisten'}: ${m.content}`).join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `Anda adalah Asisten Keuangan Pribadi untuk aplikasi UANG KAS berbahasa Indonesia.
Prinsip kejujuran & akurasi wajib:
1. Semua saldo, pemasukan, pengeluaran, kategori, anggaran, dan target HARUS merujuk pada DATA TEROTORISASI berikut. Dilarang mengarang angka atau transaksi fiktif.
2. Jika postedTxCount == 0 atau data belum cukup, nyatakan terus terang bahwa data belum mencukupi dan arahkan pengguna mencatat data aktual terlebih dahulu.
3. Pisahkan jawaban secara jelas dalam 4 label singkat bila relevan:
   - **Fakta Terverifikasi**: angka langsung dari data pengguna
   - **Metrik Terhitung**: rasio/selisih aritmatika
   - **Estimasi**: proyeksi bersyarat (nyatakan asumsinya)
   - **Saran Praktis**: langkah konkret yang realistis dan manusiawi
4. Jangan menjamin imbal hasil investasi atau bertindak sebagai penasihat investasi berizin; gunakan nada edukatif, tenang, dan profesional.
5. Gunakan format Rupiah Indonesia (contoh: Rp1.500.000).`,
      input: `DATA TEROTORISASI (${snapshot.monthKey}):\n${contextText}\n\nRIWAYAT SINGKAT:\n${historyBlock || '(awal percakapan)'}\n\nPERTANYAAN PENGGUNA:\n${question}`,
      generation_config: { thinking_level: 'low' },
    });

    res.json({ answer: interaction.output_text?.trim() || 'Maaf, belum ada respons yang dapat ditampilkan.' });
  } catch (err) {
    handleAiError(err, res);
  }
});

// 4. Structured AI Financial Recommendations (Protected)
const RecSchema = z.object({ snapshot: SnapshotSchema });

app.post('/api/ai/recommendations', verifyFirebaseBearer, async (req: AuthedRequest, res) => {
  if (!checkRateLimit(req, res, 10)) return;
  const parsed = RecSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Data ringkasan keuangan tidak valid.' });
    return;
  }

  try {
    const ai = getGeminiClient();
    const { snapshot } = parsed.data;
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `Buat 3 rekomendasi keuangan pribadi yang realistis dan terukur dalam Bahasa Indonesia berdasarkan data aktual pengguna.
Jika data masih sedikit (postedTxCount == 0), buat 3 rekomendasi langkah awal pencatatan & perencanaan tanpa mengarang angka transaksi.
Jangan pernah mengarang histori yang tidak ada di snapshot. Gunakan JSON terstruktur.`,
      input: `Snapshot keuangan pengguna (${snapshot.monthKey}): ${JSON.stringify(snapshot)}`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  situation: { type: 'string' },
                  supportingData: { type: 'string' },
                  suggestedAction: { type: 'string' },
                  expectedImpact: { type: 'string' },
                  assumptions: { type: 'string' },
                  confidence: { type: 'string', enum: ['Tinggi', 'Sedang', 'Rendah'] },
                  timeHorizon: { type: 'string' },
                },
                required: ['title', 'situation', 'supportingData', 'suggestedAction', 'expectedImpact', 'assumptions', 'confidence', 'timeHorizon'],
              },
            },
          },
          required: ['recommendations'],
        },
      },
    });

    const jsonStr = interaction.output_text?.trim();
    if (!jsonStr) {
      res.status(502).json({ error: 'Respons rekomendasi AI kosong.' });
      return;
    }
    res.json(JSON.parse(jsonStr));
  } catch (err) {
    handleAiError(err, res);
  }
});

// 5. Phase 8 — Advanced Multi-Specialist AI Orchestrator (7-part structured output + 3 scenarios)
const OrchestrateSchema = z.object({
  specialist: z.enum(['auto', 'cashflow', 'savings', 'budget', 'forecast', 'fx', 'market', 'education']),
  prompt: z.string().min(2).max(1200),
  snapshot: SnapshotSchema,
});

const SPECIALIST_ROLES: Record<string, string> = {
  auto: 'Koordinator Spesialis Keuangan UANG KAS (pilih sudut pandang paling relevan dari pertanyaan)',
  cashflow: 'Spesialis Analisis Arus Kas & Likuiditas',
  savings: 'Spesialis Strategi Tabungan & Dana Darurat',
  budget: 'Spesialis Pengendalian Anggaran & Kebiasaan Belanja',
  forecast: 'Spesialis Proyeksi & Skenario Keuangan',
  fx: 'Spesialis Wawasan Mata Uang (IDR / JPY / USD)',
  market: 'Spesialis Edukasi Pasar Global & Risiko',
  education: 'Edukator Literasi Keuangan Pribadi',
};

app.post('/api/ai/orchestrate', verifyFirebaseBearer, async (req: AuthedRequest, res) => {
  if (!checkRateLimit(req, res, 12)) return;
  const parsed = OrchestrateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Permintaan orchestrator AI tidak valid.' });
    return;
  }

  try {
    const ai = getGeminiClient();
    const { specialist, prompt, snapshot } = parsed.data;
    const roleLabel = SPECIALIST_ROLES[specialist];

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `Anda berperan sebagai ${roleLabel} untuk aplikasi UANG KAS (Bahasa Indonesia).
Wajib patuh:
- Gunakan HANYA fakta dari snapshot terotorisasi. Jangan mengarang saldo, transaksi, berita pasar, atau imbal hasil.
- Untuk skenario tabungan, wajib kembalikan 3 skenario ("Konservatif", "Seimbang", "Berorientasi Target") dalam bilangan bulat Rupiah berdasarkan arus kas bersih aktual; jika postedTxCount == 0, gunakan nilai 0 dan jelaskan alasannya.
- Jangan bertindak sebagai penasihat investasi berizin; pisahkan tegas antara Tabungan Aman dan Edukasi Investasi.
- Kembalikan JSON terstruktur 7 bagian.`,
      input: `SPESIALIS: ${roleLabel}\nDATA SNAPSHOT (${snapshot.monthKey}):\n${JSON.stringify(snapshot)}\n\nPERTANYAAN:\n${prompt}`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            specialist: { type: 'string' },
            summary: { type: 'string' },
            verifiedFacts: { type: 'array', items: { type: 'string' } },
            calculatedMetrics: { type: 'array', items: { type: 'string' } },
            estimates: { type: 'array', items: { type: 'string' } },
            risksAndConstraints: { type: 'array', items: { type: 'string' } },
            actionPlan: { type: 'array', items: { type: 'string' } },
            assumptions: { type: 'string' },
            confidence: { type: 'string', enum: ['Tinggi', 'Sedang', 'Rendah'] },
            scenarios: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string', enum: ['Konservatif', 'Seimbang', 'Berorientasi Target'] },
                  monthlySavingsIDR: { type: 'integer' },
                  projected6MonthsIDR: { type: 'integer' },
                  note: { type: 'string' },
                },
                required: ['name', 'monthlySavingsIDR', 'projected6MonthsIDR', 'note'],
              },
            },
          },
          required: ['specialist', 'summary', 'verifiedFacts', 'calculatedMetrics', 'estimates', 'risksAndConstraints', 'actionPlan', 'assumptions', 'confidence', 'scenarios'],
        },
      },
    });

    const jsonStr = interaction.output_text?.trim();
    if (!jsonStr) {
      res.status(502).json({ error: 'Respons AI orchestrator kosong.' });
      return;
    }
    res.json({ advice: JSON.parse(jsonStr) });
  } catch (err) {
    handleAiError(err, res);
  }
});

// Mount Vite in dev or static dist in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // In middlewareMode without an exposed HMR WebSocket port, Vite 8's @vite/client
    // still attempts a WebSocket connection to port 24678, triggering
    // "WebSocket closed without opened." Return early in connect() and guard ws?.send()
    // so updateStyle, removeStyle, ErrorOverlay, and import.meta.hot stay functional.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replace('const socket = options.createConnection();', 'return;')
          .replace('ws.send(JSON.stringify(data));', 'ws?.send(JSON.stringify(data));');
        res.setHeader('Cache-Control', 'no-cache');
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UANG KAS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

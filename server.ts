import express from 'express';
import type { Request, Response } from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MAX_FILE_BYTES = 30 * 1024 * 1024;

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('fe80')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateIp(lower.slice(7));
    }
    return false;
  }
  return true;
}

function normalizeRemoteUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());

  // Google Sheets share link -> XLSX export
  if (parsed.hostname === 'docs.google.com' && parsed.pathname.includes('/spreadsheets/d/')) {
    const match = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (match && !parsed.pathname.endsWith('/export')) {
      const sheetId = match[1];
      const gidMatch = parsed.hash.match(/gid=(\d+)/) || parsed.search.match(/gid=(\d+)/);
      const gidQuery = gidMatch ? `&gid=${gidMatch[1]}` : '';
      return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=xlsx${gidQuery}`;
    }
  }

  // GitHub blob link -> raw.githubusercontent.com
  if (parsed.hostname === 'github.com' && parsed.pathname.includes('/blob/')) {
    const parts = parsed.pathname.split('/blob/');
    if (parts.length === 2) {
      return `https://raw.githubusercontent.com${parts[0]}/${parts[1]}`;
    }
  }

  // Dropbox share link -> direct download
  if (parsed.hostname.endsWith('dropbox.com')) {
    parsed.searchParams.set('dl', '1');
    return parsed.toString();
  }

  return parsed.toString();
}

async function assertSafeHostname(urlObj: URL): Promise<void> {
  if (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') {
    throw new Error('Seuls les protocoles HTTP et HTTPS sont autorisés.');
  }

  const host = urlObj.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Hôte local ou privé non autorisé.');
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error('Adresse IP privée non autorisée.');
    }
    return;
  }

  const records = await dns.lookup(host, { all: true });
  if (records.length === 0) {
    throw new Error('Impossible de résoudre le nom de domaine.');
  }
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error('Adresse IP cible non autorisée.');
    }
  }
}

function extractFilename(urlStr: string, contentDisposition: string | null): string {
  if (contentDisposition) {
    const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;\n]+)/i);
    if (utf8Match?.[1]) {
      return decodeURIComponent(utf8Match[1].trim());
    }
    const asciiMatch = contentDisposition.match(/filename="?([^";\n]+)"?/i);
    if (asciiMatch?.[1]) {
      return asciiMatch[1].trim();
    }
  }
  try {
    const u = new URL(urlStr);
    const seg = u.pathname.split('/').filter(Boolean).pop();
    if (seg) return decodeURIComponent(seg);
  } catch {
    // ignore
  }
  return 'fichier-distant';
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/fetch-remote', async (req: Request, res: Response) => {
    try {
      const body = req.body as { url?: unknown } | undefined;
      const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
      if (!rawUrl) {
        res.status(400).json({ error: 'Veuillez fournir une URL valide.' });
        return;
      }

      const normalizedUrl = normalizeRemoteUrl(rawUrl);
      const parsedUrl = new URL(normalizedUrl);
      await assertSafeHostname(parsedUrl);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 20000);

      try {
        const upstream = await fetch(parsedUrl.toString(), {
          signal: controller.signal,
          headers: {
            'User-Agent': 'FFBC-Palmares-Analyzer/1.0',
            Accept: '*/*',
          },
          redirect: 'follow',
        });

        if (!upstream.ok) {
          res.status(upstream.status).json({
            error: `Échec du téléchargement (${upstream.status} ${upstream.statusText}).`,
          });
          return;
        }

        const contentLengthHeader = upstream.headers.get('content-length');
        if (contentLengthHeader && Number(contentLengthHeader) > MAX_FILE_BYTES) {
          res.status(413).json({ error: 'Le fichier dépasse la taille maximale autorisée (30 Mo).' });
          return;
        }

        const buffer = Buffer.from(await upstream.arrayBuffer());
        if (buffer.byteLength > MAX_FILE_BYTES) {
          res.status(413).json({ error: 'Le fichier dépasse la taille maximale autorisée (30 Mo).' });
          return;
        }

        const filename = extractFilename(
          upstream.url || parsedUrl.toString(),
          upstream.headers.get('content-disposition'),
        );

        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('X-Source-Filename', encodeURIComponent(filename));
        res.setHeader('X-Resolved-Url', encodeURIComponent(upstream.url || parsedUrl.toString()));
        res.setHeader(
          'X-Upstream-Content-Type',
          upstream.headers.get('content-type') || 'application/octet-stream',
        );
        res.send(buffer);
      } finally {
        clearTimeout(timeoutId);
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.name === 'AbortError'
            ? 'Délai dépassé lors de la récupération du fichier distant.'
            : err.message
          : 'Erreur inconnue lors du chargement de l’URL.';
      res.status(400).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FFBC Palmarès server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

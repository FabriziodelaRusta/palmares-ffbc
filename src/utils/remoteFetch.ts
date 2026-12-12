function normalizeRemoteUrlClient(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());

  if (parsed.hostname === 'docs.google.com' && parsed.pathname.includes('/spreadsheets/d/')) {
    const match = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (match && !parsed.pathname.endsWith('/export')) {
      const sheetId = match[1];
      const gidMatch = parsed.hash.match(/gid=(\d+)/) || parsed.search.match(/gid=(\d+)/);
      const gidQuery = gidMatch ? `&gid=${gidMatch[1]}` : '';
      return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=xlsx${gidQuery}`;
    }
  }

  if (parsed.hostname === 'github.com' && parsed.pathname.includes('/blob/')) {
    const parts = parsed.pathname.split('/blob/');
    if (parts.length === 2) {
      return `https://raw.githubusercontent.com${parts[0]}/${parts[1]}`;
    }
  }

  if (parsed.hostname.endsWith('dropbox.com')) {
    parsed.searchParams.set('dl', '1');
    return parsed.toString();
  }

  return parsed.toString();
}

function filenameFromUrl(urlStr: string): string {
  try {
    const u = new URL(urlStr);
    const seg = u.pathname.split('/').filter(Boolean).pop();
    if (seg && seg !== 'export') return decodeURIComponent(seg);
  } catch {
    // ignore
  }
  return 'fichier-distant.xlsx';
}

export async function fetchRemoteSpreadsheet(
  targetUrl: string,
): Promise<{ buffer: ArrayBuffer; fileName: string }> {
  try {
    const res = await fetch('/api/fetch-remote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: targetUrl }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (res.ok && !contentType.includes('text/html')) {
      const headerFn = res.headers.get('X-Source-Filename');
      const fileName = headerFn ? decodeURIComponent(headerFn) : filenameFromUrl(targetUrl);
      const buffer = await res.arrayBuffer();
      return { buffer, fileName };
    }

    if (res.status !== 404 && res.status !== 405 && !contentType.includes('text/html')) {
      let msg = `Erreur HTTP ${res.status}`;
      try {
        const data = (await res.json()) as { error?: string };
        if (data.error) msg = data.error;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Failed to fetch') && !err.message.includes('NetworkError')) {
      throw err;
    }
  }

  // Fallback direct browser fetch (static hosting such as GitHub Pages)
  const normalized = normalizeRemoteUrlClient(targetUrl);
  try {
    const directRes = await fetch(normalized, { redirect: 'follow' });
    if (!directRes.ok) {
      throw new Error(`Échec du téléchargement (${directRes.status} ${directRes.statusText}).`);
    }
    const buffer = await directRes.arrayBuffer();
    const fileName = filenameFromUrl(directRes.url || normalized);
    return { buffer, fileName };
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        'Le serveur distant bloque l’accès direct depuis GitHub Pages (CORS). Téléchargez le fichier sur votre appareil puis importez-le comme fichier local.',
      );
    }
    throw err;
  }
}

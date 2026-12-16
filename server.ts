import express from 'express';
import path from 'path';
import * as XLSX from 'xlsx';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = path.resolve(process.cwd());
const SPREADSHEET_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;
const MAX_XLSX_BYTES = 25 * 1024 * 1024; // 25 MB safety limit
const FETCH_TIMEOUT_MS = 15000;

function extractTitleFromDisposition(header: string | null): string {
  if (!header) return '';
  const utf8Match = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]).replace(/\.xlsx$/i, '').trim();
    } catch {
      // Fallback to basic filename parsing
    }
  }
  const basicMatch = header.match(/filename="?([^";]+)"?/i);
  if (basicMatch?.[1]) {
    return basicMatch[1].replace(/\.xlsx$/i, '').trim();
  }
  return '';
}

function sheetToGrid(workbook: XLSX.WorkBook, sheetName: string): string[][] {
  const ws = workbook.Sheets[sheetName];
  if (!ws) return [];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    raw: false,
    defval: '',
  });
  return rows.map((row) =>
    Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : []
  );
}

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'BlackCoat-COD-Dashboard/1.0',
      },
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchCsvFallback(
  spreadsheetId: string,
  preferredSheet?: string
): Promise<{ title: string; sheets: string[]; grids: Record<string, string[][]> } | null> {
  const sheetQuery = preferredSheet
    ? `&sheet=${encodeURIComponent(preferredSheet)}`
    : '';
  const gvizUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
    spreadsheetId
  )}/gviz/tq?tqx=out:csv${sheetQuery}`;

  const res = await fetchWithTimeout(gvizUrl);
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok || res.url.includes('accounts.google.com') || contentType.includes('text/html')) {
    return null;
  }

  const csvText = await res.text();
  if (!csvText.trim()) return null;

  const wb = XLSX.read(csvText, { type: 'string' });
  const sheetName = preferredSheet || wb.SheetNames[0] || 'Sheet1';
  const grid = sheetToGrid(wb, wb.SheetNames[0] || sheetName);

  return {
    title: 'Shared Google Sheet',
    sheets: [sheetName],
    grids: { [sheetName]: grid },
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  app.get('/healthz', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/sheets/sync', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    const spreadsheetId =
      typeof req.query.spreadsheetId === 'string'
        ? req.query.spreadsheetId.trim()
        : '';
    const preferredSheet =
      typeof req.query.sheet === 'string' ? req.query.sheet.trim().slice(0, 120) : '';
    const preferredDepositSheet =
      typeof req.query.depositSheet === 'string'
        ? req.query.depositSheet.trim().slice(0, 120)
        : '';

    if (!SPREADSHEET_ID_REGEX.test(spreadsheetId)) {
      res.status(400).json({
        error: 'Invalid Google Spreadsheet ID. Paste a valid Google Sheet URL or ID.',
      });
      return;
    }

    const exportUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
      spreadsheetId
    )}/export?format=xlsx`;

    try {
      const upstream = await fetchWithTimeout(exportUrl);
      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();

      if (upstream.status === 404) {
        res.status(404).json({
          error: 'Spreadsheet not found. Verify the Google Sheet URL or ID.',
        });
        return;
      }

      const redirectedToLogin = upstream.url.includes('accounts.google.com');
      const isHtmlResponse = contentType.includes('text/html');

      if (!upstream.ok || redirectedToLogin || isHtmlResponse) {
        // Attempt CSV fallback in case sheet allows viewing/gviz while blocking xlsx export
        const fallback = await fetchCsvFallback(spreadsheetId, preferredSheet || undefined);
        if (fallback) {
          res.json({
            spreadsheetId,
            title: fallback.title,
            sheets: fallback.sheets,
            activeSheet: fallback.sheets[0],
            depositSheet: null,
            grids: fallback.grids,
          });
          return;
        }

        res.status(403).json({
          error:
            'Unable to read this Google Sheet. In Google Sheets, click Share -> General access -> set to "Anyone with the link" (Viewer), then click Sync again.',
        });
        return;
      }

      const contentLength = Number(upstream.headers.get('content-length') || '0');
      if (contentLength > MAX_XLSX_BYTES) {
        res.status(413).json({ error: 'Spreadsheet exceeds the 25 MB size limit.' });
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (arrayBuf.byteLength > MAX_XLSX_BYTES) {
        res.status(413).json({ error: 'Spreadsheet exceeds the 25 MB size limit.' });
        return;
      }

      const workbook = XLSX.read(Buffer.from(arrayBuf), { type: 'buffer' });
      const sheets = workbook.SheetNames.filter((name) => Boolean(name));

      if (sheets.length === 0) {
        res.status(422).json({ error: 'This spreadsheet has no readable worksheets.' });
        return;
      }

      const activeSheet =
        preferredSheet && sheets.includes(preferredSheet)
          ? preferredSheet
          : sheets.includes('Sheet1')
          ? 'Sheet1'
          : sheets[0];

      const grids: Record<string, string[][]> = {
        [activeSheet]: sheetToGrid(workbook, activeSheet),
      };

      let depositSheet: string | null = null;
      if (preferredDepositSheet !== '__NONE__') {
        if (
          preferredDepositSheet &&
          preferredDepositSheet !== activeSheet &&
          sheets.includes(preferredDepositSheet)
        ) {
          depositSheet = preferredDepositSheet;
        } else if (!preferredDepositSheet) {
          const autoDep = sheets.find(
            (tab) => tab !== activeSheet && /deposit|settlement|payment/i.test(tab)
          );
          if (autoDep) depositSheet = autoDep;
        }
      }

      if (depositSheet) {
        grids[depositSheet] = sheetToGrid(workbook, depositSheet);
      }

      const title =
        extractTitleFromDisposition(upstream.headers.get('content-disposition')) ||
        'Black Coat COD Master Sheet';

      res.json({
        spreadsheetId,
        title,
        sheets,
        activeSheet,
        depositSheet,
        grids,
      });
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      res.status(isTimeout ? 504 : 502).json({
        error: isTimeout
          ? 'Timed out waiting for Google Sheets. Please try syncing again.'
          : 'Could not reach Google Sheets right now. Check the link and try again.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Black Coat COD Dashboard server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

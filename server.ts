import 'dotenv/config';
import express, { Request, Response } from 'express';
import { createServer as createHttpServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'rp-boy-api' });
  });

  // Server-side Reverse Geocoding proxy to Google Maps Geocoding API v4 (prevents CORS & exposes no server keys)
  app.post('/api/reverse-geocode', async (req: Request, res: Response) => {
    try {
      const { lat, lng, languageCode } = req.body ?? {};
      if (
        typeof lat !== 'number' ||
        typeof lng !== 'number' ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        res.status(400).json({ error: 'Invalid latitude or longitude.' });
        return;
      }

      const apiKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
      if (!apiKey) {
        res.status(503).json({ error: 'Google Maps API key not configured.' });
        return;
      }

      const lang = languageCode === 'bn' ? 'bn' : 'en';
      const url = new URL('https://geocode.googleapis.com/v4/geocode/location');
      url.searchParams.append('location.latitude', String(lat));
      url.searchParams.append('location.longitude', String(lng));
      url.searchParams.append('languageCode', lang);

      const upstream = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'results.placeId,results.formattedAddress',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
      });

      if (upstream.status === 429) {
        res.status(429).json({
          error: { status: 'RESOURCE_EXHAUSTED', message: 'Google Maps Geocoding quota reached.' },
        });
        return;
      }

      if (!upstream.ok) {
        const text = await upstream.text();
        if (text.includes('RESOURCE_EXHAUSTED')) {
          res.status(429).json({
            error: { status: 'RESOURCE_EXHAUSTED', message: 'Google Maps Geocoding quota reached.' },
          });
          return;
        }
        res.status(upstream.status).json({ error: 'Reverse geocoding failed.' });
        return;
      }

      const data = (await upstream.json()) as {
        results?: Array<{ placeId?: string; formattedAddress?: string }>;
      };
      const top = data.results?.[0];
      res.json({
        formattedAddress: top?.formattedAddress ?? '',
        placeId: top?.placeId ?? '',
      });
    } catch (err) {
      console.error('Reverse geocode proxy error:', err instanceof Error ? err.message : 'Unknown error');
      res.status(500).json({ error: 'Failed to reverse geocode location.' });
    }
  });

  const httpServer = createHttpServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`RP BOY server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

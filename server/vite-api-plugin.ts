import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';
import { handleAnalyze } from './analyze.js';
import { handleStyle } from './style.js';

const routes: Record<string, (request: Request) => Promise<Response>> = {
  '/api/analyze': handleAnalyze,
  '/api/style': handleStyle,
};

const middleware: Connect.NextHandleFunction = (req: IncomingMessage, res: ServerResponse, next) => {
  const handler = routes[(req.url ?? '').split('?')[0]];
  if (!handler) return next();
  if (req.method !== 'POST') {
    res.statusCode = 405;
    return void res.end();
  }
  const chunks: Buffer[] = [];
  req.on('data', (c: Buffer) => chunks.push(c));
  req.on('end', async () => {
    try {
      const headers = new Headers();
      if (req.headers['content-type']) headers.set('content-type', String(req.headers['content-type']));
      if (req.headers.origin) headers.set('origin', String(req.headers.origin));
      if (req.headers.host) headers.set('host', String(req.headers.host));

      const response = await handler(
        new Request(`http://${req.headers.host ?? 'localhost'}${req.url}`, {
          method: 'POST',
          headers,
          body: Buffer.concat(chunks),
        }),
      );
      res.statusCode = response.status;
      response.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      next(error);
    }
  });
};

export function localApi(): Plugin {
  return {
    name: 'drape-local-api',
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  };
}

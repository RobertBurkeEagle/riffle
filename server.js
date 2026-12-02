import express from 'express';
import { handleRequest } from './backend/assistant-server.js';

const app = express();

app.use((req, res) => {
  Promise.resolve(handleRequest(req, res)).catch((err) => {
    console.error('[riffle] request failed', err?.message || err);
    if (res.headersSent) return;
    res.statusCode = 500;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Server error');
  });
});

export default app;

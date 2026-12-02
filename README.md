# TMview Live Data Bridge

A lightweight Node.js REST API that fetches live public trademark data from [TMview](https://www.tmdn.org/tmview/) on every request through a rotating proxy.

## Endpoints

- `GET /health` — Verifies outbound proxy connectivity by calling an IP-echo service through the same proxy path used for TMview.
- `GET /search?q=<term>&page=<n>` — Searches TMview live for `<term>` (default `page=1`, 30 results per page) and returns normalized JSON with `egress_ip` and `fetched_live_at`.

## Project Structure

```text
src/
  config.js        # Environment-driven config (no hardcoded secrets)
  proxyManager.js  # Round-robin / random proxy rotation & {session} support
  tmviewClient.js  # Cookie priming, TMview search POST, IP-echo check
  app.js           # Express routes & input validation
  server.js        # Local HTTP server
  lambda.js        # AWS Lambda + API Gateway handler (serverless-http)
```

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and add your proxy settings:
   ```bash
   cp .env.example .env
   ```
3. Start the server:
   ```bash
   npm start
   ```
4. Test locally:
   ```bash
   curl http://localhost:3000/health
   curl "http://localhost:3000/search?q=zara&page=1"
   ```

## Environment Variables

See `.env.example` for all supported variables (`PORT`, `PROXY_URLS`, `PROXY_URL`, `PROXY_ROTATION_STRATEGY`, `ALLOW_DIRECT_FALLBACK`, `IP_ECHO_URL`, `REQUEST_DELAY_MS`, `REQUEST_TIMEOUT_MS`).

# RapidSnap Backend

Vercel serverless backend for RapidSnap VPN. Fetches a V2Ray subscription, TCP-pings all servers in parallel, and serves the filtered alive list as JSON.

## Endpoints

| Endpoint                          | Description                                   |
| --------------------------------- | --------------------------------------------- |
| `GET /api/servers`                | Returns cached alive server list (instant)    |
| `GET /api/healthcheck`            | Runs a fresh healthcheck and returns results  |
| `GET /api/healthcheck?subUrl=...` | Override subscription URL for on-demand check |

## Setup

1. Clone and push to GitHub
2. Import to [vercel.com](https://vercel.com) — cron is auto-configured via `vercel.json`
3. Deploy — the cron runs every 15 minutes automatically

Subscription URL is already set to `https://shadowmere.xyz/api/b64sub/`. To override, edit `DEFAULT_SUB_URL` in `api/healthcheck.js`.

## Local testing

```bash
npm install
vercel dev
curl http://localhost:3000/api/servers
```

## Architecture

```
Vercel Cron (*/15 min)
  → /api/healthcheck?auto=true
    → fetch subscription URL
    → base64 decode → parse VMess/VLESS/Trojan/SS links
    → TCP ping all servers in parallel (3s timeout each)
    → filter alive, sort by latency
    → save to /tmp/last_result.json

Android App
  → GET /api/servers
    → read /tmp/last_result.json (instant)
    → if cache miss → run fresh healthcheck
```

## Supported protocols

- VMess (`vmess://base64`)
- VLESS (`vless://uuid@host:port?...`)
- Trojan (`trojan://password@host:port`)
- Shadowsocks (`ss://base64@host:port#name`)

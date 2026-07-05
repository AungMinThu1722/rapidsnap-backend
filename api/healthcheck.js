import { writeFile, readFile } from "fs/promises";
import { parseSubscription } from "../lib/parser.js";
import { pingAll } from "../lib/pinger.js";

const DEFAULT_SUB_URL = "https://shadowmere.xyz/api/b64sub/";
const CACHE_PATH = "/tmp/last_result.json";

async function fetchSubscription(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Subscription fetch failed: ${res.status}`);
  return res.text();
}

async function runHealthcheck(subUrl) {
  const raw = await fetchSubscription(subUrl);
  const servers = parseSubscription(raw);

  if (servers.length === 0) {
    return {
      total: 0,
      alive: 0,
      updated_at: new Date().toISOString(),
      servers: [],
    };
  }

  const pinged = await pingAll(servers);
  const alive = pinged
    .filter((s) => s.alive)
    .sort((a, b) => a.latency - b.latency)
    .map((s, i) => ({
      ...s,
      id: s.id || `server-${i}`,
      latency: s.latency,
    }));

  return {
    total: servers.length,
    alive: alive.length,
    updated_at: new Date().toISOString(),
    servers: alive,
  };
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const subUrl = req.query.subUrl || DEFAULT_SUB_URL;
  const isAuto = req.query.auto === "true";

  try {
    const result = await runHealthcheck(subUrl);

    // Always save to /tmp cache so servers.js can serve it quickly
    await writeFile(CACHE_PATH, JSON.stringify(result), "utf-8").catch(
      () => {},
    );

    if (isAuto) {
      // Called by Vercel cron — just return 200 so cron considers it success
      return res
        .status(200)
        .json({ ok: true, alive: result.alive, total: result.total });
    }

    return res.status(200).json(result);
  } catch (err) {
    console.error("Healthcheck error:", err.message);

    // On error during cron, try to return stale cache
    try {
      const cached = JSON.parse(await readFile(CACHE_PATH, "utf-8"));
      return res.status(200).json({ ...cached, _stale: true });
    } catch {
      return res.status(500).json({ error: err.message });
    }
  }
}

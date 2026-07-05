import { readFile } from "fs/promises";

const CACHE_PATH = "/tmp/last_result.json";
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const raw = await readFile(CACHE_PATH, "utf-8");
    const cached = JSON.parse(raw);
    const age = Date.now() - new Date(cached.updated_at).getTime();

    res.setHeader("Cache-Control", "public, max-age=60");
    res.setHeader("X-Cache-Age-Seconds", Math.floor(age / 1000));

    return res.status(200).json(cached);
  } catch {
    // Cache miss — forward to healthcheck for a fresh run
    const base = `${req.headers["x-forwarded-proto"] || "https"}://${req.headers.host}`;
    try {
      const fresh = await fetch(`${base}/api/healthcheck`);
      const data = await fresh.json();
      return res.status(200).json(data);
    } catch (err) {
      return res
        .status(503)
        .json({ error: "No cached data available", detail: err.message });
    }
  }
}

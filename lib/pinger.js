import net from "net";

/**
 * TCP ping a host:port, resolves with { alive, latency } — never rejects.
 * Uses Promise.race with a timeout so a hung socket doesn't block the batch.
 */
export function tcpPing(host, port, timeout = 3000) {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = net.createConnection({ host, port });

    const finish = (alive) => {
      socket.destroy();
      resolve({ alive, latency: alive ? Date.now() - start : null });
    };

    socket.setTimeout(timeout);
    socket.on("connect", () => finish(true));
    socket.on("timeout", () => finish(false));
    socket.on("error", () => finish(false));
  });
}

/**
 * Ping a batch of { host, port } objects in parallel.
 * Returns an array aligned with input: each item gets { alive, latency } appended.
 */
export async function pingAll(servers, timeout = 3000) {
  const results = await Promise.allSettled(
    servers.map((s) => tcpPing(s.host, s.port, timeout)),
  );
  return servers.map((server, i) => ({
    ...server,
    ...(results[i].status === "fulfilled"
      ? results[i].value
      : { alive: false, latency: null }),
  }));
}

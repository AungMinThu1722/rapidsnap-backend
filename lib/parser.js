/**
 * Parse a V2Ray/sing-box subscription response.
 * Input: base64-encoded or plain-text list of proxy URIs.
 * Output: array of normalised server objects ready for pinging and serving.
 */

function decodeBase64Safe(str) {
  try {
    return Buffer.from(str.trim(), "base64").toString("utf-8");
  } catch {
    return str;
  }
}

function extractCountry(name = "") {
  const flagMatch = name.match(
    /[\uD83C][\uDDE6-\uDDFF][\uD83C][\uDDE6-\uDDFF]/u,
  );
  if (flagMatch) {
    const codePoints = [...flagMatch[0]].map((c) => c.codePointAt(0) - 0x1f1e6);
    return String.fromCharCode(65 + codePoints[0], 65 + codePoints[1]);
  }
  const twoLetter = name.match(/\b([A-Z]{2})\b/);
  return twoLetter ? twoLetter[1] : "UN";
}

function parseVMess(uri) {
  try {
    const json = JSON.parse(
      Buffer.from(uri.slice(8), "base64").toString("utf-8"),
    );
    const name = json.ps || json.add || "VMess";
    return {
      id: `vmess-${json.add}-${json.port}`,
      type: "vmess",
      protocol: "VMess",
      country: extractCountry(name),
      name,
      host: json.add,
      port: parseInt(json.port, 10),
      config: {
        add: json.add,
        port: parseInt(json.port, 10),
        id: json.id,
        aid: parseInt(json.aid ?? 0, 10),
        net: json.net || "tcp",
        type: json.type || "none",
        tls: json.tls === "tls" || json.tls === true,
        path: json.path || "",
        host: json.host || "",
        ps: json.ps || "",
      },
    };
  } catch {
    return null;
  }
}

function parseVLESS(uri) {
  try {
    const url = new URL(uri);
    const uuid = url.username;
    const host = url.hostname;
    const port = parseInt(url.port, 10);
    const params = url.searchParams;
    const name = decodeURIComponent(url.hash.slice(1)) || host;
    return {
      id: `vless-${host}-${port}`,
      type: "vless",
      protocol: "VLESS",
      country: extractCountry(name),
      name,
      host,
      port,
      config: {
        id: uuid,
        add: host,
        port,
        encryption: params.get("encryption") || "none",
        security: params.get("security") || "none",
        type: params.get("type") || "tcp",
        path: params.get("path") || "",
        host: params.get("host") || "",
        tls:
          params.get("security") === "tls" ||
          params.get("security") === "reality",
        ps: name,
      },
    };
  } catch {
    return null;
  }
}

function parseTrojan(uri) {
  try {
    const url = new URL(uri);
    const password = url.username;
    const host = url.hostname;
    const port = parseInt(url.port, 10);
    const name = decodeURIComponent(url.hash.slice(1)) || host;
    return {
      id: `trojan-${host}-${port}`,
      type: "trojan",
      protocol: "Trojan",
      country: extractCountry(name),
      name,
      host,
      port,
      config: {
        password,
        add: host,
        port,
        tls: true,
        ps: name,
      },
    };
  } catch {
    return null;
  }
}

function parseShadowsocks(uri) {
  try {
    const withoutScheme = uri.slice(5);
    const hashIdx = withoutScheme.indexOf("#");
    const name =
      hashIdx >= 0 ? decodeURIComponent(withoutScheme.slice(hashIdx + 1)) : "";
    const main = hashIdx >= 0 ? withoutScheme.slice(0, hashIdx) : withoutScheme;
    const atIdx = main.lastIndexOf("@");
    const methodAndPass = Buffer.from(main.slice(0, atIdx), "base64").toString(
      "utf-8",
    );
    const [method, password] = methodAndPass.split(":");
    const hostPort = main.slice(atIdx + 1);
    const colonIdx = hostPort.lastIndexOf(":");
    const host = hostPort.slice(0, colonIdx);
    const port = parseInt(hostPort.slice(colonIdx + 1), 10);
    return {
      id: `ss-${host}-${port}`,
      type: "shadowsocks",
      protocol: "Shadowsocks",
      country: extractCountry(name),
      name: name || host,
      host,
      port,
      config: { method, password, add: host, port, ps: name },
    };
  } catch {
    return null;
  }
}

export function parseSubscription(raw) {
  const text = decodeBase64Safe(raw);
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const servers = [];
  for (const line of lines) {
    let server = null;
    if (line.startsWith("vmess://")) server = parseVMess(line);
    else if (line.startsWith("vless://")) server = parseVLESS(line);
    else if (line.startsWith("trojan://")) server = parseTrojan(line);
    else if (line.startsWith("ss://")) server = parseShadowsocks(line);
    if (server) servers.push(server);
  }
  return servers;
}

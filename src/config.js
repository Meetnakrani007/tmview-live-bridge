require("dotenv").config();

function parseProxyList(raw) {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const config = {
  port: Number(process.env.PORT || 3000),
  proxyUrls: parseProxyList(process.env.PROXY_URLS),
  proxyUrl: (process.env.PROXY_URL || "").trim(),
  rotationStrategy: (process.env.PROXY_ROTATION_STRATEGY || "round-robin").toLowerCase(),
  allowDirectFallback: process.env.ALLOW_DIRECT_FALLBACK !== "false",
  ipEchoUrl: (process.env.IP_ECHO_URL || "https://api.ipify.org?format=json").trim(),
  requestDelayMs: Math.max(0, Number(process.env.REQUEST_DELAY_MS ?? 500)),
  requestTimeoutMs: Math.max(1000, Number(process.env.REQUEST_TIMEOUT_MS ?? 20000)),
};

module.exports = config;

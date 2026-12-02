const crypto = require("crypto");
const { HttpsProxyAgent } = require("https-proxy-agent");
const config = require("./config");

let roundRobinIndex = 0;

function resolveProxyUrl(templateUrl) {
  if (!templateUrl) return null;
  if (templateUrl.includes("{session}")) {
    const sessionId = crypto.randomBytes(6).toString("hex");
    return templateUrl.replaceAll("{session}", sessionId);
  }
  return templateUrl;
}

/**
 * Selects the next proxy URL according to the configured rotation strategy
 * and returns an HttpsProxyAgent bound to it (or null if direct fallback is enabled).
 */
function getNextProxyContext() {
  const pool = config.proxyUrls.length > 0
    ? config.proxyUrls
    : config.proxyUrl
      ? [config.proxyUrl]
      : [];

  if (pool.length === 0) {
    if (!config.allowDirectFallback) {
      throw new Error("No proxy configured (set PROXY_URLS or PROXY_URL)");
    }
    return { proxyUsed: false, agent: null };
  }

  let selectedTemplate;
  if (config.rotationStrategy === "random") {
    selectedTemplate = pool[Math.floor(Math.random() * pool.length)];
  } else {
    selectedTemplate = pool[roundRobinIndex % pool.length];
    roundRobinIndex = (roundRobinIndex + 1) % pool.length;
  }

  const resolvedUrl = resolveProxyUrl(selectedTemplate);
  const agent = new HttpsProxyAgent(resolvedUrl);
  return { proxyUsed: true, agent };
}

module.exports = { getNextProxyContext };

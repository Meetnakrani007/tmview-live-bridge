const axios = require("axios");
const config = require("./config");
const { getNextProxyContext } = require("./proxyManager");

const TMVIEW_BASE = "https://www.tmdn.org/tmview";
const SEARCH_ENDPOINT = `${TMVIEW_BASE}/api/search/results?translate=true`;
const GLOBALS_ENDPOINT = `${TMVIEW_BASE}/api/general/globals?language=en`;

const SEARCH_FIELDS = [
  "ST13",
  "markImageURI",
  "tmName",
  "tmOffice",
  "applicationNumber",
  "applicationDate",
  "tradeMarkStatus",
  "niceClass",
  "applicantName",
];

const DEFAULT_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
};

function sleepWithJitter(baseMs) {
  if (baseMs <= 0) return Promise.resolve();
  const jitter = Math.floor(Math.random() * 150);
  return new Promise((resolve) => setTimeout(resolve, baseMs + jitter));
}

function createSessionClient(agent) {
  const cookieJar = new Map();

  const client = axios.create({
    timeout: config.requestTimeoutMs,
    httpsAgent: agent || undefined,
    httpAgent: agent || undefined,
    proxy: false, // Disable Axios built-in proxy handling so HttpsProxyAgent handles it
    headers: { ...DEFAULT_HEADERS },
    validateStatus: (status) => status >= 200 && status < 500,
  });

  client.interceptors.request.use((reqConfig) => {
    if (cookieJar.size > 0) {
      const cookieHeader = Array.from(cookieJar.entries())
        .map(([name, value]) => `${name}=${value}`)
        .join("; ");
      reqConfig.headers.Cookie = cookieHeader;
    }
    return reqConfig;
  });

  client.interceptors.response.use((response) => {
    const setCookies = response.headers["set-cookie"];
    if (Array.isArray(setCookies)) {
      for (const rawCookie of setCookies) {
        const pair = rawCookie.split(";")[0];
        const eqIdx = pair.indexOf("=");
        if (eqIdx > 0) {
          const name = pair.slice(0, eqIdx).trim();
          const value = pair.slice(eqIdx + 1).trim();
          cookieJar.set(name, value);
        }
      }
    }
    return response;
  });

  return client;
}

async function getEgressIp(agent) {
  const ipClient = axios.create({
    timeout: config.requestTimeoutMs,
    httpsAgent: agent || undefined,
    httpAgent: agent || undefined,
    proxy: false,
  });
  const res = await ipClient.get(config.ipEchoUrl);
  if (typeof res.data === "object" && res.data !== null && res.data.ip) {
    return String(res.data.ip).trim();
  }
  return String(res.data).trim();
}

function mapTrademarkItem(item) {
  const st13 = item.ST13 || "";
  return {
    name: item.tmName || "",
    office: item.tmOffice || "",
    status: item.tradeMarkStatus || "",
    application_number: item.applicationNumber || "",
    nice_classes: Array.isArray(item.niceClass) ? item.niceClass : [],
    applicant: Array.isArray(item.applicantName)
      ? item.applicantName.join(", ")
      : item.applicantName || "",
    application_date: item.applicationDate || "",
    st13,
    source_url: st13 ? `https://www.tmdn.org/tmdsview-cdc/trademark/data/${st13}` : "",
  };
}

async function checkHealth() {
  const { agent } = getNextProxyContext();
  const egressIp = await getEgressIp(agent);
  return {
    status: "ok",
    egress_ip: egressIp,
  };
}

async function searchOnce(query, page, agent) {
  const client = createSessionClient(agent);

  // Gentle delay with small jitter before hitting TMview
  await sleepWithJitter(config.requestDelayMs);

  // 1. Prime session & WAF/persistence cookies
  await client.get(`${TMVIEW_BASE}/`, {
    headers: { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
  });

  await client.get(GLOBALS_ENDPOINT, {
    headers: {
      Accept: "application/json",
      Origin: "https://www.tmdn.org",
      Referer: `${TMVIEW_BASE}/`,
    },
  });

  // 2. Fetch live search results
  const payload = {
    page: String(page),
    pageSize: "30",
    criteria: "C",
    basicSearch: query,
    newPage: true,
    fields: SEARCH_FIELDS,
  };

  const searchRes = await client.post(SEARCH_ENDPOINT, payload, {
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json; charset=utf-8",
      Origin: "https://www.tmdn.org",
      Referer: `${TMVIEW_BASE}/`,
    },
  });

  if (searchRes.status !== 200 || !searchRes.data || !Array.isArray(searchRes.data.tradeMarks)) {
    const err = new Error(`TMview returned HTTP ${searchRes.status}`);
    err.statusCode = 502;
    err.upstreamStatus = searchRes.status;
    throw err;
  }

  // 3. Verify egress IP over the same proxy path
  const egressIp = await getEgressIp(agent);

  const results = searchRes.data.tradeMarks.map(mapTrademarkItem);

  return {
    query,
    page: Number(searchRes.data.page ?? page),
    total_results: Number(searchRes.data.totalResults ?? results.length),
    count: results.length,
    results,
    egress_ip: egressIp,
    fetched_live_at: new Date().toISOString(),
  };
}

async function searchTrademarks(query, page = 1) {
  const first = getNextProxyContext();
  try {
    return await searchOnce(query, page, first.agent);
  } catch (err) {
    // If a proxy is configured and the first exit IP failed or was throttled, retry once on the next rotated proxy
    const retryable = !err.upstreamStatus || err.upstreamStatus === 403 || err.upstreamStatus === 429;
    if (first.proxyUsed && retryable) {
      const second = getNextProxyContext();
      return await searchOnce(query, page, second.agent);
    }
    throw err;
  }
}

module.exports = {
  checkHealth,
  searchTrademarks,
};

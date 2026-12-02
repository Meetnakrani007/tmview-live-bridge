const express = require("express");
const { checkHealth, searchTrademarks } = require("./tmviewClient");

const app = express();

app.get("/health", async (_req, res) => {
  try {
    const data = await checkHealth();
    res.json(data);
  } catch (err) {
    res.status(502).json({
      status: "error",
      error: err.message || "Failed to reach IP-echo service via proxy",
    });
  }
});

app.get("/search", async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (!query) {
    return res.status(400).json({ error: "Missing required query parameter 'q'" });
  }

  const rawPage = req.query.page;
  const page = rawPage === undefined ? 1 : Number.parseInt(String(rawPage), 10);
  if (!Number.isInteger(page) || page < 1) {
    return res.status(400).json({ error: "Query parameter 'page' must be a positive integer" });
  }

  try {
    const data = await searchTrademarks(query, page);
    return res.json(data);
  } catch (err) {
    const status = err.statusCode || 502;
    return res.status(status).json({
      error: err.message || "Upstream TMview request failed",
    });
  }
});

module.exports = app;

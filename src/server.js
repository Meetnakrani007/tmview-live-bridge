const app = require("./app");
const config = require("./config");

app.listen(config.port, () => {
  console.log(`TMview Live Data Bridge listening on http://localhost:${config.port}`);
});

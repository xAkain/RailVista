import { createLogger } from "@railvista/observability";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";

const logger = createLogger("railvista-api");

async function main() {
  const config = loadConfig();
  const { app } = await buildApp(config);
  await app.listen({ port: config.port, host: "0.0.0.0" });
  logger.info(`RailVista API listening on http://localhost:${config.port}`);
}

main().catch((err) => {
  logger.error("Failed to start RailVista API", {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});

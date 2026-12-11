import { createLogger } from "@railvista/observability";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";

const logger = createLogger("railvista-api");

async function main() {
  const config = loadConfig();
  const { app } = await buildApp(config);
  await app.listen({ port: config.port, host: "0.0.0.0" });
  logger.info(`RailVista API listening on http://localhost:${config.port}`, {
    mode: config.useMockProviders ? "fixture" : "live",
    webOrigin: config.webOrigin,
  });

  // Fastify's onClose hook stops the SSE tracker timers; make sure a container
  // stop (SIGTERM) actually runs it rather than dropping connections abruptly.
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Received ${signal}; shutting down`, {});
    const force = setTimeout(() => {
      logger.error("Graceful shutdown timed out; forcing exit", {});
      process.exit(1);
    }, 10_000);
    force.unref();
    void app
      .close()
      .then(() => process.exit(0))
      .catch((err: unknown) => {
        logger.error("Error during shutdown", {
          error: err instanceof Error ? err.message : String(err),
        });
        process.exit(1);
      });
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((err) => {
  logger.error("Failed to start RailVista API", {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});

import { startPrismServer } from "./server.js";

export * from "./server.js";
export * from "./app.js";

const isMain =
  typeof process !== "undefined" &&
  process.argv[1] &&
  (process.argv[1].endsWith("/index.js") ||
    process.argv[1].endsWith("/index.ts") ||
    process.argv[1].endsWith("\\index.js") ||
    process.argv[1].endsWith("\\index.ts"));

if (isMain) {
  startPrismServer({
    host: process.env.HOST ?? "0.0.0.0",
    port: Number(process.env.PORT ?? "3456"),
    dbPath: process.env.PRISM_DB_PATH,
    webDistDir: process.env.PRISM_WEB_DIST,
  })
    .then((srv) => {
      console.log(`[prism-server] HTTP API listening on http://${srv.host}:${srv.port}`);
      console.log(`[prism-server] WebSocket hub at ws://${srv.host}:${srv.port}/ws`);
      console.log(`[prism-server] Streamable HTTP MCP endpoint at http://${srv.host}:${srv.port}/mcp`);
      console.log(`[prism-server] SQLite database at ${srv.dbPath}`);

      const shutdown = () => {
        void srv.close().then(() => process.exit(0));
      };
      process.on("SIGINT", shutdown);
      process.on("SIGTERM", shutdown);
    })
    .catch((err) => {
      console.error("[prism-server] failed to start:", err);
      process.exit(1);
    });
}

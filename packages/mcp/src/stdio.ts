#!/usr/bin/env node
import { resolve } from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createPrismCommands } from "@prism/core";
import { openPrismDatabase, SqlitePrismRepository } from "@prism/db";
import { createPrismMcpServer } from "./server.js";

async function main() {
  const dbPath = resolve(process.env.PRISM_DB_PATH ?? "./data/prism.db");
  const { db, sqlite } = openPrismDatabase(dbPath);
  const repo = new SqlitePrismRepository(db, sqlite);
  const commands = createPrismCommands({ repo });
  const server = createPrismMcpServer(commands);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("[prism-mcp] fatal:", err);
  process.exit(1);
});

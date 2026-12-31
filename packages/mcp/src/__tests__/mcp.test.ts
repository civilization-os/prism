import { describe, expect, it } from "vitest";
import { createPrismCommands } from "@prism/core";
import { openPrismDatabase, SqlitePrismRepository } from "@prism/db";
import { createPrismMcpServer } from "../index.js";

describe("@prism/mcp server", () => {
  it("constructs MCP server bound to PrismCommands without error", () => {
    const { db, sqlite } = openPrismDatabase(":memory:");
    const repo = new SqlitePrismRepository(db, sqlite);
    const commands = createPrismCommands({ repo });
    const mcp = createPrismMcpServer(commands);

    expect(mcp).toBeDefined();
    sqlite.close();
  });
});

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { resolve } from "node:path";
import { getRequestListener } from "@hono/node-server";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { WebSocketServer, WebSocket } from "ws";
import {
  createPrismCommands,
  type BroadcastEvent,
  type NotificationDispatchEvent,
  type PrismCommands,
} from "@prism/core";
import { openPrismDatabase, SqlitePrismRepository } from "@prism/db";
import { createPrismMcpServer } from "@prism/mcp";
import { createPrismHttpApp } from "./app.js";
import { createLlmSpecGenerator } from "./ai/nlSpecGenerator.js";
import { dispatchNotificationToWebhooks } from "./notify/webhookDispatcher.js";

export interface StartPrismServerOptions {
  port?: number;
  host?: string;
  dbPath?: string;
  webDistDir?: string;
}

export interface RunningPrismServer {
  port: number;
  host: string;
  dbPath: string;
  commands: PrismCommands;
  close: () => Promise<void>;
}

/**
 * 可复用的 Prism 服务端启动函数（支持 CLI 独立运行，也支持 Electron Windows 桌面端内嵌启动）。
 */
export async function startPrismServer(
  options: StartPrismServerOptions = {},
): Promise<RunningPrismServer> {
  const port = options.port ?? Number(process.env.PORT ?? "3456");
  const host = options.host ?? process.env.HOST ?? "127.0.0.1";
  const dbPath = resolve(options.dbPath ?? process.env.PRISM_DB_PATH ?? "./data/prism.db");

  const { db, sqlite } = openPrismDatabase(dbPath);
  const repo = new SqlitePrismRepository(db, sqlite);

  const wsClients = new Set<WebSocket>();
  function broadcast(msg: BroadcastEvent) {
    const payload = JSON.stringify(msg);
    for (const client of wsClients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }

  let commandsRef: PrismCommands | null = null;
  const handleNotify = (notification: NotificationDispatchEvent) => {
    if (!commandsRef) return;
    void dispatchNotificationToWebhooks(notification, commandsRef).catch(() => {
      // ignore background webhook network errors
    });
  };

  const commands = createPrismCommands({
    repo,
    onBroadcast: broadcast,
    onNotify: handleNotify,
    llmSpecGenerator: createLlmSpecGenerator(),
  });
  commandsRef = commands;

  const honoApp = createPrismHttpApp(commands, {
    webDistDir: options.webDistDir,
    mediaDir: resolve(dbPath, "..", "media"),
  });
  const honoListener = getRequestListener(honoApp.fetch);

  async function handleMcpRequest(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Mcp-Session-Id");
    res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const mcpServer = createPrismMcpServer(commands);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on("close", () => {
      void transport.close();
      void mcpServer.close();
    });

    try {
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res);
    } catch (err) {
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            error: {
              code: -32603,
              message: err instanceof Error ? err.message : "MCP internal error",
            },
            id: null,
          }),
        );
      }
    }
  }

  const httpServer = createServer((req, res) => {
    const url = req.url ?? "/";
    if (url === "/mcp" || url.startsWith("/mcp?")) {
      void handleMcpRequest(req, res);
      return;
    }
    void honoListener(req, res);
  });

  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });
  wss.on("connection", (socket) => {
    wsClients.add(socket);
    socket.send(JSON.stringify({ type: "CONNECTED", timestamp: Date.now() }));
    socket.on("close", () => {
      wsClients.delete(socket);
    });
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    httpServer.once("error", rejectListen);
    httpServer.listen(port, host, () => {
      httpServer.off("error", rejectListen);
      resolveListen();
    });
  });

  const address = httpServer.address();
  const actualPort = typeof address === "object" && address ? address.port : port;

  return {
    port: actualPort,
    host,
    dbPath,
    commands,
    close: () =>
      new Promise<void>((resolveClose) => {
        wss.close();
        httpServer.close(() => {
          sqlite.close();
          resolveClose();
        });
      }),
  };
}

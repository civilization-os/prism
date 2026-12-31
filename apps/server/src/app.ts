import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { ZodError } from "zod";
import { projectState, type PrismCommands } from "@prism/core";
import { deliverSingleWebhook } from "./notify/webhookDispatcher.js";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".ogg": "video/ogg",
};

const ALLOWED_MEDIA_EXTS = new Set([
  ".mp4",
  ".m4v",
  ".webm",
  ".mov",
  ".ogg",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
]);

export interface PrismHttpAppOptions {
  /** 可选：静态前端构建产物目录（桌面端 Electron 打包运行模式下直接托管 Web SPA） */
  webDistDir?: string;
  /** 可选：本地上传演示视频的落盘目录 */
  mediaDir?: string;
}

export function createPrismHttpApp(commands: PrismCommands, options: PrismHttpAppOptions = {}) {
  const app = new Hono();

  app.use(
    "*",
    cors({
      origin: "*",
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Accept", "Mcp-Session-Id"],
      exposeHeaders: ["Mcp-Session-Id"],
    }),
  );

  app.onError((err, c) => {
    if (err instanceof ZodError) {
      return c.json(
        {
          error: "VALIDATION_ERROR",
          issues: err.issues,
        },
        400,
      );
    }
    const message = err instanceof Error ? err.message : "Internal server error";
    const status = message.includes("not found") ? 404 : 500;
    return c.json({ error: message }, status);
  });

  app.get("/api/health", (c) =>
    c.json({
      ok: true,
      service: "prism-server",
      timestamp: Date.now(),
    }),
  );

  // --- Phase 3: Natural Language -> 6D Spec Generation ---
  app.post("/api/ai/generate-spec", async (c) => {
    const body = await c.req.json();
    const result = await commands.generateFeatureSpec(body);
    return c.json(result);
  });

  // --- Projects (Top-Level Requirement Breakdown Containers) ---
  app.get("/api/projects", (c) => c.json({ projects: commands.listProjects() }));

  app.post("/api/projects", async (c) => {
    const body = await c.req.json();
    return c.json(commands.upsertProject(body), 201);
  });

  app.delete("/api/projects/:id", (c) =>
    c.json(commands.deleteProject({ projectId: c.req.param("id") })),
  );

  // --- Features (Requirements & P-Level Sub-Requirements) ---
  app.get("/api/features", (c) => c.json({ features: commands.listFeatures() }));

  app.get("/api/features/:id", (c) => {
    const detail = commands.getFeatureDetail(c.req.param("id"));
    if (!detail) return c.json({ error: "Feature not found" }, 404);
    return c.json(detail);
  });

  app.post("/api/features", async (c) => {
    const body = await c.req.json();
    return c.json(commands.upsertFeatureSpec(body), 201);
  });

  app.put("/api/features/:id", async (c) => {
    const body = await c.req.json();
    return c.json(commands.upsertFeatureSpec({ ...body, id: c.req.param("id") }));
  });

  app.delete("/api/features/:id", (c) =>
    c.json(commands.deleteFeature({ featureId: c.req.param("id") })),
  );

  // --- Feature Remotion Video / Interactive Demo Slot ---
  app.post("/api/features/:id/demo", async (c) => {
    const body = await c.req.json();
    return c.json(
      commands.attachFeatureDemo({
        ...body,
        featureId: c.req.param("id"),
      }),
    );
  });

  app.post("/api/media/upload", async (c) => {
    const formData = await c.req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return c.json({ error: "Missing video file in form field 'file'" }, 400);
    }
    const ext = extname(file.name || ".mp4").toLowerCase() || ".mp4";
    if (!ALLOWED_MEDIA_EXTS.has(ext)) {
      return c.json({ error: `Unsupported media file extension: ${ext}` }, 400);
    }
    const targetDir = resolve(options.mediaDir ?? "./data/media");
    mkdirSync(targetDir, { recursive: true });
    const safeBase = basename(file.name, ext).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48) || "demo";
    const fileName = `${Date.now()}_${safeBase}${ext}`;
    const fullPath = join(targetDir, fileName);
    const buf = Buffer.from(await file.arrayBuffer());
    writeFileSync(fullPath, buf);
    return c.json(
      {
        sourceUrl: `/api/media?path=${encodeURIComponent(fullPath)}`,
        filePath: fullPath,
        fileName: file.name,
        sizeBytes: buf.byteLength,
      },
      201,
    );
  });

  app.get("/api/media", (c) => {
    const rawPath = c.req.query("path")?.trim();
    if (!rawPath) {
      return c.json({ error: "Missing query parameter 'path'" }, 400);
    }
    const cleanPath = rawPath.startsWith("file://") ? rawPath.replace(/^file:\/\/\/?/, "") : rawPath;
    const ext = extname(cleanPath).toLowerCase();
    if (!ALLOWED_MEDIA_EXTS.has(ext)) {
      return c.json({ error: "Unsupported media extension" }, 403);
    }
    if (!existsSync(cleanPath)) {
      return c.json({ error: "Media file not found" }, 404);
    }
    const stat = statSync(cleanPath);
    if (!stat.isFile()) {
      return c.json({ error: "Target is not a file" }, 400);
    }

    const total = stat.size;
    const contentType = MIME_TYPES[ext] ?? "application/octet-stream";
    const rangeHeader = c.req.header("range");

    if (rangeHeader) {
      const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
      if (match) {
        const start = match[1] ? Number.parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(Number.parseInt(match[2], 10), total - 1) : total - 1;
        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
          return new Response(null, {
            status: 416,
            headers: { "Content-Range": `bytes */${total}` },
          });
        }
        const chunkSize = end - start + 1;
        const stream = Readable.toWeb(
          createReadStream(cleanPath, { start, end }),
        ) as ReadableStream;
        return new Response(stream, {
          status: 206,
          headers: {
            "Content-Range": `bytes ${start}-${end}/${total}`,
            "Accept-Ranges": "bytes",
            "Content-Length": String(chunkSize),
            "Content-Type": contentType,
            "Cache-Control": "no-cache",
          },
        });
      }
    }

    const stream = Readable.toWeb(createReadStream(cleanPath)) as ReadableStream;
    return new Response(stream, {
      status: 200,
      headers: {
        "Accept-Ranges": "bytes",
        "Content-Length": String(total),
        "Content-Type": contentType,
        "Cache-Control": "no-cache",
      },
    });
  });

  // --- Tasks & Graph-to-Tasks ---
  app.post("/api/features/:id/derive-tasks", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    return c.json(
      commands.deriveTasksFromGraph({
        ...body,
        featureId: c.req.param("id"),
      }),
    );
  });

  app.post("/api/features/:id/tasks", async (c) => {
    const body = await c.req.json();
    return c.json(
      commands.upsertTask({
        ...body,
        featureId: c.req.param("id"),
      }),
      201,
    );
  });

  app.put("/api/features/:id/tasks/:taskId", async (c) => {
    const body = await c.req.json();
    return c.json(
      commands.upsertTask({
        ...body,
        id: c.req.param("taskId"),
        featureId: c.req.param("id"),
      }),
    );
  });

  app.delete("/api/features/:id/tasks/:taskId", (c) =>
    c.json(
      commands.deleteTask({
        featureId: c.req.param("id"),
        taskId: c.req.param("taskId"),
      }),
    ),
  );

  // --- Domino Schedule & Ad-hoc Interrupt ---
  app.get("/api/features/:id/schedule", (c) => {
    const capacity = Number(c.req.query("dailyCapacityHours") ?? "8");
    return c.json(
      commands.getSchedule(c.req.param("id"), Number.isFinite(capacity) ? capacity : 8),
    );
  });

  app.post("/api/features/:id/schedule/commit", async (c) => {
    const body = await c.req.json();
    return c.json(
      commands.commitSchedule({
        ...body,
        featureId: c.req.param("id"),
      }),
    );
  });

  app.post("/api/features/:id/adhoc", async (c) => {
    const body = await c.req.json();
    return c.json(
      commands.insertAdhocTask({
        ...body,
        featureId: c.req.param("id"),
      }),
      201,
    );
  });

  // --- Event Sourcing Timeline & Replay ---
  app.get("/api/features/:id/events", (c) => {
    const events = commands.listTimelineEvents(c.req.param("id"));
    const frameParam = c.req.query("frame");
    if (frameParam !== undefined) {
      const k = Math.max(0, Math.min(events.length, Number(frameParam)));
      const sliced = events.slice(0, k);
      return c.json({ events: sliced, projected: projectState(sliced) });
    }
    return c.json({ events });
  });

  // --- Verifications & Agent Evidence Slot ---
  app.get("/api/features/:id/verifications", (c) =>
    c.json({ verifications: commands.listVerifications(c.req.param("id")) }),
  );

  app.post("/api/features/:id/verifications", async (c) => {
    const body = await c.req.json();
    return c.json(
      commands.upsertVerification({
        ...body,
        featureId: c.req.param("id"),
      }),
      201,
    );
  });

  app.post("/api/verifications/:verificationId/report", async (c) => {
    const body = await c.req.json();
    return c.json(
      commands.reportVerificationResult({
        ...body,
        verificationId: c.req.param("verificationId"),
      }),
    );
  });

  // --- Global Entity Dictionary ---
  app.get("/api/entities", (c) => c.json({ entities: commands.listEntities() }));

  app.post("/api/entities", async (c) => {
    const body = await c.req.json();
    return c.json(commands.upsertEntity(body), 201);
  });

  app.delete("/api/entities/:id", (c) =>
    c.json(commands.deleteEntity({ entityId: c.req.param("id") })),
  );

  // --- Lightweight Releases (Release Gate) ---
  app.get("/api/releases", (c) =>
    c.json({
      releases: commands.listReleases(),
      releaseGates: commands.listReleaseGates(),
    }),
  );

  app.post("/api/releases", async (c) => {
    const body = await c.req.json();
    return c.json(commands.upsertRelease(body), 201);
  });

  app.post("/api/releases/:id/freeze", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    return c.json(commands.freezeRelease({ ...body, releaseId: c.req.param("id") }));
  });

  // --- Phase 3: IM Webhooks & Delivery Logs ---
  app.get("/api/webhooks", (c) =>
    c.json({
      webhooks: commands.listWebhooks(),
      deliveries: commands.listWebhookDeliveries(30),
    }),
  );

  app.post("/api/webhooks", async (c) => {
    const body = await c.req.json();
    return c.json(commands.upsertWebhook(body), 201);
  });

  app.delete("/api/webhooks/:id", (c) =>
    c.json(commands.deleteWebhook({ webhookId: c.req.param("id") })),
  );

  app.post("/api/webhooks/:id/test", async (c) => {
    const target = commands.listWebhooks().find((w) => w.id === c.req.param("id"));
    if (!target) return c.json({ error: "Webhook not found" }, 404);
    const delivery = await deliverSingleWebhook(
      target,
      {
        eventType: "VERIFICATION_ALL_PASSED",
        title: "Prism Webhook 连通性测试",
        summary: `通道「${target.name}」已成功接入 Prism 关键事件推送（验证全绿/失败、阻塞解除、突发插单延期）。`,
        details: { test: true, provider: target.provider },
        timestamp: Date.now(),
      },
      commands,
    );
    return c.json({ delivery });
  });

  // Optional static Web SPA hosting for Electron / standalone binary distribution
  if (options.webDistDir && existsSync(options.webDistDir)) {
    const rootDir = resolve(options.webDistDir);
    app.get("*", (c) => {
      const reqPath = c.req.path === "/" ? "/index.html" : c.req.path;
      const safePath = resolve(join(rootDir, reqPath.replace(/^\/+/, "")));
      const candidate =
        safePath.startsWith(rootDir) && existsSync(safePath) && statSync(safePath).isFile()
          ? safePath
          : join(rootDir, "index.html");
      if (!existsSync(candidate)) {
        return c.text("Not Found", 404);
      }
      const ext = extname(candidate).toLowerCase();
      const content = readFileSync(candidate);
      return new Response(content, {
        status: 200,
        headers: { "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream" },
      });
    });
  }

  return app;
}

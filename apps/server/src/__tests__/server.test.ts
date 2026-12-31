import { describe, expect, it } from "vitest";
import { createPrismCommands } from "@prism/core";
import { openPrismDatabase, SqlitePrismRepository } from "@prism/db";
import { createPrismHttpApp } from "../app.js";

describe("@prism/server REST API", () => {
  it("serves clean empty workspace and supports full feature + verification workflow", async () => {
    const { db, sqlite } = openPrismDatabase(":memory:");
    const repo = new SqlitePrismRepository(db, sqlite);
    const commands = createPrismCommands({ repo });
    const app = createPrismHttpApp(commands);

    const healthRes = await app.request("/api/health");
    expect(healthRes.status).toBe(200);

    const listRes = await app.request("/api/features");
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { features: unknown[] };
    expect(listJson.features).toHaveLength(0);

    const createRes = await app.request("/api/features", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Order Idempotency Guard",
        spec: {
          version: "1.0",
          summary: "Prevent duplicate order submit",
          trigger: {
            actor: "Web Checkout",
            kind: "api",
            entryPoint: "POST /api/orders",
            initialPayload: { orderToken: "idem_123" },
          },
          nodes: [
            { id: "n1", label: "Checkout API", nodeType: "trigger" },
            { id: "n2", label: "Idempotency Gate", nodeType: "gate" },
          ],
          edges: [{ id: "e1", source: "n1", target: "n2", branch: "happy", label: "check" }],
        },
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { feature: { id: string } };

    const deriveRes = await app.request(`/api/features/${created.feature.id}/derive-tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contractFirst: true }),
    });
    expect(deriveRes.status).toBe(200);
    const derived = (await deriveRes.json()) as { tasks: unknown[] };
    expect(derived.tasks.length).toBe(3);

    // Phase 3: NL-to-6D-Spec generation + Release Gate + Webhooks
    const nlRes = await app.request("/api/ai/generate-spec", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "用户下单支付时校验库存并加分布式锁防超卖，限流 100 QPS，落库订单表并发送 Kafka MQ 通知物流",
        autoSave: true,
      }),
    });
    expect(nlRes.status).toBe(200);
    const nlJson = (await nlRes.json()) as {
      title: string;
      spec: { constraints: unknown[]; downstream: unknown[] };
      feature: { id: string };
    };
    expect(nlJson.spec.constraints.length).toBeGreaterThanOrEqual(2);
    expect(nlJson.spec.downstream.length).toBeGreaterThanOrEqual(2);
    expect(nlJson.feature.id).toBeTruthy();

    const relRes = await app.request("/api/releases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: "v1.5.0", status: "active", targetDate: "2026-06-01" }),
    });
    expect(relRes.status).toBe(201);

    const gatesRes = await app.request("/api/releases");
    expect(gatesRes.status).toBe(200);
    const gatesJson = (await gatesRes.json()) as { releaseGates: { release: { version: string } }[] };
    expect(gatesJson.releaseGates[0].release.version).toBe("v1.5.0");

    const whRes = await app.request("/api/webhooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "飞书研发群",
        provider: "feishu",
        url: "https://open.feishu.cn/open-apis/bot/v2/hook/test",
        events: ["VERIFICATION_ALL_PASSED", "VERIFICATION_FAILED", "ADHOC_DELAY_IMPACT"],
      }),
    });
    expect(whRes.status).toBe(201);

    // Remotion Demo Slot + HTTP 206 Partial Content Range streaming
    const { writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const sampleMp4 = join(tmpdir(), `prism_test_${Date.now()}.mp4`);
    writeFileSync(sampleMp4, Buffer.from("0123456789abcdef0123456789abcdef"));

    const demoRes = await app.request(`/api/features/${created.feature.id}/demo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        demo: {
          kind: "video",
          title: "抢券 Remotion 动画",
          sourceUrl: sampleMp4,
          durationSec: 20,
          chapters: [
            { title: "限流拦截", startSec: 10, endSec: 20, kind: "constraint" },
            { title: "入口触发", startSec: 0, endSec: 10, kind: "trigger" },
          ],
        },
      }),
    });
    expect(demoRes.status).toBe(200);
    const demoJson = (await demoRes.json()) as {
      demo: { chapters: { title: string; startSec: number }[] };
    };
    // Verify auto-sorted by startSec
    expect(demoJson.demo.chapters[0].title).toBe("入口触发");
    expect(demoJson.demo.chapters[1].title).toBe("限流拦截");

    const rangeRes = await app.request(`/api/media?path=${encodeURIComponent(sampleMp4)}`, {
      headers: { Range: "bytes=0-9" },
    });
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers.get("accept-ranges")).toBe("bytes");
    expect(rangeRes.headers.get("content-range")).toBe("bytes 0-9/32");
    expect(await rangeRes.text()).toBe("0123456789");

    sqlite.close();
  });
});

import {
  buildDefaultPlaybackSteps,
  FeatureSpecSchema,
  type GeneratedSpecResult,
} from "@prism/core";

export interface LlmConfig {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}

const SYSTEM_PROMPT = `You are Prism's 6-Dimension Feature Spec Architect.
Convert the user's natural language requirement into a strict JSON object with shape:
{
  "title": "short descriptive title",
  "spec": {
    "version": "1.0",
    "summary": "1 sentence summary",
    "trigger": { "actor": "...", "kind": "api|event|cron|ui_action|webhook", "entryPoint": "...", "initialPayload": {}, "description": "..." },
    "dataEntities": [{ "name": "...", "fields": [{ "name": "...", "type": "string", "required": true }] }],
    "nodes": [{ "id": "n_1", "label": "...", "nodeType": "trigger|service|gate|transform|downstream|fallback", "serviceRef": "...", "roleHint": "frontend|backend|fullstack|infra|qa", "summary": "...", "payloadSnapshot": {}, "payloadDiff": [{ "field": "...", "op": "add|modify|remove|unchanged", "before": null, "after": "..." }], "estimatedHours": 4 }],
    "edges": [{ "id": "e_1", "source": "n_1", "target": "n_2", "branch": "happy|fallback", "label": "...", "capsuleLabel": "...", "payloadDiff": [] }],
    "constraints": [{ "id": "c_1", "targetType": "node", "targetId": "n_gate", "kind": "validation|auth|idempotency|lock|rate_limit|sla", "label": "...", "rule": "...", "errorCode": "...", "fallbackBehavior": "...", "fallbackEdgeId": "e_fb", "slaMs": 20 }],
    "downstream": [{ "id": "d_1", "kind": "db_table|mq_topic|webhook|service|ui_view", "target": "...", "operation": "...", "nodeId": "..." }],
    "invariants": [{ "id": "inv_1", "statement": "...", "severity": "must|should" }],
    "outOfScope": ["..."],
    "playbackSteps": []
  }
}
Return ONLY raw JSON without markdown fences. Always include at least one constraint gate with a fallback node and fallback edge.`;

export function createLlmSpecGenerator(defaultConfig?: LlmConfig) {
  return async (params: {
    prompt: string;
    titleHint?: string;
    knownEntities: { type: string; name: string }[];
    overrideConfig?: LlmConfig;
  }): Promise<GeneratedSpecResult | null> => {
    const apiKey =
      params.overrideConfig?.apiKey || defaultConfig?.apiKey || process.env.PRISM_LLM_API_KEY;
    if (!apiKey) return null;

    const baseUrl = (
      params.overrideConfig?.baseUrl ||
      defaultConfig?.baseUrl ||
      process.env.PRISM_LLM_BASE_URL ||
      "https://api.openai.com/v1"
    ).replace(/\/+$/, "");
    const model =
      params.overrideConfig?.model ||
      defaultConfig?.model ||
      process.env.PRISM_LLM_MODEL ||
      "gpt-4o-mini";

    const entityContext =
      params.knownEntities.length > 0
        ? `\nKnown team entities (prefer reusing these names): ${JSON.stringify(params.knownEntities)}`
        : "";

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);

    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            {
              role: "user",
              content: `Requirement: ${params.prompt}${params.titleHint ? `\nTitle hint: ${params.titleHint}` : ""}${entityContext}`,
            },
          ],
        }),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const rawContent = json.choices?.[0]?.message?.content?.trim();
      if (!rawContent) return null;
      const cleaned = rawContent.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const parsed = JSON.parse(cleaned) as { title?: string; spec?: unknown };
      const spec = FeatureSpecSchema.parse(parsed.spec ?? parsed);
      if (spec.playbackSteps.length === 0) {
        spec.playbackSteps = buildDefaultPlaybackSteps(spec);
      }
      return {
        title: parsed.title?.trim() || params.titleHint?.trim() || "AI 生成功能需求",
        spec,
        engine: "llm",
        model,
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };
}

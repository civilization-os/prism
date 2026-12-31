import type {
  NotificationDispatchEvent,
  PrismCommands,
  WebhookConfig,
  WebhookDelivery,
} from "@prism/core";

export function formatWebhookPayload(
  webhook: WebhookConfig,
  event: NotificationDispatchEvent,
): Record<string, unknown> {
  const headline = `[Prism · ${event.eventType}] ${event.title}`;
  const bodyText = `${event.summary}\n时间：${new Date(event.timestamp).toISOString()}`;

  switch (webhook.provider) {
    case "feishu":
      return {
        msg_type: "interactive",
        card: {
          header: {
            title: { tag: "plain_text", content: headline },
            template:
              event.eventType === "VERIFICATION_ALL_PASSED"
                ? "green"
                : event.eventType === "VERIFICATION_FAILED"
                  ? "red"
                  : event.eventType === "ADHOC_DELAY_IMPACT"
                    ? "orange"
                    : "blue",
          },
          elements: [
            { tag: "markdown", content: bodyText },
          ],
        },
      };
    case "dingtalk":
      return {
        msgtype: "markdown",
        markdown: {
          title: headline,
          text: `### ${headline}\n\n${event.summary}`,
        },
      };
    case "wecom":
      return {
        msgtype: "markdown",
        markdown: {
          content: `**${headline}**\n> ${event.summary}`,
        },
      };
    case "slack":
      return {
        text: `${headline}\n${event.summary}`,
        blocks: [
          {
            type: "header",
            text: { type: "plain_text", text: headline.slice(0, 150) },
          },
          {
            type: "section",
            text: { type: "mrkdwn", text: event.summary },
          },
        ],
      };
    default:
      return {
        source: "prism",
        eventType: event.eventType,
        title: event.title,
        summary: event.summary,
        featureId: event.featureId ?? null,
        releaseId: event.releaseId ?? null,
        details: event.details,
        timestamp: event.timestamp,
      };
  }
}

export async function deliverSingleWebhook(
  webhook: WebhookConfig,
  event: NotificationDispatchEvent,
  commands: PrismCommands,
): Promise<WebhookDelivery> {
  const payload = formatWebhookPayload(webhook, event);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  let status: "sent" | "failed" = "failed";
  let httpStatus: number | null = null;
  let errorMessage: string | null = null;

  try {
    const res = await fetch(webhook.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "Prism-Webhook/0.1" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    httpStatus = res.status;
    if (res.ok) {
      status = "sent";
    } else {
      errorMessage = `HTTP ${res.status} ${res.statusText}`;
    }
  } catch (err) {
    errorMessage = err instanceof Error ? err.message : "Network error";
  } finally {
    clearTimeout(timeout);
  }

  return commands.recordWebhookDelivery({
    webhookId: webhook.id,
    webhookName: webhook.name,
    eventType: event.eventType,
    status,
    httpStatus,
    payload,
    errorMessage,
  });
}

export async function dispatchNotificationToWebhooks(
  event: NotificationDispatchEvent,
  commands: PrismCommands,
): Promise<WebhookDelivery[]> {
  const targets = commands
    .listWebhooks()
    .filter((w) => w.enabled && w.events.includes(event.eventType));
  if (targets.length === 0) return [];
  return Promise.all(targets.map((w) => deliverSingleWebhook(w, event, commands)));
}

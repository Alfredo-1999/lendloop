import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { signHmacSha256 } from "./lib/hmac";

/**
 * Emits a signed, data-minimized webhook to n8n when a borrow request is created or changes status.
 */
export const emitRequestWebhook = internalAction({
  args: {
    loanId: v.id("loans"),
    eventType: v.union(
      v.literal("request_created"),
      v.literal("request_approved"),
      v.literal("request_declined"),
      v.literal("loan_returned")
    ),
  },
  handler: async (ctx, args) => {
    const data = await ctx.runQuery(internal.loans.getLoanForWebhook, {
      loanId: args.loanId,
    });
    if (!data) return;

    const webhookUrl = process.env.N8N_REQUEST_WEBHOOK_URL;
    const secret = process.env.N8N_WEBHOOK_SECRET;
    const idempotencyKey = `${args.eventType}-${args.loanId}-${data.status}`;

    // Data minimization: send only recipient and tool fields required for the notification
    const isNotifyOwner =
      args.eventType === "request_created" ||
      args.eventType === "loan_returned";

    const payload = {
      eventType: args.eventType,
      idempotencyKey,
      loanId: data.loanId,
      toolName: data.toolName,
      status: data.status,
      startDate: data.startDate,
      endDate: data.endDate,
      recipientName: isNotifyOwner ? data.ownerName : data.borrowerName,
      recipientEmail: isNotifyOwner ? data.ownerEmail : data.borrowerEmail,
      actorName: isNotifyOwner ? data.borrowerName : data.ownerName,
    };

    if (!webhookUrl || !secret) {
      await ctx.runMutation(internal.loans.recordAutomationResult, {
        loanId: args.loanId,
        workflow: "request_notification",
        idempotencyKey,
        status: "failed",
        summary: "n8n webhook not configured in environment",
      });
      return;
    }

    const rawBody = JSON.stringify(payload);
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = await signHmacSha256(`${timestamp}.${rawBody}`, secret);

    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Timestamp": timestamp,
          "X-LendLoop-Signature": `sha256=${signature}`,
        },
        body: rawBody,
      });

      await ctx.runMutation(internal.loans.recordAutomationResult, {
        loanId: args.loanId,
        workflow: "request_notification",
        idempotencyKey,
        status: response.ok ? "sent" : "failed",
        summary: response.ok
          ? `Notification sent (${args.eventType})`
          : `n8n webhook returned HTTP ${response.status}`,
      });
    } catch {
      await ctx.runMutation(internal.loans.recordAutomationResult, {
        loanId: args.loanId,
        workflow: "request_notification",
        idempotencyKey,
        status: "failed",
        summary: `Webhook delivery failed (${args.eventType})`,
      });
    }
  },
});

import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { verifySignedRequest } from "./lib/hmac";
import { Id } from "./_generated/dataModel";

const http = httpRouter();

/**
 * Signed HTTP endpoint for n8n daily overdue reminders workflow.
 * Verifies HMAC-SHA256 signature on `timestamp.GET:/api/overdue-loans`.
 */
http.route({
  path: "/api/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const signature = request.headers.get("X-LendLoop-Signature");
    const timestamp = request.headers.get("X-LendLoop-Timestamp");
    const valid = await verifySignedRequest(
      "GET:/api/overdue-loans",
      signature,
      timestamp,
      process.env.N8N_WEBHOOK_SECRET
    );

    if (!valid) {
      return new Response(JSON.stringify({ error: "Invalid HMAC signature" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    const loans = await ctx.runQuery(
      internal.loans.getOverdueLoansForAutomation,
      { today }
    );

    return new Response(JSON.stringify({ today, loans }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

/**
 * Idempotent signed write-back endpoint for n8n to record reminder delivery status.
 */
http.route({
  path: "/api/reminder-status",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const signature = request.headers.get("X-LendLoop-Signature");
    const timestamp = request.headers.get("X-LendLoop-Timestamp");

    const valid = await verifySignedRequest(
      rawBody,
      signature,
      timestamp,
      process.env.N8N_WEBHOOK_SECRET
    );

    if (!valid) {
      return new Response(JSON.stringify({ error: "Invalid HMAC signature" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const body = JSON.parse(rawBody) as {
      loanId: string;
      idempotencyKey: string;
      status: "sent" | "failed";
      summary?: string;
    };

    const result = await ctx.runMutation(internal.loans.recordAutomationResult, {
      loanId: body.loanId as Id<"loans">,
      workflow: "overdue_reminder",
      idempotencyKey: body.idempotencyKey,
      status: body.status,
      summary:
        body.summary ??
        (body.status === "sent" ? "Reminder sent" : "Reminder delivery failed"),
    });

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

export default http;

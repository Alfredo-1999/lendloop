import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { requireAdmin, requireUser } from "./lib/auth";

/**
 * Signed-in users can request to borrow another neighbor's available tool.
 */
export const requestBorrow = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const borrower = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool not found.");
    }
    if (!tool.isAvailable) {
      throw new Error("This tool is currently unavailable for borrowing.");
    }
    if (tool.ownerId === borrower._id) {
      throw new Error("You cannot request to borrow your own tool.");
    }
    if (!args.startDate || !args.endDate || args.startDate > args.endDate) {
      throw new Error("Invalid date range.");
    }

    const now = Date.now();
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      ownerId: tool.ownerId,
      borrowerId: borrower._id,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      notes: args.notes?.trim() || undefined,
      lastAutomationEvent: "Request notification queued",
      createdAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.notifications.emitRequestWebhook, {
      loanId,
      eventType: "request_created",
    });

    return loanId;
  },
});

export const approveLoan = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new Error("Loan request not found.");
    if (loan.ownerId !== user._id) {
      throw new Error("Forbidden: Only the tool owner can approve this request.");
    }
    if (loan.status !== "pending") {
      throw new Error("Only pending requests can be approved.");
    }

    const tool = await ctx.db.get(loan.toolId);
    if (!tool || !tool.isAvailable) {
      throw new Error("Tool is no longer available.");
    }

    await ctx.db.patch(loan._id, {
      status: "approved",
      lastAutomationEvent: "Approval notification queued",
      updatedAt: Date.now(),
    });
    await ctx.db.patch(tool._id, { isAvailable: false });

    await ctx.scheduler.runAfter(0, internal.notifications.emitRequestWebhook, {
      loanId: loan._id,
      eventType: "request_approved",
    });
  },
});

export const declineLoan = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new Error("Loan request not found.");
    if (loan.ownerId !== user._id) {
      throw new Error("Forbidden: Only the tool owner can decline this request.");
    }
    if (loan.status !== "pending") {
      throw new Error("Only pending requests can be declined.");
    }

    await ctx.db.patch(loan._id, {
      status: "declined",
      lastAutomationEvent: "Decline notification queued",
      updatedAt: Date.now(),
    });

    await ctx.scheduler.runAfter(0, internal.notifications.emitRequestWebhook, {
      loanId: loan._id,
      eventType: "request_declined",
    });
  },
});

export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new Error("Loan not found.");
    if (loan.ownerId !== user._id && loan.borrowerId !== user._id) {
      throw new Error("Forbidden: Only participants in this loan can mark it returned.");
    }
    if (loan.status !== "approved") {
      throw new Error("Only approved loans can be marked as returned.");
    }

    await ctx.db.patch(loan._id, {
      status: "returned",
      lastAutomationEvent: "Return notification queued",
      updatedAt: Date.now(),
    });
    await ctx.db.patch(loan.toolId, { isAvailable: true });

    await ctx.scheduler.runAfter(0, internal.notifications.emitRequestWebhook, {
      loanId: loan._id,
      eventType: "loan_returned",
    });
  },
});

async function hydrateLoans(ctx: any, loans: any[]) {
  return await Promise.all(
    loans.map(async (loan) => {
      const [tool, owner, borrower] = await Promise.all([
        ctx.db.get(loan.toolId),
        ctx.db.get(loan.ownerId),
        ctx.db.get(loan.borrowerId),
      ]);
      return {
        ...loan,
        toolName: tool?.name ?? "Removed tool",
        toolCategory: tool?.category ?? "other",
        ownerName: owner?.name ?? "Neighbor",
        ownerTrusted: owner?.trustedLender ?? false,
        borrowerName: borrower?.name ?? "Neighbor",
      };
    })
  );
}

export const listMyRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .collect();
    return await hydrateLoans(ctx, loans);
  },
});

export const listIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .collect();
    return await hydrateLoans(ctx, loans);
  },
});

/**
 * Admin-only: view all loans across the platform.
 */
export const listAllLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").collect();
    return await hydrateLoans(ctx, loans);
  },
});

export const getLoanForWebhook = internalQuery({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const loan = await ctx.db.get(args.loanId);
    if (!loan) return null;
    const [tool, owner, borrower] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(loan.ownerId),
      ctx.db.get(loan.borrowerId),
    ]);
    return {
      loanId: loan._id,
      status: loan.status,
      startDate: loan.startDate,
      endDate: loan.endDate,
      toolName: tool?.name ?? "Tool",
      ownerName: owner?.name ?? "Owner",
      ownerEmail: owner?.email ?? "",
      borrowerName: borrower?.name ?? "Borrower",
      borrowerEmail: borrower?.email ?? "",
    };
  },
});

export const getOverdueLoansForAutomation = internalQuery({
  args: { today: v.string() },
  handler: async (ctx, args) => {
    const approvedLoans = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();

    const overdue = approvedLoans.filter((l) => l.endDate < args.today);

    return await Promise.all(
      overdue.map(async (loan) => {
        const [tool, borrower] = await Promise.all([
          ctx.db.get(loan.toolId),
          ctx.db.get(loan.borrowerId),
        ]);
        return {
          loanId: loan._id,
          toolName: tool?.name ?? "Tool",
          endDate: loan.endDate,
          borrowerName: borrower?.name ?? "Neighbor",
          borrowerEmail: borrower?.email ?? "",
          idempotencyKey: `overdue-${loan._id}-${args.today}`,
        };
      })
    );
  },
});

/**
 * Idempotent write-back called by n8n after sending an overdue reminder.
 * Retries with the same idempotencyKey will safely no-op without duplicating records.
 */
export const recordAutomationResult = internalMutation({
  args: {
    loanId: v.id("loans"),
    workflow: v.union(
      v.literal("request_notification"),
      v.literal("overdue_reminder")
    ),
    idempotencyKey: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    summary: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationLogs")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey)
      )
      .unique();

    if (existing) {
      return { duplicate: true, logId: existing._id };
    }

    const now = Date.now();
    const logId = await ctx.db.insert("automationLogs", {
      loanId: args.loanId,
      workflow: args.workflow,
      idempotencyKey: args.idempotencyKey,
      status: args.status,
      summary: args.summary,
      createdAt: now,
    });

    const loan = await ctx.db.get(args.loanId);
    if (loan) {
      await ctx.db.patch(loan._id, {
        ...(args.workflow === "overdue_reminder" && args.status === "sent"
          ? { lastReminderSentAt: now }
          : {}),
        lastAutomationEvent: args.summary,
        updatedAt: now,
      });
    }

    return { duplicate: false, logId };
  },
});

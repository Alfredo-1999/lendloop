import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const TOOL_CATEGORIES = v.union(
  v.literal("power_tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("hand_tools"),
  v.literal("other")
);

export const TOOL_CONDITIONS = v.union(
  v.literal("like_new"),
  v.literal("good"),
  v.literal("fair")
);

export const LOAN_STATUSES = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned")
);

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    name: v.string(),
    email: v.string(),
    role: v.union(v.literal("admin"), v.literal("user")),
    trustedLender: v.boolean(),
    createdAt: v.number(),
  }).index("by_clerk_id", ["clerkId"]),

  tools: defineTable({
    name: v.string(),
    category: TOOL_CATEGORIES,
    condition: TOOL_CONDITIONS,
    description: v.string(),
    ownerId: v.id("users"),
    isAvailable: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"])
    .index("by_available", ["isAvailable"]),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(), // YYYY-MM-DD
    endDate: v.string(), // YYYY-MM-DD
    status: LOAN_STATUSES,
    notes: v.optional(v.string()),
    lastReminderSentAt: v.optional(v.number()),
    lastAutomationEvent: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_borrower", ["borrowerId"])
    .index("by_owner", ["ownerId"])
    .index("by_tool", ["toolId"])
    .index("by_status", ["status"]),

  automationLogs: defineTable({
    loanId: v.id("loans"),
    workflow: v.union(
      v.literal("request_notification"),
      v.literal("overdue_reminder")
    ),
    idempotencyKey: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    summary: v.string(),
    createdAt: v.number(),
  })
    .index("by_idempotency_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"]),
});

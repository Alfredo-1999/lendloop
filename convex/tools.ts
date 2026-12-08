import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { TOOL_CATEGORIES, TOOL_CONDITIONS } from "./schema";
import { requireUser } from "./lib/auth";

/**
 * Public read-only query: returns ONLY name and category of available tools.
 * Strictly strips owner details, descriptions, and internal metadata for data minimization.
 */
export const listPublicAvailableTools = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_available", (q) => q.eq("isAvailable", true))
      .order("desc")
      .collect();

    return tools.map((t) => ({
      _id: t._id,
      name: t.name,
      category: t.category,
    }));
  },
});

/**
 * Authenticated view: returns all tools with availability, optional category filter,
 * and minimal owner display info (name + trustedLender badge, never email).
 */
export const listAllTools = query({
  args: {
    category: v.optional(TOOL_CATEGORIES),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx);

    const tools = args.category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category", (q) => q.eq("category", args.category!))
          .order("desc")
          .collect()
      : await ctx.db.query("tools").order("desc").collect();

    const ownerIds = [...new Set(tools.map((t) => t.ownerId))];
    const owners = await Promise.all(ownerIds.map((id) => ctx.db.get(id)));
    const ownerMap = new Map(
      owners.filter(Boolean).map((u) => [u!._id, u!])
    );

    return tools.map((t) => {
      const owner = ownerMap.get(t.ownerId);
      return {
        ...t,
        ownerName: owner?.name ?? "Neighbor",
        ownerTrusted: owner?.trustedLender ?? false,
      };
    });
  },
});

export const listMyListings = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .collect();
  },
});

export const createTool = mutation({
  args: {
    name: v.string(),
    category: TOOL_CATEGORIES,
    condition: TOOL_CONDITIONS,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const name = args.name.trim();
    const description = args.description.trim();

    if (name.length < 2 || name.length > 80) {
      throw new Error("Tool name must be between 2 and 80 characters.");
    }
    if (description.length < 5 || description.length > 400) {
      throw new Error("Description must be between 5 and 400 characters.");
    }

    return await ctx.db.insert("tools", {
      name,
      category: args.category,
      condition: args.condition,
      description,
      ownerId: user._id,
      isAvailable: true,
      createdAt: Date.now(),
    });
  },
});

export const updateTool = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: TOOL_CATEGORIES,
    condition: TOOL_CONDITIONS,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool not found.");
    }
    if (tool.ownerId !== user._id) {
      throw new Error("Forbidden: Only the owner can edit this listing.");
    }

    await ctx.db.patch(args.toolId, {
      name: args.name.trim(),
      category: args.category,
      condition: args.condition,
      description: args.description.trim(),
    });
  },
});

/**
 * Owners can delete their own listings; admins can delete any listing.
 */
export const deleteTool = mutation({
  args: {
    toolId: v.id("tools"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool not found.");
    }
    if (tool.ownerId !== user._id && user.role !== "admin") {
      throw new Error("Forbidden: You do not have permission to delete this listing.");
    }

    const activeLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
      .filter((q) => q.eq(q.field("status"), "approved"))
      .collect();

    if (activeLoans.length > 0 && user.role !== "admin") {
      throw new Error("Cannot delete a tool that is currently on an approved loan.");
    }

    await ctx.db.delete(args.toolId);
  },
});

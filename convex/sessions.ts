// @ts-ignore — _generated/server is created by `npx convex dev`
import { mutation } from './_generated/server';
import { v } from 'convex/values';

export const create = mutation({
  args: { countryId: v.string() },
  handler: async (ctx: any, args: { countryId: string }) => {
    const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    await ctx.db.insert('photoSessions', {
      sessionId,
      countryId: args.countryId,
      status: 'uploaded',
      createdAt: Date.now(),
    });
    return { sessionId };
  },
});

export const update = mutation({
  args: {
    sessionId: v.string(),
    status: v.string(),
    validationResult: v.optional(v.any()),
    confidenceScore: v.optional(v.number()),
    processedImageUrl: v.optional(v.string()),
  },
  handler: async (
    ctx: any,
    args: {
      sessionId: string;
      status: string;
      validationResult?: unknown;
      confidenceScore?: number;
      processedImageUrl?: string;
    },
  ) => {
    const session = await ctx.db
      .query('photoSessions')
      .filter((q: any) => q.eq(q.field('sessionId'), args.sessionId))
      .first();

    if (!session) return null;

    await ctx.db.patch(session._id, {
      status: args.status,
      ...(args.validationResult !== undefined && { validationResult: args.validationResult }),
      ...(args.confidenceScore !== undefined && { confidenceScore: args.confidenceScore }),
      ...(args.processedImageUrl !== undefined && { processedImageUrl: args.processedImageUrl }),
    });

    return null;
  },
});

// @ts-ignore — _generated/server is created by `npx convex dev`
import { query } from './_generated/server';
import { v } from 'convex/values';

export const list = query({
  args: {},
  handler: async (ctx: any) => {
    return await ctx.db
      .query('countries')
      .filter((q: any) => q.eq(q.field('isActive'), true))
      .collect();
  },
});

export const getById = query({
  args: { id: v.string() },
  handler: async (ctx: any, args: { id: string }) => {
    return await ctx.db
      .query('countries')
      .filter((q: any) => q.eq(q.field('id'), args.id))
      .first();
  },
});

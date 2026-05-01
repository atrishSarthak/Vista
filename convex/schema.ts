import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  countries: defineTable({
    id: v.string(),
    name: v.string(),
    flag: v.string(),
    region: v.string(),
    isActive: v.boolean(),
    backgroundColorHex: v.string(),
    backgroundType: v.string(), // 'white' | 'light-grey' | 'off-white'
    dimensions: v.object({
      widthMM: v.number(),
      heightMM: v.number(),
      widthPx: v.number(),
      heightPx: v.number(),
      dpi: v.number(),
    }),
    faceHeightRatio: v.object({ min: v.number(), max: v.number() }),
    headWidthRatio: v.object({ min: v.number(), max: v.number() }),
    topMarginRatio: v.number(),
    rules: v.array(v.string()),
    validations: v.object({
      requireBothEars: v.boolean(),
      requireNeutralExpression: v.boolean(),
      requireWhiteBackground: v.boolean(),
      allowHeadwear: v.boolean(),
      maxTiltDegrees: v.number(),
      minEyeAspectRatio: v.number(),
      minBlurScore: v.number(),
      minBrightness: v.number(),
      maxBrightness: v.number(),
      maxFaceOffsetPercent: v.number(),
    }),
  }),

  photoSessions: defineTable({
    sessionId: v.string(),
    countryId: v.string(),
    originalImageUrl: v.optional(v.string()),
    processedImageUrl: v.optional(v.string()),
    validationResult: v.optional(v.any()),
    confidenceScore: v.optional(v.number()),
    status: v.string(), // 'uploaded' | 'validated' | 'processed' | 'downloaded'
    createdAt: v.number(),
  }),
});

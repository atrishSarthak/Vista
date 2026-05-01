import { ConvexReactClient } from 'convex/react';

// Falls back to a placeholder so the app doesn't crash during local dev
// without a Convex deployment yet. Replace via .env EXPO_PUBLIC_CONVEX_URL.
export const convexClient = new ConvexReactClient(
  process.env.EXPO_PUBLIC_CONVEX_URL ?? 'https://placeholder.convex.cloud',
);

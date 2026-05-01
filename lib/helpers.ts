/** Convert an ArrayBuffer returned by fetch to a base64 string (RN compatible, no Buffer polyfill needed). */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/** Clamp a number between min and max. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Format mm dimensions as "35×45mm" */
export function formatDimensions(widthMM: number, heightMM: number): string {
  return `${widthMM}×${heightMM}mm`;
}

/** Return a human-readable badge label for a country card. */
export function buildCountryBadge(
  backgroundType: 'white' | 'light-grey' | 'off-white',
  widthMM: number,
  heightMM: number,
): string {
  const bg =
    backgroundType === 'white'
      ? 'White BG'
      : backgroundType === 'light-grey'
      ? 'Light BG'
      : 'Off-White BG';
  return `${widthMM}×${heightMM}mm • ${bg}`;
}

/** Derive a confidence score color from 0–100 */
export function scoreColor(score: number): string {
  if (score >= 80) return '#22C55E'; // green
  if (score >= 60) return '#F59E0B'; // amber
  return '#EF4444'; // red
}

/** Generate a unique-enough session ID on the client side (used as fallback). */
export function generateLocalSessionId(): string {
  return `local_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

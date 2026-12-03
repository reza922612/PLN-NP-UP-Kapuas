export function getGoogleMapsApiKey(): string {
  const metaEnv =
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      : undefined;
  const fromVite = metaEnv?.VITE_GOOGLE_MAPS_API_KEY;
  const fromDefine =
    typeof process !== 'undefined' && process.env
      ? process.env.GOOGLE_MAPS_PLATFORM_KEY
      : '';
  const candidate = String(fromVite || fromDefine || '').trim();
  if (
    !candidate ||
    candidate === 'undefined' ||
    candidate === 'null' ||
    candidate === 'MY_GOOGLE_MAPS_API_KEY'
  ) {
    return '';
  }
  return candidate;
}

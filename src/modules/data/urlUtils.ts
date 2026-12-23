/** Returns the trimmed URL if it uses http: or https: with a valid hostname, otherwise null. */
export function safeHttpUrl(raw: string | undefined | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  try {
    const u = new URL(trimmed);
    return (u.protocol === 'http:' || u.protocol === 'https:') && Boolean(u.hostname) ? trimmed : null;
  } catch {
    return null;
  }
}

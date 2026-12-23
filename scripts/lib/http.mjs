const USER_AGENT = 'skalironauten-sync-helper/1.0 (+https://github.com/mgummich/skalironauten-sync-helper)';
const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function defaultAllowedHosts(url) {
  const host = new URL(url).hostname.replace(/^www\./, '');
  return new Set([host, `www.${host}`]);
}

async function readBoundedText(response, maxBytes) {
  if (!response.body) return response.text();
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.byteLength;
    if (total > maxBytes) {
      throw new Error(`Response exceeded ${maxBytes} bytes (${response.url})`);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Fetches an HTML document with retries, end-to-end header+body timeout,
 * post-redirect hostname verification, and a strict byte cap.
 */
export async function fetchHtml(
  url,
  { tries = 3, timeoutMs = DEFAULT_TIMEOUT_MS, maxBytes = DEFAULT_MAX_BYTES, allowedHosts, backoffMs = 450 } = {}
) {
  const hosts = allowedHosts ? new Set(allowedHosts) : defaultAllowedHosts(url);

  for (let attempt = 1; attempt <= tries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'user-agent': USER_AGENT }
      });
      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`);
      }
      const finalHost = new URL(response.url || url).hostname;
      if (!hosts.has(finalHost)) {
        throw new Error(`Unexpected redirect host "${finalHost}" for ${url}`);
      }
      return await readBoundedText(response, maxBytes);
    } catch (error) {
      if (attempt === tries) throw error;
      await wait(backoffMs * attempt);
    } finally {
      clearTimeout(timer);
    }
  }
}

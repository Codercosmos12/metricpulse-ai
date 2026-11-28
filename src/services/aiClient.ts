export type GeminiProxyAction =
  | 'dashboard-config'
  | 'executive-briefing'
  | 'nl-query';

export type AiProxyResponse<T> =
  | { ok: true; result: T; mode: 'proxy' }
  | { ok: false; error: string; code?: string };

export const GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const PRIMARY_GEMINI_MODEL = GEMINI_MODEL;
export const DEFAULT_GEMINI_TIMEOUT_MS = 30000;

export function formatGeminiErrorSummary(raw: unknown, code?: string): string {
  if (code === 'API_KEY_MISSING') return 'Missing API Key';
  const rawStr =
    raw instanceof Error
      ? raw.message
      : typeof raw === 'string'
      ? raw
      : String(raw ?? 'Unknown error');

  let cleaned = rawStr.trim();
  try {
    const parsed = JSON.parse(cleaned);
    const nested = parsed?.error?.message ?? parsed?.message;
    if (typeof nested === 'string' && nested.trim()) {
      cleaned = nested.trim();
    }
  } catch {
    // Plain text message
  }

  if (
    /missing api key|api_key_missing|api key not valid|gemini_api_key/i.test(
      cleaned
    )
  ) {
    return 'Missing or Invalid API Key';
  }
  if (cleaned.length > 110) {
    cleaned = `${cleaned.slice(0, 107).trim()}...`;
  }
  return cleaned || 'Unknown error';
}

/**
 * Unified server-proxy AI client adapter for Client Analytics.
 *
 * Routes all Gemini requests (`gemini-3.5-flash-lite`) through the server-side
 * `/api/gemini` endpoint with a 30,000 ms timeout so requests never abort prematurely.
 */
export async function callGeminiProxy<T>(
  action: GeminiProxyAction,
  payload: Record<string, unknown>,
  timeoutMs = DEFAULT_GEMINI_TIMEOUT_MS
): Promise<AiProxyResponse<T>> {
  const effectiveTimeoutMs = Math.max(timeoutMs, DEFAULT_GEMINI_TIMEOUT_MS);
  const controller = new AbortController();
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    effectiveTimeoutMs
  );

  try {
    const response = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, payload }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let message = `HTTP ${response.status}`;
      let code: string | undefined;
      try {
        const errBody = await response.json();
        if (typeof errBody?.error === 'string' && errBody.error.trim()) {
          message = formatGeminiErrorSummary(errBody.error, errBody?.code);
        }
        if (typeof errBody?.code === 'string' && errBody.code.trim()) {
          code = errBody.code;
        }
      } catch {
        // Ignore JSON parse failure on error responses
      }

      console.error('[Gemini Service]', {
        action,
        model: GEMINI_MODEL,
        status: response.status,
        code,
        error: message,
      });
      return { ok: false, error: message, code };
    }

    const data = await response.json();
    const result = data?.result ?? data?.config ?? data?.briefing ?? data?.plan;
    if (!result) {
      const message = 'Empty response from /api/gemini';
      console.error('[Gemini Service]', {
        action,
        model: GEMINI_MODEL,
        error: message,
      });
      return { ok: false, error: message };
    }

    return { ok: true, result: result as T, mode: 'proxy' };
  } catch (err) {
    const cleanMsg =
      err instanceof DOMException && err.name === 'AbortError'
        ? 'Request timed out'
        : formatGeminiErrorSummary(err);
    console.error('[Gemini Service]', err);
    return {
      ok: false,
      error: cleanMsg,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

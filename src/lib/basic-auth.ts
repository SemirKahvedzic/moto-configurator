/**
 * HTTP Basic Auth for the whole deployment.
 *
 * Enabled only when `SITE_PASSWORD` is set (on Vercel: Project → Settings →
 * Environment Variables). Locally and in CI it stays off unless you opt in,
 * so `npm run dev` and the test suites keep working without credentials.
 *
 * `SITE_USERNAME` is optional and defaults to "apex".
 *
 * The credentials are typed once: a request that carries them gets a session
 * cookie (`apex_session`, an HMAC of the configured credentials, valid for
 * `SESSION_DAYS`) and later requests pass on the cookie alone, so browsers
 * that forget Basic Auth between visits (iOS Safari, in-app browsers) do not
 * prompt again. Changing the password invalidates every cookie.
 *
 * This module is runtime-agnostic (no Node-only imports) so it can be unit
 * tested and used from `src/proxy.ts`.
 */

export const DEFAULT_USERNAME = "apex";

export interface BasicAuthCredentials {
  username: string;
  password: string;
}

/** Reads the configured credentials, or `null` when protection is disabled. */
export function getConfiguredCredentials(
  env: Record<string, string | undefined> = process.env,
): BasicAuthCredentials | null {
  const password = env.SITE_PASSWORD?.trim();
  if (!password) return null;
  const username = env.SITE_USERNAME?.trim() || DEFAULT_USERNAME;
  return { username, password };
}

/** Parses an `Authorization: Basic …` header. Returns `null` when malformed. */
export function parseBasicAuthHeader(header: string | null): BasicAuthCredentials | null {
  if (!header) return null;
  const match = /^Basic\s+([A-Za-z0-9+/=]+)\s*$/i.exec(header);
  if (!match) return null;
  let decoded: string;
  try {
    decoded = atob(match[1]);
  } catch {
    return null;
  }
  const separator = decoded.indexOf(":");
  if (separator === -1) return null;
  return {
    username: decoded.slice(0, separator),
    password: decoded.slice(separator + 1),
  };
}

/** Constant-time string comparison so response timing leaks nothing about the secret. */
export function safeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const bytesA = encoder.encode(a);
  const bytesB = encoder.encode(b);
  const length = Math.max(bytesA.length, bytesB.length);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < length; i++) {
    diff |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
  }
  return diff === 0;
}

export function credentialsMatch(
  provided: BasicAuthCredentials | null,
  expected: BasicAuthCredentials,
): boolean {
  if (!provided) return false;
  // Evaluate both so a wrong username costs the same time as a wrong password.
  const userOk = safeEqual(provided.username, expected.username);
  const passOk = safeEqual(provided.password, expected.password);
  return userOk && passOk;
}

/**
 * Decides whether a request may pass.
 * - `"open"`: protection disabled, let everything through.
 * - `"allow"`: valid credentials supplied.
 * - `"challenge"`: missing/invalid credentials, answer 401 with a browser prompt.
 */
export function authorize(
  authorizationHeader: string | null,
  env: Record<string, string | undefined> = process.env,
): "open" | "allow" | "challenge" {
  const expected = getConfiguredCredentials(env);
  if (!expected) return "open";
  return credentialsMatch(parseBasicAuthHeader(authorizationHeader), expected)
    ? "allow"
    : "challenge";
}

export const SESSION_COOKIE = "apex_session";
export const SESSION_DAYS = 30;
export const SESSION_MAX_AGE = SESSION_DAYS * 24 * 60 * 60;

/**
 * The session cookie value for the configured credentials: HMAC-SHA256 of the
 * username keyed by the password, hex encoded. It cannot be turned back into
 * the password and stops matching as soon as the credentials change.
 */
export async function sessionToken(expected: BasicAuthCredentials): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(`apex-session-v1:${expected.password}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(expected.username));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export interface SessionVerdict {
  verdict: "open" | "allow" | "challenge";
  /** Cookie value to set when the request authenticated with credentials and has no valid cookie yet. */
  setCookie?: string;
}

/**
 * Like `authorize`, but a valid session cookie also passes. Credentials in the
 * header win when present; a request that proves itself with credentials but
 * carries no (valid) cookie gets `setCookie` so the caller can store one.
 */
export async function authorizeSession(
  request: { authorization: string | null; sessionCookie: string | null | undefined },
  env: Record<string, string | undefined> = process.env,
): Promise<SessionVerdict> {
  const expected = getConfiguredCredentials(env);
  if (!expected) return { verdict: "open" };
  const token = await sessionToken(expected);
  const cookieOk = Boolean(request.sessionCookie) && safeEqual(request.sessionCookie as string, token);
  const headerOk = credentialsMatch(parseBasicAuthHeader(request.authorization), expected);
  if (cookieOk) return { verdict: "allow" };
  if (headerOk) return { verdict: "allow", setCookie: token };
  return { verdict: "challenge" };
}

export function unauthorizedResponse(realm = "Moto Configurator"): Response {
  return new Response("Authentication required.", {
    status: 401,
    headers: {
      "WWW-Authenticate": `Basic realm="${realm}", charset="UTF-8"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Content-Type": "text/plain; charset=UTF-8",
    },
  });
}

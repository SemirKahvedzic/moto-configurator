import { describe, expect, it } from "vitest";
import {
  authorize,
  authorizeSession,
  credentialsMatch,
  getConfiguredCredentials,
  parseBasicAuthHeader,
  safeEqual,
  sessionToken,
  unauthorizedResponse,
} from "@/lib/basic-auth";

const basic = (user: string, pass: string) => `Basic ${btoa(`${user}:${pass}`)}`;

describe("getConfiguredCredentials", () => {
  it("is disabled when SITE_PASSWORD is missing or blank", () => {
    expect(getConfiguredCredentials({})).toBeNull();
    expect(getConfiguredCredentials({ SITE_PASSWORD: "   " })).toBeNull();
  });

  it("defaults the username and trims whitespace", () => {
    expect(getConfiguredCredentials({ SITE_PASSWORD: " s3cret " })).toEqual({
      username: "apex",
      password: "s3cret",
    });
    expect(
      getConfiguredCredentials({ SITE_PASSWORD: "x", SITE_USERNAME: " client " }),
    ).toEqual({ username: "client", password: "x" });
  });
});

describe("parseBasicAuthHeader", () => {
  it("decodes a valid header", () => {
    expect(parseBasicAuthHeader(basic("apex", "pa:ss"))).toEqual({
      username: "apex",
      password: "pa:ss",
    });
  });

  it("rejects missing, non-Basic and malformed headers", () => {
    expect(parseBasicAuthHeader(null)).toBeNull();
    expect(parseBasicAuthHeader("Bearer abc")).toBeNull();
    expect(parseBasicAuthHeader("Basic !!!")).toBeNull();
    expect(parseBasicAuthHeader(`Basic ${btoa("no-colon")}`)).toBeNull();
  });
});

describe("safeEqual / credentialsMatch", () => {
  it("compares exact strings only", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });

  it("requires both username and password to match", () => {
    const expected = { username: "apex", password: "secret" };
    expect(credentialsMatch({ username: "apex", password: "secret" }, expected)).toBe(true);
    expect(credentialsMatch({ username: "apex", password: "wrong" }, expected)).toBe(false);
    expect(credentialsMatch({ username: "other", password: "secret" }, expected)).toBe(false);
    expect(credentialsMatch(null, expected)).toBe(false);
  });
});

describe("authorize", () => {
  const env = { SITE_PASSWORD: "secret" };

  it("is open when no password is configured", () => {
    expect(authorize(null, {})).toBe("open");
    expect(authorize(basic("apex", "anything"), {})).toBe("open");
  });

  it("challenges requests without valid credentials", () => {
    expect(authorize(null, env)).toBe("challenge");
    expect(authorize(basic("apex", "nope"), env)).toBe("challenge");
    expect(authorize(basic("someone", "secret"), env)).toBe("challenge");
  });

  it("allows the right credentials", () => {
    expect(authorize(basic("apex", "secret"), env)).toBe("allow");
    expect(authorize(basic("client", "secret"), { ...env, SITE_USERNAME: "client" })).toBe(
      "allow",
    );
  });
});

describe("sessionToken / authorizeSession", () => {
  const env = { SITE_PASSWORD: "secret" };

  it("derives a stable hex token that changes with the credentials", async () => {
    const token = await sessionToken({ username: "apex", password: "secret" });
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(await sessionToken({ username: "apex", password: "secret" })).toBe(token);
    expect(await sessionToken({ username: "apex", password: "other" })).not.toBe(token);
    expect(await sessionToken({ username: "client", password: "secret" })).not.toBe(token);
  });

  it("is open without a configured password", async () => {
    expect(await authorizeSession({ authorization: null, sessionCookie: null }, {})).toEqual({ verdict: "open" });
  });

  it("challenges without credentials or with a stale cookie", async () => {
    expect(await authorizeSession({ authorization: null, sessionCookie: null }, env)).toEqual({ verdict: "challenge" });
    expect(await authorizeSession({ authorization: null, sessionCookie: "nope" }, env)).toEqual({ verdict: "challenge" });
    const old = await sessionToken({ username: "apex", password: "previous" });
    expect(await authorizeSession({ authorization: null, sessionCookie: old }, env)).toEqual({ verdict: "challenge" });
  });

  it("allows credentials and asks for the cookie to be set once", async () => {
    const token = await sessionToken({ username: "apex", password: "secret" });
    expect(await authorizeSession({ authorization: basic("apex", "secret"), sessionCookie: null }, env)).toEqual({
      verdict: "allow",
      setCookie: token,
    });
    // With the cookie in place nothing else is needed, even without the header.
    expect(await authorizeSession({ authorization: null, sessionCookie: token }, env)).toEqual({ verdict: "allow" });
    expect(await authorizeSession({ authorization: basic("apex", "wrong"), sessionCookie: token }, env)).toEqual({
      verdict: "allow",
    });
  });
});

describe("unauthorizedResponse", () => {
  it("answers 401 with a Basic challenge and blocks indexing", () => {
    const response = unauthorizedResponse();
    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toMatch(/^Basic realm="/);
    expect(response.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
});

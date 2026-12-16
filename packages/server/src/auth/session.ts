import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const sessionCookieName = "alpha_session";
export const sessionDurationSeconds = 8 * 60 * 60;

/** 签发由 WEB_PASSWORD 派生密钥签名的过期会话令牌。 */
export function createSessionToken(password: string): string {
  const expiresAt = Math.floor(Date.now() / 1000) + sessionDurationSeconds;
  const nonce = randomBytes(16).toString("base64url");
  const payload = `${expiresAt}.${nonce}`;
  const signature = createHmac("sha256", password).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

/** 校验会话签名和过期时间。 */
export function isValidSessionToken(token: string | undefined, password: string): boolean {
  if (!token) return false;
  const [expiresAtText, nonce, signature, extra] = token.split(".");
  if (!expiresAtText || !nonce || !signature || extra !== undefined) return false;

  const expiresAt = Number(expiresAtText);
  if (!Number.isInteger(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) return false;

  const payload = `${expiresAtText}.${nonce}`;
  const expected = createHmac("sha256", password).update(payload).digest();
  let supplied: Buffer;
  try {
    supplied = Buffer.from(signature, "base64url");
  } catch {
    return false;
  }
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

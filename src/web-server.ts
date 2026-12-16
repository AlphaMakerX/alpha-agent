import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { createServer, type Server } from "node:http";
import { Agent } from "./agent.js";

const sessionDurationSeconds = 8 * 60 * 60;
const sessionCookieName = "alpha_session";

/** 创建给浏览器使用的本地聊天服务。 */
export function createWebServer(agent: Agent, password: string): Server {
  const sessions = new Map<string, number>();

  return createServer(async (request, response) => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;

    if (request.method === "GET" && pathname === "/") {
      const page = isAuthenticated(request, sessions)
        ? "../public/index.html"
        : "../public/login.html";
      response.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      createReadStream(new URL(page, import.meta.url)).pipe(response);
      return;
    }

    if (request.method === "POST" && pathname === "/api/login") {
      let body: unknown;
      try {
        body = await readJsonBody(request);
      } catch {
        sendJson(response, 400, { error: "请求内容不是有效的 JSON。" });
        return;
      }

      const suppliedPassword =
        typeof body === "object" && body !== null && "password" in body
          ? body.password
          : undefined;

      if (typeof suppliedPassword !== "string" || !matchesPassword(suppliedPassword, password)) {
        sendJson(response, 401, { error: "密码不正确，请重试。" });
        return;
      }

      const sessionToken = randomBytes(32).toString("base64url");
      sessions.set(sessionToken, Date.now() + sessionDurationSeconds * 1000);
      sendJson(
        response,
        200,
        { ok: true },
        {
          "Set-Cookie": `${sessionCookieName}=${sessionToken}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${sessionDurationSeconds}`,
          "Cache-Control": "no-store",
        },
      );
      return;
    }

    if (request.method === "POST" && pathname === "/api/logout") {
      const token = readSessionToken(request.headers.cookie);
      if (token) sessions.delete(token);
      sendJson(response, 200, { ok: true }, {
        "Set-Cookie": `${sessionCookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`,
        "Cache-Control": "no-store",
      });
      return;
    }

    if (!isAuthenticated(request, sessions)) {
      sendJson(response, 401, { error: "请先登录后再继续。" }, { "Cache-Control": "no-store" });
      return;
    }

    if (request.method === "GET" && pathname === "/api/history") {
      const messages = agent.history.filter((message) => message.role !== "system");
      sendJson(response, 200, { messages });
      return;
    }

    if (request.method === "POST" && pathname === "/api/chat") {
      let body: unknown;
      try {
        body = await readJsonBody(request);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 400, { error: `请求内容不是有效的 JSON：${message}` });
        return;
      }

      const input =
        typeof body === "object" && body !== null && "input" in body
          ? body.input
          : undefined;

      if (typeof input !== "string" || !input.trim()) {
        sendJson(response, 400, { error: "请输入消息内容。" });
        return;
      }

      try {
        const reply = await agent.run(input.trim());
        sendJson(response, 200, { reply });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 502, { error: message });
      }
      return;
    }

    sendJson(response, 404, { error: "找不到对应的页面或接口。" });
  });
}

/** 读取并解析 JSON 请求体。 */
async function readJsonBody(request: import("node:http").IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

/** 返回 JSON 格式的接口响应。 */
function sendJson(
  response: import("node:http").ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): void {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    ...headers,
  });
  response.end(JSON.stringify(body));
}

/** 校验固定密码，使用固定长度摘要进行常量时间比较。 */
function matchesPassword(suppliedPassword: string, configuredPassword: string): boolean {
  const suppliedDigest = createHash("sha256").update(suppliedPassword).digest();
  const configuredDigest = createHash("sha256").update(configuredPassword).digest();
  return timingSafeEqual(suppliedDigest, configuredDigest);
}

/** 读取并校验登录会话 Cookie，同时清除过期会话。 */
function isAuthenticated(
  request: import("node:http").IncomingMessage,
  sessions: Map<string, number>,
): boolean {
  const token = readSessionToken(request.headers.cookie);
  if (!token) return false;

  const expiresAt = sessions.get(token);
  if (expiresAt === undefined) return false;
  if (expiresAt <= Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

/** 从 Cookie 请求头中提取登录会话令牌。 */
function readSessionToken(cookieHeader: string | undefined): string | undefined {
  const cookie = cookieHeader
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${sessionCookieName}=`));
  return cookie?.slice(sessionCookieName.length + 1);
}

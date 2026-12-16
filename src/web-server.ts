import { createReadStream } from "node:fs";
import { createServer, type Server } from "node:http";
import { Agent } from "./agent.js";

/** 创建给浏览器使用的本地聊天服务。 */
export function createWebServer(agent: Agent): Server {
  return createServer(async (request, response) => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;

    if (request.method === "GET" && pathname === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      createReadStream(new URL("../public/index.html", import.meta.url)).pipe(response);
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
function sendJson(response: import("node:http").ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

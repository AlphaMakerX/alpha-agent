import assert from "node:assert/strict";
import test from "node:test";
import type { AddressInfo } from "node:net";
import { Agent } from "../src/agent.js";
import { createWebServer } from "../src/web-server.js";

test("serves the chat page and keeps chat history through the Agent", async (context) => {
  const agent = new Agent({
    systemPrompt: "简洁回答",
    model: {
      async complete(messages) {
        return `回复：${messages.at(-1)?.content}`;
      },
    },
  });
  const server = createWebServer(agent, "test-password");
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const unauthenticatedPage = await fetch(baseUrl);
  assert.match(await unauthenticatedPage.text(), /访问密码/);

  const protectedHistory = await fetch(`${baseUrl}/api/history`);
  assert.equal(protectedHistory.status, 401);
  const protectedChat = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input: "你好" }),
  });
  assert.equal(protectedChat.status, 401);

  const wrongPassword = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "wrong" }),
  });
  assert.equal(wrongPassword.status, 401);

  const login = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "test-password" }),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie");
  assert.ok(cookie?.includes("HttpOnly"));
  assert.ok(cookie?.includes("SameSite=Strict"));
  const sessionCookie = cookie?.split(";", 1)[0];
  assert.ok(sessionCookie);

  const page = await fetch(baseUrl, { headers: { Cookie: sessionCookie } });
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Alpha Agent/);

  const chat = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: sessionCookie },
    body: JSON.stringify({ input: "你好" }),
  });
  assert.deepEqual(await chat.json(), { reply: "回复：你好" });

  const history = await fetch(`${baseUrl}/api/history`, {
    headers: { Cookie: sessionCookie },
  });
  assert.deepEqual(await history.json(), {
    messages: [
      { role: "user", content: "你好" },
      { role: "assistant", content: "回复：你好" },
    ],
  });

  const logout = await fetch(`${baseUrl}/api/logout`, {
    method: "POST",
    headers: { Cookie: sessionCookie },
  });
  assert.equal(logout.status, 200);
  const revokedHistory = await fetch(`${baseUrl}/api/history`, {
    headers: { Cookie: sessionCookie },
  });
  assert.equal(revokedHistory.status, 401);
});

test("rejects an empty message", async (context) => {
  const server = createWebServer(new Agent({
    model: { async complete() { return "不应被调用"; } },
  }), "test-password");
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const login = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "test-password" }),
  });
  const sessionCookie = login.headers.get("set-cookie")?.split(";", 1)[0];
  assert.ok(sessionCookie);

  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: sessionCookie },
    body: JSON.stringify({ input: "   " }),
  });

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "请输入消息内容。" });
});

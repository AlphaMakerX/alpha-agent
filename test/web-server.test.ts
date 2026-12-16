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
  const server = createWebServer(agent);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const page = await fetch(baseUrl);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Alpha Agent/);

  const chat = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input: "你好" }),
  });
  assert.deepEqual(await chat.json(), { reply: "回复：你好" });

  const history = await fetch(`${baseUrl}/api/history`);
  assert.deepEqual(await history.json(), {
    messages: [
      { role: "user", content: "你好" },
      { role: "assistant", content: "回复：你好" },
    ],
  });
});

test("rejects an empty message", async (context) => {
  const server = createWebServer(new Agent({
    model: { async complete() { return "不应被调用"; } },
  }));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address() as AddressInfo;
  const response = await fetch(`http://127.0.0.1:${address.port}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input: "   " }),
  });

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "请输入消息内容。" });
});

import assert from "node:assert/strict";
import test from "node:test";
import { Agent, type Message, type Model } from "../src/agent.js";

test("runs a turn and keeps conversation history", async () => {
  const calls: Message[][] = [];
  const model: Model = {
    async complete(messages) {
      calls.push([...messages]);
      return "你好";
    },
  };
  const agent = new Agent({ model, systemPrompt: "简洁回答" });

  assert.equal(await agent.run("你好"), "你好");
  assert.deepEqual(agent.history, [
    { role: "system", content: "简洁回答" },
    { role: "user", content: "你好" },
    { role: "assistant", content: "你好" },
  ]);
  assert.deepEqual(calls[0], agent.history.slice(0, 2));
});


test("does not add an incomplete turn when the model call fails", async () => {
  const agent = new Agent({
    model: {
      async complete() {
        throw new Error("model unavailable");
      },
    },
  });

  await assert.rejects(agent.run("你好"), /model unavailable/);
  assert.deepEqual(agent.history, []);
});

test("supports tool messages in an initial conversation", async () => {
  const calls: Message[][] = [];
  const agent = new Agent({
    model: {
      async complete(messages) {
        calls.push([...messages]);
        return "已完成";
      },
    },
    initialMessages: [
      { role: "tool", content: "天气工具返回晴天" },
    ],
  });

  await agent.run("今天适合出门吗？");
  assert.deepEqual(calls[0][0], { role: "tool", content: "天气工具返回晴天" });
});

test("clears conversation history while keeping the system message", async () => {
  const calls: Message[][] = [];
  const agent = new Agent({
    model: {
      async complete(messages) {
        calls.push([...messages]);
        return "回复";
      },
    },
    systemPrompt: "你是旅行助手",
  });

  await agent.run("帮我规划行程");
  agent.clearHistory();
  assert.deepEqual(agent.history, [{ role: "system", content: "你是旅行助手" }]);

  await agent.run("继续规划");
  assert.deepEqual(calls[1], [
    { role: "system", content: "你是旅行助手" },
    { role: "user", content: "继续规划" },
  ]);
});

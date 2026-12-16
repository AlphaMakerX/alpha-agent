import assert from "node:assert/strict";
import test from "node:test";
import type { StoredMessage } from "../src/database/schema.js";
import type { MessageStore } from "../src/repositories/message-repository.js";
import { ChatService } from "../src/services/chat-service.js";

class InMemoryMessageStore implements MessageStore {
  private rows: StoredMessage[] = [];

  async list(): Promise<StoredMessage[]> {
    return [...this.rows];
  }

  async createTurn(userMessage: string, assistantMessage: string): Promise<StoredMessage[]> {
    const createdAt = new Date();
    const turn = [
      { id: this.rows.length + 1, role: "user" as const, content: userMessage, createdAt },
      { id: this.rows.length + 2, role: "assistant" as const, content: assistantMessage, createdAt },
    ];
    this.rows.push(...turn);
    return turn;
  }

  async clear(): Promise<void> {
    this.rows = [];
  }
}

test("persists turns and passes previous conversation to the model", async () => {
  const store = new InMemoryMessageStore();
  const modelCalls: string[][] = [];
  const service = new ChatService(store, () => ({
    async complete(messages) {
      modelCalls.push(messages.map((message) => `${message.role}: ${message.content}`));
      return `已处理：${messages.at(-1)?.content}`;
    },
  }));

  assert.equal(await service.send("第一条"), "已处理：第一条");
  assert.equal(await service.send("继续"), "已处理：继续");
  assert.deepEqual(modelCalls[1], [
    "user: 第一条",
    "assistant: 已处理：第一条",
    "user: 继续",
  ]);
  assert.deepEqual(await service.getHistory(), [
    { role: "user", content: "第一条" },
    { role: "assistant", content: "已处理：第一条" },
    { role: "user", content: "继续" },
    { role: "assistant", content: "已处理：继续" },
  ]);
});

test("does not store the user message if model completion fails", async () => {
  const store = new InMemoryMessageStore();
  const service = new ChatService(store, () => ({
    async complete() {
      throw new Error("model unavailable");
    },
  }));

  await assert.rejects(service.send("失败的请求"), /model unavailable/);
  assert.deepEqual(await service.getHistory(), []);
});

test("clears the stored conversation", async () => {
  const store = new InMemoryMessageStore();
  const service = new ChatService(store, () => ({
    async complete() {
      return "回复";
    },
  }));

  await service.send("你好");
  await service.clearHistory();
  assert.deepEqual(await service.getHistory(), []);
});

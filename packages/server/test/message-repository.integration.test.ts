import assert from "node:assert/strict";
import test from "node:test";
import { database } from "../src/database/client.js";
import { MessageRepository } from "../src/repositories/message-repository.js";
import { ChatService } from "../src/services/chat-service.js";

test("persists chat turns in PostgreSQL", { skip: !process.env.DATABASE_URL }, async (context) => {
  const repository = new MessageRepository();
  const service = new ChatService(repository, () => ({
    async complete(messages) {
      return `integration reply: ${messages.at(-1)?.content}`;
    },
  }));
  context.after(() => database.close());
  await repository.clear();

  assert.equal(await service.send("integration user"), "integration reply: integration user");
  const history = await service.getHistory();
  assert.deepEqual(history, [
    { role: "user", content: "integration user" },
    { role: "assistant", content: "integration reply: integration user" },
  ]);

  await repository.clear();
  assert.deepEqual(await repository.list(), []);
});

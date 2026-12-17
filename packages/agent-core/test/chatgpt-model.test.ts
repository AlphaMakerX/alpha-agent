import assert from "node:assert/strict";
import test from "node:test";
import { ChatGPTModel } from "../src/models/chatgpt-model.js";

test("calls the Chat Completions API and returns its text reply", async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl = "";
  let requestInit: RequestInit | undefined;

  globalThis.fetch = async (input, init) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: "你好" } }],
        usage: { prompt_tokens: 3, completion_tokens: 5, total_tokens: 8 },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const model = new ChatGPTModel({
      apiKey: "test-key",
      baseUrl: "https://api.example.com/v1/",
      model: "test-model",
    });
    const messages = [{ role: "user" as const, content: "你好" }];

    assert.equal(await model.complete(messages), "你好");
    assert.deepEqual(await model.completeWithUsage(messages), {
      text: "你好",
      usage: { promptTokens: 3, completionTokens: 5, totalTokens: 8 },
    });
    assert.equal(requestUrl, "https://api.example.com/v1/chat/completions");
    assert.equal(requestInit?.method, "POST");
    assert.equal(
      new Headers(requestInit?.headers).get("authorization"),
      "Bearer test-key",
    );
    assert.deepEqual(JSON.parse(String(requestInit?.body)), {
      model: "test-model",
      messages,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("throws when required configuration is missing", () => {
  assert.throws(
    () => new ChatGPTModel({
      apiKey: "test-key",
      baseUrl: "https://api.example.com/v1",
      model: "",
    }),
    /LLM_API_KEY、LLM_BASE_URL 和 LLM_MODEL_ID/,
  );
});

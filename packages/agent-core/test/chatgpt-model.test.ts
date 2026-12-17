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

test("reads text and usage from an SSE stream", async () => {
  const originalFetch = globalThis.fetch;
  let requestBody = "";
  globalThis.fetch = async (_input, init) => {
    requestBody = String(init?.body);
    const body = [
      'data: {"choices":[{"delta":{"content":"你好"}}]}',
      'data: {"choices":[{"delta":{"content":"，世界"}}]}',
      'data: {"choices":[],"usage":{"prompt_tokens":4,"completion_tokens":6,"total_tokens":10}}',
      "data: [DONE]",
      "",
    ].join("\n");
    return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } });
  };

  try {
    const model = new ChatGPTModel({
      apiKey: "test-key",
      baseUrl: "https://api.example.com/v1",
      model: "test-model",
    });
    const chunks: string[] = [];
    let usage;
    for await (const chunk of model.stream([{ role: "user", content: "你好" }])) {
      chunks.push(chunk.text);
      usage = chunk.usage ?? usage;
    }

    assert.deepEqual(chunks, ["你好", "，世界", ""]);
    assert.deepEqual(usage, { promptTokens: 4, completionTokens: 6, totalTokens: 10 });
    assert.deepEqual(JSON.parse(requestBody), {
      model: "test-model",
      messages: [{ role: "user", content: "你好" }],
      stream: true,
      stream_options: { include_usage: true },
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

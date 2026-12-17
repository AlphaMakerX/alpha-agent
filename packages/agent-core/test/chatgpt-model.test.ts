import assert from "node:assert/strict";
import test from "node:test";
import { ChatGPTModel } from "../src/models/chatgpt-model.js";
import type { ToolChoice } from "../src/index.js";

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

test("sends tool definitions and parses a tool call response", async () => {
  const originalFetch = globalThis.fetch;
  let requestBody = "";
  globalThis.fetch = async (_input, init) => {
    requestBody = String(init?.body);
    return new Response(JSON.stringify({
      choices: [{
        message: {
          content: null,
          tool_calls: [{
            id: "call_1",
            type: "function",
            function: { name: "search_attractions", arguments: '{"city":"杭州"}' },
          }],
        },
      }],
      usage: { prompt_tokens: 10, completion_tokens: 4, total_tokens: 14 },
    }), { status: 200 });
  };

  try {
    const model = new ChatGPTModel({
      apiKey: "test-key",
      baseUrl: "https://api.example.com/v1",
      model: "test-model",
    });
    const tools = [{
      type: "function" as const,
      function: {
        name: "search_attractions",
        description: "按城市查询景点",
        parameters: {
          type: "object" as const,
          properties: { city: { type: "string" } },
          required: ["city"],
          additionalProperties: false,
        },
      },
    }];
    const result = await model.completeWithTools([
      { role: "user", content: "杭州有哪些景点？" },
    ], tools);
    assert.deepEqual(result, {
      text: "",
      toolCalls: [{ id: "call_1", name: "search_attractions", arguments: '{"city":"杭州"}' }],
      usage: { promptTokens: 10, completionTokens: 4, totalTokens: 14 },
    });
    assert.deepEqual(JSON.parse(requestBody), {
      model: "test-model",
      messages: [{ role: "user", content: "杭州有哪些景点？" }],
      tools,
      tool_choice: "auto",
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("serializes assistant tool calls and tool results in follow-up requests", async () => {
  const originalFetch = globalThis.fetch;
  let requestBody = "";
  globalThis.fetch = async (_input, init) => {
    requestBody = String(init?.body);
    return new Response(JSON.stringify({ choices: [{ message: { content: "推荐西湖。" } }] }), { status: 200 });
  };

  try {
    const model = new ChatGPTModel({
      apiKey: "test-key",
      baseUrl: "https://api.example.com/v1",
      model: "test-model",
    });
    await model.completeWithTools([
      { role: "user", content: "查杭州景点" },
      {
        role: "assistant",
        content: null,
        toolCalls: [{ id: "call_1", name: "search_attractions", arguments: '{"city":"杭州"}' }],
      },
      { role: "tool", toolCallId: "call_1", content: '{"city":"杭州","attractions":[]}' },
    ], []);
    assert.deepEqual(JSON.parse(requestBody).messages, [
      { role: "user", content: "查杭州景点" },
      {
        role: "assistant",
        content: null,
        tool_calls: [{
          id: "call_1",
          type: "function",
          function: { name: "search_attractions", arguments: '{"city":"杭州"}' },
        }],
      },
      { role: "tool", tool_call_id: "call_1", content: '{"city":"杭州","attractions":[]}' },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects malformed tool call responses", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { content: null, tool_calls: [{ id: 1, type: "function" }] } }],
  }), { status: 200 });
  try {
    const model = new ChatGPTModel({ apiKey: "k", baseUrl: "https://example.com", model: "m" });
    await assert.rejects(model.completeWithTools([], []), /模型响应格式无效/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("parses tool calls when the provider omits the assistant content field", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{
      message: {
        tool_calls: [{
          id: "call_2",
          type: "function",
          function: { name: "search_attractions", arguments: '{"city":"成都"}' },
        }],
      },
    }],
  }), { status: 200 });
  try {
    const model = new ChatGPTModel({ apiKey: "k", baseUrl: "https://example.com", model: "m" });
    assert.deepEqual(await model.completeWithTools([], []), {
      text: "",
      toolCalls: [{ id: "call_2", name: "search_attractions", arguments: '{"city":"成都"}' }],
      usage: undefined,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("sends automatic, required, disabled, and forced tool choices", async () => {
  const originalFetch = globalThis.fetch;
  const bodies: unknown[] = [];
  globalThis.fetch = async (_input, init) => {
    bodies.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({ choices: [{ message: { content: "回答" } }] }), { status: 200 });
  };
  try {
    const model = new ChatGPTModel({ apiKey: "k", baseUrl: "https://example.com", model: "m" });
    const choices: ToolChoice[] = [
      "auto",
      "required",
      "none",
      { type: "function", function: { name: "search_attractions" } },
    ];
    for (const toolChoice of choices) await model.completeWithTools([], [], toolChoice);
    assert.deepEqual(bodies.map((body) => (body as { tool_choice: unknown }).tool_choice), choices);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects empty responses without text or tool calls", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: {} }],
  }), { status: 200 });
  try {
    const model = new ChatGPTModel({ apiKey: "k", baseUrl: "https://example.com", model: "m" });
    await assert.rejects(model.completeWithTools([], []), /模型响应格式无效/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

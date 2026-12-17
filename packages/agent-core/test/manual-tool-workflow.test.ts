import assert from "node:assert/strict";
import test from "node:test";
import {
  runManualToolWorkflow,
  searchAttractionsTool,
  type Model,
  type ToolAwareMessage,
  type ToolDefinition,
} from "../src/index.js";

const request = { id: "call_1", name: "search_attractions", arguments: '{"city":"杭州"}' };
const result = JSON.stringify({
  city: "杭州",
  attractions: [
    { name: "西湖", description: "湖景游览、散步和骑行", category: "自然风光" },
    { name: "灵隐寺", description: "参观古刹和飞来峰石刻", category: "历史文化" },
    { name: "中国茶叶博物馆", description: "了解中国茶文化与制茶历史", category: "文化体验" },
  ],
});

test("模型发起景点查询，程序执行后将工具结果回传模型", async () => {
  const calls: { messages: readonly ToolAwareMessage[]; tools: readonly ToolDefinition[] }[] = [];
  const model: Model = {
    async complete() { return ""; },
    async completeWithTools(messages, tools) {
      calls.push({ messages, tools });
      return calls.length === 1
        ? { text: "", toolCalls: [request] }
        : { text: "杭州可以去西湖、灵隐寺和中国茶叶博物馆。" };
    },
  };

  const workflow = await runManualToolWorkflow(model, "我喜欢茶文化，杭州有哪些景点？", searchAttractionsTool);
  assert.deepEqual(workflow, {
    request: { text: "", toolCalls: [request] },
    toolResults: [{ role: "tool", toolCallId: "call_1", content: result }],
    final: { text: "杭州可以去西湖、灵隐寺和中国茶叶博物馆。" },
  });
  assert.equal(calls[0].messages.length, 1);
  assert.deepEqual(calls[0].messages[0], { role: "user", content: "我喜欢茶文化，杭州有哪些景点？" });
  assert.equal(calls[0].tools[0].function.name, "search_attractions");
  assert.deepEqual(calls[1].messages.slice(1), [
    { role: "assistant", content: null, toolCalls: [request] },
    { role: "tool", toolCallId: "call_1", content: result },
  ]);
});

test("模型未提出工具请求时不执行工具也不进行第二次调用", async () => {
  let calls = 0;
  const model = {
    async complete() { return ""; },
    async completeWithTools() {
      calls++;
      return { text: "杭州有西湖。" };
    },
  };
  const result = await runManualToolWorkflow(model, "介绍杭州", searchAttractionsTool);
  assert.deepEqual(result, { request: { text: "杭州有西湖。" }, toolResults: [] });
  assert.equal(calls, 1);
});

test("工具参数在执行前校验，失败时不回传结果", async () => {
  const model: Model = {
    async complete() { return ""; },
    async completeWithTools() {
      return { text: "", toolCalls: [{ ...request, arguments: '{"city":"  "}' }] };
    },
  };
  await assert.rejects(
    runManualToolWorkflow(model, "查景点", searchAttractionsTool),
    /参数校验失败/,
  );
});

test("未知工具请求被拒绝，缺少工具调用能力时抛错", async () => {
  const unknown: Model = {
    async complete() { return ""; },
    async completeWithTools() {
      return { text: "", toolCalls: [{ ...request, name: "unknown" }] };
    },
  };
  await assert.rejects(runManualToolWorkflow(unknown, "查景点", searchAttractionsTool), /未找到工具/);

  await assert.rejects(
    runManualToolWorkflow({ async complete() { return ""; } }, "查景点", searchAttractionsTool),
    /不支持工具调用/,
  );
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateAttractionDistanceTool,
  runToolWorkflow,
  searchAttractionsTool,
  type Model,
  type ToolAwareMessage,
  type ToolChoice,
  type ToolDefinition,
} from "../src/index.js";

test("模型连续调用景点查询和距离工具，并关联每个调用 ID", async () => {
  const calls: { messages: readonly ToolAwareMessage[]; choice: ToolChoice | undefined }[] = [];
  const model: Model = {
    async complete() { return ""; },
    async completeWithTools(messages, tools, choice) {
      calls.push({ messages: structuredClone(messages), choice });
      assert.deepEqual(tools.map((tool) => tool.function.name), [
        "search_attractions",
        "calculate_attraction_distance",
      ]);
      if (calls.length === 1) {
        return { text: "", toolCalls: [{
          id: "call_attractions",
          name: "search_attractions",
          arguments: '{"city":"杭州"}',
        }] };
      }
      if (calls.length === 2) {
        const previous = messages.at(-1);
        assert.equal(previous?.role, "tool");
        if (previous?.role !== "tool" || !("toolCallId" in previous)) throw new Error("缺少工具结果消息");
        assert.equal(previous.toolCallId, "call_attractions");
        return { text: "", toolCalls: [{
          id: "call_distance",
          name: "calculate_attraction_distance",
          arguments: '{"from":"中国茶叶博物馆","to":"西湖"}',
        }] };
      }
      const previous = messages.at(-1);
      assert.equal(previous?.role, "tool");
      if (previous?.role !== "tool" || !("toolCallId" in previous)) throw new Error("缺少工具结果消息");
      assert.equal(previous.toolCallId, "call_distance");
      return { text: "中国茶叶博物馆到西湖约 3.7 公里。" };
    },
  };

  const result = await runToolWorkflow(model, "查杭州茶文化景点及到西湖的距离", [
    searchAttractionsTool,
    calculateAttractionDistanceTool,
  ]);
  assert.equal(result.rounds, 2);
  assert.deepEqual(result.toolResults.map((item) => item.toolCallId), [
    "call_attractions",
    "call_distance",
  ]);
  assert.equal(JSON.parse(result.toolResults[1].content).distanceKm, 3.1);
  assert.equal(result.final.text, "中国茶叶博物馆到西湖约 3.7 公里。");
  assert.deepEqual(calls.map((call) => call.choice), ["auto", "auto", "auto"]);
});

test("支持自动、强制和禁止工具选择模式", async () => {
  const choices: ToolChoice[] = [
    "auto",
    "required",
    "none",
    { type: "function", function: { name: "search_attractions" } },
  ];
  for (const choice of choices) {
    let firstChoice: ToolChoice | undefined;
    let calls = 0;
    const model: Model = {
      async complete() { return ""; },
      async completeWithTools(_messages, _tools, receivedChoice) {
        calls++;
        if (calls === 1) {
          firstChoice = receivedChoice;
          if (choice === "required" || typeof choice === "object") {
            return { text: "", toolCalls: [{
              id: "call_required",
              name: "search_attractions",
              arguments: '{"city":"杭州"}',
            }] };
          }
          return { text: "没有调用工具" };
        }
        return { text: "工具调用完成" };
      },
    };
    await runToolWorkflow(model, "你好", [searchAttractionsTool], { toolChoice: choice });
    assert.deepEqual(firstChoice, choice);
    assert.equal(calls, choice === "required" || typeof choice === "object" ? 2 : 1);
  }
});

test("向模型返回参数错误供其修正，结果保留原调用 ID", async () => {
  let calls = 0;
  const messages: (readonly ToolAwareMessage[])[] = [];
  const model: Model = {
    async complete() { return ""; },
    async completeWithTools(history) {
      messages.push(structuredClone(history));
      calls++;
      if (calls === 1) {
        return { text: "", toolCalls: [{
          id: "retry_call",
          name: "search_attractions",
          arguments: '{"city":"  "}',
        }] };
      }
      if (calls === 2) {
        const previous = history.at(-1);
        assert.equal(previous?.role, "tool");
        if (previous?.role !== "tool" || !("toolCallId" in previous)) throw new Error("缺少工具结果消息");
        assert.equal(previous.toolCallId, "retry_call");
        assert.equal(JSON.parse(previous.content).retryable, true);
        return { text: "", toolCalls: [{
          id: "retry_call_2",
          name: "search_attractions",
          arguments: '{"city":"杭州"}',
        }] };
      }
      return { text: "找到杭州景点。" };
    },
  };
  const result = await runToolWorkflow(model, "查杭州景点", [searchAttractionsTool]);
  assert.equal(result.rounds, 2);
  assert.equal(result.toolResults[0].toolCallId, "retry_call");
  assert.equal(JSON.parse(result.toolResults[0].content).retryable, true);
  assert.equal(result.toolResults[1].toolCallId, "retry_call_2");
  assert.equal(JSON.parse(result.toolResults[1].content).attractions.length, 3);
});

test("严格限制最大工具轮数", async () => {
  let calls = 0;
  const model: Model = {
    async complete() { return ""; },
    async completeWithTools() {
      calls++;
      return { text: "", toolCalls: [{
        id: `call_${calls}`,
        name: "search_attractions",
        arguments: '{"city":"杭州"}',
      }] };
    },
  };
  await assert.rejects(
    runToolWorkflow(model, "查杭州景点", [searchAttractionsTool], { maxToolRounds: 2 }),
    /达到最大轮数/,
  );
  assert.equal(calls, 3);
});

test("拒绝无效配置；未知工具作为错误结果交回模型", async () => {
  let calls = 0;
  const model: Model = {
    async complete() { return ""; },
    async completeWithTools(_messages) {
      if (calls++ === 0) return { text: "", toolCalls: [{
        id: "call_unknown",
        name: "unknown",
        arguments: "{}",
      }] };
      assert.equal(JSON.parse((_messages as readonly ToolAwareMessage[]).at(-1)?.role === "tool"
        ? (_messages as readonly ToolAwareMessage[]).at(-1)?.content ?? "{}" : "{}").retryable, true);
      return { text: "无法调用未知工具。" };
    },
  };
  await assert.rejects(runToolWorkflow(model, "问题", [searchAttractionsTool], { maxToolRounds: 0 }), /正整数/);
  await assert.rejects(runToolWorkflow(model, "问题", [searchAttractionsTool, searchAttractionsTool]), /不能重复/);
  const unknownResult = await runToolWorkflow(model, "问题", [searchAttractionsTool]);
  assert.equal(unknownResult.toolResults[0].toolCallId, "call_unknown");
  assert.equal(JSON.parse(unknownResult.toolResults[0].content).retryable, true);
});

test("本地距离工具返回直线距离且不会冒充道路距离", async () => {
  const result = JSON.parse(await calculateAttractionDistanceTool.execute({
    from: "中国茶叶博物馆",
    to: "西湖",
  }));
  assert.equal(result.distanceKm, 3.1);
  assert.match(result.method, /不代表道路距离/);
  const unknown = JSON.parse(await calculateAttractionDistanceTool.execute({ from: "未知景点", to: "西湖" }));
  assert.equal(unknown.distanceKm, null);
});

test("required 或强制工具选择未被模型遵守时失败", async () => {
  const noCall: Model = {
    async complete() { return ""; },
    async completeWithTools() { return { text: "普通回答" }; },
  };
  await assert.rejects(
    runToolWorkflow(noCall, "查景点", [searchAttractionsTool], { toolChoice: "required" }),
    /未按 required 模式/,
  );
  await assert.rejects(
    runToolWorkflow(noCall, "查景点", [searchAttractionsTool], {
      toolChoice: { type: "function", function: { name: "search_attractions" } },
    }),
    /未调用被强制选择的工具/,
  );
});

test("none 模式下拒绝并且不执行意外返回的工具请求", async () => {
  let executed = false;
  const tool = { ...searchAttractionsTool, execute: () => { executed = true; return "结果"; } };
  const model: Model = {
    async complete() { return ""; },
    async completeWithTools() {
      return { text: "", toolCalls: [{
        id: "call_1",
        name: "search_attractions",
        arguments: '{"city":"杭州"}',
      }] };
    },
  };
  await assert.rejects(runToolWorkflow(model, "查杭州", [tool], { toolChoice: "none" }), /none 模式/);
  assert.equal(executed, false);
});

test("参数修正机会耗尽后停止并保留最后一次错误", async () => {
  let calls = 0;
  const model: Model = {
    async complete() { return ""; },
    async completeWithTools() {
      calls++;
      return { text: "", toolCalls: [{
        id: `bad_${calls}`,
        name: "search_attractions",
        arguments: '{"city":"  "}',
      }] };
    },
  };
  await assert.rejects(
    runToolWorkflow(model, "查杭州", [searchAttractionsTool], { maxArgumentRetries: 2 }),
    /达到最大修正次数/,
  );
  assert.equal(calls, 3);
});

test("参数修正上限在成功工具调用后不重置", async () => {
  const requests = [
    { id: "ok_1", name: "search_attractions", arguments: '{"city":"杭州"}' },
    { id: "bad_1", name: "search_attractions", arguments: '{"city":"  "}' },
    { id: "bad_2", name: "search_attractions", arguments: '{"city":"  "}' },
    { id: "ok_2", name: "search_attractions", arguments: '{"city":"成都"}' },
    { id: "bad_3", name: "search_attractions", arguments: '{"city":"  "}' },
  ];
  let calls = 0;
  const model: Model = {
    async complete() { return ""; },
    async completeWithTools() {
      if (calls === requests.length) return { text: "完成" };
      return { text: "", toolCalls: [requests[calls++]] };
    },
  };
  await assert.rejects(
    runToolWorkflow(model, "查询多个城市", [searchAttractionsTool], { maxArgumentRetries: 2 }),
    /达到最大修正次数/,
  );
  assert.equal(calls, 5);
});

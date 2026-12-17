import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateAttractionDistanceTool,
  reactTravelAssistantPrompt,
  runReActLoop,
  searchAttractionsTool,
  type Model,
  type ReActTraceEvent,
  type ToolAwareMessage,
} from "../src/index.js";

const tools = [searchAttractionsTool, calculateAttractionDistanceTool];

test("手写循环连续调用工具，记录消息历史和每一步运行轨迹", async () => {
  const calls: (readonly ToolAwareMessage[])[] = [];
  const trace: ReActTraceEvent[] = [];
  const model: Model = {
    async complete() { return ""; },
    async completeWithTools(messages) {
      calls.push(structuredClone(messages));
      if (calls.length === 1) return { text: "", toolCalls: [{
        id: "attractions_1",
        name: "search_attractions",
        arguments: '{"city":"杭州"}',
      }] };
      if (calls.length === 2) {
        assert.equal(messages.at(-1)?.role, "tool");
        return { text: "", toolCalls: [{
          id: "distance_1",
          name: "calculate_attraction_distance",
          arguments: '{"from":"中国茶叶博物馆","to":"西湖"}',
        }] };
      }
      assert.equal(messages.at(-1)?.role, "tool");
      return { text: "博物馆到西湖直线距离约3.1公里。" };
    },
  };

  const result = await runReActLoop(model, "查杭州茶文化景点和距离", tools, {
    onTrace: (event) => trace.push(event),
  });
  assert.equal(calls[0][0].role, "system");
  assert.equal(calls[0][0].role === "system" && calls[0][0].content, reactTravelAssistantPrompt);
  assert.deepEqual(result, {
    steps: 3,
    stopReason: "final_answer",
    final: { text: "博物馆到西湖直线距离约3.1公里。" },
    pendingToolCalls: [],
    trace,
  });
  assert.deepEqual(trace.map((event) => event.type), [
    "model_call", "tool_requests", "tool_result",
    "model_call", "tool_requests", "tool_result",
    "model_call", "final_answer",
  ]);
  const results = trace.filter((event) => event.type === "tool_result");
  assert.deepEqual(results.map((event) => event.type === "tool_result" && event.toolCallId), [
    "attractions_1", "distance_1",
  ]);
});

test("达到最大步数后不执行最后一步的工具请求", async () => {
  let executed = false;
  const tool = { ...searchAttractionsTool, execute: () => { executed = true; return "结果"; } };
  const model: Model = {
    async complete() { return ""; },
    async completeWithTools() {
      return { text: "", toolCalls: [{
        id: "pending_1",
        name: "search_attractions",
        arguments: '{"city":"杭州"}',
      }] };
    },
  };
  const result = await runReActLoop(model, "查杭州景点", [tool], { maxSteps: 1 });
  assert.equal(result.steps, 1);
  assert.equal(result.stopReason, "max_steps");
  assert.equal(result.final, null);
  assert.equal(result.pendingToolCalls[0].id, "pending_1");
  assert.equal(executed, false);
});

test("参数错误会作为 observation 回到模型，模型修正后完成", async () => {
  let calls = 0;
  let errorObserved = false;
  const model: Model = {
    async complete() { return ""; },
    async completeWithTools(messages) {
      calls++;
      if (calls === 1) return { text: "", toolCalls: [{
        id: "bad_1", name: "search_attractions", arguments: '{"city":" "}',
      }] };
      const observation = messages.find((message) =>
        message.role === "tool" &&
        "toolCallId" in message &&
        message.toolCallId === "bad_1",
      );
      assert.ok(observation && observation.role === "tool" && "toolCallId" in observation);
      assert.equal(observation.toolCallId, "bad_1");
      errorObserved = JSON.parse(observation.content).retryable;
      if (calls === 2) return { text: "", toolCalls: [{
        id: "good_1", name: "search_attractions", arguments: '{"city":"杭州"}',
      }] };
      return { text: "已查询杭州景点。" };
    },
  };
  const result = await runReActLoop(model, "查杭州景点", [searchAttractionsTool]);
  assert.equal(result.steps, 3);
  assert.equal(result.final?.text, "已查询杭州景点。");
  assert.equal(errorObserved, true);
});

test("普通回答没有工具请求时立即结束循环", async () => {
  let calls = 0;
  const model = {
    async complete() { return ""; },
    async completeWithTools() { calls++; return { text: "你好。" }; },
  };
  const result = await runReActLoop(model, "你好", []);
  assert.equal(result.steps, 1);
  assert.equal(result.stopReason, "final_answer");
  assert.equal(result.final?.text, "你好。");
  assert.equal(calls, 1);
});

test("模型读取第一份 observation 后再决定调用第二个工具", async () => {
  let calls = 0;
  const model: Model = {
    async complete() { return ""; },
    async completeWithTools(messages) {
      calls++;
      if (calls === 1) return { text: "", toolCalls: [{
        id: "attraction",
        name: "search_attractions",
        arguments: '{"city":"杭州"}',
      }] };
      if (calls === 2) {
        const observation = messages.find((message) =>
          message.role === "tool" && "toolCallId" in message && message.toolCallId === "attraction",
        );
        assert.ok(observation?.role === "tool" && observation.content.includes("中国茶叶博物馆"));
        return { text: "", toolCalls: [{
          id: "distance",
          name: "calculate_attraction_distance",
          arguments: '{"from":"中国茶叶博物馆","to":"西湖"}',
        }] };
      }
      return { text: "两地直线距离约3.1公里。" };
    },
  };
  const result = await runReActLoop(model, "查杭州茶馆景点并估算到西湖距离", tools, { maxSteps: 4 });
  assert.equal(result.steps, 3);
  assert.equal(result.final?.text, "两地直线距离约3.1公里。");
});

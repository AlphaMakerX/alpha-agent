import assert from "node:assert/strict";
import test from "node:test";
import { MockLanguageModelV4 } from "ai/test";
import {
  createVercelTravelAgent,
  runVercelTravelToolLoop,
  type VercelToolLoopTraceEvent,
} from "../src/vercel-ai/index.js";

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 8, text: 8, reasoning: undefined },
};

function toolCall(toolName: string, input: Record<string, string>) {
  return {
    content: [{
      type: "tool-call" as const,
      toolCallId: `${toolName}-call`,
      toolName,
      input: JSON.stringify(input),
    }],
    finishReason: { unified: "tool-calls" as const, raw: undefined },
    usage,
    warnings: [],
  };
}

function textAnswer(text: string) {
  return {
    content: [{ type: "text" as const, text }],
    finishReason: { unified: "stop" as const, raw: undefined },
    usage,
    warnings: [],
  };
}

test("ToolLoopAgent 连续调用景点和距离工具，再生成最终回答", async () => {
  const model = new MockLanguageModelV4({
    doGenerate: [
      toolCall("search_attractions", { city: "杭州" }),
      toolCall("calculate_attraction_distance", { from: "中国茶叶博物馆", to: "西湖" }),
      textAnswer("中国茶叶博物馆适合了解茶文化，到西湖约3.1公里直线距离。"),
    ],
  });
  const result = await runVercelTravelToolLoop(model, "推荐杭州茶文化景点并估算到西湖距离");

  assert.equal(result.text, "中国茶叶博物馆适合了解茶文化，到西湖约3.1公里直线距离。");
  assert.equal(result.steps, 3);
  assert.equal(result.stoppedBy, "model");
  assert.equal(result.stopReason, "model");
  assert.deepEqual(result.result.steps.map((step) => step.stepNumber), [0, 1, 2]);
  assert.deepEqual(result.result.toolResults.map((toolResult) => toolResult.toolName), [
    "search_attractions",
    "calculate_attraction_distance",
  ]);
  assert.deepEqual(result.trace.map((event) => event.type), [
    "prepare_step", "step_end",
    "prepare_step", "step_end",
    "prepare_step", "step_end",
    "finished",
  ]);
});

test("prepareStep 可逐步调整工具与模型，并记录实际设置", async () => {
  const firstModel = new MockLanguageModelV4({
    doGenerate: [
      toolCall("search_attractions", { city: "杭州" }),
      textAnswer("已完成杭州景点与距离查询。"),
    ],
  });
  const secondModel = new MockLanguageModelV4({
    provider: "distance-provider",
    modelId: "distance-model",
    doGenerate: toolCall("calculate_attraction_distance", {
      from: "中国茶叶博物馆",
      to: "西湖",
    }),
  });
  const events: VercelToolLoopTraceEvent[] = [];
  const result = await runVercelTravelToolLoop(firstModel, "查杭州景点和距离", {
    onTrace: (event) => events.push(event),
    prepareStep({ stepNumber }) {
      if (stepNumber === 0) return { activeTools: ["search_attractions"] };
      if (stepNumber === 1) {
        return {
          model: secondModel,
          activeTools: ["calculate_attraction_distance"],
          toolChoice: { type: "tool", toolName: "calculate_attraction_distance" },
        };
      }
      return { activeTools: [] };
    },
  });

  assert.equal(result.text, "已完成杭州景点与距离查询。");
  assert.equal(firstModel.doGenerateCalls.length, 2);
  assert.equal(secondModel.doGenerateCalls.length, 1);
  assert.deepEqual(firstModel.doGenerateCalls[0].tools?.map((tool) => tool.name), ["search_attractions"]);
  assert.deepEqual(secondModel.doGenerateCalls[0].tools?.map((tool) => tool.name), ["calculate_attraction_distance"]);
  assert.equal(secondModel.doGenerateCalls[0].toolChoice?.type, "tool");
  assert.deepEqual(
    events.filter((event) => event.type === "prepare_step").map((event) =>
      event.type === "prepare_step" ? [event.stepNumber, event.activeTools, event.model, event.toolChoice] : [],
    ),
    [
      [0, ["search_attractions"], "mock-provider/mock-model-id", "auto"],
      [1, ["calculate_attraction_distance"], "distance-provider/distance-model", "tool:calculate_attraction_distance"],
      [2, [], "mock-provider/mock-model-id", "auto"],
    ],
  );
});

test("达到最大步数后记录 stop-condition 与 max_steps", async () => {
  const model = new MockLanguageModelV4({
    doGenerate: toolCall("search_attractions", { city: "杭州" }),
  });
  const result = await runVercelTravelToolLoop(model, "查询杭州景点", { maxSteps: 1 });

  assert.equal(result.steps, 1);
  assert.equal(result.stoppedBy, "stop-condition");
  assert.equal(result.stopReason, "max_steps");
  assert.equal(result.result.toolResults.length, 1);
  assert.equal(result.trace.at(-1)?.type, "finished");
});

test("hasToolCall 命中时停止，并记录 tool_call 原因", async () => {
  const model = new MockLanguageModelV4({
    doGenerate: [
      toolCall("search_attractions", { city: "杭州" }),
      textAnswer("多余步骤不应发生。"),
    ],
  });
  const result = await runVercelTravelToolLoop(model, "查询杭州景点", {
    stopAfterTool: "search_attractions",
  });

  assert.equal(result.steps, 1);
  assert.equal(result.stoppedBy, "stop-condition");
  assert.equal(result.stopReason, "tool_call");
  assert.equal(model.doGenerateCalls.length, 1);
  assert.equal(result.result.toolResults[0].toolName, "search_attractions");
});

test("ToolLoopAgent 显式设置默认安全步数且拒绝无效步数", () => {
  const model = new MockLanguageModelV4();
  const agent = createVercelTravelAgent(model);
  assert.ok(agent.settings.stopWhen);
  assert.throws(() => createVercelTravelAgent(model, { maxSteps: 0 }), /maxSteps 必须是正整数/);
});

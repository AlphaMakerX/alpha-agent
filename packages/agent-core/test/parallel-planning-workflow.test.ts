import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import {
  itinerarySummaryPrompt,
  runParallelPlanningWorkflow,
  travelRequirementsPrompt,
  type Model,
} from "../src/index.js";

const input = "安排杭州两日游";
const requirements = { destination: "杭州", days: 2, budget: null, preferences: null };

test("三份草稿并行生成，全部完成后按原顺序汇总", async () => {
  const candidates = ["经济型", "舒适型", "深度体验型"].map((style) => ({
    style,
    draft: `${style}草稿`,
  }));
  const pending: ((draft: string) => void)[] = [];
  let calls = 0;
  const model: Model = {
    async complete([system, user]) {
      calls++;
      if (system.content === travelRequirementsPrompt) return JSON.stringify(requirements);
      if (system.content === itinerarySummaryPrompt) {
        assert.deepEqual(JSON.parse(user.content), { requirements, candidates });
        return "比较结果";
      }
      assert.deepEqual(JSON.parse(user.content), requirements);
      assert.ok(system.content.includes(candidates[pending.length].style));
      return new Promise<string>((resolve) => pending.push(resolve));
    },
  };

  const result = runParallelPlanningWorkflow(model, input);
  // 让三个请求都保持未完成，验证没有串行等待第一份草稿。
  await setImmediate();
  assert.equal(pending.length, 3);
  pending[2](candidates[2].draft);
  pending[1](candidates[1].draft);
  await setImmediate();
  assert.equal(calls, 4);
  pending[0](candidates[0].draft);
  assert.deepEqual(await result, { requirements, candidates, summary: "比较结果" });
  assert.equal(calls, 5);
});

test("任一草稿生成失败时保留原始错误，跳过汇总", async () => {
  const error = new Error("生成失败");
  let summarized = false;
  const model: Model = {
    async complete([system]) {
      if (system.content === travelRequirementsPrompt) return JSON.stringify(requirements);
      if (system.content === itinerarySummaryPrompt) summarized = true;
      if (system.content.includes("舒适型")) throw error;
      return "草稿";
    },
  };
  await assert.rejects(runParallelPlanningWorkflow(model, input), (cause) => cause === error);
  assert.equal(summarized, false);
});

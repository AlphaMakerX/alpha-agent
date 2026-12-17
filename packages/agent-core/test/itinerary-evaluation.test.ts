import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateItinerary,
  itineraryEvaluationPrompt,
  itineraryEvaluationSchema,
  itineraryRewritePrompt,
  rewriteItinerary,
  type Model,
} from "../src/index.js";

const requirements = { destination: "杭州", days: 2, budget: 1500, preferences: ["品茶"] };
const draft = "第一天游西湖，第二天去龙井村品茶，预计花费1800元。";

test("评分和重写分别使用原始需求、草稿和对应的反馈", async () => {
  const issues = ["预计超支300元，调整住宿费用。"];
  const revised = "第一天游西湖，住经济型酒店，第二天去龙井村品茶，预计花费1400元。";
  const evaluator: Model = {
    async complete([system, user]) {
      assert.equal(system.content, itineraryEvaluationPrompt);
      assert.deepEqual(JSON.parse(user.content), { requirements, draft });
      return JSON.stringify({ score: 80, issues });
    },
  };
  const writer: Model = {
    async complete([system, user]) {
      assert.equal(system.content, itineraryRewritePrompt);
      assert.deepEqual(JSON.parse(user.content), { requirements, draft, issues });
      return revised;
    },
  };

  const result = await evaluateItinerary(evaluator, requirements, draft);
  assert.deepEqual(result, { score: 80, issues });
  assert.equal(await rewriteItinerary(writer, requirements, draft, result.issues), revised);
});

test("分数必须为 0 到 100 的整数", () => {
  for (const score of [0, 100]) {
    const issues = score === 0 ? ["重新规划"] : [];
    assert.ok(itineraryEvaluationSchema.safeParse({ score, issues }).success);
  }
  for (const score of [-1, 101, 80.5, "80"]) {
    assert.equal(itineraryEvaluationSchema.safeParse({ score, issues: ["超支"] }).success, false);
  }
});

test("85 分可以没有反馈，低于 85 分必须有非空反馈", async () => {
  assert.ok(itineraryEvaluationSchema.safeParse({ score: 85, issues: [] }).success);
  for (const issues of [[], [" "]]) {
    const model = { complete: async () => JSON.stringify({ score: 84, issues }) };
    await assert.rejects(evaluateItinerary(model, requirements, draft), /行程评分结果校验失败/);
  }
});

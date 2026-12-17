import assert from "node:assert/strict";
import test from "node:test";
import {
  itineraryDraftPrompt,
  itineraryEvaluationPrompt,
  itineraryRewritePrompt,
  runOptimizationWorkflow,
  travelRequirementsPrompt,
  type Model,
} from "../src/index.js";

const input = "杭州一日游，预算300元";
const requirements = { destination: "杭州", days: 1, budget: 300, preferences: null };

for (const [name, scores] of [
  ["首稿恰好 85 分，直接返回", [85]],
  ["重写一次达标，提前结束", [80, 100]],
  ["第二次重写后达标，返回最新评分", [60, 80, 90]],
  ["两次重写仍未达标，返回最后一稿及剩余问题", [60, 80, 60]],
] as const) {
  test(name, async () => {
    const evaluations = scores.map((score, i) => ({
      score,
      issues: score < 85 ? [`第${i}稿超支`] : [],
    }));
    const rewrites = scores.length - 1;
    const steps: [string, string, string][] = [
      [travelRequirementsPrompt, input, JSON.stringify(requirements)],
      [itineraryDraftPrompt, JSON.stringify(requirements), "第0稿"],
    ];
    for (const [i, evaluation] of evaluations.entries()) {
      const draft = `第${i}稿`;
      const payload = { requirements, draft };
      steps.push([itineraryEvaluationPrompt, JSON.stringify(payload), JSON.stringify(evaluation)]);
      if (i < rewrites) {
        const feedback = { ...payload, issues: evaluation.issues };
        steps.push([itineraryRewritePrompt, JSON.stringify(feedback), `第${i + 1}稿`]);
      }
    }

    const model: Model = {
      async complete([system, user]) {
        const step = steps.shift();
        assert.ok(step, "发生了额外的模型调用");
        const [prompt, content, reply] = step;
        assert.equal(system.content, prompt);
        assert.equal(user.content, content);
        return reply;
      },
    };

    assert.deepEqual(await runOptimizationWorkflow(model, input), {
      requirements,
      draft: `第${rewrites}稿`,
      evaluation: evaluations[rewrites],
      rewrites,
    });
    assert.equal(steps.length, 0);
  });
}

test("评分不合法时停止，不使用无效反馈重写", async () => {
  const replies = [JSON.stringify(requirements), "首稿", '{"score":50,"issues":[]}'];
  let calls = 0;
  const model = { complete: async () => replies[calls++] };
  await assert.rejects(runOptimizationWorkflow(model, input), /行程评分结果校验失败/);
  assert.equal(calls, 3);
});

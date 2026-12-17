import assert from "node:assert/strict";
import test from "node:test";
import {
  conciseTravelAssistantPrompt,
  itineraryDraftPrompt,
  itineraryReviewPrompt,
  requestClassificationPrompt,
  runTravelWorkflow,
  travelRequirementsPrompt,
  type Message,
} from "../src/index.js";

const input = "安排杭州两日游";
const requirements = { destination: "杭州", days: 2, budget: null, preferences: null };
const planning = '{"type":"planning"}';

/** 按顺序返回预设回复，记录每次调用实际收到的消息。 */
function mockModel(...replies: (string | Error)[]) {
  const calls: (readonly Message[])[] = [];
  return {
    calls,
    async complete(messages: readonly Message[]) {
      calls.push(messages);
      const reply = replies.shift();
      assert.ok(reply !== undefined, "发生了预期之外的模型调用");
      if (reply instanceof Error) throw reply;
      return reply;
    },
  };
}

test("查信息时使用旅行助手提示词回答原问题", async () => {
  const question = "杭州有哪些适合品茶的地方？";
  const model = mockModel('{"type":"information"}', "可以去龙井村。");
  assert.equal(await runTravelWorkflow(model, question), "可以去龙井村。");
  assert.deepEqual(model.calls, [requestClassificationPrompt, conciseTravelAssistantPrompt].map(
    (content) => [{ role: "system", content }, { role: "user", content: question }],
  ));
});

test("闲聊只传递当前用户消息", async () => {
  const model = mockModel('{"type":"chat"}', "你好呀");
  assert.equal(await runTravelWorkflow(model, "你好"), "你好呀");
  assert.equal(model.calls.length, 2);
  assert.deepEqual(model.calls[1], [{ role: "user", content: "你好" }]);
});

test("规划按顺序传递需求和草稿，返回三个步骤的结果", async () => {
  const draft = "第一天游西湖，第二天去龙井村。";
  const review = { passed: true, issues: [] };
  const model = mockModel(planning, JSON.stringify(requirements), draft, JSON.stringify(review));
  assert.deepEqual(await runTravelWorkflow(model, input), { requirements, draft, review });
  assert.deepEqual(model.calls.map((messages) => messages.map((message) => message.content)), [
    [requestClassificationPrompt, input],
    [travelRequirementsPrompt, input],
    [itineraryDraftPrompt, JSON.stringify(requirements)],
    [itineraryReviewPrompt, JSON.stringify({ requirements, draft })],
  ]);
});

test("草稿未通过时保留原稿和问题，不自动重试", async () => {
  const draft = "第一天游西湖。";
  const review = { passed: false, issues: ["缺少第二天"] };
  const model = mockModel(planning, JSON.stringify(requirements), draft, JSON.stringify(review));
  assert.deepEqual(await runTravelWorkflow(model, input), { requirements, draft, review });
  assert.equal(model.calls.length, 4);
});

test("未知分类不能进入任何分支", async () => {
  const model = mockModel('{"type":"unknown"}');
  await assert.rejects(runTravelWorkflow(model, input), /请求分类结果校验失败/);
  assert.equal(model.calls.length, 1);
});

for (const field of ["destination", "days"]) {
  test(`缺少 ${field} 时停止生成草稿`, async () => {
    const model = mockModel(planning, JSON.stringify({ ...requirements, [field]: null }));
    await assert.rejects(runTravelWorkflow(model, input), /请补充/);
    assert.equal(model.calls.length, 2);
  });
}

test("草稿生成失败时保留原始错误并跳过检查", async () => {
  const error = new Error("生成失败");
  const model = mockModel(planning, JSON.stringify(requirements), error);
  await assert.rejects(runTravelWorkflow(model, input), (cause) => cause === error);
  assert.equal(model.calls.length, 3);
});

for (const review of [{ passed: true, issues: ["超支"] }, { passed: false, issues: [] }]) {
  test(`拒绝矛盾的检查结果 ${JSON.stringify(review)}`, async () => {
    const model = mockModel(planning, JSON.stringify(requirements), "草稿", JSON.stringify(review));
    await assert.rejects(runTravelWorkflow(model, input), /行程草稿检查结果校验失败/);
  });
}

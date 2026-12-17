import assert from "node:assert/strict";
import test from "node:test";
import { extractTravelRequirements, travelRequirementsPrompt } from "../src/index.js";

const input = "去成都玩五天，总预算三千元，喜欢美食。";
const requirements = { destination: "成都", days: 5, budget: 3000, preferences: ["美食"] };

test("使用提取提示词并返回校验后的旅行需求", async () => {
  const result = await extractTravelRequirements({
    async complete(messages) {
      assert.deepEqual(messages, [
        { role: "system", content: travelRequirementsPrompt },
        { role: "user", content: input },
      ]);
      return JSON.stringify({ ...requirements, destination: " 成都 " });
    },
  }, input);
  assert.deepEqual(result, requirements);
});

test("保留未知的预算和偏好", async () => {
  const partial = { ...requirements, budget: null, preferences: null };
  const model = { complete: async () => JSON.stringify(partial) };
  assert.deepEqual(await extractTravelRequirements(model, "去成都玩五天"), partial);
});

test("拒绝非 JSON 回复", async () => {
  const model = { complete: async () => "建议你去成都。" };
  await assert.rejects(extractTravelRequirements(model, input), /模型输出不是合法的 JSON/);
});

for (const [name, patch, field] of [
  ["缺少目的地字段", { destination: undefined }, "destination"],
  ["天数为字符串", { days: "5" }, "days"],
  ["天数为零", { days: 0 }, "days"],
  ["天数为小数", { days: 1.5 }, "days"],
  ["预算为负数", { budget: -1 }, "budget"],
  ["偏好为字符串", { preferences: "美食" }, "preferences"],
  ["偏好包含空白项", { preferences: [" "] }, "preferences[0]"],
  ["包含额外字段", { hotel: "酒店" }, "hotel"],
] as const) {
  test(`校验失败时指出具体字段：${name}`, async () => {
    const model = { complete: async () => JSON.stringify({ ...requirements, ...patch }) };
    await assert.rejects(extractTravelRequirements(model, input), (error: Error) =>
      error.message.includes("旅行需求校验失败") && error.message.includes(field),
    );
  });
}

test("原样抛出模型调用错误", async () => {
  const failure = new SyntaxError("模型接口响应异常");
  const model = { complete: () => Promise.reject(failure) };
  await assert.rejects(extractTravelRequirements(model, input), (error) => error === failure);
});

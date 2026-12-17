import assert from "node:assert/strict";
import test from "node:test";
import {
  searchAttractionsTool,
  type AssistantToolCallMessage,
  type ToolResultMessage,
} from "../src/index.js";

test("返回已收录城市的本地景点", async () => {
  for (const city of ["杭州", "成都", "西安", "北京"]) {
    const result = JSON.parse(await searchAttractionsTool.execute({ city }));
    assert.equal(result.city, city);
    assert.ok(result.attractions.length > 0);
    assert.ok(result.attractions.every((item: object) =>
      Object.keys(item).sort().join(",") === "category,description,name",
    ));
    assert.equal("message" in result, false);
  }
});

test("未收录城市返回空景点和明确提示", async () => {
  assert.deepEqual(JSON.parse(await searchAttractionsTool.execute({ city: "东京" })), {
    city: "东京",
    attractions: [],
    message: "暂无本地景点数据",
  });
});

test("输入 Schema 拒绝空城市和额外字段", () => {
  assert.equal(searchAttractionsTool.inputSchema.safeParse({ city: "  " }).success, false);
  assert.equal(searchAttractionsTool.inputSchema.safeParse({ city: "杭州", country: "中国" }).success, false);
});

test("工具调用请求可以挂在模型结果上", () => {
  const result = {
    text: "",
    toolCalls: [{ id: "call_1", name: searchAttractionsTool.name, arguments: '{"city":"杭州"}' }],
  };
  assert.equal(result.toolCalls[0].id, "call_1");
  assert.equal(result.toolCalls[0].name, "search_attractions");

  const assistantMessage: AssistantToolCallMessage = {
    role: "assistant",
    content: null,
    toolCalls: result.toolCalls,
  };
  const toolMessage: ToolResultMessage = {
    role: "tool",
    toolCallId: assistantMessage.toolCalls[0].id,
    content: '{"city":"杭州","attractions":[]}',
  };
  assert.equal(toolMessage.toolCallId, "call_1");
});

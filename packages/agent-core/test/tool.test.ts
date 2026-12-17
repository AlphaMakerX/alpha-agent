import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import type { Tool } from "../src/index.js";

test("工具契约包含描述、输入 Schema 和执行函数", async () => {
  const tool: Tool<{ city: string }> = {
    name: "search_attractions",
    description: "查询指定城市的景点推荐",
    parameters: { type: "object", properties: { city: { type: "string" } }, required: ["city"] },
    inputSchema: z.object({ city: z.string().min(1) }),
    execute: ({ city }) => JSON.stringify({ city, attractions: [] }),
  };

  assert.equal(tool.name, "search_attractions");
  assert.equal(tool.description, "查询指定城市的景点推荐");
  assert.deepEqual(tool.inputSchema.parse({ city: "杭州" }), { city: "杭州" });
  assert.equal(await tool.execute({ city: "杭州" }), '{"city":"杭州","attractions":[]}');
  assert.equal(tool.inputSchema.safeParse({ city: "" }).success, false);
});

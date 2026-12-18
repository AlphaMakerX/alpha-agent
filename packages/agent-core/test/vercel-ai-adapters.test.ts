import assert from "node:assert/strict";
import test from "node:test";
import { createVercelAIProvider } from "../src/vercel-ai/create-provider.js";
import {
  vercelCalculateAttractionDistanceTool,
  vercelSearchAttractionsTool,
} from "../src/vercel-ai/travel-tools.js";
import { calculateAttractionDistanceTool } from "../src/travel/tools/calculate-attraction-distance.js";
import {
  searchAttractionsInputSchema,
  searchAttractionsTool,
} from "../src/travel/tools/search-attractions.js";

test("Vercel AI Provider 使用现有模型环境变量", () => {
  const previous = {
    LLM_API_KEY: process.env.LLM_API_KEY,
    LLM_BASE_URL: process.env.LLM_BASE_URL,
    LLM_MODEL_ID: process.env.LLM_MODEL_ID,
  };
  process.env.LLM_API_KEY = "test-key";
  process.env.LLM_BASE_URL = "https://api.example.com/v1";
  process.env.LLM_MODEL_ID = "test-model";
  try {
    const model = createVercelAIProvider();
    assert.equal(typeof model.doGenerate, "function");
    assert.equal(typeof model.doStream, "function");
    assert.equal(model.modelId, "test-model");
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("模型配置缺失时提供明确错误", () => {
  const previous = {
    LLM_API_KEY: process.env.LLM_API_KEY,
    LLM_BASE_URL: process.env.LLM_BASE_URL,
    LLM_MODEL_ID: process.env.LLM_MODEL_ID,
  };
  delete process.env.LLM_API_KEY;
  delete process.env.LLM_BASE_URL;
  delete process.env.LLM_MODEL_ID;
  try {
    assert.throws(createVercelAIProvider, /LLM_API_KEY、LLM_BASE_URL 和 LLM_MODEL_ID/);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value !== undefined) process.env[key] = value;
    }
  }
});

test("SDK 工具适配器复用现有描述、Zod Schema 和 execute 函数", () => {
  assert.equal(vercelSearchAttractionsTool.description, searchAttractionsTool.description);
  assert.equal(vercelSearchAttractionsTool.inputSchema, searchAttractionsInputSchema);
  assert.equal(vercelSearchAttractionsTool.execute, searchAttractionsTool.execute);
  assert.equal(searchAttractionsInputSchema.safeParse({ city: " " }).success, false);

  assert.equal(
    vercelCalculateAttractionDistanceTool.description,
    calculateAttractionDistanceTool.description,
  );
  assert.equal(
    vercelCalculateAttractionDistanceTool.inputSchema,
    calculateAttractionDistanceTool.inputSchema,
  );
  assert.equal(
    vercelCalculateAttractionDistanceTool.execute,
    calculateAttractionDistanceTool.execute,
  );
  assert.equal(calculateAttractionDistanceTool.inputSchema.safeParse({ from: "西湖" }).success, false);
});

import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

/** 根据现有模型环境变量创建 Vercel AI SDK 的 OpenAI-compatible Provider。 */
export function createVercelAIProvider() {
  const apiKey = process.env.LLM_API_KEY;
  const baseURL = process.env.LLM_BASE_URL;
  const modelId = process.env.LLM_MODEL_ID;

  if (!apiKey || !baseURL || !modelId) {
    throw new Error("请在 .env 中设置 LLM_API_KEY、LLM_BASE_URL 和 LLM_MODEL_ID");
  }

  const provider = createOpenAICompatible({
    name: "alpha-openai-compatible",
    apiKey,
    baseURL,
  });

  return provider(modelId);
}

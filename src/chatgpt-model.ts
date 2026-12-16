import "dotenv/config";
import type { Message, Model } from "./agent.js";

/** Chat Completions 接口的配置项。未传配置时读取对应的环境变量。 */
export interface ChatGPTModelOptions {
  /** API 密钥，默认读取 LLM_API_KEY。 */
  apiKey?: string;
  /** API 基础地址，默认读取 LLM_BASE_URL。 */
  baseUrl?: string;
  /** 模型名称，默认读取 LLM_MODEL_ID。 */
  model?: string;
}

/** 使用 OpenAI 兼容的 Chat Completions API 实现 Model 接口。 */
export class ChatGPTModel implements Model {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;

  /** 创建模型适配器；缺少必要配置时直接抛出错误。 */
  constructor(options: ChatGPTModelOptions = {}) {
    const apiKey = options.apiKey ?? process.env.LLM_API_KEY;
    const baseUrl = options.baseUrl ?? process.env.LLM_BASE_URL;
    const model = options.model ?? process.env.LLM_MODEL_ID;

    if (!apiKey || !baseUrl || !model) {
      throw new Error("请在 .env 中设置 LLM_API_KEY、LLM_BASE_URL 和 LLM_MODEL_ID");
    }

    this.apiKey = apiKey;
    this.baseUrl = baseUrl;
    this.model = model;
  }

  /** 发送完整对话历史，并返回模型的文本回复。 */
  async complete(messages: readonly Message[]): Promise<string> {
    const response = await fetch(`${this.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model: this.model, messages }),
    });

    if (!response.ok) {
      throw new Error(`模型请求失败（HTTP ${response.status}）：${await response.text()}`);
    }

    const result: unknown = await response.json();
    if (!isChatCompletionResponse(result)) {
      throw new Error("模型响应格式无效：缺少 choices[0].message.content");
    }

    return result.choices[0].message.content;
  }
}

function isChatCompletionResponse(value: unknown): value is {
  choices: { message: { content: string } }[];
} {
  if (typeof value !== "object" || value === null || !("choices" in value)) {
    return false;
  }

  const choices = value.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    return false;
  }

  const message = choices[0]?.message;
  return (
    typeof message === "object" &&
    message !== null &&
    "content" in message &&
    typeof message.content === "string"
  );
}

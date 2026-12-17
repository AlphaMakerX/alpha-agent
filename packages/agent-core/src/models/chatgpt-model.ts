import type { Message, Model, ModelResult, ModelStreamChunk, ToolAwareMessage } from "../agent.js";
import type { ToolChoice, ToolDefinition } from "../tools/tool-call.js";

/** Chat Completions 接口的配置项。未传配置时读取对应的环境变量。 */
export interface ChatGPTModelOptions {
  /** API 密钥，默认读取 LLM_API_KEY。 */
  apiKey?: string;
  /** API 基础地址，默认读取 LLM_BASE_URL。 */
  baseUrl?: string;
  /** 模型名称，默认读取 LLM_MODEL_ID。 */
  model?: string;
}

interface ChatGPTStreamOptions {
  signal?: AbortSignal;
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
    const result = await this.completeWithUsage(messages);
    return result.text;
  }

  /** 发送对话并返回文本和 OpenAI 兼容接口提供的 token 用量。 */
  async completeWithUsage(messages: readonly Message[]): Promise<ModelResult> {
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
      throw new Error("模型响应格式无效：缺少 choices[0].message.content 或 usage");
    }

    return {
      text: result.choices[0].message.content,
      usage: result.usage
        ? {
            promptTokens: result.usage.prompt_tokens,
            completionTokens: result.usage.completion_tokens,
            totalTokens: result.usage.total_tokens,
          }
        : undefined,
    };
  }

  /** 发送消息和工具定义，返回文本或模型提出的工具调用。 */
  async completeWithTools(
    messages: readonly ToolAwareMessage[],
    tools: readonly ToolDefinition[],
    toolChoice: ToolChoice = "auto",
  ): Promise<ModelResult> {
    const response = await fetch(`${this.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        messages: messages.map(serializeToolAwareMessage),
        tools,
        tool_choice: toolChoice,
      }),
    });

    if (!response.ok) {
      throw new Error(`模型请求失败（HTTP ${response.status}）：${await response.text()}`);
    }

    const result: unknown = await response.json();
    if (!isToolChatCompletionResponse(result)) {
      throw new Error("模型响应格式无效：缺少可识别的工具调用或文本");
    }

    return {
      text: result.choices[0].message.content ?? "",
      toolCalls: result.choices[0].message.tool_calls?.map((call) => ({
        id: call.id,
        name: call.function.name,
        arguments: call.function.arguments,
      })),
      usage: result.usage ? {
        promptTokens: result.usage.prompt_tokens,
        completionTokens: result.usage.completion_tokens,
        totalTokens: result.usage.total_tokens,
      } : undefined,
    };
  }

  /** 读取 OpenAI 兼容 Chat Completions 的 SSE 流。 */
  async *stream(
    messages: readonly Message[],
    options: ChatGPTStreamOptions = {},
  ): AsyncIterable<ModelStreamChunk> {
    const response = await fetch(`${this.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        stream: true,
        stream_options: { include_usage: true },
      }),
      signal: options.signal,
    });

    if (!response.ok) {
      throw new Error(`模型请求失败（HTTP ${response.status}）：${await response.text()}`);
    }
    if (!response.body) throw new Error("模型响应没有可读取的数据流");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const chunk = parseStreamLine(line);
          if (chunk === "done") return;
          if (chunk) yield chunk;
        }
        if (done) break;
      }

      const lastChunk = parseStreamLine(buffer);
      if (lastChunk && lastChunk !== "done") yield lastChunk;
    } finally {
      reader.releaseLock();
    }
  }
}

function parseStreamLine(line: string): ModelStreamChunk | "done" | undefined {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.startsWith("data:")) return undefined;
  const payload = trimmed.slice("data:".length).trim();
  if (payload === "[DONE]") return "done";

  const value: unknown = JSON.parse(payload);
  if (typeof value !== "object" || value === null) return undefined;

  const choices = "choices" in value && Array.isArray(value.choices) ? value.choices : [];
  const delta = choices[0] && typeof choices[0] === "object" && choices[0] !== null && "delta" in choices[0]
    ? choices[0].delta
    : undefined;
  const text = typeof delta === "object" && delta !== null && "content" in delta && typeof delta.content === "string"
    ? delta.content
    : "";
  const rawUsage = "usage" in value ? value.usage : undefined;
  const usage = isUsage(rawUsage) ? {
    promptTokens: rawUsage.prompt_tokens,
    completionTokens: rawUsage.completion_tokens,
    totalTokens: rawUsage.total_tokens,
  } : undefined;

  return text || usage ? { text, usage } : undefined;
}

function isUsage(value: unknown): value is {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
} {
  return typeof value === "object" && value !== null &&
    "prompt_tokens" in value && typeof value.prompt_tokens === "number" &&
    "completion_tokens" in value && typeof value.completion_tokens === "number" &&
    "total_tokens" in value && typeof value.total_tokens === "number";
}

function isChatCompletionResponse(value: unknown): value is {
  choices: { message: { content: string } }[];
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
} {
  if (typeof value !== "object" || value === null || !("choices" in value)) {
    return false;
  }

  const choices = value.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    return false;
  }

  const message = choices[0]?.message;
  const usage = "usage" in value ? value.usage : undefined;
  const hasValidUsage =
    usage === undefined ||
    (typeof usage === "object" &&
      usage !== null &&
      "prompt_tokens" in usage &&
      "completion_tokens" in usage &&
      "total_tokens" in usage &&
      typeof usage.prompt_tokens === "number" &&
      typeof usage.completion_tokens === "number" &&
      typeof usage.total_tokens === "number");
  return (
    typeof message === "object" &&
    message !== null &&
    "content" in message &&
    typeof message.content === "string" &&
    hasValidUsage
  );
}

function isToolChatCompletionResponse(value: unknown): value is {
  choices: { message: {
    content?: string | null;
    tool_calls?: {
      id: string;
      type: "function";
      function: { name: string; arguments: string };
    }[];
  } }[];
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
} {
  if (
    typeof value !== "object" ||
    value === null ||
    !("choices" in value) ||
    !Array.isArray(value.choices) ||
    value.choices.length === 0
  ) return false;
  const usage = "usage" in value ? value.usage : undefined;
  if (usage !== undefined && !isUsage(usage)) return false;

  const message = value.choices[0]?.message;
  if (
    typeof message !== "object" ||
    message === null ||
    ("content" in message && !(typeof message.content === "string" || message.content === null))
  ) return false;

  const hasText = "content" in message && typeof message.content === "string";
  const toolCalls = "tool_calls" in message ? message.tool_calls : undefined;
  if (toolCalls === undefined) return hasText;
  if (!Array.isArray(toolCalls) || toolCalls.length === 0) return hasText;

  const validToolCalls = toolCalls.every((call: unknown) =>
    typeof call === "object" &&
    call !== null &&
    "id" in call && typeof call.id === "string" && call.id.trim().length > 0 &&
    "type" in call && call.type === "function" &&
    "function" in call &&
    typeof call.function === "object" &&
    call.function !== null &&
    "name" in call.function && typeof call.function.name === "string" && call.function.name.trim().length > 0 &&
    "arguments" in call.function && typeof call.function.arguments === "string"
  );
  return validToolCalls && (hasText || toolCalls.length > 0);
}

function serializeToolAwareMessage(message: ToolAwareMessage): Record<string, unknown> {
  if (message.role === "assistant" && "toolCalls" in message) {
    return {
      role: "assistant",
      content: message.content,
      tool_calls: message.toolCalls.map((call) => ({
        id: call.id,
        type: "function",
        function: { name: call.name, arguments: call.arguments },
      })),
    };
  }
  if (message.role === "tool" && "toolCallId" in message) {
    return { role: "tool", tool_call_id: message.toolCallId, content: message.content };
  }
  return { role: message.role, content: message.content };
}

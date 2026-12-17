import { z } from "zod";
import type { Tool } from "./tool.js";
import type { ToolCallRequest, ToolDefinition, ToolResultMessage } from "./tool-call.js";

/** 将工具契约转换为发给 OpenAI 兼容接口的定义。 */
export function toToolDefinition<Input>(tool: Tool<Input>): ToolDefinition {
  return {
    type: "function",
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  };
}

/** 校验模型给出的 JSON 参数，通过后执行指定工具。 */
export async function executeToolCall<Input>(
  request: ToolCallRequest,
  tool: Tool<Input>,
): Promise<ToolResultMessage> {
  if (request.name !== tool.name) {
    throw new Error(`未找到工具：${request.name}`);
  }

  let input: unknown;
  try {
    input = JSON.parse(request.arguments);
  } catch (cause) {
    throw new Error("工具参数不是合法的 JSON", { cause });
  }

  const parsed = tool.inputSchema.safeParse(input, { error: z.locales.zhCN().localeError });
  if (!parsed.success) {
    throw new Error(
      `工具「${tool.name}」参数校验失败：\n${z.prettifyError(parsed.error)}`,
      { cause: parsed.error },
    );
  }

  return {
    role: "tool",
    toolCallId: request.id,
    content: await tool.execute(parsed.data),
  };
}

import type { Model, ModelResult, ToolAwareMessage } from "../agent.js";
import type { Tool } from "./tool.js";
import { executeToolCall, toToolDefinition, ToolCallInputError } from "./tool-execution.js";
import type { ToolChoice, ToolDefinition, ToolResultMessage } from "./tool-call.js";

export interface ToolWorkflowOptions {
  /** 首次模型请求使用的工具选择模式。 */
  toolChoice?: ToolChoice;
  /** 最多允许多少轮模型工具调用。 */
  maxToolRounds?: number;
  /** 工具参数错误结果最多交回模型修正的次数。 */
  maxArgumentRetries?: number;
}

export interface ToolWorkflowResult {
  rounds: number;
  toolResults: ToolResultMessage[];
  final: ModelResult;
}

/** 支持多个本地工具、连续调用、参数错误反馈和最大轮数的工具工作流。 */
export async function runToolWorkflow(
  model: Model,
  input: string,
  tools: readonly Tool<unknown>[],
  options: ToolWorkflowOptions = {},
): Promise<ToolWorkflowResult> {
  if (!model.completeWithTools) {
    throw new Error("当前模型适配器不支持工具调用");
  }

  const maxToolRounds = options.maxToolRounds ?? 5;
  const maxArgumentRetries = options.maxArgumentRetries ?? 3;
  if (!Number.isInteger(maxToolRounds) || maxToolRounds < 1) {
    throw new Error("maxToolRounds 必须是正整数");
  }
  if (!Number.isInteger(maxArgumentRetries) || maxArgumentRetries < 0) {
    throw new Error("maxArgumentRetries 必须是非负整数");
  }

  const toolMap = new Map(tools.map((tool) => [tool.name, tool]));
  if (toolMap.size !== tools.length) throw new Error("工具名称不能重复");

  if (
    options.toolChoice &&
    typeof options.toolChoice === "object" &&
    !toolMap.has(options.toolChoice.function.name)
  ) {
    throw new Error(`强制选择的工具未注册：${options.toolChoice.function.name}`);
  }
  if (options.toolChoice === "required" && tools.length === 0) {
    throw new Error("required 模式至少需要注册一个工具");
  }

  const definitions: ToolDefinition[] = tools.map(toToolDefinition);
  const messages: ToolAwareMessage[] = [{ role: "user", content: input }];
  const toolResults: ToolResultMessage[] = [];
  const toolChoice = options.toolChoice ?? "auto";
  let response = await model.completeWithTools(messages, definitions, toolChoice);
  const forcedToolName = typeof toolChoice === "object" ? toolChoice.function.name : undefined;
  if (toolChoice === "required" && !response.toolCalls?.length) {
    throw new Error("模型未按 required 模式发起工具调用");
  }
  if (forcedToolName && response.toolCalls?.some((call) => call.name !== forcedToolName)) {
    throw new Error(`模型调用了非强制选择的工具：${forcedToolName}`);
  }
  if (forcedToolName && !response.toolCalls?.some((call) => call.name === forcedToolName)) {
    throw new Error(`模型未调用被强制选择的工具：${forcedToolName}`);
  }
  if (toolChoice === "none" && response.toolCalls?.length) {
    throw new Error("模型在 none 模式下仍返回了工具调用");
  }
  let rounds = 0;
  let argumentRetryRounds = 0;

  while (response.toolCalls?.length) {
    if (rounds >= maxToolRounds) {
      throw new Error(`工具调用达到最大轮数（${maxToolRounds}）`);
    }
    rounds++;

    messages.push({
      role: "assistant",
      content: response.text || null,
      toolCalls: response.toolCalls,
    });

    let hasInputError = false;
    for (const request of response.toolCalls) {
      const tool = toolMap.get(request.name);
      try {
        if (!tool) throw new ToolCallInputError(`未找到工具：${request.name}`);
        const result = await executeToolCall(request, tool);
        messages.push(result);
        toolResults.push(result);
      } catch (error) {
        if (!(error instanceof ToolCallInputError)) throw error;
        if (argumentRetryRounds >= maxArgumentRetries) {
          throw new Error(
            `工具请求错误已达到最大修正次数（${maxArgumentRetries}）`,
            { cause: error },
          );
        }
        hasInputError = true;
        const message = error instanceof Error ? error.message : String(error);
        const result: ToolResultMessage = {
          role: "tool",
          toolCallId: request.id,
          content: JSON.stringify({
            error: message,
            retryable: true,
            attemptsRemaining: maxArgumentRetries - argumentRetryRounds,
          }),
        };
        messages.push(result);
        toolResults.push(result);
      }
    }

    if (hasInputError) argumentRetryRounds++;
    response = await model.completeWithTools(messages, definitions, "auto");
  }

  return { rounds, toolResults, final: response };
}

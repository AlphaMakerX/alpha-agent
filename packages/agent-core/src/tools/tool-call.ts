/** 模型提出的一次工具调用请求，arguments 保留为原始 JSON 字符串供执行前校验。 */
export interface ToolCallRequest {
  id: string;
  name: string;
  arguments: string;
}

/** assistant 消息中携带的工具调用请求。 */
export interface AssistantToolCallMessage {
  role: "assistant";
  content: string | null;
  toolCalls: ToolCallRequest[];
}

/** 与工具调用 ID 对应的工具结果消息。 */
export interface ToolResultMessage {
  role: "tool";
  toolCallId: string;
  content: string;
}

/** 发送给模型的工具定义。 */
export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, unknown>;
      required?: string[];
      additionalProperties?: boolean;
    };
  };
}

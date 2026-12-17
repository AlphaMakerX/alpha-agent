import type { z } from "zod";

export interface ToolParameters {
  type: "object";
  properties: Record<string, { type: string; description?: string }>;
  required?: string[];
  additionalProperties?: boolean;
}

/** 本地工具契约。模型可以请求调用，execute 由当前程序执行。 */
export interface Tool<Input> {
  /** 模型用于选择工具的稳定名称。 */
  name: string;
  /** 告诉模型工具用途和适用场景。 */
  description: string;
  /** 发送给模型的 JSON Schema 参数描述。 */
  parameters: ToolParameters;
  /** 校验模型传入参数的运行时 Schema。 */
  inputSchema: z.ZodType<Input>;
  /** 执行已校验的工具参数并返回可回传模型的文本。 */
  execute(input: Input): string | Promise<string>;
}

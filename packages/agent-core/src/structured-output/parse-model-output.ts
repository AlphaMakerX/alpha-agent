import { z } from "zod";

/** 解析模型返回的 JSON，并用对应的业务 Schema 校验。 */
export function parseModelOutput<T>(text: string, schema: z.ZodType<T>, label: string): T {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (cause) {
    throw new Error("模型输出不是合法的 JSON", { cause });
  }

  const result = schema.safeParse(data, { error: z.locales.zhCN().localeError });
  if (!result.success) {
    throw new Error(`${label}校验失败：\n${z.prettifyError(result.error)}`, { cause: result.error });
  }
  return result.data;
}

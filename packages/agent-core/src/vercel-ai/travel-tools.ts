import { tool } from "ai";
import { calculateAttractionDistanceTool } from "../travel/tools/calculate-attraction-distance.js";
import {
  searchAttractionsInputSchema,
  searchAttractionsTool,
} from "../travel/tools/search-attractions.js";

/** 将现有景点查询工具包装成 Vercel AI SDK 工具。 */
export const vercelSearchAttractionsTool = tool({
  description: searchAttractionsTool.description,
  inputSchema: searchAttractionsInputSchema,
  execute: searchAttractionsTool.execute,
});

/** 将现有直线距离工具包装成 Vercel AI SDK 工具。 */
export const vercelCalculateAttractionDistanceTool = tool({
  description: calculateAttractionDistanceTool.description,
  inputSchema: calculateAttractionDistanceTool.inputSchema,
  execute: calculateAttractionDistanceTool.execute,
});

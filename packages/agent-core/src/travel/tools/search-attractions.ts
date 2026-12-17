import { z } from "zod";
import type { Tool } from "../../tools/tool.js";

export interface Attraction {
  name: string;
  description: string;
  category: string;
}

const attractionsByCity: Record<string, Attraction[]> = {
  杭州: [
    { name: "西湖", description: "湖景游览、散步和骑行", category: "自然风光" },
    { name: "灵隐寺", description: "参观古刹和飞来峰石刻", category: "历史文化" },
    { name: "中国茶叶博物馆", description: "了解中国茶文化与制茶历史", category: "文化体验" },
  ],
  成都: [
    { name: "成都大熊猫繁育研究基地", description: "观察大熊猫及其他珍稀动物", category: "自然体验" },
    { name: "武侯祠", description: "了解三国历史与蜀汉文化", category: "历史文化" },
    { name: "宽窄巷子", description: "体验老成都街巷与本地小吃", category: "城市文化" },
  ],
  西安: [
    { name: "秦始皇帝陵博物院", description: "参观秦始皇陵与兵马俑坑", category: "历史文化" },
    { name: "陕西历史博物馆", description: "了解陕西及古代中国历史", category: "博物馆" },
    { name: "西安城墙", description: "步行或骑行游览古城墙", category: "历史文化" },
  ],
  北京: [
    { name: "故宫博物院", description: "参观明清宫殿建筑与馆藏", category: "历史文化" },
    { name: "颐和园", description: "游览皇家园林与昆明湖", category: "自然风光" },
    { name: "中国国家博物馆", description: "了解中国历史与文化", category: "博物馆" },
  ],
};

export const searchAttractionsInputSchema = z.strictObject({
  city: z.string().trim().min(1, "城市名称不能为空"),
});

export type SearchAttractionsInput = z.infer<typeof searchAttractionsInputSchema>;

/** 查询内置的杭州、成都、西安和北京景点数据。 */
export const searchAttractionsTool: Tool<SearchAttractionsInput> = {
  name: "search_attractions",
  description: "按城市查询本地景点推荐，返回景点名称、简介和类别。当前支持杭州、成都、西安和北京。",
  parameters: {
    type: "object",
    properties: { city: { type: "string", description: "要查询的城市名称" } },
    required: ["city"],
    additionalProperties: false,
  },
  inputSchema: searchAttractionsInputSchema,
  execute({ city }) {
    const attractions = attractionsByCity[city];
    if (!attractions) {
      return JSON.stringify({ city, attractions: [], message: "暂无本地景点数据" });
    }
    return JSON.stringify({ city, attractions });
  },
};

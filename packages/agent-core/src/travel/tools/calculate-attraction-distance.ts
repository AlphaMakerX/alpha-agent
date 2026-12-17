import { z } from "zod";
import type { Tool } from "../../tools/tool.js";

const coordinates: Record<string, { latitude: number; longitude: number }> = {
  西湖: { latitude: 30.245, longitude: 120.15 },
  灵隐寺: { latitude: 30.245, longitude: 120.101 },
  中国茶叶博物馆: { latitude: 30.236, longitude: 120.119 },
  龙井村: { latitude: 30.226, longitude: 120.118 },
  梅家坞: { latitude: 30.222, longitude: 120.106 },
  成都大熊猫繁育研究基地: { latitude: 30.733, longitude: 104.145 },
  武侯祠: { latitude: 30.648, longitude: 104.043 },
  宽窄巷子: { latitude: 30.663, longitude: 104.055 },
  秦始皇帝陵博物院: { latitude: 34.385, longitude: 109.278 },
  西安城墙: { latitude: 34.26, longitude: 108.947 },
  故宫博物院: { latitude: 39.916, longitude: 116.397 },
  颐和园: { latitude: 39.999, longitude: 116.275 },
};

const inputSchema = z.strictObject({
  from: z.string().trim().min(1),
  to: z.string().trim().min(1),
});

export const calculateAttractionDistanceTool: Tool<z.infer<typeof inputSchema>> = {
  name: "calculate_attraction_distance",
  description: "估算本地景点数据中两个景点之间的直线距离，不能代表道路距离或实际交通时间。",
  parameters: {
    type: "object",
    properties: {
      from: { type: "string", description: "起点景点名称" },
      to: { type: "string", description: "终点景点名称" },
    },
    required: ["from", "to"],
    additionalProperties: false,
  },
  inputSchema,
  execute({ from, to }) {
    const start = coordinates[from];
    const end = coordinates[to];
    if (!start || !end) {
      return JSON.stringify({
        from,
        to,
        distanceKm: null,
        message: "缺少其中一个景点的本地坐标数据",
      });
    }
    const distanceKm = haversineDistance(start.latitude, start.longitude, end.latitude, end.longitude);
    return JSON.stringify({
      from,
      to,
      distanceKm: Math.round(distanceKm * 10) / 10,
      method: "直线距离估算，不代表道路距离或交通时间",
    });
  },
};

function haversineDistance(latitude1: number, longitude1: number, latitude2: number, longitude2: number): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const latitudeDelta = radians(latitude2 - latitude1);
  const longitudeDelta = radians(longitude2 - longitude1);
  const value = Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(latitude1)) * Math.cos(radians(latitude2)) *
    Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

from typing import Any, Callable, Dict


class ToolExecutor:
    """
    一个工具执行器，负责管理和执行工具。
    """

    def __init__(self) -> None:
        self.tools: Dict[str, Dict[str, Any]] = {}

    def registerTool(self, name: str, description: str, func: Callable[[str], str]) -> None:
        """
        向工具箱中注册一个新工具。
        """
        if name in self.tools:
            print(f"警告:工具 '{name}' 已存在，将被覆盖。")
        self.tools[name] = {"description": description, "func": func}
        print(f"工具 '{name}' 已注册。")

    def getTool(self, name: str) -> Callable[[str], str] | None:
        """
        根据名称获取一个工具的执行函数。
        """
        return self.tools.get(name, {}).get("func")

    def getAvailableTools(self) -> str:
        """
        获取所有可用工具的格式化描述字符串。
        """
        return "\n".join(
            [f"- {name}: {info['description']}" for name, info in self.tools.items()]
        )


def search(query: str) -> str:
    """
    一个mock版搜索函数，用于演示工具调用流程。
    """
    mock_index = {
        "英伟达最新的gpu型号是什么": (
            "模拟搜索结果:\n"
            "1) NVIDIA GeForce RTX 5090（消费级旗舰，示例数据）\n"
            "2) NVIDIA B200 / GB200（数据中心方向，示例数据）\n"
            "提示: 这是本地mock结果，不代表实时互联网信息。"
        ),
        "今天上海天气": (
            "模拟搜索结果:\n"
            "上海今日多云，22~28°C。\n"
            "提示: 这是本地mock结果，请以真实天气服务为准。"
        ),
    }

    normalized = query.strip().lower()
    return mock_index.get(
        normalized,
        f"模拟搜索结果: 未命中预置数据，query='{query}'。你可以在 search() 里继续扩展mock_index。",
    )


# --- 工具初始化与使用示例 ---
if __name__ == "__main__":
    # 1. 初始化工具执行器
    toolExecutor = ToolExecutor()

    # 2. 注册我们的实战搜索工具
    search_description = "一个网页搜索引擎。当你需要回答关于时事、事实以及在你的知识库中找不到的信息时，应使用此工具。"
    toolExecutor.registerTool("Search", search_description, search)

    # 3. 打印可用的工具
    print("\n--- 可用的工具 ---")
    print(toolExecutor.getAvailableTools())

    # 4. 智能体的Action调用，这次我们问一个实时性的问题
    print("\n--- 执行 Action: Search['英伟达最新的GPU型号是什么'] ---")
    tool_name = "Search"
    tool_input = "英伟达最新的GPU型号是什么"

    tool_function = toolExecutor.getTool(tool_name)
    if tool_function:
        observation = tool_function(tool_input)
        print("--- 观察 (Observation) ---")
        print(observation)
    else:
        print(f"错误:未找到名为 '{tool_name}' 的工具。")

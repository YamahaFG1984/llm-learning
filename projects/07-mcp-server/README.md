# P07 MCP 工具服务器

> 阶段三：工程与基础设施 · 建议用时 1 周 · 难度 ⭐⭐⭐

---

## 1. 项目目标

把 P03 的运维工具和 P04 的知识库检索，做成一个标准的 **MCP Server**。这样一来，任何支持 MCP 的 AI 应用（各种 AI 编程工具、桌面聊天客户端，以及你自己写的 Agent）都能直接使用你的工具，不用再为每个应用单独写一遍对接代码。

```mermaid
flowchart LR
    subgraph Hosts["各种 AI 应用"]
        H1["AI 编程工具"]
        H2["桌面聊天客户端"]
        H3["你的 P03 Agent"]
    end
    subgraph Server["你的 MCP Server"]
        T1["运维工具"]
        T2["知识库检索"]
        R1["runbook 资源"]
    end
    H1 -- MCP --> Server
    H2 -- MCP --> Server
    H3 -- MCP --> Server
```

## 2. 你将学到

- [ ] MCP 是什么，解决什么问题
- [ ] MCP 和 Function Calling 的关系
- [ ] MCP 的角色（Host / Client / Server）和能力（Tools / Resources / Prompts）
- [ ] 两种传输方式：stdio 和 Streamable HTTP
- [ ] 用官方 Python SDK 写 MCP Server，用 MCP Inspector 调试
- [ ] 写 MCP Client，让 Agent **动态发现**工具
- [ ] MCP 场景下的安全问题

## 3. 背景知识

### 3.1 MCP 解决什么问题

在 P03 里，你把工具直接写在 Agent 代码里。现在设想一下：公司有 5 个 AI 应用，每个都想用“查服务状态”这个工具。没有统一标准时，每个应用都要自己实现一遍对接，M 个应用 × N 个工具，就是 M × N 份对接代码。

**MCP（Model Context Protocol）** 是一个开放协议，常被比作 **AI 应用的 USB 接口**：工具按 MCP 标准做成 Server，AI 应用按 MCP 标准做成 Client，任意组合即插即用。M × N 变成了 M + N。

用后端的话来说：MCP 之于 AI 工具，有点像 LSP（Language Server Protocol）之于编辑器，或者 ODBC/JDBC 之于数据库。

### 3.2 MCP 和 Function Calling 的关系

这两个概念经常被混淆，其实它们处在不同的层次：

| | Function Calling | MCP |
|---|---|---|
| 是什么 | **模型的能力**：能输出“我想调用某个函数”的结构化请求 | **应用之间的协议**：规定工具怎么被发现、怎么被调用 |
| 谁和谁之间 | 你的程序 ↔ 大模型 | AI 应用（Client）↔ 工具服务（Server） |
| 类比 | 员工会填工单 | 公司统一了工单系统的接口标准 |

它们是**配合关系**：

```mermaid
sequenceDiagram
    participant M as 大模型
    participant C as Agent（MCP Client）
    participant S as MCP Server
    C->>S: 初始化，并列出工具（tools/list）
    S-->>C: 工具名称、描述、参数 Schema
    C->>M: 用户问题 + 工具定义（转换成 Function Calling 格式）
    M-->>C: tool_calls: check_service_status
    C->>S: 调用工具（tools/call）
    S-->>C: 结果
    C->>M: 工具结果
    M-->>C: 最终回答
```

### 3.3 角色与能力

**三个角色**：
- **Host**：用户直接使用的 AI 应用，比如 AI 编程工具、桌面聊天客户端
- **Client**：Host 内部负责和某个 Server 通信的组件，通常一个 Server 对应一个 Client
- **Server**：提供能力的服务，也就是你这次要写的东西

**Server 可以提供三类能力**：

| 能力 | 谁来决定使用 | 例子 |
|---|---|---|
| **Tools** | 模型决定何时调用 | 查服务状态、检索知识库 |
| **Resources** | 应用或用户选择，作为上下文提供 | runbook 文档、配置文件内容 |
| **Prompts** | 用户选择的预设模板 | “故障排查”模板 |

底层的消息格式基于 **JSON-RPC 2.0**，你可能在其他系统中见过。

### 3.4 两种传输方式

| 传输方式 | 工作方式 | 适合场景 |
|---|---|---|
| **stdio** | Host 把 Server 当作子进程启动，通过标准输入输出通信 | 本地工具，个人使用 |
| **Streamable HTTP** | Server 作为独立的 HTTP 服务运行 | 远程部署，多人共享 |

stdio 最简单，但有个坑：**stdout 是协议通道**，你在 Server 代码里随手 `print()` 一下，就会破坏协议消息。日志要写到 stderr 或文件里。

## 4. 需求说明

### 必做

1. **用官方 Python SDK 写 MCP Server**，至少提供：
   - **Tools**：P03 的 5 个只读运维工具（复用原来的实现和安全校验）+ P04 的 `search_docs(query, k)`
   - **Resource**：runbook 文档，比如用 URI `runbook://{name}` 读取某篇 runbook，再加一个列出所有 runbook 的资源
   - **Prompt**：一个“故障排查”模板，参数是故障现象，生成一段引导模型按步骤排查的提示
2. **stdio 传输**能正常工作
3. **用 MCP Inspector 调试**：能列出所有 Tools / Resources / Prompts，并能手动调用每个工具
4. **接入一个现成的 Host**：任选一个支持 MCP 的客户端（AI 编程工具、桌面聊天客户端等），配置好你的 Server，并在对话中让模型成功调用你的工具
5. **改造 P03 的 Agent，让它成为 MCP Client**：
   - 启动时连接 MCP Server，通过 `list_tools` 动态获取工具列表
   - 把 MCP 的工具定义转换成 Function Calling 需要的格式
   - 模型请求调用工具时，通过 MCP 转发给 Server 执行
   - **Agent 代码里不再写死任何工具**

### 选做

1. **Streamable HTTP 传输**：让 Server 以 HTTP 服务运行，Agent 通过网络连接
2. **鉴权**：HTTP 模式下要求客户端带 Token 才能访问
3. **工具分级**：只读工具和危险工具分开，危险工具默认不暴露，需要启动参数显式开启

### 挑战

1. **连接多个 MCP Server**：让 Agent 同时连接你的 Server 和一个社区现成的 Server（比如文件系统、数据库、Git 等），并处理工具重名的问题
2. **Docker 化**：把 HTTP 版 Server 打包成镜像，用 docker compose 和 P05 的服务一起部署
3. **读一读协议规范**：在 Inspector 里观察原始的 JSON-RPC 消息，对照官方规范理解 `initialize`、`tools/list`、`tools/call` 的结构

## 5. 架构设计

### 5.1 模块划分

```mermaid
flowchart TD
    subgraph SRV["p07_mcp_server"]
        Main["server.py：注册 Tools / Resources / Prompts"]
        Main --> OpsTools["复用 P03 tools 和 guard"]
        Main --> RAG["复用 P04 retriever"]
        Main --> RB["runbooks/ 目录"]
    end
    subgraph CLI["p07_mcp_agent"]
        Agent["agent.py：P03 的 Agent 循环"] --> Bridge["mcp_bridge.py：MCP 工具与 Function Calling 互转"]
        Bridge --> Session["MCP ClientSession"]
    end
    Session -->|"stdio 或 HTTP"| Main
```

### 5.2 建议的目录结构

```text
code/p07_mcp/
├── server/
│   ├── server.py
│   └── runbooks/          # 几篇示例 runbook（Markdown）
├── agent/
│   ├── agent.py
│   └── mcp_bridge.py
└── host_config_example.json   # 接入现成 Host 的配置示例
```

> 思考：P03 和 P04 的代码要被这里复用。现在你的目录结构支持这样复用吗？是否需要把它们整理成可导入的包？

### 5.3 关键接口

```python
# agent/mcp_bridge.py
class MCPToolBridge:
    async def connect(self, server_params) -> None:
        """建立连接，完成初始化"""

    async def openai_tools(self) -> list[dict]:
        """调用 list_tools，转换成 Function Calling 的 tools 参数格式"""

    async def call(self, name: str, arguments: dict) -> str:
        """调用 MCP 工具，把结果转成字符串，错误也转成字符串返回"""
```

## 6. 实现步骤

### 里程碑 1：Hello MCP（约 1 小时）

用 SDK 写一个只有一个工具（比如 `add(a, b)`）的 Server，用 Inspector 连接并调用。

**✅ 检查点**：在 Inspector 里看到工具的名字、描述、参数 Schema，并调用成功。注意观察：**Schema 是从函数签名自动生成的**。回想一下 P03 的挑战 1。

### 里程碑 2：迁移运维工具和知识库检索（约 3 小时）

**✅ 检查点**：Inspector 里能调用全部工具；P03 的安全测试用例在 MCP 下依然通过（比如传入 `nginx; rm -rf /` 被拒绝）。

### 里程碑 3：Resources 和 Prompts（约 2 小时）

**✅ 检查点**：Inspector 里能列出 runbook 资源、读取某一篇；能用“故障排查”模板生成提示。

### 里程碑 4：接入现成的 Host（约 1 小时）

**✅ 检查点**：在那个客户端里问“帮我看看磁盘使用情况”，模型调用了你的工具并给出回答。截图记录下来。

### 里程碑 5：改造 Agent 为 MCP Client（约 3 小时）

**✅ 检查点**：在 Server 里新增一个工具，**Agent 代码不做任何修改**，重启后就能用上这个新工具。

### 里程碑 6：选做和挑战（剩余时间）

## 7. 提示

<details>
<summary>提示 1：用 FastMCP 写 Server</summary>

官方 Python SDK（`mcp` 包）提供了 FastMCP 风格的高层接口，大致写法：

```python
from mcp.server.fastmcp import FastMCP
mcp = FastMCP("ops-tools")

@mcp.tool()
def get_disk_usage() -> str:
    """查看各分区的磁盘使用率。排查磁盘空间问题时使用。"""
    ...

if __name__ == "__main__":
    mcp.run()   # 默认 stdio
```

Resource 和 Prompt 分别用 `@mcp.resource("runbook://{name}")` 和 `@mcp.prompt()` 注册。SDK 更新较快（社区还有一个独立的 `fastmcp` 包），**导入路径和参数以你安装的版本的官方文档为准**。
</details>

<details>
<summary>提示 2：怎么启动 Inspector？</summary>

两种常见方式（以官方文档为准）：
- `npx @modelcontextprotocol/inspector`，然后在网页里填写启动 Server 的命令
- 安装了 SDK 的 CLI 扩展后，用 `mcp dev server.py` 直接启动

需要本机装有 Node.js。
</details>

<details>
<summary>提示 3：现成 Host 的配置一般长什么样？</summary>

大多数客户端用一个 JSON 配置文件描述 stdio Server，格式类似：

```json
{
  "mcpServers": {
    "ops-tools": {
      "command": "uv",
      "args": ["--directory", "/绝对路径/code/p07_mcp/server", "run", "server.py"]
    }
  }
}
```

注意用**绝对路径**，因为 Host 启动子进程时的工作目录不一定是你以为的那个。具体的文件位置和字段，查你所用客户端的文档。
</details>

<details>
<summary>提示 4：MCP Client 的基本写法</summary>

```python
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

params = StdioServerParameters(command="uv", args=["run", "server.py"])
async with stdio_client(params) as (read, write):
    async with ClientSession(read, write) as session:
        await session.initialize()
        tools = await session.list_tools()
        result = await session.call_tool("get_disk_usage", {})
```

每个工具对象有 `name`、`description`、`inputSchema`。转换成 Function Calling 格式时，`inputSchema` 正好对应 `parameters`。

P03 的 Agent 是同步的，而 MCP SDK 是异步的。你需要决定：把 Agent 改成异步，还是在边界处做同步/异步转换？
</details>

<details>
<summary>提示 5：工具调用的结果怎么处理？</summary>

`call_tool` 返回的结果里有一个 `content` 列表，元素可能是文本、图片等不同类型；还有一个 `isError` 标记。把文本内容拼起来交给模型即可。工具执行出错时，也要把错误信息交给模型，而不是让 Agent 崩溃，这和 P03 的原则一样。
</details>

## 8. 常见坑

| 现象 | 原因 |
|---|---|
| Host 连不上 Server，或者报协议解析错误 | Server 代码里有 `print()` 输出到了 stdout，破坏了 stdio 协议 |
| Host 里看不到你的工具 | 配置文件路径或格式不对；用了相对路径；改完配置没重启 Host |
| Inspector 里能用，Host 里调用失败 | Host 启动子进程时的环境变量、工作目录和你手动运行时不同（比如读不到 `.env`） |
| 模型不调用你的工具 | 工具的 docstring（也就是 description）写得太简单 |
| Agent 卡住不动 | 异步代码里调用了同步阻塞的函数；或者连接上下文提前退出了 |
| 工具重名 | 连接多个 Server 时没有加前缀区分 |

## 9. 验收标准

- [ ] 所有“必做”需求完成
- [ ] 有在现成 Host 里调用你的工具的截图
- [ ] Agent 代码里没有写死任何工具；在 Server 端新增工具后，Agent 不改代码就能用
- [ ] P03 的安全测试在 MCP 版本中仍然通过
- [ ] 能用自己的话解释：**MCP 和 Function Calling 有什么区别，又是怎么配合的**
- [ ] 能说出 Tools、Resources、Prompts 各自适合什么用途
- [ ] 在 `LEARNING_LOG.md` 里写了复盘

## 10. 扩展思考

1. 你在网上找到一个“很好用”的社区 MCP Server，直接装到自己电脑上使用，有什么风险？（提示：它以你的用户权限运行；它的工具描述也会被模型读到）
2. 一个 MCP Server 提供给全公司使用时，怎么做到“不同的人能用的工具不一样”？
3. 什么样的功能适合做成 Tool，什么样的适合做成 Resource？“查看 nginx 配置文件”应该是哪一种？
4. MCP 让工具的接入变得很容易。但工具越多，模型越容易选错。你会怎么设计，才能既提供丰富的工具，又不让模型“挑花眼”？
5. 有了 MCP，P05 里的 HTTP API 还有存在的必要吗？它们分别面向什么样的调用者？

## 11. 参考资料

- [MCP 官方网站](https://modelcontextprotocol.io/)：先看 Introduction 和 Core Architecture，再看 Server 和 Client 的快速入门
- [MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk)：README 里有 FastMCP 的完整示例
- [MCP Inspector](https://github.com/modelcontextprotocol/inspector)
- [官方及社区的 MCP Server 合集](https://github.com/modelcontextprotocol/servers)：可以参考别人怎么写，也是挑战 1 的素材来源
- 《图解大模型》：书中没有涉及 MCP（这是比较新的技术），以官方文档为准

---

**完成后**：把代码路径告诉我，我来帮你 Review。

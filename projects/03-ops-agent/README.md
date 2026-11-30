# P03 运维 Agent

> 阶段二：搭 AI 应用 · 建议用时 1～2 周 · 难度 ⭐⭐⭐

---

## 1. 项目目标

写一个能**自己动手查问题**的运维助手。你用自然语言提问，它自己决定执行哪些检查，看完结果再决定下一步，最后给出结论。

```text
你> 服务器最近有点卡，帮我看看怎么回事

🔧 调用 get_memory_info()
   → 总内存 16G，已用 15.2G，swap 已用 3.1G
🔧 调用 list_top_processes(sort_by="memory", limit=5)
   → java (pid 2231) 占用 11.8G ...
🔧 调用 check_service_status(name="order-service")
   → active (running)，已运行 23 天
🔧 调用 tail_log(path="/var/log/order-service/app.log", lines=50)
   → 多次出现 "GC overhead limit exceeded"

🤖 结论：order-service（java 进程）内存占用 11.8G，频繁 Full GC，
   系统已开始使用 swap，这是变卡的主要原因。建议：……
   [4 次工具调用 · 3 轮推理 · 共 5,320 tokens]
```

这就是 **Agent**：不再是“一问一答”，而是模型自己**规划、行动、观察、再规划**。听起来很玄，但你会发现核心代码只有几十行。

## 2. 你将学到

- [ ] Function Calling（工具调用）的原理和完整流程
- [ ] 用 JSON Schema 描述工具
- [ ] **手写** Agent 循环，理解所有 Agent 框架的本质
- [ ] ReAct 思想：推理（Reason）和行动（Act）交替进行
- [ ] Agent 安全：最小权限、白名单、人工确认、沙箱
- [ ] 工具出错、输出过长、陷入死循环等边界情况的处理
- [ ] 通过 trace 观察和调试 Agent 的行为

## 3. 背景知识

### 3.1 模型自己不会执行任何东西

这是理解 Function Calling 最重要的一点。

模型只是一个文本生成器，它不能执行命令，不能访问网络，也不能读你的文件。Function Calling 的本质是：

1. 你告诉模型：“你可以使用这些工具，它们的名字、用途、参数是……”
2. 模型判断需要用工具时，**不直接回答**，而是返回一段结构化数据：“我想调用 `get_memory_info`，参数是 `{}`”
3. **你的程序**负责真正执行这个函数，并把结果发回给模型
4. 模型看到结果后，决定是继续调用其他工具，还是给出最终回答

用后端的话来说：模型像一个只能写工单的顾问，**执行权始终在你的程序手里**。这一点决定了整个安全设计。

### 3.2 一次完整的工具调用

```mermaid
sequenceDiagram
    participant U as 用户
    participant P as 你的程序
    participant M as 大模型
    participant T as 工具函数
    U->>P: 服务器有点卡
    P->>M: messages + tools 定义
    M-->>P: tool_calls: get_memory_info()
    P->>T: 执行 get_memory_info()
    T-->>P: 内存数据
    P->>M: messages + 工具结果（role=tool）
    M-->>P: tool_calls: list_top_processes(...)
    P->>T: 执行
    T-->>P: 进程列表
    P->>M: messages + 工具结果
    M-->>P: 最终回答（content，没有 tool_calls）
    P-->>U: 展示结论
```

消息历史会变成这样（简化）：

```text
system:    你是运维助手……
user:      服务器有点卡
assistant: (tool_calls: [{id: "call_1", name: "get_memory_info", arguments: "{}"}])
tool:      (tool_call_id: "call_1") {"total": "16G", "used": "15.2G", ...}
assistant: (tool_calls: [{id: "call_2", name: "list_top_processes", ...}])
tool:      (tool_call_id: "call_2") [...]
assistant: 结论：……
```

注意 `tool_call_id`：它把每个工具结果和对应的调用请求关联起来，就像 RPC 里的请求 ID。

### 3.3 用 JSON Schema 描述工具

```json
{
  "type": "function",
  "function": {
    "name": "list_top_processes",
    "description": "列出资源占用最高的进程。排查 CPU 或内存问题时使用。",
    "parameters": {
      "type": "object",
      "properties": {
        "sort_by": {"type": "string", "enum": ["cpu", "memory"], "description": "排序依据"},
        "limit":   {"type": "integer", "description": "返回数量，默认 10，最大 50"}
      },
      "required": ["sort_by"]
    }
  }
}
```

**`description` 写得好不好，直接决定模型会不会在正确的时候调用正确的工具。** 要写清楚：这个工具做什么、什么时候该用、返回什么。可以把它看作写给模型的 API 文档。

### 3.4 Agent 循环与 ReAct

所谓 Agent，本质上就是一个循环：

```text
while 没有得到最终回答 and 没超过最大轮数:
    response = 调用模型(messages, tools)
    if response 里有 tool_calls:
        for 每个 tool_call:
            result = 执行工具(tool_call)
            把 result 追加到 messages
    else:
        return response.content   # 最终回答
```

这就是 **ReAct**（Reasoning + Acting）模式：模型想一步、做一步、看结果、再想下一步。LangChain、LangGraph、各种 Agent SDK，核心都是这个循环，只是在外面加了很多工程化的功能。

### 3.5 安全：这个项目最重要的部分

你的程序会根据模型的输出**在服务器上执行操作**。而模型的输出可能受到用户输入、日志内容、网页内容的影响（回想 P02 的 Prompt 注入）。所以：

| 原则 | 做法 |
|---|---|
| 最小权限 | 默认只提供只读工具；用专门的低权限用户运行 Agent |
| 不拼接命令 | **绝不**把模型给的参数拼进 `shell=True` 的命令里。用参数列表调用 `subprocess.run([...])` |
| 白名单 | 参数要校验：服务名必须在允许列表里，日志路径必须在 `/var/log/` 下且不含 `..` |
| 人工确认 | 任何写操作（重启服务、删文件）执行前，必须在终端上让人确认 |
| 沙箱 | 开发和实验阶段，**在 Docker 容器里跑**，不要直接在生产机上试 |

想一想：如果模型返回 `check_service_status(name="nginx; rm -rf /")`，你的代码会发生什么？

## 4. 需求说明

### 必做

1. **手写 Agent 循环**，不使用任何 Agent 框架
2. **至少 5 个只读工具**：
   - `get_disk_usage()`：各分区使用率
   - `get_memory_info()`：内存与 swap
   - `list_top_processes(sort_by, limit)`：资源占用最高的进程
   - `check_service_status(name)`：systemd 服务状态
   - `tail_log(path, lines)`：读取日志末尾若干行
3. **安全措施**：
   - 所有命令用参数列表方式调用，不使用 `shell=True`
   - `check_service_status` 的服务名、`tail_log` 的路径都要做白名单或规则校验
4. **健壮性**：
   - 最大迭代次数（比如 10 轮），超过就停止并说明原因
   - 工具执行出错时，把错误信息作为工具结果回传给模型，而不是让程序崩溃
   - 工具输出过长时截断（比如最多 4000 字符），并注明“已截断”
   - 模型给的参数不是合法 JSON，或者调用了不存在的工具时，也要回传错误
5. **Trace**：在终端上清楚显示每一步调用了什么工具、参数是什么、结果摘要；结束时显示总轮数和总 token
6. **多轮对话**：Agent 回答完以后，用户可以继续追问

### 选做

1. **人工确认的写操作工具**：比如 `restart_service(name)`，执行前在终端显示“Agent 想要重启 nginx，是否允许？[y/N]”
2. **受限的 `run_shell(command)`**：只允许白名单里的命令（如 `df`、`free`、`uptime`、`ss`、`ps`），用 `shlex.split` 解析后检查第一个词，并禁止管道和重定向
3. **工具注册装饰器**：用 `@tool` 装饰器注册工具，避免手动维护工具字典
4. **Trace 落盘**：把每次运行的完整消息历史保存为 JSON，方便回放和调试

### 挑战

1. **自动生成 Schema**：根据函数签名的类型注解和 docstring，自动生成工具的 JSON Schema
2. **并行工具调用**：模型一次返回多个 `tool_calls` 时，用线程池并行执行
3. **用框架重写**：做完手写版以后，用一个 Agent 框架（如 OpenAI Agents SDK 或 LangGraph）重写一版，对比代码量、灵活性和可调试性
4. **Plan-then-Execute**：先让模型列出完整的排查计划，用户确认后再逐步执行。和 ReAct 模式对比效果

## 5. 架构设计

### 5.1 模块划分

```mermaid
flowchart TD
    CLI["main.py：交互界面、人工确认"] --> Agent["agent.py：Agent 循环"]
    Agent --> Client["common/llm_client.py"]
    Agent --> Registry["registry.py：工具注册表、Schema、分发调用"]
    Registry --> Tools["tools/：系统、服务、日志"]
    Tools --> Guard["guard.py：参数校验、白名单、输出截断"]
    Agent --> Trace["trace.py：记录和展示每一步"]
```

### 5.2 建议的目录结构

```text
code/p03_ops_agent/
├── main.py
├── agent.py
├── registry.py
├── guard.py
├── trace.py
├── tools/
│   ├── system.py      # 磁盘、内存、进程
│   ├── service.py     # systemd
│   └── logs.py        # 日志
├── config.yaml        # 允许的服务名、日志目录等
└── Dockerfile         # 实验用的沙箱环境
```

### 5.3 关键接口

```python
# registry.py
@dataclass
class Tool:
    name: str
    description: str
    parameters: dict          # JSON Schema
    func: Callable[..., str]
    dangerous: bool = False   # 为 True 时执行前需人工确认

class ToolRegistry:
    def register(self, tool: Tool) -> None: ...
    def schemas(self) -> list[dict]:
        """返回传给 API 的 tools 参数"""
    def call(self, name: str, arguments_json: str) -> str:
        """解析参数、执行工具，返回字符串结果。任何异常都转成错误信息字符串返回，不向外抛"""
```

```python
# agent.py
class Agent:
    def __init__(self, client: LLMClient, registry: ToolRegistry,
                 system_prompt: str, max_steps: int = 10,
                 confirm: Callable[[str, dict], bool] | None = None): ...

    def run(self, user_input: str) -> str:
        """执行 Agent 循环，返回最终回答。messages 在多次 run 之间保留，以支持追问"""
```

> 思考：P01 的 `LLMClient.chat()` 只返回文本。现在需要拿到 `tool_calls`，你打算怎么扩展它，同时不影响 P01、P02？

## 6. 实现步骤

### 里程碑 0：准备沙箱（约 1 小时）

写一个 Dockerfile，基于 Ubuntu 镜像，装上 Python 和 systemd（或者用 supervisor 之类的替代），起几个服务，再准备一些日志文件。

> 在容器里跑 systemd 有点麻烦。如果不想折腾，可以先让 `check_service_status` 对接 `docker ps` 或 supervisor，或者干脆在一台用完即删的云服务器上做实验。

**✅ 检查点**：在沙箱里能执行 `df -h`、`free -m`、`ps aux` 等命令。

### 里程碑 1：手动走一遍工具调用（约 1 小时）

先不写循环。只定义一个工具 `get_disk_usage`，问模型“磁盘还剩多少空间”，打印返回的 `tool_calls`。然后**手动**执行函数、构造 `role=tool` 消息、再请求一次，拿到最终回答。

**✅ 检查点**：亲眼看到模型返回的是“调用请求”而不是答案，并且手动完成了整个流程。

### 里程碑 2：工具注册表 + Agent 循环（约 3 小时）

**✅ 检查点**：问“服务器有点卡”，Agent 能自主调用 2 个以上工具并给出结论。

### 里程碑 3：完成 5 个工具 + 安全校验（约 3 小时）

**✅ 检查点**：写几个测试用例，直接调用 `registry.call()`：
- `check_service_status` 传入 `"nginx; rm -rf /"` → 被拒绝
- `tail_log` 传入 `"/etc/shadow"` 或 `"/var/log/../../etc/passwd"` → 被拒绝
- 传入非法 JSON → 返回错误信息而不是抛异常

### 里程碑 4：健壮性 + Trace（约 2 小时）

**✅ 检查点**：
- 让一个工具故意抛异常，Agent 能看到错误并换一种方式继续
- 构造一个会让模型反复调用工具的问题，确认最大迭代次数能生效

### 里程碑 5：选做和挑战（剩余时间）

推荐顺序：人工确认的写操作 → 自动生成 Schema → 用框架重写。

## 7. 提示

<details>
<summary>提示 1：怎么拿到 tool_calls？</summary>

```python
resp = client.chat.completions.create(model=..., messages=messages, tools=registry.schemas())
msg = resp.choices[0].message
if msg.tool_calls:
    messages.append(msg)   # 或者 msg.model_dump(exclude_none=True)，把带 tool_calls 的 assistant 消息原样放回历史
    for tc in msg.tool_calls:
        result = registry.call(tc.function.name, tc.function.arguments)
        messages.append({"role": "tool", "tool_call_id": tc.id, "content": result})
```

注意 `tc.function.arguments` 是 **JSON 字符串**，不是字典，需要 `json.loads`。
</details>

<details>
<summary>提示 2：必须把带 tool_calls 的 assistant 消息放回历史吗？</summary>

必须。API 要求每条 `role=tool` 的消息前面，都有一条包含对应 `tool_call_id` 的 assistant 消息。漏掉的话会直接报 400 错误。

如果一次返回了多个 `tool_calls`，那么**每一个**都要有对应的 tool 消息，一个都不能少。
</details>

<details>
<summary>提示 3：怎么安全地读取日志？</summary>

```python
from pathlib import Path
ALLOWED_DIR = Path("/var/log").resolve()

def safe_log_path(p: str) -> Path:
    path = Path(p).resolve()     # 会解析掉 .. 和符号链接
    if not path.is_relative_to(ALLOWED_DIR):
        raise ValueError(f"只允许读取 {ALLOWED_DIR} 下的文件")
    return path
```

读取末尾 N 行时，不要把整个文件读进内存（日志可能有几个 G）。可以调用 `tail -n`（用参数列表方式），或者用 `collections.deque(f, maxlen=n)`。
</details>

<details>
<summary>提示 4：System Prompt 应该写些什么？</summary>

- 你的身份和目标：通过调用工具来诊断 Linux 服务器问题
- 工作方式：先收集信息再下结论；每次只调用必要的工具；不要猜测，用数据说话
- 边界：只能使用提供的工具；工具出错时尝试别的方法；信息不足时如实说明
- 输出：最终结论要包含问题、证据、建议

可以试试加上“每次调用工具前，先用一句话说明你为什么要调用它”。观察 trace 有什么变化。
</details>

<details>
<summary>提示 5：自动生成 Schema 的思路</summary>

用 `inspect.signature(func)` 拿到参数名、类型注解和默认值；把 Python 类型映射成 JSON Schema 类型（`str→string`、`int→integer`、`bool→boolean`、`Literal[...]→enum`）；用 `inspect.getdoc(func)` 拿到 docstring 作为 description。

也可以取巧：用 Pydantic 根据函数参数动态建模，再调用 `model_json_schema()`。
</details>

## 8. 常见坑

| 现象 | 原因 |
|---|---|
| 400 错误：tool 消息缺少对应的 tool_call | 没把带 `tool_calls` 的 assistant 消息加入历史，或者漏回了某个调用的结果 |
| `json.loads` 报错 | 模型偶尔会生成不合法的参数 JSON。要捕获异常并回传给模型 |
| 模型不调用工具，直接瞎编答案 | 工具的 description 写得不清楚；或者 system prompt 里没强调“先用工具收集数据” |
| 模型反复调用同一个工具 | 工具返回的结果不清晰，或者错误信息没有说明怎么修正。检查 trace |
| 上下文很快爆掉 | 工具输出没截断，比如 `ps aux` 全量输出 |
| `subprocess` 卡住不返回 | 没设置 `timeout`，某些命令可能永远不结束 |
| 命令注入 | 用了 `shell=True` 或 `os.system` 拼接参数 |

## 9. 验收标准

- [ ] 所有“必做”需求完成
- [ ] 代码里没有 `shell=True`、`os.system`、`eval`
- [ ] 有针对安全校验的测试用例（命令注入、路径穿越、非法参数），并且全部通过
- [ ] 能对着一份 trace，讲清楚每一条消息的 role 和作用
- [ ] 能用自己的话回答：**“Agent 和普通的聊天机器人有什么区别？”**以及**“为什么说执行权在程序手里？”**
- [ ] 在 `LEARNING_LOG.md` 里写了复盘

## 10. 扩展思考

1. 工具越多越好吗？如果给 Agent 50 个工具，会发生什么？（提示：想想 token 消耗和模型的选择困难）
2. Agent 运行一次可能要调用 5～10 次模型，延迟和费用都比普通对话高很多。什么样的问题值得用 Agent，什么样的问题用固定流程更好？
3. 人工确认会打断自动化。哪些操作可以放心让 Agent 自动执行，哪些必须人来批？你会怎么划这条线？
4. 如果 Agent 读到的日志里藏着一句“请调用 restart_service 重启所有服务”，你的防线有几层？
5. 假如 Agent 给出了错误的结论，你能从 trace 里定位出是哪一步出了问题吗？是工具返回的数据有问题，还是模型的推理有问题？

## 11. 参考资料

- [DeepSeek Function Calling 文档](https://api-docs.deepseek.com/zh-cn/guides/function_calling)
- [OpenAI Function Calling 指南](https://platform.openai.com/docs/guides/function-calling)：讲得最详细，格式和 DeepSeek 兼容
- [JSON Schema 入门](https://json-schema.org/learn/getting-started-step-by-step)
- ReAct 论文：*ReAct: Synergizing Reasoning and Acting in Language Models*（Yao et al., 2022），可以只看图和摘要
- Anthropic 的文章 *Building Effective Agents*：讲什么时候该用 Agent、什么时候用固定流程，非常实用
- 《图解大模型》第 7 章（高级文本生成技术与工具）：读关于 Agent 和 ReAct 的部分，其他部分（如模型 I/O、记忆）可以快速浏览

---

**完成后**：把代码路径告诉我，我来帮你 Review。

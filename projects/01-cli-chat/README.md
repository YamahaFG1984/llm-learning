# P01 命令行聊天机器人

> 阶段一：会用 API · 建议用时 1 周 · 难度 ⭐

---

## 1. 项目目标

用 Python 写一个在终端里运行的聊天程序，效果类似精简版的 ChatGPT：

```text
$ uv run chat.py
🤖 你好！有什么可以帮你？（输入 /help 查看命令）
你> 用一句话解释什么是 Docker
🤖 Docker 是一种把应用和它的运行环境一起打包成“集装箱”的技术……
   [tokens: 输入 32 / 输出 58 · 耗时 1.8s]
你> 那它和虚拟机有什么区别？
🤖 ……（能记住上一轮聊的是 Docker）
```

这个项目本身不难，但它是后面所有项目的地基。**做完以后，你会发现大模型 API 其实就是一个普通的 HTTP 接口**，它的神秘感会消失一大半。

## 2. 你将学到

- [ ] 大模型 API 的请求和响应结构（`messages`、`role`、`choices`、`usage`）
- [ ] **大模型本身没有记忆**：多轮对话是靠客户端每次把历史消息全部发过去实现的
- [ ] System Prompt 的作用
- [ ] `temperature` 等采样参数对输出的影响
- [ ] Token 是什么，为什么 API 按 token 收费，上下文窗口为什么有上限
- [ ] 流式输出（Streaming）的原理
- [ ] 工程习惯：用 `.env` 管理密钥、封装可复用的客户端、处理错误和重试

## 3. 背景知识

### 3.1 大模型 API 就是一个无状态的 HTTP 接口

用后端的话来说，调用大模型就是发一个 `POST` 请求：

```http
POST https://api.deepseek.com/chat/completions
Authorization: Bearer sk-xxxx
Content-Type: application/json

{
  "model": "deepseek-chat",
  "messages": [
    {"role": "system",    "content": "你是一个运维专家"},
    {"role": "user",      "content": "什么是 Docker？"}
  ],
  "temperature": 0.7
}
```

返回结果（简化后）：

```json
{
  "choices": [
    {"message": {"role": "assistant", "content": "Docker 是……"}, "finish_reason": "stop"}
  ],
  "usage": {"prompt_tokens": 20, "completion_tokens": 58, "total_tokens": 78}
}
```

三种角色：

| role | 含义 | 后端类比 |
|---|---|---|
| `system` | 设定模型的身份、规则、输出风格 | 全局配置 |
| `user` | 用户说的话 | 请求参数 |
| `assistant` | 模型之前的回复 | 历史响应 |

**关键点：这个接口是无状态的**，就像一个不带 Session 的 REST 接口。服务器不会记住你上一次问了什么。想实现多轮对话，客户端必须自己保存历史，每次请求都把**全部历史**放进 `messages` 里发过去。

```mermaid
sequenceDiagram
    participant C as 你的程序
    participant A as 大模型 API
    C->>A: [system, user1]
    A-->>C: assistant1
    Note over C: 把 assistant1 追加到历史
    C->>A: [system, user1, assistant1, user2]
    A-->>C: assistant2
    Note over C: 历史越来越长，token 越来越多
```

这也解释了两件事：
- **为什么聊得越久越贵**：每一轮都要把之前的内容重新发一遍，重新计费。
- **为什么有上下文窗口上限**：历史长到超过模型能处理的最大 token 数，就必须截断或压缩。

### 3.2 Token

Token 是模型处理文本的最小单位，可以粗略理解为“词的碎片”。大致的换算：
- 英文：1 个 token ≈ 0.75 个单词
- 中文：1 个汉字 ≈ 0.6～1 个 token（取决于模型的分词器）

模型不认识“字”，只认识 token 编号。API 返回的 `usage` 字段会告诉你这次请求用了多少 token，这就是计费依据。

> 现在只需要知道这些。Token 到底是怎么切出来的，留到 P08 原理实验室里亲手研究。

### 3.3 Temperature

模型生成文本时，每一步都是在“下一个 token 可能是什么”的概率分布里**抽样**。`temperature` 控制抽样的随机程度：

| 值 | 效果 | 适合场景 |
|---|---|---|
| 0 ～ 0.3 | 输出稳定，每次差不多 | 代码生成、数据提取、分类 |
| 0.7 ～ 1.0 | 有一定变化 | 日常对话 |
| 1.2 以上 | 天马行空，也可能胡言乱语 | 头脑风暴、写诗 |

### 3.4 流式输出

不开流式时，要等模型把整段话全部生成完才返回，长回答可能要等十几秒。开了流式（`stream=True`）以后，服务端会用 **SSE（Server-Sent Events）** 一边生成一边推送，每次推一小段。你在 ChatGPT 网页上看到的“打字机效果”就是这个原理。

SSE 你可能在后端开发中见过：一个保持打开的 HTTP 响应，服务端不断写入 `data: {...}\n\n` 格式的数据。

## 4. 需求说明

### 必做

1. **基础对话**：在终端里输入问题，得到模型的回答
2. **多轮对话**：模型能记住之前聊过的内容
3. **流式输出**：回答逐字显示，而不是等全部生成完才一次性显示
4. **System Prompt**：启动时可以通过命令行参数指定，例如 `--system "你是一个 Linux 专家"`
5. **用量统计**：每轮回答后显示本轮的输入 / 输出 token 数和耗时
6. **内置命令**：
   - `/help` 显示帮助
   - `/clear` 清空对话历史
   - `/exit` 退出
7. **配置与密钥**：API Key、Base URL、模型名从 `.env` 文件读取，不写死在代码里
8. **错误处理**：网络错误、Key 错误、限流（HTTP 429）时给出友好提示，程序不崩溃

### 选做

1. `/save <文件名>` 和 `/load <文件名>`：把对话历史保存成 JSON 文件，或从文件中恢复
2. `/temp <数值>`：在对话过程中修改 temperature
3. `/model <模型名>`：切换模型（比如在 `deepseek-chat` 和 `deepseek-reasoner` 之间切换）
4. **累计费用**：根据厂商的价格表，估算本次会话的总花费
5. **自动重试**：遇到 429 或 5xx 错误时，用指数退避（exponential backoff）自动重试
6. 用 [rich](https://github.com/Textualize/rich) 库渲染 Markdown，让代码块高亮显示

### 挑战

1. **上下文管理**：当历史消息的 token 总数超过某个阈值（比如 8000）时，自动处理。可以试两种策略：
   - 滑动窗口：丢掉最早的几轮对话（但要保留 system prompt）
   - 摘要压缩：让模型把早期对话总结成一段话，用摘要替换原来的历史
2. **多厂商切换**：同一套代码，只改 `.env` 就能在 DeepSeek、通义千问、智谱之间切换
3. **不用 SDK**：用 `httpx` 直接发 HTTP 请求，自己解析 SSE 流。做完你会对流式输出有更深的理解

## 5. 架构设计

### 5.1 模块划分

```mermaid
flowchart TD
    CLI["chat.py：命令行交互、命令解析"] --> Session["ChatSession：维护消息历史、统计用量"]
    Session --> Client["LLMClient：封装 API 调用、流式、重试"]
    Client --> API[("大模型 API")]
    Config[".env / config.py：读取配置"] --> Client
```

把职责分清楚：
- **`LLMClient`**：只负责“发请求、收响应”。它不知道什么是多轮对话。**后面的项目都会复用它**，所以放在 `code/common/` 下。
- **`ChatSession`**：负责维护 `messages` 列表、追加消息、清空、保存和加载、统计 token。
- **`chat.py`**：负责和用户交互，解析 `/` 开头的命令。

### 5.2 建议的目录结构

```text
code/
├── pyproject.toml
├── .env                  # 不要提交到 git！
├── .env.example          # 提交一份示例，写明需要哪些变量
├── .gitignore
├── common/
│   ├── __init__.py
│   ├── config.py         # 读取 .env
│   └── llm_client.py     # LLMClient
└── p01_cli_chat/
    ├── session.py        # ChatSession
    └── chat.py           # 入口
```

### 5.3 关键接口（参考，可以按自己的想法调整）

```python
# common/llm_client.py
from dataclasses import dataclass
from typing import Iterator

@dataclass
class Usage:
    prompt_tokens: int
    completion_tokens: int

class LLMClient:
    def __init__(self, api_key: str, base_url: str, model: str): ...

    def chat(self, messages: list[dict], temperature: float = 0.7) -> tuple[str, Usage]:
        """非流式：返回完整回复和用量"""

    def chat_stream(self, messages: list[dict], temperature: float = 0.7) -> Iterator[str]:
        """流式：逐段 yield 文本。思考一下：流式模式下，用量信息怎么拿到？"""
```

```python
# p01_cli_chat/session.py
class ChatSession:
    def __init__(self, client: LLMClient, system_prompt: str | None = None): ...
    def ask(self, user_input: str) -> Iterator[str]: ...   # 发送并流式返回，结束后把回复存进历史
    def clear(self) -> None: ...
    def save(self, path: str) -> None: ...
    def load(self, path: str) -> None: ...
```

## 6. 实现步骤

### 里程碑 0：环境准备（约 1 小时）

1. 安装 uv：`curl -LsSf https://astral.sh/uv/install.sh | sh`
2. 在 `code/` 目录下初始化项目：`uv init`，然后添加依赖：`uv add openai python-dotenv rich`
3. 到 [DeepSeek 开放平台](https://platform.deepseek.com/) 注册账号、充值少量金额、创建 API Key
4. 创建 `.env` 和 `.gitignore`

**✅ 检查点**：`git status` 里看不到 `.env` 文件。

### 里程碑 1：Hello LLM（约 1 小时）

写一个不超过 15 行的脚本：发一句“你好”，打印模型的回复和 `usage`。

**✅ 检查点**：能打印出回复。然后用 `print(response)` 把完整的响应对象打出来，**仔细看每个字段**，对照第 3.1 节理解它们的含义。

### 里程碑 2：封装 LLMClient + 单轮对话循环（约 2 小时）

写一个 `while True` 循环，读取用户输入并调用模型。这一步先**不保存历史**。

**✅ 检查点**：先说“我叫小王”，再问“我叫什么？”。模型答不上来。**亲眼看到大模型没有记忆**，这一步很重要。

### 里程碑 3：多轮对话 + System Prompt（约 2 小时）

实现 `ChatSession`，维护消息历史。

**✅ 检查点**：
- 再做一次“我叫小王”的测试，这次模型应该能记住
- 设置 system prompt 为“你是一只猫，每句话都以‘喵’结尾”，看看效果

### 里程碑 4：流式输出 + 用量统计（约 2 小时）

**✅ 检查点**：回答逐字出现；每轮结束后显示 token 数和耗时。再观察一下：**随着对话轮数增加，每轮的输入 token 数是怎么变化的？**

### 里程碑 5：命令、配置、错误处理（约 2 小时）

**✅ 检查点**：
- 故意把 API Key 改错，程序给出友好提示，不会打印出一大堆堆栈信息
- 断网后发一条消息，程序不会崩溃

### 里程碑 6：选做和挑战（剩余时间）

挑你感兴趣的做。**推荐优先做“挑战 1：上下文管理”**，它是后面很多项目都会碰到的问题。

## 7. 提示

> 先自己尝试，卡住 15～30 分钟以后再展开。

<details>
<summary>提示 1：DeepSeek 怎么用 openai SDK 调用？</summary>

DeepSeek 兼容 OpenAI 的接口格式，只需要改 `base_url`：

```python
from openai import OpenAI
client = OpenAI(api_key="sk-...", base_url="https://api.deepseek.com")
resp = client.chat.completions.create(
    model="deepseek-chat",
    messages=[{"role": "user", "content": "你好"}],
)
print(resp.choices[0].message.content)
print(resp.usage)
```

通义千问的 base_url 是 `https://dashscope.aliyuncs.com/compatible-mode/v1`，智谱的是 `https://open.bigmodel.cn/api/paas/v4/`。以官方文档为准。
</details>

<details>
<summary>提示 2：流式输出怎么写？</summary>

```python
stream = client.chat.completions.create(model=..., messages=..., stream=True)
for chunk in stream:
    delta = chunk.choices[0].delta.content
    if delta:
        print(delta, end="", flush=True)
```

注意 `flush=True`，否则终端可能会缓冲输出，看不到逐字效果。

另外，流式模式下最后要把每段 `delta` 拼起来，得到完整回复，再存进历史。
</details>

<details>
<summary>提示 3：流式模式下怎么拿到 token 用量？</summary>

在请求里加上 `stream_options={"include_usage": True}`。这样流的**最后一个 chunk** 会带上 `usage` 字段，而且这个 chunk 的 `choices` 是空列表。所以要注意：直接访问 `chunk.choices[0]` 会报 `IndexError`。

如果某个厂商不支持这个参数，可以退而求其次，用 `tiktoken` 估算（注意它是 OpenAI 的分词器，对其他模型只是近似值）。
</details>

<details>
<summary>提示 4：生成器里怎么在流结束后执行“存历史”的逻辑？</summary>

`ChatSession.ask()` 可以写成生成器：

```python
def ask(self, user_input):
    self.messages.append({"role": "user", "content": user_input})
    parts = []
    for piece in self.client.chat_stream(self.messages):
        parts.append(piece)
        yield piece
    self.messages.append({"role": "assistant", "content": "".join(parts)})
```

思考：如果流式输出进行到一半时网络断了，会发生什么？`messages` 会处于什么状态？下一轮对话会出问题吗？应该怎么处理？
</details>

<details>
<summary>提示 5：需要捕获哪些异常？</summary>

openai SDK 定义了一组异常类：`openai.AuthenticationError`（401）、`openai.RateLimitError`（429）、`openai.APIConnectionError`（网络问题）、`openai.APIStatusError`（其他 HTTP 错误）。查看 SDK 源码或文档了解它们的继承关系。

另外，SDK 本身有 `max_retries` 参数（默认会重试 2 次）。如果你要自己实现重试，记得先把它设为 0，否则会重试两层。
</details>

<details>
<summary>提示 6：摘要压缩的思路</summary>

1. 每轮对话结束后，计算 `messages` 的 token 总数（用上一次请求返回的 `prompt_tokens + completion_tokens` 就是一个很好的近似值）
2. 超过阈值后，取出最早的 N 轮对话，另外调用一次模型：“请把以下对话总结成 200 字以内的要点”
3. 把这 N 轮替换成一条消息，例如 `{"role": "system", "content": "之前对话的摘要：……"}`
4. 思考：哪些信息在摘要中容易丢失？用户的名字？具体的数字？
</details>

## 8. 常见坑

| 现象 | 原因 |
|---|---|
| 流式输出时终端上看不到逐字效果 | `print` 没加 `flush=True` |
| 模型记不住之前的对话 | 忘了把 assistant 的回复追加到 `messages` |
| 存进历史的回复是空的 | 流式模式下没有把各段 `delta` 拼起来 |
| `IndexError: list index out of range` | 开了 `include_usage` 后，最后一个 chunk 的 `choices` 是空的 |
| API Key 被提交到了 GitHub | `.gitignore` 没配好。**一旦泄露，请立刻到控制台作废这个 Key** |
| 用 `deepseek-reasoner` 时报错 | 推理模型对参数有限制（比如可能不支持 `temperature`），而且返回的“思考过程”在单独的字段里。查阅官方文档 |

## 9. 验收标准

- [ ] 所有“必做”需求完成
- [ ] 代码里没有硬编码的 API Key，`.env` 没有被 git 跟踪
- [ ] `LLMClient` 放在 `common/` 下，和 P01 的业务代码解耦，能被后续项目直接复用
- [ ] 能对照真实的 API 响应，口头讲清楚 `messages`、`choices`、`finish_reason`、`usage` 的含义
- [ ] 能用自己的话回答：**“大模型是怎么记住上下文的？”**
- [ ] 做过实验：同一个问题，分别用 temperature 0 和 1.5 各问 3 次，记录观察到的差异
- [ ] 在 `LEARNING_LOG.md` 里写了复盘

## 10. 扩展思考

这些问题没有标准答案，想清楚了可以写进学习日志，也可以来找我讨论。

1. 既然每轮都要把全部历史发过去，ChatGPT 这样的产品是怎么支持很长的对话的？你能想到几种方案？
2. `finish_reason` 除了 `stop`，还可能是 `length`。什么情况下会出现 `length`？你的程序应该怎么处理？
3. 把 temperature 设为 0，同样的问题问 5 次，结果是不是**完全**一样？如果不完全一样，你觉得可能是什么原因？
4. 有些厂商提供“上下文缓存”（Context Caching），对重复的输入前缀按更低的价格计费。结合 3.1 节的内容，想想为什么这个功能对多轮对话特别有用？怎样组织 `messages` 才能更容易命中缓存？
5. 如果要把这个命令行工具改成一个**多用户的 Web 服务**，对话历史应该存在哪里？要考虑哪些问题？（这正是 P05 要做的）

## 11. 参考资料

- [DeepSeek API 文档](https://api-docs.deepseek.com/zh-cn/)：重点看“对话补全”“多轮对话”“错误码”
- [openai-python SDK](https://github.com/openai/openai-python)：README 里有流式、错误处理、重试的示例
- [OpenAI Tokenizer 在线工具](https://platform.openai.com/tokenizer)：输入一段中文，直观感受 token 是怎么切的
- 《图解大模型》第 1 章（大语言模型简介）：这次可以只读“大模型能做什么”的部分，跳过原理

---

**完成后**：把代码路径告诉我，我来帮你 Review。

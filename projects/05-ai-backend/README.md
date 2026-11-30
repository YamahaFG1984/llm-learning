# P05 AI 后端服务化

> 阶段二：搭 AI 应用 · 建议用时 1～2 周 · 难度 ⭐⭐⭐

---

## 1. 项目目标

把 P01 的聊天和 P04 的 RAG 包装成一个**能上线的 HTTP 服务**：多用户、能鉴权、有限流、会计费、能部署。

```text
$ curl -N http://localhost:8000/v1/conversations/42/messages \
    -H "Authorization: Bearer user-key-xxx" \
    -H "Content-Type: application/json" \
    -d '{"content": "nginx 怎么配置健康检查？", "use_kb": true}'

event: delta
data: {"text": "nginx 开源版"}

event: delta
data: {"text": "本身只支持被动健康检查……"}

event: done
data: {"message_id": 318, "usage": {"prompt_tokens": 1820, "completion_tokens": 260}, "cost_cny": 0.0031}
```

这是你最熟悉的领域。所以这个项目的重点不是“怎么写 Web 服务”，而是：**AI 服务和普通的 CRUD 服务到底有哪些不一样？**

## 2. 你将学到

- [ ] AI 服务的特殊性：慢、流式、按量计费、上游不稳定、输出不确定
- [ ] FastAPI + 异步 OpenAI 客户端，为什么一定要用异步
- [ ] 用 SSE 把模型的流式输出转发给前端
- [ ] 会话和消息的持久化设计
- [ ] 两个维度的限流：请求数和 token 数
- [ ] 按用户统计用量和费用
- [ ] 客户端断开时取消上游请求、流式中途出错的处理
- [ ] Docker 化部署与压测

## 3. 背景知识

### 3.1 AI 服务和 CRUD 服务的区别

| 维度 | 普通 CRUD 接口 | 大模型接口 |
|---|---|---|
| 响应时间 | 几十毫秒 | 几秒到几十秒 |
| 响应方式 | 一次性返回 | 流式，一点点返回 |
| 成本 | 几乎可以忽略 | **每个请求都花钱**，而且和输入输出长度成正比 |
| 依赖 | 自己的数据库 | 第三方 API：会限流、会超时、偶尔会挂 |
| 结果 | 确定的 | 不确定的，同样的请求可能返回不同结果 |

这几个差异带来了一连串工程问题：
- 请求慢 → 必须用异步，否则几个请求就把 worker 占满了
- 流式 → 网关、反向代理不能缓冲响应；中途出错时 HTTP 状态码早就发出去了
- 花钱 → 必须鉴权、限流、计量，否则一个脚本就能把你的额度刷光
- 依赖不稳定 → 超时、重试、降级、多上游切换

### 3.2 为什么必须用异步

一个请求要等模型 10 秒。如果用同步阻塞的写法，这 10 秒里这个 worker 什么都干不了。

在 FastAPI 里有个常见的陷阱：**在 `async def` 路由里调用同步的 `OpenAI` 客户端**。这会阻塞整个事件循环，所有请求都会被卡住，比纯同步还糟糕。正确做法是用 `AsyncOpenAI`，并在调用时加上 `await`。

### 3.3 SSE 转发

```mermaid
sequenceDiagram
    participant B as 浏览器
    participant S as 你的服务
    participant D as 数据库
    participant L as 大模型 API
    B->>S: POST /messages
    S->>S: 鉴权、限流
    S->>D: 读取历史消息、保存用户消息
    S->>L: 流式请求
    loop 每收到一段
        L-->>S: chunk
        S-->>B: event: delta
    end
    S->>D: 保存完整回复和用量
    S-->>B: event: done
```

注意：响应头 `200 OK` 在第一个字节发出时就已经确定了。如果生成到一半上游出错，就不能再返回 500 了，只能在流里发一个 `event: error` 告诉前端。所以你需要**设计自己的事件协议**。

另外，用 nginx 做反向代理时，要关闭对这个路径的响应缓冲（`proxy_buffering off`，或者在响应头里加 `X-Accel-Buffering: no`），否则 nginx 会攒满缓冲区才往下发，流式效果就没了。这个你应该很熟。

### 3.4 Token 维度的限流

普通接口按“每分钟多少次请求”限流就够了。但大模型接口里，一个请求可能是 100 个 token，也可能是 10 万个 token，成本差了一千倍。所以还需要按 **token 数**限流，比如“每个用户每天最多 20 万 token”。

问题在于：**请求发出去之前，你并不知道它会用掉多少 token**（输出长度不确定）。常见做法是请求前按输入长度预估、检查额度，请求结束后按实际用量扣减。

## 4. 需求说明

### 必做

1. **接口**（可以按自己的风格调整）：
   - `POST /v1/conversations`：创建会话（可指定 system prompt）
   - `GET /v1/conversations`：列出当前用户的会话
   - `GET /v1/conversations/{id}/messages`：获取消息历史
   - `DELETE /v1/conversations/{id}`：删除会话
   - `POST /v1/conversations/{id}/messages`：发送消息，SSE 流式返回；`use_kb=true` 时走 P04 的 RAG
   - `GET /v1/usage`：当前用户的用量和费用统计
2. **异步**：使用 `AsyncOpenAI`，所有 I/O 都是异步的
3. **持久化**：SQLite + SQLAlchemy（或 SQLModel），至少有用户、会话、消息三张表；消息表记录每条回复的 token 用量
4. **鉴权**：每个用户一个 API Key，请求头 `Authorization: Bearer <key>`；用户只能访问自己的会话
5. **限流**：每用户每分钟请求数上限 + 每天 token 数上限，超限返回 429，并说明原因
6. **SSE 事件协议**：至少包含 `delta`、`done`（带用量）、`error` 三种事件
7. **上下文控制**：发给模型的历史消息有上限（复用 P01 挑战 1 的思路）
8. **超时**：给上游请求设置合理的超时
9. **部署**：Dockerfile + docker compose，一条命令启动

### 选做

1. **客户端断开时取消上游请求**：用户关掉页面后，服务端停止接收模型输出，不再浪费钱
2. **极简前端**：一个 HTML 页面，能选会话、发消息、看到流式输出
3. **结构化日志**：每个请求有 request_id，记录用户、耗时、首 token 延迟、token 数
4. **换成 PostgreSQL**，并引入 Alembic 管理数据库迁移
5. **压测**：用 hey 或 locust 测并发，观察服务表现

### 挑战

1. **做一个 LLM 网关**：实现 OpenAI 兼容的 `POST /v1/chat/completions`（支持 `stream`）。这样任何 OpenAI 客户端，包括你 P01 的命令行工具，只要改 `base_url` 就能接入你的网关
   - 支持配置多个上游（DeepSeek、通义），按模型名路由
   - 一个上游失败时自动切换到另一个
   - 统一计量计费
2. **语义缓存**：问题和之前的某个问题足够相似（用 P04 的 Embedding）时，直接返回缓存的答案。想一想：什么场景适合，什么场景很危险？

## 5. 架构设计

### 5.1 模块划分

```mermaid
flowchart TD
    Client["客户端：curl / 前端 / OpenAI SDK"] --> API["api/：路由层"]
    API --> Auth["deps.py：鉴权、限流"]
    API --> Svc["services/chat.py：业务逻辑"]
    Svc --> Repo["repo/：数据库访问"]
    Svc --> RAG["P04 检索器"]
    Svc --> LLM["llm.py：AsyncOpenAI 封装"]
    Repo --> DB[("SQLite / PostgreSQL")]
    Auth --> Limiter["限流存储：内存或 Redis"]
    LLM --> Up[("大模型 API")]
```

### 5.2 建议的目录结构

```text
code/p05_ai_backend/
├── app/
│   ├── main.py
│   ├── config.py
│   ├── deps.py            # 鉴权、限流依赖
│   ├── llm.py             # 异步客户端封装
│   ├── models.py          # ORM 模型
│   ├── schemas.py         # 请求和响应模型
│   ├── api/
│   │   ├── conversations.py
│   │   ├── usage.py
│   │   └── openai_compat.py   # 挑战：网关
│   ├── services/
│   │   └── chat.py
│   └── repo/
├── static/index.html      # 选做：前端
├── tests/
├── Dockerfile
└── docker-compose.yml
```

### 5.3 数据模型（参考）

```mermaid
erDiagram
    USER ||--o{ CONVERSATION : owns
    CONVERSATION ||--o{ MESSAGE : contains
    USER {
        int id
        string name
        string api_key_hash
        int daily_token_limit
    }
    CONVERSATION {
        int id
        int user_id
        string title
        string system_prompt
        datetime created_at
    }
    MESSAGE {
        int id
        int conversation_id
        string role
        text content
        int prompt_tokens
        int completion_tokens
        string model
        datetime created_at
    }
```

> 思考：API Key 为什么存哈希值而不是明文？每天的 token 用量，是每次实时从 MESSAGE 表汇总，还是单独维护一个计数？各有什么利弊？

### 5.4 关键接口

```python
# app/llm.py
class AsyncLLM:
    async def stream_chat(self, messages: list[dict], model: str) -> AsyncIterator[StreamEvent]:
        """逐段产出文本；结束时产出一个带 usage 的事件"""
```

```python
# app/services/chat.py
async def send_message(user: User, conv_id: int, content: str, use_kb: bool) -> AsyncIterator[str]:
    """完成：权限检查 → 读历史 → 可选检索 → 调用模型 → 产出 SSE 文本 → 结束后落库并记账"""
```

## 6. 实现步骤

### 里程碑 1：最小流式接口（约 2 小时）

一个不需要数据库和鉴权的 `POST /chat`，接收一句话，用 SSE 流式返回模型的回答。

**✅ 检查点**：`curl -N` 能看到逐段输出。然后同时开 5 个终端一起请求，确认它们是**同时**在输出，而不是排队一个个来。

### 里程碑 2：数据库 + 会话接口（约 3 小时）

**✅ 检查点**：创建会话 → 连续发 3 条消息 → 重启服务 → 再发一条，模型仍然记得上下文。

### 里程碑 3：鉴权 + 限流 + 计量（约 3 小时）

**✅ 检查点**：
- 用户 A 访问用户 B 的会话，返回 404（想想为什么是 404 而不是 403）
- 把 token 上限调得很低，确认超限后返回 429
- `/v1/usage` 的数字和厂商控制台上的大致吻合

### 里程碑 4：接入 RAG + 错误处理（约 2 小时）

**✅ 检查点**：
- `use_kb=true` 时，回答里带有引用来源
- 把上游 Key 改错，或者断网，前端收到 `event: error`，服务不崩溃，数据库里没有留下半截脏数据

### 里程碑 5：Docker 部署 + 压测（约 2 小时）

**✅ 检查点**：`docker compose up` 一条命令启动；压测时记录下并发数、P95 延迟和首 token 延迟。

### 里程碑 6：选做和挑战（剩余时间）

强烈推荐做“LLM 网关”挑战。它在 P06 和 P09 里都会派上用场。

## 7. 提示

<details>
<summary>提示 1：FastAPI 里怎么返回 SSE？</summary>

最简单的办法是用 `StreamingResponse` 包一个异步生成器，自己拼 SSE 格式：

```python
async def gen():
    async for piece in llm.stream_chat(...):
        yield f"event: delta\ndata: {json.dumps({'text': piece}, ensure_ascii=False)}\n\n"
    yield f"event: done\ndata: {json.dumps(meta)}\n\n"

return StreamingResponse(gen(), media_type="text/event-stream")
```

也可以用 `sse-starlette` 这个库，它帮你处理了格式和心跳。注意每条消息要以**两个换行**结尾。
</details>

<details>
<summary>提示 2：怎么检测客户端断开？</summary>

在生成器里定期检查 `await request.is_disconnected()`；或者捕获生成器被取消时抛出的 `asyncio.CancelledError`。检测到以后，关闭上游的流（OpenAI SDK 的流对象可以 `close()`），并决定已生成的部分要不要落库。

具体行为和 Starlette / uvicorn 的版本有关，要自己写测试验证：用 curl 请求，中途按 Ctrl+C，看服务端日志里上游的流是否真的停了。
</details>

<details>
<summary>提示 3：流式请求里怎么管理数据库 Session？</summary>

一个常见的坑：用 FastAPI 依赖注入拿到的数据库 Session，在 `StreamingResponse` 开始流式输出时可能已经被关闭了（取决于依赖的生命周期和 FastAPI 版本）。

稳妥的做法是：生成器内部需要写库时，自己新开一个 Session；或者在流开始之前把需要的数据都读出来，流结束后用新的 Session 写入。
</details>

<details>
<summary>提示 4：限流怎么实现？</summary>

- 单实例：内存里的字典 + 滑动窗口或令牌桶就够了
- 多实例：需要共享存储，通常用 Redis。比如 `INCR` + `EXPIRE` 实现固定窗口计数；token 额度用 `INCRBY`，按天设置过期时间

先做单实例版本，再想想换成多实例要改哪里。
</details>

<details>
<summary>提示 5：OpenAI 兼容网关的要点</summary>

- 请求体和响应体要严格符合 OpenAI 的格式，最好直接对照官方 API 文档的字段
- 流式时，每个 chunk 格式是 `data: {...}\n\n`，最后以 `data: [DONE]\n\n` 结尾（注意：这里没有 `event:` 行）
- 切换上游只能在**还没开始向客户端输出**时进行。已经输出了一半再切换，用户会看到两段拼在一起的回答
- 验证方法：用 P01 的命令行工具，把 `.env` 里的 `base_url` 改成你的网关
</details>

## 8. 常见坑

| 现象 | 原因 |
|---|---|
| 并发一高，所有请求都卡住 | 在 `async def` 里用了同步的 OpenAI 客户端或同步数据库驱动 |
| 流式输出在浏览器里一次性出现 | 反向代理缓冲了响应；或者中间件把响应体读完了才发送 |
| 数据库报 “database is locked” | SQLite 并发写入受限。确认用了异步驱动、缩短事务时间，或者换 PostgreSQL |
| 中文变成 `\u4f60\u597d` | `json.dumps` 没加 `ensure_ascii=False`（虽然这不影响前端解析） |
| 用户关掉页面后，账单还在涨 | 没有处理客户端断开 |
| 消息表里出现内容为空的 assistant 消息 | 流式中途出错，却仍然把半截回复写进了数据库 |
| 用户 A 能看到用户 B 的会话 | 查询时只按会话 ID 查，没加 `user_id` 条件 |

## 9. 验收标准

- [ ] 所有“必做”需求完成
- [ ] 5 个并发请求能同时流式输出
- [ ] 有自动化测试覆盖：鉴权、越权访问、限流、上游出错（可以 mock 掉大模型调用）
- [ ] `docker compose up` 一条命令启动
- [ ] 能讲清楚：AI 服务和 CRUD 服务在工程上的至少 4 点不同，以及你分别是怎么处理的
- [ ] 在 `LEARNING_LOG.md` 里写了复盘，附上压测数据

## 10. 扩展思考

1. 如果日活用户有 10 万，每人每天聊 20 轮，按 DeepSeek 当前价格估算一个月要花多少钱？有哪些手段可以降低成本？
2. 用户投诉“AI 回答错了”，你怎么排查？需要记录哪些数据？保存用户的对话内容又会带来哪些隐私和合规问题？
3. 模型厂商升级了模型版本，回答风格变了，用户有意见。你会怎么在架构上应对这类上游变化？
4. 语义缓存在什么情况下会返回错误的答案？（提示：“今天的告警有哪些？”）
5. 如果要支持“停止生成”按钮和“重新生成”按钮，接口和数据模型要怎么改？

## 11. 参考资料

- [FastAPI 文档](https://fastapi.tiangolo.com/zh/)：重点看异步、依赖注入、`StreamingResponse`
- [MDN：使用服务器发送事件](https://developer.mozilla.org/zh-CN/docs/Web/API/Server-sent_events/Using_server-sent_events)
- [openai-python](https://github.com/openai/openai-python)：看 `AsyncOpenAI` 和异步流式的示例
- [SQLAlchemy 2.0 异步文档](https://docs.sqlalchemy.org/en/20/orm/extensions/asyncio.html)
- 开源 LLM 网关项目，比如 LiteLLM、One API：做完挑战以后，可以看看别人是怎么设计的
- 《图解大模型》：本项目与书的内容关联不大，以工程实践为主

---

**完成后**：把代码路径告诉我，我来帮你 Review。

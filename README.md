# 后端工程师的大模型实战路线

> 写给有后端开发和 Linux 运维经验、想转向大模型应用开发的你。
> **原则：先用起来，再搞懂它；以项目驱动，不以教材驱动。**

---

## 一、整体路线

```mermaid
flowchart LR
    subgraph S1["阶段一：会用 API"]
        P01["P01 命令行聊天"] --> P02["P02 智能日志分析器"]
    end
    subgraph S2["阶段二：搭 AI 应用"]
        P03["P03 运维 Agent"] --> P04["P04 文档问答 RAG"]
        P04 --> P05["P05 AI 后端服务化"]
    end
    subgraph S3["阶段三：工程与基础设施"]
        P06["P06 本地模型部署与压测"] --> P07["P07 MCP 工具服务器"]
    end
    subgraph S4["阶段四：回头补原理"]
        P08["P08 原理实验室"]
    end
    subgraph S5["毕业项目"]
        P09["P09 智能值班助手"]
    end
    S1 --> S2 --> S3 --> S4 --> S5
```

| 编号 | 项目 | 核心知识点 | 用上你的哪些老本行 | 建议用时 |
|---|---|---|---|---|
| [P01](projects/01-cli-chat/README.md) | 命令行聊天机器人 | API 调用、messages、多轮对话、流式输出、token | Python、HTTP | 1 周 |
| [P02](projects/02-log-analyzer/README.md) | 智能日志分析器 | Prompt 工程、结构化输出、Few-shot、长文本切分 | 日志、正则、排障经验 | 1 周 |
| [P03](projects/03-ops-agent/README.md) | 运维 Agent | Function Calling、Agent 循环、工具安全 | Linux 命令、权限控制 | 1～2 周 |
| [P04](projects/04-doc-rag/README.md) | 文档问答 RAG | Embedding、向量库、切块、检索、引用溯源、评测 | 数据库、索引 | 2 周 |
| [P05](projects/05-ai-backend/README.md) | AI 后端服务化 | FastAPI、SSE 流式、会话存储、限流、成本统计 | 后端开发全套 | 1～2 周 |
| [P06](projects/06-local-llm/README.md) | 本地模型部署与压测 | Ollama / vLLM、量化、显存估算、吞吐与延迟 | Linux、Docker、性能调优 | 1 周 |
| [P07](projects/07-mcp-server/README.md) | MCP 工具服务器 | MCP 协议、Tools / Resources、与客户端集成 | 写接口、写服务 | 1 周 |
| [P08](projects/08-llm-lab/README.md) | 原理实验室 | Tokenizer、Embedding、Attention、训练一个迷你 GPT | 写代码验证想法 | 2 周 |
| [P09](projects/09-oncall-assistant/README.md) | 毕业项目：智能值班助手 | 综合前面全部内容 + 评测 + 可观测性 | 全部 | 2～3 周 |

按每周 10 小时以上的投入，整套做完大约需要 **3～4 个月**。不用赶进度，**每个项目真正做完、做透**，比一口气做完全部更重要。

---

## 二、每份项目文档的结构

每个项目的 `README.md` 都按同样的结构来写：

1. **项目目标**：做完能得到什么
2. **你将学到**：知识点清单
3. **背景知识**：只讲做这个项目必须懂的部分，尽量用后端的概念打比方
4. **需求说明**：分成 必做 / 选做 / 挑战 三档
5. **架构设计**：模块划分、数据流、目录结构建议
6. **实现步骤**：拆成几个里程碑，每个都有检查点
7. **提示**：默认折叠。**先自己想 15～30 分钟，卡住了再展开**
8. **常见坑**
9. **验收标准**：一份清单，全部打勾才算完成
10. **扩展思考**：没有标准答案的问题，用来加深理解
11. **参考资料**：包括对应的《图解大模型》章节

---

## 三、技术选型（全系列统一）

| 类别 | 选型 | 说明 |
|---|---|---|
| 语言 | Python 3.11+ | AI 生态最好 |
| 环境管理 | [uv](https://docs.astral.sh/uv/) | 比 pip + venv 快得多，类似 Node 的 npm |
| 对话模型 | DeepSeek API（主力），通义千问 / 智谱（备选） | 都兼容 OpenAI 接口格式，统一用 `openai` SDK 调用 |
| Embedding | 本地 `BAAI/bge-small-zh-v1.5`（免费），或通义 `text-embedding-v3` | DeepSeek 不提供 Embedding 接口 |
| 向量库 | Chroma（入门）→ 可选 Qdrant / pgvector | |
| Web 框架 | FastAPI | |
| 本地模型 | Ollama（CPU 也能跑）、vLLM（需要 NVIDIA 显卡） | |

> **关于框架**：前几个项目**故意不用** LangChain、LlamaIndex 这类框架，而是手写核心逻辑。
> 原因很简单：先自己写一遍，才知道框架帮你做了什么。等你理解了原理，再去用框架会顺手很多。

> **关于模型名**：大模型更新很快，文档里的模型名（如 `deepseek-chat`）以写作时为准。动手前请先查一下厂商的官方文档，确认当前可用的模型。

---

## 四、建议的工作区结构

```text
claude-chat/
├── README.md              # 本文件：总路线
├── LEARNING_LOG.md        # 你的学习日志（强烈建议坚持写）
├── projects/              # 项目文档（我写的）
│   ├── 01-cli-chat/README.md
│   └── ...
└── code/                  # 你的代码（你写的）
    ├── common/            # 跨项目复用的代码，比如 LLM 客户端封装
    ├── p01_cli_chat/
    └── ...
```

建议用 git 管理，**每完成一个里程碑就提交一次**，方便回头看自己的进步，也方便我 Review。

---

## 五、学习方法

1. **先读完整份文档再动手。** 带着“为什么要这样设计”的问题去读。
2. **提示是最后的手段。** 先查官方文档，再问大模型，实在不行再展开提示。
3. **把大模型当老师，不要当代写。** 可以问“这个报错是什么意思”“这个概念怎么理解”，但不要让它直接把整个项目写出来，否则你什么也学不到。
4. **每个项目写一段复盘**，记在 `LEARNING_LOG.md` 里：做了什么、踩了什么坑、还有什么没想明白。
5. **做完一个项目，就来找我 Review。** 告诉我代码在哪个目录，我会从正确性、工程质量、对知识点的理解三个方面给你反馈，必要时追加练习。

---

## 六、费用估算

DeepSeek 的 API 很便宜。按本系列的练习量，**前 7 个项目的 API 总花费预计在几十元人民币以内**。P08 可以只用 CPU 完成，不产生费用。

建议：
- 在厂商控制台设置**消费额度上限**
- API Key 只放在 `.env` 文件里，并把 `.env` 加进 `.gitignore`，**千万不要提交到 git**

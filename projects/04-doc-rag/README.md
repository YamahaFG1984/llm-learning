# P04 文档问答 RAG

> 阶段二：搭 AI 应用 · 建议用时 2 周 · 难度 ⭐⭐⭐

---

## 1. 项目目标

做一个“技术文档问答助手”：把一批文档喂给它，然后用自然语言提问，它根据文档内容回答，并**注明出处**。

```text
$ uv run ask.py "nginx 怎么配置 upstream 的健康检查？"

🔍 检索到 4 个相关片段（耗时 0.12s）
🤖 nginx 开源版本身只支持被动健康检查，通过 server 指令的
   max_fails 和 fail_timeout 参数实现 [1]。例如：……
   如果需要主动健康检查，可以使用 nginx Plus 的 health_check
   指令 [2]，或者第三方模块……

📚 来源：
  [1] nginx/http_upstream_module.md § server（相似度 0.82）
  [2] nginx/http_upstream_hc_module.md § health_check（相似度 0.77）
```

RAG（Retrieval-Augmented Generation，检索增强生成）是目前企业里**落地最多**的大模型应用形态。公司内部知识库、客服机器人、代码助手，背后基本都有 RAG。

## 2. 你将学到

- [ ] 为什么需要 RAG：模型不知道你的私有数据，而且知识有截止日期
- [ ] Embedding（向量化）是什么，语义检索和关键词检索有什么不同
- [ ] 向量数据库的基本用法
- [ ] 文档切块（Chunking）策略及其对效果的影响
- [ ] 怎样组装 Prompt，让模型基于资料回答、注明出处、不知道就说不知道
- [ ] **RAG 的评测**：检索好不好、回答好不好，怎样量化
- [ ] 混合检索、重排序等进阶优化手段

## 3. 背景知识

### 3.1 为什么需要 RAG

直接问 DeepSeek “我们公司的发布流程是什么”，它肯定答不上来，或者一本正经地胡编。解决办法有两种：

| 方案 | 做法 | 类比 |
|---|---|---|
| 微调 | 用你的数据重新训练模型 | 让员工去脱产培训，把知识记进脑子里 |
| RAG | 回答前先检索相关资料，和问题一起发给模型 | 开卷考试：允许员工查资料再回答 |

RAG 的优点很明显：便宜、知识可以随时更新、能注明出处、不需要 GPU。**绝大多数“让模型懂我的数据”的需求，RAG 都是首选。**

### 3.2 RAG 的两条流水线

```mermaid
flowchart LR
    subgraph Offline["离线：建索引"]
        D["文档"] --> L["加载、清洗"] --> C["切块"] --> E1["向量化"] --> V[("向量库")]
    end
    subgraph Online["在线：问答"]
        Q["用户问题"] --> E2["向量化"] --> R["检索 Top-K"]
        V --> R
        R --> P["组装 Prompt"] --> LLM["大模型生成"] --> A["带引用的回答"]
    end
```

和你熟悉的搜索系统很像：离线建索引，在线查询。区别在于，查到结果以后不是直接返回给用户，而是交给大模型**读完再组织成答案**。

### 3.3 Embedding：把文字变成坐标

Embedding 模型把一段文字转换成一个固定长度的数字数组（向量），比如 512 个浮点数。可以把它想象成文字在“语义空间”里的**坐标**：

- “服务器内存不足”和“机器 OOM 了”字面上几乎没有重合，但坐标很接近
- “服务器内存不足”和“今天天气不错”坐标离得很远

两个向量“有多近”，通常用**余弦相似度**衡量，范围大致在 -1 到 1 之间，越大越相似。现在你只需要知道这么多，P08 会亲手做实验加深理解。

| | 关键词检索（如 Elasticsearch 的 BM25） | 向量检索 |
|---|---|---|
| 原理 | 匹配相同的词 | 匹配相近的意思 |
| 擅长 | 精确术语、错误码、配置项名称 | 同义表达、口语化提问 |
| 不擅长 | 换个说法就搜不到 | 精确匹配，比如 `ERR_CONNECTION_RESET` |

两者各有长处，所以实际项目常常**混合使用**（挑战 1）。

### 3.4 向量数据库

向量数据库就是专门做“给一个向量，找出最相近的 K 个向量”的数据库。用后端的话来说，它是一种**按相似度排序的索引**。数据量小的时候，直接暴力计算所有距离也行；数据量大的时候，需要 HNSW 这类近似最近邻索引来加速。

本项目用 **Chroma**：嵌入式运行，`pip install` 就能用，像 SQLite 一样不需要单独部署服务。以后数据量大了，可以换成 Qdrant、Milvus，或者在 PostgreSQL 里装 pgvector 插件。

### 3.5 切块（Chunking）

不能把整篇文档变成一个向量：太长的文本，语义会被“平均”掉，而且检索出来塞进 Prompt 也太占地方。所以要切成小块，每块一个向量。

切块是 RAG 里**最影响效果、也最需要实验**的环节：
- 块太大：检索不精准，浪费 token
- 块太小：上下文被切断，比如“步骤 3”被切到了另一块
- 常见做法：每块 300～800 字，相邻块之间重叠 50～100 字；对 Markdown 文档，优先按标题切分

## 4. 需求说明

### 必做

1. **语料**：准备至少 50 篇（或总量 20 万字以上）的技术文档，推荐你熟悉的领域（见里程碑 0）
2. **索引构建**：`uv run index.py <文档目录>`，完成加载 → 清洗 → 切块 → 向量化 → 写入 Chroma
   - 每个块要保存元数据：来源文件、所在标题、块序号
3. **两种切块策略**：固定长度 + 重叠；按 Markdown 标题切分（标题下内容太长时再按长度切）。可以通过参数切换
4. **问答**：`uv run ask.py "问题"`，检索 Top-K（默认 5），组装 Prompt，生成回答
   - 回答里用 `[1]` `[2]` 标注引用，并在末尾列出来源
   - **检索结果不相关时，明确回答“文档中没有找到相关信息”**，不要编造
5. **调试模式**：`--debug` 时打印检索到的每个块的内容和相似度，方便分析问题
6. **评测（必做）**：
   - 手工编写至少 20 个问答对，每个包含：问题、标准答案要点、答案所在的文件
   - 计算**检索指标**：Hit@K（正确文件是否出现在前 K 个结果里）和 MRR
   - 计算**回答指标**：用 LLM-as-judge 判断回答是否正确、是否有依据
   - 用评测结果比较两种切块策略的效果

### 选做

1. **交互模式**：支持多轮追问。注意：追问时（如“那怎么配置超时？”）直接用原句检索效果会很差，想想为什么、怎么办
2. **增量索引**：根据文件哈希判断哪些文件新增、修改或删除，只处理变化的部分
3. **元数据过滤**：比如 `--source nginx`，只在 nginx 的文档里检索
4. **换一个 Embedding 模型**对比效果（比如本地 bge 和通义的 `text-embedding-v3`）

### 挑战

1. **混合检索**：BM25 和向量检索各取 Top-K，用 RRF（Reciprocal Rank Fusion）融合排序
2. **重排序（Rerank）**：先粗召回 Top-20，再用 Reranker 模型（如 `BAAI/bge-reranker-base`）精排出 Top-5
3. **查询改写**：让大模型先把用户的问题改写成更适合检索的形式，或者拆成几个子问题分别检索
4. 每做一项优化，都用评测集验证**是不是真的变好了**

## 5. 架构设计

### 5.1 模块划分

```mermaid
flowchart TD
    Index["index.py：构建索引"] --> Loader["loader.py：加载与清洗"]
    Index --> Chunker["chunker.py：切块策略"]
    Index --> Emb["embedder.py：向量化"]
    Index --> Store["store.py：Chroma 读写"]
    Ask["ask.py：问答入口"] --> Ret["retriever.py：检索"]
    Ret --> Emb
    Ret --> Store
    Ask --> Gen["generator.py：组装 Prompt 并生成"]
    Gen --> Client["common/llm_client.py"]
    Eval["eval/：评测脚本"] --> Ret
    Eval --> Gen
```

### 5.2 建议的目录结构

```text
code/p04_doc_rag/
├── index.py
├── ask.py
├── loader.py
├── chunker.py
├── embedder.py
├── store.py
├── retriever.py
├── generator.py
├── data/
│   ├── docs/          # 原始文档
│   └── chroma/        # 向量库文件（加入 .gitignore）
└── eval/
    ├── qa.jsonl       # 评测问答对
    ├── eval_retrieval.py
    └── eval_answer.py
```

### 5.3 关键接口

```python
# chunker.py
@dataclass
class Chunk:
    id: str           # 建议用 "文件路径#序号"，方便增量更新
    text: str
    source: str       # 来源文件
    heading: str      # 所在标题路径，比如 "upstream 模块 > server 指令"
    index: int

def chunk_fixed(text: str, source: str, size: int = 500, overlap: int = 80) -> list[Chunk]: ...
def chunk_markdown(text: str, source: str, max_size: int = 800) -> list[Chunk]: ...
```

```python
# embedder.py
class Embedder(Protocol):
    def embed_documents(self, texts: list[str]) -> list[list[float]]: ...
    def embed_query(self, text: str) -> list[float]: ...
```

> 思考：为什么要把 `embed_documents` 和 `embed_query` 分成两个方法？（提示：看看 bge 模型的文档关于“查询指令”的说明）

```python
# retriever.py
@dataclass
class Hit:
    chunk: Chunk
    score: float      # 相似度，越大越相似

def retrieve(query: str, k: int = 5, source: str | None = None) -> list[Hit]: ...
```

```python
# generator.py
def answer(query: str, hits: list[Hit]) -> tuple[str, list[Hit]]:
    """返回回答文本和实际被引用的来源"""
```

## 6. 实现步骤

### 里程碑 0：准备语料（约 2 小时）

几种选择：
- **开源技术文档**：很多项目的文档就是 Markdown，放在 GitHub 上，比如 Docker、Kubernetes 的中文文档。注意遵守许可证，仅用于学习
- **你自己的笔记或公司 runbook**：最有价值，但注意不要把敏感信息发到第三方 API
- **混合**：几个不同主题的文档放在一起，更能测试检索的准确性

**✅ 检查点**：`data/docs/` 里有足够的文档，并且你对其中的内容比较熟悉（这样才能写评测问题）。

### 里程碑 1：Embedding 初体验（约 1 小时）

先不碰文档。写个小脚本，用 bge 模型对 10 句话做向量化，两两计算余弦相似度，打印成矩阵。

**✅ 检查点**：意思相近的句子，相似度明显更高。顺便看看向量的维度是多少。

### 里程碑 2：最小可用的 RAG（约 3 小时）

固定长度切块 → 向量化 → 存入 Chroma → 检索 → 生成。先不管效果，跑通全流程。

**✅ 检查点**：问一个文档里明确有答案的问题，能答对，并给出来源。

### 里程碑 3：Prompt 与“不知道”（约 2 小时）

**✅ 检查点**：
- 问一个文档里没有的问题（比如“今天北京天气怎么样”），回答“没有找到”
- 回答中的引用编号和来源列表能对上

### 里程碑 4：评测体系（约 4 小时）

**这是本项目最重要的里程碑。** 写评测问答对，实现检索评测和回答评测。

**✅ 检查点**：能输出一份表格，类似：

```text
策略              Hit@1   Hit@5   MRR    回答正确率
fixed-500-80      0.55    0.80    0.64   0.75
markdown-800      0.65    0.90    0.74   0.85
```

### 里程碑 5：切块策略对比 + 调参（约 3 小时）

**✅ 检查点**：用评测数据回答：哪种切块策略更好？Top-K 取多少合适？然后挑出评测里答错的问题，用 `--debug` 分析错在哪一步。

### 里程碑 6：选做和挑战（剩余时间）

推荐顺序：混合检索 → Rerank → 查询改写。每做一项都要跑评测。

## 7. 提示

<details>
<summary>提示 1：本地 Embedding 模型怎么用？</summary>

```python
from sentence_transformers import SentenceTransformer
model = SentenceTransformer("BAAI/bge-small-zh-v1.5")
vecs = model.encode(["句子一", "句子二"], normalize_embeddings=True)
```

`normalize_embeddings=True` 会把向量长度归一化为 1，这样点积就等于余弦相似度。

如果下载 Hugging Face 模型很慢，可以设置环境变量 `HF_ENDPOINT` 使用国内镜像，或者从 ModelScope 下载。

关于查询指令：bge 的模型卡建议，在“短问题检索长段落”的场景下，可以给**查询**（而不是文档）加上指令前缀，比如 `为这个句子生成表示以用于检索相关文章：`。v1.5 版本不加也能用。你可以用评测集验证加不加有没有区别。具体以模型卡为准。
</details>

<details>
<summary>提示 2：Chroma 基本用法</summary>

```python
import chromadb
client = chromadb.PersistentClient(path="data/chroma")
col = client.get_or_create_collection("docs", metadata={"hnsw:space": "cosine"})
col.upsert(ids=[...], embeddings=[...], documents=[...], metadatas=[...])
res = col.query(query_embeddings=[qvec], n_results=5, where={"source": "nginx"})
```

注意：
- Chroma 返回的是**距离**（distance），不是相似度。使用余弦距离时，相似度 ≈ 1 - 距离
- 不同版本设置距离度量的写法可能不同，以你安装的版本的文档为准
- 你自己算好向量再传进去，就不会用到 Chroma 内置的默认 Embedding 模型
</details>

<details>
<summary>提示 3：RAG 的 Prompt 怎么写？</summary>

关键要素：
- 把检索到的片段编号后放进 Prompt，每段标明来源
- 明确要求：**只根据提供的资料回答**；引用时标注编号；资料里没有答案就直接说没有
- 资料用分隔符包起来（回想 P02 的 Prompt 注入）

还可以设置一个相似度阈值：如果最高分都低于阈值，干脆不调用大模型，直接回答“没找到”，既省钱又不会胡编。阈值多少合适？用评测集来定。
</details>

<details>
<summary>提示 4：按 Markdown 标题切分</summary>

逐行扫描，遇到 `#` 开头的行就开始新的一节，同时维护一个“标题栈”记录层级（比如 `## A` 下面的 `### B`，路径是 `A > B`）。

注意别把代码块里的 `#`（比如 shell 注释）当成标题：遇到 ``` 时切换一个“在代码块内”的标记。

把标题路径也拼进块文本的开头再做向量化，往往能提升检索效果。想想为什么。
</details>

<details>
<summary>提示 5：Hit@K、MRR 和 LLM-as-judge</summary>

- **Hit@K**：前 K 个结果里有没有正确答案所在的文件。有就记 1，没有记 0，最后取平均
- **MRR**：正确结果排在第几位，就记 1/名次（第 1 位是 1，第 2 位是 0.5……），没找到记 0，最后取平均。它比 Hit@K 更关注“排得靠不靠前”

LLM-as-judge：把问题、标准答案要点、系统的回答一起发给模型，让它按 Pydantic 定义的格式输出 `{"correct": true/false, "grounded": true/false, "reason": "..."}`。用到的正是 P02 的技能。

注意：评分模型也会出错。抽查一部分评分结果，和你自己的判断对比一下。
</details>

<details>
<summary>提示 6：多轮追问时怎么检索？</summary>

“那怎么配置超时？”这句话本身缺少主语，直接检索当然找不到。常见做法是先让大模型结合对话历史，把它改写成一个独立完整的问题（比如“nginx upstream 怎么配置超时？”），再拿改写后的问题去检索。
</details>

<details>
<summary>提示 7：BM25 和 RRF</summary>

BM25 可以用 `rank_bm25` 库。中文要先分词，可以用 `jieba`。

RRF 融合：对每个文档，`score = Σ 1 / (60 + 它在每路结果中的名次)`，按 score 排序。它只看名次，不看原始分数，所以不用担心两路分数的量纲不同。
</details>

## 8. 常见坑

| 现象 | 原因 |
|---|---|
| 检索结果完全不相关 | 文档和查询用了不同的 Embedding 模型；或者换了模型却没重建索引 |
| 相似度看起来“反了” | 把 Chroma 返回的距离当成了相似度 |
| 回答对了，但引用的编号对不上 | Prompt 里的编号和展示来源时的编号不一致 |
| 文档里明明有，却说没找到 | 切块把关键信息切断了；或者 Top-K 太小。用 `--debug` 看检索结果 |
| 模型用自己的知识回答，而不是文档内容 | Prompt 约束不够；或者检索结果不相关，模型只好“自由发挥” |
| 索引构建非常慢 | 一条一条地向量化。要**批量**调用 `encode` |
| 重复建索引后数据翻倍 | 用 `add` 而不是 `upsert`，或者块 ID 不稳定 |

## 9. 验收标准

- [ ] 所有“必做”需求完成
- [ ] 有至少 20 条评测问答对，以及两种切块策略的对比表格
- [ ] 对评测中答错的问题做过分析，能说出是“没检索到”还是“检索到了但没答好”
- [ ] 文档里没有的问题，系统能回答“没有找到”
- [ ] 能用自己的话解释：Embedding 是什么，向量检索和关键词检索有什么区别
- [ ] 能用自己的话解释：**RAG 和微调分别适合什么场景**
- [ ] 在 `LEARNING_LOG.md` 里写了复盘，附上评测数据

## 10. 扩展思考

1. 如果文档有 100 万篇，哪些环节会成为瓶颈？向量库怎么选？索引怎么更新？
2. 文档有权限控制（比如有些 runbook 只有 DBA 能看），RAG 系统应该怎么做权限过滤？在检索前过滤还是检索后过滤？
3. 表格、图片、代码块这类内容，用普通的切块方法会有什么问题？
4. 现在有些模型的上下文窗口能放下几十万字。既然可以把所有文档直接塞进去，还需要 RAG 吗？从成本、延迟、准确性三个角度想一想
5. 你的评测集只有 20 题，结果可信吗？评测集应该怎么设计，才能覆盖真实用户的提问？

## 11. 参考资料

- [Chroma 文档](https://docs.trychroma.com/)
- [sentence-transformers 文档](https://www.sbert.net/)
- [BAAI/bge-small-zh-v1.5 模型卡](https://huggingface.co/BAAI/bge-small-zh-v1.5)：看使用说明和查询指令的部分
- [FlagEmbedding（bge 系列）](https://github.com/FlagOpen/FlagEmbedding)：包括 Reranker 的用法
- 《图解大模型》第 2 章（词元和嵌入）：读“嵌入”部分，词元部分留到 P08
- 《图解大模型》第 8 章（语义搜索与 RAG）：**本项目的主要参考**。重点读稠密检索、重排序、RAG 的组成和评估；有不懂的公式可以先跳过

---

**完成后**：把代码路径告诉我，我来帮你 Review。

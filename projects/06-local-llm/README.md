# P06 本地模型部署与压测

> 阶段三：工程与基础设施 · 建议用时 1 周 · 难度 ⭐⭐⭐

---

## 1. 项目目标

在自己的机器上把开源大模型跑起来，像运维一个普通服务那样部署、监控、压测它，最后用数据回答一个实际问题：**什么任务适合用本地模型，什么任务应该交给云端 API？**

```text
$ uv run bench.py --endpoint http://localhost:11434/v1 --model qwen2.5:1.5b --concurrency 1,2,4,8

并发   请求数   TTFT P50   TTFT P95   输出速度(每请求)   总吞吐       错误
1      20       0.21s      0.35s      38.2 tok/s         38 tok/s     0
2      20       0.30s      0.62s      27.5 tok/s         55 tok/s     0
4      20       0.85s      1.90s      16.1 tok/s         64 tok/s     0
8      20       2.40s      5.10s       8.3 tok/s         66 tok/s     0
```

**必做部分只需要普通 CPU 机器就能完成**。如果你有 NVIDIA 显卡，选做部分会带你部署 vLLM。

## 2. 你将学到

- [ ] 用 Ollama 部署开源模型，并通过 OpenAI 兼容接口调用
- [ ] 参数量、量化、内存 / 显存估算
- [ ] 推理的两个阶段：Prefill 和 Decode
- [ ] 推理服务的核心指标：TTFT、输出速度、吞吐、并发
- [ ] 写一个压测脚本，产出可信的性能数据
- [ ] 用评测集比较本地模型和云端模型的质量
- [ ] （选做）vLLM、continuous batching、GPU 监控

## 3. 背景知识

### 3.1 为什么要在本地跑模型

| 理由 | 说明 |
|---|---|
| 数据不出内网 | 日志、代码、客户数据不能发给第三方，这是很多公司的硬性要求 |
| 成本可控 | 大量简单任务（分类、提取）用小模型跑，固定成本，不按量计费 |
| 离线 / 低延迟 | 不依赖外网，没有网络往返 |
| 可定制 | 可以微调，可以换模型 |

代价是：小模型能力明显弱于云端大模型，而且你要自己负责运维。

### 3.2 参数量与量化

“1.5B”指模型有 15 亿个参数。每个参数是一个数字，存储精度决定了模型文件的大小：

| 精度 | 每参数字节数 | 1.5B 模型约 | 7B 模型约 | 说明 |
|---|---|---|---|---|
| FP16 / BF16 | 2 | 3 GB | 14 GB | 原始精度 |
| INT8（如 Q8_0） | 约 1 | 1.6 GB | 7.5 GB | 质量损失很小 |
| INT4（如 Q4_K_M） | 约 0.5～0.6 | 1 GB | 4.5 GB | 最常用的折中方案 |

**量化**就是用更少的位数存储参数，类似把无损音频压成 MP3：文件小了很多，质量有一点损失。Ollama 默认下载的通常就是 4 bit 左右的量化版本，格式叫 GGUF。

**内存估算的直觉**：

```text
需要的内存 ≈ 模型权重大小 + KV Cache + 运行时开销
```

- 模型权重：参数量 × 每参数字节数，就是上表
- **KV Cache**：模型在生成过程中缓存的中间结果，用来避免重复计算。**上下文越长、并发越多，它就越大**
- 开销：通常再加 10%～20%

所以，“模型文件 4.5G，我有 8G 内存”不代表一定能跑得顺，还要看上下文长度和并发数。

### 3.3 Prefill 与 Decode

模型生成一段回答分为两个阶段：

```mermaid
flowchart LR
    In["输入 Prompt 1000 tokens"] --> Pre["Prefill：一次性并行处理全部输入"]
    Pre --> T1["第 1 个输出 token"]
    T1 --> Dec["Decode：每次只生成 1 个 token，逐个循环"]
    Dec --> Out["输出 300 tokens"]
```

- **Prefill**：处理你的输入。可以并行计算，速度较快，决定了 **TTFT**（Time To First Token，首 token 延迟）
- **Decode**：逐个生成输出。每一步都依赖上一步，只能串行，决定了**输出速度**（tokens/s）

这解释了很多现象：为什么长 Prompt 会让首字出来得更慢？为什么输出越长总耗时越久？为什么流式输出能大幅改善用户体验？

### 3.4 推理服务的指标

| 指标 | 含义 | 类比 |
|---|---|---|
| TTFT | 发出请求到收到第一个 token 的时间 | 首字节时间（TTFB） |
| 输出速度 | 单个请求每秒生成多少 token | 单连接下载速度 |
| 总吞吐 | 整个服务每秒总共生成多少 token | 服务器总带宽 |
| 并发 | 同时处理多少个请求 | 并发连接数 |

关键的权衡：**并发越高，总吞吐通常越大，但每个请求变慢，TTFT 变长。** 你的压测就是要找到这条曲线的拐点。

## 4. 需求说明

### 必做

1. **部署 Ollama**：安装，拉取 2 个不同大小的小模型（比如 0.5B～1.5B 一个、3B～4B 一个，以 Ollama 模型库当前可用的为准），确认 systemd 服务正常
2. **接入已有项目**：**只改 `.env`**，让 P01 的命令行聊天和 P02 的日志分析器跑在本地模型上
3. **资源观测**：记录每个模型加载后的内存占用，和你按 3.2 节估算的结果对比
4. **压测脚本** `bench.py`：
   - 参数：endpoint、模型名、并发级别列表、每个级别的请求数、Prompt 文件
   - 指标：TTFT（P50 / P95）、单请求输出速度、总吞吐、错误数
   - 用流式请求来测量 TTFT
   - 结果输出成表格，同时保存为 CSV
5. **对比实验**（每组都要有数据和你的结论）：
   - 小模型 vs 大一点的模型：速度差多少？
   - 短 Prompt（50 token）vs 长 Prompt（2000 token）：TTFT 差多少？
   - 不同并发：吞吐和延迟怎么变化？
6. **质量对比**：用 P02 的评测集，比较本地模型和 DeepSeek 的准确率、平均耗时、单次成本。写一段结论：“在我的场景下，什么任务适合用本地模型”

### 选做

1. **量化对比**：同一个模型分别拉取 Q4 和 Q8（或 FP16）版本，比较大小、速度、P02 评测准确率
2. **并发配置**：研究 Ollama 的并发相关环境变量（如 `OLLAMA_NUM_PARALLEL`，以官方文档为准），调整后重新压测
3. **Docker 部署**：用 Docker 运行 Ollama，把模型目录挂载出来

### 挑战（需要 NVIDIA GPU）

1. **部署 vLLM**：用官方 Docker 镜像部署一个小模型，用同一个 `bench.py` 压测，和 Ollama 对比**高并发**下的吞吐
2. **理解 continuous batching**：用压测数据解释，为什么 vLLM 在高并发下吞吐增长得更好
3. **监控**：用 `nvidia-smi` 观察显存和 GPU 利用率；把 vLLM 暴露的 Prometheus 指标接入 Prometheus + Grafana
4. **模型路由**：如果你做了 P05 的网关，给它加一个路由规则：简单任务走本地模型，复杂任务走 DeepSeek

## 5. 架构设计

### 5.1 实验结构

```mermaid
flowchart TD
    Bench["bench.py：压测"] --> E1["Ollama :11434/v1"]
    Bench --> E2["vLLM :8000/v1（选做）"]
    Bench --> E3["DeepSeek API"]
    Eval["复用 P02 的评测脚本"] --> E1
    Eval --> E3
    Bench --> CSV["results/*.csv"]
    Eval --> CSV
    CSV --> Report["REPORT.md：图表与结论"]
```

因为三者都兼容 OpenAI 接口，同一套客户端代码只需切换 `base_url` 和模型名。**这就是接口标准化的价值。**

### 5.2 建议的目录结构

```text
code/p06_local_llm/
├── bench.py
├── prompts/
│   ├── short.txt
│   └── long.txt
├── results/           # CSV 结果
├── docker-compose.yml # 选做：Ollama / vLLM
└── REPORT.md          # 实验报告：数据、图表、结论
```

### 5.3 关键接口

```python
# bench.py
@dataclass
class RequestResult:
    ttft: float               # 秒
    total_time: float
    output_tokens: int
    error: str | None

async def one_request(client: AsyncOpenAI, model: str, prompt: str, max_tokens: int) -> RequestResult:
    """发一个流式请求，记录首 token 时间、总时间、输出 token 数"""

async def run_level(client, model, prompt, concurrency: int, total: int) -> list[RequestResult]:
    """以固定并发执行 total 个请求"""

def summarize(results: list[RequestResult], wall_time: float) -> dict:
    """计算 P50 / P95 TTFT、单请求输出速度、总吞吐、错误数"""
```

## 6. 实现步骤

### 里程碑 1：Ollama 跑起来（约 1 小时）

```bash
curl -fsSL https://ollama.com/install.sh | sh
systemctl status ollama
ollama pull <模型名>
ollama run <模型名>
```

**✅ 检查点**：
- 能在终端里和模型对话
- `curl http://localhost:11434/v1/chat/completions` 能返回 OpenAI 格式的结果
- 用 `free -h` 和 `ollama ps` 看内存占用，和你的估算对比

### 里程碑 2：接入 P01、P02（约 1 小时）

**✅ 检查点**：只改 `.env` 就能切换。记下小模型和 DeepSeek 在体验上的直观差异。P02 的 JSON 输出还稳定吗？

### 里程碑 3：压测脚本（约 3 小时）

**✅ 检查点**：先用并发 1 跑一次，人工核对：TTFT 合理吗？`输出 token 数 / (总时间 - TTFT)` 算出的速度和 Ollama 日志里显示的接近吗？

### 里程碑 4：对比实验（约 3 小时）

**✅ 检查点**：完成必做的 3 组对比，每组都有数据表和一句话结论。

### 里程碑 5：质量对比 + 实验报告（约 2 小时）

**✅ 检查点**：`REPORT.md` 包含实验环境（CPU 型号、内存、模型版本）、数据、图表（选做）和结论。

### 里程碑 6：选做和挑战（剩余时间）

没有 GPU 的话，可以考虑在云平台上按小时租一台 GPU 机器做 vLLM 实验，做完立刻释放。

## 7. 提示

<details>
<summary>提示 1：用 OpenAI SDK 调用 Ollama</summary>

```python
client = OpenAI(base_url="http://localhost:11434/v1", api_key="ollama")  # key 随便填，但不能为空
```

模型名就是 `ollama list` 里显示的名字，比如 `qwen2.5:1.5b`。
</details>

<details>
<summary>提示 2：怎么测 TTFT 和输出 token 数？</summary>

```python
start = time.perf_counter()
ttft = None
async for chunk in stream:
    if ttft is None and chunk.choices and chunk.choices[0].delta.content:
        ttft = time.perf_counter() - start
```

输出 token 数：优先用 `stream_options={"include_usage": True}` 拿到的 `usage`。如果服务端不支持，数一数收到了多少个内容 chunk 作为近似（通常一个 chunk 约等于一个 token，但不保证）。

为了让对比公平，固定 `max_tokens`，并设置 `temperature=0`。
</details>

<details>
<summary>提示 3：怎么控制并发？</summary>

```python
sem = asyncio.Semaphore(concurrency)
async def limited():
    async with sem:
        return await one_request(...)
results = await asyncio.gather(*[limited() for _ in range(total)])
```

总吞吐 = 所有请求输出 token 之和 ÷ 整轮压测的墙钟时间（wall time），而不是把每个请求的速度加起来。
</details>

<details>
<summary>提示 4：压测数据为什么忽高忽低？</summary>

- **冷启动**：Ollama 会在空闲一段时间后卸载模型，第一个请求要重新加载。正式测量前先做几个预热请求
- **CPU 降频**、其他进程抢资源：压测时关掉别的程序，用 `htop` 看一眼
- 样本太少：每个级别至少 20 个请求
- 输出长度不同：固定 `max_tokens`，并选择不容易提前结束的 Prompt
</details>

<details>
<summary>提示 5：vLLM 部署思路（GPU）</summary>

使用官方镜像 `vllm/vllm-openai`，加 `--gpus all`，通过 `--model` 参数指定 Hugging Face 上的模型（比如 Qwen 系列的 Instruct 小模型），默认在 8000 端口提供 OpenAI 兼容接口。注意先确认宿主机装好了 NVIDIA 驱动和 nvidia-container-toolkit。

vLLM 默认会预先占用大部分显存（用来做 KV Cache），这是正常现象，可以通过 `--gpu-memory-utilization` 调整。具体参数以 vLLM 官方文档为准。
</details>

## 8. 常见坑

| 现象 | 原因 |
|---|---|
| 第一个请求特别慢 | 模型在加载。压测前预热 |
| 并发请求其实在排队，吞吐不涨 | Ollama 的并发配置限制了并行数；或者内存不够同时处理多个请求 |
| 小模型输出的 JSON 经常不合法 | 小模型遵循格式的能力弱。可以简化 Schema、多给示例，或者看看 Ollama 是否支持结构化输出 |
| 小模型中英文夹杂、答非所问 | 能力限制。换稍大一点的模型，或者把任务拆简单 |
| 内存爆了，被 OOM Killer 干掉 | 上下文太长或并发太高，KV Cache 撑爆了内存。查 `dmesg` |
| vLLM 启动报显存不足 | 模型太大，或者 `--max-model-len` 太长。调小上下文长度 |

## 9. 验收标准

- [ ] 所有“必做”需求完成
- [ ] P01、P02 只改配置就能在本地模型和 DeepSeek 之间切换
- [ ] `REPORT.md` 包含实验环境、3 组以上的对比数据、质量对比和结论
- [ ] 能根据参数量和量化精度，估算一个模型大约需要多少内存
- [ ] 能用自己的话解释：**Prefill 和 Decode 的区别**，以及为什么长 Prompt 会让 TTFT 变长
- [ ] 能解释：并发提高时，总吞吐和单请求速度为什么会朝相反方向变化
- [ ] 在 `LEARNING_LOG.md` 里写了复盘

## 10. 扩展思考

1. 公司要求所有日志分析必须在内网完成。根据你的实验数据，需要什么配置的机器？能支撑多少人同时使用？
2. 一台 GPU 服务器的月租和 DeepSeek API 的调用费用比较，日调用量达到多少时自建更划算？还有哪些隐性成本？
3. 量化让模型变小变快，代价是质量下降。你的评测集能测出这种下降吗？如果测不出来，是量化真的无损，还是评测集不够敏感？
4. KV Cache 随上下文长度增长。如果有大量请求共享同一段很长的 system prompt，有什么办法优化？（关键词：prefix caching）
5. 把本地模型当作一个服务来运维，你需要哪些监控指标和告警规则？

## 11. 参考资料

- [Ollama 官网与模型库](https://ollama.com/)：看模型列表、各模型的大小和量化版本
- [Ollama OpenAI 兼容说明](https://github.com/ollama/ollama/blob/main/docs/openai.md)
- [vLLM 文档](https://docs.vllm.ai/)：Quickstart、OpenAI Compatible Server、Docker 部署
- Hugging Face 博客和各类技术文章中关于 GGUF 量化格式的介绍
- 《图解大模型》第 3 章（LLM 的内部机制）：读关于“生成过程逐个 token 进行”和 KV 缓存的部分，正好对应本项目的 Prefill / Decode；其余内容留到 P08
- 《图解大模型》第 12 章（微调生成模型）：选读其中介绍量化的段落，微调部分可以跳过

---

**完成后**：把代码路径告诉我，我来帮你 Review。

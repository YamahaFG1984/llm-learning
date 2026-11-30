# P08 原理实验室

> 阶段四：回头补原理 · 建议用时 2 周 · 难度 ⭐⭐⭐⭐

---

## 1. 项目目标

前面 7 个项目里，你已经和 token、temperature、embedding、上下文窗口、KV Cache 打过很多交道了。这个项目要**打开黑盒**：用写代码、做实验的方式，弄明白它们背后到底发生了什么。

这个项目和前面不一样，它不是一个产品，而是**一组实验**。每个实验都对应你之前在项目中遇到过的现象：

| 实验 | 要回答的问题 | 呼应 |
|---|---|---|
| 1. Tokenizer | 文字是怎么变成 token 的？为什么中文和英文的 token 数不一样？ | P01 计费 |
| 2. Embedding | 向量为什么能表达“意思”？ | P04 检索 |
| 3. 下一个 token 预测 | 模型到底输出了什么？temperature 到底改变了什么？ | P01 temperature |
| 4. Attention | 模型怎么“理解”上下文？ | 全部项目 |
| 5. 训练迷你 GPT | 模型是怎么“学会”说话的？ | 全部项目 |

做完以后，**回去重读《图解大模型》**。你会发现大部分内容都能看懂了，因为书里画的每一张图，你都亲手做过对应的实验。

**全部实验在普通 CPU 上就能完成**，建议使用 Jupyter Notebook，方便边写边看结果。

## 2. 你将学到

- [ ] BPE 分词算法的原理，并亲手实现一个
- [ ] Embedding 的几何直觉
- [ ] 语言模型的本质：**给定前文，输出下一个 token 的概率分布**
- [ ] 采样策略：greedy、temperature、top-k、top-p
- [ ] Attention 机制的直觉，能用矩阵运算实现它
- [ ] Transformer 的整体结构
- [ ] 训练的本质：通过不断降低 loss，让预测越来越准
- [ ] 重新读懂《图解大模型》

## 3. 背景知识

这个项目的背景知识主要来自视频和书，因为原理类的东西，看动画比看文字直观得多。**建议先看视频，再做实验。**

### 3.1 推荐的视频（按顺序）

1. **3Blue1Brown 的神经网络系列**（B 站有官方中文字幕）：先看“深度学习”系列的前几集，建立“神经网络是什么、怎么训练”的直觉。**不需要看懂每个公式**
2. **3Blue1Brown 的 Transformer 和 Attention 章节**：同一系列的后几集，是目前讲 Attention 最直观的材料
3. **Andrej Karpathy《Intro to Large Language Models》**：一小时讲清大模型是怎么训练出来的、能做什么、有什么局限
4. **Andrej Karpathy《Let's build the GPT Tokenizer》**：实验 1 的参考
5. **Andrej Karpathy《Let's build GPT: from scratch, in code, spelled out》**：实验 5 的参考。两个小时，跟着敲代码，是整个项目里收获最大的一部分

### 3.2 一张图看懂大模型在做什么

```mermaid
flowchart LR
    T["文本：服务器内存"] --> Tok["Tokenizer：切成 token ID"]
    Tok --> Emb["Embedding：每个 ID 变成一个向量"]
    Emb --> TF["多层 Transformer：Attention 让每个位置看到上下文"]
    TF --> Head["输出层：给词表里每个 token 打分"]
    Head --> P["概率分布：不足 35%、溢出 20%、占用 15%……"]
    P --> S["采样：选出一个 token"]
    S --> Loop["追加到输入末尾，重复"]
```

**就这么多。**大模型生成的每一个字，都是在重复这个过程。你在 P01 调的 temperature，作用在“采样”这一步；P04 用的 Embedding 模型，和这里的 Embedding 是近亲；P06 里的 Prefill 和 Decode，就是第一次处理全部输入和之后的逐个循环。

### 3.3 关于数学

你会遇到矩阵乘法、softmax、梯度下降这些概念。本项目的态度是：
- **矩阵乘法**：理解成“批量计算加权求和”就够了
- **softmax**：把一组任意的分数变成加起来等于 1 的概率
- **梯度下降**：知道“根据误差，把参数往让误差变小的方向调一点”就够了，PyTorch 会自动帮你算

遇到看不懂的公式，先跳过，**用代码跑出结果，看看数字是怎么变的**，往往比盯着公式更容易理解。

## 4. 需求说明

### 必做

#### 实验 1：Tokenizer

1. 用 `tiktoken`（OpenAI 的分词器）和 Qwen 的分词器（通过 `transformers` 加载），分别对同一段**中文、英文、Python 代码、nginx 配置**进行分词：
   - 打印每个 token 对应的文本片段
   - 统计 token 数，对比两种分词器的差异
2. **从零实现一个迷你 BPE**：在一小段语料（几千字）上训练，词表大小设为 300～500，实现 `train`、`encode`、`decode`，并验证 `decode(encode(text)) == text`

#### 实验 2：Embedding

1. 用 P04 的 bge 模型，对 20～30 个句子做向量化，句子分属 3～4 个主题（比如数据库、网络、天气、美食）
2. 画出相似度矩阵的热力图
3. 用 PCA 降到 2 维画散点图，观察同主题的句子是否聚在一起

#### 实验 3：下一个 token 预测与采样

1. 在 CPU 上用 `transformers` 加载一个小模型（如 Qwen2.5-0.5B-Instruct 或同级别模型，以 Hugging Face / ModelScope 上可用的为准）
2. 输入一段话，打印下一个 token 的 **Top-10 候选及其概率**
3. **不用 `generate()`**，自己写循环逐个 token 生成，分别实现 greedy、temperature、top-k、top-p 四种采样
4. 对同一个输入，画出 temperature 为 0.5、1.0、2.0 时 Top-10 概率分布的对比图

#### 实验 4：Attention

1. 用 NumPy（或 PyTorch）手写 scaled dot-product attention，输入随机的 Q、K、V，验证输出形状正确、每一行的注意力权重之和为 1
2. 加上因果掩码（causal mask），验证每个位置只能看到它自己和之前的位置
3. 从实验 3 的小模型中取出某一层的注意力权重，对一句话画出热力图，看看哪些词在“关注”哪些词

#### 实验 5：训练迷你 GPT

1. 跟着 Karpathy 的视频，实现一个字符级的小型 Transformer
2. 在一份中文小语料上训练（比如几千首唐诗，或者你的运维笔记），控制模型规模，让它在 CPU 上能在 1 小时内训练出效果
3. 每隔若干步记录训练集和验证集的 loss，并生成一段样本
4. 画出 loss 曲线，挑出训练初期、中期、后期的生成样本放在一起对比

### 选做

1. **KV Cache 实验**：在实验 3 的手写生成循环里，对比开启和关闭 KV Cache 时，生成 200 个 token 的耗时（呼应 P06）
2. **Base 模型 vs Instruct 模型**：给同一个小模型的 Base 版和 Instruct 版输入同一个问题，比较输出差异，并查看 Instruct 模型的对话模板（chat template）长什么样
3. **调参实验**：在实验 5 里改变层数、Embedding 维度、上下文长度，观察对 loss 和生成质量的影响

### 挑战

1. **LoRA 微调**：用 `peft` 库对一个 0.5B 级别的模型做 LoRA 微调，让它学会某种固定的输出风格或格式（比如 P02 的日志报告格式）。CPU 上会很慢，可以只用少量数据、训练很少的步数来体验流程，或者租用 GPU
2. **给 BPE 加上正则预切分**：参考 GPT-2 的做法，先按规则把文本切开再做 BPE，比较效果

## 5. 架构设计

### 5.1 目录结构

```text
code/p08_llm_lab/
├── 01_tokenizer.ipynb
├── minbpe.py              # 你的 BPE 实现
├── 02_embedding.ipynb
├── 03_next_token.ipynb
├── 04_attention.ipynb
├── 05_mini_gpt/
│   ├── data/              # 训练语料
│   ├── model.py
│   ├── train.py
│   └── samples/           # 不同训练阶段的生成样本
└── NOTES.md               # 每个实验的发现和结论
```

### 5.2 关键接口

```python
# minbpe.py
class BPETokenizer:
    def train(self, text: str, vocab_size: int) -> None:
        """从 256 个字节开始，反复合并出现最多的相邻 pair，直到词表达到 vocab_size"""
    def encode(self, text: str) -> list[int]: ...
    def decode(self, ids: list[int]) -> str: ...
```

```python
# 03_next_token
def sample_next(logits: torch.Tensor, temperature: float = 1.0,
                top_k: int | None = None, top_p: float | None = None) -> int:
    """根据最后一个位置的 logits 选出下一个 token。temperature=0 时退化为 greedy"""
```

```python
# 04_attention
def attention(Q: np.ndarray, K: np.ndarray, V: np.ndarray, causal: bool = False) -> tuple[np.ndarray, np.ndarray]:
    """返回 (输出, 注意力权重)。Q/K/V 形状为 (序列长度, 维度)"""
```

## 6. 实现步骤

### 里程碑 0：看视频（约 4～6 小时，可以分散到几天）

按 3.1 节的顺序看前 3 个。

**✅ 检查点**：不看资料，在纸上画出 3.2 节那张图，并用一句话解释每个环节。

### 里程碑 1：实验 1 Tokenizer（约 4 小时）

**✅ 检查点**：
- 能解释为什么同一段中文，在不同分词器下 token 数差别很大
- 你的 BPE 通过了 `decode(encode(text)) == text` 测试，包括中文和 emoji

### 里程碑 2：实验 2 Embedding（约 2 小时）

**✅ 检查点**：散点图中同主题的句子大致聚在一起。如果有“离群”的句子，想想为什么。

### 里程碑 3：实验 3 下一个 token 预测（约 4 小时）

**✅ 检查点**：
- 你的手写生成循环在 greedy 模式下，和 `model.generate(do_sample=False)` 的输出一致
- 能指着 temperature 对比图，解释 P01 里“temperature 高了会胡言乱语”的原因

### 里程碑 4：实验 4 Attention（约 3 小时）

**✅ 检查点**：手写的 attention 输出与 `torch.nn.functional.scaled_dot_product_attention` 的结果在误差范围内一致。

### 里程碑 5：实验 5 训练迷你 GPT（约 6～8 小时）

**✅ 检查点**：loss 曲线明显下降；后期的样本能看出语料的风格（比如五言或七言的格式）。

### 里程碑 6：重读《图解大模型》（约 4～6 小时）

参考第 11 节的“重读指南”。

**✅ 检查点**：在 `NOTES.md` 里，为第 2、3 章各写一页总结。

## 7. 提示

<details>
<summary>提示 1：BPE 的核心循环</summary>

1. 把文本转成 UTF-8 字节序列，初始词表就是 0～255 这 256 个字节
2. 统计所有相邻 pair 的出现次数
3. 把出现最多的 pair 合并成一个新 token（ID 从 256 开始），在序列中替换掉
4. 记录这次合并规则，重复步骤 2～3

`encode` 时按**训练时的合并顺序**依次应用规则；`decode` 时把每个 ID 展开回字节，再按 UTF-8 解码。

为什么从字节开始而不是从字符开始？想想遇到训练时没见过的生僻字或 emoji 会怎样。
</details>

<details>
<summary>提示 2：怎么拿到下一个 token 的概率？</summary>

```python
inputs = tok(text, return_tensors="pt")
with torch.no_grad():
    logits = model(**inputs).logits      # 形状 (1, 序列长度, 词表大小)
probs = torch.softmax(logits[0, -1], dim=-1)
top = torch.topk(probs, 10)
for p, i in zip(top.values, top.indices):
    print(repr(tok.decode(i)), f"{p:.3f}")
```

对 Instruct 模型，记得先用 `tok.apply_chat_template` 把问题包装成对话格式，否则它的表现会很奇怪。这本身就是选做 2 的一个好观察点。
</details>

<details>
<summary>提示 3：temperature 和 top-p 的实现</summary>

- temperature：`logits / temperature` 之后再做 softmax。除以小于 1 的数，差距被放大，分布更“尖”；除以大于 1 的数，差距被缩小，分布更“平”
- top-p：概率从大到小排序，累加到刚超过 p 为止，只保留这些 token，重新归一化后再采样
- 从分布中采样：`torch.multinomial(probs, 1)`
</details>

<details>
<summary>提示 4：怎么拿到注意力权重？</summary>

加载模型时可能需要指定 `attn_implementation="eager"`，因为一些优化过的注意力实现不会返回权重。然后在前向计算时传入 `output_attentions=True`，返回结果里的 `attentions` 是一个元组，每层一个，形状为 `(batch, 头数, 序列长度, 序列长度)`。选一层、一个头画热力图，坐标轴标上 token 文本。具体参数以你安装的 transformers 版本为准。
</details>

<details>
<summary>提示 5：让迷你 GPT 在 CPU 上训得动</summary>

参考规模：4 层、4 个注意力头、Embedding 维度 128、上下文长度 64～128、batch size 32。这样参数量在百万级以内，CPU 上每秒能跑若干步。

先用很小的配置跑通流程，确认 loss 在下降，再逐步加大规模。如果 loss 不降，先检查数据和标签是否错位了一位（输入是第 0～n-1 个字符，标签应该是第 1～n 个字符）。
</details>

## 8. 常见坑

| 现象 | 原因 |
|---|---|
| BPE 解码出现乱码 | 一个汉字占 3 个字节，合并或解码时把它截断了。解码时用 `errors="replace"` 观察问题 |
| 手写生成和 `generate()` 的结果不一致 | 没用 chat template；或者 `generate` 有默认的采样参数，要显式设置 `do_sample=False` |
| 拿不到注意力权重，返回 `None` | 用的注意力实现不支持输出权重，见提示 4 |
| 迷你 GPT 的 loss 不降 | 学习率不合适；输入和标签没有错开一位；忘了 `optimizer.zero_grad()` |
| 迷你 GPT 只会重复同一句话 | 训练步数太少，或者语料太小导致过拟合，看看验证集 loss 是不是在上升 |
| 内存不够 | 小模型用 `torch_dtype=torch.float32` 在 CPU 上加载，0.5B 大约需要 2GB 多；关掉其他程序 |

## 9. 验收标准

- [ ] 5 个必做实验全部完成，每个都有可运行的 Notebook 或脚本
- [ ] `NOTES.md` 里每个实验都有结论，并与对应的项目现象联系起来
- [ ] 能不看资料，向别人解释大模型生成一个字的完整过程
- [ ] 能解释：temperature 和 top-p 分别在做什么
- [ ] 能解释：Attention 让模型获得了什么能力
- [ ] 能解释：训练时的 loss 衡量的是什么
- [ ] 重读了《图解大模型》第 2、3 章，并写了总结
- [ ] 在 `LEARNING_LOG.md` 里写了复盘：**和第一次读书时相比，现在有什么不同？**

## 10. 扩展思考

1. 你训练的迷你 GPT 和 DeepSeek 在原理上是一样的，差别主要在哪里？（规模、数据、训练阶段……）
2. 既然模型只是在“预测下一个 token”，为什么它看起来像是能推理？“预测下一个 token”和“理解”之间是什么关系？说说你自己的看法
3. 为什么大模型会产生“幻觉”？结合实验 3 中概率分布和采样的知识来解释
4. 分词方式会影响模型的能力吗？比如，为什么大模型有时数不清一个单词里有几个字母？
5. Instruct 模型是在 Base 模型基础上，用对话数据进一步训练出来的。结合选做 2 的观察，说说这一步给模型带来了什么

## 11. 参考资料

### 视频与代码

- 3Blue1Brown 的深度学习系列（B 站官方账号有中文字幕版）
- Andrej Karpathy 的 YouTube 频道：*Intro to Large Language Models*、*Let's build the GPT Tokenizer*、*Let's build GPT: from scratch, in code, spelled out*（B 站可以搜到搬运和字幕版）
- [karpathy/minbpe](https://github.com/karpathy/minbpe)、[karpathy/nanoGPT](https://github.com/karpathy/nanoGPT)：先自己写，卡住了再对照
- [Hugging Face Transformers 文档](https://huggingface.co/docs/transformers)

### 重读《图解大模型》指南

| 章节 | 现在怎么读 |
|---|---|
| 第 1 章 大语言模型简介 | 快速通读。大部分内容你已经有了亲身体会 |
| 第 2 章 词元和嵌入 | **精读**。对照实验 1、2，书里的图你都能找到对应的代码 |
| 第 3 章 LLM 的内部机制 | **精读**。对照实验 3、4、5，重点看 Transformer 的整体结构、Attention、生成过程和 KV 缓存 |
| 第 4、5 章 文本分类、文本聚类和主题建模 | 选读。了解“表示模型”的用法，和 P02、P04 对照 |
| 第 6 章 提示工程 | 快速通读。和 P02 的经验对照，看有没有你没用过的技巧 |
| 第 7 章 高级文本生成技术与工具 | 对照 P03 读 Agent 部分 |
| 第 8 章 语义搜索与 RAG | 对照 P04 读，重点看你还没实现的优化手段 |
| 第 9 章 多模态大模型 | 兴趣阅读 |
| 第 10、11 章 嵌入模型与分类微调 | 选读。想深入了解 Embedding 模型是怎么训练出来的再读 |
| 第 12 章 微调生成模型 | 做了 LoRA 挑战的话精读，否则了解概念即可 |

---

**完成后**：把代码路径告诉我，我来帮你 Review。

# 2. 训练数据

本节分别整理可控推理数据的合成方法，以及可用于构造连续事实流的现有语料。数据量按论文或官方仓库公开口径记录；不同资源的统计单位不同（样本、QA、Session、对话轮次或原始时长），不宜直接横向比较。

## 2.1 现有合成方式调研

现有推理数据主要通过三种方式构造：规则合成、知识图谱路径生成，以及 LLM
生成自然语言事实流。前两类更容易控制推理关系和答案，LLM
更适合生成多轮、自然的对话场景。

### 2.1.1 Rule-based：基于规则合成

先定义事实类型和关系规则，再根据规则生成事实组合及其推导结果。例如：

- A：Alice 的丈夫是 Bob。
- B：Bob 在纽约工作。
- 规则：`spouse(x,y) ∧ works_in(y,z) → spouse_works_in(x,z)`
- C：Alice 的丈夫在纽约工作。

通过改变规则链长度，可以控制推理深度；还可以生成结论成立、结论不成立和现有证据无法判断的样本。

#### RuleTaker

- 论文：Clark et al., *Transformers as Soft Reasoners over
  Language*，IJCAI 2020。
- 论文链接：[IJCAI](https://www.ijcai.org/proceedings/2020/0537.pdf)。
- 数据与代码：[官方
  GitHub](https://github.com/allenai/ruletaker)；[数据下载](https://aristo-data-public.s3-us-west-2.amazonaws.com/ruletaker/rule-reasoning-dataset-V2020.2.5.zip)。
- 数据规模：论文设置了 5
  种推理深度（D0、D≤1、D≤2、D≤3、D≤5），每种深度配置约 100,000
  条样本；每种配置按 70% / 10% / 20% 划分训练、验证和测试集。
- 数据内容：每条样本包含一个由事实和规则组成的理论（theory）、一个待判断的自然语言陈述，以及
  True / False 标签。规则库包含约 1–16 条事实和 1–9
  条规则；数据还覆盖不同关系类型及否定表达。
- 生成方式：程序随机生成事实和规则，使用逻辑推理程序计算可推出的结论，再从已推出和未推出的陈述中生成问题，并用模板转成自然语言。
- 适用点：推理规则和深度可控，适合生成确定性的 A+B→C
  基础样本。原始任务主要是判断结论是否成立，不直接提供完整自然语言证明链。

#### ProofWriter

- 论文：Tafjord et al., *ProofWriter: Generating Implications, Proofs,
  and Abductive Statements over Natural Language*，Findings of
  ACL-IJCNLP 2021。
- 论文链接：[ACL
  Anthology](https://aclanthology.org/2021.findings-acl.317/)。
- 数据：[AllenAI
  官方数据页](https://allenai.org/data/proofwriter)；[数据下载](https://aristo-data-public.s3-us-west-2.amazonaws.com/proofwriter/proofwriter-dataset-V2020.12.3.zip)。
- 代码：论文未提供一个独立的官方 ProofWriter 代码仓库；底层 RuleTaker
  理论生成代码见
  [allenai/ruletaker](https://github.com/allenai/ruletaker)。
- 数据规模：核心 D\* 数据包含 D0、D1、D2、D3、D5
  五个深度子集，每个子集约 100,000 个问题；另有 CWA（封闭世界）和
  OWA（开放世界）版本。论文还构建了 ParaRules 等扩展数据。
- 数据内容：每条样本包含事实和规则、问题、答案，以及可推出该答案的证明路径。答案包括
  True、False；OWA 设置还包含
  Unknown。证明标注保留中间结论，部分问题存在多条可行证明。
- 生成方式：以 RuleTaker
  风格的合成理论为基础，枚举可推出的结论及其证明；ProofWriter
  模型通过迭代生成一步推理结果，形成更长的结论和证明链。论文还研究了
  Abduction：给定一个无法证明的结论，寻找需要补充的事实。
- 适用点：相比 RuleTaker，ProofWriter
  更适合提供证据链、中间结论和证明深度标签，可用于检查 A、B
  是否确实能够推出 C。

### 2.1.2 Knowledge Graph-based：基于知识图谱合成

从知识图谱中抽取实体关系路径，再把路径转换为自然语言事实和问题。知识图谱通常以三元组
`(head, relation, tail)` 表示，例如 `(Alice, spouse, Bob)` 和
`(Bob, works_in, New York)`。

#### MetaQA

- 论文：*Variational Reasoning for Question Answering with Knowledge
  Graph*，AAAI 2018。

- 论文链接：[AAAI](https://ojs.aaai.org/index.php/AAAI/article/view/12057)。

- 数据与代码：[yuyuz/MetaQA](https://github.com/yuyuz/MetaQA)。

- 数据规模：Vanilla QA 共 407,513 条，分为：

  | 子集  |   Train |    Dev |   Test |    合计 |
  |-------|--------:|-------:|-------:|--------:|
  | 1-hop |  96,106 |  9,992 |  9,947 | 116,045 |
  | 2-hop | 118,980 | 14,872 | 14,872 | 148,724 |
  | 3-hop | 114,196 | 14,274 | 14,274 | 142,744 |

- 数据内容：电影领域知识图谱问答，涉及电影、演员、导演、编剧和类型等实体关系。每条
  QA 包含问题和一个或多个答案；另提供问题类型标注及背景知识库
  `kb.txt`，每行是一个 `(subject, relation, object)` 三元组。

- 生成方式：从 MovieQA 电影知识图谱中抽取关系路径，通过预定义模板生成
  1-hop、2-hop 和 3-hop 问题。2-hop 设计 21 种问题类型，3-hop 设计 15
  种问题类型，每种类型配有多个模板。另提供
  NTM（英译法再译回英文的改写版本）和 Audio（TTS
  生成的音频版本）；这些是同一批问题的不同表达形式，不应重复计为独立
  QA。

- 适用点：可以控制关系路径和推理深度，并保留图谱证据，适合构造多跳事实组合样本。领域集中在电影，迁移到个人记忆场景时需要替换实体和关系类型。

#### CLUTRR

- 论文：Sinha et al., *CLUTRR: A Diagnostic Benchmark for Inductive
  Reasoning from Text*，EMNLP 2019。
- 论文链接：[ACL Anthology](https://aclanthology.org/D19-1458/)。
- 代码与生成器：[facebookresearch/clutrr](https://github.com/facebookresearch/clutrr)。
- 数据：[Hugging Face](https://huggingface.co/datasets/CLUTRR/v1)。
- 数据规模：论文实验设置为每个推理链长度 k 使用 5,000 条训练故事、100
  条测试故事，并以 10 组随机生成的数据重复实验。CLUTRR
  是可配置的数据生成套件，不是只有一个固定规模的静态数据集。
- 数据内容：短篇人物关系故事，目标是推断故事中没有直接写出的亲属关系。例如，已知
  Alice 是 Bob 的姐姐、Bob 是 Carol 的父亲，问题要求推断 Alice 与 Carol
  的关系。样本还可以加入无关或干扰事实。
- 生成方式：先根据亲属关系规则随机生成家庭关系图，再随机选择目标关系；随后使用
  Backward Chaining
  找出能够推出目标关系的支持事实，最后通过预设模板和众包改写转成自然语言故事。还可以组合短故事，生成更长的推理链。
- 适用点：适合测试模型是否学会关系组合，而不是记住固定句式；也适合控制推理深度、加入干扰事实，并测试训练未见过的关系组合。

#### Wikidata

- 类型：持续更新的开放知识图谱，不是某一篇论文提出的 QA 数据集。
- 主页：[Wikidata](https://www.wikidata.org/)；[数据访问与下载](https://www.wikidata.org/wiki/Wikidata:Data_access)；[SPARQL
  查询](https://query.wikidata.org/)。
- 代码：没有单独的基准代码仓库；主要通过 SPARQL 服务、API 或数据 Dump
  获取。
- 数据规模：官方数据访问页面显示，Wikidata 已有超过 1.2 亿个 Items
  和超过 130 万个 Lexemes，数量持续变化。
- 数据内容与组织：以实体、属性、关系和限定信息组织结构化知识，例如人物、机构、地点、职业及其关系；部分陈述带有时间限定。
- 数据来源与生成方式：由社区持续编辑和维护，不是自动合成的 A+B→C
  问答集。
- 适用点：可抽取实体关系链，生成多跳事实和属性组合。使用前需要筛选关系，确认其是否能构成确定性推导；图谱缺少某条边不等于该事实为假。结构化数据采用
  CC0 许可。

#### ConceptNet

- 论文：Speer et al., *ConceptNet 5.5: An Open Multilingual Graph of
  General Knowledge*，AAAI 2017。
- 论文链接：[AAAI
  PDF](https://cdn.aaai.org/ojs/11164/11164-13-14692-1-2-20201228.pdf)。
- 数据与代码：[ConceptNet
  下载说明](https://github.com/commonsense/conceptnet5/wiki/Downloads)；[官方代码](https://github.com/commonsense/conceptnet5)；[主页](https://conceptnet.io/)。
- 数据规模：ConceptNet 5.5 论文报告超过 800 万个节点、2,100 万条边，覆盖
  83 种具有一定数据量的语言。
- 数据内容与组织：多语言常识知识图谱，节点表示概念，边表示
  IsA、HasA、UsedFor、CapableOf、AtLocation、HasProperty 等关系。
- 数据来源与生成方式：整合众包常识、Wiktionary、WordNet、DBpedia
  等多种知识来源，再映射到统一关系类型；不是专门为某个 QA
  任务生成的数据。
- 适用点：适合补充类别关系、属性和常识知识。但 RelatedTo
  等关联不等于逻辑蕴含，不能把所有图谱边直接当成确定性推理规则。

### 2.1.3 LLM-based：基于大模型合成

LLM 合成通常先设定人物背景和事件轨迹，再生成对话、抽取事实，并构造 Query
和答案。它能提供较自然的语言表达和长期场景，但事实一致性、时间顺序和答案泄漏需要额外检查。

#### LoCoMo 的合成流程

- 论文：Maharana et al., *Evaluating Very Long-Term Conversational
  Memory of LLM Agents*，ACL 2024。
- 论文、数据与代码链接及规模见 [2.2.1 LoCoMo](#221-locomo长期多轮对话)。

数据生成时，先为人物设定 Persona，再构建 Temporal Event Graph
规划长期事件，随后由 LLM Agent 生成多 Session
双人对话，最后由人工检查和修订。该流程可以把同一人物的相关事实分散到不同时间段，适合加工成连续事实流。

#### LifeDialBench 的合成流程

- 论文：Zheng et al., *Evaluating Memory Capability in Continuous
  Lifelog Scenario*，Findings of ACL 2026。
- 论文、数据与代码链接及规模见 [2.2.3
  LifeDialBench](#223-lifedialbench连续生活记录)。

它采用两种互补方式：EgoMem
以真实第一视角视频及其结构化摘要为依据，再生成生活对话；LifeMem
则先设定虚拟人物、社会关系和年度事件，再逐层细化为月、周、日级事件和对话。该流程同时提供真实事件锚定和可控的长期合成场景。

### 2.1.4 参数化记忆工作中的训练数据构造

除通用的规则、知识图谱和 LLM 合成方法外，近年的参数化记忆工作也提供了几种可借鉴的数据构造方式：从合成事实生成监督样本、从人物画像生成长期对话，或把普通文档转换成 Query-Target 训练数据。

#### MemReasoner：用合成任务训练隐空间多跳推理

- 论文：Das et al., *Can Memory-Augmented Language Models Generalize on Reasoning-in-a-Haystack Tasks?*，ICML 2025。
- 论文：[arXiv](https://arxiv.org/abs/2503.07903)。
- 数据与生成代码：[bAbI](https://github.com/facebookarchive/bAbI-tasks) · [RULER](https://github.com/NVIDIA/RULER) · [BABILong](https://github.com/booydar/babilong)。
- MemReasoner 官方代码：未找到公开仓库。

数据构造：
1. 使用 bAbI Task 1、Task 2 作为基础训练任务。Task 1 需要一个支持事实，Task 2 需要按顺序组合两个支持事实。
2. 使用 RULER 的 Variable Tracking（VT）构造变量链。例如 `VAR AAAAA = 16438`、`VAR BBBBB = AAAAA`，Query 要求找出值为 16438 的变量。
3. 为测试增加长文本干扰：BABILong 将 bAbI 事实插入 PG-19 书籍文本；论文还构造 BABILong-soft，在事实之间插入相似句式的干扰内容。
4. 训练时使用最终答案监督，并可选地对支持事实提供监督；论文发现，2-hop 任务中仅对 1% 训练样本提供支持事实标注，也能带来明显提升。

数据组织：
- bAbI：事实序列 + Query + Answer；Task 1 / Task 2 分别对应 1-hop / 2-hop。
- VT：变量赋值行 + Query + 变量答案；论文设置 1-hop / 2-hop，链长度为 2、4、6、8、10。
- Wikipedia：另使用约 200 万个 64-token 样本计算自编码损失。论文没有单独报告本次训练实际使用的 bAbI 和 VT 总样本条数。

对本项目的价值：可参考它把“事实链长度”和“支持事实标注比例”作为独立变量，测试模型是否真正学会多步事实整合。需要注意，MemReasoner 是模型方法论文，主要复用已有合成任务，并非发布了一个新的大规模通用训练语料。

#### Cache2LoRA：合成竞争事实和长多跳文档

- 论文：Fang et al., *Cache2LoRA: Understanding and Improving Context Internalization*，2026 年 arXiv 预印本（论文页面标注 under review）。
- 论文：[arXiv](https://arxiv.org/abs/2610.24107)。
- 代码与独立数据下载：截至本次整理，未找到作者公开的官方仓库；数据构造细节见论文 Appendix A。
- 使用的公开语料：[SQuAD](https://huggingface.co/datasets/rajpurkar/squad) · [DROP](https://huggingface.co/datasets/ucinlp/drop) · [ROPES](https://allenai.org/data/ropes) · [PwC](https://huggingface.co/datasets/sggetao/PwC)。

数据构造：
- 先使用 SQuAD、DROP、ROPES、PwC 的训练数据，按文档组织问题。
- 再构造四类合成文档：竞争事实（同一问题存在相互竞争的事实）、共享主体（同一人物或实体对应多个属性）、虚构人物传记、长多跳关系文档。
- 长多跳合成文档包含 16–26 个虚构人物，并设置 4–8 个一跳或两跳问题。
- 教师模型为同一问题生成不同回答风格，训练模型既保留事实，也能按 Query 指令组织答案。

对本项目的价值：竞争事实和共享主体适合构造易混淆的 A、B；长多跳文档适合构造跨人物、跨事实的组合推理；多种回答风格可用于减少模型只记住固定答案格式的问题。

#### Memorilla：从 Persona 生成长期对话和多事实问题

- 论文：Fallahpour et al., *Memorilla: Latent Semantic Memory for LLMs*，arXiv 2026。
- 论文：[arXiv](https://arxiv.org/abs/2610.21375)。
- 代码：[snap-stanford/memorilla](https://github.com/snap-stanford/memorilla)。
- 数据：[Memorilla-Data](https://huggingface.co/datasets/memorilla/Memorilla-Data) · [PersonalizationV4](https://huggingface.co/datasets/memorilla/PersonalizationV4)。

PersonalizationV4 的生成流程：
1. 从 Synthetic-Persona-Chat 的简短人物设定出发，扩展成约 2,400 词的人物画像，包含工作、家庭、兴趣、习惯和性格等。
2. 为每个人物生成 200 个对话场景，并生成 200 段两轮对话。人物特征通过对话行为体现，不直接把完整 Persona 提供给模型。
3. 根据人物画像生成问题。每个问题要求至少组合两条人物事实，并附参考答案、干扰选项和生成理由。
4. 按人物划分训练、验证和测试集，测试人物与训练人物不重叠。

对本项目的价值：这套流程适合构造偏好归纳和个人属性整合任务。例如，历史分别体现用户的饮食习惯和运动习惯，Query 要求模型据此推断更合适的饮食选择。它提供的是合成个人记忆数据，不是严格的真实生活记录。

#### Understanding LoRA as Knowledge Memory：比较 QA、摘要和改写监督

- 论文：Back et al., *Understanding LoRA as Knowledge Memory: An Empirical Analysis*，ICML 2026。
- 论文：[PMLR](https://proceedings.mlr.press/v306/back26a.html) · [arXiv](https://arxiv.org/abs/2603.01097)。
- 代码与数据：[GitHub](https://github.com/ahn-ml/Understanding-LoRA-as-Knowledge-Memory)。

论文比较三种由原始文档生成的训练形式：
- QA：根据文档生成问题和答案；
- Summary：将文档压缩为摘要；
- Rewrite：用另一种表达方式重写文档。

这些数据由 GPT-4.1 生成，并与直接使用原始文本的设置比较。论文发现，合成 QA 对知识内化更有效；QA、Summary 和 Rewrite 混合使用也能提供互补监督。

论文还构造了两个可控数据：
- PhoneBook：程序生成虚构姓名—电话号码配对，避免模型利用预训练知识；按 token 数切分不同规模的数据。
- PaperQA：从 15 篇近期学术论文中生成 450 个问答，分别测试事实回忆、上下文理解和逻辑结构推理。

对本项目的价值：可以比较事实流原文、Query-Target、摘要和改写等不同监督形式，判断哪种形式更适合将事实写入参数化记忆。

#### Doc-to-LoRA：从文档自动生成 Query-Response 监督

- 论文：Charakorn et al., *Doc-to-LoRA: Learning to Instantly Internalize Contexts*，ICML 2026。
- 论文：[PMLR](https://proceedings.mlr.press/v306/charakorn26a.html) · [arXiv](https://arxiv.org/abs/2602.15902)。
- 代码与模型：[SakanaAI/doc-to-lora](https://github.com/SakanaAI/doc-to-lora)。
- 训练语料：[FineWeb-Edu](https://huggingface.co/datasets/HuggingFaceFW/fineweb-edu) · [SQuAD](https://huggingface.co/datasets/rajpurkar/squad) · [DROP](https://huggingface.co/datasets/ucinlp/drop) · [ROPES](https://allenai.org/data/ropes) · [PwC](https://huggingface.co/datasets/sggetao/PwC)。

数据生成流程：
1. 把每篇文档作为一个 Context。
2. 对 FineWeb-Edu 文档，使用 Gemma-3-12B-IT 为每个 Context 生成 10 个与内容相关的 Query；第二轮生成时把第一轮的问题作为示例，减少重复并增加问题难度。
3. 对每个 Context-Query，使用 Gemma-2-2B-IT 生成回答，并保存生成 token 的 Top-16 logits，作为超网络训练目标。
4. 训练 Hypernetwork 将 Context 转换成 LoRA，使后续 Query 不必重新输入原始文档。

论文还单独构造 Needle-in-a-Haystack 训练样本：约 640K 条短样本，每条 32–256 tokens，用于测试文档内化能力。该设置与主实验的 3.2M 文档 Context 语料是不同的数据配置。

对本项目的价值：可以参考其从原始语料批量生成 Query-Target 的流程；但它生成的是文档问答监督，不保证 Query 一定需要组合两个独立事实。若用于 Latent Reflection，还需增加证据链标注和 A、B 联合必要性检查。

### 2.1.5 三类合成方式比较

| 维度           | Rule-based         | Knowledge Graph-based              | LLM-based                        |
|----------------|--------------------|------------------------------------|----------------------------------|
| 推理关系控制   | 强，规则明确       | 强，路径明确                       | 需要额外约束                     |
| 推理深度控制   | 强                 | 强                                 | 依赖生成和筛选                   |
| 答案验证       | 可用规则自动验证   | 可用图谱路径验证，但需检查关系语义 | 需要规则检查、模型检查和人工抽样 |
| 自然语言多样性 | 较低               | 中等                               | 较高                             |
| 时间流构造     | 需要额外安排       | 需要额外安排                       | 可按事件轨迹生成                 |
| 主要用途       | 生成确定性推理目标 | 生成多实体、多跳关系               | 生成自然语言事实流和生活场景     |

参数化记忆工作中的训练数据构造方式不完全属于上述三类：它们通常把公开语料转换为 Query-Target、摘要或改写监督，或通过程序生成可控事实。相关做法见 2.1.4。

### 2.1.6 对本项目的数据合成建议

可以让三类方法承担不同环节：

1.  用规则或知识图谱生成结构明确的事实和目标 C，并保存证据路径。
2.  用 LLM 将结构化事实转成多轮对话或生活事件。
3.  按时间顺序分配事实，把 Query 放在全部必要证据到达之后。
4.  加入无关事实、相似实体、事实冲突和后续更新。
5.  检查 C 是否能由证据推出、是否提前出现在历史中，以及 Query
    时是否已经具备完整证据。

用于后续机制评测的数据还应保存 Evidence Fact ID、Proof / Rule
Path、First Answerable Time 和 Counterfactual
Pair。这些元数据主要用于验证和分析，不要求全部作为模型输入。

------------------------------------------------------------------------

## 2.2 现有可用的语料调研

本节关注可用于构造事实流的现有资源。筛选时主要看四点：是否有时间顺序、是否保留原始事实文本、是否能追溯答案证据，以及能否在同一事实流上构造多个
Query。

### 2.2.1 LoCoMo：长期多轮对话

- 论文：Maharana et al., *Evaluating Very Long-Term Conversational
  Memory of LLM Agents*，ACL 2024。
- 论文：[ACL Anthology](https://aclanthology.org/2024.acl-long.747/)。
- 数据与代码：[GitHub](https://github.com/snap-research/LoCoMo)，数据文件为
  `data/locomo10.json`。

数据规模： - 10 段长期双人对话。 - 1,986 个 QA。 - 平均每段对话约 27.2
个 Session、588 轮对话、16.6K tokens；最长约 32 个 Session。

数据内容与组织： - `conversation`：按时间排序的 Session、Session
时间戳、说话人和每轮对话文本；部分轮次还包含图片链接及图片描述。 -
`observation`：每个 Session 的观察信息。 - `session_summary`：Session
级摘要。 - QA 标注：问题、答案和证据轮次等信息。 -
问题覆盖单事实、多跳、时间、开放域和对抗性问答。

数据生成方式： 1. 为两名参与者设定 Persona。 2. 用 Temporal Event Graph
规划跨时间的生活事件。 3. 使用 LLM Agent 生成多 Session 对话。 4.
人工检查人物、事件和时间的一致性。

对本项目的价值： LoCoMo 可以提供自然语言事实流，适合抽取跨 Session
分散出现的 A、B，再构造新的 C。原始 QA 的 Evidence
标注不一定包含推出答案所需的全部事实；改造成 A+B→C
时，需要重新核对完整证据集合，并按 Session 构建 Prefix。

### 2.2.2 LongMemEval：长期用户—助手交互

- 论文：Wu et al., *LongMemEval: Benchmarking Chat Assistants on
  Long-Term Interactive Memory*，ICLR 2025。
- 论文：[arXiv](https://arxiv.org/abs/2410.10813)；[ICLR
  2025](https://proceedings.iclr.cc/paper_files/paper/2025/hash/d813d324dbf0598bbdc9c8e79740ed01-Abstract-Conference.html)。
- 数据：[Hugging
  Face](https://huggingface.co/datasets/xiaowu0162/longmemeval-cleaned)。
- 代码：[GitHub](https://github.com/xiaowu0162/LongMemEval)。

数据规模： - 500 个经过人工整理的问题。 - LongMemEval-S：每个问题约 115K
tokens，约 40 个历史 Session。 - LongMemEval-M：每个问题约 500 个
Session、约 1.5M tokens。 - Oracle 版本：只保留答案证据所在的
Session，用于单独测试读取和回答能力。

数据内容与组织： - 每条样本包含问题、答案、问题日期、按时间排序的历史
Session、Session 时间戳、答案证据 Session ID。 -
证据所在的具体对话轮次有 `has_answer` 标记。 - 问题覆盖信息提取、跨
Session 推理、知识更新、时间推理和拒答；具体任务划分为七类。

数据生成方式： 1. 人工专家先设计问题和答案，并拆解出一个或多个证据事实。
2. LLM 将证据事实嵌入任务型用户—助手对话，再由人工检查和修订。 3. 将证据
Session 与 ShareGPT、UltraChat 等来源的无关 Session
混合，生成可扩展的长历史。 4. 为 Session 添加时间戳，形成 S、M
等不同长度配置。

对本项目的价值： LongMemEval 的 `answer_session_ids` 和 `has_answer`
可帮助定位答案证据。若要改造成严格 Prefix
Evaluation，应找到最后一条必要证据首次出现的位置，再在该位置提出
Query；不能只根据某一个答案证据 Session
就认定证据已经完整。知识更新问题还需要按 Query
时间确定应使用哪个版本的事实。

### 2.2.3 LifeDialBench：连续生活记录

- 论文：Zheng et al., *Evaluating Memory Capability in Continuous
  Lifelog Scenario*，Findings of ACL 2026。
- 论文：[ACL
  Anthology](https://aclanthology.org/2026.findings-acl.351/)；[arXiv](https://arxiv.org/abs/2604.11182)。
- 数据与代码：[GitHub](https://github.com/RayNeo-AI-2025/LifeDialBench)，数据文件为
  `data/EgoMem.json` 和 `data/LifeMem.json`。

数据规模：

| 子集    | 来源                 | 时间跨度 | Session 数 | QA 数 |
|---------|----------------------|---------:|-----------:|------:|
| EgoMem  | 真实第一视角视频锚定 |     7 天 |    约 1.7K | 1,774 |
| LifeMem | 虚拟社区模拟         |     1 年 |    约 3.8K | 1,717 |
| 合计    | —                    |        — |    约 5.5K | 3,491 |

数据内容与组织： - 每个样本包含
`history_name`、`chat_time`、`chat_history` 和 `qa`。 - `chat_history`
是按时间排列的对话 Chunk，每个 Chunk 包含说话人和文本。 - QA
包含问题、选项、正确选项、标准答案、`question_time`、`question_type` 和
`evidence_date`。 - 四类问题：单事件、事件细节、多事件整合和时间信息。

数据生成方式： - EgoMem：以 EgoLife 第一视角视频为基础，先进行 30 秒、10
分钟、小时和日级的分层摘要，再以结构化摘要作为事件锚点生成生活对话。 -
LifeMem：先设定虚拟人物、社交关系和年度事件轨迹，再逐步细化到月、周、日级事件和对话，并在各层加入人工一致性检查。 -
QA：使用 LLM
生成问题，经过时间线索泄漏过滤、可回答性检查和人工抽样。论文报告保留
1,774 个 EgoMem 问题和 1,717 个 LifeMem 问题。

对本项目的价值： LifeDialBench 提供严格的 Online Evaluation
Protocol：逐段输入事实流，在当前时间点冻结 Memory State，再回答当前
Query，不能访问未来事实。它适合直接借鉴时间顺序和 Query
触发流程。不过，原始 QA 主要评估事件检索、事件整合和时间推理；若要评估
A+B→C，还需要额外检查 C 是否在历史中被直接表达，以及 A、B
是否都是必要证据。

### 2.2.4 PerLTQA：中文个人长期记忆

- 论文：Du et al., *PerLTQA: A Personal Long-Term Memory Dataset for
  Memory Classification, Retrieval, and Fusion in Question
  Answering*，SIGHAN 2024。
- 论文：[ACL Anthology](https://aclanthology.org/2024.sighan-1.18/)。
- 数据与代码：[GitHub](https://github.com/Elvin-Yiming-Du/PerLTQA)，数据位于仓库
  `Dataset/`。
- 许可：CC BY-NC 4.0，非商业研究使用。

数据规模： - 141 个人物画像。 - 1,339 条社会关系描述，覆盖 50 类关系。 -
4,501 个事件。 - 3,409 段事件相关历史对话，共 25,256 条 utterances。 -
8,593 个 QA。 - 23,697 个 Memory Anchors。论文说明 Memory Anchor
的人工标注集中在 30 个人物上。

数据内容与组织： - Semantic Memory：世界知识、人物画像、社会关系。 -
Episodic Memory：个人事件和历史对话。 - 每个 QA 还标注参考记忆和 Memory
Anchor，用于追踪答案对应的记忆来源。

数据生成方式： 1. 从 ChatGPT 和 Wikipedia
收集职业、教育、兴趣和事件主题等种子信息。 2. 使用 GPT-3.5-turbo
生成虚拟人物画像、社会关系、事件和历史对话。 3. 使用 ChatGPT
根据记忆内容生成问题和答案。 4.
通过自动评分、随机抽样和人工修订检查数据质量，并标注答案对应的 Memory
Anchor。

对本项目的价值：
可补充中文人物画像、社会关系和事件事实，尤其适合多类型个人记忆融合。原始数据并非严格的时间流，需要进一步检查时间戳和事实顺序，再改造成
Online 样本。

### 2.2.5 DialSim / GroupChat-Bench：长期多方对话

- 原始工作：Kim et al., *DialSim: A Real-Time Simulator for Evaluating
  Long-Term Multi-Party Dialogue Understanding of Conversational
  Agents*，早期版本发表于 ICLR 2026 MemAgents Workshop。
- 更新版本：*GroupChat-Bench: Benchmarking LLM Agents on Long-Term
  Understanding of Realistic Group Chats*，arXiv 2024.06144
  后续扩展版，GitHub 标注为 EACL 2027。
- 论文：[arXiv](https://arxiv.org/abs/2406.13144)。
- 当前代码与数据：[GroupChat-Bench
  GitHub](https://github.com/jwyang21/groupchat_bench)；[旧版 DialSim
  GitHub](https://github.com/jiho283/DialSim)。

数据规模（更新版）：

| 对话来源            | Session 数 |
|---------------------|-----------:|
| Friends             |        788 |
| The Big Bang Theory |        805 |
| The Office          |      2,347 |
| 合计                |      3,940 |

每个 Session 设置一个 Query；每个场景提供 3 组独立问题抽样。对话历史约
350K tokens。数据还提供不同角色名设置和不可回答问题。

数据内容与组织： - 影视剧脚本被转换为按时间排序的多方对话 Session。 -
每个 Session 有日期、说话人和 utterance。 - 问题包括基于时间知识图谱的
1-hop / 2-hop 关系问题，以及剧情事件问题。 -
每道选择题有五个选项，其中一个是 “I don’t know”。

数据生成方式： 1. 从 Friends、The Big Bang Theory 和 The Office
脚本提取带说话人的台词，去掉动作等非语言描述。 2. 将场景按顺序整理成
Session，并分配日期。 3.
从粉丝问答中筛选可由台词回答的问题；再从对话抽取三元组，构建 Temporal
Knowledge Graph，生成 1-hop 和 2-hop 问题。 4.
加入角色风格改写、角色名替换和不可回答问题，减少模型依赖影视剧预训练知识。
5. 在评测时按时间顺序展开 Session，只允许使用 Query 时刻已经出现的历史。

对本项目的价值： 它提供了多方对话、时间关系、1-hop / 2-hop
以及证据尚未出现时拒答的设置。适合补充多人物关系推理和 Query
时刻可回答性测试。需要注意，影视剧脚本是编写好的剧情对话，与真实个人生活记录仍有差异。

### 2.2.6 EgoLife：真实多模态生活记录

- 论文：Yang et al., *EgoLife: Towards Egocentric Life Assistant*，CVPR
  2025。
- 论文：[CVPR
  PDF](https://openaccess.thecvf.com/content/CVPR2025/papers/Yang_EgoLife_Towards_Egocentric_Life_Assistant_CVPR_2025_paper.pdf)；[arXiv](https://arxiv.org/abs/2503.03803)。
- 项目与代码：[GitHub](https://github.com/EvolvingLMMs-Lab/EgoLife)。
- 原始数据：[Hugging
  Face](https://huggingface.co/datasets/lmms-lab/EgoLife)。

数据规模： - 6 名参与者，连续记录 7 天。 - 约 300
小时原始多模态生活数据，论文另报告约 266 小时保留视频。 - EgoLifeQA 共
3,000 个 QA，每位参与者 500 个。

数据内容与组织： - 第一视角视频、音频、第三视角同步视频、IMU
等传感器信息。 - 时间戳、语音转写、视觉—音频描述和多粒度事件标注。 -
EgoLifeQA 分为
EntityLog、EventRecall、HabitInsight、RelationMap、TaskMaster 五类。

数据生成方式： 1. 使用 Meta Aria 眼镜和外部摄像设备采集生活记录。 2.
对视频、音频和 IMU 数据进行同步、隐私处理、密集描述和转写。 3. 使用
GPT-4o 根据视觉—音频描述生成候选问题。 4. 每位参与者约生成 100K
个候选问题，再经人工筛选和修订，最终保留 500 个 QA。

对本项目的价值： EgoLife
可以提供真实生活中的人物、地点、事件和行为信息，适合提高事实流的真实性。但它不是现成的文本事实流，需要先进行多模态理解、事实抽取、人物识别和时间对齐；使用前还需确认数据访问和许可条件。LifeDialBench
的 EgoMem 正是以 EgoLife 为真实视频基础进一步构造的对话子集。

### 2.2.7 结构化知识资源：Wikidata 与 ConceptNet

这两项资源也在 2.1.2 中介绍过，这里从可用语料角度补充：

| 资源           | 数据内容与规模                                                                          | 获取方式                                                                                                                    | 适合用途                           |
|----------------|-----------------------------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------|------------------------------------|
| Wikidata       | 实体、属性、关系和时间限定信息；官方页面显示超过 1.2 亿 Items、130 万 Lexemes，持续更新 | [Data Access](https://www.wikidata.org/wiki/Wikidata:Data_access) · [SPARQL](https://query.wikidata.org/)                   | 生成实体关系链、人物关系和多跳事实 |
| ConceptNet 5.5 | 多语言常识概念图谱；论文报告超过 800 万节点、2,100 万边，覆盖 83 种语言                 | [Downloads](https://github.com/commonsense/conceptnet5/wiki/Downloads) · [Code](https://github.com/commonsense/conceptnet5) | 生成类别、属性和常识关联           |

两者都不是个人生活记录，也不自带自然的 Online
时间流。需要自行筛选关系类型、构造事实到达顺序，并区分确定性关系与一般语义关联。

### 2.2.8 参数化记忆工作使用的训练语料

这几篇论文既有模型方法，也公开了训练语料或数据生成配置。它们不全是可直接下载的独立数据集；部分数据是论文实验时程序生成的，或由公开语料转换而来。

#### MemReasoner

- 论文：[Can Memory-Augmented Language Models Generalize on Reasoning-in-a-Haystack Tasks?](https://arxiv.org/abs/2503.07903)，ICML 2025。
- 训练数据：
  - bAbI Task 1、Task 2：合成的人物、物体和位置事实；每个样本由事实序列、Query 和 Answer 组成。Task 1 为单跳，Task 2 需要组合两个支持事实。
  - RULER Variable Tracking：变量赋值与变量引用链，论文设置 1-hop / 2-hop，链长度为 2、4、6、8、10。
  - Wikipedia：约 200 万个 64-token 样本，用于自编码训练损失。
- 测试扩展：BABILong 将 bAbI 事实放入 PG-19 书籍文本中；论文另生成 BABILong-soft，在事实之间插入相似句式的干扰信息。它们主要用于测试，不应全部计作训练语料。
- 数据与代码：[bAbI](https://github.com/facebookarchive/bAbI-tasks) · [RULER](https://github.com/NVIDIA/RULER) · [BABILong](https://github.com/booydar/babilong)。
- 数量说明：论文报告 Wikipedia 自编码样本约 2M；没有单独给出本次训练实际使用的 bAbI 和 VT 总样本条数。

#### Cache2LoRA

- 论文：[Cache2LoRA: Understanding and Improving Context Internalization](https://arxiv.org/abs/2610.24107)，2026 年 arXiv 预印本。
- 训练数据由公开 QA 语料和合成文档组成：

| 来源 | 文档数（过滤前） | Query 数（过滤前） | 文档数（过滤后） | Query 数（过滤后） |
|---|---:|---:|---:|---:|
| SQuAD | 5,000 | 23,522 | 5,000 | 22,902 |
| DROP | 3,000 | 21,456 | 2,988 | 17,707 |
| ROPES | 932 | 6,119 | 932 | 5,877 |
| PwC | 3,000 | 23,485 | 3,000 | 22,804 |
| SQuAD 衍生组合 | 6,566 | 46,648 | 6,566 | 45,284 |
| DROP 长文档组合 | 827 | 6,522 | 827 | 4,968 |
| 合成竞争事实、共享主体、人物传记、长多跳文档 | 7,469 | 44,085 | 7,469 | 41,810 |
| 合计 | 26,794 | 171,837 | 26,782 | 161,352 |

- 数据组织：文档与一个或多个 Query 配对；长自然文档由 4–6 个来源片段拼接，并加入干扰段落；长合成文档包含 16–26 个虚构人物和 4–8 个一跳或两跳问题。每个 Query 还配有教师模型生成的回答，保留多种回答格式。
- 公开数据：[SQuAD](https://huggingface.co/datasets/rajpurkar/squad) · [DROP](https://huggingface.co/datasets/ucinlp/drop) · [ROPES](https://allenai.org/data/ropes) · [PwC](https://huggingface.co/datasets/sggetao/PwC)。
- 代码与独立数据包：截至本次整理，未找到作者公开的官方仓库；完整数据构造和过滤配置见论文 Appendix A。HotpotQA、2WikiMultiHopQA 和 MuSiQue 被排除在训练语料之外，用作评测，减少训练—测试重叠。

#### Memorilla

- 论文：[Memorilla: Latent Semantic Memory for LLMs](https://arxiv.org/abs/2610.21375)。
- 代码：[snap-stanford/memorilla](https://github.com/snap-stanford/memorilla)。
- 数据：[Memorilla-Data](https://huggingface.co/datasets/memorilla/Memorilla-Data) · [PersonalizationV4](https://huggingface.co/datasets/memorilla/PersonalizationV4)。

Memorilla 的公开数据按用途分为三组：

| 数据用途 | 来源 | 规模 | 数据组织 |
|---|---|---:|---|
| 预训练语料 | English Wikipedia | 1,979,809 条训练 passage，10,017 条验证 passage | 文章切成约 128-token 的短 passage，要求模型重述 passage |
| Instruction mixture | SQuAD v2、DROP、CoQA、QuAIL、PwC、CNN/DailyMail、SAMSum、DialogSum、MS MARCO | 合计约 1.34M 条训练样本 | 问答、段落理解、摘要、对话总结和检索问答 |
| 个性化与记忆评测 | PersonalizationV4、PersonaMem-v2、FactKG、TriviaQA、NarrativeQA、PubMedQA、LaMP-4、LaMP-7 | 各数据集按原始 train / validation / test 划分整理 | 问题与对应文档集合配对，供记忆模块训练或评估 |

其中，PersonalizationV4 的规模为 149 个虚拟用户、每人 200 段两轮对话、21,050 个问题（训练 15,058、验证 1,755、测试 4,237）。测试用户与训练用户不重叠；问题要求结合至少两条人物事实，推断用户在新场景中的偏好或行为。

#### Understanding LoRA as Knowledge Memory

- 论文：[Understanding LoRA as Knowledge Memory: An Empirical Analysis](https://proceedings.mlr.press/v306/back26a.html)，ICML 2026。
- 代码与数据：[GitHub](https://github.com/ahn-ml/Understanding-LoRA-as-Knowledge-Memory)。

论文使用的数据分为三类：

| 数据 | 来源与规模 | 组织方式 / 用途 |
|---|---|---|
| PhoneBook | 程序生成的虚构姓名—电话号码配对；按 1K–20K tokens 切分不同数据规模，另有 64K-token 多 LoRA 实验 | 每条记录转成“某人的电话号码是多少？”—“电话号码”的 QA，用于测量参数记忆容量 |
| CounterFact | 反事实知识编辑数据；论文设置 10K-token 输入长度（不是 10K 条样本） | 事实与模型原有知识相冲突，用于测试新知识写入和旧知识覆盖 |
| PaperQA | 15 篇近期论文（NeurIPS 2024、ICLR 2025、ICML 2025 各 5 篇），共 450 个 QA | 每篇论文生成 30 个问题：事实回忆、上下文理解、逻辑结构推理各 10 个；GPT-4.1 按 0–10 分评分 |

论文还在同一文档上比较 Raw Text、QA、Summary 和 Rewrite 四种训练格式。QA、Summary、Rewrite 由 GPT-4.1 生成；结果显示，任务对齐的 QA 对 LoRA 知识内化更有效，多种格式混合也有互补效果。NarrativeQA 和 QuALITY 则用于长文档理解实验。

#### Doc-to-LoRA

- 论文：[Doc-to-LoRA: Learning to Instantly Internalize Contexts](https://proceedings.mlr.press/v306/charakorn26a.html)，ICML 2026。
- 代码与模型：[SakanaAI/doc-to-lora](https://github.com/SakanaAI/doc-to-lora)。

主实验的元训练语料：

| 来源 | 数据规模 | 组织方式 |
|---|---:|---|
| FineWeb-Edu 子集 | 约 900M tokens | 每条网页文本作为一个 Context |
| SQuAD、DROP、ROPES、PwC | 与 FineWeb-Edu 合并后约 3.2M 个唯一 Context | passage 与原始问题配对，长于 10,000 字符的 passage 被过滤 |

训练目标生成：
- 对 FineWeb-Edu 的每个 Context，使用 Gemma-3-12B-IT 生成 10 个 context-grounded Query。
- 对每个 Context-Query，使用 Gemma-2-2B-IT 生成回答，并保存 Top-16 token logits，作为超网络的蒸馏目标。
- 论文 Figure 5 另报告约 101,087,000 条 Context-Query-Response triplets；该数是三元组数量，不是独立文档数。
- NIAH 另有约 640K 条 32–256-token 的短样本，用于单独的 Needle-in-a-Haystack 实验，不应与主语料的 3.2M Context 混为一谈。

数据链接：[FineWeb-Edu](https://huggingface.co/datasets/HuggingFaceFW/fineweb-edu) · [SQuAD](https://huggingface.co/datasets/rajpurkar/squad) · [DROP](https://huggingface.co/datasets/ucinlp/drop) · [ROPES](https://allenai.org/data/ropes) · [PwC](https://huggingface.co/datasets/sggetao/PwC)。

### 2.2.9 语料适配性汇总

| 资源                      | 来源                     | 主要数据单元                    | 时间顺序         | 多事实整合     | Online 适配 | 主要用途                 |
|---------------------------|--------------------------|---------------------------------|------------------|----------------|-------------|--------------------------|
| LoCoMo                    | LLM 生成 + 人工修订      | 双人多 Session 对话、QA         | 有               | 有             | 需改造      | 跨 Session 事实组合      |
| LongMemEval               | LLM 模拟 + 人工设计问题  | 用户—助手 Session、QA、证据标注 | 有               | 有             | 需改造      | 知识更新、时间推理、拒答 |
| LifeDialBench EgoMem      | 真实视频锚定 + 对话合成  | 连续生活对话 Chunk、时间点 QA   | 有               | 有             | 原生支持    | 真实生活流 Online 评测   |
| LifeDialBench LifeMem     | 虚拟社区 + 分层 LLM 合成 | 年度生活事件、对话和 QA         | 有               | 有             | 原生支持    | 长时间跨度事实流         |
| PerLTQA                   | LLM 合成 + 人工修订      | 人物画像、关系、事件、对话、QA  | 需整理           | 有记忆融合任务 | 可改造      | 中文个人记忆             |
| DialSim / GroupChat-Bench | 影视剧脚本 + 问题生成    | 多方对话 Session、时间图谱 QA   | 有               | 有             | 支持        | 多方关系、时间推理和拒答 |
| EgoLife                   | 真实多模态采集           | 视频、音频、传感器、QA          | 有               | 需加工         | 可加工      | 真实生活事实来源         |
| Wikidata                  | 社区维护的知识图谱       | 实体关系三元组及限定信息        | 通常无个人时间流 | 可构造         | 需人为构造  | 确定性关系链             |
| ConceptNet                | 多来源常识知识图谱       | 概念和语义关系边                | 无个人时间流     | 可构造         | 需人为构造  | 常识和类别关系           |
| MemReasoner 训练语料       | bAbI / RULER VT / Wikipedia | 事实链、变量链、通用文本片段 | 有任务顺序 | 强 | 可改造 | 隐空间多跳推理训练 |
| Cache2LoRA 训练语料        | SQuAD / DROP / ROPES / PwC + 合成文档 | 文档、Query、教师回答 | 原始来源有序 | 强 | 需改造 | 竞争事实和多跳关系 |
| Memorilla 训练语料         | Wikipedia + 9 类 instruction 数据 | Passage、QA、摘要、对话 | 部分有 | 有 | 可改造 | 参数化语义记忆训练 |
| Understanding LoRA         | PhoneBook / CounterFact / PaperQA | 键值配对、反事实事实、论文 QA | 通常无 | 可构造 | 需人为构造 | LoRA 记忆容量和内化 |
| Doc-to-LoRA 训练语料       | FineWeb-Edu + SQuAD / DROP / ROPES / PwC | Context、Query、Response、Logits | 文档内部有序 | 有 | 可改造 | 文档内化和 Query 监督 |

### 2.2.10 对本项目的数据来源选择

小规模验证阶段建议先组合使用：

- CLUTRR / RuleTaker：生成可控、可验证的推理目标。
- LoCoMo：提供自然语言多轮对话和跨 Session 事实。
- LifeDialBench：提供严格的 Online 输入与 Query 时间点协议。
- Wikidata：补充结构化实体关系。

后续再加入 PerLTQA 的中文个人记忆、GroupChat-Bench 的多方对话，以及
EgoLife 的真实多模态生活数据。

这些语料都不能不经处理就直接作为 Latent Reflection
训练集。需要先抽取事实、建立完整证据链，生成原文没有直接表达的目标
C，再按时间顺序安排事实流和 Query。尤其要检查：C 是否提前出现、A 和 B
是否都是必要证据，以及 Query 时是否已经具备全部证据。
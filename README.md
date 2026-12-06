# 知识科技树 · Knowledge Atlas

**在线体验：<https://knowledge-tech-tree-beta.vercel.app/>**

把「想学什么」变成一张能看清先后次序的知识星图。输入一个方向，它会告诉你：先学什么、后学什么、每个知识点为什么重要、去哪里学。

![知识科技树首页](docs/screenshots/home.webp)

## 这是什么

- **不是资料库，而是学习路径**：不替你收集文章，而是把零散知识点串成「先 A 后 B」的依赖关系。
- **三张星图**：AI 大模型、Python 数据分析、考研数学，每张 24 个知识点。
- **一眼看清前后关系**：悬停任意节点，直接前置变金、直接后继变青，一跳关系立刻可见。
- **每颗星都有档案**：概述、为什么学、推荐素材，以及一键跳转知乎搜索。
- **收藏与用户中心**：节点星标或详情页标题右侧一键收藏；登录知乎后点头像进入用户中心，统一查看收藏、头像与昵称。
- **可新增节点**：在用户中心按现有节点结构补标题、分类、摘要、素材、前置依赖，提交后写入后端 JSON 并出现在星图里。

![AI 大模型星图](docs/screenshots/ai-llm.webp)

## 三张星图

| 星图 | 适合谁 | 覆盖内容 | 进入 |
| --- | --- | --- | --- |
| **AI 大模型** | 想系统入门大模型、补齐工程链路的人 | 数学与 Python → 机器学习 → Transformer → 预训练/对齐 → RAG/Agent → 多模态、LoRA、vLLM | [打开星图](https://knowledge-tech-tree-beta.vercel.app/tree/ai-llm) |
| **Python 数据分析** | 转行数据分析、补齐工具链与业务思维的人 | Python → NumPy/pandas/SQL → 清洗与连接 → 统计/EDA/AB 实验 → 可视化 → 指标/漏斗/留存/归因 | [打开星图](https://knowledge-tech-tree-beta.vercel.app/tree/python-data) |
| **考研数学** | 备考数学一/二/三、需要梳理框架的人 | 高数 8 节点 → 线代 6 → 概率 7 → 解题方法 2 → 真题冲刺 1 | [打开星图](https://knowledge-tech-tree-beta.vercel.app/tree/math-exam) |

![Python 数据分析星图](docs/screenshots/python-data.webp)

## 三步开始

1. **打开首页**：<https://knowledge-tech-tree-beta.vercel.app/>
2. **输入学习目标，或具体知识点**：
   - 学习目标：AI 大模型 / Python 数据分析 / 考研数学
   - 知识点：Transformer 架构 / pandas DataFrame / 假设检验
3. **等几秒**：页面播放「解析 → 拆领域 → 找依赖 → 匹配素材 → 布局」的进度。搜目标是完整星图，搜知识点则生成一张**只含该知识点 + 全部前置**的「前置星图」。

> 输入框每次打开会随机提示一个知识点（来自三张星图的代表节点），可以直接照着它试搜。

### 搜索具体知识点

输入框支持知识点标题、摘要和知乎关键词。例如输入「Transformer 架构」，会生成一张从数学基础、Python、机器学习一路到 Transformer 的前置星图；顶部可随时「查看完整星图」回到全量视图。

## 怎么读这张图

| 元素 | 含义 |
| --- | --- |
| **主星（大）** | 起点，没有前置知识，可以直接开始 |
| **中继星（中）** | 枢纽，承上启下 |
| **末端星（小）** | 当前分支的终点 |
| **星的颜色** | 所属领域：数学、编程、机器学习、大模型核心、工程化、多模态…… |
| **连线** | 依赖关系；越靠圆心越上游，越靠外越下游 |
| **中心罗盘** | 整张星图的坐标原点 |
| **右下角图例** | 三种星等的尺寸对照 |

**鼠标悬停**任意一颗星：

- 它的**直接前置**（上游）变成**黄铜金**，对应连线一起点亮；
- 它的**直接后继**（下游）变成**冷青**；
- 只高亮与它**直接相连的一跳节点**，不会扩散到整条链路；
- 与它无关的星和线自动变暗；
- 旁边弹出「星座档案」：编号、星等、所属领域、为什么学、坐标。

点击星点进入详情页，可以看到完整概述、用途、学习素材和知乎搜索入口。详情页顶部还能「在星图中定位」，回到原位置继续看。

## 交互速查

| 操作 | 效果 |
| --- | --- |
| 拖拽画布 | 平移星图 |
| 滚轮 / 双指 | 缩放（0.25×–1.8×） |
| 悬停节点 | 高亮直接前后一跳，并弹出档案卡 |
| 点击节点 | 进入知识点详情 |
| 点击空白 | 取消选中 |
| Tab / Enter | 键盘遍历星点并进入详情 |
| Esc | 关闭档案卡 |
| 顶部按钮 | 放大、缩小、适应画布、重置视图 |

## 三张星图分别学什么

### AI 大模型

从线性代数、概率、Python 出发，经过机器学习、神经网络、Tokenizer、注意力、Transformer，再进入预训练、SFT、RLHF、RAG、Agent，最后落到多模态、LoRA 微调与 vLLM 推理部署。

### Python 数据分析

从 Python 语法、函数、文件读写，到 NumPy、pandas、SQL、清洗与表连接，再到统计、EDA、假设检验、回归、A/B 实验，最后用 Matplotlib/Seaborn/Plotly 做看板，并建立指标、漏斗、留存、归因的业务分析框架。

### 考研数学

高数与线代、概率三线并进：极限、导数、中值定理、积分、多元函数、微分方程、级数；行列式、矩阵、秩、特征值、二次型；概率、随机变量、数字特征、极限定理、估计与检验；最后收束到解题技巧与真题冲刺。

## 常见问题

**「分析」是真的 AI 吗？**
不是。当前是演示版本：对输入做归一化与关键词匹配，命中内置知识库后播放一段进度动画，全程不调用大模型或后端 API。数字由本地数据实时计算。

**数据准确吗？**
知识点与依赖是人工整理的演示数据，适合用来理解「学习顺序」，不构成考试大纲或教学标准。素材链接指向官方文档、经典课程与论文等稳定来源，第三方链接可能随时间失效。

**为什么只有三个目标？**
这是演示版本的范围控制。新增目标需要补一整套节点与依赖，后续可以继续扩展。

**需要登录或付费吗？**
不需要。三张星图全部可浏览；知乎登录是可选功能，登录后点击右上角头像进入用户中心，查看收藏、昵称/头像并新增节点。登录只读取头像与昵称，不读取收藏、创作或关注数据。

**新增节点存在哪里？**
写入后端 `data/custom-nodes.json`，与内置节点保持同一套 JSON 结构。当前 Vercel Functions 的文件系统只读，因此线上使用 Vercel Blob Store（Storage → Blob，连接项目后通过 OIDC 注入 `BLOB_STORE_ID` / `VERCEL_OIDC_TOKEN`），仍然写同一个 `custom-nodes.json` 文档；未配置 Blob 时回退到本地 Node 服务，可直接写入 `data/custom-nodes.json`。

**能直接搜知识点吗？**
可以。输入知识点标题或关键词（如「Transformer 架构」「pandas DataFrame」），会生成只包含该知识点及其全部前置的星图，而不是跳到完整大图。

**手机上能用吗？**
可以。画布满宽显示，双指缩放、拖拽平移；触屏没有 hover，直接点击星点进入详情。

**学习进度会保存吗？**
不会。目前不记录「已学会」，也不会持久化节点状态；只会在当前标签页内记住画布视口。

**打不开或页面空白？**
先确认访问的是 <https://knowledge-tech-tree-beta.vercel.app/>；Vercel 偶发冷启动或网络波动，刷新即可。深层链接（如 /tree/ai-llm/node/rag）已配置 history fallback。

## 开启线上「新增节点」

Vercel Functions 的文件系统只读，线上写入需要挂一个 Blob Store（仍然存 `custom-nodes.json`，不是数据库）：

1. Vercel 项目 → **Storage → Create → Blob**，名称例如 `knowledge-tech-tree-blobs`，访问级别选 **Public**，连接到当前项目。
2. Vercel 会通过 OIDC 自动注入 `BLOB_STORE_ID` / `VERCEL_OIDC_TOKEN`（若勾选 read-write token，还会有 `BLOB_READ_WRITE_TOKEN`）；回到 **Deployments → 最新部署 → Redeploy**。
3. 访问 `https://knowledge-tech-tree-beta.vercel.app/api/health`，看到 `"customNodesStorage":"blob"` 即生效。

未配置 Blob 时，`/api/custom-nodes` 的 `storage` 为 `file`，线上提交会返回只读提示；本地 `npm start` 仍然可以直接写入 `data/custom-nodes.json`。

## 标识

主标「星枢」是一颗凹边四芒星，立在四段断续轨道之间，星心嵌一枚黄铜金晶核。星形直接取自画布上的
节点路径——你看到的 logo，就是星图里每一颗星放大后的样子。

- 规范与用法：[design/brand-sheet.html](design/brand-sheet.html)（浏览器直接打开）、[design/BRAND.md](design/BRAND.md)
- 资产：`public/brand/`（主标 / 小尺寸 / 单色 / 亮底 / 组合标）、`public/favicon.svg`、`public/og-cover.png`
- 站内组件：`src/components/BrandMark.tsx`

## 反馈与许可

- 问题与建议：<https://github.com/Fandyv1/Knowledge-Tech-Tree/issues>
- 源码：<https://github.com/Fandyv1/Knowledge-Tech-Tree>
- 许可：[Apache License 2.0](LICENSE)

技术架构、数据格式、径向排布算法与本地开发方式，见 [DEVELOPMENT.md](DEVELOPMENT.md)。

# MouseSense（PUBG 离线灵敏度推荐器）全流程记录与 v2.0 迭代档案

> **归档时间**：2026-12-07  
> **当前状态**：v1.0 已完成开发、测试与离线打包；v2.0 终版迭代规范（合并初次入游反馈 + 二次细节打磨访谈）已全部定稿，并在本文档第八章及各源码文件 `[v2-MODIFY]` 注释中提供逐文件施工蓝图，供执行模型直接按单实现。

---

## 一、项目与环境路径总览

| 项目 | 路径 | 说明 |
|---|---|---|
| 项目源码目录 | `D:\AiProgram\mousesense` | Electron + Vite + React + TypeScript + Three.js + ECharts |
| 离线可执行程序 | `D:\AiProgram\mousesense\release\MouseSense-win32-x64\MouseSense.exe` | 免安装，双击即可完全离线运行 |
| 免安装 Node.js | `D:\tool\Ai\code\nodejs` | Node v26.14.0 LTS / npm 11.21.3，不改系统 PATH、不写注册表 |
| npm 缓存 | `D:\tool\Ai\code\npm-cache` | 避免占用 C 盘 |
| Electron 缓存 | `D:\tool\Ai\code\electron-cache` | Electron 33.2.1 压缩包缓存 |
| 环境约束 | 不装 Git / Python / VS Build Tools | 不引入需要本地编译的原生依赖 |

---

## 二、v1.0 初始需求与 `/grill-me` 访谈完整记录

### 2.1 初始用户需求摘要
- 目标：制作一款**离线本地软件**，通过类似 Aim Hero 的多维测试（尽量 ≤15 分钟），为用户推荐 PUBG 游戏内各个灵敏度参数，玩家自行抄入游戏。
- 核心场景：
  - **压枪**：红点/全息/2 倍/3 倍下的全自动压枪（冲锋枪、步枪、机枪）。
  - **拉枪**：未开镜自由视角拉枪，以及开镜后的拉枪（连狙、栓狙、步枪开镜）。自由视角灵敏度通常略高于开镜后。
- UI 要求：好看、不单调也不过度复杂；可自选测试视角/场景，测试完输出完整推荐参数列表。
- 技术疑问：分析测试软件是否需要调用 AI 模型，以及如何保证稳定运行。

### 2.2 v1.0 访谈问答（Q1–Q15）

| 编号 | 问题主题 | 用户最终选择 / 补充意见 |
|---|---|---|
| Q1 | 硬件基准获取方式 | 只输入鼠标 DPI，测试从通用默认灵敏度开始（注：v2.0 已优化为可选输入当前设置） |
| Q2 | 技术栈选型 | **Electron + React + Three.js**（3D 场景 + 现代 UI + Pointer Lock 原始输入 + 离线 Windows exe） |
| Q3 | 输出参数结构 | 完全对照 PC 端游戏内设置：各倍镜单一灵敏度 + 全局「垂直灵敏度倍率」（压不住枪时调高），每项附 `cm/360` |
| Q4 | 视角与 FOV | 同时支持 **TPP（固定 FOV 80）** 与 **FPP（玩家手动输入 FOV 80–103）** |
| Q5 | 换算公式精度 | 内置社区逆向公式 + 可选的「游戏内 360° 校验」引导 |
| Q6 | 测试模块范围 | 全选 6 个模块（总计约 13 分钟，支持自选）；强调测试前需让玩家手动输入 FOV |
| Q7 | 核心推荐算法 | 心理物理学阶梯测试 + 曲线拟合 + 职业选手配置先验（**不需要大语言模型或神经网络**） |
| Q8 | 职业选手先验实现 | **贝叶斯先验**（离线 JSON，实测数据少时先验权重更高） |
| Q9 | 压枪后坐力模拟 | 代表性枪械近似后坐力曲线（垂直上跳 + 水平抖动），目标是测下拉速度是否匹配 |
| Q10 | 3D 场景与 UI 风格 | 「训练场」网格地面 + 按真实距离摆放的人形靶 + 2D 准星叠加层；深色 + PUBG 琥珀色 UI，雷达图 + 参数表 |
| Q11 | 结果页与数据管理 | 本地历史记录、单模块重测、一键复制/导出图片、每模块 5–10 秒不计分热身 |
| Q12 | 枪械库与 15 分钟限制 | 补全用户指定的全部 21 把枪（冲锋枪：UMP45、MP5K、汤姆逊、P90、维克托；步枪：M416、M16A4、AUG、Beryl M762、AKM、MK47；连狙：Mk12、SLR、SKS、Mini14、QBU、Mk14；栓狙：Kar98k、M24、AWM、AMR）；测试前勾选 **2–4 把常用枪**，结果按偏好加权 |
| Q13 | 界面语言 | 中文界面（常用中文译名 + 英文），内置 i18n 结构 |
| Q14 | 鼠标型号与 DPI 检测 | DPI 一律由玩家手动选择/输入（400/800/1200/1600/3200 及自定义）；Windows 设备名能识别到就显示，识别不到则隐藏 |
| Q15 | Windows 提高指针精确度 | 默认 FPS 玩家已关闭，仅在首页展示一行提示，不做额外处理 |

---

## 三、v1.0 核心调研结论与算法设计

### 3.1 PUBG PC 灵敏度设置与换算公式
- **设置项核实**：PC 端无独立的「自由视角」滑块，按住 Alt 环顾沿用「常规（Normal）」；载具驾驶不纳入推荐。
- **输出参数清单**：常规（`Normal`）、瞄准（`Targeting`）、开镜/红点全息（`Scoping`）、2×/3×/4×/6×/8×/15×（`Scope2X`–`Scope15X`，15× 由推导得出）、全局垂直灵敏度倍率（`0.5–2.0`）。
- **核心公式**：
  - $\text{LastConverted} = 0.002 \times 10^{S/50}$（滑块 50 对应 `0.02`）
  - $\text{度/计数} = 2.5 \times \text{LastConverted} \times Z_{\text{倍镜}}$
  - $\text{cm/360} = \dfrac{360}{\text{度/计数} \times \text{DPI}} \times 2.54$
  - 校验基准：800 DPI、常规 50 → **22.86 cm/360** ✅
  - DPI 等效换算：$S_{\text{target}} = S_{800} - 50 \log_{10}(\text{DPI}/800)$
  - 倍镜系数 $Z$：采用视野半角正切比 $\tan(\text{HFOV}_{\text{scope}}/2) / \tan(\text{HFOV}_{\text{base}}/2)$。

### 3.2 推荐算法（纯统计，无需大模型）
1. **阶梯采样**：第 1 轮随机采样倍速 $k \in \{0.7, 0.85, 1.0, 1.2, 1.4\}$，第 2 轮围绕第 1 轮最高分 $k$ 收缩精测。
2. **单次试验评分**：综合命中率、过冲幅度、微调修正次数、用时及压枪垂直/水平残余误差。
3. **二次曲线拟合**：在滑块空间（天然对数速度空间）拟合得分曲线求顶点与方差。
4. **贝叶斯融合**：与职业选手先验分布（800 DPI 等效：常规 45、瞄准 45、红点 42、2× 40、3× 38、4× 37、6×/8×/15× 35，标准差 6；垂直倍率 1.05 ± 0.10）按精度加权融合，未测倍镜按全局偏移推导。

---

## 四、v1.0 开发流程与交付清单

开发严格按 8 个阶段推进并全部完成：

| 阶段 | 内容 | 状态与验收结果 |
|---|---|---|
| 阶段 0 | 环境准备 | 免安装 Node v26.14.0 解压至 `D:\tool\Ai\code\nodejs`，SHA256 校验通过 |
| 阶段 1 | 数据与公式调研 | 完成公式核验、21 把枪数据、倍镜参数与职业先验分布 |
| 阶段 2 | 项目骨架搭建 | 初始化 Electron + Vite + React + TS + Three.js + ECharts，深色+琥珀主题 |
| 阶段 3 | 算法层 | 实现 `sensitivity.ts`、`staircase.ts`、`scoring.ts`、`fit.ts`、`bayes.ts`；`vitest` 10/10 通过 |
| 阶段 4 | 3D 测试引擎 | 实现 `TrainingScene.ts`、`RecoilSim.ts`、`ScopeOverlay.tsx`、`sound.ts` |
| 阶段 5 | 六个测试模块 | 实现 `TestRunner.tsx` 与 `moduleConfigs.ts`，含 6 秒热身与屏幕外方向箭头 |
| 阶段 6 | UI 与结果页 | 实现设置页、选枪页、模块页、结果页（表格/雷达图/曲线/复制/PNG/360° 校验/重测）、历史页 |
| 阶段 7 | 打包与离线验证 | 通过 16 线程分片下载 Electron 33.2.1，打包出免安装 `MouseSense.exe`，`tsc` 0 错误、启动正常响应 |

---

## 五、v1.0 真实入游试玩反馈（用户原话要点整理）

在将 v1.0 推荐参数带入 PUBG 实测后，用户提出了以下关键体验反馈与优化方向：

1. **整体区别不明显 / 垂直倍率与倍镜灵敏度互相抵消**
   - 玩家原先一直使用约 `0.8x` 的垂直灵敏度倍率（之前未注意），但各倍镜灵敏度设得偏高，导致两者在上下压枪方向互相抵消。
2. **常规灵敏度偏低与 180° 肌肉记忆问题**
   - 玩家习惯凭借肌肉记忆大幅甩动鼠标一次转视角 180°。原常用常规滑块值为 50，软件推荐 45 感觉略低。
   - 建议常规模式不仅测预瞄调整，还要增加**转视角（180°）的大致判断测试**。
3. **测试场景不够全面，需按倍镜实战分工重设计**
   - **腰射状态**：后坐力感觉不明显，只需测试**快速把准星拉到目标点位**的时机与手感。
   - **红点 / 全息 / 2× / 3×**：核心实战是步枪/冲锋枪的**泼水扫射、定点压枪、边拉枪边扫射**；典型链路为「开镜大致定位 → 微调拉向敌人 → 边跟枪边控制后坐力」。红点与全息手感相近，测试方式需进一步优化以提高准确度。
   - **4× / 6× / 8×**：主要用连狙、栓狙或步枪单点进攻，**只需测试拉枪的准确度与精确度**即可。
4. **后坐力模拟偏轻（以 Beryl M762 为例）**
   - 像 Beryl 这种高后坐力枪，距离稍远时用软件测出的参数进游戏依然感觉有点压不住。需要进一步分析并优化枪械后坐力模拟。
5. **新增配件推荐与可编辑属性功能**
   - 建议增加**配件推荐**功能（枪口、握把、枪托等）。
   - 因为蓝洞会随版本调整配件属性，要求**配件（及枪械）参数支持用户手动编辑**，默认值设为当前蓝洞最新版本数据。

---

## 六、v2.0 迭代访谈完整问答（Q1–Q6）

| 编号 | 提问内容 | 用户确认答案 |
|---|---|---|
| **Q1（基准与先验偏移）** | v1 推荐常规 45 而你习惯 50，主要原因是没参考当前设置且职业先验（均值 45）把结果往回拉。v2 怎么改进？ | **设为可选**：首页允许输入「当前游戏灵敏度 + 垂直倍率」（不填也能测），并用它做起始基准；同时**降低职业先验权重**，让结果更忠实于玩家本人的实测数据。 |
| **Q2（常规模式 180° 转身）** | 平时习惯凭肌肉记忆一次大甩转 180°，常规模式怎么改？ | **拆成两小段**：①「180° 肌肉记忆转身」——凭直觉往左/右大幅甩一次认为刚好转到身后（180°）并点击，直接测肌肉记忆最舒适的常规滑块值；②「预瞄甩枪」——再做 30°–120° 预瞄定位，两者加权得出常规灵敏度。 |
| **Q3（按倍镜分工重构场景）** | 按实战分工重构 6 个测试模块，哪种划分最符合预期？ | **重构为 6 个模块（含用户补充的定点压枪与开镜微调）**：<br>① 常规（180° 转身 + 预瞄）<br>② 腰射（纯快速拉枪无后坐力）<br>③ 红点/全息（开镜微调 + 移动靶跟枪压枪 + 定点压枪）<br>④ 2×/3×（开镜微调 + 中距扫射 + 边拉枪边压枪）<br>⑤ 4×（单点/连狙拉枪精确度）<br>⑥ 6×/8×（远距狙击微调精确度） |
| **Q4（水平与垂直解耦）** | 解决「高倍镜灵敏度与低垂直倍率互相抵消」的问题，如何解耦？ | **先横后纵解耦**：先用「开镜微调 + 水平跟枪」定出各倍镜的水平滑块值，再固定该滑块值，专门用「定点压枪 + 移动靶压枪」的垂直残余误差求解全局垂直倍率；结果页对比旧设置的等效垂直速度，解释改完更顺手的原因。 |
| **Q5（后坐力模拟优化）** | v1 中 Beryl 测出的值到游戏里远距还是压不住，v2 后坐力模型做到什么程度？ | **升级后坐力模型**：① 参考社区解包/实测弹道，上调 Beryl/AKM/M416 等枪的裸枪垂直上跳幅度和前 5 发首射跳动；② 增加 10 发后的中后段水平抖动增强；③ 压枪连射延长至 20–25 发并覆盖 35m–75m 距离；④ 枪械参数表支持用户手动编辑。 |
| **Q6（配件推荐与可编辑参数）** | 枪口、握把、枪托等配件功能（默认按蓝洞最新、支持手动编辑）如何融入软件？ | **双重结合**：① 测试前可为每把常用枪选配件（枪口/握把/枪托，默认支持一键「满配」或「裸枪」），压枪测试按配件真实减免后坐力；② 结果页根据垂直/水平残余误差为每把枪给出配件推荐（如垂直压不住推垂直握把+制退器/补偿器，水平晃动大推半截/斜向握把）；③ 新增独立「枪械与配件数据」编辑页，默认填入当前蓝洞最新数值，支持随时修改与一键恢复默认。 |

---

## 七、v2.0 二次深度打磨访谈记录（`/grill-me` 补充定稿）

在首次 v2.0 规划基础上，用户结合二次实际使用体验新增了 6 项关键优化诉求，并通过两轮 `/grill-me` 确认了最终落地方案：

| 编号 | 二次迭代主题 | 用户最终确认定稿方案 |
|---|---|---|
| **S1（整合策略）** | 本次 6 项新诉求与第六节原 v2.0 计划的关系 | **完整合并为统一 v2.0 终版蓝图**：保留原 v2.0 的「可选输入当前灵敏度 + 垂直倍率」「常规 180° 肌肉记忆转身」「先横后纵解耦」「枪械与配件参数手动编辑页」「结果页新旧对比与配件推荐」，同时完整落地本次 6 项新要求，冲突处以最新定稿为准。 |
| **S2（USB 鼠标名乱码）** | 基础设置页「检测到鼠标设备：USB …」中文乱码 | **根因已核实**：中文 Windows 下 `powershell.exe` 默认以 CP936 (GBK) 输出 `"USB 输入设备"`，Node `execFile` 按 UTF-8 解码导致 `"USB "` 后出现乱码。修复：① 强制 PowerShell 输出 UTF-8；② 优先读取 `DEVPKEY_Device_BusReportedDeviceDesc` 获取真实硬件鼠标型号；③ 过滤虚拟映射鼠标（如 `ROOT\FEIZHI_VIRTUAL_MOUSE`）与通用名，无具体型号时回退干净中文或隐藏。 |
| **S3（主力枪配装含弹匣 + 四段弹道）** | 选 2–4 把主力枪时增加配件（含弹匣）及 1~40 发真实分段弹道 | **真实四槽位 + 四段式弹道曲线**：① 每把主力枪下方开放真实支持的配件槽位（**枪口 / 握把 / 弹匣 / 枪托**，不支持槽位自动置灰，配「一键满配/裸枪」按钮），扩容弹匣真实改变弹容量（如 AUG/M416 由 30→40 发）；② 升级为**四段式后坐力曲线**（第 1 发首射倍率 → 2~10 发平稳初段 → 11~25 发垂直加剧+水平摆动中段 → 26~40+ 发扩容高幅摆动后段）。 |
| **S4（6 大模块定型 + 综合实战满弹匣）** | 保持 6 个测试模块，并将弹匣真实子弹数融入第 6 项「综合实战链路」 | **保持 6 个模块**：① 常规视角（180° 转身 + 预瞄） / ② 腰射快速拉枪 / ③ 红点全息压枪与跟枪 / ④ 2×/3× 中距扫射 / ⑤ **4×/6×/8× 高倍镜单点与远距狙击**（合并） / ⑥ **综合实战链路（满弹匣连续转火压枪）**——自由视角转身 → 右键开红点（未开镜禁射）→ 按当前弹匣容量（如无扩容 30 发 / 扩容 40 发）在 1~3 个靶间连续扫射压枪直至打空整梭子（共 5 轮）。 |
| **S5（黄头/红胸靶点消除模糊）** | 人形靶同时亮黄头和红胸，玩家不清楚打哪且误差基准错位 | **按阶段单一高亮 + 顶部强提示 + 权重计分 + 误差基准对齐**：① 高倍镜点射/狙击阶段（模块 ⑤）**只亮黄色头部**（隐藏胸口红靶心），HUD 顶部提示「尽量打头（打头 100% 权重 / 打身 50% 权重）」，准星误差按头部中心 `y=1.67m` 计算；② 其余扫射压枪/腰射/预瞄/综合实战阶段**只亮胸口红点**（取消头部黄光），HUD 顶部提示「瞄准并稳压胸口红点」，准星误差按胸口中心 `y=1.24m` 计算。 |
| **S6（未开镜禁射 + 开镜高权重）** | 含开镜流程测试中未开镜就能开枪，且腰射/自由视角权重过高 | **未开镜硬锁禁射 + 85%/15% 权重隔离**：① 凡需开镜的测试（模块 ③/④/⑤/⑥）在未开镜状态下完全禁用左键开火（不响枪、不出弹道、**不计入发弹数**，准星下方轻提示「请先右键开镜再射击」）；② 实战模块内拆分为开镜段（**85% 高权重**，用于红点与压枪拟合）与未开镜转身段（**15% 低权重**，仅作常规参考）；全局贝叶斯推导倍镜偏移时隔离自由视角/腰射，仅由开镜实测高权重主导。 |
| **S7（目录封装与醒目启动 EXE）** | 不熟悉电脑的用户在源码/DLL 堆里找不到启动程序 | **双重纯净封装**：打包输出 `release/MouseSense_便携版/`，将几十个底层 `.dll`/`.pak` 全部收进 `runtime/` 子目录，最外层只放无黑框原生启动器 **`双击启动_MouseSense.exe`**（使用系统自带 `.NET csc.exe /target:winexe` 编译）+ **`使用说明（必看）.txt`**；同时在项目根目录 `D:\AiProgram\mousesense\` 最外层同步生成同名 `双击启动_MouseSense.exe`。 |

---

## 八、v2.0 终版代码修改施工蓝图（供执行模型逐文件照单实现）

> [!IMPORTANT]
> **给后续执行模型（编码 Agent）的全局约束与操作守则**：
> 1. **编译与测试环境路径**：本机使用免安装 Node.js，且 Windows PowerShell 默认禁止执行 `.ps1` 脚本包装器，因此执行任何命令前必须在当前会话临时注入 PATH，并显式调用 **`npm.cmd` / `npx.cmd` / `node.exe`**（不要直接调 `npm` 或 `npx`）：
>    ```powershell
>    $env:PATH = "D:\tool\Ai\code\nodejs;" + $env:PATH
>    npx.cmd tsc --noEmit
>    npm.cmd test
>    npm.cmd run pack:portable
>    ```
>    **严禁**引入任何需要 Python / C++ Build Tools / node-gyp 编译的新 npm 依赖！现有 `package.json` 依赖已 100% 满足开发需求。
> 2. **向下兼容要求**：推荐结果页（`ResultsPage`）原有的表格/雷达图/曲线/复制/PNG 导出/360° 校验与历史记录页（`HistoryPage`）主体体验用户已确认满意。升级 `ModuleId` 或 `RecommendationReport` 字段时，旧历史记录读取必须通过默认值兜底（Optional Chaining / fallback），**绝不能因旧 `mousesense-data.json` 缺少新字段而白屏崩溃**。
> 3. **源码锚点检索**：各待修改源码文件中均已预埋 `// [v2-MODIFY]` 注释块，执行时可全局搜索 `[v2-MODIFY]` 逐项落地，完成后可清理临时过渡注释并运行 `npm test` 与 `npm run pack:portable` 验收。

---

### 8.1 修复任务 1：鼠标设备检测中文乱码修复
- **目标文件**：`electron/mouseInfo.ts`
- **问题根因**：PowerShell 5.1 在中文 Windows 下默认输出编码为 CP936 (GBK)，`"USB 输入设备"` 被 Node `execFile` 按 UTF-8 解码成乱码；且虚拟手柄驱动（如 `ROOT\FEIZHI_VIRTUAL_MOUSE`）会混入列表。
- **具体修改步骤**：
  1. 在 PowerShell 脚本最前面显式设置 UTF-8 输出编码：
     ```powershell
     [Console]::OutputEncoding = [System.Text.Encoding]::UTF8;
     $OutputEncoding = [System.Text.Encoding]::UTF8;
     ```
  2. 在单次 PowerShell 调用中查询 `Get-CimInstance Win32_PointingDevice | Select-Object Name, Description, PNPDeviceID`，针对每条非 `ROOT\` 虚拟设备的 `PNPDeviceID`，尝试用 `(Get-PnpDeviceProperty -InstanceId $_.PNPDeviceID -KeyName 'DEVPKEY_Device_BusReportedDeviceDesc' -ErrorAction SilentlyContinue).Data` 读取 USB 硬件固件上报的真实鼠标型号名（如 `VXE R1 Pro`、`Logitech G PRO X` 等），若读取到且不在通用名集合中则优先采用。
  3. 扩充过滤规则：
     - 若 `PNPDeviceID` 以 `ROOT\` 开头或包含 `VIRTUAL`（忽略大小写），直接跳过（过滤虚拟手柄/远程桌面鼠标）。
     - `GENERIC_NAMES` 扩充为：`['hid-compliant mouse', 'compliant mouse', 'usb input device', 'usb 输入设备', 'usb 人体学输入设备', 'ps/2 compatible mouse', '符合 hid 标准的鼠标', 'hid 兼容鼠标']`。
     - 若过滤通用名后有真实型号名，返回真实型号列表；若检测到物理 `USB\`/`HID\VID_` 鼠标但全为通用名，则返回 `['USB 鼠标设备（已连接）']`（干净中文、绝无乱码）；若发生异常或超时则返回 `[]`。
  4. `execFile` 显式传入 `{ timeout: 3500, encoding: 'utf8' }`。

---

### 8.2 修复任务 2：类型系统扩展、配件数据库与四段式后坐力模型
- **目标文件**：
  1. `src/types/index.ts`（扩展类型定义）
  2. `src/data/attachments.json`（**新增文件**：配件默认数据库）
  3. `src/data/weapons.json`（升级 21 把枪参数、可用配件槽位、扩容弹匣容量与四段弹道参数）
  4. `electron/storage.ts`、`electron/main.ts`、`electron/preload.ts`（持久化用户配装、可选当前灵敏度及自定义枪械/配件参数）
  5. `src/engine/RecoilSim.ts`（实现配件属性叠加、弹匣余弹计数与 1~40+ 发四段式后坐力模拟）

- **详细数据结构与实现规范**：
  1. **`src/types/index.ts` 新增/扩展接口**：
     ```ts
     export type AttachmentSlot = 'muzzle' | 'grip' | 'mag' | 'stock';
     export type AimZone = 'head' | 'chest';

     // 保持 6 个模块 ID（为兼容旧历史记录，可保留原 6 个键值或映射：
     // 'flick'=①常规180°转身+预瞄, 'tracking'=②腰射快速拉枪, 'reddot'或复用键, 推荐在 types 中如下定义并在读取旧数据时做 fallback）：
     export type ModuleId = 'flick' | 'tracking' | 'reddot' | 'spray' | 'sniper' | 'mixed';
     // 注：原 'scope4x' 合并进 'sniper'（⑤ 4×/6×/8× 高倍镜单点与远距狙击），新增 'reddot'（③ 红点/全息压枪与跟枪），'spray' 为 ④ 2×/3× 中距扫射。
     // 在 ResultsPage / HistoryPage 读取旧版含 'scope4x' 的历史记录时自动兼容不报错！

     export interface AttachmentData {
       id: string;
       slot: AttachmentSlot;
       nameZh: string;
       /** 垂直后坐力乘算系数，例如补偿器 0.85 表示 -15% 垂直后坐 */
       vertRecoilMult: number;
       /** 水平后坐力乘算系数，例如补偿器 0.90 表示 -10% 水平后坐 */
       horizRecoilMult: number;
       /** 首射跳动乘算系数，例如垂直握把/拇指握把/半截握把 */
       firstShotMult?: number;
       /** 后坐恢复速率乘算系数 */
       recoveryMult?: number;
       /** 是否启用扩容弹匣容量（为 true 时枪械弹容量取 weapon.extendedMagSize） */
       isExtendedMag?: boolean;
     }

     export interface WeaponLoadout {
       muzzle: string; // attachment id, 默认 'none_muzzle'
       grip: string;   // 默认 'none_grip'
       mag: string;    // 默认 'none_mag'
       stock: string;  // 默认 'none_stock'
     }

     export interface WeaponRecoilStages {
       /** 第 2~10 发：初段平稳爬升 */
       stage2VertMult: number;
       stage2HorizMult: number;
       stage2FlipProb: number;
       /** 第 11~25 发：中段垂直加剧 + 水平抖动增强 */
       stage3VertMult: number;
       stage3HorizMult: number;
       stage3FlipProb: number;
       /** 第 26~40+ 发：扩容后段高幅爬升与水平横摆（还原 AUG/Beryl 30~40 发难控轨迹） */
       stage4VertMult: number;
       stage4HorizMult: number;
       stage4FlipProb: number;
     }
     ```
     - 在 `WeaponData` 中新增：
       - `extendedMagSize: number;`（如 AUG/M416/Beryl/AKM/MP5K 为 `40`，UMP45 为 `35`，汤姆逊为 `50`，维克托为 `33`，P90 为 `50`，M16A4/MK47/Mk12/Mini14 为 `30`，SLR/SKS/QBU/Mk14 为 `20`，Kar98k/M24/AWM 为 `7`，AMR 为 `5`）
       - `supportedAttachments: Record<AttachmentSlot, string[]>;`（列出该枪允许安装的配件 ID 列表；若某槽位仅支持 `['none_xxx']`，UI 自动置灰显示“不支持/自带”）
       - `recoilStages: WeaponRecoilStages;`
     - 在 `UserProfile` 中新增：
       - `weaponLoadouts?: Record<string, WeaponLoadout>;`（每把枪保存用户选择的 4 槽配件）
       - `currentSens?: { enabled: boolean; scopes: Partial<Record<ScopeId, number>>; verticalMultiplier: number };`（原 v2.0 Q1：可选输入当前游戏内灵敏度与垂直倍率，不启用也能测）
     - 在 `TrialSample` 中新增：
       - `sampleWeight?: number;`（默认 `1.0`；综合实战中开镜段为 `0.85`，未开镜转身段为 `0.15`）
       - `aimZone?: AimZone;`
       - `headHits?: number; bodyHits?: number;`
     - 在 `RecommendationReport` 中新增：
       - `weaponAttachmentAdvice?: Array<{ weaponId: string; weaponNameZh: string; recommendedText: string; reason: string }>;`
       - `comparisonWithCurrent?: { oldEffectiveVertSpeed: number; newEffectiveVertSpeed: number; summaryText: string };`

  2. **新增 `src/data/attachments.json`（按蓝洞最新正式服属性设定默认值）**：
     - **枪口（`muzzle`）**：
       - `none_muzzle`（无枪口，1.0 / 1.0）
       - `compensator`（枪口补偿器：`vertRecoilMult: 0.85, horizRecoilMult: 0.90`）
       - `muzzle_brake`（枪口制退器：`vertRecoilMult: 0.90, horizRecoilMult: 0.90, firstShotMult: 0.92`，侧重平稳度）
       - `flash_hider`（消焰器：`vertRecoilMult: 0.90, horizRecoilMult: 0.90`）
       - `suppressor`（消音器：`vertRecoilMult: 1.0, horizRecoilMult: 1.0`）
     - **握把（`grip`）**：
       - `none_grip`（无握把，1.0 / 1.0）
       - `vertical_grip`（垂直握把：`vertRecoilMult: 0.85, horizRecoilMult: 1.0, firstShotMult: 0.85`）
       - `angled_grip`（斜向握把：`vertRecoilMult: 0.88, horizRecoilMult: 0.94, firstShotMult: 0.96, recoveryMult: 1.05`，对应 PUBG 最新正式服垂直控制 +12%、水平控制 +6%、视角摇晃控制 +25%）
       - `half_grip`（半截式握把：`vertRecoilMult: 0.92, horizRecoilMult: 0.92, firstShotMult: 1.05, recoveryMult: 0.92`）
       - `thumb_grip`（拇指握把：`vertRecoilMult: 0.92, horizRecoilMult: 1.0, recoveryMult: 1.1`）
       - `light_grip`（轻型握把：`vertRecoilMult: 1.0, horizRecoilMult: 1.0, firstShotMult: 0.80, recoveryMult: 1.15`，适合连狙 SKS/Mk12）
     - **弹匣（`mag`）**：
       - `none_mag`（默认弹匣：`isExtendedMag: false`）
       - `quickdraw_mag`（快速弹匣：`isExtendedMag: false`）
       - `extended_mag`（扩容弹匣：`isExtendedMag: true`）
       - `ext_quickdraw_mag`（快速扩容弹匣：`isExtendedMag: true`）
     - **枪托（`stock`）**：
       - `none_stock`（无枪托，1.0 / 1.0）
       - `tactical_stock`（战术枪托，适用于 M416/MP5K/Vector/M16A4/MK47：`vertRecoilMult: 0.95, horizRecoilMult: 0.95, recoveryMult: 1.10`）
       - `heavy_stock`（重型枪托，适用于 M416/M16A4/MK47/MP5K：`vertRecoilMult: 0.90, horizRecoilMult: 0.90`）
       - `cheek_pad`（托腮板，适用于 SLR/SKS/Mk14/Kar98k/M24/AWM：`vertRecoilMult: 0.90, firstShotMult: 0.85, recoveryMult: 1.10`）

  3. **校准 `src/data/weapons.json` 数值与四段弹道**：
     - 上调步枪裸枪后坐力以贴合 PUBG 真实远距压枪体感（解决 v1 中 Beryl/AUG 偏轻问题）：
       - 例如 `beryl_m762`：裸枪 `verticalRecoilDeg` 上调至 `1.08`、`horizontalRecoilDeg: 0.40`、`firstShotMultiplier: 1.65`；`recoilStages`: `{ stage2VertMult: 1.0, stage2HorizMult: 0.95, stage2FlipProb: 0.25, stage3VertMult: 1.22, stage3HorizMult: 1.30, stage3FlipProb: 0.36, stage4VertMult: 1.38, stage4HorizMult: 1.55, stage4FlipProb: 0.44 }`。
       - 例如 `aug`：裸枪 `verticalRecoilDeg: 0.76`、`horizontalRecoilDeg: 0.27`、`firstShotMultiplier: 1.42`，`extendedMagSize: 40`；`recoilStages`: 第 2~10 发垂直平稳水平小（`1.0 / 0.85`），第 11~25 发垂直爬升加快且水平开始左右横跳（`1.18 / 1.28`），第 26~40 发水平摆动与垂直阻力显著变大（`1.32 / 1.52`，专门还原用户指出的 AUG 1~40 发前后段轨迹差异！）。
       - 例如 `m416`：裸枪 `verticalRecoilDeg: 0.78`、`horizontalRecoilDeg: 0.28`、`firstShotMultiplier: 1.40`，支持战术/重型枪托，满配后略稳于满配 AUG 后段。
       - 其余 18 把枪按真实槽位（如 `akm` 无握把无枪托、`p90`/`amr` 四槽全置灰自带满配、`kar98k` 无弹匣仅枪口+托腮板或子弹袋）逐一补齐 `extendedMagSize`、`supportedAttachments`、`recoilStages`。

  4. **升级 `src/engine/RecoilSim.ts`**：
     - 构造函数与 `setWeapon(weapon: WeaponData, resolvedAttachments?: AttachmentData[])` 计算当前有效参数：
       - `effectiveMagSize`: 若任一已装配件 `isExtendedMag === true` 则取 `weapon.extendedMagSize`，否则取 `weapon.magSize`。
       - `effVert = weapon.verticalRecoilDeg * Π(att.vertRecoilMult)`
       - `effHoriz = weapon.horizontalRecoilDeg * Π(att.horizRecoilMult)`
       - `effFirst = weapon.firstShotMultiplier * Π(att.firstShotMult ?? 1)`
       - `effRecovery = weapon.recoilRecoveryRate * Π(att.recoveryMult ?? 1)`
     - `fire(nowMs)` 按当前 `shotsFired`（1-based）应用**四段式曲线**：
       - `n === 1`：`vMult = effFirst`, `hMult = 0.75`, `flipProb = 0.15`
       - `2 <= n <= 10`：取 `recoilStages.stage2*`
       - `11 <= n <= 25`：取 `recoilStages.stage3*`
       - `n >= 26`（至 40/50 发上限）：取 `recoilStages.stage4*`
       - 计算 `kickPitchDeg = effVert * vMult * (0.90 + Math.random() * 0.20)`，`if (Math.random() < flipProb) this.horizDir *= -1`，`kickYawDeg = this.horizDir * effHoriz * hMult * (0.45 + Math.random() * 0.90)`。
     - 新增弹匣余弹方法：`getEffectiveMagSize(): number`、`getRemainingAmmo(): number`、`hasAmmo(): boolean`（当 `shotsFired >= effectiveMagSize` 时若启用弹匣限制则停止击发，供综合实战打空 30/40 发弹匣精确判定）。

---

### 8.3 修复任务 3：靶标黄头/红胸单一高亮、误差基准对齐与顶部阶段强提示
- **目标文件**：
  1. `src/engine/TrainingScene.ts`
  2. `src/tests/TestRunner.tsx`

- **具体修改步骤**：
  1. **`TrainingScene.spawnTarget` 增加 `aimZone: AimZone` 参数（默认 `'chest'`）**：
     - 将 `aimZone` 保存在 `TargetEntity` 上。
     - **当 `aimZone === 'head'`（高倍镜单点/狙击阶段）**：
       - 头部 `headMesh` 使用高对比亮琥珀黄材质：`color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.55`。
       - **不创建/隐藏**胸口红色 `bullseye` 圆盘！躯干 `bodyMesh` 改为低饱和暗石板灰（`color: '#334155', emissive: '#000000', emissiveIntensity: 0`），让玩家视线 100% 聚焦黄色头部！
     - **当 `aimZone === 'chest'`（扫射压枪 / 腰射 / 预瞄 / 综合实战阶段）**：
       - 头部 `headMesh` 改为与躯干一致的暗灰哑光色（`color: '#475569', emissiveIntensity: 0`，**彻底取消黄色头部高亮**）。
       - 胸口中心创建醒目的高对比双环靶心：外圈白环（半径 `0.17m`）+ 内圈亮红实心圆点（`#ef4444`，半径 `0.13m`，坐标 `(0, 1.24, 0.126)`），让玩家毫无疑问只瞄胸口红点！
  2. **`TrainingScene.getCrosshairErrorToTarget(target: TargetEntity, aimZone?: AimZone)` 误差零点对齐**：
     - 原代码硬编码 `new THREE.Vector3(0, 1.26, 0)`（胸口），导致瞄头时垂直误差恒定偏高 `0.41m`！
     - 修改为：`const anchorY = (aimZone ?? target.aimZone) === 'head' ? 1.67 : 1.24;`
     - 用 `new THREE.Vector3(0, anchorY, 0).applyMatrix4(target.group.matrixWorld)` 计算 `horizDeg`、`vertDeg`、`totalDeg`。
  3. **`TestRunner.tsx` 命中权重计分与顶部阶段指令横幅**：
     - 在屏幕顶部 HUD 下方正中央（`top: 68px, left: '50%', transform: 'translateX(-50%)'`）新增醒目提示横幅：
       - 若当前子试次为 `180° 转身`：青蓝色提示条 `🔄 本阶段目标：凭肌肉记忆一次大幅甩鼠标转身 180° 后点击左键`
       - 若 `plan.aimZone === 'head'`：琥珀黄提示条 `🎯 本阶段目标：瞄准【头部黄点】射击（命中头部 100% 权重 · 躯干 50% 权重）`
       - 若 `plan.aimZone === 'chest'`：亮红/琥珀提示条 `🎯 本阶段目标：瞄准并稳压【胸口红点】中心`
     - 计分权重实现：
       - `st.weightedHits` 替代单纯整数计数：当 `plan.aimZone === 'head'` 时，打中 `headMesh` 累加 `st.weightedHits += 1.0`（扣 2 血直接击倒），打中 `bodyMesh` 累加 `st.weightedHits += 0.5`（扣 1 血，需两枪击倒且单发命中率折半为 50%）；当 `plan.aimZone === 'chest'` 时，命中躯干或头部均记 `st.weightedHits += 1.0`（以胸口红点中心统计残余误差）。

---

### 8.4 修复任务 4：6 大测试模块重构、未开镜硬锁禁射、综合实战满弹匣（30/40 发）与 85%/15% 权重解耦
- **目标文件**：
  1. `src/tests/moduleConfigs.ts`
  2. `src/tests/TestRunner.tsx`
  3. `src/algo/scoring.ts`、`src/algo/fit.ts`、`src/algo/bayes.ts`

- **6 大测试模块终版规范（保持 6 项，覆盖全部实战分工）**：
  1. **模块 ① `flick` — 常规视角（180° 肌肉记忆转身 + 预瞄甩枪）**：
     - 共 10 轮：前 4 轮为 `kind: 'turn180'`（无靶或身后 180° 处生成隐藏基准柱，语音/文字提示向左或向右凭肌肉记忆一次甩到认为刚好 180° 的位置点击左键，直接根据玩家实际甩出的角度 `actualTurnDeg` 与 `180°` 的比值反推该轮肌肉记忆理想滑块，无需开镜）；后 6 轮为 `kind: 'flick'`（30°–120° 预瞄定位，`aimZone: 'chest'`，`requireAds: false`）。两者合并拟合 `general` 滑块。
  2. **模块 ② `tracking` — 腰射快速拉枪（纯瞄准 `targeting`）**：
     - 共 10 轮：`scopeId: 'targeting'`，`requireAds: false`，`aimZone: 'chest'`，**关闭后坐力上跳**（或极微弱视觉震动 `recoilScale: 0`），测试近距离（12m–22m）快速把腰射准星拉到目标红点并跟瞄点击的时机与手感，专门拟合 `targeting`（瞄准/腰射）滑块。
  3. **模块 ③ `reddot` — 红点 / 全息实战压枪与跟枪（`scoping`）**：
     - 共 8~10 轮：**`requireAds: true`（初始未开镜，必须先按右键开红点才能开枪！未开镜按左键完全禁射！）**，`aimZone: 'chest'`，距离 30m–50m，连射 `22` 发（若枪械弹匣 <22 发如裸枪 Vector 19 发则取弹匣上限）。交替包含「开镜微调 + 定点压枪」与「开镜微调 + 左右移动靶跟枪压枪」。
     - **先横后纵解耦数据采集**：水平方向过冲/跟枪误差用于拟合 `scoping` 滑块；垂直方向压枪残余误差 `sprayVertErrorDeg` 存入样本供全局垂直倍率求解。
  4. **模块 ④ `spray` — 2× / 3× 中距离扫射与拉枪压枪（`scope2x` / `scope3x`）**：
     - 共 8~10 轮（2× 与 3× 交替）：**`requireAds: true`（未开镜禁射）**，`aimZone: 'chest'`，距离 40m–75m，连射 `24` 发（受枪械有效弹匣上限约束），交替测试中距离定点扫射与边横移跟枪边压枪。拟合 `scope2x`、`scope3x` 水平滑块并采集垂直残余误差。
  5. **模块 ⑤ `sniper` — 4× / 6× / 8× 高倍镜单点与远距狙击（合并原 4× 与 6×/8×）**：
     - 共 12 轮（`scope4x`、`scope6x`、`scope8x` 各 4 轮）：**`requireAds: true`（未开镜禁射）**，**`aimZone: 'head'`（只亮头部黄点，打头 100% 权重 / 打身 50% 权重，误差对齐头部 `y=1.67m`）**。其中 `4×` 为 90m–130m 连狙/步枪双目标快速拉枪单点；`6×/8×` 为 180m–280m 远距精确微调狙击（含子弹飞行延迟）。
  6. **模块 ⑥ `mixed` — 综合实战链路（满弹匣连续转火压枪，如 30/40 发）**：
     - **轮次精简为 5 轮**（第 1~3 轮大范围采样，第 4~5 轮围绕最优倍速精测，避免连打 5 梭子手酸超时）。
     - **武器与子弹数量**：优先从用户已选的 2–4 把主力枪中选取全自动步枪/冲锋枪，结合用户在「常用枪械」页为该枪选择的弹匣配件得出真实弹匣容量 `magRounds`（**例如 AUG 未装扩容 = `30 发`，装了扩容/快扩 = `40 发`；P90 = `50 发`；Vector 扩容 = `33 发`**）。HUD 右上角实时大字显示剩余弹药：`弹匣：27 / 40 发`。
     - **单轮实战流程**：
       1. 初始处于 `general`（未开镜自由视角），在侧后方 `45°–110°`、距离 `28m–55m` 处生成第 1 个靶（`aimZone: 'chest'`，只亮胸口红点）。
       2. **未开镜硬锁禁射**：在 `!st.isAds` 时，左键点击/按住**绝对不触发开火**（不响枪、不扣子弹、不加 `shotsFired`），屏幕准星下方弹出提示 `⚠️ 请先【右键开镜】再射击`！
       3. 当玩家转身对准目标按下**右键开镜**（切入 `scoping` 红点视野）瞬间：记录未开镜阶段的耗时与开镜瞬间准星距目标的角度偏差，生成一条**低权重（`sampleWeight: 0.15`）的 `general` 辅助样本**。
       4. 开镜后解锁左键全自动扫射：每轮共安排 3 个连续转火靶位（第 1 靶承伤约 `magRounds * 0.3` 发后倒下并在相邻 `12°–22°` 刷出第 2 靶，第 2 靶承伤后刷出第 3 靶，第 3 靶为高血量承伤靶直至玩家**彻底打空整梭子 `magRounds` 发子弹**！），完整覆盖该枪第 1 发至第 30/40 发的全部四段弹道轨迹与开镜转火压枪！
       5. 打空整梭子 `magRounds` 发子弹后本轮结束，将开镜后的命中率、转火过冲、微调次数及 1~40 发全程垂直/水平残余误差生成一条**高权重（`sampleWeight: 0.85`）的 `scoping` 样本**。

- **算法层（`fit.ts` & `bayes.ts`）「先横后纵」解耦与权重升级**：
  1. **`fitOptimalSlider` 支持加权拟合**：样本点 `{ slider, score, weight?: number }` 在二次回归累加 `s0..s4, t0..t2` 及回退加权均值时均乘以 `w = sample.weight ?? 1.0`。
  2. **可选当前灵敏度基准 + 降低职业先验拉扯（原 v2.0 Q1）**：
     - `getBaselineSlider(scopeId, profile)`：若 `profile.currentSens?.enabled` 且对应 `scopeId` 有玩家填入的当前滑块值，则直接以玩家当前滑块值作为阶梯采样中心基准 `baseSlider`；否则才用职业先验均值。
     - `bayes.ts` 中职业先验标准差 `priorStd` 放宽 `1.8` 倍（由 `6` 放宽至 `10.8`，垂直倍率 `std` 由 `0.10` 放宽至 `0.20`），让实测数据占主导，不再把习惯 50 灵敏度的玩家强行拉回 45！
  3. **开镜高权重 vs 腰射/自由视角低权重隔离（第 4 点核心）**：
     - 在 `bayes.ts` 计算 `userGlobalShift`（用于推导未测倍镜）时：开镜类倍镜（`scoping`, `scope2x`..`scope8x`）额外乘以领域权重 `0.85~1.0`，而 `general` 与 `targeting` 领域权重压低至 `0.15`；且**只要存在任意一项开镜倍镜（`scoping`~`scope8x`）的实测结果，所有未测开镜倍镜的推导偏移 100% 仅由已测开镜倍镜加权得出，彻底杜绝自由视角/腰射数据污染开镜推荐值**！
  4. **「先横后纵」解耦求解全局垂直倍率（原 v2.0 Q4）**：
     - 第一步先用各模块水平定位/跟枪得分拟合并融合出各倍镜最终推荐水平滑块 `recommendedSlider[scope]`。
     - 第二步针对模块 ③（红点）、④（2×/3×）、⑥（综合实战开镜段）的所有压枪样本，考虑测试当时所用临时滑块 `trial.sliderUsed` 与最终推荐滑块 `recommendedSlider[trial.scopeId]` 的速度比 $\text{ratio} = 10^{(\text{sliderUsed} - \text{recSlider})/50}$ 及当时用户的基础垂直倍率 `baseVertMult`（若启用当前设置则取 `profile.currentSens.verticalMultiplier`，否则 `1.0`），解耦计算出在最终推荐水平滑块下使垂直残余误差归零所需的 `verticalMultiplier`！
     - 若用户填写了旧设置，在 `report.comparisonWithCurrent` 中计算新旧红点等效垂直速度（$\text{度/计数}_{\text{水平}} \times \text{垂直倍率}$）对比文案，直观解释为什么彻底消除了“高水平滑块 + 0.8 垂直倍率互相抵消”的别扭感。
  5. **结果页每把主力枪配件推荐（原 v2.0 Q6）**：
     - 统计每把主力枪在压枪试次中的平均 `sprayVertErrorDeg` 与 `sprayHorizErrorDeg`：
       - 若垂直上飘明显（`vertErr > 0.6°`）：推荐 `枪口补偿器 + 垂直握把`；
       - 若水平左右晃动大（`horizErr > 0.55°`）：推荐 `枪口补偿器/制退器 + 半截式握把（或斜向握把）`；
       - 若两者均衡稳定：推荐 `枪口制退器/补偿器 + 半截/拇指握把（兼顾开镜与转火）`。

---

### 8.5 修复任务 5：UI 改造（当前灵敏度可选输入、枪械 4 槽配装器、参数手动编辑页）
- **目标文件**：
  1. `src/ui/SetupPage.tsx`：新增可折叠/开关卡片「可选：输入我当前的 PUBG 游戏灵敏度作为测试基准」（含常规、瞄准、开镜红点、2×~8× 常用项及当前垂直灵敏度倍率 `0.50–2.00`；默认关闭，关闭时完全按 DPI 自动定基准）。
  2. `src/ui/WeaponsPage.tsx`：在页面下方（或每把被勾选的主力枪卡片展开区）新增**「已选主力枪械配件配置」面板**：
     - 为每把已勾选枪械展示 4 个下拉/胶囊选择器：**枪口**、**握把**、**弹匣**、**枪托**（不在 `weapon.supportedAttachments[slot]` 内的选项不显示；若该槽仅支持无配件，则置灰显示 `自带/无槽位`）。
     - 每把枪右上角配 **「一键满配（含扩容）」** 与 **「一键裸枪」** 快捷按钮。
     - 实时动态刷新该枪装配后的核心指标徽章：**`弹匣容量：40 发`**、**`有效垂直后坐：0.55° (-28%)`**、**`有效水平后坐：0.22° (-20%)`**。
  3. **新增 `src/ui/DataEditorPage.tsx`**（并在 `src/App.tsx` 侧边栏底部导航增加 `枪械与配件数据` Tab）：
     - 分「枪械参数表」与「配件属性表」两个子标签，允许玩家直接修改任意枪械的初速、基础弹匣、扩容弹匣、裸枪垂直/水平后坐、首射倍率、四段弹道倍率，以及任意配件的垂直/水平减免系数。
     - 修改后通过 `electronAPI` 持久化保存在本地 `mousesense-data.json` 的 `customWeapons` / `customAttachments` 字段中；右上角提供醒目的 **「一键恢复蓝洞最新默认数据」** 按钮。
  4. `src/ui/ResultsPage.tsx`：保持原有推荐表、雷达图、拟合曲线、复制/导出 PNG 与历史记录联动不变；在推荐表下方或右侧新增（仅在有数据时渲染）：①「新旧灵敏度等效垂直速度对比」提示卡；②「主力枪械专属配件推荐」小卡片。

---

### 8.6 修复任务 6：目录结构纯净封装与醒目无黑框 `双击启动_MouseSense.exe`
- **目标文件**：`scripts/package-portable.mjs`
- **封装结构目标**：
  ```text
  D:\AiProgram\mousesense\
  ├── 双击启动_MouseSense.exe          <-- [新增] 项目根目录一键醒目启动器（无黑框）
  ├── release\
  │   └── MouseSense_便携版\           <-- [新增] 可直接压缩发给任何小白玩家的纯净发布包
  │       ├── 双击启动_MouseSense.exe  <-- 最外层唯一 EXE！一眼就能找到
  │       ├── 使用说明（必看）.txt     <-- 三步傻瓜式中文说明
  │       └── runtime\                 <-- 所有几十个底层 DLL / pak / locales / resources 全收进这里
  │           ├── MouseSenseCore.exe
  │           ├── resources\app\...
  │           └── (ffmpeg.dll, icudtl.dat, ...)
  ```
- **具体实现步骤（零外部依赖，本机已验证 `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe` 可用）**：
  1. 在 `scripts/package-portable.mjs` 中：
     - 目标发布目录设为 `release/MouseSense_便携版`，其内部运行库目录为 `release/MouseSense_便携版/runtime`。
     - 将 `node_modules/electron/dist` 完整复制到 `runtime/`，将 `runtime/electron.exe` 重命名为 `runtime/MouseSenseCore.exe`，删除 `default_app.asar`，并将编译好的 `dist/`、`dist-electron/` 与精简 `package.json` 写入 `runtime/resources/app/`。
  2. 生成一小段临时 C# 启动器源码（使用 `/target:winexe` 编译，纯 GUI 子系统，**双击零黑框闪烁、0.1 秒瞬时拉起**）：
     ```csharp
     using System;
     using System.Diagnostics;
     using System.IO;
     using System.Windows.Forms;

     class Program {
       [STAThread]
       static void Main() {
         string baseDir = AppDomain.CurrentDomain.BaseDirectory;
         string[] candidates = new string[] {
           Path.Combine(baseDir, "runtime", "MouseSenseCore.exe"),
           Path.Combine(baseDir, "release", "MouseSense_便携版", "runtime", "MouseSenseCore.exe"),
           Path.Combine(baseDir, "release", "MouseSense-win32-x64", "MouseSense.exe")
         };
         foreach (string p in candidates) {
           if (File.Exists(p)) {
             ProcessStartInfo psi = new ProcessStartInfo(p);
             psi.WorkingDirectory = Path.GetDirectoryName(p);
             psi.UseShellExecute = false;
             Process.Start(psi);
             return;
           }
         }
         MessageBox.Show("未找到 MouseSense 核心运行库（runtime\\MouseSenseCore.exe），请确认不要把启动器单独拖出文件夹运行。", "MouseSense 启动提示", MessageBoxButtons.OK, MessageBoxIcon.Warning);
       }
     }
     ```
  3. 在 `scripts/package-portable.mjs` 中通过 `execFileSync('C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe', ['/nologo', '/target:winexe', '/optimize+', '/r:System.Windows.Forms.dll', `/out:${launcherOutPath}`, tempCsPath])` 编译出 `release/MouseSense_便携版/双击启动_MouseSense.exe`，并复制一份到项目根目录 `D:\AiProgram\mousesense\双击启动_MouseSense.exe`，随后删除临时 `.cs` 文件與旧的散乱发布目录（可选清理 `release/MouseSense-win32-x64`）。
  4. 自动写入 `release/MouseSense_便携版/使用说明（必看）.txt`，用通俗三步说明：① 双击本文件夹内的「双击启动_MouseSense.exe」即可打开，无需安装、无需联网；② 如需发给朋友，请把整个「MouseSense_便携版」文件夹一起打包发送，不要只单独拖出 exe；③ 测试前请关闭 Windows 鼠标「提高指针精确度」。

---

### 8.7 验收清单（供执行模型完成后自检）
1. `npx tsc --noEmit`：**0 类型错误**。
2. `npm test`（`vitest run`）：补充四段式后坐力、加权曲线拟合、「先横后纵」解耦与旧历史记录兼容单测后 **全部通过**。
3. `npm run pack:portable`：成功生成 `release/MouseSense_便携版/双击启动_MouseSense.exe`（外层无杂乱 DLL）及根目录 `双击启动_MouseSense.exe`。
4. 启动实测核对：
   - 基础设置页右上角鼠标设备名**无任何乱码**；可选展开输入当前游戏灵敏度。
   - 常用枪械页每把已选枪下方可配**枪口/握把/弹匣/枪托**，选 AUG + 扩容弹匣显示 **40 发**。
   - 测试中按阶段**只亮黄头或只亮红胸**，顶部有明确文字提示；需开镜模块在**未开镜时按左键完全打不出子弹**。
   - 第 6 项「综合实战链路」转身右键开红点后可连续打满 **30 发 / 40 发** 整梭子转火压枪，前中后段后坐力差异清晰可感。

# MouseSense — PUBG: Find Your Optimal Mouse Sensitivity

> **PUBG 离线鼠标灵敏度推荐器（v2）**  
> An offline 3D aim trainer & Bayesian sensitivity calibrator for PUBG (PC).

MouseSense 是一款完全离线的 Windows 桌面软件，通过 **6 个实战分工 3D 训练场测试**，结合心理物理学阶梯采样、加权二次曲线拟合与「先横后纵」解耦算法，为玩家推荐与 PUBG PC 端设置一一对应的灵敏度参数与主力枪械配件方案。

---

## 核心特性 / Key Features

- **精准还原游戏手感**：内置 PUBG 指数型灵敏度公式（`LastConvertedSensitivity = 0.002 × 10^(S/50)`），支持 **TPP（FOV 80）** 与 **FPP（FOV 80–103）**，并可选输入当前游戏内灵敏度作为基准及新旧对比。
- **21 把枪械库 + 4 槽配件 + 四段式后坐力**：支持勾选 2–4 把主力枪械，选配枪口 / 握把（含斜向握把等最新正式服参数）/ 弹匣（如 AUG 扩容 40 发）/ 枪托，真实模拟 1 / 2–10 / 11–25 / 26–40+ 发弹道轨迹，并支持在「枪械与配件数据」页手动校准与一键恢复默认。
- **6 大实战测试模块**：
  1. **常规视角（180° 盲甩转身 + 预瞄）**
  2. **腰射快速拉枪（`targeting`）**
  3. **红点 / 全息压枪与跟枪**（未开镜硬锁禁射）
  4. **2× / 3× 中距离扫射**（未开镜硬锁禁射）
  5. **4× / 6× / 8× 高倍镜单点与狙击**（只亮头部黄点，打头 100% / 打身 50% 权重）
  6. **综合实战链路（满弹匣连续转火）**（自由视角 15% + 开镜压枪 85% 领域隔离，打空 30/40 发整梭子）
- **结果与校验**：输出全套游戏内滑块整数值与 `cm/360`、全局垂直灵敏度倍率、六维雷达图、拟合曲线、主力枪专属配件建议、一键复制、导出 PNG 图片及游戏内 360° 校验引导。

---

## 本地开发与打包 / Development & Build

### 环境要求 / Prerequisites
- Node.js 18+（Windows 下打包便携版需系统自带 .NET Framework `csc.exe`）

### 常用命令 / Commands

```bash
# 安装依赖
npm install

# 运行类型检查与单元测试
npx tsc --noEmit
npm test

# 启动开发模式
npm run dev

# 构建并生成纯净便携版（output: release/MouseSense_便携版/）
npm run pack:portable
```

---

## 技术栈 / Tech Stack

- **桌面壳**：Electron + TypeScript
- **前端与 3D 引擎**：React + Vite + Three.js + ECharts
- **测试**：Vitest

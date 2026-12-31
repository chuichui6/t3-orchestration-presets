# T3 Orchestration Presets（T3 Code 多模型编排预设插件）

<p align="center">
  <a href="./README.md">English</a> · <strong>简体中文</strong>
</p>

> **专为官方原版 [T3 Code](https://github.com/pingdotgg/t3code) 打造的纯前端多模型编排预设、角色路由与并行任务控制扩展。**
>
> **零后台伴侣 · 零服务端魔改 · 内置中英互译 · Windows / macOS / Linux 开箱即用。**

---

## 功能亮点

官方原版 T3 Code 本身已经支持跨模型委派子任务（`delegate_task`），但如果你想快速切换不同的分工方案（例如：**指挥/规划用强推理模型 → 执行用高速写码模型 → 交付前独立只读评审**）、调整并发上限，或临时切回单代理模式，通常只能反复手改 `AGENTS.md` 或每轮手动重复要求。

**T3 Orchestration Presets** 在聊天输入框底部新增一个轻量级 **「编排 / Orchestrate」** 控制面板，让你用鼠标一键搞定全套分工：

- **三档运行模式（关闭 / 编排 / 单代理）**
  - **关闭（Off）** *(默认)*：发送的提示词 100% 原样不动，与官方原版体验完全一致；
  - **编排（Orchestrate）**：发送时自动附带紧凑的 `<t3_orchestration_policy>` 策略块，明确指定各角色的 `providerInstanceId` 与 `model`、并发上限、评审步骤与保护规则；
  - **单代理（Single）**：单代理锁定模式——无需修改全局 `AGENTS.md`，临时要求主线程直接完成任务，禁止自动派发子代理。
- **实时模型列表与四角色分工**：直接读取官方 T3 Code 当前已启用的全部提供商与模型，自由分配 **指挥（Lead） / 规划（Plan） / 执行（Build） / 评审（Review，可选）**；支持手动输入自定义模型 ID、一键 **同步当前** 输入框模型、以及 **用指挥模型新开对话**。
- **自定义预设与 JSON 分享**：支持新建、一键应用、覆盖更新、重命名、删除、JSON 导出/导入（最多保存 30 个预设），保存在本地 `localStorage` 并自动跨窗口同步。
- **并行控制与规则护栏**：支持设置并行任务上限（`1 串行` ～ `5`）、指挥命令行阈值（`3～30`）、路由回执开关、避免直连 SSH 提示、自定义「禁止自动委派的模型」列表、附加路由说明，并支持点 **预览（Preview）** 实时查看即将注入的完整策略文本。
- **聊天气泡与历史记录完全干净**：
  - 自动跳过 `/compact`、`/review` 等斜杠命令；
  - 在聊天气泡渲染、复制消息、生成提示词链接、方向键翻历史以及回退（Rewind）时，自动剥离隐藏策略标签，界面不刷屏、不留垃圾字符。
- **内置中英互译**：首次打开自动按 T3 Code / 系统语言适配中英文，面板顶部支持 **`中文 / EN`** 一键实时切换并记忆偏好。

---

## 界面预览

| 编排面板（中文） | 规则护栏与策略实时预览（中文） |
| :---: | :---: |
| ![编排面板 中文](./media/panel-zh.webp) | ![规则与预览 中文](./media/rules-preview-zh.webp) |

| Orchestration Panel (EN) | Rules & Live Policy Preview (EN) |
| :---: | :---: |
| ![Orchestration Panel EN](./media/panel-en.webp) | ![Rules and Policy Preview EN](./media/rules-preview-en.webp) |

---

## 安装方法（官方原版 T3 Code）

### 方式一：通过 `t3extensions` CLI 一键安装（推荐）

```bash
# 通过清单直链安装（立即可用）
npx t3extensions install https://raw.githubusercontent.com/chuichui6/t3-orchestration-presets/main/t3/orchestration-presets.json

# 或待 t3extensions.com 收录合并后，直接使用短名称安装：
# npx t3extensions install @chuichui6/orchestration-presets

# 查看安装目录路径
npx t3extensions path
```

随后在官方原版 **T3 Code 桌面端** 中完成一次挂载：
1. 打开菜单 **查看 → 使用自定义前端…**（英文为 **View → Use Custom Frontend…**；Windows/Linux 若隐藏了菜单栏可先按 **`Alt`** 键）；
2. 粘贴上面 `npx t3extensions path` 打印出的目录路径；
3. 点击 **信任并使用（Trust and Use）** 即可，以后每次打开软件都会自动生效。

### 方式二：从 GitHub Releases 手动下载

1. 前往 [Releases 页面](https://github.com/chuichui6/t3-orchestration-presets/releases) 下载 `orchestration-presets-vX.Y.Z.tar.gz`，解压到本地任意文件夹（确保 `index.html` 直接位于该文件夹根目录）；
2. 在官方原版 T3 Code 桌面端打开 **查看 → 使用自定义前端…**，选择该文件夹并点击 **信任并使用**。

> 如需随时恢复官方内置界面，点击 **查看 → 重置为内置前端（Reset to Built-in Frontend）** 即可，不会影响任何对话记录。

---

## 快速上手建议

1. 点开聊天框底部的 **「编排」** 按钮，将顶部模式切到 **「编排」**；
2. 推荐分工示例：
   - **指挥（Lead）**：综合能力稳的主力模型（当前聊天窗口）；
   - **规划（Plan）**：擅长架构与长推理的模型（只在复杂任务时委派；与指挥选同一个则不重复派发）；
   - **执行（Build）**：写代码快、额度足的模型（扛主要编码与测试任务）；
   - **评审（Review）**：打开「执行后只读评审」，选一个细心的模型在交付前做只读复核；
3. 点击 **「存为预设」** 保存方案，以后换任务类型（日常开发 / 深度重构 / 严格单代理）点一下即可切换。

---

## 原理说明与安全透明性

- **零外部服务、零遥测上报**：所有配置与预设仅保存在你本机浏览器的 `localStorage`（`t3.orchestrationPresets.state.v1` 与 `t3.orchestrationPresets.locale.v1`），不连接任何第三方服务器；
- **极简可审计补丁**：仅对上游 `apps/web` 做 **4 处锚点挂载**（见 [overlay/apply-patches.mjs](./overlay/apply-patches.mjs)）：
  1. `apps/web/src/components/chat/ComposerControlsBar.tsx` — 挂载 `<OrchestrationPresetsControl />` 按钮；
  2. `apps/web/src/components/ChatView.logic.ts` — 在 `formatOutgoingPrompt` 中附带编排策略块（自动跳过斜杠命令）；
  3. `apps/web/src/components/chat/TimelineUserMessageRow.tsx` — 在渲染与复制用户消息气泡时自动剥离策略块；
  4. `apps/web/src/components/chat/composerPromptHistory.ts` — 在方向键历史回溯与回退（Rewind）时自动剥离策略块。
- **关于约束级别**：本插件完全不修改官方 T3 Code 服务端二进制程序，因此属于**提示词级编排策略（软约束）**，兼顾安全性、轻量体量与跟随官方版本快速升级的能力。

---

## 从源码自行构建

需要 Node.js `>= 22.18`，以及一份已完成 `pnpm install` 的本地 [`pingdotgg/t3code`](https://github.com/pingdotgg/t3code) 仓库。

```bash
# 运行全部单元测试
npm test

# 隔离构建前端至 ./dist（绝不修改你的上游 T3 Code 工作区，内置隐私泄露审计）
node scripts/build-frontend.mjs --upstream-repo /path/to/t3code --ref HEAD

# 打包 Release 归档并校验 t3extensions 清单 schema
node scripts/package-release.mjs --t3-version 0.1.18 --update-manifest
```

---

## 开源协议

[MIT](./LICENSE) — 独立社区自定义前端项目，基于 [T3 Code](https://github.com/pingdotgg/t3code)（MIT）构建，与 T3 Tools, Inc. 无官方隶属关系。

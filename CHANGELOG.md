# Changelog / 更新日志

All notable changes to **T3 Orchestration Presets** are documented in this file.

本项目所有重要变更均记录于此。

---

## [0.1.0] - 2026-12-31

### English

#### Added
- **Zero-Companion Pure-Frontend Architecture**: Runs directly inside official T3 Code (`v0.1.18`) via **View → Use Custom Frontend…** with zero local companion daemon, zero backend fork, and zero telemetry.
- **Composer Orchestration Control**: Added an `Orchestrate` trigger button and popover panel to `ComposerControlsBar` with three modes:
  - `Off` (default — outgoing prompts remain completely untouched)
  - `Orchestrate` (injects compact `<t3_orchestration_policy>` role routing & parallelism directives)
  - `Single` (Single-Agent Lock to prevent automatic subagent delegation without editing `AGENTS.md`)
- **Live Provider & Role Routing**: Reads enabled T3 Code providers and models directly from live frontend state for **Lead**, **Plan**, **Build**, and optional **Post-execution Review** roles, with custom model ID editing, one-click **Sync Lead**, and **New thread as Lead**.
- **Custom Presets & Sharing**: Create, apply, update, rename, delete, and JSON export/import up to 30 named presets persisted in `localStorage` with multi-window sync and strict corruption recovery.
- **Parallelism & Guardrails**: Configurable max parallel workers (`1 Serial` to `5`), lead shell command threshold (`3–30`), visible routing receipt, avoid-direct-SSH hint, custom restricted-model avoid list, optional extra routing note, and live **Preview** of the exact injected policy.
- **Clean Bubble & History Stripping**: Automatically strips `<!-- t3-orchestration:start -->...<!-- t3-orchestration:end -->` blocks from rendered user bubbles, message copy, prompt links, Up-arrow prompt history, and turn rewind (while skipping slash commands like `/compact` and `/review`).
- **Built-in English / 中文 Toggle**: Auto-detects UI/system language on first load and provides an instant `中 / EN` toggle in the panel header with local persistence.
- **Isolated Build & `t3extensions` Packaging**: Added Shadow-Junction isolated frontend builder (`scripts/build-frontend.mjs`), security/leak auditor, release packager (`scripts/package-release.mjs`), and schema-validated manifest (`t3/orchestration-presets.json`).

#### Verification
- **Unit Tests**: `18 / 18` passing across 4 suites (`apply-patches.test.ts`, `orchestrationI18n.test.ts`, `orchestrationPresets.logic.test.ts`, `orchestrationPrompt.logic.test.ts`).
- **Production Build & Security Audit**: Built cleanly against upstream T3 Code `v0.1.18` (`31582183`), `0` symlinks, `0` personal path/secret leaks, zero mutation of upstream checkout.
- **Release Archive**: `orchestration-presets-v0.1.0.tar.gz` (`1117` entries, `77.68 MB`, `t3extensions` frontend manifest schema validated).

---

### 中文

#### 新增功能
- **零伴侣纯前端架构**：通过官方 T3 Code（`v0.1.18`）的 **查看 → 使用自定义前端…** 直接加载，无需后台伴侣进程、无需魔改服务端、零遥测上报。
- **输入框编排控制面板**：在 `ComposerControlsBar` 新增编排按钮与弹出面板，支持三档运行模式：
  - **关闭（Off）**（默认——发送的提示词 100% 原样不动）
  - **编排（Orchestrate）**（自动附加紧凑的 `<t3_orchestration_policy>` 角色路由与并行策略）
  - **单代理（Single）**（单代理锁定，无需改 `AGENTS.md` 即可临时禁止自动派发子代理）
- **实时模型列表与四角色路由**：直接读取官方 T3 Code 当前启用的提供商与模型，分配 **指挥 / 规划 / 执行 / 评审** 角色；支持手动输入模型 ID、一键 **同步当前** 与 **用指挥模型新开对话**。
- **自定义预设与 JSON 分享**：支持新建、一键切换、覆盖更新、重命名、删除、JSON 导入/导出（最多 30 个预设），保存在本地 `localStorage` 并支持多窗口同步与损坏恢复。
- **并行控制与规则护栏**：支持并行任务上限（`1 串行`～`5`）、指挥命令阈值（`3～30`）、路由回执开关、避免直连 SSH、自定义禁止自动委派模型列表、附加路由说明，以及**策略实时预览**。
- **气泡与历史自动隐藏**：发送时自动跳过 `/compact`、`/review` 等斜杠命令；在消息气泡渲染、复制、提示词链接、方向键翻历史及回退（Rewind）时自动剥离隐藏标签，界面保持干净。
- **内置中英互译**：首次打开自动按界面/系统语言适配中英文，面板顶部支持 **`中文 / EN`** 一键实时切换并记忆偏好。
- **隔离构建与 `t3extensions` 发布链**：提供无污染隔离构建脚本（`scripts/build-frontend.mjs`）、隐私泄露审计、发布包打包与 `t3/orchestration-presets.json` 清单 schema 校验脚本（`scripts/package-release.mjs`）。

#### 测试与验证
- **单元测试**：4 个测试套件共 **18 / 18 全部通过**（补丁幂等性、中英词条对齐、预设状态机与损坏恢复、提示词注入与剥离往返）。
- **生产构建与安全审计**：基于上游 T3 Code `v0.1.18`（`31582183`）隔离编译通过，**0 符号链接、0 个人路径或密钥泄露**，上游仓库工作区零改动。
- **发布归档**：已生成 `orchestration-presets-v0.1.0.tar.gz`（`1117` 个文件，`77.68 MB`），`t3/orchestration-presets.json` 清单校验通过。

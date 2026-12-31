# T3 Orchestration Presets

<p align="center">
  <strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a>
</p>

> **Pure-frontend multi-model orchestration presets, role routing, and parallel worker controls for official [T3 Code](https://github.com/pingdotgg/t3code).**
>
> **Zero companion server · Zero backend fork · Works out of the box on Windows, macOS, and Linux.**

---

## What It Does / 功能简介

Official T3 Code already lets agents delegate tasks across providers (`delegate_task`), but switching role setups (for example: **Plan with Claude/Gemini → Build with Codex → Read-only Review**) or capping parallel workers usually means hand-editing `AGENTS.md` or repeating instructions every turn.

**T3 Orchestration Presets** adds a lightweight **Orchestrate** control directly to the composer bar:

- **3 Modes (`Off` / `Orchestrate` / `Single`)**
  - **Off** *(default)*: Outgoing prompts are sent 100% untouched.
  - **Orchestrate**: Automatically attaches a compact `<t3_orchestration_policy>` block specifying role targets (`target.providerInstanceId` & `target.model`), parallelism cap, review pass, and guardrails.
  - **Single**: Single-Agent Lock — tells the model to handle the turn directly without spawning subagents (without editing your global `AGENTS.md`).
- **Role Routing**: Assign any of your live enabled T3 Code providers & models to **Lead**, **Plan**, **Build**, and optional **Post-execution Review** (plus custom model ID override & "Sync Lead" / "New thread as Lead").
- **Custom Presets + JSON Share**: Save, apply, update, rename, delete, export, and import named presets (stored locally in `localStorage` with multi-window sync).
- **Parallelism & Guardrails**: Pick max parallel workers (`1 Serial` to `5`), lead shell threshold (`3–30`), visible routing receipt, avoid-direct-SSH hint, custom restricted-model list, and optional extra routing note.
- **Clean Chat Bubbles & Live Preview**:
  - Injected policy blocks are automatically stripped from rendered chat bubbles, message copy, prompt links, and Up-arrow history / turn rewind.
  - Click **Preview** in the panel footer anytime to inspect the exact policy text before sending.
- **Built-in English / 中文 Toggle**: Auto-detects browser/T3 Code language and lets you switch between English and Simplified Chinese in one click right inside the panel header.

---

## Screenshots / 界面预览

| Orchestration Panel (EN) | Rules & Live Policy Preview (EN) |
| :---: | :---: |
| ![Orchestration Panel EN](./media/panel-en.webp) | ![Rules and Policy Preview EN](./media/rules-preview-en.webp) |

| 编排面板（中文） | 规则护栏与策略实时预览（中文） |
| :---: | :---: |
| ![编排面板 中文](./media/panel-zh.webp) | ![规则与预览 中文](./media/rules-preview-zh.webp) |

---

## Install in Official T3 Code / 安装方法

### Option 1: Via `t3extensions` CLI (Recommended)

Listed on [t3extensions.com/chuichui6/orchestration-presets](https://t3extensions.com/chuichui6/orchestration-presets):

```bash
npx t3extensions install @chuichui6/orchestration-presets
npx t3extensions path
```

Then in official **T3 Code Desktop**:
1. Open **View → Use Custom Frontend…** *(press `Alt` on Windows/Linux if the menu bar is hidden)*
2. Paste the folder path printed by `npx t3extensions path`
3. Click **Trust and Use**

### Option 2: Manual Download from GitHub Releases

1. Download `orchestration-presets-vX.Y.Z.tar.gz` from [Releases](https://github.com/chuichui6/t3-orchestration-presets/releases) and extract it to a local folder (make sure `index.html` is directly inside that folder).
2. In official **T3 Code Desktop**, open **View → Use Custom Frontend…**, choose that folder, and click **Trust and Use**.

> To revert to T3 Code's built-in UI at any time, open **View → Reset to Built-in Frontend**.

---

## How It Works (Security & Transparency)

- **Zero external servers / zero telemetry**: All configuration and presets stay strictly inside your browser's `localStorage` (`t3.orchestrationPresets.state.v1`).
- **Minimal, auditable overlay**: Touches only **4 anchor points** in upstream `apps/web`:
  1. `apps/web/src/components/chat/ComposerControlsBar.tsx` — mounts `<OrchestrationPresetsControl />`
  2. `apps/web/src/components/ChatView.logic.ts` — attaches the policy block in `formatOutgoingPrompt` (skips slash commands like `/compact` and `/review`)
  3. `apps/web/src/components/chat/TimelineUserMessageRow.tsx` — strips the fenced policy block when rendering and copying user bubbles
  4. `apps/web/src/components/chat/composerPromptHistory.ts` — strips the fenced policy block during Up-arrow history recall and turn rewind
- **Note on enforcement**: Because this extension never modifies T3 Code's server binary, policies are prompt-level orchestration directives (soft enforcement). Slash commands are always left untouched.

---

## Build From Source / 从源码构建

Requires Node.js `>= 22.18` and a local checkout of [`pingdotgg/t3code`](https://github.com/pingdotgg/t3code) with `pnpm install` completed.

```bash
# Run unit tests
npm test

# Build isolated custom frontend into ./dist (never modifies your upstream checkout)
node scripts/build-frontend.mjs --upstream-repo /path/to/t3code --ref HEAD

# Package release tarball and validate t3extensions manifest
node scripts/package-release.mjs --t3-version 0.1.18 --update-manifest
```

---

## License

[MIT](./LICENSE) — Built as an independent community custom frontend for [T3 Code](https://github.com/pingdotgg/t3code) (MIT). Not affiliated with T3 Tools, Inc.

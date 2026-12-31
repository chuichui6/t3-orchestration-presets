/**
 * Prompt directive formatting and display-layer stripping for pure-frontend T3 Orchestration Presets.
 *
 * - Appends a compact, HTML-comment-fenced `<t3_orchestration_policy>` block to outgoing user
 *   prompts when orchestration or single-agent lock is active.
 * - Skips slash commands (e.g. `/compact`, `/review`) and empty messages.
 * - Deterministically strips the fenced block when rendering user bubbles, copying messages,
 *   or recalling composer prompt history / rewinding turns.
 */

import {
  clampDirectShellCommands,
  clampParallelWorkers,
  loadOrchestrationStore,
  normalizeAvoidModels,
  normalizeCustomInstructions,
  type KeyValueStorage,
  type OrchestrationConfig,
  type OrchestrationMode,
  type OrchestrationRole,
  type OrchestrationStoreState,
} from "./orchestrationPresets.logic.ts";

export const ORCHESTRATION_BLOCK_START = "<!-- t3-orchestration:start -->";
export const ORCHESTRATION_BLOCK_END = "<!-- t3-orchestration:end -->";

// Matches upstream T3 Code slash command detection (skips `/compact`, `/review`, etc.,
// while still allowing POSIX file paths like `/home/user/app.ts crashed`).
const SLASH_COMMAND_PATTERN = /^\/[A-Za-z0-9][A-Za-z0-9_.:-]*(?:$|\s)/;

export interface ActiveOrchestrationRuntimeContext {
  readonly currentProvider?: string | null | undefined;
  readonly currentInstanceId?: string | null | undefined;
  readonly currentModel?: string | null | undefined;
}

export interface StrippedOrchestrationMessage {
  readonly text: string;
  readonly hadPolicy: boolean;
  readonly mode: OrchestrationMode | null;
  readonly presetName: string | null;
}

// Tracks the live selected provider instance ID from the composer bar so directive
// formatting knows the exact instanceId even when formatOutgoingPrompt only receives driverKind.
let activeComposerInstanceId: string | null = null;

export function setActiveOrchestrationComposerInstanceId(instanceId: string | null): void {
  activeComposerInstanceId = instanceId && instanceId.trim() ? instanceId.trim() : null;
}

export function getActiveOrchestrationComposerInstanceId(): string | null {
  return activeComposerInstanceId;
}

function escapeXmlAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function unescapeXmlAttr(value: string): string {
  return value
    .replaceAll("&gt;", ">")
    .replaceAll("&lt;", "<")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");
}

function formatRoleTarget(provider: string, model: string): string {
  return `${provider.trim()}/${model.trim()}`;
}

function isSameRoleTarget(
  a: Pick<OrchestrationRole, "provider" | "model">,
  b: Pick<OrchestrationRole, "provider" | "model">,
): boolean {
  return (
    a.provider.trim().toLowerCase() === b.provider.trim().toLowerCase() &&
    a.model.trim().toLowerCase() === b.model.trim().toLowerCase()
  );
}

function matchesCurrentThread(
  roleProvider: string,
  roleModel: string,
  runtime?: ActiveOrchestrationRuntimeContext,
): boolean {
  if (!runtime) return false;
  const currentModel = runtime.currentModel?.trim().toLowerCase() ?? "";
  if (!currentModel || currentModel !== roleModel.trim().toLowerCase()) {
    return false;
  }
  const rp = roleProvider.trim().toLowerCase();
  const candidates = [
    runtime.currentInstanceId?.trim().toLowerCase() ?? "",
    runtime.currentProvider?.trim().toLowerCase() ?? "",
  ].filter(Boolean);
  return candidates.includes(rp);
}

export function buildOrchestrationPolicyBody(
  config: OrchestrationConfig,
  options?: {
    readonly presetName?: string | null | undefined;
    readonly runtime?: ActiveOrchestrationRuntimeContext | undefined;
  },
): string | null {
  if (config.mode === "off") {
    return null;
  }

  const presetAttr =
    options?.presetName && options.presetName.trim().length > 0
      ? ` preset="${escapeXmlAttr(options.presetName.trim())}"`
      : "";

  if (config.mode === "single_agent") {
    const lines = [
      `<t3_orchestration_policy mode="single_agent"${presetAttr}>`,
      "Single-agent lock is active for this turn. Handle the request directly in this thread. Do not call delegate_task, invoke_subagent, or spawn subagents unless the user explicitly asks to delegate in this message.",
    ];
    const customNote = normalizeCustomInstructions(config.customInstructions);
    if (customNote) {
      lines.push(`Additional note: ${customNote}`);
    }
    lines.push("</t3_orchestration_policy>");
    return lines.join("\n");
  }

  const maxWorkers = clampParallelWorkers(config.maxParallelWorkers);
  const maxShell = clampDirectShellCommands(config.maxDirectShellCommands);
  const avoidModels = normalizeAvoidModels(config.avoidModels);
  const customNote = normalizeCustomInstructions(config.customInstructions);

  const commanderTarget = formatRoleTarget(config.commander.provider, config.commander.model);
  const plannerTarget = formatRoleTarget(config.planner.provider, config.planner.model);
  const executorTarget = formatRoleTarget(config.executor.provider, config.executor.model);
  const reviewerTarget = formatRoleTarget(config.reviewer.provider, config.reviewer.model);

  const alreadyOnExecutor = matchesCurrentThread(
    config.executor.provider,
    config.executor.model,
    options?.runtime,
  );
  const samePlannerAsCommander = isSameRoleTarget(config.planner, config.commander);
  const samePlannerAsExecutor = isSameRoleTarget(config.planner, config.executor);

  const lines: Array<string> = [
    `<t3_orchestration_policy mode="orchestrate"${presetAttr} max_parallel_workers="${maxWorkers}">`,
  ];

  if (alreadyOnExecutor) {
    lines.push(
      samePlannerAsExecutor
        ? `This thread is already running on the Executor model (${executorTarget}). Handle planning and execution directly in this thread without delegating planning or execution.`
        : `This thread is already running on the Executor model (${executorTarget}). Execute the task directly; only delegate complex architecture/planning to ${plannerTarget} when needed.`,
    );
  } else {
    lines.push(
      `Role routing for medium/large tasks: Commander=${commanderTarget} (coordinate, decide, <=${maxShell} direct shell checks), Executor=${executorTarget} (use delegate_task with target.providerInstanceId="${config.executor.provider}" and target.model="${config.executor.model}").`,
    );
    if (!samePlannerAsCommander) {
      lines.push(
        `For complex architecture or multi-step planning, delegate planning to Planner=${plannerTarget} (target.providerInstanceId="${config.planner.provider}", target.model="${config.planner.model}", role="design").`,
      );
    }
    lines.push(
      "Keep small Q&A, quick lookups, or explicit single-agent requests direct in this thread without unnecessary delegation.",
    );
  }

  lines.push(
    maxWorkers === 1
      ? "Parallelism limit: 1 (run delegated work strictly serially, one child at a time)."
      : `Parallelism limit: at most ${maxWorkers} concurrent delegated workers at a time.`,
  );

  if (config.reviewEnabled) {
    lines.push(
      `Post-execution review is enabled: after medium/large execution work finishes and before final delivery, run one read-only review via delegate_task with role="review", title prefixed "[T3-AUDIT]", target.providerInstanceId="${config.reviewer.provider}", target.model="${config.reviewer.model}". Skip review for simple Q&A or if already reviewed.`,
    );
  }

  if (config.blockDirectSsh) {
    lines.push("Avoid running direct SSH commands from the commander thread; delegate remote work instead.");
  }

  if (avoidModels.length > 0) {
    lines.push(`Do not auto-delegate to these restricted models unless explicitly requested by the user: ${avoidModels.join(", ")}.`);
  }

  if (customNote) {
    lines.push(`Additional routing note: ${customNote}`);
  }

  if (config.visibleReceipt) {
    lines.push(
      "End your final reply with a single short footer line: `> [Orchestration] <primary model> -> <direct or delegated target> (<short reason>)`.",
    );
  }

  lines.push("</t3_orchestration_policy>");
  return lines.join("\n");
}

export function formatOrchestrationPolicyBlock(
  config: OrchestrationConfig,
  options?: {
    readonly presetName?: string | null | undefined;
    readonly runtime?: ActiveOrchestrationRuntimeContext | undefined;
  },
): string | null {
  const body = buildOrchestrationPolicyBody(config, options);
  if (!body) return null;
  return `${ORCHESTRATION_BLOCK_START}\n${body}\n${ORCHESTRATION_BLOCK_END}`;
}

export function resolveActivePresetName(state: OrchestrationStoreState): string | null {
  if (!state.activePresetId) return null;
  const preset = state.presets.find((item) => item.id === state.activePresetId);
  return preset?.name ?? null;
}

export function appendOrchestrationPolicyToPrompt(
  promptText: string,
  config: OrchestrationConfig | null,
  options?: {
    readonly presetName?: string | null | undefined;
    readonly runtime?: ActiveOrchestrationRuntimeContext | undefined;
  },
): string {
  if (!config || config.mode === "off") {
    return promptText;
  }
  const trimmed = promptText.trim();
  if (!trimmed || SLASH_COMMAND_PATTERN.test(trimmed)) {
    return promptText;
  }
  if (promptText.includes(ORCHESTRATION_BLOCK_START)) {
    return promptText;
  }
  const block = formatOrchestrationPolicyBlock(config, options);
  if (!block) {
    return promptText;
  }
  return `${promptText}\n\n${block}`;
}

/**
 * Synchronous hook called from `formatOutgoingPrompt` in `ChatView.logic.ts`.
 * Reads active state directly from localStorage with zero async delay.
 */
export function applyOrchestrationPromptDirective(
  promptText: string,
  runtime?: ActiveOrchestrationRuntimeContext,
  storage?: KeyValueStorage,
): string {
  const loaded = loadOrchestrationStore(storage);
  const config = loaded.state.config;
  if (!config || config.mode === "off") {
    return promptText;
  }
  const effectiveRuntime: ActiveOrchestrationRuntimeContext = {
    currentProvider: runtime?.currentProvider ?? null,
    currentInstanceId: runtime?.currentInstanceId ?? activeComposerInstanceId,
    currentModel: runtime?.currentModel ?? null,
  };
  return appendOrchestrationPolicyToPrompt(promptText, config, {
    presetName: resolveActivePresetName(loaded.state),
    runtime: effectiveRuntime,
  });
}

function parsePolicyMetadata(blockBody: string): {
  readonly mode: OrchestrationMode | null;
  readonly presetName: string | null;
} {
  const modeMatch = /\bmode="(off|orchestrate|single_agent)"/.exec(blockBody);
  const presetMatch = /\bpreset="([^"]+)"/.exec(blockBody);
  return {
    mode: (modeMatch?.[1] as OrchestrationMode | undefined) ?? null,
    presetName: presetMatch?.[1] ? unescapeXmlAttr(presetMatch[1]) : null,
  };
}

/**
 * Strips any injected `<!-- t3-orchestration:start -->...<!-- t3-orchestration:end -->`
 * blocks from a user message while preserving the user's exact original text.
 */
export function stripOrchestrationPolicyBlock(rawText: string): StrippedOrchestrationMessage {
  if (!rawText.includes(ORCHESTRATION_BLOCK_START)) {
    return { text: rawText, hadPolicy: false, mode: null, presetName: null };
  }

  let result = "";
  let cursor = 0;
  let hadPolicy = false;
  let mode: OrchestrationMode | null = null;
  let presetName: string | null = null;

  while (cursor < rawText.length) {
    const startIdx = rawText.indexOf(ORCHESTRATION_BLOCK_START, cursor);
    if (startIdx === -1) {
      result += rawText.slice(cursor);
      break;
    }
    const endIdx = rawText.indexOf(
      ORCHESTRATION_BLOCK_END,
      startIdx + ORCHESTRATION_BLOCK_START.length,
    );
    if (endIdx === -1) {
      result += rawText.slice(cursor);
      break;
    }

    let cutStart = startIdx;
    // Remove leading blank separator lines added when the block was appended.
    while (cutStart > cursor && (rawText[cutStart - 1] === "\n" || rawText[cutStart - 1] === "\r")) {
      cutStart -= 1;
    }
    const blockBody = rawText.slice(startIdx + ORCHESTRATION_BLOCK_START.length, endIdx);
    const meta = parsePolicyMetadata(blockBody);
    hadPolicy = true;
    mode = meta.mode ?? mode;
    presetName = meta.presetName ?? presetName;

    result += rawText.slice(cursor, cutStart);
    cursor = endIdx + ORCHESTRATION_BLOCK_END.length;
    while (cursor < rawText.length && (rawText[cursor] === "\n" || rawText[cursor] === "\r")) {
      cursor += 1;
    }
  }

  return {
    text: result,
    hadPolicy,
    mode,
    presetName,
  };
}

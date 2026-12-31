#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Anchor-based, strictly-validated, idempotent patch definitions for official T3 Code.
 * Every anchor and replacement is authored in LF; CRLF files are preserved on write.
 */
export const OVERLAY_PATCH_SPECS = [
  {
    id: "composer-controls-bar-orchestration-presets",
    target: "apps/web/src/components/chat/ComposerControlsBar.tsx",
    hunks: [
      {
        id: "composer-controls-import",
        anchor: `import { ComposerControl } from "./ComposerControl";`,
        replacement: [
          `import { ComposerControl } from "./ComposerControl";`,
          `import { OrchestrationPresetsControl } from "./OrchestrationPresetsControl";`,
        ].join("\n"),
        marker: `import { OrchestrationPresetsControl } from "./OrchestrationPresetsControl";`,
      },
      {
        id: "composer-controls-render",
        anchor: [
          `  ) : (`,
          `    <>`,
          `      {composerModelPicker}`,
        ].join("\n"),
        replacement: [
          `  ) : (`,
          `    <>`,
          `      {composerModelPicker}`,
          `      <OrchestrationPresetsControl`,
          `        size={controlSize}`,
          `        environmentId={environmentId}`,
          `        selectedInstanceId={selectedInstanceId}`,
          `        selectedModel={selectedModelForPickerWithCustomFallback}`,
          `        lockedProvider={lockedProvider}`,
          `        isSendBusy={isSendBusy}`,
          `        onProviderModelSelect={onProviderModelSelect}`,
          `        providerInstanceEntries={providerInstanceEntries}`,
          `        modelOptionsByInstance={modelOptionsByInstance}`,
          `      />`,
        ].join("\n"),
        marker: `<OrchestrationPresetsControl`,
      },
    ],
  },
  {
    id: "chat-view-logic-prompt-injection",
    target: "apps/web/src/components/ChatView.logic.ts",
    hunks: [
      {
        id: "chat-view-logic-import",
        anchor: `import { getProviderModelCapabilities } from "../providerModels";`,
        replacement: [
          `import { getProviderModelCapabilities } from "../providerModels";`,
          `import { applyOrchestrationPromptDirective } from "./chat/orchestrationPrompt.logic";`,
        ].join("\n"),
        marker: `import { applyOrchestrationPromptDirective } from "./chat/orchestrationPrompt.logic";`,
      },
      {
        id: "chat-view-logic-format-outgoing-prompt",
        anchor: [
          `export function formatOutgoingPrompt(params: {`,
          `  provider: ProviderDriverKind;`,
          `  model: string | null;`,
          `  models: ReadonlyArray<ServerProvider["models"][number]>;`,
          `  effort: string | null;`,
          `  text: string;`,
          `}): string {`,
          `  const caps = getProviderModelCapabilities(params.models, params.model, params.provider);`,
          `  const promptEffort = resolvePromptInjectedEffort(caps, params.effort);`,
          `  return applyClaudePromptEffortPrefix(params.text, promptEffort);`,
          `}`,
        ].join("\n"),
        replacement: [
          `export function formatOutgoingPrompt(params: {`,
          `  provider: ProviderDriverKind;`,
          `  model: string | null;`,
          `  models: ReadonlyArray<ServerProvider["models"][number]>;`,
          `  effort: string | null;`,
          `  text: string;`,
          `}): string {`,
          `  const caps = getProviderModelCapabilities(params.models, params.model, params.provider);`,
          `  const promptEffort = resolvePromptInjectedEffort(caps, params.effort);`,
          `  const base = applyClaudePromptEffortPrefix(params.text, promptEffort);`,
          `  return applyOrchestrationPromptDirective(base, {`,
          `    currentProvider: params.provider,`,
          `    currentModel: params.model,`,
          `  });`,
          `}`,
        ].join("\n"),
        marker: `return applyOrchestrationPromptDirective(base, {`,
      },
    ],
  },
  {
    id: "timeline-user-message-strip-policy",
    target: "apps/web/src/components/chat/TimelineUserMessageRow.tsx",
    hunks: [
      {
        id: "timeline-user-message-import",
        anchor: `import { copySnapshot as copySnapshotToClipboard } from "./copySnapshot";`,
        replacement: [
          `import { copySnapshot as copySnapshotToClipboard } from "./copySnapshot";`,
          `import { stripOrchestrationPolicyBlock } from "./orchestrationPrompt.logic";`,
        ].join("\n"),
        marker: `import { stripOrchestrationPolicyBlock } from "./orchestrationPrompt.logic";`,
      },
      {
        id: "timeline-user-message-strip",
        anchor: `  const resolvedContext = resolveUserMessageContext({ ...row.message, text: userMessage.text });`,
        replacement: [
          `  const strippedOrchestration = stripOrchestrationPolicyBlock(userMessage.text);`,
          `  const resolvedContext = resolveUserMessageContext({ ...row.message, text: strippedOrchestration.text });`,
        ].join("\n"),
        marker: `const strippedOrchestration = stripOrchestrationPolicyBlock(userMessage.text);`,
      },
    ],
  },
  {
    id: "composer-prompt-history-strip-policy",
    target: "apps/web/src/components/chat/composerPromptHistory.ts",
    hunks: [
      {
        id: "composer-prompt-history-import",
        anchor: `import { PLAN_IMPLEMENTATION_PROMPT_PREFIX } from "../../proposedPlan";`,
        replacement: [
          `import { PLAN_IMPLEMENTATION_PROMPT_PREFIX } from "../../proposedPlan";`,
          `import { stripOrchestrationPolicyBlock } from "./orchestrationPrompt.logic";`,
        ].join("\n"),
        marker: `import { stripOrchestrationPolicyBlock } from "./orchestrationPrompt.logic";`,
      },
      {
        id: "composer-prompt-history-strip",
        anchor: `  let prompt = trimMessageText(messageText);`,
        replacement: `  let prompt = trimMessageText(stripOrchestrationPolicyBlock(messageText).text);`,
        marker: `let prompt = trimMessageText(stripOrchestrationPolicyBlock(messageText).text);`,
      },
    ],
  },
];

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let index = 0;
  while (true) {
    const found = haystack.indexOf(needle, index);
    if (found === -1) break;
    count += 1;
    index = found + needle.length;
  }
  return count;
}

function detectLineEnding(text) {
  return text.includes("\r\n") ? "\r\n" : "\n";
}

function normalizeLf(text) {
  return text.replace(/\r\n/g, "\n");
}

function restoreLineEnding(lfText, eol) {
  return eol === "\r\n" ? lfText.replace(/\n/g, "\r\n") : lfText;
}

export function applyPatchSpecToText(rawContent, spec) {
  const eol = detectLineEnding(rawContent);
  let text = normalizeLf(rawContent);
  let appliedCount = 0;
  let alreadyAppliedCount = 0;

  for (const hunk of spec.hunks) {
    const replacementCount = countOccurrences(text, hunk.replacement);
    const markerCount = countOccurrences(text, hunk.marker);

    if (replacementCount > 1 || markerCount > 1) {
      throw new Error(
        `Duplicate patch detected in ${spec.target} (hunk "${hunk.id}": replacement=${replacementCount}, marker=${markerCount}).`,
      );
    }

    if (replacementCount === 1) {
      alreadyAppliedCount += 1;
      continue;
    }

    if (markerCount === 1) {
      throw new Error(
        `Partial or drifted patch marker detected in ${spec.target} (hunk "${hunk.id}"). Manual reconciliation required.`,
      );
    }

    const anchorCount = countOccurrences(text, hunk.anchor);
    if (anchorCount === 0) {
      throw new Error(
        `Anchor not found in ${spec.target} for hunk "${hunk.id}". Upstream file may have changed.`,
      );
    }
    if (anchorCount > 1) {
      throw new Error(
        `Ambiguous anchor in ${spec.target} for hunk "${hunk.id}": matched ${anchorCount} times (expected exactly 1).`,
      );
    }

    const idx = text.indexOf(hunk.anchor);
    text = text.slice(0, idx) + hunk.replacement + text.slice(idx + hunk.anchor.length);
    appliedCount += 1;
  }

  return {
    content: restoreLineEnding(text, eol),
    eol,
    appliedCount,
    alreadyAppliedCount,
    totalHunks: spec.hunks.length,
  };
}

export function applyOverlayPatches(rootDir, options = {}) {
  if (!rootDir || typeof rootDir !== "string") {
    throw new Error("rootDir is required.");
  }
  const resolvedRoot = path.resolve(rootDir);
  const checkOnly = options.check === true;
  const results = [];

  for (const spec of OVERLAY_PATCH_SPECS) {
    const filePath = path.join(resolvedRoot, spec.target);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Patch target file not found: ${filePath}`);
    }
    const original = fs.readFileSync(filePath, "utf8");
    const outcome = applyPatchSpecToText(original, spec);

    let status;
    if (outcome.appliedCount === 0) {
      status = "already-applied";
    } else if (checkOnly) {
      status = "needs-patch";
    } else {
      fs.writeFileSync(filePath, outcome.content, "utf8");
      status = "patched";
    }

    results.push({
      id: spec.id,
      target: spec.target,
      status,
      appliedCount: outcome.appliedCount,
      alreadyAppliedCount: outcome.alreadyAppliedCount,
      totalHunks: outcome.totalHunks,
      eol: outcome.eol === "\r\n" ? "CRLF" : "LF",
    });
  }

  return {
    ok: true,
    rootDir: resolvedRoot,
    checkOnly,
    results,
  };
}

function parseCliArgs(argv) {
  let rootDir = null;
  let check = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--check") {
      check = true;
      continue;
    }
    if (arg === "--root") {
      rootDir = argv[i + 1] ?? null;
      i += 1;
      continue;
    }
    if (arg.startsWith("--root=")) {
      rootDir = arg.slice("--root=".length);
      continue;
    }
    if (arg === "-h" || arg === "--help") {
      return { help: true, rootDir, check };
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  return { help: false, rootDir, check };
}

function resolveRealPathSafe(targetPath) {
  try {
    return fs.realpathSync(targetPath);
  } catch {
    return path.resolve(targetPath);
  }
}

const isMainModule =
  process.argv[1] !== undefined &&
  resolveRealPathSafe(process.argv[1]) === resolveRealPathSafe(fileURLToPath(import.meta.url));

if (isMainModule) {
  try {
    const parsed = parseCliArgs(process.argv.slice(2));
    if (parsed.help) {
      console.log("Usage: node overlay/apply-patches.mjs --root <stagingDir> [--check]");
      process.exit(0);
    }
    if (!parsed.rootDir) {
      throw new Error("Missing required argument: --root <stagingDir>");
    }
    const summary = applyOverlayPatches(parsed.rootDir, { check: parsed.check });
    for (const item of summary.results) {
      console.log(
        `[overlay-patch] ${item.target}: ${item.status} (${item.appliedCount} applied, ${item.alreadyAppliedCount} already present, ${item.eol})`,
      );
    }
  } catch (error) {
    console.error(`[overlay-patch] ERROR: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { OVERLAY_PATCH_SPECS, applyPatchSpecToText } from "../apply-patches.mjs";

const SAMPLE_COMPOSER_CONTROLS_BAR = [
  `import { ComposerControl } from "./ComposerControl";`,
  `export function ComposerControlsBar() {`,
  `  return showProviderUnavailable ? (`,
  `    <div />`,
  `  ) : (`,
  `    <>`,
  `      {composerModelPicker}`,
  `    </>`,
  `  );`,
  `}`,
].join("\n");

const SAMPLE_CHAT_VIEW_LOGIC = [
  `import { getProviderModelCapabilities } from "../providerModels";`,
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
].join("\n");

const SAMPLE_TIMELINE_USER_MESSAGE = [
  `import { copySnapshot as copySnapshotToClipboard } from "./copySnapshot";`,
  `function UserTimelineRow() {`,
  `  const resolvedContext = resolveUserMessageContext({ ...row.message, text: userMessage.text });`,
  `}`,
].join("\n");

const SAMPLE_PROMPT_HISTORY = [
  `import { PLAN_IMPLEMENTATION_PROMPT_PREFIX } from "../../proposedPlan";`,
  `export function recallableComposerPrompt(messageText: string): string {`,
  `  let prompt = trimMessageText(messageText);`,
  `  return prompt;`,
  `}`,
].join("\n");

const SAMPLES = {
  "composer-controls-bar-orchestration-presets": SAMPLE_COMPOSER_CONTROLS_BAR,
  "chat-view-logic-prompt-injection": SAMPLE_CHAT_VIEW_LOGIC,
  "timeline-user-message-strip-policy": SAMPLE_TIMELINE_USER_MESSAGE,
  "composer-prompt-history-strip-policy": SAMPLE_PROMPT_HISTORY,
};

describe("apply-patches.mjs", () => {
  it("applies every patch spec cleanly and is strictly idempotent", () => {
    assert.equal(OVERLAY_PATCH_SPECS.length, 4);
    for (const spec of OVERLAY_PATCH_SPECS) {
      const sample = SAMPLES[spec.id];
      assert.ok(sample, `Missing sample for ${spec.id}`);

      const first = applyPatchSpecToText(sample, spec);
      assert.equal(first.appliedCount, spec.hunks.length);
      assert.equal(first.alreadyAppliedCount, 0);

      const second = applyPatchSpecToText(first.content, spec);
      assert.equal(second.appliedCount, 0);
      assert.equal(second.alreadyAppliedCount, spec.hunks.length);
      assert.equal(second.content, first.content);
    }
  });

  it("preserves CRLF line endings", () => {
    const spec = OVERLAY_PATCH_SPECS[1]!;
    const crlfSample = SAMPLE_CHAT_VIEW_LOGIC.replace(/\n/g, "\r\n");
    const patched = applyPatchSpecToText(crlfSample, spec);
    assert.equal(patched.eol, "\r\n");
    assert.ok(patched.content.includes("\r\n"));
    assert.equal(patched.content.replace(/\r\n/g, "").includes("\n"), false);
  });

  it("throws clearly when anchor is missing", () => {
    const spec = OVERLAY_PATCH_SPECS[0]!;
    assert.throws(
      () => applyPatchSpecToText("export const unrelated = 1;\n", spec),
      /Anchor not found/,
    );
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  EMPTY_STORE_STATE,
  createDefaultConfigFromSeed,
  createPresetFromConfig,
  saveOrchestrationStore,
  type KeyValueStorage,
  type OrchestrationConfig,
} from "../files/apps/web/src/components/chat/orchestrationPresets.logic.ts";
import {
  ORCHESTRATION_BLOCK_END,
  ORCHESTRATION_BLOCK_START,
  appendOrchestrationPolicyToPrompt,
  applyOrchestrationPromptDirective,
  stripOrchestrationPolicyBlock,
} from "../files/apps/web/src/components/chat/orchestrationPrompt.logic.ts";

function makeMemoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return {
    getItem(key: string) {
      return data.has(key) ? (data.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

function makeConfig(overrides: Partial<OrchestrationConfig> = {}): OrchestrationConfig {
  const base = createDefaultConfigFromSeed(
    { provider: "claudeAgent", model: "claude-sonnet-4-5", label: "Claude Sonnet" },
    { provider: "codex", model: "gpt-5.3-codex", label: "GPT-5.3 Codex" },
  );
  return {
    ...base,
    mode: "orchestrate",
    planner: { provider: "gemini", model: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
    reviewer: { provider: "gemini", model: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
    reviewEnabled: true,
    maxParallelWorkers: 3,
    maxDirectShellCommands: 5,
    visibleReceipt: true,
    blockDirectSsh: true,
    avoidModels: ["claude-opus-4"],
    customInstructions: "Run unit tests in executor",
    ...overrides,
  };
}

describe("orchestrationPrompt.logic", () => {
  it("leaves prompts untouched when mode is off", () => {
    const cfg = makeConfig({ mode: "off" });
    assert.equal(appendOrchestrationPolicyToPrompt("Fix the login bug", cfg), "Fix the login bug");
  });

  it("skips slash commands but still injects for POSIX paths", () => {
    const cfg = makeConfig({ mode: "orchestrate" });
    assert.equal(appendOrchestrationPolicyToPrompt("/compact", cfg), "/compact");
    assert.equal(appendOrchestrationPolicyToPrompt("  /review src/a.ts", cfg), "  /review src/a.ts");
    assert.equal(appendOrchestrationPolicyToPrompt("/plugin:skill run", cfg), "/plugin:skill run");

    const withPath = appendOrchestrationPolicyToPrompt("/home/dev/app.ts crashed on startup", cfg);
    assert.ok(withPath.includes(ORCHESTRATION_BLOCK_START));
    assert.ok(withPath.includes(ORCHESTRATION_BLOCK_END));
    assert.equal(stripOrchestrationPolicyBlock(withPath).text, "/home/dev/app.ts crashed on startup");
  });

  it("injects full orchestration policy and round-trips cleanly via stripOrchestrationPolicyBlock", () => {
    const cfg = makeConfig();
    const original = "Refactor auth middleware and add integration tests.\n\nKeep API backwards compatible.";
    const injected = appendOrchestrationPolicyToPrompt(original, cfg, {
      presetName: 'Plan + "Codex"',
      runtime: { currentInstanceId: "claudeAgent", currentModel: "claude-sonnet-4-5" },
    });

    assert.ok(injected.startsWith(original));
    assert.ok(injected.includes('target.providerInstanceId="codex"'));
    assert.ok(injected.includes('target.model="gpt-5.3-codex"'));
    assert.ok(injected.includes("Planner=gemini/gemini-2.5-pro"));
    assert.ok(injected.includes('title prefixed "[T3-AUDIT]"'));
    assert.ok(injected.includes("claude-opus-4"));
    assert.ok(injected.includes("Run unit tests in executor"));
    assert.ok(injected.includes("[Orchestration]"));

    // Idempotent if called twice
    assert.equal(appendOrchestrationPolicyToPrompt(injected, cfg), injected);

    // Strips cleanly back to exact original text and recovers metadata
    const stripped = stripOrchestrationPolicyBlock(injected);
    assert.equal(stripped.hadPolicy, true);
    assert.equal(stripped.mode, "orchestrate");
    assert.equal(stripped.presetName, 'Plan + "Codex"');
    assert.equal(stripped.text, original);
  });

  it("adapts directive when already running on the executor model", () => {
    const cfg = makeConfig();
    const injected = appendOrchestrationPolicyToPrompt("Implement feature X", cfg, {
      runtime: { currentInstanceId: "codex", currentModel: "gpt-5.3-codex" },
    });
    assert.ok(injected.includes("already running on the Executor model"));
    assert.ok(
      injected.includes("only delegate complex architecture/planning to gemini/gemini-2.5-pro when needed."),
    );
  });

  it("omits planner delegation when already on executor and planner matches executor", () => {
    const cfg = makeConfig({
      planner: { provider: " CODEX ", model: "GPT-5.3-CODEX", label: "GPT-5.3 Codex" },
    });
    const injected = appendOrchestrationPolicyToPrompt("Implement feature X", cfg, {
      runtime: { currentInstanceId: "codex", currentModel: "gpt-5.3-codex" },
    });
    assert.ok(
      injected.includes(
        "Handle planning and execution directly in this thread without delegating planning or execution.",
      ),
    );
    assert.ok(!injected.includes("delegate complex architecture/planning"));
  });

  it("supports single_agent lock mode and preserves attachment-only bootstrap prompt on strip", () => {
    const cfg = makeConfig({ mode: "single_agent", customInstructions: "" });
    const bootstrap = "See attached.";
    const injected = appendOrchestrationPolicyToPrompt(bootstrap, cfg);
    assert.ok(injected.includes('mode="single_agent"'));
    assert.ok(injected.includes("Do not call delegate_task"));

    const stripped = stripOrchestrationPolicyBlock(injected);
    assert.equal(stripped.hadPolicy, true);
    assert.equal(stripped.mode, "single_agent");
    assert.equal(stripped.text, bootstrap);
  });

  it("reads active preset synchronously from storage in applyOrchestrationPromptDirective", () => {
    const storage = makeMemoryStorage();
    const cfg = makeConfig({ maxParallelWorkers: 1 });
    const created = createPresetFromConfig(EMPTY_STORE_STATE, "Serial Safe", cfg, { id: "s1" });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    saveOrchestrationStore(created.state, storage);

    const out = applyOrchestrationPromptDirective(
      "Build dashboard",
      { currentProvider: "claudeAgent", currentModel: "claude-sonnet-4-5" },
      storage,
    );
    assert.ok(out.includes('preset="Serial Safe"'));
    assert.ok(out.includes("strictly serially"));
    assert.equal(stripOrchestrationPolicyBlock(out).text, "Build dashboard");
  });
});

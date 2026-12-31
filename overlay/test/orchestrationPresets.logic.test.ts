import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  EMPTY_STORE_STATE,
  MAX_PRESETS,
  ORCHESTRATION_STATE_STORAGE_KEY,
  applyPresetById,
  createDefaultConfigFromSeed,
  createPresetFromConfig,
  deletePreset,
  exportPresetsBundleJson,
  importPresetsBundleJson,
  loadOrchestrationStore,
  renamePreset,
  resolvePresetStatus,
  saveOrchestrationStore,
  updatePresetFromConfig,
  type KeyValueStorage,
  type OrchestrationConfig,
} from "../files/apps/web/src/components/chat/orchestrationPresets.logic.ts";

function makeMemoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem(key: string) {
      return data.has(key) ? (data.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

function sampleConfig(overrides: Partial<OrchestrationConfig> = {}): OrchestrationConfig {
  const base = createDefaultConfigFromSeed(
    { provider: "claudeAgent", model: "claude-sonnet-4-5", label: "Claude Sonnet 4.5" },
    { provider: "codex", model: "gpt-5.3-codex", label: "GPT-5.3 Codex" },
  );
  return {
    ...base,
    mode: "orchestrate",
    reviewEnabled: true,
    avoidModels: ["claude-opus"],
    customInstructions: "Run tests before finishing",
    ...overrides,
  };
}

describe("orchestrationPresets.logic", () => {
  it("creates safe default config with mode=off from live provider seed", () => {
    const cfg = createDefaultConfigFromSeed(
      { provider: "antigravity", model: "gemini-4-neon", label: "Gemini Neon" },
      { provider: "codex", model: "gpt-5-codex" },
    );
    assert.equal(cfg.mode, "off");
    assert.equal(cfg.commander.provider, "antigravity");
    assert.equal(cfg.commander.model, "gemini-4-neon");
    assert.equal(cfg.executor.provider, "codex");
    assert.equal(cfg.executor.model, "gpt-5-codex");
    assert.equal(cfg.maxParallelWorkers, 3);
    assert.equal(cfg.reviewEnabled, false);
  });

  it("persists and reloads config and presets cleanly", () => {
    const storage = makeMemoryStorage();
    const cfg = sampleConfig();
    const created = createPresetFromConfig(EMPTY_STORE_STATE, "Plan + Codex", cfg, {
      id: "preset-1",
      now: "2026-12-31T00:00:00.000Z",
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const saved = saveOrchestrationStore(created.state, storage);
    assert.equal(saved.ok, true);

    const loaded = loadOrchestrationStore(storage);
    assert.equal(loaded.corrupted, false);
    assert.equal(loaded.readFailed, false);
    assert.equal(loaded.state.presets.length, 1);
    assert.equal(loaded.state.activePresetId, "preset-1");
    assert.equal(loaded.state.config?.mode, "orchestrate");
    assert.equal(loaded.state.config?.executor.model, "gpt-5.3-codex");
    assert.deepEqual(loaded.state.config?.avoidModels, ["claude-opus"]);
  });

  it("handles preset lifecycle: create, modify detection, update, rename, apply, delete", () => {
    const cfgA = sampleConfig({ maxParallelWorkers: 3 });
    const cfgB = sampleConfig({ maxParallelWorkers: 5, mode: "single_agent" });

    const r1 = createPresetFromConfig(EMPTY_STORE_STATE, "Daily Driver", cfgA, { id: "p1" });
    assert.equal(r1.ok, true);
    if (!r1.ok) return;
    assert.equal(resolvePresetStatus(r1.state.presets[0]!, cfgA, r1.state.activePresetId), "applied");
    assert.equal(resolvePresetStatus(r1.state.presets[0]!, cfgB, r1.state.activePresetId), "modified");

    // Duplicate name rejected (case-insensitive)
    const dup = createPresetFromConfig(r1.state, "daily driver", cfgB);
    assert.equal(dup.ok, false);
    if (!dup.ok) assert.equal(dup.errorCode, "duplicate_name");

    // Rename
    const r2 = renamePreset(r1.state, "p1", "Primary Flow");
    assert.equal(r2.ok, true);
    if (!r2.ok) return;
    assert.equal(r2.state.presets[0]?.name, "Primary Flow");

    // Update from config
    const r3 = updatePresetFromConfig(r2.state, "p1", cfgB);
    assert.equal(r3.ok, true);
    if (!r3.ok) return;
    assert.equal(r3.state.presets[0]?.snapshot.maxParallelWorkers, 5);
    assert.equal(r3.state.presets[0]?.snapshot.mode, "single_agent");

    // Create second preset and apply first
    const r4 = createPresetFromConfig(r3.state, "Fast Build", cfgA, { id: "p2" });
    assert.equal(r4.ok, true);
    if (!r4.ok) return;
    const applied = applyPresetById(r4.state, "p1");
    assert.equal(applied.ok, true);
    if (!applied.ok) return;
    assert.equal(applied.state.activePresetId, "p1");
    assert.equal(applied.state.config?.maxParallelWorkers, 5);

    // Delete active clears activePresetId
    const del = deletePreset(applied.state, "p1");
    assert.equal(del.ok, true);
    if (!del.ok) return;
    assert.equal(del.state.activePresetId, null);
    assert.equal(del.state.presets.length, 1);
  });

  it("enforces max presets limit", () => {
    let state = EMPTY_STORE_STATE;
    const cfg = sampleConfig();
    for (let i = 0; i < MAX_PRESETS; i += 1) {
      const res = createPresetFromConfig(state, `Preset ${i}`, cfg, { id: `p-${i}` });
      assert.equal(res.ok, true);
      if (res.ok) state = res.state;
    }
    const overflow = createPresetFromConfig(state, "One Too Many", cfg);
    assert.equal(overflow.ok, false);
    if (!overflow.ok) assert.equal(overflow.errorCode, "max_presets_reached");
  });

  it("exports and imports presets JSON while skipping duplicates/invalid entries", () => {
    const r1 = createPresetFromConfig(EMPTY_STORE_STATE, "Alpha", sampleConfig(), { id: "a1" });
    assert.equal(r1.ok, true);
    if (!r1.ok) return;
    const r2 = createPresetFromConfig(
      r1.state,
      "Beta",
      sampleConfig({ maxParallelWorkers: 1 }),
      { id: "b1" },
    );
    assert.equal(r2.ok, true);
    if (!r2.ok) return;

    const exported = exportPresetsBundleJson(r2.state);
    // Import into a state that already has Alpha
    const imported = importPresetsBundleJson(r1.state, exported);
    assert.equal(imported.ok, true);
    if (!imported.ok) return;
    assert.equal(imported.importedCount, 1);
    assert.equal(imported.skippedCount, 1);
    assert.equal(imported.state.presets.length, 2);
    assert.equal(imported.state.presets[1]?.name, "Beta");
    assert.equal(imported.state.presets[1]?.snapshot.maxParallelWorkers, 1);
  });

  it("recovers safely from corrupted storage and blocks writes on read failure", () => {
    const storage = makeMemoryStorage();
    storage.data.set(ORCHESTRATION_STATE_STORAGE_KEY, "{not valid json");
    const bad = loadOrchestrationStore(storage);
    assert.equal(bad.corrupted, true);
    assert.equal(bad.warningCode, "storage_corrupted");

    const throwingStorage: KeyValueStorage = {
      getItem() {
        throw new Error("denied");
      },
      setItem() {
        throw new Error("denied");
      },
    };
    const failed = loadOrchestrationStore(throwingStorage);
    assert.equal(failed.readFailed, true);
    const blocked = saveOrchestrationStore(EMPTY_STORE_STATE, storage, { readFailed: true });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.errorCode, "storage_read_failed");
  });
});

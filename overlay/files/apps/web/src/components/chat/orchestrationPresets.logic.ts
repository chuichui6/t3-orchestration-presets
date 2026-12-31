/**
 * Pure-frontend Orchestration Presets state, validation, persistence, and JSON import/export.
 *
 * Zero backend/companion dependencies: stores active orchestration settings and named
 * presets directly in browser localStorage with strict schema validation and safe
 * corruption handling.
 */

export const ORCHESTRATION_STATE_STORAGE_KEY = "t3.orchestrationPresets.state.v1";
export const ORCHESTRATION_STATE_VERSION = 1;
export const MAX_PRESETS = 30;
export const MAX_PRESET_NAME_LENGTH = 40;
export const MAX_AVOID_MODELS = 20;
export const MAX_CUSTOM_INSTRUCTIONS_LENGTH = 300;
export const PARALLEL_WORKER_CHOICES = [1, 2, 3, 4, 5] as const;
export const SHELL_THRESHOLD_CHOICES = [3, 5, 8, 15, 30] as const;

export type OrchestrationMode = "off" | "orchestrate" | "single_agent";
export type OrchestrationRoleKey = "commander" | "planner" | "executor" | "reviewer";

export interface OrchestrationRole {
  readonly provider: string;
  readonly model: string;
  readonly label: string;
}

export interface OrchestrationConfig {
  readonly mode: OrchestrationMode;
  readonly commander: OrchestrationRole;
  readonly planner: OrchestrationRole;
  readonly executor: OrchestrationRole;
  readonly reviewer: OrchestrationRole;
  readonly reviewEnabled: boolean;
  readonly maxParallelWorkers: number;
  readonly maxDirectShellCommands: number;
  readonly visibleReceipt: boolean;
  readonly blockDirectSsh: boolean;
  readonly avoidModels: ReadonlyArray<string>;
  readonly customInstructions: string;
}

export interface OrchestrationPreset {
  readonly id: string;
  readonly name: string;
  readonly updatedAt: string;
  readonly snapshot: OrchestrationConfig;
}

export interface OrchestrationStoreState {
  readonly config: OrchestrationConfig | null;
  readonly presets: ReadonlyArray<OrchestrationPreset>;
  readonly activePresetId: string | null;
}

export type PresetStatus = "applied" | "modified" | "idle";
export type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

export type PresetErrorCode =
  | "empty_name"
  | "name_too_long"
  | "duplicate_name"
  | "max_presets_reached"
  | "preset_not_found"
  | "invalid_import"
  | "storage_read_failed"
  | "storage_unavailable"
  | "storage_write_failed";

export type StoreWarningCode =
  | "storage_read_failed"
  | "storage_corrupted"
  | "storage_invalid_version"
  | "entries_dropped";

export interface LoadStoreResult {
  readonly state: OrchestrationStoreState;
  readonly corrupted: boolean;
  readonly readFailed: boolean;
  readonly droppedCount: number;
  readonly warningCode: StoreWarningCode | null;
}

export type SaveStoreResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly errorCode: PresetErrorCode };

export type PresetMutationResult =
  | {
      readonly ok: true;
      readonly state: OrchestrationStoreState;
      readonly preset?: OrchestrationPreset;
    }
  | { readonly ok: false; readonly errorCode: PresetErrorCode };

export const EMPTY_STORE_STATE: OrchestrationStoreState = {
  config: null,
  presets: [],
  activePresetId: null,
};

function generateId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6]! & 0x0f) | 0x40;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function resolveDefaultStorage():
  | { readonly ok: true; readonly storage: KeyValueStorage | undefined }
  | { readonly ok: false } {
  if (typeof window === "undefined") {
    return { ok: true, storage: undefined };
  }
  try {
    return { ok: true, storage: window.localStorage };
  } catch {
    return { ok: false };
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isStrictIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

export function clampParallelWorkers(value: number): number {
  if (!Number.isFinite(value)) return 3;
  return Math.max(1, Math.min(5, Math.trunc(value)));
}

export function clampDirectShellCommands(value: number): number {
  if (!Number.isFinite(value)) return 5;
  return Math.max(1, Math.min(50, Math.trunc(value)));
}

export function normalizeAvoidModels(values: ReadonlyArray<string>): Array<string> {
  const seen = new Set<string>();
  const result: Array<string> = [];
  for (const raw of values) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= MAX_AVOID_MODELS) break;
  }
  return result;
}

export function normalizeCustomInstructions(raw: string): string {
  const trimmed = raw.trim();
  const chars = Array.from(trimmed);
  return chars.length > MAX_CUSTOM_INSTRUCTIONS_LENGTH
    ? chars.slice(0, MAX_CUSTOM_INSTRUCTIONS_LENGTH).join("").trim()
    : trimmed;
}

function parseStrictRole(value: unknown): OrchestrationRole | null {
  if (!isPlainObject(value)) return null;
  if (
    typeof value["provider"] !== "string" ||
    typeof value["model"] !== "string" ||
    typeof value["label"] !== "string"
  ) {
    return null;
  }
  const provider = value["provider"].trim();
  const model = value["model"].trim();
  if (!provider || !model) return null;
  const label = value["label"].trim() || `${provider}/${model}`;
  return { provider, model, label };
}

function parseStrictMode(value: unknown): OrchestrationMode | null {
  if (value === "off" || value === "orchestrate" || value === "single_agent") {
    return value;
  }
  return null;
}

export function parseStrictConfig(value: unknown): OrchestrationConfig | null {
  if (!isPlainObject(value)) return null;
  const mode = parseStrictMode(value["mode"]);
  const commander = parseStrictRole(value["commander"]);
  const planner = parseStrictRole(value["planner"]);
  const executor = parseStrictRole(value["executor"]);
  const reviewer = parseStrictRole(value["reviewer"]);
  const reviewEnabled = value["reviewEnabled"];
  const maxParallelWorkers = value["maxParallelWorkers"];
  const maxDirectShellCommands = value["maxDirectShellCommands"];
  const visibleReceipt = value["visibleReceipt"];
  const blockDirectSsh = value["blockDirectSsh"];
  const avoidModelsRaw = value["avoidModels"];
  const customInstructionsRaw = value["customInstructions"];

  if (
    mode === null ||
    !commander ||
    !planner ||
    !executor ||
    !reviewer ||
    typeof reviewEnabled !== "boolean" ||
    !isStrictIntInRange(maxParallelWorkers, 1, 5) ||
    !isStrictIntInRange(maxDirectShellCommands, 1, 50) ||
    typeof visibleReceipt !== "boolean" ||
    typeof blockDirectSsh !== "boolean" ||
    !Array.isArray(avoidModelsRaw) ||
    avoidModelsRaw.some((item) => typeof item !== "string") ||
    typeof customInstructionsRaw !== "string"
  ) {
    return null;
  }

  return {
    mode,
    commander,
    planner,
    executor,
    reviewer,
    reviewEnabled,
    maxParallelWorkers,
    maxDirectShellCommands,
    visibleReceipt,
    blockDirectSsh,
    avoidModels: normalizeAvoidModels(avoidModelsRaw),
    customInstructions: normalizeCustomInstructions(customInstructionsRaw),
  };
}

export function cloneRole(role: OrchestrationRole): OrchestrationRole {
  const provider = role.provider.trim();
  const model = role.model.trim();
  return {
    provider,
    model,
    label: role.label.trim() || `${provider}/${model}`,
  };
}

export function cloneConfig(source: OrchestrationConfig): OrchestrationConfig {
  return {
    mode: source.mode,
    commander: cloneRole(source.commander),
    planner: cloneRole(source.planner),
    executor: cloneRole(source.executor),
    reviewer: cloneRole(source.reviewer),
    reviewEnabled: source.reviewEnabled,
    maxParallelWorkers: clampParallelWorkers(source.maxParallelWorkers),
    maxDirectShellCommands: clampDirectShellCommands(source.maxDirectShellCommands),
    visibleReceipt: source.visibleReceipt,
    blockDirectSsh: source.blockDirectSsh,
    avoidModels: normalizeAvoidModels(source.avoidModels),
    customInstructions: normalizeCustomInstructions(source.customInstructions),
  };
}

export interface LiveProviderSeed {
  readonly provider: string;
  readonly model: string;
  readonly label?: string;
}

/**
 * Create a sensible initial OrchestrationConfig from the user's live T3 Code providers.
 * Starts in mode="off" so installing the frontend never alters prompts until opted in.
 */
export function createDefaultConfigFromSeed(
  primary: LiveProviderSeed,
  secondary?: LiveProviderSeed,
): OrchestrationConfig {
  const mainRole: OrchestrationRole = {
    provider: primary.provider.trim() || "default",
    model: primary.model.trim() || "auto",
    label: primary.label?.trim() || `${primary.provider}/${primary.model}`,
  };
  const workerRole: OrchestrationRole = secondary
    ? {
        provider: secondary.provider.trim() || mainRole.provider,
        model: secondary.model.trim() || mainRole.model,
        label: secondary.label?.trim() || `${secondary.provider}/${secondary.model}`,
      }
    : cloneRole(mainRole);

  return {
    mode: "off",
    commander: cloneRole(mainRole),
    planner: cloneRole(mainRole),
    executor: cloneRole(workerRole),
    reviewer: cloneRole(mainRole),
    reviewEnabled: false,
    maxParallelWorkers: 3,
    maxDirectShellCommands: 5,
    visibleReceipt: true,
    blockDirectSsh: false,
    avoidModels: [],
    customInstructions: "",
  };
}

function rolesEqual(a: OrchestrationRole, b: OrchestrationRole): boolean {
  return (
    a.provider.trim().toLowerCase() === b.provider.trim().toLowerCase() &&
    a.model.trim() === b.model.trim()
  );
}

function avoidModelsEqual(a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean {
  const na = normalizeAvoidModels(a).map((v) => v.toLowerCase());
  const nb = normalizeAvoidModels(b).map((v) => v.toLowerCase());
  return na.length === nb.length && na.every((v, idx) => v === nb[idx]);
}

export function isConfigEqual(a: OrchestrationConfig, b: OrchestrationConfig): boolean {
  return (
    a.mode === b.mode &&
    rolesEqual(a.commander, b.commander) &&
    rolesEqual(a.planner, b.planner) &&
    rolesEqual(a.executor, b.executor) &&
    rolesEqual(a.reviewer, b.reviewer) &&
    a.reviewEnabled === b.reviewEnabled &&
    a.maxParallelWorkers === b.maxParallelWorkers &&
    a.maxDirectShellCommands === b.maxDirectShellCommands &&
    a.visibleReceipt === b.visibleReceipt &&
    a.blockDirectSsh === b.blockDirectSsh &&
    avoidModelsEqual(a.avoidModels, b.avoidModels) &&
    normalizeCustomInstructions(a.customInstructions) ===
      normalizeCustomInstructions(b.customInstructions)
  );
}

export function resolvePresetStatus(
  preset: OrchestrationPreset,
  config: OrchestrationConfig,
  activePresetId: string | null,
): PresetStatus {
  if (activePresetId !== preset.id) {
    return "idle";
  }
  return isConfigEqual(preset.snapshot, config) ? "applied" : "modified";
}

function normalizeNameKey(name: string): string {
  return name.trim().toLowerCase();
}

export function validatePresetName(
  rawName: string,
  existing: ReadonlyArray<OrchestrationPreset>,
  excludeId?: string,
):
  | { readonly ok: true; readonly name: string }
  | { readonly ok: false; readonly errorCode: PresetErrorCode } {
  const name = rawName.trim();
  if (!name) {
    return { ok: false, errorCode: "empty_name" };
  }
  if (Array.from(name).length > MAX_PRESET_NAME_LENGTH) {
    return { ok: false, errorCode: "name_too_long" };
  }
  const key = normalizeNameKey(name);
  const conflict = existing.some(
    (item) => item.id !== excludeId && normalizeNameKey(item.name) === key,
  );
  if (conflict) {
    return { ok: false, errorCode: "duplicate_name" };
  }
  return { ok: true, name };
}

function sanitizePreset(raw: unknown): OrchestrationPreset | null {
  if (!isPlainObject(raw)) return null;
  if (
    typeof raw["id"] !== "string" ||
    typeof raw["name"] !== "string" ||
    typeof raw["updatedAt"] !== "string"
  ) {
    return null;
  }
  const id = raw["id"].trim();
  const name = raw["name"].trim();
  if (!id || !name || Array.from(name).length > MAX_PRESET_NAME_LENGTH) {
    return null;
  }
  const snapshot = parseStrictConfig(raw["snapshot"]);
  if (!snapshot) {
    return null;
  }
  return {
    id,
    name,
    updatedAt: raw["updatedAt"],
    snapshot: cloneConfig(snapshot),
  };
}

export function loadOrchestrationStore(storage?: KeyValueStorage): LoadStoreResult {
  let target: KeyValueStorage | undefined;
  if (storage !== undefined) {
    target = storage;
  } else {
    const resolved = resolveDefaultStorage();
    if (!resolved.ok) {
      return {
        state: EMPTY_STORE_STATE,
        corrupted: false,
        readFailed: true,
        droppedCount: 0,
        warningCode: "storage_read_failed",
      };
    }
    target = resolved.storage;
  }
  if (!target) {
    return {
      state: EMPTY_STORE_STATE,
      corrupted: false,
      readFailed: false,
      droppedCount: 0,
      warningCode: null,
    };
  }

  let raw: string | null;
  try {
    raw = target.getItem(ORCHESTRATION_STATE_STORAGE_KEY);
  } catch {
    return {
      state: EMPTY_STORE_STATE,
      corrupted: false,
      readFailed: true,
      droppedCount: 0,
      warningCode: "storage_read_failed",
    };
  }
  if (!raw) {
    return {
      state: EMPTY_STORE_STATE,
      corrupted: false,
      readFailed: false,
      droppedCount: 0,
      warningCode: null,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      state: EMPTY_STORE_STATE,
      corrupted: true,
      readFailed: false,
      droppedCount: 0,
      warningCode: "storage_corrupted",
    };
  }

  if (
    !isPlainObject(parsed) ||
    parsed["version"] !== ORCHESTRATION_STATE_VERSION ||
    !Array.isArray(parsed["presets"])
  ) {
    return {
      state: EMPTY_STORE_STATE,
      corrupted: true,
      readFailed: false,
      droppedCount: 0,
      warningCode: "storage_invalid_version",
    };
  }

  const rawConfig = parsed["config"];
  let config: OrchestrationConfig | null = null;
  let droppedCount = 0;
  if (rawConfig !== null && rawConfig !== undefined) {
    const parsedConfig = parseStrictConfig(rawConfig);
    if (parsedConfig) {
      config = parsedConfig;
    } else {
      droppedCount += 1;
    }
  }

  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const presets: Array<OrchestrationPreset> = [];

  for (const entry of parsed["presets"]) {
    if (presets.length >= MAX_PRESETS) {
      droppedCount += 1;
      continue;
    }
    const preset = sanitizePreset(entry);
    if (!preset) {
      droppedCount += 1;
      continue;
    }
    const nameKey = normalizeNameKey(preset.name);
    if (seenIds.has(preset.id) || seenNames.has(nameKey)) {
      droppedCount += 1;
      continue;
    }
    seenIds.add(preset.id);
    seenNames.add(nameKey);
    presets.push(preset);
  }

  const rawActiveId = parsed["activePresetId"];
  const activePresetId =
    typeof rawActiveId === "string" && seenIds.has(rawActiveId) ? rawActiveId : null;

  return {
    state: { config, presets, activePresetId },
    corrupted: droppedCount > 0,
    readFailed: false,
    droppedCount,
    warningCode: droppedCount > 0 ? "entries_dropped" : null,
  };
}

export function saveOrchestrationStore(
  state: OrchestrationStoreState,
  storage?: KeyValueStorage,
  options?: { readonly readFailed?: boolean },
): SaveStoreResult {
  if (options?.readFailed) {
    return { ok: false, errorCode: "storage_read_failed" };
  }
  let target: KeyValueStorage | undefined;
  if (storage !== undefined) {
    target = storage;
  } else {
    const resolved = resolveDefaultStorage();
    if (!resolved.ok) {
      return { ok: false, errorCode: "storage_unavailable" };
    }
    target = resolved.storage;
  }
  if (!target) {
    return { ok: false, errorCode: "storage_unavailable" };
  }
  const payload = {
    version: ORCHESTRATION_STATE_VERSION,
    config: state.config ? cloneConfig(state.config) : null,
    activePresetId:
      state.activePresetId && state.presets.some((item) => item.id === state.activePresetId)
        ? state.activePresetId
        : null,
    presets: state.presets.slice(0, MAX_PRESETS).map((preset) => ({
      ...preset,
      snapshot: cloneConfig(preset.snapshot),
    })),
  };
  try {
    target.setItem(ORCHESTRATION_STATE_STORAGE_KEY, JSON.stringify(payload));
    return { ok: true };
  } catch {
    return { ok: false, errorCode: "storage_write_failed" };
  }
}

export function createPresetFromConfig(
  state: OrchestrationStoreState,
  rawName: string,
  config: OrchestrationConfig,
  options?: { readonly id?: string; readonly now?: string },
): PresetMutationResult {
  if (state.presets.length >= MAX_PRESETS) {
    return { ok: false, errorCode: "max_presets_reached" };
  }
  const nameCheck = validatePresetName(rawName, state.presets);
  if (!nameCheck.ok) {
    return nameCheck;
  }
  const id = options?.id ?? generateId();
  const preset: OrchestrationPreset = {
    id,
    name: nameCheck.name,
    updatedAt: options?.now ?? new Date().toISOString(),
    snapshot: cloneConfig(config),
  };
  return {
    ok: true,
    preset,
    state: {
      ...state,
      config: cloneConfig(config),
      presets: [...state.presets, preset],
      activePresetId: preset.id,
    },
  };
}

export function applyPresetById(
  state: OrchestrationStoreState,
  id: string,
): PresetMutationResult {
  const target = state.presets.find((item) => item.id === id);
  if (!target) {
    return { ok: false, errorCode: "preset_not_found" };
  }
  return {
    ok: true,
    preset: target,
    state: {
      ...state,
      config: cloneConfig(target.snapshot),
      activePresetId: target.id,
    },
  };
}

export function renamePreset(
  state: OrchestrationStoreState,
  id: string,
  rawName: string,
  options?: { readonly now?: string },
): PresetMutationResult {
  const target = state.presets.find((item) => item.id === id);
  if (!target) {
    return { ok: false, errorCode: "preset_not_found" };
  }
  const nameCheck = validatePresetName(rawName, state.presets, id);
  if (!nameCheck.ok) {
    return nameCheck;
  }
  const updated: OrchestrationPreset = {
    ...target,
    name: nameCheck.name,
    updatedAt: options?.now ?? new Date().toISOString(),
  };
  return {
    ok: true,
    preset: updated,
    state: {
      ...state,
      presets: state.presets.map((item) => (item.id === id ? updated : item)),
    },
  };
}

export function updatePresetFromConfig(
  state: OrchestrationStoreState,
  id: string,
  config: OrchestrationConfig,
  options?: { readonly now?: string },
): PresetMutationResult {
  const target = state.presets.find((item) => item.id === id);
  if (!target) {
    return { ok: false, errorCode: "preset_not_found" };
  }
  const updated: OrchestrationPreset = {
    ...target,
    updatedAt: options?.now ?? new Date().toISOString(),
    snapshot: cloneConfig(config),
  };
  return {
    ok: true,
    preset: updated,
    state: {
      ...state,
      config: cloneConfig(config),
      presets: state.presets.map((item) => (item.id === id ? updated : item)),
      activePresetId: updated.id,
    },
  };
}

export function deletePreset(
  state: OrchestrationStoreState,
  id: string,
): PresetMutationResult {
  if (!state.presets.some((item) => item.id === id)) {
    return { ok: false, errorCode: "preset_not_found" };
  }
  return {
    ok: true,
    state: {
      ...state,
      presets: state.presets.filter((item) => item.id !== id),
      activePresetId: state.activePresetId === id ? null : state.activePresetId,
    },
  };
}

export function exportPresetsBundleJson(state: OrchestrationStoreState): string {
  return JSON.stringify(
    {
      format: "t3-orchestration-presets",
      version: ORCHESTRATION_STATE_VERSION,
      presets: state.presets.map((preset) => ({
        name: preset.name,
        snapshot: cloneConfig(preset.snapshot),
      })),
    },
    null,
    2,
  );
}

export function importPresetsBundleJson(
  state: OrchestrationStoreState,
  rawJson: string,
  options?: { readonly now?: string },
):
  | {
      readonly ok: true;
      readonly state: OrchestrationStoreState;
      readonly importedCount: number;
      readonly skippedCount: number;
    }
  | { readonly ok: false; readonly errorCode: PresetErrorCode } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, errorCode: "invalid_import" };
  }
  if (
    !isPlainObject(parsed) ||
    parsed["format"] !== "t3-orchestration-presets" ||
    parsed["version"] !== ORCHESTRATION_STATE_VERSION ||
    !Array.isArray(parsed["presets"])
  ) {
    return { ok: false, errorCode: "invalid_import" };
  }

  let nextPresets = [...state.presets];
  let importedCount = 0;
  let skippedCount = 0;
  const now = options?.now ?? new Date().toISOString();

  for (const item of parsed["presets"]) {
    if (!isPlainObject(item) || typeof item["name"] !== "string") {
      skippedCount += 1;
      continue;
    }
    const snapshot = parseStrictConfig(item["snapshot"]);
    if (!snapshot) {
      skippedCount += 1;
      continue;
    }
    if (nextPresets.length >= MAX_PRESETS) {
      skippedCount += 1;
      continue;
    }
    const check = validatePresetName(item["name"], nextPresets);
    if (!check.ok) {
      skippedCount += 1;
      continue;
    }
    nextPresets.push({
      id: generateId(),
      name: check.name,
      updatedAt: now,
      snapshot: cloneConfig(snapshot),
    });
    importedCount += 1;
  }

  if (importedCount === 0 && parsed["presets"].length > 0) {
    return { ok: false, errorCode: "invalid_import" };
  }

  return {
    ok: true,
    state: {
      ...state,
      presets: nextPresets,
    },
    importedCount,
    skippedCount,
  };
}

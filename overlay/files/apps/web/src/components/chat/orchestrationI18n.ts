/**
 * Bilingual (English / Simplified Chinese) UI dictionary and locale persistence
 * for T3 Orchestration Presets.
 */

import type {
  KeyValueStorage,
  OrchestrationMode,
  OrchestrationRoleKey,
  PresetErrorCode,
  StoreWarningCode,
} from "./orchestrationPresets.logic.ts";

export type OrchestrationLocale = "en" | "zh";

export const ORCHESTRATION_LOCALE_STORAGE_KEY = "t3.orchestrationPresets.locale.v1";

export interface OrchestrationMessages {
  readonly triggerOrchestrate: string;
  readonly triggerSingle: string;
  readonly triggerOffTitle: string;
  readonly triggerSingleTitle: string;
  readonly headerTitle: string;
  readonly syncLead: string;
  readonly syncLeadTitle: (model: string) => string;
  readonly switchLangTitle: string;
  readonly switchLangLabel: string;
  readonly modeGroupLabel: string;
  readonly modeLabels: Record<OrchestrationMode, string>;
  readonly modeDescOff: string;
  readonly modeDescOrchestrate: string;
  readonly modeDescSingle: string;
  readonly presetsTitle: string;
  readonly copyPresetsJson: string;
  readonly importPresetsJson: string;
  readonly saveCurrent: string;
  readonly newPresetNameLabel: string;
  readonly newPresetNamePlaceholder: string;
  readonly save: string;
  readonly cancel: string;
  readonly cancelNewPreset: string;
  readonly snapshotHint: string;
  readonly importPlaceholder: string;
  readonly importAction: string;
  readonly noPresetsTitle: string;
  readonly noPresetsHint: string;
  readonly presetSummarySingle: (model: string) => string;
  readonly presetSummaryOff: (model: string) => string;
  readonly renamePresetLabel: string;
  readonly confirmRename: string;
  readonly cancelRename: string;
  readonly confirmOverwrite: (name: string) => string;
  readonly updateAction: string;
  readonly confirmDelete: (name: string) => string;
  readonly deleteAction: string;
  readonly applyPresetAria: (name: string) => string;
  readonly statusActive: string;
  readonly statusModified: string;
  readonly updatePresetAria: (name: string) => string;
  readonly updatePresetTitle: string;
  readonly renamePresetAria: (name: string) => string;
  readonly renamePresetTitle: string;
  readonly deletePresetAria: (name: string) => string;
  readonly deletePresetTitle: string;
  readonly maxParallelWorkers: string;
  readonly serialOne: string;
  readonly parallelHint: string;
  readonly roleLabels: Record<OrchestrationRoleKey, string>;
  readonly modelIdPlaceholder: string;
  readonly confirmModelId: string;
  readonly editRoleModelAria: (roleTitle: string) => string;
  readonly editRoleModelTitle: string;
  readonly postReviewTitle: string;
  readonly postReviewDesc: string;
  readonly shellThreshold: string;
  readonly routingReceipt: string;
  readonly avoidDirectSsh: string;
  readonly avoidModelsTitle: string;
  readonly avoidModelsPlaceholder: string;
  readonly add: string;
  readonly removeEntryAria: (entry: string) => string;
  readonly extraNoteTitle: string;
  readonly extraNotePlaceholder: string;
  readonly previewTitle: string;
  readonly previewOffHint: string;
  readonly rulesButton: string;
  readonly previewButton: string;
  readonly newThreadAsLead: string;
  readonly noticeSynced: string;
  readonly noticeSaved: string;
  readonly noticeRemoved: string;
  readonly noticePresetSaved: string;
  readonly noticeApplied: string;
  readonly noticeRenamed: string;
  readonly noticePresetUpdated: string;
  readonly noticePresetDeleted: string;
  readonly noticeCopiedJson: string;
  readonly noticeImported: (count: number) => string;
  readonly noticeSerial: string;
  readonly noticeMaxWorkers: (value: number) => string;
  readonly errEnterModelId: string;
  readonly errNoProject: string;
  readonly errNewThreadFailed: string;
  readonly errCopyJsonFailed: string;
  readonly warnings: Record<StoreWarningCode, (droppedCount: number) => string>;
  readonly errors: Record<PresetErrorCode, (maxPresets: number, maxNameLen: number) => string>;
}

export const ORCHESTRATION_MESSAGES: Record<OrchestrationLocale, OrchestrationMessages> = {
  en: {
    triggerOrchestrate: "Orchestrate",
    triggerSingle: "Single",
    triggerOffTitle: "Orchestration: Off",
    triggerSingleTitle: "Orchestration: Single-agent lock",
    headerTitle: "Orchestration",
    syncLead: "Sync Lead",
    syncLeadTitle: (model) => `Sync Lead model to current composer model (${model})`,
    switchLangTitle: "Switch language to Chinese (中文)",
    switchLangLabel: "中文",
    modeGroupLabel: "Orchestration mode",
    modeLabels: {
      off: "Off",
      orchestrate: "Orchestrate",
      single_agent: "Single",
    },
    modeDescOff: "Off: outgoing prompts are sent completely untouched.",
    modeDescOrchestrate:
      "Injects role routing and parallelism policy into outgoing turns (hidden from chat bubbles).",
    modeDescSingle: "Tells the agent to handle turns directly without spawning subagents.",
    presetsTitle: "Presets",
    copyPresetsJson: "Copy presets JSON",
    importPresetsJson: "Import presets JSON",
    saveCurrent: "Save Current",
    newPresetNameLabel: "New preset name",
    newPresetNamePlaceholder: "Preset name (e.g. Plan + Fast Build)",
    save: "Save",
    cancel: "Cancel",
    cancelNewPreset: "Cancel new preset",
    snapshotHint: "Snapshots mode, roles, parallelism, review, and routing rules locally.",
    importPlaceholder: "Paste exported t3-orchestration-presets JSON...",
    importAction: "Import",
    noPresetsTitle: "No saved presets yet",
    noPresetsHint: "Configure roles below and click Save Current to switch setups in one click.",
    presetSummarySingle: (model) => `Single-agent lock · ${model}`,
    presetSummaryOff: (model) => `Off · ${model}`,
    renamePresetLabel: "Rename preset",
    confirmRename: "Confirm rename",
    cancelRename: "Cancel rename",
    confirmOverwrite: (name) => `Overwrite "${name}"?`,
    updateAction: "Update",
    confirmDelete: (name) => `Delete "${name}"?`,
    deleteAction: "Delete",
    applyPresetAria: (name) => `Apply preset "${name}"`,
    statusActive: "Active",
    statusModified: "Modified",
    updatePresetAria: (name) => `Update preset ${name}`,
    updatePresetTitle: "Update from current settings",
    renamePresetAria: (name) => `Rename preset ${name}`,
    renamePresetTitle: "Rename",
    deletePresetAria: (name) => `Delete preset ${name}`,
    deletePresetTitle: "Delete",
    maxParallelWorkers: "Max parallel workers",
    serialOne: "1 Serial",
    parallelHint: "Controls maximum concurrent delegated child tasks (default 3).",
    roleLabels: {
      commander: "Lead",
      planner: "Plan",
      executor: "Build",
      reviewer: "Review",
    },
    modelIdPlaceholder: "Model ID",
    confirmModelId: "Confirm model ID",
    editRoleModelAria: (roleTitle) => `Edit ${roleTitle} model ID`,
    editRoleModelTitle: "Type custom model ID",
    postReviewTitle: "Post-execution review",
    postReviewDesc: "Run one read-only review pass on medium/large tasks before final delivery.",
    shellThreshold: "Lead shell threshold",
    routingReceipt: "Routing receipt",
    avoidDirectSsh: "Avoid direct SSH",
    avoidModelsTitle: "Avoid auto-delegating to models",
    avoidModelsPlaceholder: "e.g. claude-opus or provider/model",
    add: "Add",
    removeEntryAria: (entry) => `Remove ${entry}`,
    extraNoteTitle: "Extra routing note (optional)",
    extraNotePlaceholder: "e.g. Always run unit tests before handing back",
    previewTitle: "Injected policy preview",
    previewOffHint: "Mode is Off — nothing will be injected into outgoing prompts.",
    rulesButton: "Rules",
    previewButton: "Preview",
    newThreadAsLead: "New thread as Lead",
    noticeSynced: "Synced",
    noticeSaved: "Saved",
    noticeRemoved: "Removed",
    noticePresetSaved: "Preset saved",
    noticeApplied: "Applied",
    noticeRenamed: "Renamed",
    noticePresetUpdated: "Preset updated",
    noticePresetDeleted: "Preset deleted",
    noticeCopiedJson: "Copied JSON",
    noticeImported: (count) => `Imported ${count}`,
    noticeSerial: "Serial (1)",
    noticeMaxWorkers: (value) => `Max ${value}`,
    errEnterModelId: "Enter a model ID.",
    errNoProject: "No project selected.",
    errNewThreadFailed: "Failed to open a new thread.",
    errCopyJsonFailed: "Failed to copy presets JSON.",
    warnings: {
      storage_read_failed: () =>
        "Could not read local preset storage; writes are paused to avoid overwriting saved data.",
      storage_corrupted: () => "Saved preset data was corrupted and ignored.",
      storage_invalid_version: () => "Saved preset format or version was unsupported and ignored.",
      entries_dropped: (count) => `Skipped ${count} invalid preset entries.`,
    },
    errors: {
      empty_name: () => "Preset name cannot be empty.",
      name_too_long: (_maxP, maxName) => `Preset name can be at most ${maxName} characters.`,
      duplicate_name: () => "A preset with that name already exists.",
      max_presets_reached: (maxP) => `You can save up to ${maxP} presets.`,
      preset_not_found: () => "Preset not found.",
      invalid_import: () => "Invalid preset JSON or no new presets to import.",
      storage_read_failed: () => "Local preset storage could not be read; write blocked.",
      storage_unavailable: () => "Local storage is unavailable in this environment.",
      storage_write_failed: () => "Failed to save presets: local storage is full or unavailable.",
    },
  },
  zh: {
    triggerOrchestrate: "编排",
    triggerSingle: "单代理",
    triggerOffTitle: "编排模式：已关闭",
    triggerSingleTitle: "编排模式：单代理锁定",
    headerTitle: "编排模式",
    syncLead: "同步当前",
    syncLeadTitle: (model) => `将指挥模型同步为当前输入框模型（${model}）`,
    switchLangTitle: "切换界面语言为英文 (English)",
    switchLangLabel: "EN",
    modeGroupLabel: "编排运行模式",
    modeLabels: {
      off: "关闭",
      orchestrate: "编排",
      single_agent: "单代理",
    },
    modeDescOff: "已关闭：发送的消息保持原样，不注入任何编排指令。",
    modeDescOrchestrate: "开启中：发送时自动附加角色路由与并行策略（聊天气泡中自动隐藏）。",
    modeDescSingle: "单代理锁：明确要求当前主线程直接完成，不自动派发子代理。",
    presetsTitle: "自定义预设",
    copyPresetsJson: "导出预设 JSON",
    importPresetsJson: "导入预设 JSON",
    saveCurrent: "存为预设",
    newPresetNameLabel: "新预设名称",
    newPresetNamePlaceholder: "输入预设名称（如：规划+极速执行）",
    save: "保存",
    cancel: "取消",
    cancelNewPreset: "取消新建预设",
    snapshotHint: "在本地保存当前模式、角色分工、并行上限、评审与路由规则快照。",
    importPlaceholder: "粘贴导出的 t3-orchestration-presets JSON…",
    importAction: "导入",
    noPresetsTitle: "暂无自定义预设",
    noPresetsHint: "在下方选好角色模型后，点「存为预设」即可一键切换方案。",
    presetSummarySingle: (model) => `单代理锁定 · ${model}`,
    presetSummaryOff: (model) => `已关闭 · ${model}`,
    renamePresetLabel: "重命名预设",
    confirmRename: "确认重命名",
    cancelRename: "取消重命名",
    confirmOverwrite: (name) => `用当前配置覆盖「${name}」？`,
    updateAction: "确认覆盖",
    confirmDelete: (name) => `删除预设「${name}」？`,
    deleteAction: "确认删除",
    applyPresetAria: (name) => `应用预设「${name}」`,
    statusActive: "当前",
    statusModified: "已修改",
    updatePresetAria: (name) => `用当前配置更新预设 ${name}`,
    updatePresetTitle: "用当前配置更新",
    renamePresetAria: (name) => `重命名预设 ${name}`,
    renamePresetTitle: "重命名",
    deletePresetAria: (name) => `删除预设 ${name}`,
    deletePresetTitle: "删除",
    maxParallelWorkers: "并行任务上限",
    serialOne: "1 串行",
    parallelHint: "控制同时委派执行的子任务并发上限（默认 3）。",
    roleLabels: {
      commander: "指挥",
      planner: "规划",
      executor: "执行",
      reviewer: "评审",
    },
    modelIdPlaceholder: "输入模型 ID",
    confirmModelId: "确认模型 ID",
    editRoleModelAria: (roleTitle) => `手动输入${roleTitle}模型 ID`,
    editRoleModelTitle: "手动输入模型 ID",
    postReviewTitle: "执行后只读评审",
    postReviewDesc: "中大型任务执行完成后、最终交付前，由评审模型只读复核一次。",
    shellThreshold: "指挥命令阈值",
    routingReceipt: "显示路由回执",
    avoidDirectSsh: "避免直连 SSH",
    avoidModelsTitle: "禁止自动委派的模型",
    avoidModelsPlaceholder: "如 claude-opus 或 provider/model",
    add: "添加",
    removeEntryAria: (entry) => `移除 ${entry}`,
    extraNoteTitle: "附加路由说明（可选）",
    extraNotePlaceholder: "如：执行模型交付前必须先跑完单测",
    previewTitle: "即将注入的编排策略预览",
    previewOffHint: "当前为关闭模式，发送消息时不会注入任何内容。",
    rulesButton: "规则",
    previewButton: "预览",
    newThreadAsLead: "用指挥模型新开对话",
    noticeSynced: "已同步",
    noticeSaved: "已保存",
    noticeRemoved: "已移除",
    noticePresetSaved: "已保存预设",
    noticeApplied: "已应用",
    noticeRenamed: "已重命名",
    noticePresetUpdated: "已更新预设",
    noticePresetDeleted: "已删除预设",
    noticeCopiedJson: "已复制 JSON",
    noticeImported: (count) => `已导入 ${count} 条`,
    noticeSerial: "已设为 1 串行",
    noticeMaxWorkers: (value) => `并行上限 ${value}`,
    errEnterModelId: "请输入模型 ID。",
    errNoProject: "未找到可用项目，请先选择一个项目。",
    errNewThreadFailed: "新建对话失败。",
    errCopyJsonFailed: "复制预设 JSON 失败。",
    warnings: {
      storage_read_failed: () => "无法读取本地预设存储，已暂停写入以免覆盖原有数据。",
      storage_corrupted: () => "本地预设数据已损坏，已安全忽略。",
      storage_invalid_version: () => "本地预设版本或格式不受支持，已忽略。",
      entries_dropped: (count) => `已跳过 ${count} 条无效预设记录。`,
    },
    errors: {
      empty_name: () => "预设名称不能为空。",
      name_too_long: (_maxP, maxName) => `预设名称最多 ${maxName} 个字符。`,
      duplicate_name: () => "已存在同名预设。",
      max_presets_reached: (maxP) => `最多保存 ${maxP} 个预设。`,
      preset_not_found: () => "未找到该预设。",
      invalid_import: () => "预设 JSON 格式无效，或没有可导入的新预设。",
      storage_read_failed: () => "无法读取本地存储，已阻止写入。",
      storage_unavailable: () => "当前环境不支持本地持久化存储。",
      storage_write_failed: () => "保存失败：本地存储已满或不可写入。",
    },
  },
};

export function detectDefaultLocale(hints?: {
  readonly documentLang?: string | null | undefined;
  readonly navigatorLanguage?: string | null | undefined;
}): OrchestrationLocale {
  const docLang =
    hints?.documentLang !== undefined
      ? hints.documentLang
      : typeof document !== "undefined"
        ? document.documentElement?.lang
        : null;
  const navLang =
    hints?.navigatorLanguage !== undefined
      ? hints.navigatorLanguage
      : typeof navigator !== "undefined"
        ? navigator.language
        : null;
  const candidate = (docLang || navLang || "").trim().toLowerCase();
  return candidate.startsWith("zh") ? "zh" : "en";
}

export function loadOrchestrationLocale(
  storage?: KeyValueStorage,
  hints?: {
    readonly documentLang?: string | null | undefined;
    readonly navigatorLanguage?: string | null | undefined;
  },
): OrchestrationLocale {
  let target = storage;
  if (target === undefined && typeof window !== "undefined") {
    try {
      target = window.localStorage;
    } catch {
      target = undefined;
    }
  }
  if (target) {
    try {
      const saved = target.getItem(ORCHESTRATION_LOCALE_STORAGE_KEY);
      if (saved === "zh" || saved === "en") {
        return saved;
      }
    } catch {
      // Fall back to auto-detected locale.
    }
  }
  return detectDefaultLocale(hints);
}

export function saveOrchestrationLocale(
  locale: OrchestrationLocale,
  storage?: KeyValueStorage,
): boolean {
  let target = storage;
  if (target === undefined && typeof window !== "undefined") {
    try {
      target = window.localStorage;
    } catch {
      target = undefined;
    }
  }
  if (!target) return false;
  try {
    target.setItem(ORCHESTRATION_LOCALE_STORAGE_KEY, locale);
    return true;
  } catch {
    return false;
  }
}

export function toggleOrchestrationLocale(locale: OrchestrationLocale): OrchestrationLocale {
  return locale === "zh" ? "en" : "zh";
}

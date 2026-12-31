import { scopedProjectKey, scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import {
  type EnvironmentId,
  type ProviderDriverKind,
  ProviderInstanceId,
} from "@t3tools/contracts";
import { createModelSelection } from "@t3tools/shared/model";
import {
  CheckIcon,
  ChevronDownIcon,
  EyeIcon,
  LanguagesIcon,
  PencilIcon,
  PlusIcon,
  WorkflowIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { useComposerDraftStore } from "~/composerDraftStore";
import { readLastUsedProjectKey, useNewThreadHandler } from "~/hooks/useHandleNewThread";
import { useThreadRouteTarget } from "~/hooks/useThreadRouteTarget";
import { cn } from "~/lib/utils";
import type { AppModelOption } from "~/modelSelection";
import type { ProviderInstanceEntry } from "~/providerInstances";
import { readProject, readProjects, readThreadShell } from "~/state/entities";

import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Switch } from "../ui/switch";
import { ComposerControl, type ComposerControlSize } from "./ComposerControl";
import {
  ORCHESTRATION_LOCALE_STORAGE_KEY,
  ORCHESTRATION_MESSAGES,
  loadOrchestrationLocale,
  saveOrchestrationLocale,
  toggleOrchestrationLocale,
  type OrchestrationLocale,
} from "./orchestrationI18n";
import {
  MAX_CUSTOM_INSTRUCTIONS_LENGTH,
  ORCHESTRATION_STATE_STORAGE_KEY,
  PARALLEL_WORKER_CHOICES,
  SHELL_THRESHOLD_CHOICES,
  applyPresetById,
  clampParallelWorkers,
  cloneConfig,
  createDefaultConfigFromSeed,
  createPresetFromConfig,
  deletePreset,
  exportPresetsBundleJson,
  importPresetsBundleJson,
  loadOrchestrationStore,
  normalizeAvoidModels,
  normalizeCustomInstructions,
  renamePreset,
  saveOrchestrationStore,
  updatePresetFromConfig,
  type LiveProviderSeed,
  type OrchestrationConfig,
  type OrchestrationMode,
  type OrchestrationPreset,
  type OrchestrationRole,
  type OrchestrationRoleKey,
  type OrchestrationStoreState,
  type PresetErrorCode,
} from "./orchestrationPresets.logic";
import {
  OrchestrationPresetsList,
  isImeComposingEvent,
} from "./OrchestrationPresetsList";
import {
  buildOrchestrationPolicyBody,
  resolveActivePresetName,
  setActiveOrchestrationComposerInstanceId,
} from "./orchestrationPrompt.logic";

const ROLE_KEYS: ReadonlyArray<OrchestrationRoleKey> = [
  "commander",
  "planner",
  "executor",
  "reviewer",
];

const MODE_ORDER: ReadonlyArray<OrchestrationMode> = ["off", "orchestrate", "single_agent"];

interface CatalogProviderOption {
  readonly provider: string;
  readonly label: string;
}

interface CatalogModelItem {
  readonly provider: string;
  readonly model: string;
  readonly label: string;
}

function formatModelDisplay(item: CatalogModelItem): string {
  return item.label && item.label !== `${item.provider}/${item.model}` ? item.label : item.model;
}

export function OrchestrationPresetsControl(props: {
  readonly size: ComposerControlSize;
  readonly environmentId: EnvironmentId;
  readonly selectedInstanceId: ProviderInstanceId;
  readonly selectedModel: string;
  readonly lockedProvider: ProviderDriverKind | null | undefined;
  readonly isSendBusy: boolean;
  readonly onProviderModelSelect: (
    instanceId: ProviderInstanceId,
    model: string,
    options?: { focusComposer?: boolean },
  ) => void;
  readonly providerInstanceEntries: ReadonlyArray<ProviderInstanceEntry>;
  readonly modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, ReadonlyArray<AppModelOption>>;
}) {
  const handleNewThread = useNewThreadHandler();
  const routeTarget = useThreadRouteTarget();

  const [locale, setLocale] = useState<OrchestrationLocale>(() => loadOrchestrationLocale());
  const [storeLoad, setStoreLoad] = useState(() => loadOrchestrationStore());
  const [open, setOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<OrchestrationRoleKey | null>(null);
  const [customDraft, setCustomDraft] = useState("");
  const [avoidModelDraft, setAvoidModelDraft] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [presetErrorCode, setPresetErrorCode] = useState<PresetErrorCode | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const t = ORCHESTRATION_MESSAGES[locale];

  // Keep prompt injector aware of the live selected providerInstanceId.
  useEffect(() => {
    setActiveOrchestrationComposerInstanceId(String(props.selectedInstanceId));
  }, [props.selectedInstanceId]);

  // Multi-tab / multi-window sync via localStorage storage events.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === ORCHESTRATION_STATE_STORAGE_KEY) {
        setStoreLoad(loadOrchestrationStore());
      }
      if (event.key === null || event.key === ORCHESTRATION_LOCALE_STORAGE_KEY) {
        setLocale(loadOrchestrationLocale());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const flashNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((current) => (current === message ? null : current));
    }, 1800);
  };

  const handleToggleLocale = () => {
    const next = toggleOrchestrationLocale(locale);
    setLocale(next);
    saveOrchestrationLocale(next);
  };

  // Resolve sensible default seed directly from T3 Code's live enabled providers.
  const enabledEntries = props.providerInstanceEntries.filter((entry) => entry.enabled);
  const activeEntry = props.providerInstanceEntries.find(
    (entry) => entry.instanceId === props.selectedInstanceId,
  );
  const activeOption = props.modelOptionsByInstance
    .get(props.selectedInstanceId)
    ?.find((option) => option.slug === props.selectedModel);

  const liveSeed: LiveProviderSeed = (() => {
    if (props.selectedModel.trim()) {
      const provider = String(props.selectedInstanceId);
      return {
        provider,
        model: props.selectedModel.trim(),
        label: activeOption?.name || `${activeEntry?.displayName ?? provider}/${props.selectedModel}`,
      };
    }
    for (const entry of enabledEntries) {
      const options = (props.modelOptionsByInstance.get(entry.instanceId) ?? []).filter(
        (opt) => !opt.isUnavailable,
      );
      if (options.length > 0) {
        return {
          provider: String(entry.instanceId),
          model: options[0]!.slug,
          label: options[0]!.name || options[0]!.slug,
        };
      }
    }
    return { provider: "default", model: "auto", label: "default/auto" };
  })();

  const config: OrchestrationConfig =
    storeLoad.state.config ?? createDefaultConfigFromSeed(liveSeed);

  const persistState = (
    nextState: OrchestrationStoreState,
    noticeMessage?: string,
  ): boolean => {
    if (storeLoad.readFailed) {
      setPresetErrorCode("storage_read_failed");
      return false;
    }
    const saved = saveOrchestrationStore(nextState, undefined, {
      readFailed: storeLoad.readFailed,
    });
    if (!saved.ok) {
      setPresetErrorCode(saved.errorCode);
      return false;
    }
    setPresetErrorCode(null);
    setLocalError(null);
    setStoreLoad({
      state: nextState,
      corrupted: false,
      readFailed: false,
      droppedCount: 0,
      warningCode: null,
    });
    if (noticeMessage) {
      flashNotice(noticeMessage);
    }
    return true;
  };

  const commitConfigPatch = (
    patch: Partial<OrchestrationConfig>,
    noticeMessage?: string,
  ): boolean => {
    const nextConfig = cloneConfig({ ...config, ...patch });
    return persistState({ ...storeLoad.state, config: nextConfig }, noticeMessage);
  };

  const { providers, modelsByProvider, providerKeyFor } = (() => {
    const provMap = new Map<string, CatalogProviderOption>();
    const modelMap = new Map<string, CatalogModelItem>();
    const aliasToProviderKey = new Map<string, string>();

    const addProvider = (provider: string, label?: string) => {
      const trimmed = provider.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      const existing = provMap.get(key);
      provMap.set(key, {
        provider: existing?.provider ?? trimmed,
        label: label && label.trim() ? label.trim() : (existing?.label ?? trimmed),
      });
    };

    const addModel = (provider: string, model: string, label?: string) => {
      const p = provider.trim();
      const mod = model.trim();
      if (!p || !mod) return;
      addProvider(p);
      const key = `${p.toLowerCase()}\u0000${mod}`;
      if (modelMap.has(key)) return;
      const cleanLabel = label && label.trim() ? label.trim() : "";
      modelMap.set(key, {
        provider: p,
        model: mod,
        label: cleanLabel || `${p}/${mod}`,
      });
    };

    for (const entry of enabledEntries) {
      const instanceKey = String(entry.instanceId);
      const driverKey = String(entry.driverKind);
      addProvider(instanceKey, entry.displayName || instanceKey);
      aliasToProviderKey.set(instanceKey.toLowerCase(), instanceKey.toLowerCase());
      if (!aliasToProviderKey.has(driverKey.toLowerCase())) {
        aliasToProviderKey.set(driverKey.toLowerCase(), instanceKey.toLowerCase());
      }
      const liveOptions = props.modelOptionsByInstance.get(entry.instanceId) ?? [];
      for (const option of liveOptions) {
        if (option.isUnavailable) continue;
        addModel(instanceKey, option.slug, option.name || option.slug);
      }
    }

    const resolveKey = (provider: string): string => {
      const lower = provider.trim().toLowerCase();
      return aliasToProviderKey.get(lower) ?? lower;
    };

    for (const roleKey of ROLE_KEYS) {
      const role = config[roleKey];
      const targetKey = resolveKey(role.provider);
      const resolvedProvider = provMap.get(targetKey)?.provider ?? role.provider;
      const modelKey = `${resolvedProvider.toLowerCase()}\u0000${role.model}`;
      if (!modelMap.has(modelKey)) {
        addModel(resolvedProvider, role.model, role.label);
      }
    }

    const grouped = new Map<string, Array<CatalogModelItem>>();
    for (const item of modelMap.values()) {
      const key = item.provider.toLowerCase();
      const list = grouped.get(key) ?? [];
      list.push(item);
      grouped.set(key, list);
    }

    return {
      providers: [...provMap.values()],
      modelsByProvider: grouped,
      providerKeyFor: resolveKey,
    };
  })();

  const findLiveEntry = (provider: string): ProviderInstanceEntry | undefined => {
    const lower = provider.trim().toLowerCase();
    return (
      props.providerInstanceEntries.find(
        (item) => item.enabled && String(item.instanceId).toLowerCase() === lower,
      ) ??
      props.providerInstanceEntries.find(
        (item) => item.enabled && String(item.driverKind).toLowerCase() === lower,
      )
    );
  };

  const syncComposerToRole = (role: OrchestrationRole) => {
    if (props.lockedProvider || props.isSendBusy) return;
    const entry = findLiveEntry(role.provider);
    if (!entry) return;
    props.onProviderModelSelect(entry.instanceId, role.model, { focusComposer: false });
  };

  const composerDiffersFromCommander = (() => {
    if (!props.selectedModel.trim()) return false;
    const activeKey = String(props.selectedInstanceId).toLowerCase();
    const commanderKey = providerKeyFor(config.commander.provider);
    return activeKey !== commanderKey || props.selectedModel !== config.commander.model;
  })();

  const handleSyncCommanderFromComposer = () => {
    if (!props.selectedModel.trim()) return;
    const provider = String(props.selectedInstanceId);
    const label =
      activeOption?.name || `${activeEntry?.displayName ?? provider}/${props.selectedModel}`;
    commitConfigPatch(
      { commander: { provider, model: props.selectedModel, label } },
      t.noticeSynced,
    );
  };

  const commitRole = (
    roleKey: OrchestrationRoleKey,
    next: OrchestrationRole,
    syncComposer = roleKey === "commander",
  ) => {
    setLocalError(null);
    if (syncComposer && config.mode !== "off") {
      syncComposerToRole(next);
    }
    commitConfigPatch({ [roleKey]: next }, t.noticeSaved);
  };

  const commitCustomRole = (roleKey: OrchestrationRoleKey) => {
    const raw = customDraft.trim();
    if (!raw) {
      setLocalError(t.errEnterModelId);
      return;
    }
    const knownProviders = new Set(providers.map((item) => item.provider.toLowerCase()));
    const slashIndex = raw.indexOf("/");
    let nextRole: OrchestrationRole;
    if (slashIndex > 0) {
      const maybeProvider = raw.slice(0, slashIndex).trim();
      const maybeModel = raw.slice(slashIndex + 1).trim();
      if (knownProviders.has(maybeProvider.toLowerCase()) && maybeModel) {
        nextRole = { provider: maybeProvider, model: maybeModel, label: raw };
      } else {
        nextRole = {
          provider: config[roleKey].provider,
          model: raw,
          label: `${config[roleKey].provider}/${raw}`,
        };
      }
    } else {
      nextRole = {
        provider: config[roleKey].provider,
        model: raw,
        label: `${config[roleKey].provider}/${raw}`,
      };
    }
    setEditingRole(null);
    setCustomDraft("");
    commitRole(roleKey, nextRole);
  };

  const resolveActiveProject = (): EnvironmentProject | null => {
    if (routeTarget?.kind === "server") {
      const shell = readThreadShell(routeTarget.threadRef);
      if (shell !== null) {
        const matched = readProject(scopeProjectRef(shell.environmentId, shell.projectId));
        if (matched !== null) return matched;
      }
    } else if (routeTarget?.kind === "draft") {
      const draft = useComposerDraftStore.getState().getDraftThread(routeTarget.draftId);
      if (draft !== null) {
        const matched = readProject(scopeProjectRef(draft.environmentId, draft.projectId));
        if (matched !== null) return matched;
      }
    }
    const projects = readProjects();
    const lastKey = readLastUsedProjectKey();
    if (lastKey) {
      const matched = projects.find(
        (project) =>
          scopedProjectKey(scopeProjectRef(project.environmentId, project.id)) === lastKey,
      );
      if (matched) return matched;
    }
    return projects[0] ?? null;
  };

  const handleOpenWithCommander = async () => {
    const project = resolveActiveProject();
    if (!project) {
      setLocalError(t.errNoProject);
      return;
    }
    const opened = await handleNewThread(scopeProjectRef(project.environmentId, project.id), {
      replace: true,
    }).catch(() => null);
    if (!opened) {
      setLocalError(t.errNewThreadFailed);
      return;
    }
    const entry = findLiveEntry(config.commander.provider);
    const instanceId = entry?.instanceId ?? ProviderInstanceId.make(config.commander.provider);
    useComposerDraftStore
      .getState()
      .setModelSelection(opened.draftId, createModelSelection(instanceId, config.commander.model), {
        explicit: true,
      });
    setOpen(false);
  };

  const activePresetName = resolveActivePresetName(storeLoad.state);
  const triggerLabel =
    config.mode === "orchestrate" && activePresetName
      ? activePresetName
      : config.mode === "single_agent"
        ? t.triggerSingle
        : t.triggerOrchestrate;

  const triggerTitle =
    config.mode === "orchestrate"
      ? locale === "zh"
        ? `编排模式：已开启（${config.commander.model} → ${config.executor.model}，最多 ${config.maxParallelWorkers} 并行）`
        : `Orchestration: ON (${config.commander.model} → ${config.executor.model}, max ${config.maxParallelWorkers})`
      : config.mode === "single_agent"
        ? t.triggerSingleTitle
        : t.triggerOffTitle;

  const policyPreview = buildOrchestrationPolicyBody(config, {
    presetName: activePresetName,
    runtime: {
      currentInstanceId: String(props.selectedInstanceId),
      currentModel: props.selectedModel,
    },
  });

  const handleAddAvoidModel = () => {
    const trimmed = avoidModelDraft.trim();
    if (!trimmed) return;
    const next = normalizeAvoidModels([...config.avoidModels, trimmed]);
    setAvoidModelDraft("");
    commitConfigPatch({ avoidModels: next }, t.noticeSaved);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) {
          setLocalError(null);
          setPresetErrorCode(null);
          setEditingRole(null);
          setStoreLoad(loadOrchestrationStore());
          setLocale(loadOrchestrationLocale());
        }
      }}
    >
      <PopoverTrigger
        render={
          <ComposerControl
            size={props.size}
            aria-label={triggerTitle}
            title={triggerTitle}
            data-orchestration-presets-trigger="true"
          >
            <WorkflowIcon aria-hidden="true" className="size-3.5" />
            <span
              aria-hidden="true"
              className={cn(
                "size-1.5 shrink-0 rounded-full",
                config.mode === "orchestrate"
                  ? "bg-success"
                  : config.mode === "single_agent"
                    ? "bg-warning"
                    : "bg-muted-foreground/50",
              )}
            />
            {props.size === "xs" ? null : (
              <span className="max-w-28 truncate">{triggerLabel}</span>
            )}
          </ComposerControl>
        }
      />
      <PopoverPopup side="top" align="end" width="lg" padding="none" touchBackdrop>
        <div className="max-h-[min(80vh,calc(var(--available-height)-4px))] overflow-y-auto overscroll-contain text-xs">
          {/* Header & Mode Switch */}
          <div className="space-y-2 border-b border-border/60 px-3.5 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <WorkflowIcon
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-muted-foreground"
                />
                <span className="font-semibold text-sm text-foreground">{t.headerTitle}</span>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  data-orchestration-lang-toggle="true"
                  title={t.switchLangTitle}
                  aria-label={t.switchLangTitle}
                  onClick={handleToggleLocale}
                  className="h-5 gap-1 px-1.5 text-2xs text-muted-foreground hover:text-foreground"
                >
                  <LanguagesIcon aria-hidden="true" className="size-3" />
                  <span>{t.switchLangLabel}</span>
                </Button>
                {composerDiffersFromCommander ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    title={t.syncLeadTitle(props.selectedModel)}
                    onClick={handleSyncCommanderFromComposer}
                  >
                    {t.syncLead}
                  </Button>
                ) : null}
                {notice ? <span className="truncate text-2xs text-success">{notice}</span> : null}
              </div>
              <div
                role="radiogroup"
                aria-label={t.modeGroupLabel}
                data-orchestration-mode-switch="true"
                className="flex rounded-lg bg-input/40 p-0.5"
              >
                {MODE_ORDER.map((modeValue) => {
                  const checked = config.mode === modeValue;
                  return (
                    <button
                      key={modeValue}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      onClick={() => {
                        if (checked) return;
                        commitConfigPatch({ mode: modeValue }, t.modeLabels[modeValue]);
                      }}
                      className={cn(
                        "cursor-pointer rounded-md px-2 py-0.5 font-medium text-2xs whitespace-nowrap transition-colors",
                        checked
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {t.modeLabels[modeValue]}
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="text-2xs text-muted-foreground leading-snug">
              {config.mode === "orchestrate"
                ? t.modeDescOrchestrate
                : config.mode === "single_agent"
                  ? t.modeDescSingle
                  : t.modeDescOff}
            </p>
          </div>

          {localError ? (
            <div className="mx-3.5 mt-2 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-2xs text-destructive">
              {localError}
            </div>
          ) : null}

          {/* Saved Presets */}
          <OrchestrationPresetsList
            messages={t}
            config={config}
            state={storeLoad.state}
            readFailed={storeLoad.readFailed}
            warningCode={storeLoad.warningCode}
            droppedCount={storeLoad.droppedCount}
            errorCode={presetErrorCode}
            onClearError={() => setPresetErrorCode(null)}
            onCreate={(name) => {
              const result = createPresetFromConfig(storeLoad.state, name, config);
              if (!result.ok) {
                setPresetErrorCode(result.errorCode);
                return false;
              }
              return persistState(result.state, t.noticePresetSaved);
            }}
            onApply={(preset: OrchestrationPreset) => {
              setEditingRole(null);
              const result = applyPresetById(storeLoad.state, preset.id);
              if (!result.ok) {
                setPresetErrorCode(result.errorCode);
                return;
              }
              if (persistState(result.state, t.noticeApplied)) {
                if (preset.snapshot.mode !== "off") {
                  syncComposerToRole(preset.snapshot.commander);
                }
              }
            }}
            onRename={(id, name) => {
              const result = renamePreset(storeLoad.state, id, name);
              if (!result.ok) {
                setPresetErrorCode(result.errorCode);
                return false;
              }
              return persistState(result.state, t.noticeRenamed);
            }}
            onUpdateFromConfig={(id) => {
              const result = updatePresetFromConfig(storeLoad.state, id, config);
              if (!result.ok) {
                setPresetErrorCode(result.errorCode);
                return;
              }
              persistState(result.state, t.noticePresetUpdated);
            }}
            onDelete={(id) => {
              const result = deletePreset(storeLoad.state, id);
              if (!result.ok) {
                setPresetErrorCode(result.errorCode);
                return;
              }
              persistState(result.state, t.noticePresetDeleted);
            }}
            onExportJson={() => {
              const json = exportPresetsBundleJson(storeLoad.state);
              void navigator.clipboard
                ?.writeText(json)
                .then(() => flashNotice(t.noticeCopiedJson))
                .catch(() => setLocalError(t.errCopyJsonFailed));
            }}
            onImportJson={(rawJson) => {
              const result = importPresetsBundleJson(storeLoad.state, rawJson);
              if (!result.ok) {
                setPresetErrorCode(result.errorCode);
                return false;
              }
              return persistState(result.state, t.noticeImported(result.importedCount));
            }}
          />

          {/* Parallel Workers */}
          <div className="space-y-1.5 border-b border-border/60 px-3.5 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-2xs text-foreground">{t.maxParallelWorkers}</span>
              <div
                role="radiogroup"
                aria-label={t.maxParallelWorkers}
                data-orchestration-parallel-workers="true"
                className="flex flex-wrap rounded-lg bg-input/40 p-0.5"
              >
                {PARALLEL_WORKER_CHOICES.map((value) => {
                  const checked = clampParallelWorkers(config.maxParallelWorkers) === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      onClick={() => {
                        if (checked) return;
                        commitConfigPatch(
                          { maxParallelWorkers: value },
                          value === 1 ? t.noticeSerial : t.noticeMaxWorkers(value),
                        );
                      }}
                      className={cn(
                        "cursor-pointer rounded-md px-2 py-0.5 font-medium text-2xs whitespace-nowrap transition-colors",
                        checked
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {value === 1 ? t.serialOne : String(value)}
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="text-2xs text-muted-foreground leading-snug">{t.parallelHint}</p>
          </div>

          {/* Role Routing */}
          <div className="space-y-1.5 px-3.5 py-2.5">
            {ROLE_KEYS.map((key) => {
              const title = t.roleLabels[key];
              if (key === "reviewer" && !config.reviewEnabled) return null;
              const role = config[key];
              const resolvedProvKey = providerKeyFor(role.provider);
              const roleModels = modelsByProvider.get(resolvedProvKey) ?? [];
              const selectedProviderOpt = providers.find(
                (p) => p.provider.toLowerCase() === resolvedProvKey,
              );
              const selectedProviderValue = selectedProviderOpt?.provider ?? role.provider;
              const selectedModelOpt = roleModels.find((item) => item.model === role.model);
              const isEditing = editingRole === key;

              return (
                <div key={key} className="flex items-center gap-1.5">
                  <span className="w-11 shrink-0 font-medium text-2xs text-muted-foreground">
                    {title}
                  </span>
                  <Select
                    value={selectedProviderValue}
                    onValueChange={(nextProvider) => {
                      if (typeof nextProvider !== "string" || !nextProvider) return;
                      const nextModels = modelsByProvider.get(nextProvider.toLowerCase()) ?? [];
                      const firstModel = nextModels[0]?.model ?? role.model;
                      const firstLabel =
                        nextModels[0]?.label ?? `${nextProvider}/${firstModel}`;
                      commitRole(key, {
                        provider: nextProvider,
                        model: firstModel,
                        label: firstLabel,
                      });
                    }}
                  >
                    <SelectTrigger size="compact" className="w-[106px] min-w-0 shrink-0">
                      <SelectValue>
                        <span className="truncate">
                          {selectedProviderOpt?.label ?? role.provider}
                        </span>
                      </SelectValue>
                    </SelectTrigger>
                    <SelectPopup alignItemWithTrigger={false}>
                      {providers.map((provider) => (
                        <SelectItem key={provider.provider} value={provider.provider}>
                          {provider.label}
                        </SelectItem>
                      ))}
                    </SelectPopup>
                  </Select>

                  {isEditing ? (
                    <div className="flex min-w-0 flex-1 items-center gap-1">
                      <input
                        type="text"
                        autoFocus
                        value={customDraft}
                        placeholder={t.modelIdPlaceholder}
                        onChange={(event) => setCustomDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if (isImeComposingEvent(event)) return;
                          if (event.key === "Enter") {
                            event.preventDefault();
                            commitCustomRole(key);
                          } else if (event.key === "Escape") {
                            setEditingRole(null);
                            setCustomDraft("");
                          }
                        }}
                        className="h-7 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus-visible:border-ring focus-visible:inset-ring-1 focus-visible:inset-ring-ring"
                      />
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label={t.confirmModelId}
                        onClick={() => commitCustomRole(key)}
                      >
                        <CheckIcon className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label={t.cancel}
                        onClick={() => {
                          setEditingRole(null);
                          setCustomDraft("");
                        }}
                      >
                        <XIcon className="size-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <Select
                        value={role.model}
                        onValueChange={(nextModel) => {
                          if (typeof nextModel !== "string" || !nextModel) return;
                          const matched = roleModels.find((item) => item.model === nextModel);
                          commitRole(key, {
                            provider: selectedProviderValue,
                            model: nextModel,
                            label: matched?.label ?? `${selectedProviderValue}/${nextModel}`,
                          });
                        }}
                      >
                        <SelectTrigger size="compact" className="min-w-0 flex-1">
                          <SelectValue>
                            <span className="truncate">
                              {selectedModelOpt ? formatModelDisplay(selectedModelOpt) : role.model}
                            </span>
                          </SelectValue>
                        </SelectTrigger>
                        <SelectPopup alignItemWithTrigger={false} matchTriggerWidth={false}>
                          {roleModels.map((item) => (
                            <SelectItem key={item.model} value={item.model}>
                              <span className="flex items-center justify-between gap-3">
                                <span>{formatModelDisplay(item)}</span>
                                <span className="text-2xs text-muted-foreground">{item.model}</span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectPopup>
                      </Select>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label={t.editRoleModelAria(title)}
                        title={t.editRoleModelTitle}
                        onClick={() => {
                          setEditingRole(key);
                          setCustomDraft(role.model);
                          setLocalError(null);
                        }}
                      >
                        <PencilIcon className="size-3" />
                      </Button>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* Post-execution Review Toggle */}
          <div className="flex items-center justify-between gap-2 border-t border-border/60 px-3.5 py-2">
            <div className="min-w-0">
              <span className="font-medium text-foreground">{t.postReviewTitle}</span>
              <p className="text-2xs text-muted-foreground">{t.postReviewDesc}</p>
            </div>
            <Switch
              size="sm"
              checked={config.reviewEnabled}
              aria-label={t.postReviewTitle}
              onCheckedChange={(checked) => {
                if (!checked && editingRole === "reviewer") {
                  setEditingRole(null);
                  setCustomDraft("");
                }
                commitConfigPatch({ reviewEnabled: checked }, t.noticeSaved);
              }}
            />
          </div>

          {/* Collapsible Advanced Rules */}
          {showAdvanced ? (
            <div className="space-y-2.5 border-t border-border/60 bg-muted/20 px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-2xs text-muted-foreground">
                  {t.shellThreshold}
                </span>
                <div
                  role="radiogroup"
                  aria-label={t.shellThreshold}
                  className="flex rounded-lg bg-input/40 p-0.5"
                >
                  {SHELL_THRESHOLD_CHOICES.map((value) => {
                    const checked = config.maxDirectShellCommands === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        onClick={() => {
                          if (checked) return;
                          commitConfigPatch({ maxDirectShellCommands: value }, t.noticeSaved);
                        }}
                        className={cn(
                          "cursor-pointer rounded-md px-2 py-0.5 font-medium text-2xs transition-colors",
                          checked
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-2xs text-foreground/85">{t.routingReceipt}</span>
                  <Switch
                    size="sm"
                    checked={config.visibleReceipt}
                    aria-label={t.routingReceipt}
                    onCheckedChange={(checked) =>
                      commitConfigPatch({ visibleReceipt: checked }, t.noticeSaved)
                    }
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-2xs text-foreground/85">{t.avoidDirectSsh}</span>
                  <Switch
                    size="sm"
                    checked={config.blockDirectSsh}
                    aria-label={t.avoidDirectSsh}
                    onCheckedChange={(checked) =>
                      commitConfigPatch({ blockDirectSsh: checked }, t.noticeSaved)
                    }
                  />
                </div>
              </div>

              {/* Avoid / Do-not-delegate models */}
              <div className="space-y-1.5">
                <span className="font-medium text-2xs text-muted-foreground">
                  {t.avoidModelsTitle}
                </span>
                <div className="flex items-center gap-1.5">
                  <Input
                    size="compact"
                    value={avoidModelDraft}
                    placeholder={t.avoidModelsPlaceholder}
                    onChange={(event) => setAvoidModelDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (isImeComposingEvent(event)) return;
                      if (event.key === "Enter") {
                        event.preventDefault();
                        handleAddAvoidModel();
                      }
                    }}
                  />
                  <Button type="button" size="xs" variant="outline" onClick={handleAddAvoidModel}>
                    {t.add}
                  </Button>
                </div>
                {config.avoidModels.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {config.avoidModels.map((entry) => (
                      <span
                        key={entry}
                        className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-background/70 px-1.5 py-0.5 font-mono text-2xs text-foreground"
                      >
                        <span>{entry}</span>
                        <button
                          type="button"
                          aria-label={t.removeEntryAria(entry)}
                          className="cursor-pointer text-muted-foreground hover:text-foreground"
                          onClick={() =>
                            commitConfigPatch(
                              {
                                avoidModels: config.avoidModels.filter((item) => item !== entry),
                              },
                              t.noticeRemoved,
                            )
                          }
                        >
                          <XIcon className="size-2.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Custom routing note */}
              <div className="space-y-1">
                <span className="font-medium text-2xs text-muted-foreground">
                  {t.extraNoteTitle}
                </span>
                <Input
                  size="compact"
                  maxLength={MAX_CUSTOM_INSTRUCTIONS_LENGTH}
                  value={config.customInstructions}
                  placeholder={t.extraNotePlaceholder}
                  onChange={(event) =>
                    commitConfigPatch({
                      customInstructions: normalizeCustomInstructions(event.target.value),
                    })
                  }
                />
              </div>
            </div>
          ) : null}

          {/* Collapsible Policy Preview */}
          {showPreview ? (
            <div className="space-y-1.5 border-t border-border/60 bg-muted/20 px-3.5 py-2.5">
              <span className="font-medium text-2xs text-muted-foreground">{t.previewTitle}</span>
              {policyPreview ? (
                <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border/60 bg-background/70 p-2 font-mono text-[11px] leading-relaxed text-foreground/90">
                  {policyPreview}
                </pre>
              ) : (
                <p className="text-2xs text-muted-foreground">{t.previewOffHint}</p>
              )}
            </div>
          ) : null}

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-muted/30 px-3.5 py-2">
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="xs"
                variant={showAdvanced ? "secondary" : "ghost"}
                onClick={() => setShowAdvanced((prev) => !prev)}
              >
                <span>{t.rulesButton}</span>
                <ChevronDownIcon
                  className={cn("size-3 transition-transform", showAdvanced && "rotate-180")}
                />
              </Button>
              <Button
                type="button"
                size="xs"
                variant={showPreview ? "secondary" : "ghost"}
                onClick={() => setShowPreview((prev) => !prev)}
              >
                <EyeIcon className="size-3" />
                <span>{t.previewButton}</span>
              </Button>
            </div>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => void handleOpenWithCommander()}
            >
              <PlusIcon className="size-3" />
              <span>{t.newThreadAsLead}</span>
            </Button>
          </div>
        </div>
      </PopoverPopup>
    </Popover>
  );
}

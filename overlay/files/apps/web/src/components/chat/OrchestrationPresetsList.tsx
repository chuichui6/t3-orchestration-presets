import {
  CheckIcon,
  DownloadIcon,
  PencilIcon,
  PlusIcon,
  SaveIcon,
  Trash2Icon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import type * as React from "react";
import { useState } from "react";

import { cn } from "~/lib/utils";

import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import type { OrchestrationMessages } from "./orchestrationI18n";
import {
  MAX_PRESETS,
  MAX_PRESET_NAME_LENGTH,
  resolvePresetStatus,
  type OrchestrationConfig,
  type OrchestrationPreset,
  type OrchestrationStoreState,
  type PresetErrorCode,
  type StoreWarningCode,
} from "./orchestrationPresets.logic";

export interface OrchestrationPresetsListProps {
  readonly messages: OrchestrationMessages;
  readonly config: OrchestrationConfig;
  readonly state: OrchestrationStoreState;
  readonly readFailed?: boolean;
  readonly warningCode: StoreWarningCode | null;
  readonly droppedCount: number;
  readonly errorCode: PresetErrorCode | null;
  readonly onClearError: () => void;
  readonly onCreate: (name: string) => boolean;
  readonly onApply: (preset: OrchestrationPreset) => void;
  readonly onRename: (id: string, name: string) => boolean;
  readonly onUpdateFromConfig: (id: string) => void;
  readonly onDelete: (id: string) => void;
  readonly onExportJson: () => void;
  readonly onImportJson: (rawJson: string) => boolean;
}

export function isImeComposingEvent(
  event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

export function OrchestrationPresetsList(props: OrchestrationPresetsListProps) {
  const t = props.messages;
  const [creating, setCreating] = useState(false);
  const [createDraft, setCreateDraft] = useState("");
  const [importing, setImporting] = useState(false);
  const [importDraft, setImportDraft] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmUpdateId, setConfirmUpdateId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const readFailed = props.readFailed === true;

  const warningText = props.warningCode ? t.warnings[props.warningCode](props.droppedCount) : null;
  const errorText = props.errorCode
    ? t.errors[props.errorCode](MAX_PRESETS, MAX_PRESET_NAME_LENGTH)
    : null;

  const resetForms = () => {
    setCreating(false);
    setCreateDraft("");
    setImporting(false);
    setImportDraft("");
    setRenamingId(null);
    setRenameDraft("");
    setConfirmUpdateId(null);
    setConfirmDeleteId(null);
    props.onClearError();
  };

  const submitCreate = () => {
    if (readFailed) return;
    if (props.onCreate(createDraft)) {
      setCreating(false);
      setCreateDraft("");
    }
  };

  const submitRename = (id: string) => {
    if (readFailed) return;
    if (props.onRename(id, renameDraft)) {
      setRenamingId(null);
      setRenameDraft("");
    }
  };

  const submitImport = () => {
    if (readFailed) return;
    if (props.onImportJson(importDraft)) {
      setImporting(false);
      setImportDraft("");
    }
  };

  const { presets, activePresetId } = props.state;

  return (
    <div className="space-y-2 border-b border-border/60 px-3.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="font-medium text-2xs text-muted-foreground">{t.presetsTitle}</span>
          {presets.length > 0 ? (
            <Badge size="sm" variant="secondary">
              {presets.length}
            </Badge>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          {presets.length > 0 ? (
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              title={t.copyPresetsJson}
              aria-label={t.copyPresetsJson}
              onClick={props.onExportJson}
            >
              <DownloadIcon className="size-3" />
            </Button>
          ) : null}
          <Button
            type="button"
            size="icon-xs"
            variant={importing ? "secondary" : "ghost"}
            disabled={readFailed}
            title={t.importPresetsJson}
            aria-label={t.importPresetsJson}
            onClick={() => {
              if (importing) {
                setImporting(false);
                setImportDraft("");
                props.onClearError();
                return;
              }
              setCreating(false);
              setRenamingId(null);
              setConfirmUpdateId(null);
              setConfirmDeleteId(null);
              props.onClearError();
              setImporting(true);
            }}
          >
            <UploadIcon className="size-3" />
          </Button>
          <Button
            type="button"
            size="xs"
            variant={creating ? "secondary" : "outline"}
            disabled={readFailed}
            data-orchestration-preset-new="true"
            onClick={() => {
              if (creating) {
                setCreating(false);
                setCreateDraft("");
                props.onClearError();
                return;
              }
              setImporting(false);
              setRenamingId(null);
              setConfirmUpdateId(null);
              setConfirmDeleteId(null);
              props.onClearError();
              setCreating(true);
            }}
          >
            <PlusIcon className="size-3" />
            <span>{t.saveCurrent}</span>
          </Button>
        </div>
      </div>

      {warningText ? (
        <div
          role="status"
          data-orchestration-preset-warning="true"
          className="rounded-md border border-warning/30 bg-warning/10 px-2.5 py-1.5 text-2xs text-warning-foreground"
        >
          {warningText}
        </div>
      ) : null}

      {errorText ? (
        <div
          role="alert"
          data-orchestration-preset-error="true"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-2xs text-destructive"
        >
          {errorText}
        </div>
      ) : null}

      {creating ? (
        <div className="space-y-1.5 rounded-lg border border-border/70 bg-muted/25 p-2">
          <div className="flex items-center gap-1.5">
            <Input
              size="compact"
              autoFocus
              maxLength={MAX_PRESET_NAME_LENGTH}
              value={createDraft}
              disabled={readFailed}
              aria-label={t.newPresetNameLabel}
              placeholder={t.newPresetNamePlaceholder}
              data-orchestration-preset-name-input="true"
              onChange={(event) => {
                setCreateDraft(event.target.value);
                if (props.errorCode) props.onClearError();
              }}
              onKeyDown={(event) => {
                if (isImeComposingEvent(event)) return;
                if (event.key === "Enter") {
                  event.preventDefault();
                  submitCreate();
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  setCreating(false);
                  setCreateDraft("");
                  props.onClearError();
                }
              }}
            />
            <Button
              type="button"
              size="xs"
              disabled={readFailed}
              data-orchestration-preset-save-new="true"
              onClick={submitCreate}
            >
              {t.save}
            </Button>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label={t.cancelNewPreset}
              onClick={() => {
                setCreating(false);
                setCreateDraft("");
                props.onClearError();
              }}
            >
              <XIcon className="size-3.5" />
            </Button>
          </div>
          <p className="text-2xs text-muted-foreground">{t.snapshotHint}</p>
        </div>
      ) : null}

      {importing ? (
        <div className="space-y-1.5 rounded-lg border border-border/70 bg-muted/25 p-2">
          <textarea
            rows={4}
            autoFocus
            value={importDraft}
            disabled={readFailed}
            aria-label={t.importPresetsJson}
            placeholder={t.importPlaceholder}
            onChange={(event) => {
              setImportDraft(event.target.value);
              if (props.errorCode) props.onClearError();
            }}
            className="w-full rounded-md border border-input bg-background px-2 py-1.5 font-mono text-2xs text-foreground outline-none focus-visible:border-ring focus-visible:inset-ring-1 focus-visible:inset-ring-ring"
          />
          <div className="flex justify-end gap-1.5">
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => {
                setImporting(false);
                setImportDraft("");
                props.onClearError();
              }}
            >
              {t.cancel}
            </Button>
            <Button type="button" size="xs" disabled={readFailed} onClick={submitImport}>
              {t.importAction}
            </Button>
          </div>
        </div>
      ) : null}

      {presets.length === 0 ? (
        <div
          data-orchestration-preset-empty="true"
          className="rounded-lg border border-dashed border-border/70 bg-muted/15 px-3 py-2.5 text-center"
        >
          <p className="font-medium text-2xs text-foreground/85">{t.noPresetsTitle}</p>
          <p className="mt-0.5 text-2xs text-muted-foreground">{t.noPresetsHint}</p>
        </div>
      ) : (
        <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
          {presets.map((preset) => {
            const status = resolvePresetStatus(preset, props.config, activePresetId);
            const isRenaming = renamingId === preset.id;
            const isConfirmingUpdate = confirmUpdateId === preset.id;
            const isConfirmingDelete = confirmDeleteId === preset.id;
            const summary =
              preset.snapshot.mode === "orchestrate"
                ? `${preset.snapshot.commander.model} → ${preset.snapshot.executor.model} · ×${preset.snapshot.maxParallelWorkers}`
                : preset.snapshot.mode === "single_agent"
                  ? t.presetSummarySingle(preset.snapshot.commander.model)
                  : t.presetSummaryOff(preset.snapshot.commander.model);

            return (
              <div
                key={preset.id}
                data-orchestration-preset-row={preset.id}
                data-orchestration-preset-status={status}
                className={cn(
                  "rounded-lg border px-2 py-1.5 transition-colors",
                  status === "applied"
                    ? "border-primary/60 bg-primary/10"
                    : status === "modified"
                      ? "border-warning/50 bg-warning/8"
                      : "border-border/70 bg-background/40 hover:bg-accent/40",
                )}
              >
                {isRenaming ? (
                  <div className="flex items-center gap-1">
                    <Input
                      size="compact"
                      autoFocus
                      maxLength={MAX_PRESET_NAME_LENGTH}
                      value={renameDraft}
                      disabled={readFailed}
                      aria-label={t.renamePresetLabel}
                      data-orchestration-preset-rename-input="true"
                      onChange={(event) => {
                        setRenameDraft(event.target.value);
                        if (props.errorCode) props.onClearError();
                      }}
                      onKeyDown={(event) => {
                        if (isImeComposingEvent(event)) return;
                        if (event.key === "Enter") {
                          event.preventDefault();
                          submitRename(preset.id);
                        } else if (event.key === "Escape") {
                          event.preventDefault();
                          setRenamingId(null);
                          setRenameDraft("");
                          props.onClearError();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      disabled={readFailed}
                      aria-label={t.confirmRename}
                      onClick={() => submitRename(preset.id)}
                    >
                      <CheckIcon className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      aria-label={t.cancelRename}
                      onClick={() => {
                        setRenamingId(null);
                        setRenameDraft("");
                        props.onClearError();
                      }}
                    >
                      <XIcon className="size-3.5" />
                    </Button>
                  </div>
                ) : isConfirmingUpdate ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-2xs text-foreground">
                      {t.confirmOverwrite(preset.name)}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={() => setConfirmUpdateId(null)}
                      >
                        {t.cancel}
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        disabled={readFailed}
                        data-orchestration-preset-confirm-update="true"
                        onClick={() => {
                          if (readFailed) return;
                          setConfirmUpdateId(null);
                          props.onUpdateFromConfig(preset.id);
                        }}
                      >
                        {t.updateAction}
                      </Button>
                    </div>
                  </div>
                ) : isConfirmingDelete ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-2xs text-foreground">
                      {t.confirmDelete(preset.name)}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        {t.cancel}
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="destructive"
                        disabled={readFailed}
                        data-orchestration-preset-confirm-delete="true"
                        onClick={() => {
                          if (readFailed) return;
                          setConfirmDeleteId(null);
                          props.onDelete(preset.id);
                        }}
                      >
                        {t.deleteAction}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-orchestration-preset-apply="true"
                      aria-label={t.applyPresetAria(preset.name)}
                      onClick={() => {
                        resetForms();
                        props.onApply(preset);
                      }}
                      className="min-w-0 flex-1 cursor-pointer rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-medium text-xs text-foreground leading-tight">
                          {preset.name}
                        </span>
                        {status === "applied" ? (
                          <Badge size="sm" variant="success">
                            <CheckIcon aria-hidden="true" className="size-2.5" />
                            <span>{t.statusActive}</span>
                          </Badge>
                        ) : status === "modified" ? (
                          <Badge size="sm" variant="warning">
                            <span>{t.statusModified}</span>
                          </Badge>
                        ) : null}
                      </div>
                      <div className="mt-0.5 truncate text-2xs text-muted-foreground leading-snug">
                        {summary}
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        disabled={readFailed || status === "applied"}
                        aria-label={t.updatePresetAria(preset.name)}
                        title={t.updatePresetTitle}
                        data-orchestration-preset-update="true"
                        onClick={() => {
                          setCreating(false);
                          setImporting(false);
                          setRenamingId(null);
                          setConfirmDeleteId(null);
                          props.onClearError();
                          setConfirmUpdateId(preset.id);
                        }}
                      >
                        <SaveIcon className="size-3" />
                      </Button>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        disabled={readFailed}
                        aria-label={t.renamePresetAria(preset.name)}
                        title={t.renamePresetTitle}
                        data-orchestration-preset-rename="true"
                        onClick={() => {
                          setCreating(false);
                          setImporting(false);
                          setConfirmUpdateId(null);
                          setConfirmDeleteId(null);
                          props.onClearError();
                          setRenamingId(preset.id);
                          setRenameDraft(preset.name);
                        }}
                      >
                        <PencilIcon className="size-3" />
                      </Button>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost-destructive"
                        disabled={readFailed}
                        aria-label={t.deletePresetAria(preset.name)}
                        title={t.deletePresetTitle}
                        data-orchestration-preset-delete="true"
                        onClick={() => {
                          setCreating(false);
                          setImporting(false);
                          setRenamingId(null);
                          setConfirmUpdateId(null);
                          props.onClearError();
                          setConfirmDeleteId(preset.id);
                        }}
                      >
                        <Trash2Icon className="size-3" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

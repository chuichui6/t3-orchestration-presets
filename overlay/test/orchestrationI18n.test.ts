import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ORCHESTRATION_LOCALE_STORAGE_KEY,
  ORCHESTRATION_MESSAGES,
  detectDefaultLocale,
  loadOrchestrationLocale,
  saveOrchestrationLocale,
  toggleOrchestrationLocale,
} from "../files/apps/web/src/components/chat/orchestrationI18n.ts";
import type { KeyValueStorage } from "../files/apps/web/src/components/chat/orchestrationPresets.logic.ts";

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

describe("orchestrationI18n", () => {
  it("keeps exact key parity between English and Chinese message dictionaries", () => {
    const enKeys = Object.keys(ORCHESTRATION_MESSAGES.en).sort();
    const zhKeys = Object.keys(ORCHESTRATION_MESSAGES.zh).sort();
    assert.deepEqual(enKeys, zhKeys);

    assert.deepEqual(
      Object.keys(ORCHESTRATION_MESSAGES.en.warnings).sort(),
      Object.keys(ORCHESTRATION_MESSAGES.zh.warnings).sort(),
    );
    assert.deepEqual(
      Object.keys(ORCHESTRATION_MESSAGES.en.errors).sort(),
      Object.keys(ORCHESTRATION_MESSAGES.zh.errors).sort(),
    );
    assert.deepEqual(
      Object.keys(ORCHESTRATION_MESSAGES.en.roleLabels).sort(),
      Object.keys(ORCHESTRATION_MESSAGES.zh.roleLabels).sort(),
    );
  });

  it("auto-detects Chinese vs English from document/navigator language hints", () => {
    assert.equal(detectDefaultLocale({ documentLang: "zh-CN", navigatorLanguage: "en-US" }), "zh");
    assert.equal(detectDefaultLocale({ documentLang: "", navigatorLanguage: "zh-Hans" }), "zh");
    assert.equal(detectDefaultLocale({ documentLang: "en-US", navigatorLanguage: "zh-CN" }), "en");
    assert.equal(detectDefaultLocale({ documentLang: null, navigatorLanguage: null }), "en");
  });

  it("persists and toggles locale cleanly", () => {
    const storage = makeMemoryStorage();
    assert.equal(
      loadOrchestrationLocale(storage, { documentLang: "zh-CN", navigatorLanguage: "zh-CN" }),
      "zh",
    );
    const next = toggleOrchestrationLocale("zh");
    assert.equal(next, "en");
    assert.equal(saveOrchestrationLocale(next, storage), true);
    assert.equal(storage.data.get(ORCHESTRATION_LOCALE_STORAGE_KEY), "en");
    assert.equal(
      loadOrchestrationLocale(storage, { documentLang: "zh-CN", navigatorLanguage: "zh-CN" }),
      "en",
    );
  });
});

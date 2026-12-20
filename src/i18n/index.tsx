import React, { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import type { WorkspaceLanguageCode } from "../types/workspace";
import {
  EN_MESSAGES,
  type MessageKey,
  type PartialMessageDictionary,
} from "./en";
import { WESTERN_LOCALES } from "./locales/western";
import { GLOBAL_LOCALES } from "./locales/global";
import {
  getLanguageMeta,
  SUPPORTED_LANGUAGES,
  type LanguageMeta,
} from "./languages";

export { SUPPORTED_LANGUAGES, getLanguageMeta, detectBrowserLanguage, isSupportedLanguage } from "./languages";
export type { MessageKey, LanguageMeta };

const ALL_LOCALES: Record<WorkspaceLanguageCode, PartialMessageDictionary> = {
  en: EN_MESSAGES,
  ...WESTERN_LOCALES,
  ...GLOBAL_LOCALES,
};

export type TranslateFn = (
  key: MessageKey,
  vars?: Record<string, string | number>
) => string;

interface I18nContextValue {
  lang: WorkspaceLanguageCode;
  dir: "ltr" | "rtl";
  isRtl: boolean;
  currentLanguage: LanguageMeta;
  languages: readonly LanguageMeta[];
  setLang: (next: WorkspaceLanguageCode) => void;
  t: TranslateFn;
  formatRelativeTime: (ts: number) => string;
}

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, k) =>
    vars[k] !== undefined ? String(vars[k]) : `{${k}}`
  );
}

export function translateMessage(
  lang: WorkspaceLanguageCode,
  key: MessageKey,
  vars?: Record<string, string | number>
): string {
  const dict = ALL_LOCALES[lang] ?? EN_MESSAGES;
  const raw = dict[key] ?? EN_MESSAGES[key] ?? key;
  return interpolate(raw, vars);
}

const defaultTranslate: TranslateFn = (key, vars) => translateMessage("en", key, vars);

const I18nContext = createContext<I18nContextValue>({
  lang: "en",
  dir: "ltr",
  isRtl: false,
  currentLanguage: SUPPORTED_LANGUAGES[0],
  languages: SUPPORTED_LANGUAGES,
  setLang: () => {},
  t: defaultTranslate,
  formatRelativeTime: (ts) => {
    if (!Number.isFinite(ts)) return "";
    const diffMin = Math.max(1, Math.round((Date.now() - ts) / 60000));
    if (diffMin < 60) return `${diffMin}m ago`;
    const hrs = Math.round(diffMin / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.round(hrs / 24)}d ago`;
  },
});

export const I18nProvider: React.FC<{
  lang: WorkspaceLanguageCode;
  onChangeLang: (next: WorkspaceLanguageCode) => void;
  children: React.ReactNode;
}> = ({ lang, onChangeLang, children }) => {
  const meta = useMemo(() => getLanguageMeta(lang), [lang]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
    document.title = translateMessage(lang, "app.title");
  }, [lang, meta.code, meta.dir]);

  const t = useCallback<TranslateFn>(
    (key, vars) => translateMessage(lang, key, vars),
    [lang]
  );

  const formatRelativeTime = useCallback(
    (ts: number) => {
      if (!Number.isFinite(ts)) return "";
      const diffMin = Math.max(1, Math.round((Date.now() - ts) / 60000));
      if (diffMin < 60) return translateMessage(lang, "common.minAgo", { n: diffMin });
      const hrs = Math.round(diffMin / 60);
      if (hrs < 24) return translateMessage(lang, "common.hrAgo", { n: hrs });
      const days = Math.round(hrs / 24);
      if (days < 7) return translateMessage(lang, "common.dayAgo", { n: days });
      try {
        return new Date(ts).toLocaleDateString(lang, { month: "short", day: "numeric" });
      } catch {
        return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
      }
    },
    [lang]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      dir: meta.dir,
      isRtl: meta.dir === "rtl",
      currentLanguage: meta,
      languages: SUPPORTED_LANGUAGES,
      setLang: onChangeLang,
      t,
      formatRelativeTime,
    }),
    [lang, meta, onChangeLang, t, formatRelativeTime]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

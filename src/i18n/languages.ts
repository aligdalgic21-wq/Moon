import type { WorkspaceLanguageCode } from "../types/workspace";

export interface LanguageMeta {
  code: WorkspaceLanguageCode;
  nativeName: string;
  englishName: string;
  shortCode: string;
  dir: "ltr" | "rtl";
}

/**
 * English + 12 additional languages (13 total) covering major global scripts including RTL Arabic.
 */
export const SUPPORTED_LANGUAGES: readonly LanguageMeta[] = [
  { code: "en", nativeName: "English", englishName: "English", shortCode: "EN", dir: "ltr" },
  { code: "es", nativeName: "Español", englishName: "Spanish", shortCode: "ES", dir: "ltr" },
  { code: "fr", nativeName: "Français", englishName: "French", shortCode: "FR", dir: "ltr" },
  { code: "de", nativeName: "Deutsch", englishName: "German", shortCode: "DE", dir: "ltr" },
  { code: "it", nativeName: "Italiano", englishName: "Italian", shortCode: "IT", dir: "ltr" },
  { code: "pt", nativeName: "Português", englishName: "Portuguese", shortCode: "PT", dir: "ltr" },
  { code: "tr", nativeName: "Türkçe", englishName: "Turkish", shortCode: "TR", dir: "ltr" },
  { code: "ru", nativeName: "Русский", englishName: "Russian", shortCode: "RU", dir: "ltr" },
  { code: "ar", nativeName: "العربية", englishName: "Arabic", shortCode: "AR", dir: "rtl" },
  { code: "zh", nativeName: "中文 (简体)", englishName: "Chinese (Simplified)", shortCode: "中文", dir: "ltr" },
  { code: "ja", nativeName: "日本語", englishName: "Japanese", shortCode: "日本語", dir: "ltr" },
  { code: "ko", nativeName: "한국어", englishName: "Korean", shortCode: "한국어", dir: "ltr" },
  { code: "hi", nativeName: "हिन्दी", englishName: "Hindi", shortCode: "हिन्दी", dir: "ltr" },
] as const;

const LANGUAGE_MAP = new Map<WorkspaceLanguageCode, LanguageMeta>(
  SUPPORTED_LANGUAGES.map((l) => [l.code, l])
);

export function isSupportedLanguage(code: unknown): code is WorkspaceLanguageCode {
  return typeof code === "string" && LANGUAGE_MAP.has(code as WorkspaceLanguageCode);
}

export function getLanguageMeta(code: WorkspaceLanguageCode): LanguageMeta {
  return LANGUAGE_MAP.get(code) ?? SUPPORTED_LANGUAGES[0];
}

export function detectBrowserLanguage(): WorkspaceLanguageCode {
  if (typeof navigator === "undefined") return "en";
  const candidates = [
    ...(Array.isArray(navigator.languages) ? navigator.languages : []),
    navigator.language,
  ].filter(Boolean);

  for (const raw of candidates) {
    const base = raw.toLowerCase().split("-")[0];
    if (isSupportedLanguage(base)) {
      return base;
    }
  }
  return "en";
}

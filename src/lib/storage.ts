const STORAGE_KEY = "checkssl:draft:v1";

export interface StoredDraft {
  urlsText: string;
  warningDays: number;
  concurrency: number;
}

export function loadDraft(): StoredDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDraft>;
    if (typeof parsed.urlsText !== "string") return null;
    return {
      urlsText: parsed.urlsText,
      warningDays:
        typeof parsed.warningDays === "number" &&
        parsed.warningDays >= 1 &&
        parsed.warningDays <= 365
          ? parsed.warningDays
          : 30,
      concurrency:
        typeof parsed.concurrency === "number" &&
        parsed.concurrency >= 1 &&
        parsed.concurrency <= 10
          ? parsed.concurrency
          : 5,
    };
  } catch {
    return null;
  }
}

export function saveDraft(draft: StoredDraft): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Игнорируем переполнение квоты или приватный режим браузера
  }
}

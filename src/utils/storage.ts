import type { MistakeRecord } from "../types";

const STORAGE_KEY = "cuoti_printer_records_v1";

export function loadMistakeRecords(): MistakeRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as MistakeRecord[];
  } catch {
    return [];
  }
}

export function saveMistakeRecords(records: MistakeRecord[]): { ok: boolean; warning?: string } {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    return { ok: true };
  } catch {
    // Retry without thumbnails if localStorage quota is exceeded
    try {
      const stripped = records.map(({ imageThumbnail: _ignored, ...rest }) => rest);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stripped));
      return {
        ok: true,
        warning: "本地存储空间接近上限，已自动略去原题缩略图并完整保存文字与解析。",
      };
    } catch {
      return {
        ok: false,
        warning: "浏览器本地存储已满，请先清理部分旧记录后再保存。",
      };
    }
  }
}

export function formatRecordDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

export function summarizeQuestion(text: string, maxLen = 72): string {
  const clean = text.replace(/\s+/g, " ").replace(/\$\$/g, "$").trim();
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen) + "…";
}

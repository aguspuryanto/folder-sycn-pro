export type SyncProfile = {
  id: string; name: string; source: string; destination: string; exclusions: string[];
};
export type PreviewItem = { relative_path: string; action: "copy" | "update"; size: number };
export type SyncResult = { copied: number; updated: number; skipped: number; errors: string[]; log_path: string };
export type LogEntry = { at: string; profile: string; source: string; destination: string; copied: number; updated: number; skipped: number; errors: number; log_path: string };
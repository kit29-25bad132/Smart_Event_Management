// Data kept on this device only (the backend has no place for it yet).
export type Activity = { text: string; at: number };
export type Profile = { name?: string; phone?: string; avatar?: string };

function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? "") as T; } catch { return fallback; }
}
export const activityLog = (): Activity[] => read("activity", []);
export function logActivity(text: string) {
  try { localStorage.setItem("activity", JSON.stringify([{ text, at: Date.now() }, ...activityLog()].slice(0, 20))); } catch { /* storage full or blocked */ }
}
export const getProfile = (): Profile => read("profile", {});
export const saveProfile = (p: Profile) => localStorage.setItem("profile", JSON.stringify({ ...getProfile(), ...p }));

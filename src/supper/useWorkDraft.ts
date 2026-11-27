import { useState } from "react";

// Only the current hands-on task occupies this seat's browser storage. The
// server owns finished actions, shared plates and the train's progress.
export function workDraftKey(room: string, role: number, action: string) {
  return room + ":" + role + ":" + action;
}

export function useWorkDraft<T>(
  key: string,
  initial: () => T,
): [T, (next: T) => void] {
  const slot = "supper-work:v1:" + key.split(":", 2).join(":");
  function read() {
    try {
      const raw = localStorage.getItem(slot);
      const saved = raw && JSON.parse(raw);
      if (saved && saved.key === key && saved.value !== undefined)
        return saved.value as T;
    } catch {
      /* Browser storage is optional. */
    }
    return initial();
  }
  const [record, setRecord] = useState(() => ({ key, value: read() }));
  if (record.key !== key) {
    const value = read();
    setRecord({ key, value });
    return [value, save];
  }
  function save(value: T) {
    // Write in the same event as the move so an immediate reload can restore it.
    try {
      localStorage.setItem(slot, JSON.stringify({ key, value }));
    } catch {
      /* Keep playing in memory. */
    }
    setRecord({ key, value });
  }
  return [record.value, save];
}

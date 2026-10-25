import {
  DEFAULT_ASSISTANT_PREFERENCES,
  normalizeAssistantPreferences,
  type AssistantPreferences,
} from '@debo/types';

export const ASSISTANT_PREFERENCES_STORAGE_KEY = 'debo.assistant.preferences.v1';

/** Preferences are local to this browser until canonical account storage exists. */
export function readAssistantPreferences(): AssistantPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_ASSISTANT_PREFERENCES };
  try {
    const serialized = window.localStorage.getItem(ASSISTANT_PREFERENCES_STORAGE_KEY);
    return serialized ? normalizeAssistantPreferences(JSON.parse(serialized)) : { ...DEFAULT_ASSISTANT_PREFERENCES };
  } catch {
    return { ...DEFAULT_ASSISTANT_PREFERENCES };
  }
}

export function saveAssistantPreferences(value: unknown): AssistantPreferences {
  const normalized = normalizeAssistantPreferences(value);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ASSISTANT_PREFERENCES_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Keep in-memory state when browser storage is blocked.
    }
  }
  return normalized;
}

export function clearAssistantPreferences(): AssistantPreferences {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(ASSISTANT_PREFERENCES_STORAGE_KEY);
    } catch {
      // Reset remains available in the current view.
    }
  }
  return { ...DEFAULT_ASSISTANT_PREFERENCES };
}

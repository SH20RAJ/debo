/**
 * User-controlled assistant presentation preferences.
 * They affect presentation only, never authorization, tenant scope, or action execution.
 */
export const ASSISTANT_TONES = ['warm', 'direct', 'professional', 'casual', 'reflective'] as const;
export const ASSISTANT_RESPONSE_LENGTHS = ['concise', 'balanced', 'detailed'] as const;
export const ASSISTANT_RESPONSE_FORMATS = ['paragraphs', 'bullets'] as const;

export type AssistantTone = (typeof ASSISTANT_TONES)[number];
export type AssistantResponseLength = (typeof ASSISTANT_RESPONSE_LENGTHS)[number];
export type AssistantResponseFormat = (typeof ASSISTANT_RESPONSE_FORMATS)[number];

export interface AssistantPreferences {
  tone: AssistantTone;
  responseLength: AssistantResponseLength;
  format: AssistantResponseFormat;
}

export const DEFAULT_ASSISTANT_PREFERENCES: AssistantPreferences = {
  tone: 'warm',
  responseLength: 'balanced',
  format: 'paragraphs',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Normalize untrusted client input against closed enumerations. */
export function normalizeAssistantPreferences(value: unknown): AssistantPreferences {
  if (!isRecord(value)) return { ...DEFAULT_ASSISTANT_PREFERENCES };
  const tone = ASSISTANT_TONES.includes(value.tone as AssistantTone)
    ? (value.tone as AssistantTone)
    : DEFAULT_ASSISTANT_PREFERENCES.tone;
  const responseLength = ASSISTANT_RESPONSE_LENGTHS.includes(value.responseLength as AssistantResponseLength)
    ? (value.responseLength as AssistantResponseLength)
    : DEFAULT_ASSISTANT_PREFERENCES.responseLength;
  const format = ASSISTANT_RESPONSE_FORMATS.includes(value.format as AssistantResponseFormat)
    ? (value.format as AssistantResponseFormat)
    : DEFAULT_ASSISTANT_PREFERENCES.format;
  return { tone, responseLength, format };
}

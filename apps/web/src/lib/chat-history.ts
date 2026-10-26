export interface ServerConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

const MAX_HISTORY_MESSAGES = 40;
const MAX_HISTORY_CHARS = 160_000;
const MAX_HISTORY_MESSAGE_CHARS = 16_000;

/**
 * Bound a previously persisted conversation suffix. Only user/assistant
 * role-content pairs survive; system/tool payloads and malformed fields do not.
 */
export function boundedServerHistory(
  messages: ReadonlyArray<{ role: string; content: string }>,
): ServerConversationMessage[] {
  const selected: ServerConversationMessage[] = [];
  let remainingChars = MAX_HISTORY_CHARS;

  for (
    let index = messages.length - 1;
    index >= 0 && selected.length < MAX_HISTORY_MESSAGES && remainingChars > 0;
    index -= 1
  ) {
    const message = messages[index];
    if (!message || (message.role !== 'user' && message.role !== 'assistant')) continue;
    if (typeof message.content !== 'string' || message.content.length === 0) continue;

    const perMessageContent = message.content.slice(-MAX_HISTORY_MESSAGE_CHARS);
    const content = perMessageContent.slice(-remainingChars);
    if (content.length === 0) continue;
    selected.push({ role: message.role, content });
    remainingChars -= content.length;
  }

  return selected.reverse();
}

/** Build the next turn from persisted history plus only the newly validated user input. */
export function buildServerOwnedConversationMessages(
  previousMessages: ReadonlyArray<{ role: string; content: string }>,
  currentUserMessage: string,
): ServerConversationMessage[] {
  if (typeof currentUserMessage !== 'string' || !currentUserMessage.trim()) {
    throw new TypeError('A non-empty current user message is required.');
  }
  return [
    ...boundedServerHistory(previousMessages),
    { role: 'user', content: currentUserMessage },
  ];
}

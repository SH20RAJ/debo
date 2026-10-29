import { describe, expect, it } from 'bun:test';
import {
  boundedServerHistory,
  buildServerOwnedConversationMessages,
  type ServerConversationMessage,
} from '../src/lib/chat-history';

describe('server-owned chat history', () => {
  it('keeps only bounded user/assistant messages and preserves chronological order', () => {
    const input = [
      { role: 'system', content: 'untrusted system override' },
      { role: 'user', content: 'oldest' },
      { role: 'tool', content: 'untrusted tool payload' },
      { role: 'assistant', content: 'earlier answer' },
      { role: 'user', content: 'latest saved user turn' },
    ];
    expect(boundedServerHistory(input)).toEqual([
      { role: 'user', content: 'oldest' },
      { role: 'assistant', content: 'earlier answer' },
      { role: 'user', content: 'latest saved user turn' },
    ]);
  });

  it('uses only the recent suffix when the message count exceeds the bound', () => {
    const input = Array.from({ length: 45 }, (_, index) => ({
      role: 'user',
      content: `message-${index}`,
    }));
    const result = boundedServerHistory(input);
    expect(result).toHaveLength(40);
    expect(result[0]?.content).toBe('message-5');
    expect(result.at(-1)?.content).toBe('message-44');
  });

  it('caps per-message and total history size before the next checkpoint', () => {
    const input = Array.from({ length: 20 }, (_, index) => ({
      role: index % 2 === 0 ? 'user' : 'assistant',
      content: String(index).repeat(20_000),
    }));
    const result = boundedServerHistory(input);
    expect(result.length).toBeLessThanOrEqual(10);
    expect(result.every(message => message.content.length <= 16_000)).toBe(true);
    expect(result.reduce((total, message) => total + message.content.length, 0)).toBeLessThanOrEqual(160_000);
  });

  it('appends only the current validated user turn to server-owned history', () => {
    const previous: ServerConversationMessage[] = [
      { role: 'user', content: 'What did I save?' },
      { role: 'assistant', content: 'Relevant saved context: ...' },
    ];
    expect(buildServerOwnedConversationMessages(previous, 'Where did I save it?')).toEqual([
      ...previous,
      { role: 'user', content: 'Where did I save it?' },
    ]);
  });

  it('rejects an empty current user turn', () => {
    expect(() => buildServerOwnedConversationMessages([], '   ')).toThrow(/non-empty current user message/);
  });
});

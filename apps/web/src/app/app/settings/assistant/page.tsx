'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, RotateCcw, SlidersHorizontal, Sparkles, Volume2, WandSparkles } from 'lucide-react';
import {
  ASSISTANT_RESPONSE_FORMATS, ASSISTANT_RESPONSE_LENGTHS, ASSISTANT_TONES,
  DEFAULT_ASSISTANT_PREFERENCES, type AssistantPreferences,
} from '@debo/types';
import { clearAssistantPreferences, readAssistantPreferences, saveAssistantPreferences } from '@/lib/assistant-preferences';

const toneDetails: Record<AssistantPreferences['tone'], { title: string; description: string; sample: string }> = {
  warm: { title: 'Warm & supportive', description: 'Kind and encouraging, without being overly familiar.', sample: 'I found these relevant notes in your saved context:' },
  direct: { title: 'Direct & concise', description: 'Lead with the evidence and skip extra framing.', sample: 'Relevant saved context:' },
  professional: { title: 'Professional', description: 'Neutral, structured language for work and decisions.', sample: 'Relevant records from your saved context:' },
  casual: { title: 'Casual', description: 'Relaxed and conversational, without forced jokes.', sample: 'Here is what your notes say:' },
  reflective: { title: 'Reflective', description: 'Gentle framing for journaling and looking back.', sample: "Looking back at what you've saved:" },
};
const lengthDetails: Record<AssistantPreferences['responseLength'], { title: string; description: string; count: string }> = {
  concise: { title: 'Concise', description: 'Show the single strongest retrieved excerpt.', count: '1 excerpt' },
  balanced: { title: 'Balanced', description: 'Show up to two relevant retrieved excerpts.', count: 'Up to 2 excerpts' },
  detailed: { title: 'Detailed', description: 'Show up to four retrieved excerpts when available.', count: 'Up to 4 excerpts' },
};

export default function AssistantSettingsPage() {
  const [preferences, setPreferences] = useState<AssistantPreferences>(DEFAULT_ASSISTANT_PREFERENCES);
  const [storageReady, setStorageReady] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setPreferences(readAssistantPreferences());
    setStorageReady(true);
  }, []);

  const updatePreferences = (patch: Partial<AssistantPreferences>) => {
    setPreferences(saveAssistantPreferences({ ...preferences, ...patch }));
    setSaved(true);
  };
  const resetPreferences = () => {
    setPreferences(clearAssistantPreferences());
    setSaved(true);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <section className="overflow-hidden rounded-2xl border border-[#e4dfd5] bg-white shadow-[0_16px_48px_-38px_rgba(35,51,43,0.4)]">
        <div className="bg-[#183e38] p-6 text-white sm:p-8">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#d2e1d6]"><Sparkles className="h-4 w-4" /> Personalization</div>
          <h2 className="mt-3 font-serif text-3xl font-medium tracking-tight sm:text-4xl">Make Debo feel like yours.</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#d4e0d7]">Choose how your saved context is presented: tone, response depth, and formatting. The source wording and citation references stay intact.</p>
        </div>

        <div className="space-y-8 p-5 sm:p-8">
          <fieldset>
            <legend className="flex items-center gap-2 text-base font-semibold text-[#26332e]"><Volume2 className="h-4 w-4 text-[#577a69]" /> Tone</legend>
            <p className="mt-1 text-sm text-[#74786f]">What should Debo sound like when it introduces retrieved context?</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {ASSISTANT_TONES.map(tone => {
                const detail = toneDetails[tone];
                const selected = preferences.tone === tone;
                return (
                  <label key={tone} className={'flex cursor-pointer gap-3 rounded-xl border p-4 transition focus-within:ring-2 focus-within:ring-[#6f9180] ' + (selected ? 'border-[#648474] bg-[#f2f6f1]' : 'border-[#e8e3da] bg-[#fffdfa] hover:border-[#c1cfc4]')}>
                    <input type="radio" name="assistant-tone" value={tone} checked={selected} onChange={() => updatePreferences({ tone })} className="mt-1 accent-[#2f6656]" />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 text-sm font-semibold text-[#26332e]">{detail.title}{selected && <Check className="h-3.5 w-3.5 text-[#3d735f]" />}</span>
                      <span className="mt-1 block text-xs leading-5 text-[#75796f]">{detail.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="mt-3 rounded-xl border border-dashed border-[#ded8ce] bg-[#fbfaf6] px-4 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#8b8175]">Tone preview</p>
              <p className="mt-1 text-sm text-[#344b40]">{toneDetails[preferences.tone].sample}</p>
            </div>
          </fieldset>

          <fieldset>
            <legend className="flex items-center gap-2 text-base font-semibold text-[#26332e]"><WandSparkles className="h-4 w-4 text-[#577a69]" /> Response depth</legend>
            <p className="mt-1 text-sm text-[#74786f]">Choose how many source excerpts Debo should include when matching memories are available.</p>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {ASSISTANT_RESPONSE_LENGTHS.map(length => {
                const detail = lengthDetails[length];
                const selected = preferences.responseLength === length;
                return (
                  <label key={length} className={'cursor-pointer rounded-xl border p-4 transition focus-within:ring-2 focus-within:ring-[#6f9180] ' + (selected ? 'border-[#648474] bg-[#f2f6f1]' : 'border-[#e8e3da] bg-[#fffdfa] hover:border-[#c1cfc4]')}>
                    <input type="radio" name="assistant-response-length" value={length} checked={selected} onChange={() => updatePreferences({ responseLength: length })} className="mr-2 accent-[#2f6656]" />
                    <span className="text-sm font-semibold text-[#26332e]">{detail.title}</span>
                    <p className="mt-2 text-xs leading-5 text-[#75796f]">{detail.description}</p>
                    <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#557664]">{detail.count}</p>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="flex items-center gap-2 text-base font-semibold text-[#26332e]"><SlidersHorizontal className="h-4 w-4 text-[#577a69]" /> Format</legend>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {ASSISTANT_RESPONSE_FORMATS.map(format => {
                const selected = preferences.format === format;
                const title = format === 'paragraphs' ? 'Natural paragraphs' : 'Bullet points';
                const description = format === 'paragraphs' ? 'Each exact excerpt appears in a calm reading flow.' : 'Each exact excerpt is separated into a scannable bullet.';
                return (
                  <label key={format} className={'flex cursor-pointer gap-3 rounded-xl border p-4 transition focus-within:ring-2 focus-within:ring-[#6f9180] ' + (selected ? 'border-[#648474] bg-[#f2f6f1]' : 'border-[#e8e3da] bg-[#fffdfa] hover:border-[#c1cfc4]')}>
                    <input type="radio" name="assistant-format" value={format} checked={selected} onChange={() => updatePreferences({ format })} className="mt-1 accent-[#2f6656]" />
                    <span><span className="block text-sm font-semibold text-[#26332e]">{title}</span><span className="mt-1 block text-xs leading-5 text-[#75796f]">{description}</span></span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="flex flex-col gap-3 border-t border-[#eee9e1] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div aria-live="polite" className="text-xs text-[#777a71]">{saved ? 'Preferences saved on this browser.' : storageReady ? 'Changes save automatically on this browser.' : 'Loading saved preferences…'}</div>
            <button type="button" onClick={resetPreferences} className="inline-flex w-fit items-center gap-2 rounded-full border border-[#ded9cf] px-4 py-2.5 text-xs font-semibold text-[#4a5d51] transition hover:bg-[#f8f6f1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#477765]">
              <RotateCcw className="h-3.5 w-3.5" /> Reset to defaults
            </button>
          </div>
        </div>
      </section>

      <aside className="rounded-xl border border-[#e6e1d8] bg-[#fcfaf5] p-4 text-xs leading-5 text-[#706f65]">
        <strong className="text-[#394b3f]">Current limitation:</strong> preferences are stored in this browser, not synced to your account yet. Debo's current retrieval pipeline adjusts framing and the number/format of exact memory excerpts; it does not yet have a model-backed reasoning layer that can fully adapt its prose style.
        <Link href="/app/ask" className="ml-1 inline-flex items-center gap-1 font-semibold text-[#426b59] hover:text-[#183e38]">Try Ask Debo <ArrowRight className="h-3 w-3" /></Link>
      </aside>
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Clock, Loader2, Plus } from 'lucide-react';
import type { JournalEntry } from '@debo/types';

export default function TimelinePage() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchEntries = async () => {
      try {
        setLoading(true);
        const res = await fetch('/api/journal');
        if (res.ok) {
          const data = await res.json();
          setEntries(data.entries || []);
        }
      } catch (err) {
        console.error('Failed to load timeline entries:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchEntries();
  }, []);

  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-[#181816]">Timeline</h1>
          <p className="text-sm text-[#5c5c57] mt-1">
            Chronological index of memories, reflections, and verified provenance.
          </p>
        </div>
        <Link
          href="/app/journal"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#2b5c56] text-white hover:bg-[#234c47] text-xs font-medium transition"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Entry</span>
        </Link>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-[#5c5c57] text-xs font-mono">
          <Loader2 className="w-4 h-4 animate-spin text-[#2b5c56] mr-2" />
          <span>Loading timeline events...</span>
        </div>
      ) : entries.length === 0 ? (
        <div className="bg-white rounded-lg border border-[#e5e5e0] p-12 text-center shadow-xs">
          <Clock className="w-10 h-10 text-[#8a8a83] mx-auto mb-3" />
          <h3 className="text-base font-semibold text-[#181816] mb-1">Your timeline is empty</h3>
          <p className="text-xs text-[#5c5c57] max-w-sm mx-auto mb-6 leading-relaxed">
            Record reflections in your Rich Journal or index documents to build your chronological memory stream.
          </p>
          <Link
            href="/app/journal"
            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#2b5c56] text-white hover:bg-[#234c47] text-xs font-medium transition"
          >
            <BookOpen className="w-4 h-4" />
            <span>Open Rich Journal</span>
          </Link>
        </div>
      ) : (
        <div className="relative pl-6 border-l-2 border-[#e5e5e0] space-y-6">
          {entries.map(ev => {
            const dateStr = new Date(ev.createdAt).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div key={ev.id} className="relative group">
                {/* Timeline bullet */}
                <div className="absolute -left-[31px] top-1 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#2b5c56]" />

                <div className="bg-white p-5 rounded-lg border border-[#e5e5e0] shadow-xs hover:border-[#cfcfc8] transition">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-mono text-[#8a8a83]">{dateStr}</span>
                    <span className="font-mono uppercase text-[10px] bg-[#2b5c56]/10 text-[#2b5c56] px-2 py-0.5 rounded">
                      journal
                    </span>
                  </div>
                  <h3 className="font-semibold text-sm text-[#181816] mb-1">{ev.title}</h3>
                  <p className="text-xs text-[#5c5c57] leading-relaxed line-clamp-3">
                    {ev.contentText || 'No preview available.'}
                  </p>
                  {ev.tags && ev.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-[#f0f0ed]">
                      {ev.tags.map(tag => (
                        <span
                          key={tag}
                          className="text-[10px] font-mono bg-[#f4f4f1] text-[#5c5c57] px-1.5 py-0.5 rounded"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

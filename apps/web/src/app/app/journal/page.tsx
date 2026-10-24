'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';

// Dynamic import with SSR disabled to ensure BlockNote loads cleanly in browser context
const JournalPageClient = dynamic(
  () => import('@/components/journal/journal-page-client').then(mod => mod.JournalPageClient),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-screen items-center justify-center bg-[#f9f9f8] text-[#5c5c57]">
        <div className="flex items-center gap-2 text-sm font-mono">
          <Loader2 className="w-4 h-4 animate-spin text-[#2b5c56]" />
          <span>Loading BlockNote Rich Editor...</span>
        </div>
      </div>
    ),
  },
);

export default function JournalPage() {
  return (
    <div className="h-full w-full">
      <JournalPageClient />
    </div>
  );
}

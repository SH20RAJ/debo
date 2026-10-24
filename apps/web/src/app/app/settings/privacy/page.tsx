'use client';

import React from 'react';
import { Download, Trash2, AlertTriangle, ShieldCheck } from 'lucide-react';

export default function PrivacySettingsPage() {
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg border border-[#e5e5e0] p-6 shadow-xs space-y-6">
        <div>
          <h3 className="text-base font-semibold text-[#181816]">Privacy, Data Isolation & Retention</h3>
          <p className="text-xs text-[#5c5c57] mt-0.5">
            Full workspace export and erasure remain unavailable until every canonical data store is covered.
          </p>
        </div>

        <div
          role="alert"
          className="p-4 rounded-md bg-amber-50 border border-amber-200 flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-950">
            <div className="font-semibold">Privacy operations are not production-ready</div>
            <p className="mt-0.5 leading-relaxed">
              The current implementation cannot yet export or erase all PostgreSQL, R2, memory-provider,
              and connected-provider data. These controls are disabled to avoid presenting a partial
              export as complete or a partial deletion as a successful purge.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-md bg-[#2b5c56]/10 border border-[#2b5c56]/20 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#2b5c56] shrink-0 mt-0.5" />
          <div className="text-xs">
            <div className="font-semibold text-[#2b5c56]">Workspace authorization remains enforced</div>
            <p className="text-[#5c5c57] mt-0.5 leading-relaxed">
              The export and purge endpoints still require a verified workspace-owner session. Requests
              return HTTP 501 until the complete multi-store workflows and their verification tests exist.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-4 border border-[#e5e5e0] rounded-md flex items-center justify-between gap-4">
            <div>
              <h4 className="text-sm font-medium text-[#181816]">Export Workspace Archive</h4>
              <p className="text-xs text-[#5c5c57] mt-0.5">
                A complete export must include original files, relational metadata, and memory records.
              </p>
            </div>
            <button
              type="button"
              disabled
              aria-disabled="true"
              title="Complete workspace export is not implemented"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#cfcfc8] text-xs font-medium text-[#77776f] opacity-60 cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unavailable</span>
            </button>
          </div>

          <div className="p-4 border border-[#b91c1c]/20 bg-[#fef2f2] rounded-md flex items-center justify-between gap-4">
            <div>
              <h4 className="text-sm font-medium text-[#b91c1c]">Purge Workspace Records</h4>
              <p className="text-xs text-[#b91c1c]/80 mt-0.5">
                Complete erasure must cover PostgreSQL, R2, Supermemory, and connected-provider data.
              </p>
            </div>
            <button
              type="button"
              disabled
              aria-disabled="true"
              title="Complete workspace purge is not implemented"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#b91c1c] text-white text-xs font-medium opacity-50 cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Unavailable</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

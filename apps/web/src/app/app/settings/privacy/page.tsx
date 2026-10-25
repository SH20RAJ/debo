'use client';

import { AlertTriangle, Download, ShieldCheck, Trash2 } from 'lucide-react';

export default function PrivacySettingsPage() {
  const handleExport = () => {
    window.location.href = '/api/privacy/export';
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg border border-[#e5e5e0] p-6 shadow-xs space-y-6">
        <div>
          <h3 className="text-base font-semibold text-[#181816]">
            Privacy, Data Isolation & Retention
          </h3>
          <p className="text-xs text-[#5c5c57] mt-0.5">
            Workspace-scoped access controls and a journal-only export. Full cross-store export and
            erasure are not yet implemented.
          </p>
        </div>

        <div className="p-4 rounded-md bg-[#2b5c56]/10 border border-[#2b5c56]/20 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#2b5c56] shrink-0 mt-0.5" />
          <div className="text-xs">
            <div className="font-semibold text-[#2b5c56]">Workspace-scoped access</div>
            <p className="text-[#5c5c57] mt-0.5 leading-relaxed">
              Protected routes resolve tenant identity from authenticated sessions. End-to-end
              isolation across every backing store has not yet been fully verified.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-4 border border-[#e5e5e0] rounded-md flex items-center justify-between gap-4">
            <div>
              <h4 className="text-sm font-medium text-[#181816]">
                Export Journal Entries (Partial)
              </h4>
              <p className="text-xs text-[#5c5c57] mt-0.5">
                Download journal entries as JSON. This is not a full workspace archive: raw R2 files,
                non-journal database records, memory indexes, and connected-provider data are excluded.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExport}
              className="flex shrink-0 items-center gap-1.5 px-3 py-1.5 rounded border border-[#cfcfc8] hover:bg-[#f9f9f8] text-xs font-medium text-[#181816] transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Journals</span>
            </button>
          </div>

          <div className="p-4 border border-[#b91c1c]/20 bg-[#fef2f2] rounded-md flex items-start justify-between gap-4">
            <div>
              <h4 className="text-sm font-medium text-[#b91c1c]">
                Full Workspace Purge Unavailable
              </h4>
              <p className="text-xs text-[#b91c1c]/80 mt-0.5">
                Safe erasure must cover PostgreSQL, R2, Supermemory, and connected providers. Until a
                complete cross-store workflow exists, this control is disabled and the API refuses
                partial deletion.
              </p>
            </div>
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="flex shrink-0 items-center gap-1.5 px-3 py-1.5 rounded bg-[#b91c1c] text-white text-xs font-medium opacity-50 cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Unavailable</span>
            </button>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            These controls are intentionally explicit about their limits. A complete portability and
            erasure workflow remains a production-readiness blocker.
          </p>
        </div>
      </div>
    </div>
  );
}

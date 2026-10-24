'use client';

import React, { useState } from 'react';
import { FileText, FolderArchive, UploadCloud } from 'lucide-react';

export default function LibraryPage() {
  const [sources] = useState<any[]>([]);

  return (
    <div className="max-w-5xl mx-auto px-6 py-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-[#181816]">
            Source Library
          </h1>
          <p className="text-sm text-[#5c5c57] mt-1">
            Documents, research papers, and web clips stored in Cloudflare R2 and indexed by Docling.
          </p>
        </div>

        <button className="flex items-center gap-2 px-3.5 py-2 rounded bg-[#2b5c56] text-white hover:bg-[#234c47] text-xs font-medium transition cursor-pointer">
          <UploadCloud className="w-4 h-4" />
          <span>Upload Source</span>
        </button>
      </div>

      {sources.length === 0 ? (
        <div className="bg-white rounded-lg border border-[#e5e5e0] p-12 text-center shadow-xs">
          <FolderArchive className="w-10 h-10 text-[#8a8a83] mx-auto mb-3" />
          <h3 className="text-base font-semibold text-[#181816] mb-1">No sources uploaded yet</h3>
          <p className="text-xs text-[#5c5c57] max-w-sm mx-auto mb-6 leading-relaxed">
            Upload PDFs, Markdown documents, or research notes. They will be stored in your private R2 bucket and parsed with IBM Docling into verifiable source chunks.
          </p>
          <button className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#2b5c56] text-white hover:bg-[#234c47] text-xs font-medium transition cursor-pointer">
            <UploadCloud className="w-4 h-4" />
            <span>Upload First Document</span>
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-[#e5e5e0] shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#e5e5e0] flex items-center justify-between bg-[#fdfdfc]">
            <span className="text-xs font-semibold text-[#181816]">Workspace Sources</span>
            <span className="text-[11px] font-mono text-[#8a8a83]">{sources.length} indexed items</span>
          </div>

          <div className="divide-y divide-[#f0f0ed]">
            {sources.map(src => (
              <div key={src.id} className="p-4 flex items-center justify-between hover:bg-[#f9f9f8] transition">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded bg-[#2b5c56]/10 text-[#2b5c56] flex items-center justify-center">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-[#181816]">{src.name}</div>
                    <div className="text-[11px] font-mono text-[#8a8a83]">{src.metadata}</div>
                  </div>
                </div>
                <span className="text-[11px] font-mono bg-[#2b5c56]/10 text-[#2b5c56] px-2 py-0.5 rounded">
                  READY
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

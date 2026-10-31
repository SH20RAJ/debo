'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Shield, AlertTriangle, ArrowRight, Loader2, Lock, User, Mail, Database } from 'lucide-react';

function ConsentScreenContent() {
  const searchParams = useSearchParams();
  const clientId = searchParams.get('client_id');
  const redirectUri = searchParams.get('redirect_uri');
  const scope = searchParams.get('scope') || 'openid profile email';
  const state = searchParams.get('state') || '';
  const codeChallenge = searchParams.get('code_challenge') || '';
  const codeChallengeMethod = searchParams.get('code_challenge_method') || '';
  const nonce = searchParams.get('nonce') || '';

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clientInfo, setClientInfo] = useState<{
    name: string;
    description?: string;
    logoUrl?: string;
    websiteUrl?: string;
  } | null>(null);

  useEffect(() => {
    // Attempt to fetch public client metadata
    if (clientId) {
      setClientInfo({
        name: clientId.replace(/^client_/, 'App '),
      });
    }
  }, [clientId]);

  const requestedScopes = scope.split(' ').filter(Boolean);

  const scopeDescriptions: Record<string, { label: string; desc: string; icon: any }> = {
    openid: {
      label: 'Identity Verification',
      desc: 'Verify your unique identity on Debo',
      icon: User,
    },
    profile: {
      label: 'Profile Information',
      desc: 'View your public profile details (name and avatar)',
      icon: User,
    },
    email: {
      label: 'Email Address',
      desc: 'View your verified account email address',
      icon: Mail,
    },
    'memory:read': {
      label: 'Read Memory Access',
      desc: 'Search and read your private memory context and journals',
      icon: Database,
    },
    'memory:write': {
      label: 'Write Memory Access',
      desc: 'Ingest notes and memories into your personal knowledge base',
      icon: Database,
    },
    offline_access: {
      label: 'Continuous Access',
      desc: 'Maintain authorized access while your browser is closed',
      icon: Lock,
    },
  };

  const handleAction = async (action: 'approve' | 'deny') => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/auth/oauth2/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId,
          redirectUri,
          scope,
          state,
          codeChallenge,
          codeChallengeMethod,
          nonce,
          action,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error_description || data.error || 'Authorization failed');
      }

      if (data.redirectUrl) {
        window.location.href = data.redirectUrl;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process authorization');
      setLoading(false);
    }
  };

  if (!clientId || !redirectUri || !state) {
    return (
      <div className="bg-white p-8 rounded-xl shadow-sm border border-[#e8e8e6] text-center max-w-md mx-auto">
        <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto mb-4" />
        <h2 className="text-lg font-semibold text-[#181816]">Invalid Authorization Request</h2>
        <p className="text-sm text-[#5c5c57] mt-2">
          Missing required OAuth 2.0 parameters (<code>client_id</code>, <code>redirect_uri</code>, or <code>state</code>).
        </p>
        <Link
          href="/"
          className="mt-6 inline-block text-sm text-[#2d5a43] hover:underline font-medium"
        >
          Return to Debo Home
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-[#e8e8e6] overflow-hidden max-w-lg mx-auto">
      <div className="p-6 sm:p-8">
        <div className="flex items-center space-x-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-[#2d5a43] text-white flex items-center justify-center font-serif text-xl font-bold">
            D
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[#181816]">
              Authorize {clientInfo?.name || 'Application'}
            </h1>
            <p className="text-xs text-[#5c5c57]">
              Wants access to your Debo Memory Workspace
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="border-t border-b border-[#f0f0ee] py-5 my-5 space-y-4">
          <p className="text-xs font-semibold text-[#73736c] uppercase tracking-wider">
            Permissions Requested:
          </p>

          <ul className="space-y-3">
            {requestedScopes.map((s) => {
              const meta = scopeDescriptions[s] || {
                label: s,
                desc: `Access permission for ${s}`,
                icon: Shield,
              };
              const IconComponent = meta.icon;

              return (
                <li key={s} className="flex items-start space-x-3 text-left">
                  <div className="mt-0.5 p-1 rounded bg-[#f5f5f3] text-[#2d5a43]">
                    <IconComponent className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-sm font-medium text-[#181816] block">
                      {meta.label}
                    </span>
                    <span className="text-xs text-[#5c5c57] block">
                      {meta.desc}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="bg-[#fbfbf9] p-3.5 rounded-lg border border-[#ecece8] text-xs text-[#5c5c57] flex items-center space-x-2.5 mb-6">
          <Shield className="w-4 h-4 text-[#2d5a43] flex-shrink-0" />
          <span>
            Non-LLM Authority: Access is strictly bounded to the requested scopes. You can revoke this anytime in Settings.
          </span>
        </div>

        <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3">
          <button
            type="button"
            onClick={() => handleAction('approve')}
            disabled={loading}
            className="flex-1 py-2.5 px-4 rounded-lg bg-[#2d5a43] hover:bg-[#234734] text-white font-medium text-sm transition-colors flex items-center justify-center space-x-2 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <span>Authorize</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleAction('deny')}
            disabled={loading}
            className="py-2.5 px-4 rounded-lg bg-[#f0f0ee] hover:bg-[#e4e4e0] text-[#181816] font-medium text-sm transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AuthorizePage() {
  return (
    <div className="min-h-screen bg-[#f9f9f8] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center mb-6">
        <Link href="/" className="font-serif text-3xl font-bold tracking-tight text-[#181816]">
          Debo
        </Link>
        <p className="text-xs text-[#5c5c57] mt-1">Single Sign-On & Identity Provider</p>
      </div>

      <Suspense
        fallback={
          <div className="p-12 text-center text-sm text-[#5c5c57]">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#2d5a43]" />
            Loading authorization request...
          </div>
        }
      >
        <ConsentScreenContent />
      </Suspense>
    </div>
  );
}

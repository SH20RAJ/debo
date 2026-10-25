'use client';

import React, { useState, useEffect } from 'react';
import {
  Code2,
  Plus,
  Copy,
  Check,
  Trash2,
  AlertTriangle,
  ExternalLink,
  Loader2,
} from 'lucide-react';

interface OAuthClientItem {
  id: string;
  name: string;
  description?: string;
  logoUrl?: string;
  websiteUrl?: string;
  redirectUris: string[];
  allowedScopes: string[];
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export default function DeveloperSettingsPage() {
  const [clients, setClients] = useState<OAuthClientItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showSecretModal, setShowSecretModal] = useState(false);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedClientId, setCopiedClientId] = useState<string | null>(null);

  // New client form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [redirectUrisInput, setRedirectUrisInput] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [selectedScopes, setSelectedScopes] = useState<string[]>([
    'openid',
    'profile',
    'email',
  ]);
  const [submitting, setSubmitting] = useState(false);

  const fetchClients = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/oauth/clients');
      if (!res.ok) {
        throw new Error('Failed to fetch OAuth applications');
      }
      const data = await res.json();
      setClients(data.clients || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading clients');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClients();
  }, []);

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const redirectUris = redirectUrisInput
      .split('\n')
      .map(u => u.trim())
      .filter(Boolean);

    if (redirectUris.length === 0) {
      setError('Please provide at least one valid redirect URI.');
      setSubmitting(false);
      return;
    }

    try {
      const res = await fetch('/api/oauth/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description: description || undefined,
          websiteUrl: websiteUrl || undefined,
          redirectUris,
          allowedScopes: selectedScopes,
          isPublic,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create OAuth application');
      }

      setShowCreateModal(false);
      setName('');
      setDescription('');
      setWebsiteUrl('');
      setRedirectUrisInput('');
      setIsPublic(false);

      if (data.clientSecret) {
        setCreatedSecret(data.clientSecret);
        setShowSecretModal(true);
      }

      fetchClients();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creating application');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClient = async (clientId: string) => {
    if (!confirm('Are you sure you want to revoke and delete this OAuth application? All active tokens and grants will be invalidated immediately.')) {
      return;
    }

    try {
      const res = await fetch(`/api/oauth/clients?clientId=${clientId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        throw new Error('Failed to delete application');
      }
      fetchClients();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error deleting client');
    }
  };

  const copyToClipboard = (text: string, isSecret = false, clientId?: string) => {
    navigator.clipboard.writeText(text);
    if (isSecret) {
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    }
    if (clientId) {
      setCopiedClientId(clientId);
      setTimeout(() => setCopiedClientId(null), 2000);
    }
  };

  const toggleScope = (scope: string) => {
    setSelectedScopes(prev =>
      prev.includes(scope) ? prev.filter(s => s !== scope) : [...prev, scope],
    );
  };

  return (
    <div className="space-y-8">
      {/* Overview Card */}
      <div className="bg-white p-6 rounded-xl border border-[#e5e5e0] shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#181816] flex items-center gap-2">
              <Code2 className="w-5 h-5 text-[#2b5c56]" />
              Login with Debo — OAuth 2.0 & OIDC
            </h2>
            <p className="text-sm text-[#5c5c57] mt-1 max-w-xl">
              Enable third-party applications, websites, and external AI agents to authenticate users and securely access memory context using standard OAuth 2.0 (RFC 6749) and OpenID Connect Core 1.0.
            </p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-[#2b5c56] hover:bg-[#234734] text-white rounded-lg text-sm font-medium transition shadow-sm whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Register Application
          </button>
        </div>

        {/* Discovery Link */}
        <div className="mt-4 pt-4 border-t border-[#f0f0ee] flex flex-wrap items-center gap-4 text-xs text-[#5c5c57]">
          <span>Discovery Document:</span>
          <a
            href="/.well-known/openid-configuration"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#2b5c56] hover:underline flex items-center gap-1 font-mono"
          >
            /.well-known/openid-configuration
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Applications List */}
      <div className="bg-white rounded-xl border border-[#e5e5e0] shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-[#e5e5e0] flex items-center justify-between">
          <h3 className="font-semibold text-sm text-[#181816]">Registered OAuth Applications</h3>
          <span className="text-xs text-[#5c5c57]">{clients.length} applications</span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-[#5c5c57]">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#2b5c56]" />
            Loading registered applications...
          </div>
        ) : clients.length === 0 ? (
          <div className="p-12 text-center text-[#5c5c57]">
            <Code2 className="w-10 h-10 mx-auto text-[#a8a8a2] mb-3" />
            <h4 className="font-medium text-[#181816] mb-1">No OAuth applications registered yet</h4>
            <p className="text-xs max-w-sm mx-auto mb-4">
              Register your app to receive client credentials and allow users to "Login with Debo" on your website.
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-[#f0f0ee] hover:bg-[#e4e4e0] text-[#181816] rounded-md text-xs font-medium transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Register Your First App
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#f0f0ee]">
            {clients.map(client => (
              <div key={client.id} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[#181816]">{client.name}</span>
                    {client.isPublic ? (
                      <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                        Public Client (PKCE)
                      </span>
                    ) : (
                      <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-[#f5f5f3] text-[#5c5c57] border border-[#e5e5e0]">
                        Confidential Client
                      </span>
                    )}
                  </div>

                  {client.description && (
                    <p className="text-xs text-[#5c5c57]">{client.description}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[#5c5c57]">Client ID:</span>
                    <code className="bg-[#f5f5f3] px-2 py-0.5 rounded text-[#181816] font-mono text-[11px]">
                      {client.id}
                    </code>
                    <button
                      onClick={() => copyToClipboard(client.id, false, client.id)}
                      className="p-1 hover:bg-[#f0f0ee] rounded text-[#5c5c57] hover:text-[#181816] transition"
                      title="Copy Client ID"
                    >
                      {copiedClientId === client.id ? (
                        <Check className="w-3.5 h-3.5 text-green-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="text-xs text-[#73736c] space-y-1">
                    <div className="font-medium">Redirect URIs:</div>
                    <ul className="list-disc list-inside font-mono text-[11px] text-[#5c5c57]">
                      {client.redirectUris.map(uri => (
                        <li key={uri}>{uri}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => handleDeleteClient(client.id)}
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                    title="Delete application"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Secret Display Modal (Shown ONLY once upon creation) */}
      {showSecretModal && createdSecret && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-[#e5e5e0] space-y-4">
            <div className="flex items-center gap-3 text-amber-600">
              <AlertTriangle className="w-6 h-6 flex-shrink-0" />
              <h3 className="text-lg font-semibold text-[#181816]">Save Your Client Secret</h3>
            </div>

            <p className="text-xs text-[#5c5c57]">
              Please copy and store this client secret in a secure place. <strong>You will not be able to view it again.</strong> If lost, you must create a new application or re-issue credentials.
            </p>

            <div className="bg-[#fbfbf9] p-3 rounded-lg border border-[#e5e5e0] flex items-center justify-between font-mono text-xs break-all">
              <span className="text-[#181816] select-all">{createdSecret}</span>
              <button
                onClick={() => copyToClipboard(createdSecret, true)}
                className="ml-2 p-1.5 hover:bg-[#ecece8] rounded text-[#5c5c57] hover:text-[#181816] flex-shrink-0"
                title="Copy Secret"
              >
                {copiedSecret ? (
                  <Check className="w-4 h-4 text-green-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="pt-2">
              <button
                onClick={() => {
                  setShowSecretModal(false);
                  setCreatedSecret(null);
                }}
                className="w-full py-2 bg-[#2b5c56] hover:bg-[#234734] text-white rounded-lg text-sm font-medium transition"
              >
                I Have Saved the Secret
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Client Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl border border-[#e5e5e0] space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#f0f0ee] pb-3">
              <h3 className="text-lg font-semibold text-[#181816]">Register OAuth Application</h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-[#5c5c57] hover:text-[#181816] text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateClient} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#181816] mb-1">
                  Application Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Acme Notes, Cursor IDE Plugin"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#e5e5e0] rounded-lg text-sm focus:outline-none focus:border-[#2b5c56]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#181816] mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Brief summary of what this application does"
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-[#e5e5e0] rounded-lg text-sm focus:outline-none focus:border-[#2b5c56]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#181816] mb-1">
                  Website URL (Optional)
                </label>
                <input
                  type="url"
                  placeholder="https://example.com"
                  value={websiteUrl}
                  onChange={e => setWebsiteUrl(e.target.value)}
                  className="w-full px-3 py-2 border border-[#e5e5e0] rounded-lg text-sm focus:outline-none focus:border-[#2b5c56]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#181816] mb-1">
                  Redirect URIs * (one per line)
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder={`https://example.com/api/auth/callback/debo\nhttp://localhost:3000/callback`}
                  value={redirectUrisInput}
                  onChange={e => setRedirectUrisInput(e.target.value)}
                  className="w-full px-3 py-2 border border-[#e5e5e0] rounded-lg text-sm font-mono text-xs focus:outline-none focus:border-[#2b5c56]"
                />
                <span className="text-[11px] text-[#5c5c57] mt-0.5 block">
                  Wildcards are prohibited. Exact callback URLs must be specified.
                </span>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isPublic"
                  checked={isPublic}
                  onChange={e => setIsPublic(e.target.checked)}
                  className="rounded border-[#e5e5e0] text-[#2b5c56] focus:ring-[#2b5c56]"
                />
                <label htmlFor="isPublic" className="text-xs text-[#181816] cursor-pointer">
                  Public Client (SPA or Mobile app using PKCE S256 without a client secret)
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#181816] mb-2">
                  Permitted Scopes
                </label>
                <div className="space-y-1.5">
                  {[
                    { id: 'openid', label: 'openid (Identity verification and ID token)' },
                    { id: 'profile', label: 'profile (Name, avatar, profile data)' },
                    { id: 'email', label: 'email (Verified account email address)' },
                    { id: 'offline_access', label: 'offline_access (Refresh tokens)' },
                    { id: 'memory:read', label: 'memory:read (Search and read memory context)' },
                    { id: 'memory:write', label: 'memory:write (Ingest memories into notebook)' },
                  ].map(s => (
                    <label key={s.id} className="flex items-center gap-2 text-xs text-[#5c5c57] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedScopes.includes(s.id)}
                        onChange={() => toggleScope(s.id)}
                        className="rounded border-[#e5e5e0] text-[#2b5c56] focus:ring-[#2b5c56]"
                      />
                      <span>{s.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[#f0f0ee] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border border-[#e5e5e0] rounded-lg text-xs font-medium text-[#181816] hover:bg-[#f0f0ee] transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#2b5c56] hover:bg-[#234734] text-white rounded-lg text-xs font-medium transition disabled:opacity-50 flex items-center gap-2"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Register Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

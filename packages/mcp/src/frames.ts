/**
 * Debo MCP Apps — Sandboxed UI Frame Renderers
 * Provides interactive visual components for external agent host canvases
 * (Claude Desktop Canvas, Cursor, ChatGPT, etc.) via MCP Resources protocol.
 */

export interface CitationFrameData {
  query: string;
  sourceTitle: string;
  sourceId: string;
  quote: string;
  confidence: number;
  offsetStart?: number;
  offsetEnd?: number;
}

export interface GraphNode {
  id: string;
  label: string;
  relation: string;
  strength: number;
}

export interface MemoryGraphFrameData {
  centerNode: string;
  workspaceId: string;
  nodes: GraphNode[];
}

export interface ApprovalFrameData {
  actionId: string;
  toolName: string;
  riskTier: 'TIER_1_READ' | 'TIER_2_MUTATE' | 'TIER_3_DESTRUCTIVE';
  parameters: Record<string, unknown>;
  requestedBy: string;
}


function escapeHtml(value: unknown, maxLength = 2048): string {
  if (typeof value !== 'string') return '';
  return value.slice(0, maxLength).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function safeOffset(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000_000 ? value : fallback;
}
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
function normalizeGraphNodes(value: unknown): GraphNode[] {
  if (!Array.isArray(value)) return [];
  const nodes: GraphNode[] = [];
  for (const candidate of value.slice(0, 20)) {
    if (!isPlainRecord(candidate) || typeof candidate.id !== 'string' || typeof candidate.label !== 'string' ||
        typeof candidate.relation !== 'string' || typeof candidate.strength !== 'number' || !Number.isFinite(candidate.strength)) continue;
    nodes.push({
      id: candidate.id.slice(0, 128), label: candidate.label.slice(0, 120), relation: candidate.relation.slice(0, 80),
      strength: Math.max(0, Math.min(1, candidate.strength)),
    });
  }
  return nodes;
}
function parseOffsetParam(value: string | null): number | undefined | null {
  if (value === null) return undefined;
  if (!/^\d{1,10}$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= 1_000_000_000 ? parsed : null;
}

/**
 * Renders a sandboxed HTML card for inspecting source citations.
 */
export function renderCitationFrame(data: CitationFrameData): string {
  // A caller-supplied confidence value is not provenance verification.
  const quote = escapeHtml(data.quote, 2048);
  const sourceTitle = escapeHtml(data.sourceTitle, 200);
  const offsetStart = safeOffset(data.offsetStart, 0);
  const offsetEnd = safeOffset(data.offsetEnd, Math.min(data.quote.length, 2048));
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>Debo Citation Preview</title><style>
*{box-sizing:border-box;margin:0;padding:0}body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#FBF9F5;color:#1C1917;padding:16px;font-size:14px;line-height:1.5}
.card{background:#FFF;border:1px solid #E7E5E4;border-radius:8px;padding:16px}.header{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px;padding-bottom:8px;border-bottom:1px solid #F5F5F4}
.title{font-weight:600;color:#B45309;font-size:13px;text-transform:uppercase;letter-spacing:.05em}.badge{display:inline-flex;padding:2px 8px;border-radius:12px;font-size:12px;font-weight:600;background:#FEF3C7;color:#92400E;white-space:nowrap}
.quote-box{background:#FAFAF9;border-left:3px solid #B45309;padding:10px 14px;border-radius:0 4px 4px 0;margin-bottom:12px;font-style:italic;color:#44403C;overflow-wrap:anywhere}
.meta{font-size:12px;color:#78716C;display:flex;justify-content:space-between;gap:12px;overflow-wrap:anywhere}
</style></head><body><div class="card"><div class="header"><span class="title">Source Excerpt Preview</span><span class="badge">Unverified preview</span></div>
<div class="quote-box">"${quote}"</div><div class="meta"><span><strong>Source:</strong> ${sourceTitle}</span><span><strong>Span:</strong> [${offsetStart}:${offsetEnd}]</span></div></div></body></html>`;
}

/**
 * Renders an interactive SVG force-graph frame displaying associative memory links.
 */
export function renderMemoryGraphFrame(data: MemoryGraphFrameData): string {
  const width = 480, height = 320, centerX = width / 2, centerY = height / 2, radius = 110;
  const nodes = normalizeGraphNodes(data.nodes);
  const nodeElements = nodes.map((node, index) => {
    const angle = (index / Math.max(nodes.length, 1)) * 2 * Math.PI;
    const x = Math.round(centerX + radius * Math.cos(angle));
    const y = Math.round(centerY + radius * Math.sin(angle));
    const strength = Math.max(0, Math.min(1, node.strength));
    return {
      line: `<line x1="${centerX}" y1="${centerY}" x2="${x}" y2="${y}" stroke="#E7E5E4" stroke-width="${Math.max(1, Math.round(strength * 3))}" stroke-dasharray="${strength < 0.5 ? '4,4' : 'none'}"/>`,
      circle: `<circle cx="${x}" cy="${y}" r="18" fill="#FFFFFF" stroke="#B45309" stroke-width="2"/>`,
      text: `<text x="${x}" y="${y + 30}" font-size="11" text-anchor="middle" fill="#44403C" font-family="sans-serif">${escapeHtml(node.label, 120)}</text>`,
      relation: `<text x="${(centerX + x) / 2}" y="${(centerY + y) / 2 - 4}" font-size="9" text-anchor="middle" fill="#A8A29E" font-family="sans-serif">${escapeHtml(node.relation, 80)}</text>`,
    };
  });
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><title>Debo Memory Graph Preview</title>
<style>body{margin:0;background:#FBF9F5;font-family:sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh}svg{background:#FFF;border:1px solid #E7E5E4;border-radius:8px}</style>
</head><body><svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
${nodeElements.map(n => n.line).join('\\n')}
${nodeElements.map(n => n.relation).join('\\n')}
<circle cx="${centerX}" cy="${centerY}" r="24" fill="#B45309"/><text x="${centerX}" y="${centerY + 4}" font-size="11" text-anchor="middle" fill="#FFFFFF" font-weight="600" font-family="sans-serif">${escapeHtml(data.centerNode, 120)}</text>
${nodeElements.map(n => n.circle).join('\\n')}
${nodeElements.map(n => n.text).join('\\n')}
</svg></body></html>`;
}

/**
 * Renders an approval gate decision frame for high-risk external agent tool execution.
 */
export function renderApprovalFrame(data: ApprovalFrameData): string {
  const validTiers = ['TIER_1_READ', 'TIER_2_MUTATE', 'TIER_3_DESTRUCTIVE'];
  const riskTier = validTiers.includes(data.riskTier) ? data.riskTier : 'TIER_2_MUTATE';
  const headerColor = riskTier === 'TIER_3_DESTRUCTIVE' ? '#EF4444' : '#F59E0B';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><title>Debo Approval Preview</title>
<style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#FBF9F5;color:#1C1917;padding:16px;font-size:14px}
.card{background:#FFF;border:2px solid ${headerColor};border-radius:8px;padding:20px}h3{font-size:16px;margin-bottom:8px;color:${headerColor}}p{color:#57534E;margin-bottom:12px;overflow-wrap:anywhere}
.actions{display:flex;gap:10px;justify-content:flex-end}button{padding:8px 16px;border-radius:4px;font-weight:600;border:none}button:disabled{cursor:not-allowed;opacity:.6}</style>
</head><body><div class="card"><h3>Approval preview — no action executed</h3>
<p>Request <code>${escapeHtml(data.actionId, 128)}</code> from <strong>${escapeHtml(data.requestedBy, 128)}</strong> references <code>${escapeHtml(data.toolName, 128)}</code> (${escapeHtml(riskTier, 32)}).</p>
<p>This static preview is not connected to a server-owned approval record. These controls cannot approve or execute an action.</p>
<div class="actions"><button type="button" disabled aria-disabled="true">Reject unavailable</button><button type="button" disabled aria-disabled="true">Approve unavailable</button></div></div></body></html>`;
}

export const DEBO_MCP_RESOURCES = [
  {
    uri: 'ui://debo/frames/citation/sample',
    name: 'Debo Citation Inspector Frame',
    description: 'Static, unverified source-excerpt preview; it does not establish citation correctness.',
    mimeType: 'text/html',
  },
  {
    uri: 'ui://debo/frames/graph/sample',
    name: 'Debo Memory Graph Frame',
    description: 'Sandboxed SVG force graph preview for associative memory connections and relationships.',
    mimeType: 'text/html',
  },
  {
    uri: 'ui://debo/frames/approval/sample',
    name: 'Debo Action Approval Frame',
    description: 'Non-interactive approval preview; it cannot approve or execute actions.',
    mimeType: 'text/html',
  },
];

export const DEBO_MCP_RESOURCE_TEMPLATES = [
  {
    uriTemplate: 'ui://debo/frames/citation{?quote,sourceTitle,sourceId,confidence,offsetStart,offsetEnd}',
    name: 'Dynamic Citation Inspector Frame',
    description: 'Unverified HTML excerpt preview; caller-supplied confidence values are ignored.',
    mimeType: 'text/html',
  },
  {
    uriTemplate: 'ui://debo/frames/graph{?centerNode,workspaceId,nodes}',
    name: 'Dynamic Memory Graph Frame',
    description: 'Interactive SVG associative memory graph centered on a target entity.',
    mimeType: 'text/html',
  },
  {
    uriTemplate: 'ui://debo/frames/approval{?actionId,toolName,riskTier,requestedBy,parameters}',
    name: 'Dynamic Action Approval Frame',
    description: 'Non-interactive approval preview; no server-side approval or execution is connected.',
    mimeType: 'text/html',
  },
];

export function resolveFrameResource(rawUri: string): { uri: string; mimeType: string; text: string } | null {
  try {
    if (typeof rawUri !== 'string' || rawUri.length > 8192 || !rawUri.startsWith('ui://debo/frames/')) return null;
    const parsed = new URL(rawUri.replace(/^ui:\/\//, 'http://dummy.local/'));
    if (parsed.hostname !== 'dummy.local') return null;
    const path = parsed.pathname;
    const validPaths = new Set([
      '/debo/frames/citation/sample', '/debo/frames/citation',
      '/debo/frames/graph/sample', '/debo/frames/graph',
      '/debo/frames/approval/sample', '/debo/frames/approval',
    ]);
    if (!validPaths.has(path)) return null;
    const allowedParams = path.includes('/citation')
      ? new Set(['quote', 'sourceTitle', 'sourceId', 'confidence', 'offsetStart', 'offsetEnd', 'query', 'title'])
      : path.includes('/graph')
        ? new Set(['centerNode', 'center', 'workspaceId', 'nodes'])
        : new Set(['actionId', 'toolName', 'tool', 'riskTier', 'requestedBy', 'parameters']);
    for (const key of new Set(parsed.searchParams.keys())) {
      if (!allowedParams.has(key) || parsed.searchParams.getAll(key).length !== 1) return null;
    }
    for (const [key, value] of parsed.searchParams) if (key.length > 64 || value.length > 4096) return null;

    if (path === '/debo/frames/citation/sample') {
      return { uri: rawUri, mimeType: 'text/html', text: renderCitationFrame({
        query: 'Debo architecture baseline', sourceTitle: 'AGENTS.md', sourceId: 'src_agents_md',
        quote: 'Debo is a private, source-grounded personal AI memory and context operating system.',
        confidence: 0.98, offsetStart: 0, offsetEnd: 84,
      }) };
    }
    if (path === '/debo/frames/graph/sample') {
      return { uri: rawUri, mimeType: 'text/html', text: renderMemoryGraphFrame({
        centerNode: 'Debo Personal AI', workspaceId: 'ws_demo',
        nodes: [
          { id: '1', label: 'Memory Engine', relation: 'stores', strength: 0.95 },
          { id: '2', label: 'LangGraph Agent', relation: 'reasons over', strength: 0.9 },
          { id: '3', label: 'Docling Parser', relation: 'indexes', strength: 0.8 },
          { id: '4', label: 'MCP Protocol', relation: 'exposes', strength: 0.85 },
        ],
      }) };
    }
    if (path === '/debo/frames/approval/sample') {
      return { uri: rawUri, mimeType: 'text/html', text: renderApprovalFrame({
        actionId: 'act_sample_01', toolName: 'composio_gmail_delete_thread',
        riskTier: 'TIER_3_DESTRUCTIVE', parameters: { threadId: 'th_9921', permanent: true },
        requestedBy: 'debo-agent-v1',
      }) };
    }
    if (path === '/debo/frames/citation') {
      const offsetStart = parseOffsetParam(parsed.searchParams.get('offsetStart'));
      const offsetEnd = parseOffsetParam(parsed.searchParams.get('offsetEnd'));
      if (offsetStart === null || offsetEnd === null) return null;
      return { uri: rawUri, mimeType: 'text/html', text: renderCitationFrame({
        query: parsed.searchParams.get('query') || 'Source lookup',
        sourceTitle: parsed.searchParams.get('sourceTitle') || parsed.searchParams.get('title') || 'Personal Source Note',
        sourceId: parsed.searchParams.get('sourceId') || 'src_unknown',
        quote: parsed.searchParams.get('quote') || 'Excerpt supplied for preview; source verification has not been performed.',
        confidence: 0, offsetStart, offsetEnd,
      }) };
    }
    if (path === '/debo/frames/graph') {
      const nodesParam = parsed.searchParams.get('nodes');
      let nodes: GraphNode[] = [
        { id: '1', label: 'Related Entity A', relation: 'links to', strength: 0.8 },
        { id: '2', label: 'Related Entity B', relation: 'references', strength: 0.6 },
      ];
      if (nodesParam !== null) {
        let candidate: unknown;
        try { candidate = JSON.parse(nodesParam) as unknown; } catch { return null; }
        if (!Array.isArray(candidate) || candidate.length > 20) return null;
        const normalized = normalizeGraphNodes(candidate);
        if (normalized.length !== candidate.length) return null;
        nodes = normalized;
      }
      return { uri: rawUri, mimeType: 'text/html', text: renderMemoryGraphFrame({
        centerNode: parsed.searchParams.get('centerNode') || parsed.searchParams.get('center') || 'Memory Focus',
        workspaceId: parsed.searchParams.get('workspaceId') || 'default', nodes,
      }) };
    }
    if (path === '/debo/frames/approval') {
      const rawTier = parsed.searchParams.get('riskTier');
      const riskTier = rawTier === 'TIER_1_READ' || rawTier === 'TIER_3_DESTRUCTIVE' ? rawTier : 'TIER_2_MUTATE';
      return { uri: rawUri, mimeType: 'text/html', text: renderApprovalFrame({
        actionId: parsed.searchParams.get('actionId') || 'act_preview',
        toolName: parsed.searchParams.get('toolName') || parsed.searchParams.get('tool') || 'action_preview',
        riskTier, parameters: {}, requestedBy: parsed.searchParams.get('requestedBy') || 'External Agent',
      }) };
    }
    return null;
  } catch {
    return null;
  }
}

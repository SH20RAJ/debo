'use client';

import React, { useMemo } from 'react';
import { OpenUiNode, UIActionEvent } from './types';
import { OpenUiParser } from './parser';
import {
  Stack,
  Text,
  Metric,
  Badge,
  EvidenceList,
  Citation,
  Table,
  Timeline,
  Chart,
  FilterForm,
  ConfirmAction,
  EmptyState,
  Progress,
} from './components';
import { COLOR_TOKENS } from '../tokens';

export interface OpenUiRendererProps {
  /**
   * Pre-parsed AST node. If provided, used directly.
   */
  ast?: OpenUiNode | null;
  /**
   * Raw text or model response content. If ast is not provided, parsed via OpenUiParser.
   */
  content?: string;
  /**
   * Action event callback triggered when an interactive element is activated.
   */
  onAction?: (action: UIActionEvent) => void | Promise<void>;
  /**
   * Whether the stream is currently active.
   */
  isStreaming?: boolean;
  /**
   * Optional custom markdown renderer fallback.
   */
  fallbackRenderer?: (text: string) => React.ReactNode;
}

/**
 * Render an individual OpenUiNode recursively
 */
export function renderOpenUiNode(
  node: OpenUiNode,
  onAction?: (action: UIActionEvent) => void,
  keyPrefix = 'openui',
): React.ReactNode {
  const key = `${keyPrefix}_${node.type}`;

  switch (node.type) {
    case 'Stack': {
      const childrenNodes = (node.children || []).map((child, idx) =>
        renderOpenUiNode(child, onAction, `${key}_child_${idx}`),
      );
      return (
        <Stack key={key} {...node.props}>
          {childrenNodes}
        </Stack>
      );
    }

    case 'Text':
      return <Text key={key} {...node.props} />;

    case 'Metric':
      return <Metric key={key} {...node.props} onAction={onAction} />;

    case 'Badge':
      return <Badge key={key} {...node.props} />;

    case 'EvidenceList':
      return <EvidenceList key={key} {...node.props} onAction={onAction} />;

    case 'Citation':
      return <Citation key={key} {...node.props} onAction={onAction} />;

    case 'Table':
      return <Table key={key} {...node.props} />;

    case 'Timeline':
      return <Timeline key={key} {...node.props} onAction={onAction} />;

    case 'Chart':
      return <Chart key={key} {...node.props} onAction={onAction} />;

    case 'FilterForm':
      return <FilterForm key={key} {...node.props} onAction={onAction} />;

    case 'ConfirmAction':
      return <ConfirmAction key={key} {...node.props} onAction={onAction} />;

    case 'EmptyState':
      return <EmptyState key={key} {...node.props} onAction={onAction} />;

    case 'Progress':
      return <Progress key={key} {...node.props} />;

    default:
      return null;
  }
}

/**
 * Safe markdown text fallback component
 */
function SafeMarkdownFallback({ content }: { content: string }) {
  const sanitized = useMemo(() => OpenUiParser.sanitize(content), [content]);

  return (
    <div
      style={{
        whiteSpace: 'pre-wrap',
        lineHeight: 1.6,
        fontSize: '14px',
        color: COLOR_TOKENS.light.fgPrimary,
      }}
    >
      {sanitized}
    </div>
  );
}

/**
 * OpenUiRenderer: Progressively renders component AST using @debo/ui components
 */
export function OpenUiRenderer({
  ast,
  content,
  onAction,
  isStreaming = false,
  fallbackRenderer,
}: OpenUiRendererProps): React.JSX.Element {
  const parseResult = useMemo(() => {
    if (ast) {
      return { ok: true, ast, sanitizedMarkdown: '', isGenerativeUi: true, rawText: '' };
    }
    if (content) {
      return isStreaming ? OpenUiParser.parseStream(content) : OpenUiParser.parse(content);
    }
    return { ok: true, ast: null, sanitizedMarkdown: '', isGenerativeUi: false, rawText: '' };
  }, [ast, content, isStreaming]);

  // If parsing failed or malicious content was detected, fail closed safely
  if (!parseResult.ok || (!parseResult.ast && !parseResult.isGenerativeUi)) {
    const fallbackText = parseResult.sanitizedMarkdown || content || '';
    if (fallbackRenderer) {
      return <>{fallbackRenderer(fallbackText)}</>;
    }
    return <SafeMarkdownFallback content={fallbackText} />;
  }

  // If there's leading or trailing markdown alongside an AST
  const hasMarkdown = Boolean(parseResult.sanitizedMarkdown?.trim());
  const activeAst = parseResult.ast;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%' }}>
      {hasMarkdown && (
        <SafeMarkdownFallback content={parseResult.sanitizedMarkdown} />
      )}
      {activeAst && renderOpenUiNode(activeAst, onAction)}
    </div>
  );
}

/**
 * Headless HTML String Renderer (Useful for SSR, email, and non-DOM test verification)
 */
export function renderOpenUiToHtml(node: OpenUiNode): string {
  const sanitize = (str: unknown) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  switch (node.type) {
    case 'Stack': {
      const childrenHtml = (node.children || []).map(renderOpenUiToHtml).join('');
      const dir = node.props.direction === 'horizontal' ? 'row' : 'column';
      return `<div class="debo-openui-stack" style="display:flex;flex-direction:${dir};gap:16px;width:100%;">${childrenHtml}</div>`;
    }

    case 'Text': {
      const text = sanitize(node.props.content);
      return `<p class="debo-openui-text" style="margin:0;line-height:1.5;">${text}</p>`;
    }

    case 'Metric': {
      const label = sanitize(node.props.label);
      const val = sanitize(node.props.value);
      const unit = node.props.unit ? ` <span style="font-size:12px;color:#8a8a83;">${sanitize(node.props.unit)}</span>` : '';
      return `<div class="debo-openui-metric" style="border:1px solid #e5e5e0;border-radius:10px;padding:16px;background:#ffffff;"><div style="font-size:12px;color:#5c5c57;">${label}</div><div style="font-size:24px;font-weight:700;color:#181816;font-family:JetBrains Mono,monospace;">${val}${unit}</div></div>`;
    }

    case 'Badge': {
      const label = sanitize(node.props.label);
      return `<span class="debo-openui-badge" style="padding:2px 8px;border-radius:6px;background:#f0f0ed;color:#5c5c57;font-size:11px;font-family:JetBrains Mono,monospace;">${label}</span>`;
    }

    case 'Citation': {
      const quote = sanitize(node.props.quote);
      return `<span class="debo-citation" data-chunk-id="${sanitize(node.props.chunkId)}" title="${quote}">[^${node.props.index}]</span>`;
    }

    case 'Table': {
      const headers = node.props.columns.map(c => `<th style="padding:8px 12px;text-align:${c.align || 'left'};">${sanitize(c.header)}</th>`).join('');
      const rows = node.props.rows.map(r => {
        const cells = node.props.columns.map(c => `<td style="padding:8px 12px;text-align:${c.align || 'left'};">${sanitize(r[c.key])}</td>`).join('');
        return `<tr>${cells}</tr>`;
      }).join('');
      return `<table class="debo-openui-table" style="width:100%;border-collapse:collapse;border:1px solid #e5e5e0;"><thead><tr style="background:#f0f0ed;">${headers}</tr></thead><tbody>${rows}</tbody></table>`;
    }

    case 'Progress': {
      const pct = Math.max(0, Math.min(100, node.props.value));
      return `<div class="debo-openui-progress" style="width:100%;height:6px;background:#f0f0ed;border-radius:3px;overflow:hidden;"><div style="width:${pct}%;height:100%;background:#2b5c56;"></div></div>`;
    }

    case 'EmptyState': {
      return `<div class="debo-openui-empty" style="text-align:center;padding:36px;border:1px dashed #e5e5e0;border-radius:10px;"><h3 style="margin:0 0 6px 0;">${sanitize(node.props.title)}</h3><p style="margin:0;color:#5c5c57;">${sanitize(node.props.description)}</p></div>`;
    }

    case 'ConfirmAction': {
      return `<div class="debo-openui-confirm" style="border:1px solid #e5e5e0;padding:16px;border-radius:10px;"><h4 style="margin:0 0 6px 0;">${sanitize(node.props.title)}</h4><p style="margin:0 0 12px 0;">${sanitize(node.props.description)}</p><button style="background:#2b5c56;color:#fff;border:none;padding:6px 14px;border-radius:6px;">${sanitize(node.props.confirmLabel)}</button></div>`;
    }

    case 'Timeline': {
      const items = node.props.events.map(ev => `<li style="margin-bottom:8px;"><strong>${sanitize(ev.date)}</strong>: ${sanitize(ev.title)}</li>`).join('');
      return `<ul class="debo-openui-timeline" style="list-style:none;padding-left:12px;">${items}</ul>`;
    }

    case 'Chart': {
      return `<div class="debo-openui-chart" style="padding:16px;border:1px solid #e5e5e0;border-radius:10px;"><h4>${sanitize(node.props.title || 'Chart')}</h4><div>Points: ${node.props.data.length}</div></div>`;
    }

    case 'EvidenceList': {
      const items = node.props.items.map(it => `<div style="padding:8px;border-bottom:1px solid #e5e5e0;">"${sanitize(it.text)}"</div>`).join('');
      return `<div class="debo-openui-evidence" style="border:1px solid #e5e5e0;border-radius:10px;padding:16px;">${items}</div>`;
    }

    case 'FilterForm': {
      return `<form class="debo-openui-filter" style="border:1px solid #e5e5e0;border-radius:10px;padding:16px;"><h4>${sanitize(node.props.title || 'Filters')}</h4><button type="submit" style="background:#2b5c56;color:#fff;border:none;padding:6px 14px;border-radius:6px;">Apply Filters</button></form>`;
    }

    default:
      return '';
  }
}

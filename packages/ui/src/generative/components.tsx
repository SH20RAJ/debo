'use client';

import React, { useState } from 'react';
import { COLOR_TOKENS, RADII, TYPOGRAPHY } from '../tokens';
import {
  StackProps,
  TextProps,
  MetricProps,
  BadgeProps,
  EvidenceListProps,
  OpenUiCitationProps,
  TableProps,
  TimelineProps,
  ChartProps,
  FilterFormProps,
  ConfirmActionProps,
  EmptyStateProps,
  ProgressProps,
  UIActionEvent,
  createUIActionEvent,
} from './types';

export interface ComponentPropsWithAction {
  onAction?: (action: UIActionEvent) => void;
}

/**
 * 1. Stack Component
 */
export function Stack({
  direction = 'vertical',
  gap = 'md',
  align = 'stretch',
  justify = 'start',
  children,
}: StackProps & { children?: React.ReactNode }) {
  const gapMap = {
    none: '0px',
    xs: '4px',
    sm: '8px',
    md: '16px',
    lg: '24px',
  };

  const alignMap = {
    start: 'flex-start',
    center: 'center',
    end: 'flex-end',
    stretch: 'stretch',
  };

  const justifyMap = {
    start: 'flex-start',
    center: 'center',
    end: 'flex-end',
    between: 'space-between',
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: direction === 'vertical' ? 'column' : 'row',
        gap: gapMap[gap],
        alignItems: alignMap[align],
        justifyContent: justifyMap[justify],
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      {children}
    </div>
  );
}

/**
 * 2. Text Component
 */
export function Text({ content, variant = 'body', color = 'default' }: TextProps) {
  const colorMap = {
    default: COLOR_TOKENS.light.fgPrimary,
    muted: COLOR_TOKENS.light.fgMuted,
    accent: COLOR_TOKENS.light.accentPrimary,
    highlight: COLOR_TOKENS.light.accentHighlight,
    danger: '#b91c1c',
  };

  const styleBase: React.CSSProperties = {
    color: colorMap[color],
    margin: 0,
    lineHeight: 1.5,
  };

  switch (variant) {
    case 'heading1':
      return <h1 style={{ ...styleBase, fontSize: TYPOGRAPHY.sizes.h1, fontWeight: 600 }}>{content}</h1>;
    case 'heading2':
      return <h2 style={{ ...styleBase, fontSize: TYPOGRAPHY.sizes.h2, fontWeight: 600 }}>{content}</h2>;
    case 'heading3':
      return <h3 style={{ ...styleBase, fontSize: TYPOGRAPHY.sizes.h3, fontWeight: 500 }}>{content}</h3>;
    case 'caption':
      return <span style={{ ...styleBase, fontSize: '12px', color: COLOR_TOKENS.light.fgSecondary }}>{content}</span>;
    case 'code':
      return (
        <code
          style={{
            ...styleBase,
            fontFamily: TYPOGRAPHY.fontMono,
            fontSize: TYPOGRAPHY.sizes.mono,
            background: COLOR_TOKENS.light.bgMuted,
            padding: '2px 6px',
            borderRadius: RADII.input,
          }}
        >
          {content}
        </code>
      );
    case 'body':
    default:
      return <p style={{ ...styleBase, fontSize: TYPOGRAPHY.sizes.body }}>{content}</p>;
  }
}

/**
 * 3. Metric Component
 */
export function Metric({ label, value, unit, change, description, onAction }: MetricProps & ComponentPropsWithAction) {
  return (
    <div
      onClick={() => {
        if (onAction) {
          onAction(
            createUIActionEvent({
              actionId: `metric_${label.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
              name: 'inspect_metric',
              payload: { label, value, unit },
            }),
          );
        }
      }}
      style={{
        background: COLOR_TOKENS.light.bgSurface,
        border: `1px solid ${COLOR_TOKENS.light.borderSubtle}`,
        borderRadius: RADII.card,
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        cursor: onAction ? 'pointer' : 'default',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ fontSize: '12px', color: COLOR_TOKENS.light.fgSecondary, fontFamily: TYPOGRAPHY.fontSans }}>
        {label}
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
        <span
          style={{
            fontSize: '28px',
            fontWeight: 700,
            color: COLOR_TOKENS.light.fgPrimary,
            fontFamily: TYPOGRAPHY.fontMono,
          }}
        >
          {value}
        </span>
        {unit && (
          <span style={{ fontSize: '13px', color: COLOR_TOKENS.light.fgMuted, fontFamily: TYPOGRAPHY.fontMono }}>
            {unit}
          </span>
        )}
        {change && (
          <span
            style={{
              fontSize: '12px',
              fontFamily: TYPOGRAPHY.fontMono,
              marginLeft: 'auto',
              color:
                change.direction === 'up'
                  ? COLOR_TOKENS.light.accentPrimary
                  : change.direction === 'down'
                    ? '#b91c1c'
                    : COLOR_TOKENS.light.fgMuted,
            }}
          >
            {change.direction === 'up' ? '↑' : change.direction === 'down' ? '↓' : '•'} {change.value}
          </span>
        )}
      </div>
      {description && (
        <div style={{ fontSize: '12px', color: COLOR_TOKENS.light.fgMuted, marginTop: '4px' }}>{description}</div>
      )}
    </div>
  );
}

/**
 * 4. Badge Component
 */
export function Badge({ label, variant = 'default', icon }: BadgeProps) {
  const variantStyles: Record<string, { bg: string; fg: string; border: string }> = {
    default: {
      bg: COLOR_TOKENS.light.bgMuted,
      fg: COLOR_TOKENS.light.fgSecondary,
      border: COLOR_TOKENS.light.borderSubtle,
    },
    accent: {
      bg: '#e8f2f0',
      fg: COLOR_TOKENS.light.accentPrimary,
      border: 'rgba(43, 92, 86, 0.2)',
    },
    highlight: {
      bg: '#faeee7',
      fg: COLOR_TOKENS.light.accentHighlight,
      border: 'rgba(199, 106, 58, 0.2)',
    },
    warning: {
      bg: '#fef3c7',
      fg: '#92400e',
      border: '#fde68a',
    },
    destructive: {
      bg: '#fee2e2',
      fg: '#b91c1c',
      border: '#fca5a5',
    },
    outline: {
      bg: 'transparent',
      fg: COLOR_TOKENS.light.fgSecondary,
      border: COLOR_TOKENS.light.borderStrong,
    },
  };

  const style = variantStyles[variant] || variantStyles['default']!;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: '2px 8px',
        borderRadius: RADII.input,
        background: style.bg,
        color: style.fg,
        border: `1px solid ${style.border}`,
        fontSize: '11px',
        fontFamily: TYPOGRAPHY.fontMono,
        fontWeight: 500,
      }}
    >
      {icon && <span>{icon}</span>}
      <span>{label}</span>
    </span>
  );
}

/**
 * 5. EvidenceList Component
 */
export function EvidenceList({ title, items, onAction }: EvidenceListProps & ComponentPropsWithAction) {
  return (
    <div
      style={{
        background: COLOR_TOKENS.light.bgSurface,
        border: `1px solid ${COLOR_TOKENS.light.borderSubtle}`,
        borderRadius: RADII.card,
        padding: '16px',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      {title && (
        <h4
          style={{
            margin: '0 0 12px 0',
            fontSize: '13px',
            fontWeight: 600,
            color: COLOR_TOKENS.light.fgPrimary,
            letterSpacing: '0.02em',
            textTransform: 'uppercase',
            fontFamily: TYPOGRAPHY.fontMono,
          }}
        >
          {title}
        </h4>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {items.map(item => (
          <div
            key={item.id}
            onClick={() => {
              if (onAction) {
                onAction(
                  createUIActionEvent({
                    actionId: item.id,
                    name: 'inspect_evidence',
                    payload: { evidenceId: item.id, text: item.text, source: item.source },
                  }),
                );
              }
            }}
            style={{
              padding: '10px 12px',
              borderRadius: RADII.input,
              background: COLOR_TOKENS.light.bgCanvas,
              border: `1px solid ${COLOR_TOKENS.light.borderSubtle}`,
              cursor: onAction ? 'pointer' : 'default',
            }}
          >
            <p style={{ margin: 0, fontSize: '13px', color: COLOR_TOKENS.light.fgPrimary, lineHeight: 1.4 }}>
              "{item.text}"
            </p>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                marginTop: '6px',
                fontSize: '11px',
                color: COLOR_TOKENS.light.fgMuted,
                fontFamily: TYPOGRAPHY.fontMono,
              }}
            >
              {item.source && <span>Source: {item.source}</span>}
              {item.confidence !== undefined && (
                <span>• {(item.confidence * 100).toFixed(0)}% confidence</span>
              )}
              {item.timestamp && <span>• {item.timestamp}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * 6. Citation Component
 */
export function Citation({ chunkId, index, quote, sourceTitle, onAction }: OpenUiCitationProps & ComponentPropsWithAction) {
  return (
    <button
      type="button"
      onClick={() => {
        if (onAction) {
          onAction(
            createUIActionEvent({
              actionId: chunkId,
              name: 'inspect_citation',
              payload: { chunkId, index, quote, sourceTitle },
            }),
          );
        }
      }}
      title={quote}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '1px 6px',
        margin: '0 2px',
        background: COLOR_TOKENS.light.bgMuted,
        color: COLOR_TOKENS.light.accentHighlight,
        fontFamily: TYPOGRAPHY.fontMono,
        fontSize: TYPOGRAPHY.sizes.mono,
        borderRadius: RADII.input,
        cursor: 'pointer',
        border: `1px solid ${COLOR_TOKENS.light.borderSubtle}`,
      }}
    >
      [^{index}]
    </button>
  );
}

/**
 * 7. Table Component
 */
export function Table({ caption, columns, rows }: TableProps) {
  return (
    <div
      style={{
        border: `1px solid ${COLOR_TOKENS.light.borderSubtle}`,
        borderRadius: RADII.card,
        overflow: 'hidden',
        background: COLOR_TOKENS.light.bgSurface,
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      {caption && (
        <div
          style={{
            padding: '10px 14px',
            fontSize: '12px',
            fontFamily: TYPOGRAPHY.fontMono,
            color: COLOR_TOKENS.light.fgSecondary,
            background: COLOR_TOKENS.light.bgCanvas,
            borderBottom: `1px solid ${COLOR_TOKENS.light.borderSubtle}`,
          }}
        >
          {caption}
        </div>
      )}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
          <thead>
            <tr style={{ background: COLOR_TOKENS.light.bgMuted, borderBottom: `1px solid ${COLOR_TOKENS.light.borderSubtle}` }}>
              {columns.map(col => (
                <th
                  key={col.key}
                  style={{
                    padding: '8px 12px',
                    fontWeight: 600,
                    color: COLOR_TOKENS.light.fgPrimary,
                    textAlign: col.align || 'left',
                    fontFamily: TYPOGRAPHY.fontSans,
                  }}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                style={{
                  borderBottom: rIdx < rows.length - 1 ? `1px solid ${COLOR_TOKENS.light.borderSubtle}` : 'none',
                }}
              >
                {columns.map(col => (
                  <td
                    key={col.key}
                    style={{
                      padding: '8px 12px',
                      color: COLOR_TOKENS.light.fgSecondary,
                      textAlign: col.align || 'left',
                      fontFamily: typeof row[col.key] === 'number' ? TYPOGRAPHY.fontMono : 'inherit',
                    }}
                  >
                    {String(row[col.key] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * 8. Timeline Component
 */
export function Timeline({ title, events, onAction }: TimelineProps & ComponentPropsWithAction) {
  return (
    <div
      style={{
        background: COLOR_TOKENS.light.bgSurface,
        border: `1px solid ${COLOR_TOKENS.light.borderSubtle}`,
        borderRadius: RADII.card,
        padding: '16px',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      {title && (
        <h4
          style={{
            margin: '0 0 16px 0',
            fontSize: '13px',
            fontWeight: 600,
            color: COLOR_TOKENS.light.fgPrimary,
            letterSpacing: '0.02em',
            textTransform: 'uppercase',
            fontFamily: TYPOGRAPHY.fontMono,
          }}
        >
          {title}
        </h4>
      )}
      <div style={{ position: 'relative', paddingLeft: '20px' }}>
        {/* Continuous vertical timeline track */}
        <div
          style={{
            position: 'absolute',
            left: '5px',
            top: '6px',
            bottom: '6px',
            width: '2px',
            background: COLOR_TOKENS.light.borderSubtle,
          }}
        />
        {events.map(ev => {
          const isCurrent = ev.status === 'current';
          const isUpcoming = ev.status === 'upcoming';
          const dotColor = isCurrent
            ? COLOR_TOKENS.light.accentHighlight
            : isUpcoming
              ? COLOR_TOKENS.light.fgMuted
              : COLOR_TOKENS.light.accentPrimary;

          return (
            <div
              key={ev.id}
              onClick={() => {
                if (onAction) {
                  onAction(
                    createUIActionEvent({
                      actionId: ev.id,
                      name: 'timeline_navigate',
                      payload: { eventId: ev.id, date: ev.date, title: ev.title },
                    }),
                  );
                }
              }}
              style={{
                position: 'relative',
                marginBottom: '16px',
                cursor: onAction ? 'pointer' : 'default',
              }}
            >
              {/* Dot */}
              <div
                style={{
                  position: 'absolute',
                  left: '-19px',
                  top: '4px',
                  width: '10px',
                  height: '10px',
                  borderRadius: '50%',
                  background: dotColor,
                  border: '2px solid #ffffff',
                }}
              />
              <div style={{ fontSize: '11px', fontFamily: TYPOGRAPHY.fontMono, color: COLOR_TOKENS.light.fgMuted }}>
                {ev.date}
              </div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: COLOR_TOKENS.light.fgPrimary, marginTop: '2px' }}>
                {ev.title}
              </div>
              {ev.description && (
                <div style={{ fontSize: '12px', color: COLOR_TOKENS.light.fgSecondary, marginTop: '2px' }}>
                  {ev.description}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * 9. Chart Component (Safe, zero-dependency SVG renderer)
 */
export function Chart({ type, title, unit, data, onAction }: ChartProps & ComponentPropsWithAction) {
  const maxValue = Math.max(...data.map(d => d.value), 1);

  return (
    <div
      style={{
        background: COLOR_TOKENS.light.bgSurface,
        border: `1px solid ${COLOR_TOKENS.light.borderSubtle}`,
        borderRadius: RADII.card,
        padding: '16px',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      {title && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h4
            style={{
              margin: 0,
              fontSize: '13px',
              fontWeight: 600,
              color: COLOR_TOKENS.light.fgPrimary,
              fontFamily: TYPOGRAPHY.fontMono,
            }}
          >
            {title}
          </h4>
          {unit && (
            <span style={{ fontSize: '11px', color: COLOR_TOKENS.light.fgMuted, fontFamily: TYPOGRAPHY.fontMono }}>
              ({unit})
            </span>
          )}
        </div>
      )}

      {type === 'bar' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {data.map(pt => {
            const pct = Math.max(0, Math.min(100, (pt.value / maxValue) * 100));
            const barColor = pt.color || COLOR_TOKENS.light.accentPrimary;

            return (
              <div
                key={pt.label}
                onClick={() => {
                  if (onAction) {
                    onAction(
                      createUIActionEvent({
                        actionId: `chart_${pt.label}`,
                        name: 'inspect_chart_point',
                        payload: { label: pt.label, value: pt.value },
                      }),
                    );
                  }
                }}
                style={{ cursor: onAction ? 'pointer' : 'default' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '2px' }}>
                  <span style={{ color: COLOR_TOKENS.light.fgPrimary }}>{pt.label}</span>
                  <span style={{ fontFamily: TYPOGRAPHY.fontMono, color: COLOR_TOKENS.light.fgSecondary }}>
                    {pt.value}
                  </span>
                </div>
                <div
                  style={{
                    height: '8px',
                    borderRadius: '4px',
                    background: COLOR_TOKENS.light.bgMuted,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${pct}%`,
                      background: barColor,
                      borderRadius: '4px',
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {type === 'line' && (
        <div style={{ height: '120px', width: '100%', position: 'relative' }}>
          <svg style={{ width: '100%', height: '100%', overflow: 'visible' }} viewBox="0 0 300 100" preserveAspectRatio="none">
            {/* Draw sparkline */}
            <polyline
              fill="none"
              stroke={COLOR_TOKENS.light.accentPrimary}
              strokeWidth="2.5"
              points={data
                .map((pt, i) => {
                  const x = (i / Math.max(1, data.length - 1)) * 300;
                  const y = 90 - (pt.value / maxValue) * 80;
                  return `${x},${y}`;
                })
                .join(' ')}
            />
            {data.map((pt, i) => {
              const x = (i / Math.max(1, data.length - 1)) * 300;
              const y = 90 - (pt.value / maxValue) * 80;
              return (
                <circle
                  key={i}
                  cx={x}
                  cy={y}
                  r="3.5"
                  fill="#ffffff"
                  stroke={COLOR_TOKENS.light.accentPrimary}
                  strokeWidth="2"
                />
              );
            })}
          </svg>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px' }}>
            <span style={{ fontSize: '10px', color: COLOR_TOKENS.light.fgMuted, fontFamily: TYPOGRAPHY.fontMono }}>
              {data[0]?.label}
            </span>
            <span style={{ fontSize: '10px', color: COLOR_TOKENS.light.fgMuted, fontFamily: TYPOGRAPHY.fontMono }}>
              {data[data.length - 1]?.label}
            </span>
          </div>
        </div>
      )}

      {type === 'pie' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {data.map(pt => (
            <Badge key={pt.label} label={`${pt.label}: ${pt.value}`} variant="accent" />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * 10. FilterForm Component
 */
export function FilterForm({ id, title, fields, submitAction, onAction }: FilterFormProps & ComponentPropsWithAction) {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const f of fields) {
      if (f.defaultValue) init[f.name] = f.defaultValue;
    }
    return init;
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onAction) {
      onAction(
        createUIActionEvent({
          actionId: id,
          name: submitAction,
          payload: values,
        }),
      );
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        background: COLOR_TOKENS.light.bgSurface,
        border: `1px solid ${COLOR_TOKENS.light.borderSubtle}`,
        borderRadius: RADII.card,
        padding: '16px',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      {title && (
        <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 600, color: COLOR_TOKENS.light.fgPrimary }}>
          {title}
        </h4>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
        {fields.map(f => (
          <div key={f.name} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '12px', color: COLOR_TOKENS.light.fgSecondary, fontFamily: TYPOGRAPHY.fontSans }}>
              {f.label}
            </label>
            {f.type === 'select' && f.options ? (
              <select
                value={values[f.name] || ''}
                onChange={e => setValues({ ...values, [f.name]: e.target.value })}
                style={{
                  padding: '6px 10px',
                  borderRadius: RADII.input,
                  border: `1px solid ${COLOR_TOKENS.light.borderSubtle}`,
                  background: COLOR_TOKENS.light.bgCanvas,
                  fontSize: '13px',
                  color: COLOR_TOKENS.light.fgPrimary,
                }}
              >
                <option value="">All</option>
                {f.options.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={f.type === 'date' ? 'date' : 'text'}
                value={values[f.name] || ''}
                onChange={e => setValues({ ...values, [f.name]: e.target.value })}
                style={{
                  padding: '6px 10px',
                  borderRadius: RADII.input,
                  border: `1px solid ${COLOR_TOKENS.light.borderSubtle}`,
                  background: COLOR_TOKENS.light.bgCanvas,
                  fontSize: '13px',
                  color: COLOR_TOKENS.light.fgPrimary,
                }}
              />
            )}
          </div>
        ))}
      </div>
      <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="submit"
          style={{
            background: COLOR_TOKENS.light.accentPrimary,
            color: '#ffffff',
            border: 'none',
            borderRadius: RADII.button,
            padding: '6px 14px',
            fontSize: '13px',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          Apply Filters
        </button>
      </div>
    </form>
  );
}

/**
 * 11. ConfirmAction Component
 */
export function ConfirmAction({
  actionId,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  isDestructive = false,
  payload,
  onAction,
}: ConfirmActionProps & ComponentPropsWithAction) {
  const [resolved, setResolved] = useState<'confirmed' | 'cancelled' | null>(null);

  const handleConfirm = () => {
    setResolved('confirmed');
    if (onAction) {
      onAction(
        createUIActionEvent({
          actionId,
          name: 'confirm_action',
          payload: payload || {},
          isDestructive,
        }),
      );
    }
  };

  const handleCancel = () => {
    setResolved('cancelled');
    if (onAction) {
      onAction(
        createUIActionEvent({
          actionId,
          name: 'cancel_action',
          payload: { actionId, cancelled: true },
        }),
      );
    }
  };

  return (
    <div
      style={{
        border: `1px solid ${isDestructive ? '#fca5a5' : COLOR_TOKENS.light.borderStrong}`,
        borderRadius: RADII.card,
        background: isDestructive ? '#fef2f2' : COLOR_TOKENS.light.bgSurface,
        padding: '16px',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
        <h4
          style={{
            margin: 0,
            fontSize: '14px',
            fontWeight: 600,
            color: isDestructive ? '#b91c1c' : COLOR_TOKENS.light.fgPrimary,
          }}
        >
          {title}
        </h4>
        {isDestructive && (
          <span
            style={{
              fontSize: '11px',
              fontFamily: TYPOGRAPHY.fontMono,
              color: '#fff',
              background: '#b91c1c',
              padding: '2px 8px',
              borderRadius: RADII.input,
            }}
          >
            DESTRUCTIVE
          </span>
        )}
      </div>
      <p style={{ fontSize: '13px', color: COLOR_TOKENS.light.fgSecondary, margin: '4px 0 12px 0', lineHeight: 1.4 }}>
        {description}
      </p>

      {resolved ? (
        <div
          style={{
            fontSize: '12px',
            fontFamily: TYPOGRAPHY.fontMono,
            color: resolved === 'confirmed' ? COLOR_TOKENS.light.accentPrimary : COLOR_TOKENS.light.fgMuted,
            padding: '6px 0',
          }}
        >
          {resolved === 'confirmed' ? '✓ Action Confirmed' : 'Action Cancelled'}
        </div>
      ) : (
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            onClick={handleConfirm}
            style={{
              background: isDestructive ? '#b91c1c' : COLOR_TOKENS.light.accentPrimary,
              color: '#ffffff',
              border: 'none',
              borderRadius: RADII.button,
              padding: '6px 14px',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            onClick={handleCancel}
            style={{
              background: 'transparent',
              color: COLOR_TOKENS.light.fgSecondary,
              border: `1px solid ${COLOR_TOKENS.light.borderSubtle}`,
              borderRadius: RADII.button,
              padding: '6px 14px',
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            {cancelLabel}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * 12. EmptyState Component
 */
export function EmptyState({ title, description, actionLabel, actionId, onAction }: EmptyStateProps & ComponentPropsWithAction) {
  return (
    <div
      style={{
        textAlign: 'center',
        padding: '36px 16px',
        border: `1px dashed ${COLOR_TOKENS.light.borderSubtle}`,
        borderRadius: RADII.card,
        background: COLOR_TOKENS.light.bgCanvas,
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      <h3 style={{ fontSize: '15px', fontWeight: 600, color: COLOR_TOKENS.light.fgPrimary, margin: '0 0 6px 0' }}>
        {title}
      </h3>
      <p style={{ fontSize: '13px', color: COLOR_TOKENS.light.fgSecondary, margin: '0 0 14px 0', maxWidth: '400px', marginLeft: 'auto', marginRight: 'auto' }}>
        {description}
      </p>
      {actionLabel && (
        <button
          type="button"
          onClick={() => {
            if (onAction) {
              onAction(
                createUIActionEvent({
                  actionId: actionId || 'empty_state_action',
                  name: 'empty_state_action',
                }),
              );
            }
          }}
          style={{
            background: COLOR_TOKENS.light.accentPrimary,
            color: '#ffffff',
            border: 'none',
            padding: '6px 14px',
            borderRadius: RADII.button,
            fontSize: '13px',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/**
 * 13. Progress Component
 */
export function Progress({ value, label, status = 'active' }: ProgressProps) {
  const statusColor = {
    active: COLOR_TOKENS.light.accentPrimary,
    success: '#15803d',
    warning: COLOR_TOKENS.light.accentHighlight,
    error: '#b91c1c',
  }[status];

  const clamped = Math.max(0, Math.min(100, value));

  return (
    <div style={{ width: '100%', boxSizing: 'border-box' }}>
      {label && (
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
          <span style={{ color: COLOR_TOKENS.light.fgPrimary }}>{label}</span>
          <span style={{ fontFamily: TYPOGRAPHY.fontMono, color: COLOR_TOKENS.light.fgMuted }}>{clamped}%</span>
        </div>
      )}
      <div
        style={{
          height: '6px',
          borderRadius: '3px',
          background: COLOR_TOKENS.light.bgMuted,
          overflow: 'hidden',
          width: '100%',
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${clamped}%`,
            background: statusColor,
            borderRadius: '3px',
            transition: 'width 0.3s ease',
          }}
        />
      </div>
    </div>
  );
}

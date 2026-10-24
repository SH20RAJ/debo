import { z } from 'zod';

/**
 * Hard security and resource limits for Generative UI
 */
export const GENERATIVE_UI_LIMITS = {
  MAX_TEXT_LENGTH: 1_000,
  MAX_ARRAY_ITEMS: 20,
  MAX_NESTING_DEPTH: 5,
  MAX_TABLE_ROWS: 20,
  MAX_TABLE_COLS: 6,
  MAX_CHART_POINTS: 50,
  MAX_LABEL_LENGTH: 200,
  MAX_ID_LENGTH: 100,
} as const;

/**
 * Narrow component allowlist
 */
export const ALLOWED_COMPONENTS = [
  'Stack',
  'Text',
  'Metric',
  'Badge',
  'EvidenceList',
  'Citation',
  'Table',
  'Timeline',
  'Chart',
  'FilterForm',
  'ConfirmAction',
  'EmptyState',
  'Progress',
] as const;

export type OpenUiComponentType = (typeof ALLOWED_COMPONENTS)[number];

export function isAllowedComponent(name: string): name is OpenUiComponentType {
  return (ALLOWED_COMPONENTS as readonly string[]).includes(name);
}

// Security sanitizer helper for strings
const XSS_PATTERNS = [
  /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
  /<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi,
  /javascript\s*:/gi,
  /vbscript\s*:/gi,
  /data\s*:\s*text\/html/gi,
  /on\w+\s*=/gi,
  /style\s*=/gi,
];

export function containsMaliciousContent(input: string): boolean {
  return XSS_PATTERNS.some(pattern => pattern.test(input));
}

export function sanitizeText(input: string): string {
  let cleaned = input;
  for (const pattern of XSS_PATTERNS) {
    cleaned = cleaned.replace(pattern, '');
  }
  return cleaned
    .replace(/<[^>]*>/g, '') // Strip arbitrary HTML tags
    .trim();
}

/**
 * Base Zod strings with strict limits and anti-XSS constraints
 */
export const SafeStringSchema = z
  .string()
  .max(GENERATIVE_UI_LIMITS.MAX_TEXT_LENGTH, `Text cannot exceed ${GENERATIVE_UI_LIMITS.MAX_TEXT_LENGTH} characters`)
  .refine(val => !containsMaliciousContent(val), {
    message: 'Potentially malicious HTML or script content detected',
  });

export const SafeShortStringSchema = z
  .string()
  .max(GENERATIVE_UI_LIMITS.MAX_LABEL_LENGTH, `String cannot exceed ${GENERATIVE_UI_LIMITS.MAX_LABEL_LENGTH} characters`)
  .refine(val => !containsMaliciousContent(val), {
    message: 'Potentially malicious HTML or script content detected',
  });

export const SafeIdSchema = z
  .string()
  .max(GENERATIVE_UI_LIMITS.MAX_ID_LENGTH)
  .regex(/^[a-zA-Z0-9_-]+$/, 'ID may only contain alphanumeric characters, underscores, and hyphens');

/**
 * 1. Stack Props
 */
export const StackPropsSchema = z.object({
  direction: z.enum(['vertical', 'horizontal']).default('vertical'),
  gap: z.enum(['none', 'xs', 'sm', 'md', 'lg']).default('md'),
  align: z.enum(['start', 'center', 'end', 'stretch']).default('stretch'),
  justify: z.enum(['start', 'center', 'end', 'between']).default('start'),
});
export type StackProps = z.infer<typeof StackPropsSchema>;

/**
 * 2. Text Props
 */
export const TextPropsSchema = z.object({
  content: SafeStringSchema,
  variant: z.enum(['body', 'heading1', 'heading2', 'heading3', 'caption', 'code']).default('body'),
  color: z.enum(['default', 'muted', 'accent', 'highlight', 'danger']).default('default'),
});
export type TextProps = z.infer<typeof TextPropsSchema>;

/**
 * 3. Metric Props
 */
export const MetricPropsSchema = z.object({
  label: SafeShortStringSchema,
  value: z.union([z.number(), SafeShortStringSchema]),
  unit: SafeShortStringSchema.optional(),
  change: z
    .object({
      value: z.union([z.number(), SafeShortStringSchema]),
      direction: z.enum(['up', 'down', 'neutral']),
    })
    .optional(),
  description: SafeStringSchema.optional(),
});
export type MetricProps = z.infer<typeof MetricPropsSchema>;

/**
 * 4. Badge Props
 */
export const BadgePropsSchema = z.object({
  label: SafeShortStringSchema,
  variant: z.enum(['default', 'accent', 'highlight', 'warning', 'destructive', 'outline']).default('default'),
  icon: SafeShortStringSchema.optional(),
});
export type BadgeProps = z.infer<typeof BadgePropsSchema>;

/**
 * 5. EvidenceList Props
 */
export const EvidenceItemSchema = z.object({
  id: SafeIdSchema,
  text: SafeStringSchema,
  source: SafeShortStringSchema.optional(),
  confidence: z.number().min(0).max(1).optional(),
  timestamp: SafeShortStringSchema.optional(),
  verified: z.boolean().optional(),
});
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

export const EvidenceListPropsSchema = z.object({
  title: SafeShortStringSchema.optional(),
  items: z.array(EvidenceItemSchema).max(GENERATIVE_UI_LIMITS.MAX_ARRAY_ITEMS, `Items cannot exceed ${GENERATIVE_UI_LIMITS.MAX_ARRAY_ITEMS}`),
});
export type EvidenceListProps = z.infer<typeof EvidenceListPropsSchema>;

/**
 * 6. Citation Props (OpenUI specific)
 */
export const OpenUiCitationPropsSchema = z.object({
  chunkId: SafeIdSchema,
  index: z.number().int().min(1),
  quote: SafeStringSchema,
  sourceTitle: SafeShortStringSchema.optional(),
  verified: z.boolean().default(true),
});
export type OpenUiCitationProps = z.infer<typeof OpenUiCitationPropsSchema>;

/**
 * 7. Table Props
 */
export const TableColumnSchema = z.object({
  key: SafeIdSchema,
  header: SafeShortStringSchema,
  align: z.enum(['left', 'center', 'right']).default('left'),
});

export const TablePropsSchema = z.object({
  caption: SafeStringSchema.optional(),
  columns: z
    .array(TableColumnSchema)
    .min(1)
    .max(GENERATIVE_UI_LIMITS.MAX_TABLE_COLS, `Columns cannot exceed ${GENERATIVE_UI_LIMITS.MAX_TABLE_COLS}`),
  rows: z
    .array(z.record(SafeIdSchema, z.union([SafeStringSchema, z.number(), z.boolean()])))
    .max(GENERATIVE_UI_LIMITS.MAX_TABLE_ROWS, `Rows cannot exceed ${GENERATIVE_UI_LIMITS.MAX_TABLE_ROWS}`),
});
export type TableProps = z.infer<typeof TablePropsSchema>;

/**
 * 8. Timeline Props
 */
export const TimelineEventSchema = z.object({
  id: SafeIdSchema,
  date: SafeShortStringSchema,
  title: SafeShortStringSchema,
  description: SafeStringSchema.optional(),
  status: z.enum(['completed', 'current', 'upcoming']).default('completed'),
});
export type TimelineEvent = z.infer<typeof TimelineEventSchema>;

export const TimelinePropsSchema = z.object({
  title: SafeShortStringSchema.optional(),
  events: z
    .array(TimelineEventSchema)
    .min(1)
    .max(GENERATIVE_UI_LIMITS.MAX_ARRAY_ITEMS, `Events cannot exceed ${GENERATIVE_UI_LIMITS.MAX_ARRAY_ITEMS}`),
});
export type TimelineProps = z.infer<typeof TimelinePropsSchema>;

/**
 * 9. Chart Props
 */
export const ChartPointSchema = z.object({
  label: SafeShortStringSchema,
  value: z.number(),
  color: z
    .string()
    .max(50)
    .regex(/^(#[0-9a-fA-F]{3,8}|rgba?\([0-9,\s.]+\))$/, 'Color must be a valid hex or rgb format')
    .optional(),
});
export type ChartPoint = z.infer<typeof ChartPointSchema>;

export const ChartPropsSchema = z.object({
  type: z.enum(['bar', 'line', 'pie']),
  title: SafeShortStringSchema.optional(),
  unit: SafeShortStringSchema.optional(),
  data: z
    .array(ChartPointSchema)
    .min(1)
    .max(GENERATIVE_UI_LIMITS.MAX_CHART_POINTS, `Chart data cannot exceed ${GENERATIVE_UI_LIMITS.MAX_CHART_POINTS} points`),
});
export type ChartProps = z.infer<typeof ChartPropsSchema>;

/**
 * 10. FilterForm Props
 */
export const FilterFieldSchema = z.object({
  name: SafeIdSchema,
  label: SafeShortStringSchema,
  type: z.enum(['text', 'select', 'date', 'boolean']),
  options: z
    .array(
      z.object({
        label: SafeShortStringSchema,
        value: SafeShortStringSchema,
      }),
    )
    .max(GENERATIVE_UI_LIMITS.MAX_ARRAY_ITEMS)
    .optional(),
  defaultValue: SafeShortStringSchema.optional(),
});
export type FilterField = z.infer<typeof FilterFieldSchema>;

export const FilterFormPropsSchema = z.object({
  id: SafeIdSchema,
  title: SafeShortStringSchema.optional(),
  fields: z.array(FilterFieldSchema).min(1).max(10),
  submitAction: SafeIdSchema,
});
export type FilterFormProps = z.infer<typeof FilterFormPropsSchema>;

/**
 * 11. ConfirmAction Props
 */
export const ConfirmActionPropsSchema = z.object({
  actionId: SafeIdSchema,
  title: SafeShortStringSchema,
  description: SafeStringSchema,
  confirmLabel: SafeShortStringSchema.default('Confirm'),
  cancelLabel: SafeShortStringSchema.default('Cancel'),
  isDestructive: z.boolean().default(false),
  payload: z.record(z.string().max(100), z.unknown()).optional(),
});
export type ConfirmActionProps = z.infer<typeof ConfirmActionPropsSchema>;

/**
 * 12. EmptyState Props
 */
export const EmptyStatePropsSchema = z.object({
  title: SafeShortStringSchema,
  description: SafeStringSchema,
  actionLabel: SafeShortStringSchema.optional(),
  actionId: SafeIdSchema.optional(),
});
export type EmptyStateProps = z.infer<typeof EmptyStatePropsSchema>;

/**
 * 13. Progress Props
 */
export const ProgressPropsSchema = z.object({
  value: z.number().min(0).max(100),
  label: SafeShortStringSchema.optional(),
  status: z.enum(['active', 'success', 'warning', 'error']).default('active'),
});
export type ProgressProps = z.infer<typeof ProgressPropsSchema>;

/**
 * Map of Component Types to their Props
 */
export interface OpenUiComponentPropsMap {
  Stack: StackProps;
  Text: TextProps;
  Metric: MetricProps;
  Badge: BadgeProps;
  EvidenceList: EvidenceListProps;
  Citation: OpenUiCitationProps;
  Table: TableProps;
  Timeline: TimelineProps;
  Chart: ChartProps;
  FilterForm: FilterFormProps;
  ConfirmAction: ConfirmActionProps;
  EmptyState: EmptyStateProps;
  Progress: ProgressProps;
}

export const COMPONENT_PROP_SCHEMAS: Record<OpenUiComponentType, z.ZodType<any, any, any>> = {
  Stack: StackPropsSchema,
  Text: TextPropsSchema,
  Metric: MetricPropsSchema,
  Badge: BadgePropsSchema,
  EvidenceList: EvidenceListPropsSchema,
  Citation: OpenUiCitationPropsSchema,
  Table: TablePropsSchema,
  Timeline: TimelinePropsSchema,
  Chart: ChartPropsSchema,
  FilterForm: FilterFormPropsSchema,
  ConfirmAction: ConfirmActionPropsSchema,
  EmptyState: EmptyStatePropsSchema,
  Progress: ProgressPropsSchema,
};

/**
 * Discriminated Union for OpenUI AST Nodes
 */
export type OpenUiNode =
  | { type: 'Stack'; props: StackProps; children?: OpenUiNode[] }
  | { type: 'Text'; props: TextProps; children?: OpenUiNode[] }
  | { type: 'Metric'; props: MetricProps; children?: OpenUiNode[] }
  | { type: 'Badge'; props: BadgeProps; children?: OpenUiNode[] }
  | { type: 'EvidenceList'; props: EvidenceListProps; children?: OpenUiNode[] }
  | { type: 'Citation'; props: OpenUiCitationProps; children?: OpenUiNode[] }
  | { type: 'Table'; props: TableProps; children?: OpenUiNode[] }
  | { type: 'Timeline'; props: TimelineProps; children?: OpenUiNode[] }
  | { type: 'Chart'; props: ChartProps; children?: OpenUiNode[] }
  | { type: 'FilterForm'; props: FilterFormProps; children?: OpenUiNode[] }
  | { type: 'ConfirmAction'; props: ConfirmActionProps; children?: OpenUiNode[] }
  | { type: 'EmptyState'; props: EmptyStateProps; children?: OpenUiNode[] }
  | { type: 'Progress'; props: ProgressProps; children?: OpenUiNode[] };

/**
 * Recursive validator for AST nodes with depth and item limits
 */
export function validateOpenUiNode(
  rawNode: unknown,
  currentDepth = 1,
): { valid: true; node: OpenUiNode } | { valid: false; error: string } {
  if (currentDepth > GENERATIVE_UI_LIMITS.MAX_NESTING_DEPTH) {
    return {
      valid: false,
      error: `Exceeded maximum nesting depth of ${GENERATIVE_UI_LIMITS.MAX_NESTING_DEPTH}`,
    };
  }

  if (typeof rawNode !== 'object' || rawNode === null) {
    return { valid: false, error: 'Node must be a non-null object' };
  }

  const { type, props, children } = rawNode as {
    type?: unknown;
    props?: unknown;
    children?: unknown;
  };

  if (typeof type !== 'string' || !isAllowedComponent(type)) {
    return {
      valid: false,
      error: `Unknown or disallowed component type: ${String(type)}`,
    };
  }

  const schema = COMPONENT_PROP_SCHEMAS[type];
  const parsedProps = schema.safeParse(props || {});
  if (!parsedProps.success) {
    return {
      valid: false,
      error: `Invalid props for ${type}: ${parsedProps.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join(', ')}`,
    };
  }

  let validatedChildren: OpenUiNode[] | undefined;
  if (children !== undefined) {
    if (!Array.isArray(children)) {
      return { valid: false, error: 'Children must be an array' };
    }
    if (children.length > GENERATIVE_UI_LIMITS.MAX_ARRAY_ITEMS) {
      return {
        valid: false,
        error: `Exceeded maximum children items of ${GENERATIVE_UI_LIMITS.MAX_ARRAY_ITEMS}`,
      };
    }

    validatedChildren = [];
    for (let i = 0; i < children.length; i++) {
      const childResult = validateOpenUiNode(children[i], currentDepth + 1);
      if (!childResult.valid) {
        return childResult;
      }
      validatedChildren.push(childResult.node);
    }
  }

  const validatedNode = {
    type,
    props: parsedProps.data,
    ...(validatedChildren && validatedChildren.length > 0 ? { children: validatedChildren } : {}),
  } as OpenUiNode;

  return {
    valid: true,
    node: validatedNode,
  };
}

/**
 * Action Events & Dispatch
 */
export const UIActionPayloadSchema = z.object({
  actionId: SafeIdSchema,
  name: SafeShortStringSchema,
  payload: z.record(z.string().max(100), z.unknown()).default({}),
  timestamp: z.string().datetime().default(() => new Date().toISOString()),
  isDestructive: z.boolean().default(false),
  approvalToken: z.string().max(500).optional(),
});

export type UIActionEvent = z.infer<typeof UIActionPayloadSchema>;

export function createUIActionEvent(params: {
  actionId: string;
  name: string;
  payload?: Record<string, unknown>;
  isDestructive?: boolean;
  approvalToken?: string;
}): UIActionEvent {
  return UIActionPayloadSchema.parse({
    actionId: params.actionId,
    name: params.name,
    payload: params.payload ?? {},
    timestamp: new Date().toISOString(),
    isDestructive: params.isDestructive ?? false,
    approvalToken: params.approvalToken,
  });
}

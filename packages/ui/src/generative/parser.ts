import {
  OpenUiNode,
  validateOpenUiNode,
  sanitizeText,
  containsMaliciousContent,
  isAllowedComponent,
} from './types';

export interface OpenUiParseResult {
  ok: boolean;
  ast: OpenUiNode | null;
  rawText: string;
  sanitizedMarkdown: string;
  error?: string;
  isGenerativeUi: boolean;
}

const FORBIDDEN_TOKENS = [
  /<script\b/i,
  /<\/script>/i,
  /<iframe\b/i,
  /<\/iframe>/i,
  /<style\b/i,
  /<\/style>/i,
  /<object\b/i,
  /<embed\b/i,
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /data\s*:\s*text\/html/i,
  /\bon\w+\s*=/i,
  /\bstyle\s*=\s*['"][^'"]*['"]/i,
  /\bimport\s*\(/i,
  /\beval\s*\(/i,
];

export class OpenUiParser {
  /**
   * Check if text contains dangerous tokens (XSS, arbitrary scripts, dynamic code execution)
   */
  public static containsDangerousContent(input: string): boolean {
    if (containsMaliciousContent(input)) return true;
    return FORBIDDEN_TOKENS.some(regex => regex.test(input));
  }

  /**
   * Sanitizes any raw input text, stripping out dangerous HTML, scripts, and javascript URLs.
   */
  public static sanitize(input: string): string {
    let sanitized = input;
    for (const pattern of FORBIDDEN_TOKENS) {
      sanitized = sanitized.replace(pattern, '');
    }
    // Remove any leftover raw HTML tags except pure markdown
    return sanitized
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/<[^>]+on\w+=[^>]*>/gi, '')
      .trim();
  }

  /**
   * Parse a model response into an OpenUI AST or fail closed into safe Markdown.
   */
  public static parse(input: string): OpenUiParseResult {
    const rawText = input || '';
    const safeFallbackMarkdown = this.sanitize(rawText);

    if (!rawText.trim()) {
      return {
        ok: true,
        ast: null,
        rawText,
        sanitizedMarkdown: '',
        isGenerativeUi: false,
      };
    }

    // Check for malicious payload first - if detected, immediately fail closed
    if (this.containsDangerousContent(rawText)) {
      return {
        ok: false,
        ast: null,
        rawText,
        sanitizedMarkdown: sanitizeText(rawText),
        error: 'Malicious content or disallowed HTML tags detected',
        isGenerativeUi: false,
      };
    }

    // Extract OpenUI payload candidates:
    // 1. Fenced codeblock: ```openui ... ``` or ```json:openui ... ```
    const codeBlockMatch = rawText.match(/```(?:openui|json:openui)\s*\n([\s\S]*?)\n```/i);
    // 2. OpenUI XML tag: <openui> ... </openui>
    const tagMatch = rawText.match(/<openui>([\s\S]*?)<\/openui>/i);

    let candidateBody: string | null = null;
    let preMarkdown = '';
    let postMarkdown = '';

    if (codeBlockMatch && codeBlockMatch[1]) {
      candidateBody = codeBlockMatch[1].trim();
      const matchIndex = codeBlockMatch.index ?? 0;
      preMarkdown = rawText.slice(0, matchIndex).trim();
      postMarkdown = rawText.slice(matchIndex + codeBlockMatch[0].length).trim();
    } else if (tagMatch && tagMatch[1]) {
      candidateBody = tagMatch[1].trim();
      const matchIndex = tagMatch.index ?? 0;
      preMarkdown = rawText.slice(0, matchIndex).trim();
      postMarkdown = rawText.slice(matchIndex + tagMatch[0].length).trim();
    } else {
      candidateBody = rawText.trim();
    }

    // Attempt to parse candidateBody as:
    // A. JSON AST
    // B. OpenUI Lang bracketed syntax: Component (props) { ... }
    // C. XML/JSX syntax: <Component ...> ... </Component>
    const astCandidate = this.tryParsePayload(candidateBody);

    if (astCandidate) {
      const validation = validateOpenUiNode(astCandidate);
      if (validation.valid) {
        const cleanMarkdown = [preMarkdown, postMarkdown].filter(Boolean).join('\n\n');
        return {
          ok: true,
          ast: validation.node,
          rawText,
          sanitizedMarkdown: this.sanitize(cleanMarkdown),
          isGenerativeUi: true,
        };
      }

      return {
        ok: false,
        ast: null,
        rawText,
        sanitizedMarkdown: safeFallbackMarkdown,
        error: validation.error,
        isGenerativeUi: false,
      };
    }

    // If candidateBody was inside a fenced ```openui block but couldn't be parsed, fail closed with error
    if (codeBlockMatch || tagMatch) {
      return {
        ok: false,
        ast: null,
        rawText,
        sanitizedMarkdown: safeFallbackMarkdown,
        error: 'Failed to parse OpenUI syntax within code block',
        isGenerativeUi: false,
      };
    }

    // Not an OpenUI block, return safe Markdown
    return {
      ok: true,
      ast: null,
      rawText,
      sanitizedMarkdown: safeFallbackMarkdown,
      isGenerativeUi: false,
    };
  }

  /**
   * Parse streaming chunks progressively.
   */
  public static parseStream(streamAccumulator: string): OpenUiParseResult {
    const openBlock = streamAccumulator.match(/```(?:openui|json:openui)\s*\n([\s\S]*)$/i);
    if (openBlock && openBlock[1] && !openBlock[1].includes('```')) {
      const partialText = openBlock[1].trim();
      const parsedCandidate = this.tryParsePayload(partialText);
      if (parsedCandidate) {
        const validation = validateOpenUiNode(parsedCandidate);
        if (validation.valid) {
          return {
            ok: true,
            ast: validation.node,
            rawText: streamAccumulator,
            sanitizedMarkdown: this.sanitize(streamAccumulator.slice(0, openBlock.index).trim()),
            isGenerativeUi: true,
          };
        }
      }

      return {
        ok: true,
        ast: null,
        rawText: streamAccumulator,
        sanitizedMarkdown: this.sanitize(streamAccumulator),
        isGenerativeUi: true,
      };
    }

    return this.parse(streamAccumulator);
  }

  /**
   * Try parsing a string as JSON, OpenUI Lang, or XML/JSX
   */
  private static tryParsePayload(text: string): Record<string, unknown> | null {
    const trimmed = text.trim();
    if (!trimmed) return null;

    // A. JSON format: starts with {
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (typeof parsed === 'object' && parsed !== null && 'type' in parsed) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // Fall through to other parsers
      }
    }

    // B. XML/JSX format: starts with <
    if (trimmed.startsWith('<') && trimmed.endsWith('>')) {
      const parsed = this.parseXmlSyntax(trimmed);
      if (parsed) return parsed;
    }

    // C. OpenUI Lang syntax: ComponentName (...) { ... }
    const langParsed = this.parseOpenUiLang(trimmed);
    if (langParsed) return langParsed;

    return null;
  }

  /**
   * OpenUI Lang syntax parser:
   * e.g.:
   * Stack (direction: "vertical", gap: "md") {
   *   Metric (label: "Accuracy", value: 99)
   * }
   */
  public static parseOpenUiLang(input: string): Record<string, unknown> | null {
    try {
      const trimmed = input.trim();
      const match = trimmed.match(/^([A-Z][a-zA-Z0-9]*)\s*(?:\(([\s\S]*?)\))?\s*(?:\{([\s\S]*)\})?$/);
      if (!match) return null;

      const type = match[1];
      if (!type || !isAllowedComponent(type)) return null;

      const propsStr = match[2];
      const childrenStr = match[3];

      const props = propsStr ? this.parseOpenUiLangProps(propsStr) : {};
      const children: Array<Record<string, unknown>> = [];

      if (childrenStr && childrenStr.trim()) {
        const childBlocks = this.extractChildDeclarations(childrenStr.trim());
        for (const childBlock of childBlocks) {
          const childNode = this.parseOpenUiLang(childBlock) || this.parseXmlSyntax(childBlock) || this.tryParsePayload(childBlock);
          if (childNode) {
            children.push(childNode);
          }
        }
      }

      return {
        type,
        props,
        ...(children.length > 0 ? { children } : {}),
      };
    } catch {
      return null;
    }
  }

  private static parseOpenUiLangProps(propsStr: string): Record<string, unknown> {
    try {
      // Convert key: value into valid JSON
      const jsonCandidate = '{' + propsStr.replace(/([a-zA-Z0-9_-]+)\s*:/g, '"$1":') + '}';
      return JSON.parse(jsonCandidate);
    } catch {
      // Fallback regex attribute extractor
      const props: Record<string, unknown> = {};
      const attrRegex = /([a-zA-Z0-9_-]+)\s*:\s*(?:"([^"]*)"|'([^']*)'|(\d+(?:\.\d+)?)|(true|false)|(\[[^\]]*\]))/g;
      let m;
      while ((m = attrRegex.exec(propsStr)) !== null) {
        const key = m[1];
        if (!key) continue;
        if (m[2] !== undefined) props[key] = m[2];
        else if (m[3] !== undefined) props[key] = m[3];
        else if (m[4] !== undefined) props[key] = Number(m[4]);
        else if (m[5] !== undefined) props[key] = m[5] === 'true';
        else if (m[6] !== undefined) {
          try {
            props[key] = JSON.parse(m[6]);
          } catch {
            props[key] = [];
          }
        }
      }
      return props;
    }
  }

  private static extractChildDeclarations(str: string): string[] {
    const blocks: string[] = [];
    let i = 0;
    while (i < str.length) {
      // Skip whitespace
      while (i < str.length && /\s/.test(str[i] || '')) i++;
      if (i >= str.length) break;

      // Must start with uppercase letter
      if (!/[A-Z]/.test(str[i] || '')) {
        i++;
        continue;
      }

      const start = i;
      // Scan identifier
      while (i < str.length && /[a-zA-Z0-9_]/.test(str[i] || '')) i++;

      // Skip whitespace
      while (i < str.length && /\s/.test(str[i] || '')) i++;

      // Check if "(" follows
      if (i < str.length && str[i] === '(') {
        let parenCount = 0;
        let inQuote = false;
        let qChar = '';
        while (i < str.length) {
          const c = str[i];
          const prev = i > 0 ? str[i - 1] : '';
          if ((c === '"' || c === "'") && prev !== '\\') {
            if (!inQuote) {
              inQuote = true;
              qChar = c;
            } else if (c === qChar) {
              inQuote = false;
            }
          } else if (!inQuote) {
            if (c === '(') parenCount++;
            else if (c === ')') {
              parenCount--;
              if (parenCount === 0) {
                i++;
                break;
              }
            }
          }
          i++;
        }
      }

      // Skip whitespace
      while (i < str.length && /\s/.test(str[i] || '')) i++;

      // Check if "{" follows
      if (i < str.length && str[i] === '{') {
        let braceCount = 0;
        let inQuote = false;
        let qChar = '';
        while (i < str.length) {
          const c = str[i];
          const prev = i > 0 ? str[i - 1] : '';
          if ((c === '"' || c === "'") && prev !== '\\') {
            if (!inQuote) {
              inQuote = true;
              qChar = c;
            } else if (c === qChar) {
              inQuote = false;
            }
          } else if (!inQuote) {
            if (c === '{') braceCount++;
            else if (c === '}') {
              braceCount--;
              if (braceCount === 0) {
                i++;
                break;
              }
            }
          }
          i++;
        }
      }

      const block = str.slice(start, i).trim();
      if (block) blocks.push(block);
    }
    return blocks;
  }

  /**
   * Safe parser for XML/JSX-like OpenUI component strings
   */
  private static parseXmlSyntax(xml: string): Record<string, unknown> | null {
    try {
      const rootMatch = xml.match(/^<([A-Z][a-zA-Z0-9]*)([^>]*)>([\s\S]*)<\/\1>$/);
      const selfClosingMatch = xml.match(/^<([A-Z][a-zA-Z0-9]*)([^>]*)\/>$/);

      if (selfClosingMatch && selfClosingMatch[1]) {
        const type = selfClosingMatch[1];
        if (!isAllowedComponent(type)) return null;
        const props = this.parseXmlAttributes(selfClosingMatch[2] || '');
        return { type, props };
      }

      if (rootMatch && rootMatch[1]) {
        const type = rootMatch[1];
        if (!isAllowedComponent(type)) return null;
        const props = this.parseXmlAttributes(rootMatch[2] || '');
        const innerContent = (rootMatch[3] || '').trim();

        const children: Array<Record<string, unknown>> = [];
        const childRegex = /<([A-Z][a-zA-Z0-9]*)(?:[^>]*\/>|[^>]*>[\s\S]*?<\/\1>)/g;
        let match;
        while ((match = childRegex.exec(innerContent)) !== null) {
          const childParsed = this.parseXmlSyntax(match[0]);
          if (childParsed) {
            children.push(childParsed);
          }
        }

        if (children.length > 0) {
          return { type, props, children };
        } else if (innerContent && type === 'Text' && !props['content']) {
          props['content'] = innerContent;
          return { type, props };
        }

        return { type, props };
      }

      return null;
    } catch {
      return null;
    }
  }

  private static parseXmlAttributes(attrString: string): Record<string, unknown> {
    const props: Record<string, unknown> = {};
    const attrRegex = /([a-zA-Z0-9_-]+)=(?:["']([^"']*)["']|{([^}]+)})/g;
    let match;
    while ((match = attrRegex.exec(attrString)) !== null) {
      const key = match[1];
      if (!key) continue;
      const strVal = match[2];
      const exprVal = match[3];

      if (strVal !== undefined) {
        props[key] = strVal;
      } else if (exprVal !== undefined) {
        const trimmed = exprVal.trim();
        if (trimmed === 'true') props[key] = true;
        else if (trimmed === 'false') props[key] = false;
        else if (!isNaN(Number(trimmed))) props[key] = Number(trimmed);
        else {
          try {
            props[key] = JSON.parse(trimmed);
          } catch {
            props[key] = trimmed;
          }
        }
      }
    }
    return props;
  }
}

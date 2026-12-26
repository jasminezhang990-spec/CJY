import React, { useMemo } from "react";
import katex from "katex";

interface MathTextProps {
  text: string;
  highlightKeywords?: string[];
  className?: string;
}

type Segment =
  | { type: "text"; content: string }
  | { type: "inline-math"; content: string }
  | { type: "block-math"; content: string };

const MATH_REGEX = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)([^$\n]+?)(?<!\s)\$)/g;

function tokenizeMath(input: string): Segment[] {
  const segments: Segment[] = [];
  let lastIndex = 0;

  for (const match of input.matchAll(MATH_REGEX)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      segments.push({ type: "text", content: input.slice(lastIndex, start) });
    }
    const token = match[0];
    if (token.startsWith("$$") && token.endsWith("$$")) {
      segments.push({ type: "block-math", content: token.slice(2, -2).trim() });
    } else if (token.startsWith("\\[") && token.endsWith("\\]")) {
      segments.push({ type: "block-math", content: token.slice(2, -2).trim() });
    } else if (token.startsWith("\\(") && token.endsWith("\\)")) {
      segments.push({ type: "inline-math", content: token.slice(2, -2).trim() });
    } else if (token.startsWith("$") && token.endsWith("$")) {
      segments.push({ type: "inline-math", content: token.slice(1, -1).trim() });
    }
    lastIndex = start + token.length;
  }

  if (lastIndex < input.length) {
    segments.push({ type: "text", content: input.slice(lastIndex) });
  }
  return segments;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderHighlightedText(text: string, keywords: string[], keyPrefix: string): React.ReactNode {
  const cleanKeywords = keywords
    .map((k) => k.trim())
    .filter((k) => k.length >= 2)
    .sort((a, b) => b.length - a.length);

  if (cleanKeywords.length === 0) {
    return renderNewlines(text, keyPrefix);
  }

  const pattern = new RegExp(`(${cleanKeywords.map(escapeRegExp).join("|")})`, "g");
  const parts = text.split(pattern);

  return parts.map((part, idx) => {
    const isKeyword = cleanKeywords.some((k) => k === part);
    if (isKeyword) {
      return (
        <mark key={`${keyPrefix}-m-${idx}`} className="pitfall-mark">
          {part}
        </mark>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{renderNewlines(part, `${keyPrefix}-t-${idx}`)}</React.Fragment>;
  });
}

function renderNewlines(text: string, keyPrefix: string): React.ReactNode {
  if (!text.includes("\n")) return text;
  const lines = text.split("\n");
  return lines.map((line, i) => (
    <React.Fragment key={`${keyPrefix}-ln-${i}`}>
      {i > 0 && <br />}
      {line}
    </React.Fragment>
  ));
}

function safeRenderKatex(latex: string, displayMode: boolean): string | null {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: "ignore",
      trust: false,
      output: "html",
    });
  } catch {
    return null;
  }
}

export const MathText: React.FC<MathTextProps> = ({ text, highlightKeywords, className }) => {
  const segments = useMemo(() => tokenizeMath(text || ""), [text]);

  if (!text) return null;

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.type === "text") {
          return (
            <React.Fragment key={idx}>
              {highlightKeywords && highlightKeywords.length > 0
                ? renderHighlightedText(seg.content, highlightKeywords, `s-${idx}`)
                : renderNewlines(seg.content, `s-${idx}`)}
            </React.Fragment>
          );
        }

        const isBlock = seg.type === "block-math";
        const html = safeRenderKatex(seg.content, isBlock);
        if (!html) {
          return <span key={idx}>{isBlock ? `$$${seg.content}$$` : `$${seg.content}$`}</span>;
        }

        if (isBlock) {
          return (
            <span
              key={idx}
              className="block my-2 overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }

        return (
          <span
            key={idx}
            className="inline align-baseline"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
};

import { Streamdown, defaultRehypePlugins } from "streamdown";
import type { LinkSafetyModalProps } from "streamdown";
import { harden } from "rehype-harden";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import { code } from "@streamdown/code";
import { cjk } from "@streamdown/cjk";
import { createMathPlugin } from "@streamdown/math";
import { Check, Copy, ExternalLink, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { PluggableList } from "unified";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { absoluteHostPathFromHref } from "../../host-files";
import { plantumlRenderer } from "./plantuml";
import "katex/dist/katex.min.css";

/* ================================================================
   Rehype plugins — sanitize + harden for safe HTML rendering
   ================================================================ */

const sanitizeSchema: typeof defaultSchema = {
  ...defaultSchema,
  protocols: {
    ...defaultSchema.protocols,
    src: [...(defaultSchema.protocols?.src || []), "pinix-data", "pinix-web"],
  },
  attributes: {
    ...defaultSchema.attributes,
    code: [...((defaultSchema.attributes?.code as string[]) || []), "metastring"],
  },
};

const math = createMathPlugin({ singleDollarTextMath: true });

const customRehypePlugins: PluggableList = [
  defaultRehypePlugins.raw,
  [rehypeSanitize, sanitizeSchema],
  [harden, {
    allowedImagePrefixes: ["*"],
    allowedLinkPrefixes: ["*"],
    allowedProtocols: ["*"],
    defaultOrigin: undefined,
    allowDataImages: true,
  }],
];

function PortalLinkSafetyModal({ isOpen, onClose, onConfirm, url }: LinkSafetyModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2_000);
    } catch {
      // Keep the confirmation dialog open when clipboard access is unavailable.
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/50 backdrop-blur-sm"
      data-streamdown="link-safety-modal"
      onClick={onClose}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      role="button"
      tabIndex={0}
    >
      <div
        className="relative mx-4 flex w-full max-w-md flex-col gap-4 rounded-xl border bg-background p-6 shadow-lg"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        role="presentation"
      >
        <button
          className="absolute top-4 right-4 rounded-md p-1 text-muted-foreground transition-all hover:bg-muted hover:text-foreground"
          onClick={onClose}
          title="Close"
          type="button"
        >
          <X size={16} />
        </button>
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 font-semibold text-lg">
            <ExternalLink size={20} />
            <span>Open external link?</span>
          </div>
          <p className="text-muted-foreground text-sm">You're about to visit an external website.</p>
        </div>
        <div className="break-all rounded-md bg-muted p-3 font-mono text-sm">{url}</div>
        <div className="flex gap-2">
          <button
            className="flex flex-1 items-center justify-center gap-2 rounded-md border bg-background px-4 py-2 font-medium text-sm transition-all hover:bg-muted"
            onClick={copyLink}
            type="button"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? "Copied" : "Copy link"}</span>
          </button>
          <button
            className="flex flex-1 items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground text-sm transition-all hover:bg-primary/90"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            type="button"
          >
            <ExternalLink size={14} />
            <span>Open link</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ================================================================
   MarkdownContent — Streamdown-based markdown renderer
   ================================================================ */

export function MarkdownContent({ content, streaming = false, className, onOpenHostFile }: { content: string; streaming?: boolean; className?: string; onOpenHostFile?: (path: string) => void }) {
  const needsMermaid = /```mermaid\b/i.test(content);
  const [mermaidPlugin, setMermaidPlugin] = useState<typeof import("@streamdown/mermaid")["mermaid"] | null>(null);

  useEffect(() => {
    if (!needsMermaid || mermaidPlugin) return;
    let cancelled = false;
    import("@streamdown/mermaid").then((module) => {
      if (!cancelled) setMermaidPlugin(() => module.mermaid);
    });
    return () => {
      cancelled = true;
    };
  }, [needsMermaid, mermaidPlugin]);

  if (!content && !streaming) return null;

  const plugins = {
    code,
    cjk,
    math,
    renderers: [plantumlRenderer],
    ...(mermaidPlugin ? { mermaid: mermaidPlugin } : {}),
  };

  const components = onOpenHostFile
    ? {
        a: ({ href, children, ...props }: ComponentProps<"a"> & { node?: unknown }) => {
          const path = href ? absoluteHostPathFromHref(href) : null;
          if (!path) return <a href={href} {...props}>{children}</a>;
          return (
            <button
              type="button"
              className="cursor-pointer break-all text-primary underline decoration-dotted underline-offset-2 hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              title={path}
              aria-label={`Open host file ${path}`}
              onClick={() => onOpenHostFile(path)}
            >
              {children as ReactNode}
            </button>
          );
        },
      }
    : undefined;

  return (
    <div className={cn("max-w-none break-words prose", className)}>
      <Streamdown
        plugins={plugins}
        rehypePlugins={customRehypePlugins}
        components={components}
        isAnimating={streaming}
        linkSafety={{
          enabled: true,
          renderModal: (props) => <PortalLinkSafetyModal {...props} />,
        }}
      >
        {content}
      </Streamdown>
    </div>
  );
}

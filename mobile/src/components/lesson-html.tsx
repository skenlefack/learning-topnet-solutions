'use dom';
// ============================================================================
// Rich text of a lesson (the HTML written in the course editor), rendered by
// the web engine: tables, code, lists and images look as on the website.
// Sized to its content so the native screen scrolls; links open outside.
// ============================================================================
import type { DOMProps } from 'expo/dom';

export interface HtmlColors {
  text: string;
  muted: string;
  link: string;
  border: string;
  codeBg: string;
}

export default function LessonHtml({
  html,
  colors,
  openLink,
}: {
  html: string;
  colors: HtmlColors;
  openLink: (url: string) => Promise<void>;
  dom?: DOMProps;
}) {
  return (
    <div
      className="lesson"
      onClick={(e) => {
        const a = (e.target as HTMLElement).closest('a');
        if (!a?.href) return;
        e.preventDefault();
        void openLink(a.href);
      }}>
      <style>{css(colors)}</style>
      {/* Lessons come from the academy's own editor (trusted HTML) */}
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

function css(c: HtmlColors) {
  return `
    html, body { margin: 0; padding: 0; background: transparent; }
    .lesson {
      font-family: -apple-system, system-ui, Roboto, "Segoe UI", sans-serif;
      font-size: 16px; line-height: 1.65; color: ${c.text};
      overflow-wrap: anywhere; -webkit-text-size-adjust: 100%;
    }
    .lesson > div > :first-child { margin-top: 0; }
    .lesson p { margin: 0 0 14px; }
    .lesson h1, .lesson h2, .lesson h3, .lesson h4 { line-height: 1.3; margin: 22px 0 10px; font-weight: 800; }
    .lesson h1 { font-size: 22px; } .lesson h2 { font-size: 20px; } .lesson h3 { font-size: 18px; } .lesson h4 { font-size: 16px; }
    .lesson strong { font-weight: 700; }
    .lesson a { color: ${c.link}; font-weight: 600; }
    .lesson ul, .lesson ol { padding-left: 22px; margin: 0 0 14px; }
    .lesson li { margin-bottom: 6px; }
    .lesson img, .lesson video, .lesson iframe { max-width: 100%; height: auto; border-radius: 10px; }
    .lesson blockquote { margin: 0 0 14px; padding: 10px 14px; border-left: 4px solid ${c.link}; background: ${c.codeBg}; border-radius: 8px; }
    .lesson code { font-family: ui-monospace, Menlo, monospace; font-size: 14px; background: ${c.codeBg}; padding: 1px 5px; border-radius: 5px; }
    .lesson pre { background: ${c.codeBg}; padding: 12px; border-radius: 10px; overflow-x: auto; margin: 0 0 14px; }
    .lesson pre code { background: none; padding: 0; white-space: pre; }
    .lesson table { display: block; overflow-x: auto; border-collapse: collapse; margin: 0 0 14px; font-size: 14px; }
    .lesson th, .lesson td { border: 1px solid ${c.border}; padding: 6px 10px; text-align: left; vertical-align: top; }
    .lesson th { font-weight: 700; }
    .lesson hr { border: 0; border-top: 1px solid ${c.border}; margin: 20px 0; }
  `;
}

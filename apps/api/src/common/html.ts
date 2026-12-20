import sanitizeHtml from 'sanitize-html';

const SVG_TAGS = [
  'svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'defs', 'linearGradient', 'radialGradient', 'stop', 'title', 'desc',
];
const SVG_ATTRS = [
  'viewBox', 'xmlns', 'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'points',
  'width', 'height', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
  'stroke-dasharray', 'transform', 'opacity', 'offset', 'stop-color', 'stop-opacity',
  'font-size', 'font-weight', 'text-anchor', 'dominant-baseline', 'preserveAspectRatio',
];

const BAD_STYLE = /expression\s*\(|javascript:|@import|behavior\s*:|-moz-binding|url\(\s*['"]?\s*(?!https?:|\/|data:image\/)/i;

/** Drops risky declarations (fixed positioning, scripts-in-css, odd url() schemes) from an inline style. */
export function cleanStyle(style: string): string {
  return style
    .split(';')
    .map((d) => d.trim())
    .filter((d) => d && !BAD_STYLE.test(d) && !/^position\s*:\s*(fixed|sticky)/i.test(d))
    .join('; ');
}

/** Sanitises lesson HTML written by editors: no scripts, handlers, iframes or <style> blocks. */
export function sanitizeLessonHtml(html: string | null | undefined): string {
  if (!html) return '';
  return sanitizeHtml(html, {
    allowedTags: [
      ...sanitizeHtml.defaults.allowedTags,
      'img', 'details', 'summary', 'del', 'ins', 'figure', 'figcaption', ...SVG_TAGS,
    ],
    allowedAttributes: {
      '*': ['class', 'id', 'style', 'title', 'lang', 'dir', 'role', 'aria-*', 'data-*', ...SVG_ATTRS],
      a: ['href', 'target', 'rel', 'name'],
      img: ['src', 'alt', 'width', 'height', 'loading'],
      td: ['colspan', 'rowspan'],
      th: ['colspan', 'rowspan', 'scope'],
      col: ['span', 'width'],
      details: ['open'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: { img: ['http', 'https', 'data'] },
    allowProtocolRelative: false,
    transformTags: {
      '*': (tagName, attribs) => {
        if (attribs.style) {
          const cleaned = cleanStyle(attribs.style);
          if (cleaned) attribs.style = cleaned;
          else delete attribs.style;
        }
        return { tagName, attribs };
      },
      a: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, ...(attribs.target ? { rel: 'noopener noreferrer' } : {}) },
      }),
    },
  });
}

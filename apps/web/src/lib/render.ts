import { renderPage, type SiteDoc } from '@walletz/site-engine';
import { API } from './api';

export function resolveMedia(doc: SiteDoc, map: Record<string, string>): SiteDoc {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') { const m = v.match(/^media:\/\/([0-9a-f-]{36})$/); return m ? (map[m[1]] ? new URL(map[m[1]], API).toString() : '') : v; }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(doc) as SiteDoc;
}

const EDITOR_SCRIPT = `<style>[data-sec]{cursor:pointer}[data-sec]:hover{outline:2px dashed #7c5cff;outline-offset:-2px}[data-sec].sel{outline:3px solid #6d4aff;outline-offset:-3px}</style><script>
document.addEventListener('click',function(e){var s=e.target.closest('[data-sec]');e.preventDefault();e.stopPropagation();if(s){parent.postMessage({t:'sel',id:s.getAttribute('data-sec')},'*');}},true);
document.addEventListener('submit',function(e){e.preventDefault();e.stopImmediatePropagation();},true);
window.addEventListener('message',function(e){if(e.data&&e.data.t==='mark'){document.querySelectorAll('[data-sec].sel').forEach(function(n){n.classList.remove('sel')});var n=document.querySelector('[data-sec="'+e.data.id+'"]');if(n){n.classList.add('sel');if(e.data.scroll)n.scrollIntoView({block:'center',behavior:'smooth'});}}});
</script>`;

export function pageHtml(doc: SiteDoc, slug: string, media: Record<string, string>, mode: 'editor' | 'thumb' | 'preview' = 'preview'): string {
  const d = resolveMedia(doc, media);
  const page = d.pages.find((p) => p.slug === slug) ?? d.pages[0];
  const html = renderPage(d, page, { siteId: 'preview', apiBase: API, basePath: '#', preview: true, editor: mode === 'editor' });
  return mode === 'editor' ? html.replace('</body>', `${EDITOR_SCRIPT}</body>`) : mode === 'thumb' ? html.replace('</head>', '<style>html{overflow:hidden}</style></head>') : html;
}

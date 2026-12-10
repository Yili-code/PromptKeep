export type Kind = 'prompts' | 'links';
export type Health = 'unchecked' | 'healthy' | 'broken' | 'unknown';
export type LinkSort = 'newest' | 'oldest' | 'recent' | 'frequent' | 'manual' | 'name';
export interface Category { id: string; name: string }
export interface Link {
  id: string;
  url: string;
  title: string;
  notes: string;
  categoryId: string | null;
  favicon: string;
  favorite: boolean;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number | null;
  openCount: number;
  sortOrder: number;
  health: Health;
  healthReason: string;
  lastCheckedAt: number | null;
}
export const healthLabel: Record<Health, string> = {
  unchecked: '尚未檢查', healthy: '可存取', broken: '疑似失效', unknown: '無法確認',
};

export function normalizeUrl(input: string): string {
  const text = input.trim();
  const invalid = new Error('請輸入公開的 HTTP 或 HTTPS 網址，不含帳密或自訂連接埠。');
  if (!text || text.length > 4096 || /[\s\\]/.test(text)) throw invalid;
  const candidate = /^[a-z][a-z\d+.-]*:/i.test(text) && !/^[^/:]+\.[^/:]+:\d+(?:[/?#]|$)/.test(text)
    ? text : 'https://' + text;
  let url: URL;
  try { url = new URL(candidate); } catch { throw invalid; }
  const host = url.hostname.replace(/\.$/, '');
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port ||
      !/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z][a-z\d-]*$/i.test(host) ||
      /\.(localhost|local|internal|test|invalid|onion|home|lan|example|arpa)$/i.test(host) ||
      url.href.length > 4096) throw invalid;
  url.hostname = host;
  return url.href;
}

export function categoryOf(id: string | null | undefined, categories: Category[]) {
  return categories.find(category => category.id === id);
}
export function matchesSearch(query: string, ...fields: (string | undefined)[]) {
  return fields.some(field => field?.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
}
export function sortLinks(items: Link[], mode: LinkSort) {
  const comparators: Record<LinkSort, (a: Link, b: Link) => number> = {
    newest: (a, b) => b.createdAt - a.createdAt,
    oldest: (a, b) => a.createdAt - b.createdAt,
    recent: (a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0),
    frequent: (a, b) => b.openCount - a.openCount,
    manual: (a, b) => a.sortOrder - b.sortOrder,
    name: (a, b) => a.title.localeCompare(b.title, 'zh-Hant'),
  };
  return [...items].sort((a, b) => Number(b.pinned) - Number(a.pinned) ||
    comparators[mode](a, b) || b.createdAt - a.createdAt || a.id.localeCompare(b.id));
}
export function classifyHealth(status: number): Pick<Link, 'health' | 'healthReason'> {
  if (status >= 200 && status < 300) return { health: 'healthy', healthReason: 'HTTP ' + status };
  if (status === 404 || status === 410) {
    return { health: 'broken', healthReason: 'HTTP ' + status + '，頁面可能已移除。' };
  }
  return { health: 'unknown', healthReason: 'HTTP ' + status + '，可能受登入、防爬、速率限制或暫時性錯誤影響。' };
}

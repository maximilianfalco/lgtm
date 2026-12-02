/** One page of items, 1-based. A page out of range shows the nearest real page. */
export function paginate<T>(items: T[], page: number, size: number) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pages);
  return { items: items.slice((current - 1) * size, current * size), page: current, pages };
}

/** The page buttons to show: the first, the last, and the current one with its neighbours. A gap never hides just one page. */
export function pageList(page: number, pages: number): (number | 'gap')[] {
  const near = [...new Set([1, page - 1, page, page + 1, pages])].filter(p => p >= 1 && p <= pages).sort((a, b) => a - b);
  return near.flatMap((p, i) => {
    const gap = i ? p - near[i - 1] : 1;
    return gap === 1 ? [p] : gap === 2 ? [p - 1, p] : (['gap', p] as const);
  });
}

/** The page in a `?page=` value. Anything but a whole number from 1 up is page 1. */
export function pageFrom(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

/** The query string for a page, keeping the other params. Page 1 has no param, so the plain url is the first page. */
export function pageQuery(search: string, page: number): string {
  const params = new URLSearchParams(search);
  if (page === 1) params.delete('page');
  else params.set('page', String(page));
  return `?${params}`;
}

import { describe, expect, test } from 'vitest';
import { pageFrom, pageList, pageQuery, paginate } from './paging';

const items = Array.from({ length: 46 }, (_, i) => i + 1);

describe('paginate', () => {
  test('gives the items of one page and how many pages there are', () => {
    expect(paginate(items, 2, 20)).toEqual({ items: items.slice(20, 40), page: 2, pages: 3 });
  });

  test('the last page holds what is left', () => {
    expect(paginate(items, 3, 20).items).toEqual([41, 42, 43, 44, 45, 46]);
  });

  test('a page past the end shows the last page, and one before the start shows the first', () => {
    expect(paginate(items, 9, 20).page).toBe(3);
    expect(paginate(items, 0, 20).page).toBe(1);
  });

  test('no items is one empty page', () => {
    expect(paginate([], 1, 20)).toEqual({ items: [], page: 1, pages: 1 });
  });
});

describe('pageList', () => {
  test('a few pages are all listed', () => {
    expect(pageList(2, 3)).toEqual([1, 2, 3]);
  });

  test('many pages list the first, the last and the ones next to the current, with gaps between', () => {
    expect(pageList(10, 19)).toEqual([1, 'gap', 9, 10, 11, 'gap', 19]);
  });

  test('no gap is shown where it would hide just one page', () => {
    expect(pageList(4, 19)).toEqual([1, 2, 3, 4, 5, 'gap', 19]);
    expect(pageList(16, 19)).toEqual([1, 'gap', 15, 16, 17, 18, 19]);
  });
});

describe('pageFrom', () => {
  test('reads a page number from the query', () => {
    expect(pageFrom('3')).toBe(3);
  });

  test('anything that is not a whole number from 1 up is page 1', () => {
    for (const value of [null, '', 'abc', '0', '-2', '1.5']) expect(pageFrom(value)).toBe(1);
  });
});

describe('pageQuery', () => {
  test('sets the page and keeps the other params', () => {
    expect(pageQuery('filter=solved', 3)).toBe('?filter=solved&page=3');
  });

  test('page 1 drops the param, so the plain url is the first page', () => {
    expect(pageQuery('page=4&filter=solved', 1)).toBe('?filter=solved');
    expect(pageQuery('page=4', 1)).toBe('?');
  });
});

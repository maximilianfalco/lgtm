import { expect, test } from 'vitest';
import { highlight } from './highlight';

test('marks keywords and strings, keeps everything else as plain text', () => {
  expect(highlight('const key = `p:${id}`;')).toEqual([
    { kind: 'keyword', text: 'const' },
    { kind: 'plain', text: ' key = ' },
    { kind: 'string', text: '`p:${id}`' },
    { kind: 'plain', text: ';' },
  ]);
});

test('a word that only contains a keyword stays plain', () => {
  expect(highlight('constant')).toEqual([{ kind: 'plain', text: 'constant' }]);
});

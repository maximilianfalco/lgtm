import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, test } from 'vitest';
import { aiDrafter } from './drafter';
import type { Draft } from './make';

const good: Draft = {
  title: 'Double the score bonus',
  description: 'Bonus should be twice the score.',
  file: 'src/bonus.ts',
  before: 'export const bonus = (score: number) => score;\n',
  after: 'export const bonus = (score: number) => score + 2;\n',
  fixed: 'export const bonus = (score: number) => score * 2;\n',
  test: "import { expect, test } from 'vitest';\n",
  answer: { line: 1, reason: 'bug' },
  comment: 'this adds 2 instead of doubling.',
  leads: ['Read the return.', 'What should bonus(5) be?'],
};

const replying = (text: string) => {
  const prompts: unknown[] = [];
  const formats: unknown[] = [];
  const signals: unknown[] = [];
  const model = new MockLanguageModelV4({
    doGenerate: async options => {
      prompts.push(options.prompt);
      formats.push(options.responseFormat);
      signals.push(options.abortSignal);
      return {
        content: [{ type: 'text', text }],
        finishReason: { unified: 'stop', raw: undefined },
        usage: {
          inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
          outputTokens: { total: 20, text: 20, reasoning: undefined },
        },
        warnings: [],
      };
    },
  });
  return { model, prompts, formats, signals };
};

describe('aiDrafter', () => {
  test('hands the deadline signal to the model call', async () => {
    const { model, signals } = replying(JSON.stringify(good));
    const deadline = new AbortController().signal;
    await aiDrafter(model)('write a case', deadline);
    expect(signals).toEqual([deadline]);
  });

  test('sends the prompt and returns the draft the model wrote', async () => {
    const { model, prompts } = replying(JSON.stringify(good));
    expect(await aiDrafter(model)('write a puzzle')).toEqual(good);
    expect(JSON.stringify(prompts)).toContain('write a puzzle');
  });

  test('returns json that misses the schema as is, so makePuzzle can send the problems back', async () => {
    const { model } = replying(JSON.stringify({ title: 'oops' }));
    expect(await aiDrafter(model)('write a puzzle')).toEqual({ title: 'oops' });
  });

  test('asks for leads as a plain string array, since OpenAI strict schemas reject tuples', async () => {
    const { model, formats } = replying(JSON.stringify(good));
    await aiDrafter(model)('write a puzzle');
    expect(formats[0]).toMatchObject({ schema: { properties: { leads: { type: 'array', items: { type: 'string' } } } } });
  });

  test('returns a reply that is not json as plain text instead of throwing', async () => {
    const { model } = replying('sorry, I cannot do that');
    expect(await aiDrafter(model)('write a puzzle')).toBe('sorry, I cannot do that');
  });
});

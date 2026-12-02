import { generateText, NoObjectGeneratedError, Output, type LanguageModel } from 'ai';
import { z } from 'zod';
import { DraftSchema, type Drafter } from './make';

// The newest mid-tier GPT. One call a day, so a few cents at most.
export const DEFAULT_MODEL = 'gpt-6.1-terra';

// OpenAI strict schemas reject tuples. makePuzzle still checks for exactly 2 leads and sends a miss back.
// Strict schemas also reject optional fields, so the model always sends otherFiles, empty for a one-file PR.
const ModelDraftSchema = DraftSchema.extend({
  leads: z.array(z.string()),
  otherFiles: z.array(z.object({ file: z.string(), before: z.string(), after: z.string() })),
});

const parse = (text: string | undefined): unknown => {
  try {
    return JSON.parse(text ?? '');
  } catch {
    return text;
  }
};

/** A drafter on the AI SDK. Any AI SDK model works, the make script passes OpenAI. */
export const aiDrafter =
  (model: LanguageModel): Drafter =>
  async (prompt, signal) => {
    try {
      const { output } = await generateText({ model, prompt, abortSignal: signal, output: Output.object({ schema: ModelDraftSchema }) });
      return output;
    } catch (error) {
      // A draft that misses the schema goes back to makePuzzle, which tells the model what to fix.
      if (NoObjectGeneratedError.isInstance(error)) return parse(error.text);
      throw error;
    }
  };

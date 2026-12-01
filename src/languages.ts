// Add a language here, then give it a proof runner in scripts/proof/runners.ts (the compiler asks for one).
export const LANGUAGES = {
  typescript: { label: 'TypeScript', short: 'ts', ext: 'ts' },
} as const satisfies Record<string, { label: string; short: string; ext: string }>;

export type LanguageId = keyof typeof LANGUAGES;

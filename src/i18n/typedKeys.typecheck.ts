/**
 * Type-level test (task 01-03): validated by `npm run typecheck`, not executed by Jest
 * (file name does not match *.test.*).
 *
 * Assumed: `src/i18n/i18next.d.ts` augments i18next `CustomTypeOptions` with the Italian
 * resources and `defaultNS: 'common'`, so `i18n.t` only accepts existing keys.
 * Replace the placeholder key below only if the key does not exist in the it namespaces.
 *
 * If the keys are NOT typed, the `@ts-expect-error` lines become "unused directive" errors,
 * so the typecheck fails. Do not remove them to make it pass.
 */
import i18n from './index';

// An unknown key must be a TypeScript error: the key exists in no namespace.
// @ts-expect-error unknown key in the common namespace
i18n.t('common:this.key.does.not.exist');

// An unknown namespace must be a TypeScript error too.
// @ts-expect-error unknown namespace
i18n.t('nope:anything');

export {};

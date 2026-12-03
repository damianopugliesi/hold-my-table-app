/**
 * Base module for the platform split: gives TypeScript (and any bundler without a platform
 * match) the `withRefreshLock` signature. Metro and jest-expo pick `tabSync.web.ts` on web and
 * `tabSync.native.ts` elsewhere; the no-op native one is the safe fallback here.
 */
export { withRefreshLock } from "./tabSync.native";

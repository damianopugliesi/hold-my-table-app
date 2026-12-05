import { Redirect, Stack, useGlobalSearchParams, usePathname } from "expo-router";
import { useState } from "react";

import { AppShell } from "@/components/AppShell";
import { AccountFooter } from "@/features/auth/AccountFooter";
import { buildLoginHref } from "@/features/auth/nextParam";
import { UnverifiedEmailBanner } from "@/features/auth/UnverifiedEmailBanner";
import { useSession } from "@/features/auth/useSession";
import { useOnboardingNavigation } from "@/features/onboarding/api";

/** Rendered only with a session: the checklist read must not run while signed out. */
function SignedInShell() {
  const pathname = usePathname();
  const { showOnboardingTab, redirectToOnboarding } = useOnboardingNavigation();
  // Only the home path is redirected: every other route stays reachable (no hard wall).
  if (pathname === "/" && redirectToOnboarding) return <Redirect href="/onboarding" />;
  return (
    <AppShell showOnboarding={showOnboardingTab} sidebarFooter={<AccountFooter />}>
      <UnverifiedEmailBanner />
      <Stack screenOptions={{ headerShown: false }}>
        {/* The detail and the new reservation form are overlays: the page it was opened from stays mounted behind it. */}
        <Stack.Screen
          name="reservations/[code]/index"
          options={{ presentation: "transparentModal", animation: "none" }}
        />
        <Stack.Screen
          name="reservations/new"
          options={{ presentation: "transparentModal", animation: "none" }}
        />
      </Stack>
    </AppShell>
  );
}

export default function AppLayout() {
  const { status, signOutReason } = useSession();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  // While this layout is being replaced by Login, the router reports other pathnames:
  // the href is computed once, on the first signed-out render.
  const [loginHref, setLoginHref] = useState<string | null>(null);

  if (status !== "signedOut") {
    if (loginHref !== null) setLoginHref(null);
    return <SignedInShell />;
  }

  if (loginHref === null) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      for (const item of Array.isArray(value) ? value : [value]) {
        if (item !== undefined) query.append(key, item);
      }
    }
    const search = query.toString();
    setLoginHref(buildLoginHref(pathname, search ? `?${search}` : "", signOutReason));
    return null;
  }
  // The href is built at runtime, so it cannot match the typed routes.
  return <Redirect href={loginHref as never} />;
}

import { Redirect, Stack, useLocalSearchParams, usePathname } from "expo-router";

import { safeNext } from "@/features/auth/nextParam";
import { useSession } from "@/features/auth/useSession";

export default function AuthLayout() {
  const { status } = useSession();
  const pathname = usePathname();
  const { next } = useLocalSearchParams<{ next?: string | string[] }>();

  if (status === "signedIn" && pathname !== "/verify-email") {
    return <Redirect href={safeNext(next) as never} />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}

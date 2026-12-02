import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";

import { apiClient } from "./apiClient";
import { tokenStore } from "./tokenStore";

/**
 * Signs out: one `POST /auth/logout`, then always (whatever the API answers) clears the token,
 * the query cache and goes to plain `/login`. `logout` never rejects.
 */
export function useLogout() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  // Synchronous guard: `isPending` only updates after React re-renders.
  const inFlight = useRef(false);

  const logout = async (): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setIsPending(true);
    try {
      await apiClient.POST("/api/v1/manager/auth/logout");
    } catch {
      // Network failure: the user is signed out locally anyway.
    }
    tokenStore.clear("logout");
    queryClient.clear();
    router.replace("/login");
    inFlight.current = false;
    setIsPending(false);
  };

  return { logout, isPending };
}

import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Platform } from "react-native";

import { refreshSession } from "./refresh";
import { tokenStore, type ClearReason } from "./tokenStore";

export type SessionStatus = "checking" | "signedIn" | "signedOut" | "offline";

export type TokenResponse = { accessToken: string; tokenType?: string; expiresIn: number };

export type SessionValue = {
  status: SessionStatus;
  signOutReason: ClearReason | null;
  signIn: (tokenResponse: TokenResponse) => void;
  retry: () => void;
};

export const SessionContext = createContext<SessionValue | null>(null);

/** The token is refreshed this long before it expires (ADR 001 point 5). */
const REFRESH_AHEAD_MS = 60_000;
/** A scheduled refresh never fires sooner than this, so a short `expiresIn` cannot loop. */
const MIN_REFRESH_DELAY_MS = 5_000;
/** Pause before retrying a scheduled refresh that failed on the network. */
const RETRY_DELAY_MS = 30_000;

function isAboutToExpire(): boolean {
  const expiresAt = tokenStore.getExpiresAt();
  return expiresAt !== null && expiresAt - Date.now() <= REFRESH_AHEAD_MS;
}

/** Owns the session state: silent sign-in on mount, refresh scheduling, sign-out cleanup. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SessionStatus>("checking");
  const [signOutReason, setSignOutReason] = useState<ClearReason | null>(null);
  const mounted = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const bootstrap = useCallback(() => {
    void refreshSession().then((result) => {
      if (!mounted.current) return;
      if (result.kind === "ok") setStatus("signedIn");
      else if (result.kind === "unauthorized") setStatus("signedOut");
      else setStatus("offline");
    });
  }, []);

  const retry = useCallback(() => {
    setStatus("checking");
    bootstrap();
  }, [bootstrap]);

  // Refresh of an existing session (timer, tab back to visible): a rejected refresh ends it.
  const refreshExisting = useCallback((schedule: (delay: number) => void) => {
    void refreshSession().then((result) => {
      if (!mounted.current || tokenStore.get() === null) return;
      if (result.kind === "unauthorized") tokenStore.clear("expired");
      else if (result.kind === "network") schedule(RETRY_DELAY_MS);
    });
  }, []);

  useEffect(() => {
    mounted.current = true;

    const cancelTimer = () => {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
    };
    const schedule = (delay: number) => {
      cancelTimer();
      timer.current = setTimeout(() => refreshExisting(schedule), delay);
    };

    const unsubscribe = tokenStore.subscribe(({ token, reason }) => {
      if (token === null) {
        cancelTimer();
        setSignOutReason(reason);
        setStatus("signedOut");
        queryClient.clear();
        return;
      }
      setSignOutReason(null);
      setStatus("signedIn");
      const expiresAt = tokenStore.getExpiresAt() ?? Date.now();
      schedule(Math.max(MIN_REFRESH_DELAY_MS, expiresAt - Date.now() - REFRESH_AHEAD_MS));
    });

    const onWake = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (tokenStore.get() !== null && isAboutToExpire()) refreshExisting(schedule);
    };
    const web = Platform.OS === "web" && typeof document !== "undefined";
    if (web) {
      document.addEventListener("visibilitychange", onWake);
      window.addEventListener("focus", onWake);
    }

    bootstrap();

    return () => {
      mounted.current = false;
      unsubscribe();
      cancelTimer();
      if (web) {
        document.removeEventListener("visibilitychange", onWake);
        window.removeEventListener("focus", onWake);
      }
    };
  }, [bootstrap, queryClient, refreshExisting]);

  const signIn = useCallback((tokenResponse: TokenResponse) => {
    tokenStore.set(tokenResponse.accessToken, tokenResponse.expiresIn);
  }, []);

  const value = useMemo<SessionValue>(
    () => ({ status, signOutReason, signIn, retry }),
    [status, signOutReason, signIn, retry],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

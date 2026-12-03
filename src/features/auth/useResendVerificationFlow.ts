import { useRef, useState } from "react";

import { useCooldown } from "./rateLimit";
import { isVerificationError, useResendVerification } from "./verificationApi";

export type ResendFailure = "offline" | "generic";

/**
 * The one resend-verification flow (Sign-up, ResendVerificationForm, UnverifiedEmailBanner):
 * mutation, synchronous in-flight guard, 429 cooldown, failure kind and sent state.
 * The caller validates and trims the e-mail before calling `resend`.
 */
export function useResendVerificationFlow() {
  const mutation = useResendVerification();
  const cooldown = useCooldown();
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<ResendFailure | null>(null);
  // Synchronous guard: `isPending` only updates after React re-renders.
  const inFlight = useRef(false);

  const blocked = mutation.isPending || cooldown.active;

  const resend = (email: string) => {
    if (blocked || inFlight.current) return;
    inFlight.current = true;
    setSent(false);
    setFailure(null);
    mutation.mutate(
      { email },
      {
        onSettled: () => {
          inFlight.current = false;
        },
        onSuccess: () => setSent(true),
        onError: (error) => {
          if (
            isVerificationError(error) &&
            error.failure.kind === "rateLimited"
          )
            cooldown.start(error.failure.retryAfterSeconds);
          else
            setFailure(
              isVerificationError(error) && error.failure.kind === "offline"
                ? "offline"
                : "generic",
            );
        },
      },
    );
  };

  return {
    resend,
    isPending: mutation.isPending,
    blocked,
    cooldown: {
      initial: cooldown.initial,
      remaining: cooldown.remaining,
      active: cooldown.active,
    },
    failure,
    sent,
  };
}

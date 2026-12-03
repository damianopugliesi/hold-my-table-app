/**
 * Task 02b-04: `useResendVerificationFlow()` is the one resend-verification flow shared by
 * Sign-up, ResendVerificationForm and UnverifiedEmailBanner.
 *
 * Contract (named export from `./useResendVerificationFlow`):
 *  - `flow.resend(email: string): void`; the caller validates and trims the e-mail.
 *    It POSTs `{ email }` to /api/v1/manager/auth/verify-email/resend (verificationApi).
 *  - `isPending`: request in flight. `blocked`: pending or cooling down.
 *  - `cooldown`: `{ initial: number | null; remaining: number; active: boolean }`.
 *  - `failure`: "offline" (network error) | "generic" (500, 400, ...) | null.
 *  - `sent`: true after a 202, false again as soon as a new resend starts.
 *  - Calls while blocked, or in the same tick as another call, send no request.
 *  - 429: starts the cooldown from `Retry-After` (30 s when missing or invalid), sets no
 *    failure and no sent; unblocks when the cooldown ends. docs/api-contract/notes.md.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { HttpResponse } from "msw";
import type { ReactNode } from "react";

import { accepted, mockResend } from "@/test/authHandlers";
import { problem } from "@/test/problem";

import { createQueryClient } from "./queryClient";
import { useResendVerificationFlow } from "./useResendVerificationFlow";

const EMAIL = "owner@example.test";

const rateLimited = (seconds?: string) => () =>
  problem(
    429,
    "RATE_LIMITED",
    seconds === undefined ? {} : { headers: { "Retry-After": seconds } },
  );

// Fake timers for the cooldown; setImmediate stays real (jest.config.js) so MSW still answers.
beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

async function setup() {
  const client = createQueryClient();
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const view = await renderHook(() => useResendVerificationFlow(), {
    wrapper: Wrapper,
  });
  const cleanup = () => {
    view.unmount();
    client.clear();
  };
  return { ...view, cleanup };
}

const advance = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

describe("useResendVerificationFlow", () => {
  it("starts idle", async () => {
    const { result, cleanup } = await setup();
    expect(result.current.isPending).toBe(false);
    expect(result.current.blocked).toBe(false);
    expect(result.current.sent).toBe(false);
    expect(result.current.failure).toBeNull();
    expect(result.current.cooldown).toEqual({
      initial: null,
      remaining: 0,
      active: false,
    });
    cleanup();
  });

  it("202: posts { email }, sets sent and unblocks", async () => {
    const calls = mockResend();
    const { result, cleanup } = await setup();

    await act(async () => {
      result.current.resend(EMAIL);
    });
    await waitFor(() => expect(result.current.sent).toBe(true));

    expect(calls).toEqual([{ email: EMAIL }]);
    expect(result.current.isPending).toBe(false);
    expect(result.current.blocked).toBe(false);
    expect(result.current.failure).toBeNull();
    expect(result.current.cooldown.active).toBe(false);
    cleanup();
  });

  it("is pending and blocked while the request is in flight", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockResend(async () => {
      await gate;
      return accepted();
    });
    const { result, cleanup } = await setup();

    await act(async () => {
      result.current.resend(EMAIL);
    });
    await waitFor(() => expect(result.current.isPending).toBe(true));
    expect(result.current.blocked).toBe(true);
    expect(result.current.sent).toBe(false);

    release();
    await waitFor(() => expect(result.current.sent).toBe(true));
    expect(result.current.isPending).toBe(false);
    expect(result.current.blocked).toBe(false);
    cleanup();
  });

  it("sends one request for a same-tick double call", async () => {
    const calls = mockResend();
    const { result, cleanup } = await setup();

    await act(async () => {
      result.current.resend(EMAIL);
      result.current.resend(EMAIL);
    });
    await waitFor(() => expect(result.current.sent).toBe(true));
    // Let any wrongly issued second request reach the handler.
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });

    expect(calls).toHaveLength(1);
    cleanup();
  });

  it("ignores a call made while a request is in flight", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = mockResend(async () => {
      await gate;
      return accepted();
    });
    const { result, cleanup } = await setup();

    await act(async () => {
      result.current.resend(EMAIL);
    });
    await waitFor(() => expect(result.current.isPending).toBe(true));
    await act(async () => {
      result.current.resend(EMAIL);
    });
    release();
    await waitFor(() => expect(result.current.sent).toBe(true));

    expect(calls).toHaveLength(1);
    cleanup();
  });

  it("allows a new resend after a success and resets sent while it runs", async () => {
    const calls = mockResend();
    const { result, cleanup } = await setup();
    await act(async () => {
      result.current.resend(EMAIL);
    });
    await waitFor(() => expect(result.current.sent).toBe(true));

    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockResend(async () => {
      await gate;
      return accepted();
    }, calls);
    await act(async () => {
      result.current.resend(EMAIL);
    });
    await waitFor(() => expect(result.current.isPending).toBe(true));
    expect(result.current.sent).toBe(false);

    release();
    await waitFor(() => expect(result.current.sent).toBe(true));
    expect(calls).toHaveLength(2);
    cleanup();
  });

  it("429 with Retry-After starts the cooldown, blocks, and unblocks at its end", async () => {
    const calls = mockResend(rateLimited("20"));
    const { result, cleanup } = await setup();

    await act(async () => {
      result.current.resend(EMAIL);
    });
    await waitFor(() => expect(result.current.cooldown.active).toBe(true));

    expect(result.current.cooldown.initial).toBe(20);
    expect(result.current.cooldown.remaining).toBe(20);
    expect(result.current.blocked).toBe(true);
    expect(result.current.sent).toBe(false);
    expect(result.current.failure).toBeNull();

    await act(async () => {
      result.current.resend(EMAIL);
    });
    expect(calls).toHaveLength(1);

    await advance(5_000);
    expect(result.current.cooldown.remaining).toBe(15);
    expect(result.current.cooldown.initial).toBe(20);
    await advance(14_000);
    expect(result.current.blocked).toBe(true);
    await advance(1_000);
    expect(result.current.blocked).toBe(false);
    expect(result.current.cooldown).toEqual({
      initial: null,
      remaining: 0,
      active: false,
    });

    mockResend(accepted, calls);
    await act(async () => {
      result.current.resend(EMAIL);
    });
    await waitFor(() => expect(result.current.sent).toBe(true));
    expect(calls).toHaveLength(2);
    cleanup();
  });

  it.each([
    ["missing", undefined],
    ["not a number", "soon"],
  ])(
    "429 with a %s Retry-After falls back to 30 seconds",
    async (_n, value) => {
      mockResend(rateLimited(value));
      const { result, cleanup } = await setup();

      await act(async () => {
        result.current.resend(EMAIL);
      });
      await waitFor(() => expect(result.current.cooldown.initial).toBe(30));
      expect(result.current.blocked).toBe(true);

      await advance(29_000);
      expect(result.current.blocked).toBe(true);
      await advance(1_000);
      expect(result.current.blocked).toBe(false);
      cleanup();
    },
  );

  it("a network failure maps to offline and does not block", async () => {
    mockResend(() => HttpResponse.error());
    const { result, cleanup } = await setup();

    await act(async () => {
      result.current.resend(EMAIL);
    });
    await waitFor(() => expect(result.current.failure).toBe("offline"));
    expect(result.current.sent).toBe(false);
    expect(result.current.blocked).toBe(false);
    expect(result.current.cooldown.active).toBe(false);
    cleanup();
  });

  it.each([
    [500, "INTERNAL_ERROR"],
    [400, "BAD_REQUEST"],
  ])("a %i answer maps to generic and does not block", async (status, code) => {
    mockResend(() => problem(status, code));
    const { result, cleanup } = await setup();

    await act(async () => {
      result.current.resend(EMAIL);
    });
    await waitFor(() => expect(result.current.failure).toBe("generic"));
    expect(result.current.sent).toBe(false);
    expect(result.current.blocked).toBe(false);
    cleanup();
  });

  it("clears the failure when a new resend starts and succeeds", async () => {
    const calls = mockResend(() => problem(500, "INTERNAL_ERROR"));
    const { result, cleanup } = await setup();
    await act(async () => {
      result.current.resend(EMAIL);
    });
    await waitFor(() => expect(result.current.failure).toBe("generic"));

    mockResend(accepted, calls);
    await act(async () => {
      result.current.resend(EMAIL);
    });
    await waitFor(() => expect(result.current.sent).toBe(true));
    expect(result.current.failure).toBeNull();
    expect(calls).toHaveLength(2);
    cleanup();
  });
});

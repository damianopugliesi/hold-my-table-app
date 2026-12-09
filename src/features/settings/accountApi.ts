import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "@/features/auth/apiClient";
import { parseRetryAfter } from "@/features/auth/rateLimit";
import type { Me } from "@/features/auth/useMe";
import { ApiProblemError } from "@/features/setup/apiProblem";

/**
 * `PUT /me` with the new name and the locale read from `/me`, unchanged (language choice is
 * phase 2). On `200` the response is written to the `['me']` cache. A rejected `fetch` stays a
 * plain `Error` (no status): the screen treats it as offline.
 */
export function useUpdateProfile() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { fullName: string; locale: Me["locale"] }): Promise<Me> => {
      const { data, error, response } = await apiClient.PUT("/api/v1/manager/me", {
        body: input,
      });
      if (!response.ok || data === undefined) throw new ApiProblemError(response.status, error);
      return data;
    },
    onSuccess: (me) => {
      client.setQueryData<Me>(["me"], me);
    },
  });
}

/** A `429` of `POST /me/password` (backlog E1-7, BD-13) with the wait read from `Retry-After`. */
export class RateLimitedError extends ApiProblemError {
  readonly retryAfterSeconds: number;

  constructor(body: unknown, retryAfterSeconds: number) {
    super(429, body);
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/**
 * `POST /me/password` with exactly `{ currentPassword, newPassword }` (untrimmed). The web client
 * sends no `refreshToken`: the HttpOnly cookie keeps this session while the others are revoked.
 * Any non-2xx answer throws `ApiProblemError` (`RateLimitedError` for `429`); a rejected `fetch`
 * stays a plain `Error`: the form treats it as offline.
 */
export function useChangePassword() {
  return useMutation({
    mutationFn: async (input: { currentPassword: string; newPassword: string }): Promise<void> => {
      const { error, response } = await apiClient.POST("/api/v1/manager/me/password", {
        body: input,
      });
      if (response.ok) return;
      if (response.status === 429) throw new RateLimitedError(error, parseRetryAfter(response));
      throw new ApiProblemError(response.status, error);
    },
  });
}

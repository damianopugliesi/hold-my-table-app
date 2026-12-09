import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "@/features/auth/apiClient";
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

import { useQuery } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";

import { createQueryWrapper } from "./queryWrapper";

describe("createQueryWrapper", () => {
  it("provides a client to hooks and returns the same client", async () => {
    const { client, Wrapper } = createQueryWrapper();
    const { result } = await renderHook(
      () => useQuery({ queryKey: ["x"], queryFn: () => Promise.resolve(1) }),
      { wrapper: Wrapper },
    );
    await waitFor(() => expect(result.current.data).toBe(1));
    expect(client.getQueryData(["x"])).toBe(1);
  });

  it("does not retry a failing query", async () => {
    const { Wrapper } = createQueryWrapper();
    let calls = 0;
    const { result } = await renderHook(
      () =>
        useQuery({
          queryKey: ["y"],
          queryFn: () => {
            calls += 1;
            return Promise.reject(new Error("no"));
          },
        }),
      { wrapper: Wrapper },
    );
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(calls).toBe(1);
  });
});

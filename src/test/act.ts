/**
 * Test helper: lets pending timers, MSW responses and React effects drain inside `act`, for the
 * cases where there is nothing to `waitFor` (e.g. proving that something did NOT happen).
 */
import { act } from "@testing-library/react-native";

export const settle = (rounds = 100) =>
  act(async () => {
    for (let i = 0; i < rounds; i += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  });

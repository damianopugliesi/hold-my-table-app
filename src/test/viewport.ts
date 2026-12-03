/** Test helper: resizes the React Native window so breakpoint-dependent layouts can be tested. */
import { act } from "@testing-library/react-native";
import { Dimensions } from "react-native";

export async function setWidth(width: number, height = 800) {
  await act(async () => {
    Dimensions.set({
      window: { width, height, scale: 1, fontScale: 1 },
      screen: { width, height, scale: 1, fontScale: 1 },
    });
  });
}

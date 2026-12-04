import { fireEvent, render } from "@testing-library/react-native";
import { useRef } from "react";
import { Pressable, Text, View } from "react-native";

import { spyOnFocus } from "./focusSpy";

function Focuser({ target }: { target: "row" | "heading" | "button" }) {
  const row = useRef<{ focus?: () => void } | null>(null);
  const heading = useRef<{ focus?: () => void } | null>(null);
  const button = useRef<{ focus?: () => void } | null>(null);
  return (
    <View>
      <View testID="row" ref={(n) => void (row.current = n as never)} />
      <Text ref={(n) => void (heading.current = n as never)}>Sala</Text>
      <Pressable accessibilityLabel="Azioni" ref={(n) => void (button.current = n as never)} />
      <Pressable
        accessibilityLabel="go"
        onPress={() => ({ row, heading, button })[target].current?.focus?.()}
      />
    </View>
  );
}

describe("spyOnFocus", () => {
  it.each([
    ["row", "testID", "row"],
    ["button", "accessibilityLabel", "Azioni"],
  ] as const)("sees the %s that is focused, and nothing before", async (target, prop, value) => {
    const spy = await spyOnFocus();
    const view = await render(<Focuser target={target} />);
    expect(spy.focused()).toEqual([]);
    await fireEvent.press(view.getByLabelText("go"));
    expect(spy.focused().map((p) => p[prop])).toEqual([value]);
    spy.clear();
    expect(spy.focused()).toEqual([]);
  });

  it("sees a focused Text", async () => {
    const spy = await spyOnFocus();
    const view = await render(<Focuser target="heading" />);
    await fireEvent.press(view.getByLabelText("go"));
    expect(spy.focused().map((p) => p.children)).toEqual(["Sala"]);
  });
});

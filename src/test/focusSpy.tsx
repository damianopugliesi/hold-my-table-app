/**
 * Test helper: records which host element `.focus()` is called on. Jest has no DOM focus; the
 * React Native Jest setup gives host instances a shared `jest.fn()` as `focus`, so its recorded
 * `this` values are the targets a screen asked the browser to focus (`ref.current?.focus?.()`).
 * Call it before rendering the screen; it starts from a clean record.
 */
import { render } from "@testing-library/react-native";
import { Pressable, Text, View } from "react-native";

type Props = Record<string, unknown>;
type Host = { focus?: jest.Mock; props: Props };

export async function spyOnFocus() {
  const fns = new Set<jest.Mock>();
  const take = (node: unknown) => {
    const focus = (node as Host | null)?.focus;
    if (jest.isMockFunction(focus)) fns.add(focus);
  };
  const probe = await render(
    <View ref={take}>
      <Text ref={take}>probe</Text>
      <Pressable ref={take} />
    </View>,
  );
  await probe.unmount();
  if (fns.size === 0) throw new Error("spyOnFocus: host instances have no mocked focus()");
  const all = [...fns];
  all.forEach((fn) => fn.mockClear());
  return {
    /** Props of the host element of each `focus()` call since the last `clear()`, in order. */
    focused: (): Props[] => all.flatMap((fn) => fn.mock.contexts.map((c) => (c as Host).props)),
    clear: () => all.forEach((fn) => fn.mockClear()),
  };
}

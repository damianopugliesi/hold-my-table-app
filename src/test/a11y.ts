/** Test helper: reads the accessibility state of a host element returned by `getByRole`. */
export const isDisabled = (el: { props: { accessibilityState?: unknown } }) =>
  (el.props.accessibilityState as { disabled?: boolean } | undefined)
    ?.disabled === true;

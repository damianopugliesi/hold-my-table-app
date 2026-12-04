import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import type { ModalProps, ViewProps } from "react-native";

type Focusable = { focus?: () => void };
type DomNode = { getAttribute?: (name: string) => string | null };
type WebProps = {
  accessible?: boolean;
  role?: string;
  tabIndex?: number;
  "aria-modal"?: boolean;
  "aria-label"?: string;
};

type Options = {
  title: string;
  onClose: () => void;
};

type Result = {
  /** Spread on the transparent `<Modal>`. */
  modalProps: ModalProps & { ref: (node: unknown) => void };
  /** Spread on the panel `<View>` inside it. */
  panelProps: ViewProps & Record<string, unknown> & { ref: (node: unknown) => void };
};

const webDocument = () =>
  (Platform.OS === "web" && typeof document !== "undefined" ? document : undefined) as
    (Document & { activeElement: Focusable | null }) | undefined;

/** Open dialogs, oldest first: only the last one reacts to Esc. */
const openDialogs: object[] = [];

/**
 * Behaviour shared by the Modal dialogs (`FormSheet`, the reservation detail, ADR 007).
 *
 * Web: a single named dialog (react-native-web's Modal wrapper when it is a DOM node, the panel
 * otherwise, e.g. in Jest), focus into the panel on open and back to the opener on unmount, and
 * Esc through a capture-phase `document` listener (react-native-web's `TextInput` stops the
 * bubbling of `keydown`) that calls the latest `onClose`. Only the topmost open dialog reacts.
 * The hook does not latch: a dialog that stays open closes on a later Esc.
 * Native: `onClose` goes through `onRequestClose` (Android back button).
 */
export function useModalDialog({ title, onClose }: Options): Result {
  const isWeb = Platform.OS === "web";
  const panelRef = useRef<Focusable | null>(null);
  const [wrapperIsDialog, setWrapperIsDialog] = useState(false);
  const modalRef = useCallback((node: unknown) => {
    setWrapperIsDialog(typeof (node as DomNode | null)?.getAttribute === "function");
  }, []);
  const panelNode = useCallback((node: unknown) => {
    panelRef.current = node as Focusable | null;
  }, []);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const doc = webDocument();
    if (doc === undefined) return;
    const opener = doc.activeElement;
    const token = {};
    openDialogs.push(token);
    panelRef.current?.focus?.();
    const onKey = (event: Event) => {
      if ((event as KeyboardEvent).key !== "Escape") return;
      if (openDialogs[openDialogs.length - 1] !== token) return;
      onCloseRef.current();
    };
    doc.addEventListener("keydown", onKey, true);
    return () => {
      doc.removeEventListener("keydown", onKey, true);
      const index = openDialogs.indexOf(token);
      if (index >= 0) openDialogs.splice(index, 1);
      opener?.focus?.();
    };
  }, []);

  const panelWeb: WebProps = isWeb
    ? wrapperIsDialog
      ? { tabIndex: -1 }
      : { accessible: true, role: "dialog", "aria-modal": true, "aria-label": title, tabIndex: -1 }
    : {};
  // Read by react-native-web's ModalContent (it spreads unknown props on its wrapper).
  const modalWeb = (isWeb ? { "aria-label": title } : {}) as ModalProps;

  return {
    modalProps: {
      ref: modalRef,
      ...modalWeb,
      // Web: Esc is handled above; react-native-web's Modal also closes on keyup Esc through
      // onRequestClose, which would be a second close.
      onRequestClose: isWeb ? undefined : onClose,
    },
    panelProps: {
      ref: panelNode,
      accessibilityLabel: wrapperIsDialog ? undefined : title,
      ...(panelWeb as ViewProps),
    },
  };
}

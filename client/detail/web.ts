import { Platform } from "react-native";

/** The DOM slice needed to check whether a pointer landed inside a wrapper. */
export interface WebElementNode {
  contains?(other: WebElementNode | null | undefined): boolean;
}

interface WebEvent {
  readonly clientX?: number;
  readonly key?: string;
  readonly target?: WebElementNode | null;
  preventDefault?(): void;
}

interface WebStyle {
  userSelect?: string;
  webkitUserSelect?: string;
  cursor?: string;
}

interface WebTarget {
  addEventListener?(type: string, listener: (event: WebEvent) => void): void;
  removeEventListener?(type: string, listener: (event: WebEvent) => void): void;
}

interface DownloadAnchor {
  href: string;
  download: string;
  style?: { display?: string };
  click(): void;
}

interface DateInputElement {
  type?: string;
  value?: string;
  style?: { [key: string]: string | undefined };
  addEventListener?(type: string, listener: () => void): void;
  removeEventListener?(type: string, listener: () => void): void;
  showPicker?(): void;
  click?(): void;
  focus?(): void;
}

interface WebDocument extends WebTarget {
  body?: {
    style?: WebStyle;
    appendChild?(node: DownloadAnchor | DateInputElement): void;
    removeChild?(node: DownloadAnchor | DateInputElement): void;
  };
  createElement?(tag: string): DownloadAnchor | DateInputElement;
}

function webGlobals() {
  const global = globalThis as { document?: WebDocument; window?: WebTarget };
  return { document: global.document, window: global.window };
}

/** Follows a resize drag at the document level so it survives crossing list scroll views. */
export function trackPointerOnDocument(
  onMove: (clientX: number) => void,
  onEnd: () => void,
) {
  if (Platform.OS !== "web") return () => {};
  const { document, window } = webGlobals();
  if (document?.addEventListener === undefined || document.removeEventListener === undefined) {
    return () => {};
  }
  const bodyStyle = document.body?.style;
  const previous = {
    userSelect: bodyStyle?.userSelect,
    webkitUserSelect: bodyStyle?.webkitUserSelect,
    cursor: bodyStyle?.cursor,
  };
  if (bodyStyle !== undefined) {
    bodyStyle.userSelect = "none";
    bodyStyle.webkitUserSelect = "none";
    bodyStyle.cursor = "col-resize";
  }
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    if (bodyStyle !== undefined) {
      if (previous.userSelect !== undefined) bodyStyle.userSelect = previous.userSelect;
      if (previous.webkitUserSelect !== undefined) bodyStyle.webkitUserSelect = previous.webkitUserSelect;
      if (previous.cursor !== undefined) bodyStyle.cursor = previous.cursor;
    }
    document.removeEventListener?.("pointermove", move);
    document.removeEventListener?.("pointerup", end);
    document.removeEventListener?.("pointercancel", end);
    window?.removeEventListener?.("blur", end);
    onEnd();
  };
  const move = (event: WebEvent) => {
    if (event.clientX !== undefined) onMove(event.clientX);
  };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", end);
  document.addEventListener("pointercancel", end);
  window?.addEventListener?.("blur", end);
  return end;
}

/** Saves a base64 payload through a temporary anchor on the web renderer. */
export function downloadBase64File(
  payload: { readonly mimeType: string; readonly content: string },
  filename: string,
) {
  if (Platform.OS !== "web") return false;
  const document = (globalThis as { document?: WebDocument }).document;
  const body = document?.body;
  const createElement = document?.createElement;
  const appendChild = body?.appendChild;
  const removeChild = body?.removeChild;
  if (
    createElement === undefined ||
    body === undefined ||
    appendChild === undefined ||
    removeChild === undefined
  ) {
    return false;
  }
  const anchor = createElement("a") as DownloadAnchor;
  anchor.href = `data:${payload.mimeType};base64,${payload.content}`;
  anchor.download = filename;
  if (anchor.style !== undefined) anchor.style.display = "none";
  appendChild.call(body, anchor);
  anchor.click();
  removeChild.call(body, anchor);
  return true;
}

/** Closes a popover when a pointer goes down outside its wrapper on the web renderer. */
export function listenForOutsidePress(
  ref: { readonly current: WebElementNode | null },
  onOutside: () => void,
) {
  if (Platform.OS !== "web") return () => {};
  const { document } = webGlobals();
  if (document?.addEventListener === undefined || document.removeEventListener === undefined) {
    return () => {};
  }
  const onPointerDown = (event: WebEvent) => {
    const node = ref.current;
    if (node?.contains === undefined) return;
    if (node.contains(event.target)) return;
    onOutside();
  };
  document.addEventListener("pointerdown", onPointerDown);
  return () => document.removeEventListener?.("pointerdown", onPointerDown);
}

/** Opens the browser's native date picker and writes the chosen yyyy-mm-dd value. */
export function openNativeDatePicker(initialValue: string, onPick: (value: string) => void) {
  if (Platform.OS !== "web") return false;
  const { document } = webGlobals();
  const body = document?.body;
  const createElement = document?.createElement;
  if (
    createElement === undefined ||
    body === undefined ||
    body.appendChild === undefined ||
    body.removeChild === undefined
  ) {
    return false;
  }
  const input = createElement("input") as DateInputElement;
  input.type = "date";
  if (/^\d{4}-\d{2}-\d{2}$/.test(initialValue)) input.value = initialValue;
  const style = input.style;
  if (style !== undefined) {
    style.position = "fixed";
    style.left = "0";
    style.top = "0";
    style.width = "1px";
    style.height = "1px";
    style.opacity = "0";
    style.pointerEvents = "none";
  }
  let done = false;
  const cleanup = () => {
    if (done) return;
    done = true;
    input.removeEventListener?.("change", onChange);
    input.removeEventListener?.("blur", cleanup);
    body.removeChild?.(input);
  };
  const onChange = () => {
    const value = input.value ?? "";
    cleanup();
    onPick(value);
  };
  input.addEventListener?.("change", onChange);
  input.addEventListener?.("blur", cleanup);
  body.appendChild?.(input);
  try {
    if (input.showPicker !== undefined) {
      input.showPicker();
      return true;
    }
    input.focus?.();
    input.click?.();
    return true;
  } catch {
    try {
      input.focus?.();
      input.click?.();
      return true;
    } catch {
      cleanup();
      return false;
    }
  }
}

/** Closes the panel on Escape on the web renderer. */
export function listenForEscape(onEscape: () => void) {
  if (Platform.OS !== "web") return () => {};
  const { document, window } = webGlobals();
  const target: WebTarget | undefined =
    document?.addEventListener !== undefined ? document : window;
  if (target?.addEventListener === undefined || target.removeEventListener === undefined) {
    return () => {};
  }
  const onKeyDown = (event: WebEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault?.();
    onEscape();
  };
  target.addEventListener("keydown", onKeyDown);
  return () => target.removeEventListener?.("keydown", onKeyDown);
}

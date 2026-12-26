import { Platform } from "react-native";

interface WebEvent {
  readonly clientX?: number;
  readonly key?: string;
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

interface WebDocument extends WebTarget {
  body?: {
    style?: WebStyle;
    appendChild?(node: DownloadAnchor): void;
    removeChild?(node: DownloadAnchor): void;
  };
  createElement?(tag: string): DownloadAnchor;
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
  const anchor = createElement("a");
  anchor.href = `data:${payload.mimeType};base64,${payload.content}`;
  anchor.download = filename;
  if (anchor.style !== undefined) anchor.style.display = "none";
  appendChild.call(body, anchor);
  anchor.click();
  removeChild.call(body, anchor);
  return true;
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

import { copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useCallback } from "react";

export function useCopyRef() {
  const toast = useToast();
  return useCallback(
    (ref: string) => {
      void copyText(ref).then(
        () => toast.show(`Copied ${ref}`, { variant: "success" }),
        () => toast.error("Could not copy task ref"),
      );
    },
    [toast],
  );
}

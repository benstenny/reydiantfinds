"use client";

import { useEffect, useRef, useState } from "react";
import { groupClass, secondaryButtonClass } from "@/components/ui/styles";
import { resetShopBackground, shopBackgroundUrl, uploadShopBackground } from "@/lib/photos/background-store";

type State = { kind: "loading" } | { kind: "ready"; url: string | null; custom: boolean } | { kind: "saving" };

/**
 * Settings > Photo background: the picture "Auto adjust" puts her items on. She can choose her own
 * (saved for every device) or go back to the original. Applies to photos edited from now on.
 */
export function PhotoBackgroundSetting() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [problem, setProblem] = useState<string | null>(null);

  const refresh = () => shopBackgroundUrl().then((r) => setState({ kind: "ready", ...r }));
  useEffect(() => void refresh(), []);

  async function change(run: () => Promise<void>) {
    setState({ kind: "saving" });
    setProblem(null);
    try {
      await run();
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "That didn't work. Try once more.");
    }
    await refresh();
  }

  function pick(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = "";
    if (file) void change(() => uploadShopBackground(file));
  }

  const busy = state.kind !== "ready";

  return (
    <div className={`${groupClass} flex items-center gap-4 p-4`}>
      <div className="aspect-[4/5] w-24 shrink-0 overflow-hidden rounded-control bg-surface-muted">
        {state.kind === "ready" && state.url && (
          // eslint-disable-next-line @next/next/no-img-element -- a signed URL or the public original, no optimisation needed
          <img src={state.url} alt="The photo background" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="text-[15px] text-muted">
          {state.kind === "saving"
            ? "Saving…"
            : state.kind === "ready" && state.custom
              ? "Your own background. Auto adjust puts items on it."
              : "The original background. Auto adjust puts items on it."}
        </p>
        <input ref={inputRef} type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className={secondaryButtonClass}>
          Choose new background
        </button>
        {state.kind === "ready" && state.custom && (
          <button type="button" onClick={() => change(resetShopBackground)} className="min-h-touch text-[15px] font-medium text-muted">
            Use the original
          </button>
        )}
        {problem && (
          <p role="alert" className="text-[13px] font-medium text-danger">
            {problem}
          </p>
        )}
      </div>
    </div>
  );
}

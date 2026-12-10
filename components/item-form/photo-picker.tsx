"use client";

import { useEffect, useRef, useState } from "react";
import { CameraIcon } from "@/components/icons";
import { PhotoEditor } from "@/components/photos/photo-editor";
import { uploadItemPhoto } from "@/lib/photo-upload";

type Props = {
  /** Hidden input name that carries the uploaded photo's storage path. */
  name: string;
  /** Shown on the tile: "Front", "Back", "Styled". */
  label: string;
  initialPath: string | null;
  initialUrl: string | null;
  error?: string;
  onUploadingChange: (name: string, uploading: boolean) => void;
  /** The listing photo: picking opens the photo editor (shop background), and it has an Edit button. */
  editable?: boolean;
  /** Listing photo: start the editor from another tile's photo (the front), without retaking it. */
  copyFrom?: { label: string; url: string | null };
  /** Tells the form the photo now showing (blob: or signed URL), e.g. so the listing tile can copy the front. */
  onPreviewChange?: (url: string | null) => void;
};

type State =
  | { kind: "empty" }
  | { kind: "uploading"; previewUrl: string }
  | { kind: "ready"; path: string; previewUrl: string }
  | { kind: "failed"; message: string };

/**
 * One photo tile. Picking a photo shrinks it and uploads it straight away, so saving the item
 * doesn't wait. The listing tile (`editable`) opens the photo editor first: remove the background
 * with Copy Subject and place the item on the shop background. The phone offers camera or camera
 * roll (no `capture` attribute on purpose). Tap a filled tile to retake.
 */
export function PhotoPicker({
  name,
  label,
  initialPath,
  initialUrl,
  error,
  onUploadingChange,
  editable = false,
  copyFrom,
  onPreviewChange,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<File | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [editProblem, setEditProblem] = useState<string | null>(null);
  const [state, setState] = useState<State>(
    initialPath && initialUrl ? { kind: "ready", path: initialPath, previewUrl: initialUrl } : { kind: "empty" },
  );

  useEffect(() => onUploadingChange(name, state.kind === "uploading"), [name, state.kind, onUploadingChange]);

  // Free local preview URLs when they're replaced.
  useEffect(() => {
    const url = "previewUrl" in state ? state.previewUrl : null;
    return () => {
      if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
    };
  }, [state]);

  const preview = "previewUrl" in state ? state.previewUrl : null;
  useEffect(() => onPreviewChange?.(preview), [preview, onPreviewChange]);

  /** Inventory tiles upload straight away; the listing tile opens the editor first (cancel keeps the tile as it was). */
  function pickFile(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;
    if (editable) setEditing(file);
    else void upload(file);
  }

  async function upload(file: File) {
    const previewUrl = URL.createObjectURL(file);
    setState({ kind: "uploading", previewUrl });
    try {
      const { path } = await uploadItemPhoto(file);
      // Fresh object URL: the previous one is revoked by the effect cleanup.
      setState({ kind: "ready", path, previewUrl: URL.createObjectURL(file) });
    } catch (err) {
      setState({ kind: "failed", message: err instanceof Error ? err.message : "The photo didn't upload." });
    }
  }

  /** Opens the editor on a photo by URL: the one in this tile, or the front photo. */
  async function editFrom(url: string) {
    setLoadingEdit(true);
    setEditProblem(null);
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("not found");
      const blob = await response.blob();
      setEditing(new File([blob], `${label.toLowerCase()}.jpg`, { type: blob.type || "image/jpeg" }));
    } catch {
      setEditProblem("Couldn't open that photo. Check your connection and try again.");
    } finally {
      setLoadingEdit(false);
    }
  }

  const message = state.kind === "failed" ? state.message : error;
  const inputId = `${name}-file`;

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <input type="hidden" name={name} value={state.kind === "ready" ? state.path : ""} />
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => pickFile(e.target.files?.[0])}
      />

      {editing && (
        <PhotoEditor
          file={editing}
          label={label}
          onCancel={() => setEditing(null)}
          onUse={(file) => {
            setEditing(null);
            void upload(file);
          }}
        />
      )}

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={`relative flex aspect-[4/5] w-full items-center justify-center overflow-hidden rounded-card transition-transform duration-150 ease-out-expo active:scale-[0.97] ${
          preview
            ? "bg-surface-muted"
            : "border-2 border-dashed border-ink-lilac-glow/60 bg-surface-muted text-ink-lilac hover:border-ink-lilac-glow"
        }`}
        aria-label={preview ? `Retake ${label.toLowerCase()} photo` : `Add ${label.toLowerCase()} photo`}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- blob: and signed URLs, no optimisation needed
          <img src={preview} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-1.5">
            <CameraIcon size={26} />
            <span className="text-[15px] font-semibold">{label}</span>
          </span>
        )}
        {state.kind === "uploading" && (
          <span className="absolute inset-x-1.5 bottom-1.5 rounded-[8px] bg-bar-glass py-1 text-center text-[13px] font-semibold text-text backdrop-blur-md">
            Uploading…
          </span>
        )}
        {state.kind === "ready" && (
          <span className="absolute bottom-1.5 left-1.5 rounded-[8px] bg-bar-glass px-2 py-0.5 text-[13px] font-semibold text-text backdrop-blur-md">
            {label}
          </span>
        )}
      </button>

      {editable && state.kind !== "ready" && state.kind !== "uploading" && copyFrom?.url && (
        <button
          type="button"
          onClick={() => editFrom(copyFrom.url!)}
          disabled={loadingEdit}
          className="min-h-touch text-[15px] font-semibold text-ink-violet"
        >
          {loadingEdit ? "Opening…" : `From ${copyFrom.label.toLowerCase()} photo`}
        </button>
      )}

      {state.kind === "ready" && (
        <div className="flex justify-between gap-1">
          {editable && (
            <button
              type="button"
              onClick={() => editFrom(state.previewUrl)}
              disabled={loadingEdit}
              className="min-h-touch flex-1 text-[15px] font-semibold text-ink-violet"
              aria-label={`Edit ${label.toLowerCase()} photo: put it on the shop background`}
            >
              {loadingEdit ? "Opening…" : "Edit"}
            </button>
          )}
          <button
            type="button"
            onClick={() => setState({ kind: "empty" })}
            className="min-h-touch flex-1 text-[15px] font-medium text-muted"
          >
            Remove
          </button>
        </div>
      )}

      {(message || editProblem) && (
        <p className="text-[13px] font-medium text-danger" role="alert">
          {message ?? editProblem}
        </p>
      )}
    </div>
  );
}

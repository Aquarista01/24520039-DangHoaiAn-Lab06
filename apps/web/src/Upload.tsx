import { useRef, useState, useEffect, useId, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { imageHeader } from "../../../packages/image-header";
import { mediaSchema } from "../../../packages/contracts";
import type { Session } from "./auth";
import { upload } from "./uploadClient";

export function ImageUpload({
  busy,
  onError,
}: {
  busy: boolean;
  onError: (s: string) => void;
}) {
  const [preview, set] = useState("");
  const id = useId();
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  return (
    <>
      <label htmlFor={id}>Image · JPEG, PNG or WEBP up to 5 MB</label>
      <input
        type="file"
        id={id}
        name="image"
        accept="image/jpeg,image/png,image/webp"
        required
        disabled={busy}
        onChange={async (e) => {
          const input = e.currentTarget;
          const file = input.files?.[0];
          set("");
          onError("");
          if (!file) return;
          if (
            !mediaSchema.safeParse({
              mimeType: file.type,
              size: file.size,
              fileName: file.name,
            }).success
          ) {
            e.currentTarget.value = "";
            onError("Choose a JPEG, PNG or WEBP up to 5 MB.");
            return;
          }
          try {
            const first = new Uint8Array(await file.slice(0, 16).arrayBuffer());
            if (!input.isConnected || input.files?.[0] !== file) return;
            if (imageHeader(first) !== file.type) throw Error();
            set(URL.createObjectURL(file));
          } catch {
            if (input.files?.[0] === file) {
              input.value = "";
              onError(
                "The image contents do not match the selected file type.",
              );
            }
          }
        }}
      />
      {preview && <img alt="Selected evidence preview" src={preview} />}
    </>
  );
}
export function EvidenceUploadForm({
  onPost,
  session,
}: {
  session: Session | null;
  onPost: (raw: unknown) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const active = useRef<AbortController | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, set] = useState(0);
  const [success, done] = useState(false);
  const id = useId();
  useEffect(() => () => active.current?.abort(), []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!session || active.current) return;
    const data = new FormData(e.currentTarget);
    const file = data.get("image");
    const caption = String(data.get("caption")).trim();
    if (!(file instanceof File) || !caption)
      return setError("Add a caption and image.");
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    set(0);
    try {
      const post = await upload(
        file,
        caption,
        await session.token(),
        controller.signal,
        set,
      );
      onPost(post);
      done(true);
    } catch (err) {
      setError(
        controller.signal.aborted
          ? "Upload cancelled."
          : err instanceof Error && err.name === "Error"
            ? err.message
            : "Check your connection and try again.",
      );
    } finally {
      active.current = null;
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="primary"
        onClick={() => {
          done(false);
          setError("");
          ref.current?.showModal();
        }}
      >
        <Plus />
        Add evidence
      </button>
      <dialog
        aria-labelledby={id}
        ref={ref}
        onCancel={(e) => {
          if (busy) {
            e.preventDefault();
            active.current?.abort();
          }
        }}
      >
        <button
          className="close"
          disabled={busy}
          aria-label="Close upload"
          onClick={() => ref.current?.close()}
        >
          <X />
        </button>
        <h2 id={id}>Add evidence</h2>
        {!session ? (
          <p>Sign in or create an account to add evidence.</p>
        ) : success ? (
          <p role="status">Evidence published.</p>
        ) : (
          <form onSubmit={submit}>
            <label htmlFor={id + "caption"}>Caption</label>
            <textarea
              id={id + "caption"}
              name="caption"
              placeholder="Describe the frame and timestamp"
              maxLength={600}
              disabled={busy}
              required
            />
            <ImageUpload busy={busy} onError={setError} />
            {busy && (
              <>
                <progress
                  aria-label="Upload progress"
                  value={progress}
                  max="100"
                />
                <button type="button" onClick={() => active.current?.abort()}>
                  Cancel upload
                </button>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} className="primary">
              {busy ? "Uploading " + progress + "%" : "Publish evidence"}
            </button>
          </form>
        )}
      </dialog>
    </>
  );
}

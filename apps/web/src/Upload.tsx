import { useRef } from "react";
import { Plus, X } from "lucide-react";
export function EvidenceUploadForm({
  onPost,
}: {
  onPost: (raw: unknown) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="primary" onClick={() => ref.current?.showModal()}>
        <Plus />
        Add evidence
      </button>
      <dialog aria-label="Add evidence" ref={ref}>
        <button
          className="close"
          aria-label="Close upload"
          onClick={() => ref.current?.close()}
        >
          <X />
        </button>
        <h2>Add evidence</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            onPost({
              _id: crypto.randomUUID(),
              username: "Guest",
              authorUid: "draft",
              mediaUrl: location.origin + "/stage.jpg",
              caption: form.get("caption"),
              createdAt: new Date().toISOString(),
            });
            ref.current?.close();
          }}
        >
          <label>
            Caption
            <textarea name="caption" maxLength={600} required />
          </label>
          <button>Preview sample post</button>
        </form>
      </dialog>
    </>
  );
}

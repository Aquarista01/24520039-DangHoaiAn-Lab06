import { useState, useEffect } from "react";
import { Heart, ShieldCheck, Share2, Bookmark, BadgeCheck } from "lucide-react";
import type { Post } from "../../../packages/contracts";
export interface PostProps {
  post: Post;
  saved: string[];
  toggleSave: (id: string) => void;
}
export function useList(key: string): [string[], (id: string) => void] {
  const [list, set] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem(key) || "[]"),
  );
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(list));
  }, [key, list]);
  return [
    list,
    (id) =>
      set((prev) =>
        prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
      ),
  ];
}
function EvidencePostCard({ post: p, saved, toggleSave }: PostProps) {
  const [likes, like] = useList("like-" + p._id);
  const [votes, vote] = useList("vote-" + p._id);
  const [notice, set] = useState("");
  const id = p._id;
  useEffect(() => {
    if (location.hash === "#" + id)
      document.getElementById(id)?.scrollIntoView();
  }, [id]);
  async function share() {
    const url = location.origin + location.pathname + "#" + id;
    try {
      await navigator.clipboard.writeText(url);
      set("Link copied");
    } catch {
      set(url);
    }
  }
  return (
    <article id={id}>
      <header>
        <span className="avatar">{p.username.slice(0, 2).toUpperCase()}</span>
        <div>
          <strong>{p.username}</strong>
          <time dateTime={p.createdAt}>
            {new Date(p.createdAt).toLocaleString("en-GB", {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </time>
        </div>
        {p.verified && (
          <span className="badge" aria-label="Moderator verified">
            <BadgeCheck />
            Moderator verified
          </span>
        )}
        <button
          className="save"
          aria-label={"Save post by " + p.username}
          aria-pressed={saved.includes(id)}
          onClick={() => toggleSave(id)}
        >
          <Bookmark />
        </button>
      </header>
      <p>{p.caption}</p>
      <img className="photo" src={p.mediaUrl} alt={p.alt || p.caption} />
      <footer>
        <button aria-pressed={likes.includes(id)} onClick={() => like(id)}>
          <Heart />
          Like{likes.includes(id) ? " 1" : ""}
        </button>
        <button
          aria-pressed={votes.includes(id)}
          onClick={() => {
            vote(id);
            set(
              votes.includes(id)
                ? "Your vote was removed."
                : "Your verification vote was saved on this device.",
            );
          }}
        >
          <ShieldCheck />
          Verify
        </button>
        <button onClick={share}>
          <Share2 />
          Share
        </button>
      </footer>
      {notice && <small role="status">{notice}</small>}
    </article>
  );
}
export function PostStream({
  posts,
  saved,
  toggleSave,
}: { posts: Post[] } & Omit<PostProps, "post">) {
  return posts.length ? (
    <>
      {posts.map((post) => (
        <EvidencePostCard key={post._id} {...{ post, saved, toggleSave }} />
      ))}
    </>
  ) : (
    <p role="status">No posts match this view.</p>
  );
}

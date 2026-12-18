import { useCallback, useEffect, useState } from "react";
import Pusher from "pusher-js";
import { PostSchema, type Post } from "../../../packages/contracts";
import { cloud } from "./auth";

export function prepend(posts: Post[], raw: unknown) {
  const event = PostSchema.safeParse(raw);
  return !event.success || posts.some((p) => p._id === event.data._id)
    ? posts
    : [event.data, ...posts];
}
export function subscribe(client: Pusher, receive: (raw: unknown) => void) {
  const channel = client.subscribe("posts");
  channel.bind("inserted", receive);
  return () => {
    channel.unbind_all();
    client.unsubscribe("posts");
    client.disconnect();
  };
}
export function usePusherDelta(receive: (raw: unknown) => void) {
  useEffect(() => {
    if (!cloud) {
      const stream = new EventSource("/api/local/events");
      stream.onmessage = (e) => {
        try {
          receive(JSON.parse(e.data));
        } catch {
          return;
        }
      };
      return () => stream.close();
    }
    return subscribe(
      new Pusher(import.meta.env.VITE_PUSHER_KEY, {
        cluster: import.meta.env.VITE_PUSHER_CLUSTER,
      }),
      receive,
    );
  }, [receive]);
}

export function useSocialFeed() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [attempt, retry] = useState(0);
  const receive = useCallback(
    (raw: unknown) => setPosts((prev) => prepend(prev, raw)),
    [],
  );
  usePusherDelta(receive);
  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    async function load() {
      await Promise.resolve();
      if (controller.signal.aborted) return;
      const res = await fetch("/api/v2/posts", {
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(10000),
        ]),
      });
      if (!res.ok) throw Error("Feed unavailable");
      const initial = PostSchema.array().parse(await res.json());
      if (!controller.signal.aborted) {
        setPosts((prev) => [
          ...new Map([...prev, ...initial].map((p) => [p._id, p])).values(),
        ]);
        setStatus("ready");
      }
    }
    load().catch(() => {
      if (!controller.signal.aborted) setStatus("error");
    });
    return () => controller.abort();
  }, [attempt]);
  return { posts, receive, status, retry: () => retry((n) => n + 1) };
}

import { it, expect, vi } from "vitest";
import type Pusher from "pusher-js";
import { prepend, subscribe } from "../apps/web/src/feed";
import { credentials } from "../apps/web/src/auth";
it("checks auth payloads before submission", () => {
  expect(
    credentials.safeParse({ email: "oops", password: "short" }).success,
  ).toBe(false);
});
it("drops malformed events and deduplicates concurrent echoes", () => {
  const p = {
    _id: "1",
    authorUid: "u",
    username: "u",
    caption: "frame",
    mediaUrl: "https://example.org/photo",
    createdAt: new Date().toISOString(),
  };
  const posts = prepend([], p);
  expect(posts).toHaveLength(1);
  expect(prepend(posts, p)).toBe(posts);
  expect(
    prepend(posts, { ...p, _id: "2", mediaUrl: "javascript:void(0)" }),
  ).toBe(posts);
  expect(prepend(posts, { ...p, _id: "2" })[0]._id).toBe("2");
});
it("tears down the exact Pusher subscription", () => {
  const channel = { bind: vi.fn(), unbind_all: vi.fn() };
  const client = {
    subscribe: () => channel,
    unsubscribe: vi.fn(),
    disconnect: vi.fn(),
  };
  const receive = vi.fn();
  subscribe(client as unknown as Pusher, receive)();
  expect(channel.bind).toHaveBeenCalledWith("inserted", receive);
  expect(channel.unbind_all).toHaveBeenCalledOnce();
  expect(client.unsubscribe).toHaveBeenCalledWith("posts");
  expect(client.disconnect).toHaveBeenCalledOnce();
});
it("accepts HTTP loopback assets in the local preview", () => {
  expect(
    prepend([], {
      _id: "1",
      authorUid: "u",
      username: "u",
      caption: "local",
      mediaUrl: "http://127.0.0.1:5173/stage.jpg",
      createdAt: new Date().toISOString(),
    }),
  ).toHaveLength(1);
});

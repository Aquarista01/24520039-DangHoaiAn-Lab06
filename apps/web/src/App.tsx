import { useState } from "react";
import {
  Search,
  Layers,
  Bookmark,
  BadgeCheck,
  Shield,
  Clock3,
  Radio,
  ImagePlus,
} from "lucide-react";
import { Auth, useSession } from "./Account";
import { StoriesStrip } from "./Stories";
import { PostStream, useList } from "./Posts";
import { useSocialFeed } from "./feed";
import { EvidenceUploadForm } from "./Upload";
import "@fontsource-variable/inter";
import "./style.css";

const views = [
  { name: "All posts", icon: Layers },
  { name: "Verified", icon: BadgeCheck },
  { name: "Saved", icon: Bookmark },
];
export function App() {
  const session = useSession();
  const { posts, receive, status, retry } = useSocialFeed();
  const [view, select] = useState(0);
  const [search, set] = useState("");
  const [saved, toggleSave] = useList("saved");
  const visible = posts.filter(
    (p) =>
      (!view || (view === 1 ? p.verified : saved.includes(p._id))) &&
      (p.username + " " + p.caption)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <a href="#posts" className="skip">
        Skip to posts
      </a>
      <div className="bar">
        <div>
          <a href="/" className="brand">
            <img src="/mark.svg" alt="" />
            Replay
          </a>
          <label className="search">
            <Search />
            <input
              name="search"
              type="search"
              aria-label="Search evidence"
              placeholder="Search evidence or contributors"
              value={search}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <Auth session={session} />
        </div>
      </div>
      <main>
        <div className="feed">
          <div className="title">
            <div>
              <span className="eyebrow">
                <Radio />
                Match room · Simulation
              </span>
              <h1>Evidence feed</h1>
            </div>
            <EvidenceUploadForm
              session={session}
              onPost={(raw) => {
                receive(raw);
                set("");
                select(0);
              }}
            />
          </div>
          <StoriesStrip />
          <nav aria-label="Filter posts" id="posts">
            {views.map(({ name, icon: Icon }, i) => (
              <button
                key={name}
                aria-pressed={view === i}
                onClick={() => select(i)}
              >
                <Icon />
                {name}
              </button>
            ))}
          </nav>
          {status === "error" ? (
            <div role="alert">
              Could not load the feed. <button onClick={retry}>Retry</button>
            </div>
          ) : status === "loading" ? (
            <p role="status">Loading evidence…</p>
          ) : (
            <PostStream posts={visible} {...{ saved, toggleSave }} />
          )}
        </div>
        <aside>
          <section className="room">
            <span className="eyebrow">
              <Shield />
              Community dossier
            </span>
            <h2>#JusticeForHimassTanVuu</h2>
            <p>
              Match footage and camera angles collected for community review.
            </p>
            <strong className="demo">Simulated data</strong>
            <p>
              Fictional examples for practice. No claims about real players.
            </p>
          </section>
          <section>
            <h2>
              <Clock3 />
              Match timeline
            </h2>
            <ol>
              {[
                "Arena opens",
                "Player view connected",
                "Hand cam synced",
                "Final ceremony",
              ].map((s, i) => (
                <li key={s}>
                  <small>{["00:00", "04:15", "12:08", "24:30"][i]}</small>
                  {s}
                </li>
              ))}
            </ol>
          </section>
          <section>
            <h2>
              <ImagePlus />
              Posting guide
            </h2>
            <p>
              Include the source and match time. Describe only what you see.
              Keep personal information private.
            </p>
            <p>
              Likes, votes and saves stay on this device. Only moderators can
              award a badge.
            </p>
          </section>
        </aside>
      </main>
    </>
  );
}

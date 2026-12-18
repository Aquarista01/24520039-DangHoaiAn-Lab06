import { useRef } from "react";
import { X, ScanLine, Headphones, Keyboard, Trophy } from "lucide-react";
const stories = [
  {
    title: "Arena view",
    time: "00:00",
    pic: "stage",
    icon: ScanLine,
    body: "The opening panorama gives us a shared reference point for the arena clock.",
  },
  {
    title: "Player POV",
    time: "04:15",
    pic: "player",
    icon: Headphones,
    body: "The player camera is offset from the stage clock. Compare the countdown before aligning frames.",
  },
  {
    title: "Hand cam",
    time: "12:08",
    pic: "keys",
    icon: Keyboard,
    body: "Use this camera angle to check which part of the keyboard is in frame. The image alone cannot establish intent.",
  },
  {
    title: "Finals recap",
    time: "24:30",
    pic: "cup",
    icon: Trophy,
    body: "The awards ceremony closes the practice timeline. Keep original frames and label any crops.",
  },
];
export interface StoryProps {
  story: (typeof stories)[number];
}
function Story({ story: s }: StoryProps) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className="story"
        onClick={() => ref.current?.showModal()}
        style={{
          backgroundImage:
            "linear-gradient(transparent 20%,#080813ee),url(/" +
            s.pic +
            ".jpg)",
        }}
      >
        <s.icon />
        <strong>{s.title}</strong>
        <small>{s.time}</small>
      </button>
      <dialog ref={ref} aria-label={s.title}>
        <button
          className="close"
          aria-label="Close story"
          onClick={() => ref.current?.close()}
        >
          <X />
        </button>
        <h2>{s.title}</h2>
        <img src={"/" + s.pic + ".jpg"} alt={s.title} />
        <p>{s.time} · Simulated story</p>
        {s.body}
      </dialog>
    </>
  );
}
export function StoriesStrip() {
  return (
    <section aria-label="Match stories" className="stories">
      {stories.map((s) => (
        <Story story={s} key={s.pic} />
      ))}
    </section>
  );
}

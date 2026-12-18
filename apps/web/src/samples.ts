export function samples(origin: string) {
  return [
    [
      "Northstar",
      "Opening ceremony at 00:00. Use the center screen as a reference when matching timestamps across camera angles.",
      "stage",
      "A violet-lit arena with three chevrons over the stage",
    ],
    [
      "Frame Lab",
      "The hand camera includes the keyboard at 12:08. This crop leaves the display out of frame.",
      "keys",
      "A hand over a backlit keyboard",
    ],
    [
      "Blue Shift",
      "Player view at 04:15. Compare the broadcast clock before interpreting a delay.",
      "player",
      "An esports player wearing a headset",
    ],
  ].map(([username, caption, pic, alt], i) => ({
    _id: pic,
    authorUid: pic,
    username,
    caption,
    mediaUrl: origin + "/" + pic + ".jpg",
    alt,
    verified: i === 0,
    createdAt: new Date(Date.now() - 60000 * (i + 1) * 12).toISOString(),
  }));
}

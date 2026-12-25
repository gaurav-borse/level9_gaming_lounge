export const MESSAGE_TYPES = ["started", "invoice", "booked"] as const;
export type MessageType = (typeof MESSAGE_TYPES)[number];

export const TYPE_LABEL: Record<MessageType, string> = {
  started: "Welcome and session details",
  invoice: "Invoice",
  booked: "Slot confirmation",
};

/** What the tray says staff are about to do, e.g. "Send welcome and session details on WhatsApp". */
export const TRAY_ACTION: Record<MessageType, string> = {
  started: "Send welcome and session details on WhatsApp",
  invoice: "Send invoice on WhatsApp",
  booked: "Send slot confirmation on WhatsApp",
};

/** Used whenever a lounge hasn't written its own. {words} in braces are filled in per message. */
export const DEFAULT_TEMPLATES: Record<MessageType, string> = {
  started: "Hi {name}, welcome to {lounge}! You're on {station} ({zone}). Started {start} · {mode} · {rate} · {end}.",
  invoice: "Hi {name}, thanks for visiting {lounge}!\n{invoice}\n{items}\nTotal: {total}\nSee you again soon.",
  // Lines starting with > are shown as a quote by WhatsApp. A line whose {word} comes out empty (no advance) is dropped.
  booked:
    "Your slot is confirmed at {lounge}! 🎮\n\nName: {name}\nContact no.: {phone}\n\n> 📅 Date: {date}\n> ⏰ Time: {time}\n> 🕹️ Game station: {station}\n{advance}\n> ⏳ Please reach 5 minutes before your slot starts so you don't lose any game time.\n> 🍔 Outside food and drinks are not permitted. Beverages, snacks, sandwiches and coffee are available at the lounge.\n\nTo change or cancel your slot, call {contact}.\n> 📍 {address}",
};

export const PLACEHOLDERS: Record<MessageType, string[]> = {
  started: ["name", "lounge", "station", "zone", "start", "mode", "rate", "end"],
  invoice: ["name", "lounge", "invoice", "items", "total"],
  booked: ["name", "phone", "lounge", "date", "time", "station", "advance", "contact", "address"],
};

/**
 * Replaces {word} with its value. A word that isn't known is left as typed, so a typo is visible.
 * A line that had text in the template but is empty after filling (an optional {advance}) is dropped, so no blank gap is left.
 */
export function fill(template: string, vars: Record<string, string>): string {
  return template
    .split("\n")
    .flatMap((line) => {
      const out = line.replace(/\{(\w+)\}/g, (m, k: string) => (Object.hasOwn(vars, k) ? vars[k] : m));
      return line.trim() !== "" && out.trim() === "" ? [] : [out];
    })
    .join("\n");
}

/** The {words} in a typed wording that this message does not fill in (a typo such as {nme}), each once. fill() would send them to the customer as typed. */
export const unknownWords = (type: MessageType, text: string): string[] => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].filter((w) => !PLACEHOLDERS[type].includes(w));

/** An empty template means "use the standard one". */
export const compose = (type: MessageType, custom: string, vars: Record<string, string>): string =>
  fill(custom.trim() || DEFAULT_TEMPLATES[type], vars);

/**
 * What to store for a wording typed in Settings. The box starts filled with the standard text, so text that is still the standard
 * (browsers send line breaks as \r\n) is stored as empty: "standard", which keeps following any later improvement to it.
 */
export function tidyWording(type: MessageType, typed: string): string {
  const text = typed.replace(/\r\n?/g, "\n").trim();
  return text === DEFAULT_TEMPLATES[type].trim() ? "" : text;
}

/** phone is digits with country code (as stored). */
export const waLink = (phone: string, text: string): string => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;

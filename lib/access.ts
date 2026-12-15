// What the super admin (the owner login) can switch on for each person. Pure data and helpers: safe to import from screens.
// The floor itself (start, pause, extend, stop, take payment, counter sale, food on the tab, taking LESS than the total with a reason) is always allowed.
// Giving a page or a Settings tab gives EVERYTHING on it (Menu & stock includes the menu editor and stock-takes; Bills includes voiding and past bills).
// The few floor powers that belong to no page (cancel a session, big discounts, taking more than the total) are separate.
// Never grantable, owner only: Staff & access, Backups and Clear data. They are not in this list, so no stored row can ever open them.

export const GROUPS = [
  { id: "pages", label: "Pages", hint: "The whole page, with everything on it" },
  { id: "settings", label: "Settings tabs", hint: "Only the tabs you switch on appear for them" },
  { id: "actions", label: "Extra powers on the floor", hint: "Things only the owner can normally do while running the floor" },
] as const;
export type Group = (typeof GROUPS)[number]["id"];

export const PERMS = [
  { id: "bills", group: "pages", label: "Bills", hint: "View bills and invoices, mark a bill invalid, add past bills" },
  { id: "bookings", group: "pages", label: "Slot booking", hint: "View, add and cancel bookings" },
  { id: "customers", group: "pages", label: "Customers", hint: "View, add and edit customers" },
  { id: "stock", group: "pages", label: "Menu & stock", hint: "Add and edit menu items, restock, stock-take" },
  { id: "reports", group: "pages", label: "Reports", hint: "Takings, profit, expenses and investments" },
  { id: "settings.lounge", group: "settings", label: "Lounge", hint: "Name, logo, GST, UPI, alerts" },
  { id: "settings.zones", group: "settings", label: "Zones & stations", hint: "Add, rename or remove stations" },
  { id: "settings.rates", group: "settings", label: "Rates", hint: "Change prices" },
  { id: "settings.whatsapp", group: "settings", label: "WhatsApp", hint: "Message switches and wording" },
  { id: "settings.export", group: "settings", label: "Export", hint: "Download everything to Excel" },
  { id: "settings.activity", group: "settings", label: "Activity", hint: "Read the activity log" },
  { id: "session.cancel", group: "actions", label: "Cancel sessions", hint: "Close a session started by mistake" },
  { id: "discount.unlimited", group: "actions", label: "Discounts above the staff limit", hint: "Ignore the staff discount cap" },
  { id: "bill.raise", group: "actions", label: "Take more than the total", hint: "Raise the amount at payment" },
] as const;

export type Perm = (typeof PERMS)[number]["id"];

export const PERM_IDS: readonly Perm[] = PERMS.map((p) => p.id);

export const isPerm = (v: unknown): v is Perm => typeof v === "string" && (PERM_IDS as readonly string[]).includes(v);

/** The yes/no question every guard asks. */
export type Can = (perm: Perm) => boolean;

/** What the super admin may do (everything), and what a brand-new person may do beyond the floor (nothing). */
export const ALL: Can = () => true;
export const NONE: Can = () => false;

/** Keeps only real permissions, once each, in list order: unknown or stale names in storage are ignored. */
export const cleanPerms = (granted: Iterable<string>): Perm[] => {
  const have = new Set(granted);
  return PERM_IDS.filter((p) => have.has(p));
};

export const canOf = (perms: readonly Perm[]): Can => (p) => perms.includes(p);

/** The Settings link shows up for the super admin and for anyone given at least one Settings tab. */
export const canOpenSettings = (owner: boolean, perms: readonly Perm[]): boolean => owner || perms.some((p) => p.startsWith("settings."));

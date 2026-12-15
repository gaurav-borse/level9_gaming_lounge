const LABEL: Record<string, string> = {
  "session.start": "Started a session", "session.stop": "Stopped a session", "session.reopen": "Undid a stop", "session.extend": "Added time to a session", "session.controller": "Added a controller", "bill.create": "Took payment for a session", "bill.counter": "Made a counter sale", "bill.adjust": "Changed the amount taken on a bill", "login.fail": "Failed sign-in",
  "session.transfer": "Moved a session", "session.cancel": "Cancelled a session", "item.add": "Added a custom item to a tab", "item.remove": "Removed an item from a tab", "bill.void": "Marked a bill invalid", "bill.manual": "Added a bill by hand",
  "customer.update": "Edited a customer", "booking.create": "Booked a slot", "booking.cancel": "Cancelled a booking", "booking.called": "Called to confirm a booking", "stock.restock": "Added stock", "stock.adjust": "Set a stock count",
  "menu.category.create": "Added a menu category", "menu.category.update": "Renamed a menu category", "menu.category.delete": "Deleted a menu category",
  "menu.item.create": "Added a menu item", "menu.item.update": "Changed a menu item", "menu.item.delete": "Deleted a menu item",
  "zone.create": "Added a zone", "zone.update": "Changed a zone", "zone.remove": "Deleted a zone",
  "station.create": "Added a station", "station.update": "Changed a station", "station.remove": "Deleted a station",
  "rate.save": "Saved a price", "rate.remove": "Removed a price",
  "access.change": "Changed what someone can open or do", "staff.create": "Added a staff login", "staff.rename": "Renamed a person", "staff.pin_reset": "Changed a PIN", "staff.remove": "Removed a staff login",
  "settings.cafe": "Changed lounge settings", "settings.whatsapp": "Changed WhatsApp settings",
  "logo.upload": "Uploaded a logo", "logo.reset": "Changed the logo", "loginimage.upload": "Uploaded the sign-in picture", "loginimage.reset": "Reset the sign-in picture",
  "investment.add": "Added an investment", "investment.update": "Changed an investment", "investment.delete": "Removed an investment", "expense.add": "Added an expense", "expense.delete": "Removed an expense", export: "Exported to Excel",
  "data.clear": "Cleared all data", "backup.now": "Made a backup", "backup.download": "Downloaded a backup", "backup.folder": "Changed the backup folder", "backup.restore": "Restored a backup", "app.quit": "Stopped the app",
};

/** Plain words for an audit log action code; an unknown code is shown as it is. */
export const describeAction = (action: string): string => LABEL[action] ?? action;

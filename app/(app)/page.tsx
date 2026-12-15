import { requireUser } from "@/lib/session";
import { listBoard } from "@/lib/db/sessions";
import { listMenu } from "@/lib/db/menu";
import { getSettings } from "@/lib/db/settings";
import { Board } from "@/components/floor/Board";
import { BookingsStrip } from "@/components/floor/BookingsStrip";

export default async function FloorPage() {
  const me = await requireUser();
  const cafe = getSettings();
  return (
    <div className="space-y-4">
      <BookingsStrip now={new Date().getTime()} canOpen={me.perms.includes("bookings")} />
      <Board
        zones={listBoard()}
        menu={listMenu()}
        leadMin={Number(cafe["alert.leadMin"])}
        cafe={{ name: cafe["cafe.name"], upiId: cafe["cafe.upiId"] }}
        can={me.perms}
        userName={me.name}
      />
    </div>
  );
}

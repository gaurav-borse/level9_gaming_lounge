import { requireUser } from "@/lib/session";
import { listBoard } from "@/lib/db/sessions";
import { listPackages } from "@/lib/db/catalog";
import { listMenu } from "@/lib/db/menu";
import { todaySummary } from "@/lib/db/bills";
import { getSettings } from "@/lib/db/settings";
import { Board } from "@/components/floor/Board";

export default async function FloorPage() {
  const me = await requireUser();
  const cafe = getSettings();
  const startOfToday = new Date().setHours(0, 0, 0, 0); // the lounge's own local midnight
  return (
    <Board
      zones={listBoard()}
      packages={listPackages()}
      menu={listMenu()}
      leadMin={Number(cafe["alert.leadMin"])}
      cafe={{ name: cafe["cafe.name"], upiId: cafe["cafe.upiId"] }}
      role={me.role}
      userName={me.name}
      today={todaySummary(startOfToday)}
    />
  );
}

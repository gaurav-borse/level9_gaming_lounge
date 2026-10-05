import { requireUser } from "@/lib/session";
import { listBoard } from "@/lib/db/sessions";
import { listPackages } from "@/lib/db/catalog";
import { getSettings } from "@/lib/db/settings";
import { Board } from "@/components/floor/Board";

export default async function FloorPage() {
  const me = await requireUser();
  const cafe = getSettings();
  return (
    <Board
      zones={listBoard()}
      packages={listPackages()}
      leadMin={Number(cafe["alert.leadMin"])}
      cafe={{ name: cafe["cafe.name"], upiId: cafe["cafe.upiId"] }}
      role={me.role}
    />
  );
}

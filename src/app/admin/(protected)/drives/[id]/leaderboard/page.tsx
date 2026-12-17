import { getDrive } from "@/lib/admin-data";
import DriveHeader from "@/components/admin/DriveHeader";
import LeaderboardView from "@/components/admin/LeaderboardView";

export default async function LeaderboardPage({ params }: { params: Promise<{ id: string }> }) {
  const drive = await getDrive((await params).id);
  return (
    <div>
      <DriveHeader drive={drive} />
      <LeaderboardView driveId={drive.id} domains={drive.domains} />
    </div>
  );
}

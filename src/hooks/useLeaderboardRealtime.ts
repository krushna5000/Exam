import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

/**
 * Subscribes to attempts of one drive. A change is only a trigger: the caller refetches through the
 * authorised API. No polling. Returns whether the realtime channel is connected.
 */
export function useLeaderboardRealtime(driveId: string, refetch: () => void) {
  const [live, setLive] = useState(false);
  const cb = useRef(refetch);
  cb.current = refetch;

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout>;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let cancelled = false;
    const trigger = () => { clearTimeout(timer); timer = setTimeout(() => cb.current(), 500); };

    (async () => {
      // Make sure Realtime carries the admin's JWT so RLS lets the events through.
      const { data } = await supabase.auth.getSession();
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      if (cancelled) return;
      channel = supabase
        .channel(`leaderboard:${driveId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "attempts", filter: `drive_id=eq.${driveId}` }, trigger)
        .subscribe((status) => {
          setLive(status === "SUBSCRIBED");
          if (status === "SUBSCRIBED") cb.current(); // cover events missed while connecting
        });
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (channel) supabase.removeChannel(channel);
    };
  }, [driveId]);

  return live;
}

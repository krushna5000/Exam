import { useEffect, useState } from "react";

/** Recomputed from the absolute server deadline on every tick, so sleep/throttling cannot cause drift. */
export function useExamTimer(deadlineIso: string, offsetMs: number) {
  const calc = () => new Date(deadlineIso).getTime() - (Date.now() + offsetMs);
  const [remainingMs, setRemaining] = useState(calc);

  useEffect(() => {
    const tick = () => setRemaining(calc());
    tick();
    const id = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadlineIso, offsetMs]);

  return { remainingMs: Math.max(remainingMs, 0), expired: remainingMs <= 0 };
}

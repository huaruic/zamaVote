import { useEffect, useState } from "react";

/** Live countdown to a unix-seconds deadline. */
export function Countdown({ deadline }: { deadline: bigint }) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  const remaining = Number(deadline) - now;
  if (remaining <= 0) return <span>ended</span>;

  const h = Math.floor(remaining / 3600);
  const m = Math.floor((remaining % 3600) / 60);
  const s = remaining % 60;
  return (
    <span>
      {h > 0 ? `${h}h ` : ""}
      {m}m {s}s
    </span>
  );
}

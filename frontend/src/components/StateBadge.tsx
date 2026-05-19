import { PollState, STATE_LABELS } from "../config";

const palette: Record<number, string> = {
  [PollState.Setup]: "var(--color-muted)",
  [PollState.Open]: "var(--color-accent)",
  [PollState.Closed]: "#f59e0b",
  [PollState.Revealed]: "var(--color-good)",
};

/** Pill showing a poll's lifecycle state. */
export function StateBadge({ state }: { state: number }) {
  const color = palette[state] ?? "var(--color-muted)";
  return (
    <span
      className="mono text-xs px-2.5 py-1 rounded-full border shrink-0"
      style={{ color, borderColor: color }}
    >
      {STATE_LABELS[state] ?? "?"}
    </span>
  );
}

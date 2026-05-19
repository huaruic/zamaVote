import { useMemo, useState } from "react";
import { isAddress } from "viem";
import { PollState, SEPOLIA_CHAIN_ID } from "../config";
import { ZAMA_VOTE_POLL_ABI } from "../abi";
import type { PollData } from "../usePoll";
import { useTx, txErrorMessage } from "../useTx";

function shortAddr(a: string) {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

export function AdminPanel({ poll }: { poll: PollData }) {
  const tx = useTx(() => poll.refetch());
  // chainId pins every write to Sepolia — wagmi refuses to send on any other
  // network, so admin actions can never hit mainnet by mistake.
  const base = {
    address: poll.address,
    abi: ZAMA_VOTE_POLL_ABI,
    chainId: SEPOLIA_CHAIN_ID,
  } as const;

  const [voterRows, setVoterRows] = useState<string[]>([""]);
  const [minutes, setMinutes] = useState("60");
  const [includeSelf, setIncludeSelf] = useState(false);

  // De-duplicated valid addresses entered across the voter rows.
  const validVoters = useMemo(() => {
    const byKey = new Map<string, `0x${string}`>();
    for (const row of voterRows) {
      const t = row.trim();
      if (isAddress(t)) byKey.set(t.toLowerCase(), t);
    }
    return [...byKey.values()];
  }, [voterRows]);

  // Allowlist actually submitted: the entered voters plus the admin's own
  // address when "include myself" is ticked.
  const finalVoters = useMemo(() => {
    const byKey = new Map<string, `0x${string}`>();
    for (const v of validVoters) byKey.set(v.toLowerCase(), v);
    if (includeSelf) byKey.set(poll.admin.toLowerCase(), poll.admin);
    return [...byKey.values()];
  }, [validVoters, includeSelf, poll.admin]);

  const minutesNum = Number(minutes);
  const durationValid = Number.isFinite(minutesNum) && minutesNum > 0;

  function setVoterRow(i: number, value: string) {
    setVoterRows((prev) => prev.map((r, j) => (j === i ? value : r)));
  }
  function addVoterRow() {
    setVoterRows((prev) => [...prev, ""]);
  }
  function removeVoterRow(i: number) {
    setVoterRows((prev) => (prev.length > 1 ? prev.filter((_, j) => j !== i) : prev));
  }

  return (
    <section className="card p-6 mb-6">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--color-accent)] mb-4">
        Admin controls
      </h3>

      {poll.state === PollState.Setup && (
        <div className="flex flex-col gap-5">
          <div>
            <label className="text-sm font-medium">Voter allowlist</label>
            <p className="text-xs text-[var(--color-muted)] mt-0.5 mb-2">
              One wallet address per row. Only listed wallets can vote.
            </p>
            <div className="flex flex-col gap-2">
              {voterRows.map((row, i) => {
                const invalid = row.trim() !== "" && !isAddress(row.trim());
                return (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      className="field mono text-sm"
                      placeholder={`Voter ${i + 1} — 0x…`}
                      value={row}
                      onChange={(e) => setVoterRow(i, e.target.value)}
                      disabled={tx.busy}
                      style={invalid ? { borderColor: "var(--color-bad)" } : undefined}
                    />
                    <button
                      className="btn btn-ghost text-sm shrink-0"
                      disabled={tx.busy || voterRows.length <= 1}
                      onClick={() => removeVoterRow(i)}
                      aria-label={`Remove voter ${i + 1}`}
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between mt-2">
              <button
                className="btn btn-ghost text-sm"
                disabled={tx.busy}
                onClick={addVoterRow}
              >
                + Add voter
              </button>
              <span className="text-xs text-[var(--color-muted)]">
                {validVoters.length} valid address{validVoters.length === 1 ? "" : "es"}
              </span>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={includeSelf}
              onChange={(e) => setIncludeSelf(e.target.checked)}
            />
            Include myself as a voter
            <span className="mono text-xs text-[var(--color-muted)]">
              {shortAddr(poll.admin)}
            </span>
          </label>

          <div className="border-t border-[var(--color-edge)] pt-5">
            <label className="text-sm font-medium">Open poll</label>
            <p className="text-xs text-[var(--color-muted)] mt-0.5 mb-2">
              Registers the allowlist and starts voting in one transaction. The
              allowlist is frozen once open.
            </p>
            <div className="flex items-center gap-3">
              <input
                className="field w-28"
                type="number"
                min="1"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
              <span className="text-sm text-[var(--color-muted)]">minutes</span>
              <button
                className="btn btn-primary text-sm ml-auto"
                disabled={tx.busy || !durationValid || finalVoters.length === 0}
                onClick={() =>
                  tx.writeContract({
                    ...base,
                    functionName: "openPoll",
                    args: [finalVoters, BigInt(Math.floor(minutesNum * 60))],
                  })
                }
              >
                Open poll ({finalVoters.length} voter{finalVoters.length === 1 ? "" : "s"})
              </button>
            </div>
            {finalVoters.length === 0 && (
              <p className="text-xs mt-2" style={{ color: "var(--color-bad)" }}>
                Add at least one voter, or include yourself, before opening.
              </p>
            )}
          </div>
        </div>
      )}

      {poll.state === PollState.Open && (
        <div>
          <p className="text-sm text-[var(--color-muted)] mb-3">
            Voting is live. Closing early ends the window immediately.
          </p>
          <button
            className="btn btn-ghost text-sm"
            disabled={tx.busy}
            onClick={() => tx.writeContract({ ...base, functionName: "closeVoting" })}
          >
            Close voting now
          </button>
        </div>
      )}

      {poll.state === PollState.Closed && (
        <div>
          <p className="text-sm text-[var(--color-muted)] mb-3">
            Voting is closed. Reveal makes the encrypted tallies publicly decryptable.
          </p>
          <button
            className="btn btn-primary text-sm"
            disabled={tx.busy}
            onClick={() => tx.writeContract({ ...base, functionName: "reveal" })}
          >
            Reveal results
          </button>
        </div>
      )}

      {poll.state === PollState.Revealed && (
        <p className="text-sm text-[var(--color-good)]">
          Poll revealed — results are public below.
        </p>
      )}

      {tx.phase && (
        <p className="mono text-xs text-[var(--color-muted)] mt-4">{tx.phase}…</p>
      )}
      {tx.error && (
        <p className="text-xs mt-4" style={{ color: "var(--color-bad)" }}>
          {txErrorMessage(tx.error)}
        </p>
      )}
    </section>
  );
}

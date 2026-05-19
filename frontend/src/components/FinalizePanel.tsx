import { SEPOLIA_CHAIN_ID } from "../config";
import { ZAMA_VOTE_POLL_ABI } from "../abi";
import type { PollData } from "../usePoll";
import { useTx, txErrorMessage } from "../useTx";

/**
 * Shown once a poll's deadline has passed but results aren't published yet.
 * Anyone can publish — `finalize` closes the poll and makes the tallies
 * publicly decryptable in a single transaction.
 */
export function FinalizePanel({ poll }: { poll: PollData }) {
  const tx = useTx(() => poll.refetch());

  return (
    <section className="card p-6 mb-6">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--color-accent)] mb-4">
        Voting has ended
      </h3>
      <p className="text-sm text-[var(--color-muted)] mb-3">
        The voting window has closed. Anyone can publish the results — this
        closes the poll and makes the encrypted tallies public, in one
        transaction.
      </p>
      <button
        className="btn btn-primary text-sm"
        disabled={tx.busy}
        onClick={() =>
          tx.writeContract({
            address: poll.address,
            abi: ZAMA_VOTE_POLL_ABI,
            functionName: "finalize",
            chainId: SEPOLIA_CHAIN_ID,
          })
        }
      >
        {tx.busy ? "Publishing…" : "Publish results"}
      </button>
      {tx.phase && (
        <p className="mono text-xs text-[var(--color-muted)] mt-3">{tx.phase}…</p>
      )}
      {tx.error && (
        <p className="text-xs mt-3" style={{ color: "var(--color-bad)" }}>
          {txErrorMessage(tx.error)}
        </p>
      )}
    </section>
  );
}

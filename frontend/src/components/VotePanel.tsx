import { useState } from "react";
import { useAccount } from "wagmi";
import { PollState, SEPOLIA_CHAIN_ID } from "../config";
import { ZAMA_VOTE_POLL_ABI } from "../abi";
import type { PollData } from "../usePoll";
import { useTx, txErrorMessage } from "../useTx";
import { encryptVoteIndex } from "../fhevm";

export function VotePanel({ poll, expired }: { poll: PollData; expired: boolean }) {
  const { address } = useAccount();
  const tx = useTx(() => poll.refetch());
  const [selected, setSelected] = useState<number | null>(null);
  const [encrypting, setEncrypting] = useState(false);
  const [encryptError, setEncryptError] = useState("");

  const busy = encrypting || tx.busy;

  async function castVote() {
    if (selected === null || !address) return;
    setEncryptError("");
    setEncrypting(true);
    try {
      const { handle, proof } = await encryptVoteIndex(
        poll.address,
        address,
        selected,
      );
      tx.writeContract({
        address: poll.address,
        abi: ZAMA_VOTE_POLL_ABI,
        functionName: "castVote",
        args: [handle, proof],
        // Pin to Sepolia — wagmi refuses to send a ballot on any other chain.
        chainId: SEPOLIA_CHAIN_ID,
      });
    } catch (e) {
      setEncryptError(txErrorMessage(e));
    } finally {
      setEncrypting(false);
    }
  }

  return (
    <section className="card p-6 mb-6">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--color-accent)] mb-4">
        Your ballot
      </h3>

      {poll.state === PollState.Setup ? (
        <p className="text-sm text-[var(--color-muted)]">Voting has not opened yet.</p>
      ) : poll.state === PollState.Closed || expired ? (
        <p className="text-sm text-[var(--color-muted)]">
          Voting has ended — no more ballots can be cast.
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            {poll.options.map((opt, i) => (
              <button
                key={i}
                disabled={busy}
                onClick={() => setSelected(i)}
                className="flex items-center gap-3 text-left rounded-lg px-3 py-2.5 border transition-colors"
                style={{
                  borderColor:
                    selected === i ? "var(--color-accent)" : "var(--color-edge)",
                  background:
                    selected === i ? "color-mix(in srgb, var(--color-accent) 10%, transparent)" : "var(--color-panel-2)",
                }}
              >
                <span
                  className="w-4 h-4 rounded-full border shrink-0"
                  style={{
                    borderColor:
                      selected === i ? "var(--color-accent)" : "var(--color-muted)",
                    background: selected === i ? "var(--color-accent)" : "transparent",
                  }}
                />
                <span className="text-sm">{opt}</span>
              </button>
            ))}
          </div>

          <button
            className="btn btn-primary text-sm mt-4"
            disabled={busy || selected === null}
            onClick={castVote}
          >
            {busy ? "Submitting…" : "Cast encrypted ballot"}
          </button>

          {(encrypting || tx.phase) && (
            <p className="mono text-xs text-[var(--color-muted)] mt-3">
              {encrypting ? "encrypting ballot" : tx.phase}…
            </p>
          )}
          {(encryptError || tx.error) && (
            <p className="text-xs mt-3" style={{ color: "var(--color-bad)" }}>
              {encryptError || txErrorMessage(tx.error)}
            </p>
          )}
        </>
      )}
    </section>
  );
}

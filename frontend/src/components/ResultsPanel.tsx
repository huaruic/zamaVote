import { useCallback, useEffect, useRef, useState } from "react";
import { useReadContract } from "wagmi";
import { ZAMA_VOTE_POLL_ABI } from "../abi";
import type { PollData } from "../usePoll";
import { publicDecryptTally } from "../fhevm";
import { txErrorMessage } from "../useTx";

export function ResultsPanel({ poll }: { poll: PollData }) {
  const { data: handles } = useReadContract({
    address: poll.address,
    abi: ZAMA_VOTE_POLL_ABI,
    functionName: "getEncryptedTallies",
  });

  const [results, setResults] = useState<bigint[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const decrypt = useCallback(async () => {
    if (!handles) return;
    setLoading(true);
    setError("");
    try {
      const out: bigint[] = [];
      for (const h of handles as readonly `0x${string}`[]) {
        out.push(await publicDecryptTally(h));
      }
      setResults(out);
    } catch (e) {
      setError(txErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [handles]);

  // The tallies are public once revealed — decrypt and show them automatically,
  // no click needed. Runs once when the tally handles become available.
  const startedRef = useRef(false);
  useEffect(() => {
    if (handles && !startedRef.current) {
      startedRef.current = true;
      void decrypt();
    }
  }, [handles, decrypt]);

  const total = results ? results.reduce((a, b) => a + b, 0n) : 0n;
  const max = results ? results.reduce((a, b) => (b > a ? b : a), 0n) : 0n;

  return (
    <section className="card p-6 mb-6">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--color-good)] mb-4">
        Results
      </h3>

      {!results && (
        <>
          {!error && (
            <p className="text-sm text-[var(--color-muted)]">
              {loading ? "Decrypting tallies…" : "Loading results…"}
            </p>
          )}
          {error && (
            <>
              <p className="text-xs mb-3" style={{ color: "var(--color-bad)" }}>
                {error}
              </p>
              <button
                className="btn btn-ghost text-sm"
                disabled={loading || !handles}
                onClick={decrypt}
              >
                {loading ? "Decrypting…" : "Try again"}
              </button>
            </>
          )}
        </>
      )}

      {results && (
        <div className="flex flex-col gap-3">
          {poll.options.map((opt, i) => {
            const count = results[i] ?? 0n;
            const pct = total > 0n ? Number((count * 1000n) / total) / 10 : 0;
            const isWinner = total > 0n && count === max;
            return (
              <div key={i}>
                <div className="flex justify-between text-sm mb-1">
                  <span style={{ color: isWinner ? "var(--color-accent)" : undefined }}>
                    {opt}
                    {isWinner && " ★"}
                  </span>
                  <span className="mono text-[var(--color-muted)]">
                    {count.toString()} · {pct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[var(--color-panel-2)] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${pct}%`,
                      background: isWinner ? "var(--color-accent)" : "var(--color-muted)",
                    }}
                  />
                </div>
              </div>
            );
          })}
          <p className="mono text-xs text-[var(--color-muted)] mt-2">
            {total.toString()} ballot(s) tallied in ciphertext.
          </p>
        </div>
      )}
    </section>
  );
}

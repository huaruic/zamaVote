import { useState } from "react";
import { useAccount, useReadContract, useSignTypedData } from "wagmi";
import { zeroAddress } from "viem";
import { ZAMA_VOTE_POLL_ABI } from "../abi";
import type { PollData } from "../usePoll";
import { userDecryptOwnBallot, type SignTypedData } from "../fhevm";
import { txErrorMessage } from "../useTx";

/**
 * Lets a voter decrypt their *own* encrypted ballot to see which option they
 * picked. The ballot is decryptable only by the voter — one wallet signature
 * (no gas) authorises it. Nobody else can ever read this choice.
 */
export function YourBallotPanel({ poll }: { poll: PollData }) {
  const { address } = useAccount();
  const { signTypedDataAsync } = useSignTypedData();
  const [choice, setChoice] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { data: handle } = useReadContract({
    address: poll.address,
    abi: ZAMA_VOTE_POLL_ABI,
    functionName: "getBallot",
    args: [address ?? zeroAddress],
    query: { enabled: Boolean(address) },
  });

  async function reveal() {
    if (!handle || !address) return;
    setLoading(true);
    setError("");
    try {
      const sign: SignTypedData = (args) =>
        signTypedDataAsync(args as Parameters<typeof signTypedDataAsync>[0]);
      const idx = await userDecryptOwnBallot(poll.address, address, handle, sign);
      setChoice(Number(idx));
    } catch (e) {
      setError(txErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card p-6 mb-6">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--color-accent)] mb-4">
        Your ballot
      </h3>

      {choice !== null ? (
        <p className="text-sm">
          You voted:{" "}
          <span className="font-semibold" style={{ color: "var(--color-accent)" }}>
            {poll.options[choice] ?? `option ${choice}`}
          </span>
        </p>
      ) : (
        <>
          <p className="text-sm text-[var(--color-muted)] mb-3">
            Your encrypted ballot is recorded. Only you can decrypt it — reveal
            your own choice below (one signature, no gas).
          </p>
          <button
            className="btn btn-ghost text-sm"
            disabled={loading || !handle}
            onClick={reveal}
          >
            {loading ? "Decrypting…" : "Reveal my choice"}
          </button>
        </>
      )}

      {error && (
        <p className="text-xs mt-3" style={{ color: "var(--color-bad)" }}>
          {error}
        </p>
      )}
    </section>
  );
}

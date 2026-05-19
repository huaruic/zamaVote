import { useState } from "react";
import { useAccount, useSwitchChain } from "wagmi";
import { FACTORY_ADDRESS, SEPOLIA_CHAIN_ID } from "../config";
import { POLL_FACTORY_ABI } from "../abi";
import { useTx, txErrorMessage } from "../useTx";

const MIN_OPTIONS = 2;
const MAX_OPTIONS = 8;

/** Form that creates a new poll through the factory. Open to any connected wallet. */
export function CreatePoll({ onCreated }: { onCreated: () => void }) {
  const { isConnected, chainId } = useAccount();
  const { switchChain } = useSwitchChain();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);

  const tx = useTx(() => {
    setQuestion("");
    setOptions(["", ""]);
    onCreated();
  });

  const wrongChain = isConnected && chainId !== SEPOLIA_CHAIN_ID;
  const trimmed = options.map((o) => o.trim());
  const noBlankRows = trimmed.every((o) => o !== "");
  const valid =
    Boolean(FACTORY_ADDRESS) &&
    isConnected &&
    !wrongChain &&
    question.trim() !== "" &&
    noBlankRows &&
    trimmed.length >= MIN_OPTIONS &&
    trimmed.length <= MAX_OPTIONS;

  function setOption(i: number, value: string) {
    setOptions((prev) => prev.map((o, j) => (j === i ? value : o)));
  }

  function addOption() {
    setOptions((prev) => (prev.length < MAX_OPTIONS ? [...prev, ""] : prev));
  }

  function removeOption(i: number) {
    setOptions((prev) => (prev.length > MIN_OPTIONS ? prev.filter((_, j) => j !== i) : prev));
  }

  function submit() {
    if (!valid) return;
    tx.writeContract({
      address: FACTORY_ADDRESS as `0x${string}`,
      abi: POLL_FACTORY_ABI,
      functionName: "createPoll",
      args: [question.trim(), trimmed],
      // Hard guard: wagmi refuses to send if the wallet is on another chain,
      // so a poll can never be created against mainnet by mistake.
      chainId: SEPOLIA_CHAIN_ID,
    });
  }

  return (
    <section className="card p-6 mb-6">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--color-accent)] mb-4">
        Create a poll
      </h3>

      <label className="text-sm font-medium">Question</label>
      <input
        className="field mt-1.5 mb-5"
        placeholder="What should we decide?"
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        disabled={tx.busy}
      />

      <label className="text-sm font-medium">Options</label>
      <p className="text-xs text-[var(--color-muted)] mt-0.5 mb-2">
        {MIN_OPTIONS}–{MAX_OPTIONS} choices. Voters cast one encrypted ballot for one option.
      </p>
      <div className="flex flex-col gap-2">
        {options.map((opt, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              className="field"
              placeholder={`Option ${i + 1}`}
              value={opt}
              onChange={(e) => setOption(i, e.target.value)}
              disabled={tx.busy}
            />
            <button
              className="btn btn-ghost text-sm shrink-0"
              disabled={tx.busy || options.length <= MIN_OPTIONS}
              onClick={() => removeOption(i)}
              aria-label={`Remove option ${i + 1}`}
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3 mt-3">
        <button
          className="btn btn-ghost text-sm"
          disabled={tx.busy || options.length >= MAX_OPTIONS}
          onClick={addOption}
        >
          + Add option
        </button>
        <button
          className="btn btn-primary text-sm ml-auto"
          disabled={tx.busy || !valid}
          onClick={submit}
        >
          {tx.busy ? "Creating…" : "Create poll"}
        </button>
      </div>

      {!isConnected && (
        <p className="text-xs text-[var(--color-muted)] mt-3">
          Connect your wallet to create a poll.
        </p>
      )}
      {wrongChain && (
        <div className="flex items-center gap-3 mt-3 text-xs" style={{ color: "var(--color-bad)" }}>
          <span>Wrong network — ZamaVote runs on Sepolia.</span>
          <button
            className="btn btn-ghost text-xs"
            onClick={() => switchChain({ chainId: SEPOLIA_CHAIN_ID })}
          >
            Switch to Sepolia
          </button>
        </div>
      )}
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

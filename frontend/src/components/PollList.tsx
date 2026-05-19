import { useReadContracts } from "wagmi";
import type { FactoryData } from "../useFactory";
import { ZAMA_VOTE_POLL_ABI } from "../abi";
import { StateBadge } from "./StateBadge";

function shortAddr(a: string) {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

/** Home-page list of every poll created through the factory, newest first. */
export function PollList({ factory }: { factory: FactoryData }) {
  const meta = useReadContracts({
    query: { enabled: factory.polls.length > 0, refetchInterval: 15_000 },
    contracts: factory.polls.flatMap((addr) => [
      { address: addr, abi: ZAMA_VOTE_POLL_ABI, functionName: "question" } as const,
      { address: addr, abi: ZAMA_VOTE_POLL_ABI, functionName: "state" } as const,
    ]),
  });

  const rows = factory.polls
    .map((addr, i) => ({
      addr,
      question: (meta.data?.[i * 2]?.result as string) ?? "",
      state: Number(meta.data?.[i * 2 + 1]?.result ?? 0),
    }))
    .reverse();

  return (
    <section className="card p-6 mb-6">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--color-accent)] mb-4">
        All polls
      </h3>

      {!factory.configured && (
        <p className="text-sm text-[var(--color-muted)]">
          No factory configured. Deploy the PollFactory and set{" "}
          <code className="mono">VITE_FACTORY_ADDRESS</code> in{" "}
          <code className="mono">frontend/.env</code>.
        </p>
      )}

      {factory.configured && rows.length === 0 && (
        <p className="text-sm text-[var(--color-muted)]">
          No polls yet — create the first one above.
        </p>
      )}

      <div className="flex flex-col gap-2">
        {rows.map((r) => (
          <a
            key={r.addr}
            href={`#/poll/${r.addr}`}
            className="flex items-center justify-between gap-3 rounded-lg px-3 py-3 border transition-colors"
            style={{
              borderColor: "var(--color-edge)",
              background: "var(--color-panel-2)",
            }}
          >
            <span className="text-sm leading-snug">
              {r.question || (
                <span className="mono text-[var(--color-muted)]">{shortAddr(r.addr)}</span>
              )}
            </span>
            <StateBadge state={r.state} />
          </a>
        ))}
      </div>
    </section>
  );
}

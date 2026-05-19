import type { ReactNode } from "react";
import { useAccount } from "wagmi";
import { SEPOLIA_CHAIN_ID, PollState } from "../config";
import { usePoll } from "../usePoll";
import { StateBadge } from "./StateBadge";
import { Countdown } from "./Countdown";
import { AdminPanel } from "./AdminPanel";
import { VotePanel } from "./VotePanel";
import { ResultsPanel } from "./ResultsPanel";
import { FinalizePanel } from "./FinalizePanel";
import { YourBallotPanel } from "./YourBallotPanel";

function shortAddr(a?: string) {
  return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "";
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div className="text-xs text-[var(--color-muted)] uppercase tracking-wide">{label}</div>
      <div className="mono text-lg mt-0.5">{value}</div>
    </div>
  );
}

/** Detail view for a single poll, keyed by its on-chain address. */
export function PollView({ address }: { address: string }) {
  const poll = usePoll(address);
  const { isConnected, chainId } = useAccount();
  const wrongChain = isConnected && chainId !== SEPOLIA_CHAIN_ID;

  // A poll past its deadline but not yet revealed can be published by anyone.
  const expired =
    poll.deadline > 0n && Math.floor(Date.now() / 1000) > Number(poll.deadline);
  const canFinalize =
    expired && (poll.state === PollState.Open || poll.state === PollState.Closed);

  return (
    <>
      <a href="#/" className="btn btn-ghost text-sm mb-4 inline-block">
        ← All polls
      </a>

      {!poll.configured ? (
        <div className="card p-6 text-sm">
          <p className="font-semibold mb-1">Invalid poll address.</p>
          <p className="text-[var(--color-muted)]">
            This link does not point to a valid poll.
          </p>
        </div>
      ) : (
        <>
          <section className="card p-6 mb-6">
            <div className="flex items-start justify-between gap-4 mb-5">
              <h2 className="text-xl font-semibold leading-snug">
                {poll.question || "Loading poll…"}
              </h2>
              <StateBadge state={poll.state} />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <Stat label="Voters" value={poll.voterCount.toString()} />
              <Stat label="Ballots cast" value={poll.votedCount.toString()} />
              <Stat
                label={poll.state === PollState.Open ? "Closes in" : "Window"}
                value={
                  poll.state === PollState.Open ? (
                    <Countdown deadline={poll.deadline} />
                  ) : (
                    "—"
                  )
                }
              />
            </div>
            <p className="mono text-xs text-[var(--color-muted)] mt-5 pt-4 border-t border-[var(--color-edge)]">
              Poll {poll.address} · admin {shortAddr(poll.admin)}
            </p>
          </section>

          {wrongChain && (
            <div className="card p-4 mb-6 text-sm" style={{ borderColor: "var(--color-bad)" }}>
              Wrong network — switch your wallet to Sepolia to interact with this poll.
            </div>
          )}

          {poll.state === PollState.Revealed && <ResultsPanel poll={poll} />}

          {poll.hasVoted && <YourBallotPanel poll={poll} />}

          {poll.isVoter && !poll.hasVoted && poll.state !== PollState.Revealed && (
            <VotePanel poll={poll} expired={expired} />
          )}

          {canFinalize && <FinalizePanel poll={poll} />}

          {poll.isAdmin && <AdminPanel poll={poll} />}

          {isConnected && !poll.isAdmin && !poll.isVoter && poll.state !== PollState.Revealed && (
            <div className="card p-5 text-sm text-[var(--color-muted)]">
              This wallet is not on the voter allowlist for this poll.
            </div>
          )}
        </>
      )}
    </>
  );
}

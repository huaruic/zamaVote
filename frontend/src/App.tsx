import { useEffect, useState } from "react";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { FACTORY_ADDRESS, SEPOLIA_CHAIN_ID } from "./config";
import { useFactory } from "./useFactory";
import { PollList } from "./components/PollList";
import { CreatePoll } from "./components/CreatePoll";
import { PollView } from "./components/PollView";

function shortAddr(a?: string) {
  return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "";
}

function ConnectBar() {
  // useAccount().chainId is the wallet's *actual* chain — including chains not
  // in the wagmi config. useChainId() only reports a configured chain, so it
  // would mask a wallet sitting on mainnet.
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();

  if (!isConnected) {
    const injected = connectors[0];
    return (
      <button
        className="btn btn-primary"
        disabled={isPending || !injected}
        onClick={() => injected && connect({ connector: injected })}
      >
        {isPending ? "Connecting…" : "Connect Wallet"}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-3">
      {chainId !== SEPOLIA_CHAIN_ID && (
        <button
          className="btn btn-ghost text-sm"
          onClick={() => switchChain({ chainId: SEPOLIA_CHAIN_ID })}
        >
          Switch to Sepolia
        </button>
      )}
      <span className="mono text-sm text-[var(--color-muted)]">{shortAddr(address)}</span>
      <button className="btn btn-ghost text-sm" onClick={() => disconnect()}>
        Disconnect
      </button>
    </div>
  );
}

/** Reads the poll address out of the URL hash, e.g. #/poll/0xabc… */
function usePollRoute(): string | null {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  const match = hash.match(/^#\/poll\/(0x[0-9a-fA-F]{40})$/);
  return match ? match[1] : null;
}

export default function App() {
  const route = usePollRoute();
  const factory = useFactory();

  return (
    <div className="min-h-full max-w-3xl mx-auto px-5 py-8">
      <header className="flex items-center justify-between mb-8">
        <div>
          <a href="#/" className="no-underline">
            <h1 className="text-2xl font-bold tracking-tight">
              Zama<span className="text-[var(--color-accent)]">Vote</span>
            </h1>
          </a>
          <p className="text-sm text-[var(--color-muted)]">
            Confidential community voting — encrypted ballots, ciphertext tally.
          </p>
        </div>
        <ConnectBar />
      </header>

      {route ? (
        <PollView address={route} />
      ) : !FACTORY_ADDRESS ? (
        <div className="card p-6 text-sm">
          <p className="font-semibold mb-1">No factory configured.</p>
          <p className="text-[var(--color-muted)]">
            Deploy the PollFactory and set <code className="mono">VITE_FACTORY_ADDRESS</code>{" "}
            in <code className="mono">frontend/.env</code>, then restart the dev server.
          </p>
        </div>
      ) : (
        <>
          <CreatePoll onCreated={factory.refetch} />
          <PollList factory={factory} />
        </>
      )}

      <footer className="mt-10 text-xs text-[var(--color-muted)] leading-relaxed">
        Each ballot is encrypted client-side and tallied homomorphically on Zama fhEVM.
        Individual votes and running counts stay private until the poll is revealed.
      </footer>
    </div>
  );
}

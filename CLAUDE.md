# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

ZamaVote — confidential community voting on Zama fhEVM. Whitelisted voters cast
*encrypted* ballots; per-option tallies accumulate in ciphertext so running
counts stay hidden until the poll is revealed. Anyone can launch a new poll
from the dapp via the `PollFactory`. Two halves: a Hardhat smart contract
project at the repo root, and a separate Vite + React frontend in `frontend/`.

## Commands

Root (contracts):
- `npm run compile` — compile contracts, regenerate TypeChain types in `types/`
- `npm test` — run the Hardhat test suite
- `npx hardhat test --grep "<pattern>"` — run a single test / subset
- `npm run coverage` — solidity-coverage report
- `npm run typecheck` — `tsc --noEmit` (covers `test/`, `scripts/`, `types/`)
- `npm run deploy:local` / `npm run deploy:sepolia` — run `scripts/deploy.ts`

Frontend (`cd frontend`):
- `npm run dev` — Vite dev server
- `npm run build` — `tsc --noEmit && vite build`
- `npm run preview` — serve the production build

The two packages have independent `package.json` / `node_modules`. The root
`tsconfig.json` explicitly excludes `frontend/`.

## Architecture

### Contracts

`contracts/PollFactory.sol` — deploys `ZamaVotePoll` instances on demand.
`createPoll(question, options)` is open to anyone; it does
`new ZamaVotePoll(msg.sender, ...)` so the **caller** becomes that poll's
admin, not the factory. `getPolls()` / `pollCount()` expose every poll created.
The factory is deployed once; the frontend points at its address.

`contracts/ZamaVotePoll.sol` — one poll. Inherits `ZamaEthereumConfig`.
State machine: `Setup → Open → Closed → Revealed`.

The constructor takes `admin_` explicitly (`constructor(address admin_, string
question_, string[] options_)`) — it must NOT use `msg.sender`, because when
the factory deploys it `msg.sender` is the factory contract.

- `Setup`: admin calls `addVoters` to build the allowlist
- `Open`: `openVoting(duration)` starts the clock; whitelisted voters call
  `castVote` once each before `deadline`. `openPoll(voters, duration)` does
  `addVoters` + `openVoting` in one transaction — the frontend uses this.
- `Closed`: `closeVoting` — admin anytime, anyone after the deadline
- `Revealed`: `reveal` marks tallies publicly decryptable (callable by anyone)

`finalize()` does `closeVoting` + `reveal` in one transaction, callable by
anyone once the deadline has passed — the frontend's "Publish results" button.

Key FHE design point: a ballot is **one encrypted option index** (`externalEuint8`).
`castVote` loops every option `i` and adds `FHE.eq(idx, i)` (cast to `euint64`) to
`_tally[i]`. A single encrypted index structurally guarantees exactly one vote —
a malformed multi-vote ballot is impossible. An out-of-range index matches
nothing and contributes zero (the voter still spends their vote).

Encrypted state lives in `euint64[] _tally`. Every ciphertext that the contract
must keep operating on needs `FHE.allowThis(...)` after each mutation — this is
why `castVote` and `reveal` re-grant access inside their loops. Tally handles
are exposed as `bytes32` via `getEncryptedTally` / `getEncryptedTallies`.

`castVote` also stores the voter's own ballot in `mapping(address => euint8)
_ballot` and grants decryption rights to the voter alone (`FHE.allow(idx,
msg.sender)`) — a voter can `userDecrypt` their own choice via `getBallot`,
nobody else ever can. The tallies are public after reveal; individual ballots
never are.

### Deployment — `scripts/deploy.ts`

Deploys the `PollFactory` once and prints the `VITE_FACTORY_ADDRESS` line for
`frontend/.env`. Individual polls are then created from the UI — no further
deploy runs. When `--network hardhat`, the script manually bootstraps the
FHEVM mock runtime via the plugin's `EnvironmentExtender` before deploying —
`hardhat run` does not auto-init the mock the way `hardhat test` does.

### Frontend — `frontend/src/`

Vite + React 19 + wagmi 3 + viem + @tanstack/react-query, Tailwind v4.

- `config.ts` — Sepolia constants, `FACTORY_ADDRESS` from `VITE_FACTORY_ADDRESS`,
  `PollState` enum mirror of the contract
- `wagmi.ts` — wagmi config, Sepolia only, `injected()` connector
- `fhevm.ts` — FHE client helpers on `@zama-fhe/relayer-sdk`. The SDK + ~1MB
  `tfhe.wasm` are pulled via dynamic `import()` so they load only when a voter
  actually encrypts/decrypts. `encryptVoteIndex` produces the `externalEuint8`
  handle + proof; `publicDecryptTally` decrypts a revealed tally handle.
- `useFactory.ts` — reads `getPolls()` (all poll addresses) from the factory
- `usePoll.ts` — `usePoll(pollAddress)` reads one poll's state in a single
  `useReadContracts` multicall, role-aware (`isVoter` / `hasVoted` / `isAdmin`)
- `useTx.ts` — wraps write + receipt-wait, exposes `busy` / `phase`
- `abi.ts` — hand-maintained ABIs (`ZAMA_VOTE_POLL_ABI`, `POLL_FACTORY_ABI`);
  keep in sync with the contracts
- `App.tsx` — hash routing: `#/` shows `CreatePoll` + `PollList`,
  `#/poll/0x…` shows `PollView` for that poll
- `components/` — `CreatePoll`, `PollList`, `PollView`, `StateBadge`,
  `AdminPanel`, `VotePanel`, `ResultsPanel`, `Countdown`

### Cross-origin isolation (important)

`vite.config.ts` sets COOP/COEP headers (`Cross-Origin-Embedder-Policy:
credentialless`) on both dev and preview servers. The relayer SDK runs
`tfhe.wasm` with wasm-bindgen-rayon worker threads, which require
`SharedArrayBuffer`, which browsers only expose under cross-origin isolation.
`credentialless` (not `require-corp`) is deliberate — it keeps wallet extension
content scripts from breaking isolation. Any deployment host must replicate
these headers.

## Network

Everything runs on **standard Sepolia** (chainId 11155111) — that is where the
Zama relayer / KMS live. There is no separate Zama testnet. Tests run against
the in-process `hardhat` network using the FHEVM mock (`@fhevm/mock-utils`,
`hre.fhevm`).

## Conventions

- Solidity 0.8.27, `evmVersion: cancun`, optimizer 800 runs, `bytecodeHash: none`
- After changing the contract: `npm run compile` regenerates `types/`; the
  frontend `abi.ts` is separate and must be updated by hand
- Tests encrypt inputs with `hre.fhevm.createEncryptedInput(...)` and advance
  the clock with `@nomicfoundation/hardhat-network-helpers` `time`

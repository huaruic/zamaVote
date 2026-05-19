# ZamaVote

**Confidential community voting on the Zama fhEVM — encrypted ballots, ciphertext tallying.**

ZamaVote is a decentralized voting dApp where ballots are encrypted in the
browser and tallied *homomorphically* on-chain. Individual votes and the
running counts stay hidden until a poll is revealed. Anyone can launch a poll;
each voter casts exactly one encrypted ballot.

> **Private ballots. Public results.**

---

## Features

- **Encrypted ballots** — a vote is an encrypted option index. The plaintext
  choice never touches the chain.
- **Homomorphic tallying** — per-option counts accumulate in ciphertext, so the
  running tally is hidden even from the contract until reveal.
- **Permissionless poll creation** — a `PollFactory` lets anyone launch a new
  poll from the dApp; no deploy script needed.
- **One person, one vote** — a single encrypted index structurally guarantees a
  voter cannot submit a malformed multi-vote ballot.
- **Self-verifiable ballots** — a voter can decrypt *their own* choice at any
  time; nobody else ever can.
- **Permissionless finalization** — once a poll's deadline passes, anyone can
  publish the results in a single transaction.

## How it works

A ballot is **one encrypted option index** (`externalEuint8`). On `castVote`,
the contract loops over every option `i` and adds `FHE.eq(idx, i)` — `1` on a
match, `0` otherwise — to that option's encrypted tally. Because a ballot is a
single encrypted index, it is impossible to vote for more than one option.

Each poll moves through a state machine:

```
Setup ──▶ Open ──▶ Closed ──▶ Revealed
```

- **Setup** — the creator registers the voter allowlist.
- **Open** — allowlisted voters cast encrypted ballots until the deadline.
- **Closed** — voting has ended; tallies are still encrypted.
- **Revealed** — tallies are marked publicly decryptable; results are public.

`openPoll(voters, duration)` registers the allowlist *and* opens voting in one
transaction. After the deadline, `finalize()` closes and reveals in one
transaction — callable by anyone.

## Privacy model

ZamaVote is a **secret ballot**, not anonymous voting:

| Visible on-chain | Hidden |
| --- | --- |
| That an address voted (and when) | Which option that address chose |
| Final per-option totals (after reveal) | The running tally before reveal |

Even after a poll is revealed, the link between a voter and their choice is
**never** public. Each voter's ballot is stored encrypted with decryption
rights granted to that voter alone — they can look up their own choice, no one
else can.

## Tech stack

- **Contracts** — Solidity 0.8.27, [`@fhevm/solidity`](https://docs.zama.ai/fhevm), Hardhat
- **Frontend** — Vite, React 19, wagmi, viem, TanStack Query, Tailwind CSS v4
- **FHE client** — [`@zama-fhe/relayer-sdk`](https://docs.zama.ai/fhevm) for client-side encryption and decryption
- **Network** — Ethereum Sepolia (where the Zama relayer / KMS run)

## Project structure

```
zamaVote/
├── contracts/
│   ├── ZamaVotePoll.sol      # one confidential poll
│   └── PollFactory.sol       # deploys polls on demand
├── scripts/
│   └── deploy.ts             # deploys the PollFactory
├── test/
│   ├── ZamaVotePoll.test.ts
│   └── PollFactory.test.ts
├── frontend/                 # Vite + React dApp
│   └── src/
│       ├── components/       # poll list, create, vote, results, admin …
│       ├── fhevm.ts          # relayer-SDK encrypt / decrypt helpers
│       ├── usePoll.ts        # per-poll on-chain state
│       └── useFactory.ts     # poll list from the factory
├── hardhat.config.ts
└── package.json
```

## Prerequisites

- Node.js **≥ 20**
- A browser wallet (MetaMask) with **Sepolia** test ETH
- A funded Sepolia wallet's private key (for deploying)

## Getting started

The repository is two independent packages: the Hardhat contract project at the
root and the Vite frontend in `frontend/`.

### 1. Install

```bash
npm install
npm install --prefix frontend
```

### 2. Compile & test the contracts

```bash
npm run compile      # compile + generate TypeChain types
npm test             # run the test suite
npm run coverage     # solidity-coverage report
```

Tests run against the in-process Hardhat network using the FHEVM mock.

### 3. Deploy the factory

Copy `.env.example` to `.env` and set `PRIVATE_KEY` to a funded Sepolia test
wallet, then:

```bash
npm run deploy:sepolia
```

This deploys the `PollFactory` once and prints a `VITE_FACTORY_ADDRESS` line.

### 4. Run the frontend

Copy `frontend/.env.example` to `frontend/.env`, set `VITE_FACTORY_ADDRESS` to
the deployed address, then:

```bash
cd frontend
npm run dev
```

Open the printed URL, connect your wallet on Sepolia, and create a poll.

> **Cross-origin isolation:** the FHE relayer SDK runs WebAssembly with worker
> threads that need `SharedArrayBuffer`, which browsers expose only under
> cross-origin isolation. The dev and preview servers send the required
> COOP/COEP headers — any host you deploy the frontend to must do the same.

## Smart contracts

### `PollFactory`

| Function | Description |
| --- | --- |
| `createPoll(question, options)` | Deploy a new `ZamaVotePoll`; the caller becomes its admin |
| `getPolls()` | Every poll address created through the factory |
| `pollCount()` | Number of polls created |

### `ZamaVotePoll`

| Function | Description |
| --- | --- |
| `openPoll(voters, duration)` | Register the allowlist and open voting in one transaction |
| `castVote(encIdx, inputProof)` | Cast one encrypted ballot |
| `finalize()` | After the deadline, close + reveal in one transaction (anyone) |
| `getBallot(voter)` | Encrypted ballot handle — decryptable only by that voter |
| `getEncryptedTallies()` | Encrypted per-option tally handles |

## Testing a single test

```bash
npx hardhat test --grep "openPoll"
```

## License

[MIT](./LICENSE)

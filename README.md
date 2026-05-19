<div align="center">

# 🗳️ ZamaVote

### Confidential Community Voting on the Zama fhEVM

**Encrypted ballots · homomorphic tallying · private votes, public results**

[![License: MIT](https://img.shields.io/badge/License-MIT-3fb950?style=for-the-badge)](./LICENSE)
[![Solidity](https://img.shields.io/badge/Solidity-0.8.27-363636?style=for-the-badge&logo=solidity)](./contracts)
[![React](https://img.shields.io/badge/React-19-61dafb?style=for-the-badge&logo=react&logoColor=black)](./frontend)
[![Powered by Zama fhEVM](https://img.shields.io/badge/Powered%20by-Zama%20fhEVM-ffd200?style=for-the-badge)](https://docs.zama.ai/fhevm)
[![Network: Sepolia](https://img.shields.io/badge/Network-Sepolia-627eea?style=for-the-badge&logo=ethereum)](https://sepolia.etherscan.io)

</div>

<hr>

**ZamaVote** is a decentralized voting dApp where ballots are encrypted in the
browser and tallied *homomorphically* on-chain. No one — not other voters, not
the poll creator, not even the contract itself — can see how you voted or watch
the running count. The tallies are unsealed only when a poll is revealed.

Anyone can launch a poll. Each voter casts exactly one encrypted ballot. The
final per-option totals become public; the link between a voter and their
choice never does.

> ### 🔐 *Private ballots. Public results.*

## ✨ Features

- 🔒 **Encrypted ballots** — a vote is an encrypted option index; the plaintext choice never touches the chain.
- 🧮 **Homomorphic tallying** — per-option counts accumulate in ciphertext, so even the running tally is hidden until reveal.
- 🏭 **Permissionless poll creation** — a `PollFactory` lets anyone launch a poll from the dApp; no deploy script needed.
- ☝️ **One person, one vote** — a single encrypted index structurally makes a malformed multi-vote ballot impossible.
- 🪪 **Self-verifiable ballots** — a voter can decrypt *their own* choice anytime; nobody else ever can.
- 🏁 **Permissionless finalization** — once a poll's deadline passes, anyone can publish the results in one transaction.

## 🔥 What's New

- **2026-05** — 🎉🎉 `PollFactory` shipped: anyone can launch a poll straight from the dApp.
- **2026-05** — 🪪 Per-voter encrypted ballots — voters can decrypt *their own* choice.
- **2026-05** — 🏁 One-transaction `finalize()` — anyone can close + publish after the deadline.
- **2026-05** — 📊 Results decrypt and display automatically once a poll is revealed.

## 📑 Table of Contents

- [🧠 How It Works](#how-it-works)
- [🔒 Privacy Model](#privacy-model)
- [🎮 Using the App](#using-the-app)
- [🛠️ Tech Stack](#tech-stack)
- [📂 Project Structure](#project-structure)
- [⚡ Quick Start](#quick-start)
- [🚀 Deploy Your Own](#deploy)
- [📜 Smart Contracts](#smart-contracts)
- [🌐 Network](#network)
- [📄 License](#license)

<a id="how-it-works"></a>

## 🧠 How It Works

A ballot is **one encrypted option index** (`externalEuint8`). On `castVote`, the
contract loops over every option `i` and adds `FHE.eq(idx, i)` — `1` on a match,
`0` otherwise — to that option's encrypted tally. Because a ballot is a single
encrypted index, it is impossible to vote for more than one option.

Each poll moves through a four-stage state machine:

```
Setup  ──▶  Open  ──▶  Closed  ──▶  Revealed
```

| Stage | What happens |
| --- | --- |
| **Setup** | The creator registers the voter allowlist. |
| **Open** | Allowlisted voters cast encrypted ballots until the deadline. |
| **Closed** | Voting has ended; tallies are still encrypted. |
| **Revealed** | Tallies are marked publicly decryptable; results are public. |

⚡ `openPoll(voters, duration)` registers the allowlist **and** opens voting in one
transaction. After the deadline, `finalize()` closes **and** reveals in one
transaction — callable by anyone.

<a id="privacy-model"></a>

## 🔒 Privacy Model

ZamaVote is a **secret ballot**, not anonymous voting:

| 🟢 Visible on-chain | 🔴 Hidden |
| --- | --- |
| That an address voted (and when) | Which option that address chose |
| Final per-option totals (after reveal) | The running tally before reveal |

Even after a poll is revealed, the link between a voter and their choice is
**never** public. Each ballot is stored encrypted with decryption rights granted
to that voter alone — a voter can look up their own choice; nobody else can.

<a id="using-the-app"></a>

## 🎮 Using the App

> **You need:** the [MetaMask](https://metamask.io) browser wallet, your network
> set to **Sepolia**, and a little **Sepolia test ETH** for gas — grab some for
> free from a faucet such as the
> [Google Cloud Sepolia faucet](https://cloud.google.com/application/web3/faucet/ethereum/sepolia).

### 🆕 Create a poll

1. Open the app, click **Connect Wallet**, and switch to **Sepolia**.
2. On the home page, enter your **question** and **2–8 options**, then click **Create poll**.
3. Open the new poll. In **Admin controls**, add voter addresses (one per row),
   optionally tick **Include myself as a voter**, set the duration, and click
   **Open poll** — voting is now live and the allowlist is frozen.

You are the **admin** of any poll you create.

### 🗳️ Cast a vote

1. Open the poll and connect your wallet on Sepolia.
2. Only allowlisted wallets can vote. Pick an option and click **Cast encrypted
   ballot** — your choice is encrypted in the browser before it is sent.
3. After voting, a **Your ballot** panel appears. **Reveal my choice** decrypts
   *your own* vote (one signature, no gas) — only you can ever do this.

### 📊 See the results

1. Once the deadline passes, **anyone** can click **Publish results** — one
   transaction closes the poll and unseals the tallies.
2. The **Results** panel then decrypts and shows the per-option totals
   automatically.

Results are the **totals only** — which wallet voted for which option is never
revealed.

<a id="tech-stack"></a>

## 🛠️ Tech Stack

| Layer | Technology |
| --- | --- |
| **Contracts** | Solidity 0.8.27, [`@fhevm/solidity`](https://docs.zama.ai/fhevm), Hardhat |
| **Frontend** | Vite, React 19, wagmi, viem, TanStack Query, Tailwind CSS v4 |
| **FHE client** | [`@zama-fhe/relayer-sdk`](https://docs.zama.ai/fhevm) — client-side encryption & decryption |
| **Network** | Ethereum Sepolia (where the Zama relayer / KMS run) |

<a id="project-structure"></a>

## 📂 Project Structure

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

<a id="quick-start"></a>

## ⚡ Quick Start

> **Prerequisites:** Node.js **≥ 20**, a browser wallet (MetaMask) on **Sepolia**,
> and a funded Sepolia test wallet's private key for deploying.

The repository is two independent packages: the Hardhat contract project at the
root and the Vite frontend in `frontend/`.

### 1️⃣ Install

```bash
npm install
npm install --prefix frontend
```

### 2️⃣ Compile & test the contracts

```bash
npm run compile      # compile + generate TypeChain types
npm test             # run the test suite (48 tests)
npm run coverage     # solidity-coverage report
```

Tests run against the in-process Hardhat network using the FHEVM mock.

### 3️⃣ Deploy the factory

Copy `.env.example` to `.env`, set `PRIVATE_KEY` to a funded Sepolia test
wallet, then:

```bash
npm run deploy:sepolia
```

This deploys the `PollFactory` once and prints a `VITE_FACTORY_ADDRESS` line.

### 4️⃣ Run the frontend

Copy `frontend/.env.example` to `frontend/.env`, set `VITE_FACTORY_ADDRESS` to
the deployed address, then:

```bash
cd frontend
npm run dev
```

Open the printed URL, connect your wallet on Sepolia, and create a poll. 🎉

> ⚠️ **Cross-origin isolation:** the FHE relayer SDK runs WebAssembly with worker
> threads that need `SharedArrayBuffer`, exposed only under cross-origin
> isolation. The dev and preview servers send the required COOP/COEP headers —
> any host you deploy the frontend to must do the same.

<a id="deploy"></a>

## 🚀 Deploy Your Own

ZamaVote is a **static frontend + on-chain contracts** — there is no server to
run and no database.

1. **Contracts** — deploy the factory once with `npm run deploy:sepolia` (see
   [Quick Start](#quick-start)). This *is* the backend; it lives on Sepolia.
2. **Frontend** — host the static build on any provider that can send custom
   response headers. The FHE SDK needs **cross-origin isolation**, so the host
   must serve `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy`.
   **Vercel**, **Cloudflare Pages** and **Netlify** all work — **GitHub Pages
   does not** (it cannot send custom headers).

### Vercel (recommended)

The repo ships [`frontend/vercel.json`](./frontend/vercel.json) with the
required headers already configured.

1. Import the GitHub repo at [vercel.com](https://vercel.com).
2. Set **Root Directory** to `frontend`.
3. Add an environment variable — `VITE_FACTORY_ADDRESS` = your deployed factory address.
4. Deploy. Every `git push` to `main` redeploys automatically.

Share the resulting URL — anyone with MetaMask and Sepolia test ETH can use it.

<a id="smart-contracts"></a>

## 📜 Smart Contracts

### 🏭 `PollFactory`

| Function | Description |
| --- | --- |
| `createPoll(question, options)` | Deploy a new `ZamaVotePoll`; the caller becomes its admin |
| `getPolls()` | Every poll address created through the factory |
| `pollCount()` | Number of polls created |

### 🗳️ `ZamaVotePoll`

| Function | Description |
| --- | --- |
| `openPoll(voters, duration)` | Register the allowlist and open voting in one transaction |
| `castVote(encIdx, inputProof)` | Cast one encrypted ballot |
| `finalize()` | After the deadline, close + reveal in one transaction (anyone) |
| `getBallot(voter)` | Encrypted ballot handle — decryptable only by that voter |
| `getEncryptedTallies()` | Encrypted per-option tally handles |

Run a single test:

```bash
npx hardhat test --grep "openPoll"
```

<a id="network"></a>

## 🌐 Network

Everything runs on **Ethereum Sepolia** (chain ID `11155111`) — that is where the
Zama relayer and KMS live. There is no separate Zama testnet. The Hardhat test
suite runs against the in-process network using the FHEVM mock.

<a id="license"></a>

## 📄 License

Released under the [MIT License](./LICENSE).

<div align="center">

<sub>Built with ❤️ on the <a href="https://docs.zama.ai/fhevm">Zama fhEVM</a></sub>

</div>

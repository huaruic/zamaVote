// ZamaVote runs against standard Sepolia, where the Zama relayer / KMS live.
export const SEPOLIA_CHAIN_ID = 11155111;
export const SEPOLIA_RPC = "https://ethereum-sepolia.publicnode.com";
export const ETHERSCAN_BASE = "https://sepolia.etherscan.io";

// Deployed PollFactory address — set VITE_FACTORY_ADDRESS in frontend/.env.
// Every poll is created through this factory and listed from it.
export const FACTORY_ADDRESS = import.meta.env.VITE_FACTORY_ADDRESS;

// State enum mirror of contracts/ZamaVotePoll.sol.
export const PollState = {
  Setup: 0,
  Open: 1,
  Closed: 2,
  Revealed: 3,
} as const;

export const STATE_LABELS = ["Setup", "Open", "Closed", "Revealed"] as const;

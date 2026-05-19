import { http, createConfig } from "wagmi";
import { sepolia } from "wagmi/chains";
import { injected } from "wagmi/connectors";
import { SEPOLIA_RPC } from "./config";

export const wagmiConfig = createConfig({
  chains: [sepolia],
  // Target MetaMask explicitly: with several wallet extensions installed they
  // fight over window.ethereum, and a generic injected() connector can latch
  // onto another wallet's aggregator provider and fail to connect.
  connectors: [injected({ target: "metaMask" })],
  transports: {
    [sepolia.id]: http(SEPOLIA_RPC),
  },
});

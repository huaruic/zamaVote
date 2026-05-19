import { useReadContract } from "wagmi";
import { FACTORY_ADDRESS } from "./config";
import { POLL_FACTORY_ABI } from "./abi";

export interface FactoryData {
  configured: boolean;
  loading: boolean;
  polls: `0x${string}`[];
  refetch: () => void;
}

/** Reads every poll address created through the PollFactory. */
export function useFactory(): FactoryData {
  const { data, isLoading, refetch } = useReadContract({
    address: FACTORY_ADDRESS as `0x${string}`,
    abi: POLL_FACTORY_ABI,
    functionName: "getPolls",
    query: { enabled: Boolean(FACTORY_ADDRESS), refetchInterval: 15_000 },
  });

  return {
    configured: Boolean(FACTORY_ADDRESS),
    loading: isLoading,
    polls: (data as `0x${string}`[] | undefined) ?? [],
    refetch: () => void refetch(),
  };
}

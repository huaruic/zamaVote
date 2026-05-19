import { useAccount, useReadContracts } from "wagmi";
import { isAddress, zeroAddress } from "viem";
import { ZAMA_VOTE_POLL_ABI } from "./abi";

export interface PollData {
  address: `0x${string}`;
  configured: boolean;
  loading: boolean;
  question: string;
  options: string[];
  state: number;
  admin: `0x${string}`;
  deadline: bigint;
  voterCount: bigint;
  votedCount: bigint;
  isVoter: boolean;
  hasVoted: boolean;
  isAdmin: boolean;
  refetch: () => void;
}

/** Reads one poll's full state in a single multicall, role-aware for the connected wallet. */
export function usePoll(pollAddress?: string): PollData {
  const { address } = useAccount();
  const account = address ?? zeroAddress;
  const valid = Boolean(pollAddress) && isAddress(pollAddress ?? "");
  const pollAddr = (valid ? pollAddress : zeroAddress) as `0x${string}`;
  const poll = { address: pollAddr, abi: ZAMA_VOTE_POLL_ABI } as const;

  const { data, isLoading, refetch } = useReadContracts({
    query: { enabled: valid, refetchInterval: 12_000 },
    contracts: [
      { ...poll, functionName: "question" },
      { ...poll, functionName: "getOptions" },
      { ...poll, functionName: "state" },
      { ...poll, functionName: "admin" },
      { ...poll, functionName: "deadline" },
      { ...poll, functionName: "voterCount" },
      { ...poll, functionName: "votedCount" },
      { ...poll, functionName: "isVoter", args: [account] },
      { ...poll, functionName: "hasVoted", args: [account] },
    ],
  });

  const admin = (data?.[3]?.result as `0x${string}`) ?? zeroAddress;

  return {
    address: pollAddr,
    configured: valid,
    loading: isLoading,
    question: (data?.[0]?.result as string) ?? "",
    options: (data?.[1]?.result as string[]) ?? [],
    state: Number(data?.[2]?.result ?? 0),
    admin,
    deadline: (data?.[4]?.result as bigint) ?? 0n,
    voterCount: (data?.[5]?.result as bigint) ?? 0n,
    votedCount: (data?.[6]?.result as bigint) ?? 0n,
    isVoter: Boolean(data?.[7]?.result),
    hasVoted: Boolean(data?.[8]?.result),
    isAdmin:
      address !== undefined && admin.toLowerCase() === address.toLowerCase(),
    refetch: () => void refetch(),
  };
}

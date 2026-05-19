import { useEffect, useRef } from "react";
import { useWaitForTransactionReceipt, useWriteContract } from "wagmi";

/** Wraps a contract write + receipt wait, firing onConfirmed once mined. */
export function useTx(onConfirmed?: () => void) {
  const cb = useRef(onConfirmed);
  cb.current = onConfirmed;

  const { writeContract, data: hash, isPending, error, reset } = useWriteContract();
  const { isLoading: isMining, isSuccess } = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (isSuccess) cb.current?.();
  }, [isSuccess]);

  return {
    writeContract,
    hash,
    error,
    reset,
    isSuccess,
    busy: isPending || isMining,
    phase: isPending ? "awaiting signature" : isMining ? "mining" : "",
  };
}

/** Best-effort short message from a wagmi/viem error. */
export function txErrorMessage(error: unknown): string {
  if (!error) return "";
  const e = error as { shortMessage?: string; message?: string };
  return e.shortMessage ?? e.message ?? String(error);
}

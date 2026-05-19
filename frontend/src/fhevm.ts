/**
 * FHE client helpers built on @zama-fhe/relayer-sdk.
 *
 * - encryptVoteIndex: encrypts the chosen option index as an externalEuint8
 * - publicDecryptTally: decrypts a revealed (publicly decryptable) tally handle
 *
 * The SDK runtime is pulled with a dynamic import so the ~1MB wasm chunk only
 * loads when a voter actually encrypts or decrypts.
 */
import type { FhevmInstance } from "@zama-fhe/relayer-sdk/web";
import { SEPOLIA_RPC } from "./config";

let _instancePromise: Promise<FhevmInstance> | null = null;

/** Lazily create the FHE instance (global singleton). */
export async function getFhevmInstance(): Promise<FhevmInstance> {
  if (_instancePromise) return _instancePromise;
  const promise = (async () => {
    const { initSDK, createInstance, SepoliaConfig } = await import(
      "@zama-fhe/relayer-sdk/web"
    );
    await initSDK(); // loads tfhe.wasm
    return createInstance({ ...SepoliaConfig, network: SEPOLIA_RPC });
  })();
  _instancePromise = promise;
  // On failure, clear the cache so the next call can retry.
  promise.catch(() => {
    if (_instancePromise === promise) _instancePromise = null;
  });
  return promise;
}

/** Encrypt a chosen option index (0-7) into an externalEuint8 + proof. */
export async function encryptVoteIndex(
  contractAddress: `0x${string}`,
  voterAddress: `0x${string}`,
  index: number,
): Promise<{ handle: `0x${string}`; proof: `0x${string}` }> {
  const instance = await getFhevmInstance();
  const buffer = instance.createEncryptedInput(contractAddress, voterAddress);
  buffer.add8(index);
  const ciphertexts = await buffer.encrypt();
  return {
    handle: toHex(ciphertexts.handles[0]),
    proof: toHex(ciphertexts.inputProof),
  };
}

/** Public-decrypt one revealed tally handle into a vote count. */
export async function publicDecryptTally(handle: `0x${string}`): Promise<bigint> {
  const instance = await getFhevmInstance();
  const result: Record<string, unknown> = await instance.publicDecrypt([handle]);
  const raw =
    "clearValues" in result
      ? (result.clearValues as Record<string, unknown>)[handle]
      : result[handle];
  return BigInt(raw as bigint | number | string);
}

/** Signs an EIP-712 typed message — supplied by the component (wagmi). */
export type SignTypedData = (args: {
  domain: Record<string, unknown>;
  types: Record<string, unknown>;
  primaryType: string;
  message: Record<string, unknown>;
}) => Promise<`0x${string}`>;

/**
 * User-decrypt the caller's own encrypted ballot into the option index they
 * chose. Requires one wallet signature (an EIP-712 message — no gas) that
 * authorises the decryption; only the voter can decrypt their own ballot.
 */
export async function userDecryptOwnBallot(
  contractAddress: `0x${string}`,
  userAddress: `0x${string}`,
  handle: `0x${string}`,
  signTypedData: SignTypedData,
): Promise<bigint> {
  const instance = await getFhevmInstance();
  const keypair = instance.generateKeypair();
  const startTimeStamp = Math.floor(Date.now() / 1000);
  const durationDays = 1;
  const contractAddresses = [contractAddress];

  const eip712 = instance.createEIP712(
    keypair.publicKey,
    contractAddresses,
    startTimeStamp,
    durationDays,
  );

  const signature = await signTypedData({
    domain: eip712.domain as Record<string, unknown>,
    types: {
      UserDecryptRequestVerification:
        eip712.types.UserDecryptRequestVerification,
    },
    primaryType: "UserDecryptRequestVerification",
    message: eip712.message as Record<string, unknown>,
  });

  const result: Record<string, unknown> = await instance.userDecrypt(
    [{ handle, contractAddress }],
    keypair.privateKey,
    keypair.publicKey,
    signature,
    contractAddresses,
    userAddress,
    startTimeStamp,
    durationDays,
  );
  return BigInt(result[handle] as bigint | number | string);
}

function toHex(v: Uint8Array | string): `0x${string}` {
  if (typeof v === "string") {
    return (v.startsWith("0x") ? v : `0x${v}`) as `0x${string}`;
  }
  const hex = Array.from(v)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `0x${hex}` as `0x${string}`;
}

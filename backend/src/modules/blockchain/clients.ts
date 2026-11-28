import {
  createPublicClient,
  createWalletClient,
  fallback,
  http,
  type Chain,
  type PublicClient,
  type WalletClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat, sepolia } from "viem/chains";

function resolveChain(): Chain {
  const chainId = Number(process.env.CHAIN_ID ?? 31337);
  if (chainId === 11155111) return sepolia;
  return hardhat;
}

let cachedPublicClient: PublicClient | null = null;

export function getPublicClient(): PublicClient {
  if (cachedPublicClient) return cachedPublicClient;
  const chain = resolveChain();
  const primary = process.env.RPC_URL ?? process.env.RPC_URL_READ ?? "http://127.0.0.1:8545";
  const fallbackUrl = process.env.RPC_URL_FALLBACK;
  const transports = [http(primary)];
  if (fallbackUrl) transports.push(http(fallbackUrl));

  cachedPublicClient = createPublicClient({
    chain,
    transport: fallback(transports, { retryCount: 3 }),
  });
  return cachedPublicClient;
}

let cachedRelayers: {
  AUTOMATION: WalletClient;
  EVIDENCE_ANCHOR: WalletClient;
} | null = null;

export function getRelayerClients() {
  if (cachedRelayers) return cachedRelayers;
  const chain = resolveChain();
  const rpcUrl = process.env.RPC_URL ?? "http://127.0.0.1:8545";
  const autoKey = process.env.AUTOMATION_RELAYER_KEY as `0x${string}` | undefined;
  const anchorKey = process.env.EVIDENCE_ANCHOR_RELAYER_KEY as `0x${string}` | undefined;
  if (!autoKey || !anchorKey) {
    throw new Error("Relayer private keys are only available in worker --role=core");
  }
  cachedRelayers = {
    AUTOMATION: createWalletClient({
      chain,
      transport: http(rpcUrl),
      account: privateKeyToAccount(autoKey),
    }),
    EVIDENCE_ANCHOR: createWalletClient({
      chain,
      transport: http(rpcUrl),
      account: privateKeyToAccount(anchorKey),
    }),
  };
  return cachedRelayers;
}

export function getChainId(): number {
  return Number(process.env.CHAIN_ID ?? 31337);
}

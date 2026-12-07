const http = require("http");
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");
const {
  EdrContext,
  L1_CHAIN_TYPE,
  L1Hardfork,
  MineOrdering,
  l1GenesisState,
  l1HardforkToString,
  l1ProviderFactory,
  ContractDecoder,
} = require("@nomicfoundation/edr");
const { compileContract } = require("./compile");

const CHAIN_ID = 31337n;
const RPC_PORT = 8545;

// Cuentas deterministicas de desarrollo (equivalentes a Hardhat/Anvil)
const DEV_KEYS = [
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80", // Admin / Deployer
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d", // Jugador 1
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a", // Jugador 2
  "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6", // Oraculo ZKP
  "0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a", // Oraculo VRF
  "0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba", // Oraculo Precio ETH/CLP
];

async function main() {
  const artifact = compileContract();
  const ctx = new EdrContext();
  await ctx.registerProviderFactory(L1_CHAIN_TYPE, l1ProviderFactory());

  const wallets = DEV_KEYS.map((k) => new ethers.Wallet(k));
  const accountOverrides = wallets.map((w) => ({
    address: ethers.getBytes(w.address),
    balance: 1000n * 10n ** 18n,
  }));

  const edrProvider = await ctx.createProvider(
    L1_CHAIN_TYPE,
    {
      chainId: CHAIN_ID,
      networkId: CHAIN_ID,
      hardfork: l1HardforkToString(L1Hardfork.Cancun),
      allowBlocksWithSameTimestamp: true,
      allowUnlimitedContractSize: false,
      bailOnCallFailure: false,
      bailOnTransactionFailure: false,
      coinbase: ethers.getBytes(wallets[0].address),
      initialBaseFeePerGas: 1_000_000_000n,
      minGasPrice: 0n,
      mining: { autoMine: true, memPool: { order: MineOrdering.Fifo } },
      network: { genesisBlockGasLimit: 30_000_000n },
      observability: {},
      ownedAccounts: DEV_KEYS,
      precompileOverrides: [],
      genesisState: l1GenesisState(L1Hardfork.Cancun).concat(accountOverrides),
    },
    { enable: false, decodeConsoleLogInputsCallback: () => [], printLineCallback: () => {} },
    { subscriptionCallback: () => {} },
    new ContractDecoder()
  );

  // Desplegar CachipunArena automaticamente en el nodo local
  const adapter = {
    nextId: 1,
    async request({ method, params = [] }) {
      const res = await edrProvider.handleRequest(
        JSON.stringify({ jsonrpc: "2.0", id: this.nextId++, method, params })
      );
      const data = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
      if (data.error) throw new Error(data.error.message);
      if (method === "eth_estimateGas" && typeof data.result === "string") {
        const est = BigInt(data.result);
        return "0x" + ((est * 120n) / 100n).toString(16);
      }
      return data.result;
    },
  };
  const provider = new ethers.BrowserProvider(adapter, undefined, { cacheTimeout: -1 });
  const adminSigner = await provider.getSigner(wallets[0].address);
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, adminSigner);
  const deployed = await factory.deploy(wallets[3].address, wallets[4].address, wallets[5].address);
  await deployed.waitForDeployment();
  const contractAddress = await deployed.getAddress();

  const server = http.createServer((req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }

    if (req.method === "GET" && req.url === "/deployment") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(
        JSON.stringify({
          chainId: Number(CHAIN_ID),
          contractAddress,
          accounts: wallets.map((w, idx) => ({ role: idx, address: w.address })),
        })
      );
    }

    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", async () => {
      async function handleSingleRpc(item) {
        const result = await edrProvider.handleRequest(JSON.stringify(item));
        const out = typeof result.data === "string" ? JSON.parse(result.data) : { ...result.data };
        if (item.method === "eth_estimateGas" && typeof out.result === "string") {
          const est = BigInt(out.result);
          out.result = "0x" + ((est * 120n) / 100n).toString(16);
        }
        return {
          jsonrpc: out.jsonrpc || "2.0",
          id: out.id !== undefined ? out.id : item.id ?? null,
          ...(out.error ? { error: out.error } : { result: out.result }),
        };
      }

      try {
        const parsed = JSON.parse(body);
        if (Array.isArray(parsed)) {
          const batchResponses = [];
          for (const item of parsed) {
            batchResponses.push(await handleSingleRpc(item));
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(batchResponses));
          return;
        }
        const single = await handleSingleRpc(parsed);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(single));
      } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32603, message: err.message } }));
      }
    });
  });

  server.listen(RPC_PORT, "127.0.0.1", () => {
    console.log(`\nNodo EVM Local (EDR Cancun) activo en http://127.0.0.1:${RPC_PORT}`);
    console.log(`Chain ID: ${CHAIN_ID} | CachipunArena desplegado en: ${contractAddress}`);
    console.log(`Roles:`);
    console.log(`  Admin:      ${wallets[0].address}`);
    console.log(`  Jugador 1:  ${wallets[1].address}`);
    console.log(`  Jugador 2:  ${wallets[2].address}`);
    console.log(`  Oraculo ZKP:${wallets[3].address}`);
    console.log(`  Oraculo VRF:${wallets[4].address}`);
    console.log(`  Oraculo CLP:${wallets[5].address}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

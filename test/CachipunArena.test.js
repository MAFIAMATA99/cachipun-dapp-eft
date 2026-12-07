const assert = require("assert");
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
const { compileContract } = require("../scripts/compile");

const CHAIN_ID = 31337n;

// Cuentas deterministicas (Hardhat/Anvil) para medicion de gas 100% reproducible
const TEST_KEYS = [
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80", // Admin / Deployer
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d", // Jugador 1
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a", // Jugador 2
  "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6", // Oraculo ZKP
  "0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a", // Oraculo VRF
  "0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba", // Oraculo Precio ETH/CLP
];

class EdrEip1193Adapter {
  constructor(provider) {
    this.provider = provider;
    this.nextId = 1;
  }

  async request({ method, params = [] }) {
    const payload = JSON.stringify({
      jsonrpc: "2.0",
      id: this.nextId++,
      method,
      params,
    });
    const res = await this.provider.handleRequest(payload);
    const data = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
    if (data.error) {
      const err = new Error(data.error.message || "EDR RPC Error");
      err.data = data.error.data;
      err.code = data.error.code;
      throw err;
    }
    if (method === "eth_estimateGas" && typeof data.result === "string") {
      const est = BigInt(data.result);
      return "0x" + ((est * 120n) / 100n).toString(16);
    }
    return data.result;
  }
}

async function createLocalEvm() {
  const ctx = new EdrContext();
  await ctx.registerProviderFactory(L1_CHAIN_TYPE, l1ProviderFactory());

  const wallets = TEST_KEYS.map((k) => new ethers.Wallet(k));
  const accountOverrides = wallets.map((w) => ({
    address: ethers.getBytes(w.address),
    balance: 100n * 10n ** 18n,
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
      mining: {
        autoMine: true,
        memPool: { order: MineOrdering.Fifo },
      },
      network: {
        genesisBlockGasLimit: 30_000_000n,
      },
      observability: {},
      ownedAccounts: wallets.map((w) => w.privateKey),
      precompileOverrides: [],
      genesisState: l1GenesisState(L1Hardfork.Cancun).concat(accountOverrides),
    },
    {
      enable: false,
      decodeConsoleLogInputsCallback: () => [],
      printLineCallback: () => {},
    },
    { subscriptionCallback: () => {} },
    new ContractDecoder()
  );

  const eip1193 = new EdrEip1193Adapter(edrProvider);
  const browserProvider = new ethers.BrowserProvider(eip1193, undefined, { cacheTimeout: -1 });

  const signers = await Promise.all(
    wallets.map(async (w) => {
      return await browserProvider.getSigner(w.address);
    })
  );

  return { eip1193, browserProvider, signers };
}

async function expectRevert(promise, label) {
  let failed = false;
  try {
    const tx = await promise;
    if (tx && typeof tx.wait === "function") {
      await tx.wait();
    }
  } catch (err) {
    failed = true;
  }
  assert.strictEqual(failed, true, `Se esperaba revert en: ${label}`);
}

async function runTests() {
  console.log("=== 1. Compilando CachipunArena.sol ===");
  const artifact = compileContract();

  console.log("=== 2. Iniciando EVM Local (EDR Cancun) ===");
  const { eip1193, browserProvider, signers } = await createLocalEvm();
  const [admin, player1, player2, zkpOracle, vrfOracle, priceOracle] = signers;

  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, admin);
  const contract = await factory.deploy(zkpOracle.address, vrfOracle.address, priceOracle.address);
  await contract.waitForDeployment();
  const contractAddr = await contract.getAddress();
  console.log(`Contrato desplegado en: ${contractAddr}`);

  const results = [];
  const gasMetrics = {};
  function pass(name, detail) {
    results.push({ name, status: "PASS", detail });
    console.log(`[PASS] ${name} -> ${detail}`);
  }
  const deployRc = await contract.deploymentTransaction().wait();
  gasMetrics.deployContract = Number(deployRc.gasUsed);

  // Test 1: Estado inicial
  const sys0 = await contract.getSystemState();
  assert.strictEqual(sys0[0], 0n);
  assert.strictEqual(sys0[3], 300n);
  assert.strictEqual(sys0[4], 100n);
  assert.strictEqual(sys0[5], 2850000n);
  pass("Estado inicial del sistema", `TermsHash=${sys0[6].slice(0, 14)}... ETH/CLP=${sys0[5]}`);

  // Test 2: Oraculo ZKP Off-Chain (Ley 21.719)
  const nullifier1 = ethers.keccak256(ethers.toUtf8Bytes("rut-hash-offchain-p1-salt-991"));
  const nullifier2 = ethers.keccak256(ethers.toUtf8Bytes("rut-hash-offchain-p2-salt-882"));

  const zkpMsg1 = ethers.solidityPackedKeccak256(
    ["string", "uint256", "address", "address", "bytes32", "bool"],
    ["CACHIPUN_ZKP_ADULT", CHAIN_ID, contractAddr, player1.address, nullifier1, true]
  );
  const fakeZkpSig = await player1.signMessage(ethers.getBytes(zkpMsg1));
  await expectRevert(
    contract.connect(player1).verifyAgeWithZkpOracle(player1.address, nullifier1, true, fakeZkpSig),
    "Firma ZKP falsificada por usuario no oraculo"
  );

  const zkpSig1 = await zkpOracle.signMessage(ethers.getBytes(zkpMsg1));
  const rcZkp1 = await (await contract.connect(player1).verifyAgeWithZkpOracle(player1.address, nullifier1, true, zkpSig1)).wait();
  gasMetrics.verifyAgeZkp = Number(rcZkp1.gasUsed);

  const zkpMsg2 = ethers.solidityPackedKeccak256(
    ["string", "uint256", "address", "address", "bytes32", "bool"],
    ["CACHIPUN_ZKP_ADULT", CHAIN_ID, contractAddr, player2.address, nullifier2, true]
  );
  const zkpSig2 = await zkpOracle.signMessage(ethers.getBytes(zkpMsg2));
  await (await contract.connect(player2).verifyAgeWithZkpOracle(player2.address, nullifier2, true, zkpSig2)).wait();

  // Proteccion anti-Sybil: no permitir reutilizar el mismo nullifier en otra cuenta
  const zkpMsgSybil = ethers.solidityPackedKeccak256(
    ["string", "uint256", "address", "address", "bytes32", "bool"],
    ["CACHIPUN_ZKP_ADULT", CHAIN_ID, contractAddr, admin.address, nullifier1, true]
  );
  const zkpSigSybil = await zkpOracle.signMessage(ethers.getBytes(zkpMsgSybil));
  await expectRevert(
    contract.connect(admin).verifyAgeWithZkpOracle(admin.address, nullifier1, true, zkpSigSybil),
    "Reutilizacion de zkpNullifier en segunda billetera"
  );
  pass("Oraculo ZKP de mayoria de edad", "Rechaza firma falsa, bloquea Sybil (NullifierAlreadyUsed) y opera sin PII");

  // Test 3: Firma digital ECDSA de Terminos y Condiciones para iniciar
  await expectRevert(contract.connect(player1).createMatch(50, false), "Crear partida sin firmar terminos");

  const digest1 = await contract.getTermsAgreementDigest(player1.address);
  const sigTerms1 = await player1.signMessage(ethers.getBytes(digest1));
  const rcTerms1 = await (await contract.connect(player1).acceptTermsAndSign(sigTerms1)).wait();
  gasMetrics.acceptTermsAndSign = Number(rcTerms1.gasUsed);

  const digest2 = await contract.getTermsAgreementDigest(player2.address);
  const sigTerms2 = await player2.signMessage(ethers.getBytes(digest2));
  await (await contract.connect(player2).acceptTermsAndSign(sigTerms2)).wait();

  const prof1AfterTerms = await contract.getPlayerProfile(player1.address);
  assert.strictEqual(prof1AfterTerms.termsAccepted, true);
  assert.strictEqual(prof1AfterTerms.zkpAdultVerified, true);
  pass("Firma digital ECDSA para iniciar", "Validacion ecrecover exitosa para Jugador 1 y Jugador 2");

  // Test 4: Partida completa Commit-Reveal + Minting SBT Bronce
  const txCreate = await contract.connect(player1).createMatch(50, false);
  const rcCreate = await txCreate.wait();
  const rcJoin = await (await contract.connect(player2).joinMatch(1)).wait();
  gasMetrics.createMatch = Number(rcCreate.gasUsed);
  gasMetrics.joinMatch = Number(rcJoin.gasUsed);

  const salt1 = ethers.id("cachipun-salt-match1-player1");
  const salt2 = ethers.id("cachipun-salt-match1-player2");
  const move1 = 1; // Rock
  const move2 = 3; // Scissors

  const commit1 = ethers.solidityPackedKeccak256(["uint8", "bytes32", "address"], [move1, salt1, player1.address]);
  const commit2 = ethers.solidityPackedKeccak256(["uint8", "bytes32", "address"], [move2, salt2, player2.address]);

  const rcCommit1 = await (await contract.connect(player1).commitMove(1, commit1)).wait();
  const rcCommit2 = await (await contract.connect(player2).commitMove(1, commit2)).wait();
  gasMetrics.commitMoveP1 = Number(rcCommit1.gasUsed);
  gasMetrics.commitMoveP2 = Number(rcCommit2.gasUsed);

  // Intentar revelar jugada distinta al commit debe fallar
  await expectRevert(
    contract.connect(player1).revealMove(1, 2, salt1),
    "Reveal fraudulento con jugada distinta al compromiso"
  );

  const rcReveal1 = await (await contract.connect(player1).revealMove(1, move1, salt1)).wait();
  const txReveal2 = await contract.connect(player2).revealMove(1, move2, salt2);
  const rcReveal2 = await txReveal2.wait();
  gasMetrics.revealMoveP1 = Number(rcReveal1.gasUsed);
  gasMetrics.revealMoveP2AndSbt = Number(rcReveal2.gasUsed);

  const m1 = await contract.getMatch(1);
  assert.strictEqual(m1.winner, player1.address);
  assert.strictEqual(Number(m1.status), 4); // Resolved

  const prof1AfterWin = await contract.getPlayerProfile(player1.address);
  assert.strictEqual(prof1AfterWin.wins, 1n);
  assert.strictEqual(prof1AfterWin.reputationPoints, 150n); // 100 base + 50 stake
  assert.strictEqual(Number(prof1AfterWin.sbtTier), 1); // Bronce
  assert.strictEqual(await contract.balanceOf(player1.address), 1n);
  pass(
    "Flujo Commit-Reveal y SBT Bronce",
    `Ganador J1 (${player1.address.slice(0, 8)}...), Gas Create=${rcCreate.gasUsed}, Gas Reveal2=${rcReveal2.gasUsed}`
  );

  // Test 5: Soulbound Token no transferible (ERC-721 + ERC-5192)
  assert.strictEqual(await contract.supportsInterface("0x80ac58cd"), true); // ERC-721
  assert.strictEqual(await contract.supportsInterface("0xb45a3c0e"), true); // ERC-5192
  assert.strictEqual(await contract.locked(1), true);
  await expectRevert(
    contract.connect(player1).transferFrom(player1.address, player2.address, 1),
    "Transferencia de SBT prohibida"
  );
  await expectRevert(
    contract.connect(player1).approve(player2.address, 1),
    "Aprobacion de SBT prohibida"
  );
  pass("Restriccion Soulbound (ERC-721 / ERC-5192)", "locked(1)=true; transferFrom y approve revertidos on-chain");

  // Test 6: Oraculo VRF para desempate de torneo
  await (await contract.connect(player1).createMatch(20, true)).wait();
  await (await contract.connect(player2).joinMatch(2)).wait();
  const sA = ethers.id("cachipun-salt-match2-player1");
  const sB = ethers.id("cachipun-salt-match2-player2");
  const cA = ethers.solidityPackedKeccak256(["uint8", "bytes32", "address"], [2, sA, player1.address]);
  const cB = ethers.solidityPackedKeccak256(["uint8", "bytes32", "address"], [2, sB, player2.address]);
  await (await contract.connect(player1).commitMove(2, cA)).wait();
  await (await contract.connect(player2).commitMove(2, cB)).wait();
  await (await contract.connect(player1).revealMove(2, 2, sA)).wait();
  await (await contract.connect(player2).revealMove(2, 2, sB)).wait();

  const m2Wait = await contract.getMatch(2);
  assert.strictEqual(Number(m2Wait.status), 3); // AwaitingVrfTieBreak

  const randomWord = 777n; // Impar -> player2 gana
  const vrfDigest = ethers.solidityPackedKeccak256(
    ["string", "uint256", "address", "uint256", "uint256"],
    ["CACHIPUN_VRF", CHAIN_ID, contractAddr, 2, randomWord]
  );
  const vrfSig = await vrfOracle.signMessage(ethers.getBytes(vrfDigest));
  const rcVrf = await (await contract.fulfillVrfTieBreak(2, randomWord, vrfSig)).wait();
  gasMetrics.fulfillVrfTieBreak = Number(rcVrf.gasUsed);

  const m2Done = await contract.getMatch(2);
  assert.strictEqual(m2Done.winner, player2.address);
  pass("Oraculo VRF para desempate", "Empate Paper/Paper resuelto con randomWord=777 firmado por VRF");

  // Test 7: Oraculo referencial ETH/CLP con proteccion anti-replay (priceFeedNonce)
  const nonce0 = await contract.priceFeedNonce();
  assert.strictEqual(nonce0, 0n);
  const newRate = 3_100_000n;
  const priceDigest = ethers.solidityPackedKeccak256(
    ["string", "uint256", "address", "uint256", "uint256"],
    ["CACHIPUN_ETH_CLP", CHAIN_ID, contractAddr, nonce0, newRate]
  );
  const priceSig = await priceOracle.signMessage(ethers.getBytes(priceDigest));
  await (await contract.updateReferenceEthClpPrice(newRate, priceSig)).wait();
  assert.strictEqual(await contract.priceFeedNonce(), 1n);
  await expectRevert(
    contract.updateReferenceEthClpPrice(newRate, priceSig),
    "Replay de firma ETH/CLP antigua"
  );
  const clpCents = await contract.estimateGasCostInClpCents(120_000n, 1_000_000_000n);
  // 120000 * 1e9 wei = 0.00012 ETH * 3,100,000 CLP = 372 CLP = 37200 centavos
  assert.strictEqual(clpCents, 37200n);
  pass("Oraculo referencial ETH/CLP", `Anti-replay nonce OK; 120k gas @ 1 gwei = $${Number(clpCents) / 100} CLP`);

  // Test 8: Timeout anti-griefing en Commit y cancelacion de lobby sin oponente
  await (await contract.connect(player1).createMatch(10, false)).wait();
  await (await contract.connect(player2).joinMatch(3)).wait();
  const cT = ethers.solidityPackedKeccak256(["uint8", "bytes32", "address"], [1, sA, player1.address]);
  await (await contract.connect(player1).commitMove(3, cT)).wait();
  await eip1193.request({ method: "evm_increaseTime", params: [305] });
  await eip1193.request({ method: "evm_mine", params: [] });
  await (await contract.connect(player1).claimTimeoutWin(3)).wait();
  const m3 = await contract.getMatch(3);
  assert.strictEqual(m3.winner, player1.address);

  // Lobby expirado sin oponente + Fallback timeout de VRF
  await (await contract.connect(player1).createMatch(10, false)).wait();
  await eip1193.request({ method: "evm_increaseTime", params: [305] });
  await eip1193.request({ method: "evm_mine", params: [] });
  await (await contract.connect(player1).claimTimeoutWin(4)).wait();
  const m4 = await contract.getMatch(4);
  assert.strictEqual(Number(m4.status), 5); // CancelledByTimeout
  pass("Proteccion Timeout anti-abandono", "Victoria Commit reclamada y lobby expirado cancelado limpiamente");

  // Test 9: Gobernanza DAO-lite parametrica
  const rcProp = await (await contract.connect(player1).createGovernanceProposal("Reducir timeout a 180s y subir premio a 120 pts", 180, 120)).wait();
  const rcVote1 = await (await contract.connect(player1).voteOnProposal(1, true)).wait();
  await expectRevert(contract.connect(player1).voteOnProposal(1, true), "Doble voto DAO prohibido");
  await (await contract.connect(player2).voteOnProposal(1, true)).wait();
  const rcExec = await (await contract.executeGovernanceProposal(1)).wait();
  gasMetrics.createProposal = Number(rcProp.gasUsed);
  gasMetrics.voteDao = Number(rcVote1.gasUsed);
  gasMetrics.executeDao = Number(rcExec.gasUsed);
  const sysFinal = await contract.getSystemState();
  assert.strictEqual(sysFinal[3], 180n);
  assert.strictEqual(sysFinal[4], 120n);
  pass("Gobernanza DAO-lite parametrica", "Propuesta ejecutada (timeout=180s, pointsPerWin=120) sin doble voto");

  const totalCycleGas =
    gasMetrics.createMatch +
    gasMetrics.joinMatch +
    gasMetrics.commitMoveP1 +
    gasMetrics.commitMoveP2 +
    gasMetrics.revealMoveP1 +
    gasMetrics.revealMoveP2AndSbt;

  const reportPath = path.join(__dirname, "..", "build", "test-report.json");
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        compiler: artifact.compilerVersion,
        bytecodeSize: (artifact.bytecode.length - 2) / 2,
        contractAddress: contractAddr,
        totalTests: results.length,
        passed: results.length,
        totalCycleGas,
        gasMetrics,
        results,
      },
      null,
      2
    )
  );
  console.log(`\n=== TODAS LAS PRUEBAS PASARON (${results.length}/${results.length}) | Ciclo completo: ${totalCycleGas} gas ===`);
}

runTests().catch((err) => {
  console.error("ERROR EN PRUEBAS:", err);
  process.exit(1);
});

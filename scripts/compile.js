const fs = require("fs");
const path = require("path");
const solc = require("solc");

const ROOT = path.resolve(__dirname, "..");
const CONTRACT_PATH = path.join(ROOT, "contracts", "CachipunArena.sol");
const BUILD_DIR = path.join(ROOT, "build");
const DOCS_JS_DIR = path.join(ROOT, "docs", "js");

function compileContract() {
  const source = fs.readFileSync(CONTRACT_PATH, "utf8");
  const input = {
    language: "Solidity",
    sources: {
      "CachipunArena.sol": { content: source },
    },
    settings: {
      optimizer: { enabled: true, runs: 200 },
      viaIR: true,
      outputSelection: {
        "*": {
          "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object", "evm.gasEstimates"],
        },
      },
    },
  };

  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  const errors = output.errors || [];
  const fatal = errors.filter((e) => e.severity === "error");

  for (const err of errors) {
    console.log(`[solc ${err.severity}] ${err.formattedMessage}`);
  }
  if (fatal.length > 0) {
    process.exit(1);
  }

  const contract = output.contracts["CachipunArena.sol"]["CachipunArena"];
  const artifact = {
    contractName: "CachipunArena",
    compilerVersion: solc.version(),
    abi: contract.abi,
    bytecode: "0x" + contract.evm.bytecode.object,
    deployedBytecode: "0x" + contract.evm.deployedBytecode.object,
    gasEstimates: contract.evm.gasEstimates,
    sourceCode: source,
  };

  fs.mkdirSync(BUILD_DIR, { recursive: true });
  fs.mkdirSync(DOCS_JS_DIR, { recursive: true });

  fs.writeFileSync(path.join(BUILD_DIR, "CachipunArena.json"), JSON.stringify(artifact, null, 2));

  const frontendJs =
    "// Archivo autogenerado por scripts/compile.js — No editar manualmente\n" +
    `window.CACHIPUN_ARTIFACT = ${JSON.stringify({
      contractName: artifact.contractName,
      compilerVersion: artifact.compilerVersion,
      abi: artifact.abi,
      bytecode: artifact.bytecode,
      sourceCode: artifact.sourceCode,
    })};\n`;
  fs.writeFileSync(path.join(DOCS_JS_DIR, "contract-artifact.js"), frontendJs);

  console.log(`Compilacion exitosa: CachipunArena (${solc.version()})`);
  console.log(`Bytecode size: ${contract.evm.bytecode.object.length / 2} bytes`);
  return artifact;
}

if (require.main === module) {
  compileContract();
}

module.exports = { compileContract };

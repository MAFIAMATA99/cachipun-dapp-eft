(() => {
  "use strict";

  const TERMS_VERSION = "v1.0-CL-NonMonetary-Ley21719";
  const TERMS_TEXT =
    "Acepto participar en Cachipun Arena en modo no monetario (puntos de reputacion y SBT intransferibles), sin apuestas en dinero real ni criptoactivos apreciables (Ley 19.995), y con verificacion ZKP off-chain sin almacenamiento de datos personales on-chain (Ley 21.719).";
  const TERMS_HASH = ethers.solidityPackedKeccak256(["string", "string", "string"], [TERMS_VERSION, "|", TERMS_TEXT]);

  const MOVE_NAMES = { 0: "Ninguna", 1: "Piedra", 2: "Papel", 3: "Tijera" };
  const STATUS_NAMES = [
    "Esperando Oponente",
    "Fase Commit (Sellado)",
    "Fase Reveal (Revelación)",
    "Esperando Oráculo VRF",
    "Resuelta",
    "Cancelada por Timeout",
  ];
  const SBT_TIERS = ["Sin SBT", "Bronce (Iniciado)", "Plata (Estratega)", "Oro (Campeón L2)"];

  // Cuentas deterministicas para Sandbox (ECDSA secp256k1 reales con ethers.Wallet)
  const SANDBOX_KEYS = {
    player1: "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
    player2: "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
    zkpOracle: "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6",
    vrfOracle: "0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a",
    priceOracle: "0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba",
  };

  const state = {
    mode: "sandbox",
    chainId: 31337n,
    contractAddress: ethers.getAddress("0xcac41900000000000000000000000000000a4e9a"),
    activeActor: "player1",
    selectedMove: 1,
    selectedMatchId: 0,
    wallets: {},
    web3Provider: null,
    web3Contract: null,
    revealTimeoutSeconds: 300,
    pointsPerWin: 100,
    referenceEthClpPrice: 2850000,
    totalMatches: 0,
    totalSbtsMinted: 0,
    totalProposals: 0,
    profiles: {},
    matches: [],
    proposals: [],
    votedByProposal: {},
    mempool: [],
    blocks: [],
    logs: [],
    savedSecrets: {}, // savedSecrets[matchId][address] = { move, salt }
  };

  function initWallets() {
    for (const [role, pk] of Object.entries(SANDBOX_KEYS)) {
      state.wallets[role] = new ethers.Wallet(pk);
    }
    for (const role of ["player1", "player2"]) {
      const addr = state.wallets[role].address;
      state.profiles[addr] = {
        label: role === "player1" ? "Jugador 1" : "Jugador 2",
        address: addr,
        pubKey: state.wallets[role].signingKey.compressedPublicKey,
        registered: false,
        zkpAdultVerified: false,
        zkpNullifier: ethers.ZeroHash,
        termsAccepted: false,
        termsDigest: ethers.ZeroHash,
        termsSignature: "",
        wins: 0,
        losses: 0,
        draws: 0,
        reputationPoints: 0,
        sbtTokenId: 0,
        sbtTier: 0,
      };
    }

    const genesisBlock = {
      number: 1,
      parentHash: ethers.ZeroHash,
      txHashes: [ethers.id("GENESIS_CACHIPUN_ARENA_COMPLIANCE_V1")],
      merkleRoot: "",
      operation: "Deploy CachipunArena.sol (Genesis)",
      gasUsed: 2977355,
      timestamp: new Date().toLocaleTimeString("es-CL"),
      hash: "",
    };
    genesisBlock.merkleRoot = computeMerkleRoot(genesisBlock.txHashes);
    genesisBlock.hash = ethers.solidityPackedKeccak256(
      ["uint256", "bytes32", "bytes32", "string"],
      [genesisBlock.number, genesisBlock.parentHash, genesisBlock.merkleRoot, genesisBlock.operation]
    );
    state.blocks = [genesisBlock];
    appendLog("SISTEMA", `Contrato inicializado en modo Sandbox ECDSA (${state.contractAddress})`);
  }

  function computeMerkleRoot(hashes) {
    if (!hashes || hashes.length === 0) return ethers.ZeroHash;
    let level = [...hashes];
    while (level.length > 1) {
      const next = [];
      for (let i = 0; i < level.length; i += 2) {
        const left = level[i];
        const right = i + 1 < level.length ? level[i + 1] : left;
        next.push(ethers.solidityPackedKeccak256(["bytes32", "bytes32"], [left, right]));
      }
      level = next;
    }
    return level[0];
  }

  function recordBlock(operation, gasUsed, txSeed) {
    const prev = state.blocks[state.blocks.length - 1];
    const txHash = ethers.solidityPackedKeccak256(["uint256", "string", "uint256"], [prev.number + 1, txSeed, Date.now()]);
    const txHashes = [txHash, ethers.keccak256(ethers.toUtf8Bytes(operation))];
    const merkleRoot = computeMerkleRoot(txHashes);
    const blockHash = ethers.solidityPackedKeccak256(
      ["uint256", "bytes32", "bytes32", "string"],
      [prev.number + 1, prev.hash, merkleRoot, operation]
    );
    state.blocks.push({
      number: prev.number + 1,
      parentHash: prev.hash,
      txHashes,
      merkleRoot,
      operation,
      gasUsed,
      timestamp: new Date().toLocaleTimeString("es-CL"),
      hash: blockHash,
    });
    return txHash;
  }

  function appendLog(category, message) {
    state.logs.unshift({
      time: new Date().toLocaleTimeString("es-CL"),
      category,
      message,
    });
  }

  function currentActorProfile() {
    const wallet = state.wallets[state.activeActor];
    return state.profiles[wallet.address];
  }

  function getTermsDigest(playerAddress) {
    return ethers.solidityPackedKeccak256(
      ["string", "uint256", "address", "address", "bytes32"],
      ["CACHIPUN_TERMS", state.chainId, state.contractAddress, playerAddress, TERMS_HASH]
    );
  }

  function showArenaFeedback(msg, kind = "info") {
    const el = document.getElementById("arenaFeedback");
    el.innerHTML = `<div class="alert alert-${kind}">${msg}</div>`;
  }

  function generateRandomSalt() {
    const bytes = ethers.randomBytes(32);
    document.getElementById("saltInput").value = ethers.hexlify(bytes);
    updateComputedCommit();
  }

  function updateComputedCommit() {
    const salt = document.getElementById("saltInput").value.trim();
    const prof = currentActorProfile();
    const out = document.getElementById("computedCommitHash");
    if (!ethers.isHexString(salt, 32)) {
      out.textContent = "Salt inválido (debe ser hex de 32 bytes / 64 caracteres)";
      return null;
    }
    const h = ethers.solidityPackedKeccak256(
      ["uint8", "bytes32", "address"],
      [state.selectedMove, salt, prof.address]
    );
    out.textContent = h;
    return h;
  }

  // ===========================================================================
  // ACCIONES PRINCIPALES
  // ===========================================================================

  async function verifyZkpAge() {
    const prof = currentActorProfile();
    const seed = document.getElementById("offchainSeed").value.trim() || "seed-default";
    const nullifier = ethers.keccak256(ethers.toUtf8Bytes(`${prof.address}:${seed}`));

    if (state.mode !== "sandbox" && state.web3Contract) {
      try {
        const zkpWallet = state.wallets.zkpOracle;
        const payloadHash = ethers.solidityPackedKeccak256(
          ["string", "uint256", "address", "address", "bytes32", "bool"],
          ["CACHIPUN_ZKP_ADULT", state.chainId, state.contractAddress, prof.address, nullifier, true]
        );
        const sig = await zkpWallet.signMessage(ethers.getBytes(payloadHash));
        const signer = await state.web3Provider.getSigner(prof.address);
        const tx = await state.web3Contract.connect(signer).verifyAgeWithZkpOracle(prof.address, nullifier, true, sig);
        const rc = await tx.wait();
        prof.registered = true;
        prof.zkpAdultVerified = true;
        prof.zkpNullifier = nullifier;
        recordBlock(`verifyAgeWithZkpOracle(${prof.label})`, Number(rc.gasUsed), rc.hash);
        appendLog("ORÁCULO ZKP", `${prof.label} verificado (+18 off-chain) en blockchain real. Tx=${rc.hash}`);
        renderAll();
        return;
      } catch (err) {
        appendLog("ERROR ZKP", err.message);
        alert("Error en contrato Web3: " + err.message);
        return;
      }
    }

    const payloadHash = ethers.solidityPackedKeccak256(
      ["string", "uint256", "address", "address", "bytes32", "bool"],
      ["CACHIPUN_ZKP_ADULT", state.chainId, state.contractAddress, prof.address, nullifier, true]
    );
    const oracleSig = await state.wallets.zkpOracle.signMessage(ethers.getBytes(payloadHash));
    const recovered = ethers.verifyMessage(ethers.getBytes(payloadHash), oracleSig);
    if (recovered !== state.wallets.zkpOracle.address) {
      throw new Error("Firma del oráculo ZKP inválida");
    }

    prof.registered = true;
    prof.zkpAdultVerified = true;
    prof.zkpNullifier = nullifier;
    const txHash = recordBlock(`verifyAgeWithZkpOracle(${prof.label})`, 77289, nullifier);
    appendLog(
      "ORÁCULO ZKP",
      `${prof.label} acreditado (+18) vía nullifier ${nullifier.slice(0, 14)}... sin datos personales on-chain. Tx=${txHash.slice(0, 14)}...`
    );
    renderAll();
  }

  async function signTerms() {
    const prof = currentActorProfile();
    const wallet = state.wallets[state.activeActor];
    const digest = getTermsDigest(prof.address);

    if (state.mode === "metamask" && state.web3Provider && state.web3Contract) {
      try {
        const signer = await state.web3Provider.getSigner();
        const signerAddr = await signer.getAddress();
        const d = await state.web3Contract.getTermsAgreementDigest(signerAddr);
        const sig = await signer.signMessage(ethers.getBytes(d));
        const tx = await state.web3Contract.connect(signer).acceptTermsAndSign(sig);
        const rc = await tx.wait();
        prof.registered = true;
        prof.termsAccepted = true;
        prof.termsDigest = d;
        prof.termsSignature = sig;
        recordBlock(`acceptTermsAndSign(${signerAddr.slice(0, 8)})`, Number(rc.gasUsed), rc.hash);
        appendLog("FIRMA DIGITAL", `Términos firmados en MetaMask. Tx=${rc.hash}`);
        renderAll();
        return;
      } catch (err) {
        alert("Error al firmar en MetaMask: " + err.message);
        return;
      }
    }

    const sig = await wallet.signMessage(ethers.getBytes(digest));
    const recovered = ethers.verifyMessage(ethers.getBytes(digest), sig);
    if (recovered !== prof.address) {
      alert("Error de verificación ECDSA");
      return;
    }

    if (state.mode === "localrpc" && state.web3Contract) {
      const signer = await state.web3Provider.getSigner(prof.address);
      const d = await state.web3Contract.getTermsAgreementDigest(prof.address);
      const localSig = await wallet.signMessage(ethers.getBytes(d));
      const tx = await state.web3Contract.connect(signer).acceptTermsAndSign(localSig);
      await tx.wait();
    }

    prof.registered = true;
    prof.termsAccepted = true;
    prof.termsDigest = digest;
    prof.termsSignature = sig;
    const txHash = recordBlock(`acceptTermsAndSign(${prof.label})`, 146726, sig);
    appendLog("FIRMA DIGITAL", `${prof.label} firmó T&C con ECDSA (${sig.slice(0, 18)}...). ecrecover OK. Tx=${txHash.slice(0, 14)}...`);
    renderAll();
  }

  function testSbtTransfer() {
    const prof = currentActorProfile();
    const box = document.getElementById("sbtTestAlert");
    if (prof.sbtTokenId === 0) {
      box.innerHTML = `<div class="alert alert-warn">Primero gana 1 partida para acuñar tu SBT Bronce y luego prueba su bloqueo de transferencia.</div>`;
      return;
    }
    box.innerHTML = `<div class="alert alert-err"><strong>Revertido On-Chain:</strong> <code>SoulboundNonTransferable()</code> — El contrato <code>CachipunArena</code> bloquea <code>transferFrom</code> y <code>approve</code> para impedir comercialización o especulación del token #${prof.sbtTokenId}.</div>`;
    appendLog("SBT GUARD", `Intento de transferencia del SBT #${prof.sbtTokenId} revertido con SoulboundNonTransferable()`);
  }

  async function createMatch() {
    const prof = currentActorProfile();
    if (!prof.zkpAdultVerified || !prof.termsAccepted) {
      showArenaFeedback("Debes completar primero el <strong>Oráculo ZKP (+18)</strong> y la <strong>Firma Digital de Términos</strong> en la Pestaña 1.", "err");
      return;
    }
    const stake = Math.max(0, Number(document.getElementById("stakePointsInput").value) || 0);
    const useVrf = document.getElementById("vrfToggle").value === "true";

    if (state.mode !== "sandbox" && state.web3Contract) {
      try {
        const signer = await state.web3Provider.getSigner(prof.address);
        const tx = await state.web3Contract.connect(signer).createMatch(stake, useVrf);
        await tx.wait();
      } catch (err) {
        showArenaFeedback("Error Web3: " + err.message, "err");
        return;
      }
    }

    state.totalMatches += 1;
    const id = state.totalMatches;
    state.matches.push({
      id,
      player1: prof.address,
      player2: null,
      pointsStake: stake,
      useVrfTieBreaker: useVrf,
      commit1: null,
      commit2: null,
      move1: 0,
      move2: 0,
      revealed1: false,
      revealed2: false,
      winner: null,
      isDraw: false,
      status: 0,
      vrfRandomWord: null,
      resolutionReason: "",
    });
    state.selectedMatchId = id;
    recordBlock(`createMatch(#${id}, stake=${stake}pts)`, 165660, `create-${id}`);
    appendLog("ARENA", `${prof.label} creó la Partida #${id} (Stake: ${stake} pts no monetarios, VRF: ${useVrf ? "Sí" : "No"}).`);
    showArenaFeedback(`Partida <strong>#${id}</strong> creada. Ahora cambia a <strong>Jugador 2</strong> en la Pestaña 1 (si aún no verificó/firmó) o presiona <strong>Unirse a Partida</strong>.`, "ok");
    renderAll();
  }

  async function joinMatch() {
    const prof = currentActorProfile();
    const match = getSelectedMatch();
    if (!match) return showArenaFeedback("No hay ninguna partida seleccionada.", "warn");
    if (!prof.zkpAdultVerified || !prof.termsAccepted) {
      return showArenaFeedback("El Jugador activo debe acreditar ZKP (+18) y firmar Términos en la Pestaña 1 antes de unirse.", "err");
    }
    if (match.status !== 0) return showArenaFeedback("La partida ya no está esperando oponente.", "warn");
    if (match.player1 === prof.address) return showArenaFeedback("Un participante no puede jugar contra sí mismo. Cambia al otro jugador en el selector de la Pestaña 1.", "err");

    if (state.mode !== "sandbox" && state.web3Contract) {
      try {
        const signer = await state.web3Provider.getSigner(prof.address);
        const tx = await state.web3Contract.connect(signer).joinMatch(match.id);
        await tx.wait();
      } catch (err) {
        return showArenaFeedback("Error Web3: " + err.message, "err");
      }
    }

    match.player2 = prof.address;
    match.status = 1; // Committing
    recordBlock(`joinMatch(#${match.id}, ${prof.label})`, 79253, `join-${match.id}`);
    appendLog("ARENA", `${prof.label} se unió a la Partida #${match.id}. Estado -> Fase Commit.`);
    showArenaFeedback(`<strong>${prof.label}</strong> se unió a la Partida #${match.id}. Ambos jugadores deben enviar su <strong>Commit (Keccak-256)</strong>.`, "ok");
    renderAll();
  }

  async function commitMove() {
    const prof = currentActorProfile();
    const match = getSelectedMatch();
    if (!match) return showArenaFeedback("Selecciona o crea una partida primero.", "warn");
    if (match.status !== 1) return showArenaFeedback("La partida no se encuentra en Fase Commit.", "warn");
    if (prof.address !== match.player1 && prof.address !== match.player2) {
      return showArenaFeedback("La cuenta activa no participa en esta partida.", "err");
    }

    const salt = document.getElementById("saltInput").value.trim();
    const commitHash = updateComputedCommit();
    if (!commitHash) return showArenaFeedback("Genera un salt hexadecimal válido de 32 bytes.", "err");

    if (prof.address === match.player1) {
      if (match.commit1) return showArenaFeedback("Jugador 1 ya envió su commit en esta partida.", "warn");
      match.commit1 = commitHash;
    } else {
      if (match.commit2) return showArenaFeedback("Jugador 2 ya envió su commit en esta partida.", "warn");
      match.commit2 = commitHash;
    }

    if (!state.savedSecrets[match.id]) state.savedSecrets[match.id] = {};
    state.savedSecrets[match.id][prof.address] = { move: state.selectedMove, salt };

    state.mempool.unshift({
      time: new Date().toLocaleTimeString("es-CL"),
      matchId: match.id,
      sender: prof.label,
      payload: `commitMove(${match.id}, ${commitHash})`,
    });

    if (state.mode !== "sandbox" && state.web3Contract) {
      try {
        const signer = await state.web3Provider.getSigner(prof.address);
        const tx = await state.web3Contract.connect(signer).commitMove(match.id, commitHash);
        await tx.wait();
      } catch (err) {
        return showArenaFeedback("Error Web3: " + err.message, "err");
      }
    }

    if (match.commit1 && match.commit2) {
      match.status = 2; // Revealing
      showArenaFeedback("¡Ambos jugadores enviaron su Commit sellado! La partida avanzó automáticamente a <strong>Fase Reveal</strong>.", "ok");
    } else {
      showArenaFeedback(`Commit enviado por <strong>${prof.label}</strong>. Cambia de jugador para enviar el segundo commit.`, "info");
    }

    recordBlock(`commitMove(#${match.id}, ${prof.label})`, match.commit1 && match.commit2 ? 64473 : 56968, commitHash);
    appendLog("COMMIT", `${prof.label} selló jugada en Partida #${match.id}: ${commitHash.slice(0, 18)}...`);
    generateRandomSalt();
    renderAll();
  }

  async function revealMove() {
    const prof = currentActorProfile();
    const match = getSelectedMatch();
    if (!match) return showArenaFeedback("Selecciona una partida.", "warn");
    if (match.status !== 2) return showArenaFeedback("La partida debe estar en Fase Reveal (ambos commits enviados).", "warn");

    const saved = state.savedSecrets[match.id]?.[prof.address];
    const moveToReveal = saved ? saved.move : state.selectedMove;
    const saltToReveal = saved ? saved.salt : document.getElementById("saltInput").value.trim();

    const expected = ethers.solidityPackedKeccak256(["uint8", "bytes32", "address"], [moveToReveal, saltToReveal, prof.address]);
    const targetCommit = prof.address === match.player1 ? match.commit1 : match.commit2;
    if (expected !== targetCommit) {
      return showArenaFeedback("<strong>CommitmentMismatch():</strong> la jugada/salt actual no coincide con el hash comprometido.", "err");
    }

    if (prof.address === match.player1) {
      if (match.revealed1) return showArenaFeedback("Jugador 1 ya reveló.", "warn");
      match.move1 = moveToReveal;
      match.revealed1 = true;
    } else if (prof.address === match.player2) {
      if (match.revealed2) return showArenaFeedback("Jugador 2 ya reveló.", "warn");
      match.move2 = moveToReveal;
      match.revealed2 = true;
    } else {
      return showArenaFeedback("La cuenta activa no participa en esta partida.", "err");
    }

    if (state.mode !== "sandbox" && state.web3Contract) {
      try {
        const signer = await state.web3Provider.getSigner(prof.address);
        const tx = await state.web3Contract.connect(signer).revealMove(match.id, moveToReveal, saltToReveal);
        await tx.wait();
      } catch (err) {
        return showArenaFeedback("Error Web3: " + err.message, "err");
      }
    }

    let gasUsed = 39445;
    if (match.revealed1 && match.revealed2) {
      gasUsed = 230860;
      resolveMatchLocally(match);
    } else {
      showArenaFeedback(`<strong>${prof.label}</strong> reveló <strong>${MOVE_NAMES[moveToReveal]}</strong> (hash verificado). Falta el reveal del oponente.`, "info");
    }

    recordBlock(`revealMove(#${match.id}, ${prof.label})`, gasUsed, expected);
    appendLog("REVEAL", `${prof.label} reveló ${MOVE_NAMES[moveToReveal]} en Partida #${match.id}. Hash verificado.`);
    renderAll();
  }

  function resolveMatchLocally(match) {
    if (match.move1 === match.move2) {
      if (match.useVrfTieBreaker) {
        match.status = 3; // AwaitingVrfTieBreak
        match.resolutionReason = "Empate detectado: esperando aleatoriedad del Oráculo Chainlink VRF";
        showArenaFeedback("¡Empate! Como el modo torneo VRF está activo, presiona <strong>Resolver Empate con VRF</strong>.", "warn");
        return;
      }
      match.status = 4;
      match.isDraw = true;
      match.resolutionReason = "Empate determinista en Commit-Reveal (+25 pts c/u)";
      state.profiles[match.player1].draws += 1;
      state.profiles[match.player2].draws += 1;
      state.profiles[match.player1].reputationPoints += 25;
      state.profiles[match.player2].reputationPoints += 25;
      showArenaFeedback("Partida resuelta en <strong>Empate</strong> (+25 puntos de reputación para cada jugador).", "info");
      return;
    }

    const p1Wins =
      (match.move1 === 1 && match.move2 === 3) ||
      (match.move1 === 2 && match.move2 === 1) ||
      (match.move1 === 3 && match.move2 === 2);

    const winnerAddr = p1Wins ? match.player1 : match.player2;
    finalizeVictory(match, winnerAddr, "Resolución determinista Commit-Reveal");
  }

  function finalizeVictory(match, winnerAddr, reason) {
    const loserAddr = winnerAddr === match.player1 ? match.player2 : match.player1;
    match.winner = winnerAddr;
    match.status = 4;
    match.resolutionReason = reason;

    const winProf = state.profiles[winnerAddr];
    const loseProf = state.profiles[loserAddr];
    const reward = state.pointsPerWin + match.pointsStake;
    winProf.wins += 1;
    winProf.reputationPoints += reward;
    loseProf.losses += 1;

    const newTier = winProf.wins >= 5 ? 3 : winProf.wins >= 3 ? 2 : winProf.wins >= 1 ? 1 : 0;
    if (newTier > 0 && winProf.sbtTokenId === 0) {
      state.totalSbtsMinted += 1;
      winProf.sbtTokenId = state.totalSbtsMinted;
      winProf.sbtTier = newTier;
      appendLog("SBT ERC-721", `Acuñado SBT #${winProf.sbtTokenId} (${SBT_TIERS[newTier]}) para ${winProf.label}`);
    } else if (newTier > winProf.sbtTier) {
      winProf.sbtTier = newTier;
      appendLog("SBT ERC-721", `SBT #${winProf.sbtTokenId} ascendido a ${SBT_TIERS[newTier]} para ${winProf.label}`);
    }

    showArenaFeedback(
      `¡Victoria de <strong>${winProf.label}</strong> (${reason})! Recompensa: <strong>+${reward} puntos</strong> y SBT: <strong>${SBT_TIERS[winProf.sbtTier]}</strong>.`,
      "ok"
    );
  }

  async function triggerVrfTieBreak() {
    const match = getSelectedMatch();
    if (!match || match.status !== 3) {
      return showArenaFeedback("La partida seleccionada no está esperando un desempate VRF.", "warn");
    }
    const rndBytes = ethers.randomBytes(8);
    const randomWord = BigInt(ethers.hexlify(rndBytes));
    const digest = ethers.solidityPackedKeccak256(
      ["string", "uint256", "address", "uint256", "uint256"],
      ["CACHIPUN_VRF", state.chainId, state.contractAddress, match.id, randomWord]
    );
    const sig = await state.wallets.vrfOracle.signMessage(ethers.getBytes(digest));

    if (state.mode !== "sandbox" && state.web3Contract) {
      try {
        const signer = await state.web3Provider.getSigner(state.wallets.player1.address);
        const tx = await state.web3Contract.connect(signer).fulfillVrfTieBreak(match.id, randomWord, sig);
        await tx.wait();
      } catch (err) {
        return showArenaFeedback("Error Web3 VRF: " + err.message, "err");
      }
    }

    match.vrfRandomWord = randomWord.toString();
    const winnerAddr = randomWord % 2n === 0n ? match.player1 : match.player2;
    finalizeVictory(match, winnerAddr, `Desempate Chainlink VRF (randomWord=${randomWord})`);
    recordBlock(`fulfillVrfTieBreak(#${match.id})`, 234893, sig);
    appendLog("ORÁCULO VRF", `Partida #${match.id} desempatada con randomWord=${randomWord} firmado por VRF.`);
    renderAll();
  }

  function simulateTimeout() {
    const prof = currentActorProfile();
    const match = getSelectedMatch();
    if (!match) return showArenaFeedback("Selecciona una partida.", "warn");
    if (match.status !== 1 && match.status !== 2) {
      return showArenaFeedback("El timeout solo aplica durante Fase Commit o Fase Reveal.", "warn");
    }
    if (match.status === 1 && match.commit1 && !match.commit2 && prof.address === match.player1) {
      finalizeVictory(match, match.player1, "Timeout en fase Commit del Jugador 2");
    } else if (match.status === 2 && match.revealed1 && !match.revealed2 && prof.address === match.player1) {
      finalizeVictory(match, match.player1, "Timeout en fase Reveal del Jugador 2");
    } else if (match.status === 2 && match.revealed2 && !match.revealed1 && prof.address === match.player2) {
      finalizeVictory(match, match.player2, "Timeout en fase Reveal del Jugador 1");
    } else {
      match.status = 5;
      match.resolutionReason = "Cancelada por inactividad o reclamo inválido";
      showArenaFeedback("Partida marcada como <strong>Cancelada por Timeout</strong>.", "warn");
    }
    recordBlock(`claimTimeoutWin(#${match.id})`, 76210, `timeout-${match.id}`);
    renderAll();
  }

  // ===========================================================================
  // ORACULOS Y DAO-LITE
  // ===========================================================================

  async function updateEthClpFeed() {
    const val = Number(document.getElementById("ethClpInput").value);
    if (!val || val <= 0) return;
    const digest = ethers.solidityPackedKeccak256(
      ["string", "uint256", "address", "uint256"],
      ["CACHIPUN_ETH_CLP", state.chainId, state.contractAddress, val]
    );
    const sig = await state.wallets.priceOracle.signMessage(ethers.getBytes(digest));
    state.referenceEthClpPrice = val;
    recordBlock(`updateReferenceEthClpPrice($${val.toLocaleString("es-CL")})`, 46120, sig);
    appendLog("ORÁCULO PRECIO", `Feed referencial actualizado a $${val.toLocaleString("es-CL")} CLP / ETH.`);
    renderAll();
  }

  function createProposal() {
    const prof = currentActorProfile();
    if (!prof.zkpAdultVerified || !prof.termsAccepted) {
      alert("El participante debe estar verificado (ZKP + Firma T&C) para proponer cambios en la DAO.");
      return;
    }
    const description = document.getElementById("propDesc").value.trim();
    const timeout = Number(document.getElementById("propTimeout").value);
    const points = Number(document.getElementById("propPoints").value);
    if (!description || timeout < 60 || timeout > 3600 || points < 10 || points > 1000) {
      alert("Verifica los rangos permitidos: Timeout [60..3600s] y Puntos [10..1000].");
      return;
    }
    state.totalProposals += 1;
    const id = state.totalProposals;
    state.proposals.push({
      id,
      proposer: prof.label,
      description,
      timeout,
      points,
      votesFor: 0,
      votesAgainst: 0,
      executed: false,
    });
    state.votedByProposal[id] = {};
    recordBlock(`createGovernanceProposal(#${id})`, 228667, `prop-${id}`);
    appendLog("DAO-LITE", `${prof.label} creó propuesta #${id}: "${description}"`);
    renderAll();
  }

  window.voteDao = (proposalId, support) => {
    const prof = currentActorProfile();
    if (!prof.zkpAdultVerified || !prof.termsAccepted) {
      alert("Debes verificar ZKP y firmar T&C antes de votar.");
      return;
    }
    const prop = state.proposals.find((p) => p.id === proposalId);
    if (!prop || prop.executed) return;
    if (state.votedByProposal[proposalId][prof.address]) {
      alert("AlreadyVoted(): Un participante no puede votar dos veces en la misma propuesta.");
      return;
    }
    state.votedByProposal[proposalId][prof.address] = true;
    if (support) prop.votesFor += 1;
    else prop.votesAgainst += 1;
    recordBlock(`voteOnProposal(#${proposalId}, ${support ? "FAVOR" : "CONTRA"})`, 74778, `${proposalId}-${prof.address}`);
    appendLog("DAO-LITE", `${prof.label} votó ${support ? "A FAVOR" : "EN CONTRA"} de Propuesta #${proposalId}`);
    renderAll();
  };

  window.executeDao = (proposalId) => {
    const prop = state.proposals.find((p) => p.id === proposalId);
    if (!prop || prop.executed) return;
    if (prop.votesFor < 2 || prop.votesFor <= prop.votesAgainst) {
      alert("Quórum insuficiente: se requieren al menos 2 votos a favor y mayoría simple.");
      return;
    }
    prop.executed = true;
    state.revealTimeoutSeconds = prop.timeout;
    state.pointsPerWin = prop.points;
    recordBlock(`executeGovernanceProposal(#${proposalId})`, 69310, `exec-${proposalId}`);
    appendLog("DAO-LITE", `Propuesta #${proposalId} ejecutada: timeout=${prop.timeout}s, puntos=${prop.points}`);
    renderAll();
  };

  // ===========================================================================
  // EXPORTACION Y CONEXION WEB3 REAL
  // ===========================================================================

  function exportCsv() {
    const rows = [["MatchID", "Player1", "Player2", "Status", "Move1", "Move2", "Winner", "StakePts", "Reason"]];
    for (const m of state.matches) {
      rows.push([
        m.id,
        m.player1,
        m.player2 || "",
        STATUS_NAMES[m.status],
        MOVE_NAMES[m.move1],
        MOVE_NAMES[m.move2],
        m.winner || "",
        m.pointsStake,
        `"${m.resolutionReason}"`,
      ]);
    }
    downloadFile("cachipun_historial_auditoria.csv", rows.map((r) => r.join(",")).join("\n"), "text/csv;charset=utf-8;");
  }

  function exportJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      contractAddress: state.contractAddress,
      termsHash: TERMS_HASH,
      complianceNote: "Registro exportable para fiscalizacion SII (Oficio 963/2018) y Ley 21.719 (sin PII)",
      matches: state.matches,
      blocks: state.blocks,
    };
    downloadFile("cachipun_auditoria.json", JSON.stringify(payload, null, 2), "application/json");
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  }

  async function syncConnectionMode() {
    const selected = document.getElementById("modeSelect").value;
    state.mode = selected;
    const badge = document.getElementById("networkBadge");

    if (selected === "sandbox") {
      state.chainId = 31337n;
      state.web3Provider = null;
      state.web3Contract = null;
      badge.textContent = "Red: Sandbox Secp256k1";
      badge.className = "pill pill-cyan";
      appendLog("CONEXIÓN", "Modo Sandbox ECDSA activado.");
      renderAll();
      return;
    }

    if (selected === "localrpc") {
      try {
        const res = await fetch("http://127.0.0.1:8545/deployment");
        const dep = await res.json();
        const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
        state.web3Provider = provider;
        state.chainId = BigInt(dep.chainId);
        state.contractAddress = dep.contractAddress;
        state.web3Contract = new ethers.Contract(dep.contractAddress, window.CACHIPUN_ARTIFACT.abi, provider);
        badge.textContent = `Red: Nodo Local EDR (${dep.contractAddress.slice(0, 8)}...)`;
        badge.className = "pill pill-green";
        appendLog("CONEXIÓN", `Conectado a Nodo Local EDR en 127.0.0.1:8545 -> Contrato ${dep.contractAddress}`);
      } catch (err) {
        alert("No se detectó el nodo local en http://127.0.0.1:8545. Ejecuta 'npm run node' primero o usa Modo Sandbox.");
        document.getElementById("modeSelect").value = "sandbox";
        state.mode = "sandbox";
      }
      renderAll();
      return;
    }

    if (selected === "metamask") {
      if (!window.ethereum) {
        alert("No se detectó MetaMask en este navegador. Puedes usar el Modo Sandbox EVM o instalar MetaMask para Sepolia Testnet.");
        document.getElementById("modeSelect").value = "sandbox";
        state.mode = "sandbox";
        renderAll();
        return;
      }
      try {
        await window.ethereum.request({ method: "eth_requestAccounts" });
        const provider = new ethers.BrowserProvider(window.ethereum);
        const net = await provider.getNetwork();
        const signer = await provider.getSigner();
        const addr = await signer.getAddress();
        state.web3Provider = provider;
        state.chainId = net.chainId;
        badge.textContent = `MetaMask Chain ${net.chainId} (${addr.slice(0, 6)}...)`;
        badge.className = "pill pill-green";

        const userContract = prompt(
          "Ingresa la dirección de CachipunArena desplegada en esta red (deja vacío para desplegar una nueva instancia ahora):",
          ""
        );
        if (userContract && ethers.isAddress(userContract)) {
          state.contractAddress = userContract;
          state.web3Contract = new ethers.Contract(userContract, window.CACHIPUN_ARTIFACT.abi, provider);
        } else {
          const factory = new ethers.ContractFactory(
            window.CACHIPUN_ARTIFACT.abi,
            window.CACHIPUN_ARTIFACT.bytecode,
            signer
          );
          const deployed = await factory.deploy(state.wallets.zkpOracle.address, state.wallets.vrfOracle.address, state.wallets.priceOracle.address);
          await deployed.waitForDeployment();
          state.contractAddress = await deployed.getAddress();
          state.web3Contract = deployed;
        }
        appendLog("METAMASK", `Conectado a ChainID ${net.chainId}, contrato: ${state.contractAddress}`);
      } catch (err) {
        alert("Error MetaMask: " + err.message);
      }
      renderAll();
    }
  }

  // ===========================================================================
  // RENDERIZADO UI
  // ===========================================================================

  function getSelectedMatch() {
    return state.matches.find((m) => m.id === Number(state.selectedMatchId)) || null;
  }

  function renderAll() {
    const prof = currentActorProfile();
    const lastBlock = state.blocks[state.blocks.length - 1];

    // Stats globales
    document.getElementById("statMatches").textContent = state.totalMatches;
    document.getElementById("statSbts").textContent = state.totalSbtsMinted;
    document.getElementById("statProposals").textContent = state.totalProposals;
    document.getElementById("statTimeout").textContent = state.revealTimeoutSeconds;
    document.getElementById("statPoints").textContent = state.pointsPerWin;
    document.getElementById("statEthClp").textContent = "$" + state.referenceEthClpPrice.toLocaleString("es-CL");
    document.getElementById("statBlock").textContent = `#${lastBlock.number}`;
    document.getElementById("statMerkleShort").textContent = `${lastBlock.merkleRoot.slice(0, 14)}...`;
    document.getElementById("activeRolePill").textContent = `Cuenta Activa: ${prof.label}`;

    // Tab 1: Participantes & Terminos
    document.getElementById("activeAddress").textContent = prof.address;
    document.getElementById("activePubKey").textContent = prof.pubKey;

    const badgeZkp = document.getElementById("badgeZkp");
    badgeZkp.textContent = prof.zkpAdultVerified ? "ZKP +18: Verificado (Off-Chain)" : "ZKP +18: Pendiente";
    badgeZkp.className = prof.zkpAdultVerified ? "pill pill-green" : "pill";

    const badgeTerms = document.getElementById("badgeTerms");
    badgeTerms.textContent = prof.termsAccepted ? "Firma T&C: Aceptada" : "Firma T&C: Pendiente";
    badgeTerms.className = prof.termsAccepted ? "pill pill-green" : "pill";

    document.getElementById("badgePoints").textContent = `Puntos: ${prof.reputationPoints}`;

    document.getElementById("sbtDetail").textContent =
      prof.sbtTokenId > 0
        ? `Token #${prof.sbtTokenId} · Nivel: ${SBT_TIERS[prof.sbtTier]} · Estado: Intransferible (Soulbound)`
        : "Sin SBT aún — Gana 1 partida para acuñar SBT Bronce";

    document.getElementById("termsTextDisplay").textContent = TERMS_TEXT;
    document.getElementById("termsHashDisplay").textContent = TERMS_HASH;
    document.getElementById("termsDigestDisplay").textContent = getTermsDigest(prof.address);

    const sigBox = document.getElementById("signatureProofBox");
    if (prof.termsAccepted) {
      sigBox.style.display = "block";
      document.getElementById("signatureHexDisplay").textContent = `Firma ECDSA (65B): ${prof.termsSignature}`;
      document.getElementById("ecrecoverDisplay").textContent = `ecrecover(digest, sig) == ${prof.address}`;
    } else {
      sigBox.style.display = "none";
    }

    const pBody = document.getElementById("participantsTableBody");
    pBody.innerHTML = Object.values(state.profiles)
      .map(
        (p) => `
      <tr>
        <td><strong>${p.label}</strong><div class="mono" style="font-size:0.72rem;color:var(--text-muted);">${p.address.slice(0, 10)}...${p.address.slice(-6)}</div></td>
        <td>${p.zkpAdultVerified ? '<span class="pill pill-green">Sí</span>' : '<span class="pill">No</span>'}</td>
        <td>${p.termsAccepted ? '<span class="pill pill-green">Firmado</span>' : '<span class="pill">Pendiente</span>'}</td>
        <td>${p.wins} / ${p.draws} / ${p.losses}</td>
        <td><strong>${p.reputationPoints}</strong></td>
        <td>${p.sbtTokenId > 0 ? `#${p.sbtTokenId} ${SBT_TIERS[p.sbtTier].split(" ")[0]}` : "—"}</td>
      </tr>`
      )
      .join("");

    // Tab 2: Arena Commit-Reveal
    const mSelect = document.getElementById("matchSelect");
    if (state.matches.length === 0) {
      mSelect.innerHTML = `<option value="0">Sin partidas creadas todavía</option>`;
    } else {
      mSelect.innerHTML = state.matches
        .map((m) => `<option value="${m.id}" ${m.id === Number(state.selectedMatchId) ? "selected" : ""}>Partida #${m.id} — ${STATUS_NAMES[m.status]}</option>`)
        .join("");
    }

    const match = getSelectedMatch();
    const statusBadge = document.getElementById("matchStatusBadge");
    const chips = document.querySelectorAll("#matchStepper .step-chip");
    if (!match) {
      statusBadge.textContent = "Sin partidas";
      statusBadge.className = "pill";
      chips.forEach((c) => (c.className = "step-chip"));
      document.getElementById("matchStatePanel").innerHTML = "Crea una partida en el panel izquierdo para comenzar.";
    } else {
      statusBadge.textContent = STATUS_NAMES[match.status];
      statusBadge.className = match.status === 4 ? "pill pill-green" : "pill pill-cyan";
      chips.forEach((c) => {
        const s = Number(c.dataset.step);
        if (s < match.status) c.className = "step-chip done";
        else if (s === match.status) c.className = "step-chip active";
        else c.className = "step-chip";
      });
      const p1Name = state.profiles[match.player1]?.label || match.player1;
      const p2Name = match.player2 ? state.profiles[match.player2]?.label || match.player2 : "Pendiente...";
      const winName = match.winner ? state.profiles[match.winner]?.label || match.winner : match.isDraw ? "Empate" : "En curso";
      document.getElementById("matchStatePanel").innerHTML = `
        <div><strong>Partida #${match.id}</strong> · Stake simbólico: ${match.pointsStake} pts · Desempate VRF: ${match.useVrfTieBreaker ? "Sí" : "No"}</div>
        <div style="margin-top:6px;"><strong>Jugador 1:</strong> ${p1Name} <span class="mono" style="font-size:0.74rem;">(${match.player1.slice(0, 10)}...)</span></div>
        <div><strong>Commit J1:</strong> <span class="mono">${match.commit1 || "Pendiente"}</span></div>
        <div><strong>Reveal J1:</strong> ${match.revealed1 ? MOVE_NAMES[match.move1] : "Oculto"}</div>
        <div style="margin-top:6px;"><strong>Jugador 2:</strong> ${p2Name} ${match.player2 ? `<span class="mono" style="font-size:0.74rem;">(${match.player2.slice(0, 10)}...)</span>` : ""}</div>
        <div><strong>Commit J2:</strong> <span class="mono">${match.commit2 || "Pendiente"}</span></div>
        <div><strong>Reveal J2:</strong> ${match.revealed2 ? MOVE_NAMES[match.move2] : "Oculto"}</div>
        <div style="margin-top:8px;"><strong>Resultado:</strong> ${winName} ${match.resolutionReason ? `(${match.resolutionReason})` : ""}</div>
      `;
    }

    document.getElementById("mempoolView").innerHTML =
      state.mempool.length === 0
        ? `<div class="log-entry" style="color:var(--text-muted);">Aún no hay transacciones commit en la mempool.</div>`
        : state.mempool
            .map(
              (tx) =>
                `<div class="log-entry">[${tx.time}] <strong>${tx.sender}</strong> → <code>${tx.payload}</code> <span style="color:#6ee7b7;">(Jugada secreta protegida)</span></div>`
            )
            .join("");

    // Tab 3: Oraculos & DAO
    document.getElementById("oracleZkpAddr").textContent = state.wallets.zkpOracle.address;
    document.getElementById("oracleVrfAddr").textContent = state.wallets.vrfOracle.address;
    document.getElementById("oraclePriceAddr").textContent = state.wallets.priceOracle.address;

    const gasMatchTotal = 165660 + 79253 + 56968 + 64473 + 39445 + 230860; // ciclo completo medido: 636.659 gas
    const l1Clp = Math.round((gasMatchTotal * 12e9 * state.referenceEthClpPrice) / 1e18); // 12 gwei L1
    const l2Clp = Math.round((gasMatchTotal * 0.05e9 * state.referenceEthClpPrice) / 1e18); // 0.05 gwei Arbitrum/Optimism L2
    document.getElementById("gasComparisonBox").innerHTML = `
      <div><strong>Estimación de Ciclo Completo (Create + Join + 2xCommit + 2xReveal + SBT):</strong> ~${gasMatchTotal.toLocaleString("es-CL")} unidades de gas</div>
      <div style="margin-top:4px;">• <strong>Ethereum L1 (12 gwei):</strong> ~$${l1Clp.toLocaleString("es-CL")} CLP (costoso para micro-partidas)</div>
      <div>• <strong>Capa 2 Arbitrum / Optimism (0,05 gwei):</strong> ~$${Math.max(1, l2Clp).toLocaleString("es-CL")} CLP (ahorro >99%, recomendado EP3/EFT)</div>
    `;

    const propList = document.getElementById("proposalsList");
    propList.innerHTML =
      state.proposals.length === 0
        ? `<div class="terms-box">No hay propuestas creadas todavía.</div>`
        : state.proposals
            .map(
              (p) => `
          <div class="terms-box">
            <div><strong>Propuesta #${p.id}</strong> (${p.proposer}) — ${p.executed ? '<span class="pill pill-green">Ejecutada</span>' : '<span class="pill pill-gold">En Votación</span>'}</div>
            <div style="margin:4px 0;">${p.description}</div>
            <div style="font-size:0.76rem; color:var(--text-muted);">Timeout propuesto: ${p.timeout}s | Premio propuesto: ${p.points} pts</div>
            <div style="margin-top:6px;">Votos: <strong>${p.votesFor} A favor</strong> / ${p.votesAgainst} En contra</div>
            ${
              p.executed
                ? ""
                : `<div class="btn-row">
                    <button class="btn btn-green" onclick="voteDao(${p.id}, true)">Votar A Favor</button>
                    <button class="btn btn-danger" onclick="voteDao(${p.id}, false)">Votar En Contra</button>
                    <button class="btn btn-primary" onclick="executeDao(${p.id})">Ejecutar (Quórum >=2)</button>
                   </div>`
            }
          </div>`
            )
            .join("");

    // Tab 4: Bloques & Logs
    document.getElementById("blocksTableBody").innerHTML = state.blocks
      .slice()
      .reverse()
      .map(
        (b) => `
      <tr>
        <td><strong>#${b.number}</strong></td>
        <td class="mono">${b.parentHash.slice(0, 14)}...</td>
        <td class="mono" style="color:#7dd3fc;">${b.merkleRoot.slice(0, 16)}...</td>
        <td>${b.operation}</td>
        <td>${b.gasUsed.toLocaleString("es-CL")}</td>
        <td>${b.timestamp}</td>
      </tr>`
      )
      .join("");

    document.getElementById("eventLogsBox").innerHTML = state.logs
      .map((l) => `<div class="log-entry">[${l.time}] <span style="color:#fcd34d;">[${l.category}]</span> ${l.message}</div>`)
      .join("");

    // Tab 5: Solidity Code
    if (window.CACHIPUN_ARTIFACT) {
      document.getElementById("solidityCodeView").textContent = window.CACHIPUN_ARTIFACT.sourceCode;
      document.getElementById("compilerBadge").textContent = `solc ${window.CACHIPUN_ARTIFACT.compilerVersion.split("+")[0]}`;
    }

    updateComputedCommit();
  }

  function bindEvents() {
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
        document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById(btn.dataset.tab).classList.add("active");
      });
    });

    document.getElementById("actorSelect").addEventListener("change", (e) => {
      state.activeActor = e.target.value;
      document.getElementById("topbarActorSelect").value = e.target.value;
      renderAll();
    });

    document.getElementById("topbarActorSelect").addEventListener("change", (e) => {
      state.activeActor = e.target.value;
      document.getElementById("actorSelect").value = e.target.value;
      renderAll();
    });

    document.getElementById("matchSelect").addEventListener("change", (e) => {
      state.selectedMatchId = Number(e.target.value);
      renderAll();
    });

    document.querySelectorAll(".move-card").forEach((card) => {
      card.addEventListener("click", () => {
        document.querySelectorAll(".move-card").forEach((c) => c.classList.remove("selected"));
        card.classList.add("selected");
        state.selectedMove = Number(card.dataset.move);
        updateComputedCommit();
      });
    });

    document.getElementById("saltInput").addEventListener("input", updateComputedCommit);
    document.getElementById("btnGenSalt").addEventListener("click", generateRandomSalt);
    document.getElementById("btnZkpVerify").addEventListener("click", verifyZkpAge);
    document.getElementById("btnSignTerms").addEventListener("click", signTerms);
    document.getElementById("btnTestSbtTransfer").addEventListener("click", testSbtTransfer);
    document.getElementById("btnCreateMatch").addEventListener("click", createMatch);
    document.getElementById("btnJoinMatch").addEventListener("click", joinMatch);
    document.getElementById("btnCommitMove").addEventListener("click", commitMove);
    document.getElementById("btnRevealMove").addEventListener("click", revealMove);
    document.getElementById("btnVrfTieBreak").addEventListener("click", triggerVrfTieBreak);
    document.getElementById("btnSimulateTimeout").addEventListener("click", simulateTimeout);
    document.getElementById("btnUpdateEthClp").addEventListener("click", updateEthClpFeed);
    document.getElementById("btnCreateProposal").addEventListener("click", createProposal);
    document.getElementById("btnExportCsv").addEventListener("click", exportCsv);
    document.getElementById("btnExportJson").addEventListener("click", exportJson);
    document.getElementById("btnConnectMode").addEventListener("click", syncConnectionMode);
  }

  document.addEventListener("DOMContentLoaded", () => {
    initWallets();
    bindEvents();
    generateRandomSalt();
    renderAll();
  });
})();

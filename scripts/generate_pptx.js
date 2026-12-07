const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const PptxGenJS = require("pptxgenjs");

const ROOT = path.resolve(__dirname, "..");
const GRAPH_DIR = path.join(ROOT, "entregables", "graficos");
const TEST_REPORT = path.join(ROOT, "build", "test-report.json");
const OUT_PPTX = path.join(ROOT, "entregables", "Presentacion_NABC_Cachipun_EFT.pptx");
const OUT_PDF = path.join(ROOT, "entregables", "Presentacion_NABC_Cachipun_EFT.pdf");

const C = {
  NAVY: "0F172A",
  NAVY2: "1E293B",
  BLUE: "1D4ED8",
  CYAN: "0284C7",
  GOLD: "D97706",
  GOLD_LIGHT: "FEF3C7",
  GREEN: "059669",
  GREEN_LIGHT: "ECFDF5",
  PURPLE: "6D28D9",
  PURPLE_LIGHT: "F5F3FF",
  RED: "DC2626",
  SLATE: "334155",
  MUTED: "64748B",
  BG_LIGHT: "F8FAFC",
  BORDER: "CBD5E1",
  WHITE: "FFFFFF",
};

function addSlideHeader(slide, tag, title, speakerTag) {
  slide.background = { color: C.WHITE };
  slide.addShape("rect", { x: 0, y: 0, w: 13.333, h: 0.92, fill: { color: C.NAVY } });
  slide.addShape("rect", { x: 0, y: 0.92, w: 13.333, h: 0.05, fill: { color: C.GOLD } });

  slide.addShape("roundRect", {
    x: 0.35, y: 0.2, w: 1.55, h: 0.5,
    fill: { color: C.GOLD }, rectRadius: 0.08,
  });
  slide.addText(tag, {
    x: 0.35, y: 0.2, w: 1.55, h: 0.5,
    fontFace: "Calibri", fontSize: 12, bold: true, color: C.NAVY, align: "center", valign: "middle",
  });

  slide.addText(title, {
    x: 2.05, y: 0.16, w: 8.8, h: 0.6,
    fontFace: "Calibri", fontSize: 20, bold: true, color: C.WHITE, valign: "middle",
  });

  slide.addText(speakerTag, {
    x: 10.95, y: 0.22, w: 2.05, h: 0.48,
    fontFace: "Calibri", fontSize: 10, bold: true, color: "FDE68A", align: "right", valign: "middle",
  });
}

function addFooter(slide, pageNum, total) {
  slide.addText(
    `Duoc UC | BCY0010 Fundamentos de Blockchain | EFT NABC — Cachipún Arena DApp | Diapositiva ${pageNum}/${total}`,
    { x: 0.4, y: 7.12, w: 12.5, h: 0.28, fontFace: "Calibri", fontSize: 9, color: C.MUTED, align: "right" }
  );
}

function addCard(slide, x, y, w, h, title, bodyLines, accent = C.BLUE, bg = C.BG_LIGHT) {
  slide.addShape("roundRect", {
    x, y, w, h,
    fill: { color: bg },
    line: { color: C.BORDER, width: 1 },
    rectRadius: 0.08,
  });
  slide.addShape("rect", { x, y: y + 0.08, w: 0.08, h: h - 0.16, fill: { color: accent } });
  slide.addText(title, {
    x: x + 0.2, y: y + 0.1, w: w - 0.3, h: 0.35,
    fontFace: "Calibri", fontSize: 13.5, bold: true, color: C.NAVY,
  });
  slide.addText(bodyLines, {
    x: x + 0.2, y: y + 0.46, w: w - 0.32, h: h - 0.56,
    fontFace: "Calibri", fontSize: 11, color: C.SLATE, valign: "top", lineSpacingMultiple: 1.15,
  });
}

function main() {
  const testData = JSON.parse(fs.readFileSync(TEST_REPORT, "utf8"));
  const gm = testData.gasMetrics;
  const totalGas =
    testData.totalCycleGas ||
    gm.createMatch + gm.joinMatch + gm.commitMoveP1 + gm.commitMoveP2 + gm.revealMoveP1 + gm.revealMoveP2AndSbt;
  const bytecodeSize = testData.bytecodeSize || 14625;
  const ethClpRef = 2850000;
  const l1Clp = Math.round((totalGas * 12e9 * ethClpRef) / 1e18);
  const l2Clp = Math.max(1, Math.round((totalGas * 0.05e9 * ethClpRef) / 1e18));
  const fmt = (n) => n.toLocaleString("es-CL");

  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
  pptx.author = "Cristóbal Meriño & Maiquel Puma";
  pptx.title = "EFT BCY0010 — Cachipún Arena DApp (Formato NABC)";

  const TOTAL = 8;

  // ===========================================================================
  // SLIDE 1: PORTADA
  // ===========================================================================
  const s1 = pptx.addSlide();
  s1.background = { color: C.NAVY };
  s1.addShape("rect", { x: 0, y: 0, w: 0.35, h: 7.5, fill: { color: C.GOLD } });
  s1.addShape("roundRect", { x: 0.85, y: 0.85, w: 3.6, h: 0.45, fill: { color: C.GOLD }, rectRadius: 0.06 });
  s1.addText("DUOC UC · BCY0010 · FORMATO NABC", {
    x: 0.85, y: 0.85, w: 3.6, h: 0.45,
    fontFace: "Calibri", fontSize: 11.5, bold: true, color: C.NAVY, align: "center", valign: "middle",
  });

  s1.addText("Cachipún Arena DApp\nSolución Blockchain No Monetaria (Fase 1)", {
    x: 0.85, y: 1.6, w: 11.5, h: 1.7,
    fontFace: "Calibri", fontSize: 34, bold: true, color: C.WHITE,
  });
  s1.addText(
    "Smart Contract Commit-Reveal · Wallets ECDSA · Oráculos (ZKP, VRF, ETH/CLP) · Soulbound Tokens · DAO-Lite",
    { x: 0.85, y: 3.35, w: 11.5, h: 0.65, fontFace: "Calibri", fontSize: 15.5, color: "7DD3FC" }
  );

  s1.addShape("roundRect", {
    x: 0.85, y: 4.35, w: 11.6, h: 2.1,
    fill: { color: C.NAVY2 }, line: { color: "334155", width: 1 }, rectRadius: 0.1,
  });
  s1.addText(
    "• Evaluación: Evaluación Final Transversal (EFT — Encargo Grupal 20% + Defensa Individual 80% · Máx. 3 integrantes)\n" +
    "• Integrantes: Cristóbal Meriño (Bloque 1: N + A) y Maiquel Puma (Bloque 2: B + C + Normativa) | Pitch: máx. 5 min\n" +
    "• Docente: Gonzalo García  |  Semanas 15–18 (TAITE9)  |  Entrega: Jueves 10 de diciembre de 2026\n" +
    "• Trazabilidad del Caso: EP2 (DApp ETH) → EP3 (Dictamen Normativo) → EFT (Implementación Fase 1 Cumplimiento)",
    { x: 1.15, y: 4.52, w: 11.0, h: 1.75, fontFace: "Calibri", fontSize: 13, color: C.WHITE, lineSpacingMultiple: 1.35 }
  );

  // ===========================================================================
  // SLIDE 2: [N] NEED — PROBLEMATICA Y CONTINUIDAD EP3
  // ===========================================================================
  const s2 = pptx.addSlide();
  addSlideHeader(s2, "N · NEED", "Necesidad: Confianza Digital, Doble Gasto y Brecha Legal (EP3 → EFT)", "Expositor: Cristóbal (0:40)");
  addFooter(s2, 2, TOTAL);

  addCard(s2, 0.45, 1.25, 6.0, 2.75, "Crisis de Confianza Digital y Doble Gasto (IE1)",
    "• En plataformas Web2 de entretenimiento y torneos, el operador controla el servidor: opacidad algorítmica, riesgo de manipulación y punto único de falla (SPOF).\n" +
    "• En juegos sin consenso distribuido, un participante malicioso podría reutilizar fichas o votos (problema del doble gasto) o interceptar jugadas en tránsito.\n" +
    "• Solución Blockchain: verificación criptográfica determinista sin intermediario central (elimina rake house de 5%–15%).",
    C.BLUE, "EFF6FF"
  );

  addCard(s2, 6.8, 1.25, 6.05, 2.75, "Restricción Normativa Detectada en EP3 (Chile)",
    "• El diseño original EP2 (apuestas en Ether real) resulta jurídicamente INVIABLE en Chile:\n" +
    "  – Ley N° 19.995 (art. 5°) y Código Penal (arts. 275–279): prohíben juegos de azar en línea no autorizados.\n" +
    "  – Código Civil (art. 1466): objeto ilícito y nulidad absoluta en deudas de juego.\n" +
    "  – Corte Suprema (Rol N° 190.871-2023): bloqueo forzado de dominios e IPs.",
    C.RED, "FEF2F2"
  );

  addCard(s2, 0.45, 4.25, 12.4, 2.6, "Objetivo de la EFT: Reconducción a Fase 1 de Cumplimiento (Modo No Monetario)",
    "1. Suprimir apuestas en ETH real / conversión CLP, operando con puntos de reputación simbólicos en Testnet Sepolia / Capa 2 (Arbitrum-Optimism).\n" +
    "2. Exigir Firma Digital ECDSA previa de Términos y Condiciones (Ley N° 19.799) + Atestación ZKP off-chain (+18 años, sin PII en cadena — Ley N° 21.719).\n" +
    "3. Acreditar logros competitivos mediante Soulbound Tokens (SBT ERC-721 intransferibles) y gobernanza DAO-lite acotada sin custodia financiera.",
    C.GREEN, C.GREEN_LIGHT
  );

  // ===========================================================================
  // SLIDE 3: [A] APPROACH I — ARQUITECTURA, TECH STACK Y RUTA CRITICA
  // ===========================================================================
  const s3 = pptx.addSlide();
  addSlideHeader(s3, "A · APPROACH", "Decisiones Técnicas: Arquitectura DApp, Pila de Trabajo y Ruta Crítica", "Expositor: Cristóbal (1:00)");
  addFooter(s3, 3, TOTAL);

  s3.addImage({
    path: path.join(GRAPH_DIR, "fig1_arquitectura_dapp.png"),
    x: 0.4, y: 1.15, w: 8.15, h: 4.6,
  });

  addCard(s3, 8.75, 1.15, 4.15, 2.85, "Pila de Trabajo (Tech Stack)",
    `• Smart Contract: Solidity ^0.8.24 (compilado con solc 0.8.39, bytecode ${fmt(bytecodeSize)} B, licencia MIT).\n` +
    "• Red / EVM: Ethereum EVM (Cancun), compatible con Sepolia, Arbitrum/Optimism L2 y EDR local.\n" +
    "• Wallets & Crypto: Ethers.js v6, MetaMask (EIP-1193), ECDSA secp256k1 y Keccak-256.\n" +
    `• Frontend & QA: HTML5/CSS3/JS en GitHub Pages (/docs) + Suite de ${testData.totalTests} pruebas EVM.`,
    C.CYAN, "ECFEFF"
  );

  addCard(s3, 8.75, 4.15, 4.15, 2.75, "Ruta Crítica (6 Pasos Verificados)",
    "1. Oráculo ZKP (+18 off-chain sin PII)\n" +
    "2. Firma ECDSA T&C (ecrecover)\n" +
    "3. createMatch() + joinMatch()\n" +
    "4. Commit: Keccak-256(move, salt, sender)\n" +
    "5. Reveal + verificación hash + timeout\n" +
    "6. Payoff puntos + SBT / VRF desempate",
    C.GOLD, C.GOLD_LIGHT
  );

  s3.addText(
    "Nota: Descartamos Bitcoin UTXO (sin máquina de estado multi-jugador) e Hyperledger (permisionado centralizado) en favor de EVM + Capa 2.",
    { x: 0.4, y: 5.95, w: 8.15, h: 0.85, fontFace: "Calibri", fontSize: 10.5, italic: true, color: C.SLATE }
  );

  // ===========================================================================
  // SLIDE 4: [A] APPROACH II — CODIGO SOLIDITY, CRIPTOGRAFIA Y DEMO DAPP
  // ===========================================================================
  const s4 = pptx.addSlide();
  addSlideHeader(s4, "A · APPROACH", "Implementación: Contrato Inteligente, Criptografía y DApp Funcional", "Expositor: Cristóbal (0:50)");
  addFooter(s4, 4, TOTAL);

  s4.addShape("roundRect", { x: 0.4, y: 1.18, w: 6.1, h: 5.7, fill: { color: C.NAVY }, rectRadius: 0.08 });
  s4.addText("CachipunArena.sol — Lógica Commit-Reveal + Firma Digital + SBT", {
    x: 0.58, y: 1.28, w: 5.7, h: 0.35, fontFace: "Calibri", fontSize: 12, bold: true, color: "FCD34D",
  });
  const codeSnippet =
    "// 1. Firma Digital ECDSA para iniciar (Ley 19.799)\n" +
    "function acceptTermsAndSign(bytes calldata sig) external {\n" +
    "  bytes32 d = getTermsAgreementDigest(msg.sender);\n" +
    "  if (_recoverEthSignedMessageSigner(d, sig) != msg.sender)\n" +
    "    revert InvalidSignature();\n" +
    "  profiles[msg.sender].termsAccepted = true;\n" +
    "}\n\n" +
    "// 2. Fase Commit (Mempool Opaca contra Front-Running)\n" +
    "function computeCommitment(Move m, bytes32 salt, address p)\n" +
    "  public pure returns (bytes32) {\n" +
    "  return keccak256(abi.encodePacked(uint8(m), salt, p));\n" +
    "}\n\n" +
    "// 3. Fase Reveal + Payoff + SBT ERC-721 Intransferible\n" +
    "function revealMove(uint256 id, Move m, bytes32 salt) external {\n" +
    "  if (computeCommitment(m, salt, msg.sender) != commit)\n" +
    "    revert CommitmentMismatch();\n" +
    "  // Al revelar ambos: resuelve ganador o solicita VRF\n" +
    "}\n" +
    "function transferFrom(address,address,uint256) external pure {\n" +
    "  revert SoulboundNonTransferable();\n" +
    "}";
  s4.addText(codeSnippet, {
    x: 0.55, y: 1.68, w: 5.8, h: 5.05,
    fontFace: "Consolas", fontSize: 9.2, color: "E2E8F0", valign: "top",
  });

  s4.addImage({
    path: path.join(GRAPH_DIR, "dapp_tab2_commit_reveal.png"),
    x: 6.72, y: 1.18, w: 6.2, h: 4.25,
  });

  addCard(s4, 6.72, 5.55, 6.2, 1.32, "Los 5 Ítems Obligatorios de la DApp en Operación",
    "• Participantes (J1/J2 + ZKP +18) • Términos y Condiciones (TERMS_HASH)\n" +
    "• Firma Digital ECDSA previa • Funciones Commit/Reveal/VRF/DAO • Estado real + Mempool opaca",
    C.GREEN, C.GREEN_LIGHT
  );

  // ===========================================================================
  // SLIDE 5: [B] BENEFITS I — RESULTADOS, MERKLE Y GAS L1 VS L2
  // ===========================================================================
  const s5 = pptx.addSlide();
  addSlideHeader(s5, "B · BENEFITS", "Resultados Empíricos: 9/9 Pruebas EVM, Bloques Merkle y Ahorro L2", "Expositor: Maiquel (0:50)");
  addFooter(s5, 5, TOTAL);

  s5.addImage({
    path: path.join(GRAPH_DIR, "fig3_costos_gas_l1_vs_l2.png"),
    x: 0.4, y: 1.18, w: 8.2, h: 3.7,
  });

  addCard(s5, 8.78, 1.18, 4.12, 3.7, "Resultados Verificados (2.1)",
    `• Compilación limpia: solc 0.8.39 (0 errores, ${fmt(bytecodeSize)} B).\n` +
    `• Suite EVM EDR Cancun: ${testData.passed}/${testData.totalTests} pruebas PASS.\n` +
    `• Prueba Web UI End-to-End: 0 errores consola.\n` +
    `• Ciclo completo partida: ${fmt(totalGas)} gas.\n` +
    `• Costo L1 (12 gwei): ~$${fmt(l1Clp)} CLP (inviable).\n` +
    `• Costo L2 Arbitrum (0,05 gwei): ~$${fmt(l2Clp)} CLP (>99,5% ahorro).`,
    C.GREEN, C.GREEN_LIGHT
  );

  addCard(s5, 0.4, 5.05, 12.5, 1.85, "Estructura de Bloques, Modelo de Cuentas y Árboles de Merkle (IE3, IE4)",
    "• Cada transacción firmada actualiza la máquina de estados del contrato y genera un bloque encadenado por parentHash.\n" +
    "• Las cabeceras sellan tres raíces Merkle Patricia Trie (Transactions Root, State Root y Receipts Root): alterar 1 bit invalida la raíz.\n" +
    "• A diferencia del modelo UTXO de Bitcoin (pagos simples), el modelo Account-Based de Ethereum permite persistir partidas, SBTs y votaciones DAO.",
    C.NAVY, C.BG_LIGHT
  );

  // ===========================================================================
  // SLIDE 6: [B] BENEFITS II — VENTAJAS BLOCKCHAIN, TOKENS SBT Y ORACULOS
  // ===========================================================================
  const s6 = pptx.addSlide();
  addSlideHeader(s6, "B · BENEFITS", "Ventajas del Uso de Blockchain, Oráculos y Modelo SBT/DAO (2.3)", "Expositor: Maiquel (0:45)");
  addFooter(s6, 6, TOTAL);

  addCard(s6, 0.45, 1.25, 4.0, 2.75, "1. Confianza y Desintermediación",
    "• Reemplaza la fe en operadores opacos por verificación matemática Keccak-256.\n" +
    "• Suprime al intermediario de custodia (ahorro del 5%–15% de comisión tradicional).\n" +
    "• Resistencia a censura y sin punto único de falla en red P2P Proof-of-Stake (-99,95% energía).",
    C.BLUE, "EFF6FF"
  );

  addCard(s6, 4.65, 1.25, 4.0, 2.75, "2. Oráculos Integrados (IE9)",
    "• ZKP (+18): atestación booleana off-chain sin exponer RUT ni nombre en la cadena.\n" +
    "• Chainlink VRF: aleatoriedad verificable para desempates justos en torneos.\n" +
    "• ETH/CLP: transparencia de costo de gas (no liquidación de apuestas) + export CSV.",
    C.PURPLE, C.PURPLE_LIGHT
  );

  addCard(s6, 8.85, 1.25, 4.0, 2.75, "3. SBTs y DAO-Lite Acotada (IE6, IE8)",
    "• Soulbound Tokens ERC-721 (Bronce/Plata/Oro) prueban mérito sin mercado especulativo.\n" +
    "• DAO-Lite ajusta timeouts y puntajes con control anti-doble-voto.\n" +
    "• Sin tesorería común: evita Sociedad de Hecho (Art. 2055 C. Civil).",
    C.GOLD, C.GOLD_LIGHT
  );

  s6.addImage({
    path: path.join(GRAPH_DIR, "dapp_tab4_bloques_merkle.png"),
    x: 0.45, y: 4.18, w: 6.1, h: 2.75,
  });
  s6.addImage({
    path: path.join(GRAPH_DIR, "dapp_tab3_oraculos_dao.png"),
    x: 6.75, y: 4.18, w: 6.1, h: 2.75,
  });

  // ===========================================================================
  // SLIDE 7: [C] COMPETITION & NORMATIVA — PROTECCION DE DATOS E IC (2.4)
  // ===========================================================================
  const s7 = pptx.addSlide();
  addSlideHeader(s7, "C · COMPETITION", "Diferenciación, Datos Personales e Infraestructura Crítica (2.4)", "Expositor: Maiquel (0:55)");
  addFooter(s7, 7, TOTAL);

  addCard(s7, 0.45, 1.2, 5.95, 2.6, "Diferenciación frente a Competidores",
    "• vs. Plataformas Web2 Tradicionales: Cachipún expone reglas auditables (licencia MIT), pruebas de juego verificables y cero custodia de dinero.\n" +
    "• vs. DApps de Apuestas Offshore (EP3): Cumple íntegramente Ley N° 19.995 y fallo Corte Suprema, evitando bloqueos ISP y riesgo penal (arts. 275–279).",
    C.CYAN, "ECFEFF"
  );

  addCard(s7, 6.65, 1.2, 6.2, 2.6, "Protección de Datos Personales (Ley N° 21.719 / 19.628)",
    "• Dirección pública = dato personal seudónimo si se correlaciona con logs IP o exchanges.\n" +
    "• La inmutabilidad choca con los derechos ARCO+ (supresión/rectificación; multas hasta 20.000 UTM).\n" +
    "• Solución implementada: Privacidad por Diseño mediante oráculo ZKP off-chain (0 PII on-chain).",
    C.PURPLE, C.PURPLE_LIGHT
  );

  addCard(s7, 0.45, 4.0, 5.95, 2.9, "Infraestructura Crítica y Ciberseguridad (Leyes 21.663 y 21.459)",
    "• Ley Marco de Ciberseguridad N° 21.663: Aunque una DApp recreativa no es Operador de Importancia Vital (OIV), adopta sus estándares de resiliencia operativa como debida diligencia.\n" +
    "• Ley N° 21.459 (Delitos Informáticos): Firmas ECDSA en oráculos con chainId + contrato previenen inyección espuria de datos (art. 2°) y fraude (art. 7°).",
    C.GREEN, C.GREEN_LIGHT
  );

  addCard(s7, 6.65, 4.0, 6.2, 2.9, "Ética Digital y Desafíos de Adopción Real (IE11)",
    "• Prevención de ludopatía y protección de menores (sin apuestas reales + filtro ZKP +18).\n" +
    "• Firma Electrónica Simple (Ley N° 19.799) vs. brecha de identidad civil.\n" +
    "• Hoja de Ruta futura: Fase 2 (SpA titular IP + auditoría) y Fase 3 (licencia SCJ/UAF si se promulga Boletín N° 14838-03).",
    C.GOLD, C.GOLD_LIGHT
  );

  // ===========================================================================
  // SLIDE 8: CIERRE Y RESUMEN PARA PREGUNTAS
  // ===========================================================================
  const s8 = pptx.addSlide();
  s8.background = { color: C.NAVY };
  s8.addShape("rect", { x: 0, y: 0, w: 0.35, h: 7.5, fill: { color: C.GOLD } });

  s8.addText("Conclusiones del Proyecto y Entregables Finales", {
    x: 0.85, y: 0.65, w: 11.6, h: 0.65, fontFace: "Calibri", fontSize: 28, bold: true, color: C.WHITE,
  });

  const summaryBoxes = [
    ["Smart Contract Funcional", `CachipunArena.sol (solc 0.8.39)\nCommit-Reveal + Firma T&C + SBT + DAO-Lite\n${testData.passed}/${testData.totalTests} Pruebas EVM Cancun PASS`],
    ["DApp Web3 Desplegable", "Interfaz HTML/JS + Ethers v6 en /docs\nModo Sandbox ECDSA + MetaMask + Nodo Local\n0 errores JS · Export CSV/JSON SII"],
    ["Cumplimiento Normativo", `100% lícito en Fase 1 No Monetaria\nLey 19.995, Ley 21.719 (ZKP), Ley 21.663\nSostenibilidad L2: ~$${fmt(l2Clp)} CLP/partida`],
  ];
  summaryBoxes.forEach((b, i) => {
    const bx = 0.85 + i * 4.0;
    s8.addShape("roundRect", {
      x: bx, y: 1.65, w: 3.7, h: 2.35,
      fill: { color: C.NAVY2 }, line: { color: C.GOLD, width: 1.5 }, rectRadius: 0.1,
    });
    s8.addText(b[0], {
      x: bx + 0.2, y: 1.82, w: 3.3, h: 0.42, fontFace: "Calibri", fontSize: 15, bold: true, color: "FCD34D",
    });
    s8.addText(b[1], {
      x: bx + 0.2, y: 2.3, w: 3.3, h: 1.5, fontFace: "Calibri", fontSize: 12, color: C.WHITE, lineSpacingMultiple: 1.3,
    });
  });

  s8.addShape("roundRect", {
    x: 0.85, y: 4.35, w: 11.7, h: 1.85,
    fill: { color: "172554" }, line: { color: "38BDF8", width: 1 }, rectRadius: 0.1,
  });
  s8.addText(
    "Muchas gracias por su atención — Quedamos atentos a sus preguntas individuales (EA1, EA2, EA3)\n" +
    "Equipo: Cristóbal Meriño y Maiquel Puma  |  Asignatura: BCY0010 Fundamentos de Blockchain  |  Duoc UC 2026",
    {
      x: 1.1, y: 4.55, w: 11.2, h: 1.45,
      fontFace: "Calibri", fontSize: 16, bold: true, color: C.WHITE, align: "center", valign: "middle", lineSpacingMultiple: 1.4,
    }
  );

  pptx.writeFile({ fileName: OUT_PPTX }).then(() => {
    console.log("Presentación NABC guardada en:", OUT_PPTX);
    try {
      const psCmd =
        `$pp = New-Object -ComObject PowerPoint.Application; ` +
        `$pres = $pp.Presentations.Open('${OUT_PPTX}', $true, $false, $false); ` +
        `$pres.SaveAs('${OUT_PDF}', 32); ` +
        `$pres.Close(); $pp.Quit()`;
      execFileSync("powershell", ["-NoProfile", "-Command", psCmd], { stdio: "inherit" });
      console.log("PDF NABC exportado en:", OUT_PDF);
    } catch (err) {
      console.warn("Aviso al exportar PDF vía PowerPoint COM:", err.message);
    }
  });
}

main();

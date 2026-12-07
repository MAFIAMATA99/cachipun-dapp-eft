# Cachipún Arena DApp — Evaluación Final Transversal (BCY0010)

Aplicación descentralizada (**DApp**) desarrollada para la asignatura **Fundamentos de Blockchain (`BCY0010`)** de **Duoc UC — Escuela de Informática y Telecomunicaciones**, implementando la Fase 1 (Modo No Monetario y Cumplimiento Normativo) definida tras el análisis regulatorio de la Evaluación Parcial N° 3.

## Equipo y Contexto Académico
- **Estudiantes:** Cristóbal Meriño, Maiquel Puma
- **Docente:** Gonzalo García
- **Asignatura:** Fundamentos de Blockchain (`BCY0010_002D`)
- **Licencia:** MIT

## Características Técnicas y Cumplimiento Normativo
1. **Contrato Inteligente (`contracts/CachipunArena.sol`) — Solidity `^0.8.24` (`solc 0.8.39`):**
   - **Participantes y Firma Digital para Iniciar:** Validación ECDSA (`ecrecover`) sobre el digest de Términos y Condiciones (`TERMS_HASH`), compatible con Firma Electrónica Simple (Ley N° 19.799).
   - **Esquema Commit-Reveal (Keccak-256 + Salt):** Impide el *front-running* en la mempool pública durante el envío de jugadas y protege contra abandono con `claimTimeoutWin()`.
   - **Oráculo ZKP de Mayoría de Edad (+18):** Atestación booleana firmada off-chain con unicidad global de `zkpNullifier` (anti-Sybil) y cero datos personales on-chain (Privacidad por Diseño — Ley N° 21.719).
   - **Oráculo Chainlink VRF (Simulado/Integrable):** Desempate aleatorio verificable criptográficamente en modo torneo (con fallback automático por timeout).
   - **Oráculo Referencial ETH/CLP:** Estimación transparente del costo de gas (L1 vs. Capa 2 Arbitrum/Optimism) con `priceFeedNonce` anti-replay y sin apuestas monetarias reales (Ley N° 19.995 y Código Penal arts. 275–279).
   - **Soulbound Tokens (SBT ERC-721 / ERC-5192):** Medallas intransferibles (Bronce, Plata, Oro) con `locked(tokenId) == true` y bloqueo estricto de `transferFrom` y `approve` (`SoulboundNonTransferable()`).
   - **Gobernanza DAO-Lite Paramétrica:** Votación anti-doble-voto acotada a parámetros operativos (timeouts y puntajes) sin custodia financiera (mitigación Art. 2055 Código Civil).

## Estructura del Repositorio
```text
cachipun-dapp-eft/
├── contracts/
│   └── CachipunArena.sol         # Smart contract Solidity principal
├── docs/                         # DApp Web3 estática (compatible con GitHub Pages)
│   ├── index.html
│   ├── css/styles.css
│   └── js/
│       ├── app.js                # Lógica Web3 (Sandbox ECDSA, Nodo Local EDR y MetaMask)
│       ├── contract-artifact.js  # ABI + Bytecode compilado con solc 0.8.39
│       └── ethers.umd.min.js
├── scripts/
│   ├── compile.js                # Compilador solc -> build/ y docs/js/
│   ├── local-node.js             # Nodo EVM local (EDR Cancun) + deploy automático
│   └── serve-dapp.js             # Servidor HTTP estático para pruebas locales
├── test/
│   └── CachipunArena.test.js     # Suite de 9 pruebas EVM reales (9/9 PASS, gas reproducible)
├── entregables/                  # Informe EFT (DOCX/PDF), PPTX/PDF NABC y Guion de Defensa
└── package.json
```

## Ejecución Local y Pruebas
```bash
# 1. Instalar dependencias
npm install

# 2. Compilar contrato Solidity
npm run compile

# 3. Ejecutar suite de pruebas EVM (9/9 casos verificados)
npm test

# 4. Levantar DApp web localmente (http://127.0.0.1:4173)
npm run serve

# 5. (Opcional) Levantar nodo EVM local JSON-RPC en http://127.0.0.1:8545
npm run node
```

## Despliegue Web en GitHub Pages
El código compilado y la interfaz estática residen en la carpeta `/docs`. Al habilitar **Settings → Pages → Deploy from a branch (`main` / `/docs`)**, la DApp queda disponible públicamente en línea para su evaluación y defensa.

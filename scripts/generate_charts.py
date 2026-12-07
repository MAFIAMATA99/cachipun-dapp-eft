import os
import matplotlib.pyplot as plt
import matplotlib.patches as patches

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "entregables", "graficos")
os.makedirs(OUT_DIR, exist_ok=True)

NAVY = "#0F172A"
BLUE = "#1D4ED8"
CYAN = "#0284C7"
GOLD = "#D97706"
GREEN = "#059669"
PURPLE = "#6D28D9"
SLATE = "#334155"
LIGHT_BG = "#F8FAFC"


def make_architecture_diagram():
    fig, ax = plt.subplots(figsize=(11, 6.2), dpi=220)
    fig.patch.set_facecolor("white")
    ax.set_facecolor("white")
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 62)
    ax.axis("off")

    ax.text(50, 59.5, "Arquitectura de Componentes — Cachipún Arena DApp (Fase 1 Cumplimiento)",
            ha="center", va="center", fontsize=13, fontweight="bold", color=NAVY)
    ax.text(50, 56.8, "Integración de Wallets ECDSA, Contrato Inteligente EVM, Oráculos (ZKP/VRF/CLP), SBTs y Capa Normativa Chilena",
            ha="center", va="center", fontsize=8.8, color=SLATE)

    def box(x, y, w, h, title, lines, fc, ec, title_color="white", body_color="#F8FAFC"):
        header_h = 4.2
        rect = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.4,rounding_size=1.2",
                                      facecolor=body_color, edgecolor=ec, linewidth=1.6)
        ax.add_patch(rect)
        hdr = patches.FancyBboxPatch((x, y + h - header_h), w, header_h,
                                     boxstyle="round,pad=0.4,rounding_size=1.0",
                                     facecolor=fc, edgecolor=ec, linewidth=1.2)
        ax.add_patch(hdr)
        ax.text(x + w / 2, y + h - header_h / 2, title, ha="center", va="center",
                fontsize=8.6, fontweight="bold", color=title_color)
        text_y = y + h - header_h - 2.3
        for line in lines:
            ax.text(x + 1.4, text_y, line, ha="left", va="center", fontsize=7.6, color=NAVY)
            text_y -= 2.4

    # Capa 1: Usuarios & Wallets (Izquierda)
    box(1.5, 30, 24.5, 22, "1. Capa Participantes & Wallet",
        [
            "• Wallets Non-Custodial (MetaMask / EIP-1193)",
            "• Llaves asimétricas ECDSA secp256k1",
            "• Firma Digital T&C (Ley 19.799 Simple)",
            "• Generación local de Salt (256-bit)",
            "• Frontend Web3 (HTML/JS + Ethers.js v6)",
            "• Sin conversión CLP ni custodia de ETH"
        ],
        BLUE, BLUE, body_color="#EFF6FF")

    # Capa 2: Contrato Inteligente (Centro)
    box(33.5, 25, 33, 27, "2. Smart Contract: CachipunArena.sol (EVM)",
        [
            "• Máquina de Estados: Created → Commit → Reveal → Resolved",
            "• Commit-Reveal Keccak-256 (anti front-running mempool)",
            "• Verificación on-chain ecrecover() de Firma T&C",
            "• Modo No Monetario: puntos simbólicos (Ley 19.995)",
            "• Soulbound Tokens (ERC-721): Bronce/Plata/Oro",
            "  con transferFrom() revertido (sin especulación)",
            "• DAO-Lite Paramétrica (timeout y puntaje; sin caja)",
            "• Timeout Anti-Griefing (claimTimeoutWin)"
        ],
        NAVY, NAVY, body_color="#F1F5F9")

    # Capa 3: Oráculos y Servicios Externos (Derecha)
    box(74, 30, 24.5, 22, "3. Oráculos & Servicios Web3",
        [
            "• Oráculo ZKP (+18 Off-Chain):",
            "  Atestación booleana + nullifier (Ley 21.719)",
            "• Oráculo Chainlink VRF:",
            "  Aleatoriedad verificable p/ desempates",
            "• Oráculo Precio ETH/CLP:",
            "  Referencia transparente de gas (L1 vs L2)",
            "• Nodos RPC / Indexador / Export CSV SII"
        ],
        PURPLE, PURPLE, body_color="#F5F3FF")

    # Capa 4: Infraestructura Distribuida & Normativa (Abajo)
    box(2, 4, 46, 16, "4. Red P2P, Bloques y Árboles de Merkle (IE3, IE4)",
        [
            "• Red P2P Ethereum / Capa 2 Rollup (Arbitrum / Optimism, PoS -99,95% energía)",
            "• Estructura de Bloque: Parent Hash + State Root + Transactions Merkle Root",
            "• Modelo basado en Cuentas (vs UTXO Bitcoin) para estado complejo de partidas",
            "• Licencia Open Source MIT para auditorías comunitarias de seguridad"
        ],
        CYAN, CYAN, body_color="#ECFEFF")

    box(52, 4, 46, 16, "5. Marco Normativo, Ético y Ciberseguridad (IE11)",
        [
            "• Ley 19.995 & C. Penal 275-279: Eliminación total de apuestas reales en Fase 1",
            "• Ley 21.719 Datos Personales: Privacidad por diseño (dirección = dato seudónimo)",
            "• Ley 21.663 Ciberseguridad & Ley 21.459: Resiliencia, validación firma e integridad",
            "• Ley 21.521 Fintech & GAFI Rec. 15: Arquitectura non-custodial sin intermediación"
        ],
        GREEN, GREEN, body_color="#ECFDF5")

    # Flechas de flujo
    arrow_kw = dict(arrowstyle="<|-|>", color=GOLD, lw=1.8, mutation_scale=13)
    ax.annotate("", xy=(33.1, 41), xytext=(26.4, 41), arrowprops=arrow_kw)
    ax.text(29.75, 43.2, "Tx /\nECDSA", ha="center", va="bottom", fontsize=7.0, fontweight="bold", color=GOLD)

    ax.annotate("", xy=(73.6, 41), xytext=(66.9, 41), arrowprops=arrow_kw)
    ax.text(70.25, 43.2, "Firma\necrecover", ha="center", va="bottom", fontsize=7.0, fontweight="bold", color=PURPLE)

    ax.annotate("", xy=(38, 20), xytext=(44, 25), arrowprops=dict(arrowstyle="-|>", color=CYAN, lw=1.6, mutation_scale=12))
    ax.annotate("", xy=(62, 20), xytext=(56, 25), arrowprops=dict(arrowstyle="-|>", color=GREEN, lw=1.6, mutation_scale=12))

    plt.tight_layout(pad=0.4)
    plt.savefig(os.path.join(OUT_DIR, "fig1_arquitectura_dapp.png"), dpi=220)
    plt.close()


def make_commit_reveal_sequence():
    fig, ax = plt.subplots(figsize=(11, 5.4), dpi=220)
    fig.patch.set_facecolor("white")
    ax.set_facecolor("white")
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 54)
    ax.axis("off")

    ax.text(50, 51.5, "Ruta Crítica y Protocolo Criptográfico Commit-Reveal + Oráculos",
            ha="center", va="center", fontsize=13, fontweight="bold", color=NAVY)
    ax.text(50, 48.8, "Secuencia ejecutada y verificada en Ethereum EVM (CachipunArena.sol)",
            ha="center", va="center", fontsize=8.8, color=SLATE)

    steps = [
        ("1. Oráculo ZKP (+18)", "Atestación booleana\noff-chain (sin PII,\nLey N° 21.719)", PURPLE),
        ("2. Firma Digital T&C", "ECDSA ecrecover()\nsobre TERMS_HASH\n(Ley N° 19.799)", BLUE),
        ("3. Crear / Unirse", "createMatch() +\njoinMatch() con\npuntos simbólicos", CYAN),
        ("4. Fase Commit", "Keccak-256(move,\nsalt, msg.sender)\nMempool opaca", GOLD),
        ("5. Fase Reveal", "Envío jugada + salt;\ncontrato verifica\nhash exacto", "#EA580C"),
        ("6. Resolución / VRF", "Ganador determinista\no VRF; acuña SBT\nintransferible", GREEN),
    ]

    x_start = 2.0
    box_w = 14.5
    gap = 1.8
    for idx, (title, desc, col) in enumerate(steps):
        x = x_start + idx * (box_w + gap)
        rect = patches.FancyBboxPatch((x, 26), box_w, 16, boxstyle="round,pad=0.35,rounding_size=1.1",
                                      facecolor="#F8FAFC", edgecolor=col, linewidth=1.7)
        ax.add_patch(rect)
        hdr = patches.FancyBboxPatch((x, 38), box_w, 4, boxstyle="round,pad=0.35,rounding_size=0.8",
                                     facecolor=col, edgecolor=col, linewidth=1.0)
        ax.add_patch(hdr)
        ax.text(x + box_w / 2, 40, title, ha="center", va="center", fontsize=7.5, fontweight="bold", color="white")
        ax.text(x + box_w / 2, 31.8, desc, ha="center", va="center", fontsize=6.9, color=NAVY, linespacing=1.35)
        if idx < len(steps) - 1:
            ax.annotate("", xy=(x + box_w + gap - 0.1, 34), xytext=(x + box_w + 0.1, 34),
                        arrowprops=dict(arrowstyle="-|>", color=SLATE, lw=1.6, mutation_scale=11))

    # Caja inferior de garantías de seguridad
    guard = patches.FancyBboxPatch((2.0, 4), 96, 17, boxstyle="round,pad=0.4,rounding_size=1.2",
                                   facecolor="#F1F5F9", edgecolor=NAVY, linewidth=1.3)
    ax.add_patch(guard)
    ax.text(4, 18.2, "Controles Criptográficos y Resiliencia Operativa Integrados en la Ruta Crítica:",
            fontsize=8.8, fontweight="bold", color=NAVY)
    bullets = [
        "• Anti Front-Running (Mempool): En el paso 4, ningún minero ni adversario deduce Piedra/Papel/Tijera desde Keccak-256(move, salt, msg.sender).",
        "• Anti-Abandono (Griefing): Si un jugador vence el plazo revealTimeoutSeconds (300s, ajustable DAO-Lite), claimTimeoutWin() premia al honesto.",
        "• Protección contra Repetición (Replay): Todas las firmas ZKP, T&C, VRF y Precio vinculan block.chainid y address(this) en el hash firmado.",
        "• Integridad Histórica (Merkle + State Trie): Cada transición genera eventos indexados y actualiza la raíz de estado en bloques encadenados."
    ]
    y_b = 14.5
    for b in bullets:
        ax.text(4, y_b, b, fontsize=7.4, color=SLATE)
        y_b -= 2.8

    plt.tight_layout(pad=0.4)
    plt.savefig(os.path.join(OUT_DIR, "fig2_flujo_commit_reveal.png"), dpi=220)
    plt.close()


def make_gas_chart():
    import json
    report_path = os.path.join(os.path.dirname(__file__), "..", "build", "test-report.json")
    with open(report_path, "r", encoding="utf-8") as f:
        gm = json.load(f)["gasMetrics"]

    ops = [
        "Oráculo ZKP (+18)",
        "Firma T&C (ECDSA)",
        "Crear Partida",
        "Unirse Partida",
        "Commit (J2)",
        "Reveal + Mint SBT",
        "Desempate VRF",
        "Voto DAO-Lite",
    ]
    gas = [
        gm["verifyAgeZkp"],
        gm["acceptTermsAndSign"],
        gm["createMatch"],
        gm["joinMatch"],
        gm["commitMoveP2"],
        gm["revealMoveP2AndSbt"],
        gm["fulfillVrfTieBreak"],
        gm["voteDao"],
    ]
    eth_clp = 2_850_000
    l1_clp = [(g * 12e9 * eth_clp) / 1e18 for g in gas]   # 12 gwei L1
    l2_clp = [(g * 0.05e9 * eth_clp) / 1e18 for g in gas] # 0.05 gwei L2 Arbitrum/Optimism

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11, 4.9), dpi=220)
    fig.patch.set_facecolor("white")

    # Panel izquierdo: Gas medido en EVM EDR Cancun
    bars = ax1.barh(ops[::-1], gas[::-1], color=CYAN, edgecolor=NAVY, linewidth=0.7)
    ax1.set_title("Consumo Real de Gas por Operación (EVM Cancun)", fontsize=10, fontweight="bold", color=NAVY)
    ax1.set_xlabel("Unidades de Gas (solc 0.8.39, runs=200)", fontsize=8.5, color=SLATE)
    ax1.set_xlim(0, 285000)
    ax1.grid(axis="x", linestyle="--", alpha=0.4)
    for bar in bars:
        w = bar.get_width()
        ax1.text(w + 4000, bar.get_y() + bar.get_height() / 2, f"{w:,.0f}".replace(",", "."),
                 va="center", fontsize=8, fontweight="bold", color=NAVY)

    # Panel derecho: Costo CLP L1 vs L2
    x = range(len(ops))
    width = 0.38
    b1 = ax2.bar([i - width / 2 for i in x], l1_clp, width, label="Ethereum L1 (12 gwei)", color="#EF4444", alpha=0.88)
    b2 = ax2.bar([i + width / 2 for i in x], l2_clp, width, label="Capa 2 Arbitrum/Optimism (0,05 gwei)", color=GREEN)
    ax2.set_title("Sostenibilidad Económica: L1 vs. Capa 2 (CLP)", fontsize=10, fontweight="bold", color=NAVY)
    ax2.set_ylabel("Costo Referencial Estimado (CLP)", fontsize=8.5, color=SLATE)
    ax2.set_xticks(list(x))
    ax2.set_xticklabels(["ZKP", "T&C", "Create", "Join", "Commit", "Reveal", "VRF", "DAO"], fontsize=7.6)
    ax2.set_ylim(0, max(l1_clp) * 1.18)
    ax2.grid(axis="y", linestyle="--", alpha=0.4)
    ax2.legend(fontsize=8, loc="upper left")
    for bar in b1:
        h = bar.get_height()
        ax2.text(bar.get_x() + bar.get_width() / 2, h + 180, f"${h:,.0f}".replace(",", "."),
                 ha="center", va="bottom", fontsize=7.0, color="#991B1B", fontweight="bold")
    for bar in b2:
        h = bar.get_height()
        ax2.text(bar.get_x() + bar.get_width() / 2, h + 180, f"${h:.0f}",
                 ha="center", va="bottom", fontsize=7.0, color="#065F46", fontweight="bold")

    plt.suptitle("Evaluación Técnica y Económica — Mediciones EVM + Oráculo ETH/CLP ($2.850.000 CLP)",
                 fontsize=11.3, fontweight="bold", color=NAVY, y=0.98)
    plt.tight_layout(rect=[0, 0, 1, 0.94])
    plt.savefig(os.path.join(OUT_DIR, "fig3_costos_gas_l1_vs_l2.png"), dpi=220)
    plt.close()


if __name__ == "__main__":
    make_architecture_diagram()
    make_commit_reveal_sequence()
    make_gas_chart()
    print("Gráficos generados correctamente en:", OUT_DIR)

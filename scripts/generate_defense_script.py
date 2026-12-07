import json
import os
import subprocess
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BUILD_REPORT = os.path.join(ROOT, "build", "test-report.json")
OUT_DOCX = os.path.join(ROOT, "entregables", "Guion_Defensa_NABC_EFT.docx")
OUT_PDF = os.path.join(ROOT, "entregables", "Guion_Defensa_NABC_EFT.pdf")

NAVY = RGBColor(15, 23, 42)
BLUE = RGBColor(29, 78, 216)
GOLD = RGBColor(217, 119, 6)
SLATE = RGBColor(51, 65, 85)
GREEN = RGBColor(5, 150, 105)


def add_heading(doc, text, level=1):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(12 if level == 1 else 8)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(text)
    r.font.name = "Calibri"
    r.bold = True
    if level == 1:
        r.font.size = Pt(14)
        r.font.color.rgb = NAVY
        pBdr = parse_xml(f'<w:pBdr {nsdecls("w")}><w:bottom w:val="single" w:sz="8" w:space="3" w:color="D97706"/></w:pBdr>')
        p._p.get_or_add_pPr().append(pBdr)
    else:
        r.font.size = Pt(11.5)
        r.font.color.rgb = BLUE


def add_block(doc, speaker_header, text, color=NAVY):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.1
    rh = p.add_run(speaker_header + "\n")
    rh.font.name = "Calibri"
    rh.font.size = Pt(10)
    rh.bold = True
    rh.font.color.rgb = color
    rb = p.add_run(text)
    rb.font.name = "Calibri"
    rb.font.size = Pt(9.8)
    rb.font.color.rgb = RGBColor(30, 41, 59)


def export_pdf():
    try:
        import win32com.client
        word = win32com.client.Dispatch("Word.Application")
        word.Visible = False
        try:
            doc = word.Documents.Open(os.path.abspath(OUT_DOCX))
            doc.ExportAsFixedFormat(os.path.abspath(OUT_PDF), 17)
            doc.Close(False)
            print("PDF de defensa guardado en:", OUT_PDF)
        finally:
            word.Quit()
    except ImportError:
        ps_cmd = (
            "$w = New-Object -ComObject Word.Application; "
            "$w.Visible = $false; "
            f"$d = $w.Documents.Open('{os.path.abspath(OUT_DOCX)}'); "
            f"$d.ExportAsFixedFormat('{os.path.abspath(OUT_PDF)}', 17); "
            "$d.Close($false); $w.Quit()"
        )
        subprocess.run(["powershell", "-NoProfile", "-Command", ps_cmd], check=True)
        print("PDF de defensa exportado vía Word COM PowerShell en:", OUT_PDF)


def main():
    with open(BUILD_REPORT, "r", encoding="utf-8") as f:
        test_data = json.load(f)
    gm = test_data["gasMetrics"]
    total_gas = test_data.get(
        "totalCycleGas",
        gm["createMatch"] + gm["joinMatch"] + gm["commitMoveP1"] + gm["commitMoveP2"] + gm["revealMoveP1"] + gm["revealMoveP2AndSbt"],
    )
    bytecode_size = test_data.get("bytecodeSize", 14625)
    eth_clp_ref = 2_850_000
    l1_clp = round((total_gas * 12e9 * eth_clp_ref) / 1e18)
    l2_clp = max(1, round((total_gas * 0.05e9 * eth_clp_ref) / 1e18))
    fmt = lambda n: f"{n:,}".replace(",", ".")

    doc = docx.Document()
    sec = doc.sections[0]
    sec.top_margin = Inches(0.65)
    sec.bottom_margin = Inches(0.65)
    sec.left_margin = Inches(0.8)
    sec.right_margin = Inches(0.8)

    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    rt = p_title.add_run("GUION DE DEFENSA ORAL (PITCH NABC · MÁX. 5 MINUTOS) Y BANCO DE PREGUNTAS\n")
    rt.font.name = "Calibri"
    rt.font.size = Pt(15)
    rt.bold = True
    rt.font.color.rgb = NAVY
    rs = p_title.add_run(
        "BCY0010 Fundamentos de Blockchain | EFT (40% asignatura: Encargo Grupal 20% + Defensa Individual 80%)\n"
        "Equipo (máx. 3): Cristóbal Meriño y Maiquel Puma | Docente: Gonzalo García | TAITE9 (Semanas 15–18)"
    )
    rs.font.name = "Calibri"
    rs.font.size = Pt(10)
    rs.font.color.rgb = SLATE

    add_heading(doc, "1. Distribución del Pitch NABC (Tiempo Total Objetivo: 4 min 45 seg)", level=1)
    add_block(
        doc,
        "CRISTÓBAL MERIÑO — BLOQUE 1: PORTADA + NEED + APPROACH (2 min 25 seg)",
        "• Diapositiva 1 — Portada (0:15): \"Buenos días profesor Gonzalo. Somos Cristóbal Meriño y Maiquel Puma, y presentamos nuestra Evaluación Final Transversal de BCY0010: Cachipún Arena DApp en Modo No Monetario, evolución técnica y jurídica de nuestro caso de Evaluación Parcial 2 y 3.\"\n\n"
        "• Diapositiva 2 — N · Need / Necesidad (0:40): \"Las plataformas digitales de entretenimiento tradicionales operan bajo servidores centralizados opacos con punto único de falla, obligando a confiar ciegamente en que el operador no altere resultados ni retenga fondos; además, en sistemas sin consenso distribuido persiste el riesgo de doble gasto. En nuestra EP2 modelamos Cachipún con apuestas en Ether, pero en la EP3 demostramos que apostar dinero real en Chile es ilegal bajo la Ley N° 19.995, los artículos 275 a 279 del Código Penal, el artículo 1466 del Código Civil y el fallo Corte Suprema Rol 190.871-2023. Por eso, en esta EFT implementamos la Fase 1 No Monetaria: cero apuestas en ETH, puntos simbólicos, firma digital previa y medallas verificables.\"\n\n"
        "• Diapositiva 3 — A · Approach / Arquitectura, Pila de Trabajo y Ruta Crítica (0:45): \"Descartamos Bitcoin UTXO por carecer de máquina de estados multi-jugador e Hyperledger por su centralización permisionada. Elegimos Ethereum EVM con Solidity 0.8.39 y Capa 2 Arbitrum/Optimism, usando MetaMask o Sandbox ECDSA secp256k1 con Ethers.js v6. Nuestra ruta crítica exige seis pasos: primero, acreditación de mayoría de edad mediante oráculo ZKP off-chain sin datos personales; segundo, firma digital ECDSA de los Términos y Condiciones para iniciar; tercero, crear o unirse a la partida; cuarto, Commit con Keccak-256 y salt aleatorio para ocultar la jugada en la mempool; quinto, Reveal verificando el hash exacto; y sexto, resolución determinista o desempate vía Chainlink VRF con acuñación automática de un Soulbound Token.\"\n\n"
        "• Diapositiva 4 — A · Approach / Código y Demostración Rápida (0:45): \"En el código de CachipunArena.sol vemos cómo acceptTermsAndSign valida la firma con ecrecover() antes de permitir jugar, cómo computeCommitment sella la jugada con keccak256(move, salt, msg.sender), y cómo transferFrom revierte siempre con SoulboundNonTransferable() para impedir especulación. [Mostrar brevemente Tab 1/Tab 2 de la DApp en navegador: ZKP + Firma + Commit/Reveal resuelto]. Le doy el pase a Maiquel con los resultados y marco normativo.\"",
        color=BLUE,
    )

    add_block(
        doc,
        "MAIQUEL PUMA — BLOQUE 2: BENEFITS + COMPETITION + NORMATIVA + CIERRE (2 min 20 seg)",
        f"• Diapositiva 5 — B · Benefits I / Resultados, Gas y Bloques Merkle (0:45): \"Gracias Cristóbal. Compilamos CachipunArena.sol con solc 0.8.39 generando {fmt(bytecode_size)} bytes de bytecode sin errores, aprobamos {test_data['passed']} de {test_data['totalTests']} pruebas automatizadas en EVM Cancun y validamos la interfaz web con cero errores de consola. Cada transacción queda sellada en bloques encadenados por parentHash con raíces Merkle Patricia Trie —a diferencia del modelo UTXO de Bitcoin, usamos el modelo basado en cuentas de Ethereum para persistir partidas y SBTs. Medimos que un ciclo completo consume {fmt(total_gas)} unidades de gas: en Ethereum L1 costaría cerca de {fmt(l1_clp)} pesos chilenos, inviable para un juego casual, pero en Capa 2 baja a ~{fmt(l2_clp)} pesos, un ahorro superior al 99,5%.\"\n\n"
        "• Diapositiva 6 — B · Benefits II / Ventajas Blockchain, Oráculos y SBTs (0:40): \"Frente a sistemas tradicionales, blockchain elimina el intermediario de custodia —que suele cobrar entre 5% y 15% de rake— y garantiza reglas deterministas auditables bajo licencia MIT. Integramos tres oráculos: ZKP de identidad (+18 con protección anti-Sybil), Chainlink VRF para desempates y feed ETH/CLP referencial de gas con nonce anti-replay; además de tokens SBT ERC-721/ERC-5192 Bronce/Plata/Oro y una DAO-lite acotada únicamente a timeouts y puntajes, sin tesorería común para evitar configurar una sociedad de hecho del artículo 2055 del Código Civil.\"\n\n"
        "• Diapositiva 7 — C · Competition & Marco Normativo-Ético (0:45): \"Frente a plataformas Web2 opacas y DApps offshore ilegales, Cachipún Arena cumple activamente dos leyes críticas actuales: primero, la Ley N° 21.719 de Protección de Datos Personales, entendiendo la wallet como dato seudónimo y aplicando privacidad por diseño off-chain vía ZKP para respetar los derechos ARCO+; segundo, la Ley N° 21.663 Marco de Ciberseguridad e Infraestructura Crítica y la Ley N° 21.459 de Delitos Informáticos, aplicando estándares de resiliencia, firmas anti-replay en oráculos y exportación auditable CSV/JSON, además de prevenir ludopatía y acceso de menores.\"\n\n"
        "• Diapositiva 8 — Cierre (0:10): \"En síntesis, entregamos un contrato probado, una DApp funcional desplegada en GitHub Pages y una arquitectura lícita lista para escalar a Fase 2 SpA y eventual Fase 3 bajo el Boletín 14838-03. Muchas gracias y quedamos atentos a sus preguntas.\"",
        color=GREEN,
    )

    add_heading(doc, "2. Seudocódigo de Referencia para la Defensa (Requisito 2.2)", level=1)
    p_sc = doc.add_paragraph()
    r_sc = p_sc.add_run(
        "SI participante NO tiene atestación ZKP(+18) O NO firmó Términos(TERMS_HASH) -> REVERTIR\n"
        "J1 crea partida(puntos, usarVRF) -> Estado = EsperandoOponente\n"
        "J2 se une a partida(id) -> Estado = Committing; iniciar reloj timeout\n"
        "Cada jugador calcula local: commit = Keccak256(jugada, salt_256bits, direccionWallet)\n"
        "Enviar commitMove(id, commit) -> Mempool muestra sólo hash opaco\n"
        "Cuando ambos envían commit -> Estado = Revealing\n"
        "Cada jugador envía revealMove(id, jugada, salt):\n"
        "  SI Keccak256(jugada, salt, msg.sender) != commit_guardado -> REVERTIR (trampa)\n"
        "Si plazo expira antes de revelar -> jugador honesto ejecuta claimTimeoutWin()\n"
        "Al revelar ambos:\n"
        "  SI jugada1 == jugada2 Y usarVRF -> Oráculo VRF firma randomWord -> desempate\n"
        "  SI NO -> Resolver ganador determinista, sumar puntos y acuñar/subir SBT intransferible"
    )
    r_sc.font.name = "Consolas"
    r_sc.font.size = Pt(9)
    r_sc.font.color.rgb = NAVY

    add_heading(doc, "3. Banco de Preguntas Individuales del Docente (EA1, EA2 y EA3)", level=1)
    qas = [
        ("EA1 — ¿Cómo resuelve su proyecto el problema del doble gasto y la pérdida de confianza digital?",
         "En un sistema sin consenso, alguien podría reutilizar el mismo recurso, voto o jugada dos veces. En Ethereum cada cuenta posee un nonce secuencial estricto y cada transición de estado es validada por los nodos P2P antes de incluirse en el bloque; en CachipunArena además bloqueamos dobles commits, dobles reveals, reutilización de nullifier ZKP entre billeteras y dobles votos DAO mediante mappings de estado on-chain, eliminando la confianza ciega en un servidor central."),
        ("EA1 — Explique el rol exacto de la criptografía asimétrica vs. las funciones hash en Cachipún.",
         "Usamos criptografía asimétrica ECDSA (secp256k1) en las billeteras para firmar transacciones y aceptar Términos y Condiciones (verificado con ecrecover() on-chain, logrando no repudio y autenticidad). En cambio, usamos la función hash unidireccional Keccak-256 en Commit-Reveal por su resistencia a preimagen y colisiones: oculta la jugada en la mempool sin necesidad de cifrarla con llave compartida."),
        ("EA1 — ¿Qué diferencia el modelo UTXO de Bitcoin del modelo usado en su contrato y cómo intervienen los árboles de Merkle?",
         "Bitcoin usa UTXO (salidas de transacciones no gastadas), óptimo para transferencias monetarias simples, pero limitado para guardar estado complejo de partidas, perfiles y SBTs. Ethereum usa el modelo basado en cuentas (Account-Based) y persiste todo en Merkle Patricia Tries: cada bloque sella Transactions Root, State Root y Receipts Root, de modo que alterar cualquier partida histórica rompe la raíz Merkle y es rechazado por la red."),
        ("EA1 — ¿Por qué eligieron una red P2P Proof-of-Stake (y Capa 2) en vez de un servidor central o Proof-of-Work?",
         f"La red P2P elimina puntos únicos de falla y censura; el consenso PoS de Ethereum redujo el consumo energético en 99,95% tras The Merge (sostenibilidad), y ejecutar sobre Capa 2 Rollup (Arbitrum/Optimism) hereda la seguridad criptográfica de L1 bajando el costo por partida de ~${fmt(l1_clp)} CLP a ~${fmt(l2_clp)} CLP."),
        ("EA2 — ¿Cómo protege el esquema Commit-Reveal contra un ataque de front-running en la mempool?",
         "En Ethereum las transacciones pendientes son visibles públicamente en la mempool antes de minarse. Si un jugador enviara 'Piedra' en texto plano, un bot o el rival podría leerla y enviar 'Papel' con mayor gas fee para ganar. Con Commit-Reveal, en la fase 1 solo viaja Keccak256(jugada, salt_256bits, dirección), imposible de invertir sin el salt secreto."),
        ("EA2 — ¿Qué pasa si un jugador hace commit, ve que perderá al revelar el rival, y decide no revelar nunca?",
         "Implementamos una salvaguarda anti-griefing (claimTimeoutWin): tanto en fase Commit como en fase Reveal corre una fecha límite (revealTimeoutSeconds = 300s por defecto, ajustable por DAO). Si vence sin que el rival revele, el jugador honesto reclama la victoria automática; también permite cancelar lobbies sin oponente o desempatar si el oráculo VRF expira."),
        ("EA2 — ¿Por qué el token de logro es un Soulbound Token (SBT) y cómo evitaron riesgos legales en la DAO?",
         "Un ERC-20 o NFT transferible adquiriría precio en mercados secundarios y transformaría el juego en apuesta lucrativa prohibida por la Ley 19.995. Por eso sobrescribimos transferFrom(), safeTransferFrom() y approve() para revertir siempre con SoulboundNonTransferable() e implementamos ERC-5192 locked(). Además, nuestra DAO-Lite sólo vota parámetros técnicos (timeouts y puntos) sin manejar fondos ni tesorería común, evitando configurar una Sociedad de Hecho (art. 2055 Código Civil) con responsabilidad solidaria."),
        ("EA2 — ¿Qué es la firma digital que exige su DApp para iniciar y qué valor jurídico tiene en Chile?",
         "El participante firma con su llave privada ECDSA el digest único (getTermsAgreementDigest) que incluye el hash de Términos y Condiciones, chainId y dirección del contrato. Jurídicamente corresponde a Firma Electrónica Simple según la Ley N° 19.799 (art. 2° letra f), válida probatoriamente como instrumento privado, aunque no reemplaza la Firma Electrónica Avanzada para verificar identidad civil fehaciente."),
        ("EA3 — ¿Qué es el 'Problema del Oráculo' y cómo lo mitigan en Cachipún Arena?",
         "Según el BIS Bulletin N° 76, un contrato es determinista dentro de la blockchain, pero si depende de datos externos hereda su confiabilidad ('Garbage In, Garbage Out'). Lo mitigamos exigiendo firmas ECDSA criptográficas atadas a chainId + dirección del contrato (más priceFeedNonce anti-replay en ETH/CLP y nullifiers únicos en ZKP) sin depender de oráculos para transferir dinero real."),
        ("EA3 — ¿Cómo cumple la DApp con la Ley N° 21.719 de Protección de Datos Personales si la blockchain es inmutable?",
         "En blockchain pública una dirección wallet asociada a logs o exchanges es un dato personal seudónimo, y la inmutabilidad impide ejercer el derecho de supresión (ARCO+), exponiendo a multas de hasta 20.000 UTM. Por ello aplicamos Privacidad por Diseño: nunca guardamos RUT, nombre ni hashes directos de identidad en la cadena; el oráculo ZKP valida la mayoría de edad off-chain y solo entrega un nullifier anónimo y un booleano."),
        ("EA3 — ¿Cómo se inserta su aplicación respecto a la Ley Marco de Ciberseguridad (Ley N° 21.663) e Infraestructura Crítica?",
         "Si bien una DApp recreativa comunitaria no califica como Operador de Importancia Vital (OIV) de infraestructura crítica, adoptamos los estándares de resiliencia operativa de la Ley N° 21.663 como parámetro de debida diligencia y prevención de responsabilidad, complementado con controles de integridad contra fraude informático y manipulación de oráculos de la Ley N° 21.459 (arts. 2° y 7°)."),
        ("EA3 — ¿Por qué es inviable la versión original con apuestas en ETH y qué falta para escalar en el futuro?",
         "Porque la Ley N° 19.995 (art. 5°), el Código Penal (arts. 275-279), el Código Civil (art. 1466) y el fallo de la Corte Suprema Rol 190.871-2023 prohíben y ordenan bloquear juegos de azar en línea sin ley expresa habilitante. Para operar comercialmente a futuro se requiere constituir una SpA (Fase 2) y esperar la promulgación del Boletín N° 14838-03 cumpliendo licencia SCJ, tributación y KYC/AML ante la UAF (Fase 3)."),
    ]
    for q, a in qas:
        add_block(doc, q, a, color=NAVY)

    doc.save(OUT_DOCX)
    print("Guion de defensa guardado en:", OUT_DOCX)
    export_pdf()


if __name__ == "__main__":
    main()

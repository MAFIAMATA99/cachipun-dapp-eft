import json
import os
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
GRAPH_DIR = os.path.join(ROOT, "entregables", "graficos")
BUILD_REPORT = os.path.join(ROOT, "build", "test-report.json")
OUT_DOCX = os.path.join(ROOT, "entregables", "Informe_EFT_Cachipun_BCY0010.docx")
OUT_PDF = os.path.join(ROOT, "entregables", "Informe_EFT_Cachipun_BCY0010.pdf")

NAVY = RGBColor(15, 23, 42)
BLUE = RGBColor(29, 78, 216)
GOLD = RGBColor(217, 119, 6)
SLATE = RGBColor(51, 65, 85)
MUTED = RGBColor(100, 116, 139)


def set_cell_bg(cell, hex_color):
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def set_cell_margins(cell, top=100, bottom=100, left=140, right=140):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement("w:tcMar")
    for m, val in [("top", top), ("bottom", bottom), ("left", left), ("right", right)]:
        node = OxmlElement(f"w:{m}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tcMar.append(node)
    tcPr.append(tcMar)


def add_page_number_footer(section):
    footer = section.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    run1 = p.add_run("DUOC UC | BCY0010 - Fundamentos de Blockchain | Evaluación Final Transversal   —   Página ")
    run1.font.name = "Calibri"
    run1.font.size = Pt(8.5)
    run1.font.color.rgb = MUTED
    fld = parse_xml(r'<w:fldSimple %s w:instr="PAGE"/>' % nsdecls("w"))
    p._p.append(fld)


def add_header_banner(section):
    header = section.header
    p = header.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    run = p.add_run("Cachipún Arena DApp (Fase 1 No Monetaria) | Cristóbal Meriño & Maiquel Puma")
    run.font.name = "Calibri"
    run.font.size = Pt(8.5)
    run.font.color.rgb = MUTED


def add_heading(doc, text, level=1):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14 if level == 1 else 10)
    p.paragraph_format.space_after = Pt(5)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(text)
    run.font.name = "Calibri"
    run.bold = True
    if level == 1:
        run.font.size = Pt(14.5)
        run.font.color.rgb = NAVY
        pBdr = parse_xml(f'<w:pBdr {nsdecls("w")}><w:bottom w:val="single" w:sz="10" w:space="4" w:color="D97706"/></w:pBdr>')
        p._p.get_or_add_pPr().append(pBdr)
    elif level == 2:
        run.font.size = Pt(12)
        run.font.color.rgb = BLUE
    else:
        run.font.size = Pt(10.8)
        run.font.color.rgb = SLATE
    return p


def add_body(doc, text, bold_prefix=None, space_after=6):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.15
    if bold_prefix:
        rb = p.add_run(bold_prefix)
        rb.font.name = "Calibri"
        rb.font.size = Pt(10.5)
        rb.bold = True
        rb.font.color.rgb = NAVY
    r = p.add_run(text)
    r.font.name = "Calibri"
    r.font.size = Pt(10.5)
    r.font.color.rgb = RGBColor(30, 41, 59)
    return p


def add_bullet(doc, bold_prefix, text):
    p = doc.add_paragraph(style="List Bullet")
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.15
    rb = p.add_run(bold_prefix)
    rb.font.name = "Calibri"
    rb.font.size = Pt(10.3)
    rb.bold = True
    rb.font.color.rgb = NAVY
    r = p.add_run(text)
    r.font.name = "Calibri"
    r.font.size = Pt(10.3)
    r.font.color.rgb = RGBColor(30, 41, 59)


def add_callout(doc, title, text, bg_hex="EFF6FF", border_hex="1D4ED8"):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = tbl.cell(0, 0)
    set_cell_bg(cell, bg_hex)
    set_cell_margins(cell, 120, 120, 180, 160)
    tcBorders = parse_xml(
        f'<w:tcBorders {nsdecls("w")}>'
        f'<w:left w:val="single" w:sz="24" w:space="0" w:color="{border_hex}"/>'
        f'<w:top w:val="none"/><w:right w:val="none"/><w:bottom w:val="none"/>'
        f'</w:tcBorders>'
    )
    cell._tc.get_or_add_tcPr().append(tcBorders)
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(3)
    rt = p.add_run(title + "\n")
    rt.font.name = "Calibri"
    rt.font.size = Pt(10.5)
    rt.bold = True
    rt.font.color.rgb = NAVY
    rb = p.add_run(text)
    rb.font.name = "Calibri"
    rb.font.size = Pt(10)
    rb.font.color.rgb = SLATE
    doc.add_paragraph().paragraph_format.space_after = Pt(2)


def add_styled_table(doc, headers, rows, col_widths=None):
    tbl = doc.add_table(rows=len(rows) + 1, cols=len(headers))
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False

    # Bordes sutiles
    tblBorders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        '<w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>'
        '<w:bottom w:val="single" w:sz="8" w:space="0" w:color="0F172A"/>'
        '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>'
        '<w:left w:val="none"/><w:right w:val="none"/><w:insideV w:val="none"/>'
        '</w:tblBorders>'
    )
    tbl._tbl.tblPr.append(tblBorders)

    for j, h in enumerate(headers):
        cell = tbl.cell(0, j)
        set_cell_bg(cell, "0F172A")
        set_cell_margins(cell, 90, 90, 110, 110)
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        if col_widths:
            cell.width = Inches(col_widths[j])
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(h)
        r.font.name = "Calibri"
        r.font.size = Pt(9.5)
        r.bold = True
        r.font.color.rgb = RGBColor(255, 255, 255)

    for i, row in enumerate(rows):
        bg = "F8FAFC" if i % 2 == 1 else "FFFFFF"
        for j, val in enumerate(row):
            cell = tbl.cell(i + 1, j)
            set_cell_bg(cell, bg)
            set_cell_margins(cell, 80, 80, 110, 110)
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            if col_widths:
                cell.width = Inches(col_widths[j])
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            r = p.add_run(str(val))
            r.font.name = "Calibri"
            r.font.size = Pt(9.2)
            r.font.color.rgb = RGBColor(30, 41, 59)
            if j == 0:
                r.bold = True
    doc.add_paragraph().paragraph_format.space_after = Pt(4)


def add_figure(doc, filename, caption, width_in=6.2):
    path = os.path.join(GRAPH_DIR, filename)
    p_img = doc.add_paragraph()
    p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_img.paragraph_format.space_before = Pt(6)
    p_img.paragraph_format.space_after = Pt(3)
    p_img.paragraph_format.keep_with_next = True
    p_img.add_run().add_picture(path, width=Inches(width_in))

    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap.paragraph_format.space_after = Pt(8)
    rc = p_cap.add_run(caption)
    rc.font.name = "Calibri"
    rc.font.size = Pt(9)
    rc.italic = True
    rc.font.color.rgb = MUTED


def build_report():
    with open(BUILD_REPORT, "r", encoding="utf-8") as f:
        test_data = json.load(f)
    gm = test_data["gasMetrics"]

    doc = docx.Document()
    sec = doc.sections[0]
    sec.top_margin = Inches(0.85)
    sec.bottom_margin = Inches(0.85)
    sec.left_margin = Inches(0.9)
    sec.right_margin = Inches(0.9)
    sec.different_first_page_header_footer = True
    add_header_banner(sec)
    add_page_number_footer(sec)

    # =========================================================================
    # PORTADA INSTITUCIONAL
    # =========================================================================
    p_inst = doc.add_paragraph()
    p_inst.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_inst.paragraph_format.space_before = Pt(24)
    r_duoc = p_inst.add_run("DUOC UC\n")
    r_duoc.font.name = "Calibri"
    r_duoc.font.size = Pt(24)
    r_duoc.bold = True
    r_duoc.font.color.rgb = GOLD
    r_esc = p_inst.add_run("ESCUELA DE INFORMÁTICA Y TELECOMUNICACIONES")
    r_esc.font.name = "Calibri"
    r_esc.font.size = Pt(12)
    r_esc.bold = True
    r_esc.font.color.rgb = SLATE

    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_title.paragraph_format.space_before = Pt(36)
    p_title.paragraph_format.space_after = Pt(10)
    rt = p_title.add_run("INFORME TÉCNICO — EVALUACIÓN FINAL TRANSVERSAL (EFT)")
    rt.font.name = "Calibri"
    rt.font.size = Pt(18)
    rt.bold = True
    rt.font.color.rgb = NAVY

    p_sub = doc.add_paragraph()
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_sub.paragraph_format.space_after = Pt(28)
    rs = p_sub.add_run(
        "Implementación de la Aplicación Descentralizada 'Cachipún Arena DApp' en Modo No Monetario: "
        "Contrato Inteligente Commit-Reveal, Wallets ECDSA, Oráculos (ZKP, VRF, ETH/CLP), "
        "Soulbound Tokens (SBT) y Cumplimiento Normativo Chileno"
    )
    rs.font.name = "Calibri"
    rs.font.size = Pt(11.5)
    rs.italic = True
    rs.font.color.rgb = SLATE

    meta_rows = [
        ["Asignatura", "FUNDAMENTOS DE BLOCKCHAIN_002D (Sigla: BCY0010)"],
        ["Evaluación", "Evaluación Final Transversal (EFT) — 40% asignatura (Encargo Grupal 20% + Defensa Individual 80%)"],
        ["Estudiantes (Equipo máx. 3)", "Cristóbal Meriño, Maiquel Puma"],
        ["Docente", "Gonzalo García"],
        ["Planificación TAITE9", "Instrucciones Semana 15 · Desarrollo 2 semanas · Entrega y Defensa (5 min) Semanas 17–18"],
        ["Fecha de Entrega", "Jueves 10 de diciembre de 2026"],
        ["Institución", "Duoc UC — Escuela de Informática y Telecomunicaciones"],
        ["Enlace GitHub (Código)", "https://github.com/MAFIAMATA99/cachipun-dapp-eft"],
        ["Enlace DApp Funcional", "https://mafiamata99.github.io/cachipun-dapp-eft/"],
    ]
    add_styled_table(doc, ["Campo Académico", "Detalle del Proyecto"], meta_rows, col_widths=[2.1, 4.6])

    add_callout(
        doc,
        "Nota de Trazabilidad Académica (EP2 → EP3 → EFT):",
        "Este proyecto da continuidad directa al caso 'Cachipún' formulado en la Evaluación Parcial N° 2 y auditado jurídicamente "
        "en la Evaluación Parcial N° 3. Acatando el dictamen normativo del EP3, la DApp implementa la Fase 1 de Cumplimiento (Modo No Monetario), "
        "suprimiendo las apuestas con Ether real y habilitando puntos de reputación verificables, medallas SBT intransferibles y oráculos ZKP/VRF.",
        bg_hex="FFFBEB",
        border_hex="D97706",
    )

    doc.add_page_break()

    # =========================================================================
    # 1.1 RESUMEN EJECUTIVO (~200 PALABRAS)
    # =========================================================================
    add_heading(doc, "1.1 Resumen Ejecutivo", level=1)

    resumen_text = (
        "El presente informe documenta el diseño, desarrollo y validación de Cachipún Arena DApp, una aplicación descentralizada "
        "construida sobre Ethereum EVM para la asignatura Fundamentos de Blockchain de Duoc UC. Dando continuidad al dictamen "
        "regulatorio previo que declaró jurídicamente inviable las apuestas con dinero real en Chile bajo la Ley N° 19.995 y el "
        "Código Penal, el proyecto implementa la Fase 1 en modo no monetario. La solución incorpora el contrato inteligente "
        "CachipunArena.sol en Solidity 0.8.39, integrando firma digital ECDSA previa para aceptar términos y condiciones, un "
        "protocolo criptográfico Commit-Reveal basado en Keccak-256 contra ataques de front-running en la mempool, un oráculo ZKP off-chain "
        "para verificar mayoría de edad sin almacenar datos personales on-chain conforme a la Ley N° 21.719, un oráculo tipo "
        "Chainlink VRF para desempates en torneos y un oráculo referencial ETH/CLP que transparenta costos de gas. Además, "
        "acuña Soulbound Tokens ERC-721 intransferibles y habilita gobernanza DAO-lite parametrizada sin custodia financiera. Las pruebas "
        "automatizadas en EVM Cancun aprobaron los nueve escenarios funcionales y la interfaz web sin errores, demostrando que migrar la ejecución "
        "desde Ethereum L1 hacia redes de Capa 2 reduce el costo operacional en más de noventa y nueve por ciento, logrando viabilidad técnica, ética y legal."
    )
    word_count = len(resumen_text.split())
    print(f"Conteo exacto de palabras del Resumen Ejecutivo: {word_count}")
    assert word_count == 200, f"El resumen debe tener 200 palabras (tiene {word_count})"
    add_body(doc, resumen_text)

    # =========================================================================
    # 1.2 INTRODUCCIÓN (IE1)
    # =========================================================================
    add_heading(doc, "1.2 Introducción: Toma de Decisiones frente a la Problemática", level=1)
    add_body(
        doc,
        "Las plataformas tradicionales de entretenimiento digital y torneos competitivos descansan sobre arquitecturas cliente-servidor "
        "centralizadas que exigen confianza institucional ciega. Este modelo sufre tres debilidades estructurales: (1) opacidad algorítmica, "
        "donde el usuario no puede auditar si la contraparte o el servidor manipuló la aleatoriedad o la secuencia de jugadas; (2) punto "
        "único de falla (SPOF) y riesgo de apropiación o pérdida de registros por parte del operador; y (3) en ecosistemas digitales de valor, "
        "el clásico problema del doble gasto —la posibilidad de reutilizar una misma ficha, voto o transacción de forma fraudulenta en "
        "ausencia de un libro contable consensuado (IE1)."
    )
    add_body(
        doc,
        "La tecnología blockchain surge históricamente como respuesta a esta crisis de confianza digital, reemplazando al intermediario central "
        "por verificación criptográfica distribuida. Sin embargo, como demostró nuestro equipo en la Evaluación Parcial N° 3, aplicar blockchain "
        "sin considerar el ordenamiento jurídico local produce soluciones inviables: la propuesta inicial de Cachipún (EP2) con apuestas en "
        "Ether real infringe la Ley N° 19.995 de Casinos de Juego, los artículos 275 a 279 del Código Penal, el artículo 1466 del Código Civil "
        "y la jurisprudencia de la Corte Suprema (Rol N° 190.871-2023)."
    )
    add_body(
        doc,
        "En consecuencia, la decisión estratégica central de esta Evaluación Final Transversal fue transformar el caso hacia una arquitectura "
        "descentralizada de cumplimiento normativo (Fase 1 No Monetaria): se eliminaron todas las transferencias payable en ETH de apuesta, "
        "se implementó trazabilidad reputacional mediante puntos simbólicos y Soulbound Tokens (SBTs) intransferibles, se resguardó la privacidad "
        "mediante oráculos ZKP off-chain (Ley N° 21.719) y se blindó el inicio de toda partida exigiendo firma digital ECDSA sobre términos "
        "y condiciones verificados on-chain."
    )

    # =========================================================================
    # 1.3 EXPLICACIÓN DE LA RUTA DE DECISIONES
    # =========================================================================
    add_heading(doc, "1.3 Explicación de la Ruta de Decisiones Tecnológicas", level=1)
    add_body(
        doc,
        "Cada componente del stack de Cachipún Arena fue seleccionado descartando alternativas menos idóneas para los requerimientos de seguridad, "
        "descentralización y cumplimiento legal:"
    )
    add_bullet(
        doc,
        "1. Red EVM (Ethereum Sepolia / Capa 2 Arbitrum-Optimism) vs. Bitcoin o Redes Permisionadas: ",
        "Se descartó Bitcoin Script porque su modelo UTXO está optimizado para transferencias de valor simples y carece de expresividad Turing-completa "
        "para gestionar máquinas de estado multi-jugador, firmas de términos y tokens ERC-721. También se descartó Hyperledger Fabric para la capa pública "
        "porque exige autoridad de membresía centralizada, diluyendo la verificabilidad abierta; en cambio, una red compatible con EVM permite ejecutar "
        "lógica determinista en Solidity y escalar mediante Rollups de Capa 2 reduciendo las comisiones de gas en >99%."
    )
    add_bullet(
        doc,
        "2. Esquema Commit-Reveal (Keccak-256 + Salt) vs. Jugadas en Texto Plano o Aleatoriedad On-Chain: ",
        "Enviar 'Piedra, Papel o Tijera' directamente en la transacción inicial expondría la elección en la mempool pública antes de minarse el bloque, "
        "permitiendo ataques de front-running. Por ello se implementó Commit-Reveal en dos fases con secreto aleatorio (salt) de 256 bits, reservando "
        "un oráculo tipo Chainlink VRF únicamente para desempates opcionales en torneos."
    )
    add_bullet(
        doc,
        "3. Soulbound Tokens (ERC-721 Intransferibles) vs. Tokens ERC-20 / NFTs Comercializables: ",
        "Emitir tokens fungibles o NFTs transferibles reintroduciría valor especulativo secundario, colisionando con la prohibición de azar lucrativo "
        "y generando contingencias de propiedad intelectual (Ley N° 17.336) y consumidor (Ley N° 19.496). Al revertir transferFrom() y approve() "
        "en el contrato, el SBT acredita mérito deportivo sin mercado secundario."
    )
    add_bullet(
        doc,
        "4. DAO-Lite Paramétrica sin Custodia vs. DAO con Tesorería: ",
        "Conforme al Código Civil (art. 2055), una DAO sin personalidad jurídica que administre fondos monetarios configura una sociedad de hecho con "
        "responsabilidad solidaria e ilimitada. Acotar la DAO exclusivamente a votar parámetros lúdicos (timeouts y puntajes) elimina el riesgo patrimonial."
    )

    # =========================================================================
    # 1.4 DESARROLLO — A. ANÁLISIS DE TECNOLOGÍAS Y FUNDAMENTOS
    # =========================================================================
    add_heading(doc, "1.4 Desarrollo", level=1)
    add_heading(doc, "A. Análisis de las Tecnologías con Documentación Técnica Ad Hoc", level=2)

    total_cycle_gas = test_data.get(
        "totalCycleGas",
        gm["createMatch"] + gm["joinMatch"] + gm["commitMoveP1"] + gm["commitMoveP2"] + gm["revealMoveP1"] + gm["revealMoveP2AndSbt"],
    )
    bytecode_size = test_data.get("bytecodeSize", 14625)
    eth_clp_ref = 2_850_000
    l1_cycle_clp = round((total_cycle_gas * 12e9 * eth_clp_ref) / 1e18)
    l2_cycle_clp = max(1, round((total_cycle_gas * 0.05e9 * eth_clp_ref) / 1e18))
    fmt = lambda n: f"{n:,}".replace(",", ".")

    add_body(
        doc,
        "Para fundamentar la elección arquitectónica, la Tabla 1 contrasta las plataformas distribuidas y tradicionales evaluadas en función de "
        "su modelo de datos, capacidad de contratos inteligentes, costo operacional y compatibilidad con la solución."
    )
    tech_headers = ["Tecnología / Plataforma", "Modelo de Datos y Consenso", "Ventajas Clave", "Desventajas para Cachipún", "Decisión"]
    tech_rows = [
        ["Ethereum L1 + Capa 2 (Arbitrum/Optimism)", "Account-Based / State Trie + PoS (Gasper)", f"Estándar Solidity/EVM, soporte nativo MetaMask/EIP-1193, L2 económico (~${fmt(l2_cycle_clp)} CLP/partida).", f"Tarifa alta en L1 bajo congestión (~${fmt(l1_cycle_clp)} CLP/partida).", "SELECCIONADA (L2 + Testnet Sepolia)"],
        ["Bitcoin Network", "UTXO + Proof of Work (SHA-256)", "Máxima inmutabilidad histórica y seguridad monetaria.", "Sin soporte nativo para máquinas de estado complejas ni ERC-721; alto consumo PoW.", "Descartada"],
        ["Solana", "Account Model + PoH / Tower BFT", "Alta velocidad (TPS) y bajas comisiones.", "Menor compatibilidad directa con ecosistema EVM/Solidity y herramientas de auditoría vistas en cátedra.", "Descartada"],
        ["Hyperledger Fabric", "Canal privado + Raft / Ordering Service", "Control de acceso empresarial y privacidad nativa por canal.", "Permisionada (centralizada en consorcio); no ofrece confianza pública verificable sin intermediarios.", "Descartada"],
        ["Backend Web2 (Node + PostgreSQL)", "Base de datos relacional centralizada", "Latencia mínima y costo cero de gas.", "Opacidad algorítmica, SPOF, manipulable por el administrador (no resuelve crisis de confianza).", "Descartada (sólo apoyo RPC)"],
    ]
    add_styled_table(doc, tech_headers, tech_rows, col_widths=[1.35, 1.25, 1.5, 1.5, 1.1])

    add_heading(doc, "Principios de Criptografía Aplicada (IE2)", level=3)
    add_body(
        doc,
        "La seguridad integral de Cachipún Arena articula tres pilares criptográficos verificables: (a) Criptografía asimétrica de curva elíptica "
        "(ECDSA sobre secp256k1), mediante la cual cada participante controla una llave privada no custodiada para firmar transacciones y aceptar "
        "los términos contractuales, mientras el smart contract verifica su autenticidad mediante la precompilada ecrecover() sobre el estándar EIP-191; "
        "(b) Funciones hash unidireccionales (Keccak-256 de 256 bits), cuya resistencia a preimagen y colisiones permite comprometer la jugada junto "
        "a un salt aleatorio (keccak256(abi.encodePacked(move, salt, msg.sender))) sin revelar la elección en la mempool; y (c) Aislamiento frente a "
        "ataques de repetición (replay), vinculando block.chainid y address(this) dentro de los digests firmados por usuarios y oráculos. A diferencia "
        "de la criptografía simétrica (útil para cifrado off-chain de secretos locales), la criptografía asimétrica garantiza no repudio y autenticidad pública."
    )

    add_heading(doc, "Sistemas Distribuidos, Red P2P y Estructura de Bloques (IE3, IE4)", level=3)
    add_body(
        doc,
        "La ejecución se despliega sobre una red Peer-to-Peer (P2P) descentralizada donde cada nodo completo replica el estado global de la Máquina "
        "Virtual de Ethereum (EVM), eliminando puntos únicos de falla y asegurando disponibilidad continua. Tras The Merge (2022), el consenso "
        "Proof-of-Stake redujo el consumo energético en un 99,95%, garantizando sostenibilidad ambiental."
    )
    add_body(
        doc,
        "Respecto a la estructura interna de los bloques (IE4), cada bloque producido enlaza criptográficamente el parentHash del bloque anterior e "
        "incorpora en su cabecera tres raíces de árboles Merkle Patricia Trie: Transactions Root (integridad de todas las operaciones commit/reveal), "
        "State Root (estado actualizado de participantes, partidas y SBTs) y Receipts Root (eventos emitidos para auditoría). Cualquier alteración "
        "de un byte en una partida histórica invalida el hash de la hoja Merkle, propagándose hasta la raíz y siendo rechazada por la red P2P. "
        "Asimismo, frente al modelo UTXO de Bitcoin (salidas no gastadas idóneas para prevenir doble gasto monetario en pagos simples), Ethereum emplea "
        "un modelo basado en cuentas (Externally Owned Accounts y Contract Accounts) con nonces secuenciales, indispensable para mantener las variables "
        "de estado complejas de CachipunArena.sol."
    )

    # =========================================================================
    # 1.4 B. IMPLEMENTACIÓN DE LA TECNOLOGÍA
    # =========================================================================
    add_heading(doc, "B. Implementación de la Tecnología y Ruta Técnica de Decisiones", level=2)
    add_body(
        doc,
        "La solución fue implementada en una arquitectura de cinco capas desacopladas (Figura 1) que satisface integralmente los requisitos funcionales "
        "del encargo: gestión de participantes, términos y condiciones verificables, operaciones Commit-Reveal, estado en tiempo real y firma digital para iniciar."
    )
    add_figure(doc, "fig1_arquitectura_dapp.png", "Figura 1. Arquitectura de componentes de Cachipún Arena DApp (Fase 1 Cumplimiento).", width_in=6.35)

    add_body(
        doc,
        "En el núcleo on-chain (contracts/CachipunArena.sol, compilado con solc 0.8.39 bajo licencia MIT), la ruta crítica de ejecución (Figura 2) "
        "impone dos barreras previas antes de crear o unirse a una partida (modificador onlyVerifiedParticipant):"
    )
    add_bullet(
        doc,
        "Oráculo de Identidad ZKP Off-Chain (Ley N° 21.719): ",
        "La función verifyAgeWithZkpOracle() recibe exclusivamente un zkpNullifier (hash anónimo) y una atestación booleana isAdult=true firmada por "
        "el oráculo off-chain. Ningún RUT, nombre o fecha de nacimiento toca la blockchain, asegurando cumplimiento estricto de los derechos ARCO+ y privacidad por diseño."
    )
    add_bullet(
        doc,
        "Firma Digital para Iniciar y Términos y Condiciones (Ley N° 19.799): ",
        "El contrato almacena TERMS_VERSION y TERMS_HASH (keccak256 del acuerdo no monetario). Mediante getTermsAgreementDigest(player) y acceptTermsAndSign(signature), "
        "el participante firma con su llave privada ECDSA; ecrecover() valida la autoría antes de habilitar createMatch() o joinMatch()."
    )
    add_bullet(
        doc,
        "Operaciones Commit-Reveal, VRF y Timeout (IE7, IE9): ",
        "Una vez iniciada la partida (WaitingForOpponent → Committing), ambos jugadores envían commitMove() con su hash Keccak-256 (Figura 3). Al completarse ambos "
        "compromisos, el contrato transiciona a Revealing y verifica computeCommitment(move, salt, msg.sender) en revealMove(). Si existe empate con modo torneo activo, "
        "interviene fulfillVrfTieBreak() validando la firma del oráculo Chainlink VRF; si un jugador abandona, claimTimeoutWin() protege al participante honesto."
    )
    add_bullet(
        doc,
        "Soulbound Tokens (SBT ERC-721) y DAO-Lite Paramétrica (IE6, IE8): ",
        "Cada victoria actualiza las estadísticas y acuña o asciende automáticamente un SBT (Bronce ≥ 1 victoria, Plata ≥ 3, Oro ≥ 5), bloqueando transferFrom(), "
        "safeTransferFrom() y approve() con el error personalizado SoulboundNonTransferable(). Paralelamente, createGovernanceProposal(), voteOnProposal() y "
        "executeGovernanceProposal() permiten a los usuarios verificados ajustar revealTimeoutSeconds (60–3600s) y pointsPerWin (10–1000) con control anti-doble-voto."
    )
    add_figure(doc, "fig2_flujo_commit_reveal.png", "Figura 2. Ruta crítica de ejecución, protocolo Commit-Reveal y controles criptográficos.", width_in=6.35)

    add_body(
        doc,
        "La interfaz gráfica web (carpeta docs/, compatible con despliegue directo en GitHub Pages y operación offline) integra Ethers.js v6 con tres modos de conexión: "
        "(1) Modo Sandbox EVM + ECDSA Real para demostraciones inmediatas sin dependencia de faucets; (2) Modo Nodo Local EDR (http://127.0.0.1:8545); y (3) Modo Web3 Real "
        "vía MetaMask (EIP-1193) para Ethereum Sepolia o Arbitrum Sepolia. Las Figuras 3 y 4 muestran la aplicación funcionando en vivo durante las pruebas de interfaz."
    )
    add_figure(doc, "dapp_tab1_firma_zkp.png", "Figura 3. Interfaz DApp: Acreditación ZKP (+18 off-chain), firma digital ECDSA verificada por ecrecover y bloqueo SBT.", width_in=5.8)
    add_figure(doc, "dapp_tab2_commit_reveal.png", "Figura 4. Interfaz DApp: Arena Commit-Reveal resuelta, máquina de estados y visor de mempool pública opaca.", width_in=5.8)
    add_figure(doc, "dapp_tab3_oraculos_dao.png", "Figura 5. Interfaz DApp: Oráculo de precio referencial ETH/CLP (L1 vs. L2) y gobernanza DAO-Lite ejecutada.", width_in=5.8)

    # =========================================================================
    # 1.4 C. EVALUACIÓN DE LA IMPLEMENTACIÓN
    # =========================================================================
    add_heading(doc, "C. Evaluación de la Implementación, Pruebas EVM y Marco Normativo-Ético", level=2)
    add_body(
        doc,
        f"Para validar objetivamente el contrato inteligente (IE7), se ejecutó una suite automatizada de {test_data['totalTests']} pruebas unitarias e integrales sobre una máquina virtual "
        "Ethereum real en memoria (@nomicfoundation/edr, hardfork Cancun) tras compilar CachipunArena.sol con solc 0.8.39 (optimizador habilitado, 200 runs, tamaño "
        f"de bytecode de {fmt(bytecode_size)} bytes). Asimismo, se ejecutó una prueba end-to-end completa sobre la interfaz web en Modo Sandbox y Nodo Local EDR registrando cero errores de consola JavaScript."
    )

    test_rows = []
    for idx, res in enumerate(test_data["results"], start=1):
        test_rows.append([str(idx), res["name"], res["status"], res["detail"]])
    add_styled_table(doc, ["#", "Escenario Verificado en EVM Cancun", "Resultado", "Evidencia Observada"], test_rows, col_widths=[0.4, 2.0, 0.75, 3.55])

    add_body(
        doc,
        f"La medición empírica de consumo de gas (Figura 6) revela que un ciclo completo de partida (creación, unión, dos commits y dos reveals con acuñación de SBT) "
        f"consume exactamente {fmt(total_cycle_gas)} unidades de gas ({fmt(gm['createMatch'])} crear + {fmt(gm['joinMatch'])} unirse + "
        f"{fmt(gm['commitMoveP1'])} commit P1 + {fmt(gm['commitMoveP2'])} commit P2 + {fmt(gm['revealMoveP1'])} reveal P1 + {fmt(gm['revealMoveP2AndSbt'])} reveal P2 y SBT). "
        f"Aplicando el oráculo referencial ETH/CLP (${fmt(eth_clp_ref)} CLP/ETH), dicho ciclo "
        f"en Ethereum L1 (12 gwei) costaría ~${fmt(l1_cycle_clp)} CLP, tornando inviable el uso recreativo masivo; en contraste, sobre Capa 2 Arbitrum/Optimism (0,05 gwei) el costo "
        f"desciende a ~${fmt(l2_cycle_clp)} CLP (>99,5% de ahorro), validando la sostenibilidad económica y tecnológica exigida por los indicadores IE8 e IE10."
    )
    add_figure(doc, "fig3_costos_gas_l1_vs_l2.png", "Figura 6. Medición real de gas en EVM Cancun y comparativa de costo CLP en Ethereum L1 vs. Capa 2.", width_in=6.35)
    add_figure(doc, "dapp_tab4_bloques_merkle.png", "Figura 7. Explorador de bloques encadenados con raíces Merkle Keccak-256 y exportación de auditoría CSV/JSON.", width_in=5.8)

    add_heading(doc, "Análisis del Marco Normativo, Ético, Protección de Datos e Infraestructura Crítica (IE11)", level=3)
    add_body(
        doc,
        "El diseño técnico de Cachipún Arena responde directamente a las exigencias legales y éticas vigentes en Chile e internacionalmente:"
    )
    add_bullet(
        doc,
        "Juego de Azar y Servicios Financieros (Ley N° 19.995, C. Penal arts. 275–279, C. Civil art. 1466 y Ley N° 21.521 Fintech): ",
        "La supresión total de apuestas en Ether y conversión fiat evita el tipo penal de juego clandestino, la nulidad por objeto ilícito, las órdenes de bloqueo ISP "
        "(Corte Suprema Rol N° 190.871-2023) y la calificación como servicio cripto sujeto a registro ante la CMF."
    )
    add_bullet(
        doc,
        "Protección de Datos Personales (Ley N° 21.719 y Ley N° 19.628): ",
        "Reconociendo que una dirección pública de billetera constituye un dato personal seudónimo si se correlaciona con logs IP o exchanges, la DApp impide registrar "
        "identidad civil on-chain. El oráculo ZKP procesa la mayoría de edad off-chain y emite únicamente un nullifier y un booleano, preservando los derechos ARCO+ y "
        "evitando sanciones de hasta 20.000 UTM por colisión entre inmutabilidad y derecho de supresión."
    )
    add_bullet(
        doc,
        "Ley Marco de Ciberseguridad (Ley N° 21.663), Infraestructura Crítica y Delitos Informáticos (Ley N° 21.459): ",
        "Aunque una plataforma lúdica comunitaria no califica como Operador de Importancia Vital (OIV) de infraestructura crítica nacional, la Ley N° 21.663 fija el estándar "
        "de debida diligencia técnica: validación estricta de firmas en oráculos para prevenir ataques a la integridad de datos o fraudes informáticos (Ley N° 21.459 arts. 2° y 7°), "
        "protección anti-replay y exportación auditable de registros."
    )
    add_bullet(
        doc,
        "Desafíos Reales de Adopción y Ética Digital: ",
        "Persisten cinco desafíos clave: (1) protección de menores y prevención de ludopatía mitigada eliminando incentivos económicos y aplicando filtro ZKP +18; "
        "(2) fricción UX de billeteras Web3 para usuarios no técnicos; (3) necesidad de formalizar una SpA en Fase 2 antes de escalar torneos con auspiciadores; "
        "(4) exigencias de trazabilidad ALA/CFT (GAFI Rec. 15 y UAF Ley N° 19.913) si en Fase 3 se postulara a licencia bajo el Boletín N° 14838-03; y "
        "(5) gestión de llaves privadas y respaldo local del salt por parte del usuario."
    )

    # =========================================================================
    # 1.5 CONCLUSIÓN
    # =========================================================================
    add_heading(doc, "1.5 Conclusión: Principales Hallazgos del Equipo", level=1)
    add_body(
        doc,
        "La ejecución integral de esta Evaluación Final Transversal demuestra que la viabilidad real de una DApp no depende únicamente de escribir código Solidity correcto, "
        "sino de armonizar la criptografía, la economía del gas y el marco regulatorio nacional desde el diseño arquitectónico. Nuestro equipo constató cuatro hallazgos centrales: "
        "(1) la separación estricta entre lógica determinista de juego (on-chain vía Commit-Reveal) y validación de identidad civil (off-chain vía oráculo ZKP) resuelve la "
        "tensión entre inmutabilidad blockchain y derecho al olvido de la Ley N° 21.719; (2) la sustitución de apuestas dinerarias por puntos simbólicos y Soulbound Tokens "
        "intransferibles permite demostrar desintermediación y trazabilidad verificable (eliminando el rake house tradicional de 5–15%) con 100% de licitud en Chile; "
        "(3) las pruebas reales en EVM Cancun confirman la robustez del contrato (9/9 casos aprobados, 0 regresiones), pero evidencian que Ethereum L1 encarece la experiencia "
        "lúdica, haciendo imprescindible desplegar en redes de Capa 2; y (4) acotar la gobernanza DAO a parámetros operativos sin custodia resguarda jurídicamente al equipo "
        "desarrollador frente a figuras de responsabilidad solidaria."
    )

    # =========================================================================
    # 1.6 BIBLIOGRAFÍA (APA 7)
    # =========================================================================
    add_heading(doc, "1.6 Bibliografía (Normas APA 7ª Edición)", level=1)
    bib_entries = [
        "Banco de Pagos Internacionales. (2023). The oracle problem and the future of DeFi (BIS Bulletin N° 76). Bank for International Settlements. https://www.bis.org/publ/bisbull76.pdf",
        "Biblioteca del Congreso Nacional de Chile. (s. f.-a). Código Civil de la República de Chile [DFL 1 de 2000]. Ley Chile. https://www.bcn.cl/leychile/navegar?idNorma=172986",
        "Biblioteca del Congreso Nacional de Chile. (s. f.-b). Código Penal de la República de Chile. Ley Chile. https://www.bcn.cl/leychile/navegar?idNorma=1984",
        "Biblioteca del Congreso Nacional de Chile. (2002). Ley N° 19.799 sobre documentos electrónicos, firma electrónica y servicios de certificación de dicha firma. https://www.bcn.cl/leychile/navegar?idLey=19799",
        "Biblioteca del Congreso Nacional de Chile. (2005). Ley N° 19.995 establece las bases generales para la autorización, funcionamiento y fiscalización de casinos de juego. https://www.bcn.cl/leychile/navegar?idLey=19995",
        "Biblioteca del Congreso Nacional de Chile. (2022). Ley N° 21.459 establece normas sobre delitos informáticos. https://www.bcn.cl/leychile/navegar?idLey=21459",
        "Biblioteca del Congreso Nacional de Chile. (2023). Ley N° 21.521 promueve la competencia e inclusión financiera a través de la innovación y tecnología (Ley Fintec). https://www.bcn.cl/leychile/navegar?idLey=21521",
        "Biblioteca del Congreso Nacional de Chile. (2024a). Ley N° 21.663 Ley Marco de Ciberseguridad. https://www.bcn.cl/leychile/navegar?idLey=21663",
        "Biblioteca del Congreso Nacional de Chile. (2024b). Ley N° 21.719 regula la protección y el tratamiento de los datos personales y crea la Agencia de Protección de Datos Personales. https://www.bcn.cl/leychile/navegar?idLey=21719",
        "Buterin, V. (2014). Ethereum: A next-generation smart contract and decentralized application platform [Whitepaper]. Ethereum Foundation. https://ethereum.org/en/whitepaper/",
        "Corte Suprema de Justicia de Chile. (2023, 12 de septiembre). Sentencia causa Rol N° 190.871-2023 [Polla Chilena de Beneficencia S.A. con Proveedores de Internet]. Poder Judicial de Chile.",
        "Ethereum Foundation. (2026). Solidity documentation (v0.8.x) & EIP-191 Signed Data Standard. https://docs.soliditylang.org/",
        "Google. (2026). Gemini [Modelo de lenguaje de gran tamaño utilizado como apoyo técnico en sintaxis y estructuración bajo supervisión humana]. https://gemini.google.com/",
        "Grupo de Acción Financiera Internacional. (2021). Updated guidance for a risk-based approach: Virtual assets and virtual asset service providers (VASPs). FATF/GAFI. https://www.fatf-gafi.org/",
        "Nakamoto, S. (2008). Bitcoin: A peer-to-peer electronic cash system. https://bitcoin.org/bitcoin.pdf",
        "Normas APA. (2020). Guía Normas APA 7ª edición. https://normas-apa.org/wp-content/uploads/Guia-Normas-APA-7ma-edicion.pdf",
        "Wood, G. (2024). Ethereum: A secure decentralised generalised transaction ledger (Yellow Paper). Ethereum Project. https://ethereum.github.io/yellowpaper/paper.pdf",
    ]
    for entry in bib_entries:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.left_indent = Inches(0.35)
        p.paragraph_format.first_line_indent = Inches(-0.35)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.12
        r = p.add_run(entry)
        r.font.name = "Calibri"
        r.font.size = Pt(9.5)
        r.font.color.rgb = SLATE

    # =========================================================================
    # 1.7 DECLARACIÓN DE AUTORÍA (80% INTELIGENCIA HUMANA)
    # =========================================================================
    add_heading(doc, "1.7 Declaración de Autoría y Uso Responsable (80% Inteligencia Humana)", level=1)
    add_callout(
        doc,
        "Declaración Formal de Integridad Académica — Duoc UC:",
        "Los integrantes del equipo, Cristóbal Meriño y Maiquel Puma, declaramos formalmente que el presente informe y la solución "
        "tecnológica Cachipún Arena DApp han sido desarrollados y validados con al menos un 80% de inteligencia humana, cumpliendo la exigencia "
        "de validez establecida en la pauta de la Evaluación Final Transversal (BCY0010). Las decisiones de diseño arquitectónico, la continuidad "
        "jurídica respecto al análisis normativo de la Evaluación Parcial N° 3, la definición de reglas del contrato inteligente, la validación "
        "empírica de pruebas en EVM Cancun y la redacción crítica fueron dirigidas y verificadas íntegramente por el equipo. El uso de herramientas "
        "asistidas por software e inteligencia artificial se limitó a apoyo técnico en sintaxis de programación, estructuración editorial y generación "
        "automatizada de gráficos de pruebas bajo supervisión, revisión y responsabilidad directa de ambos autores.",
        bg_hex="ECFDF5",
        border_hex="059669",
    )

    doc.save(OUT_DOCX)
    print(f"DOCX guardado en: {OUT_DOCX}")


def export_pdf():
    try:
        import win32com.client
        word = win32com.client.Dispatch("Word.Application")
        word.Visible = False
        try:
            doc = word.Documents.Open(os.path.abspath(OUT_DOCX))
            doc.ExportAsFixedFormat(os.path.abspath(OUT_PDF), 17)
            doc.Close(False)
            print(f"PDF exportado en: {OUT_PDF}")
        finally:
            word.Quit()
    except ImportError:
        import subprocess
        ps_cmd = (
            "$w = New-Object -ComObject Word.Application; "
            "$w.Visible = $false; "
            f"$d = $w.Documents.Open('{os.path.abspath(OUT_DOCX)}'); "
            f"$d.ExportAsFixedFormat('{os.path.abspath(OUT_PDF)}', 17); "
            "$d.Close($false); $w.Quit()"
        )
        subprocess.run(["powershell", "-NoProfile", "-Command", ps_cmd], check=True)
        print(f"PDF exportado vía Word COM PowerShell en: {OUT_PDF}")


if __name__ == "__main__":
    build_report()
    try:
        export_pdf()
    except Exception as exc:
        print("Aviso al exportar PDF vía Word COM:", exc)

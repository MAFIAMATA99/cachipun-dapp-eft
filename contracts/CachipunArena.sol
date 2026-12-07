// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title CachipunArena
 * @author Cristóbal Meriño & Maiquel Puma (Duoc UC - BCY0010)
 * @notice DApp Cachipún en Modo Cumplimiento Normativo (Fase 1 - No Monetario):
 *         - Esquema criptográfico Commit-Reveal (Keccak-256 + salt) anti front-running en mempool.
 *         - Firma digital ECDSA obligatoria para aceptar Términos y Condiciones antes de jugar.
 *         - Oráculo de Identidad Off-Chain con atestación booleana ZKP (sin datos personales on-chain, Ley N° 21.719).
 *         - Oráculo VRF (aleatoriedad verificable tipo Chainlink VRF) para desempates en modo torneo.
 *         - Oráculo referencial ETH/CLP para transparencia del costo de gas (sin apuestas dinerarias, Ley N° 19.995).
 *         - Tokens de reputación intransferibles Soulbound Tokens (SBT ERC-721) + Gobernanza DAO-lite parametrizada.
 */
contract CachipunArena {
    // =========================================================================
    // TIPOS Y ENUMERACIONES
    // =========================================================================

    enum Move {
        None,
        Rock,     // 1: Piedra
        Paper,    // 2: Papel
        Scissors  // 3: Tijera
    }

    enum MatchStatus {
        WaitingForOpponent,
        Committing,
        Revealing,
        AwaitingVrfTieBreak,
        Resolved,
        CancelledByTimeout
    }

    enum SbtTier {
        None,
        Bronce, // >= 1 victoria
        Plata,  // >= 3 victorias
        Oro     // >= 5 victorias
    }

    struct PlayerProfile {
        bool registered;
        bool termsAccepted;
        bool zkpAdultVerified;
        bytes32 zkpNullifier;
        bytes32 termsSignedHash;
        bytes termsSignature;
        uint256 wins;
        uint256 losses;
        uint256 draws;
        uint256 reputationPoints;
        uint256 sbtTokenId;
        SbtTier sbtTier;
    }

    struct Match {
        uint256 id;
        address player1;
        address player2;
        uint256 pointsStake;
        bool useVrfTieBreaker;
        bytes32 commit1;
        bytes32 commit2;
        Move move1;
        Move move2;
        bool revealed1;
        bool revealed2;
        address winner;
        bool isDraw;
        MatchStatus status;
        uint256 createdAt;
        uint256 deadline;
        uint256 vrfRandomWord;
    }

    struct DaoProposal {
        uint256 id;
        address proposer;
        string description;
        uint256 proposedRevealTimeout;
        uint256 proposedPointsPerWin;
        uint256 votesFor;
        uint256 votesAgainst;
        uint256 deadline;
        bool executed;
    }

    // =========================================================================
    // ERRORES PERSONALIZADOS
    // =========================================================================

    error TermsNotAccepted();
    error ZkpAgeNotVerified();
    error NullifierAlreadyUsed();
    error InvalidSignature();
    error InvalidMove();
    error MatchNotFound();
    error InvalidMatchState();
    error NotMatchParticipant();
    error CannotPlayAgainstSelf();
    error AlreadyCommitted();
    error AlreadyRevealed();
    error CommitmentMismatch();
    error DeadlineNotReached();
    error TimeoutExpired();
    error ZeroNullifier();
    error NonExistentToken();
    error SoulboundNonTransferable();
    error ProposalNotFound();
    error ProposalAlreadyExecuted();
    error AlreadyVoted();
    error VotingClosed();
    error VotingStillActive();
    error ProposalNotApproved();
    error InvalidParameterRange();

    // =========================================================================
    // ESTADO DEL CONTRATO (DATOS ACTUALES)
    // =========================================================================

    string public constant APP_NAME = "Cachipun Arena Compliance DApp";
    string public constant TERMS_VERSION = "v1.0-CL-NonMonetary-Ley21719";
    string public constant TERMS_TEXT =
        "Acepto participar en Cachipun Arena en modo no monetario (puntos de reputacion y SBT intransferibles), sin apuestas en dinero real ni criptoactivos apreciables (Ley 19.995), y con verificacion ZKP off-chain sin almacenamiento de datos personales on-chain (Ley 21.719).";

    bytes32 public immutable TERMS_HASH;

    address public immutable admin;
    address public immutable zkpIdentityOracle;
    address public immutable vrfCoordinatorOracle;
    address public immutable priceFeedOracle;

    // Parámetros gobernables vía DAO-lite (acotados sin custodia financiera)
    uint256 public revealTimeoutSeconds = 300; // 5 minutos por defecto
    uint256 public pointsPerWin = 100;
    uint256 public constant DRAW_POINTS = 25;

    // Oráculo referencial ETH/CLP (CLP entero por ETH + nonce anti-replay)
    uint256 public referenceEthClpPrice = 2_850_000; // Valor referencial inicial: $2.850.000 CLP / ETH
    uint256 public priceFeedUpdatedAt;
    uint256 public priceFeedNonce;

    uint256 public totalMatches;
    uint256 public totalSbtsMinted;
    uint256 public totalProposals;

    mapping(address => PlayerProfile) private profiles;
    mapping(bytes32 => bool) public usedZkpNullifiers;
    mapping(uint256 => Match) private matches;
    mapping(uint256 => address) private sbtOwners;
    mapping(address => uint256) private sbtBalances;
    mapping(uint256 => DaoProposal) private proposals;
    mapping(uint256 => mapping(address => bool)) public hasVoted;

    // =========================================================================
    // EVENTOS DE AUDITORÍA ON-CHAIN (INCLUYE ERC-721 / ERC-5192)
    // =========================================================================

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Locked(uint256 tokenId);
    event ZkpAgeVerified(address indexed player, bytes32 indexed nullifierHash, bool isAdult);
    event TermsSigned(address indexed player, bytes32 indexed termsHash, bytes signature);
    event MatchCreated(uint256 indexed matchId, address indexed player1, uint256 pointsStake, bool useVrfTieBreaker);
    event MatchJoined(uint256 indexed matchId, address indexed player2);
    event MoveCommitted(uint256 indexed matchId, address indexed player, bytes32 commitHash);
    event MoveRevealed(uint256 indexed matchId, address indexed player, Move move);
    event VrfTieBreakRequested(uint256 indexed matchId);
    event MatchResolved(uint256 indexed matchId, address indexed winner, bool isDraw, string resolutionReason);
    event SbtMintedOrUpgraded(address indexed player, uint256 indexed tokenId, SbtTier newTier);
    event EthClpReferenceUpdated(uint256 ethClpPrice, uint256 nonce, uint256 timestamp);
    event ProposalCreated(uint256 indexed proposalId, address indexed proposer, string description);
    event ProposalVoted(uint256 indexed proposalId, address indexed voter, bool support);
    event ProposalExecuted(uint256 indexed proposalId, uint256 newRevealTimeout, uint256 newPointsPerWin);

    // =========================================================================
    // CONSTRUCTOR
    // =========================================================================

    constructor(address _zkpOracle, address _vrfOracle, address _priceOracle) {
        admin = msg.sender;
        zkpIdentityOracle = _zkpOracle == address(0) ? msg.sender : _zkpOracle;
        vrfCoordinatorOracle = _vrfOracle == address(0) ? msg.sender : _vrfOracle;
        priceFeedOracle = _priceOracle == address(0) ? msg.sender : _priceOracle;
        TERMS_HASH = keccak256(abi.encodePacked(TERMS_VERSION, "|", TERMS_TEXT));
        priceFeedUpdatedAt = block.timestamp;
    }

    // =========================================================================
    // MODIFICADORES
    // =========================================================================

    modifier onlyVerifiedParticipant() {
        PlayerProfile storage p = profiles[msg.sender];
        if (!p.termsAccepted) revert TermsNotAccepted();
        if (!p.zkpAdultVerified) revert ZkpAgeNotVerified();
        _;
    }

    // =========================================================================
    // 1. PARTICIPANTES, ORÁCULO ZKP OFF-CHAIN Y FIRMA DIGITAL DE TÉRMINOS
    // =========================================================================

    /**
     * @notice Registra una atestación booleana emitida por el Oráculo de Identidad ZKP off-chain.
     *         Cumple privacidad por diseño (Ley 21.719): no almacena RUT, nombre ni fecha de nacimiento.
     * @param player Dirección del jugador.
     * @param zkpNullifier Hash nulo criptográfico único que evita reutilización entre distintas billeteras.
     * @param isAdult Resultado booleano de mayoría de edad (+18).
     * @param oracleSignature Firma ECDSA del oráculo ZKP autorizando esta atestación.
     */
    function verifyAgeWithZkpOracle(
        address player,
        bytes32 zkpNullifier,
        bool isAdult,
        bytes calldata oracleSignature
    ) external {
        if (zkpNullifier == bytes32(0)) revert ZeroNullifier();
        if (!isAdult) revert ZkpAgeNotVerified();
        if (usedZkpNullifiers[zkpNullifier] && profiles[player].zkpNullifier != zkpNullifier) {
            revert NullifierAlreadyUsed();
        }

        bytes32 payloadHash = keccak256(
            abi.encodePacked("CACHIPUN_ZKP_ADULT", block.chainid, address(this), player, zkpNullifier, isAdult)
        );
        address recovered = _recoverEthSignedMessageSigner(payloadHash, oracleSignature);
        if (recovered != zkpIdentityOracle) revert InvalidSignature();

        usedZkpNullifiers[zkpNullifier] = true;
        PlayerProfile storage p = profiles[player];
        p.registered = true;
        p.zkpAdultVerified = true;
        p.zkpNullifier = zkpNullifier;

        emit ZkpAgeVerified(player, zkpNullifier, true);
    }

    /**
     * @notice Construye el digest contractual único que debe firmar el usuario para iniciar su participación.
     */
    function getTermsAgreementDigest(address player) public view returns (bytes32) {
        return keccak256(abi.encodePacked("CACHIPUN_TERMS", block.chainid, address(this), player, TERMS_HASH));
    }

    /**
     * @notice Verifica la firma digital ECDSA (Firma Electrónica Simple según Ley 19.799) sobre los Términos y Condiciones.
     * @param signature Firma ECDSA de 65 bytes generada por la wallet del participante sobre getTermsAgreementDigest(msg.sender).
     */
    function acceptTermsAndSign(bytes calldata signature) external {
        bytes32 digest = getTermsAgreementDigest(msg.sender);
        address signer = _recoverEthSignedMessageSigner(digest, signature);
        if (signer != msg.sender) revert InvalidSignature();

        PlayerProfile storage p = profiles[msg.sender];
        p.registered = true;
        p.termsAccepted = true;
        p.termsSignedHash = digest;
        p.termsSignature = signature;

        emit TermsSigned(msg.sender, digest, signature);
    }

    // =========================================================================
    // 2. FLUJO DE PARTIDA COMMIT-REVEAL Y RESOLUCIÓN DETERMINISTA
    // =========================================================================

    /**
     * @notice Crea una nueva partida no monetaria en la arena.
     * @param pointsStake Puntos de reputación simbólicos en disputa (sin valor pecuniario).
     * @param useVrfTieBreaker Activa desempate aleatorio verificable por Oráculo VRF si ambos eligen igual.
     */
    function createMatch(uint256 pointsStake, bool useVrfTieBreaker)
        external
        onlyVerifiedParticipant
        returns (uint256 matchId)
    {
        totalMatches += 1;
        matchId = totalMatches;

        Match storage m = matches[matchId];
        m.id = matchId;
        m.player1 = msg.sender;
        m.pointsStake = pointsStake;
        m.useVrfTieBreaker = useVrfTieBreaker;
        m.status = MatchStatus.WaitingForOpponent;
        m.createdAt = block.timestamp;
        m.deadline = block.timestamp + revealTimeoutSeconds;

        emit MatchCreated(matchId, msg.sender, pointsStake, useVrfTieBreaker);
    }

    /**
     * @notice Permite a un segundo participante verificado unirse a una partida abierta.
     */
    function joinMatch(uint256 matchId) external onlyVerifiedParticipant {
        Match storage m = matches[matchId];
        if (m.id == 0) revert MatchNotFound();
        if (m.status != MatchStatus.WaitingForOpponent) revert InvalidMatchState();
        if (m.player1 == msg.sender) revert CannotPlayAgainstSelf();

        m.player2 = msg.sender;
        m.status = MatchStatus.Committing;
        m.deadline = block.timestamp + revealTimeoutSeconds;

        emit MatchJoined(matchId, msg.sender);
    }

    /**
     * @notice Helper puro para calcular el compromiso criptográfico Keccak-256 fuera o dentro de la cadena.
     */
    function computeCommitment(Move move, bytes32 salt, address player) public pure returns (bytes32) {
        return keccak256(abi.encodePacked(uint8(move), salt, player));
    }

    /**
     * @notice Fase 1 (Commit): registra el hash sellado de la jugada para evitar front-running en la mempool.
     */
    function commitMove(uint256 matchId, bytes32 moveCommitment) external {
        Match storage m = matches[matchId];
        if (m.id == 0) revert MatchNotFound();
        if (m.status != MatchStatus.Committing) revert InvalidMatchState();
        if (block.timestamp > m.deadline) revert TimeoutExpired();

        if (msg.sender == m.player1) {
            if (m.commit1 != bytes32(0)) revert AlreadyCommitted();
            m.commit1 = moveCommitment;
        } else if (msg.sender == m.player2) {
            if (m.commit2 != bytes32(0)) revert AlreadyCommitted();
            m.commit2 = moveCommitment;
        } else {
            revert NotMatchParticipant();
        }

        emit MoveCommitted(matchId, msg.sender, moveCommitment);

        if (m.commit1 != bytes32(0) && m.commit2 != bytes32(0)) {
            m.status = MatchStatus.Revealing;
            m.deadline = block.timestamp + revealTimeoutSeconds;
        }
    }

    /**
     * @notice Fase 2 (Reveal): revela jugada + salt, verifica hash Keccak-256 y resuelve si ambos revelaron.
     */
    function revealMove(uint256 matchId, Move move, bytes32 salt) external {
        if (move != Move.Rock && move != Move.Paper && move != Move.Scissors) revert InvalidMove();

        Match storage m = matches[matchId];
        if (m.id == 0) revert MatchNotFound();
        if (m.status != MatchStatus.Revealing) revert InvalidMatchState();
        if (block.timestamp > m.deadline) revert TimeoutExpired();

        bytes32 expectedHash = computeCommitment(move, salt, msg.sender);

        if (msg.sender == m.player1) {
            if (m.revealed1) revert AlreadyRevealed();
            if (expectedHash != m.commit1) revert CommitmentMismatch();
            m.move1 = move;
            m.revealed1 = true;
        } else if (msg.sender == m.player2) {
            if (m.revealed2) revert AlreadyRevealed();
            if (expectedHash != m.commit2) revert CommitmentMismatch();
            m.move2 = move;
            m.revealed2 = true;
        } else {
            revert NotMatchParticipant();
        }

        emit MoveRevealed(matchId, msg.sender, move);

        if (m.revealed1 && m.revealed2) {
            _resolveMatch(m);
        }
    }

    /**
     * @notice Si un jugador abandona o retiene su revelación tras vencer el plazo, el rival honesto reclama la victoria;
     *         también permite cancelar lobbies sin oponente o resolver empate si el oráculo VRF expira.
     */
    function claimTimeoutWin(uint256 matchId) external {
        Match storage m = matches[matchId];
        if (m.id == 0) revert MatchNotFound();
        if (block.timestamp <= m.deadline) revert DeadlineNotReached();
        if (msg.sender != m.player1 && msg.sender != m.player2) revert NotMatchParticipant();

        if (m.status == MatchStatus.WaitingForOpponent) {
            m.status = MatchStatus.CancelledByTimeout;
            emit MatchResolved(m.id, address(0), false, "Partida cancelada por expiracion sin oponente");
            return;
        }

        if (m.status == MatchStatus.Committing) {
            if (m.commit1 != bytes32(0) && m.commit2 == bytes32(0) && msg.sender == m.player1) {
                _finalizeVictory(m, m.player1, "Timeout en fase Commit del Jugador 2");
                return;
            }
            if (m.commit2 != bytes32(0) && m.commit1 == bytes32(0) && msg.sender == m.player2) {
                _finalizeVictory(m, m.player2, "Timeout en fase Commit del Jugador 1");
                return;
            }
            m.status = MatchStatus.CancelledByTimeout;
            emit MatchResolved(m.id, address(0), false, "Partida cancelada por inactividad mutua");
            return;
        }

        if (m.status == MatchStatus.Revealing) {
            if (m.revealed1 && !m.revealed2 && msg.sender == m.player1) {
                _finalizeVictory(m, m.player1, "Timeout en fase Reveal del Jugador 2");
                return;
            }
            if (m.revealed2 && !m.revealed1 && msg.sender == m.player2) {
                _finalizeVictory(m, m.player2, "Timeout en fase Reveal del Jugador 1");
                return;
            }
            m.status = MatchStatus.CancelledByTimeout;
            emit MatchResolved(m.id, address(0), false, "Partida cancelada por falta de revelacion");
            return;
        }

        if (m.status == MatchStatus.AwaitingVrfTieBreak) {
            _resolveAsDraw(m, "Empate por timeout de oraculo VRF");
            return;
        }

        revert InvalidMatchState();
    }

    // =========================================================================
    // 3. ORÁCULO VRF (DESEMPATE DE TORNEO) Y ORÁCULO DE PRECIO ETH/CLP
    // =========================================================================

    /**
     * @notice Resuelve un empate pendiente cuando useVrfTieBreaker fue habilitado, usando aleatoriedad verificada del Oráculo VRF.
     */
    function fulfillVrfTieBreak(
        uint256 matchId,
        uint256 randomWord,
        bytes calldata vrfOracleSignature
    ) external {
        Match storage m = matches[matchId];
        if (m.id == 0) revert MatchNotFound();
        if (m.status != MatchStatus.AwaitingVrfTieBreak) revert InvalidMatchState();

        bytes32 digest = keccak256(
            abi.encodePacked("CACHIPUN_VRF", block.chainid, address(this), matchId, randomWord)
        );
        address recovered = _recoverEthSignedMessageSigner(digest, vrfOracleSignature);
        if (recovered != vrfCoordinatorOracle) revert InvalidSignature();

        m.vrfRandomWord = randomWord;
        address vrfWinner = (randomWord % 2 == 0) ? m.player1 : m.player2;
        _finalizeVictory(m, vrfWinner, "Desempate resuelto por Oraculo Chainlink VRF");
    }

    /**
     * @notice Actualiza la tasa referencial ETH/CLP enviada por el Oráculo de Precios (solo fines informativos de gas).
     *         Incluye priceFeedNonce en el digest firmado para evitar replay de precios antiguos.
     */
    function updateReferenceEthClpPrice(uint256 newEthClpPrice, bytes calldata priceOracleSignature) external {
        if (newEthClpPrice == 0) revert InvalidParameterRange();

        uint256 currentNonce = priceFeedNonce;
        bytes32 digest = keccak256(
            abi.encodePacked("CACHIPUN_ETH_CLP", block.chainid, address(this), currentNonce, newEthClpPrice)
        );
        address recovered = _recoverEthSignedMessageSigner(digest, priceOracleSignature);
        if (recovered != priceFeedOracle) revert InvalidSignature();

        priceFeedNonce = currentNonce + 1;
        referenceEthClpPrice = newEthClpPrice;
        priceFeedUpdatedAt = block.timestamp;
        emit EthClpReferenceUpdated(newEthClpPrice, currentNonce, block.timestamp);
    }

    /**
     * @notice Calcula el costo estimado de una transacción en pesos chilenos (CLP con 2 decimales = centavos de CLP).
     *         Ejemplo: retorna 4500 para $45,00 CLP.
     */
    function estimateGasCostInClpCents(uint256 gasUnits, uint256 gasPriceWei) external view returns (uint256) {
        return (gasUnits * gasPriceWei * referenceEthClpPrice * 100) / 1e18;
    }

    // =========================================================================
    // 4. SOULBOUND TOKENS (SBT ERC-721 / ERC-5192 INTRANSFERIBLE)
    // =========================================================================

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return
            interfaceId == 0x01ffc9a7 || // ERC-165
            interfaceId == 0x80ac58cd || // ERC-721
            interfaceId == 0x5b5e139f || // ERC-721Metadata
            interfaceId == 0xb45a3c0e;   // ERC-5192 Minimal Soulbound NFTs
    }

    function name() external pure returns (string memory) {
        return "Cachipun Arena Achievement SBT";
    }

    function symbol() external pure returns (string memory) {
        return "CACHISBT";
    }

    function balanceOf(address owner) external view returns (uint256) {
        return sbtBalances[owner];
    }

    function ownerOf(uint256 tokenId) external view returns (address) {
        address owner = sbtOwners[tokenId];
        if (owner == address(0)) revert NonExistentToken();
        return owner;
    }

    function tokenURI(uint256 tokenId) external view returns (string memory) {
        address owner = sbtOwners[tokenId];
        if (owner == address(0)) revert NonExistentToken();
        SbtTier tier = profiles[owner].sbtTier;
        if (tier == SbtTier.Oro) return "ipfs://cachipun-sbt/oro-campeon-l2.json";
        if (tier == SbtTier.Plata) return "ipfs://cachipun-sbt/plata-estratega.json";
        return "ipfs://cachipun-sbt/bronce-iniciado.json";
    }

    function locked(uint256 tokenId) external view returns (bool) {
        if (sbtOwners[tokenId] == address(0)) revert NonExistentToken();
        return true;
    }

    function getApproved(uint256 tokenId) external view returns (address) {
        if (sbtOwners[tokenId] == address(0)) revert NonExistentToken();
        return address(0);
    }

    function isApprovedForAll(address, address) external pure returns (bool) {
        return false;
    }

    /// @dev Bloqueo estricto de transferencia para impedir especulación financiera (Soulbound Token).
    function transferFrom(address, address, uint256) external pure {
        revert SoulboundNonTransferable();
    }

    function safeTransferFrom(address, address, uint256) external pure {
        revert SoulboundNonTransferable();
    }

    function safeTransferFrom(address, address, uint256, bytes calldata) external pure {
        revert SoulboundNonTransferable();
    }

    function approve(address, uint256) external pure {
        revert SoulboundNonTransferable();
    }

    function setApprovalForAll(address, bool) external pure {
        revert SoulboundNonTransferable();
    }

    // =========================================================================
    // 5. GOBERNANZA DAO-LITE ACOTADA A PARÁMETROS OPERATIVOS
    // =========================================================================

    function createGovernanceProposal(
        string calldata description,
        uint256 proposedRevealTimeout,
        uint256 proposedPointsPerWin
    ) external onlyVerifiedParticipant returns (uint256 proposalId) {
        if (proposedRevealTimeout < 60 || proposedRevealTimeout > 3600) revert InvalidParameterRange();
        if (proposedPointsPerWin < 10 || proposedPointsPerWin > 1000) revert InvalidParameterRange();

        totalProposals += 1;
        proposalId = totalProposals;

        DaoProposal storage prop = proposals[proposalId];
        prop.id = proposalId;
        prop.proposer = msg.sender;
        prop.description = description;
        prop.proposedRevealTimeout = proposedRevealTimeout;
        prop.proposedPointsPerWin = proposedPointsPerWin;
        prop.deadline = block.timestamp + 1 days;

        emit ProposalCreated(proposalId, msg.sender, description);
    }

    function voteOnProposal(uint256 proposalId, bool support) external onlyVerifiedParticipant {
        DaoProposal storage prop = proposals[proposalId];
        if (prop.id == 0) revert ProposalNotFound();
        if (block.timestamp > prop.deadline) revert VotingClosed();
        if (hasVoted[proposalId][msg.sender]) revert AlreadyVoted();

        hasVoted[proposalId][msg.sender] = true;
        if (support) {
            prop.votesFor += 1;
        } else {
            prop.votesAgainst += 1;
        }

        emit ProposalVoted(proposalId, msg.sender, support);
    }

    function executeGovernanceProposal(uint256 proposalId) external {
        DaoProposal storage prop = proposals[proposalId];
        if (prop.id == 0) revert ProposalNotFound();
        if (prop.executed) revert ProposalAlreadyExecuted();
        // Permite ejecución inmediata si alcanza mayoría con quórum >= 2 o tras cierre de ventana
        if (block.timestamp <= prop.deadline && prop.votesFor < 2) revert VotingStillActive();
        if (prop.votesFor <= prop.votesAgainst) revert ProposalNotApproved();

        prop.executed = true;
        revealTimeoutSeconds = prop.proposedRevealTimeout;
        pointsPerWin = prop.proposedPointsPerWin;

        emit ProposalExecuted(proposalId, revealTimeoutSeconds, pointsPerWin);
    }

    // =========================================================================
    // 6. LECTURA DE ESTADO ACTUAL (VISTAS)
    // =========================================================================

    function getMatch(uint256 matchId) external view returns (Match memory) {
        if (matches[matchId].id == 0) revert MatchNotFound();
        return matches[matchId];
    }

    function getPlayerProfile(address player) external view returns (PlayerProfile memory) {
        return profiles[player];
    }

    function getProposal(uint256 proposalId) external view returns (DaoProposal memory) {
        if (proposals[proposalId].id == 0) revert ProposalNotFound();
        return proposals[proposalId];
    }

    function getSystemState()
        external
        view
        returns (
            uint256 _totalMatches,
            uint256 _totalSbtsMinted,
            uint256 _totalProposals,
            uint256 _revealTimeoutSeconds,
            uint256 _pointsPerWin,
            uint256 _referenceEthClpPrice,
            bytes32 _termsHash
        )
    {
        return (
            totalMatches,
            totalSbtsMinted,
            totalProposals,
            revealTimeoutSeconds,
            pointsPerWin,
            referenceEthClpPrice,
            TERMS_HASH
        );
    }

    // =========================================================================
    // HELPERS INTERNOS
    // =========================================================================

    function _resolveMatch(Match storage m) internal {
        if (m.move1 == m.move2) {
            if (m.useVrfTieBreaker) {
                m.status = MatchStatus.AwaitingVrfTieBreak;
                m.deadline = block.timestamp + revealTimeoutSeconds;
                emit VrfTieBreakRequested(m.id);
                return;
            }
            _resolveAsDraw(m, "Empate determinista en Commit-Reveal");
            return;
        }

        bool p1Wins =
            (m.move1 == Move.Rock && m.move2 == Move.Scissors) ||
            (m.move1 == Move.Paper && m.move2 == Move.Rock) ||
            (m.move1 == Move.Scissors && m.move2 == Move.Paper);

        address winner = p1Wins ? m.player1 : m.player2;
        _finalizeVictory(m, winner, "Resolucion determinista Commit-Reveal");
    }

    function _resolveAsDraw(Match storage m, string memory reason) internal {
        m.status = MatchStatus.Resolved;
        m.isDraw = true;
        profiles[m.player1].draws += 1;
        profiles[m.player2].draws += 1;
        profiles[m.player1].reputationPoints += DRAW_POINTS;
        profiles[m.player2].reputationPoints += DRAW_POINTS;
        emit MatchResolved(m.id, address(0), true, reason);
    }

    function _finalizeVictory(Match storage m, address winner, string memory reason) internal {
        address loser = (winner == m.player1) ? m.player2 : m.player1;
        m.winner = winner;
        m.status = MatchStatus.Resolved;

        uint256 reward = pointsPerWin + m.pointsStake;
        profiles[winner].wins += 1;
        profiles[winner].reputationPoints += reward;
        profiles[loser].losses += 1;

        _mintOrUpgradeSbt(winner);
        emit MatchResolved(m.id, winner, false, reason);
    }

    function _mintOrUpgradeSbt(address player) internal {
        PlayerProfile storage p = profiles[player];
        SbtTier targetTier = SbtTier.None;
        if (p.wins >= 5) {
            targetTier = SbtTier.Oro;
        } else if (p.wins >= 3) {
            targetTier = SbtTier.Plata;
        } else if (p.wins >= 1) {
            targetTier = SbtTier.Bronce;
        }

        if (targetTier == SbtTier.None) return;

        if (p.sbtTokenId == 0) {
            totalSbtsMinted += 1;
            uint256 newTokenId = totalSbtsMinted;
            p.sbtTokenId = newTokenId;
            p.sbtTier = targetTier;
            sbtOwners[newTokenId] = player;
            sbtBalances[player] = 1;
            emit Transfer(address(0), player, newTokenId);
            emit Locked(newTokenId);
            emit SbtMintedOrUpgraded(player, newTokenId, targetTier);
        } else if (uint8(targetTier) > uint8(p.sbtTier)) {
            p.sbtTier = targetTier;
            emit SbtMintedOrUpgraded(player, p.sbtTokenId, targetTier);
        }
    }

    function _recoverEthSignedMessageSigner(bytes32 messageHash, bytes memory signature) internal pure returns (address) {
        if (signature.length != 65) return address(0);
        bytes32 ethSignedMessageHash = keccak256(
            abi.encodePacked("\x19Ethereum Signed Message:\n32", messageHash)
        );

        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := mload(add(signature, 32))
            s := mload(add(signature, 64))
            v := byte(0, mload(add(signature, 96)))
        }
        if (v < 27) v += 27;
        if (v != 27 && v != 28) return address(0);

        return ecrecover(ethSignedMessageHash, v, r, s);
    }
}

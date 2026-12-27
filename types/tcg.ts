export type CardRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type CardType = 'character' | 'building';

export type PackType = 'free' | 'standard' | 'elite' | 'cosmic' | 'buildings';

export interface MarvelCard {
    id: number;
    name: string;
    full_name: string | null;
    image_url: string;
    alignment: string;
    intelligence: number;
    strength: number;
    speed: number;
    durability: number;
    power: number;
    combat: number;
    rarity: CardRarity;
    card_type?: CardType;
}

export interface UserCardEntry {
    id: string;
    user_id: string;
    card_id: number;
    quantity: number;
    obtained_at: string;
    card: MarvelCard;
}

export interface PlayerProfile {
    id: string;
    username: string;
    credits: number;
    last_free_pack: string | null;
    created_at: string;
}

export interface OpenedCardResult {
    card: MarvelCard;
    quantity: number;
    isNew: boolean;
}

export interface OpenPackResponse {
    packType: PackType;
    cards: OpenedCardResult[];
    credits: number;
    lastFreePack: string | null;
}

export type TradeStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

export interface TradeOffer {
    id: string;
    senderId: string;
    senderUsername: string;
    /** `null` pour une annonce ouverte sur le Marché Global, sinon l'ID du joueur ciblé */
    receiverId: string | null;
    receiverUsername: string | null;
    offeredCardIds: number[];
    requestedCardIds: number[];
    message: string | null;
    status: TradeStatus;
    createdAt: string;
    resolvedAt: string | null;
    acceptedById: string | null;
    acceptedByUsername: string | null;
}

export interface EnrichedTradeOffer extends TradeOffer {
    offeredCards: MarvelCard[];
    requestedCards: MarvelCard[];
    canViewerAccept: boolean;
    missingRequestedCardIdsForViewer: number[];
}

export interface PublicPlayerInventoryItem {
    cardId: number;
    quantity: number;
}

export type ProfileBannerThemeId =
    | 'marvel'
    | 'asgard'
    | 'stark'
    | 'wakanda'
    | 'cosmic'
    | 'spider'
    | 'xmen'
    | 'hydra';

export interface ProfileCustomization {
    avatarCardId: number | null;
    bio: string;
    bannerTheme: ProfileBannerThemeId;
    agentTitle: string | null;
}

export interface PublicPlayerSummary {
    id: string;
    username: string;
    createdAt: string;
    isSelf: boolean;
    uniqueCount: number;
    totalCards: number;
    duplicateCount: number;
    rarityCounts: Record<CardRarity, number>;
    showcaseCards: MarvelCard[];
    /** Nombre de cartes que ce joueur possède en doublon (qté >= 2) et que le visiteur ne possède pas */
    usefulDuplicatesForViewer: number;
    /** Nombre de vitrines publiques créées par ce joueur */
    showcaseCount?: number;
    /** Personnalisation publique du profil */
    avatarCardId?: number | null;
    bio?: string;
    bannerTheme?: ProfileBannerThemeId;
    agentTitle?: string | null;
}

export interface PublicPlayerDetail extends PublicPlayerSummary {
    inventory: PublicPlayerInventoryItem[];
    showcases?: PlayerShowcase[];
}

// ============================================================================
// Arène Tactique Marvel (5 Tours Simultanés sur 3 Lieux • Style Marvel Snap)
// ============================================================================

export type AlignmentCamp = 'good' | 'bad' | 'neutral';

/** Les 2 seuls camps jouables en escouade (les cartes `neutral` servent de mercenaires 0..2) */
export type PlayableCamp = 'good' | 'bad';

export type StatKey =
    | 'intelligence'
    | 'strength'
    | 'speed'
    | 'durability'
    | 'power'
    | 'combat';

export type RevealPowerId =
    | 'cogneur'
    | 'tacticien'
    | 'vitesse'
    | 'cosmique'
    | 'colosse';

export type LocationId =
    | 'avengers_tower'
    | 'asteroid_m_latveria'
    | 'dark_dimension'
    | 'danger_room'
    | 'baxter_building'
    | 'the_raft'
    | 'sanctum_sanctorum'
    | 'wakanda'
    | 'asgard'
    | 'sakaar'
    | 'knowhere';

export type SynergyId =
    | 'original_avengers'
    | 'fantastic_four'
    | 'sinister_six'
    | 'x_men'
    | 'guardians_of_galaxy'
    | 'symbiotes'
    | 'thunderbolts';

export interface ActiveSquadSynergy {
    id: SynergyId;
    name: string;
    tagline: string;
    accentColor: string;
    matchedCount: number;
    matchedCardIds: number[];
}

export interface ArenaDeck {
    id: string;
    userId: string;
    username: string;
    name: string;
    camp: PlayableCamp;
    /** Exactement 6 cartes uniques de la collection (max 2 cartes de 85+ OVR) */
    cardIds: number[];
    averageOvr: number;
    updatedAt: string;
}

export type AIDifficulty = 'recruit' | 'veteran' | 'omega';

export type MatchSideKey = 'playerA' | 'playerB';

export interface ConquestHandCard {
    instanceId: string;
    card: MarvelCard;
    ovr: number;
    revealPower: RevealPowerId;
}

export interface StagedPlacement {
    instanceId: string;
    card: MarvelCard;
    ovr: number;
    revealPower: RevealPowerId;
    locationIndex: 0 | 1 | 2;
}

export interface ConquestBoardCard {
    instanceId: string;
    card: MarvelCard;
    ovr: number;
    revealPower: RevealPowerId;
    revealedTurn: number;
    locationCardBonus: number;
    colosseBonus: number;
    debuffPenalty: number;
    effectivePower: number;
    speedTriggerTurn: number | null;
    hasMovedViaSpeed: boolean;
    movedFromLocationIndex: number | null;
}

export interface LocationSynergyBadge {
    id: SynergyId;
    name: string;
    accentColor: string;
    matchedCount: number;
    matchedCardIds: number[];
    nullified: boolean;
}

export interface ConquestLocationState {
    index: 0 | 1 | 2;
    locationId: LocationId;
    playerACards: ConquestBoardCard[];
    playerBCards: ConquestBoardCard[];
    playerAScore: number;
    playerBScore: number;
    playerASynergies: LocationSynergyBadge[];
    playerBSynergies: LocationSynergyBadge[];
    playerASynergyBonus: number;
    playerBSynergyBonus: number;
    playerABaxterBonus: number;
    playerBBaxterBonus: number;
    playerALocationFlatBonus: number;
    playerBLocationFlatBonus: number;
    nullifyPlayerASynergyTurn: number | null;
    nullifyPlayerBSynergyTurn: number | null;
}

export interface ConquestPlayerSide {
    playerId: string;
    username: string;
    camp: PlayableCamp;
    hand: ConquestHandCard[];
    staged: StagedPlacement[];
    stagedCountByLocation: [number, number, number];
    lockedTurn: number | null;
}

export interface ConquestLogEntry {
    id: string;
    turn: number;
    side: MatchSideKey | 'neutral';
    actorUsername: string;
    type: 'reveal' | 'power' | 'synergy' | 'location' | 'move' | 'system';
    locationIndex?: 0 | 1 | 2;
    summary: string;
}

export interface ConquestMatchState {
    id: string;
    roomCode: string;
    isPublicRoom: boolean;
    mode: 'ai' | 'pvp';
    aiDifficulty: AIDifficulty;
    status: 'waiting_opponent' | 'in_progress' | 'finished';
    turn: number;
    lastResolvedTurn: number;
    locations: [
        ConquestLocationState,
        ConquestLocationState,
        ConquestLocationState,
    ];
    playerA: ConquestPlayerSide;
    playerB: ConquestPlayerSide | null;
    winner: MatchSideKey | 'draw' | null;
    winReason: string | null;
    logs: ConquestLogEntry[];
    createdAt: string;
    updatedAt: string;
}

export interface OpenChallengeRoomSummary {
    id: string;
    roomCode: string;
    hostId: string;
    hostUsername: string;
    hostCamp: PlayableCamp;
    createdAt: string;
}

// ============================================================================
// Studio Vitrine — Expositions personnalisées de cartes Marvel par joueur
// ============================================================================

export type ShowcaseLayoutId =
    | 'podium'
    | 'vedette'
    | 'frise'
    | 'equipe'
    | 'duel'
    | 'grille'
    | 'trilogie'
    | 'pyramide'
    | 'alliance'
    | 'panoramique';

export type ShowcaseThemeId =
    | 'marvel'
    | 'stark'
    | 'wakanda'
    | 'asgard'
    | 'cosmic'
    | 'spider'
    | 'xmen'
    | 'hydra';

export type ShowcaseFrameStyle = 'comics' | 'neon' | 'gold' | 'minimal';

export interface PlayerShowcase {
    id: string;
    userId: string;
    title: string;
    subtitle: string;
    layout: ShowcaseLayoutId;
    theme: ShowcaseThemeId;
    /** Style de cadre visuel de la vitrine */
    frameStyle?: ShowcaseFrameStyle;
    /** Afficher la barre de statistiques (OVR moyen, badges) */
    showStats?: boolean;
    /** Visible sur le profil public (true par défaut) */
    isPublic?: boolean;
    /** Liste ordonnée des card_id exposés (1er, 2e, 3e / Leader + escouade / etc.) */
    cardIds: number[];
    orderIndex: number;
    createdAt: string;
    updatedAt: string;
}
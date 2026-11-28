export type CardRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type PackType = 'free' | 'standard' | 'elite';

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
}

export interface PublicPlayerDetail extends PublicPlayerSummary {
    inventory: PublicPlayerInventoryItem[];
}

// ============================================================================
// Arène de Combat 3v3, Deckbuilder & Système d'Ententes
// ============================================================================

export type AlignmentCamp = 'good' | 'bad' | 'neutral';

export type StatKey =
    | 'intelligence'
    | 'strength'
    | 'speed'
    | 'durability'
    | 'power'
    | 'combat';

export type SynergyId =
    | 'original_avengers'
    | 'fantastic_four'
    | 'sinister_six'
    | 'x_men'
    | 'guardians_of_galaxy'
    | 'symbiotes'
    | 'thunderbolts';

export type SynergyBonusPct = Partial<Record<StatKey, number>>;

export interface ActiveSynergy {
    id: SynergyId;
    name: string;
    tagline: string;
    tierLabel: string;
    accentColor: string;
    matchedCount: number;
    minRequired: number;
    matchedCardIds: number[];
    bonusesPct: SynergyBonusPct;
}

export interface ArenaDeck {
    id: string;
    userId: string;
    username: string;
    name: string;
    camp: AlignmentCamp;
    /** Exactement 6 cartes distinctes dont la somme OVR de base <= 450 */
    cardIds: number[];
    /** Les 3 cartes titulaires par défaut parmi les 6 */
    starterCardIds: number[];
    totalOvr: number;
    updatedAt: string;
}

export type AIDifficulty = 'recruit' | 'veteran' | 'omega';

export type BattleActionType = 'physical' | 'power' | 'defend' | 'relay';

export interface BattleActionCommand {
    type: BattleActionType;
    /** Index (0..2) du combattant titulaire vers lequel relayer si `type === 'relay'` */
    targetFighterIndex?: number;
}

export interface BattleFighterState {
    card: MarvelCard;
    baseStats: Record<StatKey, number>;
    effectiveStats: Record<StatKey, number>;
    synergyIds: SynergyId[];
    maxHp: number;
    currentHp: number;
    isKO: boolean;
    /** Réduction de dégâts active sur le tour en cours (ex: 0.5 pour 50 %) */
    damageReductionRatio: number;
    stanceLabel: string | null;
    totalDamageDealt: number;
}

export interface BattleSideState {
    playerId: string;
    username: string;
    camp: AlignmentCamp;
    deckCards: MarvelCard[];
    fighters: BattleFighterState[];
    activeIndex: number;
    energy: number;
    maxEnergy: number;
    activeSynergies: ActiveSynergy[];
}

export interface BattleLogEntry {
    id: string;
    turn: number;
    actorSide: 'playerA' | 'playerB';
    actorUsername: string;
    fighterName: string;
    actionType: BattleActionType;
    damageDealt?: number;
    healedHp?: number;
    isCrit?: boolean;
    armorPierced?: boolean;
    mitigated?: boolean;
    koTargetName?: string;
    summary: string;
}

export type BattleMatchStatus =
    | 'waiting_opponent'
    | 'selecting_starters'
    | 'in_progress'
    | 'finished';

export interface BattleMatchState {
    id: string;
    mode: 'ai' | 'pvp';
    aiDifficulty?: AIDifficulty;
    status: BattleMatchStatus;
    turn: number;
    maxTurns: number;
    playerA: BattleSideState;
    playerB: BattleSideState;
    /** Actions soumises pour le tour courant en mode PvP synchrone/asynchrone */
    pendingActions?: {
        playerA?: BattleActionCommand;
        playerB?: BattleActionCommand;
    };
    winnerSide: 'playerA' | 'playerB' | 'draw' | null;
    logs: BattleLogEntry[];
    createdAt: string;
    updatedAt: string;
}
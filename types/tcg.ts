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
// Arène Battleworld (Mode Hearthstone Simplifié : 12 Cartes, 25 PV, 5 Mots-Clés)
// ============================================================================

export type AlignmentCamp = 'good' | 'bad' | 'neutral';

export type StatKey =
    | 'intelligence'
    | 'strength'
    | 'speed'
    | 'durability'
    | 'power'
    | 'combat';

export type BattleKeyword =
    | 'rempart'
    | 'celerite'
    | 'deflagration'
    | 'stratege'
    | 'armure';

export type SynergyId =
    | 'original_avengers'
    | 'fantastic_four'
    | 'sinister_six'
    | 'x_men'
    | 'guardians_of_galaxy'
    | 'symbiotes'
    | 'thunderbolts';

export interface BattleCardProfile {
    cardId: number;
    ovr: number;
    /** Coût d'Énergie de 1 à 9 calculé depuis l'OVR */
    cost: number;
    /** Attaque de base de 1 à 10 calculée via strength / power / combat */
    atk: number;
    /** PV de base de 1 à 10 calculés via durability / intelligence */
    hp: number;
    /** Mot-clé signature déterminé par la statistique dominante */
    keyword: BattleKeyword;
    /** Valeur de dégâts (1 ou 2) lorsque le mot-clé est Déflagration */
    deflagrationDamage: number;
}

export interface ActiveBoardSynergy {
    id: SynergyId;
    name: string;
    tagline: string;
    tierLabel: string;
    accentColor: string;
    /** Nombre de membres de cette équipe actuellement en vie sur ce côté du plateau (ou présents dans le deck) */
    matchedCount: number;
    minRequired: number;
    matchedCardIds: number[];
    atkBonus: number;
    hpBonus: number;
}

export interface ArenaDeck {
    id: string;
    userId: string;
    username: string;
    name: string;
    camp: AlignmentCamp;
    /** Exactement 12 IDs de cartes (max 2 copies d'une carte possédée en >= 2 exemplaires) */
    cardIds: number[];
    averageCost: number;
    updatedAt: string;
}

export type AIDifficulty = 'recruit' | 'veteran' | 'omega';

export interface HandCardInstance {
    instanceId: string;
    card: MarvelCard;
    stats: BattleCardProfile;
}

export interface BoardMinion {
    instanceId: string;
    card: MarvelCard;
    baseCost: number;
    baseAtk: number;
    baseHp: number;
    /** Bonus d'ATK accordé en temps réel par les Synergies de plateau actives */
    auraAtkBonus: number;
    /** Bonus de PV accordé en temps réel par les Synergies de plateau actives */
    auraHpBonus: number;
    effectiveAtk: number;
    maxHp: number;
    currentHp: number;
    keyword: BattleKeyword;
    deflagrationDamage: number;
    /** Vrai si le bouclier Armure (bloque le 1er coup) est encore intact */
    hasArmor: boolean;
    /** Vrai si la carte peut attaquer pendant ce tour (halo vert) */
    canAttack: boolean;
    attacksMadeThisTurn: number;
    synergyIds: SynergyId[];
}

export interface HearthstonePlayerSide {
    playerId: string;
    username: string;
    camp: AlignmentCamp;
    heroHp: number;
    maxHeroHp: number;
    energy: number;
    maxEnergy: number;
    deck: HandCardInstance[];
    hand: HandCardInstance[];
    board: BoardMinion[];
    fatigueCounter: number;
    activeSynergies: ActiveBoardSynergy[];
}

export interface HearthstoneLogEntry {
    id: string;
    turn: number;
    side: 'player' | 'opponent';
    actorUsername: string;
    type: 'play' | 'attack' | 'keyword' | 'synergy' | 'turn' | 'fatigue';
    summary: string;
}

export interface HearthstoneMatchState {
    id: string;
    mode: 'ai' | 'pvp';
    aiDifficulty: AIDifficulty;
    status: 'in_progress' | 'finished';
    turn: number;
    activeSide: 'player' | 'opponent';
    player: HearthstonePlayerSide;
    opponent: HearthstonePlayerSide;
    winner: 'player' | 'opponent' | 'draw' | null;
    logs: HearthstoneLogEntry[];
    createdAt: string;
    updatedAt: string;
}
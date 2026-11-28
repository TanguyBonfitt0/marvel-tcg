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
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
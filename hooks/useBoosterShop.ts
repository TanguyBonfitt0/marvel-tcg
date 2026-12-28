'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import {
    getCatalogBuildingsCached,
    getCatalogBuildingsMemorySnapshot,
    getCatalogCardsCached,
    getCatalogCardsMemorySnapshot,
    getShopSessionSnapshot,
    setShopSessionCache,
} from '@/lib/client-cache';
import { remapDuplicateCardId } from '@/lib/legacy-card-map';
import {
    MARVEL_CATALOG,
    MARVEL_CATALOG_COUNT,
    normalizeBuildingCard,
    normalizeMarvelCard,
} from '@/lib/marvel-catalog';
import {
    BUILDINGS_PACK_COMING_SOON,
    consumeFreePackCharge,
    drawCardsFromPool,
    getEligibleCardsForPack,
    getFreePackStackState,
    PACK_DEFINITIONS,
} from '@/services/tcg-config';
import {
    MarvelCard as MarvelCardType,
    OpenedCardResult,
    PackType,
    PlayerProfile,
} from '@/types/tcg';

export function useBoosterShop() {
    const router = useRouter();
    const supabaseReady = isSupabaseConfigured();

    const initialSession = supabaseReady ? getShopSessionSnapshot() : null;
    const initialCatalog = supabaseReady ? getCatalogCardsMemorySnapshot() : null;
    const initialBuildings = supabaseReady
        ? getCatalogBuildingsMemorySnapshot()
        : null;

    const [profile, setProfile] = useState<PlayerProfile | null>(
        () => initialSession?.profile ?? null
    );
    const [liveCatalogCards, setLiveCatalogCards] = useState<MarvelCardType[]>(
        () => initialCatalog ?? MARVEL_CATALOG
    );
    const [liveBuildingCards, setLiveBuildingCards] = useState<
        MarvelCardType[]
    >(() => initialBuildings ?? []);
    const [totalCatalogCount, setTotalCatalogCount] = useState<number>(() =>
        supabaseReady
            ? initialCatalog?.length ?? 0
            : MARVEL_CATALOG_COUNT
    );
    const [ownedUniqueCount, setOwnedUniqueCount] = useState<number>(
        () => initialSession?.ownedUniqueCount ?? 0
    );
    const [loadingInit, setLoadingInit] = useState<boolean>(
        supabaseReady && (!initialSession || initialBuildings === null)
    );

    const [openingPack, setOpeningPack] = useState<PackType | null>(null);
    const [ceremonyPack, setCeremonyPack] = useState<PackType | null>(null);
    const [ceremonyPackCount, setCeremonyPackCount] = useState<number>(1);
    const [ceremonyDemo, setCeremonyDemo] = useState(false);
    const [ceremonySession, setCeremonySession] = useState(0);
    const [isCeremonyOpen, setIsCeremonyOpen] = useState(false);

    const [openedCards, setOpenedCards] = useState<OpenedCardResult[]>([]);
    const [inspectedCard, setInspectedCard] = useState<{
        card: MarvelCardType;
        quantity: number;
    } | null>(null);
    const [bannerMsg, setBannerMsg] = useState<{
        type: 'error' | 'info';
        text: string;
    } | null>(null);
    const [nowMs, setNowMs] = useState<number>(() => Date.now());
    const [demoLastFreePack, setDemoLastFreePack] = useState<string | null>(
        null
    );

    const activeLastFreePack = profile
        ? profile.last_free_pack
        : demoLastFreePack;
    const freeStackState = getFreePackStackState(activeLastFreePack, nowMs);

    const buildingCatalogCount = liveBuildingCards.length;
    const characterCatalogCount = liveCatalogCards.length;

    useEffect(() => {
        if (!supabaseReady) return;
        const cachedSession = getShopSessionSnapshot();
        const cachedCatalogMem = getCatalogCardsMemorySnapshot();
        const cachedBuildingsMem = getCatalogBuildingsMemorySnapshot();
        if (cachedSession && cachedCatalogMem && cachedBuildingsMem !== null) {
            return;
        }

        let cancelled = false;
        const supabase = createClient();

        async function fetchInitial() {
            try {
                const [cachedCatalog, cachedBuildings, authResult] =
                    await Promise.all([
                        getCatalogCardsCached(),
                        getCatalogBuildingsCached(),
                        supabase.auth.getUser(),
                    ]);

                let loadedCards: MarvelCardType[] = cachedCatalog ?? [];
                const loadedBuildings: MarvelCardType[] = cachedBuildings ?? [];
                const user = authResult.data?.user ?? null;

                const userBundlePromise = user
                    ? Promise.all([
                          supabase
                              .from('profiles')
                              .select('*')
                              .eq('id', user.id)
                              .single(),
                          supabase
                              .from('user_cards')
                              .select('card_id')
                              .eq('user_id', user.id)
                              .gt('quantity', 0)
                              .range(0, 4999),
                      ])
                    : null;

                if (loadedCards.length === 0) {
                    const { data: directCards } = await supabase
                        .from('cards')
                        .select('*')
                        .order('id', { ascending: true })
                        .range(0, 4999);

                    if (directCards && directCards.length > 0) {
                        loadedCards = (directCards as MarvelCardType[]).map(
                            (c) => normalizeMarvelCard(c, 'character')
                        );
                    } else {
                        await fetch('/api/sync-catalog', {
                            method: 'POST',
                        }).catch(() => undefined);
                    }
                }

                if (cancelled) return;

                setLiveBuildingCards(loadedBuildings);
                if (loadedCards.length > 0) {
                    setLiveCatalogCards(loadedCards);
                    setTotalCatalogCount(loadedCards.length);
                } else {
                    setTotalCatalogCount(MARVEL_CATALOG_COUNT);
                }

                const validCardIds = new Set(
                    (loadedCards.length > 0 ? loadedCards : MARVEL_CATALOG).map(
                        (c) => c.id
                    )
                );

                if (!user || !userBundlePromise) {
                    setProfile(null);
                    setOwnedUniqueCount(0);
                    setShopSessionCache(null, 0);
                    return;
                }

                const [{ data: prof }, { data: ownedRows }] =
                    await userBundlePromise;

                if (cancelled) return;
                const resolvedProfile = (prof as PlayerProfile) ?? null;
                if (resolvedProfile) setProfile(resolvedProfile);

                const uniqueIds = new Set<number>();
                for (const r of ownedRows || []) {
                    const resolvedId = remapDuplicateCardId(
                        r.card_id,
                        validCardIds
                    );
                    if (validCardIds.has(resolvedId)) {
                        uniqueIds.add(resolvedId);
                    }
                }
                setOwnedUniqueCount(uniqueIds.size);
                setShopSessionCache(resolvedProfile, uniqueIds.size);
            } catch {
                // Mode hors-ligne gracieux si variables Supabase absentes
            } finally {
                if (!cancelled) setLoadingInit(false);
            }
        }

        void fetchInitial();
        return () => {
            cancelled = true;
        };
    }, [supabaseReady]);

    const ceremonySessionRef = useRef(0);

    const handleOpenPack = useCallback(
        (packType: PackType, packCount: number = 1) => {
            setBannerMsg(null);

            if (!profile) {
                router.push('/login');
                return;
            }

            const def = PACK_DEFINITIONS[packType];
            if (packType === 'buildings' && BUILDINGS_PACK_COMING_SOON) {
                setBannerMsg({
                    type: 'info',
                    text: 'Le Booster Lieux & Bâtiments arrive très bientôt !',
                });
                return;
            }
            if (def.targetCardType === 'building' && buildingCatalogCount === 0) {
                setBannerMsg({
                    type: 'info',
                    text: 'Aucune carte Bâtiment n’est encore disponible dans le catalogue. Les bâtiments Marvel arrivent très bientôt !',
                });
                return;
            }

            const safeCount = packType === 'free' ? packCount : 1;
            const latestFreeStack = getFreePackStackState(
                activeLastFreePack,
                Date.now()
            );
            setNowMs(Date.now());

            if (packType === 'free' && latestFreeStack.available < safeCount) {
                setBannerMsg({
                    type: 'error',
                    text:
                        latestFreeStack.available <= 0
                            ? `Réserve S.H.I.E.L.D. vide (0/${latestFreeStack.maxStack}).`
                            : `Réserve S.H.I.E.L.D. insuffisante pour ouvrir ×${safeCount} (${latestFreeStack.available}/${latestFreeStack.maxStack} disponible(s)).`,
                });
                return;
            }

            if (packType !== 'free' && profile.credits < def.cost) {
                setBannerMsg({
                    type: 'error',
                    text: 'Crédits S.H.I.E.L.D. insuffisants.',
                });
                return;
            }

            const nextSession = ceremonySessionRef.current + 1;
            ceremonySessionRef.current = nextSession;
            setOpeningPack(null);
            setCeremonyPack(packType);
            setCeremonyPackCount(safeCount);
            setCeremonyDemo(false);
            setCeremonySession(nextSession);
            setOpenedCards([]);
            setIsCeremonyOpen(true);
        },
        [activeLastFreePack, buildingCatalogCount, profile, router]
    );

    const handleDemoOpen = useCallback(
        (packType: PackType, packCount: number = 1) => {
            setBannerMsg(null);
            if (packType === 'buildings' && BUILDINGS_PACK_COMING_SOON) {
                setBannerMsg({
                    type: 'info',
                    text: 'Le Booster Lieux & Bâtiments arrive très bientôt !',
                });
                return;
            }
            const def = PACK_DEFINITIONS[packType];
            const pool =
                def.targetCardType === 'building'
                    ? liveBuildingCards
                    : liveCatalogCards.length > 0
                      ? liveCatalogCards
                      : MARVEL_CATALOG;
            if (getEligibleCardsForPack(pool, def).length === 0) {
                setBannerMsg({
                    type: 'info',
                    text:
                        def.targetCardType === 'building'
                            ? 'Aucune carte Bâtiment n’est encore disponible dans le catalogue pour la simulation.'
                            : 'Aucune carte disponible pour ce booster.',
                });
                return;
            }

            const safeCount = packType === 'free' ? packCount : 1;
            const latestFreeStack = getFreePackStackState(
                activeLastFreePack,
                Date.now()
            );
            setNowMs(Date.now());

            if (packType === 'free' && latestFreeStack.available < safeCount) {
                return;
            }

            const nextSession = ceremonySessionRef.current + 1;
            ceremonySessionRef.current = nextSession;
            setOpeningPack(null);
            setCeremonyPack(packType);
            setCeremonyPackCount(safeCount);
            setCeremonyDemo(true);
            setCeremonySession(nextSession);
            setOpenedCards([]);
            setIsCeremonyOpen(true);
        },
        [activeLastFreePack, liveBuildingCards, liveCatalogCards]
    );

    const handleConfirmTearPack = useCallback(async () => {
        if (!ceremonyPack) return;
        const packType = ceremonyPack;
        const safeCount = packType === 'free' ? ceremonyPackCount : 1;
        const sessionId = ceremonySessionRef.current;
        const def = PACK_DEFINITIONS[packType];

        if (ceremonyDemo) {
            if (packType === 'free') {
                const consumed = consumeFreePackCharge(
                    demoLastFreePack,
                    Date.now(),
                    safeCount
                );
                if (!consumed) {
                    if (ceremonySessionRef.current === sessionId) {
                        setIsCeremonyOpen(false);
                    }
                    return;
                }
                setDemoLastFreePack(consumed.nextLastFreePackIso);
                setNowMs(Date.now());
            }
            const pool =
                def.targetCardType === 'building'
                    ? liveBuildingCards
                    : liveCatalogCards.length > 0
                      ? liveCatalogCards
                      : MARVEL_CATALOG;
            const drawn = drawCardsFromPool(pool, def, safeCount);
            if (drawn.length === 0) {
                if (ceremonySessionRef.current === sessionId) {
                    setIsCeremonyOpen(false);
                }
                setBannerMsg({
                    type: 'info',
                    text: 'Aucune carte éligible n’est disponible pour ce booster.',
                });
                return;
            }
            const simulated = drawn.map((card) => ({
                card,
                quantity: 1,
                isNew: true,
            }));
            if (ceremonySessionRef.current === sessionId) {
                setOpenedCards(simulated);
            }
            return;
        }

        if (!profile) {
            if (ceremonySessionRef.current === sessionId) {
                setIsCeremonyOpen(false);
            }
            router.push('/login');
            return;
        }

        setOpeningPack(packType);

        try {
            const res = await fetch('/api/open-pack', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ packType, packCount: safeCount }),
            });

            const data = await res.json();
            if (!res.ok) {
                if (ceremonySessionRef.current === sessionId) {
                    setIsCeremonyOpen(false);
                }
                setBannerMsg({
                    type: 'error',
                    text: data.error || 'Impossible d’ouvrir le booster.',
                });
                return;
            }

            const pulled = (data.cards as OpenedCardResult[]).map((entry) => ({
                ...entry,
                card:
                    def.targetCardType === 'building'
                        ? normalizeBuildingCard(entry.card)
                        : normalizeMarvelCard(entry.card, 'character'),
            }));
            if (ceremonySessionRef.current === sessionId) {
                setOpenedCards(pulled);
            }

            const newlyUnlockedCharacters =
                def.targetCardType === 'character'
                    ? pulled.filter((c) => c.isNew).length
                    : 0;
            const nextProfile: PlayerProfile | null = profile
                ? {
                      ...profile,
                      credits: data.credits,
                      last_free_pack: data.lastFreePack,
                  }
                : null;
            const nextOwnedCount = ownedUniqueCount + newlyUnlockedCharacters;

            if (nextProfile) {
                setProfile(nextProfile);
            }
            setNowMs(Date.now());
            if (newlyUnlockedCharacters > 0) {
                setOwnedUniqueCount(nextOwnedCount);
            }
            setShopSessionCache(nextProfile, nextOwnedCount);
        } catch {
            if (ceremonySessionRef.current === sessionId) {
                setIsCeremonyOpen(false);
            }
            setBannerMsg({
                type: 'error',
                text: 'Erreur réseau lors de l’ouverture du booster.',
            });
        } finally {
            setOpeningPack(null);
        }
    }, [
        ceremonyDemo,
        ceremonyPack,
        ceremonyPackCount,
        demoLastFreePack,
        liveBuildingCards,
        liveCatalogCards,
        ownedUniqueCount,
        profile,
        router,
    ]);

    const closeCeremony = useCallback(() => {
        ceremonySessionRef.current += 1;
        setIsCeremonyOpen(false);
        setOpeningPack(null);
    }, []);

    const completionPct =
        totalCatalogCount > 0
            ? Math.min(
                  100,
                  Math.round((ownedUniqueCount / totalCatalogCount) * 100)
              )
            : 0;

    return {
        profile,
        totalCatalogCount,
        buildingCatalogCount,
        characterCatalogCount,
        ownedUniqueCount,
        completionPct,
        loadingInit,
        openingPack,
        ceremonyPack,
        ceremonyPackCount,
        ceremonyDemo,
        ceremonySession,
        isCeremonyOpen,
        openedCards,
        setOpenedCards,
        inspectedCard,
        setInspectedCard,
        bannerMsg,
        activeLastFreePack,
        freeStackState,
        handleOpenPack,
        handleDemoOpen,
        handleConfirmTearPack,
        closeCeremony,
    };
}

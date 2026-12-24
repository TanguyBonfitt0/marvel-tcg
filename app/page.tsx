'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { Navbar } from '@/components/ui/Navbar';
import { MarvelCard } from '@/components/cards/MarvelCard';
import { CardDetailModal } from '@/components/cards/CardDetailModal';
import { BoosterPackCard } from '@/components/boosters/BoosterPack3D';
import { PackOpeningModal } from '@/components/boosters/PackOpeningModal';
import { remapDuplicateCardId } from '@/lib/legacy-card-map';
import {
    MARVEL_CATALOG,
    MARVEL_CATALOG_COUNT,
    normalizeMarvelCard,
} from '@/lib/marvel-catalog';
import {
    consumeFreePackCharge,
    drawCardsFromPool,
    getFreePackStackState,
    PACK_DEFINITIONS,
    RARITY_METADATA,
    RECYCLE_VALUES,
} from '@/services/tcg-config';
import { getCatalogCardsCached } from '@/lib/client-cache';
import {
    CardRarity,
    MarvelCard as MarvelCardType,
    OpenedCardResult,
    PackType,
    PlayerProfile,
} from '@/types/tcg';
import {
    ArrowRight,
    Coins,
    Layers,
    Sparkles,
    Trophy,
} from 'lucide-react';

export default function ShopPage() {
    const router = useRouter();
    const supabaseReady = isSupabaseConfigured();

    const [profile, setProfile] = useState<PlayerProfile | null>(null);
    const [liveCatalogCards, setLiveCatalogCards] = useState<MarvelCardType[]>(
        () => MARVEL_CATALOG
    );
    const [totalCatalogCount, setTotalCatalogCount] = useState<number>(() =>
        supabaseReady ? 0 : MARVEL_CATALOG_COUNT
    );
    const [ownedUniqueCount, setOwnedUniqueCount] = useState<number>(0);
    const [loadingInit, setLoadingInit] = useState<boolean>(supabaseReady);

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

    useEffect(() => {
        if (!supabaseReady) return;
        let cancelled = false;
        const supabase = createClient();

        async function fetchInitial() {
            try {
                // Parallélisation du chargement initial : catalogue + session en 1 seul aller-retour
                const [cachedCatalog, authResult] = await Promise.all([
                    getCatalogCardsCached(),
                    supabase.auth.getUser(),
                ]);

                let loadedCards: MarvelCardType[] = cachedCatalog ?? [];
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
                            (c) => normalizeMarvelCard(c)
                        );
                    } else {
                        await fetch('/api/sync-catalog', {
                            method: 'POST',
                        }).catch(() => undefined);
                    }
                }

                if (cancelled) return;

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
                    return;
                }

                const [{ data: prof }, { data: ownedRows }] =
                    await userBundlePromise;

                if (cancelled) return;
                if (prof) setProfile(prof as PlayerProfile);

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

    function handleOpenPack(packType: PackType, packCount: number = 1) {
        setBannerMsg(null);

        if (!profile) {
            router.push('/login');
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

        if (
            packType !== 'free' &&
            profile.credits < PACK_DEFINITIONS[packType].cost
        ) {
            setBannerMsg({
                type: 'error',
                text: 'Crédits S.H.I.E.L.D. insuffisants.',
            });
            return;
        }

        // Ouvre uniquement la modale avec le sachet SCELLÉ :
        // aucun débit ni tirage tant que le joueur n'a pas déchiré la soudure !
        const nextSession = ceremonySessionRef.current + 1;
        ceremonySessionRef.current = nextSession;
        setOpeningPack(null);
        setCeremonyPack(packType);
        setCeremonyPackCount(safeCount);
        setCeremonyDemo(false);
        setCeremonySession(nextSession);
        setOpenedCards([]);
        setIsCeremonyOpen(true);
    }

    function handleDemoOpen(packType: PackType, packCount: number = 1) {
        setBannerMsg(null);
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
    }

    async function handleConfirmTearPack() {
        if (!ceremonyPack) return;
        const packType = ceremonyPack;
        const safeCount = packType === 'free' ? ceremonyPackCount : 1;
        const sessionId = ceremonySessionRef.current;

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
            const def = PACK_DEFINITIONS[packType];
            const pool =
                liveCatalogCards.length > 0 ? liveCatalogCards : MARVEL_CATALOG;
            const simulated = drawCardsFromPool(pool, def, safeCount).map(
                (card) => ({
                    card,
                    quantity: 1,
                    isNew: true,
                })
            );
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
                card: normalizeMarvelCard(entry.card),
            }));
            if (ceremonySessionRef.current === sessionId) {
                setOpenedCards(pulled);
            }

            setProfile((prev) =>
                prev
                    ? {
                          ...prev,
                          credits: data.credits,
                          last_free_pack: data.lastFreePack,
                      }
                    : prev
            );
            setNowMs(Date.now());

            const newlyUnlocked = pulled.filter((c) => c.isNew).length;
            if (newlyUnlocked > 0) {
                setOwnedUniqueCount((prev) => prev + newlyUnlocked);
            }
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
    }

    const packList: PackType[] = ['free', 'standard', 'elite'];
    const rarityTiers: CardRarity[] = [
        'common',
        'rare',
        'epic',
        'legendary',
        'mythic',
    ];
    const completionPct =
        totalCatalogCount > 0
            ? Math.min(
                  100,
                  Math.round((ownedUniqueCount / totalCatalogCount) * 100)
              )
            : 0;

    return (
        <div className="min-h-screen bg-[#07090f] text-zinc-100">
            <Navbar
                isLoggedIn={Boolean(profile)}
                username={profile?.username}
                credits={profile?.credits}
            />

            {/* Bandeau Hero Marvel Comics Classique : sobre, percutant & encré */}
            <section className="relative overflow-hidden border-b-2 border-black shadow-[0_8px_28px_rgba(0,0,0,0.8)]">
                <Image
                    src="/boosters/vault-bg.jpg"
                    alt=""
                    fill
                    priority
                    sizes="100vw"
                    aria-hidden="true"
                    className="pointer-events-none object-cover object-center opacity-35"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#07090f]/75 via-[#07090f]/60 to-[#07090f]" />
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(236,29,36,0.2),transparent_65%)]" />
                <div className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-35" />

                <div className="relative mx-auto max-w-7xl px-4 py-8 sm:py-11">
                    <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
                        <div className="max-w-2xl space-y-3">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <span className="marvel-brick px-2 py-0.5 text-sm">
                                    MARVEL
                                </span>
                                <span className="comics-brick rounded-[3px] px-2.5 py-1 text-[11px]">
                                    COMICS
                                </span>
                                <span className="h-[2px] w-6 bg-[#ec1d24]" />
                                <span className="font-mono text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
                                    SÉRIE OFFICIELLE • ÉDITION FOIL
                                </span>
                            </div>

                            <h1 className="font-comic-display italic text-3xl sm:text-5xl md:text-6xl font-black leading-[0.94] text-white comic-text-outline">
                                DÉCHIRE TES BOOSTERS{' '}
                                <span className="text-[#facc15]">
                                    MARVEL COMICS
                                </span>
                            </h1>

                            <p className="text-sm sm:text-base text-zinc-200 max-w-xl leading-relaxed">
                                Choisis ton sachet scellé en aluminium foil,
                                consulte les taux officiels au verso, déchire la
                                soudure supérieure et collectionne les héros et
                                vilains légendaires de l&apos;univers Marvel.
                            </p>
                        </div>

                        {/* Module Progression Album (si connecté) ou Bonus Recrue (si visiteur) */}
                        {profile && totalCatalogCount > 0 ? (
                            <div className="w-full lg:w-80 rounded-2xl surface-comic-panel p-4 space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Trophy className="w-5 h-5 text-[#facc15]" />
                                        <span className="font-comic-display text-base font-extrabold tracking-wider text-white">
                                            Progression Album
                                        </span>
                                    </div>
                                    <Link
                                        href="/collection"
                                        className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#facc15] hover:text-amber-200"
                                    >
                                        Voir <ArrowRight className="w-3 h-3" />
                                    </Link>
                                </div>

                                <div className="flex items-baseline justify-between font-mono">
                                    <span className="text-lg font-black text-white">
                                        {ownedUniqueCount}{' '}
                                        <span className="text-xs font-normal text-zinc-400">
                                            / {totalCatalogCount} cartes
                                        </span>
                                    </span>
                                    <span className="text-xs font-bold text-[#facc15]">
                                        {completionPct}%
                                    </span>
                                </div>

                                <div className="h-2.5 w-full rounded-full border border-black bg-zinc-900 overflow-hidden">
                                    <div
                                        style={{ width: `${completionPct}%` }}
                                        className="h-full rounded-full bg-gradient-to-r from-[#ec1d24] via-amber-400 to-[#facc15] transition-all duration-500"
                                    />
                                </div>
                            </div>
                        ) : (
                            !loadingInit && (
                                <div className="w-full lg:w-auto rounded-2xl surface-comic-panel p-4 sm:px-5 flex flex-col sm:flex-row items-start sm:items-center gap-3.5 sm:gap-4">
                                    <div className="space-y-0.5">
                                        <div className="font-comic-display text-base sm:text-lg font-black tracking-wide text-[#facc15]">
                                            DOTATION RECRUE : 500 CRÉDITS OFFERTS
                                        </div>
                                        <p className="text-xs text-zinc-300">
                                            Crée ton compte gratuitement pour
                                            sauvegarder ton album et ouvrir tes
                                            premiers boosters Marvel.
                                        </p>
                                    </div>
                                    <Link
                                        id="hero-register-cta"
                                        href="/login"
                                        className="w-full sm:w-auto justify-center shrink-0 inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-[#ec1d24] hover:bg-red-500 px-4 py-2.5 font-comic-display text-sm font-black tracking-wider text-white shadow-[3px_3px_0_#000000] transition"
                                    >
                                        <span>Rejoindre le QG</span>
                                        <ArrowRight className="w-4 h-4" />
                                    </Link>
                                </div>
                            )
                        )}
                    </div>
                </div>
            </section>

            <main className="mx-auto max-w-7xl px-3 sm:px-4 py-7 sm:py-10 space-y-9 sm:space-y-12">
                {/* Message d'erreur ou d'info */}
                {bannerMsg && (
                    <div
                        className={`rounded-xl border-2 border-black px-4 py-3 text-sm font-semibold shadow-[3px_3px_0_#000] ${
                            bannerMsg.type === 'error'
                                ? 'bg-red-950/85 text-red-200'
                                : 'bg-sky-950/85 text-sky-200'
                        }`}
                    >
                        {bannerMsg.text}
                    </div>
                )}

                {/* Présentoir des 3 Boosters Officiels Marvel Comics */}
                <section
                    aria-label="Sélection de boosters Marvel"
                    className="space-y-5"
                >
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                        <div>
                            <div className="inline-flex items-center gap-1.5 -skew-x-6 border-2 border-black bg-[#facc15] px-2.5 py-0.5 font-comic-display text-xs font-black uppercase tracking-wider text-zinc-950 shadow-[2px_2px_0_#000] mb-2">
                                ★ BOUTIQUE OFFICIELLE ★
                            </div>
                            <h2 className="font-comic-display italic text-2xl sm:text-3xl font-black tracking-wide text-white comic-text-outline">
                                Présentoir des Boosters Marvel
                            </h2>
                            <p className="text-xs sm:text-sm text-zinc-400">
                                Survole un sachet pour observer le reflet
                                métallisé ou clique sur « Retourner le sachet »
                                pour consulter les taux au dos.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-7">
                        {packList.map((packId) => {
                            const def = PACK_DEFINITIONS[packId];
                            const isFree = packId === 'free';
                            const notEnoughCredits =
                                !isFree &&
                                profile !== null &&
                                profile.credits < def.cost;
                            const isBusy = openingPack !== null || loadingInit;

                            return (
                                <BoosterPackCard
                                    key={packId}
                                    packType={packId}
                                    isLoggedIn={Boolean(profile)}
                                    lastFreePackIso={
                                        isFree ? activeLastFreePack : undefined
                                    }
                                    notEnoughCredits={notEnoughCredits}
                                    isBusy={isBusy}
                                    isOpeningThis={openingPack === packId}
                                    onOpenPack={handleOpenPack}
                                    onDemoOpen={handleDemoOpen}
                                />
                            );
                        })}
                    </div>
                </section>

                {/* Dernier tirage révélé */}
                <AnimatePresence>
                    {openedCards.length > 0 && !isCeremonyOpen && (
                        <motion.section
                            initial={{ opacity: 0, y: 18 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className="rounded-2xl surface-comic-panel p-6 space-y-6"
                        >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5">
                                    <Sparkles className="w-5 h-5 text-[#facc15]" />
                                    <h2 className="font-comic-display text-2xl font-black text-white">
                                        {ceremonyDemo
                                            ? 'Dernière Simulation de Tirage'
                                            : 'Dernier Tirage Obtenu'}{' '}
                                        <span className="font-mono text-sm font-bold text-zinc-400">
                                            ({openedCards.length} cartes)
                                        </span>
                                    </h2>
                                </div>
                                <div className="flex items-center gap-4">
                                    {profile && (
                                        <Link
                                            href="/collection"
                                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#facc15] hover:text-amber-200"
                                        >
                                            <Layers className="w-3.5 h-3.5" />
                                            Ouvrir mon album
                                        </Link>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setOpenedCards([])}
                                        className="text-xs text-zinc-400 hover:text-white underline cursor-pointer"
                                    >
                                        Effacer l&apos;aperçu
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
                                {openedCards.map((item, idx) => (
                                    <MarvelCard
                                        key={`${item.card.id}-${idx}`}
                                        card={item.card}
                                        quantity={item.quantity}
                                        isNew={item.isNew}
                                        onSelect={(c) =>
                                            setInspectedCard({
                                                card: c,
                                                quantity: item.quantity,
                                            })
                                        }
                                    />
                                ))}
                            </div>
                        </motion.section>
                    )}
                </AnimatePresence>

                {/* Barème officiel des Raretés & Forge S.H.I.E.L.D. */}
                <section className="rounded-2xl surface-comic-panel p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                            <h2 className="font-comic-display text-xl font-black tracking-wide text-white">
                                Échelle des Raretés & Valeurs de Forge
                            </h2>
                            <p className="text-xs text-zinc-400">
                                Chaque doublon obtenu dans un booster peut être
                                recyclé dans ton album contre des crédits
                                S.H.I.E.L.D.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                        {rarityTiers.map((rar) => {
                            const meta = RARITY_METADATA[rar];
                            return (
                                <div
                                    key={rar}
                                    className="flex items-center justify-between rounded-xl border-2 border-black bg-black/50 px-3.5 py-3 shadow-[2.5px_2.5px_0_#000]"
                                >
                                    <div className="flex items-center gap-2">
                                        <span
                                            className={`h-2.5 w-2.5 rounded-full ${meta.dotColor}`}
                                        />
                                        <span
                                            className={`font-comic-display text-sm font-bold tracking-wider ${meta.colorText}`}
                                        >
                                            {meta.label}
                                        </span>
                                    </div>
                                    <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-amber-300">
                                        <Coins className="w-3 h-3 text-amber-400" />
                                        +{RECYCLE_VALUES[rar]}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </section>
            </main>

            {/* Cérémonie plein écran d'ouverture physique du booster */}
            <PackOpeningModal
                isOpen={isCeremonyOpen}
                sessionKey={ceremonySession}
                packType={ceremonyPack}
                packCount={ceremonyPackCount}
                cards={openedCards}
                isDemo={ceremonyDemo}
                isLoadingCards={openingPack !== null}
                onConfirmTear={() => void handleConfirmTearPack()}
                availableFreePacks={
                    ceremonyPack === 'free'
                        ? freeStackState.available
                        : undefined
                }
                onOpenFreeBatch={
                    ceremonyPack === 'free'
                        ? (cnt) => {
                              if (ceremonyDemo) {
                                  handleDemoOpen('free', cnt);
                              } else {
                                  handleOpenPack('free', cnt);
                              }
                          }
                        : undefined
                }
                canOpenAnother={
                    ceremonyPack === 'free'
                        ? freeStackState.available > 0
                        : ceremonyDemo
                          ? Boolean(ceremonyPack)
                          : Boolean(
                                ceremonyPack &&
                                    profile &&
                                    profile.credits >=
                                        PACK_DEFINITIONS[ceremonyPack].cost
                            )
                }
                openAnotherLabel={
                    ceremonyPack === 'free'
                        ? `Déchirer le suivant (${freeStackState.available}/${freeStackState.maxStack})`
                        : ceremonyPack && !ceremonyDemo
                          ? `Déchirer un autre (${PACK_DEFINITIONS[ceremonyPack].cost} CR)`
                          : 'Simuler un autre'
                }
                onOpenAnother={
                    ceremonyPack
                        ? () => {
                              if (ceremonyDemo) {
                                  handleDemoOpen(ceremonyPack, 1);
                              } else {
                                  handleOpenPack(ceremonyPack, 1);
                              }
                          }
                        : undefined
                }
                onClose={() => {
                    ceremonySessionRef.current += 1;
                    setIsCeremonyOpen(false);
                    setOpeningPack(null);
                }}
                onInspectCard={(card, quantity) =>
                    setInspectedCard({ card, quantity })
                }
            />

            {/* Inspecteur 3D d'une carte */}
            <CardDetailModal
                card={inspectedCard?.card ?? null}
                quantity={inspectedCard?.quantity ?? 0}
                onClose={() => setInspectedCard(null)}
            />
        </div>
    );
}
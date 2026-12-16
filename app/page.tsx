'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { Navbar } from '@/components/ui/Navbar';
import { DoomsdayClock } from '@/components/doomsday/DoomsdayClock';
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
import {
    DOOMSDAY_UNLOCK_MS,
    DoomsdayEventStatus,
    PRE_DOOMSDAY_MAX_CARD_ID,
    filterReleasedCards,
    isDoomsdayLiveAt,
} from '@/lib/doomsday-event';
import {
    getCatalogCardsCached,
    getDoomsdayStatusCached,
} from '@/lib/client-cache';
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
    Eye,
    Layers,
    Sparkles,
    Trophy,
    Zap,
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
    const [doomsdayStatusLoaded, setDoomsdayStatusLoaded] = useState(false);
    const [doomsdayServerOffsetMs, setDoomsdayServerOffsetMs] = useState(0);
    const [isDoomsdayPreview, setIsDoomsdayPreview] = useState(false);
    const [incursionFreeAvailable, setIncursionFreeAvailable] = useState(true);
    const [demoLastFreePack, setDemoLastFreePack] = useState<string | null>(
        null
    );

    const activeLastFreePack = profile
        ? profile.last_free_pack
        : demoLastFreePack;
    const freeStackState = getFreePackStackState(activeLastFreePack, nowMs);
    const msUntilDoomsday =
        DOOMSDAY_UNLOCK_MS - (nowMs + doomsdayServerOffsetMs);
    const needsOneSecondTick =
        !freeStackState.isFull ||
        (msUntilDoomsday > 0 && msUntilDoomsday <= 600_000);

    // Tick 1 s uniquement si la jauge gratuite recharge ou dans les 10 dernières minutes avant le 16/12 (sinon 30 s = 0 lag)
    useEffect(() => {
        const tickMs = needsOneSecondTick ? 1000 : 30_000;
        const interval = setInterval(() => {
            if (
                typeof document !== 'undefined' &&
                document.visibilityState === 'hidden'
            ) {
                return;
            }
            setNowMs(Date.now());
        }, tickMs);
        return () => clearInterval(interval);
    }, [needsOneSecondTick]);

    useEffect(() => {
        let cancelled = false;
        getDoomsdayStatusCached()
            .then((data: DoomsdayEventStatus | null) => {
                if (cancelled) return;
                if (data) {
                    setDoomsdayServerOffsetMs(data.serverNowMs - Date.now());
                    setIsDoomsdayPreview(Boolean(data.isPreview));
                    if (typeof data.incursionFreeAvailable === 'boolean') {
                        setIncursionFreeAvailable(data.incursionFreeAvailable);
                    }
                }
                setDoomsdayStatusLoaded(true);
            })
            .catch(() => {
                if (!cancelled) setDoomsdayStatusLoaded(true);
            });
        return () => {
            cancelled = true;
        };
    }, []);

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

                // Si connecté, lancer immédiatement profil + inventaire en parallèle du éventuel fallback catalogue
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
                    const isUnlockedNow = isDoomsdayLiveAt(Date.now());
                    let fallbackQuery = supabase
                        .from('cards')
                        .select('*')
                        .order('id', { ascending: true });
                    if (!isUnlockedNow) {
                        fallbackQuery = fallbackQuery.lte(
                            'id',
                            PRE_DOOMSDAY_MAX_CARD_ID
                        );
                    }
                    const { data: directCards } = await fallbackQuery.range(
                        0,
                        4999
                    );

                    if (directCards && directCards.length > 0) {
                        loadedCards = filterReleasedCards(
                            (directCards as MarvelCardType[]).map((c) =>
                                normalizeMarvelCard(c)
                            ),
                            isUnlockedNow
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
                    if (
                        r.card_id > PRE_DOOMSDAY_MAX_CARD_ID &&
                        !validCardIds.has(r.card_id)
                    ) {
                        continue;
                    }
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

    function formatCountdown(ms: number): string {
        const totalSec = Math.ceil(ms / 1000);
        const h = Math.floor(totalSec / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        if (h > 0) {
            return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
        }
        return `${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
    }

    const ceremonySessionRef = useRef(0);

    function handleOpenPack(packType: PackType, packCount: number = 1) {
        setBannerMsg(null);

        // En mode Aperçu Admin (avant le 16 décembre), le Booster Incursion est 100 % simulé :
        // aucun crédit débité, aucune carte ajoutée à ton vrai compte !
        if (packType === 'incursion' && isDoomsdayPreview) {
            handleDemoOpen('incursion', 1);
            return;
        }

        if (!profile) {
            router.push('/login');
            return;
        }

        const safeCount = packType === 'free' ? packCount : 1;

        if (packType === 'free' && freeStackState.available < safeCount) {
            setBannerMsg({
                type: 'error',
                text:
                    freeStackState.available <= 0
                        ? `Réserve S.H.I.E.L.D. vide (0/${freeStackState.maxStack}).`
                        : `Réserve S.H.I.E.L.D. insuffisante pour ouvrir ×${safeCount} (${freeStackState.available}/${freeStackState.maxStack} disponible(s)).`,
            });
            return;
        }

        const isFirstIncursionFree =
            packType === 'incursion' && incursionFreeAvailable;
        if (
            packType !== 'free' &&
            !isFirstIncursionFree &&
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

        if (packType === 'free' && freeStackState.available < safeCount) {
            return;
        }

        // Ouvre le sachet scellé en démo sans consommer la charge gratuite tant qu'il n'est pas déchiré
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

            if (data.simulated) {
                if (ceremonySessionRef.current === sessionId) {
                    setCeremonyDemo(true);
                }
                return;
            }

            if (typeof data.incursionFreeAvailable === 'boolean') {
                setIncursionFreeAvailable(data.incursionFreeAvailable);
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

    const isDoomsdayEventLive =
        doomsdayStatusLoaded &&
        (isDoomsdayPreview ||
            isDoomsdayLiveAt(nowMs + doomsdayServerOffsetMs));

    // À minuit le 16 décembre (bascule en direct sans recharger la page), rafraîchir le catalogue pour inclure les cartes #394+
    useEffect(() => {
        if (!supabaseReady || !isDoomsdayEventLive) return;
        let cancelled = false;
        fetch('/api/cards', { cache: 'no-store' })
            .then((res) => (res.ok ? res.json() : null))
            .then((data: { cards?: MarvelCardType[] } | null) => {
                if (cancelled || !data || !Array.isArray(data.cards)) return;
                if (data.cards.length > 0) {
                    const normalized = data.cards.map((c) =>
                        normalizeMarvelCard(c)
                    );
                    setLiveCatalogCards(normalized);
                    setTotalCatalogCount(normalized.length);
                }
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [supabaseReady, isDoomsdayEventLive]);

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
            ? Math.min(100, Math.round((ownedUniqueCount / totalCatalogCount) * 100))
            : 0;

    return (
        <div className="min-h-screen bg-[#040906] text-zinc-100">
            <Navbar
                isLoggedIn={Boolean(profile)}
                username={profile?.username}
                credits={profile?.credits}
            />

            {/* Bandeau discret réservé au mode Aperçu Administrateur (invisible aux joueurs) */}
            {isDoomsdayPreview && (
                <div
                    id="doomsday-preview-banner"
                    className="border-b-2 border-black bg-[#a3e635] px-3 sm:px-4 py-2 text-zinc-950"
                >
                    <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                        <div className="flex items-center gap-2">
                            <Eye className="h-4 w-4 shrink-0" />
                            <span>
                                MODE APERÇU ADMIN (16 DÉCEMBRE) — Simulation
                                uniquement (0 CR débité, aucune carte ajoutée à
                                ton compte). Invisible aux joueurs avant le
                                16/12 à 00h00 (Paris).
                            </span>
                        </div>
                        <a
                            id="doomsday-exit-preview-link"
                            href="/api/doomsday/preview?exit=1"
                            className="inline-flex items-center rounded-lg border-2 border-black bg-zinc-950 px-3 py-1 font-comic-display text-xs font-black uppercase tracking-wider text-[#a3e635] shadow-[2px_2px_0_#000] transition hover:bg-zinc-900"
                        >
                            Quitter l&apos;aperçu
                        </a>
                    </div>
                </div>
            )}

            {/* Bandeau Hero Cinématique Comics : Citadelle Latvérienne & Doomsday Clock */}
            <section className="relative overflow-hidden border-b-2 border-black shadow-[0_10px_30px_rgba(0,0,0,0.85)]">
                <Image
                    src="/boosters/doomsday-vault-bg.jpg"
                    alt=""
                    fill
                    priority
                    sizes="100vw"
                    aria-hidden="true"
                    className="pointer-events-none object-cover object-center opacity-45"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#040906]/70 via-[#040906]/55 to-[#040906]" />
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(74,222,128,0.16),transparent_65%)]" />
                <div className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-40" />

                <div className="relative mx-auto max-w-7xl px-4 pb-10 pt-8 sm:pb-12 sm:pt-11 space-y-7">
                    <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
                        <div className="max-w-2xl space-y-3">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <span className="marvel-brick px-2 py-0.5 text-sm">
                                    MARVEL
                                </span>
                                <span className="doomsday-brick rounded-[3px] px-2.5 py-1 text-[11px]">
                                    DOOMSDAY
                                </span>
                                <span className="h-[1.5px] w-6 bg-[#22c55e]" />
                                <span className="font-mono text-[11px] font-extrabold uppercase tracking-[0.2em] text-emerald-300">
                                    {isDoomsdayEventLive
                                        ? 'FAILLE INCURSION OUVERTE • 16 DÉCEMBRE'
                                        : 'ÉDITION SPÉCIALE • 16 DÉCEMBRE'}
                                </span>
                            </div>

                            <h1 className="font-comic-display italic text-3xl sm:text-5xl md:text-6xl font-black leading-[0.94] text-white comic-text-outline drop-shadow-[0_6px_24px_rgba(0,0,0,0.95)]">
                                {isDoomsdayEventLive ? (
                                    <>
                                        INCURSION ACTIVE : L&apos;ÈRE DE{' '}
                                        <span className="text-[#a3e635]">
                                            DOOMSDAY
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        L&apos;ÈRE DE DOOM APPROCHE : BOOSTERS{' '}
                                        <span className="text-[#4ade80]">
                                            DOOMSDAY
                                        </span>
                                    </>
                                )}
                            </h1>

                            <p className="text-sm sm:text-base text-zinc-200 max-w-xl leading-relaxed">
                                {isDoomsdayEventLive ? (
                                    <>
                                        La collision du{' '}
                                        <strong className="text-[#a3e635]">
                                            16 décembre
                                        </strong>{' '}
                                        a brisé le Multivers ! Réclame ton{' '}
                                        <strong className="text-[#4ade80]">
                                            1er Booster Incursion Doomsday OFFERT
                                        </strong>{' '}
                                        (puis 1 500 CR) avec une{' '}
                                        <strong className="text-amber-300">
                                            5e carte Légendaire (95 %) ou
                                            Mythique (5 %) garantie
                                        </strong>
                                        .
                                    </>
                                ) : (
                                    <>
                                        Le Multivers converge vers le{' '}
                                        <strong className="text-[#a3e635]">
                                            16 décembre
                                        </strong>
                                        . Choisis ton sachet scellé en aluminium
                                        foil, inspecte les taux au dos, déchire
                                        la soudure supérieure et recrute tes
                                        héros et vilains avant l&apos;arrivée de
                                        Fatalis.
                                    </>
                                )}
                            </p>
                        </div>

                        {/* Module Progression Album (si connecté) ou Bonus Agent (si visiteur) */}
                        {profile && totalCatalogCount > 0 ? (
                            <div className="w-full lg:w-80 rounded-2xl border-2 border-black bg-[#07130c]/90 p-4 backdrop-blur-md shadow-[5px_5px_0_#000000] space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Trophy className="w-5 h-5 text-[#a3e635]" />
                                        <span className="font-comic-display text-base font-extrabold tracking-wider text-white">
                                            Progression Album
                                        </span>
                                    </div>
                                    <Link
                                        href="/collection"
                                        className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#4ade80] hover:text-[#a3e635]"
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
                                    <span className="text-xs font-bold text-[#a3e635]">
                                        {completionPct}%
                                    </span>
                                </div>

                                <div className="h-2.5 w-full rounded-full border border-black bg-zinc-900 overflow-hidden">
                                    <div
                                        style={{ width: `${completionPct}%` }}
                                        className="h-full rounded-full bg-gradient-to-r from-[#15803d] via-[#22c55e] to-[#a3e635] transition-all duration-500"
                                    />
                                </div>
                            </div>
                        ) : (
                            !loadingInit && (
                                <div className="w-full lg:w-auto rounded-2xl border-2 border-black bg-[#07130c]/90 p-4 sm:px-5 backdrop-blur-md shadow-[5px_5px_0_#000000] flex flex-col sm:flex-row items-start sm:items-center gap-3.5 sm:gap-4">
                                    <div className="space-y-0.5">
                                        <div className="font-comic-display text-base sm:text-lg font-black tracking-wide text-[#a3e635]">
                                            DOTATION SPÉCIALE DOOMSDAY : 500 CRÉDITS OFFERTS
                                        </div>
                                        <p className="text-xs text-zinc-300">
                                            Crée ton compte gratuitement pour sauvegarder ton album
                                            et ouvrir tes premiers boosters avant le 16 décembre.
                                        </p>
                                    </div>
                                    <Link
                                        id="hero-register-cta"
                                        href="/login"
                                        className="w-full sm:w-auto justify-center shrink-0 inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-gradient-to-r from-[#15803d] to-[#16a34a] hover:from-[#16a34a] hover:to-[#22c55e] px-4 py-2.5 font-comic-display text-sm font-black tracking-wider text-white shadow-[3px_3px_0_#000000] transition"
                                    >
                                        <span>Rejoindre le QG</span>
                                        <ArrowRight className="w-4 h-4" />
                                    </Link>
                                </div>
                            )
                        )}
                    </div>

                    {/* DOOMSDAY CLOCK — Compte à rebours officiel jusqu'au 16 décembre 00:00 (Paris) */}
                    <DoomsdayClock
                        forceArrived={isDoomsdayPreview}
                        serverOffsetMs={doomsdayServerOffsetMs}
                    />
                </div>
            </section>

            <main className="mx-auto max-w-7xl px-3 sm:px-4 py-7 sm:py-10 space-y-9 sm:space-y-12">
                {/* Message d'erreur ou d'info */}
                {bannerMsg && (
                    <div
                        className={`rounded-xl border px-4 py-3 text-sm font-medium ${
                            bannerMsg.type === 'error'
                                ? 'border-red-500/40 bg-red-950/60 text-red-200'
                                : 'border-sky-500/40 bg-sky-950/60 text-sky-200'
                        }`}
                    >
                        {bannerMsg.text}
                    </div>
                )}

                {/* =========================================================
                    ÉVÉNEMENT SURPRISE DU 16 DÉCEMBRE (00:00 PARIS) :
                    BOOSTER SPÉCIAL « INCURSION DOOMSDAY »
                    Strictement invisible avant minuit (Mode Surprise Totale)
                   ========================================================= */}
                <AnimatePresence>
                    {isDoomsdayEventLive && (
                        <motion.section
                            id="incursion-event-section"
                            aria-label="Événement 16 Décembre — Booster Spécial Incursion Doomsday"
                            initial={{ opacity: 0, y: 24, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -12 }}
                            transition={{ duration: 0.45, ease: 'easeOut' }}
                            className="relative overflow-hidden rounded-3xl border-[3px] border-black bg-gradient-to-br from-[#0b2616] via-[#05120a] to-[#081c0f] p-5 sm:p-8 shadow-[8px_8px_0_#000000] outline outline-1 outline-[#a3e635]/40"
                        >
                            {/* Halftone comics + halo Faille Multiverselle */}
                            <div className="pointer-events-none absolute inset-0 bg-comic-halftone-doom opacity-45" />
                            <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#a3e635]/20 blur-3xl" />
                            <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-[#22c55e]/20 blur-3xl" />

                            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
                                {/* Colonne Infos & Taux Garantis */}
                                <div className="lg:col-span-7 space-y-5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="-skew-x-6 inline-flex items-center gap-1.5 border-2 border-black bg-[#a3e635] px-3 py-1 font-comic-display text-xs sm:text-sm font-black tracking-wider text-black shadow-[3px_3px_0_#000]">
                                            <Zap className="h-3.5 w-3.5 fill-black" />
                                            ÉVÉNEMENT 16 DÉCEMBRE • DÉVERROUILLÉ
                                        </span>
                                        <span className="rounded-md border border-[#4ade80]/45 bg-[#071c10] px-2.5 py-1 font-mono text-[10px] font-extrabold uppercase tracking-widest text-[#4ade80]">
                                            1er BOOSTER OFFERT !
                                        </span>
                                    </div>

                                    <div className="space-y-2">
                                        <h2 className="font-comic-display italic text-3xl sm:text-4xl md:text-5xl font-black leading-[0.94] text-white comic-text-outline">
                                            BOOSTER SPÉCIAL{' '}
                                            <span className="text-[#a3e635]">
                                                INCURSION DOOMSDAY
                                            </span>
                                        </h2>
                                        <p className="text-sm sm:text-base text-zinc-200 leading-relaxed max-w-xl">
                                            La Doomsday Clock a sonné minuit !
                                            Ton{' '}
                                            <strong className="text-[#a3e635]">
                                                premier sachet est 100 % OFFERT
                                            </strong>{' '}
                                            (puis 1 500 CR). Les 4 premières
                                            cartes tirent parmi Commune, Rare ou
                                            Épique, et la{' '}
                                            <strong className="text-amber-300">
                                                5e et dernière carte est
                                                obligatoirement Légendaire (95
                                                %) ou Mythique (5 %)
                                            </strong>{' '}
                                            !
                                        </p>
                                    </div>

                                    {/* 4 Cartouches de Règles Exclusives */}
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                        <div className="rounded-xl border-2 border-black bg-black/65 p-3 shadow-[3px_3px_0_#000]">
                                            <div className="font-mono text-[10px] font-bold uppercase text-emerald-300">
                                                Tarif Spécial
                                            </div>
                                            <div className="mt-0.5 font-comic-display text-2xl font-black text-[#a3e635]">
                                                1er OFFERT
                                            </div>
                                            <div className="font-mono text-[9px] text-zinc-400">
                                                Puis 1 500 CR
                                            </div>
                                        </div>
                                        <div className="rounded-xl border-2 border-black bg-black/65 p-3 shadow-[3px_3px_0_#000]">
                                            <div className="font-mono text-[10px] font-bold uppercase text-purple-300">
                                                Cartes 1 à 4
                                            </div>
                                            <div className="mt-0.5 font-comic-display text-2xl font-black text-purple-300">
                                                C / R / É
                                            </div>
                                            <div className="font-mono text-[9px] text-zinc-400">
                                                25% • 40% • 35%
                                            </div>
                                        </div>
                                        <div className="rounded-xl border-2 border-black bg-black/65 p-3 shadow-[3px_3px_0_#000]">
                                            <div className="font-mono text-[10px] font-bold uppercase text-amber-300">
                                                5e Carte
                                            </div>
                                            <div className="mt-0.5 font-comic-display text-2xl font-black text-amber-300">
                                                95 % LÉG.
                                            </div>
                                            <div className="font-mono text-[9px] text-amber-200/80">
                                                Légendaire garantie
                                            </div>
                                        </div>
                                        <div className="rounded-xl border-2 border-black bg-gradient-to-b from-red-950/75 to-black/80 p-3 shadow-[3px_3px_0_#000]">
                                            <div className="font-mono text-[10px] font-bold uppercase text-red-300">
                                                Jackpot 5e
                                            </div>
                                            <div className="mt-0.5 font-comic-display text-2xl font-black text-[#facc15]">
                                                5 % MYTH.
                                            </div>
                                            <div className="font-mono text-[9px] text-red-300">
                                                Remplace la Lég. !
                                            </div>
                                        </div>
                                    </div>

                                    <div className="-skew-x-3 inline-block rounded-[3px] border-2 border-black bg-[#ecfccb] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-zinc-950 shadow-[3px_3px_0_#000]">
                                        « VOUS MENEZ DES VIES QUI ONT ÉTÉ
                                        VOLÉES. »
                                    </div>
                                </div>

                                {/* Colonne Sachet Collector 3D Interactif */}
                                <div className="lg:col-span-5">
                                    <BoosterPackCard
                                        packType="incursion"
                                        isLoggedIn={Boolean(profile)}
                                        isCoolingDown={false}
                                        cooldownText=""
                                        isFirstFree={incursionFreeAvailable}
                                        previewSandbox={isDoomsdayPreview}
                                        notEnoughCredits={
                                            !isDoomsdayPreview &&
                                            !incursionFreeAvailable &&
                                            profile !== null &&
                                            profile.credits <
                                                PACK_DEFINITIONS.incursion.cost
                                        }
                                        isBusy={
                                            openingPack !== null || loadingInit
                                        }
                                        isOpeningThis={
                                            openingPack === 'incursion'
                                        }
                                        onOpenPack={handleOpenPack}
                                        onDemoOpen={handleDemoOpen}
                                    />
                                </div>
                            </div>
                        </motion.section>
                    )}
                </AnimatePresence>

                {/* Présentoir des 3 Vrais Boosters Physiques */}
                <section aria-label="Sélection de boosters Marvel" className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                        <div>
                            <h2 className="font-comic-display text-2xl sm:text-3xl font-black tracking-wide text-white">
                                Présentoir Officiel des Boosters
                            </h2>
                            <p className="text-xs sm:text-sm text-zinc-400">
                                Survole un sachet pour observer le reflet métallisé ou clique sur
                                « Retourner le sachet » pour consulter le dos officiel.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-7">
                        {packList.map((packId) => {
                            const def = PACK_DEFINITIONS[packId];
                            const isFree = packId === 'free';
                            const isCoolingDown =
                                isFree && freeStackState.available <= 0;
                            const notEnoughCredits =
                                !isFree && profile !== null && profile.credits < def.cost;
                            const isBusy = openingPack !== null || loadingInit;

                            return (
                                <BoosterPackCard
                                    key={packId}
                                    packType={packId}
                                    isLoggedIn={Boolean(profile)}
                                    freeStack={isFree ? freeStackState : undefined}
                                    isCoolingDown={isCoolingDown}
                                    cooldownText={formatCountdown(
                                        freeStackState.nextChargeRemainingMs
                                    )}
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
                            className="rounded-2xl border border-white/10 surface-vault p-6 space-y-6"
                        >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5">
                                    <Sparkles className="w-5 h-5 text-amber-400" />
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
                                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200"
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
                <section className="rounded-2xl border border-white/[0.08] surface-vault p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                            <h2 className="font-comic-display text-xl font-black tracking-wide text-white">
                                Échelle des Raretés & Valeurs de Forge
                            </h2>
                            <p className="text-xs text-zinc-400">
                                Chaque doublon obtenu dans un booster peut être recyclé dans ton
                                album contre des crédits S.H.I.E.L.D.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                        {rarityTiers.map((rar) => {
                            const meta = RARITY_METADATA[rar];
                            return (
                                <div
                                    key={rar}
                                    className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-black/40 px-3.5 py-3"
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
                                        <Coins className="w-3 h-3 text-amber-400" />+
                                        {RECYCLE_VALUES[rar]}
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
                onInspectCard={(card, quantity) => setInspectedCard({ card, quantity })}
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
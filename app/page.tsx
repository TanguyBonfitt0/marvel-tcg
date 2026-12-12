'use client';

import React, { useEffect, useState } from 'react';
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
    CardRarity,
    MarvelCard as MarvelCardType,
    OpenedCardResult,
    PackType,
    PlayerProfile,
} from '@/types/tcg';
import { ArrowRight, Coins, Layers, Sparkles, Trophy } from 'lucide-react';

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

    useEffect(() => {
        const interval = setInterval(() => setNowMs(Date.now()), 1000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (!supabaseReady) return;
        let cancelled = false;
        const supabase = createClient();

        async function fetchInitial() {
            try {
                let loadedCards: MarvelCardType[] = [];

                const apiRes = await fetch('/api/cards', {
                    cache: 'no-store',
                }).catch(() => null);

                if (apiRes && apiRes.ok) {
                    const apiData = (await apiRes.json()) as {
                        cards?: MarvelCardType[];
                    };
                    if (Array.isArray(apiData.cards) && apiData.cards.length > 0) {
                        loadedCards = apiData.cards.map((c) =>
                            normalizeMarvelCard(c)
                        );
                    }
                }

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

                const {
                    data: { user },
                } = await supabase.auth.getUser();

                if (cancelled) return;
                if (!user) {
                    setProfile(null);
                    setOwnedUniqueCount(0);
                    return;
                }

                const { data: prof } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', user.id)
                    .single();

                if (cancelled) return;
                if (prof) setProfile(prof as PlayerProfile);

                const { data: ownedRows } = await supabase
                    .from('user_cards')
                    .select('card_id')
                    .eq('user_id', user.id)
                    .gt('quantity', 0)
                    .range(0, 4999);

                if (!cancelled) {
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
                }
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

    const [demoLastFreePack, setDemoLastFreePack] = useState<string | null>(null);

    const activeLastFreePack = profile ? profile.last_free_pack : demoLastFreePack;
    const freeStackState = getFreePackStackState(activeLastFreePack, nowMs);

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

    async function handleOpenPack(packType: PackType, packCount: number = 1) {
        setBannerMsg(null);

        if (!profile) {
            router.push('/login');
            return;
        }

        const safeCount = packType === 'free' ? packCount : 1;

        setOpeningPack(packType);
        setCeremonyPack(packType);
        setCeremonyPackCount(safeCount);
        setCeremonyDemo(false);
        setCeremonySession((s) => s + 1);
        setOpenedCards([]);
        setIsCeremonyOpen(true);

        try {
            const res = await fetch('/api/open-pack', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ packType, packCount: safeCount }),
            });

            const data = await res.json();
            if (!res.ok) {
                setIsCeremonyOpen(false);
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
            setOpenedCards(pulled);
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
            setIsCeremonyOpen(false);
            setBannerMsg({
                type: 'error',
                text: 'Erreur réseau lors de l’ouverture du booster.',
            });
        } finally {
            setOpeningPack(null);
        }
    }

    function handleDemoOpen(packType: PackType, packCount: number = 1) {
        setBannerMsg(null);
        const safeCount = packType === 'free' ? packCount : 1;

        if (packType === 'free') {
            const consumed = consumeFreePackCharge(
                demoLastFreePack,
                Date.now(),
                safeCount
            );
            if (!consumed) return;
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
        setCeremonyPack(packType);
        setCeremonyPackCount(safeCount);
        setCeremonyDemo(true);
        setCeremonySession((s) => s + 1);
        setOpenedCards(simulated);
        setIsCeremonyOpen(true);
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
            ? Math.min(100, Math.round((ownedUniqueCount / totalCatalogCount) * 100))
            : 0;

    return (
        <div className="min-h-screen bg-[#040906] text-zinc-100">
            <Navbar
                isLoggedIn={Boolean(profile)}
                username={profile?.username}
                credits={profile?.credits}
            />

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
                                    ÉDITION SPÉCIALE • 16 DÉCEMBRE
                                </span>
                            </div>

                            <h1 className="font-comic-display italic text-3xl sm:text-5xl md:text-6xl font-black leading-[0.94] text-white comic-text-outline drop-shadow-[0_6px_24px_rgba(0,0,0,0.95)]">
                                L&apos;ÈRE DE DOOM APPROCHE : BOOSTERS{' '}
                                <span className="text-[#4ade80]">DOOMSDAY</span>
                            </h1>

                            <p className="text-sm sm:text-base text-zinc-200 max-w-xl leading-relaxed">
                                Le Multivers converge vers le{' '}
                                <strong className="text-[#a3e635]">16 décembre</strong>. Choisis
                                ton sachet scellé en aluminium foil, inspecte les taux au dos,
                                déchire la soudure supérieure et recrute tes héros et vilains
                                avant l&apos;arrivée de Fatalis.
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

                    {/* DOOMSDAY CLOCK — Compte à rebours officiel jusqu'au 16 décembre */}
                    <DoomsdayClock />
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
                                  void handleOpenPack('free', cnt);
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
                                  void handleOpenPack(ceremonyPack, 1);
                              }
                          }
                        : undefined
                }
                onClose={() => setIsCeremonyOpen(false)}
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
'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Navbar } from '@/components/ui/Navbar';
import { MarvelCard } from '@/components/cards/MarvelCard';
import { BoosterPackCard } from '@/components/boosters/BoosterPack3D';
import { useBoosterShop } from '@/hooks/useBoosterShop';
import {
    CLASSIC_PACK_IDS,
    PACK_DEFINITIONS,
    RARITY_METADATA,
    RECYCLE_VALUES,
} from '@/services/tcg-config';
import { CardRarity } from '@/types/tcg';
import {
    ArrowRight,
    Coins,
    Crown,
    Layers,
    Sparkles,
    Trophy,
} from 'lucide-react';

const PackOpeningModal = dynamic(
    () =>
        import('@/components/boosters/PackOpeningModal').then(
            (m) => m.PackOpeningModal
        ),
    { ssr: false }
);

const CardDetailModal = dynamic(
    () =>
        import('@/components/cards/CardDetailModal').then(
            (m) => m.CardDetailModal
        ),
    { ssr: false }
);

export default function ShopPage() {
    const {
        profile,
        totalCatalogCount,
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
    } = useBoosterShop();

    const rarityTiers: CardRarity[] = [
        'common',
        'rare',
        'epic',
        'legendary',
        'mythic',
    ];

    return (
        <div className="min-h-screen bg-[#07090f] text-zinc-100 pb-20 md:pb-8">
            <Navbar
                isLoggedIn={Boolean(profile)}
                username={profile?.username}
                credits={profile?.credits}
            />

            {/* Bandeau Hero Marvel Comics : compact, percutant & encré */}
            <section className="relative overflow-hidden border-b-2 border-black shadow-[0_8px_28px_rgba(0,0,0,0.8)]">
                <Image
                    src="/boosters/vault-bg.jpg"
                    alt=""
                    fill
                    priority
                    sizes="100vw"
                    aria-hidden="true"
                    className="pointer-events-none object-cover object-center opacity-30"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#07090f]/75 via-[#07090f]/60 to-[#07090f]" />
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(236,29,36,0.22),transparent_65%)]" />
                <div className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-35" />

                <div className="relative mx-auto max-w-6xl px-4 py-7 sm:py-10">
                    <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
                        <div className="max-w-xl space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="marvel-brick px-2 py-0.5 text-sm">
                                    MARVEL
                                </span>
                                <span className="comics-brick rounded-[3px] px-2.5 py-1 text-[10px]">
                                    COMICS
                                </span>
                                <span className="font-mono text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
                                    BOOSTERS CLASSIQUES • 3D FOIL
                                </span>
                            </div>

                            <h1 className="font-comic-display italic text-3xl sm:text-5xl font-black leading-[0.94] text-white comic-text-outline">
                                DÉCHIRE TES BOOSTERS{' '}
                                <span className="text-[#facc15]">
                                    MARVEL COMICS
                                </span>
                            </h1>

                            <p className="text-sm text-zinc-200 leading-relaxed">
                                Fais pivoter tes sachets en 3D, déchire le foil
                                métallisé et complète ton album officiel des
                                héros et vilains Marvel.
                            </p>
                        </div>

                        {/* Module Progression Album (connecté) ou Bonus Recrue (visiteur) */}
                        {profile && totalCatalogCount > 0 ? (
                            <div className="w-full lg:w-80 rounded-2xl surface-comic-panel p-4 space-y-2">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Trophy className="w-4 h-4 text-[#facc15]" />
                                        <span className="font-comic-display text-base font-extrabold tracking-wider text-white">
                                            Progression Album
                                        </span>
                                    </div>
                                    <Link
                                        href="/profil"
                                        className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#facc15] hover:text-amber-200"
                                    >
                                        Mon Profil{' '}
                                        <ArrowRight className="w-3 h-3" />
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
                                <div className="w-full lg:w-auto rounded-2xl surface-comic-panel p-4 sm:px-5 flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
                                    <div className="space-y-0.5">
                                        <div className="font-comic-display text-base font-black tracking-wide text-[#facc15]">
                                            500 CRÉDITS OFFERTS À L&apos;INSCRIPTION
                                        </div>
                                        <p className="text-xs text-zinc-300">
                                            Sauvegarde ton album, tes vitrines
                                            et ouvre tes premiers boosters.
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

            <main className="mx-auto max-w-6xl px-3 sm:px-4 py-7 sm:py-9 space-y-8 sm:space-y-10">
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

                {/* Présentoir épuré des Boosters Classiques (2 colonnes centrées) */}
                <section
                    aria-label="Boosters Classiques Marvel"
                    className="space-y-5"
                >
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                        <div>
                            <div className="inline-flex items-center gap-1.5 -skew-x-6 border-2 border-black bg-[#facc15] px-2.5 py-0.5 font-comic-display text-xs font-black uppercase tracking-wider text-zinc-950 shadow-[2px_2px_0_#000] mb-1.5">
                                ★ BOOSTERS CLASSIQUES ★
                            </div>
                            <h2 className="font-comic-display italic text-2xl sm:text-3xl font-black tracking-wide text-white comic-text-outline">
                                Présentoir Officiel 3D
                            </h2>
                        </div>

                        <Link
                            href="/boosters/special"
                            className="inline-flex items-center gap-2 self-start sm:self-auto rounded-xl border-2 border-black bg-gradient-to-r from-amber-500/20 to-[#ec1d24]/20 hover:from-amber-500/30 hover:to-[#ec1d24]/30 px-3.5 py-2 font-comic-display text-sm font-black tracking-wider text-[#facc15] shadow-[3px_3px_0_#000] transition"
                        >
                            <Crown className="w-4 h-4 text-[#facc15]" />
                            <span>Voir les Boosters Spéciaux</span>
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-7 max-w-4xl mx-auto">
                        {CLASSIC_PACK_IDS.map((packId) => {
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

                {/* Bannière Comics dédiée vers la page Boosters Spéciaux */}
                <section className="relative overflow-hidden rounded-2xl surface-comic-panel p-5 sm:p-6">
                    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_right,rgba(250,204,21,0.16),transparent_60%)]" />
                    <div className="pointer-events-none absolute inset-0 bg-comic-halftone-gold opacity-35" />
                    <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black uppercase tracking-[0.2em] text-[#facc15]">
                                <Sparkles className="w-3.5 h-3.5" />
                                ÉDITIONS COLLECTOR & MULTIVERS
                            </div>
                            <h2 className="font-comic-display italic text-2xl sm:text-3xl font-black text-white">
                                Envie de taux Légendaire & Mythique boostés ?
                            </h2>
                            <p className="text-xs sm:text-sm text-zinc-300 max-w-xl">
                                Découvre les boosters{' '}
                                <strong className="text-amber-300">
                                    Avengers Élite
                                </strong>{' '}
                                et{' '}
                                <strong className="text-amber-300">
                                    Cosmique Infinity (0% Commune)
                                </strong>{' '}
                                dans la salle des éditions spéciales.
                            </p>
                        </div>

                        <Link
                            id="cta-special-boosters"
                            href="/boosters/special"
                            className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-[#facc15] hover:bg-amber-300 px-5 py-3 font-comic-display text-base font-black tracking-wider text-zinc-950 shadow-[4px_4px_0_#000] transition"
                        >
                            <Crown className="w-4 h-4" />
                            <span>Boosters Spéciaux</span>
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                </section>

                {/* Dernier tirage révélé */}
                <AnimatePresence>
                    {openedCards.length > 0 && !isCeremonyOpen && (
                        <motion.section
                            initial={{ opacity: 0, y: 18 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className="rounded-2xl surface-comic-panel p-6 space-y-5"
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

                {/* Barème compact des Raretés & Forge */}
                <section className="rounded-2xl surface-comic-panel p-5 space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <h2 className="font-comic-display text-lg font-black tracking-wide text-white">
                            Raretés & Valeurs de Forge (Doublons)
                        </h2>
                        <span className="font-mono text-[11px] text-zinc-400">
                            Recycle tes doublons dans l&apos;Album contre des CR
                        </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {rarityTiers.map((rar) => {
                            const meta = RARITY_METADATA[rar];
                            return (
                                <div
                                    key={rar}
                                    className="flex items-center justify-between rounded-xl border-2 border-black bg-black/50 px-3 py-2.5 shadow-[2px_2px_0_#000]"
                                >
                                    <div className="flex items-center gap-1.5">
                                        <span
                                            className={`h-2.5 w-2.5 rounded-full ${meta.dotColor}`}
                                        />
                                        <span
                                            className={`font-comic-display text-xs font-bold tracking-wider ${meta.colorText}`}
                                        >
                                            {meta.label}
                                        </span>
                                    </div>
                                    <span className="inline-flex items-center gap-0.5 font-mono text-xs font-bold text-amber-300">
                                        <Coins className="w-3 h-3 text-amber-400" />
                                        +{RECYCLE_VALUES[rar]}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </section>
            </main>

            {isCeremonyOpen && (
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
                    onClose={closeCeremony}
                    onInspectCard={(card, quantity) =>
                        setInspectedCard({ card, quantity })
                    }
                />
            )}

            {inspectedCard && (
                <CardDetailModal
                    card={inspectedCard.card}
                    quantity={inspectedCard.quantity}
                    onClose={() => setInspectedCard(null)}
                />
            )}
        </div>
    );
}
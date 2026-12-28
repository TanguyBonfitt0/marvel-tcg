'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Navbar } from '@/components/ui/Navbar';
import { MarvelCard } from '@/components/cards/MarvelCard';
import { BoosterPackCard } from '@/components/boosters/BoosterPack3D';
import { useBoosterShop } from '@/hooks/useBoosterShop';
import {
    BUILDINGS_PACK_COMING_SOON,
    PACK_DEFINITIONS,
    SPECIAL_PACK_IDS,
} from '@/services/tcg-config';
import {
    ArrowLeft,
    Building2,
    Crown,
    Layers,
    Sparkles,
    Zap,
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

export default function SpecialBoostersPage() {
    const {
        profile,
        buildingCatalogCount,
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
        handleOpenPack,
        handleDemoOpen,
        handleConfirmTearPack,
        closeCeremony,
    } = useBoosterShop();

    return (
        <div className="min-h-screen bg-[#07090f] text-zinc-100 pb-20 md:pb-8">
            <Navbar
                isLoggedIn={Boolean(profile)}
                username={profile?.username}
                credits={profile?.credits}
            />

            {/* Hero Boutique Boosters Spéciaux */}
            <section className="relative overflow-hidden border-b-2 border-black bg-[#090c14] shadow-[0_8px_28px_rgba(0,0,0,0.8)]">
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(250,204,21,0.22),transparent_65%)]" />
                <div className="pointer-events-none absolute inset-0 bg-comic-halftone-gold opacity-45" />

                <div className="relative mx-auto max-w-7xl px-4 py-7 sm:py-10">
                    <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
                        <div className="max-w-2xl space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <Link
                                    href="/"
                                    className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] hover:bg-white/[0.12] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-300 hover:text-white transition"
                                >
                                    <ArrowLeft className="w-3 h-3" />
                                    Accueil
                                </Link>
                                <span className="comics-brick rounded-[3px] px-2.5 py-1 text-[10px]">
                                    ★ BOUTIQUE OFFICIELLE ★
                                </span>
                            </div>

                            <h1 className="font-comic-display italic text-3xl sm:text-5xl font-black leading-[0.95] text-white comic-text-outline">
                                BOOSTERS{' '}
                                <span className="text-[#facc15]">
                                    MARVEL
                                </span>
                            </h1>

                            <p className="text-sm text-zinc-300 max-w-xl leading-relaxed">
                                Utilise tes crédits S.H.I.E.L.D. pour ouvrir les
                                séries Marvel Origins, Avengers Élite, Cosmique
                                Infinity et le nouveau Booster Lieux &amp;
                                Bâtiments.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <div className="rounded-xl border-2 border-black bg-black/70 px-3.5 py-2.5 shadow-[3px_3px_0_#000] flex items-center gap-2">
                                <Crown className="w-4 h-4 text-[#facc15]" />
                                <div className="leading-tight">
                                    <div className="font-mono text-[9px] uppercase tracking-wider text-zinc-400">
                                        Avengers Élite
                                    </div>
                                    <div className="font-comic-display text-base font-black text-[#facc15]">
                                        TAUX BOOSTÉS
                                    </div>
                                </div>
                            </div>
                            <div className="rounded-xl border-2 border-black bg-black/70 px-3.5 py-2.5 shadow-[3px_3px_0_#000] flex items-center gap-2">
                                <Zap className="w-4 h-4 text-[#ec1d24]" />
                                <div className="leading-tight">
                                    <div className="font-mono text-[9px] uppercase tracking-wider text-zinc-400">
                                        Cosmique Infinity
                                    </div>
                                    <div className="font-comic-display text-base font-black text-white">
                                        15% LÉGENDAIRE
                                    </div>
                                </div>
                            </div>
                            <div className="rounded-xl border-2 border-sky-400/40 bg-slate-950/85 px-3.5 py-2.5 shadow-[3px_3px_0_#000] flex items-center gap-2">
                                <Building2 className="w-4 h-4 text-sky-400" />
                                <div className="leading-tight">
                                    <div className="font-mono text-[9px] uppercase tracking-wider text-sky-300/90">
                                        Lieux &amp; Bâtiments
                                    </div>
                                    <div className="font-comic-display text-base font-black text-amber-300">
                                        100% BÂTIMENTS
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <main className="mx-auto max-w-[1440px] px-3 sm:px-4 py-7 sm:py-10 space-y-8">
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

                {/* Présentoir des 4 Boosters Payants (2×2 spacieux sur laptop, 4 colonnes sur grand écran) */}
                <section
                    aria-label="Boosters Marvel"
                    className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-7"
                >
                    {SPECIAL_PACK_IDS.map((packId) => {
                        const def = PACK_DEFINITIONS[packId];
                        const notEnoughCredits =
                            profile !== null && profile.credits < def.cost;
                        const isBusy = openingPack !== null || loadingInit;
                        const isBuildings = packId === 'buildings';
                        const isBuildingsComingSoon =
                            isBuildings && BUILDINGS_PACK_COMING_SOON;
                        const buildingsEmpty =
                            isBuildings &&
                            !loadingInit &&
                            buildingCatalogCount === 0;

                        return (
                            <BoosterPackCard
                                key={packId}
                                packType={packId}
                                isLoggedIn={Boolean(profile)}
                                notEnoughCredits={notEnoughCredits}
                                isBusy={isBusy}
                                isOpeningThis={openingPack === packId}
                                unavailableReason={
                                    isBuildingsComingSoon
                                        ? 'Bientôt disponible'
                                        : buildingsEmpty
                                          ? 'Aucun bâtiment en base pour le moment'
                                          : null
                                }
                                availabilityLabel={
                                    isBuildingsComingSoon
                                        ? buildingCatalogCount > 0
                                            ? `${buildingCatalogCount} lieux en préparation`
                                            : 'Nouvelle série en préparation'
                                        : isBuildings &&
                                            buildingCatalogCount > 0
                                          ? `${buildingCatalogCount} bâtiment${buildingCatalogCount > 1 ? 's' : ''} au tirage`
                                          : null
                                }
                                onOpenPack={handleOpenPack}
                                onDemoOpen={handleDemoOpen}
                            />
                        );
                    })}
                </section>

                {/* Dernier tirage spécial révélé */}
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
                                            ? 'Dernière Simulation'
                                            : 'Dernier Tirage'}{' '}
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
                                        Masquer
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
                    canOpenAnother={
                        ceremonyDemo
                            ? Boolean(ceremonyPack)
                            : Boolean(
                                  ceremonyPack &&
                                      profile &&
                                      profile.credits >=
                                          PACK_DEFINITIONS[ceremonyPack].cost
                              )
                    }
                    openAnotherLabel={
                        ceremonyPack && !ceremonyDemo
                            ? `Ouvrir un autre (${PACK_DEFINITIONS[ceremonyPack].cost} CR)`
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

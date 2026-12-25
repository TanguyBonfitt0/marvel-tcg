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
import { PACK_DEFINITIONS } from '@/services/tcg-config';
import { ArrowRight, Layers, Sparkles, Trophy } from 'lucide-react';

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

    const isBusy = openingPack !== null || loadingInit;

    return (
        <div className="min-h-screen bg-[#07090f] text-zinc-100 pb-20 md:pb-10">
            <Navbar
                isLoggedIn={Boolean(profile)}
                username={profile?.username}
                credits={profile?.credits}
            />

            {/* Hero Marvel Comics compact */}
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

                <div className="relative mx-auto max-w-5xl px-4 py-6 sm:py-8">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
                        <div className="max-w-lg space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="marvel-brick px-2 py-0.5 text-sm">
                                    MARVEL
                                </span>
                                <span className="comics-brick rounded-[3px] px-2.5 py-1 text-[10px]">
                                    COMICS
                                </span>
                                <span className="font-mono text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
                                    SÉRIE 01
                                </span>
                            </div>

                            <h1 className="font-comic-display italic text-3xl sm:text-5xl font-black leading-[0.94] text-white comic-text-outline">
                                TON BOOSTER{' '}
                                <span className="text-[#facc15]">
                                    DU JOUR
                                </span>
                            </h1>

                            <p className="text-sm text-zinc-200 leading-relaxed">
                                Un booster S.H.I.E.L.D. gratuit toutes les 10
                                minutes. Collectionne les héros et vilains de
                                l&apos;univers Marvel.
                            </p>
                        </div>

                        {profile && totalCatalogCount > 0 ? (
                            <div className="w-full md:w-76 rounded-2xl surface-comic-panel p-4 space-y-2">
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
                                <div className="w-full md:w-auto rounded-2xl surface-comic-panel p-4 sm:px-5 flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
                                    <div className="space-y-0.5">
                                        <div className="font-comic-display text-base font-black tracking-wide text-[#facc15]">
                                            500 CRÉDITS OFFERTS
                                        </div>
                                        <p className="text-xs text-zinc-300">
                                            Crée ton compte pour sauvegarder ta
                                            collection.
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

            <main className="relative mx-auto max-w-5xl px-3 sm:px-4 py-8 sm:py-10 space-y-10">
                {bannerMsg && (
                    <div
                        className={`mx-auto max-w-md rounded-xl border-2 border-black px-4 py-3 text-sm font-semibold shadow-[3px_3px_0_#000] ${
                            bannerMsg.type === 'error'
                                ? 'bg-red-950/85 text-red-200'
                                : 'bg-sky-950/85 text-sky-200'
                        }`}
                    >
                        {bannerMsg.text}
                    </div>
                )}

                {/* Scène centrale dédiée au Booster Quotidien */}
                <section
                    aria-label="Booster Quotidien S.H.I.E.L.D."
                    className="relative flex flex-col items-center justify-center"
                >
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-10 h-96 w-full max-w-xl bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.16),transparent_70%)]"
                    />
                    <div className="relative w-full max-w-[430px]">
                        <BoosterPackCard
                            packType="free"
                            isLoggedIn={Boolean(profile)}
                            lastFreePackIso={activeLastFreePack}
                            notEnoughCredits={false}
                            isBusy={isBusy}
                            isOpeningThis={openingPack === 'free'}
                            onOpenPack={handleOpenPack}
                            onDemoOpen={handleDemoOpen}
                        />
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
                            ? `Ouvrir le suivant (${freeStackState.available}/${freeStackState.maxStack})`
                            : ceremonyPack && !ceremonyDemo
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
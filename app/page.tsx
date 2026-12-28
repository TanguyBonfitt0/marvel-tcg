'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { Navbar } from '@/components/ui/Navbar';
import { MarvelCard } from '@/components/cards/MarvelCard';
import { BoosterPackCard } from '@/components/boosters/BoosterPack3D';
import { useBoosterShop } from '@/hooks/useBoosterShop';
import { PACK_DEFINITIONS, RARITY_METADATA } from '@/services/tcg-config';
import {
    ArrowRight,
    Cpu,
    Layers,
    Package,
    Shield,
    Sparkles,
    Swords,
    Trophy,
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

const HOME_RARITY_PILLS = [
    'common',
    'rare',
    'epic',
    'legendary',
    'mythic',
] as const;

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

    const hqPortals = [
        {
            href: '/boosters/special',
            title: 'Boosters',
            subtitle: 'Éditions Spéciales, Cosmiques & Bâtiments',
            tag: 'BOUTIQUE',
            icon: Package,
            accentBorder: 'hover:border-[#facc15]',
            iconWrap: 'bg-[#ec1d24] text-white',
            tagClass: 'text-[#facc15]',
        },
        {
            href: '/collection',
            title: 'Album & Vitrines',
            subtitle: 'Tes héros, vilains, lieux & vitrines',
            tag: 'COLLECTION',
            icon: Layers,
            accentBorder: 'hover:border-amber-400',
            iconWrap: 'bg-[#facc15] text-zinc-950',
            tagClass: 'text-amber-300',
        },
        {
            href: '/forge',
            title: 'Laboratoire Stark',
            subtitle: 'Convertis tes doublons en Crédits',
            tag: 'FORGE STARK',
            icon: Cpu,
            accentBorder: 'hover:border-sky-400',
            iconWrap: 'bg-sky-400 text-zinc-950',
            tagClass: 'text-sky-300',
        },
        {
            href: '/arena',
            title: 'Arène Marvel',
            subtitle: 'Compose ton deck & défie le Multivers',
            tag: 'COMBAT',
            icon: Swords,
            accentBorder: 'hover:border-red-400',
            iconWrap: 'bg-gradient-to-br from-[#ec1d24] to-amber-500 text-white',
            tagClass: 'text-red-300',
        },
    ];

    return (
        <div className="min-h-screen bg-[#07090f] text-zinc-100 pb-24 md:pb-12 relative overflow-x-clip">
            {/* Fond comics immersif global */}
            <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(236,29,36,0.16),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(14,165,233,0.12),transparent_55%)]"
            />
            <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 bg-comic-halftone opacity-25"
            />

            <Navbar
                isLoggedIn={Boolean(profile)}
                username={profile?.username}
                credits={profile?.credits}
            />

            {/* =========================================================
                EN-TÊTE MARVEL TCG — COUVERTURE COLLECTOR
               ========================================================= */}
            <section className="relative overflow-hidden border-b-2 border-black shadow-[0_10px_32px_rgba(0,0,0,0.85)]">
                <Image
                    src="/boosters/vault-bg.jpg"
                    alt=""
                    fill
                    priority
                    sizes="100vw"
                    aria-hidden="true"
                    className="pointer-events-none object-cover object-center opacity-35 scale-[1.02]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#07090f]/70 via-[#07090f]/55 to-[#07090f]" />
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(236,29,36,0.3),transparent_58%),radial-gradient(ellipse_at_top_right,rgba(250,204,21,0.14),transparent_55%)]" />
                <div className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-40" />

                <div className="relative mx-auto max-w-6xl px-4 py-6 sm:py-8">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
                        <div className="max-w-2xl space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="marvel-brick px-2.5 py-0.5 text-base sm:text-lg">
                                    MARVEL
                                </span>
                                <span className="comics-brick rounded-[3px] px-2.5 py-1 text-[10px] sm:text-[11px]">
                                    TCG • SÉRIE 01
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/60 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-sky-300">
                                    <Shield className="w-3 h-3" />
                                    ÉDITION COLLECTOR
                                </span>
                            </div>

                            <h1 className="font-comic-display italic text-4xl sm:text-5xl lg:text-[54px] font-black leading-[0.92] text-white comic-text-outline">
                                TON BOOSTER{' '}
                                <span className="text-[#facc15]">DU JOUR</span>
                            </h1>

                            <p className="text-sm sm:text-[15px] text-zinc-200 leading-relaxed max-w-xl">
                                Un booster S.H.I.E.L.D. gratuit toutes les 10
                                minutes. Collectionne les héros, vilains et
                                lieux cultes de l&apos;univers Marvel.
                            </p>
                        </div>

                        {profile && totalCatalogCount > 0 ? (
                            <div className="w-full lg:w-[340px] rounded-2xl surface-comic-panel p-4 sm:p-5 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <span className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-black bg-[#facc15] text-zinc-950 shadow-[2px_2px_0_#000]">
                                            <Trophy className="w-4 h-4" />
                                        </span>
                                        <span className="font-comic-display text-base font-black tracking-wider text-white">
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
                                    <span className="text-xl font-black text-white">
                                        {ownedUniqueCount}{' '}
                                        <span className="text-xs font-normal text-zinc-400">
                                            / {totalCatalogCount} cartes
                                        </span>
                                    </span>
                                    <span className="rounded bg-[#facc15]/15 border border-[#facc15]/35 px-2 py-0.5 text-xs font-black text-[#facc15]">
                                        {completionPct}%
                                    </span>
                                </div>

                                <div className="h-3 w-full rounded-full border-2 border-black bg-zinc-900 overflow-hidden">
                                    <div
                                        style={{ width: `${completionPct}%` }}
                                        className="h-full rounded-full bg-gradient-to-r from-[#ec1d24] via-amber-400 to-[#facc15] transition-all duration-500"
                                    />
                                </div>
                            </div>
                        ) : (
                            !loadingInit && (
                                <div className="w-full lg:w-[360px] rounded-2xl surface-comic-panel p-4 sm:p-5 space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="comics-brick rounded px-2 py-0.5 text-[10px]">
                                            BIENVENUE AGENT
                                        </span>
                                        <span className="font-mono text-[11px] font-black text-[#facc15]">
                                            +500 CR OFFERTS
                                        </span>
                                    </div>
                                    <p className="text-xs sm:text-sm text-zinc-200 leading-snug">
                                        Crée ton dossier S.H.I.E.L.D. pour
                                        sauvegarder ton album, tes vitrines et
                                        tes crédits.
                                    </p>
                                    <Link
                                        id="hero-register-cta"
                                        href="/login"
                                        className="w-full justify-center inline-flex items-center gap-2 rounded-xl border-2 border-black bg-[#ec1d24] hover:bg-red-500 px-4 py-2.5 font-comic-display text-sm font-black tracking-wider text-white shadow-[3px_3px_0_#000000] transition"
                                    >
                                        <span>Rejoindre le QG Marvel</span>
                                        <ArrowRight className="w-4 h-4" />
                                    </Link>
                                </div>
                            )
                        )}
                    </div>
                </div>
            </section>

            <main className="relative z-10 mx-auto max-w-6xl px-3 sm:px-4 py-7 sm:py-9 space-y-10">
                {bannerMsg && (
                    <div
                        className={`mx-auto max-w-xl rounded-xl border-2 border-black px-4 py-3 text-sm font-semibold shadow-[3px_3px_0_#000] ${
                            bannerMsg.type === 'error'
                                ? 'bg-red-950/85 text-red-200'
                                : 'bg-sky-950/85 text-sky-200'
                        }`}
                    >
                        {bannerMsg.text}
                    </div>
                )}

                {/* =========================================================
                    VITRINE CENTRALE : BOOSTER QUOTIDIEN + PORTAILS QG MARVEL
                   ========================================================= */}
                <section
                    aria-label="Booster Quotidien S.H.I.E.L.D."
                    className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center"
                >
                    {/* Scène Collector dédiée exclusivement au Booster Quotidien */}
                    <div className="lg:col-span-7 relative overflow-hidden rounded-3xl surface-comic-panel p-5 sm:p-7">
                        {/* Rayons starburst comics + projecteur S.H.I.E.L.D. */}
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute -inset-12 bg-comic-starburst opacity-85"
                        />
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(56,189,248,0.22),rgba(236,29,36,0.08)_46%,transparent_72%)]"
                        />
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#ec1d24] via-[#facc15] to-sky-400"
                        />

                        {/* Bandeau Collector en haut de la scène */}
                        <div className="relative z-10 mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                            <div className="flex items-center gap-2">
                                <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-black bg-[#ec1d24] text-white shadow-[1.5px_1.5px_0_#000]">
                                    <Zap className="w-3.5 h-3.5 fill-white" />
                                </span>
                                <span className="font-comic-display text-sm sm:text-base font-black tracking-wider text-white">
                                    DISTRIBUTION QUOTIDIENNE S.H.I.E.L.D.
                                </span>
                            </div>

                            <span
                                className={`inline-flex items-center gap-1.5 rounded-full border border-black px-2.5 py-0.5 font-mono text-[11px] font-black shadow-[2px_2px_0_#000] ${
                                    freeStackState.available > 0
                                        ? 'bg-[#facc15] text-zinc-950'
                                        : 'bg-zinc-900 text-sky-300'
                                }`}
                            >
                                <span
                                    className={`h-2 w-2 rounded-full ${
                                        freeStackState.available > 0
                                            ? 'bg-[#ec1d24] animate-pulse'
                                            : 'bg-sky-400'
                                    }`}
                                />
                                {freeStackState.available > 0
                                    ? `${freeStackState.available}/${freeStackState.maxStack} PRÊT${freeStackState.available > 1 ? 'S' : ''}`
                                    : 'RECHARGE EN COURS'}
                            </span>
                        </div>

                        {/* Booster Quotidien au centre du projecteur */}
                        <div className="relative z-10 mx-auto w-full max-w-[420px]">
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
                    </div>

                    {/* Panneau latéral QG Marvel Comics */}
                    <div className="lg:col-span-5 space-y-5">
                        <div className="rounded-2xl surface-comic-panel p-5 space-y-4">
                            <div className="flex items-center justify-between border-b border-white/10 pb-3">
                                <div>
                                    <span className="font-mono text-[10px] font-black uppercase tracking-[0.22em] text-[#facc15]">
                                        QUARTIER GÉNÉRAL
                                    </span>
                                    <h2 className="font-comic-display italic text-2xl font-black text-white leading-none mt-0.5">
                                        EXPLORE MARVEL TCG
                                    </h2>
                                </div>
                                <span className="marvel-brick px-2 py-0.5 text-xs">
                                    QG
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                                {hqPortals.map((portal) => {
                                    const Icon = portal.icon;
                                    return (
                                        <Link
                                            key={portal.href}
                                            href={portal.href}
                                            className={`group flex items-center justify-between gap-3 rounded-xl border-2 border-black bg-[#0b101c]/95 p-3.5 shadow-[3px_3px_0_#000] transition hover:-translate-y-0.5 ${portal.accentBorder}`}
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div
                                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-black shadow-[2px_2px_0_#000] ${portal.iconWrap}`}
                                                >
                                                    <Icon className="w-5 h-5" />
                                                </div>
                                                <div className="min-w-0">
                                                    <div
                                                        className={`font-mono text-[9px] font-black uppercase tracking-[0.18em] ${portal.tagClass}`}
                                                    >
                                                        {portal.tag}
                                                    </div>
                                                    <div className="font-comic-display text-lg font-black text-white leading-tight truncate">
                                                        {portal.title}
                                                    </div>
                                                    <p className="text-[11px] text-zinc-400 truncate">
                                                        {portal.subtitle}
                                                    </p>
                                                </div>
                                            </div>
                                            <ArrowRight className="w-4 h-4 shrink-0 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#facc15]" />
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Bandeau Chasse aux Raretés */}
                        <div className="rounded-2xl surface-comic-panel p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="font-comic-display text-sm font-black tracking-wider text-white flex items-center gap-1.5">
                                    <Sparkles className="w-4 h-4 text-[#facc15]" />
                                    RARETÉS DE LA SÉRIE
                                </span>
                                <span className="font-mono text-[10px] font-bold text-zinc-400">
                                    5 CARTES / BOOSTER
                                </span>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                                {HOME_RARITY_PILLS.map((rar) => {
                                    const meta = RARITY_METADATA[rar];
                                    return (
                                        <span
                                            key={rar}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-black bg-black/65 px-2.5 py-1 shadow-[2px_2px_0_#000]"
                                        >
                                            <span
                                                className={`h-2 w-2 rounded-full ${meta.dotColor}`}
                                            />
                                            <span
                                                className={`font-comic-display text-xs font-extrabold tracking-wider ${meta.colorText}`}
                                            >
                                                {meta.label}
                                            </span>
                                        </span>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </section>

                {/* Dernier tirage révélé */}
                {openedCards.length > 0 && !isCeremonyOpen && (
                    <section className="animate-ui-slide-up rounded-2xl surface-comic-panel p-6 space-y-5">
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
                            <div className="flex flex-wrap items-center gap-4">
                                {profile && (
                                    <>
                                        <Link
                                            href="/collection"
                                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#facc15] hover:text-amber-200"
                                        >
                                            <Layers className="w-3.5 h-3.5" />
                                            Ouvrir mon album
                                        </Link>
                                        <Link
                                            href="/forge"
                                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 hover:text-sky-200"
                                        >
                                            <Cpu className="w-3.5 h-3.5" />
                                            Laboratoire Stark
                                        </Link>
                                    </>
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
                    </section>
                )}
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
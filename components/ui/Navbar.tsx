'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { DEMO_SELF_ID, loadDemoCommunityState } from '@/lib/trade-helpers';
import {
    ArrowLeftRight,
    Coins,
    Layers,
    LogOut,
    Package,
    ShieldCheck,
    Swords,
    Users,
} from 'lucide-react';
import { DoomsdayNavbarStrip } from '@/components/doomsday/DoomsdayClock';

let lastTradesSummaryFetchedAt = 0;
let lastTradesSummaryCount: number | null = null;

interface NavbarProps {
    username?: string | null;
    credits?: number | null;
    isLoggedIn: boolean;
}

export const Navbar = React.memo(function Navbar({
    username,
    credits,
    isLoggedIn,
}: NavbarProps) {
    const pathname = usePathname();
    const router = useRouter();
    const supabaseReady = isSupabaseConfigured();

    const [incomingTradesCount, setIncomingTradesCount] = useState<number>(() => {
        if (supabaseReady) return 0;
        const demo = loadDemoCommunityState();
        return demo.trades.filter(
            (t) => t.status === 'pending' && t.receiverId === DEMO_SELF_ID
        ).length;
    });

    useEffect(() => {
        let cancelled = false;

        const fetchCount = (force = false) => {
            const now = Date.now();
            if (
                !force &&
                lastTradesSummaryFetchedAt > 0 &&
                now - lastTradesSummaryFetchedAt < 30_000
            ) {
                if (!cancelled && lastTradesSummaryCount !== null) {
                    setIncomingTradesCount(lastTradesSummaryCount);
                }
                return;
            }
            lastTradesSummaryFetchedAt = now;
            fetch('/api/trades?summaryOnly=1', { cache: 'no-store' })
                .then((res) => (res.ok ? res.json() : null))
                .then((data: { incomingPendingCount?: number } | null) => {
                    if (
                        !cancelled &&
                        data &&
                        typeof data.incomingPendingCount === 'number'
                    ) {
                        lastTradesSummaryCount = data.incomingPendingCount;
                        setIncomingTradesCount(data.incomingPendingCount);
                    }
                })
                .catch(() => undefined);
        };

        if (supabaseReady && isLoggedIn) {
            fetchCount(false);
        }

        const onTradesUpdated = () => {
            if (!supabaseReady) {
                const demo = loadDemoCommunityState();
                const count = demo.trades.filter(
                    (t) =>
                        t.status === 'pending' && t.receiverId === DEMO_SELF_ID
                ).length;
                if (!cancelled) setIncomingTradesCount(count);
                return;
            }
            if (isLoggedIn) {
                fetchCount(true);
            }
        };

        window.addEventListener('marvel-tcg-trades-updated', onTradesUpdated);
        return () => {
            cancelled = true;
            window.removeEventListener(
                'marvel-tcg-trades-updated',
                onTradesUpdated
            );
        };
    }, [supabaseReady, isLoggedIn]);

    async function handleLogout() {
        const supabase = createClient();
        await supabase.auth.signOut();
        router.push('/login');
        router.refresh();
    }

    const navItems = [
        { href: '/', label: 'Boosters', icon: Package, id: 'nav-shop' },
        {
            href: '/collection',
            label: 'Album',
            icon: Layers,
            id: 'nav-collection',
        },
        {
            href: '/arena',
            label: 'Arène',
            icon: Swords,
            id: 'nav-arena',
        },
        {
            href: '/players',
            label: 'Joueurs',
            icon: Users,
            id: 'nav-players',
        },
        {
            href: '/trades',
            label: 'Échanges',
            icon: ArrowLeftRight,
            id: 'nav-trades',
            badge: incomingTradesCount,
        },
    ];

    return (
        <>
            <header className="sticky top-0 z-40 border-b border-emerald-500/20 bg-[#040906]/97">
                {/* Bandeau Doomsday Clock en direct jusqu'au 16 décembre */}
                <DoomsdayNavbarStrip />

                {/* Fine ligne lumineuse supérieure style comic / Armure de Doom */}
                <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#22c55e] to-transparent opacity-85" />

                <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 md:gap-3 px-3 md:px-4 py-2.5 md:py-3">
                    <div className="flex items-center gap-4 sm:gap-7 min-w-0">
                        <Link
                            href="/"
                            id="nav-brand-logo"
                            className="group flex items-center gap-2 md:gap-2.5 focus:outline-none shrink-0"
                        >
                            <span className="marvel-brick px-2 md:px-2.5 py-0.5 md:py-1 text-xl md:text-[26px] select-none transition-transform duration-200 group-hover:scale-[1.03]">
                                MARVEL
                            </span>
                            <div className="flex flex-col leading-none">
                                <span className="font-comic-display text-base md:text-xl font-extrabold tracking-wider text-white">
                                    TCG
                                </span>
                                <span className="font-mono text-[8px] md:text-[9px] font-extrabold tracking-[0.22em] text-[#4ade80]">
                                    DOOMSDAY
                                </span>
                            </div>
                        </Link>

                        <nav
                            aria-label="Navigation principale"
                            className="hidden md:flex items-center gap-1 sm:gap-1.5"
                        >
                            {navItems.map((item) => {
                                const Icon = item.icon;
                                const active =
                                    item.href === '/'
                                        ? pathname === '/'
                                        : pathname === item.href ||
                                          pathname.startsWith(`${item.href}/`);
                                const badgeCount = item.badge ?? 0;

                                return (
                                    <Link
                                        key={item.href}
                                        id={item.id}
                                        href={item.href}
                                        className={`relative flex items-center gap-1.5 sm:gap-2 rounded-lg px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold tracking-wide transition-all ${
                                            active
                                                ? 'bg-emerald-500/[0.12] text-white shadow-[inset_0_1px_0_rgba(134,239,172,0.2)]'
                                                : 'text-zinc-400 hover:bg-emerald-500/[0.06] hover:text-zinc-100'
                                        }`}
                                    >
                                        <Icon
                                            className={`w-4 h-4 shrink-0 ${
                                                active
                                                    ? 'text-[#4ade80]'
                                                    : 'text-zinc-400'
                                            }`}
                                        />
                                        <span className="hidden md:inline">
                                            {item.label}
                                        </span>

                                        {badgeCount > 0 && (
                                            <span
                                                title={`${badgeCount} offre(s) d'échange reçue(s)`}
                                                className="inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#16a34a] px-1 font-mono text-[10px] font-extrabold text-white shadow-[0_0_10px_rgba(34,197,94,0.75)]"
                                            >
                                                {badgeCount}
                                            </span>
                                        )}

                                        {active && (
                                            <span className="absolute inset-x-2.5 -bottom-[13px] h-[2px] bg-[#22c55e] shadow-[0_0_10px_#22c55e]" />
                                        )}
                                    </Link>
                                );
                            })}
                        </nav>
                    </div>

                    <div className="flex items-center gap-1.5 md:gap-3 shrink-0">
                        {isLoggedIn ? (
                            <>
                                {/* Module Crédits S.H.I.E.L.D. */}
                                <div
                                    id="navbar-credits-badge"
                                    title="Crédits S.H.I.E.L.D. disponibles"
                                    className="flex items-center gap-1.5 md:gap-2 rounded-lg border border-amber-400/25 bg-gradient-to-b from-amber-500/15 to-amber-950/30 px-2.5 md:px-3 py-1 md:py-1.5 shadow-[inset_0_1px_0_rgba(251,191,36,0.2)]"
                                >
                                    <Coins className="w-3.5 h-3.5 md:w-4 md:h-4 text-amber-400 shrink-0" />
                                    <span className="font-mono text-xs sm:text-sm font-bold text-amber-200">
                                        {(credits ?? 0).toLocaleString('fr-FR')}
                                    </span>
                                    <span className="hidden lg:inline font-mono text-[10px] uppercase tracking-wider text-amber-400/80">
                                        CR
                                    </span>
                                </div>

                                {username && (
                                    <div className="hidden lg:flex items-center gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-950/25 px-2.5 py-1.5 text-xs font-medium text-zinc-200">
                                        <ShieldCheck className="w-3.5 h-3.5 text-[#4ade80]" />
                                        <span className="max-w-[120px] truncate">
                                            {username}
                                        </span>
                                    </div>
                                )}

                                <button
                                    id="navbar-logout-btn"
                                    type="button"
                                    onClick={handleLogout}
                                    title="Déconnexion du QG"
                                    className="rounded-lg border border-white/10 bg-white/[0.04] hover:bg-emerald-500/20 hover:border-emerald-400/40 p-2 text-zinc-400 hover:text-white transition cursor-pointer"
                                >
                                    <LogOut className="w-4 h-4" />
                                </button>
                            </>
                        ) : (
                            <Link
                                id="navbar-login-link"
                                href="/login"
                                className="inline-flex items-center gap-2 rounded-lg border-2 border-black bg-gradient-to-r from-[#15803d] to-[#16a34a] hover:from-[#16a34a] hover:to-[#22c55e] px-3 md:px-4 py-1.5 md:py-2 font-comic-display text-xs md:text-sm font-black tracking-wider text-white shadow-[3px_3px_0_#000000] transition"
                            >
                                <span className="sm:hidden">Connexion</span>
                                <span className="hidden sm:inline">
                                    Connexion Agent
                                </span>
                            </Link>
                        )}
                    </div>
                </div>
            </header>

            {/* Barre de navigation inférieure native style App Mobile (strictement < 768px) */}
            <nav
                id="mobile-bottom-nav"
                aria-label="Navigation mobile"
                className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-emerald-500/25 bg-[#040906]/98 shadow-[0_-8px_24px_rgba(0,0,0,0.75)] pb-[env(safe-area-inset-bottom)]"
            >
                <div className="grid grid-cols-5 h-16">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const active =
                            item.href === '/'
                                ? pathname === '/'
                                : pathname === item.href ||
                                  pathname.startsWith(`${item.href}/`);
                        const badgeCount = item.badge ?? 0;

                        return (
                            <Link
                                key={`mobile-${item.href}`}
                                id={`mobile-${item.id}`}
                                href={item.href}
                                className={`relative flex flex-col items-center justify-center gap-1 transition-colors ${
                                    active
                                        ? 'text-[#4ade80]'
                                        : 'text-zinc-400 active:text-zinc-100'
                                }`}
                            >
                                {active && (
                                    <span className="absolute top-0 inset-x-3 h-[2.5px] rounded-b-full bg-[#22c55e] shadow-[0_0_10px_#22c55e]" />
                                )}
                                <div className="relative">
                                    <Icon className="w-5 h-5" />
                                    {badgeCount > 0 && (
                                        <span className="absolute -right-2.5 -top-1.5 inline-flex min-w-[16px] h-[16px] items-center justify-center rounded-full border border-black bg-[#16a34a] px-1 font-mono text-[9px] font-black text-white shadow-[0_0_8px_rgba(34,197,94,0.8)]">
                                            {badgeCount}
                                        </span>
                                    )}
                                </div>
                                <span className="font-comic-display text-[10px] font-extrabold tracking-wider leading-none">
                                    {item.label}
                                </span>
                            </Link>
                        );
                    })}
                </div>
            </nav>
        </>
    );
});
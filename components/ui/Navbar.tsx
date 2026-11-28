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

interface NavbarProps {
    username?: string | null;
    credits?: number | null;
    isLoggedIn: boolean;
}

export function Navbar({ username, credits, isLoggedIn }: NavbarProps) {
    const pathname = usePathname();
    const router = useRouter();
    const supabaseReady = isSupabaseConfigured();
    const supabase = createClient();

    const [incomingTradesCount, setIncomingTradesCount] = useState<number>(() => {
        if (supabaseReady) return 0;
        const demo = loadDemoCommunityState();
        return demo.trades.filter(
            (t) => t.status === 'pending' && t.receiverId === DEMO_SELF_ID
        ).length;
    });

    useEffect(() => {
        let cancelled = false;

        const fetchCount = () => {
            fetch('/api/trades?summaryOnly=1', { cache: 'no-store' })
                .then((res) => (res.ok ? res.json() : null))
                .then((data: { incomingPendingCount?: number } | null) => {
                    if (
                        !cancelled &&
                        data &&
                        typeof data.incomingPendingCount === 'number'
                    ) {
                        setIncomingTradesCount(data.incomingPendingCount);
                    }
                })
                .catch(() => undefined);
        };

        if (supabaseReady && isLoggedIn) {
            fetchCount();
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
                fetchCount();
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
    }, [supabaseReady, isLoggedIn, pathname]);

    async function handleLogout() {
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
            label: 'Arène 3v3',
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
        <header className="sticky top-0 z-40 border-b border-white/10 bg-[#07080c]/90 backdrop-blur-xl">
            {/* Fine ligne lumineuse supérieure style comic / Stark HUD */}
            <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#ec1d24] to-transparent opacity-85" />

            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
                <div className="flex items-center gap-4 sm:gap-7">
                    <Link
                        href="/"
                        id="nav-brand-logo"
                        className="group flex items-center gap-2.5 focus:outline-none shrink-0"
                    >
                        <span className="marvel-brick px-2.5 py-1 text-2xl sm:text-[26px] select-none transition-transform duration-200 group-hover:scale-[1.03]">
                            MARVEL
                        </span>
                        <div className="hidden xs:flex sm:flex flex-col leading-none">
                            <span className="font-comic-display text-lg sm:text-xl font-extrabold tracking-wider text-white">
                                TCG
                            </span>
                            <span className="font-mono text-[9px] font-bold tracking-[0.2em] text-zinc-400">
                                SÉRIE 01
                            </span>
                        </div>
                    </Link>

                    <nav
                        aria-label="Navigation principale"
                        className="flex items-center gap-1 sm:gap-1.5"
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
                                            ? 'bg-white/[0.08] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                                            : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                                    }`}
                                >
                                    <Icon
                                        className={`w-4 h-4 shrink-0 ${
                                            active
                                                ? 'text-[#ec1d24]'
                                                : 'text-zinc-400'
                                        }`}
                                    />
                                    <span className="hidden md:inline">
                                        {item.label}
                                    </span>

                                    {badgeCount > 0 && (
                                        <span
                                            title={`${badgeCount} offre(s) d'échange reçue(s)`}
                                            className="inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#ec1d24] px-1 font-mono text-[10px] font-extrabold text-white shadow-[0_0_10px_rgba(236,29,36,0.75)]"
                                        >
                                            {badgeCount}
                                        </span>
                                    )}

                                    {active && (
                                        <span className="absolute inset-x-2.5 -bottom-[13px] h-[2px] bg-[#ec1d24] shadow-[0_0_10px_#ec1d24]" />
                                    )}
                                </Link>
                            );
                        })}
                    </nav>
                </div>

                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    {isLoggedIn ? (
                        <>
                            {/* Module Crédits S.H.I.E.L.D. */}
                            <div
                                id="navbar-credits-badge"
                                title="Crédits S.H.I.E.L.D. disponibles"
                                className="flex items-center gap-2 rounded-lg border border-amber-400/25 bg-gradient-to-b from-amber-500/15 to-amber-950/30 px-3 py-1.5 shadow-[inset_0_1px_0_rgba(251,191,36,0.2)]"
                            >
                                <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                                <span className="font-mono text-xs sm:text-sm font-bold text-amber-200">
                                    {(credits ?? 0).toLocaleString('fr-FR')}
                                </span>
                                <span className="hidden lg:inline font-mono text-[10px] uppercase tracking-wider text-amber-400/80">
                                    CR
                                </span>
                            </div>

                            {username && (
                                <div className="hidden lg:flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-zinc-300">
                                    <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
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
                                className="rounded-lg border border-white/10 bg-white/[0.04] hover:bg-[#ec1d24]/20 hover:border-[#ec1d24]/40 p-2 text-zinc-400 hover:text-white transition cursor-pointer"
                            >
                                <LogOut className="w-4 h-4" />
                            </button>
                        </>
                    ) : (
                        <Link
                            id="navbar-login-link"
                            href="/login"
                            className="inline-flex items-center gap-2 rounded-lg bg-[#ec1d24] hover:bg-red-500 px-4 py-2 font-comic-display text-sm font-bold tracking-wider text-white shadow-[0_4px_16px_rgba(236,29,36,0.35)] transition"
                        >
                            <span>Connexion Agent</span>
                        </Link>
                    )}
                </div>
            </div>
        </header>
    );
}
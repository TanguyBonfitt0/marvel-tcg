'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Coins, Layers, LogOut, Shield, Store } from 'lucide-react';

interface NavbarProps {
    username?: string | null;
    credits?: number | null;
    isLoggedIn: boolean;
}

export function Navbar({ username, credits, isLoggedIn }: NavbarProps) {
    const pathname = usePathname();
    const router = useRouter();
    const supabase = createClient();

    async function handleLogout() {
        await supabase.auth.signOut();
        router.push('/login');
        router.refresh();
    }

    const navItems = [
        { href: '/', label: 'Boutique & Boosters', icon: Store },
        { href: '/collection', label: 'Ma Collection', icon: Layers },
    ];

    return (
        <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
            <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
                <div className="flex items-center gap-6">
                    <Link href="/" className="flex items-center gap-2.5">
                        <div className="rounded-lg bg-red-600/20 border border-red-500/40 p-1.5 text-red-400">
                            <Shield className="w-5 h-5" />
                        </div>
                        <span className="font-black tracking-wider text-white text-base">
              MARVEL <span className="text-red-500">TCG</span>
            </span>
                    </Link>

                    <nav className="flex items-center gap-1">
                        {navItems.map((item) => {
                            const Icon = item.icon;
                            const active = pathname === item.href;
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                                        active
                                            ? 'bg-zinc-800 text-white'
                                            : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                                    }`}
                                >
                                    <Icon className="w-4 h-4" />
                                    <span className="hidden sm:inline">{item.label}</span>
                                </Link>
                            );
                        })}
                    </nav>
                </div>

                <div className="flex items-center gap-3">
                    {isLoggedIn ? (
                        <>
                            <div className="flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-950/40 px-3 py-1 text-xs font-mono font-bold text-amber-300">
                                <Coins className="w-3.5 h-3.5 text-amber-400" />
                                <span>{credits ?? 0}</span>
                            </div>

                            {username && (
                                <span className="hidden md:inline text-xs text-zinc-400 font-medium">
                  {username}
                </span>
                            )}

                            <button
                                type="button"
                                onClick={handleLogout}
                                title="Déconnexion"
                                className="rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 p-2 text-zinc-400 hover:text-white transition cursor-pointer"
                            >
                                <LogOut className="w-4 h-4" />
                            </button>
                        </>
                    ) : (
                        <Link
                            href="/login"
                            className="rounded-xl bg-red-600 hover:bg-red-500 px-4 py-1.5 text-xs font-semibold text-white transition"
                        >
                            Connexion
                        </Link>
                    )}
                </div>
            </div>
        </header>
    );
}
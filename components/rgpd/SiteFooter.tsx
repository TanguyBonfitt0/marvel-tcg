'use client';

import React from 'react';
import Link from 'next/link';
import { openCookieSettingsModal } from '@/lib/rgpd';
import { Cookie, Download, ShieldCheck } from 'lucide-react';

export function SiteFooter() {
    return (
        <footer className="mt-12 border-t border-emerald-500/20 bg-[#030704] text-zinc-400">
            <div className="mx-auto max-w-7xl px-4 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:py-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="marvel-brick px-1.5 py-0.5 text-xs">
                            MARVEL
                        </span>
                        <span className="doomsday-brick rounded-[3px] px-2 py-0.5 text-[10px]">
                            TCG • RGPD
                        </span>
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-500/25 bg-emerald-950/50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-300">
                            <ShieldCheck className="w-3 h-3" />
                            Zéro Pub • Zéro Revente
                        </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 max-w-xl leading-snug">
                        Projet indépendant fan-made non affilié à Marvel
                        Entertainment, LLC ni The Walt Disney Company. Conforme
                        au RGPD (UE 2016/679) et aux recommandations CNIL.
                    </p>
                </div>

                <nav
                    aria-label="Liens légaux et confidentialité"
                    className="flex flex-wrap items-center gap-2 text-xs font-semibold"
                >
                    <Link
                        id="footer-privacy-link"
                        href="/confidentialite"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-950/35 hover:bg-emerald-900/50 px-3 py-1.5 text-emerald-200 hover:text-white transition"
                    >
                        <ShieldCheck className="w-3.5 h-3.5 text-[#4ade80]" />
                        <span>Politique de Confidentialité</span>
                    </Link>

                    <Link
                        id="footer-rgpd-rights-link"
                        href="/confidentialite#mes-droits"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] px-3 py-1.5 text-zinc-300 hover:text-white transition"
                    >
                        <Download className="w-3.5 h-3.5 text-[#a3e635]" />
                        <span>Exercer mes droits (Export / Suppression)</span>
                    </Link>

                    <button
                        id="footer-manage-cookies-btn"
                        type="button"
                        onClick={openCookieSettingsModal}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] px-3 py-1.5 text-zinc-300 hover:text-white transition cursor-pointer"
                    >
                        <Cookie className="w-3.5 h-3.5 text-amber-300" />
                        <span>Gérer mes cookies</span>
                    </button>
                </nav>
            </div>
        </footer>
    );
}

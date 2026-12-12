'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'framer-motion';
import {
    Download,
    PlusSquare,
    Share,
    Smartphone,
    X,
} from 'lucide-react';
import { readConsentRecord, RGPD_CONSENT_UPDATED_EVENT } from '@/lib/rgpd';

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type MobilePlatform = 'ios' | 'android' | 'other';

const DISMISS_SESSION_KEY = 'marvel_tcg_pwa_prompt_dismissed_session';

function detectMobilePlatform(): MobilePlatform {
    if (typeof navigator === 'undefined') return 'other';
    const ua = navigator.userAgent || '';
    const isIos =
        /iPad|iPhone|iPod/i.test(ua) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIos) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'other';
}

function isRunningStandalone(): boolean {
    if (typeof window === 'undefined') return false;
    const matchStandalone = window.matchMedia?.(
        '(display-mode: standalone)'
    ).matches;
    const iosStandalone =
        (window.navigator as Navigator & { standalone?: boolean })
            .standalone === true;
    return Boolean(matchStandalone || iosStandalone);
}

/**
 * Proposition d'installation PWA STRICTEMENT réservée au format téléphone (`md:hidden`).
 * - Enregistre le Service Worker `/sw.js` pour activer l'installabilité PWA native.
 * - Sur Android / Chrome / Edge : déclenche le prompt natif OS via `beforeinstallprompt`.
 * - Sur iOS Safari (ou navigateur mobile sans prompt natif) : ouvre un guide clair en 2 étapes.
 * - Attend que le bandeau cookies RGPD soit fermé pour ne jamais superposer deux bannières.
 */
export function MobilePwaInstallPrompt() {
    const [mounted, setMounted] = useState(false);
    const [standalone, setStandalone] = useState(true);
    const [dismissed, setDismissed] = useState(true);
    const [rgpdPending, setRgpdPending] = useState(false);
    const [platform, setPlatform] = useState<MobilePlatform>('other');
    const [deferredPrompt, setDeferredPrompt] =
        useState<BeforeInstallPromptEvent | null>(null);
    const [installing, setInstalling] = useState(false);
    const [showGuideModal, setShowGuideModal] = useState(false);

    useEffect(() => {
        // Enregistrer le Service Worker pour la conformité PWA
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker
                .register('/sw.js', { scope: '/' })
                .catch(() => undefined);
        }

        const frame = window.requestAnimationFrame(() => {
            const alreadyStandalone = isRunningStandalone();
            let wasDismissed = false;
            try {
                wasDismissed =
                    window.sessionStorage.getItem(DISMISS_SESSION_KEY) === '1';
            } catch {
                wasDismissed = false;
            }
            setPlatform(detectMobilePlatform());
            setStandalone(alreadyStandalone);
            setDismissed(wasDismissed);
            setRgpdPending(readConsentRecord() === null);
            setMounted(true);
        });

        const onBeforeInstallPrompt = (e: Event) => {
            e.preventDefault();
            setDeferredPrompt(e as BeforeInstallPromptEvent);
        };

        const onAppInstalled = () => {
            setStandalone(true);
            setDeferredPrompt(null);
            setShowGuideModal(false);
        };

        const onRgpdUpdated = () => {
            setRgpdPending(readConsentRecord() === null);
        };

        window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
        window.addEventListener('appinstalled', onAppInstalled);
        window.addEventListener(RGPD_CONSENT_UPDATED_EVENT, onRgpdUpdated);

        return () => {
            window.cancelAnimationFrame(frame);
            window.removeEventListener(
                'beforeinstallprompt',
                onBeforeInstallPrompt
            );
            window.removeEventListener('appinstalled', onAppInstalled);
            window.removeEventListener(
                RGPD_CONSENT_UPDATED_EVENT,
                onRgpdUpdated
            );
        };
    }, []);

    function handleDismiss() {
        setDismissed(true);
        setShowGuideModal(false);
        try {
            window.sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
        } catch {
            // Ignore private mode storage limits
        }
    }

    async function handleInstallClick() {
        if (deferredPrompt) {
            setInstalling(true);
            try {
                await deferredPrompt.prompt();
                const choice = await deferredPrompt.userChoice;
                if (choice.outcome === 'accepted') {
                    setStandalone(true);
                }
                setDeferredPrompt(null);
            } catch {
                setShowGuideModal(true);
            } finally {
                setInstalling(false);
            }
            return;
        }

        // Sur iOS Safari ou navigateur mobile sans événement natif : ouvrir le mini-guide en 2 étapes
        setShowGuideModal(true);
    }

    if (!mounted || standalone || dismissed || rgpdPending) {
        return null;
    }

    return (
        <>
            {/* Bannière flottante mobile-only (`md:hidden`) positionnée juste au-dessus de la barre d'onglets */}
            <AnimatePresence>
                {!showGuideModal && (
                    <motion.aside
                        id="mobile-pwa-install-banner"
                        aria-label="Installer l'application web Marvel TCG sur téléphone"
                        initial={{ y: 28, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 24, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="md:hidden fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 rounded-2xl border-2 border-black bg-[#07160d]/96 p-3 shadow-[0_10px_30px_rgba(0,0,0,0.85),3px_3px_0_#000] backdrop-blur-xl"
                    >
                        <div className="pointer-events-none absolute inset-0 rounded-2xl bg-comic-halftone-doom opacity-25" />

                        <div className="relative z-10 space-y-2.5">
                            <div className="flex items-start gap-3">
                                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border-2 border-black shadow-[2px_2px_0_#000]">
                                    <Image
                                        src="/icons/icon-192.png"
                                        alt="Icône Marvel TCG Doomsday"
                                        width={44}
                                        height={44}
                                        className="h-full w-full object-cover"
                                    />
                                </div>

                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                        <span className="shrink-0 whitespace-nowrap -skew-x-6 border border-black bg-[#a3e635] px-1.5 py-[1px] font-comic-display text-[9px] font-black uppercase tracking-wider text-black">
                                            APP WEB
                                        </span>
                                        <span className="font-comic-display text-sm font-black tracking-wide text-white leading-none">
                                            INSTALLER MARVEL TCG
                                        </span>
                                    </div>
                                    <p className="mt-1 text-[11px] leading-snug text-zinc-300">
                                        Ajoute l&apos;app sur ton écran
                                        d&apos;accueil pour jouer en plein écran.
                                    </p>
                                </div>

                                <button
                                    id="mobile-pwa-dismiss-btn"
                                    type="button"
                                    onClick={handleDismiss}
                                    aria-label="Fermer la proposition d'installation"
                                    className="shrink-0 rounded-lg border border-white/10 bg-white/[0.05] p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>

                            <button
                                id="mobile-pwa-install-cta"
                                type="button"
                                disabled={installing}
                                onClick={() => void handleInstallClick()}
                                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-gradient-to-r from-[#15803d] to-[#22c55e] px-3.5 py-2 font-comic-display text-xs font-black uppercase tracking-wider text-white shadow-[2px_2px_0_#000] active:translate-y-0.5 cursor-pointer"
                            >
                                <Download className="h-3.5 w-3.5" />
                                <span>
                                    {installing
                                        ? 'Installation…'
                                        : 'Installer l’application'}
                                </span>
                            </button>
                        </div>
                    </motion.aside>
                )}
            </AnimatePresence>

            {/* Guide visuel en 2 étapes (iPhone Safari / navigateurs mobiles sans prompt natif) */}
            <AnimatePresence>
                {showGuideModal && (
                    <motion.div
                        id="mobile-pwa-guide-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Comment installer Marvel TCG sur ton téléphone"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setShowGuideModal(false)}
                        className="md:hidden fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur-sm"
                    >
                        <motion.div
                            initial={{ y: 40, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            exit={{ y: 30, opacity: 0 }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full max-w-md rounded-2xl surface-comic-doom p-5 space-y-4"
                        >
                            <div className="flex items-start justify-between gap-3 border-b border-emerald-500/20 pb-3">
                                <div className="flex items-center gap-3">
                                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border-2 border-black shadow-[2px_2px_0_#000]">
                                        <Image
                                            src="/icons/icon-192.png"
                                            alt="Icône Marvel TCG"
                                            width={44}
                                            height={44}
                                            className="h-full w-full object-cover"
                                        />
                                    </div>
                                    <div>
                                        <h3 className="font-comic-display text-lg font-black uppercase text-white leading-tight">
                                            Installer Marvel TCG
                                        </h3>
                                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#4ade80]">
                                            {platform === 'ios'
                                                ? 'Guide iPhone / Safari'
                                                : 'Guide Mobile (2 étapes)'}
                                        </p>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setShowGuideModal(false)}
                                    aria-label="Fermer le guide"
                                    className="rounded-lg border border-white/10 bg-white/[0.06] p-1.5 text-zinc-300 cursor-pointer"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>

                            {platform === 'ios' ? (
                                <ol className="space-y-3 text-xs text-zinc-200">
                                    <li className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-black/45 p-3">
                                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-black bg-[#a3e635] font-comic-display text-sm font-black text-black">
                                            1
                                        </span>
                                        <div className="space-y-1">
                                            <div className="font-bold text-white flex items-center gap-1.5">
                                                <span>
                                                    Appuie sur le bouton Partager
                                                </span>
                                                <Share className="h-4 w-4 text-sky-400 inline" />
                                            </div>
                                            <p className="text-zinc-400">
                                                En bas de l&apos;écran dans
                                                Safari (le carré avec une flèche
                                                vers le haut).
                                            </p>
                                        </div>
                                    </li>
                                    <li className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-black/45 p-3">
                                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-black bg-[#4ade80] font-comic-display text-sm font-black text-black">
                                            2
                                        </span>
                                        <div className="space-y-1">
                                            <div className="font-bold text-white flex items-center gap-1.5">
                                                <span>
                                                    Choisis « Sur l&apos;écran
                                                    d&apos;accueil »
                                                </span>
                                                <PlusSquare className="h-4 w-4 text-[#4ade80] inline" />
                                            </div>
                                            <p className="text-zinc-400">
                                                Puis valide en appuyant sur{' '}
                                                <strong className="text-white">
                                                    Ajouter
                                                </strong>{' '}
                                                en haut à droite.
                                            </p>
                                        </div>
                                    </li>
                                </ol>
                            ) : (
                                <ol className="space-y-3 text-xs text-zinc-200">
                                    <li className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-black/45 p-3">
                                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-black bg-[#a3e635] font-comic-display text-sm font-black text-black">
                                            1
                                        </span>
                                        <div className="space-y-1">
                                            <div className="font-bold text-white flex items-center gap-1.5">
                                                <Smartphone className="h-4 w-4 text-[#4ade80]" />
                                                <span>
                                                    Ouvre le menu du navigateur
                                                    (⋮)
                                                </span>
                                            </div>
                                            <p className="text-zinc-400">
                                                En haut à droite de Chrome, Edge
                                                ou Samsung Internet.
                                            </p>
                                        </div>
                                    </li>
                                    <li className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-black/45 p-3">
                                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-black bg-[#4ade80] font-comic-display text-sm font-black text-black">
                                            2
                                        </span>
                                        <div className="space-y-1">
                                            <div className="font-bold text-white">
                                                Appuie sur « Installer
                                                l&apos;application »
                                            </div>
                                            <p className="text-zinc-400">
                                                Ou « Ajouter à l&apos;écran
                                                d&apos;accueil » pour lancer
                                                Marvel TCG en plein écran.
                                            </p>
                                        </div>
                                    </li>
                                </ol>
                            )}

                            <button
                                type="button"
                                onClick={handleDismiss}
                                className="w-full rounded-xl border-2 border-black bg-[#16a34a] py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000] cursor-pointer"
                            >
                                Compris !
                            </button>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}

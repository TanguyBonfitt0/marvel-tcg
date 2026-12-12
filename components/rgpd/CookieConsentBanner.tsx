'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
    detectPrivacySignals,
    purgeOptionalLocalStorage,
    readConsentRecord,
    RGPD_CONSENT_TTL_DAYS,
    RGPD_OPEN_MODAL_EVENT,
    RGPD_POLICY_VERSION,
    RgpdConsentRecord,
    saveConsentRecord,
} from '@/lib/rgpd';
import {
    Check,
    Cookie,
    Lock,
    ShieldCheck,
    SlidersHorizontal,
    Trash2,
    X,
} from 'lucide-react';

/**
 * Gestionnaire de consentement Cookies & Stockage Local conforme aux recommandations CNIL :
 * - Boutons « Tout refuser », « Personnaliser » et « Tout accepter » de même niveau hiérarchique
 * - Aucun traceur publicitaire / analytique tiers
 * - Prise en compte du signal Global Privacy Control (GPC) / Do Not Track
 * - Conservation du choix limitée à 6 mois (180 jours) + révocable à tout moment
 */
export function CookieConsentBanner() {
    const [mounted, setMounted] = useState(false);
    const [showBanner, setShowBanner] = useState(false);
    const [showModal, setShowModal] = useState(false);

    const [savedRecord, setSavedRecord] = useState<RgpdConsentRecord | null>(
        null
    );
    const [localPreferences, setLocalPreferences] = useState<boolean>(false);
    const [uiComfort, setUiComfort] = useState<boolean>(false);
    const [privacySignal, setPrivacySignal] = useState<{
        gpc: boolean;
        dnt: boolean;
        anySignal: boolean;
    }>({ gpc: false, dnt: false, anySignal: false });
    const [purgeNotice, setPurgeNotice] = useState<string | null>(null);

    useEffect(() => {
        const signals = detectPrivacySignals();
        const existing = readConsentRecord();
        const frame = window.requestAnimationFrame(() => {
            setPrivacySignal(signals);
            if (existing) {
                setSavedRecord(existing);
                setLocalPreferences(existing.localPreferences);
                setUiComfort(existing.uiComfort);
                setShowBanner(false);
            } else {
                // Respect GPC/DNT : options pré-décochées par défaut (opt-in strict CNIL)
                setLocalPreferences(false);
                setUiComfort(false);
                setShowBanner(true);
            }
            setMounted(true);
        });

        const handleOpenModal = () => {
            const latest = readConsentRecord();
            setSavedRecord(latest);
            setLocalPreferences(latest ? latest.localPreferences : false);
            setUiComfort(latest ? latest.uiComfort : false);
            setPurgeNotice(null);
            setShowModal(true);
        };

        window.addEventListener(RGPD_OPEN_MODAL_EVENT, handleOpenModal);
        return () => {
            window.cancelAnimationFrame(frame);
            window.removeEventListener(RGPD_OPEN_MODAL_EVENT, handleOpenModal);
        };
    }, []);

    function handleAcceptAll() {
        const rec = saveConsentRecord({
            localPreferences: true,
            uiComfort: true,
        });
        setSavedRecord(rec);
        setLocalPreferences(true);
        setUiComfort(true);
        setShowBanner(false);
        setShowModal(false);
    }

    function handleRefuseAll() {
        const rec = saveConsentRecord({
            localPreferences: false,
            uiComfort: false,
        });
        setSavedRecord(rec);
        setLocalPreferences(false);
        setUiComfort(false);
        setShowBanner(false);
        setShowModal(false);
    }

    function handleSaveCustom() {
        const rec = saveConsentRecord({
            localPreferences,
            uiComfort,
        });
        setSavedRecord(rec);
        setShowBanner(false);
        setShowModal(false);
    }

    function handlePurgeNow() {
        const removed = purgeOptionalLocalStorage();
        setPurgeNotice(
            removed > 0
                ? `${removed} entrée(s) locale(s) effacée(s) du navigateur.`
                : 'Aucune donnée locale optionnelle présente dans ce navigateur.'
        );
    }

    if (!mounted) return null;

    return (
        <>
            {/* =============================================================
                BANDEAU PREMIER NIVEAU CNIL (DISCRET, SANS DARK PATTERN)
               ============================================================= */}
            <AnimatePresence>
                {showBanner && !showModal && (
                    <motion.aside
                        id="rgpd-cookie-banner"
                        role="dialog"
                        aria-modal="false"
                        aria-label="Gestion de vos préférences de confidentialité et cookies"
                        initial={{ y: 40, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 30, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:inset-x-6 md:bottom-5 z-50 mx-auto max-w-5xl rounded-2xl surface-comic-doom p-3.5 sm:p-5"
                    >
                        <div className="pointer-events-none absolute inset-0 rounded-2xl bg-comic-halftone-doom opacity-25" />

                        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4">
                            <div className="space-y-1.5 max-w-2xl">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1.5 -skew-x-6 border-2 border-black bg-[#a3e635] px-2.5 py-0.5 font-comic-display text-xs font-black tracking-wider text-black shadow-[2px_2px_0_#000]">
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                        CONFIDENTIALITÉ & COOKIES (RGPD)
                                    </span>
                                    <span className="rounded border border-emerald-400/30 bg-emerald-950/60 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                                        0 Pub • 0 Traceur Tiers
                                    </span>
                                    {privacySignal.anySignal && (
                                        <span className="rounded border border-amber-400/40 bg-amber-950/60 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-200">
                                            Signal{' '}
                                            {privacySignal.gpc ? 'GPC' : 'DNT'}{' '}
                                            détecté
                                        </span>
                                    )}
                                </div>

                                <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">
                                    Marvel TCG utilise uniquement des cookies
                                    strictement nécessaires à la connexion
                                    sécurisée (Supabase Auth) et, si tu
                                    l&apos;acceptes, le stockage local du
                                    navigateur pour mémoriser tes escouades
                                    d&apos;essai et préférences. Tu peux refuser
                                    ou modifier ton choix à tout moment.{' '}
                                    <Link
                                        href="/confidentialite"
                                        className="font-semibold text-[#4ade80] underline underline-offset-2 hover:text-[#a3e635]"
                                    >
                                        Lire la Politique de Confidentialité
                                    </Link>
                                    .
                                </p>
                            </div>

                            {/* 3 boutons de même hiérarchie visuelle (exigence CNIL) */}
                            <div className="grid grid-cols-2 sm:flex sm:flex-nowrap items-center gap-2 shrink-0">
                                <button
                                    id="rgpd-banner-refuse-btn"
                                    type="button"
                                    onClick={handleRefuseAll}
                                    className="sm:flex-none rounded-xl border-2 border-black bg-[#0d1f15] hover:bg-[#143020] px-3 sm:px-4 py-2.5 font-comic-display text-xs sm:text-sm font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000] transition cursor-pointer"
                                >
                                    Tout refuser
                                </button>

                                <button
                                    id="rgpd-banner-customize-btn"
                                    type="button"
                                    onClick={() => setShowModal(true)}
                                    className="sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-black bg-[#0d1f15] hover:bg-[#143020] px-3 sm:px-4 py-2.5 font-comic-display text-xs sm:text-sm font-black uppercase tracking-wider text-emerald-200 shadow-[3px_3px_0_#000] transition cursor-pointer"
                                >
                                    <SlidersHorizontal className="w-3.5 h-3.5" />
                                    <span>Personnaliser</span>
                                </button>

                                <button
                                    id="rgpd-banner-accept-btn"
                                    type="button"
                                    onClick={handleAcceptAll}
                                    className="col-span-2 sm:col-span-1 sm:flex-none rounded-xl border-2 border-black bg-[#16a34a] hover:bg-[#22c55e] px-3 sm:px-4 py-2.5 font-comic-display text-xs sm:text-sm font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000] transition cursor-pointer"
                                >
                                    Tout accepter
                                </button>
                            </div>
                        </div>
                    </motion.aside>
                )}
            </AnimatePresence>

            {/* =============================================================
                MODALE DE PERSONNALISATION GRANULAIRE (CNIL / RGPD)
               ============================================================= */}
            <AnimatePresence>
                {showModal && (
                    <motion.div
                        id="rgpd-cookie-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="rgpd-modal-title"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setShowModal(false)}
                        className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-3 sm:p-5 backdrop-blur-md"
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.94, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 8 }}
                            onClick={(e) => e.stopPropagation()}
                            className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl surface-comic-doom p-5 sm:p-6 space-y-5"
                        >
                            {/* En-tête modale */}
                            <div className="flex items-start justify-between gap-3 border-b border-emerald-500/20 pb-4">
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="inline-flex items-center gap-1.5 -skew-x-6 border-2 border-black bg-[#a3e635] px-2.5 py-0.5 font-comic-display text-xs font-black tracking-wider text-black shadow-[2px_2px_0_#000]">
                                            <Cookie className="w-3.5 h-3.5" />
                                            CENTRE DE PRÉFÉRENCES RGPD
                                        </span>
                                        <span className="font-mono text-[10px] font-bold uppercase text-emerald-300">
                                            Conservation :{' '}
                                            {RGPD_CONSENT_TTL_DAYS} jours
                                        </span>
                                    </div>
                                    <h2
                                        id="rgpd-modal-title"
                                        className="font-comic-display italic text-2xl font-black uppercase text-white comic-text-outline"
                                    >
                                        Gérer mes Cookies & Stockage Local
                                    </h2>
                                    <p className="text-xs text-zinc-300">
                                        Zéro régie publicitaire, zéro cookie
                                        tiers de suivi comportemental. Tu gardes
                                        un contrôle granulaire sur le stockage
                                        local de ce navigateur.
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    aria-label="Fermer les préférences cookies"
                                    className="rounded-lg border border-white/15 bg-white/[0.05] hover:bg-white/[0.12] p-2 text-zinc-300 hover:text-white transition cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {privacySignal.anySignal && (
                                <div className="rounded-xl border border-amber-400/35 bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-200">
                                    <strong>
                                        Signal navigateur{' '}
                                        {privacySignal.gpc
                                            ? 'Global Privacy Control (GPC)'
                                            : 'Do Not Track (DNT)'}{' '}
                                        détecté :
                                    </strong>{' '}
                                    les catégories optionnelles sont désactivées
                                    par défaut.
                                </div>
                            )}

                            {/* Liste des 3 catégories */}
                            <div className="space-y-3">
                                {/* 1. Strictement nécessaires */}
                                <div className="rounded-xl border border-emerald-500/30 bg-black/55 p-4 space-y-2">
                                    <div className="flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-2">
                                            <Lock className="w-4 h-4 text-[#4ade80] shrink-0" />
                                            <h3 className="font-comic-display text-base font-black uppercase text-white">
                                                1. Strictement Nécessaires &
                                                Sécurité
                                            </h3>
                                        </div>
                                        <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-extrabold uppercase text-emerald-300">
                                            Toujours actif
                                        </span>
                                    </div>
                                    <p className="text-xs text-zinc-300 leading-relaxed">
                                        Indispensables au fonctionnement du site
                                        (exemptés de consentement par la CNIL) :
                                        cookies de session chiffrés Supabase
                                        Auth (<code className="font-mono text-emerald-200">sb-*-auth-token</code>)
                                        pour rester connecté, protection contre
                                        les requêtes forgées, et mémorisation de
                                        ton choix RGPD (
                                        <code className="font-mono text-emerald-200">
                                            marvel_tcg_rgpd_consent_v1
                                        </code>
                                        ).
                                    </p>
                                </div>

                                {/* 2. Préférences & Mode Aperçu Local */}
                                <div className="rounded-xl border border-white/12 bg-black/55 p-4 space-y-2">
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <h3 className="font-comic-display text-base font-black uppercase text-white">
                                                2. Préférences & Sauvegarde
                                                Locale (Mode Aperçu)
                                            </h3>
                                            <p className="font-mono text-[10px] text-zinc-400">
                                                localStorage :{' '}
                                                <code>
                                                    marvel_tcg_demo_community_v2
                                                </code>
                                                ,{' '}
                                                <code>
                                                    marvel_tcg_conquest_squads_v3
                                                </code>
                                            </p>
                                        </div>

                                        <button
                                            id="rgpd-toggle-local-prefs"
                                            type="button"
                                            role="switch"
                                            aria-checked={localPreferences}
                                            onClick={() =>
                                                setLocalPreferences((v) => !v)
                                            }
                                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-black transition cursor-pointer ${
                                                localPreferences
                                                    ? 'bg-[#22c55e]'
                                                    : 'bg-zinc-700'
                                            }`}
                                        >
                                            <span
                                                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                                                    localPreferences
                                                        ? 'translate-x-5'
                                                        : 'translate-x-0.5'
                                                }`}
                                            />
                                        </button>
                                    </div>
                                    <p className="text-xs text-zinc-300 leading-relaxed">
                                        Permet de sauvegarder localement sur ton
                                        appareil tes escouades d&apos;essai et
                                        simulations d&apos;échanges hors-ligne.
                                        Si désactivé, aucune donnée optionnelle
                                        n&apos;est écrite dans{' '}
                                        <code className="font-mono">
                                            localStorage
                                        </code>{' '}
                                        et les clés existantes sont purgées.
                                    </p>
                                </div>

                                {/* 3. Confort d'interface */}
                                <div className="rounded-xl border border-white/12 bg-black/55 p-4 space-y-2">
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <h3 className="font-comic-display text-base font-black uppercase text-white">
                                                3. Confort d&apos;Interface
                                            </h3>
                                            <p className="font-mono text-[10px] text-zinc-400">
                                                Préférences d&apos;affichage
                                                locales non-identifiantes
                                            </p>
                                        </div>

                                        <button
                                            id="rgpd-toggle-ui-comfort"
                                            type="button"
                                            role="switch"
                                            aria-checked={uiComfort}
                                            onClick={() =>
                                                setUiComfort((v) => !v)
                                            }
                                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-black transition cursor-pointer ${
                                                uiComfort
                                                    ? 'bg-[#22c55e]'
                                                    : 'bg-zinc-700'
                                            }`}
                                        >
                                            <span
                                                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                                                    uiComfort
                                                        ? 'translate-x-5'
                                                        : 'translate-x-0.5'
                                                }`}
                                            />
                                        </button>
                                    </div>
                                    <p className="text-xs text-zinc-300 leading-relaxed">
                                        Mémorise tes préférences d&apos;affichage
                                        locales (filtres et options de confort)
                                        sans jamais transmettre d&apos;identifiant
                                        à un serveur tiers.
                                    </p>
                                </div>
                            </div>

                            {/* Preuve horodatée & purge manuelle */}
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/45 px-3.5 py-2.5 text-[11px] text-zinc-400">
                                <div>
                                    {savedRecord ? (
                                        <span>
                                            Dernier choix enregistré le{' '}
                                            <strong className="text-zinc-200">
                                                {new Date(
                                                    savedRecord.decidedAt
                                                ).toLocaleString('fr-FR')}
                                            </strong>{' '}
                                            (politique{' '}
                                            <code className="font-mono text-emerald-300">
                                                {savedRecord.version}
                                            </code>
                                            )
                                        </span>
                                    ) : (
                                        <span>
                                            Politique version{' '}
                                            <code className="font-mono text-emerald-300">
                                                {RGPD_POLICY_VERSION}
                                            </code>{' '}
                                            • Aucun choix enregistré pour le
                                            moment.
                                        </span>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    onClick={handlePurgeNow}
                                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-red-500/20 hover:border-red-400/40 px-2.5 py-1 font-mono text-[10px] font-bold text-zinc-300 hover:text-red-200 transition cursor-pointer"
                                >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Purger stockage local</span>
                                </button>
                            </div>

                            {purgeNotice && (
                                <p className="text-xs font-semibold text-emerald-300">
                                    {purgeNotice}
                                </p>
                            )}

                            {/* Boutons de décision */}
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 border-t border-emerald-500/20 pt-4">
                                <Link
                                    href="/confidentialite"
                                    onClick={() => setShowModal(false)}
                                    className="text-center sm:text-left text-xs font-semibold text-[#4ade80] underline underline-offset-2 hover:text-[#a3e635]"
                                >
                                    Consulter la Politique de Confidentialité
                                    complète
                                </Link>

                                <div className="flex flex-wrap items-center justify-end gap-2">
                                    <button
                                        id="rgpd-modal-refuse-btn"
                                        type="button"
                                        onClick={handleRefuseAll}
                                        className="rounded-xl border-2 border-black bg-[#0d1f15] hover:bg-[#143020] px-3.5 py-2 font-comic-display text-xs sm:text-sm font-black uppercase tracking-wider text-white shadow-[2.5px_2.5px_0_#000] transition cursor-pointer"
                                    >
                                        Tout refuser
                                    </button>
                                    <button
                                        id="rgpd-modal-save-btn"
                                        type="button"
                                        onClick={handleSaveCustom}
                                        className="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-[#a3e635] hover:bg-[#bef264] px-3.5 py-2 font-comic-display text-xs sm:text-sm font-black uppercase tracking-wider text-zinc-950 shadow-[2.5px_2.5px_0_#000] transition cursor-pointer"
                                    >
                                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                                        <span>Enregistrer mes choix</span>
                                    </button>
                                    <button
                                        id="rgpd-modal-accept-btn"
                                        type="button"
                                        onClick={handleAcceptAll}
                                        className="rounded-xl border-2 border-black bg-[#16a34a] hover:bg-[#22c55e] px-3.5 py-2 font-comic-display text-xs sm:text-sm font-black uppercase tracking-wider text-white shadow-[2.5px_2.5px_0_#000] transition cursor-pointer"
                                    >
                                        Tout accepter
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}

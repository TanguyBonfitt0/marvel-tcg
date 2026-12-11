'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { Navbar } from '@/components/ui/Navbar';
import {
    detectPrivacySignals,
    openCookieSettingsModal,
    OPTIONAL_LOCAL_STORAGE_KEYS,
    purgeOptionalLocalStorage,
    readConsentRecord,
    RGPD_CONSENT_TTL_DAYS,
    RGPD_CONSENT_UPDATED_EVENT,
    RGPD_CONTACT_EMAIL,
    RGPD_POLICY_LAST_UPDATED,
    RGPD_POLICY_VERSION,
    RgpdConsentRecord,
} from '@/lib/rgpd';
import {
    AlertTriangle,
    CheckCircle2,
    Cookie,
    Database,
    Download,
    ExternalLink,
    EyeOff,
    FileText,
    Globe,
    Lock,
    Mail,
    Save,
    Server,
    ShieldCheck,
    SlidersHorizontal,
    Trash2,
    UserCheck,
} from 'lucide-react';

interface RgpdAccountState {
    id: string;
    email: string | null;
    username: string;
    credits: number;
    createdAt: string;
    hideFromDirectory: boolean;
    consentAt: string | null;
    consentVersion: string | null;
}

const DATA_REGISTER_ROWS = [
    {
        category: 'Compte & Authentification',
        fields: 'Adresse email, mot de passe chiffré (hash bcrypt côté Supabase Auth), identifiant UUID, dates de création et dernière connexion.',
        purpose:
            'Créer ton compte Agent, sécuriser ta connexion et permettre la récupération d’accès.',
        legalBasis: 'Exécution du contrat (Art. 6.1.b RGPD)',
        retention:
            'Durée de vie du compte. Suppression immédiate sur demande ou après 3 ans d’inactivité.',
    },
    {
        category: 'Profil de Jeu & Progression',
        fields: 'Nom de code (pseudo), solde de Crédits virtuels S.H.I.E.L.D., horodatage de recharge des boosters gratuits.',
        purpose:
            'Sauvegarder ta progression dans l’album et appliquer les mécaniques du jeu.',
        legalBasis: 'Exécution du contrat (Art. 6.1.b RGPD)',
        retention: 'Durée de vie du compte.',
    },
    {
        category: 'Inventaire, Escouades & Échanges',
        fields: 'Cartes possédées et quantités (user_cards), escouades d’Arène (6 cartes), offres d’échange (cartes et messages optionnels), salons PvP.',
        purpose:
            'Afficher ton album collector, exécuter la Forge de doublons, les échanges entre joueurs et les combats d’Arène.',
        legalBasis: 'Exécution du contrat (Art. 6.1.b RGPD)',
        retention:
            'Durée du compte (salons PvP éphémères ; offres en attente annulées lors de la suppression du compte).',
    },
    {
        category: 'Annuaire Public des Joueurs',
        fields: 'Pseudo public et statistiques de collection (cartes débloquées & doublons), sans jamais exposer ton adresse email.',
        purpose:
            'Permettre aux joueurs de consulter le classement et proposer des échanges pertinents.',
        legalBasis:
            'Intérêt légitime (Art. 6.1.f) avec droit d’opposition activable en 1 clic (Art. 21)',
        retention:
            'Tant que l’option « Masquer mon profil » n’est pas activée.',
    },
    {
        category: 'Preuve de Consentement RGPD',
        fields: 'Version de la politique acceptée, date/heure ISO, choix cookies granulaires, détection signal GPC/DNT.',
        purpose:
            'Démontrer la conformité réglementaire (Art. 7.1 RGPD) et respecter tes choix.',
        legalBasis: 'Obligation légale (Art. 6.1.c RGPD)',
        retention: `${RGPD_CONSENT_TTL_DAYS} jours (6 mois max, recommandation CNIL).`,
    },
];

const COOKIES_TABLE_ROWS = [
    {
        name: 'sb-*-auth-token',
        type: 'Cookie HTTP/SSR',
        category: 'Strictement nécessaire',
        purpose:
            'Maintien sécurisé de la session d’authentification Supabase (jeton signé).',
        duration: 'Session / renouvellement automatique',
        exempt: true,
    },
    {
        name: 'marvel_tcg_rgpd_consent_v1',
        type: 'Cookie + localStorage',
        category: 'Strictement nécessaire',
        purpose:
            'Mémorise tes choix de confidentialité afin de ne pas réafficher le bandeau à chaque page.',
        duration: `${RGPD_CONSENT_TTL_DAYS} jours (6 mois)`,
        exempt: true,
    },
    {
        name: 'marvel_tcg_demo_community_v2',
        type: 'localStorage',
        category: 'Préférences locales (Optionnel)',
        purpose:
            'Sauvegarde locale du mode aperçu des échanges lorsque tu n’es pas connecté.',
        duration: 'Jusqu’à révocation ou purge manuelle',
        exempt: false,
    },
    {
        name: 'marvel_tcg_conquest_squads_v3 / rooms_v3',
        type: 'localStorage',
        category: 'Préférences locales (Optionnel)',
        purpose:
            'Mémorisation locale de tes escouades d’essai et salons de démonstration Arène.',
        duration: 'Jusqu’à révocation ou purge manuelle',
        exempt: false,
    },
];

export default function PrivacyPolicyPage() {
    const router = useRouter();
    const supabaseReady = isSupabaseConfigured();

    const [loadingAccount, setLoadingAccount] = useState<boolean>(supabaseReady);
    const [account, setAccount] = useState<RgpdAccountState | null>(null);
    const [serviceRoleReady, setServiceRoleReady] = useState<boolean>(true);

    // État des contrôles Self-Service RGPD
    const [consentRecord, setConsentRecord] =
        useState<RgpdConsentRecord | null>(null);
    const [privacySignal, setPrivacySignal] = useState({
        gpc: false,
        dnt: false,
        anySignal: false,
    });

    const [usernameInput, setUsernameInput] = useState('');
    const [savingUsername, setSavingUsername] = useState(false);
    const [savingVisibility, setSavingVisibility] = useState(false);
    const [exporting, setExporting] = useState(false);

    const [deleteConfirmText, setDeleteConfirmText] = useState('');
    const [deletingAccount, setDeletingAccount] = useState(false);

    const [actionFeedback, setActionFeedback] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);

    useEffect(() => {
        let cancelled = false;

        const frame = window.requestAnimationFrame(() => {
            if (cancelled) return;
            setConsentRecord(readConsentRecord());
            setPrivacySignal(detectPrivacySignals());
        });

        const onConsentUpdated = () => {
            setConsentRecord(readConsentRecord());
        };
        window.addEventListener(RGPD_CONSENT_UPDATED_EVENT, onConsentUpdated);

        if (supabaseReady) {
            void (async () => {
                try {
                    const res = await fetch('/api/rgpd/profile', {
                        cache: 'no-store',
                    });
                    if (!res.ok || cancelled) return;
                    const data = (await res.json()) as {
                        authenticated?: boolean;
                        serviceRoleReady?: boolean;
                        account?: RgpdAccountState;
                    };
                    if (cancelled) return;
                    setServiceRoleReady(Boolean(data.serviceRoleReady));
                    if (data.authenticated && data.account) {
                        setAccount(data.account);
                        setUsernameInput(data.account.username || '');
                    } else {
                        setAccount(null);
                    }
                } catch {
                    // Hors-ligne gracieux
                } finally {
                    if (!cancelled) {
                        setLoadingAccount(false);
                    }
                }
            })();
        }

        return () => {
            cancelled = true;
            window.cancelAnimationFrame(frame);
            window.removeEventListener(
                RGPD_CONSENT_UPDATED_EVENT,
                onConsentUpdated
            );
        };
    }, [supabaseReady]);

    async function handleExportData() {
        setActionFeedback(null);
        setExporting(true);
        try {
            if (supabaseReady && account) {
                const res = await fetch('/api/rgpd/export', {
                    cache: 'no-store',
                });
                if (!res.ok) {
                    const errJson = (await res.json().catch(() => ({}))) as {
                        error?: string;
                    };
                    throw new Error(
                        errJson.error || 'Échec de l’export des données.'
                    );
                }
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                const stamp = new Date().toISOString().slice(0, 10);
                a.href = url;
                a.download = `marvel-tcg-donnees-rgpd-${stamp}.json`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);

                setActionFeedback({
                    type: 'success',
                    text: 'Ton archive RGPD complète (.JSON) a été téléchargée avec succès (Art. 15 & 20).',
                });
                return;
            }

            // Export local (visiteur non connecté ou environnement aperçu)
            const localEntries: Record<string, unknown> = {};
            if (typeof window !== 'undefined') {
                for (const key of OPTIONAL_LOCAL_STORAGE_KEYS) {
                    const raw = window.localStorage.getItem(key);
                    if (raw) {
                        try {
                            localEntries[key] = JSON.parse(raw);
                        } catch {
                            localEntries[key] = raw;
                        }
                    }
                }
            }
            const localExport = {
                meta: {
                    service: 'MARVEL TCG',
                    regulation: 'RGPD (UE 2016/679) — Art. 15 & Art. 20',
                    scope: 'donnees-locales-navigateur',
                    policyVersion: RGPD_POLICY_VERSION,
                    exportedAt: new Date().toISOString(),
                },
                consent: readConsentRecord(),
                browserSignals: detectPrivacySignals(),
                optionalLocalStorage: localEntries,
            };

            const blob = new Blob([JSON.stringify(localExport, null, 2)], {
                type: 'application/json;charset=utf-8',
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const stamp = new Date().toISOString().slice(0, 10);
            a.href = url;
            a.download = `marvel-tcg-donnees-locales-rgpd-${stamp}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);

            setActionFeedback({
                type: 'success',
                text: 'Tes données locales navigateur & preuve de consentement (.JSON) ont été exportées.',
            });
        } catch (err) {
            setActionFeedback({
                type: 'error',
                text:
                    err instanceof Error
                        ? err.message
                        : 'Erreur lors de l’export RGPD.',
            });
        } finally {
            setExporting(false);
        }
    }

    async function handleUpdateUsername(e: React.FormEvent) {
        e.preventDefault();
        if (!account) return;
        setActionFeedback(null);
        setSavingUsername(true);
        try {
            const res = await fetch('/api/rgpd/profile', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: usernameInput }),
            });
            const data = (await res.json()) as {
                error?: string;
                username?: string;
            };
            if (!res.ok) {
                throw new Error(
                    data.error || 'Impossible de modifier le nom de code.'
                );
            }
            setAccount((prev) =>
                prev
                    ? { ...prev, username: data.username ?? usernameInput }
                    : prev
            );
            setActionFeedback({
                type: 'success',
                text: 'Ton nom de code a bien été rectifié (Droit de rectification — Art. 16 RGPD).',
            });
        } catch (err) {
            setActionFeedback({
                type: 'error',
                text:
                    err instanceof Error
                        ? err.message
                        : 'Erreur lors de la rectification.',
            });
        } finally {
            setSavingUsername(false);
        }
    }

    async function handleToggleDirectoryVisibility() {
        if (!account) return;
        setActionFeedback(null);
        setSavingVisibility(true);
        const nextHidden = !account.hideFromDirectory;
        try {
            const res = await fetch('/api/rgpd/profile', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hideFromDirectory: nextHidden }),
            });
            const data = (await res.json()) as {
                error?: string;
                hideFromDirectory?: boolean;
            };
            if (!res.ok) {
                throw new Error(
                    data.error || 'Impossible de mettre à jour la visibilité.'
                );
            }
            const confirmed = Boolean(data.hideFromDirectory);
            setAccount((prev) =>
                prev ? { ...prev, hideFromDirectory: confirmed } : prev
            );
            setActionFeedback({
                type: 'success',
                text: confirmed
                    ? 'Ton profil et ton album sont désormais masqués de l’annuaire public des joueurs (Art. 21 RGPD).'
                    : 'Ton profil est de nouveau visible dans l’annuaire des joueurs.',
            });
        } catch (err) {
            setActionFeedback({
                type: 'error',
                text:
                    err instanceof Error
                        ? err.message
                        : 'Erreur lors de la mise à jour.',
            });
        } finally {
            setSavingVisibility(false);
        }
    }

    function handlePurgeBrowserStorage() {
        const removed = purgeOptionalLocalStorage();
        setActionFeedback({
            type: 'success',
            text:
                removed > 0
                    ? `${removed} clé(s) de stockage local optionnel effacée(s) de ton navigateur.`
                    : 'Ton navigateur ne contient déjà aucune donnée locale optionnelle Marvel TCG.',
        });
    }

    async function handleDeleteAccount(e: React.FormEvent) {
        e.preventDefault();
        if (!account) return;
        setActionFeedback(null);

        if (deleteConfirmText.trim().toUpperCase() !== 'SUPPRIMER') {
            setActionFeedback({
                type: 'error',
                text: 'Saisis exactement le mot SUPPRIMER pour confirmer l’effacement définitif.',
            });
            return;
        }

        setDeletingAccount(true);
        try {
            const res = await fetch('/api/rgpd/account', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ confirmation: deleteConfirmText }),
            });
            const data = (await res.json()) as {
                error?: string;
                message?: string;
            };
            if (!res.ok) {
                throw new Error(
                    data.error || 'Impossible de supprimer le compte.'
                );
            }

            purgeOptionalLocalStorage();
            const supabase = createClient();
            await supabase.auth.signOut().catch(() => undefined);

            setAccount(null);
            setDeleteConfirmText('');
            setActionFeedback({
                type: 'success',
                text:
                    data.message ||
                    'Ton compte et tes données ont été définitivement supprimés.',
            });
            router.refresh();
        } catch (err) {
            setActionFeedback({
                type: 'error',
                text:
                    err instanceof Error
                        ? err.message
                        : 'Erreur lors de la suppression.',
            });
        } finally {
            setDeletingAccount(false);
        }
    }

    return (
        <div className="min-h-screen bg-[#040906] text-zinc-100">
            <Navbar
                isLoggedIn={Boolean(account)}
                username={account?.username ?? null}
                credits={account?.credits ?? null}
            />

            <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10 space-y-8">
                {/* =========================================================
                    EN-TÊTE COMICS RGPD PRO MAX
                   ========================================================= */}
                <section className="relative overflow-hidden rounded-2xl surface-comic-doom p-6 sm:p-8 space-y-5">
                    <div className="pointer-events-none absolute inset-0 bg-comic-halftone-doom opacity-35" />

                    <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
                        <div className="space-y-2.5 max-w-3xl">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="marvel-brick px-2 py-0.5 text-xs">
                                    MARVEL
                                </span>
                                <span className="inline-flex items-center gap-1.5 -skew-x-6 border-2 border-black bg-[#a3e635] px-2.5 py-0.5 font-comic-display text-xs font-black tracking-wider text-black shadow-[2px_2px_0_#000]">
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    CONFORMITÉ RGPD (UE 2016/679) & CNIL
                                </span>
                                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                                    Version {RGPD_POLICY_VERSION} • MAJ{' '}
                                    {RGPD_POLICY_LAST_UPDATED}
                                </span>
                            </div>

                            <h1 className="font-comic-display italic text-3xl sm:text-5xl font-black leading-[0.95] text-white comic-text-outline">
                                POLITIQUE DE CONFIDENTIALITÉ &{' '}
                                <span className="text-[#4ade80]">
                                    CENTRE MES DONNÉES
                                </span>
                            </h1>

                            <p className="text-sm sm:text-base text-zinc-200 leading-relaxed">
                                Chez <strong>Marvel TCG</strong>, la protection
                                de ta vie privée est intégrée dès la conception
                                (<em>Privacy by Design</em>) :{' '}
                                <strong className="text-[#a3e635]">
                                    zéro publicité, zéro traceur tiers, zéro
                                    revente de données
                                </strong>
                                , et un contrôle complet en libre-service sur
                                tes données personnelles.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <a
                                href="#mes-droits"
                                className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-[#16a34a] hover:bg-[#22c55e] px-4 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000] transition"
                            >
                                <UserCheck className="w-4 h-4" />
                                <span>Exercer mes droits</span>
                            </a>

                            <button
                                id="privacy-open-cookies-btn"
                                type="button"
                                onClick={openCookieSettingsModal}
                                className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-[#0c1f14] hover:bg-[#13301f] px-4 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-[#a3e635] shadow-[3px_3px_0_#000] transition cursor-pointer"
                            >
                                <Cookie className="w-4 h-4" />
                                <span>Gérer mes cookies</span>
                            </button>
                        </div>
                    </div>

                    {/* Sommaire rapide */}
                    <nav
                        aria-label="Sommaire de la politique de confidentialité"
                        className="relative z-10 flex flex-wrap gap-2 border-t border-emerald-500/20 pt-4 text-xs font-mono"
                    >
                        {[
                            { href: '#mes-droits', label: '1. Mes Droits (Self-Service)' },
                            { href: '#responsable', label: '2. Responsable & Contact' },
                            { href: '#registre', label: '3. Données & Bases Légales' },
                            { href: '#cookies', label: '4. Cookies & Stockage' },
                            { href: '#securite', label: '5. Sous-traitants & Sécurité' },
                            { href: '#mineurs', label: '6. Mineurs & CNIL' },
                        ].map((item) => (
                            <a
                                key={item.href}
                                href={item.href}
                                className="rounded-lg border border-emerald-500/25 bg-black/55 hover:bg-emerald-500/15 px-3 py-1.5 font-bold text-emerald-200 transition"
                            >
                                {item.label}
                            </a>
                        ))}
                    </nav>
                </section>

                {/* Feedback global des actions RGPD */}
                {actionFeedback && (
                    <div
                        role="status"
                        className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-semibold ${
                            actionFeedback.type === 'error'
                                ? 'border-red-500/45 bg-red-950/60 text-red-200'
                                : 'border-emerald-400/45 bg-emerald-950/60 text-emerald-200'
                        }`}
                    >
                        {actionFeedback.type === 'error' ? (
                            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                        ) : (
                            <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" />
                        )}
                        <span>{actionFeedback.text}</span>
                    </div>
                )}

                {/* =========================================================
                    1. CENTRE DE CONTRÔLE RGPD EN LIBRE-SERVICE (ART. 15–21)
                   ========================================================= */}
                <section
                    id="mes-droits"
                    className="rounded-2xl border-2 border-black surface-vault p-6 sm:p-7 shadow-[6px_6px_0_#000000] space-y-6"
                >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-500/20 pb-4">
                        <div className="space-y-1">
                            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#a3e635]">
                                ARTICLES 15, 16, 17, 20 & 21 DU RGPD
                            </span>
                            <h2 className="font-comic-display italic text-2xl sm:text-3xl font-black uppercase text-white">
                                1. Centre de Contrôle — Exercer mes Droits en 1 Clic
                            </h2>
                        </div>

                        {account ? (
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-950/60 px-3 py-1.5 font-mono text-xs font-bold text-emerald-200">
                                <ShieldCheck className="w-4 h-4 text-[#4ade80]" />
                                Connecté : {account.username} ({account.email})
                            </span>
                        ) : (
                            !loadingAccount && (
                                <Link
                                    href="/login"
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 py-2 font-mono text-xs font-bold text-emerald-200 transition"
                                >
                                    Se connecter pour gérer son compte
                                </Link>
                            )
                        )}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* A. Droit d'accès & Portabilité (Export JSON) */}
                        <div className="rounded-xl border border-emerald-500/25 bg-black/50 p-5 flex flex-col justify-between gap-4">
                            <div className="space-y-1.5">
                                <div className="flex items-center gap-2 text-[#4ade80]">
                                    <Download className="w-5 h-5" />
                                    <h3 className="font-comic-display text-lg font-black uppercase text-white">
                                        Exporter toutes mes données (Art. 15 & 20)
                                    </h3>
                                </div>
                                <p className="text-xs text-zinc-300 leading-relaxed">
                                    Télécharge immédiatement une archive{' '}
                                    <code className="font-mono text-emerald-300">
                                        .JSON
                                    </code>{' '}
                                    structurée et lisible par machine contenant
                                    ton compte, ton profil, ton album complet,
                                    tes escouades d’Arène, tes échanges et tes
                                    preuves de consentement.
                                </p>
                            </div>

                            <button
                                id="rgpd-export-data-btn"
                                type="button"
                                disabled={exporting}
                                onClick={() => void handleExportData()}
                                className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-[#16a34a] hover:bg-[#22c55e] disabled:opacity-50 px-4 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000] transition cursor-pointer"
                            >
                                <Download className="w-4 h-4" />
                                <span>
                                    {exporting
                                        ? 'Génération de l’archive…'
                                        : account
                                          ? 'Télécharger mon archive RGPD (.JSON)'
                                          : 'Exporter mes données locales (.JSON)'}
                                </span>
                            </button>
                        </div>

                        {/* B. Consentement Cookies & Purge Stockage Local */}
                        <div className="rounded-xl border border-emerald-500/25 bg-black/50 p-5 flex flex-col justify-between gap-4">
                            <div className="space-y-1.5">
                                <div className="flex items-center gap-2 text-[#a3e635]">
                                    <SlidersHorizontal className="w-5 h-5" />
                                    <h3 className="font-comic-display text-lg font-black uppercase text-white">
                                        Cookies & Stockage Local (Art. 7)
                                    </h3>
                                </div>
                                <div className="text-xs text-zinc-300 space-y-1">
                                    <p>
                                        Statut actuel :{' '}
                                        {consentRecord ? (
                                            <strong className="text-emerald-300">
                                                Préférences locales{' '}
                                                {consentRecord.localPreferences
                                                    ? 'acceptées'
                                                    : 'refusées'}{' '}
                                                • Confort{' '}
                                                {consentRecord.uiComfort
                                                    ? 'accepté'
                                                    : 'refusé'}
                                            </strong>
                                        ) : (
                                            <strong className="text-amber-300">
                                                En attente de décision (aucun
                                                stockage optionnel déposé)
                                            </strong>
                                        )}
                                    </p>
                                    {consentRecord && (
                                        <p className="font-mono text-[10px] text-zinc-400">
                                            Enregistré le{' '}
                                            {new Date(
                                                consentRecord.decidedAt
                                            ).toLocaleString('fr-FR')}{' '}
                                            • Expire le{' '}
                                            {new Date(
                                                consentRecord.expiresAt
                                            ).toLocaleDateString('fr-FR')}
                                        </p>
                                    )}
                                    {privacySignal.anySignal && (
                                        <p className="font-mono text-[10px] text-amber-300">
                                            Signal navigateur{' '}
                                            {privacySignal.gpc ? 'GPC' : 'DNT'}{' '}
                                            actif et respecté.
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={openCookieSettingsModal}
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-black bg-[#a3e635] hover:bg-[#bef264] px-3.5 py-2.5 font-comic-display text-xs sm:text-sm font-black uppercase tracking-wider text-zinc-950 shadow-[3px_3px_0_#000] transition cursor-pointer"
                                >
                                    <Cookie className="w-4 h-4" />
                                    <span>Modifier mes choix</span>
                                </button>
                                <button
                                    id="rgpd-purge-local-btn"
                                    type="button"
                                    onClick={handlePurgeBrowserStorage}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-red-500/20 hover:border-red-400/40 px-3.5 py-2.5 text-xs font-bold text-zinc-200 hover:text-red-200 transition cursor-pointer"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Purger le navigateur</span>
                                </button>
                            </div>
                        </div>

                        {/* C. Droit d'opposition — Visibilité Annuaire Public (Art. 21) */}
                        <div className="rounded-xl border border-white/12 bg-black/50 p-5 flex flex-col justify-between gap-4">
                            <div className="space-y-1.5">
                                <div className="flex items-center gap-2 text-emerald-300">
                                    <EyeOff className="w-5 h-5" />
                                    <h3 className="font-comic-display text-lg font-black uppercase text-white">
                                        Visibilité dans l’Annuaire Public (Art. 21)
                                    </h3>
                                </div>
                                <p className="text-xs text-zinc-300 leading-relaxed">
                                    Tu peux t’opposer à tout moment à
                                    l’affichage de ton pseudo et de ta
                                    collection dans l’onglet{' '}
                                    <strong>Joueurs</strong>. Les autres
                                    utilisateurs ne pourront plus consulter ton
                                    album public.
                                </p>
                                {!serviceRoleReady && account && (
                                    <p className="text-[11px] text-amber-300">
                                        Note : ta préférence est sauvegardée sur
                                        ton compte ; son filtrage serveur dans
                                        l’annuaire requiert la variable{' '}
                                        <code className="font-mono">
                                            SUPABASE_SERVICE_ROLE_KEY
                                        </code>
                                        .
                                    </p>
                                )}
                            </div>

                            {account ? (
                                <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
                                    <span className="text-xs font-bold text-zinc-200">
                                        {account.hideFromDirectory
                                            ? 'Profil masqué de l’annuaire public'
                                            : 'Profil visible dans l’annuaire public'}
                                    </span>
                                    <button
                                        id="rgpd-toggle-directory-btn"
                                        type="button"
                                        role="switch"
                                        disabled={savingVisibility}
                                        aria-checked={account.hideFromDirectory}
                                        onClick={() =>
                                            void handleToggleDirectoryVisibility()
                                        }
                                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-black transition cursor-pointer disabled:opacity-50 ${
                                            account.hideFromDirectory
                                                ? 'bg-[#22c55e]'
                                                : 'bg-zinc-700'
                                        }`}
                                    >
                                        <span
                                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                                                account.hideFromDirectory
                                                    ? 'translate-x-5'
                                                    : 'translate-x-0.5'
                                            }`}
                                        />
                                    </button>
                                </div>
                            ) : (
                                <p className="font-mono text-[11px] text-zinc-500">
                                    Connecte-toi pour activer ou désactiver ta
                                    visibilité dans l’annuaire public.
                                </p>
                            )}
                        </div>

                        {/* D. Droit de rectification (Art. 16) */}
                        <div className="rounded-xl border border-white/12 bg-black/50 p-5 flex flex-col justify-between gap-4">
                            <div className="space-y-1.5">
                                <div className="flex items-center gap-2 text-amber-300">
                                    <FileText className="w-5 h-5" />
                                    <h3 className="font-comic-display text-lg font-black uppercase text-white">
                                        Rectifier mon Nom de Code (Art. 16)
                                    </h3>
                                </div>
                                <p className="text-xs text-zinc-300 leading-relaxed">
                                    Modifie instantanément ton pseudo associé à
                                    ton compte (3 à 24 caractères). Pour
                                    rectifier ton adresse email, contacte-nous
                                    directement.
                                </p>
                            </div>

                            {account ? (
                                <form
                                    onSubmit={(e) =>
                                        void handleUpdateUsername(e)
                                    }
                                    className="flex items-center gap-2"
                                >
                                    <input
                                        id="rgpd-rectify-username-input"
                                        type="text"
                                        minLength={3}
                                        maxLength={24}
                                        required
                                        value={usernameInput}
                                        onChange={(e) =>
                                            setUsernameInput(e.target.value)
                                        }
                                        className="flex-1 rounded-xl border border-white/15 bg-black/65 px-3 py-2 text-xs sm:text-sm text-white focus:border-[#22c55e] focus:outline-none"
                                    />
                                    <button
                                        id="rgpd-rectify-username-btn"
                                        type="submit"
                                        disabled={savingUsername}
                                        className="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-amber-400 hover:bg-amber-300 disabled:opacity-50 px-3.5 py-2 font-comic-display text-xs sm:text-sm font-black uppercase text-zinc-950 shadow-[2.5px_2.5px_0_#000] transition cursor-pointer"
                                    >
                                        <Save className="w-3.5 h-3.5" />
                                        <span>
                                            {savingUsername
                                                ? 'Enregistrement…'
                                                : 'Rectifier'}
                                        </span>
                                    </button>
                                </form>
                            ) : (
                                <p className="font-mono text-[11px] text-zinc-500">
                                    Connecte-toi pour modifier ton nom de code.
                                </p>
                            )}
                        </div>
                    </div>

                    {/* E. Droit à l'effacement / Suppression définitive du compte (Art. 17) */}
                    <div className="rounded-xl border border-red-500/35 bg-red-950/25 p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-red-300">
                                <AlertTriangle className="w-5 h-5 shrink-0" />
                                <h3 className="font-comic-display text-lg font-black uppercase text-red-200">
                                    Droit à l’Effacement — Supprimer
                                    définitivement mon compte (Art. 17)
                                </h3>
                            </div>
                            <span className="rounded border border-red-400/40 bg-red-950/70 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-red-200">
                                Action irréversible
                            </span>
                        </div>

                        <p className="text-xs text-zinc-300 leading-relaxed">
                            Supprime définitivement ton compte
                            d’authentification, ton profil, l’intégralité de ton
                            album de cartes, tes escouades d’Arène et annule tes
                            offres d’échange en attente. Pense à exporter ton
                            archive JSON avant de confirmer si tu souhaites
                            conserver une copie.
                        </p>

                        {account ? (
                            <form
                                onSubmit={(e) => void handleDeleteAccount(e)}
                                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1"
                            >
                                <input
                                    id="rgpd-delete-confirm-input"
                                    type="text"
                                    value={deleteConfirmText}
                                    onChange={(e) =>
                                        setDeleteConfirmText(e.target.value)
                                    }
                                    placeholder='Tape "SUPPRIMER" pour confirmer'
                                    className="flex-1 rounded-xl border border-red-400/40 bg-black/70 px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-zinc-500 focus:border-red-400 focus:outline-none"
                                />
                                <button
                                    id="rgpd-delete-account-btn"
                                    type="submit"
                                    disabled={
                                        deletingAccount ||
                                        deleteConfirmText
                                            .trim()
                                            .toUpperCase() !== 'SUPPRIMER'
                                    }
                                    className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-[#ec1d24] hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed px-5 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000] transition cursor-pointer"
                                >
                                    <Trash2 className="w-4 h-4" />
                                    <span>
                                        {deletingAccount
                                            ? 'Suppression en cours…'
                                            : 'Supprimer mon compte'}
                                    </span>
                                </button>
                            </form>
                        ) : (
                            <p className="font-mono text-[11px] text-zinc-400">
                                Connecte-toi à ton compte pour déclencher la
                                suppression immédiate en libre-service, ou
                                écris à{' '}
                                <a
                                    href={`mailto:${RGPD_CONTACT_EMAIL}`}
                                    className="text-emerald-300 underline"
                                >
                                    {RGPD_CONTACT_EMAIL}
                                </a>
                                .
                            </p>
                        )}
                    </div>
                </section>

                {/* =========================================================
                    2. RESPONSABLE DE TRAITEMENT & CONTACT
                   ========================================================= */}
                <section
                    id="responsable"
                    className="rounded-2xl border border-emerald-500/20 surface-vault p-6 space-y-3"
                >
                    <div className="flex items-center gap-2">
                        <Mail className="w-5 h-5 text-[#4ade80]" />
                        <h2 className="font-comic-display text-2xl font-black uppercase text-white">
                            2. Responsable de Traitement & Contact Confidentialité
                        </h2>
                    </div>
                    <p className="text-sm text-zinc-300 leading-relaxed">
                        Le site <strong>Marvel TCG</strong> est un projet
                        indépendant à vocation ludique et non commerciale, non
                        affilié à Marvel Entertainment, LLC ni The Walt Disney
                        Company. L’éditeur du projet agit en qualité de
                        responsable du traitement des données personnelles au
                        sens de l’article 4(7) du RGPD.
                    </p>
                    <div className="rounded-xl border border-emerald-500/20 bg-black/50 p-4 text-xs sm:text-sm text-zinc-200 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-300 block">
                                Point de contact RGPD / Exercice des droits
                            </span>
                            <a
                                href={`mailto:${RGPD_CONTACT_EMAIL}`}
                                className="font-mono font-bold text-[#a3e635] hover:underline"
                            >
                                {RGPD_CONTACT_EMAIL}
                            </a>
                        </div>
                        <span className="font-mono text-[11px] text-zinc-400">
                            Délai maximal de réponse légale : 1 mois (Art. 12.3
                            RGPD)
                        </span>
                    </div>
                </section>

                {/* =========================================================
                    3. REGISTRE DES DONNÉES, BASES LÉGALES & CONSERVATION
                   ========================================================= */}
                <section
                    id="registre"
                    className="rounded-2xl border border-emerald-500/20 surface-vault p-6 space-y-4"
                >
                    <div className="flex items-center gap-2">
                        <Database className="w-5 h-5 text-[#4ade80]" />
                        <h2 className="font-comic-display text-2xl font-black uppercase text-white">
                            3. Données Collectées, Finalités, Bases Légales &
                            Conservation
                        </h2>
                    </div>

                    <p className="text-sm text-zinc-300 leading-relaxed">
                        Conformément au principe de{' '}
                        <strong>minimisation des données (Art. 5.1.c)</strong>,
                        nous ne collectons que le strict minimum nécessaire au
                        fonctionnement du jeu. Aucune donnée sensible (Art. 9),
                        aucune donnée bancaire et aucun profilage publicitaire
                        ne sont traités.
                    </p>

                    <div className="overflow-x-auto rounded-xl border border-white/10">
                        <table className="w-full min-w-[720px] text-left text-xs">
                            <thead className="bg-emerald-950/60 font-mono text-[10px] uppercase tracking-wider text-emerald-200 border-b border-white/10">
                                <tr>
                                    <th className="px-4 py-3">Catégorie</th>
                                    <th className="px-4 py-3">
                                        Données traitées
                                    </th>
                                    <th className="px-4 py-3">Finalité</th>
                                    <th className="px-4 py-3">Base légale</th>
                                    <th className="px-4 py-3">Conservation</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.07] bg-black/45 text-zinc-300">
                                {DATA_REGISTER_ROWS.map((row) => (
                                    <tr key={row.category}>
                                        <td className="px-4 py-3 font-bold text-white align-top">
                                            {row.category}
                                        </td>
                                        <td className="px-4 py-3 align-top leading-relaxed">
                                            {row.fields}
                                        </td>
                                        <td className="px-4 py-3 align-top leading-relaxed">
                                            {row.purpose}
                                        </td>
                                        <td className="px-4 py-3 align-top text-emerald-300 font-medium">
                                            {row.legalBasis}
                                        </td>
                                        <td className="px-4 py-3 align-top text-zinc-300">
                                            {row.retention}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>

                {/* =========================================================
                    4. COOKIES & STOCKAGE LOCAL (CONFORMITÉ CNIL)
                   ========================================================= */}
                <section
                    id="cookies"
                    className="rounded-2xl border border-emerald-500/20 surface-vault p-6 space-y-4"
                >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <Cookie className="w-5 h-5 text-[#a3e635]" />
                            <h2 className="font-comic-display text-2xl font-black uppercase text-white">
                                4. Cookies & Stockage Local (Directives CNIL)
                            </h2>
                        </div>
                        <button
                            type="button"
                            onClick={openCookieSettingsModal}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-1.5 font-mono text-xs font-bold text-emerald-200 transition cursor-pointer"
                        >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>Ouvrir le gestionnaire</span>
                        </button>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-white/10">
                        <table className="w-full min-w-[680px] text-left text-xs">
                            <thead className="bg-emerald-950/60 font-mono text-[10px] uppercase tracking-wider text-emerald-200 border-b border-white/10">
                                <tr>
                                    <th className="px-4 py-3">Nom / Clé</th>
                                    <th className="px-4 py-3">Support</th>
                                    <th className="px-4 py-3">Catégorie</th>
                                    <th className="px-4 py-3">Finalité</th>
                                    <th className="px-4 py-3">Durée</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.07] bg-black/45 text-zinc-300">
                                {COOKIES_TABLE_ROWS.map((c) => (
                                    <tr key={c.name}>
                                        <td className="px-4 py-3 font-mono text-[11px] font-bold text-emerald-200 align-top">
                                            {c.name}
                                        </td>
                                        <td className="px-4 py-3 align-top">
                                            {c.type}
                                        </td>
                                        <td className="px-4 py-3 align-top">
                                            <span
                                                className={`inline-block rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                                                    c.exempt
                                                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/35'
                                                        : 'bg-amber-500/15 text-amber-200 border border-amber-400/35'
                                                }`}
                                            >
                                                {c.category}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 align-top leading-relaxed">
                                            {c.purpose}
                                        </td>
                                        <td className="px-4 py-3 align-top">
                                            {c.duration}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>

                {/* =========================================================
                    5. SOUS-TRAITANTS, TRANSFERTS & SÉCURITÉ (ART. 25, 32, 44)
                   ========================================================= */}
                <section
                    id="securite"
                    className="rounded-2xl border border-emerald-500/20 surface-vault p-6 space-y-4"
                >
                    <div className="flex items-center gap-2">
                        <Server className="w-5 h-5 text-[#4ade80]" />
                        <h2 className="font-comic-display text-2xl font-black uppercase text-white">
                            5. Sous-traitants, Transferts & Mesures de Sécurité
                        </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm text-zinc-300">
                        <div className="rounded-xl border border-white/10 bg-black/45 p-4 space-y-2">
                            <div className="flex items-center gap-2 font-comic-display text-base font-black uppercase text-white">
                                <Globe className="w-4 h-4 text-[#4ade80]" />
                                <span>Sous-traitants & Transferts Hors UE</span>
                            </div>
                            <ul className="list-disc pl-4 space-y-1.5 leading-relaxed">
                                <li>
                                    <strong>Supabase Inc.</strong> :
                                    authentification, base PostgreSQL, stockage
                                    des escouades et temps réel PvP. Lorsque les
                                    données transitent hors EEE, les transferts
                                    sont encadrés par les Clauses Contractuelles
                                    Types (CCT) de la Commission européenne et
                                    le Data Privacy Framework.
                                </li>
                                <li>
                                    <strong>Hébergement Web</strong> : diffusion
                                    de l’application et journaux techniques
                                    éphémères dédiés à la sécurité anti-abus.
                                </li>
                                <li>
                                    <strong>Polices & Médias sans suivi</strong>{' '}
                                    : les polices sont auto-hébergées au build
                                    via{' '}
                                    <code className="font-mono text-emerald-300">
                                        next/font
                                    </code>{' '}
                                    (aucun appel vers les serveurs Google Fonts
                                    depuis ton navigateur) et les images
                                    externes utilisent{' '}
                                    <code className="font-mono text-emerald-300">
                                        referrerPolicy=&quot;no-referrer&quot;
                                    </code>{' '}
                                    ou un proxy serveur{' '}
                                    <code className="font-mono text-emerald-300">
                                        /api/image
                                    </code>
                                    .
                                </li>
                            </ul>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-black/45 p-4 space-y-2">
                            <div className="flex items-center gap-2 font-comic-display text-base font-black uppercase text-white">
                                <Lock className="w-4 h-4 text-[#a3e635]" />
                                <span>Sécurité & Privacy by Design (Art. 32)</span>
                            </div>
                            <ul className="list-disc pl-4 space-y-1.5 leading-relaxed">
                                <li>
                                    Chiffrement systématique des échanges en
                                    transit (HTTPS / TLS) et des mots de passe
                                    (hachage sécurisé).
                                </li>
                                <li>
                                    Séparation stricte entre identifiants privés
                                    (email jamais exposé dans les API publiques
                                    comme{' '}
                                    <code className="font-mono">/api/players</code>
                                    ) et profil ludique.
                                </li>
                                <li>
                                    En-têtes HTTP renforcés :{' '}
                                    <code className="font-mono">
                                        X-Content-Type-Options: nosniff
                                    </code>
                                    ,{' '}
                                    <code className="font-mono">
                                        X-Frame-Options: SAMEORIGIN
                                    </code>
                                    ,{' '}
                                    <code className="font-mono">
                                        Referrer-Policy
                                    </code>{' '}
                                    et{' '}
                                    <code className="font-mono">
                                        Permissions-Policy
                                    </code>{' '}
                                    (caméra, micro, géolocalisation et Topics
                                    API bloqués).
                                </li>
                            </ul>
                        </div>
                    </div>
                </section>

                {/* =========================================================
                    6. PROTECTION DES MINEURS & RÉCLAMATION CNIL
                   ========================================================= */}
                <section
                    id="mineurs"
                    className="rounded-2xl border border-emerald-500/20 surface-vault p-6 space-y-4"
                >
                    <h2 className="font-comic-display text-2xl font-black uppercase text-white">
                        6. Mineurs (Art. 8) & Réclamation auprès de la CNIL
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm text-zinc-300 leading-relaxed">
                        <div className="rounded-xl border border-white/10 bg-black/45 p-4 space-y-1.5">
                            <h3 className="font-comic-display text-base font-black uppercase text-[#a3e635]">
                                Protection des mineurs (France : 15 ans)
                            </h3>
                            <p>
                                Conformément à l’article 8 du RGPD et à
                                l’article 45 de la loi Informatique et Libertés,
                                l’inscription autonome est réservée aux
                                personnes âgées d’au moins{' '}
                                <strong>15 ans</strong>. En dessous de cet âge,
                                le consentement conjoint d’un titulaire de
                                l’autorité parentale est requis.
                            </p>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-black/45 p-4 space-y-2">
                            <h3 className="font-comic-display text-base font-black uppercase text-[#4ade80]">
                                Droit d’introduire une réclamation (Art. 77)
                            </h3>
                            <p>
                                Si tu estimes, après nous avoir contactés, que
                                tes droits sur tes données personnelles ne sont
                                pas respectés, tu peux adresser une réclamation
                                directement auprès de la{' '}
                                <strong>
                                    CNIL (Commission Nationale de l’Informatique
                                    et des Libertés)
                                </strong>
                                .
                            </p>
                            <a
                                href="https://www.cnil.fr/fr/plaintes"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#a3e635] hover:underline"
                            >
                                <span>cnil.fr/fr/plaintes</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                        </div>
                    </div>
                </section>
            </main>
        </div>
    );
}

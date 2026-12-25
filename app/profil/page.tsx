'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { getCatalogCardsCached } from '@/lib/client-cache';
import {
    MARVEL_CATALOG,
    MARVEL_CATALOG_COUNT,
    normalizeCardRarity,
    normalizeMarvelCard,
} from '@/lib/marvel-catalog';
import { remapDuplicateCardId } from '@/lib/legacy-card-map';
import {
    createInitialDemoShowcases,
    loadDemoShowcases,
    MAX_SHOWCASES_PER_USER,
    saveDemoShowcases,
} from '@/lib/showcases-config';
import { getPlayerShieldRank } from '@/lib/trade-helpers';
import { openCookieSettingsModal } from '@/lib/rgpd';
import { RARITY_METADATA } from '@/services/tcg-config';
import { Navbar } from '@/components/ui/Navbar';
import { useDisplayMode } from '@/components/providers/DisplayModeProvider';
import { ShowcaseLayoutDisplay } from '@/components/showcases/ShowcaseLayoutDisplay';
import {
    CardRarity,
    MarvelCard as MarvelCardType,
    PlayerProfile,
    PlayerShowcase,
    ShowcaseLayoutId,
    ShowcaseThemeId,
} from '@/types/tcg';
import {
    AlertCircle,
    ArrowLeftRight,
    ArrowRight,
    Box,
    CheckCircle2,
    Coins,
    Cookie,
    Download,
    Eye,
    EyeOff,
    Layers,
    LogOut,
    Plus,
    Save,
    Settings,
    Shield,
    ShieldCheck,
    Sparkles,
    Swords,
    Trophy,
    User,
} from 'lucide-react';

const ShowcaseStudioModal = dynamic(
    () =>
        import('@/components/showcases/ShowcaseStudioModal').then(
            (m) => m.ShowcaseStudioModal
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

type ProfileTab = 'overview' | 'vitrines' | 'compte';

const DEMO_OWNED_MAP_ENTRIES: Array<[number, number]> = [
    [5, 4],
    [6, 3],
    [1, 3],
    [198, 3],
    [185, 2],
    [335, 2],
    [265, 1],
    [362, 1],
    [372, 1],
    [316, 1],
    [317, 1],
    [318, 1],
    [78, 1],
    [50, 1],
    [388, 1],
    [390, 1],
];

export default function ProfilePage() {
    const router = useRouter();
    const supabaseReady = isSupabaseConfigured();
    const { renderMode, setRenderMode, webglSupported } = useDisplayMode();

    const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
    const [loading, setLoading] = useState<boolean>(supabaseReady);
    const [profile, setProfile] = useState<PlayerProfile | null>(null);
    const [email, setEmail] = useState<string | null>(null);
    const [hideFromDirectory, setHideFromDirectory] = useState<boolean>(false);

    const [allCards, setAllCards] = useState<MarvelCardType[]>(() =>
        supabaseReady ? [] : MARVEL_CATALOG
    );
    const [ownedMap, setOwnedMap] = useState<Map<number, number>>(() =>
        supabaseReady ? new Map() : new Map(DEMO_OWNED_MAP_ENTRIES)
    );

    // Vitrines
    const [showcases, setShowcases] = useState<PlayerShowcase[]>(() =>
        supabaseReady ? [] : createInitialDemoShowcases()
    );
    const [studioOpen, setStudioOpen] = useState(false);
    const [editingShowcase, setEditingShowcase] =
        useState<PlayerShowcase | null>(null);
    const [savingShowcase, setSavingShowcase] = useState(false);
    const [studioError, setStudioError] = useState<string | null>(null);

    // Inspecteur 3D
    const [inspectedCard, setInspectedCard] = useState<{
        card: MarvelCardType;
        quantity: number;
    } | null>(null);

    // Paramètres compte
    const [usernameInput, setUsernameInput] = useState('');
    const [savingUsername, setSavingUsername] = useState(false);
    const [savingVisibility, setSavingVisibility] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [feedback, setFeedback] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);

    // Lire ?tab=vitrines ou ?tab=compte + charger vitrines démo hors-ligne
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        const tabParam = params.get('tab');
        const timer = window.setTimeout(() => {
            if (tabParam === 'vitrines' || tabParam === 'compte') {
                setActiveTab(tabParam);
            }
            if (!supabaseReady) {
                setShowcases(loadDemoShowcases());
                setUsernameInput('Agent Stark (Aperçu)');
            }
        }, 0);
        return () => window.clearTimeout(timer);
    }, [supabaseReady]);

    // Chargement Supabase complet en parallèle
    useEffect(() => {
        if (!supabaseReady) return;
        let cancelled = false;
        const supabase = createClient();

        async function loadProfileBundle() {
            try {
                const [cachedCatalog, authResult] = await Promise.all([
                    getCatalogCardsCached(),
                    supabase.auth.getUser(),
                ]);

                let catalog = cachedCatalog ?? [];
                const user = authResult.data?.user ?? null;

                if (catalog.length === 0) {
                    const { data: directCards } = await supabase
                        .from('cards')
                        .select('*')
                        .order('id', { ascending: true })
                        .range(0, 4999);
                    if (directCards && directCards.length > 0) {
                        catalog = (directCards as MarvelCardType[]).map((c) =>
                            normalizeMarvelCard(c)
                        );
                    }
                }

                if (cancelled) return;
                const finalCatalog =
                    catalog.length > 0 ? catalog : MARVEL_CATALOG;
                setAllCards(finalCatalog);

                if (!user) {
                    setProfile(null);
                    setLoading(false);
                    return;
                }

                setEmail(user.email ?? null);
                const meta = (user.user_metadata || {}) as Record<
                    string,
                    unknown
                >;
                setHideFromDirectory(Boolean(meta.rgpd_hide_from_directory));

                const [profRes, ownedRes, showcasesRes] = await Promise.all([
                    supabase
                        .from('profiles')
                        .select('*')
                        .eq('id', user.id)
                        .single(),
                    supabase
                        .from('user_cards')
                        .select('card_id, quantity')
                        .eq('user_id', user.id)
                        .gt('quantity', 0)
                        .range(0, 4999),
                    fetch('/api/showcases', { cache: 'no-store' }).catch(
                        () => null
                    ),
                ]);

                if (cancelled) return;

                if (profRes.data) {
                    const p = profRes.data as PlayerProfile;
                    setProfile(p);
                    setUsernameInput(p.username || '');
                }

                const validIds = new Set(finalCatalog.map((c) => c.id));
                const nextOwned = new Map<number, number>();
                for (const row of ownedRes.data || []) {
                    const resolved = remapDuplicateCardId(
                        row.card_id,
                        validIds
                    );
                    if (validIds.has(resolved)) {
                        nextOwned.set(
                            resolved,
                            (nextOwned.get(resolved) ?? 0) + row.quantity
                        );
                    }
                }
                setOwnedMap(nextOwned);

                if (showcasesRes && showcasesRes.ok) {
                    const scData = (await showcasesRes.json()) as {
                        showcases?: PlayerShowcase[];
                    };
                    if (Array.isArray(scData.showcases)) {
                        setShowcases(scData.showcases);
                    }
                }
            } catch {
                // Fallback silencieux
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        void loadProfileBundle();
        return () => {
            cancelled = true;
        };
    }, [supabaseReady]);

    const cardById = useMemo(() => {
        const m = new Map<number, MarvelCardType>();
        for (const c of allCards) m.set(c.id, c);
        return m;
    }, [allCards]);

    const ownedCards = useMemo(() => {
        return allCards.filter((c) => (ownedMap.get(c.id) ?? 0) > 0);
    }, [allCards, ownedMap]);

    const stats = useMemo(() => {
        const rarityCounts: Record<CardRarity, number> = {
            common: 0,
            rare: 0,
            epic: 0,
            legendary: 0,
            mythic: 0,
        };
        let totalCopies = 0;
        let duplicates = 0;

        for (const [cardId, qty] of ownedMap.entries()) {
            const card = cardById.get(cardId);
            if (!card || qty <= 0) continue;
            const r = normalizeCardRarity(card.rarity, card);
            rarityCounts[r] += 1;
            totalCopies += qty;
            if (qty > 1) duplicates += qty - 1;
        }

        const uniqueCount = ownedMap.size;
        const totalCatalog =
            allCards.length > 0 ? allCards.length : MARVEL_CATALOG_COUNT;
        const completionPct =
            totalCatalog > 0
                ? Math.min(100, Math.round((uniqueCount / totalCatalog) * 100))
                : 0;

        return {
            uniqueCount,
            totalCatalog,
            completionPct,
            totalCopies,
            duplicates,
            rarityCounts,
        };
    }, [allCards.length, cardById, ownedMap]);

    const shieldRank = getPlayerShieldRank(stats.uniqueCount);

    // Actions Vitrines
    const handleSaveShowcase = useCallback(
        async (payload: {
            id?: string;
            title: string;
            subtitle: string;
            layout: ShowcaseLayoutId;
            theme: ShowcaseThemeId;
            cardIds: number[];
        }) => {
            setStudioError(null);
            setSavingShowcase(true);

            try {
                if (!supabaseReady) {
                    const nowIso = new Date().toISOString();
                    let nextList: PlayerShowcase[];
                    if (payload.id) {
                        nextList = showcases.map((sc) =>
                            sc.id === payload.id
                                ? {
                                      ...sc,
                                      title: payload.title,
                                      subtitle: payload.subtitle,
                                      layout: payload.layout,
                                      theme: payload.theme,
                                      cardIds: payload.cardIds,
                                      updatedAt: nowIso,
                                  }
                                : sc
                        );
                    } else {
                        const created: PlayerShowcase = {
                            id: `demo-sc-${Date.now()}`,
                            userId: 'demo-self',
                            title: payload.title,
                            subtitle: payload.subtitle,
                            layout: payload.layout,
                            theme: payload.theme,
                            cardIds: payload.cardIds,
                            orderIndex: showcases.length,
                            createdAt: nowIso,
                            updatedAt: nowIso,
                        };
                        nextList = [...showcases, created];
                    }
                    setShowcases(nextList);
                    saveDemoShowcases(nextList);
                    setStudioOpen(false);
                    setEditingShowcase(null);
                    setFeedback({
                        type: 'success',
                        text: 'Vitrine enregistrée (mode aperçu).',
                    });
                    return;
                }

                const res = await fetch('/api/showcases', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                const data = (await res.json()) as {
                    showcases?: PlayerShowcase[];
                    error?: string;
                };
                if (!res.ok) {
                    setStudioError(
                        data.error || 'Impossible d’enregistrer cette vitrine.'
                    );
                    return;
                }
                if (Array.isArray(data.showcases)) {
                    setShowcases(data.showcases);
                }
                setStudioOpen(false);
                setEditingShowcase(null);
                setFeedback({
                    type: 'success',
                    text: 'Vitrine mise à jour avec succès !',
                });
            } catch {
                setStudioError('Erreur réseau lors de la sauvegarde.');
            } finally {
                setSavingShowcase(false);
            }
        },
        [showcases, supabaseReady]
    );

    const handleDeleteShowcase = useCallback(
        async (target: PlayerShowcase) => {
            if (!supabaseReady) {
                const next = showcases.filter((s) => s.id !== target.id);
                setShowcases(next);
                saveDemoShowcases(next);
                return;
            }
            try {
                const res = await fetch(
                    `/api/showcases?id=${encodeURIComponent(target.id)}`,
                    { method: 'DELETE' }
                );
                const data = (await res.json()) as {
                    showcases?: PlayerShowcase[];
                    error?: string;
                };
                if (!res.ok) {
                    setFeedback({
                        type: 'error',
                        text: data.error || 'Suppression impossible.',
                    });
                    return;
                }
                if (Array.isArray(data.showcases)) {
                    setShowcases(data.showcases);
                }
                setFeedback({
                    type: 'success',
                    text: 'Vitrine supprimée.',
                });
            } catch {
                setFeedback({
                    type: 'error',
                    text: 'Erreur réseau lors de la suppression.',
                });
            }
        },
        [showcases, supabaseReady]
    );

    const handleMoveShowcase = useCallback(
        async (target: PlayerShowcase, direction: -1 | 1) => {
            const idx = showcases.findIndex((s) => s.id === target.id);
            const swapIdx = idx + direction;
            if (idx < 0 || swapIdx < 0 || swapIdx >= showcases.length) return;

            const reordered = [...showcases];
            const [item] = reordered.splice(idx, 1);
            reordered.splice(swapIdx, 0, item);
            const normalized = reordered.map((sc, i) => ({
                ...sc,
                orderIndex: i,
            }));
            setShowcases(normalized);

            if (!supabaseReady) {
                saveDemoShowcases(normalized);
                return;
            }

            try {
                const res = await fetch('/api/showcases', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'reorder',
                        orderedIds: normalized.map((s) => s.id),
                    }),
                });
                if (res.ok) {
                    const data = (await res.json()) as {
                        showcases?: PlayerShowcase[];
                    };
                    if (Array.isArray(data.showcases)) {
                        setShowcases(data.showcases);
                    }
                }
            } catch {
                // Conserve l'ordre optimiste
            }
        },
        [showcases, supabaseReady]
    );

    // Actions Compte & RGPD
    async function handleSaveUsername(e: React.FormEvent) {
        e.preventDefault();
        setFeedback(null);
        const cleaned = usernameInput.trim();
        if (cleaned.length < 3 || cleaned.length > 24) {
            setFeedback({
                type: 'error',
                text: 'Le nom de code doit contenir entre 3 et 24 caractères.',
            });
            return;
        }
        if (!supabaseReady) {
            setFeedback({
                type: 'success',
                text: `Nom de code « ${cleaned} » enregistré (mode aperçu).`,
            });
            return;
        }
        setSavingUsername(true);
        try {
            const res = await fetch('/api/rgpd/profile', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: cleaned }),
            });
            const data = await res.json();
            if (!res.ok) {
                setFeedback({
                    type: 'error',
                    text: data.error || 'Impossible de modifier le pseudo.',
                });
                return;
            }
            setProfile((prev) =>
                prev ? { ...prev, username: data.username || cleaned } : prev
            );
            setFeedback({
                type: 'success',
                text: 'Nom de code mis à jour avec succès !',
            });
        } catch {
            setFeedback({
                type: 'error',
                text: 'Erreur réseau lors de la mise à jour du profil.',
            });
        } finally {
            setSavingUsername(false);
        }
    }

    async function handleToggleVisibility() {
        const nextVal = !hideFromDirectory;
        setFeedback(null);
        if (!supabaseReady) {
            setHideFromDirectory(nextVal);
            setFeedback({
                type: 'success',
                text: nextVal
                    ? 'Profil masqué de l’annuaire public (aperçu).'
                    : 'Profil visible dans l’annuaire public (aperçu).',
            });
            return;
        }
        setSavingVisibility(true);
        try {
            const res = await fetch('/api/rgpd/profile', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hideFromDirectory: nextVal }),
            });
            const data = await res.json();
            if (!res.ok) {
                setFeedback({
                    type: 'error',
                    text: data.error || 'Impossible de modifier la visibilité.',
                });
                return;
            }
            setHideFromDirectory(Boolean(data.hideFromDirectory));
            setFeedback({
                type: 'success',
                text: data.hideFromDirectory
                    ? 'Ton profil est maintenant masqué de l’annuaire public.'
                    : 'Ton profil est de nouveau visible dans l’annuaire public.',
            });
        } catch {
            setFeedback({
                type: 'error',
                text: 'Erreur réseau lors de la mise à jour.',
            });
        } finally {
            setSavingVisibility(false);
        }
    }

    async function handleExportData() {
        if (!supabaseReady) return;
        setExporting(true);
        setFeedback(null);
        try {
            const res = await fetch('/api/rgpd/export', { cache: 'no-store' });
            if (!res.ok) {
                setFeedback({
                    type: 'error',
                    text: 'Impossible d’exporter tes données pour le moment.',
                });
                return;
            }
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `marvel-tcg-export-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
            setFeedback({
                type: 'success',
                text: 'Export JSON téléchargé.',
            });
        } catch {
            setFeedback({
                type: 'error',
                text: 'Erreur lors du téléchargement de l’export.',
            });
        } finally {
            setExporting(false);
        }
    }

    async function handleLogout() {
        if (!supabaseReady) {
            router.push('/login');
            return;
        }
        const supabase = createClient();
        await supabase.auth.signOut();
        router.push('/login');
        router.refresh();
    }

    const displayName = profile?.username || (supabaseReady ? 'Agent' : 'Agent Stark (Aperçu)');
    const displayCredits = profile?.credits ?? (supabaseReady ? 0 : 1250);
    const isAuthenticated = Boolean(profile) || !supabaseReady;

    return (
        <div className="min-h-screen bg-[#07090f] text-zinc-100 pb-20 md:pb-10">
            <Navbar
                isLoggedIn={Boolean(profile)}
                username={profile?.username}
                credits={profile?.credits}
            />

            {/* En-tête Dossier Agent Marvel Comics */}
            <section className="relative overflow-hidden border-b-2 border-black bg-[#090d16] shadow-[0_8px_28px_rgba(0,0,0,0.8)]">
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(236,29,36,0.22),transparent_65%)]" />
                <div className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-35" />

                <div className="relative mx-auto max-w-6xl px-4 py-7 sm:py-9">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                        <div className="flex items-center gap-4">
                            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-black bg-gradient-to-br from-[#ec1d24] to-[#991b1b] text-white shadow-[4px_4px_0_#000]">
                                <User className="w-8 h-8" />
                            </div>
                            <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="comics-brick rounded-[3px] px-2 py-0.5 text-[10px]">
                                        DOSSIER AGENT
                                    </span>
                                    <span
                                        className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${shieldRank.badgeClass}`}
                                    >
                                        {shieldRank.levelCode} • {shieldRank.title}
                                    </span>
                                </div>
                                <h1 className="font-comic-display italic text-3xl sm:text-4xl font-black text-white comic-text-outline truncate">
                                    {displayName}
                                </h1>
                                <p className="font-mono text-xs text-zinc-400">
                                    {stats.uniqueCount} / {stats.totalCatalog}{' '}
                                    cartes débloquées ({stats.completionPct}%) •{' '}
                                    {showcases.length} vitrine(s)
                                </p>
                            </div>
                        </div>

                        {isAuthenticated && (
                            <div className="flex flex-wrap items-center gap-2.5">
                                <div className="rounded-xl border-2 border-black bg-black/75 px-3.5 py-2 shadow-[3px_3px_0_#000] flex items-center gap-2">
                                    <Coins className="w-4 h-4 text-[#facc15]" />
                                    <span className="font-mono text-sm font-black text-amber-200">
                                        {displayCredits.toLocaleString('fr-FR')}{' '}
                                        CR
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setActiveTab('vitrines');
                                        setEditingShowcase(null);
                                        setStudioError(null);
                                        setStudioOpen(true);
                                    }}
                                    disabled={
                                        showcases.length >=
                                            MAX_SHOWCASES_PER_USER ||
                                        ownedCards.length === 0
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-[#facc15] hover:bg-amber-300 disabled:opacity-45 px-3.5 py-2 font-comic-display text-sm font-black tracking-wider text-zinc-950 shadow-[3px_3px_0_#000] transition cursor-pointer disabled:cursor-not-allowed"
                                >
                                    <Plus className="w-4 h-4" />
                                    Nouvelle Vitrine
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Barre d'onglets simplifiée */}
                    {isAuthenticated && (
                        <div className="mt-6 flex flex-wrap gap-2">
                            {(
                                [
                                    {
                                        id: 'overview',
                                        label: 'Vue d’ensemble',
                                        icon: Trophy,
                                    },
                                    {
                                        id: 'vitrines',
                                        label: `Mes Vitrines (${showcases.length}/${MAX_SHOWCASES_PER_USER})`,
                                        icon: Sparkles,
                                    },
                                    {
                                        id: 'compte',
                                        label: 'Compte & Sécurité',
                                        icon: Settings,
                                    },
                                ] as const
                            ).map((tab) => {
                                const Icon = tab.icon;
                                const active = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`inline-flex items-center gap-2 rounded-xl border-2 border-black px-4 py-2 font-comic-display text-sm font-black tracking-wider transition cursor-pointer ${
                                            active
                                                ? 'bg-[#ec1d24] text-white shadow-[3px_3px_0_#000]'
                                                : 'bg-black/60 text-zinc-300 hover:bg-white/[0.08] hover:text-white'
                                        }`}
                                    >
                                        <Icon className="w-4 h-4" />
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            </section>

            <main className="mx-auto max-w-6xl px-3 sm:px-4 py-7 space-y-6">
                {feedback && (
                    <div
                        className={`flex items-center gap-2 rounded-xl border-2 border-black px-4 py-3 text-sm font-semibold shadow-[3px_3px_0_#000] ${
                            feedback.type === 'success'
                                ? 'bg-emerald-950/90 text-emerald-200'
                                : 'bg-red-950/90 text-red-200'
                        }`}
                    >
                        {feedback.type === 'success' ? (
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                            <AlertCircle className="w-4 h-4 shrink-0" />
                        )}
                        <span>{feedback.text}</span>
                    </div>
                )}

                {loading ? (
                    <div className="rounded-2xl surface-comic-panel p-10 text-center font-mono text-sm text-zinc-400">
                        Chargement du dossier Agent...
                    </div>
                ) : !isAuthenticated ? (
                    <div className="rounded-2xl surface-comic-panel p-8 text-center space-y-4 max-w-lg mx-auto">
                        <Shield className="w-10 h-10 text-[#ec1d24] mx-auto" />
                        <h2 className="font-comic-display text-2xl font-black text-white">
                            Connecte-toi pour accéder à ton Profil
                        </h2>
                        <p className="text-sm text-zinc-400">
                            Gère ton compte Agent, crée tes vitrines de cartes
                            Marvel et suis ta progression.
                        </p>
                        <Link
                            href="/login"
                            className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-[#ec1d24] hover:bg-red-500 px-5 py-2.5 font-comic-display text-base font-black tracking-wider text-white shadow-[3px_3px_0_#000] transition"
                        >
                            Connexion Agent
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                ) : (
                    <>
                        {/* ONGLET 1 : VUE D'ENSEMBLE */}
                        {activeTab === 'overview' && (
                            <div className="space-y-6">
                                {/* Progression Album & Raretés */}
                                <section className="rounded-2xl surface-comic-panel p-5 sm:p-6 space-y-5">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div>
                                            <h2 className="font-comic-display text-2xl font-black text-white">
                                                Progression de ta Collection
                                            </h2>
                                            <p className="text-xs text-zinc-400">
                                                {stats.totalCopies} cartes au
                                                total dont {stats.duplicates}{' '}
                                                doublon(s) disponibles pour la
                                                Forge ou les échanges.
                                            </p>
                                        </div>
                                        <span className="font-mono text-xl font-black text-[#facc15]">
                                            {stats.completionPct}%
                                        </span>
                                    </div>

                                    <div className="h-3 w-full rounded-full border-2 border-black bg-zinc-900 overflow-hidden">
                                        <div
                                            style={{
                                                width: `${stats.completionPct}%`,
                                            }}
                                            className="h-full rounded-full bg-gradient-to-r from-[#ec1d24] via-amber-400 to-[#facc15] transition-all duration-500"
                                        />
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                                        {(
                                            [
                                                'common',
                                                'rare',
                                                'epic',
                                                'legendary',
                                                'mythic',
                                            ] as CardRarity[]
                                        ).map((rar) => {
                                            const meta = RARITY_METADATA[rar];
                                            return (
                                                <div
                                                    key={rar}
                                                    className="rounded-xl border-2 border-black bg-black/55 p-3 shadow-[2px_2px_0_#000]"
                                                >
                                                    <div className="flex items-center gap-1.5">
                                                        <span
                                                            className={`h-2.5 w-2.5 rounded-full ${meta.dotColor}`}
                                                        />
                                                        <span
                                                            className={`font-comic-display text-xs font-bold tracking-wider ${meta.colorText}`}
                                                        >
                                                            {meta.label}
                                                        </span>
                                                    </div>
                                                    <div className="mt-1 font-mono text-xl font-black text-white">
                                                        {
                                                            stats.rarityCounts[
                                                                rar
                                                            ]
                                                        }
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </section>

                                {/* Accès rapides harmonisés */}
                                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                    <Link
                                        href="/collection"
                                        className="group rounded-2xl surface-comic-panel p-4 flex items-center justify-between hover:-translate-y-0.5 transition"
                                    >
                                        <div className="flex items-center gap-3">
                                            <Layers className="w-6 h-6 text-[#facc15]" />
                                            <div>
                                                <div className="font-comic-display text-lg font-black text-white">
                                                    Mon Album
                                                </div>
                                                <div className="text-xs text-zinc-400">
                                                    Cartes & Forge
                                                </div>
                                            </div>
                                        </div>
                                        <ArrowRight className="w-4 h-4 text-zinc-500 group-hover:text-[#facc15]" />
                                    </Link>

                                    <Link
                                        href="/boosters/special"
                                        className="group rounded-2xl surface-comic-panel p-4 flex items-center justify-between hover:-translate-y-0.5 transition"
                                    >
                                        <div className="flex items-center gap-3">
                                            <Sparkles className="w-6 h-6 text-[#ec1d24]" />
                                            <div>
                                                <div className="font-comic-display text-lg font-black text-white">
                                                    Boosters Spéciaux
                                                </div>
                                                <div className="text-xs text-zinc-400">
                                                    Origins, Élite &amp; Cosmique
                                                </div>
                                            </div>
                                        </div>
                                        <ArrowRight className="w-4 h-4 text-zinc-500 group-hover:text-[#facc15]" />
                                    </Link>

                                    <Link
                                        href="/trades"
                                        className="group rounded-2xl surface-comic-panel p-4 flex items-center justify-between hover:-translate-y-0.5 transition"
                                    >
                                        <div className="flex items-center gap-3">
                                            <ArrowLeftRight className="w-6 h-6 text-sky-400" />
                                            <div>
                                                <div className="font-comic-display text-lg font-black text-white">
                                                    Échanges
                                                </div>
                                                <div className="text-xs text-zinc-400">
                                                    Marché & Offres
                                                </div>
                                            </div>
                                        </div>
                                        <ArrowRight className="w-4 h-4 text-zinc-500 group-hover:text-[#facc15]" />
                                    </Link>

                                    <Link
                                        href="/arena"
                                        className="group rounded-2xl surface-comic-panel p-4 flex items-center justify-between hover:-translate-y-0.5 transition"
                                    >
                                        <div className="flex items-center gap-3">
                                            <Swords className="w-6 h-6 text-amber-400" />
                                            <div>
                                                <div className="font-comic-display text-lg font-black text-white">
                                                    Arène Tactique
                                                </div>
                                                <div className="text-xs text-zinc-400">
                                                    Escouades & Duels
                                                </div>
                                            </div>
                                        </div>
                                        <ArrowRight className="w-4 h-4 text-zinc-500 group-hover:text-[#facc15]" />
                                    </Link>
                                </section>

                                {/* Aperçu rapide de la 1re vitrine */}
                                <section className="rounded-2xl surface-comic-panel p-5 sm:p-6 space-y-4">
                                    <div className="flex items-center justify-between gap-2">
                                        <div>
                                            <h2 className="font-comic-display text-2xl font-black text-white">
                                                Tes Vitrines Exposées
                                            </h2>
                                            <p className="text-xs text-zinc-400">
                                                Visibles par les autres agents
                                                sur ton profil public.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setActiveTab('vitrines')
                                            }
                                            className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#facc15] hover:text-amber-200 cursor-pointer"
                                        >
                                            Gérer mes vitrines
                                            <ArrowRight className="w-3.5 h-3.5" />
                                        </button>
                                    </div>

                                    {showcases.length > 0 ? (
                                        <ShowcaseLayoutDisplay
                                            showcase={showcases[0]}
                                            cardById={cardById}
                                            ownedMap={ownedMap}
                                            onInspectCard={(card, quantity) =>
                                                setInspectedCard({
                                                    card,
                                                    quantity,
                                                })
                                            }
                                        />
                                    ) : (
                                        <div className="rounded-xl border border-dashed border-white/15 bg-black/40 p-6 text-center space-y-2">
                                            <p className="text-sm text-zinc-400">
                                                Tu n&apos;as pas encore créé de
                                                vitrine collector.
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setActiveTab('vitrines');
                                                    setEditingShowcase(null);
                                                    setStudioOpen(true);
                                                }}
                                                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-[#facc15] px-3 py-1.5 font-comic-display text-xs font-black text-zinc-950 shadow-[2px_2px_0_#000] cursor-pointer"
                                            >
                                                <Plus className="w-3.5 h-3.5" />
                                                Créer ma première vitrine
                                            </button>
                                        </div>
                                    )}
                                </section>
                            </div>
                        )}

                        {/* ONGLET 2 : STUDIO VITRINES */}
                        {activeTab === 'vitrines' && (
                            <section className="space-y-5">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl surface-comic-panel p-5">
                                    <div>
                                        <h2 className="font-comic-display text-2xl font-black text-white">
                                            Studio Vitrines Collector
                                        </h2>
                                        <p className="text-xs text-zinc-400">
                                            Expose tes meilleures cartes
                                            (Podium, Vedette, Équipe, Duel...) —
                                            jusqu&apos;à {MAX_SHOWCASES_PER_USER}{' '}
                                            vitrines personnalisées.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={
                                            showcases.length >=
                                                MAX_SHOWCASES_PER_USER ||
                                            ownedCards.length === 0
                                        }
                                        onClick={() => {
                                            setEditingShowcase(null);
                                            setStudioError(null);
                                            setStudioOpen(true);
                                        }}
                                        className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-[#facc15] hover:bg-amber-300 disabled:opacity-45 px-4 py-2.5 font-comic-display text-sm font-black tracking-wider text-zinc-950 shadow-[3px_3px_0_#000] transition cursor-pointer disabled:cursor-not-allowed"
                                    >
                                        <Plus className="w-4 h-4" />
                                        Créer une vitrine
                                    </button>
                                </div>

                                {showcases.length === 0 ? (
                                    <div className="rounded-2xl surface-comic-panel p-10 text-center space-y-3">
                                        <Sparkles className="w-9 h-9 text-[#facc15] mx-auto" />
                                        <h3 className="font-comic-display text-xl font-black text-white">
                                            Aucune vitrine pour le moment
                                        </h3>
                                        <p className="text-sm text-zinc-400 max-w-md mx-auto">
                                            Mets en scène tes cartes Mythiques,
                                            ton escouade Avengers ou un duel
                                            iconique pour les afficher sur ton
                                            profil.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-5">
                                        {showcases.map((sc, idx) => (
                                            <ShowcaseLayoutDisplay
                                                key={sc.id}
                                                showcase={sc}
                                                cardById={cardById}
                                                ownedMap={ownedMap}
                                                editable
                                                canMoveUp={idx > 0}
                                                canMoveDown={
                                                    idx < showcases.length - 1
                                                }
                                                onEdit={(target) => {
                                                    setEditingShowcase(target);
                                                    setStudioError(null);
                                                    setStudioOpen(true);
                                                }}
                                                onDelete={(target) =>
                                                    void handleDeleteShowcase(
                                                        target
                                                    )
                                                }
                                                onMoveUp={(target) =>
                                                    void handleMoveShowcase(
                                                        target,
                                                        -1
                                                    )
                                                }
                                                onMoveDown={(target) =>
                                                    void handleMoveShowcase(
                                                        target,
                                                        1
                                                    )
                                                }
                                                onInspectCard={(
                                                    card,
                                                    quantity
                                                ) =>
                                                    setInspectedCard({
                                                        card,
                                                        quantity,
                                                    })
                                                }
                                            />
                                        ))}
                                    </div>
                                )}
                            </section>
                        )}

                        {/* ONGLET 3 : COMPTE & SÉCURITÉ */}
                        {activeTab === 'compte' && (
                            <div className="space-y-6">
                                {/* Préférence globale d'affichage 3D / 2D */}
                                <section className="rounded-2xl surface-comic-panel p-5 sm:p-6 space-y-4">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <Box className="w-5 h-5 text-[#facc15]" />
                                            <div>
                                                <h2 className="font-comic-display text-xl font-black text-white">
                                                    Style d&apos;affichage du site
                                                </h2>
                                                <p className="text-xs text-zinc-400">
                                                    Appliqué immédiatement aux
                                                    boosters, ouvertures,
                                                    vitrines et à toute ta
                                                    collection.
                                                </p>
                                            </div>
                                        </div>
                                        {!webglSupported && (
                                            <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 font-mono text-[10px] font-bold text-amber-200">
                                                Appareil limité au mode 2D
                                            </span>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <button
                                            id="profile-mode-3d-btn"
                                            type="button"
                                            disabled={!webglSupported}
                                            onClick={() => {
                                                setRenderMode('3d');
                                                setFeedback({
                                                    type: 'success',
                                                    text: 'Affichage 3D activé sur tout le site.',
                                                });
                                            }}
                                            className={`flex items-start gap-3 rounded-xl border-2 border-black p-4 text-left transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                                renderMode === '3d'
                                                    ? 'bg-[#ec1d24]/20 ring-2 ring-[#facc15] shadow-[3px_3px_0_#000]'
                                                    : 'bg-black/50 hover:bg-white/[0.06]'
                                            }`}
                                        >
                                            <div
                                                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-black ${
                                                    renderMode === '3d'
                                                        ? 'bg-[#facc15] text-zinc-950'
                                                        : 'bg-zinc-900 text-zinc-400'
                                                }`}
                                            >
                                                <Box className="w-5 h-5" />
                                            </div>
                                            <div className="space-y-0.5">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-comic-display text-lg font-black text-white">
                                                        Tout en 3D
                                                    </span>
                                                    {renderMode === '3d' && (
                                                        <span className="rounded bg-[#facc15] px-1.5 py-0.5 font-mono text-[9px] font-black uppercase text-zinc-950">
                                                            Actif
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-zinc-400">
                                                    Boosters et cartes en volume
                                                    interactif partout sur le
                                                    site.
                                                </p>
                                            </div>
                                        </button>

                                        <button
                                            id="profile-mode-2d-btn"
                                            type="button"
                                            onClick={() => {
                                                setRenderMode('2d');
                                                setFeedback({
                                                    type: 'success',
                                                    text: 'Affichage 2D classique activé sur tout le site.',
                                                });
                                            }}
                                            className={`flex items-start gap-3 rounded-xl border-2 border-black p-4 text-left transition cursor-pointer ${
                                                renderMode === '2d'
                                                    ? 'bg-[#ec1d24]/20 ring-2 ring-[#facc15] shadow-[3px_3px_0_#000]'
                                                    : 'bg-black/50 hover:bg-white/[0.06]'
                                            }`}
                                        >
                                            <div
                                                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-black ${
                                                    renderMode === '2d'
                                                        ? 'bg-[#facc15] text-zinc-950'
                                                        : 'bg-zinc-900 text-zinc-400'
                                                }`}
                                            >
                                                <Layers className="w-5 h-5" />
                                            </div>
                                            <div className="space-y-0.5">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-comic-display text-lg font-black text-white">
                                                        Tout en 2D
                                                    </span>
                                                    {renderMode === '2d' && (
                                                        <span className="rounded bg-[#facc15] px-1.5 py-0.5 font-mono text-[9px] font-black uppercase text-zinc-950">
                                                            Actif
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-zinc-400">
                                                    Affichage classique léger et
                                                    rapide pour tous les écrans.
                                                </p>
                                            </div>
                                        </button>
                                    </div>
                                </section>

                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                    {/* Identité & Pseudo */}
                                    <section className="rounded-2xl surface-comic-panel p-5 sm:p-6 space-y-4">
                                        <div className="flex items-center gap-2">
                                            <ShieldCheck className="w-5 h-5 text-sky-400" />
                                            <h2 className="font-comic-display text-xl font-black text-white">
                                                Identité de l&apos;Agent
                                            </h2>
                                        </div>

                                    {email && (
                                        <div className="rounded-xl border border-white/10 bg-black/45 px-3.5 py-2.5 text-xs">
                                            <span className="font-mono uppercase text-zinc-500 block">
                                                Email du compte
                                            </span>
                                            <span className="font-medium text-zinc-200">
                                                {email}
                                            </span>
                                        </div>
                                    )}

                                    <form
                                        onSubmit={handleSaveUsername}
                                        className="space-y-3"
                                    >
                                        <label
                                            htmlFor="profile-username-input"
                                            className="block font-mono text-xs uppercase tracking-wider text-zinc-400"
                                        >
                                            Nom de code public (3–24 car.)
                                        </label>
                                        <div className="flex flex-col sm:flex-row gap-2">
                                            <input
                                                id="profile-username-input"
                                                type="text"
                                                value={usernameInput}
                                                onChange={(e) =>
                                                    setUsernameInput(
                                                        e.target.value
                                                    )
                                                }
                                                minLength={3}
                                                maxLength={24}
                                                className="flex-1 rounded-xl border-2 border-black bg-black/70 px-3.5 py-2.5 text-sm text-white focus:border-[#facc15] focus:outline-none"
                                            />
                                            <button
                                                type="submit"
                                                disabled={savingUsername}
                                                className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-black bg-[#ec1d24] hover:bg-red-500 disabled:opacity-50 px-4 py-2.5 font-comic-display text-sm font-black tracking-wider text-white shadow-[3px_3px_0_#000] transition cursor-pointer"
                                            >
                                                <Save className="w-4 h-4" />
                                                {savingUsername
                                                    ? 'Enregistrement...'
                                                    : 'Sauvegarder'}
                                            </button>
                                        </div>
                                    </form>
                                </section>

                                {/* Confidentialité & Données */}
                                <section className="rounded-2xl surface-comic-panel p-5 sm:p-6 space-y-4">
                                    <div className="flex items-center gap-2">
                                        <Settings className="w-5 h-5 text-[#facc15]" />
                                        <h2 className="font-comic-display text-xl font-black text-white">
                                            Confidentialité & Session
                                        </h2>
                                    </div>

                                    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/45 p-3.5">
                                        <div className="space-y-0.5">
                                            <div className="text-sm font-semibold text-white">
                                                Visibilité dans l&apos;annuaire
                                                Joueurs
                                            </div>
                                            <div className="text-xs text-zinc-400">
                                                {hideFromDirectory
                                                    ? 'Ton profil est masqué des classements publics.'
                                                    : 'Les autres joueurs peuvent voir tes vitrines et proposer des échanges.'}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={savingVisibility}
                                            onClick={handleToggleVisibility}
                                            className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg border-2 border-black px-3 py-1.5 font-mono text-xs font-bold shadow-[2px_2px_0_#000] transition cursor-pointer ${
                                                hideFromDirectory
                                                    ? 'bg-zinc-800 text-zinc-200'
                                                    : 'bg-sky-500 text-zinc-950'
                                            }`}
                                        >
                                            {hideFromDirectory ? (
                                                <>
                                                    <EyeOff className="w-3.5 h-3.5" />
                                                    Masqué
                                                </>
                                            ) : (
                                                <>
                                                    <Eye className="w-3.5 h-3.5" />
                                                    Visible
                                                </>
                                            )}
                                        </button>
                                    </div>

                                    <div className="flex flex-wrap gap-2.5 pt-1">
                                        {supabaseReady && (
                                            <button
                                                type="button"
                                                disabled={exporting}
                                                onClick={handleExportData}
                                                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-white/[0.12] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition cursor-pointer"
                                            >
                                                <Download className="w-3.5 h-3.5 text-sky-400" />
                                                {exporting
                                                    ? 'Export...'
                                                    : 'Exporter mes données (JSON)'}
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            onClick={() =>
                                                openCookieSettingsModal()
                                            }
                                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-white/[0.12] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition cursor-pointer"
                                        >
                                            <Cookie className="w-3.5 h-3.5 text-[#facc15]" />
                                            Préférences cookies
                                        </button>

                                        <Link
                                            href="/confidentialite"
                                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-white/[0.12] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition"
                                        >
                                            Centre RGPD & Suppression
                                        </Link>
                                    </div>

                                    <div className="border-t border-white/10 pt-4">
                                        <button
                                            type="button"
                                            onClick={handleLogout}
                                            className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-zinc-900 hover:bg-[#ec1d24] px-4 py-2 font-comic-display text-sm font-black tracking-wider text-zinc-200 hover:text-white shadow-[2px_2px_0_#000] transition cursor-pointer"
                                        >
                                            <LogOut className="w-4 h-4" />
                                            Déconnexion du QG
                                        </button>
                                    </div>
                                </section>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </main>

            {studioOpen && (
                <ShowcaseStudioModal
                    isOpen={studioOpen}
                    editingShowcase={editingShowcase}
                    ownedCards={ownedCards}
                    saving={savingShowcase}
                    errorMsg={studioError}
                    onClose={() => {
                        setStudioOpen(false);
                        setEditingShowcase(null);
                        setStudioError(null);
                    }}
                    onSave={(payload) => void handleSaveShowcase(payload)}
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

'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { createClient } from '@/lib/supabase/client';
import { FoilBoosterVisual } from '@/components/boosters/BoosterPack3D';
import { DoomsdayNavbarStrip } from '@/components/doomsday/DoomsdayClock';
import { RGPD_POLICY_VERSION } from '@/lib/rgpd';
import { PackType } from '@/types/tcg';
import { ArrowLeft, Clock, Coins, Recycle, ShieldCheck, Sparkles } from 'lucide-react';

export default function LoginPage() {
    const router = useRouter();
    const supabase = createClient();

    const [mode, setMode] = useState<'login' | 'register'>('login');
    const [showcasePack, setShowcasePack] = useState<PackType>('elite');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [username, setUsername] = useState('');
    const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [infoMsg, setInfoMsg] = useState<string | null>(null);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setErrorMsg(null);
        setInfoMsg(null);

        if (mode === 'register' && !acceptedPrivacy) {
            setErrorMsg(
                'Tu dois accepter la Politique de Confidentialité (RGPD) et confirmer avoir au moins 15 ans pour créer ton compte.'
            );
            return;
        }

        setLoading(true);

        try {
            if (mode === 'login') {
                const { error } = await supabase.auth.signInWithPassword({
                    email,
                    password,
                });
                if (error) throw error;
                router.push('/');
                router.refresh();
            } else {
                const cleanUsername = username.trim();
                const consentMetadata: Record<string, unknown> = {
                    rgpd_consent_at: new Date().toISOString(),
                    rgpd_policy_version: RGPD_POLICY_VERSION,
                    rgpd_hide_from_directory: false,
                };
                if (cleanUsername) {
                    consentMetadata.username = cleanUsername;
                }

                const { data, error } = await supabase.auth.signUp({
                    email,
                    password,
                    options: {
                        data: consentMetadata,
                    },
                });
                if (error) throw error;

                if (data.session) {
                    router.push('/');
                    router.refresh();
                } else {
                    setInfoMsg(
                        'Accréditation créée ! Vérifie ta boîte mail si la confirmation est activée, puis connecte-toi.'
                    );
                    setMode('login');
                }
            }
        } catch (err: unknown) {
            setErrorMsg(
                err instanceof Error ? err.message : 'Une erreur est survenue.'
            );
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="relative min-h-screen overflow-hidden bg-[#040906] text-zinc-100 flex flex-col justify-between">
            {/* Décor cinématique Comics Citadelle Doomsday */}
            <Image
                src="/boosters/doomsday-vault-bg.jpg"
                alt=""
                fill
                priority
                sizes="100vw"
                aria-hidden="true"
                className="pointer-events-none object-cover object-center opacity-35"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#040906]/90 via-[#040906]/78 to-[#06180d]/92" />
            <div className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-35" />

            <div className="relative z-20">
                <DoomsdayNavbarStrip />

                {/* Barre de retour boutique */}
                <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-5">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-black/60 hover:bg-emerald-500/[0.1] px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:text-white backdrop-blur-md transition"
                    >
                        <ArrowLeft className="w-4 h-4 text-[#4ade80]" />
                        <span>Retour au présentoir des boosters</span>
                    </Link>

                    <div className="flex items-center gap-2">
                        <span className="marvel-brick px-2 py-0.5 text-base">MARVEL</span>
                        <span className="doomsday-brick rounded-[3px] px-2 py-0.5 text-[10px]">
                            DOOMSDAY
                        </span>
                    </div>
                </div>
            </div>

            {/* Contenu principal : Vitrine 3D à gauche + Terminal Agent à droite */}
            <div className="relative z-20 mx-auto my-auto grid w-full max-w-6xl grid-cols-1 lg:grid-cols-12 gap-10 px-4 py-10 items-center">
                {/* Colonne Gauche : Vitrine Booster Physique & Avantages Agent */}
                <div className="lg:col-span-7 flex flex-col md:flex-row items-center gap-8">
                    <div className="shrink-0 flex flex-col items-center">
                        <motion.div
                            animate={{ y: [0, -8, 0] }}
                            transition={{
                                duration: 4.5,
                                repeat: Infinity,
                                ease: 'easeInOut',
                            }}
                        >
                            <FoilBoosterVisual packType={showcasePack} />
                        </motion.div>

                        <div className="mt-4 flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-black/70 p-1">
                            {(
                                [
                                    { id: 'free', label: 'S.H.I.E.L.D.' },
                                    { id: 'standard', label: 'Origins' },
                                    { id: 'elite', label: 'Doomsday' },
                                ] as const
                            ).map((p) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => setShowcasePack(p.id)}
                                    className={`rounded-full px-3 py-1 font-mono text-[10px] font-bold uppercase transition cursor-pointer ${
                                        showcasePack === p.id
                                            ? 'bg-[#16a34a] text-white'
                                            : 'text-zinc-400 hover:text-white'
                                    }`}
                                >
                                    {p.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-5 text-center md:text-left">
                        <div>
                            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#a3e635]">
                                PROTOCOLE 16 DÉCEMBRE • NIVEAU 7
                            </span>
                            <h1 className="mt-1 font-comic-display italic text-4xl sm:text-5xl font-black leading-[0.95] text-white comic-text-outline">
                                REJOINS LE QG AVANT{' '}
                                <span className="text-[#4ade80]">DOOMSDAY</span>
                            </h1>
                            <p className="mt-2.5 text-sm text-zinc-300 leading-relaxed">
                                Ouvre de véritables sachets boosters métallisés, collectionne les
                                cartes holographiques officielles et bâtis l&apos;album ultime.
                            </p>
                        </div>

                        <div className="space-y-2.5 text-left">
                            <div className="flex items-center gap-3 rounded-xl border border-emerald-500/15 bg-black/55 px-3.5 py-2.5">
                                <Coins className="w-5 h-5 text-[#a3e635] shrink-0" />
                                <div className="text-xs">
                                    <span className="font-bold text-white">
                                        500 Crédits S.H.I.E.L.D. offerts
                                    </span>{' '}
                                    <span className="text-zinc-400">
                                        dès la création de ton compte agent.
                                    </span>
                                </div>
                            </div>

                            <div className="flex items-center gap-3 rounded-xl border border-emerald-500/15 bg-black/55 px-3.5 py-2.5">
                                <Clock className="w-5 h-5 text-[#4ade80] shrink-0" />
                                <div className="text-xs">
                                    <span className="font-bold text-white">
                                        Booster S.H.I.E.L.D. gratuit (5 cartes)
                                    </span>{' '}
                                    <span className="text-zinc-400">
                                        : +1 toutes les 10 min, cumulable jusqu&apos;à 10 !
                                    </span>
                                </div>
                            </div>

                            <div className="flex items-center gap-3 rounded-xl border border-emerald-500/15 bg-black/55 px-3.5 py-2.5">
                                <Recycle className="w-5 h-5 text-emerald-400 shrink-0" />
                                <div className="text-xs">
                                    <span className="font-bold text-white">
                                        Forge de doublons intégrée
                                    </span>{' '}
                                    <span className="text-zinc-400">
                                        pour financer tes boosters Élite Doomsday.
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Colonne Droite : Formulaire d'authentification */}
                <div className="lg:col-span-5">
                    <div className="mx-auto w-full max-w-md rounded-2xl border-2 border-black surface-vault p-7 sm:p-8 shadow-[7px_7px_0_#000000]">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-[#4ade80]">
                                <ShieldCheck className="w-6 h-6" />
                            </div>
                            <div>
                                <h2 className="font-comic-display text-2xl font-black tracking-wide text-white leading-none">
                                    TERMINAL DOOMSDAY
                                </h2>
                                <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                                    Identification des Agents & Collectionneurs
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-black/60 p-1 mb-6">
                            <button
                                id="tab-login-btn"
                                type="button"
                                onClick={() => {
                                    setMode('login');
                                    setErrorMsg(null);
                                }}
                                className={`py-2.5 rounded-lg font-comic-display text-sm font-extrabold tracking-wider transition cursor-pointer ${
                                    mode === 'login'
                                        ? 'bg-[#16a34a] text-white shadow'
                                        : 'text-zinc-400 hover:text-white'
                                }`}
                            >
                                Connexion
                            </button>
                            <button
                                id="tab-register-btn"
                                type="button"
                                onClick={() => {
                                    setMode('register');
                                    setErrorMsg(null);
                                }}
                                className={`py-2.5 rounded-lg font-comic-display text-sm font-extrabold tracking-wider transition cursor-pointer ${
                                    mode === 'register'
                                        ? 'bg-[#16a34a] text-white shadow'
                                        : 'text-zinc-400 hover:text-white'
                                }`}
                            >
                                Inscription (+500 CR)
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-4">
                            {mode === 'register' && (
                                <div>
                                    <label
                                        htmlFor="auth-username"
                                        className="block font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1.5"
                                    >
                                        Nom de code Agent
                                    </label>
                                    <input
                                        id="auth-username"
                                        type="text"
                                        value={username}
                                        onChange={(e) => setUsername(e.target.value)}
                                        placeholder="ex: Doom_Victor"
                                        minLength={3}
                                        maxLength={24}
                                        className="w-full rounded-xl border border-white/10 bg-black/55 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#22c55e] focus:outline-none"
                                    />
                                </div>
                            )}

                            <div>
                                <label
                                    htmlFor="auth-email"
                                    className="block font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1.5"
                                >
                                    Adresse email sécurisée
                                </label>
                                <input
                                    id="auth-email"
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="agent@shield.org"
                                    className="w-full rounded-xl border border-white/10 bg-black/55 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#22c55e] focus:outline-none"
                                />
                            </div>

                            <div>
                                <label
                                    htmlFor="auth-password"
                                    className="block font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1.5"
                                >
                                    Clé d&apos;accès (Mot de passe)
                                </label>
                                <input
                                    id="auth-password"
                                    type="password"
                                    required
                                    minLength={6}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="w-full rounded-xl border border-white/10 bg-black/55 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#22c55e] focus:outline-none"
                                />
                            </div>

                            {mode === 'register' && (
                                <label
                                    htmlFor="auth-rgpd-consent"
                                    className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-950/25 p-3 text-xs text-zinc-200 leading-relaxed cursor-pointer select-none"
                                >
                                    <input
                                        id="auth-rgpd-consent"
                                        type="checkbox"
                                        required
                                        checked={acceptedPrivacy}
                                        onChange={(e) =>
                                            setAcceptedPrivacy(e.target.checked)
                                        }
                                        className="mt-0.5 h-4 w-4 shrink-0 accent-[#22c55e] rounded"
                                    />
                                    <span>
                                        J&apos;ai lu et j&apos;accepte la{' '}
                                        <Link
                                            href="/confidentialite"
                                            className="font-bold text-[#4ade80] underline underline-offset-2 hover:text-[#a3e635]"
                                        >
                                            Politique de Confidentialité (RGPD)
                                        </Link>{' '}
                                        concernant l&apos;utilisation de mon
                                        email et de mon pseudo pour gérer mon
                                        compte. Je confirme avoir au moins{' '}
                                        <strong>15 ans</strong> (ou disposer de
                                        l&apos;accord parental).
                                    </span>
                                </label>
                            )}

                            {errorMsg && (
                                <div className="rounded-xl border border-red-500/40 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-200">
                                    {errorMsg}
                                </div>
                            )}

                            {infoMsg && (
                                <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-3.5 py-2.5 text-xs text-emerald-200">
                                    {infoMsg}
                                </div>
                            )}

                            <button
                                id="auth-submit-btn"
                                type="submit"
                                disabled={
                                    loading ||
                                    (mode === 'register' && !acceptedPrivacy)
                                }
                                className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-gradient-to-r from-[#15803d] to-[#16a34a] hover:from-[#16a34a] hover:to-[#22c55e] disabled:opacity-50 py-3 font-comic-display text-base font-black tracking-wider text-white shadow-[4px_4px_0_#000000] transition cursor-pointer"
                            >
                                <Sparkles className="w-4 h-4" />
                                <span>
                                    {loading
                                        ? 'Vérification S.H.I.E.L.D...'
                                        : mode === 'login'
                                          ? 'Entrer dans le Quartier Général'
                                          : 'Activer mon compte (+500 Crédits)'}
                                </span>
                            </button>

                            <p className="text-[11px] text-zinc-400 text-center leading-snug pt-1">
                                Tes données ne sont jamais revendues ni utilisées
                                à des fins publicitaires. Accès, export JSON et
                                suppression en 1 clic sur{' '}
                                <Link
                                    href="/confidentialite"
                                    className="text-emerald-300 underline hover:text-[#a3e635]"
                                >
                                    Confidentialité & RGPD
                                </Link>
                                .
                            </p>
                        </form>
                    </div>
                </div>
            </div>

            <div className="relative z-20 pb-5 text-center font-mono text-[10px] uppercase tracking-[0.2em] text-emerald-500/60">
                MARVEL TCG • ÉDITION SPÉCIALE AVENGERS : DOOMSDAY • 16 DÉCEMBRE
            </div>
        </main>
    );
}
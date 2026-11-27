'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/ui/Navbar';
import { MarvelCard } from '@/components/cards/MarvelCard';
import { PACK_DEFINITIONS } from '@/services/tcg-config';
import { OpenedCardResult, PackType, PlayerProfile } from '@/types/tcg';
import { Clock, Coins, PackageOpen, Sparkles, Trophy } from 'lucide-react';

export default function ShopPage() {
  const router = useRouter();
  const supabase = createClient();

  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [totalCatalogCount, setTotalCatalogCount] = useState<number>(0);
  const [ownedUniqueCount, setOwnedUniqueCount] = useState<number>(0);
  const [loadingInit, setLoadingInit] = useState(true);
  const [openingPack, setOpeningPack] = useState<PackType | null>(null);
  const [openedCards, setOpenedCards] = useState<OpenedCardResult[]>([]);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const loadPlayerData = useCallback(async () => {
    setLoadingInit(true);
    try {
      const { count: catalogCount } = await supabase
          .from('cards')
          .select('*', { count: 'exact', head: true });
      setTotalCatalogCount(catalogCount ?? 0);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setProfile(null);
        setOwnedUniqueCount(0);
        return;
      }

      const { data: prof } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single();

      if (prof) setProfile(prof as PlayerProfile);

      const { count: ownedCount } = await supabase
          .from('user_cards')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .gt('quantity', 0);

      setOwnedUniqueCount(ownedCount ?? 0);
    } finally {
      setLoadingInit(false);
    }
  }, [supabase]);

  useEffect(() => {
    loadPlayerData();
  }, [loadPlayerData]);

  function getFreeCooldownRemainingMs(): number {
    if (!profile?.last_free_pack) return 0;
    const cooldownMs = (PACK_DEFINITIONS.free.cooldownMinutes ?? 240) * 60 * 1000;
    const target = new Date(profile.last_free_pack).getTime() + cooldownMs;
    return Math.max(0, target - nowMs);
  }

  function formatCountdown(ms: number): string {
    const totalSec = Math.floor(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  }

  async function handleOpenPack(packType: PackType) {
    setBannerMsg(null);

    if (!profile) {
      router.push('/login');
      return;
    }

    setOpeningPack(packType);
    setOpenedCards([]);

    try {
      const res = await fetch('/api/open-pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packType }),
      });

      const data = await res.json();
      if (!res.ok) {
        setBannerMsg({ type: 'error', text: data.error || 'Impossible d’ouvrir le booster.' });
        return;
      }

      setOpenedCards(data.cards as OpenedCardResult[]);
      setProfile((prev) =>
          prev
              ? {
                ...prev,
                credits: data.credits,
                last_free_pack: data.lastFreePack,
              }
              : prev
      );

      const newlyUnlocked = (data.cards as OpenedCardResult[]).filter((c) => c.isNew).length;
      if (newlyUnlocked > 0) {
        setOwnedUniqueCount((prev) => prev + newlyUnlocked);
      }
    } catch {
      setBannerMsg({ type: 'error', text: 'Erreur réseau lors de l’ouverture.' });
    } finally {
      setOpeningPack(null);
    }
  }

  const freeCooldownMs = getFreeCooldownRemainingMs();
  const packList: PackType[] = ['free', 'standard', 'elite'];

  return (
      <div className="min-h-screen bg-[#09090b] text-zinc-100">
        <Navbar
            isLoggedIn={Boolean(profile)}
            username={profile?.username}
            credits={profile?.credits}
        />

        <main className="mx-auto max-w-7xl px-4 py-8 space-y-10">
          {/* Bandeau d'en-tête & Progression Album */}
          <section className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 rounded-2xl border border-zinc-800 bg-gradient-to-r from-zinc-950 via-zinc-900/70 to-zinc-950 p-6">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-red-400">
                <Sparkles className="w-3.5 h-3.5" />
                Quartier Général de Collection
              </div>
              <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
                Ouvre des Boosters Marvel
              </h1>
              <p className="text-sm text-zinc-400">
                Récupère des héros et vilains, débloque les cartes Mythiques et recycle tes doublons.
              </p>
            </div>

            {profile && totalCatalogCount > 0 && (
                <div className="flex items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-950/90 px-4 py-3">
                  <Trophy className="w-6 h-6 text-amber-400 shrink-0" />
                  <div>
                    <div className="text-xs text-zinc-400">Progression Album</div>
                    <div className="text-base font-mono font-bold text-white">
                      {ownedUniqueCount} / {totalCatalogCount}{' '}
                      <span className="text-xs text-amber-400">
                    ({Math.round((ownedUniqueCount / totalCatalogCount) * 100)}%)
                  </span>
                    </div>
                  </div>
                </div>
            )}
          </section>

          {/* Message d'erreur ou d'info */}
          {bannerMsg && (
              <div
                  className={`rounded-xl border px-4 py-3 text-sm ${
                      bannerMsg.type === 'error'
                          ? 'border-red-500/40 bg-red-950/50 text-red-200'
                          : 'border-sky-500/40 bg-sky-950/50 text-sky-200'
                  }`}
              >
                {bannerMsg.text}
              </div>
          )}

          {/* Grille des 3 Boosters */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {packList.map((packId) => {
              const def = PACK_DEFINITIONS[packId];
              const isFree = packId === 'free';
              const isCoolingDown = isFree && freeCooldownMs > 0;
              const notEnoughCredits =
                  !isFree && profile !== null && profile.credits < def.cost;
              const isBusy = openingPack !== null || loadingInit;

              const accentBorder =
                  packId === 'elite'
                      ? 'border-amber-500/50 hover:border-amber-400'
                      : packId === 'standard'
                          ? 'border-red-500/40 hover:border-red-400'
                          : 'border-emerald-500/40 hover:border-emerald-400';

              return (
                  <div
                      key={packId}
                      className={`flex flex-col justify-between rounded-2xl border ${accentBorder} bg-zinc-950 p-6 shadow-xl transition`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                    <span className="rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-1 text-xs font-mono font-semibold text-zinc-300">
                      {def.cardCount} CARTES
                    </span>

                        {isFree ? (
                            <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-bold text-emerald-300">
                        GRATUIT
                      </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-xs font-mono font-bold text-amber-300">
                        <Coins className="w-3.5 h-3.5" />
                              {def.cost}
                      </span>
                        )}
                      </div>

                      <div>
                        <h2 className="text-lg font-bold text-white">{def.name}</h2>
                        <p className="text-xs text-zinc-400 mt-1">{def.description}</p>
                      </div>

                      {/* Taux de drop */}
                      <div className="rounded-xl bg-zinc-900/80 border border-zinc-800/80 p-3 space-y-1 text-xs">
                        <div className="font-semibold text-zinc-300 mb-1.5">
                          Probabilités de tirage :
                        </div>
                        <div className="flex justify-between text-zinc-400">
                          <span>Commune / Rare</span>
                          <span className="font-mono text-zinc-200">
                        {def.weights.common + def.weights.rare}%
                      </span>
                        </div>
                        <div className="flex justify-between text-purple-300/90">
                          <span>Épique</span>
                          <span className="font-mono">{def.weights.epic}%</span>
                        </div>
                        <div className="flex justify-between text-amber-300">
                          <span>Légendaire</span>
                          <span className="font-mono">{def.weights.legendary}%</span>
                        </div>
                        <div className="flex justify-between text-rose-400 font-semibold">
                          <span>Mythique</span>
                          <span className="font-mono">{def.weights.mythic}%</span>
                        </div>
                      </div>
                    </div>

                    <button
                        type="button"
                        disabled={isBusy || isCoolingDown || notEnoughCredits}
                        onClick={() => handleOpenPack(packId)}
                        className={`mt-6 w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            packId === 'elite'
                                ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
                                : packId === 'standard'
                                    ? 'bg-red-600 hover:bg-red-500 text-white'
                                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                    >
                      {openingPack === packId ? (
                          <>
                            <Sparkles className="w-4 h-4 animate-spin" />
                            Ouverture en cours...
                          </>
                      ) : isCoolingDown ? (
                          <>
                            <Clock className="w-4 h-4" />
                            {formatCountdown(freeCooldownMs)}
                          </>
                      ) : notEnoughCredits ? (
                          'Crédits insuffisants'
                      ) : (
                          <>
                            <PackageOpen className="w-4 h-4" />
                            {profile ? 'Ouvrir le booster' : 'Se connecter pour ouvrir'}
                          </>
                      )}
                    </button>
                  </div>
              );
            })}
          </section>

          {/* Zone de révélation des cartes tirées */}
          <AnimatePresence>
            {openedCards.length > 0 && (
                <motion.section
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-6 space-y-6"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-black text-white flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-amber-400" />
                      Cartes obtenues
                    </h2>
                    <button
                        type="button"
                        onClick={() => setOpenedCards([])}
                        className="text-xs text-zinc-400 hover:text-white underline cursor-pointer"
                    >
                      Effacer le tirage
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
                    {openedCards.map((item, idx) => (
                        <motion.div
                            key={`${item.card.id}-${idx}`}
                            initial={{ opacity: 0, scale: 0.85, y: 16 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            transition={{ delay: idx * 0.1, duration: 0.35 }}
                        >
                          <MarvelCard
                              card={item.card}
                              quantity={item.quantity}
                              isNew={item.isNew}
                          />
                        </motion.div>
                    ))}
                  </div>
                </motion.section>
            )}
          </AnimatePresence>
        </main>
      </div>
  );
}
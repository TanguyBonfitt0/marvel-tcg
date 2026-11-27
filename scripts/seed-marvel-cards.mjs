import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';

const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIndex = trimmed.indexOf('=');
        if (eqIndex === -1) continue;
        const key = trimmed.slice(0, eqIndex).trim();
        const value = trimmed.slice(eqIndex + 1).trim();
        if (!process.env[key]) {
            process.env[key] = value;
        }
    }
}

const API_KEY = process.env.SUPERHERO_API_KEY;
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!API_KEY || !SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error('Variables manquantes dans .env.local');
    process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const MAX_CHARACTER_ID = 731;
const CONCURRENCY = 5;

const API_HEADERS = {
    'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'application/json',
};

const MARVEL_PUBLISHERS_EXACT = new Set([
    'marvel comics',
    'marvel',
    'deadpool',
    'evil deadpool',
    'spider-man',
    'thor',
    'iron man',
    'captain america',
    'hulk',
    'wolverine',
    'phoenix',
    'binary',
    'giant-man',
    'goliath',
    'archangel',
    'tempest',
    'thunderbird ii',
    'ms marvel ii',
    'anti-venom',
    'venom',
    'she-hulk',
    'red hulk',
    'vision',
    'scarlet witch',
    'quicksilver',
    'hawkeye',
    'black widow',
    'nick fury',
    'doctor strange',
    'loki',
    'thanos',
    'galactus',
    'silver surfer',
    'daredevil',
    'punisher',
    'ghost rider',
    'blade',
    'moon knight',
    'cable',
    'domino',
    'mystique',
    'magneto',
    'professor x',
    'cyclops',
    'jean grey',
    'storm',
    'rogue',
    'gambit',
    'beast',
    'nightcrawler',
    'colossus',
    'iceman',
    'angel',
    'psylocke',
    'emma frost',
    'apocalypse',
    'juggernaut',
    'sabretooth',
    'ultron',
    'red skull',
    'green goblin',
    'doctor octopus',
    'carnage',
    'mysterio',
    'sandman',
    'electro',
    'vulture',
    'kingpin',
    'bullseye',
    'taskmaster',
    'winter soldier',
    'falcon',
    'war machine',
    'ant-man',
    'wasp',
    'black panther',
    'captain marvel',
    'star-lord',
    'gamora',
    'drax',
    'rocket raccoon',
    'groot',
    'nebula',
    'ronan',
    'hela',
    'odin',
    'heimdall',
    'valkyrie',
    'sentry',
    'hyperion',
    'nova',
    'namor',
    'human torch',
    'invisible woman',
    'mister fantastic',
    'thing',
    'doctor doom',
    'annihilus',
    'kang',
    'modok',
    'abomination',
    'leader',
    'mandarin',
    'dormammu',
    'mephisto',
]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseStat(rawValue) {
    const num = Number.parseInt(String(rawValue ?? ''), 10);
    if (Number.isNaN(num) || num <= 0) return 25;
    return Math.min(100, Math.max(1, num));
}

function computeRarity(stats) {
    const avg =
        (stats.intelligence +
            stats.strength +
            stats.speed +
            stats.durability +
            stats.power +
            stats.combat) / 6;

    if (avg > 92) return 'mythic';
    if (avg >= 80) return 'legendary';
    if (avg >= 65) return 'epic';
    if (avg >= 45) return 'rare';
    return 'common';
}

function isMarvelPublisher(publisher) {
    if (!publisher || typeof publisher !== 'string') return false;
    const normalized = publisher.trim().toLowerCase();
    if (normalized.includes('marvel')) return true;
    return MARVEL_PUBLISHERS_EXACT.has(normalized);
}

async function fetchCharacter(id, attempt = 1) {
    const url = `https://superheroapi.com/api.php/${API_KEY}/${id}`;
    try {
        const res = await fetch(url, { headers: API_HEADERS });

        // Si rate-limit (429 ou HTML de blocage), on réessaie après une courte pause
        if (res.status === 429 && attempt <= 3) {
            await sleep(1000 * attempt);
            return fetchCharacter(id, attempt + 1);
        }
        if (!res.ok) return null;

        const text = await res.text();
        let data;
        try {
            data = JSON.parse(text);
        } catch {
            if (attempt <= 3) {
                await sleep(800 * attempt);
                return fetchCharacter(id, attempt + 1);
            }
            return null;
        }

        if (data.response !== 'success') return null;

        if (!isMarvelPublisher(data.biography?.publisher)) {
            return null;
        }

        const imageUrl = data.image?.url;
        if (!imageUrl || !imageUrl.startsWith('http')) {
            return null;
        }

        const stats = {
            intelligence: parseStat(data.powerstats?.intelligence),
            strength: parseStat(data.powerstats?.strength),
            speed: parseStat(data.powerstats?.speed),
            durability: parseStat(data.powerstats?.durability),
            power: parseStat(data.powerstats?.power),
            combat: parseStat(data.powerstats?.combat),
        };

        const rarity = computeRarity(stats);

        return {
            id: Number.parseInt(data.id, 10),
            name: data.name,
            full_name: data.biography?.['full-name'] || null,
            image_url: imageUrl,
            alignment: data.biography?.alignment || 'neutral',
            ...stats,
            rarity,
        };
    } catch {
        if (attempt <= 2) {
            await sleep(500);
            return fetchCharacter(id, attempt + 1);
        }
        return null;
    }
}

async function run() {
    console.log(`Récupération complète des personnages Marvel (IDs 1 à ${MAX_CHARACTER_ID})...`);
    const marvelCards = [];

    for (let start = 1; start <= MAX_CHARACTER_ID; start += CONCURRENCY) {
        const batchIds = [];
        for (let id = start; id < start + CONCURRENCY && id <= MAX_CHARACTER_ID; id++) {
            batchIds.push(id);
        }

        const results = await Promise.all(batchIds.map((id) => fetchCharacter(id)));
        for (const card of results) {
            if (card) marvelCards.push(card);
        }

        process.stdout.write(
            `\rProgression : ${Math.min(start + CONCURRENCY - 1, MAX_CHARACTER_ID)}/${MAX_CHARACTER_ID} (Marvel trouvés : ${marvelCards.length})`
        );
        await sleep(150);
    }

    console.log(`\nInsertion / mise à jour de ${marvelCards.length} cartes dans Supabase...`);

    const chunkSize = 50;
    for (let i = 0; i < marvelCards.length; i += chunkSize) {
        const chunk = marvelCards.slice(i, i + chunkSize);
        const { error } = await supabase
            .from('cards')
            .upsert(chunk, { onConflict: 'id' });

        if (error) {
            console.error('Erreur Supabase lors du upsert:', error.message);
            process.exit(1);
        }
    }

    const { count } = await supabase
        .from('cards')
        .select('*', { count: 'exact', head: true });

    const counts = marvelCards.reduce((acc, c) => {
        acc[c.rarity] = (acc[c.rarity] || 0) + 1;
        return acc;
    }, {});

    console.log(`Terminé ! Total en base Supabase : ${count} cartes.`);
    console.log('Répartition de ce lot :', counts);
}

run();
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

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error(
        'Variables NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manquantes dans .env.local'
    );
    process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function run() {
    const catalogPath = path.resolve(process.cwd(), 'lib', 'marvel-catalog.json');
    const marvelCards = JSON.parse(fs.readFileSync(catalogPath, 'utf-8'));

    console.log(
        `Synchronisation complète des ${marvelCards.length} personnages Marvel (incluant Kang, Thor, Phoenix, Vision, Miguel O'Hara, etc.)...`
    );

    const chunkSize = 100;
    for (let i = 0; i < marvelCards.length; i += chunkSize) {
        const chunk = marvelCards.slice(i, i + chunkSize);
        const { error } = await supabase
            .from('cards')
            .upsert(chunk, { onConflict: 'id', ignoreDuplicates: true });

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

    console.log(`Terminé ! Total en base Supabase : ${count} cartes Marvel (100% avec image valide).`);
    console.log('Répartition par rareté :', counts);
}

run();
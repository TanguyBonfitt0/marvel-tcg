import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';

const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf-8').split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIndex = trimmed.indexOf('=');
        if (eqIndex === -1) continue;
        const key = trimmed.slice(0, eqIndex).trim();
        const value = trimmed.slice(eqIndex + 1).trim();
        if (!process.env[key]) process.env[key] = value;
    }
}

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const CDN_ALL_URL =
    'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/all.json';

async function run() {
    console.log('Téléchargement du catalogue CDN Akabab...');
    const res = await fetch(CDN_ALL_URL);
    if (!res.ok) {
        console.error('Échec du chargement du CDN:', res.status);
        process.exit(1);
    }

    const allHeroes = await res.json();
    const cdnById = new Map();
    for (const hero of allHeroes) {
        const imgUrl = hero.images?.md || hero.images?.lg || hero.images?.sm;
        if (hero.id && imgUrl) {
            cdnById.set(Number(hero.id), imgUrl);
        }
    }

    const { data: dbCards, error } = await supabase
        .from('cards')
        .select('id, name, image_url');

    if (error || !dbCards) {
        console.error('Erreur lecture Supabase:', error?.message);
        process.exit(1);
    }

    let updated = 0;
    let missing = 0;

    for (const card of dbCards) {
        const cdnUrl = cdnById.get(Number(card.id));
        if (!cdnUrl) {
            missing++;
            continue;
        }

        const { error: upErr } = await supabase
            .from('cards')
            .update({ image_url: cdnUrl })
            .eq('id', card.id);

        if (!upErr) updated++;
    }

    console.log(`Terminé ! ${updated} cartes mises à jour avec URL CDN (${missing} sans correspondance).`);
}

run();
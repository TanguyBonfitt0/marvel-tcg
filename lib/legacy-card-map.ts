/**
 * Plafond officiel du catalogue Supabase : exactement 390 cartes (1 à 390, se terminant par 390 = US Agent).
 * Toute carte avec un id > 390 provient d’une ancienne insertion accidentelle des IDs SuperheroAPI (391..728).
 */
export const MAX_OFFICIAL_CARD_ID = 390;

/**
 * Table de correspondance de secours des 189 anciens IDs doublons (> 390) vers leur vrai ID officiel (1..387).
 * Exemple : 709 (Watcher doublon) -> 372 (Watcher officiel).
 */
export const LEGACY_DUPLICATE_ID_TO_CANONICAL: Readonly<Record<number, number>> = {
    391: 199, // Kingpin
    392: 200, // Klaw
    394: 201, // Kraven II
    395: 202, // Kraven the Hunter
    399: 203, // Lady Bullseye
    400: 204, // Lady Deathstrike
    401: 205, // Leader
    402: 206, // Leech
    403: 207, // Legion
    409: 208, // Living Brain
    410: 209, // Living Tribunal
    412: 210, // Lizard
    414: 211, // Loki
    415: 212, // Longshot
    416: 213, // Luke Cage
    419: 214, // Luna
    420: 215, // Lyja
    421: 216, // Mach-IV
    422: 217, // Machine Man
    423: 218, // Magneto
    425: 219, // Magus
    428: 220, // Man-Thing
    429: 221, // Man-Wolf
    430: 222, // Mandarin
    431: 223, // Mantis
    433: 224, // Marvel Girl
    438: 225, // Maverick
    441: 226, // Medusa
    442: 227, // Meltdown
    443: 228, // Mephisto
    447: 229, // Meteorite
    452: 230, // Mimic
    456: 231, // Mister Fantastic
    458: 232, // Mister Knife
    460: 233, // Mister Sinister
    462: 234, // Mockingbird
    463: 235, // MODOK
    467: 236, // Molten Man
    470: 237, // Moon Knight
    471: 238, // Moonstone
    472: 239, // Morlun
    473: 240, // Morph
    474: 241, // Moses Magnum
    475: 242, // Mr Immortal
    477: 243, // Ms Marvel II
    478: 244, // Multiple Man
    479: 245, // Mysterio
    480: 246, // Mystique
    481: 247, // Namor
    482: 248, // Namor
    483: 249, // Namora
    484: 250, // Namorita
    487: 251, // Nebula
    488: 252, // Negasonic Teenage Warhead
    489: 253, // Nick Fury
    490: 254, // Nightcrawler
    495: 255, // Northstar
    496: 256, // Nova
    497: 257, // Nova
    498: 258, // Odin
    500: 259, // Omega Red
    503: 260, // One-Above-All
    504: 261, // Onslaught
    511: 262, // Penance
    512: 263, // Penance I
    513: 264, // Penance II
    517: 265, // Phoenix
    518: 266, // Plantman
    523: 267, // Polaris
    525: 268, // Power Man
    527: 269, // Professor X
    529: 270, // Psylocke
    530: 271, // Punisher
    531: 272, // Purple Man
    532: 273, // Pyro
    536: 274, // Quicksilver
    537: 275, // Quill
    544: 276, // Razor-Fist II
    547: 277, // Red Hulk
    550: 278, // Red Skull
    556: 279, // Rhino
    560: 280, // Ripcord
    566: 281, // Rocket Raccoon
    567: 282, // Rogue
    568: 283, // Ronin
    570: 284, // Sabretooth
    571: 285, // Sage
    572: 286, // Sandman
    573: 287, // Sasquatch
    577: 288, // Scarlet Spider
    578: 289, // Scarlet Spider II
    579: 290, // Scarlet Witch
    580: 291, // Scorpia
    581: 292, // Scorpion
    582: 293, // Sebastian Shaw
    583: 294, // Sentry
    584: 295, // Shadow King
    586: 296, // Shadowcat
    587: 297, // Shang-Chi
    588: 298, // Shatterstar
    589: 299, // She-Hulk
    590: 300, // She-Thing
    591: 301, // Shocker
    592: 302, // Shriek
    594: 303, // Sif
    595: 304, // Silk
    598: 305, // Silver Surfer
    599: 306, // Silverclaw
    604: 307, // Siryn
    605: 308, // Skaar
    606: 309, // Snake-Eyes
    607: 310, // Snowbird
    610: 311, // Songbird
    614: 312, // Speedball
    617: 313, // Spider-Carnage
    618: 314, // Spider-Girl
    619: 315, // Spider-Gwen
    620: 316, // Spider-Man
    621: 317, // Spider-Man
    622: 318, // Spider-Man
    623: 319, // Spider-Woman
    624: 320, // Spider-Woman II
    625: 321, // Spider-Woman III
    626: 322, // Spider-Woman IV
    628: 323, // Spyke
    629: 324, // Stacy X
    630: 325, // Star-Lord
    631: 326, // Stardust
    638: 327, // Storm
    640: 328, // Sunspot
    646: 329, // Swarm
    648: 330, // Synch
    653: 331, // Taskmaster
    654: 332, // Tempest
    655: 333, // Thanos
    658: 334, // Thing
    659: 335, // Thor
    660: 336, // Thor Girl
    661: 337, // Thunderbird
    662: 338, // Thunderbird II
    663: 339, // Thunderbird III
    664: 340, // Thunderstrike
    665: 341, // Thundra
    666: 342, // Tiger Shark
    667: 343, // Tigra
    668: 344, // Tinkerer
    670: 345, // Toad
    671: 346, // Toxin
    672: 347, // Toxin
    677: 348, // Triton
    679: 349, // Ultragirl
    680: 350, // Ultron
    681: 351, // Utgard-Loki
    682: 352, // Vagabond
    684: 353, // Valkyrie
    685: 354, // Vanisher
    687: 355, // Venom
    688: 356, // Venom II
    689: 357, // Venom III
    690: 358, // Venompool
    691: 359, // Vertigo II
    693: 360, // Vindicator
    694: 361, // Vindicator
    697: 362, // Vision
    698: 363, // Vision II
    700: 364, // Vulcan
    701: 365, // Vulture
    702: 366, // Walrus
    703: 367, // War Machine
    704: 368, // Warbird
    705: 369, // Warlock
    707: 370, // Warpath
    708: 371, // Wasp
    709: 372, // Watcher
    710: 373, // Weapon XI
    712: 374, // White Queen
    714: 375, // Winter Soldier
    715: 376, // Wiz Kid
    716: 377, // Wolfsbane
    717: 378, // Wolverine
    719: 379, // Wonder Man
    721: 380, // Wondra
    722: 381, // Wyatt Wingfoot
    723: 382, // X-23
    724: 383, // X-Man
    725: 384, // Yellow Claw
    726: 385, // Yellowjacket
    727: 386, // Yellowjacket II
    728: 387, // Ymir
};

/**
 * Convertit uniquement un ancien ID orphelin (> 390, supprimé de `public.cards`)
 * en son ID canonique (1..387). Ne touche JAMAIS à une vraie carte présente dans `public.cards` (#391, #392, etc.).
 */
export function remapDuplicateCardId(
    cardId: number,
    validCardIds?: ReadonlySet<number> | ReadonlyMap<number, unknown>
): number {
    if (cardId <= MAX_OFFICIAL_CARD_ID) return cardId;
    if (!validCardIds) return cardId;
    if (validCardIds.has(cardId)) return cardId;
    return LEGACY_DUPLICATE_ID_TO_CANONICAL[cardId] ?? cardId;
}

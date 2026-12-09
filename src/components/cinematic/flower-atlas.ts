/**
 * Flower Burst (opening film F): the painted flower-head atlas, 4 × 4 tiles of 512 px (high) or
 * 256 px (mid). Cut from Redouté plates (Cleveland Museum of Art Open Access, CC0) by
 * docs/design/flower-burst/build/cutout.py; sources in LICENSES.md and heads.json.
 * Its own tiny module so the studio's thumbnails can use it without loading the film.
 */
export const FLOWER_ATLAS = { high: "/customer/cinematic/flowers-2048.webp", mid: "/customer/cinematic/flowers-1024.webp" } as const;

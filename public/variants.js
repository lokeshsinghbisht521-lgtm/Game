/* One unlockable colour and trim palette per fighter.
 * These are colour values only: the costume geometry and materials never change,
 * so a variant costs no extra assets and no extra draw calls.
 */
export const VARIANTS = {
  inferno: { name: 'ASHEN', plate: 0x2f3a4a, trim: 0x9fe8ff, cloth: 0x1b2430, cloth2: 0x0d141c, glow: 0x66ddff, hex: '#66ddff', rgb: [0.4, 0.87, 1] },
  frost: { name: 'AURORA', plate: 0x3b2b52, trim: 0xff9ee0, cloth: 0x241a38, cloth2: 0x120c1e, glow: 0xff7fe0, hex: '#ff7fe0', rgb: [1, 0.5, 0.88] },
  volt: { name: 'EMBER', plate: 0x5a1f12, trim: 0xffb347, cloth: 0x33150e, cloth2: 0x190a07, glow: 0xff7a2a, hex: '#ff7a2a', rgb: [1, 0.48, 0.16] },
  terra: { name: 'OBSIDIAN', plate: 0x2a2a33, trim: 0xe0e6f0, cloth: 0x14161c, cloth2: 0x090a0e, glow: 0xc9d6ff, hex: '#c9d6ff', rgb: [0.79, 0.84, 1] },
  zephyr: { name: 'MONSOON', plate: 0x3d4a8f, trim: 0xfff0a8, cloth: 0x22285e, cloth2: 0x0f1230, glow: 0xc9a2ff, hex: '#c9a2ff', rgb: [0.79, 0.64, 1] },
  umbra: { name: 'DAWN', plate: 0xd8c9a8, trim: 0xffd47a, cloth: 0x6a5a7a, cloth2: 0x2a2333, glow: 0xffe08a, hex: '#ffe08a', rgb: [1, 0.88, 0.54] },
};

export function paletteFor(base, fighter, variant) {
  const alt = variant ? VARIANTS[fighter] : null;
  if (!alt) return base;
  return { ...base, plate: alt.plate, trim: alt.trim, cloth: alt.cloth, cloth2: alt.cloth2, glow: alt.glow };
}

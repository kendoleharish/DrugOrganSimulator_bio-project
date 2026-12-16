const elements = new Set(('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og').split(' '));

/** Validate and normalize a neutral, single-component formula to Hill order. */
export function normalizeFormula(input: string): string {
  const formula = input.trim().replace(/[₀-₉]/g, digit => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(digit)));
  const tokens = [...formula.matchAll(/([A-Z][a-z]?)([1-9]\d{0,3})?/g)];
  if (!formula || formula.length > 120 || tokens.map(token => token[0]).join('') !== formula) {
    throw new Error('Enter a single molecular formula such as C8H9NO2, with capitalized element symbols.');
  }
  const counts = new Map<string, number>();
  for (const [, symbol, count] of tokens) {
    if (!elements.has(symbol)) throw new Error('Unknown element symbol: ' + symbol);
    counts.set(symbol, (counts.get(symbol) ?? 0) + Number(count ?? 1));
  }
  if ([...counts.values()].some(count => count > 9999)) throw new Error('Use at most 9999 atoms per element.');
  const ordered = [...counts.keys()].sort();
  if (counts.has('C')) {
    ordered.splice(ordered.indexOf('C'), 1);
    if (counts.has('H')) ordered.splice(ordered.indexOf('H'), 1);
    ordered.unshift(...(counts.has('H') ? ['C', 'H'] : ['C']));
  }
  return ordered.map(symbol => symbol + (counts.get(symbol) === 1 ? '' : counts.get(symbol))).join('');
}

export interface SavedCompound {
  name: string;
  formula: string;
  cid?: number;
}

export function readSavedCompounds(value: unknown): SavedCompound[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 100).flatMap((item: Partial<SavedCompound> | null) => {
    if (!item || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 160 ||
        typeof item.formula !== 'string' || (item.cid !== undefined && (!Number.isSafeInteger(item.cid) || item.cid < 1))) return [];
    try { return [{ name: item.name.trim(), formula: normalizeFormula(item.formula), cid: item.cid }]; }
    catch { return []; }
  });
}

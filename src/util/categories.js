'use strict';
// Catalogue categories: menu order, icon and illustration come from src/data/catalogue-rp.js.
// Categories created later in the admin get an icon from the rules below.
const { CATEGORIES } = require('../data/catalogue-rp');

const BY_NAME = new Map(CATEGORIES.map((c, i) => [c.name, { ...c, order: i }]));
const RULES = [
  [/flyer|d[ée]pliant|prospectus/i, 'flyer'],
  [/carte/i, 'card'],
  [/calendrier|agenda/i, 'calendar'],
  [/papeterie|enveloppe|t[êe]te de lettre/i, 'mail'],
  [/brochure|livre|catalogue|magazine/i, 'book'],
  [/affiche|poster/i, 'poster'],
  [/roll|stand|kak[ée]mono/i, 'rollup'],
  [/b[âa]che|banderole|grand format/i, 'banner'],
  [/drapeau|oriflamme|flag/i, 'flag'],
  [/panneau|signal|enseigne/i, 'sign'],
  [/plv|pr[ée]sentoir/i, 'display'],
  [/autocollant|sticker|[ée]tiquette|adh[ée]sif|vitrophanie/i, 'sticker'],
  [/textile|t-shirt|tee|flocage|v[êe]tement/i, 'shirt'],
  [/emballage|sac|packaging/i, 'package'],
  [/troph[ée]e|r[ée]compense/i, 'award'],
  [/restau|menu/i, 'menu-card'],
  [/objet|goodies|mug/i, 'mug'],
];

function catIcon(name) {
  const known = BY_NAME.get(name);
  if (known) return known.icon;
  for (const [re, icon] of RULES) if (re.test(name || '')) return icon;
  return 'grid';
}

/** Illustration of a category (/static/img/categories/<image>.svg), or '' if none. */
function catImage(name) {
  const known = BY_NAME.get(name);
  return known ? `/static/img/categories/${known.image}.svg` : '';
}

/** Sort key: known categories in menu order, new ones after them alphabetically. */
function catOrder(name) {
  const known = BY_NAME.get(name);
  return known ? known.order : 1000;
}

module.exports = { catIcon, catImage, catOrder };

'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const config = require('../config');
const { db, logEvent } = require('../db');
const rp = require('../realisaprint/client');
const orders = require('../services/orders');
const files = require('../services/files');
const jobs = require('../jobs');

const router = express.Router();

// ---------- authentication (HTTP Basic over HTTPS) ----------
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, skipSuccessfulRequests: true });
function same(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}
router.use(authLimiter, (req, res, next) => {
  if (!config.admin.password) return res.status(503).send('Admin disabled: set ADMIN_PASSWORD');
  const [scheme, value] = String(req.get('authorization') || '').split(' ');
  if (scheme === 'Basic' && value) {
    const [user, ...rest] = Buffer.from(value, 'base64').toString().split(':');
    if (same(user, config.admin.user) && same(rest.join(':'), config.admin.password)) {
      res.set('Cache-Control', 'no-store');
      res.set('X-Robots-Tag', 'noindex');
      return next();
    }
  }
  res.set('WWW-Authenticate', 'Basic realm="BMGRAPHIC admin", charset="UTF-8"');
  res.status(401).send('Authentification requise');
});

const mediaDir = path.join(config.dataDir, 'media');
fs.mkdirSync(mediaDir, { recursive: true });
const imageUpload = multer({
  storage: multer.diskStorage({
    destination: mediaDir,
    filename: (req, file, cb) => cb(null, `${Date.now()}-${files.safeName(file.originalname)}`),
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /\.(jpe?g|png|webp|svg)$/i.test(file.originalname)),
});

// ---------- dashboard / orders ----------
router.get('/', (req, res) => {
  const status = String(req.query.status || '');
  const list = status
    ? db.prepare('SELECT * FROM orders WHERE status = ? ORDER BY id DESC LIMIT 200').all(status)
    : db.prepare("SELECT * FROM orders WHERE status != 'pending_payment' OR created_at > ? ORDER BY id DESC LIMIT 200").all(Date.now() - 3 * 864e5);
  const stats = db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total_ht),0) AS ca, COALESCE(SUM(supplier_total_ht),0) AS cost FROM orders WHERE status NOT IN ('pending_payment','payment_failed','cancelled') AND created_at > ?").get(Date.now() - 30 * 864e5);
  res.render('admin/index', { title: 'Commandes', orders: list.map((o) => ({ ...o, customer: JSON.parse(o.customer), label: orders.ORDER_STATUS[o.status] || o.status })), stats, status, statuses: orders.ORDER_STATUS, layoutAdmin: true });
});

router.get('/commandes/:id', (req, res, next) => {
  const order = orders.getOrderById(Number(req.params.id));
  if (!order) return next();
  const events = db.prepare('SELECT * FROM events WHERE order_id = ? ORDER BY id DESC').all(order.id);
  res.render('admin/order', { title: `Commande ${order.reference}`, order, events, ftpConfigured: !!config.realisaprint.ftp.host, statuses: orders.ORDER_STATUS, layoutAdmin: true });
});

router.post('/commandes/:id/envoyer', async (req, res) => {
  const order = orders.getOrderById(Number(req.params.id));
  if (!order || !['paid', 'in_production'].includes(order.status)) return res.redirect('/admin');
  await orders.sendToSupplier(order);
  res.redirect(`/admin/commandes/${order.id}`);
});

router.post('/commandes/:id/statut', (req, res) => {
  const order = orders.getOrderById(Number(req.params.id));
  const status = String(req.body.status || '');
  if (order && orders.ORDER_STATUS[status]) {
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, order.id);
    logEvent(order.id, `Statut modifié manuellement : ${orders.ORDER_STATUS[status]}`);
  }
  res.redirect(`/admin/commandes/${req.params.id}`);
});

router.post('/commandes/:id/ligne/:item/manuel', (req, res) => {
  const item = db.prepare('SELECT * FROM order_items WHERE id = ? AND order_id = ?').get(Number(req.params.item), Number(req.params.id));
  if (item) {
    const rpId = String(req.body.rp_order_id || '').replace(/\D/g, '');
    db.prepare("UPDATE order_items SET supplier_state = 'sent', files_state = 'sent', rp_order_id = COALESCE(NULLIF(?, ''), rp_order_id), last_error = NULL WHERE id = ?").run(rpId, item.id);
    logEvent(item.order_id, `Ligne ${item.position} marquée comme transmise manuellement${rpId ? ` (commande Realisaprint ${rpId})` : ''}`);
    const o = db.prepare('SELECT status FROM orders WHERE id = ?').get(item.order_id);
    const pending = db.prepare("SELECT COUNT(*) AS n FROM order_items WHERE order_id = ? AND supplier_state != 'sent'").get(item.order_id).n;
    if (o.status === 'paid' && !pending) db.prepare("UPDATE orders SET status = 'in_production' WHERE id = ?").run(item.order_id);
  }
  res.redirect(`/admin/commandes/${req.params.id}`);
});

router.post('/commandes/:id/notes', (req, res) => {
  db.prepare('UPDATE orders SET admin_notes = ? WHERE id = ?').run(String(req.body.notes || '').slice(0, 5000), Number(req.params.id));
  res.redirect(`/admin/commandes/${req.params.id}`);
});

router.get('/fichiers/:id', (req, res, next) => {
  const row = db.prepare("SELECT * FROM files WHERE id = ? AND owner LIKE 'order-%'").get(Number(req.params.id));
  if (!row) return next();
  res.download(files.absolutePath(row), path.basename(row.stored_path));
});

router.post('/sync', async (req, res) => {
  orders.syncStatuses().catch((e) => console.error(e));
  res.redirect('/admin');
});

// ---------- catalogue ----------
router.get('/catalogue', (req, res) => {
  const filter = String(req.query.etat || '');
  const all = db.prepare('SELECT * FROM catalogue ORDER BY position, title').all();
  const state = (p) => (!p.active ? 'off' : p.available ? 'ok' : p.check_error ? 'error' : 'pending');
  const counts = { ok: 0, pending: 0, error: 0, off: 0 };
  all.forEach((p) => { p.state = state(p); counts[p.state]++; });
  const items = filter ? all.filter((p) => p.state === filter) : all;
  res.render('admin/catalogue', { title: 'Catalogue', items, counts, filter, checking: jobs.isRefreshing(), layoutAdmin: true });
});

router.get('/catalogue/realisaprint', async (req, res) => {
  let products = null;
  let error = null;
  try {
    products = (await rp.productsForPrescript()).products;
  } catch (e) {
    try { products = Object.fromEntries(Object.entries((await rp.products()).products).map(([id, name]) => [id, { name, stocks: {} }])); } catch (e2) { error = e2.message; }
  }
  res.render('admin/rp-products', { title: 'Produits Realisaprint', products, error, layoutAdmin: true });
});

router.get('/catalogue/nouveau', (req, res) => {
  res.render('admin/product-form', { title: 'Nouveau produit', p: { rp_product: req.query.product || '', rp_stock: req.query.stock || '', title: req.query.name || '', active: 1, position: 100 }, layoutAdmin: true });
});
router.get('/catalogue/:id', (req, res, next) => {
  const p = db.prepare('SELECT * FROM catalogue WHERE id = ?').get(Number(req.params.id));
  if (!p) return next();
  res.render('admin/product-form', { title: p.title, p, layoutAdmin: true });
});

function slugify(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || `produit-${Date.now()}`;
}

router.post('/catalogue/enregistrer', (req, res, next) => {
  imageUpload.single('image_file')(req, res, (err) => {
    if (err) return next(err);
    // Multipart body: CSRF was checked via the ?_csrf query parameter.
    const b = req.body;
    const data = {
      slug: slugify(b.slug || b.title), rp_product: parseInt(b.rp_product, 10), rp_stock: parseInt(b.rp_stock, 10),
      category: String(b.category || '').slice(0, 60), title: String(b.title || '').slice(0, 120), subtitle: String(b.subtitle || '').slice(0, 200),
      description: String(b.description || '').slice(0, 5000), image: req.file ? `/media/${req.file.filename}` : String(b.image || ''),
      position: parseInt(b.position || '100', 10) || 100, active: b.active === 'on' ? 1 : 0, badge: String(b.badge || '').slice(0, 30),
      featured: b.featured === 'on' ? 1 : 0,
    };
    if (!data.title || !data.rp_product || !data.rp_stock) return res.status(400).send('Titre, ID produit et ID stock obligatoires.');
    let id = Number(b.id) || 0;
    const before = id ? db.prepare('SELECT rp_product, rp_stock FROM catalogue WHERE id = ?').get(id) : null;
    if (id) db.prepare('UPDATE catalogue SET slug=@slug, rp_product=@rp_product, rp_stock=@rp_stock, category=@category, title=@title, subtitle=@subtitle, description=@description, image=@image, position=@position, active=@active, badge=@badge, featured=@featured WHERE id=@id').run({ ...data, id });
    else id = Number(db.prepare('INSERT INTO catalogue(slug, rp_product, rp_stock, category, title, subtitle, description, image, position, active, badge, featured, available) VALUES (@slug, @rp_product, @rp_stock, @category, @title, @subtitle, @description, @image, @position, @active, @badge, @featured, 0)').run(data).lastInsertRowid);
    // New product or new Realisaprint ids: check it again (in the background) before showing it.
    if (!before || before.rp_product !== data.rp_product || before.rp_stock !== data.rp_stock) {
      db.prepare('UPDATE catalogue SET available = 0, checked_at = NULL, check_error = NULL, defaults = NULL, from_ht = NULL, from_updated = NULL WHERE id = ?').run(id);
      jobs.checkOne(id);
    }
    res.redirect('/admin/catalogue');
  });
});

router.post('/catalogue/:id/supprimer', (req, res) => {
  db.prepare('DELETE FROM catalogue WHERE id = ?').run(Number(req.params.id));
  res.redirect('/admin/catalogue');
});

router.post('/cache/vider', (req, res) => {
  db.prepare('DELETE FROM cache').run();
  jobs.warmUp().then(() => jobs.refreshFromPrices(true)).catch(() => {});
  res.redirect('/admin/catalogue');
});

router.post('/catalogue/prix-depart', (req, res) => {
  jobs.refreshFromPrices(true).catch((e) => console.error('[from-price]', e.message));
  req.session.flash = { type: 'success', message: 'Vérification des produits et calcul des prix « à partir de » lancés en arrière-plan. Comptez environ 20 secondes par produit (limite de l\'API Realisaprint) ; les clients restent prioritaires.' };
  res.redirect('/admin/catalogue');
});

// ---------- logo ----------
const logoUpload = multer({ dest: path.join(config.dataDir, 'tmp'), limits: { fileSize: 4 * 1024 * 1024 } });
router.post('/logo', (req, res, next) => {
  logoUpload.single('logo')(req, res, (err) => {
    if (err) return next(err);
    const ext = req.file ? path.extname(req.file.originalname).slice(1).toLowerCase() : '';
    if (!req.file || !['svg', 'png', 'webp', 'jpg', 'jpeg'].includes(ext)) {
      if (req.file) fs.rmSync(req.file.path, { force: true });
      return res.status(400).send('Formats acceptés : SVG, PNG, WebP, JPG');
    }
    const base = req.body.variant === 'white' ? 'logo-white' : 'logo';
    for (const e of ['svg', 'png', 'webp', 'jpg']) fs.rmSync(path.join(mediaDir, `${base}.${e}`), { force: true });
    fs.renameSync(req.file.path, path.join(mediaDir, `${base}.${ext === 'jpeg' ? 'jpg' : ext}`));
    res.redirect('/admin/catalogue');
  });
});

// ---------- messages ----------
router.get('/messages', (req, res) => {
  const messages = db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 200').all();
  res.render('admin/messages', { title: 'Messages', messages, layoutAdmin: true });
});

// Attachment of a quote request (stored outside the public folders).
router.get('/messages/:id/piece-jointe', (req, res, next) => {
  const m = db.prepare('SELECT attachment FROM messages WHERE id = ?').get(Number(req.params.id));
  if (!m || !m.attachment) return next();
  const att = JSON.parse(m.attachment);
  const abs = path.join(config.dataDir, 'devis', path.basename(att.stored));
  if (!fs.existsSync(abs)) return next();
  res.download(abs, att.name);
});

module.exports = router;

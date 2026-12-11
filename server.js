require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const midtransClient = require('midtrans-client');

const db = require('./db');
const products = require('./products');
const coupons = require('./coupons');
const seedPlaceholderFiles = require('./scripts/seedPlaceholderFiles');

seedPlaceholderFiles();

const app = express();
app.set('trust proxy', 1); // penting agar req.protocol benar di belakang proxy Railway/Render

app.use(helmet());
app.use(express.json({ limit: '200kb' }));

// CORS: isi FRONTEND_ORIGIN di .env dengan origin tempat medicore-ops.html di-hosting.
// Bisa lebih dari satu, dipisah koma, contoh:
// FRONTEND_ORIGIN=https://namaanda.github.io,https://toko-anda.com
const allowedOrigins = (process.env.FRONTEND_ORIGIN || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Origin tidak diizinkan oleh CORS.'));
    }
  }
}));

const isProduction = process.env.MIDTRANS_IS_PRODUCTION === 'true';

const snap = new midtransClient.Snap({
  isProduction,
  serverKey: process.env.MIDTRANS_SERVER_KEY,
  clientKey: process.env.MIDTRANS_CLIENT_KEY
});

const core = new midtransClient.CoreApi({
  isProduction,
  serverKey: process.env.MIDTRANS_SERVER_KEY,
  clientKey: process.env.MIDTRANS_CLIENT_KEY
});

const checkoutLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30 });
const downloadLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100 });

app.get('/', (req, res) => {
  res.send('MediCore Ops backend aktif.');
});

// Frontend memakai ini untuk memuat snap.js dengan client key & mode yang benar
app.get('/api/config', (req, res) => {
  res.json({ clientKey: process.env.MIDTRANS_CLIENT_KEY || '', isProduction });
});

app.get('/api/products', (req, res) => {
  res.json(products.map(p => ({ id: p.id, name: p.name, price: p.price })));
});

app.post('/api/checkout', checkoutLimiter, async (req, res) => {
  try {
    const { items, buyer, couponCode } = req.body || {};

    if (!Array.isArray(items) || items.length === 0 || items.length > 20) {
      return res.status(400).json({ error: 'Keranjang tidak valid.' });
    }
    if (
      !buyer ||
      typeof buyer.name !== 'string' || !buyer.name.trim() ||
      typeof buyer.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email)
    ) {
      return res.status(400).json({ error: 'Data pembeli tidak lengkap atau email tidak valid.' });
    }

    // Harga & keberadaan produk SELALU dicek ulang di server — jangan percaya harga dari klien.
    const resolvedItems = [...new Set(items)]
      .map(id => products.find(p => p.id === id))
      .filter(Boolean);

    if (resolvedItems.length === 0) {
      return res.status(400).json({ error: 'Produk tidak ditemukan.' });
    }

    const subtotal = resolvedItems.reduce((sum, p) => sum + p.price, 0);
    let discount = 0;
    let appliedCoupon = null;
    if (couponCode) {
      const coupon = coupons.find(c => c.code === String(couponCode).toUpperCase());
      if (coupon && subtotal >= coupon.minOrder) {
        discount = coupon.type === 'percent'
          ? Math.round(subtotal * (coupon.value / 100))
          : coupon.value;
        appliedCoupon = coupon.code;
      }
    }
    const total = Math.max(0, Math.round(subtotal - discount));
    const orderId = 'ORD-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex');

    db.prepare(`
      INSERT INTO orders (id, buyer_name, buyer_email, buyer_institution, items, amount, coupon_code, status, created_at)
      VALUES (?,?,?,?,?,?,?,?,?)
    `).run(
      orderId,
      buyer.name.trim(),
      buyer.email.trim(),
      (buyer.institution || '').trim(),
      JSON.stringify(resolvedItems.map(p => p.id)),
      total,
      appliedCoupon,
      'pending',
      new Date().toISOString()
    );

    const itemDetails = resolvedItems.map(p => ({
      id: p.id,
      price: p.price,
      quantity: 1,
      name: p.name.slice(0, 50)
    }));
    if (discount > 0) {
      itemDetails.push({ id: 'DISCOUNT', price: -discount, quantity: 1, name: 'Diskon Kupon' });
    }

    const transaction = await snap.createTransaction({
      transaction_details: { order_id: orderId, gross_amount: total },
      customer_details: { first_name: buyer.name.trim(), email: buyer.email.trim() },
      item_details: itemDetails
    });

    res.json({ orderId, token: transaction.token, redirectUrl: transaction.redirect_url });
  } catch (err) {
    console.error('Checkout error:', err);
    res.status(500).json({ error: 'Gagal membuat transaksi pembayaran.' });
  }
});

// Set URL ini di dashboard Midtrans: Settings -> Configuration -> Payment Notification URL
// https://<domain-backend-anda>/api/webhook/midtrans
app.post('/api/webhook/midtrans', async (req, res) => {
  try {
    const notif = req.body || {};
    const { order_id, status_code, gross_amount, signature_key } = notif;
    if (!order_id || !status_code || !gross_amount || !signature_key) {
      return res.status(400).send('Payload tidak lengkap.');
    }

    const expectedSignature = crypto
      .createHash('sha512')
      .update(order_id + status_code + gross_amount + process.env.MIDTRANS_SERVER_KEY)
      .digest('hex');

    if (expectedSignature !== signature_key) {
      console.warn('Signature Midtrans tidak valid untuk order', order_id);
      return res.status(403).send('Signature tidak valid.');
    }

    // Jangan percaya status di body notifikasi begitu saja — cek ulang langsung ke Midtrans.
    const statusResp = await core.transaction.status(order_id);
    const transactionStatus = statusResp.transaction_status;
    const fraudStatus = statusResp.fraud_status;

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(order_id);
    if (!order) return res.status(404).send('Order tidak ditemukan.');

    if (transactionStatus === 'capture') {
      if (fraudStatus === 'accept') markOrderPaid(order);
      else if (fraudStatus === 'challenge') setOrderStatus(order_id, 'challenge');
      else setOrderStatus(order_id, 'denied');
    } else if (transactionStatus === 'settlement') {
      markOrderPaid(order);
    } else if (['cancel', 'deny', 'expire'].includes(transactionStatus)) {
      setOrderStatus(order_id, transactionStatus);
    } else if (transactionStatus === 'pending') {
      setOrderStatus(order_id, 'pending');
    }

    res.status(200).send('OK');
  } catch (err) {
    console.error('Webhook error:', err);
    res.status(500).send('Terjadi kesalahan di server.');
  }
});

function setOrderStatus(orderId, status) {
  db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, orderId);
}

function markOrderPaid(order) {
  const current = db.prepare('SELECT status FROM orders WHERE id = ?').get(order.id);
  if (!current || current.status === 'paid') return; // idempoten — cegah token double saat notifikasi terkirim ulang

  db.prepare("UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ?")
    .run(new Date().toISOString(), order.id);

  const itemIds = JSON.parse(order.items);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const insertToken = db.prepare(`
    INSERT INTO download_tokens (token, order_id, product_id, expires_at, max_uses, used_count)
    VALUES (?,?,?,?,5,0)
  `);
  itemIds.forEach(productId => {
    const token = crypto.randomBytes(24).toString('hex');
    insertToken.run(token, order.id, productId, expiresAt);
  });
}

app.get('/api/order/:orderId/status', (req, res) => {
  const order = db.prepare('SELECT status FROM orders WHERE id = ?').get(req.params.orderId);
  if (!order) return res.status(404).json({ error: 'Order tidak ditemukan.' });
  res.json({ status: order.status });
});

app.get('/api/order/:orderId/downloads', (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.orderId);
  if (!order) return res.status(404).json({ error: 'Order tidak ditemukan.' });
  if (order.status !== 'paid') {
    return res.status(403).json({ error: 'Pembayaran belum terkonfirmasi.', status: order.status });
  }

  const tokens = db.prepare('SELECT * FROM download_tokens WHERE order_id = ?').all(order.id);
  const items = tokens.map(t => {
    const product = products.find(p => p.id === t.product_id);
    return {
      productId: t.product_id,
      productName: product ? product.name : t.product_id,
      downloadUrl: `${req.protocol}://${req.get('host')}/api/download/${t.token}`,
      expiresAt: t.expires_at,
      sisaUnduhan: t.max_uses - t.used_count
    };
  });

  res.json({ orderId: order.id, items });
});

app.get('/api/download/:token', downloadLimiter, (req, res) => {
  const row = db.prepare('SELECT * FROM download_tokens WHERE token = ?').get(req.params.token);
  if (!row) return res.status(404).send('Link unduhan tidak ditemukan.');
  if (new Date(row.expires_at) < new Date()) return res.status(410).send('Link unduhan sudah kedaluwarsa.');
  if (row.used_count >= row.max_uses) return res.status(410).send('Batas unduhan untuk link ini sudah tercapai.');

  const product = products.find(p => p.id === row.product_id);
  if (!product) return res.status(404).send('Produk tidak ditemukan.');

  const filePath = path.join(__dirname, 'files', product.fileKey);
  if (!fs.existsSync(filePath)) return res.status(404).send('File produk belum diunggah oleh admin.');

  db.prepare('UPDATE download_tokens SET used_count = used_count + 1 WHERE token = ?').run(req.params.token);
  res.download(filePath, product.fileKey);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`MediCore Ops backend berjalan di port ${PORT} (mode: ${isProduction ? 'PRODUCTION' : 'SANDBOX'})`);
});

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
require('dotenv').config();

const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'prelovia_rahasia_amanah_2026';

app.use(cors());
app.use(express.json());
// Menyajikan folder frontend agar bisa diakses langsung lewat http://localhost:3000
app.use(express.static(path.join(__dirname, '../frontend')));

// ============================================================================
// PENGISI DATA AWAL OTOMATIS (Jika Database Masih Kosong)
// ============================================================================
async function seedInitialData() {
    try {
        const tableQueries = [
         `CREATE TABLE IF NOT EXISTS users (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL, username VARCHAR(50) NOT NULL UNIQUE, email VARCHAR(100) NOT NULL UNIQUE, phone VARCHAR(20) NOT NULL, password VARCHAR(255) NOT NULL, avatar VARCHAR(255) DEFAULT NULL, role ENUM('user', 'admin') DEFAULT 'user', is_verified_seller BOOLEAN DEFAULT FALSE, seller_rating_avg DECIMAL(2,1) DEFAULT 0.0, total_reviews INT DEFAULT 0, is_banned BOOLEAN DEFAULT FALSE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
         `CREATE TABLE IF NOT EXISTS seller_verifications (id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, nik_ktp VARCHAR(20) NOT NULL, ktp_photo VARCHAR(255) NOT NULL, selfie_photo VARCHAR(255) NOT NULL, payment_channel VARCHAR(50) NOT NULL, account_number VARCHAR(50) NOT NULL, account_holder_name VARCHAR(100) NOT NULL, status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending', verified_at TIMESTAMP NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
         `CREATE TABLE IF NOT EXISTS categories (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(50) NOT NULL, slug VARCHAR(60) NOT NULL UNIQUE, icon VARCHAR(50) DEFAULT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
         `CREATE TABLE IF NOT EXISTS products (id INT AUTO_INCREMENT PRIMARY KEY, seller_id INT NOT NULL, category_id INT NOT NULL, title VARCHAR(150) NOT NULL, description TEXT NOT NULL, brand VARCHAR(80) DEFAULT NULL, size VARCHAR(30) DEFAULT NULL, condition_grade ENUM('like_new', 'good', 'ada_minus') NOT NULL, minus_detail TEXT DEFAULT NULL, usage_duration VARCHAR(50) NOT NULL, reason_for_selling VARCHAR(150) NOT NULL, price DECIMAL(12,2) NOT NULL, previous_price DECIMAL(12,2) DEFAULT NULL, weight_gram INT NOT NULL DEFAULT 500, city VARCHAR(80) NOT NULL, status ENUM('available', 'booked', 'sold') DEFAULT 'available', is_boosted BOOLEAN DEFAULT FALSE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY (category_id) REFERENCES categories(id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
         `CREATE TABLE IF NOT EXISTS product_media (id INT AUTO_INCREMENT PRIMARY KEY, product_id INT NOT NULL, file_url VARCHAR(255) NOT NULL, media_type ENUM('main_photo', 'minus_photo', 'video_preview') NOT NULL, FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
         `CREATE TABLE IF NOT EXISTS wishlists (id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, product_id INT NOT NULL, saved_price DECIMAL(12,2) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
         `CREATE TABLE IF NOT EXISTS chats (id INT AUTO_INCREMENT PRIMARY KEY, product_id INT NOT NULL, buyer_id INT NOT NULL, seller_id INT NOT NULL, agreed_price DECIMAL(12,2) DEFAULT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE, FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
         `CREATE TABLE IF NOT EXISTS chat_messages (id INT AUTO_INCREMENT PRIMARY KEY, chat_id INT NOT NULL, sender_id INT NOT NULL, message_type ENUM('text', 'offer', 'offer_accepted', 'offer_rejected') DEFAULT 'text', offer_amount DECIMAL(12,2) DEFAULT NULL, message_text TEXT DEFAULT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE, FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
         `CREATE TABLE IF NOT EXISTS orders (id INT AUTO_INCREMENT PRIMARY KEY, invoice_code VARCHAR(50) NOT NULL UNIQUE, product_id INT NOT NULL, buyer_id INT NOT NULL, seller_id INT NOT NULL, item_price DECIMAL(12,2) NOT NULL, shipping_cost DECIMAL(12,2) NOT NULL, platform_fee DECIMAL(12,2) NOT NULL, seller_net_income DECIMAL(12,2) NOT NULL, payment_method VARCHAR(50) NOT NULL, payment_status ENUM('unpaid', 'escrow_held', 'released', 'refunded') DEFAULT 'unpaid', order_status ENUM('pending', 'shipped', 'completed', 'complained') DEFAULT 'pending', courier_name VARCHAR(50) DEFAULT NULL, tracking_number VARCHAR(80) DEFAULT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (product_id) REFERENCES products(id), FOREIGN KEY (buyer_id) REFERENCES users(id), FOREIGN KEY (seller_id) REFERENCES users(id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
         `CREATE TABLE IF NOT EXISTS payout_withdrawals (id INT AUTO_INCREMENT PRIMARY KEY, seller_id INT NOT NULL, amount DECIMAL(12,2) NOT NULL, destination_account VARCHAR(120) NOT NULL, status ENUM('pending', 'transferred') DEFAULT 'pending', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES users(id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
         `CREATE TABLE IF NOT EXISTS reviews (id INT AUTO_INCREMENT PRIMARY KEY, order_id INT NOT NULL, reviewer_id INT NOT NULL, seller_id INT NOT NULL, rating TINYINT NOT NULL, comment TEXT DEFAULT NULL, photo_url VARCHAR(255) DEFAULT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (order_id) REFERENCES orders(id), FOREIGN KEY (reviewer_id) REFERENCES users(id), FOREIGN KEY (seller_id) REFERENCES users(id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
         `CREATE TABLE IF NOT EXISTS reports (id INT AUTO_INCREMENT PRIMARY KEY, reporter_id INT NOT NULL, reported_user_id INT NOT NULL, product_id INT DEFAULT NULL, order_id INT DEFAULT NULL, reason ENUM('barang_palsu', 'cacat_parah', 'penipuan', 'kata_kasar') NOT NULL, description TEXT NOT NULL, evidence_url VARCHAR(255) DEFAULT NULL, status ENUM('open', 'resolved_banned', 'rejected') DEFAULT 'open', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (reporter_id) REFERENCES users(id), FOREIGN KEY (reported_user_id) REFERENCES users(id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
     ];
     for (const q of tableQueries) {
         await db.query(q);
     }
        const [catRows] = await db.query('SELECT COUNT(*) AS total FROM categories');
        if (catRows[0].total > 0) {
            console.log('✓ Database sudah terisi data.');
            return;
        }

        console.log('⏳ Mengisi data awal Prelovia ke MySQL...');
        const hashedPassword = await bcrypt.hash('12345678', 10);

        // 1. Kategori
        await db.query(`
            INSERT INTO categories (id, name, slug, icon) VALUES
            (1, 'Pakaian', 'pakaian', 'shirt'),
            (2, 'Sepatu & Tas', 'sepatu-tas', 'shopping-bag'),
            (3, 'Elektronik', 'elektronik', 'headphones'),
            (4, 'Hobi', 'hobi', 'camera')
        `);

        // 2. Pengguna Demo (Admin, Pembeli, dan Penjual Amanah)
        await db.query(`
            INSERT INTO users (id, name, username, email, phone, password, role, is_verified_seller, seller_rating_avg, total_reviews, is_banned) VALUES
            (1, 'Administrator Prelovia', 'super_admin', 'admin@prelovia.id', '081100009999', ?, 'admin', TRUE, 5.0, 0, FALSE),
            (2, 'Raka Pratama', 'raka_pratama', 'raka@gmail.com', '081234567890', ?, 'user', FALSE, 0.0, 0, FALSE),
            (3, 'Dimas Aditya Nugraha', 'dimas_thrift', 'dimas@gmail.com', '081311112222', ?, 'user', TRUE, 4.9, 48, FALSE),
            (4, 'Hendra Wijaya', 'kicks_amanah', 'hendra@gmail.com', '081322223333', ?, 'user', TRUE, 5.0, 112, FALSE),
            (5, 'Reza Pahlevi', 'reza_motret', 'reza@gmail.com', '081333334444', ?, 'user', TRUE, 4.9, 27, FALSE),
            (6, 'Kevin Lim', 'gadget_second', 'kevin@gmail.com', '081344445555', ?, 'user', TRUE, 4.6, 9, FALSE),
            (7, 'Nadia Putri', 'nadia_preloved', 'nadia@gmail.com', '081355556666', ?, 'user', TRUE, 4.9, 64, FALSE),
            (8, 'Alvin Kurniawan', 'alvin_wardrobe', 'alvin@gmail.com', '081366667777', ?, 'user', FALSE, 4.7, 14, FALSE)
        `, Array(8).fill(hashedPassword));

        // 3. Produk Preloved Contoh
        await db.query(`
            INSERT INTO products (id, seller_id, category_id, title, description, brand, size, condition_grade, minus_detail, usage_duration, reason_for_selling, price, previous_price, city, status, is_boosted) VALUES
            (1, 3, 1, 'Jaket Coach Uniqlo Original Navy', 'Dijual jaket coach Uniqlo warna navy gelap, beli langsung di store resmi Bandung.', 'Uniqlo', 'Size L', 'like_new', 'Tidak ada robek atau noda. Hanya sedikit kerutan penyimpanan.', 'Dipakai 2x ke acara', 'Kekecilan di bagian bahu', 220000, 280000, 'Bandung', 'available', TRUE),
            (2, 4, 2, 'Sepatu Nike Air Force 1 White', 'Nike Air Force 1 Low original, tembus kode SKU. Sudah di-deep clean.', 'Nike', 'Size 42', 'good', 'Ada lipatan wajar di bagian depan sepatu dan sedikit kotor di tapak bawah.', 'Pemakaian 4 bulan', 'Sudah ganti sepatu baru', 450000, 520000, 'Jakarta', 'available', TRUE),
            (3, 5, 4, 'Kamera Mirrorless Sony A6000 Kit', 'Sony A6000 warna hitam mulus, kelengkapan baterai ori, charger, strap.', 'Sony', 'Body + Lensa', 'like_new', 'Sensor bersih bebas jamur, layar sudah terpasang anti gores.', 'Shutter Count 4.200', 'Upgrade ke fullframe', 4350000, NULL, 'Sukabumi', 'available', FALSE),
            (4, 6, 3, 'Headphone Sony WH-1000XM4', 'Sony WH-1000XM4 warna hitam, baterai masih awet 20 jam lebih.', 'Sony', 'Fullset', 'ada_minus', 'Busa earcup bagian dalam kulitnya mulai mengelupas.', 'Pemakaian 1 tahun', 'Jarang dipakai kerja', 1650000, 1900000, 'Jakarta', 'available', FALSE),
            (5, 7, 2, 'Tas Ransel Fjallraven Kanken Classic', 'Kanken Classic original, beli di distributor resmi.', 'Fjallraven', '16L', 'like_new', 'Warna masih pekat, resleting YKK lancar jaya. Tidak ada minus.', 'Jarang dipakai', 'Punya warna lain', 550000, 650000, 'Surabaya', 'available', FALSE),
            (6, 8, 1, 'Kemeja Flanel Uniqlo Kotak Merah', 'Flanel Uniqlo bahan katun lembut dan adem. Kancing lengkap semua.', 'Uniqlo', 'Size M', 'good', 'Sedikit berbulu halus di bagian lengan karena pencucian wajar.', 'Dipakai kuliah', 'Lemari sudah penuh', 115000, NULL, 'Sukabumi', 'available', FALSE)
        `);

        // 4. Foto Produk Utama
        await db.query(`
            INSERT INTO product_media (product_id, file_url, media_type) VALUES
            (1, 'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=600&q=80', 'main_photo'),
            (2, 'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=600&q=80', 'main_photo'),
            (3, 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=600&q=80', 'main_photo'),
            (4, 'https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?auto=format&fit=crop&w=600&q=80', 'main_photo'),
            (5, 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=600&q=80', 'main_photo'),
            (6, 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=600&q=80', 'main_photo')
        `);

        // 5. Antrean Verifikasi KTP & Laporan Contoh untuk Panel Admin
        await db.query(`
            INSERT INTO seller_verifications (user_id, nik_ktp, ktp_photo, selfie_photo, payment_channel, account_number, account_holder_name, status) VALUES
            (8, '3273051204970001', 'ktp_alvin.jpg', 'selfie_alvin.jpg', 'BCA', '3770192834', 'ALVIN KURNIAWAN', 'pending')
        `);

        await db.query(`
            INSERT INTO reports (reporter_id, reported_user_id, product_id, reason, description, status) VALUES
            (2, 6, 4, 'cacat_parah', 'Earcup bagian dalam mengelupas lebih parah dari yang difoto.', 'open')
        `);

        console.log('✓ Data awal Prelovia berhasil dimasukkan!');
    } catch (err) {
        console.error('⚠ Gagal terhubung ke MySQL:', err.message);
        console.error('  Pastikan XAMPP/Laragon MySQL aktif dan database/schema.sql sudah di-import.');
    }
}

// ============================================================================
// 1. API AUTENTIKASI (DAFTAR, LOGIN & PROFIL AKUN)
// ============================================================================
app.post('/api/auth/register', async (req, res) => {
    try {
        const { name, username, email, phone, password } = req.body;
        if (!name || !username || !email || !phone || !password) {
            return res.status(400).json({ message: 'Semua kolom wajib diisi!' });
        }

        const [existing] = await db.query('SELECT id FROM users WHERE email = ? OR username = ?', [email, username]);
        if (existing.length > 0) {
            return res.status(400).json({ message: 'Email atau username sudah dipakai pengguna lain.' });
        }

        const hashed = await bcrypt.hash(password, 10);
        const [result] = await db.query(
            'INSERT INTO users (name, username, email, phone, password) VALUES (?, ?, ?, ?, ?)',
            [name, username, email, phone, hashed]
        );

        const user = { id: result.insertId, name, username, email, phone, role: 'user', is_verified_seller: false };
        const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });

        res.status(201).json({ message: 'Pendaftaran berhasil!', token, user });
    } catch (err) {
        res.status(500).json({ message: 'Terjadi kesalahan server.', error: err.message });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const { identity, password } = req.body;
        const [rows] = await db.query('SELECT * FROM users WHERE email = ? OR username = ?', [identity, identity]);

        if (rows.length === 0) {
            return res.status(401).json({ message: 'Akun tidak ditemukan.' });
        }

        const user = rows[0];
        if (user.is_banned) {
            return res.status(403).json({ message: 'Akun ini telah diblokir permanen karena pelanggaran keamanan.' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ message: 'Kata sandi salah.' });
        }

        const safeUser = {
            id: user.id,
            name: user.name,
            username: user.username,
            email: user.email,
            phone: user.phone,
            role: user.role,
            is_verified_seller: Boolean(user.is_verified_seller),
            seller_rating_avg: user.seller_rating_avg
        };
        const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });

        res.json({ message: 'Login berhasil!', token, user: safeUser });
    } catch (err) {
        res.status(500).json({ message: 'Terjadi kesalahan server.', error: err.message });
    }
});

// ============================================================================
// 2. API PRODUK PRELOVED (ETALASE, UPLOAD BARANG & TURUN HARGA)
// ============================================================================
app.get('/api/products', async (req, res) => {
    try {
        const { category, city, search, amanah } = req.query;
        let sql = `
            SELECT p.*, c.name AS category_name, u.username AS seller_username,
                   u.is_verified_seller, u.seller_rating_avg, u.total_reviews,
                   (SELECT file_url FROM product_media WHERE product_id = p.id AND media_type = 'main_photo' LIMIT 1) AS main_photo
            FROM products p
            JOIN categories c ON p.category_id = c.id
            JOIN users u ON p.seller_id = u.id
            WHERE p.status = 'available' AND u.is_banned = FALSE
        `;
        const params = [];

        if (category && category !== 'all') {
            sql += ' AND c.name = ?';
            params.push(category);
        }
        if (city && city !== 'all') {
            sql += ' AND p.city = ?';
            params.push(city);
        }
        if (search) {
            sql += ' AND (p.title LIKE ? OR p.brand LIKE ? OR p.size LIKE ?)';
            const kw = `%${search}%`;
            params.push(kw, kw, kw);
        }
        if (amanah === 'true') {
            sql += ' AND u.seller_rating_avg >= 4.8 AND u.is_verified_seller = TRUE';
        }

        // Algoritma prioritas: Boosted & Penjual Amanah tampil di atas
        sql += ' ORDER BY p.is_boosted DESC, u.seller_rating_avg DESC, p.created_at DESC';

        const [rows] = await db.query(sql, params);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ message: 'Gagal memuat produk.', error: err.message });
    }
});

app.get('/api/products/:id', async (req, res) => {
    try {
        const [prodRows] = await db.query(`
            SELECT p.*, c.name AS category_name, u.username AS seller_username,
                   u.is_verified_seller, u.seller_rating_avg, u.total_reviews
            FROM products p
            JOIN categories c ON p.category_id = c.id
            JOIN users u ON p.seller_id = u.id
            WHERE p.id = ?
        `, [req.params.id]);

        if (prodRows.length === 0) return res.status(404).json({ message: 'Barang tidak ditemukan.' });

        const product = prodRows[0];
        const [media] = await db.query('SELECT * FROM product_media WHERE product_id = ?', [product.id]);
        const [reviews] = await db.query(`
            SELECT r.*, u.username AS reviewer_username
            FROM reviews r JOIN users u ON r.reviewer_id = u.id
            WHERE r.seller_id = ? ORDER BY r.created_at DESC LIMIT 5
        `, [product.seller_id]);

        res.json({ ...product, media, reviews });
    } catch (err) {
        res.status(500).json({ message: 'Gagal memuat detail produk.', error: err.message });
    }
});

app.post('/api/products', async (req, res) => {
    try {
        const { seller_id, category_id, title, description, brand, size, condition_grade, minus_detail, usage_duration, reason_for_selling, price, city, main_photo, minus_photo } = req.body;

        const [result] = await db.query(`
            INSERT INTO products (seller_id, category_id, title, description, brand, size, condition_grade, minus_detail, usage_duration, reason_for_selling, price, city)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [seller_id, category_id || 1, title, description, brand, size, condition_grade || 'good', minus_detail, usage_duration, reason_for_selling, price, city]);

        const productId = result.insertId;
        if (main_photo) {
            await db.query('INSERT INTO product_media (product_id, file_url, media_type) VALUES (?, ?, ?)', [productId, main_photo, 'main_photo']);
        }
        if (minus_photo) {
            await db.query('INSERT INTO product_media (product_id, file_url, media_type) VALUES (?, ?, ?)', [productId, minus_photo, 'minus_photo']);
        }

        res.status(201).json({ message: 'Barang berhasil dipajang ke etalase!', productId });
    } catch (err) {
        res.status(500).json({ message: 'Gagal mengunggah produk.', error: err.message });
    }
});

// Turunkan harga produk (otomatis terdeteksi di wishlist pembeli)
app.patch('/api/products/:id/price', async (req, res) => {
    try {
        const { new_price } = req.body;
        await db.query('UPDATE products SET previous_price = price, price = ? WHERE id = ?', [new_price, req.params.id]);
        res.json({ message: 'Harga diperbarui! Pembeli yang menyukai barang ini akan mendapat notifikasi turun harga.' });
    } catch (err) {
        res.status(500).json({ message: 'Gagal memperbarui harga.', error: err.message });
    }
});

// ============================================================================
// 3. API WISHLIST (BARANG DISUKAI & DETEKSI TURUN HARGA)
// ============================================================================
app.post('/api/wishlists/toggle', async (req, res) => {
    try {
        const { user_id, product_id } = req.body;
        const [existing] = await db.query('SELECT id FROM wishlists WHERE user_id = ? AND product_id = ?', [user_id, product_id]);

        if (existing.length > 0) {
            await db.query('DELETE FROM wishlists WHERE id = ?', [existing[0].id]);
            return res.json({ liked: false, message: 'Dihapus dari Barang Disukai.' });
        }

        const [prod] = await db.query('SELECT price FROM products WHERE id = ?', [product_id]);
        const currentPrice = prod.length ? prod[0].price : 0;

        await db.query('INSERT INTO wishlists (user_id, product_id, saved_price) VALUES (?, ?, ?)', [user_id, product_id, currentPrice]);
        res.json({ liked: true, message: 'Disimpan ke Barang Disukai!' });
    } catch (err) {
        res.status(500).json({ message: 'Gagal memproses wishlist.', error: err.message });
    }
});

app.get('/api/wishlists/:userId', async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT w.*, p.title, p.price AS current_price, (p.price < w.saved_price) AS is_price_dropped
            FROM wishlists w JOIN products p ON w.product_id = p.id
            WHERE w.user_id = ?
        `, [req.params.userId]);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ message: 'Gagal memuat wishlist.', error: err.message });
    }
});

// ============================================================================
// 4. API CHAT & KARTU TAWAR HARGA (NEGO)
// ============================================================================
app.post('/api/chats/start', async (req, res) => {
    try {
        const { product_id, buyer_id, seller_id } = req.body;
        const [existing] = await db.query(
            'SELECT * FROM chats WHERE product_id = ? AND buyer_id = ? AND seller_id = ?',
            [product_id, buyer_id, seller_id]
        );
        if (existing.length > 0) return res.json(existing[0]);

        const [result] = await db.query(
            'INSERT INTO chats (product_id, buyer_id, seller_id) VALUES (?, ?, ?)',
            [product_id, buyer_id, seller_id]
        );
        res.status(201).json({ id: result.insertId, product_id, buyer_id, seller_id, agreed_price: null });
    } catch (err) {
        res.status(500).json({ message: 'Gagal membuka ruang obrolan.', error: err.message });
    }
});

app.get('/api/chats/:chatId/messages', async (req, res) => {
    try {
        const [messages] = await db.query('SELECT * FROM chat_messages WHERE chat_id = ? ORDER BY created_at ASC', [req.params.chatId]);
        res.json(messages);
    } catch (err) {
        res.status(500).json({ message: 'Gagal memuat pesan.', error: err.message });
    }
});

app.post('/api/chats/:chatId/messages', async (req, res) => {
    try {
        const { sender_id, message_type, offer_amount, message_text } = req.body;
        const [result] = await db.query(
            'INSERT INTO chat_messages (chat_id, sender_id, message_type, offer_amount, message_text) VALUES (?, ?, ?, ?, ?)',
            [req.params.chatId, sender_id, message_type || 'text', offer_amount || null, message_text || null]
        );
        res.status(201).json({ id: result.insertId, chat_id: req.params.chatId, sender_id, message_type, offer_amount, message_text });
    } catch (err) {
        res.status(500).json({ message: 'Gagal mengirim pesan.', error: err.message });
    }
});

app.patch('/api/chats/messages/:msgId/respond', async (req, res) => {
    try {
        const { action } = req.body; // 'accepted' atau 'rejected'
        const [msgRows] = await db.query('SELECT * FROM chat_messages WHERE id = ?', [req.params.msgId]);
        if (msgRows.length === 0) return res.status(404).json({ message: 'Tawaran tidak ditemukan.' });

        const msg = msgRows[0];
        if (action === 'accepted') {
            await db.query('UPDATE chat_messages SET message_type = "offer_accepted" WHERE id = ?', [msg.id]);
            await db.query('UPDATE chats SET agreed_price = ? WHERE id = ?', [msg.offer_amount, msg.chat_id]);
            return res.json({ message: 'Tawaran diterima! Harga khusus pembeli sudah aktif.' });
        } else {
            await db.query('UPDATE chat_messages SET message_type = "offer_rejected" WHERE id = ?', [msg.id]);
            return res.json({ message: 'Tawaran ditolak.' });
        }
    } catch (err) {
        res.status(500).json({ message: 'Gagal merespons tawaran.', error: err.message });
    }
});

// ============================================================================
// 5. API TRANSAKSI REKBER, PEMBUKUAN PENJUAL & RATING AMANAH
// ============================================================================
app.post('/api/orders', async (req, res) => {
    try {
        const { product_id, buyer_id, seller_id, item_price, shipping_cost, payment_method, courier_name } = req.body;
        const invoice_code = 'INV-PRL-' + Date.now();
        const platform_fee = Math.round(Number(item_price) * 0.03); // Komisi aplikasi 3%
        const seller_net_income = Number(item_price) - platform_fee;

        const [result] = await db.query(`
            INSERT INTO orders (invoice_code, product_id, buyer_id, seller_id, item_price, shipping_cost, platform_fee, seller_net_income, payment_method, payment_status, order_status, courier_name)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'escrow_held', 'pending', ?)
        `, [invoice_code, product_id, buyer_id, seller_id, item_price, shipping_cost, platform_fee, seller_net_income, payment_method, courier_name]);

        await db.query('UPDATE products SET status = "booked" WHERE id = ?', [product_id]);

        res.status(201).json({ message: 'Pembayaran berhasil! Dana ditahan aman oleh Rekber Prelovia.', orderId: result.insertId, invoice_code });
    } catch (err) {
        res.status(500).json({ message: 'Gagal membuat pesanan.', error: err.message });
    }
});

app.patch('/api/orders/:id/ship', async (req, res) => {
    try {
        const { tracking_number } = req.body;
        await db.query('UPDATE orders SET tracking_number = ?, order_status = "shipped" WHERE id = ?', [tracking_number, req.params.id]);
        res.json({ message: 'Nomor resi berhasil disimpan!' });
    } catch (err) {
        res.status(500).json({ message: 'Gagal update resi.', error: err.message });
    }
});

app.patch('/api/orders/:id/complete', async (req, res) => {
    try {
        const { reviewer_id, rating, comment } = req.body;
        const [orderRows] = await db.query('SELECT * FROM orders WHERE id = ?', [req.params.id]);
        if (orderRows.length === 0) return res.status(404).json({ message: 'Transaksi tidak ditemukan.' });

        const order = orderRows[0];
        await db.query('UPDATE orders SET payment_status = "released", order_status = "completed" WHERE id = ?', [order.id]);
        await db.query('UPDATE products SET status = "sold" WHERE id = ?', [order.product_id]);

        // Simpan ulasan & hitung ulang skor Penjual Amanah
        await db.query(
            'INSERT INTO reviews (order_id, reviewer_id, seller_id, rating, comment) VALUES (?, ?, ?, ?, ?)',
            [order.id, reviewer_id || order.buyer_id, order.seller_id, rating || 5, comment || 'Barang sesuai foto dan penjual amanah!']
        );

        const [avgRows] = await db.query('SELECT AVG(rating) AS avg_rating, COUNT(*) AS cnt FROM reviews WHERE seller_id = ?', [order.seller_id]);
        await db.query('UPDATE users SET seller_rating_avg = ?, total_reviews = ? WHERE id = ?', [
            Number(avgRows[0].avg_rating).toFixed(1),
            avgRows[0].cnt,
            order.seller_id
        ]);

        res.json({ message: 'Transaksi selesai! Dana cair ke saldo penjual & rating amanah diperbarui.' });
    } catch (err) {
        res.status(500).json({ message: 'Gagal menyelesaikan transaksi.', error: err.message });
    }
});

app.get('/api/orders/seller/:sellerId', async (req, res) => {
    try {
        const [orders] = await db.query(`
            SELECT o.*, p.title AS product_title
            FROM orders o JOIN products p ON o.product_id = p.id
            WHERE o.seller_id = ? ORDER BY o.created_at DESC
        `, [req.params.sellerId]);
        res.json(orders);
    } catch (err) {
        res.status(500).json({ message: 'Gagal memuat pembukuan penjual.', error: err.message });
    }
});

// ============================================================================
// 6. API VERIFIKASI KTP PENJUAL, TARIK DANA & PANEL SUPER ADMIN
// ============================================================================
app.post('/api/seller/kyc', async (req, res) => {
    try {
        const { user_id, nik_ktp, ktp_photo, selfie_photo, payment_channel, account_number, account_holder_name } = req.body;
        await db.query(`
            INSERT INTO seller_verifications (user_id, nik_ktp, ktp_photo, selfie_photo, payment_channel, account_number, account_holder_name, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
        `, [user_id, nik_ktp, ktp_photo || 'ktp.jpg', selfie_photo || 'selfie.jpg', payment_channel, account_number, account_holder_name]);
        res.status(201).json({ message: 'Pengajuan verifikasi KTP dikirim! Menunggu persetujuan Admin.' });
    } catch (err) {
        res.status(500).json({ message: 'Gagal mengirim data verifikasi KTP.', error: err.message });
    }
});

app.get('/api/admin/overview', async (req, res) => {
    try {
        const [reports] = await db.query(`
            SELECT r.*, u1.username AS reporter_username, u2.username AS accused_username, p.title AS product_title
            FROM reports r
            JOIN users u1 ON r.reporter_id = u1.id
            JOIN users u2 ON r.reported_user_id = u2.id
            LEFT JOIN products p ON r.product_id = p.id
            ORDER BY r.created_at DESC
        `);

        const [kycList] = await db.query(`
            SELECT sv.*, u.username FROM seller_verifications sv
            JOIN users u ON sv.user_id = u.id
            ORDER BY sv.id DESC
        `);

        const [payouts] = await db.query(`
            SELECT pw.*, u.username FROM payout_withdrawals pw
            JOIN users u ON pw.seller_id = u.id
            ORDER BY pw.created_at DESC
        `);

        res.json({ reports, kycList, payouts });
    } catch (err) {
        res.status(500).json({ message: 'Gagal memuat data Super Admin.', error: err.message });
    }
});

app.patch('/api/admin/reports/:id/resolve', async (req, res) => {
    try {
        const { action } = req.body; // 'banned' atau 'rejected'
        const [repRows] = await db.query('SELECT * FROM reports WHERE id = ?', [req.params.id]);
        if (repRows.length === 0) return res.status(404).json({ message: 'Laporan tidak ditemukan.' });

        const rep = repRows[0];
        if (action === 'banned') {
            await db.query('UPDATE reports SET status = "resolved_banned" WHERE id = ?', [rep.id]);
            await db.query('UPDATE users SET is_banned = TRUE WHERE id = ?', [rep.reported_user_id]);
            if (rep.order_id) {
                await db.query('UPDATE orders SET payment_status = "refunded" WHERE id = ?', [rep.order_id]);
            }
            return res.json({ message: 'Akun penipu diblokir permanen & dana rekber dikembalikan ke pembeli!' });
        } else {
            await db.query('UPDATE reports SET status = "rejected" WHERE id = ?', [rep.id]);
            return res.json({ message: 'Laporan ditolak.' });
        }
    } catch (err) {
        res.status(500).json({ message: 'Gagal memproses laporan.', error: err.message });
    }
});

app.patch('/api/admin/kyc/:id', async (req, res) => {
    try {
        const { status } = req.body; // 'approved' atau 'rejected'
        const [rows] = await db.query('SELECT * FROM seller_verifications WHERE id = ?', [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ message: 'Data KYC tidak ditemukan.' });

        await db.query('UPDATE seller_verifications SET status = ?, verified_at = NOW() WHERE id = ?', [status, req.params.id]);
        if (status === 'approved') {
            await db.query('UPDATE users SET is_verified_seller = TRUE WHERE id = ?', [rows[0].user_id]);
        }
        res.json({ message: status === 'approved' ? 'Penjual resmi terverifikasi KTP!' : 'Pengajuan KYC ditolak.' });
    } catch (err) {
        res.status(500).json({ message: 'Gagal memproses verifikasi KTP.', error: err.message });
    }
});

app.listen(PORT, async () => {
    console.log(`🚀 Server Prelovia berjalan di http://localhost:${PORT}`);
    await seedInitialData();
});
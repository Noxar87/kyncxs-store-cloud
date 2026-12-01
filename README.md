# Kyncxs Store Cloud v0.1
Starter website top-up mandiri untuk Cloudflare Workers + D1. Ini fondasi awal, belum sistem transaksi live.

## Sudah tersedia
- Website responsif katalog top-up.
- `GET /api/health`
- `GET /api/products`
- `POST /api/orders` menyimpan pesanan `PENDING_PAYMENT`
- `GET /api/orders/:id`
- Validasi input dasar.
- Endpoint `/api/uniplay*` sengaja dikunci.

## Belum aktif
- Admin/login dan manajemen katalog.
- Pembayaran QRIS/VA serta callback.
- UniPlay API, signature HMAC, inquiry, submit dan check order.
- Pengiriman produk otomatis.
- IP outbound statis dan whitelist UniPlay.

Jangan masukkan API Key ke frontend, repository publik, atau chat. Jangan gunakan untuk transaksi/pembayaran sungguhan sebelum keamanan dan alur pembayaran selesai diuji.

## Deploy tanpa Termux
1. Login Cloudflare dan verifikasi email.
2. Workers & Pages → Create → Worker; buat `kyncxs-store-cloud`.
3. Upload project ini melalui dashboard atau hubungkan Git repository.
4. Buat D1 database `kyncxs-store-db`.
5. Jalankan `schema.sql` pada D1 Console.
6. Ganti `REPLACE_WITH_D1_DATABASE_ID` di `wrangler.toml`.
7. Pastikan binding D1 bernama `DB` dan assets binding bernama `ASSETS`.
8. Deploy dan uji `/api/health`.

## Catatan whitelist
Cloudflare Workers Free tidak menjamin IP outbound statis khusus untuk whitelist UniPlay. Jangan mendaftarkan IP tebakan atau IP Cloudflare umum. Supplier API tetap nonaktif sampai tersedia jalur egress yang disetujui UniPlay.
Kyncxs Store - Cloud deployment setup

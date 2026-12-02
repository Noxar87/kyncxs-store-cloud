const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...extra,
    },
  });
const makeId = () =>
  "KX" +
  Date.now().toString(36).toUpperCase() +
  crypto.randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase();
const enc = (s) => new TextEncoder().encode(s);
const b64u = (b) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
async function sign(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return b64u(await crypto.subtle.sign("HMAC", key, enc(value)));
}
async function validSession(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const cookie = request.headers.get("Cookie") || "",
    m = cookie.match(/(?:^|;\s*)kx_admin=([^;]+)/);
  if (!m) return false;
  const [payload, sig] = m[1].split(".");
  if (!payload || !sig) return false;
  let raw;
  try {
    raw = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
  } catch {
    return false;
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return false;
  }
  if (data.exp < Date.now() || data.exp > Date.now() + 9 * 60 * 60 * 1000)
    return false;
  const expected = await sign(payload, env.ADMIN_PASSWORD);
  if (expected.length !== sig.length) return false;
  return crypto.subtle.timingSafeEqual
    ? crypto.subtle.timingSafeEqual(enc(expected), enc(sig))
    : expected === sig;
}
function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin;
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url),
      path = url.pathname,
      method = request.method;
    if (method === "GET" && path === "/api/health")
      return json({
        ok: true,
        app: env.APP_NAME || "Kyncxs Store",
        environment: env.APP_ENV || "unknown",
        supplier: env.UNIPLAY_MODE || "disabled",
      });
    if (method === "GET" && path === "/api/products") {
      if (!env.DB)
        return json({ ok: false, error: "Database belum dikonfigurasi." }, 503);
      const { results } = await env.DB.prepare(
        "SELECT sku,name,category,description,price_idr FROM products WHERE active=1 ORDER BY category,price_idr"
      ).all();
      return json({ ok: true, products: results || [] });
    }
    if (method === "POST" && path === "/api/orders") {
      if (!env.DB)
        return json({ ok: false, error: "Database belum dikonfigurasi." }, 503);
      let b;
      try {
        b = await request.json();
      } catch {
        return json({ ok: false, error: "JSON tidak valid." }, 400);
      }
      for (const k of [
        "customer_name",
        "customer_contact",
        "game_user_id",
        "product_sku",
      ])
        if (typeof b[k] !== "string" || !b[k].trim())
          return json({ ok: false, error: "Data pesanan belum lengkap." }, 400);
      if (
        b.customer_name.length > 80 ||
        b.customer_contact.length > 40 ||
        b.game_user_id.length > 40 ||
        (b.game_zone_id || "").length > 20
      )
        return json({ ok: false, error: "Ada data terlalu panjang." }, 400);
      const p = await env.DB.prepare(
        "SELECT sku,name,price_idr FROM products WHERE sku=? AND active=1"
      )
        .bind(b.product_sku.trim())
        .first();
      if (!p)
        return json(
          { ok: false, error: "Produk tidak ditemukan atau tidak aktif." },
          404
        );
      const id = makeId();
      await env.DB.prepare(
        "INSERT INTO orders(id,customer_name,customer_contact,game_user_id,game_zone_id,product_sku,product_name,amount_idr,status) VALUES(?,?,?,?,?,?,?,?,'PENDING_PAYMENT')"
      )
        .bind(
          id,
          b.customer_name.trim(),
          b.customer_contact.trim(),
          b.game_user_id.trim(),
          (b.game_zone_id || "").trim(),
          p.sku,
          p.name,
          p.price_idr
        )
        .run();
      return json(
        {
          ok: true,
          order: {
            id,
            product: p.name,
            amount_idr: p.price_idr,
            status: "PENDING_PAYMENT",
          },
        },
        201
      );
    }
    if (method === "GET" && path.startsWith("/api/orders/")) {
      if (!env.DB)
        return json({ ok: false, error: "Database belum dikonfigurasi." }, 503);
      const id = path.split("/").pop(),
        o = await env.DB.prepare(
          "SELECT id,product_name,amount_idr,status,created_at FROM orders WHERE id=?"
        )
          .bind(id)
          .first();
      return o
        ? json({ ok: true, order: o })
        : json({ ok: false, error: "Pesanan tidak ditemukan." }, 404);
    }
    // Admin login: password remains in Worker Secret; browser receives only a signed, HttpOnly session cookie.
    if (path === "/api/admin/login" && method === "POST") {
      if (!env.ADMIN_PASSWORD)
        return json(
          {
            ok: false,
            error: "Secret ADMIN_PASSWORD belum dipasang di Cloudflare.",
          },
          503
        );
      if (!sameOrigin(request))
        return json({ ok: false, error: "Origin tidak diizinkan." }, 403);
      let b;
      try {
        b = await request.json();
      } catch {
        return json({ ok: false, error: "Permintaan tidak valid." }, 400);
      }
      if (
        typeof b.password !== "string" ||
        b.password.length > 256 ||
        b.password !== env.ADMIN_PASSWORD
      )
        return json({ ok: false, error: "Password admin salah." }, 401);
      const payload = b64u(
        enc(
          JSON.stringify({
            exp: Date.now() + 8 * 60 * 60 * 1000,
            nonce: crypto.randomUUID(),
          })
        )
      );
      const sig = await sign(payload, env.ADMIN_PASSWORD);
      return json({ ok: true }, 200, {
        "set-cookie": `kx_admin=${payload}.${sig}; Path=/api/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=28800`,
      });
    }
    if (path === "/api/admin/logout" && method === "POST")
      return json({ ok: true }, 200, {
        "set-cookie":
          "kx_admin=; Path=/api/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=0",
      });
    if (path.startsWith("/api/admin/")) {
      if (!sameOrigin(request))
        return json({ ok: false, error: "Origin tidak diizinkan." }, 403);
      if (!(await validSession(request, env)))
        return json(
          { ok: false, error: "Sesi admin berakhir. Silakan login kembali." },
          401
        );
      if (!env.DB)
        return json({ ok: false, error: "Database belum dikonfigurasi." }, 503);
      if (path === "/api/admin/orders" && method === "GET") {
        const { results } = await env.DB.prepare(
          "SELECT id,customer_name,customer_contact,game_user_id,game_zone_id,product_sku,product_name,amount_idr,status,created_at FROM orders ORDER BY created_at DESC LIMIT 200"
        ).all();
        return json({ ok: true, orders: results || [] });
      }
      if (path === "/api/admin/products" && method === "GET") {
        const { results } = await env.DB.prepare(
          "SELECT id,sku,name,category,description,price_idr,active,created_at FROM products ORDER BY category,name"
        ).all();
        return json({ ok: true, products: results || [] });
      }
      if (path === "/api/admin/products" && method === "POST") {
        let b;
        try {
          b = await request.json();
        } catch {
          return json({ ok: false, error: "JSON tidak valid." }, 400);
        }
        const sku = String(b.sku || "").trim(),
          name = String(b.name || "").trim(),
          category = String(b.category || "").trim(),
          description = String(b.description || "").trim(),
          price = Number(b.price_idr);
        if (
          !/^[A-Za-z0-9_-]{2,40}$/.test(sku) ||
          !name ||
          name.length > 100 ||
          !category ||
          category.length > 60 ||
          description.length > 300 ||
          !Number.isSafeInteger(price) ||
          price < 0
        )
          return json(
            {
              ok: false,
              error: "Periksa SKU, nama, kategori, deskripsi, dan harga.",
            },
            400
          );
        try {
          await env.DB.prepare(
            "INSERT INTO products(sku,name,category,description,price_idr,active) VALUES(?,?,?,?,?,1)"
          )
            .bind(sku, name, category, description, price)
            .run();
        } catch {
          return json(
            {
              ok: false,
              error: "SKU sudah digunakan atau produk gagal disimpan.",
            },
            409
          );
        }
        return json({ ok: true });
      }
      const match = path.match(/^\/api\/admin\/products\/(\d+)$/);
      if (match && method === "PATCH") {
        let b;
        try {
          b = await request.json();
        } catch {
          return json({ ok: false, error: "JSON tidak valid." }, 400);
        }
        const name = String(b.name || "").trim(),
          category = String(b.category || "").trim(),
          description = String(b.description || "").trim(),
          price = Number(b.price_idr),
          active = Number(b.active);
        if (
          !name ||
          name.length > 100 ||
          !category ||
          category.length > 60 ||
          description.length > 300 ||
          !Number.isSafeInteger(price) ||
          price < 0 ||
          ![0, 1].includes(active)
        )
          return json({ ok: false, error: "Data produk tidak valid." }, 400);
        const result = await env.DB.prepare(
          "UPDATE products SET name=?,category=?,description=?,price_idr=?,active=? WHERE id=?"
        )
          .bind(name, category, description, price, active, Number(match[1]))
          .run();
        return result.meta.changes
          ? json({ ok: true })
          : json({ ok: false, error: "Produk tidak ditemukan." }, 404);
      }
      return json({ ok: false, error: "Endpoint admin tidak ditemukan." }, 404);
    }
    if (path.startsWith("/api/uniplay"))
      return json(
        {
          ok: false,
          error: "Integrasi supplier belum diaktifkan.",
          reason:
            "Menunggu IP outbound statis dan verifikasi dokumentasi resmi UniPlay.",
        },
        503
      );
    return env.ASSETS.fetch(request);
  },
};
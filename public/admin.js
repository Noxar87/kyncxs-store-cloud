
const $ = s => document.querySelector(s);

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;",
  '"': "&quot;", "'": "&#39;"
}[c]));

const money = n => new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0
}).format(n);

async function api(path, opt = {}) {
  const r = await fetch(path, {
    credentials: "same-origin",
    ...opt,
    headers: {
      "content-type": "application/json",
      ...opt.headers
    }
  });
  const d = await r.json();
  if (!r.ok || !d.ok) throw Error(d.error || "Permintaan gagal");
  return d;
}

$("#loginForm").onsubmit = async e => {
  e.preventDefault();
  $("#loginMsg").textContent = "Memeriksa...";
  try {
    await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ password: $("#password").value })
    });
    $("#password").value = "";
    $("#login").hidden = true;
    $("#dashboard").hidden = false;
    await loadOrders();
  } catch (x) {
    $("#loginMsg").textContent = x.message;
  }
};

$("#logout").onclick = async () => {
  try {
    await api("/api/admin/logout", {
      method: "POST",
      body: "{}"
    });
  } finally {
    $("#dashboard").hidden = true;
    $("#login").hidden = false;
  }
};

document.querySelectorAll("[data-tab]").forEach(b => {
  b.onclick = () => {
    for (const id of ["orders", "products"]) {
      $("#" + id).hidden = id !== b.dataset.tab;
    }
    if (b.dataset.tab === "products") loadProducts();
  };
});

async function loadOrders() {
  try {
    const d = await api("/api/admin/orders");
    $("#orderList").innerHTML = d.orders.length
      ? `<table>
          <tr><th>ID / Waktu</th><th>Pelanggan</th><th>Produk</th><th>Game ID</th><th>Nominal</th><th>Status</th></tr>
          ${d.orders.map(o => `<tr>
            <td>${esc(o.id)}<br>${esc(o.created_at)}</td>
            <td>${esc(o.customer_name)}<br>${esc(o.customer_contact)}</td>
            <td>${esc(o.product_name)}<br>${esc(o.product_sku)}</td>
            <td>${esc(o.game_user_id)} ${o.game_zone_id ? "/ " + esc(o.game_zone_id) : ""}</td>
            <td>${money(o.amount_idr)}</td>
            <td>${esc(o.status)}</td>
          </tr>`).join("")}
        </table>`
      : "Belum ada pesanan.";
  } catch (e) {
    $("#orderList").textContent = e.message;
  }
}

$("#refresh").onclick = loadOrders;

async function loadProducts() {
  const box = $("#productList");
  try {
    const d = await api("/api/admin/products");

    box.innerHTML = d.products.length
      ? d.products.map(p => `
        <article style="border:1px solid #555579;border-radius:12px;padding:14px;margin:12px 0;background:#101027">
          <strong style="font-size:17px">${esc(p.name)}</strong>
          <p>SKU: ${esc(p.sku)}</p>
          <p>Kategori: ${esc(p.category)}</p>
          <p>Harga: ${money(p.price_idr)}</p>
          <p>Status: ${p.active ? "Aktif" : "Nonaktif"}</p>
          <button class="secondary edit-product" data-id="${Number(p.id)}">UBAH PRODUK</button>
        </article>
      `).join("")
      : "Belum ada produk.";

    box.querySelectorAll(".edit-product").forEach(btn => {
      btn.onclick = () => editProduct(
        d.products.find(p => String(p.id) === btn.dataset.id)
      );
    });
  } catch (e) {
    box.textContent = e.message;
  }
}

async function editProduct(p) {
  if (!p) return;

  const name = prompt("Nama produk:", p.name);
  if (name === null) return;

  const category = prompt("Kategori:", p.category);
  if (category === null) return;

  const description = prompt("Deskripsi:", p.description || "");
  if (description === null) return;

  const priceText = prompt("Harga rupiah:", p.price_idr);
  if (priceText === null) return;

  const price_idr = Number(priceText);
  if (!Number.isSafeInteger(price_idr) || price_idr < 0) {
    alert("Harga tidak valid.");
    return;
  }

  const active = confirm(
    "Produk aktif? Tekan OK untuk aktif, Batal untuk nonaktif."
  ) ? 1 : 0;

  try {
    await api("/api/admin/products/" + p.id, {
      method: "PATCH",
      body: JSON.stringify({
        name, category, description, price_idr, active
      })
    });

    alert("Produk berhasil diperbarui.");
    await loadProducts();
  } catch (e) {
    alert(e.message);
  }
}

$("#productForm").onsubmit = async e => {
  e.preventDefault();
  const b = Object.fromEntries(new FormData(e.target));
  b.price_idr = Number(b.price_idr);

  try {
    await api("/api/admin/products", {
      method: "POST",
      body: JSON.stringify(b)
    });
    e.target.reset();
    $("#productMsg").textContent = "Produk tersimpan.";
    await loadProducts();
  } catch (x) {
    $("#productMsg").textContent = x.message;
  }
};

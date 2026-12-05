const STORAGE_KEY = "volt-admin-state-v1";
const categories = ["Refrigerators", "Televisions", "iPhones", "Laptops"];
const orderStatuses = ["Processing", "Packed", "Shipped", "Delivered", "Cancelled"];
const paymentStatuses = ["Pending", "Paid", "Refunded"];
const money = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const additionalSeedProducts = [
  { id: "p-fridge-compact", name: "90L compact refrigerator", sku: "VOLT-FR-090", category: "Refrigerators", price: 25990, compareAt: 29990, stock: 2, image: "assets/fridge-compact.jpg", badge: "Small-space pick", description: "90L · Energy efficient", active: true, featured: false, lowStock: 5 },
  { id: "p-tv-qled", name: "65-inch QLED 4K smart TV", sku: "VOLT-TV-65Q", category: "Televisions", price: 104990, compareAt: 119990, stock: 7, image: "assets/tv-qled.jpg", badge: "Big-screen favorite", description: "QLED · 4K UHD · 120Hz", active: true, featured: false, lowStock: 5 },
  { id: "p-iphone-14", name: "iPhone 14 128GB", sku: "VOLT-PH-14", category: "iPhones", price: 64990, compareAt: 74990, stock: 0, image: "assets/iphone-14.jpg", badge: "While stocks last", description: "128GB · Midnight · 5G", active: true, featured: false, lowStock: 5 },
  { id: "p-chromebook", name: "14-inch everyday Chromebook", sku: "VOLT-LP-CHR14", category: "Laptops", price: 38990, compareAt: 44990, stock: 16, image: "assets/chromebook.jpg", badge: "Student essential", description: "Intel N100 · 8GB · 128GB", active: true, featured: false, lowStock: 5 }
];

const seedState = () => ({
  version: 1,
  lowStockLimit: 5,
  products: [
    { id: "p-fridge", name: "Side-by-side refrigerator", sku: "VOLT-FR-500", category: "Refrigerators", price: 110370, compareAt: 129870, stock: 12, image: "assets/fridge.jpg", badge: "Kitchen essential", description: "500L · Inverter cooling", active: true, featured: true, lowStock: 5 },
    { id: "p-tv", name: "55” 4K OLED smart TV", sku: "VOLT-TV-55", category: "Televisions", price: 71370, compareAt: 90870, stock: 18, image: "assets/tv.jpg", badge: "Cinema at home", description: "OLED · 4K UHD · 120Hz", active: true, featured: true, lowStock: 5 },
    { id: "p-phone", name: "iPhone 15 Pro", sku: "VOLT-PH-15P", category: "iPhones", price: 90870, compareAt: 103870, stock: 24, image: "assets/phone.jpg", badge: "Fan favorite", description: "128GB · Natural titanium", active: true, featured: true, lowStock: 5 },
    { id: "p-laptop", name: "14” performance laptop", sku: "VOLT-LP-14", category: "Laptops", price: 116870, compareAt: 142870, stock: 9, image: "assets/laptop.jpg", badge: "Work ready play", description: "Core i7 · 16GB · 512GB SSD", active: true, featured: true, lowStock: 5 },
    ...additionalSeedProducts.map((product) => ({ ...product }))
  ],
  orders: [],
  movements: []
});

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function formatKsh(amount) {
  return `KSh ${money.format(Number(amount) || 0)}`;
}

function localDate(value) {
  return new Intl.DateTimeFormat("en-KE", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

function readState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return seedState();
  const parsed = JSON.parse(raw);
  if (parsed?.version !== 1 || !Array.isArray(parsed.products) || !Array.isArray(parsed.orders) || !Array.isArray(parsed.movements)) {
    throw new Error("The saved admin data is not in a supported format.");
  }
  const existingSkus = new Set(parsed.products.map((product) => product.sku));
  const missingSamples = additionalSeedProducts.filter((product) => !existingSkus.has(product.sku));
  if (missingSamples.length) {
    parsed.products.push(...missingSamples.map((product) => ({ ...product })));
    needsSeedUpdate = true;
  }
  const previousSampleImages = {
    "VOLT-FR-090": ["assets/fridge.jpg", "assets/fridge-compact.jpg"],
    "VOLT-TV-65Q": ["assets/tv.jpg", "assets/tv-qled.jpg"],
    "VOLT-PH-14": ["assets/phone.jpg", "assets/iphone-14.jpg"],
    "VOLT-LP-CHR14": ["assets/laptop.jpg", "assets/chromebook.jpg"]
  };
  parsed.products.forEach((product) => {
    const images = previousSampleImages[product.sku];
    if (images && product.image === images[0]) {
      product.image = images[1];
      needsSeedUpdate = true;
    }
  });
  return parsed;
}

let state;
let storageReady = true;
let needsSeedUpdate = false;
try {
  state = readState();
} catch (error) {
  state = seedState();
  storageReady = false;
  $(".local-notice p").textContent = `Saved browser data could not be loaded: ${error.message} Your existing data has not been overwritten.`;
}

const root = $("#view-root");
const toast = $("#toast");
const productDialog = $("#product-dialog");
const stockDialog = $("#stock-dialog");
const saleDialog = $("#sale-dialog");
let activeView = "overview";
let productQuery = "";
let salesQuery = "";
let stockFilter = "all";
let toastTimer;

function notify(message, error = false) {
  toast.textContent = message;
  toast.classList.toggle("error", error);
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function persist(message = "Changes saved in this browser.") {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    storageReady = true;
    notify(message);
    return true;
  } catch (error) {
    storageReady = false;
    notify(`Could not save your changes in this browser: ${error.message}`, true);
    return false;
  }
}

function activeProducts() {
  return state.products.filter((product) => product.active);
}

function isLowStock(product) {
  return product.stock <= Number(product.lowStock ?? state.lowStockLimit);
}

function paidOrders() {
  return state.orders.filter((order) => order.paymentStatus === "Paid" && order.status !== "Cancelled");
}

function totalRevenue(orders = paidOrders()) {
  return orders.reduce((sum, order) => sum + order.total, 0);
}

function emptyState(title, message) {
  return `<div class="table-empty"><div class="empty-mark">✳</div><strong>${escapeHtml(title)}</strong><br>${escapeHtml(message)}</div>`;
}

function tableProduct(product) {
  return `<div class="table-product"><img class="product-thumb" src="${escapeHtml(product.image || "assets/hero.jpg")}" alt=""><span><b>${escapeHtml(product.name)}</b><small>${escapeHtml(product.sku)}</small></span></div>`;
}

function pageHeading(kicker, title, description, action = "") {
  return `<div class="page-heading"><div><div class="page-kicker">${escapeHtml(kicker)}</div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p></div>${action}</div>`;
}

function metric(label, value, note, icon) {
  return `<article class="metric-card"><div class="metric-top"><span>${escapeHtml(label)}</span><span class="metric-icon">${icon}</span></div><strong>${escapeHtml(value)}</strong><div class="metric-note">${note}</div></article>`;
}

function statusPill(status) {
  const className = status === "Paid" || status === "Delivered" || status === "In stock" || status === "Active"
    ? "" : status === "Archived" ? "inactive" : status === "Cancelled" || status === "Refunded" || status === "Out of stock"
      ? "cancelled" : "pending";
  return `<span class="status ${className}">${escapeHtml(status)}</span>`;
}

function orderItemSummary(order) {
  const items = Array.isArray(order.items) && order.items.length
    ? order.items
    : [{ productId: order.productId, quantity: order.quantity, unitPrice: order.unitPrice }];
  return items.map((item) => {
    const product = state.products.find((entry) => entry.id === item.productId);
    const name = item.name || product?.name || "Archived product";
    return `${name} × ${item.quantity}`;
  }).join(", ");
}

function orderRows(orders, withControls = false) {
  if (!orders.length) return "";
  return orders.map((order) => {
    const orderItems = Array.isArray(order.items) && order.items.length ? order.items : null;
    const itemCount = orderItems?.reduce((sum, item) => sum + item.quantity, 0) || order.quantity;
    const statusCell = withControls
      ? `<select class="inline-select status-select" data-order-status="${escapeHtml(order.id)}" aria-label="Order status for ${escapeHtml(order.id)}">${orderStatuses.map((status) => `<option ${status === order.status ? "selected" : ""}>${status}</option>`).join("")}</select>`
      : statusPill(order.status);
    const paymentCell = withControls
      ? `<select class="inline-select payment-select" data-payment-status="${escapeHtml(order.id)}" aria-label="Payment status for ${escapeHtml(order.id)}">${paymentStatuses.map((status) => `<option ${status === order.paymentStatus ? "selected" : ""}>${status}</option>`).join("")}</select>`
      : statusPill(order.paymentStatus);
    return `<tr>
      <td><b>${escapeHtml(order.number)}</b><small class="table-sub">${escapeHtml(localDate(order.createdAt))}</small></td>
      <td><b>${escapeHtml(order.customer)}</b><small class="table-sub">${escapeHtml(order.contact || "No contact provided")}</small>${order.address ? `<small class="table-sub">${escapeHtml([order.address.street, order.address.city, order.address.county].filter(Boolean).join(", "))}</small>` : ""}</td>
      <td><b>${itemCount} ${itemCount === 1 ? "item" : "items"}</b><small class="table-sub">${escapeHtml(orderItemSummary(order))}</small></td>
      <td>${formatKsh(order.total)}</td>
      <td><span class="pill-method">${escapeHtml(order.method)}</span></td>
      <td>${paymentCell}</td><td>${statusCell}</td>
    </tr>`;
  }).join("");
}

function orderTable(orders, controls = false) {
  if (!orders.length) return emptyState(
    "No sales recorded yet",
    "Record a sale to create an order, capture its payment method and status, and update inventory."
  );
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>ORDER</th><th>CUSTOMER</th><th>ITEM</th><th>TOTAL</th><th>PAYMENT METHOD</th><th>PAYMENT</th><th>FULFILMENT</th></tr></thead><tbody>${orderRows(orders, controls)}</tbody></table></div>`;
}

function dashboardChart() {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, index) => new Date(now.getFullYear(), now.getMonth() - 5 + index, 1));
  const totals = months.map((month) => {
    const value = paidOrders().filter((order) => {
      const date = new Date(order.createdAt);
      return date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth();
    }).reduce((sum, order) => sum + order.total, 0);
    return value;
  });
  const max = Math.max(...totals, 1);
  if (totals.every((value) => value === 0)) return `<div class="sales-chart"><div class="empty-chart">Sales will appear here after you record a paid order.</div></div>`;
  return `<div class="sales-chart">${months.map((month, index) => {
    const height = Math.max(4, Math.round((totals[index] / max) * 100));
    const label = new Intl.DateTimeFormat("en", { month: "short" }).format(month);
    return `<div class="chart-column ${index === 5 ? "current" : ""}"><span class="chart-value">${totals[index] ? money.format(totals[index]) : ""}</span><div class="chart-track"><div class="chart-bar" style="height:${height}%"></div></div><span class="chart-label">${label}</span></div>`;
  }).join("")}</div>`;
}

function renderOverview() {
  const revenue = totalRevenue();
  const orders = state.orders.length;
  const lowProducts = activeProducts().filter(isLowStock);
  const recentOrders = [...state.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  const lowRows = lowProducts.slice(0, 5).map((product) => `<div class="low-item">
    <img src="${escapeHtml(product.image || "assets/hero.jpg")}" alt="">
    <span class="low-item-info"><b>${escapeHtml(product.name)}</b><small>${escapeHtml(product.sku)}</small></span>
    <span class="stock-pill ${product.stock === 0 ? "out" : ""}">${product.stock === 0 ? "Out of stock" : `${product.stock} left`}</span>
  </div>`).join("");
  return `${pageHeading("STORE PULSE", "Good morning, admin.", "Here’s what’s happening with your store today.", `<button class="button-primary" data-open-sale><span class="plus">＋</span> Record a sale</button>`)}
    <div class="metrics">
      ${metric("Paid sales", formatKsh(revenue), state.orders.length ? `${paidOrders().length} paid orders` : "No paid orders yet", "↗")}
      ${metric("Orders", String(orders), `${state.orders.filter((order) => !["Delivered", "Cancelled"].includes(order.status)).length} need attention`, "▣")}
      ${metric("Active products", String(activeProducts().length), `${state.products.filter((product) => !product.active).length} archived`, "▦")}
      ${metric("Low stock", String(lowProducts.length), lowProducts.length ? "Review inventory levels" : "Stock levels look healthy", "⌁")}
    </div>
    <div class="dashboard-grid">
      <section class="panel"><div class="panel-head"><div><h2>Sales overview</h2><p>Paid orders · last 6 months</p></div><button class="text-button" data-view="sales">View sales →</button></div>${dashboardChart()}</section>
      <section class="panel"><div class="panel-head"><div><h2>Stock to watch</h2><p>At or below your low-stock threshold</p></div><button class="text-button" data-view="inventory">Inventory →</button></div><div class="low-list">${lowRows || emptyState("All stocked up", "Nothing is at the low-stock limit.")}</div></section>
    </div>
    <section class="panel table-panel"><div class="panel-head"><div><h2>Recent orders</h2><p>Latest sales activity</p></div><button class="text-button" data-view="sales">All orders →</button></div>${recentOrders.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>ORDER</th><th>CUSTOMER</th><th>ITEM</th><th>TOTAL</th><th>PAYMENT</th><th>FULFILMENT</th></tr></thead><tbody>${recentOrders.map((order) => {
      return `<tr><td><b>${escapeHtml(order.number)}</b><small class="table-sub">${escapeHtml(localDate(order.createdAt))}</small></td><td>${escapeHtml(order.customer)}</td><td>${escapeHtml(orderItemSummary(order))}</td><td>${formatKsh(order.total)}</td><td>${statusPill(order.paymentStatus)}</td><td>${statusPill(order.status)}</td></tr>`;
    }).join("")}</tbody></table></div>` : emptyState("No orders yet", "Record a sale when you have a confirmed order.")}</section>`;
}

function productRows(products) {
  return products.map((product) => `<tr>
    <td>${tableProduct(product)}</td><td>${escapeHtml(product.category)}</td>
    <td><b>${formatKsh(product.price)}</b>${product.compareAt ? `<small class="table-sub">Compare ${formatKsh(product.compareAt)}</small>` : ""}</td>
    <td>${product.stock} ${product.stock <= product.lowStock ? `<small class="table-sub stock-warning">Low stock</small>` : ""}</td>
    <td>${statusPill(product.active ? "Active" : "Archived")}</td>
    <td><div class="table-actions"><button class="icon-action" data-edit-product="${escapeHtml(product.id)}" aria-label="Edit ${escapeHtml(product.name)}">✎</button><button class="icon-action" data-archive-product="${escapeHtml(product.id)}" aria-label="${product.active ? "Archive" : "Restore"} ${escapeHtml(product.name)}">${product.active ? "⌑" : "↶"}</button></div></td>
  </tr>`).join("");
}

function renderProducts() {
  const filtered = state.products.filter((product) =>
    `${product.name} ${product.sku} ${product.category}`.toLowerCase().includes(productQuery.toLowerCase())
  );
  return `${pageHeading("CATALOG", "Products", `${activeProducts().length} active products · Manage your storefront catalog.`, `<button class="button-primary" data-new-product><span class="plus">＋</span> Add product</button>`)}
    <section class="panel">
      <div class="toolbar"><div class="toolbar-left"><label class="search-field"><span>⌕</span><input id="product-search" type="search" value="${escapeHtml(productQuery)}" placeholder="Search products or SKU"></label></div><div class="toolbar-right"><span class="page-kicker">${filtered.length} PRODUCTS</span></div></div>
      ${filtered.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>PRICE</th><th>STOCK</th><th>STATUS</th><th></th></tr></thead><tbody>${productRows(filtered)}</tbody></table></div>` : emptyState("No matching products", "Try another search or add a new product.")}
    </section>`;
}

function renderInventory() {
  const visible = activeProducts().filter((product) => {
    if (stockFilter === "low") return isLowStock(product);
    if (stockFilter === "out") return product.stock === 0;
    return true;
  });
  const movements = [...state.movements].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
  return `${pageHeading("STOCK CONTROL", "Inventory", "Adjust quantities and review recent stock movements.", `<button class="button-primary" data-adjust-stock><span class="plus">＋</span> Adjust stock</button>`)}
    <div class="inventory-summary">
      <div class="inventory-stat"><small>Active SKUs</small><strong>${activeProducts().length}</strong></div>
      <div class="inventory-stat"><small>Low stock</small><strong>${activeProducts().filter(isLowStock).length}</strong></div>
      <div class="inventory-stat"><small>Out of stock</small><strong>${activeProducts().filter((product) => product.stock === 0).length}</strong></div>
    </div>
    <section class="panel">
      <div class="toolbar"><div class="toolbar-left"><span class="page-kicker">PRODUCT STOCK</span></div><div class="subnav"><button data-stock-filter="all" class="${stockFilter === "all" ? "active" : ""}">All</button><button data-stock-filter="low" class="${stockFilter === "low" ? "active" : ""}">Low stock</button><button data-stock-filter="out" class="${stockFilter === "out" ? "active" : ""}">Out of stock</button></div></div>
      ${visible.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>PRODUCT</th><th>SKU</th><th>ON HAND</th><th>LOW-STOCK AT</th><th>STATUS</th><th></th></tr></thead><tbody>${visible.map((product) => `<tr><td>${tableProduct(product)}</td><td>${escapeHtml(product.sku)}</td><td><b>${product.stock}</b></td><td>${product.lowStock}</td><td>${statusPill(product.stock === 0 ? "Out of stock" : isLowStock(product) ? "Low stock" : "In stock")}</td><td><button class="icon-action" data-adjust-stock="${escapeHtml(product.id)}" aria-label="Adjust stock for ${escapeHtml(product.name)}">＋</button></td></tr>`).join("")}</tbody></table></div>` : emptyState("No products in this view", "Try another inventory filter.")}
    </section>
    <section class="panel table-panel"><div class="panel-head"><div><h2>Recent stock movements</h2><p>Adjustments and recorded sales</p></div></div><div class="movement-list">${movements.length ? movements.map((movement) => {
      const product = state.products.find((item) => item.id === movement.productId);
      const positive = movement.change > 0;
      return `<div class="movement-row"><span class="movement-sign ${positive ? "" : "negative"}">${positive ? "＋" : "−"}</span><span><b>${escapeHtml(product?.name || "Archived product")}</b><small> · ${escapeHtml(movement.reason)}</small></span><small>${escapeHtml(localDate(movement.createdAt))}</small><b>${positive ? "+" : ""}${movement.change} → ${movement.stockAfter}</b></div>`;
    }).join("") : emptyState("No movements yet", "Stock adjustments and sale deductions will appear here.")}</div></section>`;
}

function renderSales() {
  const filtered = [...state.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).filter((order) => {
    return `${order.number} ${order.customer} ${order.contact} ${orderItemSummary(order)}`.toLowerCase().includes(salesQuery.toLowerCase());
  });
  const paid = paidOrders();
  const pendingPayments = state.orders.filter((order) => order.paymentStatus === "Pending" && order.status !== "Cancelled");
  const average = paid.length ? Math.round(totalRevenue(paid) / paid.length) : 0;
  return `${pageHeading("REVENUE & FULFILMENT", "Sales & orders", "Record in-store sales and keep order and payment statuses up to date.", `<button class="button-primary" data-open-sale><span class="plus">＋</span> Record a sale</button>`)}
    <div class="sales-summary">
      ${metric("Paid revenue", formatKsh(totalRevenue(paid)), `${paid.length} paid orders`, "↗")}
      ${metric("Orders", String(state.orders.length), `${state.orders.filter((order) => order.status !== "Delivered" && order.status !== "Cancelled").length} open`, "▣")}
      ${metric("Payment due", formatKsh(totalRevenue(pendingPayments)), `${pendingPayments.length} pending payments`, "◷")}
    </div>
    <section class="panel"><div class="toolbar"><div class="toolbar-left"><label class="search-field"><span>⌕</span><input id="sales-search" type="search" value="${escapeHtml(salesQuery)}" placeholder="Search order or customer"></label></div><div class="toolbar-right"><span class="page-kicker">AVERAGE PAID ORDER ${formatKsh(average)}</span></div></div>${orderTable(filtered, true)}</section>
    <p class="sales-disclaimer">Storefront orders and sales are saved locally for tracking. No live M-Pesa or bank payment service is connected.</p>`;
}

function render() {
  const names = { overview: "Overview", products: "Products", inventory: "Inventory", sales: "Sales & orders" };
  $("#crumb").textContent = names[activeView];
  $$(".nav-item").forEach((item) => {
    const active = item.dataset.view === activeView;
    item.classList.toggle("active", active);
    if (active) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
  $("#product-count").textContent = activeProducts().length;
  const lowCount = activeProducts().filter(isLowStock).length;
  $("#low-stock-count").textContent = lowCount;
  $("#low-stock-count").hidden = lowCount === 0;
  root.innerHTML = activeView === "overview" ? renderOverview()
    : activeView === "products" ? renderProducts()
      : activeView === "inventory" ? renderInventory() : renderSales();
}

function pushMovement(product, change, reason) {
  state.movements.unshift({
    id: crypto.randomUUID?.() || `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    productId: product.id,
    change,
    reason,
    stockAfter: product.stock,
    createdAt: new Date().toISOString()
  });
}

function openProductDialog(product = null) {
  const form = $("#product-form");
  form.reset();
  $(".dialog-error", form).textContent = "";
  const fields = form.elements;
  fields.id.value = product?.id || "";
  fields.name.value = product?.name || "";
  fields.sku.value = product?.sku || `VOLT-${String(state.products.length + 1).padStart(3, "0")}`;
  fields.category.value = product?.category || categories[0];
  fields.price.value = product?.price ?? "";
  fields.compareAt.value = product?.compareAt ?? "";
  fields.stock.value = product?.stock ?? 0;
  fields.lowStock.value = product?.lowStock ?? state.lowStockLimit;
  fields.image.value = product?.image || "";
  fields.description.value = product?.description || "";
  fields.badge.value = product?.badge || "";
  fields.featured.checked = Boolean(product?.featured);
  $("#product-dialog-title").textContent = product ? "Edit product" : "Add product";
  productDialog.showModal();
}

function openStockDialog(productId = "") {
  const form = $("#stock-form");
  form.reset();
  $(".dialog-error", form).textContent = "";
  const select = form.elements.product;
  const products = activeProducts();
  if (!products.length) {
    notify("Add or restore a product before adjusting inventory.", true);
    return;
  }
  select.innerHTML = products.map((product) => `<option value="${escapeHtml(product.id)}" ${product.id === productId ? "selected" : ""}>${escapeHtml(product.name)} · ${product.stock} on hand</option>`).join("");
  stockDialog.showModal();
}

function openSaleDialog() {
  const form = $("#sale-form");
  form.reset();
  $(".dialog-error", form).textContent = "";
  const select = form.elements.product;
  const available = activeProducts().filter((product) => product.stock > 0);
  select.innerHTML = available.map((product) => `<option value="${escapeHtml(product.id)}">${escapeHtml(product.name)} · ${formatKsh(product.price)} · ${product.stock} available</option>`).join("");
  if (!available.length) {
    notify("There are no in-stock products to record a sale.", true);
    return;
  }
  updateSaleTotal();
  saleDialog.showModal();
}

function updateSaleTotal() {
  const form = $("#sale-form");
  const product = state.products.find((item) => item.id === form.elements.product.value);
  const quantity = Math.max(0, Number(form.elements.quantity.value) || 0);
  $("#sale-total").textContent = formatKsh((product?.price || 0) * quantity);
}

function closeDialog(dialog) {
  if (dialog.open) dialog.close();
}

function saveProduct(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const id = String(values.get("id") || "");
  const name = String(values.get("name") || "").trim();
  const sku = String(values.get("sku") || "").trim().toUpperCase();
  const category = String(values.get("category") || "");
  const price = Number(values.get("price"));
  const compareAt = values.get("compareAt") === "" ? 0 : Number(values.get("compareAt"));
  const stock = Number(values.get("stock"));
  const lowStock = Number(values.get("lowStock"));
  const error = $(".dialog-error", form);
  const existing = state.products.find((product) => product.id === id);
  if (!name || !sku || !categories.includes(category) || !Number.isInteger(price) || price < 1
      || !Number.isInteger(stock) || stock < 0 || !Number.isInteger(lowStock) || lowStock < 0
      || (compareAt && (!Number.isInteger(compareAt) || compareAt < price))) {
    error.textContent = "Check the name, category, prices, and whole-number stock values.";
    return;
  }
  if (state.products.some((product) => product.sku.toLowerCase() === sku.toLowerCase() && product.id !== id)) {
    error.textContent = "That SKU is already in use.";
    return;
  }
  const product = {
    id: existing?.id || `p-${crypto.randomUUID?.() || Date.now()}`,
    name, sku, category, price, compareAt, stock, lowStock,
    image: String(values.get("image") || "").trim() || "assets/hero.jpg",
    description: String(values.get("description") || "").trim(),
    badge: String(values.get("badge") || "").trim(),
    featured: values.get("featured") === "on",
    active: existing?.active ?? true,
    updatedAt: new Date().toISOString()
  };
  if (existing) {
    const stockDelta = stock - existing.stock;
    Object.assign(existing, product);
    if (stockDelta) pushMovement(existing, stockDelta, "Product edit");
  } else {
    state.products.unshift(product);
    if (stock) pushMovement(product, stock, "Initial stock");
  }
  persist(existing ? "Product updated." : "Product added.");
  closeDialog(productDialog);
  render();
}

function saveStockAdjustment(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const product = state.products.find((item) => item.id === form.elements.product.value);
  const change = Number(form.elements.change.value);
  const reason = form.elements.reason.value.trim();
  const error = $(".dialog-error", form);
  if (!product || !Number.isInteger(change) || change === 0 || !reason) {
    error.textContent = "Choose a product, enter a non-zero whole number, and add a reason.";
    return;
  }
  if (product.stock + change < 0) {
    error.textContent = `This adjustment would make stock negative. Current stock: ${product.stock}.`;
    return;
  }
  product.stock += change;
  pushMovement(product, change, reason);
  persist("Inventory adjustment saved.");
  closeDialog(stockDialog);
  render();
}

function saveSale(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const product = state.products.find((item) => item.id === form.elements.product.value);
  const quantity = Number(form.elements.quantity.value);
  const customer = form.elements.customer.value.trim();
  const error = $(".dialog-error", form);
  if (!product || !customer || !Number.isInteger(quantity) || quantity < 1) {
    error.textContent = "Enter a customer, choose a product, and use a whole-number quantity.";
    return;
  }
  if (!product.active || product.stock < quantity) {
    error.textContent = `Not enough available stock. ${product.stock} currently on hand.`;
    return;
  }
  const createdAt = new Date().toISOString();
  const order = {
    id: `o-${crypto.randomUUID?.() || Date.now()}`,
    number: `VLT-${createdAt.slice(2, 10).replaceAll("-", "")}-${String(state.orders.length + 1).padStart(3, "0")}`,
    customer,
    contact: form.elements.contact.value.trim(),
    productId: product.id,
    quantity,
    unitPrice: product.price,
    total: product.price * quantity,
    method: form.elements.method.value,
    paymentStatus: form.elements.payment.value,
    status: "Processing",
    stockReserved: true,
    createdAt
  };
  product.stock -= quantity;
  state.orders.unshift(order);
  pushMovement(product, -quantity, `Sale ${order.number}`);
  persist("Sale recorded and stock updated.");
  closeDialog(saleDialog);
  activeView = "sales";
  render();
}

function exportBackup() {
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), state }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `volt-admin-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
  notify("Admin data backup downloaded.");
}

function validBackupState(candidate) {
  if (candidate?.version !== 1 || !Array.isArray(candidate.products) || !Array.isArray(candidate.orders) || !Array.isArray(candidate.movements)) return false;
  const validProducts = candidate.products.every((product) =>
    product && typeof product.id === "string" && typeof product.name === "string"
    && typeof product.sku === "string" && categories.includes(product.category)
    && Number.isInteger(product.price) && product.price > 0
    && Number.isInteger(product.stock) && product.stock >= 0
    && typeof product.active === "boolean"
  );
  const validOrders = candidate.orders.every((order) =>
    order && typeof order.id === "string" && typeof order.number === "string"
    && typeof order.customer === "string" && typeof order.productId === "string"
    && Number.isInteger(order.quantity) && order.quantity > 0
    && Number.isInteger(order.total) && order.total >= 0
    && (order.items === undefined || (Array.isArray(order.items) && order.items.length > 0
      && order.items.every((item) => item && typeof item.productId === "string"
        && Number.isInteger(item.quantity) && item.quantity > 0
        && Number.isInteger(item.unitPrice) && item.unitPrice >= 0
        && Number.isInteger(item.total) && item.total >= 0)))
    && paymentStatuses.includes(order.paymentStatus) && orderStatuses.includes(order.status)
  );
  const validMovements = candidate.movements.every((movement) =>
    movement && typeof movement.id === "string" && typeof movement.productId === "string"
    && Number.isInteger(movement.change) && Number.isInteger(movement.stockAfter) && movement.stockAfter >= 0
  );
  return validProducts && validOrders && validMovements;
}

async function importBackup(file) {
  try {
    const backup = JSON.parse(await file.text());
    if (!validBackupState(backup?.state)) {
      notify("This file is not a valid Volt admin backup. Your data was not changed.", true);
      return;
    }
    if (!window.confirm("Import this backup and replace the data saved in this browser?")) return;
    const previousState = state;
    state = backup.state;
    if (!persist("Admin backup restored.")) {
      state = previousState;
    }
    render();
  } catch (error) {
    notify(`Could not import this backup: ${error.message}`, true);
  } finally {
    $("#import-data").value = "";
  }
}

function updateOrderStatus(order, nextStatus, select) {
  if (order.status === "Cancelled" && nextStatus !== "Cancelled") {
    select.value = order.status;
    notify("Cancelled orders cannot be reopened in this local workspace.", true);
    return;
  }
  const orderItems = Array.isArray(order.items) && order.items.length
    ? order.items
    : [{ productId: order.productId, quantity: order.quantity }];
  if (nextStatus === "Cancelled" && order.status !== "Cancelled" && order.stockReserved) {
    orderItems.forEach((item) => {
      const product = state.products.find((entry) => entry.id === item.productId);
      if (!product) return;
      product.stock += item.quantity;
      pushMovement(product, item.quantity, `Cancelled order ${order.number}`);
    });
    order.stockReserved = false;
  }
  order.status = nextStatus;
  persist("Order status updated.");
  render();
}

document.addEventListener("click", (event) => {
  const target = event.target.closest("button, [data-close-dialog]");
  if (!target) return;
  if (target.dataset.view) {
    activeView = target.dataset.view;
    render();
  } else if (target.hasAttribute("data-new-product")) {
    openProductDialog();
  } else if (target.dataset.editProduct) {
    openProductDialog(state.products.find((product) => product.id === target.dataset.editProduct));
  } else if (target.dataset.archiveProduct) {
    const product = state.products.find((item) => item.id === target.dataset.archiveProduct);
    if (product) {
      product.active = !product.active;
      persist(product.active ? "Product restored." : "Product archived.");
      render();
    }
  } else if (target.hasAttribute("data-open-sale")) {
    openSaleDialog();
  } else if (target.hasAttribute("data-adjust-stock")) {
    openStockDialog(target.dataset.adjustStock || "");
  } else if (target.dataset.stockFilter) {
    stockFilter = target.dataset.stockFilter;
    render();
  } else if (target.hasAttribute("data-close-dialog")) {
    closeDialog(target.closest("dialog"));
  } else if (target.id === "export-data") {
    exportBackup();
  }
});

document.addEventListener("input", (event) => {
  if (event.target.id === "product-search") {
    productQuery = event.target.value;
    const cursor = event.target.selectionStart;
    render();
    const search = $("#product-search");
    search.focus();
    search.setSelectionRange(cursor, cursor);
  } else if (event.target.id === "sales-search") {
    salesQuery = event.target.value;
    const cursor = event.target.selectionStart;
    render();
    const search = $("#sales-search");
    search.focus();
    search.setSelectionRange(cursor, cursor);
  } else if (event.target.closest("#sale-form")) {
    updateSaleTotal();
  }
});

document.addEventListener("change", (event) => {
  const statusSelect = event.target.closest("[data-order-status]");
  if (statusSelect) {
    const order = state.orders.find((item) => item.id === statusSelect.dataset.orderStatus);
    if (order) updateOrderStatus(order, statusSelect.value, statusSelect);
    return;
  }
  const paymentSelect = event.target.closest("[data-payment-status]");
  if (paymentSelect) {
    const order = state.orders.find((item) => item.id === paymentSelect.dataset.paymentStatus);
    if (order) {
      order.paymentStatus = paymentSelect.value;
      persist("Payment status updated.");
      render();
    }
    return;
  }
  if (event.target.closest("#sale-form")) updateSaleTotal();
});

$("#product-form").addEventListener("submit", saveProduct);
$("#stock-form").addEventListener("submit", saveStockAdjustment);
$("#sale-form").addEventListener("submit", saveSale);
$("#today").textContent = new Intl.DateTimeFormat("en-KE", { weekday: "short", day: "numeric", month: "short" }).format(new Date());
$("#import-data").addEventListener("change", (event) => {
  const [file] = event.currentTarget.files;
  if (file) importBackup(file);
});

if (storageReady && (!localStorage.getItem(STORAGE_KEY) || needsSeedUpdate)) {
  persist(needsSeedUpdate ? "Sample products added for testing." : "Admin workspace ready. Data stays in this browser.");
}
render();

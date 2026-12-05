const STORAGE_KEY = "volt-admin-state-v1";
const CART_KEY = "volt-cart-v1";
const FREE_DELIVERY_THRESHOLD = 13000;
const money = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const form = $("#checkout-form");
const errorBox = $("#checkout-error");
const emptyCart = $("#empty-cart");
const summaryItems = $("#summary-items");
const placeOrderButton = $("#place-order");

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function formatKsh(amount) {
  return `KSh ${money.format(amount)}`;
}

function readState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) throw new Error("Store data is not available. Return to the storefront and try again.");
  const state = JSON.parse(raw);
  if (state?.version !== 1 || !Array.isArray(state.products) || !Array.isArray(state.orders) || !Array.isArray(state.movements)) {
    throw new Error("Saved store data could not be read. Your existing data has not been changed.");
  }
  return state;
}

function readCart() {
  const raw = localStorage.getItem(CART_KEY);
  if (!raw) return [];
  const cart = JSON.parse(raw);
  if (!Array.isArray(cart) || cart.some((line) => typeof line.sku !== "string" || !Number.isInteger(line.quantity) || line.quantity < 1)) {
    throw new Error("Your saved bag could not be read. Your existing data has not been changed.");
  }
  return cart;
}

function getLines(state, cart) {
  return cart.map((line) => ({
    ...line,
    product: state.products.find((product) => product.sku === line.sku)
  }));
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
  errorBox.scrollIntoView({ behavior: "smooth", block: "center" });
}

function render() {
  try {
    const state = readState();
    const cart = readCart();
    const lines = getLines(state, cart);
    const subtotal = lines.reduce((sum, line) => sum + (line.product?.price || 0) * line.quantity, 0);
    const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);
    const invalidLines = lines.filter(({ product, quantity }) => !product || !product.active || product.stock < quantity);

    emptyCart.hidden = cart.length > 0;
    form.hidden = cart.length === 0;
    if (!cart.length) {
      errorBox.hidden = true;
      const completedId = new URLSearchParams(location.search).get("complete");
      const completedOrder = state.orders.find((order) => order.id === completedId);
      if (completedOrder) {
        emptyCart.hidden = true;
        showConfirmation(completedOrder);
      }
      return;
    }

    $("#item-count").textContent = `${itemCount} ${itemCount === 1 ? "item" : "items"}`;
    summaryItems.innerHTML = lines.map(({ sku, quantity, product }, index) => {
      if (!product) {
        return `<div class="summary-item stale-item" style="--item-delay:${index * 45}ms"><div class="summary-thumb"></div><div class="summary-product"><strong>Product unavailable</strong><small>Remove this item to continue</small><button class="remove-item" type="button" data-remove="${escapeHtml(sku)}">Remove</button></div></div>`;
      }
      const soldOut = !product.active || product.stock === 0;
      const overStock = quantity > product.stock;
      return `<article class="summary-item ${soldOut || overStock ? "stock-warning" : ""}" style="--item-delay:${index * 45}ms">
        <div class="summary-thumb"><img src="${escapeHtml(product.image || "assets/hero.jpg")}" alt=""></div>
        <div class="summary-product">
          <strong>${escapeHtml(product.name)}</strong>
          <small>${soldOut ? "Currently unavailable" : overStock ? `${product.stock} available · adjust quantity` : formatKsh(product.price)}${!soldOut && !overStock ? ` · ${formatKsh(product.price)} each` : ""}</small>
          <div class="quantity-control" aria-label="Quantity for ${escapeHtml(product.name)}">
            <button type="button" data-quantity="-1" data-sku="${escapeHtml(sku)}" aria-label="${quantity <= 1 ? "Remove one item" : "Decrease quantity"}">−</button>
            <span>${quantity}</span>
            <button type="button" data-quantity="1" data-sku="${escapeHtml(sku)}" aria-label="Increase quantity" ${quantity >= product.stock || !product.active ? "disabled" : ""}>+</button>
          </div>
        </div>
        <strong class="line-total">${formatKsh(product.price * quantity)}</strong>
      </article>`;
    }).join("");

    $("#summary-subtotal").textContent = formatKsh(subtotal);
    const qualifiesForFreeDelivery = subtotal >= FREE_DELIVERY_THRESHOLD;
    $("#summary-delivery").textContent = qualifiesForFreeDelivery ? "Free" : "Pending";
    $("#summary-total-label").textContent = qualifiesForFreeDelivery ? "Total" : "Subtotal";
    $("#summary-total").textContent = formatKsh(subtotal);
    $("#delivery-note").textContent = qualifiesForFreeDelivery
      ? "Your order qualifies for free delivery."
      : "Delivery fee will be confirmed by Volt before payment.";
    placeOrderButton.disabled = invalidLines.length > 0;
    placeOrderButton.title = invalidLines.length ? "Resolve unavailable or over-stock items before placing your order." : "";
    if (invalidLines.length) {
      showError("One or more items are unavailable or exceed current stock. Update your bag before placing the order.");
    } else {
      errorBox.hidden = true;
    }
  } catch (error) {
    form.hidden = true;
    emptyCart.hidden = true;
    placeOrderButton.disabled = true;
    showError(error.message);
  }
}

function updateCart(sku, change) {
  try {
    const cart = readCart();
    const line = cart.find((item) => item.sku === sku);
    if (!line) return;
    const nextQuantity = line.quantity + change;
    if (nextQuantity < 1) {
      const index = cart.indexOf(line);
      cart.splice(index, 1);
    } else {
      const state = readState();
      const product = state.products.find((item) => item.sku === sku);
      if (!product || !product.active || nextQuantity > product.stock) {
        showError(`Only ${product?.stock || 0} of this item are currently available.`);
        return;
      }
      line.quantity = nextQuantity;
    }
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    errorBox.hidden = true;
    render();
  } catch (error) {
    showError(error.message);
  }
}

function removeFromCart(sku) {
  try {
    const cart = readCart().filter((line) => line.sku !== sku);
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    errorBox.hidden = true;
    render();
  } catch (error) {
    showError(error.message);
  }
}

function pushMovement(state, product, change, reason) {
  state.movements.unshift({
    id: `m-${crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`,
    productId: product.id,
    change,
    reason,
    stockAfter: product.stock,
    createdAt: new Date().toISOString()
  });
}

function createOrder(event) {
  event.preventDefault();
  errorBox.hidden = true;
  if (!form.reportValidity()) return;

  let state;
  let cart;
  try {
    state = readState();
    cart = readCart();
  } catch (error) {
    showError(error.message);
    return;
  }
  if (!cart.length) {
    render();
    return;
  }

  const products = cart.map((line) => ({
    line,
    product: state.products.find((item) => item.sku === line.sku)
  }));
  const unavailable = products.find(({ line, product }) => !product || !product.active || product.stock < line.quantity);
  if (unavailable) {
    render();
    showError("Stock changed while you were checking out. Review your bag and try again.");
    return;
  }

  const createdAt = new Date().toISOString();
  const orderNumber = `VLT-${createdAt.slice(2, 10).replaceAll("-", "")}-${String(state.orders.length + 1).padStart(3, "0")}`;
  const items = products.map(({ line, product }) => ({
    productId: product.id,
    name: product.name,
    sku: product.sku,
    quantity: line.quantity,
    unitPrice: product.price,
    total: product.price * line.quantity
  }));
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const values = new FormData(form);
  const method = String(values.get("method") || "");
  const customer = String(values.get("customer") || "").trim();
  const phone = String(values.get("phone") || "").trim();
  const email = String(values.get("email") || "").trim();
  const street = String(values.get("address") || "").trim();
  const city = String(values.get("city") || "").trim();
  const county = String(values.get("county") || "").trim();
  if (!customer || !phone || !email || !street || !city || !county || !["M-Pesa", "Bank transfer"].includes(method)) {
    showError("Complete your name, contact, delivery address, and payment method before placing the order.");
    return;
  }
  const order = {
    id: `o-${crypto.randomUUID?.() || Date.now()}`,
    number: orderNumber,
    customer,
    contact: `${phone} · ${email}`,
    phone,
    email,
    address: {
      street,
      city,
      county,
      note: String(values.get("note")).trim()
    },
    productId: items[0].productId,
    quantity: items.reduce((sum, item) => sum + item.quantity, 0),
    unitPrice: items[0].unitPrice,
    items,
    subtotal,
    shipping: subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : null,
    total: subtotal,
    method,
    paymentStatus: "Pending",
    status: "Processing",
    stockReserved: true,
    createdAt
  };

  products.forEach(({ line, product }) => {
    product.stock -= line.quantity;
    pushMovement(state, product, -line.quantity, `Online order ${order.number}`);
  });
  state.orders.unshift(order);

  const previousState = localStorage.getItem(STORAGE_KEY);
  let stateSaved = false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    stateSaved = true;
    localStorage.setItem(CART_KEY, "[]");
  } catch (error) {
    if (stateSaved) {
      try {
        if (previousState === null) localStorage.removeItem(STORAGE_KEY);
        else localStorage.setItem(STORAGE_KEY, previousState);
      } catch (rollbackError) {
        showError(`Your order could not be finalized safely (${error.message}; recovery also failed: ${rollbackError.message}). Check the admin workspace before trying again.`);
        return;
      }
    }
    showError(`Could not save your order in this browser: ${error.message}. Your order was not confirmed; please try again.`);
    return;
  }
  history.replaceState({}, "", `${location.pathname}?complete=${encodeURIComponent(order.id)}`);
  showConfirmation(order);
}

function showConfirmation(order) {
  form.hidden = true;
  $(".checkout-notice").hidden = true;
  $(".checkout-title h1").textContent = "Order placed locally.";
  $(".checkout-title p:last-child").textContent = "Your items are reserved in this browser. This demo does not notify the store or take payment.";
  $(".checkout-stepper .step-current").classList.remove("step-current");
  $(".checkout-stepper > span:last-child").classList.add("step-current");
  $(".checkout-stepper > span:last-child i").textContent = "✓";
  const confirmation = $("#confirmation-panel");
  confirmation.innerHTML = `<div class="confirmation-check">✓</div>
    <p class="checkout-kicker">Thanks, ${escapeHtml(order.customer)}</p>
    <h2>Your upgrade is in motion.</h2>
    <p>This demo saved your order on this device. No payment was collected or notification sent; arrange payment and delivery directly with the store.</p>
    <div class="confirmation-number">${escapeHtml(order.number)}</div>
    <div class="confirmation-details">
      <span>${order.shipping === null ? "Subtotal before delivery" : "Order total"} <strong>${formatKsh(order.total)}</strong></span>
      <span>Payment method <strong>${escapeHtml(order.method)}</strong></span>
      <span>Delivery to <strong>${escapeHtml(order.address.city)}, ${escapeHtml(order.address.county)}</strong></span>
      <span>Status <strong>Awaiting payment confirmation</strong></span>
    </div>
    <a class="primary-button" href="index.html">Back to Volt <span>→</span></a>`;
  confirmation.hidden = false;
  confirmation.scrollIntoView({ behavior: "smooth", block: "center" });
}

summaryItems.addEventListener("click", (event) => {
  const quantityButton = event.target.closest("[data-quantity]");
  const removeButton = event.target.closest("[data-remove]");
  if (quantityButton) updateCart(quantityButton.dataset.sku, Number(quantityButton.dataset.quantity));
  if (removeButton) removeFromCart(removeButton.dataset.remove);
});

$$(".payment-option").forEach((option) => {
  $("input", option).addEventListener("change", () => {
    $$(".payment-option").forEach((item) => item.classList.toggle("selected", $("input", item).checked));
  });
});

form.addEventListener("submit", createOrder);
window.addEventListener("storage", (event) => {
  if (event.key === CART_KEY || event.key === STORAGE_KEY) render();
});

render();

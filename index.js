const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

const header = $(".header");
const bagLink = $$(".nav-actions a").find((link) => link.textContent.includes("Bag"));
let bagCount = 0;

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function syncLocalCatalog() {
  try {
    const saved = localStorage.getItem("volt-admin-state-v1");
    if (!saved) return;
    const catalog = JSON.parse(saved);
    if (catalog.version !== 1 || !Array.isArray(catalog.products)) return;
    const products = catalog.products.filter((product) => product.active);
    const grid = $(".product-grid");
    if (!grid) return;
    const format = (amount) => `KSh ${new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 }).format(Number(amount) || 0)}`;
    grid.innerHTML = products.map((product) => `<article class="product-card" data-category="${escapeHtml(product.category)}" data-stock="${Number(product.stock) || 0}">
      <div class="badge">${escapeHtml(product.badge || "Everyday essential")}</div>
      <button class="heart" aria-label="Favorite">♡</button>
      <div class="product-image"><img src="${escapeHtml(product.image || "assets/hero.jpg")}" alt="${escapeHtml(product.name)}"></div>
      <div class="rating">★★★★<b>★</b> <span>4.8</span></div>
      <h3>${escapeHtml(product.name)}</h3>
      <div class="spec">${escapeHtml(product.description || product.sku)}</div>
      <div class="price-row"><strong>${format(product.price)}</strong>${product.compareAt ? `<del>${format(product.compareAt)}</del>` : ""}<button ${Number(product.stock) > 0 ? "" : "disabled"} aria-label="Add ${escapeHtml(product.name)} to bag">${Number(product.stock) > 0 ? "+" : "×"}</button></div>
    </article>`).join("");
  } catch (error) {
    console.error("Could not load the locally managed catalog.", error);
  }
}

syncLocalCatalog();

// Keep the original proportions while making the header feel responsive in use.
let previousY = window.scrollY;
window.addEventListener("scroll", () => {
  const currentY = window.scrollY;
  if (currentY > 120) {
    header.classList.toggle("header-hidden", currentY > previousY);
  } else {
    header.classList.remove("header-hidden");
  }
  previousY = currentY;
}, { passive: true });

// Hero image follows the pointer subtly for a layered product editorial feel.
const hero = $(".hero");
const heroImage = $(".hero-image");
hero?.addEventListener("pointermove", (event) => {
  const rect = hero.getBoundingTargetRect?.() || hero.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width - 0.5;
  const y = (event.clientY - rect.top) / rect.height - 0.5;
  heroImage.style.transform = `scale(1.035) translate(${x * -8}px, ${y * -8}px)`;
});
hero?.addEventListener("pointerleave", () => {
  heroImage.style.transform = "scale(1) translate(0, 0)";
});

// Category and product filtering.
const filterButtons = $$(".filter-row button");
const productCards = $$(".product-card");
const categoryMap = {
  Refrigerators: "Refrigerators",
  TVs: "Televisions",
  iPhones: "iPhones",
  Laptops: "Laptops"
};

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    filterButtons.forEach((item) => item.classList.remove("active"));
    button.classList.add("active");

    const label = button.textContent.trim();
    productCards.forEach((card) => {
      const shouldShow = label === "All favorites" || categoryMap[label] === card.dataset.category;
      card.classList.toggle("card-hidden", !shouldShow);
      if (shouldShow) card.animate(
        [{ opacity: 0, transform: "translateY(12px) scale(.98)" }, { opacity: 1, transform: "none" }],
        { duration: 420, easing: "cubic-bezier(.2,.7,.2,1)" }
      );
    });
  });
});

// Favorites and bag interactions.
$$(".heart").forEach((heart) => {
  heart.addEventListener("click", () => {
    const isFavorite = heart.classList.toggle("is-favorite");
    heart.textContent = isFavorite ? "♥" : "♡";
    heart.animate(
      [{ transform: "scale(.7)" }, { transform: "scale(1.25)", offset: .55 }, { transform: "scale(1)" }],
      { duration: 340, easing: "ease-out" }
    );
  });
});

function showToast(message) {
  let toast = $(".toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "toast";
    document.body.append(toast);
  }
  toast.textContent = message;
  toast.classList.remove("toast-visible");
  void toast.offsetWidth;
  toast.classList.add("toast-visible");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("toast-visible"), 2200);
}

$$(".price-row button").forEach((button) => {
  button.addEventListener("click", () => {
    bagCount += 1;
    if (bagLink) bagLink.innerHTML = bagLink.innerHTML.replace(/Bag \(\d+\)/, `Bag (${bagCount})`);
    button.animate(
      [{ transform: "scale(1)" }, { transform: "scale(.82) rotate(8deg)" }, { transform: "scale(1)" }],
      { duration: 280, easing: "ease-out" }
    );
    const name = $("h3", button.closest(".product-card"))?.textContent || "Item";
    showToast(`${name} added to your bag`);
  });
});

// Make the fit controls feel selectable rather than purely decorative.
$$(".options button, .phone-options button, .capacity button").forEach((button) => {
  button.addEventListener("click", () => {
    const group = button.parentElement;
    $$("button", group).forEach((item) => item.classList.remove("selected"));
    button.classList.add("selected");
  });
});

$$(".find-card select").forEach((select) => {
  select.addEventListener("change", () => {
    select.classList.add("has-value");
  });
});

// Newsletter feedback.
const newsletterForm = $(".newsletter form");
newsletterForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("input", newsletterForm);
  if (!input.value.trim()) {
    input.focus();
    input.classList.add("input-error");
    setTimeout(() => input.classList.remove("input-error"), 800);
    return;
  }
  showToast("You're on the Volt list");
  newsletterForm.reset();
});

// Search shortcuts and live filtering of products.
const searchInput = $(".search input");
searchInput?.addEventListener("input", () => {
  const query = searchInput.value.trim().toLowerCase();
  productCards.forEach((card) => {
    const matches = card.textContent.toLowerCase().includes(query);
    card.classList.toggle("search-hidden", !matches);
  });
});

// Entrance and scroll-reveal motion.
$$(".category-card, .product-card, .find-card").forEach((element, index) => {
  element.style.setProperty("--reveal-delay", `${(index % 4) * 70}ms`);
});

const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("is-visible");
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.12, rootMargin: "0px 0px -30px" });

$$(".hero-copy, .hero-image, .category-card, .product-card, .find-card, .benefit-grid > div").forEach((element) => {
  revealObserver.observe(element);
});

// A cursor halo keeps the page feeling tactile on pointer devices.
const halo = document.createElement("div");
halo.className = "cursor-halo";
document.body.append(halo);

window.addEventListener("pointermove", (event) => {
  halo.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
}, { passive: true });

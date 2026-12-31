
(() => {
  "use strict";

  // =========================================================
  // НАСТРОЙКИ
  // =========================================================

  // API каталога Google Apps Script (только чтение товаров).
  const CATALOG_API_URL =
    "https://script.google.com/macros/s/AKfycbzXwBeSGbmqiS0AyfLUIhb35gQvVeiHiGnIuRz6astLS1ytioh9kiSu92V7nf6MUCWw6A/exec";

  // Cloudflare Worker для отправки заказов. Не заменять адресом каталога.
  const GOOGLE_SCRIPT_URL =
    "https://sfc-shop-orders.sfc-airsoft.workers.dev";

  // =========================================================
  // КАТЕГОРИИ И ПІДРОЗДІЛИ
  // =========================================================

  // Категорії та підкатегорії формуються тільки з товарів, отриманих з API.
  // C — категорія, D — підкатегорія. Не підміняємо назви таблиці старими кодами.
  const categories = new Map();

  // Порядок узгоджених розділів. Назви кнопок завжди надходять із C/D.
  // Нові назви, яких немає в списку, показуємо після відомих за абеткою.
  const CATEGORY_PREFERRED_ORDER = [
    ["Страйкбольна зброя (приводи)", [
      "Електропневматична (AEG)", ["Газова (GBB/GNB)", "Газова (GBB / GNB)"],
      ["Пружинна (Spring)", "Спрінгова (пружинна)", "Spring"], ["HPA", "ПВТ-системи (HPA)"]
    ]],
    ["Розхідники та живлення", [
      "Кульки", "Газ та балончики", ["Акумулятори/зарядні", "Акумулятори та зарядні пристрої"], "Піротехніка"
    ]],
    [["Магазини та обвіс", "Магазини та обвіс (зовнішній тюнінг)"], [
      "Магазини", "Приціли", "Тактичний обвіс"
    ]],
    ["Запчастини та внутрішній тюнінг", [
      ["Гірбокс", "Деталі гірбокса"], "Ствольна група", ["Мотори/корпуси", "Мотори та корпуси"]
    ]],
    ["Захист (безпека)", [
      ["Очі", "Захист очей"], ["Обличчя/голова", "Захист обличчя та голови"], ["Тіло", "Захист тіла"]
    ]],
    ["Тактичне спорядження", [
      "Розвантажувальні системи", "Підсумки", "Транспортування"
    ]],
    ["Форма, взуття та зв’язок", [
      "Одяг", "Взуття", ["Зв’язок/навігація", "Зв'язок та навігація"]
    ]],
    ["Знижки", []]
  ];

  // =========================================================
  // ЭЛЕМЕНТЫ СТРАНИЦЫ
  // =========================================================

  const productGrid = document.getElementById("product-grid");
  const emptyState = document.getElementById("shop-empty");

  const searchInput = document.getElementById("shop-search");
  const clearSearchButton = document.getElementById("clear-search");

  const categoryNav =
    document.getElementById("shop-categories");

  const subcategoriesBox =
    document.getElementById("shop-subcategories");

  const subcategoryList =
    document.getElementById("subcategory-list");

  const resultsTitle =
    document.getElementById("shop-results-title");

  const resultsCount =
    document.getElementById("shop-results-count");

  const sortSelect = document.getElementById("shop-sort");
  const resultsHeading = document.getElementById("shop-results-heading");
  const listNavigation = document.getElementById("shop-list-navigation");
  const listUpButton = document.getElementById("shop-list-up");
  const listDownButton = document.getElementById("shop-list-down");

  const productModal =
    document.getElementById("product-modal");

  const orderModal =
    document.getElementById("order-modal");

  const successModal =
    document.getElementById("success-modal");

  const galleryImage =
    document.getElementById("gallery-image");

  const galleryPrev =
    document.getElementById("gallery-prev");

  const galleryNext =
    document.getElementById("gallery-next");

  const galleryCounter =
    document.getElementById("gallery-counter");

  const galleryThumbs =
    document.getElementById("gallery-thumbs");

  const orderForm =
    document.getElementById("order-form");

  const orderPhone =
    document.getElementById("order-phone");

  const orderQuantity =
    document.getElementById("order-quantity");

  const orderError =
    document.getElementById("order-error");

  const submitOrderButton =
    document.getElementById("submit-order");

  // =========================================================
  // ПРОВЕРКА НАЛИЧИЯ НЕОБХОДИМЫХ ЭЛЕМЕНТОВ
  // =========================================================

  const requiredElements = [
    productGrid,
    emptyState,
    searchInput,
    clearSearchButton,
    categoryNav,
    subcategoriesBox,
    subcategoryList,
    resultsTitle,
    resultsCount,
    productModal,
    orderModal,
    successModal,
    galleryImage,
    galleryPrev,
    galleryNext,
    galleryCounter,
    galleryThumbs,
    orderForm,
    orderPhone,
    orderQuantity,
    orderError,
    submitOrderButton
  ];

  if (requiredElements.some(element => !element)) {
    console.error(
      "Shop initialization failed: не найдены обязательные элементы HTML."
    );
    return;
  }

  // =========================================================
  // СОСТОЯНИЕ
  // =========================================================

  let products = [];

  let selectedCategory = "all";
  let selectedSubcategory = "all";

  let currentProduct = null;
  let currentGalleryIndex = 0;
  let lastFocusedElement = null;

  // =========================================================
  // ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
  // =========================================================

  function formatPrice(price) {
    return new Intl.NumberFormat("uk-UA", {
      maximumFractionDigits: 0
    }).format(price) + " ₴";
  }

  function normalizeText(value) {
    return String(value || "")
      .toLocaleLowerCase("uk-UA")
      .replace(/[’‘`]/g, "'")
      .trim();
  }

  function getCategoryTitle(categoryId) {
    return categories.get(categoryId)?.title || "";
  }

  function getSubcategoryTitle(categoryId, subcategoryId) {
    return categories.get(categoryId)?.subcategories.get(subcategoryId) || "";
  }

  function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
      element.className = className;
    }

    if (text !== undefined) {
      element.textContent = text;
    }

    return element;
  }

  // =========================================================
  // ДИНАМІЧНА СТРУКТУРА КАТАЛОГУ З GOOGLE SHEETS
  // =========================================================

  function cleanCategoryLabel(value) {
    return String(value ?? "").replace(/\s+/g, " ").trim();
  }

  // Унікальні ключі групують лише однакові назви, незалежно від регістру,
  // зайвих пробілів та типу апострофа. Префікс захищає службовий ключ "all".
  function categoryKey(label) {
    return label ? "category:" + normalizeText(label) : "";
  }

  function subcategoryKey(label) {
    return label ? "subcategory:" + normalizeText(label) : "";
  }

  function preferredRank(label, preferred) {
    const normalized = normalizeText(cleanCategoryLabel(label));
    const rank = preferred.findIndex(group =>
      (Array.isArray(group) ? group : [group]).some(name =>
        normalizeText(cleanCategoryLabel(name)) === normalized
      )
    );
    return rank < 0 ? preferred.length : rank;
  }

  function sortedCategoryEntries(entries, labelOf, preferred = []) {
    return Array.from(entries).sort((a, b) => {
      const aLabel = labelOf(a);
      const bLabel = labelOf(b);
      return preferredRank(aLabel, preferred) - preferredRank(bLabel, preferred) ||
        aLabel.localeCompare(bLabel, "uk-UA", { sensitivity: "base" });
    });
  }

  function orderedCategoryEntries() {
    return sortedCategoryEntries(
      categories.entries(),
      entry => entry[1].title,
      CATEGORY_PREFERRED_ORDER.map(entry => entry[0])
    );
  }

  // Такий самий порядок розділів, як у навігації.
  // Усередині розділу — ціна за зростанням, незалежно від підрозділу.
  // Товари без категорії не приховуємо, а залишаємо наприкінці.
  function sortCatalogProducts(items) {
    const positions = new Map(
      orderedCategoryEntries().map(([id], index) => [id, index])
    );
    const unclassified = positions.size;
    return Array.from(items).sort((a, b) =>
      (positions.get(a.category) ?? unclassified) -
      (positions.get(b.category) ?? unclassified) ||
      a.price - b.price
    );
  }

  function preferredSubcategories(categoryId) {
    const group = CATEGORY_PREFERRED_ORDER.find(([labels]) =>
      (Array.isArray(labels) ? labels : [labels]).some(label =>
        categoryKey(label) === categoryId
      )
    );
    return group ? group[1] : [];
  }

  function rebuildCategories() {
    categories.clear();

    products.forEach(product => {
      if (!product.category) return;

      if (!categories.has(product.category)) {
        categories.set(product.category, {
          title: product.categoryTitle,
          subcategories: new Map()
        });
      }

      const subcategories = categories.get(product.category).subcategories;
      if (product.subcategory && !subcategories.has(product.subcategory)) {
        subcategories.set(product.subcategory, product.subcategoryTitle);
      }
    });

    if (selectedCategory !== "all" && !categories.has(selectedCategory)) {
      selectedCategory = "all";
      selectedSubcategory = "all";
    }

    if (selectedSubcategory !== "all" &&
        !categories.get(selectedCategory)?.subcategories.has(selectedSubcategory)) {
      selectedSubcategory = "all";
    }

    renderCategories();
    renderSubcategories();
  }

  function renderCategories() {
    categoryNav.replaceChildren();

    function appendButton(id, title, isDiscount = false) {
      const button = createElement(
        "button",
        "category-button" + (isDiscount ? " category-button--discount" : ""),
        title
      );
      button.type = "button";
      button.dataset.category = id;
      categoryNav.append(button);
    }

    appendButton("all", "Усі товари");

    orderedCategoryEntries()
      .forEach(([id, category]) => {
        appendButton(id, category.title, normalizeText(category.title) === "знижки");
      });

    updateCategoryActiveState();
  }

  function updateCategoryActiveState() {
    categoryNav.querySelectorAll(".category-button").forEach(button => {
      const active = button.dataset.category === selectedCategory;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function normalizeApiImages(value, mainImage) {
    const source = [];

    if (Array.isArray(value)) {
      value.forEach(item => {
        if (item != null) source.push(...String(item).split(/[;\n\r,]+/));
      });
    } else if (value != null) {
      source.push(...String(value).split(/[;\n\r,]+/));
    }

    if (mainImage) source.unshift(String(mainImage));

    return [...new Set(source.map(url => url.trim()).filter(Boolean))];
  }

  // =========================================================
  // ЗОБРАЖЕННЯ: Google Drive та звичайні URL
  // =========================================================

  function productImageCandidates(value, width) {
    const source = String(value || "").trim();
    if (!source) return [];

    let url;
    try {
      url = new URL(source);
    } catch (_) {
      return [source];
    }

    if (url.protocol !== "https:" ||
        !["drive.google.com", "drive.usercontent.google.com"].includes(url.hostname)) {
      return [source];
    }

    const filePath = url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)(?:\/|$)/);
    const knownEndpoint = /^\/(?:uc|thumbnail|open|download)\/?$/.test(url.pathname);
    const id = filePath ? filePath[1] : knownEndpoint ? url.searchParams.get("id") : "";
    if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return [source];

    const resourceKey = url.searchParams.get("resourcekey");
    const keyParam = resourceKey ? "&resourcekey=" + encodeURIComponent(resourceKey) : "";
    const fileID = encodeURIComponent(id);
    const thumbnail = "https://drive.google.com/thumbnail?id=" + fileID +
      "&sz=w" + width + keyParam;
    const original = "https://drive.google.com/uc?export=view&id=" + fileID + keyParam;
    // /file/d/.../view and /open return HTML, not an image.
    const originalIsImageEndpoint = /^\/(?:uc|thumbnail|download)\/?$/.test(url.pathname);
    return [...new Set([thumbnail, original, ...(originalIsImageEndpoint ? [source] : [])])];
  }

  function setCatalogImage(image, source, width, onUnavailable) {
    const candidates = productImageCandidates(source, width);
    let index = 0;
    image.onerror = null;
    image.referrerPolicy = "no-referrer";

    function unavailable() {
      image.onerror = null;
      image.removeAttribute("src");
      if (onUnavailable) onUnavailable();
    }

    if (!candidates.length) {
      unavailable();
      return;
    }

    image.onerror = () => {
      index++;
      if (index < candidates.length) image.src = candidates[index];
      else unavailable();
    };
    image.src = candidates[0];
  }

  // =========================================================
  // ЗОБРАЖЕННЯ СПИСКУ: завантаження поряд із видимою областю,
  // обмеження одночасних запитів і відновлення після помилок.
  // Галерея товару продовжує використовувати setCatalogImage.
  // =========================================================

  function cardImageCandidates(product) {
    const ownImages = [...new Set([product.image, ...(product.images || [])].filter(Boolean))];
    if (!ownImages.length) return [];

    const first = productImageCandidates(ownImages[0], 640);
    const gallery = productImageCandidates(ownImages[0], 1600);
    // Спочатку основне фото, потім той самий URL формату галереї та
    // оригінал. Якщо всі варіанти недоступні — ще одне фото цього товару.
    const alternative = ownImages[1]
      ? productImageCandidates(ownImages[1], 640).slice(0, 1)
      : [];
    return [...new Set([first[0], gallery[0], ...first.slice(1), ...alternative].filter(Boolean))];
  }

  function createCardImageLoader() {
    const records = new Map();
    const waiting = new Set();
    const active = new Set();
    const margin = 240;
    let scanFrame = null;

    function eligible(job) {
      return job.near && !job.active && !job.retryTimer && !job.finished;
    }

    function enqueue(job) {
      if (eligible(job)) waiting.add(job);
    }

    function setNear(job, near) {
      job.near = near;
      if (near) enqueue(job);
      else waiting.delete(job);
    }

    function finish(job, success) {
      job.finished = true;
      waiting.delete(job);
      observer?.unobserve(job.card);
      records.delete(job.card);
      if (success) {
        job.imageBox.classList.remove("product-card__image--missing");
      } else {
        job.image.removeAttribute("src");
        job.imageBox.classList.add("product-card__image--missing");
      }
    }

    function pump() {
      // Не перевантажуємо Google Drive та мобільний браузер паралельними
      // завантаженнями великого каталогу.
      const limit = window.matchMedia("(max-width: 767px)").matches ? 3 : 6;
      while (active.size < limit && waiting.size) {
        const job = waiting.values().next().value;
        waiting.delete(job);
        if (eligible(job)) startAttempt(job);
      }
    }

    function startAttempt(job) {
      const { image } = job;
      job.active = true;
      active.add(job);
      const token = ++job.token;

      function settled(ok) {
        if (!job.active || job.token !== token) return;
        clearTimeout(job.timeout);
        job.timeout = null;
        image.onload = null;
        image.onerror = null;
        job.active = false;
        active.delete(job);

        if (ok) {
          finish(job, true);
        } else {
          image.removeAttribute("src");
          job.index++;
          let delay = 350;

          if (job.index >= job.urls.length) {
            if (job.retried) {
              finish(job, false);
              pump();
              return;
            }
            // Одна додаткова спроба після паузи, навіть коли всі URL
            // тимчасово помилкові. Без нескінченних повторів.
            job.retried = true;
            job.urls = [job.urls[0]];
            job.index = 0;
            delay = 1500;
          }

          // Поки чекаємо, слот доступний іншому видимому товару.
          job.retryTimer = window.setTimeout(() => {
            job.retryTimer = null;
            enqueue(job);
            pump();
          }, delay);
        }

        pump();
      }

      image.onload = () => settled(image.naturalWidth > 0);
      image.onerror = () => settled(false);
      job.timeout = window.setTimeout(() => settled(false), 15000);
      image.src = job.urls[job.index];
    }

    const observer = typeof IntersectionObserver === "function"
      ? new IntersectionObserver(entries => {
        for (const entry of entries) {
          const job = records.get(entry.target);
          if (job) setNear(job, entry.isIntersecting);
        }
        pump();
      }, { root: null, rootMargin: margin + "px 0px", threshold: 0 })
      : null;

    // Резерв для браузерів без IntersectionObserver: та сама черга,
    // але видимість перевіряємо під час прокручування та зміни розміру.
    function scheduleScan() {
      if (observer || scanFrame !== null) return;
      scanFrame = window.requestAnimationFrame(() => {
        scanFrame = null;
        const height = document.documentElement.clientHeight || window.innerHeight;
        const width = document.documentElement.clientWidth || window.innerWidth;
        for (const job of records.values()) {
          const rect = job.card.getBoundingClientRect();
          setNear(job, rect.bottom >= -margin && rect.top <= height + margin &&
            rect.right > 0 && rect.left < width && rect.width > 0 && rect.height > 0);
        }
        pump();
      });
    }

    if (!observer) {
      window.addEventListener("scroll", scheduleScan, { passive: true, capture: true });
      window.addEventListener("resize", scheduleScan, { passive: true });
    }

    function register(card, image, imageBox, product) {
      const urls = cardImageCandidates(product);
      if (!urls.length) {
        imageBox.classList.add("product-card__image--missing");
        return;
      }
      // Власна лінива черга: src призначаємо лише біля видимої області.
      // Не ставимо loading=lazy разом із чергою, щоб браузер не затримав
      // зайнятий слот до прокручування наступного екрана.
      image.loading = "eager";
      image.decoding = "async";
      image.referrerPolicy = "no-referrer";
      const job = { card, image, imageBox, urls, index: 0, token: 0, near: false,
        active: false, finished: false, retried: false, retryTimer: null, timeout: null };
      records.set(card, job);
      if (observer) observer.observe(card);
      else scheduleScan();
    }

    function reset() {
      // При пошуку, фільтруванні або сортуванні зупиняємо стару чергу,
      // щоб невидимі картки не заважали завантаженню нового списку.
      observer?.disconnect();
      for (const job of records.values()) {
        job.token++;
        job.finished = true;
        clearTimeout(job.timeout);
        clearTimeout(job.retryTimer);
        job.image.onload = null;
        job.image.onerror = null;
        if (job.active) job.image.removeAttribute("src");
        job.active = false;
      }
      records.clear();
      waiting.clear();
      active.clear();
    }

    return { register, reset, refresh: scheduleScan };
  }

  const cardImageLoader = createCardImageLoader();

  // =========================================================
  // ЗАГРУЗКА ТОВАРОВ ИЗ GOOGLE SHEETS API
  // =========================================================

  function mapApiProduct(item, index) {
    const categoryTitle = cleanCategoryLabel(item.category);
    // Підкатегорія має сенс лише в межах явно зазначеної категорії.
    // Товар без категорії не приховується: доступний у «Усі товари» та пошуку.
    const subcategoryTitle = categoryTitle
      ? cleanCategoryLabel(item.subcategory)
      : "";
    const category = categoryKey(categoryTitle);
    const subcategory = subcategoryKey(subcategoryTitle);

    const images = normalizeApiImages(item.images, item.image);
    const image = String(item.image || "").trim() || images[0] || "";

    return {
      id: item.article || index,
      name: String(item.name || "Товар без назви").trim(),
      description: String(item.description || "").trim(),
      category,
      subcategory,
      categoryTitle,
      subcategoryTitle,
      keywords: String(item.keywords || "").trim(),
      article: String(item.article || "").trim(),
      price: Number(item.price) || 0,
      quantity: Number(item.quantity) || 0,
      images,
      image,
      sortOrder: Number(item.sortOrder) || index
    };
  }

  async function loadProducts() {
    productGrid.hidden = true;
    emptyState.hidden = true;
    resultsTitle.textContent = "Завантаження товарів...";
    resultsCount.textContent = "";

    try {
      const response = await fetch(CATALOG_API_URL, {
        method: "GET",
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error(`Помилка завантаження каталогу: HTTP ${response.status}`);
      }

      const data = await response.json();

      if (!data || data.success !== true || !Array.isArray(data.products)) {
        throw new Error("API каталогу повернув дані у невідомому форматі.");
      }

      products = data.products
        .map(mapApiProduct)
        .filter(product => product.name && product.price > 0);

      rebuildCategories();
      products = sortCatalogProducts(products);
      renderProducts();

      console.info(
        `Каталог SFC завантажено: ${products.length} товар(ів).`,
        data.updatedAt ? `Оновлено: ${data.updatedAt}` : ""
      );

    } catch (error) {
      console.error("Помилка завантаження каталогу SFC:", error);
      products = [];
      rebuildCategories();
      renderProducts();

      const message = emptyState.querySelector("p");
      if (message) {
        message.textContent =
          "Не вдалося завантажити каталог. Перевірте з'єднання та спробуйте оновити сторінку.";
      }
      resultsTitle.textContent = "Помилка завантаження";
      resultsCount.textContent = "";
    }
  }

  // =========================================================
  // ПОДРАЗДЕЛЫ
  // =========================================================

  function renderSubcategories() {
    subcategoryList.replaceChildren();

    if (
      selectedCategory === "all" ||
      !categories.has(selectedCategory) ||
      categories.get(selectedCategory).subcategories.size === 0
    ) {
      subcategoriesBox.hidden = true;
      return;
    }

    subcategoriesBox.hidden = false;

    const allButton = createElement(
      "button",
      "subcategory-button is-active",
      "Усі підрозділи"
    );

    allButton.type = "button";
    allButton.dataset.subcategory = "all";

    subcategoryList.append(allButton);

    sortedCategoryEntries(
      categories.get(selectedCategory).subcategories.entries(),
      entry => entry[1],
      preferredSubcategories(selectedCategory)
    ).forEach(([id, title]) => {
      const button = createElement(
        "button",
        "subcategory-button",
        title
      );

      button.type = "button";
      button.dataset.subcategory = id;

      subcategoryList.append(button);
    });
    updateSubcategoryActiveState();
  }

  function updateSubcategoryActiveState() {
    subcategoryList
      .querySelectorAll(".subcategory-button")
      .forEach(button => {
        const active = button.dataset.subcategory === selectedSubcategory;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      });
  }

  // =========================================================
  // ФИЛЬТРАЦИЯ И ПОИСК
  // =========================================================

  function sortVisibleProducts(items, mode) {
    // items уже відфільтровані; основний масив products не змінюємо.
    const compareName = (a, b) =>
      a.name.localeCompare(b.name, "uk-UA", { sensitivity: "base", numeric: true });

    switch (mode) {
      case "price-asc":
        return items.sort((a, b) => a.price - b.price);
      case "price-desc":
        return items.sort((a, b) => b.price - a.price);
      case "name-asc":
        return items.sort(compareName);
      case "name-desc":
        return items.sort((a, b) => compareName(b, a));
      default:
        // Стандартний порядок: розділи, всередині — ціна за зростанням.
        // Він установлений після завантаження каталогу та збережений фільтром.
        return items;
    }
  }

  function getFilteredProducts() {
    const query = normalizeText(searchInput.value);

    const searchWords = query
      .split(/\s+/)
      .filter(Boolean);

    const filtered = products
      .filter(product => {
        if (
          selectedCategory !== "all" &&
          product.category !== selectedCategory
        ) {
          return false;
        }

        if (
          selectedSubcategory !== "all" &&
          product.subcategory !== selectedSubcategory
        ) {
          return false;
        }

        if (searchWords.length) {
          const searchText = normalizeText([
            product.name,
            product.article,
            product.keywords,
            product.description,
            getCategoryTitle(product.category),
            getSubcategoryTitle(
              product.category,
              product.subcategory
            )
          ].join(" "));

          return searchWords.every(word =>
            searchText.includes(word)
          );
        }

        return true;
      });

    return sortVisibleProducts(filtered, sortSelect?.value || "category-price");
  }

  // =========================================================
  // ОТОБРАЖЕНИЕ ТОВАРОВ
  // =========================================================

  function renderProducts() {
    const visibleProducts = getFilteredProducts();

    cardImageLoader.reset();
    productGrid.replaceChildren();

    visibleProducts.forEach(product => {
      const card = createElement("article", "product-card");

      card.tabIndex = 0;
      card.setAttribute("role", "button");

      card.setAttribute(
        "aria-label",
        `Переглянути товар: ${product.name}`
      );

      const imageBox = createElement(
        "div",
        "product-card__image"
      );

      const image = document.createElement("img");

      image.alt = product.name;

      imageBox.append(image);

      const content = createElement(
        "div",
        "product-card__content"
      );

      const article = createElement(
        "div",
        "product-card__article",
        product.article
          ? `Артикул: ${product.article}`
          : ""
      );

      const name = createElement(
        "h3",
        "product-card__name",
        product.name
      );

      const bottom = createElement(
        "div",
        "product-card__bottom"
      );

      const price = createElement(
        "div",
        "product-card__price",
        formatPrice(product.price)
      );

      const more = createElement(
        "span",
        "product-card__more",
        "Детальніше ↗"
      );

      bottom.append(price, more);
      content.append(article, name, bottom);

      card.append(imageBox, content);

      card.addEventListener("click", () => {
        openProduct(product);
      });

      card.addEventListener("keydown", event => {
        if (
          event.key === "Enter" ||
          event.key === " "
        ) {
          event.preventDefault();
          openProduct(product);
        }
      });

      productGrid.append(card);
      cardImageLoader.register(card, image, imageBox, product);
    });

    emptyState.hidden = visibleProducts.length !== 0;
    productGrid.hidden = visibleProducts.length === 0;
    cardImageLoader.refresh();
    if (sortSelect) sortSelect.disabled = visibleProducts.length === 0;
    if (listNavigation) listNavigation.hidden = visibleProducts.length === 0;
    scheduleListInsetsUpdate();

    resultsCount.textContent =
      `Знайдено: ${visibleProducts.length}`;

    if (selectedCategory === "all") {
      resultsTitle.textContent = "Усі товари";
    } else {
      resultsTitle.textContent =
        getCategoryTitle(selectedCategory);

      if (selectedSubcategory !== "all") {
        resultsTitle.textContent +=
          " / " +
          getSubcategoryTitle(
            selectedCategory,
            selectedSubcategory
          );
      }
    }

    if (searchInput.value.trim()) {
      resultsTitle.textContent = "Результати пошуку";
    }

    clearSearchButton.hidden = !searchInput.value;
  }

  // =========================================================
  // СОРТУВАННЯ ТА ПЕРЕМІЩЕННЯ ПО СПИСКУ
  // =========================================================

  sortSelect?.addEventListener("change", renderProducts);

  const shopHeader = document.querySelector(".shop-page .site-header");
  const shopFooter = document.querySelector(".shop-page .site-footer");
  let listInsetsFrame = null;

  function updateListInsets() {
    listInsetsFrame = null;
    if (!listNavigation) return;

    const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
    const footerRect = shopFooter?.getBoundingClientRect();
    // Плаваючі кнопки завжди вище видимого футера, у т.ч. на мобільних.
    const footerOffset = footerRect && footerRect.top < viewportHeight &&
      footerRect.bottom >= viewportHeight - 4
      ? Math.ceil(Math.max(0, viewportHeight - Math.max(0, footerRect.top)))
      : 0;

    const headerRect = shopHeader?.getBoundingClientRect();
    const headerPosition = shopHeader ? window.getComputedStyle(shopHeader).position : "";
    const headerOffset = headerRect &&
      (headerPosition === "fixed" || headerPosition === "sticky") &&
      headerRect.top <= 4 && headerRect.bottom > 0
      ? Math.ceil(headerRect.bottom)
      : 0;

    document.documentElement.style.setProperty("--sfc-shop-footer-offset", footerOffset + "px");
    document.documentElement.style.setProperty("--sfc-shop-header-offset", headerOffset + "px");
  }

  function scheduleListInsetsUpdate() {
    if (!listNavigation || listInsetsFrame !== null) return;
    listInsetsFrame = window.requestAnimationFrame(updateListInsets);
  }

  function scrollProductList(toEnd) {
    if (productGrid.hidden || !productGrid.firstElementChild) return;
    updateListInsets();
    const target = toEnd ? productGrid.lastElementChild : (resultsHeading || productGrid);
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto" : "smooth";
    // scrollIntoView підтримує як прокручування сторінки, так і вкладеної області.
    target?.scrollIntoView({ block: toEnd ? "end" : "start", inline: "nearest", behavior });
  }

  listUpButton?.addEventListener("click", () => scrollProductList(false));
  listDownButton?.addEventListener("click", () => scrollProductList(true));

  if (listNavigation) {
    window.addEventListener("resize", scheduleListInsetsUpdate, { passive: true });
    window.addEventListener("scroll", scheduleListInsetsUpdate, { passive: true, capture: true });
    if (typeof ResizeObserver === "function") {
      const listInsetsObserver = new ResizeObserver(scheduleListInsetsUpdate);
      if (shopHeader) listInsetsObserver.observe(shopHeader);
      if (shopFooter) listInsetsObserver.observe(shopFooter);
    }
    scheduleListInsetsUpdate();
  }

  // =========================================================
  // ВЫБОР ОСНОВНОГО РАЗДЕЛА
  // =========================================================

  categoryNav.addEventListener("click", event => {
    const button = event.target.closest(".category-button[data-category]");
    if (!button || !categoryNav.contains(button)) return;

    const category = button.dataset.category;
    if (category !== "all" && !categories.has(category)) return;

    selectedCategory = category === selectedCategory && category !== "all"
      ? "all"
      : category;
    selectedSubcategory = "all";

    updateCategoryActiveState();
    renderSubcategories();
    renderProducts();
  });

  // =========================================================
  // ВЫБОР ПОДРАЗДЕЛА
  // =========================================================

  subcategoryList.addEventListener("click", event => {
    const button = event.target.closest(
      "[data-subcategory]"
    );

    if (!button) return;

    selectedSubcategory = button.dataset.subcategory;

    updateSubcategoryActiveState();
    renderProducts();
  });

  // =========================================================
  // ПОИСК
  // =========================================================

  searchInput.addEventListener(
    "input",
    renderProducts
  );

  clearSearchButton.addEventListener("click", () => {
    searchInput.value = "";

    renderProducts();
    searchInput.focus();
  });

  const resetFiltersButton =
    document.getElementById("reset-filters");

  if (resetFiltersButton) {
    resetFiltersButton.addEventListener("click", () => {
      selectedCategory = "all";
      selectedSubcategory = "all";

      searchInput.value = "";

      updateCategoryActiveState();

      renderSubcategories();
      renderProducts();
    });
  }

  // =========================================================
  // ОТКРЫТИЕ КАРТОЧКИ ТОВАРА
  // =========================================================

  function openProduct(product) {
    currentProduct = product;
    currentGalleryIndex = 0;

    lastFocusedElement = document.activeElement;

    document.getElementById(
      "modal-product-category"
    ).textContent =
      getCategoryTitle(product.category) +
      (
        product.subcategory
          ? " / " +
            getSubcategoryTitle(
              product.category,
              product.subcategory
            )
          : ""
      );

    document.getElementById(
      "modal-product-name"
    ).textContent = product.name;

    document.getElementById(
      "modal-product-article"
    ).textContent = product.article || "—";

    document.getElementById(
      "modal-product-price"
    ).textContent = formatPrice(product.price);

    document.getElementById(
      "modal-product-description"
    ).textContent =
      product.description ||
      "Опис товару буде додано найближчим часом.";

    renderGallery();

    productModal.hidden = false;

    document.body.classList.add("shop-modal-open");

    productModal
      .querySelector(".shop-modal__close")
      ?.focus();
  }

  function closeProduct() {
    productModal.hidden = true;

    if (orderModal.hidden && successModal.hidden) {
      document.body.classList.remove(
        "shop-modal-open"
      );
    }

    if (lastFocusedElement) {
      lastFocusedElement.focus();
    }
  }

  document
    .querySelectorAll("[data-close-product]")
    .forEach(button => {
      button.addEventListener("click", closeProduct);
    });

  // =========================================================
  // КАРУСЕЛЬ ФОТОГРАФИЙ
  // =========================================================

  function renderGallery() {
    const images = currentProduct?.images || [];

    galleryThumbs.replaceChildren();

    if (!images.length) {
      galleryImage.onerror = null;
      galleryImage.removeAttribute("src");

      galleryImage.alt =
        "Фото товару відсутнє";

      galleryCounter.textContent =
        "Фото відсутнє";

      galleryPrev.hidden = true;
      galleryNext.hidden = true;

      return;
    }

    if (currentGalleryIndex >= images.length) {
      currentGalleryIndex = 0;
    }

    galleryImage.alt = currentProduct.name;
    setCatalogImage(galleryImage, images[currentGalleryIndex], 1600, () => {
      galleryImage.alt = "Фото товару недоступне";
    });

    galleryCounter.textContent =
      `${currentGalleryIndex + 1} / ${images.length}`;

    galleryPrev.hidden = images.length < 2;
    galleryNext.hidden = images.length < 2;

    images.forEach((src, index) => {
      const button = createElement(
        "button",
        "gallery-thumb"
      );

      button.type = "button";

      button.classList.toggle(
        "is-active",
        index === currentGalleryIndex
      );

      button.setAttribute(
        "aria-label",
        `Фото ${index + 1}`
      );

      const image = document.createElement("img");

      image.alt = "";
      image.loading = "lazy";
      setCatalogImage(image, src, 200, () => {
        image.alt = "Фото недоступне";
      });

      button.append(image);

      button.addEventListener("click", () => {
        currentGalleryIndex = index;
        renderGallery();
      });

      galleryThumbs.append(button);
    });
  }

  function changeGallery(direction) {
    const images = currentProduct?.images || [];

    if (images.length < 2) return;

    currentGalleryIndex =
      (
        currentGalleryIndex +
        direction +
        images.length
      ) % images.length;

    renderGallery();
  }

  galleryPrev.addEventListener(
    "click",
    () => changeGallery(-1)
  );

  galleryNext.addEventListener(
    "click",
    () => changeGallery(1)
  );

  // =========================================================
  // ОТКРЫТИЕ ФОРМЫ ЗАКАЗА
  // =========================================================

  document
    .getElementById("open-order")
    .addEventListener("click", () => {

      if (!currentProduct) return;

      document.getElementById(
        "order-product-name"
      ).textContent = currentProduct.name;

      document.getElementById(
        "order-product-price"
      ).textContent = formatPrice(currentProduct.price);

      orderQuantity.value = "1";
      orderPhone.value = "";

      orderError.hidden = true;

      productModal.hidden = true;
      orderModal.hidden = false;

      document.body.classList.add(
        "shop-modal-open"
      );

      orderPhone.focus();
    });

  function closeOrder() {
    orderModal.hidden = true;

    if (productModal.hidden && successModal.hidden) {
      document.body.classList.remove(
        "shop-modal-open"
      );
    }
  }

  document
    .querySelectorAll("[data-close-order]")
    .forEach(button => {
      button.addEventListener("click", closeOrder);
    });

  // =========================================================
  // ОТПРАВКА ЗАКАЗА ЧЕРЕЗ CLOUDFLARE WORKER
  // =========================================================

  orderForm.addEventListener(
    "submit",
    async event => {

      event.preventDefault();

      if (!currentProduct) return;

      if (!orderForm.reportValidity()) return;

      const phone = orderPhone.value.trim();
      const quantity = Number(orderQuantity.value);

      if (
        !phone ||
        !/^[+0-9()\s-]{9,20}$/.test(phone) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 100
      ) {
        orderError.textContent =
          "Перевірте номер телефону та кількість товару.";

        orderError.hidden = false;

        return;
      }

      const honeypot =
        document.getElementById("order-website")?.value || "";

      const order = {
        phone: phone,
        article: currentProduct.article,
        name: currentProduct.name,
        price: currentProduct.price,
        quantity: quantity,
        website: honeypot
      };

      submitOrderButton.disabled = true;

      submitOrderButton.textContent =
        "НАДСИЛАННЯ...";

      orderError.hidden = true;

      try {

        const response = await fetch(
          GOOGLE_SCRIPT_URL,
          {
            method: "POST",

            headers: {
              "Content-Type": "application/json"
            },

            body: JSON.stringify(order)
          }
        );

        let result;

        try {
          result = await response.json();
        } catch {
          throw new Error(
            "Сервер повернув некоректну відповідь."
          );
        }

        if (
          !response.ok ||
          !result ||
          result.success !== true
        ) {
          throw new Error(
            result?.message ||
            "Не вдалося підтвердити запис замовлення."
          );
        }

        // Успех показываем только после подтверждения Worker.
        closeOrder();

        successModal.hidden = false;

        document.body.classList.add(
          "shop-modal-open"
        );

        document.getElementById(
          "close-success"
        ).focus();

        orderForm.reset();

      } catch (error) {

        console.error(
          "Помилка надсилання замовлення:",
          error
        );

        orderError.textContent =
          "Не вдалося підтвердити запис замовлення. Перевірте з'єднання та спробуйте ще раз. Якщо кошти або замовлення вже були підтверджені менеджером, не надсилайте повторно.";

        orderError.hidden = false;

      } finally {

        submitOrderButton.disabled = false;

        submitOrderButton.textContent =
          "ЗАМОВИТИ";
      }
    }
  );

  // =========================================================
  // ЗАКРЫТИЕ УВЕДОМЛЕНИЯ ОБ УСПЕХЕ
  // =========================================================

  document
    .getElementById("close-success")
    .addEventListener("click", () => {

      successModal.hidden = true;

      document.body.classList.remove(
        "shop-modal-open"
      );
    });

  // =========================================================
  // ЗАКРЫТИЕ МОДАЛЬНЫХ ОКОН КЛАВИШЕЙ ESC
  // =========================================================

  document.addEventListener("keydown", event => {

    if (event.key !== "Escape") return;

    if (!successModal.hidden) {

      successModal.hidden = true;

      document.body.classList.remove(
        "shop-modal-open"
      );

    } else if (!orderModal.hidden) {

      closeOrder();

    } else if (!productModal.hidden) {

      closeProduct();
    }
  });

  // =========================================================
  // МЕНЮ САЙТА
  // =========================================================

  const menu = document.querySelector(".menu");

  const menuButton =
    document.querySelector(".menu-button");

  const menuPanel =
    document.getElementById("site-menu");

  if (menu && menuButton && menuPanel) {

    function closeMenu() {
      menuPanel.hidden = true;

      menu.classList.remove("is-open");

      menuButton.setAttribute(
        "aria-expanded",
        "false"
      );

      menuButton.setAttribute(
        "aria-label",
        "Відкрити меню"
      );
    }

    function openMenu() {
      menuPanel.hidden = false;

      menu.classList.add("is-open");

      menuButton.setAttribute(
        "aria-expanded",
        "true"
      );

      menuButton.setAttribute(
        "aria-label",
        "Закрити меню"
      );
    }

    closeMenu();

    menuButton.addEventListener(
      "click",
      event => {

        event.stopPropagation();

        if (menuPanel.hidden) {
          openMenu();
        } else {
          closeMenu();
        }
      }
    );

    document.addEventListener(
      "click",
      event => {

        if (!menu.contains(event.target)) {
          closeMenu();
        }
      }
    );

    menuPanel
      .querySelectorAll("a")
      .forEach(link => {
        link.addEventListener(
          "click",
          closeMenu
        );
      });
  }

  // =========================================================
  // ИНИЦИАЛИЗАЦИЯ
  // =========================================================

  loadProducts();

})();

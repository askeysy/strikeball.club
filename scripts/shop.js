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

  const categories = {
    weapons: {
      title: "Страйкбольна зброя (приводи)",
      subcategories: {
        aeg: "Електропневматична (AEG)",
        gas: "Газова (GBB / GNB)",
        spring: "Спрінгова (пружинна)",
        hpa: "ПВТ-системи (HPA)"
      }
    },

    consumables: {
      title: "Розхідники та живлення",
      subcategories: {
        bb: "Кульки",
        gas: "Газ та балончики",
        batteries: "Акумулятори та зарядні пристрої",
        pyrotechnics: "Піротехніка"
      }
    },

    accessories: {
      title: "Магазини та обвіс (зовнішній тюнінг)",
      subcategories: {
        magazines: "Магазини",
        sights: "Приціли",
        tacticalAccessories: "Тактичний обвіс"
      }
    },

    parts: {
      title: "Запчастини та внутрішній тюнінг",
      subcategories: {
        gearbox: "Деталі гірбокса",
        barrelGroup: "Ствольна група",
        motors: "Мотори та корпуси"
      }
    },

    protection: {
      title: "Захист (безпека)",
      subcategories: {
        eye: "Захист очей",
        face: "Захист обличчя та голови",
        body: "Захист тіла"
      }
    },

    tactical: {
      title: "Тактичне спорядження",
      subcategories: {
        loadBearing: "Розвантажувальні системи",
        pouches: "Підсумки",
        transport: "Транспортування"
      }
    },

    clothing: {
      title: "Форма, взуття та зв'язок",
      subcategories: {
        clothes: "Одяг",
        footwear: "Взуття",
        communication: "Зв'язок та навігація"
      }
    },

    discounts: {
      title: "Знижки",
      subcategories: {}
    }
  };

  // =========================================================
  // ЭЛЕМЕНТЫ СТРАНИЦЫ
  // =========================================================

  const productGrid = document.getElementById("product-grid");
  const emptyState = document.getElementById("shop-empty");

  const searchInput = document.getElementById("shop-search");
  const clearSearchButton = document.getElementById("clear-search");

  const categoryButtons =
    document.querySelectorAll("[data-category]");

  const subcategoriesBox =
    document.getElementById("shop-subcategories");

  const subcategoryList =
    document.getElementById("subcategory-list");

  const resultsTitle =
    document.getElementById("shop-results-title");

  const resultsCount =
    document.getElementById("shop-results-count");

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
    return categories[categoryId]?.title || categoryId;
  }

  function getSubcategoryTitle(categoryId, subcategoryId) {
    return categories[categoryId]?.subcategories?.[subcategoryId]
      || subcategoryId;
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
  // СОПОСТАВЛЕНИЕ КАТЕГОРИЙ GOOGLE SHEETS С КОДАМИ МАГАЗИНА
  // =========================================================

  function categoryAliases() {
    return {
      weapons: [
        "зброя", "страйкбольна зброя", "приводи", "привод",
        "оружие", "страйкбольное оружие", "реплики"
      ],
      consumables: [
        "розхідники", "расходники", "живлення", "витратні матеріали",
        "кульки та газ", "боєприпаси", "боеприпасы"
      ],
      accessories: [
        "магазини та обвіс", "магазины и обвес", "обвіс", "обвес",
        "зовнішній тюнінг", "внешний тюнинг", "аксесуари", "аксессуары"
      ],
      parts: [
        "запчастини", "запчасти", "внутрішній тюнінг", "внутренний тюнинг",
        "деталі та запчастини", "детали и запчасти"
      ],
      protection: [
        "захист", "защита", "безпека", "безопасность", "засоби захисту"
      ],
      tactical: [
        "тактичне спорядження", "тактическое снаряжение", "спорядження",
        "экипировка", "екіпірування"
      ],
      clothing: [
        "форма", "одяг", "одежда", "взуття", "обувь", "зв'язок",
        "одяг, взуття та зв'язок", "форма, взуття та зв'язок"
      ],
      discounts: ["знижки", "скидки", "акції", "акции"]
    };
  }

  function subcategoryAliases() {
    return {
      weapons: {
        aeg: ["aeg", "електропневматична", "електропривод", "электропривод", "електрична"],
        gas: ["gbb", "gnb", "газова", "газовый привод", "газові приводи"],
        spring: ["spring", "спрінгова", "пружинна", "пружинный привод"],
        hpa: ["hpa", "пвт", "пневмосистема", "пневматична система"]
      },
      consumables: {
        bb: ["кульки", "шары", "bb", "b b"],
        gas: ["газ", "балончики", "газ та балончики", "газовые баллоны"],
        batteries: ["акумулятори", "аккумуляторы", "зарядні пристрої", "зарядные устройства", "батареї"],
        pyrotechnics: ["піротехніка", "пиротехника", "гранати", "гранаты", "дим"]
      },
      accessories: {
        magazines: ["магазини", "магазин", "магазины", "магазині"],
        sights: ["приціли", "прицелы", "приціл", "прицел", "оптика", "коліматори", "коллиматоры"],
        tacticalAccessories: ["тактичний обвіс", "тактический обвес", "обвіс", "обвес", "кріплення", "крепления"]
      },
      parts: {
        gearbox: ["деталі гірбокса", "детали гирбокса", "гірбокс", "гирбокс", "gearbox"],
        barrelGroup: ["ствольна група", "ствольная группа", "стволи", "ствол", "hop-up", "хоп-ап"],
        motors: ["мотори", "моторы", "корпуси", "корпуса", "двигуни", "двигатели"]
      },
      protection: {
        eye: ["захист очей", "защита глаз", "окуляри", "очки", "маскировочные очки"],
        face: ["захист обличчя", "защита лица", "захист голови", "защита головы", "маски", "маска"],
        body: ["захист тіла", "защита тела", "рукавиці", "перчатки", "наколінники", "налокітники"]
      },
      tactical: {
        loadBearing: ["розвантажувальні системи", "разгрузочные системы", "розвантаження", "разгрузки", "плитоноски"],
        pouches: ["підсумки", "подсумки", "сумки", "підсумок"],
        transport: ["транспортування", "транспортировка", "чохли", "кейси", "сумки для транспортування"]
      },
      clothing: {
        clothes: ["одяг", "одежда", "форма", "куртки", "штани", "брюки"],
        footwear: ["взуття", "обувь", "черевики", "ботинки", "кросівки", "кроссовки"],
        communication: ["зв'язок та навігація", "связь и навигация", "зв'язок", "связь", "рації", "рации", "навігація"]
      }
    };
  }

  function normalizeCategoryValue(value) {
    return normalizeText(value)
      .replace(/[’‘`]/g, "'")
      .replace(/[()]/g, " ")
      .replace(/[\s_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function findAliasMatch(value, aliases) {
    const normalized = normalizeCategoryValue(value);
    if (!normalized) return null;

    for (const [id, names] of Object.entries(aliases)) {
      if (normalized === normalizeCategoryValue(id)) return id;
      if (names.some(name => normalized === normalizeCategoryValue(name))) return id;
    }
    return null;
  }

  function mapApiCategory(value) {
    const normalized = normalizeCategoryValue(value);
    if (!normalized) return "";
    if (categories[normalized]) return normalized;
    return findAliasMatch(normalized, categoryAliases()) || "";
  }

  function mapApiSubcategory(categoryId, value) {
    const normalized = normalizeCategoryValue(value);
    if (!normalized) return "";

    const known = categories[categoryId]?.subcategories || {};
    if (Object.prototype.hasOwnProperty.call(known, normalized)) return normalized;

    const aliases = subcategoryAliases()[categoryId] || {};
    for (const [id, names] of Object.entries(aliases)) {
      if (normalized === normalizeCategoryValue(id) ||
          normalized === normalizeCategoryValue(known[id]) ||
          names.some(name => normalized === normalizeCategoryValue(name))) {
        return id;
      }
    }
    return "";
  }

  function inferCategoryFromSubcategory(value) {
    const normalized = normalizeCategoryValue(value);
    if (!normalized) return "";

    const matches = [];
    for (const categoryId of Object.keys(categories)) {
      if (mapApiSubcategory(categoryId, normalized)) matches.push(categoryId);
    }
    return matches.length === 1 ? matches[0] : "";
  }
 
   // =========================================================
  // ОБРАБОТКА ФОТОГРАФИЙ GOOGLE DRIVE
  // =========================================================

  function getDriveFileId(url) {
    if (!url) return "";

    const value = String(url).trim();

    const patterns = [
      /[?&]id=([a-zA-Z0-9_-]+)/,
      /\/file\/d\/([a-zA-Z0-9_-]+)/,
      /\/d\/([a-zA-Z0-9_-]+)/
    ];

    for (const pattern of patterns) {
      const match = value.match(pattern);

      if (match) return match[1];
    }

    return "";
  }

  function convertDriveImageUrl(url) {
    if (!url) return "";

    url = String(url).trim();

    const fileId = getDriveFileId(url);

    if (fileId && url.includes("drive.google.com")) {
      return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`;
    }

    return url;
  }

  // Создаём несколько вариантов ссылки на одну фотографию.
  function getImageCandidates(url) {
    if (!url) return [];

    const fileId = getDriveFileId(url);

    if (!fileId || !String(url).includes("drive.google.com")) {
      return [String(url)];
    }

    return [
      `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`,
      `https://lh3.googleusercontent.com/d/${fileId}=w1200`,
      `https://drive.google.com/uc?export=view&id=${fileId}`
    ];
  }

  // Загружаем фотографию с автоматической сменой адреса при ошибке.
  function loadProductImage(img, url, onFinalError) {
    const candidates = getImageCandidates(url);

    let currentIndex = 0;

    img.onerror = null;

    if (!candidates.length) {
      if (onFinalError) onFinalError();
      return;
    }

    img.onerror = function () {
      currentIndex++;

      if (currentIndex < candidates.length) {
        console.warn(
          "Повторная попытка загрузки фотографии:",
          candidates[currentIndex]
        );

        img.src = candidates[currentIndex];
      } else {
        console.error(
          "Не удалось загрузить фотографию:",
          url
        );

        img.removeAttribute("src");

        if (onFinalError) onFinalError();
      }
    };

    img.src = candidates[0];
  }

  function normalizeApiImages(value, mainImage) {
    const source = [];

    if (Array.isArray(value)) {
      value.forEach(item => {
        if (item != null) {
          source.push(...String(item).split(/[\n,]+/));
        }
      });
    } else if (value != null) {
      source.push(...String(value).split(/[\n,]+/));
    }

    if (mainImage) {
      source.unshift(String(mainImage));
    }

    return [
      ...new Set(
        source
          .map(url => url.trim())
          .filter(Boolean)
          .map(convertDriveImageUrl)
          .filter(Boolean)
      )
    ];
  }
 
  // =========================================================
  // ЗАГРУЗКА ТОВАРОВ ИЗ GOOGLE SHEETS API
  // =========================================================

  function mapApiProduct(item, index) {
    let category = mapApiCategory(item.category);
    const rawSubcategory = item.subcategory || "";

    if (!category) category = inferCategoryFromSubcategory(rawSubcategory);

    const subcategory = category
      ? mapApiSubcategory(category, rawSubcategory)
      : "";

    const images = normalizeApiImages(item.images, item.image);
	const image = images[0] || "";

    return {
      id: item.article || index,
      name: String(item.name || "Товар без назви").trim(),
      description: String(item.description || "").trim(),
      category: category || "",
      subcategory: subcategory || "",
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

      products.sort((a, b) => a.price - b.price);

      renderProducts();

      console.info(
        `Каталог SFC завантажено: ${products.length} товар(ів).`,
        data.updatedAt ? `Оновлено: ${data.updatedAt}` : ""
      );

    } catch (error) {
      console.error("Помилка завантаження каталогу SFC:", error);
      products = [];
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
      !categories[selectedCategory] ||
      Object.keys(categories[selectedCategory].subcategories).length === 0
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

    Object.entries(
      categories[selectedCategory].subcategories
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
  }

  function updateSubcategoryActiveState() {
    subcategoryList
      .querySelectorAll(".subcategory-button")
      .forEach(button => {
        button.classList.toggle(
          "is-active",
          button.dataset.subcategory === selectedSubcategory
        );
      });
  }

  // =========================================================
  // ФИЛЬТРАЦИЯ И ПОИСК
  // =========================================================

  function getFilteredProducts() {
    const query = normalizeText(searchInput.value);

    const searchWords = query
      .split(/\s+/)
      .filter(Boolean);

    return products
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
      })
      .sort((a, b) => a.price - b.price);
  }

  // =========================================================
  // ОТОБРАЖЕНИЕ ТОВАРОВ
  // =========================================================

  function renderProducts() {
    const visibleProducts = getFilteredProducts();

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
      image.loading = "lazy";
      image.decoding = "async";

      if (product.image) {
        loadProductImage(
          image,
          product.image,
          () => {
            imageBox.classList.add(
              "product-card__image--missing"
            );
          }
        );
      } else {
        imageBox.classList.add(
          "product-card__image--missing"
        );
      }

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
    });

    emptyState.hidden = visibleProducts.length !== 0;
    productGrid.hidden = visibleProducts.length === 0;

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
  
    // ВЫБОР ОСНОВНОГО РАЗДЕЛА
  // =========================================================

  categoryButtons.forEach(button => {
    button.addEventListener("click", () => {
      const category = button.dataset.category;

      if (
        category === selectedCategory &&
        category !== "all"
      ) {
        selectedCategory = "all";
        selectedSubcategory = "all";
      } else {
        selectedCategory = category;
        selectedSubcategory = "all";
      }

      categoryButtons.forEach(item => {
        item.classList.toggle(
          "is-active",
          item.dataset.category === selectedCategory
        );
      });

      renderSubcategories();
      renderProducts();
    });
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

      categoryButtons.forEach(button => {
        button.classList.toggle(
          "is-active",
          button.dataset.category === "all"
        );
      });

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
    galleryImage.decoding = "async";

    loadProductImage(
      galleryImage,
      images[currentGalleryIndex],
      () => {
        galleryImage.alt =
          "Не вдалося завантажити фото товару";

        galleryCounter.textContent =
          "Помилка завантаження фото";
      }
    );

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
      image.decoding = "async";

      loadProductImage(image, src);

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
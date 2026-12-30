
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

  function sortedCategoryEntries(entries, labelOf) {
    return Array.from(entries).sort((a, b) =>
      labelOf(a).localeCompare(labelOf(b), "uk-UA", { sensitivity: "base" })
    );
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

    sortedCategoryEntries(categories.entries(), entry => entry[1].title)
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
        if (item != null) source.push(...String(item).split(/[\n,]+/));
      });
    } else if (value != null) {
      source.push(...String(value).split(/[\n,]+/));
    }

    if (mainImage) source.unshift(String(mainImage));

    return [...new Set(source.map(url => url.trim()).filter(Boolean))];
  }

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
    const image = String(item.image || images[0] || "").trim();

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
      products.sort((a, b) => a.price - b.price);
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
      entry => entry[1]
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

      if (product.image) {
        image.src = product.image;
      } else {
        imageBox.classList.add(
          "product-card__image--missing"
        );
      }

      image.addEventListener("error", () => {
        imageBox.classList.add(
          "product-card__image--missing"
        );

        image.removeAttribute("src");
      }, { once: true });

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

    galleryImage.src =
      images[currentGalleryIndex];

    galleryImage.alt = currentProduct.name;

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

      image.src = src;
      image.alt = "";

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

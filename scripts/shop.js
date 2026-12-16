
(() => {
  "use strict";

  // =========================================================
  // НАСТРОЙКИ
  // =========================================================

  // Адрес Cloudflare Worker, а не Google Apps Script.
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

  const productData = document.getElementById("product-data");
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
    productData,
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
  // ЗАГРУЗКА ТОВАРОВ ИЗ HTML
  // =========================================================

  function readProducts() {
    const items = productData.querySelectorAll(".product-data");

    products = Array.from(items).map((item, index) => {
      const name =
        item.querySelector(".product-data__name")
          ?.textContent.trim() || "Товар";

      const description =
        item.querySelector(".product-data__description")
          ?.textContent.trim() || "";

      const imageList = (
        item.dataset.images || item.dataset.image || ""
      )
        .split(",")
        .map(path => path.trim())
        .filter(Boolean);

      const uniqueImages = [...new Set(imageList)];

      return {
        id: index,
        name,
        description,
        category: item.dataset.category || "",
        subcategory: item.dataset.subcategory || "",
        keywords: item.dataset.keywords || "",
        article: item.dataset.article || "",
        price: Number(item.dataset.price) || 0,
        images: uniqueImages,
        image: item.dataset.image || uniqueImages[0] || ""
      };
    });

    products.sort((a, b) => a.price - b.price);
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

  readProducts();

  renderProducts();

})();

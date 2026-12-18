
document.addEventListener("DOMContentLoaded", () => {

  // =========================================
  // ВИПАДАЮЧЕ МЕНЮ
  // =========================================

  const menuButton = document.getElementById("menu-button");
  const menuPanel = document.getElementById("site-menu");

  if (menuButton && menuPanel) {
    menuButton.addEventListener("click", () => {
      const isOpen = !menuPanel.hidden;

      menuPanel.hidden = isOpen;
      menuButton.setAttribute("aria-expanded", String(!isOpen));
    });

    document.addEventListener("click", (event) => {
      if (
        !menuButton.contains(event.target) &&
        !menuPanel.contains(event.target)
      ) {
        menuPanel.hidden = true;
        menuButton.setAttribute("aria-expanded", "false");
      }
    });
  }

  // =========================================
  // ФІЛЬТРАЦІЯ АКЦІЙ
  // =========================================

  const cards = document.querySelectorAll(".promotion-card");
  const filterButtons = document.querySelectorAll(".promotion-filter");

  filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const filter = button.dataset.filter;

      // Активна кнопка
      filterButtons.forEach((item) => {
        const isActive = item === button;

        item.classList.toggle("is-active", isActive);
        item.setAttribute("aria-pressed", String(isActive));
      });

      // Показуємо потрібні картки
      cards.forEach((card) => {
        const isActivePromotion = !!card.querySelector(
          ".promotion-status--active"
        );

        const isInactivePromotion = !!card.querySelector(
          ".promotion-status--inactive"
        );

        let showCard = false;

        if (filter === "all") {
          showCard = true;
        } else if (filter === "active") {
          showCard = isActivePromotion;
        } else if (filter === "inactive") {
          showCard = isInactivePromotion;
        }

        card.hidden = !showCard;
      });
    });
  });

  // =========================================
  // ПОВНОЕКРАННИЙ ПЕРЕГЛЯД
  // =========================================

  const modal = document.getElementById("promotion-modal");
  const modalContent = document.getElementById("promotion-modal-content");
  const closeButton = document.getElementById("promotion-modal-close");
  const backdrop = modal?.querySelector(".promotion-modal__backdrop");

  if (!modal || !modalContent || !closeButton || !backdrop) return;

  let previousCard = null;

  function openPromotion(card) {
    if (!card || card.hidden) return;

    previousCard = card;

    const expandedCard = card.cloneNode(true);

    expandedCard.removeAttribute("tabindex");
    expandedCard.removeAttribute("role");
    expandedCard.removeAttribute("aria-label");

    modalContent.replaceChildren(expandedCard);

    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");

    document.body.classList.add("promotion-modal-open");

    closeButton.focus();
  }

  function closePromotion() {
    if (!modal.classList.contains("is-open")) return;

    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");

    document.body.classList.remove("promotion-modal-open");

    modalContent.replaceChildren();

    if (previousCard && !previousCard.hidden) {
      previousCard.focus();
    } else {
      const activeFilter = document.querySelector(
        ".promotion-filter.is-active"
      );

      if (activeFilter) {
        activeFilter.focus();
      }
    }

    previousCard = null;
  }

  // Відкриття карток
  cards.forEach((card) => {
    card.addEventListener("click", () => {
      openPromotion(card);
    });

    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openPromotion(card);
      }
    });

    // Обробка відсутнього зображення
    const image = card.querySelector(".promotion-card__image img");

    if (image) {
      image.addEventListener("error", () => {
        image.style.display = "none";
      });
    }
  });

  // Закриття кнопкою
  closeButton.addEventListener("click", closePromotion);

  // Закриття натисканням на фон
  backdrop.addEventListener("click", closePromotion);

  // Escape: закриває перегляд і меню
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closePromotion();

      if (menuPanel && menuButton) {
        menuPanel.hidden = true;
        menuButton.setAttribute("aria-expanded", "false");
      }
    }
  });

});

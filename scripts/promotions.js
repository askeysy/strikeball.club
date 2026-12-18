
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

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        menuPanel.hidden = true;
        menuButton.setAttribute("aria-expanded", "false");
      }
    });
  }

  // =========================================
  // ПОВНОЕКРАННІ КАРТКИ АКЦІЙ
  // =========================================

  const cards = document.querySelectorAll(".promotion-card");
  const modal = document.getElementById("promotion-modal");
  const modalContent = document.getElementById("promotion-modal-content");
  const closeButton = document.getElementById("promotion-modal-close");
  const backdrop = modal?.querySelector(".promotion-modal__backdrop");

  if (!modal || !modalContent || !closeButton || !backdrop) return;

  let previousCard = null;

  function openPromotion(card) {
    if (!card) return;

    previousCard = card;

    // Копіюємо вміст вибраної картки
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

    if (previousCard) {
      previousCard.focus();
      previousCard = null;
    }
  }

  // Відкриття картки натисканням миші
  cards.forEach((card) => {
    card.addEventListener("click", () => {
      openPromotion(card);
    });

    // Відкриття клавішами Enter та Space
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openPromotion(card);
      }
    });

    // Якщо зображення відсутнє — залишаємо оформлений фон
    const image = card.querySelector(".promotion-card__image img");

    if (image) {
      image.addEventListener("error", () => {
        image.style.display = "none";
      });
    }
  });

  // Закриття кнопкою X
  closeButton.addEventListener("click", closePromotion);

  // Закриття натисканням на затемнену область
  backdrop.addEventListener("click", closePromotion);

  // Закриття клавішею Escape
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closePromotion();
    }
  });
});

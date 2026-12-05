
/* =====================================
   KURASHI NAVI
   アプリの動作
===================================== */

document.addEventListener("DOMContentLoaded", () => {

  const body = document.body;
  const pages = document.querySelectorAll(".page");
  const pageLinks = document.querySelectorAll("[data-page-link]");
  const navItems = document.querySelectorAll(".nav-item");
  const announcement = document.getElementById("announcement");

  // -----------------------------------
  // 端末内保存
  // -----------------------------------

  function loadSetting(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function saveSetting(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      announce("設定を保存できませんでした。");
    }
  }

  function announce(message) {
    if (!announcement) return;
    announcement.textContent = "";

    window.setTimeout(() => {
      announcement.textContent = message;
    }, 50);
  }

  // -----------------------------------
  // 画面切り替え
  // -----------------------------------

  function showPage(pageName) {
    const targetPage = document.getElementById("page-" + pageName);

    if (!targetPage) return;

    pages.forEach(page => {
      const isActive = page === targetPage;

      page.hidden = !isActive;
      page.classList.toggle("active", isActive);
    });

    navItems.forEach(item => {
      const isActive = item.dataset.pageLink === pageName;

      item.classList.toggle("active", isActive);

      if (isActive) {
        item.setAttribute("aria-current", "page");
      } else {
        item.removeAttribute("aria-current");
      }
    });

    // ページ切り替え後に見出しへフォーカス
    const heading = targetPage.querySelector("h1");

    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus();
    }

    // ページの位置を先頭に戻す
    window.scrollTo({
      top: 0,
      behavior: "auto"
    });
  }

  pageLinks.forEach(link => {
    link.addEventListener("click", () => {
      showPage(link.dataset.pageLink);
    });
  });

  // -----------------------------------
  // 文字サイズ
  // -----------------------------------

  const fontButtons = document.querySelectorAll("[data-font]");

  const fontSizes = {
    normal: "1",
    large: "1.15",
    larger: "1.3"
  };

  function applyFontSize(size) {
    const scale = fontSizes[size] || fontSizes.normal;

    document.documentElement.style.setProperty(
      "--font-scale",
      scale
    );

    fontButtons.forEach(button => {
      const selected = button.dataset.font === size;

      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });

    saveSetting("kurashi-font-size", size);
  }

  fontButtons.forEach(button => {
    button.addEventListener("click", () => {
      applyFontSize(button.dataset.font);
      announce("文字サイズを変更しました。");
    });
  });

  // -----------------------------------
  // 高コントラスト
  // -----------------------------------

  const contrastToggle = document.getElementById("contrast-toggle");

  function applyContrast(enabled) {
    body.classList.toggle("high-contrast", enabled);

    contrastToggle.checked = enabled;

    saveSetting("kurashi-high-contrast", String(enabled));
  }

  contrastToggle.addEventListener("change", () => {
    applyContrast(contrastToggle.checked);
    announce(
      contrastToggle.checked
        ? "高コントラストを有効にしました。"
        : "高コントラストを解除しました。"
    );
  });

  // -----------------------------------
  // ダークモード
  // -----------------------------------

  const darkToggle = document.getElementById("dark-toggle");

  function applyDarkMode(enabled) {
    body.classList.toggle("dark-mode", enabled);

    darkToggle.checked = enabled;

    saveSetting("kurashi-dark-mode", String(enabled));
  }

  darkToggle.addEventListener("change", () => {
    applyDarkMode(darkToggle.checked);
    announce(
      darkToggle.checked
        ? "ダークモードに変更しました。"
        : "通常表示に戻しました。"
    );
  });

  // -----------------------------------
  // 買い物リスト
  // -----------------------------------

  const shoppingForm = document.getElementById("shopping-form");
  const shoppingInput = document.getElementById("shopping-input");
  const shoppingList = document.getElementById("shopping-list");
  const shoppingCount = document.getElementById("shopping-count");
  const clearShoppingButton = document.getElementById("clear-shopping");

  let shoppingItems = [];

  try {
    shoppingItems = JSON.parse(
      localStorage.getItem("kurashi-shopping") || "[]"
    );

    if (!Array.isArray(shoppingItems)) {
      shoppingItems = [];
    }
  } catch (error) {
    shoppingItems = [];
  }

  function saveShoppingItems() {
    try {
      localStorage.setItem(
        "kurashi-shopping",
        JSON.stringify(shoppingItems)
      );
    } catch (error) {
      announce("買い物リストを保存できませんでした。");
    }
  }

  function renderShoppingList() {
    shoppingList.innerHTML = "";

    const remaining = shoppingItems.filter(
      item => !item.purchased
    ).length;

    const purchased = shoppingItems.filter(
      item => item.purchased
    ).length;

    shoppingCount.textContent =
      `残り ${remaining} 件・購入済み ${purchased} 件`;

    if (shoppingItems.length === 0) {
      shoppingCount.textContent = "買い物リストは空です。";
      return;
    }

    shoppingItems.forEach(item => {
      const li = document.createElement("li");
      li.className = "shopping-item";

      if (item.purchased) {
        li.classList.add("purchased");
      }

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = item.purchased;
      checkbox.setAttribute(
        "aria-label",
        item.name + "を購入済みにする"
      );

      checkbox.addEventListener("change", () => {
        item.purchased = checkbox.checked;
        saveShoppingItems();
        renderShoppingList();

        announce(
          item.purchased
            ? item.name + "を購入済みにしました。"
            : item.name + "を未購入に戻しました。"
        );
      });

      const name = document.createElement("span");
      name.textContent = item.name;

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "delete-item";
      deleteButton.textContent = "削除";
      deleteButton.setAttribute(
        "aria-label",
        item.name + "を削除"
      );

      deleteButton.addEventListener("click", () => {
        shoppingItems = shoppingItems.filter(
          current => current.id !== item.id
        );

        saveShoppingItems();
        renderShoppingList();
        announce(item.name + "を削除しました。");
      });

      li.append(checkbox, name, deleteButton);
      shoppingList.appendChild(li);
    });
  }

  shoppingForm.addEventListener("submit", event => {
    event.preventDefault();

    const name = shoppingInput.value.trim();

    if (!name) {
      announce("買うものを入力してください。");
      shoppingInput.focus();
      return;
    }

    shoppingItems.push({
      id: Date.now() + Math.random(),
      name: name,
      purchased: false
    });

    saveShoppingItems();
    renderShoppingList();

    shoppingInput.value = "";
    shoppingInput.focus();

    announce(name + "を買い物リストに追加しました。");
  });

  clearShoppingButton.addEventListener("click", () => {
    const before = shoppingItems.length;

    shoppingItems = shoppingItems.filter(
      item => !item.purchased
    );

    const removed = before - shoppingItems.length;

    saveShoppingItems();
    renderShoppingList();

    announce(
      removed > 0
        ? "購入済みの商品を" + removed + "件削除しました。"
        : "削除する購入済みの商品はありません。"
    );
  });

  // -----------------------------------
  // 学習ボタン
  // -----------------------------------

  const learningButton = document.getElementById("learning-button");

  learningButton.addEventListener("click", () => {
    announce("料理の変化を学ぶ機能は、次の開発段階で追加します。");
  });

  // -----------------------------------
  // 初期設定の読み込み
  // -----------------------------------

  applyFontSize(
    loadSetting("kurashi-font-size", "normal")
  );

  applyContrast(
    loadSetting("kurashi-high-contrast", "false") === "true"
  );

  applyDarkMode(
    loadSetting("kurashi-dark-mode", "false") === "true"
  );

  renderShoppingList();

});

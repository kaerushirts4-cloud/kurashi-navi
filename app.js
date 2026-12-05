
/* =========================================
   くらしナビ app.js
   画面切り替え・表示設定・買い物リスト
========================================= */

document.addEventListener("DOMContentLoaded", () => {

  // ---------------------------------------
  // HTML要素
  // ---------------------------------------

  const body = document.body;
  const root = document.documentElement;

  const announcement = document.getElementById("announcement");

  const pages = document.querySelectorAll(".page");
  const pageLinks = document.querySelectorAll("[data-page-link]");
  const navItems = document.querySelectorAll(".nav-item");


  // ---------------------------------------
  // 読み上げ通知
  // ---------------------------------------

  function announce(message) {
    if (!announcement) return;

    announcement.textContent = "";

    setTimeout(() => {
      announcement.textContent = message;
    }, 50);
  }


  // ---------------------------------------
  // 画面切り替え
  // ---------------------------------------

  function showPage(pageName) {

    const targetPage = document.getElementById("page-" + pageName);

    if (!targetPage) {
      announce("画面が見つかりません。");
      return;
    }

    // すべての画面を非表示
    pages.forEach(page => {
      page.classList.remove("active");
    });

    // 選択した画面を表示
    targetPage.classList.add("active");

    // ナビゲーションの状態を変更
    navItems.forEach(item => {

      const isActive =
        item.dataset.pageLink === pageName;

      item.classList.toggle("active", isActive);

      if (isActive) {
        item.setAttribute("aria-current", "page");
      } else {
        item.removeAttribute("aria-current");
      }

    });

    // ページ上部へ移動
    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });

    // 読み上げ
    const heading = targetPage.querySelector("h1");

    if (heading) {
      announce(heading.textContent + "を表示しました。");
    }

  }


  // ---------------------------------------
  // 画面切り替えボタン
  // ---------------------------------------

  pageLinks.forEach(button => {

    button.addEventListener("click", () => {

      const pageName = button.dataset.pageLink;

      if (pageName) {
        showPage(pageName);
      }

    });

  });


  // ---------------------------------------
  // 文字サイズ設定
  // ---------------------------------------

  const FONT_SETTINGS = {
    normal: {
      scale: "1",
      label: "標準"
    },

    large: {
      scale: "1.2",
      label: "大きく"
    },

    larger: {
      scale: "1.4",
      label: "さらに大きく"
    }
  };


  function applyFontSize(size, save = true) {

    const setting = FONT_SETTINGS[size];

    if (!setting) return;

    // CSSの文字サイズ変数を変更
    root.style.setProperty(
      "--font-scale",
      setting.scale
    );

    // 現在選択中のボタンを表示
    document.querySelectorAll("[data-font-size]").forEach(button => {

      const selected =
        button.dataset.fontSize === size;

      button.classList.toggle("selected-setting", selected);

      button.setAttribute(
        "aria-pressed",
        selected ? "true" : "false"
      );

    });

    if (save) {
      localStorage.setItem(
        "kurashi-font-size",
        size
      );
    }

    announce("文字サイズを" + setting.label + "に変更しました。");

  }


  // 文字サイズボタン
  document.querySelectorAll("[data-font-size]").forEach(button => {

    button.addEventListener("click", () => {

      applyFontSize(button.dataset.fontSize);

    });

  });


  // ---------------------------------------
  // 高コントラスト設定
  // ---------------------------------------

  const contrastButton =
    document.getElementById("contrast-toggle");


  function applyContrast(enabled, save = true) {

    body.classList.toggle(
      "high-contrast",
      enabled
    );

    if (contrastButton) {

      contrastButton.textContent = enabled
        ? "高コントラストを解除する"
        : "高コントラストに切り替える";

      contrastButton.setAttribute(
        "aria-pressed",
        enabled ? "true" : "false"
      );

    }

    if (save) {
      localStorage.setItem(
        "kurashi-high-contrast",
        enabled ? "true" : "false"
      );
    }

    announce(
      enabled
        ? "高コントラストを有効にしました。"
        : "高コントラストを解除しました。"
    );

  }


  if (contrastButton) {

    contrastButton.addEventListener("click", () => {

      const enabled =
        !body.classList.contains("high-contrast");

      applyContrast(enabled);

    });

  }


  // ---------------------------------------
  // ダークモード設定
  // ---------------------------------------

  const darkButton =
    document.getElementById("dark-toggle");


  function applyDarkMode(enabled, save = true) {

    body.classList.toggle(
      "dark-mode",
      enabled
    );

    if (darkButton) {

      darkButton.textContent = enabled
        ? "ダークモードを解除する"
        : "ダークモードに切り替える";

      darkButton.setAttribute(
        "aria-pressed",
        enabled ? "true" : "false"
      );

    }

    if (save) {
      localStorage.setItem(
        "kurashi-dark-mode",
        enabled ? "true" : "false"
      );
    }

    announce(
      enabled
        ? "ダークモードを有効にしました。"
        : "ダークモードを解除しました。"
    );

  }


  if (darkButton) {

    darkButton.addEventListener("click", () => {

      const enabled =
        !body.classList.contains("dark-mode");

      applyDarkMode(enabled);

    });

  }


  // ---------------------------------------
  // 保存済み設定を読み込む
  // ---------------------------------------

  const savedFontSize =
    localStorage.getItem("kurashi-font-size") || "normal";

  const savedContrast =
    localStorage.getItem("kurashi-high-contrast") === "true";

  const savedDarkMode =
    localStorage.getItem("kurashi-dark-mode") === "true";


  applyFontSize(savedFontSize, false);

  applyContrast(savedContrast, false);

  applyDarkMode(savedDarkMode, false);


  // ---------------------------------------
  // 買い物リスト
  // ---------------------------------------

  const shoppingInput =
    document.getElementById("shopping-input");

  const addShoppingButton =
    document.getElementById("add-shopping");

  const shoppingList =
    document.getElementById("shopping-list");

  const shoppingCount =
    document.getElementById("shopping-count");

  const shoppingEmpty =
    document.getElementById("shopping-empty");


  let shoppingItems = [];

  try {

    const savedItems =
      localStorage.getItem("kurashi-shopping");

    shoppingItems = savedItems
      ? JSON.parse(savedItems)
      : [];

    if (!Array.isArray(shoppingItems)) {
      shoppingItems = [];
    }

  } catch (error) {

    shoppingItems = [];

  }


  // ---------------------------------------
  // 買い物リストを保存
  // ---------------------------------------

  function saveShoppingItems() {

    localStorage.setItem(
      "kurashi-shopping",
      JSON.stringify(shoppingItems)
    );

  }


  // ---------------------------------------
  // 買い物リストを表示
  // ---------------------------------------

  function renderShoppingList() {

    if (!shoppingList) return;

    shoppingList.innerHTML = "";

    shoppingItems.forEach((item, index) => {

      const li = document.createElement("li");

      // 購入済みチェック
      const checkbox = document.createElement("input");

      checkbox.type = "checkbox";
      checkbox.checked = Boolean(item.done);

      checkbox.setAttribute(
        "aria-label",
        item.name + "を購入済みにする"
      );

      checkbox.addEventListener("change", () => {

        shoppingItems[index].done = checkbox.checked;

        saveShoppingItems();

        renderShoppingList();

        announce(
          checkbox.checked
            ? item.name + "を購入済みにしました。"
            : item.name + "の購入済みを解除しました。"
        );

      });


      // 商品名
      const name = document.createElement("span");

      name.textContent = item.name;

      name.style.flex = "1";
      name.style.minWidth = "0";

      if (item.done) {
        name.style.textDecoration = "line-through";
        name.style.opacity = "0.55";
      }


      // 削除ボタン
      const deleteButton = document.createElement("button");

      deleteButton.type = "button";
      deleteButton.textContent = "削除";

      deleteButton.setAttribute(
        "aria-label",
        item.name + "を削除"
      );

      deleteButton.addEventListener("click", () => {

        const deletedName = shoppingItems[index].name;

        shoppingItems.splice(index, 1);

        saveShoppingItems();

        renderShoppingList();

        announce(deletedName + "を削除しました。");

      });


      li.appendChild(checkbox);
      li.appendChild(name);
      li.appendChild(deleteButton);

      shoppingList.appendChild(li);

    });


    // 件数表示
    if (shoppingCount) {

      shoppingCount.textContent =
        shoppingItems.length + "件";

    }


    // 空のときの表示
    if (shoppingEmpty) {

      shoppingEmpty.style.display =
        shoppingItems.length === 0
          ? "block"
          : "none";

    }

  }


  // ---------------------------------------
  // 買い物リストに追加
  // ---------------------------------------

  function addShoppingItem() {

    if (!shoppingInput) return;

    const name = shoppingInput.value.trim();

    if (!name) {

      announce("買うものを入力してください。");

      shoppingInput.focus();

      return;

    }

    shoppingItems.push({
      name: name,
      done: false
    });

    saveShoppingItems();

    renderShoppingList();

    shoppingInput.value = "";

    shoppingInput.focus();

    announce(name + "を買い物リストに追加しました。");

  }


  if (addShoppingButton) {

    addShoppingButton.addEventListener(
      "click",
      addShoppingItem
    );

  }


  if (shoppingInput) {

    shoppingInput.addEventListener("keydown", event => {

      if (event.key === "Enter") {

        event.preventDefault();

        addShoppingItem();

      }

    });

  }


  // 初期表示
  renderShoppingList();


  // ---------------------------------------
  // 最初の画面
  // ---------------------------------------

  showPage("home");

});

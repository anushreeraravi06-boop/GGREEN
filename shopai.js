"use strict";

(() => {
  const chat = document.getElementById("shopAIChat");
  const form = document.getElementById("shopAIForm");
  const input = document.getElementById("shopAIInput");
  const voiceButton = document.getElementById("shopAIVoiceBtn");

  if (!chat || !form || !input) {
    console.error("ShopAI: Required HTML elements are missing.");
    return;
  }

  let pendingAction = null;

  function addMessage(message, sender = "ai") {
    const element = document.createElement("div");
    element.className = sender === "user" ? "user-message" : "ai-message";
    element.textContent = message;
    chat.appendChild(element);
    chat.scrollTop = chat.scrollHeight;
  }

  function formatMoney(value) {
    return window.money(Number(value) || 0);
  }

  function cleanName(value) {
    return value
      .toLowerCase()
      .replace(/[.,!?]/g, "")
      .replace(/\b(kg|kgs|gram|grams|packet|packets|piece|pieces|bottle|bottles|litre|litres|box|boxes|bag|bags|dozen)\b/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function findProduct(name) {
    const cleaned = cleanName(name);

    return window.db.stock.find(product =>
      product.name.toLowerCase() === cleaned
    );
  }

  function getSalesToday() {
    const today = window.localDateKey();

    return window.db.sales.filter(sale =>
      window.dateKey(sale.date) === today
    );
  }

  function getSalesThisMonth() {
    const month = window.monthKey(new Date());

    return window.db.sales.filter(sale =>
      window.monthKey(sale.date) === month
    );
  }

  function getTopProducts() {
    return window.groupSales(window.db.sales)
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);
  }

  function answerQuestion(message) {
    const text = message.toLowerCase().trim();
    const db = window.db;

    if (/^(hi|hello|hey)\b/.test(text)) {
      return "Hello! 🌿 I'm ShopAI. I can help you check sales, stock, products, suppliers and pending credit.";
    }

    if (text.includes("today") && (text.includes("sale") || text.includes("revenue") || text.includes("earning"))) {
      const sales = getSalesToday();

      return `Today's revenue is ${formatMoney(
        sales.reduce((sum, s) => sum + Number(s.total || 0), 0)
      )}. You recorded ${sales.length} transactions and sold ${sales.reduce(
        (sum, s) => sum + Number(s.quantity || 0), 0
      )} units.`;
    }

    if (text.includes("month") && (text.includes("sale") || text.includes("revenue") || text.includes("earning"))) {
      const sales = getSalesThisMonth();

      return `This month's revenue is ${formatMoney(
        sales.reduce((sum, s) => sum + Number(s.total || 0), 0)
      )}. Total quantity sold: ${sales.reduce(
        (sum, s) => sum + Number(s.quantity || 0), 0
      )} units across ${sales.length} transactions.`;
    }

    if (text.includes("low stock")) {
      const products = db.stock.filter(p => p.quantity > 0 && p.quantity <= 5);

      return products.length
        ? "Low stock products:\n" + products.map(p =>
            `${p.name}: ${p.quantity} ${window.unitLabel(p.unit)}`
          ).join("\n")
        : "Great! There are no low-stock products.";
    }

    if (text.includes("out of stock")) {
      const products = db.stock.filter(p => p.quantity <= 0);

      return products.length
        ? "Out of stock:\n" + products.map(p => p.name).join("\n")
        : "No products are out of stock.";
    }

    if (text.includes("expiry") || text.includes("expiring")) {
      const products = db.stock.filter(p => {
        if (!p.expiry) return false;
        const days = (new Date(p.expiry) - new Date()) / 86400000;
        return days <= 30;
      });

      return products.length
        ? "Please check these products:\n" + products.map(p =>
            `${p.name}: ${p.expiry}`
          ).join("\n")
        : "No expiry alerts found.";
    }

    if (text.includes("top product") || text.includes("best selling") || text.includes("most sold")) {
      const products = getTopProducts();

      return products.length
        ? "Top-selling products:\n" + products.map((p, i) =>
            `${i + 1}. ${p.name}: ${p.quantity} ${window.unitLabel(p.unit)} — ${formatMoney(p.revenue)}`
          ).join("\n")
        : "No sales recorded yet.";
    }

    if (text.includes("pending credit") || text.includes("udhaar")) {
      const total = db.credits.reduce(
        (sum, credit) => sum + Number(credit.amount || 0), 0
      );

      return `Total pending customer credit is ${formatMoney(total)} across ${db.credits.length} records.`;
    }

    if (text.includes("total product") || text.includes("how many products")) {
      return `You currently have ${db.stock.length} different products in your inventory.`;
    }

    if (text.includes("total stock")) {
      const total = db.stock.reduce(
        (sum, product) => sum + Number(product.quantity || 0), 0
      );

      return `Your inventory contains ${total} units in total. Remember, units may differ between products.`;
    }

    if (text.includes("supplier")) {
      return `You have ${db.suppliers.length} supplier purchase records.`;
    }

    if (text.includes("help") || text.includes("what can you do")) {
      return "Try asking:\n• Today's sales\n• Monthly revenue\n• Show low stock\n• Show expiry alerts\n• Top-selling products\n• Pending credit\n• Total products\n• Total stock";
    }

    return "I couldn't understand that question. Try asking about sales, revenue, stock, expiry, suppliers or credit.";
  }

  function requestConfirmation(action) {
    pendingAction = action;

    addMessage(
      `${action.description}\n\nType YES to confirm or NO to cancel.`
    );
  }

  function processConfirmation(message) {
    const answer = message.trim().toLowerCase();

    if (answer === "no" || answer === "cancel") {
      pendingAction = null;
      return "Action cancelled. No changes were made.";
    }

    if (answer !== "yes") {
      return "Please type YES to confirm or NO to cancel.";
    }

    const action = pendingAction;
    pendingAction = null;

    try {
      action.execute();
      window.saveDatabase();
      window.refreshEverything();

      return "Done! The transaction was saved successfully. 🌿";
    } catch (error) {
      console.error("ShopAI action failed:", error);
      return "Sorry, I couldn't complete that action. Please check your product and stock.";
    }
  }

  function parseCommand(message) {
    const text = message.trim();

    // Record sale:
    // sell 3 Oreo
    // record 3 Oreo sold

    let match = text.match(
      /^(?:sell|record)\s+(\d+(?:\.\d+)?)\s+(.+?)(?:\s+sold)?$/i
    );

    if (match) {
      const quantity = Number(match[1]);
      const product = findProduct(match[2]);

      if (!product) return "I couldn't find that exact product in your stock.";

      if (quantity <= 0) return "Please enter a valid quantity.";

      if (quantity > product.quantity) {
        return `Only ${product.quantity} ${window.unitLabel(product.unit)} of ${product.name} are available.`;
      }

      const total = quantity * product.sellingPrice;

      requestConfirmation({
        description:
          `Sale details:\nProduct: ${product.name}\nQuantity: ${quantity} ${window.unitLabel(product.unit)}\nPrice per unit: ${formatMoney(product.sellingPrice)}\nTotal: ${formatMoney(total)}`,
        execute: () => {
          product.quantity -= quantity;

          window.db.sales.push({
            id: window.createId(),
            productId: product.id,
            productName: product.name,
            quantity,
            unit: product.unit,
            unitPrice: product.sellingPrice,
            total,
            date: new Date().toISOString()
          });
        }
      });

      return null;
    }

    // Supplier stock addition:
    // add 20 Oreo to stock

    match = text.match(
      /^add\s+(\d+(?:\.\d+)?)\s+(.+?)\s+to stock$/i
    );

    if (match) {
      const quantity = Number(match[1]);
      const product = findProduct(match[2]);

      if (!product) return "I couldn't find that product.";
      if (quantity <= 0) return "Enter a valid quantity.";

      requestConfirmation({
        description:
          `Stock addition:\nProduct: ${product.name}\nQuantity: ${quantity} ${window.unitLabel(product.unit)}`,
        execute: () => {
          product.quantity += quantity;
        }
      });

      return null;
    }

    return answerQuestion(text);
  }

  form.addEventListener("submit", event => {
    event.preventDefault();

    const message = input.value.trim();
    if (!message) return;

    addMessage(message, "user");
    input.value = "";

    const response = pendingAction
      ? processConfirmation(message)
      : parseCommand(message);

    if (response) addMessage(response);
  });

  window.shopAIReply = message => {
    if (!message) return;

    addMessage(message, "user");

    const response = pendingAction
      ? processConfirmation(message)
      : parseCommand(message);

    if (response) addMessage(response);
  };

  voiceButton?.addEventListener("click", () => {
    const Recognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!Recognition) {
      addMessage("Voice input requires a supported browser such as Chrome.");
      return;
    }

    const recognition = new Recognition();
    recognition.lang = "en-IN";
    recognition.interimResults = false;

    recognition.onresult = event => {
      input.value = event.results[0][0].transcript;
      form.requestSubmit();
    };

    recognition.onerror = () => {
      addMessage("I couldn't hear you clearly. Please try again.");
    };

    recognition.start();
  });

  addMessage(
    "Hello! 🌿 I'm ShopAI. Ask me about your shop, or try: sell 3 Oreo, add 10 Rice to stock, or show today's revenue."
  );
})();

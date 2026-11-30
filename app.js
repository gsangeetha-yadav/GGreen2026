const $ = id => document.getElementById(id);

const money = n =>
  '₹' + Number(n || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2
  });

const dateKey = value => {
  const d = new Date(value);
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
};

const monthKey = value => {
  const d = new Date(value);
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0');
};

const safe = value =>
  String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

let db = {
  stock: [],
  sales: [],
  credits: []
};

let toastTimer;

/* =========================
   DATABASE STORAGE
========================= */

function loadData() {
  try {
    const old = JSON.parse(
      localStorage.getItem('greengrocerDB') || '{}'
    );

    db.stock = Array.isArray(old.stock) ? old.stock : [];
    db.sales = Array.isArray(old.sales) ? old.sales : [];
    db.credits = Array.isArray(old.credits) ? old.credits : [];

  } catch (error) {
    db = { stock: [], sales: [], credits: [] };
  }
}

function saveData() {
  localStorage.setItem(
    'greengrocerDB',
    JSON.stringify(db)
  );

  refreshAll();
}

/* =========================
   NOTIFICATIONS
========================= */

function toast(message) {
  const el = $('toast');

  if (!el) {
    alert(message);
    return;
  }

  el.textContent = message;
  el.classList.remove('hidden');

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, 3500);
}

/* =========================
   REGISTRATION
========================= */

function register() {
  const name = $('regName').value.trim();
  const email = $('regEmail').value.trim();
  const mobile = $('regMobile').value.trim();

  if (!name) {
    $('loginError').textContent = 'Enter your full name.';
    return;
  }

  if (!/^\d{10}$/.test(mobile)) {
    $('loginError').textContent =
      'Incorrect mobile number. Enter exactly 10 digits.';
    return;
  }

  if (
    email &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    $('loginError').textContent =
      'Enter a valid email address.';
    return;
  }

  localStorage.setItem(
    'greengrocerUser',
    JSON.stringify({ name, email, mobile })
  );

  startApp();
}

function startApp() {
  let user = null;

  try {
    user = JSON.parse(
      localStorage.getItem('greengrocerUser') || 'null'
    );
  } catch (error) {}

  if (user) {
    $('login').style.display = 'none';
    $('profileName').textContent = user.name;
    $('avatar').textContent = user.name.charAt(0).toUpperCase();
    $('greeting').textContent = 'Welcome, ' + user.name + '!';
  } else {
    $('login').style.display = 'grid';
  }

  $('todayLabel').textContent =
    new Date().toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

  loadData();
  refreshAll();
}

/* =========================
   PAGE NAVIGATION
========================= */

function go(page, button) {
  document.querySelectorAll('.page').forEach(element => {
    element.classList.remove('active');
  });

  $('page-' + page).classList.add('active');

  document.querySelectorAll('.nav button').forEach(element => {
    element.classList.toggle(
      'active',
      element.dataset.page === page
    );
  });

  if (button) button.classList.add('active');

  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  });

  if (page === 'sales') renderSalesViews();
  if (page === 'stock') renderStock();
  if (page === 'reports') renderReports();
}

/* =========================
   STOCK MANAGEMENT
========================= */

function addStock() {
  const name = $('stockName').value.trim();
  const qty = Number($('stockQty').value);
  const cost = Number($('stockCost').value || 0);

  if (
    !name ||
    !Number.isInteger(qty) ||
    qty <= 0 ||
    !Number.isFinite(cost) ||
    cost < 0
  ) {
    toast('Enter a product name and valid quantity.');
    return;
  }

  const item = db.stock.find(
    x => x.name.toLowerCase() === name.toLowerCase()
  );

  if (item) {
    item.qty += qty;
    if (cost > 0) item.cost = cost;
  } else {
    db.stock.push({
      id: String(Date.now()),
      name,
      qty,
      cost
    });
  }

  $('stockName').value = '';
  $('stockQty').value = '';
  $('stockCost').value = '';

  saveData();
  toast('Stock added successfully.');
}

function removeStock(id) {
  if (!confirm('Remove this product from inventory?')) return;

  db.stock = db.stock.filter(x => x.id !== id);

  saveData();
}

function renderStock() {
  $('stockTable').innerHTML = db.stock.map(x => `
    <tr>
      <td><b>${safe(x.name)}</b></td>
      <td>${x.qty}</td>
      <td>${money(x.cost)}</td>
      <td>
        <span class="pill ${
          x.qty === 0 ? 'out' :
          x.qty <= 5 ? 'low' : ''
        }">
          ${
            x.qty === 0 ? 'Out of stock' :
            x.qty <= 5 ? 'Low stock' : 'In stock'
          }
        </span>
      </td>
      <td>
        <button class="btn danger"
          onclick="removeStock('${x.id}')">
          Remove
        </button>
      </td>
    </tr>
  `).join('') ||
    '<tr><td colspan="5" class="empty">No products added yet.</td></tr>';

  $('productList').innerHTML = db.stock.map(x =>
    `<option value="${safe(x.name)}"></option>`
  ).join('');

  renderPrediction();
}

/* =========================
   SALES MANAGEMENT
========================= */

function recordSale(product, quantity, total) {
  const name = (product ?? $('saleProduct').value).trim();
  const qty = Number(quantity ?? $('saleQty').value);
  const amount = Number(total ?? $('saleAmount').value);

  if (
    !name ||
    !Number.isInteger(qty) ||
    qty <= 0 ||
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    toast('Enter product, quantity and valid total price.');
    return false;
  }

  // Exact product matching
  const item = db.stock.find(
    x => x.name.toLowerCase() === name.toLowerCase()
  );

  if (!item) {
    const message =
      'No stock available for "' + name +
      '". This exact product was not found in inventory.';

    toast(message);
    aiReply(message);
    return false;
  }

  // Check available quantity
  if (item.qty < qty) {
    const message =
      'Only ' + item.qty + ' ' + item.name +
      ' available in stock. You requested ' + qty +
      '. Sale was not recorded.';

    toast(message);
    aiReply(message);
    return false;
  }

  // Reduce stock
  item.qty -= qty;

  // Save transaction
  db.sales.unshift({
    id: String(Date.now() + Math.random()),
    name: item.name,
    qty: qty,
    amount: amount,
    unit: amount / qty,
    at: new Date().toISOString()
  });

  $('saleProduct').value = '';
  $('saleQty').value = '';
  $('saleAmount').value = '';

  saveData();

  toast(
    'Sale saved. Remaining ' +
    item.name + ' stock: ' + item.qty
  );

  aiReply(
    'Sale recorded successfully. ' +
    qty + ' ' + item.name +
    ' sold for ' + money(amount) +
    '. Remaining stock: ' + item.qty + '.'
  );

  return true;
}

/* =========================
   SALES HISTORY TABS
========================= */

function salesTab(tab, button) {
  document.querySelectorAll('.sales-view').forEach(element => {
    element.classList.add('hidden');
  });

  $('sales-' + tab).classList.remove('hidden');

  document.querySelectorAll('.tabs button').forEach(element => {
    element.classList.remove('active');
  });

  button.classList.add('active');

  renderSalesViews();
}

function renderSalesViews() {
  renderDailySales();
  renderMonthlySales();
  renderDateHistory();
  renderAllSales();
}

/* DAILY SALES */

function renderDailySales() {
  const today = dateKey(new Date());

  const todayList = db.sales.filter(
    x => dateKey(x.at) === today
  );

  $('dailyCount').textContent = todayList.length;

  $('dailyRevenue').textContent = money(
    todayList.reduce((a, x) => a + x.amount, 0)
  );

  const groups = {};

  db.sales.forEach(sale => {
    const key = dateKey(sale.at);

    if (!groups[key]) groups[key] = [];

    groups[key].push(sale);
  });

  const rows = Object.entries(groups).sort(
    (a, b) => b[0].localeCompare(a[0])
  );

  $('dailyTable').innerHTML = rows.map(([day, list]) => {
    const revenue = list.reduce(
      (a, x) => a + x.amount, 0
    );

    const units = list.reduce(
      (a, x) => a + x.qty, 0
    );

    return `
      <tr>
        <td>${day}</td>
        <td>${list.length}</td>
        <td>${units}</td>
        <td><b>${money(revenue)}</b></td>
        <td>
          <button class="btn light"
            onclick="openDate('${day}')">
            View
          </button>
        </td>
      </tr>
    `;
  }).join('') ||
    '<tr><td colspan="5" class="empty">No daily sales recorded yet.</td></tr>';
}

/* MONTHLY SALES */

function renderMonthlySales() {
  const groups = {};

  db.sales.forEach(sale => {
    const key = monthKey(sale.at);

    if (!groups[key]) groups[key] = [];

    groups[key].push(sale);
  });

  const rows = Object.entries(groups).sort(
    (a, b) => b[0].localeCompare(a[0])
  );

  $('monthCount').textContent = rows.length;

  $('monthRevenue').textContent = money(
    db.sales.reduce((a, x) => a + x.amount, 0)
  );

  $('monthlyTable').innerHTML = rows.map(([month, list]) => {
    const revenue = list.reduce(
      (a, x) => a + x.amount, 0
    );

    const units = list.reduce(
      (a, x) => a + x.qty, 0
    );

    return `
      <tr>
        <td>${month}</td>
        <td>${list.length}</td>
        <td>${units}</td>
        <td><b>${money(revenue)}</b></td>
        <td>
          <button class="btn light"
            onclick="openMonth('${month}')">
            View
          </button>
        </td>
      </tr>
    `;
  }).join('') ||
    '<tr><td colspan="5" class="empty">No monthly sales recorded yet.</td></tr>';
}

/* DATE-WISE HISTORY */

function openDate(day) {
  $('historyDate').value = day;

  salesTab(
    'datewise',
    document.querySelector('[data-tab="datewise"]')
  );

  renderDateHistory();
}

function openMonth(month) {
  salesTab(
    'all',
    document.querySelector('[data-tab="all"]')
  );

  const list = db.sales.filter(
    sale => monthKey(sale.at) === month
  );

  $('allSalesTable').innerHTML = makeSalesRows(list);
}

function renderDateHistory() {
  const chosen = $('historyDate').value;

  const list = chosen
    ? db.sales.filter(sale => dateKey(sale.at) === chosen)
    : [];

  $('historyCount').textContent = list.length;

  $('historyRevenue').textContent = money(
    list.reduce((a, x) => a + x.amount, 0)
  );

  $('historyTable').innerHTML = list.length
    ? list.map(sale => `
      <tr>
        <td>${new Date(sale.at).toLocaleTimeString('en-IN')}</td>
        <td>${safe(sale.name)}</td>
        <td>${sale.qty}</td>
        <td>${money(sale.unit)}</td>
        <td>${money(sale.amount)}</td>
      </tr>
    `).join('')
    : '<tr><td colspan="5" class="empty">Choose a date to see its sales history.</td></tr>';
}

/* ALL SALES */

function makeSalesRows(list) {
  return list.map(sale => `
    <tr>
      <td>${new Date(sale.at).toLocaleString('en-IN')}</td>
      <td>${safe(sale.name)}</td>
      <td>${sale.qty}</td>
      <td>${money(sale.unit)}</td>
      <td><b>${money(sale.amount)}</b></td>
    </tr>
  `).join('') ||
    '<tr><td colspan="5" class="empty">No sales recorded yet.</td></tr>';
}

function renderAllSales() {
  $('allSalesTable').innerHTML =
    makeSalesRows(db.sales);
}

/* =========================
   STOCK PREDICTION
========================= */

function renderPrediction() {
  if (!db.stock.length) {
    $('forecast').innerHTML =
      '<div class="forecast-item">Add stock and record sales to generate predictions.</div>';
    return;
  }

  $('forecast').innerHTML = db.stock.map(product => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;

    const sold = db.sales.filter(sale =>
      sale.name.toLowerCase() === product.name.toLowerCase() &&
      new Date(sale.at).getTime() >= cutoff
    ).reduce((a, sale) => a + sale.qty, 0);

    const dailyAverage = sold / 30;

    let message;

    if (product.qty === 0) {
      message = 'Out of stock. Restock immediately.';
    } else if (sold === 0) {
      message = 'No recent sales data. Continue monitoring.';
    } else {
      const days = Math.floor(product.qty / dailyAverage);

      message = days <= 7
        ? 'May run out in approximately ' + days +
          ' days. Consider reordering.'
        : 'Estimated ' + days + ' days of stock remaining.';
    }

    return `
      <div class="forecast-item">
        <b>${safe(product.name)} — ${product.qty} units</b>
        ${message}
        <br>
        <span class="muted">30-day sales: ${sold} units</span>
      </div>
    `;
  }).join('');
}

/* =========================
   UDHAAR
========================= */

function addCredit() {
  const name = $('creditName').value.trim();
  const mobile = $('creditMobile').value.trim();
  const amount = Number($('creditAmount').value);

  if (!name || !Number.isFinite(amount) || amount <= 0) {
    toast('Enter customer name and valid amount.');
    return;
  }

  if (mobile && !/^\d{10}$/.test(mobile)) {
    toast('Mobile number must contain exactly 10 digits.');
    return;
  }

  db.credits.push({
    id: String(Date.now()),
    name,
    mobile,
    amount
  });

  $('creditName').value = '';
  $('creditMobile').value = '';
  $('creditAmount').value = '';

  saveData();
  toast('Customer credit added.');
}

function repay(id) {
  const customer = db.credits.find(x => x.id === id);

  if (!customer) return;

  const amount = Number(
    prompt('Enter repayment amount. Balance: ' + money(customer.amount))
  );

  if (!Number.isFinite(amount) || amount <= 0) return;

  if (amount > customer.amount) {
    toast('Repayment cannot exceed the balance.');
    return;
  }

  customer.amount -= amount;

  if (customer.amount === 0) {
    db.credits = db.credits.filter(x => x.id !== id);
  }

  saveData();
}

function renderCredits() {
  $('creditTable').innerHTML = db.credits.map(customer => `
    <tr>
      <td>${safe(customer.name)}</td>
      <td>${safe(customer.mobile || '—')}</td>
      <td><b>${money(customer.amount)}</b></td>
      <td>
        <button class="btn light"
          onclick="repay('${customer.id}')">
          Repayment
        </button>
      </td>
    </tr>
  `).join('') ||
    '<tr><td colspan="4" class="empty">No customer credit records.</td></tr>';
}

/* =========================
   DASHBOARD
========================= */

function refreshAll() {
  const today = dateKey(new Date());

  const todays = db.sales.filter(
    sale => dateKey(sale.at) === today
  );

  $('dashToday').textContent = money(
    todays.reduce((a, sale) => a + sale.amount, 0)
  );

  $('dashSaleCount').textContent =
    todays.length + ' transactions';

  $('dashProducts').textContent = db.stock.length;

  $('dashLow').textContent =
    db.stock.filter(x => x.qty <= 5).length;

  $('dashCredit').textContent = money(
    db.credits.reduce((a, customer) => a + customer.amount, 0)
  );

  $('recentSales').innerHTML = db.sales.slice(0, 5).map(sale => `
    <tr>
      <td>${safe(sale.name)}</td>
      <td>${sale.qty}</td>
      <td>${money(sale.amount)}</td>
      <td>${new Date(sale.at).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit'
      })}</td>
    </tr>
  `).join('') ||
    '<tr><td colspan="4" class="empty">Your sales will appear here.</td></tr>';

  renderStock();
  renderCredits();
  renderSalesViews();
  renderReports();
}

/* =========================
   REPORTS
========================= */

function renderReports() {
  $('reportRevenue').textContent = money(
    db.sales.reduce((a, sale) => a + sale.amount, 0)
  );

  $('reportTransactions').textContent = db.sales.length;

  $('reportUnits').textContent = db.sales.reduce(
    (a, sale) => a + sale.qty, 0
  );

  $('reportInventory').textContent = db.stock.reduce(
    (a, product) => a + product.qty, 0
  );

  const daily = {};
  const monthly = {};

  db.sales.forEach(sale => {
    const day = dateKey(sale.at);
    const month = monthKey(sale.at);

    if (!daily[day]) {
      daily[day] = { count: 0, total: 0 };
    }

    daily[day].count++;
    daily[day].total += sale.amount;

    if (!monthly[month]) {
      monthly[month] = { count: 0, total: 0 };
    }

    monthly[month].count++;
    monthly[month].total += sale.amount;
  });

  $('reportDaily').innerHTML =
    Object.entries(daily)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([day, value]) => `
        <tr>
          <td>${day}</td>
          <td>${value.count}</td>
          <td>${money(value.total)}</td>
        </tr>
      `).join('') ||
      '<tr><td colspan="3" class="empty">No sales yet.</td></tr>';

  $('reportMonthly').innerHTML =
    Object.entries(monthly)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, value]) => `
        <tr>
          <td>${month}</td>
          <td>${value.count}</td>
          <td>${money(value.total)}</td>
        </tr>
      `).join('') ||
      '<tr><td colspan="3" class="empty">No sales yet.</td></tr>';
}

/* =========================
   SHOPAI CHAT
========================= */

function aiReply(message) {
  const bubble = document.createElement('div');

  bubble.className = 'bubble';
  bubble.textContent = message;

  $('chatLog').appendChild(bubble);
  $('chatLog').scrollTop = $('chatLog').scrollHeight;
}

function userBubble(message) {
  const bubble = document.createElement('div');

  bubble.className = 'bubble user';
  bubble.textContent = message;

  $('chatLog').appendChild(bubble);
  $('chatLog').scrollTop = $('chatLog').scrollHeight;
}

function sendAI() {
  const text = $('aiInput').value.trim();

  if (!text) return;

  $('aiInput').value = '';

  userBubble(text);
  handleAI(text);
}

function handleAI(raw) {
  const text = raw.trim().toLowerCase();

  /* NAVIGATION */

  const navigation = [
    ['dashboard', ['dashboard', 'home', 'overview']],
    ['sales', ['sales', 'sale']],
    ['stock', ['stock', 'inventory', 'products', 'prediction']],
    ['udhaar', ['udhaar', 'credit', 'customer credit']],
    ['reports', ['reports', 'report', 'revenue']]
  ];

  for (const [page, words] of navigation) {
    if (words.some(word =>
      text === 'open ' + word ||
      text === 'show ' + word ||
      text === 'go to ' + word ||
      text === word
    )) {
      go(page);
      aiReply('Opening ' + page + '.');
      return;
    }
  }

  /* DAILY SALES */

  if (
    text.includes('daily sales') ||
    text.includes('show daily')
  ) {
    go('sales');

    salesTab(
      'daily',
      document.querySelector('[data-tab="daily"]')
    );

    aiReply('Here are your daily sales records.');
    return;
  }

  /* MONTHLY SALES */

  if (
    text.includes('monthly sales') ||
    text.includes('show monthly')
  ) {
    go('sales');

    salesTab(
      'monthly',
      document.querySelector('[data-tab="monthly"]')
    );

    aiReply('Here are your monthly sales records.');
    return;
  }

  /* ALL SALES */

  if (text.includes('all sales')) {
    go('sales');

    salesTab(
      'all',
      document.querySelector('[data-tab="all"]')
    );

    aiReply('Here is your complete sales history.');
    return;
  }

  /* VOICE SALE COMMAND */

  const sale = text.match(
    /^(?:sell|sold|record sale(?: of)?)\s+(\d+)\s+(.+?)\s+for\s+(?:₹|rs\.?\s*)?([\d,]+(?:\.\d{1,2})?)$/i
  );

  if (sale) {
    recordSale(
      sale[2],
      Number(sale[1]),
      Number(sale[3].replace(/,/g, ''))
    );
    return;
  }

  /* EXACT STOCK CHECK */

  const stockCheck = text.match(
    /(?:how many|quantity of|check stock of|stock of)\s+(.+?)(?:\s+(?:are left|left|available))?\??$/i
  );

  if (stockCheck) {
    const name = stockCheck[1].trim();

    const product = db.stock.find(
      x => x.name.toLowerCase() === name.toLowerCase()
    );

    aiReply(
      product
        ? product.name + ': ' + product.qty + ' units available.'
        : 'No stock available for "' + name +
          '". No exact product was found.'
    );

    return;
  }

  /* TODAY'S SALES */

  if (text.includes('today') && text.includes('sale')) {
    const list = db.sales.filter(
      x => dateKey(x.at) === dateKey(new Date())
    );

    aiReply(
      'Today you have ' + list.length +
      ' transactions and sales of ' +
      money(list.reduce((a, x) => a + x.amount, 0)) + '.'
    );

    go('sales');

    salesTab(
      'daily',
      document.querySelector('[data-tab="daily"]')
    );

    return;
  }

  /* LOW STOCK */

  if (text.includes('low stock')) {
    const list = db.stock.filter(x => x.qty <= 5);

    aiReply(
      list.length
        ? list.map(x => x.name + ' (' + x.qty + ')').join(', ')
        : 'No low-stock products.'
    );

    go('stock');
    return;
  }

  /* PREDICTION */

  if (text.includes('predict')) {
    go('stock');

    aiReply(
      'Stock prediction is based on your inventory and the last 30 days of sales.'
    );

    return;
  }

  aiReply(
    'Try: Open Stock, Open Sales, Show Daily Sales, ' +
    'Show Monthly Sales, Show All Sales, ' +
    'Check stock of rice, or Sell 2 rice for 120.'
  );
}

/* =========================
   VOICE RECOGNITION
========================= */

function listenAI() {
  const Speech =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!Speech) {
    toast('Voice recognition is not supported. Try Chrome.');
    return;
  }

  const recognition = new Speech();

  recognition.lang = 'en-IN';
  recognition.interimResults = false;

  recognition.onstart = () => {
    toast('Listening. Speak your command.');
  };

  recognition.onerror = () => {
    toast('Could not hear you. Please try again.');
  };

  recognition.onresult = event => {
    $('aiInput').value =
      event.results[0][0].transcript;

    sendAI();
  };

  recognition.start();
}

/* =========================
   CSV EXPORT
========================= */

function exportCSV(type) {
  const rows = type === 'stock'
    ? [
        ['Product', 'Quantity', 'Unit Cost'],
        ...db.stock.map(x => [x.name, x.qty, x.cost])
      ]
    : [
        ['Date & Time', 'Product', 'Quantity', 'Unit Price', 'Total'],
        ...db.sales.map(x => [
          new Date(x.at).toLocaleString(),
          x.name,
          x.qty,
          x.unit,
          x.amount
        ])
      ];

  const csv = rows.map(row =>
    row.map(value =>
      '"' + String(value).replace(/"/g, '""') + '"'
    ).join(',')
  ).join('\n');

  const url = URL.createObjectURL(
    new Blob([csv], { type: 'text/csv' })
  );

  const link = document.createElement('a');

  link.href = url;
  link.download = 'greengrocer-' + type + '.csv';
  link.click();

  URL.revokeObjectURL(url);
}

/* =========================
   START APPLICATION
========================= */

startApp();

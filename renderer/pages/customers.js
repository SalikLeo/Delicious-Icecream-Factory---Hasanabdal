// Shops & Khata Ledger Management for Ice Cream Factory
window.Customers = {
  shops: [],
  filteredShops: [],
  selectedShopId: null,
  activeLedger: null,
  filterType: 'all', // 'all' | 'due' | 'zero'
  searchQuery: '',
  txTransactions: [],
  txFilteredTransactions: [],
  txSearchQuery: '',
  txShopFilter: '',
  txTypeFilter: '',
  txDateFrom: '',
  txDateTo: '',
  txPeriodType: 'all', // 'day' | 'month' | 'year' | 'custom' | 'all'
  txSelectedDate: '',
  txSelectedYear: new Date().getFullYear(),
  txStartDate: '',
  txEndDate: '',

  async render(container) {
    this.container = container;
    
    container.innerHTML = `
      <div id="customers-khata-view" class="h-full flex flex-col gap-3.5 w-full overflow-hidden">
        
        <!-- Header Banner -->
        <div class="bg-gradient-to-r from-amber-950 via-slate-900 to-slate-900 text-white p-4 px-5 rounded-2xl shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border border-amber-800/40 shrink-0 no-print">
          <div>
            <div class="flex items-center gap-2 mb-1">
              <span class="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono text-[11px] font-black border border-amber-500/30">SALESMEN</span>
              <h2 class="text-2xl font-black tracking-tight text-white">Salesmen &amp; Khata Accounts</h2>
            </div>
            <p class="text-xs text-slate-300 font-medium">Manage salesmen profiles, track credit balances, collect cash payments, and print A5 ledger statements.</p>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            <button type="button" onclick="Customers.showTransactionsView()"
                    class="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95" title="View All Salesmen Transactions Table">
              <i data-lucide="receipt" class="w-4 h-4 text-amber-600"></i> Transactions
            </button>
            <button type="button" onclick="Customers.printSalesmenBalancesList()"
                    class="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95" title="Print Salesmen Balances & Khata Summary">
              <i data-lucide="printer" class="w-4 h-4 text-slate-600"></i> Print
            </button>
            <button type="button" onclick="Customers.openShopModal()"
                    class="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer active:scale-95">
              <i data-lucide="plus" class="w-4 h-4"></i> Add New Salesman
            </button>
          </div>
        </div>

        <!-- KPI Stats Cards -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Total Salesmen</p>
            <h3 class="text-2xl font-black text-slate-900 mt-1" id="shop-stat-count">0</h3>
            <p class="text-xs font-semibold text-slate-500 mt-1">All salesmen</p>
          </div>

          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Total Balance</p>
            <h3 class="text-2xl font-black text-rose-600 mt-1" id="shop-stat-due">Rs. 0</h3>
            <p class="text-xs font-semibold text-rose-600 mt-1" id="shop-stat-due-today">Today: Rs. 0</p>
          </div>

          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Paid Amount</p>
            <h3 class="text-2xl font-black text-emerald-600 mt-1" id="shop-stat-paid">Rs. 0</h3>
            <p class="text-xs font-semibold text-emerald-600 mt-1" id="shop-stat-paid-today">Today: Rs. 0</p>
          </div>

          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">To Collect</p>
            <h3 class="text-2xl font-black text-amber-600 mt-1" id="shop-stat-pending-shops">0</h3>
            <p class="text-xs font-semibold text-amber-600 mt-1">Salesmen with balance</p>
          </div>
        </div>

        <!-- Master-Detail Split Grid -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0 overflow-hidden">
          
          <!-- Left 5 Cols: Shop List -->
          <div class="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col min-h-0 overflow-hidden">
            <!-- Search & Filters -->
            <div class="p-3 border-b border-slate-100 bg-slate-50 flex flex-col gap-2 shrink-0">
              <div class="relative w-full">
                <i data-lucide="search" class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"></i>
                <input type="text" id="shop-search" oninput="Customers.onSearch(this.value)"
                       placeholder="Search salesman, area, phone..."
                       class="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-amber-400">
              </div>

              <!-- Filter tabs -->
              <div class="flex bg-slate-200/80 p-0.5 rounded-xl text-[11px] font-black border border-slate-300/70 shadow-inner">
                <button type="button" onclick="Customers.setFilter('all')" id="shop-filter-all"
                        class="flex-1 py-1 rounded-lg transition-all cursor-pointer bg-white text-slate-950 shadow-xs border border-slate-200/80 text-center font-black">
                  All Salesmen
                </button>
                <button type="button" onclick="Customers.setFilter('due')" id="shop-filter-due"
                        class="flex-1 py-1 rounded-lg transition-all cursor-pointer text-slate-700 hover:text-slate-950 hover:bg-white/60 text-center font-bold">
                  Due Balances
                </button>
                <button type="button" onclick="Customers.setFilter('zero')" id="shop-filter-zero"
                        class="flex-1 py-1 rounded-lg transition-all cursor-pointer text-slate-700 hover:text-slate-950 hover:bg-white/60 text-center font-bold">
                  Zero Balance
                </button>
              </div>
            </div>

            <!-- Scrollable Shops List -->
            <div id="shops-list-container" class="flex-1 overflow-y-auto custom-scrollbar">
              <!-- Injected by renderShopsList() -->
            </div>

            <!-- Sticky Footer for Total (# and amount) -->
            <div id="shops-list-footer" class="p-2.5 px-3 bg-slate-50 border-t border-slate-200 shrink-0 flex items-center justify-between text-xs">
              <!-- Injected by renderShopsList() -->
            </div>
          </div>

          <!-- Right 7 Cols: Shop Details & Ledger Statement -->
          <div class="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col min-h-0 overflow-hidden" id="shop-detail-panel">
            <!-- Injected by renderShopDetail() -->
          </div>

        </div>

      </div>

      <!-- Full-Page Salesmen Transactions Ledger (Table View) -->
      <div id="customers-transactions-view" class="h-full flex flex-col gap-3.5 w-full overflow-hidden hidden"></div>

      <!-- Shop Add/Edit Modal -->
      <div id="shop-edit-modal" class="fixed inset-0 bg-slate-900/60 hidden items-center justify-center z-[1200] p-4 cursor-pointer" onclick="if(event.target === this) Customers.closeShopModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 flex flex-col cursor-default" onclick="event.stopPropagation()">
          <div class="px-6 py-4 bg-slate-50/90 border-b border-slate-200/80 flex justify-between items-center shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80 flex items-center justify-center font-black shadow-2xs shrink-0">
                <i data-lucide="user-check" class="w-4.5 h-4.5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900 tracking-tight leading-snug" id="shop-modal-title">Add New Salesman</h3>
                <p class="text-[11px] font-semibold text-slate-400 leading-none mt-0.5" id="shop-modal-subtitle">Salesman profile, contact &amp; khata balance</p>
              </div>
            </div>
            <button type="button" onclick="Customers.closeShopModal()" class="w-8 h-8 rounded-full border border-slate-200 bg-white hover:bg-slate-100 active:scale-95 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-all cursor-pointer shadow-2xs" title="Close (Esc)">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>

          <form id="shop-form" onsubmit="Customers.saveShopForm(event)" class="p-5 space-y-3">
            <input type="hidden" id="sm-id">
            
            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Salesman Name *</label>
              <input type="text" id="sm-name" required placeholder="e.g. Tariq Mehmood, Ali Khan..."
                     class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-400">
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Phone Number *</label>
                <input type="text" id="sm-phone" required placeholder="0300-1234567"
                       class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-400 font-mono">
              </div>
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Opening Khata Balance (Rs.)</label>
                <input type="number" step="any" min="0" id="sm-amount" placeholder="0"
                       class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-400 tabular-nums">
              </div>
            </div>

            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Address</label>
              <input type="text" id="sm-address" placeholder="e.g. Main GT Road, Near Bus Stand, Hasan Abdal"
                     class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 outline-none focus:bg-white focus:border-amber-400">
            </div>

            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Notes / Instructions</label>
              <textarea id="sm-notes" rows="2" placeholder="e.g. Delivers every Monday & Thursday morning"
                        class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 outline-none focus:bg-white focus:border-amber-400"></textarea>
            </div>

            <div class="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button type="button" onclick="Customers.closeShopModal()" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer">
                Cancel
              </button>
              <button type="submit" id="sm-submit-btn" class="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-xs cursor-pointer">
                Save Salesman
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Receive Payment Modal -->
      <div id="shop-payment-modal" class="fixed inset-0 bg-slate-900/60 hidden items-center justify-center z-[1200] p-4 cursor-pointer" onclick="if(event.target === this) Customers.closePaymentModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden border border-slate-200 flex flex-col cursor-default" onclick="event.stopPropagation()">
          <div class="px-6 py-4 bg-slate-50/90 border-b border-slate-200/80 flex justify-between items-center shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center font-black shadow-2xs shrink-0">
                <i data-lucide="hand-coins" class="w-4.5 h-4.5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900 tracking-tight leading-snug">Receive Salesman Payment</h3>
                <p class="text-[11px] font-semibold text-slate-400 leading-none mt-0.5">Record cash or online payment received</p>
              </div>
            </div>
            <button type="button" onclick="Customers.closePaymentModal()" class="w-8 h-8 rounded-full border border-slate-200 bg-white hover:bg-slate-100 active:scale-95 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-all cursor-pointer shadow-2xs" title="Close (Esc)">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>

          <form id="payment-form" onsubmit="Customers.savePaymentForm(event)" class="p-5 space-y-3">
            <input type="hidden" id="pf-shop-id">

            <div class="p-3 bg-emerald-50 rounded-2xl border border-emerald-100 flex justify-between items-center text-xs">
              <div>
                <span class="text-[10px] font-black uppercase text-emerald-800 block">Salesman:</span>
                <span class="font-black text-slate-900" id="pf-shop-name">--</span>
              </div>
              <div class="text-right">
                <span class="text-[10px] font-black uppercase text-emerald-800 block">Current Balance:</span>
                <span class="font-black text-rose-600 text-sm tabular-nums" id="pf-current-balance">Rs. 0</span>
              </div>
            </div>

            <div>
              <div class="flex justify-between items-center mb-1">
                <label class="block text-[11px] font-black uppercase text-slate-500">Cash Payment Received (Rs.) *</label>
                <span id="pf-max-hint" class="text-[10px] font-bold text-slate-400"></span>
              </div>
              <input type="number" step="any" min="1" id="pf-amount" required placeholder="Enter amount..."
                     oninput="Customers.onPaymentAmountInput(this.value)"
                     class="w-full px-3 py-2 text-base font-black text-slate-900 bg-white border-2 border-emerald-400 rounded-xl outline-none focus:ring-2 focus:ring-emerald-200 tabular-nums">
              <p id="pf-amount-error" class="text-[11px] font-bold text-rose-600 mt-1.5 hidden flex items-center gap-1"></p>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Payment Method</label>
                <select id="pf-method" onchange="Customers.onPaymentMethodChange(this.value)" class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none">
                  <option value="Cash">💵 Cash</option>
                  <option value="Online">💳 Online</option>
                  <option value="Split">🔀 Both (Cash + Online)</option>
                </select>
                <div id="pf-split-wrap" class="hidden grid-cols-2 gap-1.5 mt-1.5">
                  <input type="number" min="0" step="any" id="pf-split-cash" placeholder="Cash Rs." oninput="Customers.syncSplitPayment('cash')" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 outline-none">
                  <input type="number" min="0" step="any" id="pf-split-online" placeholder="Online Rs." oninput="Customers.syncSplitPayment('online')" class="w-full px-2 py-1 bg-indigo-50/60 border border-indigo-300 rounded-lg text-xs font-bold text-indigo-950 outline-none">
                </div>
              </div>
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Receipt Date &amp; Time</label>
                <input type="datetime-local" id="pf-date" value="${(() => { const n = new Date(); n.setMinutes(n.getMinutes() - n.getTimezoneOffset()); return n.toISOString().slice(0, 16); })()}"
                       class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none">
              </div>
            </div>

            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Notes / Received By</label>
              <input type="text" id="pf-notes" placeholder="e.g. Collected by driver Ali or factory counter"
                     class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 outline-none">
            </div>

            <div class="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button type="button" onclick="Customers.closePaymentModal()" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer">
                Cancel
              </button>
              <button type="submit" id="pf-submit-btn" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 transition-all">
                <i data-lucide="check" class="w-3.5 h-3.5"></i> Record &amp; Print Receipt
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons();
    await this.loadData();
  },

  async loadData() {
    try {
      this.shops = await window.api.getShops() || [];
      // Sort with balance high to low, then alphabetical A-Z
      this.shops.sort((a, b) => {
        const balA = Number(a.amount) || 0;
        const balB = Number(b.amount) || 0;
        if (balB !== balA) return balB - balA;
        return (a.name || '').localeCompare(b.name || '');
      });
      if (!this.selectedShopId && this.shops.length > 0) {
        this.selectedShopId = this.shops[0].id;
      }
    } catch (e) {
      console.error('Failed to load shops:', e);
      this.shops = [];
    } finally {
      this.applyFilters();
    }
  },

  onSearch(val) {
    this.searchQuery = val.toLowerCase().trim();
    this.applyFilters();
  },

  setFilter(filter) {
    this.filterType = filter;
    ['all', 'due', 'zero'].forEach(f => {
      const btn = document.getElementById(`shop-filter-${f}`);
      if (!btn) return;
      if (f === filter) {
        btn.className = 'flex-1 py-1 rounded-lg transition-all cursor-pointer bg-white text-slate-950 shadow-xs border border-slate-200/80 text-center font-black';
      } else {
        btn.className = 'flex-1 py-1 rounded-lg transition-all cursor-pointer text-slate-700 hover:text-slate-950 hover:bg-white/60 text-center font-bold';
      }
    });
    this.applyFilters();
  },

  applyFilters() {
    let list = [...this.shops];

    // Filter by type
    if (this.filterType === 'due') {
      list = list.filter(s => (Number(s.amount) || 0) > 0);
    } else if (this.filterType === 'zero') {
      list = list.filter(s => (Number(s.amount) || 0) <= 0);
    }

    // Search
    if (this.searchQuery) {
      list = list.filter(s => {
        const name = (s.name || '').toLowerCase();
        const owner = (s.owner_name || '').toLowerCase();
        const city = (s.city || '').toLowerCase();
        const phone = (s.phone || '').toLowerCase();
        return name.includes(this.searchQuery) || owner.includes(this.searchQuery) || city.includes(this.searchQuery) || phone.includes(this.searchQuery);
      });
    }

    // Sort with balance high to low, then alphabetical A-Z
    list.sort((a, b) => {
      const balA = Number(a.amount) || 0;
      const balB = Number(b.amount) || 0;
      if (balB !== balA) return balB - balA;
      return (a.name || '').localeCompare(b.name || '');
    });

    this.filteredShops = list;
    this.updateKPIs();
    this.renderShopsList();
    this.renderShopDetail();
  },

  updateKPIs() {
    let totalDue = 0;
    let totalDueToday = 0;
    let totalPaid = 0;
    let totalPaidToday = 0;
    let pendingShops = 0;

    this.shops.forEach(s => {
      const bal = Number(s.amount) || 0;
      if (bal > 0) {
        totalDue += bal;
        pendingShops++;
      }
      totalDueToday += (Number(s.today_balance) || 0);
      totalPaid += (Number(s.total_paid) || 0);
      totalPaidToday += (Number(s.today_paid) || 0);
    });

    const cntEl = document.getElementById('shop-stat-count');
    const dueEl = document.getElementById('shop-stat-due');
    const dueTodayEl = document.getElementById('shop-stat-due-today');
    const paidEl = document.getElementById('shop-stat-paid');
    const paidTodayEl = document.getElementById('shop-stat-paid-today');
    const pendEl = document.getElementById('shop-stat-pending-shops');

    if (cntEl) cntEl.textContent = `${this.shops.length} Salesmen`;
    if (dueEl) dueEl.textContent = `Rs. ${Math.round(totalDue).toLocaleString()}`;
    if (dueTodayEl) dueTodayEl.textContent = `Today: Rs. ${Math.round(totalDueToday).toLocaleString()}`;
    if (paidEl) paidEl.textContent = `Rs. ${Math.round(totalPaid).toLocaleString()}`;
    if (paidTodayEl) paidTodayEl.textContent = `Today: Rs. ${Math.round(totalPaidToday).toLocaleString()}`;
    if (pendEl) pendEl.textContent = `${pendingShops} Salesmen`;
  },

  renderShopsList() {
    const container = document.getElementById('shops-list-container');
    const footer = document.getElementById('shops-list-footer');
    if (!container) return;

    if (this.filteredShops.length === 0) {
      container.innerHTML = `
        <div class="p-8 text-center text-slate-400 font-bold text-xs">
          No shops found matching your search.
        </div>
      `;
      if (footer) {
        footer.innerHTML = `
          <div class="flex items-center justify-between w-full text-slate-400 font-bold text-[11px]">
            <span>Total: 0 Shops</span>
            <span>Rs. 0</span>
          </div>
        `;
      }
      return;
    }

    let totalAmount = 0;
    container.innerHTML = this.filteredShops.map((s, idx) => {
      const isSelected = s.id === this.selectedShopId;
      const bal = Number(s.amount) || 0;
      totalAmount += bal;
      return `
        <div onclick="Customers.selectShop(${s.id})"
             class="relative py-2.5 px-3 transition-all cursor-pointer flex items-center justify-between gap-3 border-b border-slate-100 ${isSelected ? 'bg-amber-500/10 font-bold' : 'hover:bg-slate-50'}">
          ${isSelected ? '<span class="absolute left-0 top-0 bottom-0 w-1 bg-amber-500 rounded-r shadow-xs"></span>' : ''}
          <div class="min-w-0 flex-1">
            <h4 class="font-black text-sm text-slate-950 tracking-tight truncate">${s.name}</h4>
            <div class="text-[10px] text-slate-500 font-medium flex items-center gap-1.5 mt-0.5 leading-tight">
              <span>${s.address || s.city || 'Salesman'}</span>
              ${s.phone ? `<span>•</span><span class="font-mono text-slate-400">${window.app && app.formatPhone ? app.formatPhone(s.phone) : s.phone}</span>` : ''}
            </div>
          </div>

          <div class="text-right shrink-0">
            <span class="text-[10px] font-black uppercase text-slate-600 block">Balance</span>
            <span class="font-black text-xs tabular-nums ${bal > 0 ? 'text-rose-600' : 'text-emerald-700'}">
              Rs. ${Math.round(bal).toLocaleString()}
            </span>
          </div>
        </div>
      `;
    }).join('');

    if (footer) {
      footer.innerHTML = `
        <div class="flex items-center gap-1.5">
          <span class="text-[10px] font-black uppercase text-slate-600">Total:</span>
          <span class="font-mono font-black text-xs text-slate-800 px-2 py-0.5 rounded-md bg-slate-200/80 border border-slate-300/60">${this.filteredShops.length} Salesmen</span>
        </div>
        <div class="text-right">
          <span class="text-[10px] font-black uppercase text-slate-600 block leading-tight">Total Balance</span>
          <span class="font-black text-xs font-mono tabular-nums ${totalAmount > 0 ? 'text-rose-600' : 'text-emerald-700'}">
            Rs. ${Math.round(totalAmount).toLocaleString()}
          </span>
        </div>
      `;
    }
  },

  async selectShop(id) {
    this.selectedShopId = id;
    this.renderShopsList();
    await this.renderShopDetail();
  },

  async renderShopDetail() {
    const panel = document.getElementById('shop-detail-panel');
    if (!panel) return;

    const shop = this.shops.find(s => s.id === this.selectedShopId);
    if (!shop) {
      panel.innerHTML = `
        <div class="p-12 text-center text-slate-400 font-bold flex flex-col items-center justify-center h-full">
          <i data-lucide="store" class="w-10 h-10 mb-2 opacity-30"></i>
          Select a shop from the list to view profile and khata ledger.
        </div>
      `;
      if (window.lucide) lucide.createIcons();
      return;
    }

    // Load ledger data
    let ledger = null;
    try {
      ledger = await window.api.getShopLedger(shop.id);
    } catch(e) {
      console.warn('Could not load ledger:', e);
    }
    this.activeLedger = ledger;

    const currentBal = Number(shop.amount) || 0;
    const entries = ledger ? ledger.entries : [];

    let totalCartons = 0;
    let totalDebit = 0;
    let totalCredit = 0;
    entries.forEach(e => {
      const isDelivery = e.record_type === 'delivery';
      const isOpening = e.record_type === 'opening_balance';
      if (isDelivery) {
        totalCartons += Number(e.cartons_count) || 0;
        totalDebit += Number(e.total_amount) || 0;
        totalCredit += Number(e.received_amount) || 0;
      } else if (isOpening) {
        totalDebit += Number(e.total_amount) || 0;
      } else {
        totalCredit += Number(e.received_amount) || 0;
      }
    });

    panel.innerHTML = `
      <!-- Top Shop Profile & Quick Action Bar -->
      <div class="p-4 bg-slate-50/90 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shrink-0">
        <div>
          <div class="flex items-center gap-2">
            <h3 class="font-black text-lg text-slate-950 tracking-tight">${shop.name}</h3>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${currentBal > 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-800'}">
              ${currentBal > 0 ? 'Khata Due' : 'Balance Settled'}
            </span>
          </div>
          <p class="text-[11px] text-slate-500 font-medium mt-0.5">
            Phone: <strong>${shop.phone ? (window.app && app.formatPhone ? app.formatPhone(shop.phone) : shop.phone) : 'N/A'}</strong> • Address: <strong>${shop.address || shop.city || 'N/A'}</strong>
          </p>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          ${currentBal > 0 ? `
            <button type="button" onclick="Customers.openPaymentModal(${shop.id})"
                    class="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95">
              <i data-lucide="hand-coins" class="w-3.5 h-3.5"></i> Receive Cash
            </button>
          ` : `
            <button type="button" disabled title="Khata balance is already Rs. 0 (all clear)"
                    class="px-3 py-1.5 bg-slate-100 text-slate-400 font-bold text-xs rounded-xl border border-slate-200 flex items-center gap-1.5 cursor-not-allowed opacity-75">
              <i data-lucide="check-circle-2" class="w-3.5 h-3.5 text-emerald-600"></i> Balance Clear
            </button>
          `}
          <button type="button" onclick="Customers.printShopStatement(${shop.id})"
                  class="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer">
            <i data-lucide="printer" class="w-3.5 h-3.5 text-amber-400"></i> Print Khata
          </button>
          <button type="button" onclick="Customers.openShopModal(${shop.id})"
                  class="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="Edit Salesman Details">
            <i data-lucide="pencil" class="w-4 h-4"></i>
          </button>
          <button type="button" onclick="Customers.deleteShop(${shop.id}, '${shop.name}')"
                  class="w-8 h-8 rounded-xl bg-rose-50 border border-rose-200/70 text-rose-600 hover:bg-rose-100 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="Delete Salesman">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </div>

      <!-- Outstanding Khata Banner -->
      <div class="p-3 px-4 bg-amber-50/70 border-b border-amber-100 flex items-center justify-between shrink-0">
        <div class="flex items-center gap-2">
          <i data-lucide="wallet" class="w-4 h-4 text-amber-600"></i>
          <span class="text-xs font-black text-amber-950">Current Outstanding Balance:</span>
        </div>
        <div class="font-black text-base ${currentBal > 0 ? 'text-rose-600' : 'text-emerald-700'} tabular-nums">
          Rs. ${Math.round(currentBal).toLocaleString()}
        </div>
      </div>

      <!-- Ledger Transactions Table -->
      <div class="flex-1 overflow-y-auto custom-scrollbar min-h-0">
        <table class="w-full text-left text-xs border-collapse border border-slate-200">
          <thead class="sticky top-0 z-20 bg-amber-100 text-[11px] font-black uppercase tracking-wider text-amber-950 shadow-xs border-b-2 border-amber-300 select-none">
            <tr class="bg-amber-100 border-b-2 border-amber-300">
              <th class="bg-amber-100 py-2.5 px-2 text-center w-10 border-r border-amber-200 text-amber-950 font-black">#</th>
              <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 whitespace-nowrap min-w-[95px] text-amber-950 font-black">Date</th>
              <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 text-amber-950 font-black">Invoice #</th>
              <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 text-amber-950 font-black">Description</th>
              <th class="bg-amber-100 py-2.5 px-2 text-center border-r border-amber-200 text-amber-950 font-black">Cartons</th>
              <th class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 text-amber-950 font-black">Billed</th>
              <th class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 text-amber-950 font-black">Paid</th>
              <th class="bg-amber-100 py-2.5 px-3 text-center text-amber-950 font-black">Action</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
            ${entries.length > 0 ? entries.map((e, idx) => {
              const isDelivery = e.record_type === 'delivery';
              const isOpening = e.record_type === 'opening_balance';
              return `
                <tr class="hover:bg-slate-50/70 transition-colors ${isOpening ? 'bg-amber-50/40' : ''}">
                  <td class="py-1.5 px-2 text-center text-slate-600 font-bold border-r border-slate-200 text-xs">${idx + 1}</td>
                  <td class="py-1.5 px-3 text-[11px] font-bold text-slate-600 border-r border-slate-200 whitespace-nowrap">${app.formatDateTime(e.date, e.created_at)}</td>
                  <td class="py-1.5 px-3 font-mono font-black text-slate-900 border-r border-slate-200">${e.invoice_no}</td>
                  <td class="py-1.5 px-3 border-r border-slate-200">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${
                      isOpening ? 'bg-amber-100 text-amber-900 border border-amber-300' :
                      isDelivery ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'
                    }">
                      ${isOpening ? '🏛️ Starting Balance' : isDelivery ? '📦 Delivery Order' : '💵 Cash Received'}
                    </span>
                    <div class="text-[10px] text-slate-500 mt-0.5 leading-tight font-medium">
                      ${isOpening ? 'Opening balance recorded' : isDelivery ? (e.car_number ? `${e.car_number}${e.driver_name ? ` (${e.driver_name})` : ''}` : 'Direct Warehouse') : (e.notes ? e.notes : (e.payment_method ? `Paid via ${e.payment_method}` : 'Cash Payment'))}
                    </div>
                  </td>
                  <td class="py-1.5 px-2 text-center font-bold text-blue-700 border-r border-slate-200 text-xs">
                    ${isDelivery ? (e.cartons_count || 0) : '-'}
                  </td>
                  <td class="py-1.5 px-3 text-right font-black ${isDelivery || isOpening ? 'text-slate-900' : 'text-slate-500'} text-xs tabular-nums border-r border-slate-200">
                    ${(isDelivery || isOpening) ? `Rs. ${Math.round(e.total_amount).toLocaleString()}` : '-'}
                  </td>
                  <td class="py-1.5 px-3 text-right font-black ${!isDelivery && !isOpening || e.received_amount > 0 ? 'text-emerald-700' : 'text-slate-500'} text-xs tabular-nums border-r border-slate-200">
                    ${isOpening ? '-' : `Rs. ${Math.round(e.received_amount).toLocaleString()}`}
                  </td>
                  <td class="py-1.5 px-3 text-center">
                    ${isOpening ? `
                      <button type="button" onclick="Customers.openShopModal(${shop.id})"
                              class="w-7 h-7 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs mx-auto"
                              title="Edit Opening Balance (Shop Settings)">
                        <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                      </button>
                    ` : isDelivery ? `
                      <div class="flex items-center justify-center gap-1">
                        <button type="button" onclick="ShopSales.printDeliveryInvoice(${e.id})"
                                class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                                title="Print Delivery Bill (A5)">
                          <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" onclick="Proposals.openEditDeliveryModal(${e.id})"
                                class="w-7 h-7 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                                title="Edit Sale Order (Open in Sale Tab)">
                          <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" onclick="Proposals.deleteDeliveryOrder(${e.id}, '${e.invoice_no}')"
                                class="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                                title="Delete Delivery Order">
                          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                      </div>
                    ` : `
                      <div class="flex items-center justify-center gap-1">
                        <button type="button" onclick="Customers.printPaymentReceipt(${e.id})"
                                class="w-7 h-7 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                                title="Print Payment Receipt (A5)">
                          <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" onclick="Customers.openEditPaymentModal(${e.id})"
                                class="w-7 h-7 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                                title="Edit Payment Receipt">
                          <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" onclick="Customers.deletePayment(${e.id})"
                                class="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                                title="Delete Payment (reverts balance)">
                          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                      </div>
                    `}
                  </td>
                </tr>
              `;
            }).join('') : `
              <tr>
                <td colspan="8" class="p-8 text-center text-slate-400 font-bold">
                  No delivery orders or payments recorded yet for this shop.
                </td>
              </tr>
            `}
          </tbody>
          ${entries.length > 0 ? `
            <tfoot class="sticky bottom-0 bg-slate-100/95 font-black text-slate-900 border-t-2 border-slate-300 shadow-sm z-10">
              <tr class="bg-slate-100/95 text-slate-900 border-t-2 border-slate-300">
                <td colspan="4" class="py-2.5 px-3 uppercase tracking-wider font-black text-[11px] border-r border-slate-200 text-left">
                  <div class="flex items-center gap-1.5 font-black text-slate-900 text-xs">
                    <span class="text-amber-700 font-black">TOTAL:</span>
                    <span>${entries.length} ${entries.length === 1 ? 'RECORD' : 'RECORDS'}</span>
                  </div>
                </td>
                <td class="py-2.5 px-2 text-center font-black text-xs text-blue-800 bg-blue-100/40 border-r border-slate-200 tabular-nums">
                  ${totalCartons}
                </td>
                <td class="py-2.5 px-3 text-right font-black text-slate-900 text-xs tabular-nums border-r border-slate-200">
                  Rs. ${Math.round(totalDebit).toLocaleString()}
                </td>
                <td class="py-2.5 px-3 text-right font-black text-emerald-700 text-xs tabular-nums border-r border-slate-200">
                  Rs. ${Math.round(totalCredit).toLocaleString()}
                </td>
                <td class="py-2.5 px-3 text-center text-slate-400 font-bold text-xs">—</td>
              </tr>
            </tfoot>
          ` : ''}
        </table>
      </div>
    `;

    if (window.lucide) lucide.createIcons();
  },

  // Modal handlers
  openShopModal(shopId = null) {
    if (shopId) {
      app.authorizeAction(() => this._renderShopModal(shopId), 'editing shop');
    } else {
      this._renderShopModal(null);
    }
  },

  _renderShopModal(shopId = null) {
    const modal = document.getElementById('shop-edit-modal');
    const title = document.getElementById('shop-modal-title');
    const subtitle = document.getElementById('shop-modal-subtitle');
    const submitBtn = document.getElementById('sm-submit-btn');
    const fId = document.getElementById('sm-id');
    const fName = document.getElementById('sm-name');
    const fPhone = document.getElementById('sm-phone');
    const fAmount = document.getElementById('sm-amount');
    const fAddress = document.getElementById('sm-address');
    const fNotes = document.getElementById('sm-notes');

    if (shopId) {
      const s = this.shops.find(x => x.id === shopId);
      if (title) title.textContent = 'Edit Salesman Details';
      if (subtitle) subtitle.textContent = 'Update salesman contact, address & notes';
      if (submitBtn) submitBtn.textContent = 'Update Salesman';
      if (fId) fId.value = s.id;
      if (fName) fName.value = s.name || '';
      if (fPhone) fPhone.value = s.phone || '';
      if (fAmount) fAmount.value = s.opening_balance !== undefined && s.opening_balance !== null ? s.opening_balance : (s.amount || 0);
      if (fAddress) fAddress.value = s.address || s.city || '';
      if (fNotes) fNotes.value = s.notes || '';
    } else {
      if (title) title.textContent = 'Add New Salesman';
      if (subtitle) subtitle.textContent = 'Salesman profile, contact & khata balance';
      if (submitBtn) submitBtn.textContent = 'Save Salesman';
      if (fId) fId.value = '';
      if (fName) fName.value = '';
      if (fPhone) fPhone.value = '';
      if (fAmount) fAmount.value = '0';
      if (fAddress) fAddress.value = '';
      if (fNotes) fNotes.value = '';
    }

    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
    if (window.lucide) lucide.createIcons({ root: modal });
  },

  closeShopModal() {
    const modal = document.getElementById('shop-edit-modal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  },

  async saveShopForm(e) {
    e.preventDefault();
    try {
      app.showLoading();
      const id = document.getElementById('sm-id')?.value;
      const name = document.getElementById('sm-name')?.value?.trim();
      const phone = document.getElementById('sm-phone')?.value?.trim();
      if (!name) {
        app.showAlert({ title: 'Name Required', message: 'Please enter a valid name for the salesman.' });
        return;
      }

      const dup = (this.shops || []).find(s => (!id || s.id !== Number(id)) && s.name.trim().toLowerCase() === name.toLowerCase());
      if (dup) {
        return app.showAlert({ title: 'Duplicate Salesman', message: `A salesman with the name "<b>${name}</b>" already exists.<br><br>Duplicate salesman names are not allowed.` });
      }
      if (!phone) {
        app.showAlert({ title: 'Phone Required', message: 'Please enter a valid phone number for the salesman.' });
        return;
      }
      const existingShop = id ? this.shops.find(x => x.id === Number(id)) : null;
      const openingBal = Number(document.getElementById('sm-amount')?.value) || 0;
      const addressVal = document.getElementById('sm-address')?.value?.trim() || '';
      const data = {
        name: name,
        owner_name: existingShop?.owner_name || '',
        phone: phone,
        city: addressVal ? addressVal.split(',')[0].trim() : (existingShop?.city || 'Hasan Abdal'),
        opening_balance: openingBal,
        amount: openingBal,
        address: addressVal,
        notes: document.getElementById('sm-notes')?.value?.trim() || ''
      };
      if (id) data.id = Number(id);

      const savedId = await window.api.saveShop(data);
      this.closeShopModal();
      this.selectedShopId = id ? Number(id) : savedId;
      await this.loadData();
      app.showAlert({ title: 'Saved', message: 'Salesman information updated successfully.' });
    } catch(err) {
      app.showAlert({ title: 'Error', message: err.message });
    } finally {
      app.hideLoading();
    }
  },

  async deleteShop(id, name) {
    app.authorizeAction(() => {
      app.showConfirm({
        title: 'Delete Shop?',
        message: `Are you sure you want to delete shop "${name}"?`,
        confirmText: 'Yes, Delete',
        confirmColor: 'bg-rose-600 hover:bg-rose-700 text-white',
        onConfirm: async () => {
          try {
            app.showLoading();
            await window.api.deleteShop(id);
            this.selectedShopId = null;
            this.activeLedger = null;
            await this.loadData();
            this.renderShopDetail();
          } catch(e) {
            app.showAlert({ title: 'Error', message: e.message });
          } finally {
            app.hideLoading();
          }
        }
      });
    }, 'deleting shop');
  },

  // Payment Modal
  openPaymentModal(shopId) {
    const shop = this.shops.find(s => s.id === shopId);
    if (!shop) return;

    this.activePaymentShop = shop;
    const currentBalance = Number(shop.amount) || 0;

    const modal = document.getElementById('shop-payment-modal');
    const sId = document.getElementById('pf-shop-id');
    const sName = document.getElementById('pf-shop-name');
    const sBal = document.getElementById('pf-current-balance');
    const sAmt = document.getElementById('pf-amount');
    const sDate = document.getElementById('pf-date');
    const sMaxHint = document.getElementById('pf-max-hint');

    if (sId) sId.value = shop.id;
    if (sName) sName.textContent = shop.name;
    if (sBal) sBal.textContent = `Rs. ${Math.round(currentBalance).toLocaleString()}`;
    if (sDate) sDate.value = new Date().toISOString().split('T')[0];
    if (sMaxHint) sMaxHint.textContent = `Max: Rs. ${Math.round(currentBalance).toLocaleString()}`;

    if (sAmt) {
      sAmt.max = currentBalance;
      sAmt.value = currentBalance > 0 ? currentBalance : '';
      sAmt.disabled = currentBalance <= 0;
    }

    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    this.onPaymentAmountInput(sAmt ? sAmt.value : 0);

    if (window.lucide) lucide.createIcons();
  },

  onPaymentAmountInput(val) {
    const shop = this.activePaymentShop;
    const currentBalance = shop ? Number(shop.amount) || 0 : 0;
    const amount = Number(val) || 0;
    const sAmt = document.getElementById('pf-amount');
    const errText = document.getElementById('pf-amount-error');
    const submitBtn = document.getElementById('pf-submit-btn');

    if (currentBalance <= 0) {
      if (errText) {
        errText.textContent = 'This shop has no outstanding balance in khata (Rs. 0).';
        errText.classList.remove('hidden');
      }
      if (sAmt) {
        sAmt.className = "w-full px-3 py-2 text-base font-black text-slate-900 bg-slate-100 border-2 border-slate-300 rounded-xl outline-none tabular-nums";
      }
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.className = "px-5 py-2 bg-slate-200 text-slate-400 font-black text-xs rounded-xl shadow-xs cursor-not-allowed flex items-center gap-1.5 opacity-60";
      }
      return;
    }

    if (amount > currentBalance) {
      if (errText) {
        errText.textContent = `Received payment cannot be more than khata balance of Rs. ${Math.round(currentBalance).toLocaleString()}`;
        errText.classList.remove('hidden');
      }
      if (sAmt) {
        sAmt.className = "w-full px-3 py-2 text-base font-black text-rose-700 bg-rose-50 border-2 border-rose-500 rounded-xl outline-none focus:ring-2 focus:ring-rose-200 tabular-nums";
      }
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.className = "px-5 py-2 bg-slate-200 text-slate-400 font-black text-xs rounded-xl shadow-xs cursor-not-allowed flex items-center gap-1.5 opacity-60";
      }
    } else if (amount <= 0) {
      if (errText) {
        errText.textContent = 'Please enter an amount greater than Rs. 0';
        errText.classList.remove('hidden');
      }
      if (sAmt) {
        sAmt.className = "w-full px-3 py-2 text-base font-black text-slate-900 bg-white border-2 border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-emerald-200 tabular-nums";
      }
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.className = "px-5 py-2 bg-slate-200 text-slate-400 font-black text-xs rounded-xl shadow-xs cursor-not-allowed flex items-center gap-1.5 opacity-60";
      }
    } else {
      if (errText) {
        errText.textContent = '';
        errText.classList.add('hidden');
      }
      if (sAmt) {
        sAmt.className = "w-full px-3 py-2 text-base font-black text-slate-900 bg-white border-2 border-emerald-400 rounded-xl outline-none focus:ring-2 focus:ring-emerald-200 tabular-nums";
      }
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.className = "px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 transition-all";
      }
    }
  },

  onPaymentMethodChange(val) {
    const wrap = document.getElementById('pf-split-wrap');
    if (!wrap) return;
    if (val === 'Split') {
      wrap.classList.remove('hidden');
      wrap.classList.add('grid');
      const total = Math.max(0, Number(document.getElementById('pf-amount')?.value) || 0);
      const cInp = document.getElementById('pf-split-cash');
      const oInp = document.getElementById('pf-split-online');
      if (cInp && oInp) {
        cInp.value = total || '';
        oInp.value = '';
      }
    } else {
      wrap.classList.add('hidden');
      wrap.classList.remove('grid');
    }
  },

  syncSplitPayment(source = 'online') {
    const total = Math.max(0, Number(document.getElementById('pf-amount')?.value) || 0);
    const cInp = document.getElementById('pf-split-cash');
    const oInp = document.getElementById('pf-split-online');
    if (source === 'online') {
      let o = Math.max(0, Number(oInp?.value) || 0);
      if (o > total) { o = total; if (oInp) oInp.value = o || ''; }
      if (cInp) cInp.value = Math.max(0, total - o) || '';
    } else {
      let c = Math.max(0, Number(cInp?.value) || 0);
      if (c > total) { c = total; if (cInp) cInp.value = c || ''; }
      if (oInp) oInp.value = Math.max(0, total - c) || '';
    }
  },

  closePaymentModal() {
    const modal = document.getElementById('shop-payment-modal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  },

  async savePaymentForm(e) {
    e.preventDefault();
    try {
      const shopId = Number(document.getElementById('pf-shop-id')?.value);
      const amount = Number(document.getElementById('pf-amount')?.value);
      const shop = this.shops.find(s => s.id === shopId) || this.activePaymentShop;
      const currentBalance = shop ? Number(shop.amount) || 0 : 0;

      if (currentBalance <= 0) {
        app.showAlert({ title: 'No Balance', message: 'This shop has no outstanding khata balance to receive payment for.' });
        return;
      }

      if (amount > currentBalance) {
        app.showAlert({
          title: 'Amount Exceeds Khata Balance',
          message: `Received payment (Rs. ${amount.toLocaleString()}) cannot be more than the balance in shop's khata (Rs. ${currentBalance.toLocaleString()}).`
        });
        return;
      }

      if (amount <= 0) {
        app.showAlert({ title: 'Invalid Amount', message: 'Payment amount must be greater than Rs. 0' });
        return;
      }

      const rawMethod = document.getElementById('pf-method')?.value || 'Cash';
      let paymentMethod = rawMethod;
      if (rawMethod === 'Split') {
        const c = Math.round(Number(document.getElementById('pf-split-cash')?.value) || 0);
        const o = Math.round(Number(document.getElementById('pf-split-online')?.value) || 0);
        if (c > 0 && o > 0) paymentMethod = `Cash: ${c.toLocaleString()} + Online: ${o.toLocaleString()}`;
        else if (o > 0) paymentMethod = 'Online';
        else if (c > 0) paymentMethod = 'Cash';
        else paymentMethod = 'Cash + Online';
      }
      const date = document.getElementById('pf-date')?.value || new Date().toISOString().split('T')[0];
      const notes = document.getElementById('pf-notes')?.value || '';
      const newBal = Math.max(0, currentBalance - amount);

      app.showConfirm({
        title: 'Confirm Cash Receipt',
        message: `
          <div class="space-y-2.5 text-left mt-2 text-xs">
            <p class="text-slate-600 font-medium">Please confirm receiving recovery payment from salesman:</p>
            <div class="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
              <div class="flex justify-between">
                <span class="text-slate-500 font-bold">Salesman:</span>
                <span class="font-black text-slate-900">${shop.name}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate-500 font-bold">Cash Received:</span>
                <span class="font-mono font-black text-emerald-700">Rs. ${Math.round(amount).toLocaleString()}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate-500 font-bold">Remaining Khata Balance:</span>
                <span class="font-mono font-black ${newBal > 0 ? 'text-rose-600' : 'text-emerald-700'}">Rs. ${Math.round(newBal).toLocaleString()}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate-500 font-bold">Payment Method:</span>
                <span class="font-black text-slate-900">${paymentMethod}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate-500 font-bold">Payment Date:</span>
                <span class="font-mono font-bold text-slate-800">${date}</span>
              </div>
            </div>
          </div>
        `,
        confirmText: 'Receive & Print Receipt',
        confirmColor: 'green',
        onConfirm: async () => {
          try {
            app.showLoading();
            const res = await window.api.receiveShopPayment({
              shop_id: shopId,
              amount,
              payment_method: paymentMethod,
              date,
              notes
            });

            if (res && res.error) {
              app.showAlert({ title: 'Error', message: res.error });
              return;
            }

            this.closePaymentModal();
            await this.loadData();

            // Print A5 Payment Voucher Receipt
            this.printPaymentVoucherReceipt(res);
          } catch(err) {
            app.showAlert({ title: 'Error', message: err.message });
          } finally {
            app.hideLoading();
          }
        }
      });

    } catch(err) {
      app.showAlert({ title: 'Error', message: err.message });
    }
  },

  // -------------------------------------------------------------
  // PRINT A5 KHATA STATEMENT & PAYMENT VOUCHERS
  // -------------------------------------------------------------
  async printShopStatement(shopId) {
    const shop = this.shops.find(s => s.id === shopId);
    if (!shop) return;

    const ledger = await window.api.getShopLedger(shopId);
    const settings = await window.api.getSettings() || {};
    const entries = ledger ? ledger.entries : [];

    let totalBilled = 0;
    let totalPaid = 0;
    entries.forEach(e => {
      if (e.record_type === 'delivery' || e.record_type === 'opening_balance') totalBilled += (e.total_amount || 0);
      totalPaid += (e.received_amount || 0);
    });

    const html = `
      <div class="a5-container" style="padding: 6px 8px 0 8px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; background: #fff; line-height: 1.35;">
        <div class="a5-header" style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px;">
          <div class="a5-title" style="font-size: 17px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">${settings.company_name || 'DELICIOUS SUPERSTAR FOODS'}</div>
          <div class="a5-subtitle" style="font-size: 10px; font-weight: 600; color: #000; margin-top: 2px;">${settings.address || 'Hasan Abdal'} • Phone: ${settings.phone || '0315-6795995'}</div>
        </div>

        <div style="text-align: center; margin: 4px 0 6px 0;">
          <span style="display: inline-block; padding: 3px 14px; background: #fff; border: 1.5px solid #000; border-radius: 9999px; font-size: 11px; font-weight: 800; color: #000; letter-spacing: 0.8px; text-transform: uppercase;">
            SALESMAN KHATA ACCOUNT STATEMENT
          </span>
        </div>

        <div class="a5-meta-box" style="display: flex; justify-content: space-between; font-size: 10.5px; margin-bottom: 8px; border: 1.5px solid #000; padding: 7px 10px; background: #fff; color: #000; line-height: 1.55;">
          <div>
            <div><strong>Salesman Name:</strong> <span style="font-weight: 800;">${shop.name}</span></div>
            <div><strong>Phone / Contact:</strong> ${shop.phone || 'N/A'}</div>
            <div><strong>Address:</strong> ${shop.address || shop.city || 'N/A'}</div>
          </div>
          <div style="text-align: right; line-height: 1.55;">
            <div><strong>Statement Date:</strong> ${app.formatDateTime(new Date())}</div>
            <div><strong>Total Transactions:</strong> ${entries.length} Records</div>
            <div style="font-size: 11.5px; font-weight: 800; color: #000; margin-top: 2px;">
              Outstanding Balance: Rs. ${Math.round(shop.amount || 0).toLocaleString()}
            </div>
          </div>
        </div>

        <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1px solid #000; font-size: 8.5px; margin-top: 4px; margin-bottom: 6px; background: #fff;">
          <thead>
            <tr style="background: #fff; border-bottom: 1.5px solid #000;">
              <th style="border: 1px solid #000; padding: 4.5px 5px; text-align: left; font-weight: 800; font-size: 8.5px; text-transform: uppercase; color: #000;">Date</th>
              <th style="border: 1px solid #000; padding: 4.5px 5px; text-align: left; font-weight: 800; font-size: 8.5px; text-transform: uppercase; color: #000;">Ref / Inv #</th>
              <th style="border: 1px solid #000; padding: 4.5px 5px; text-align: left; font-weight: 800; font-size: 8.5px; text-transform: uppercase; color: #000;">Type / Description</th>
              <th style="border: 1px solid #000; padding: 4.5px 4px; text-align: center; width: 40px; font-weight: 800; font-size: 8.5px; text-transform: uppercase; color: #000;">Ctns</th>
              <th style="border: 1px solid #000; padding: 4.5px 5px; text-align: right; width: 75px; font-weight: 800; font-size: 8.5px; text-transform: uppercase; color: #000;">Debit Billed</th>
              <th style="border: 1px solid #000; padding: 4.5px 5px; text-align: right; width: 75px; font-weight: 800; font-size: 8.5px; text-transform: uppercase; color: #000;">Credit Paid</th>
            </tr>
          </thead>
          <tbody>
            ${entries.map(e => {
              const isDelivery = e.record_type === 'delivery';
              const isOpening = e.record_type === 'opening_balance';
              let desc = 'Cash Payment Received';
              if (isDelivery) desc = `Delivery (${e.car_number || 'Van'})`;
              else if (isOpening) desc = 'Starting Balance (Opening Khata)';
              return `
              <tr>
                <td style="border: 1px solid #000; padding: 4px 5px; font-size: 8px; color: #000; white-space: nowrap;">${app.formatDateTime(e.date, e.created_at)}</td>
                <td style="border: 1px solid #000; padding: 4px 5px; font-size: 8.5px; font-weight: 700; color: #000;">${e.invoice_no}</td>
                <td style="border: 1px solid #000; padding: 4px 5px; font-size: 8.5px; color: #000;">${desc}</td>
                <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-size: 8.5px; color: #000;">${isDelivery ? (e.cartons_count || 0) : '-'}</td>
                <td style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-weight: 600; font-size: 8.5px; color: #000;">${(isDelivery || isOpening) ? `Rs. ${Math.round(e.total_amount).toLocaleString()}` : '-'}</td>
                <td style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-weight: 600; font-size: 8.5px; color: #000;">${!isOpening ? `Rs. ${Math.round(e.received_amount).toLocaleString()}` : '-'}</td>
              </tr>
              `;
            }).join('')}
          </tbody>
        </table>

        <div class="a5-summary-box" style="border: 1px solid #000; padding: 6px 8px; margin-top: 6px; font-size: 9.5px; background: #fff; color: #000;">
          <div class="a5-summary-row" style="display: flex; justify-content: space-between; padding: 2px 0;">
            <span>Total Goods Billed (Debits):</span>
            <span style="font-weight: 700; color: #000;">Rs. ${Math.round(totalBilled).toLocaleString()}</span>
          </div>
          <div class="a5-summary-row" style="display: flex; justify-content: space-between; padding: 2px 0;">
            <span>Total Payments Received (Credits):</span>
            <span style="font-weight: 700; color: #000;">Rs. ${Math.round(totalPaid).toLocaleString()}</span>
          </div>
          <div class="a5-summary-row a5-total" style="display: flex; justify-content: space-between; border-top: 1.5px solid #000; padding-top: 4px; margin-top: 3px; font-weight: 800; font-size: 11.5px; color: #000;">
            <span>Current Outstanding Khata Balance:</span>
            <span>Rs. ${Math.round(shop.amount || 0).toLocaleString()}</span>
          </div>
        </div>

        <div class="a5-signatures" style="margin-top: 32px; display: flex; justify-content: space-between;">
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 38%; text-align: center; font-size: 9px; padding-top: 4px; font-weight: 700; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">Salesman Signature</div>
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 38%; text-align: center; font-size: 9px; padding-top: 4px; font-weight: 700; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">Factory Accountant</div>
        </div>
      </div>
    `;

    app.showA5Preview(html, `Khata Statement - ${shop.name}`);
  },

  async printPaymentReceipt(paymentId, shopId = null) {
    let paymentData = null;

    if (window.api && window.api.getShopPayment) {
      try {
        const fullPay = await window.api.getShopPayment(paymentId);
        if (fullPay) {
          paymentData = {
            receipt_no: fullPay.receipt_no || `REC-${fullPay.id}`,
            date: fullPay.date,
            created_at: fullPay.created_at,
            shop_name: fullPay.shop_name || 'Salesman',
            amount_paid: fullPay.amount,
            payment_method: fullPay.payment_method || 'Cash',
            notes: fullPay.notes || '',
            new_balance: fullPay.shop_balance || 0
          };
        }
      } catch (err) {
        console.warn('Failed to load shop payment directly:', err);
      }
    }

    if (!paymentData) {
      const targetShopId = shopId || this.selectedShopId;
      const shop = (this.shops || []).find(s => s.id === targetShopId);
      const ledger = this.activeLedger || (shop ? await window.api.getShopLedger(shop.id) : null);
      const entry = ledger?.entries?.find(e => e.id === paymentId && e.record_type === 'payment');
      if (!entry) return;

      paymentData = {
        receipt_no: entry.invoice_no,
        date: entry.date,
        created_at: entry.created_at,
        shop_name: shop ? shop.name : 'Salesman',
        amount_paid: entry.received_amount,
        payment_method: entry.payment_method || 'Cash',
        notes: entry.notes || '',
        new_balance: shop ? (shop.amount || 0) : 0
      };
    }

    this.printPaymentVoucherReceipt(paymentData);
  },

  async printPaymentVoucherReceipt(data) {
    const settings = await window.api.getSettings() || {};

    const html = `
      <div class="a5-container" style="padding: 6px 8px 0 8px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; background: #fff; line-height: 1.35;">
        <div class="a5-header" style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px;">
          <div class="a5-title" style="font-size: 17px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">${settings.company_name || 'DELICIOUS SUPERSTAR FOODS'}</div>
          <div class="a5-subtitle" style="font-size: 10px; font-weight: 600; color: #000; margin-top: 2px;">${settings.address || 'Hasan Abdal'} • Phone: ${settings.phone || '0315-6795995'}</div>
        </div>

        <div style="text-align: center; margin: 4px 0 6px 0;">
          <span style="display: inline-block; padding: 3px 14px; background: #fff; border: 1.5px solid #000; border-radius: 9999px; font-size: 11px; font-weight: 800; color: #000; letter-spacing: 0.8px; text-transform: uppercase;">
            OFFICIAL CASH PAYMENT RECEIPT VOUCHER
          </span>
        </div>

        <div class="a5-meta-box" style="display: flex; justify-content: space-between; font-size: 10.5px; margin-bottom: 8px; border: 1.5px solid #000; padding: 7px 10px; background: #fff; color: #000; line-height: 1.55;">
          <div>
            <div><strong>Receipt No:</strong> <span style="font-weight: 800;">${data.receipt_no}</span></div>
            <div><strong>Received From:</strong> <span style="font-weight: 800;">${data.shop_name}</span></div>
          </div>
          <div style="text-align: right; line-height: 1.55;">
            <div><strong>Payment Date &amp; Time:</strong> ${app.formatDateTime(data.date, data.created_at)}</div>
            <div><strong>Payment Mode:</strong> <span style="font-weight: 800;">${data.payment_method}</span></div>
          </div>
        </div>

        <div style="background: #fff; border: 1.5px solid #000; border-radius: 4px; padding: 10px; text-align: center; margin: 8px 0; color: #000;">
          <span style="font-size: 9.5px; font-weight: 800; color: #000; text-transform: uppercase; letter-spacing: 0.8px; display: block;">AMOUNT RECEIVED</span>
          <span style="font-size: 24px; font-weight: 800; color: #000; display: block; margin-top: 2px;">
            Rs. ${Math.round(data.amount_paid).toLocaleString()}
          </span>
          ${data.notes ? `<p style="font-size: 9.5px; color: #000; margin: 4px 0 0 0; font-weight: 600;">Remarks: ${data.notes}</p>` : ''}
        </div>

        <div class="a5-summary-box" style="margin-top: 8px; border: 1px solid #000; padding: 6px 8px; font-size: 9.5px; background: #fff; color: #000;">
          <div class="a5-summary-row" style="display: flex; justify-content: space-between; font-weight: 700; color: #000;">
            <span>Remaining Khata Balance:</span>
            <span style="font-size: 11px;">Rs. ${Math.round(data.new_balance).toLocaleString()}</span>
          </div>
        </div>

        <div style="margin-top: 20px; font-size: 9px; color: #000; text-align: center; border-top: 1px dotted #000; padding-top: 4px; font-weight: 500;">
          Thank you for your payment. This voucher is an official computer-generated receipt.
        </div>

        <div class="a5-signatures" style="margin-top: 36px; display: flex; justify-content: space-between;">
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 38%; text-align: center; font-size: 9px; padding-top: 4px; font-weight: 700; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">Payer / Salesman</div>
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 38%; text-align: center; font-size: 9px; padding-top: 4px; font-weight: 700; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">Authorized Collector</div>
        </div>
      </div>
    `;

    app.showA5Preview(html, `Cash Receipt - ${data.receipt_no}`);
  },

  openEditPaymentModal(paymentId) {
    const shop = (this.shops || []).find(s => s.id === this.selectedShopId) || {};
    const ledger = this.activeLedger;
    const pay = ledger?.entries?.find(e => e.id === Number(paymentId) && e.record_type === 'payment');
    if (!pay) return app.showAlert({ title: 'Error', message: 'Payment record not found.' });

    const rawDate = pay.date ? pay.date.split(' ')[0] : new Date().toISOString().split('T')[0];
    const currentMethod = (pay.payment_method || 'Cash').toLowerCase().includes('online') ? 'Online' : 'Cash';

    const content = `
      <form onsubmit="Customers.saveEditedPayment(event, ${pay.id})" class="space-y-4">
        <div class="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
          <div class="flex items-center justify-between text-xs text-slate-500">
            <span>Shop: <strong class="text-slate-800">${shop.name || 'Customer'}</strong></span>
            <span>Receipt: <strong class="text-slate-800 font-mono">${pay.invoice_no || ('PAY-' + pay.id)}</strong></span>
          </div>
          <div class="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-200">
            <span>Amount Received: <strong class="text-emerald-700">Rs. ${Number(pay.received_amount || 0).toLocaleString()}</strong></span>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Payment Date</label>
            <input type="date" id="edit-shop-pay-date" value="${rawDate}" required
                   class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-emerald-500 bg-white">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Payment Method</label>
            <select id="edit-shop-pay-method" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-emerald-500 bg-white">
              <option value="Cash" ${currentMethod === 'Cash' ? 'selected' : ''}>Cash</option>
              <option value="Online" ${currentMethod === 'Online' ? 'selected' : ''}>Online</option>
            </select>
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Notes / Remarks</label>
          <input type="text" id="edit-shop-pay-notes" value="${pay.notes || ''}"
                 placeholder="Collected by driver, online transaction ID, notes..."
                 class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-emerald-500 bg-white">
        </div>

        <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button type="button" onclick="app.closeModal()"
                  class="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-medium hover:bg-slate-50 cursor-pointer">
            Cancel
          </button>
          <button type="submit"
                  class="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs cursor-pointer">
            Save Changes
          </button>
        </div>
      </form>
    `;

    app.showModal({
      title: `Edit Payment Receipt #${pay.invoice_no || pay.id}`,
      content,
      maxWidth: 'max-w-md'
    });
  },

  async saveEditedPayment(e, paymentId) {
    e.preventDefault();
    const date = document.getElementById('edit-shop-pay-date')?.value;
    const payment_method = document.getElementById('edit-shop-pay-method')?.value || 'Cash';
    const notes = document.getElementById('edit-shop-pay-notes')?.value || '';

    try {
      app.showLoading();
      const res = await window.api.updateShopPayment(paymentId, { date, payment_method, notes });
      if (res && res.error) {
        app.showAlert({ title: 'Error', message: res.error });
        return;
      }
      app.closeModal();
      await this.loadData();
      if (this.selectedShopId) this.selectShop(this.selectedShopId);
      app.showAlert({ title: 'Updated', message: 'Shop payment details updated successfully.' });
    } catch (err) {
      app.showAlert({ title: 'Error', message: err.message });
    } finally {
      app.hideLoading();
    }
  },

  async deletePayment(paymentId) {
    if (window.app && typeof app.checkActionPassword === 'function') {
      const allowed = await app.checkActionPassword('Delete Shop Payment');
      if (!allowed) return;
    }

    const ok = await new Promise(resolve => {
      app.showConfirm({
        title: 'Delete Shop Payment?',
        message: 'Are you sure you want to delete this payment record?<br><br><span class="text-rose-600 font-bold">This will add the payment amount back to the shop\'s outstanding khata balance!</span>',
        confirmText: 'Yes, Revert Payment',
        confirmColor: 'red',
        onConfirm: () => resolve(true),
        onCancel: () => resolve(false)
      });
    });

    if (ok) {
      try {
        app.showLoading();
        const res = await window.api.deleteShopPayment(paymentId);
        if (res && res.success) {
          app.showToast('Payment deleted and shop khata balance reverted', 'success');
          await this.loadData();
          if (this.selectedShopId) this.selectShop(this.selectedShopId);
        } else {
          app.showAlert({ title: 'Error', message: (res && res.error) || 'Failed to revert payment.' });
        }
      } catch (err) {
        app.showAlert({ title: 'Error', message: err.message });
      } finally {
        app.hideLoading();
      }
    }
  },

  printSalesmenBalancesList() {
    const list = (this.shops || []).filter(s => {
      const bal = Number(s.amount) || 0;
      return bal !== 0; // Exclude 0 balance value entries
    });

    if (list.length === 0) {
      return app.showAlert({
        title: 'No Balances to Print',
        message: 'There are currently no salesmen with an outstanding credit balance or advance (all salesmen have 0 balance).'
      });
    }

    // Sort: highest balance first
    list.sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0));

    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const address = settings.company_address || '';
    const phone = settings.company_phone || '';
    const printDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const printTime = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

    let totalDue = 0;
    let totalAdvance = 0;
    let dueCount = 0;
    let advanceCount = 0;

    list.forEach(s => {
      const bal = Number(s.amount) || 0;
      if (bal > 0) {
        totalDue += bal;
        dueCount++;
      } else if (bal < 0) {
        totalAdvance += Math.abs(bal);
        advanceCount++;
      }
    });

    const rows = list.map((s, idx) => {
      const bal = Number(s.amount) || 0;
      const isAdv = bal < 0;
      const absBal = Math.abs(bal);
      const statusLabel = isAdv ? 'ADVANCE' : 'BALANCE';

      return `
        <tr>
          <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-size: 8px; font-weight: 600; color: #000;">${idx + 1}</td>
          <td style="border: 1px solid #000; padding: 4px 6px; font-size: 8.5px; font-weight: 700; color: #000;">${s.name}</td>
          <td style="border: 1px solid #000; padding: 4px 6px; font-size: 8.5px; font-weight: 600; color: #000;">${s.phone || '-'}</td>
          <td style="border: 1px solid #000; padding: 4px 6px; font-size: 8.5px; font-weight: 600; color: #000;">${s.address || s.city || '-'}</td>
          <td style="border: 1px solid #000; padding: 4px 6px; text-align: center; font-size: 8px; font-weight: 800; color: #000; text-transform: uppercase;">
            ${statusLabel}
          </td>
          <td style="border: 1px solid #000; padding: 4px 6px; text-align: right; font-size: 9px; font-weight: 800; color: #000;">
            Rs. ${Math.round(absBal).toLocaleString()}
          </td>
        </tr>
      `;
    }).join('');

    const html = `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 6px 10px 0 10px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; background: #fff; box-sizing: border-box; line-height: 1.4;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 8px;">
          <h1 style="font-size: 17px; font-weight: 800; text-transform: uppercase; margin: 0; letter-spacing: 0.5px; color: #000;">${company}</h1>
          ${address ? `<p style="font-size: 9.5px; color: #000; margin: 2px 0 0 0; font-weight: 600;">${address}</p>` : ''}
          ${phone ? `<p style="font-size: 9px; color: #000; margin: 2px 0 0 0; font-weight: 600;">Tel: ${phone}</p>` : ''}
        </div>

        <div style="text-align: center; margin: 4px 0 8px 0;">
          <span style="display: inline-block; padding: 3px 14px; background: #fff; border: 1.5px solid #000; border-radius: 9999px; font-size: 10.5px; font-weight: 800; color: #000; letter-spacing: 0.8px; text-transform: uppercase;">
            SALESMEN KHATA BALANCES SUMMARY
          </span>
        </div>

        <div class="a5-meta-box" style="display: flex; justify-content: space-between; font-size: 10.5px; margin-bottom: 8px; padding: 7px 10px; background: #fff; border: 1.5px solid #000; color: #000; line-height: 1.55;">
          <div>
            <div><strong style="color: #000;">Report:</strong> Salesmen Balances &amp; Advances</div>
            <div><strong style="color: #000;">Generated:</strong> ${printDate} at ${printTime}</div>
          </div>
          <div style="text-align: right; line-height: 1.55;">
            <div><strong style="color: #000;">Balance:</strong> Rs. ${Math.round(totalDue).toLocaleString()} (${dueCount} ${dueCount === 1 ? 'salesman' : 'salesmen'})</div>
            ${totalAdvance > 0 ? `<div><strong style="color: #000;">Advance:</strong> Rs. ${Math.round(totalAdvance).toLocaleString()} (${advanceCount} ${advanceCount === 1 ? 'salesman' : 'salesmen'})</div>` : ''}
          </div>
        </div>

        <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 8.5px; margin-top: 4px; margin-bottom: 8px; background: #fff;">
          <thead>
            <tr style="background: #fff; border-bottom: 1.5px solid #000;">
              <th style="border: 1px solid #000; padding: 5px 4px; text-align: center; width: 22px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">#</th>
              <th style="border: 1px solid #000; padding: 5px 6px; text-align: left; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Salesman Name</th>
              <th style="border: 1px solid #000; padding: 5px 6px; text-align: left; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Phone</th>
              <th style="border: 1px solid #000; padding: 5px 6px; text-align: left; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Assigned Area / Address</th>
              <th style="border: 1px solid #000; padding: 5px 6px; text-align: center; font-weight: 800; font-size: 8px; text-transform: uppercase; width: 70px; color: #000;">Status</th>
              <th style="border: 1px solid #000; padding: 5px 6px; text-align: right; font-weight: 800; font-size: 8px; text-transform: uppercase; width: 85px; color: #000;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
          <tfoot>
            <tr style="background: #fff; font-weight: 800; border-top: 2px solid #000; color: #000;">
              <td colspan="4" style="border: 1px solid #000; padding: 5px 6px; text-align: right; text-transform: uppercase; font-size: 8.5px;">TOTAL BALANCE:</td>
              <td colspan="2" style="border: 1px solid #000; padding: 5px 6px; text-align: right; font-size: 9.5px; color: #000;">Rs. ${Math.round(totalDue).toLocaleString()}</td>
            </tr>
            ${totalAdvance > 0 ? `
            <tr style="background: #fff; font-weight: 800; color: #000;">
              <td colspan="4" style="border: 1px solid #000; padding: 5px 6px; text-align: right; text-transform: uppercase; font-size: 8.5px;">TOTAL ADVANCE:</td>
              <td colspan="2" style="border: 1px solid #000; padding: 5px 6px; text-align: right; font-size: 9.5px; color: #000;">Rs. ${Math.round(totalAdvance).toLocaleString()}</td>
            </tr>
            ` : ''}
          </tfoot>
        </table>

        <div style="margin-top: 32px; display: flex; justify-content: space-between; font-size: 9.5px;">
          <div style="border-top: 1.5px solid #000; width: 38%; text-align: center; padding-top: 5px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Recovery Officer
          </div>
          <div style="border-top: 1.5px solid #000; width: 38%; text-align: center; padding-top: 5px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Manager / Admin
          </div>
        </div>
      </div>
    `;

    app.showA5Preview(html, 'Salesmen Khata Balances Summary');
  },

  // =============================================================
  // ALL SALESMEN TRANSACTIONS LEDGER (FULL PAGE TABLE VIEW)
  // =============================================================
  async showTransactionsView() {
    const khataView = document.getElementById('customers-khata-view');
    const txView = document.getElementById('customers-transactions-view');
    if (!khataView || !txView) return;

    khataView.classList.add('hidden');
    txView.classList.remove('hidden');

    const today = (window.app && typeof app.getTodayDate === 'function')
      ? app.getTodayDate()
      : (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
    if (!this.txSelectedDate) this.txSelectedDate = today;
    if (!this.txStartDate) this.txStartDate = today;
    if (!this.txEndDate) this.txEndDate = today;

    this.renderTransactionsViewSkeleton();
    await this.loadTransactions();
  },

  showKhataView() {
    this.closeTransactionsView();
  },

  closeTransactionsView() {
    const khataView = document.getElementById('customers-khata-view');
    const txView = document.getElementById('customers-transactions-view');
    if (!khataView || !txView) return;

    txView.classList.add('hidden');
    khataView.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
  },

  async printReturnReceipt(returnId) {
    if (!returnId) return;
    if (window.ShopSales && typeof window.ShopSales.printReturnNote === 'function') {
      await window.ShopSales.printReturnNote(returnId);
    } else if (window.ReturnSales && typeof window.ReturnSales.printReturnVoucher === 'function') {
      await window.ReturnSales.printReturnVoucher(returnId);
    } else {
      const ret = await window.api.getShopReturn(returnId);
      if (!ret) return;
      app.showToast(`Previewing Return Voucher #${ret.return_no || returnId}...`, 'info');
    }
  },

  async loadTransactions() {
    const txView = document.getElementById('customers-transactions-view');
    if (!txView) return;

    try {
      this.txTransactions = await window.api.getAllSalesmanTransactions({
        shopId: this.txShopFilter ? Number(this.txShopFilter) : undefined,
        fromDate: this.txDateFrom || undefined,
        toDate: this.txDateTo || undefined,
        type: this.txTypeFilter || undefined
      }) || [];
    } catch (e) {
      console.error('Failed to load salesman transactions:', e);
      this.txTransactions = [];
    }

    this.applyTxFilters();
  },

  setTxPeriod(period) {
    this.txPeriodType = period;
    const today = (window.app && typeof app.getTodayDate === 'function')
      ? app.getTodayDate()
      : (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();

    if (period === 'day') {
      if (!this.txSelectedDate) this.txSelectedDate = today;
      this.txDateFrom = this.txSelectedDate;
      this.txDateTo = this.txSelectedDate;
    } else if (period === 'month') {
      if (!this.txSelectedDate) this.txSelectedDate = today;
      const ym = this.txSelectedDate.slice(0, 7);
      this.txDateFrom = `${ym}-01`;
      this.txDateTo = `${ym}-31`;
    } else if (period === 'year') {
      if (!this.txSelectedYear) this.txSelectedYear = new Date().getFullYear();
      this.txDateFrom = `${this.txSelectedYear}-01-01`;
      this.txDateTo = `${this.txSelectedYear}-12-31`;
    } else if (period === 'custom') {
      if (!this.txStartDate) this.txStartDate = today;
      if (!this.txEndDate) this.txEndDate = today;
      this.txDateFrom = this.txStartDate;
      this.txDateTo = this.txEndDate;
    } else if (period === 'all') {
      this.txDateFrom = '';
      this.txDateTo = '';
    }

    // Update pill tabs active styling
    ['day', 'month', 'year', 'custom', 'all'].forEach(p => {
      const btn = document.getElementById(`cust-tx-tab-${p}`);
      if (btn) {
        if (p === period) {
          btn.className = 'px-3 py-1 text-xs rounded-lg cursor-pointer transition-all bg-white text-slate-950 shadow-xs border border-slate-200/80 font-black';
        } else {
          btn.className = 'px-3 py-1 text-xs rounded-lg cursor-pointer transition-all text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60';
        }
      }
    });

    const pickerWrap = document.getElementById('cust-tx-date-picker-wrap');
    if (pickerWrap) {
      pickerWrap.innerHTML = this.renderTxDatePickerHtml();
      if (window.lucide) lucide.createIcons({ root: pickerWrap });
    }

    this.updateTxResetButton();
    this.loadTransactions();
  },

  renderTxDatePickerHtml() {
    if (this.txPeriodType === 'all') return '';

    if (this.txPeriodType === 'custom') {
      return `
        <div class="flex items-center gap-1.5 bg-slate-50 border border-slate-300 px-2.5 py-1 rounded-xl h-[34px]">
          <span class="text-[10px] font-black uppercase text-slate-600">From</span>
          <input type="date" id="cust-tx-start-date" value="${this.txStartDate || this.txSelectedDate || ''}" 
                 onchange="Customers.onTxCustomDateChange('start', this.value)"
                 oninput="Customers.onTxCustomDateChange('start', this.value)"
                 class="bg-transparent text-xs font-bold text-slate-900 outline-none cursor-pointer font-mono">
          <span class="text-[10px] font-black uppercase text-slate-600">To</span>
          <input type="date" id="cust-tx-end-date" value="${this.txEndDate || this.txSelectedDate || ''}" 
                 onchange="Customers.onTxCustomDateChange('end', this.value)"
                 oninput="Customers.onTxCustomDateChange('end', this.value)"
                 class="bg-transparent text-xs font-bold text-slate-900 outline-none cursor-pointer font-mono">
        </div>
      `;
    }

    if (this.txPeriodType === 'year') {
      const curYear = new Date().getFullYear();
      const years = [curYear, curYear - 1, curYear - 2, curYear + 1];
      return `
        <select id="cust-tx-date-input" onchange="Customers.onTxDateChange(this.value)" oninput="Customers.onTxDateChange(this.value)"
                class="px-3 py-1 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none cursor-pointer h-[34px]">
          ${years.map(y => `<option value="${y}" ${String(this.txSelectedYear) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
        </select>
      `;
    }

    if (this.txPeriodType === 'month') {
      const ym = (this.txSelectedDate || '').slice(0, 7) || new Date().toISOString().slice(0, 7);
      return `
        <input type="month" id="cust-tx-date-input" value="${ym}"
               onchange="Customers.onTxDateChange(this.value)"
               oninput="Customers.onTxDateChange(this.value)"
               class="px-2.5 py-1 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none cursor-pointer font-mono h-[34px]">
      `;
    }

    // day
    const curDate = this.txSelectedDate || (window.app && typeof app.getTodayDate === 'function' ? app.getTodayDate() : new Date().toISOString().slice(0, 10));
    return `
      <input type="date" id="cust-tx-date-input" value="${curDate}"
             onchange="Customers.onTxDateChange(this.value)"
             oninput="Customers.onTxDateChange(this.value)"
             class="px-2.5 py-1 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none cursor-pointer font-mono h-[34px]">
    `;
  },

  onTxDateChange(val) {
    if (!val) return;
    if (this.txPeriodType === 'year') {
      this.txSelectedYear = Number(val);
      this.txDateFrom = `${this.txSelectedYear}-01-01`;
      this.txDateTo = `${this.txSelectedYear}-12-31`;
    } else if (this.txPeriodType === 'month') {
      this.txSelectedDate = `${val}-01`;
      this.txDateFrom = `${val}-01`;
      this.txDateTo = `${val}-31`;
    } else {
      this.txSelectedDate = val;
      this.txDateFrom = val;
      this.txDateTo = val;
    }
    this.updateTxResetButton();
    this.loadTransactions();
  },

  onTxCustomDateChange(type, val) {
    if (!val) return;
    if (type === 'start') {
      this.txStartDate = val;
      this.txDateFrom = val;
    }
    if (type === 'end') {
      this.txEndDate = val;
      this.txDateTo = val;
    }
    this.updateTxResetButton();
    this.loadTransactions();
  },

  isTxFilteredFromCurrent() {
    return this.txPeriodType !== 'all';
  },

  resetTxToCurrent() {
    this.setTxPeriod('all');
  },

  updateTxResetButton() {
    const resetWrap = document.getElementById('cust-tx-reset-filter-wrap');
    if (resetWrap) {
      resetWrap.innerHTML = this.isTxFilteredFromCurrent() ? `
        <button type="button" onclick="Customers.resetTxToCurrent()" 
                class="w-8 h-8 rounded-xl flex items-center justify-center bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 hover:border-rose-300 shadow-2xs transition-all cursor-pointer active:scale-95" 
                title="Reset period to All">
          <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
        </button>
      ` : '';
      if (window.lucide) lucide.createIcons({ root: resetWrap });
    }
  },

  onTxSearch(val) {
    this.txSearchQuery = (val || '').toLowerCase().trim();
    this.applyTxFilters();
  },

  onTxShopChange(val) {
    this.txShopFilter = val;
    this.loadTransactions();
  },

  onTxTypeChange(val) {
    this.txTypeFilter = val;
    this.loadTransactions();
  },

  applyTxFilters() {
    let list = this.txTransactions || [];
    if (this.txSearchQuery) {
      const q = this.txSearchQuery;
      list = list.filter(t => 
        (t.shop_name || '').toLowerCase().includes(q) ||
        (t.invoice_no || '').toLowerCase().includes(q) ||
        (t.notes || '').toLowerCase().includes(q) ||
        (t.payment_method || '').toLowerCase().includes(q) ||
        (t.car_number || '').toLowerCase().includes(q) ||
        (t.driver_name || '').toLowerCase().includes(q)
      );
    }
    this.txFilteredTransactions = list;
    this.renderTxTable();
    this.updateTxKPIs();
  },

  renderTransactionsViewSkeleton() {
    const txView = document.getElementById('customers-transactions-view');
    if (!txView) return;

    const shopOptions = (this.shops || []).map(s => 
      `<option value="${s.id}" ${String(this.txShopFilter) === String(s.id) ? 'selected' : ''}>${s.name}</option>`
    ).join('');

    txView.innerHTML = `
      <!-- Header Banner -->
      <div class="bg-gradient-to-r from-amber-950 via-slate-900 to-slate-900 text-white p-4 px-5 rounded-2xl shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border border-amber-800/40 shrink-0 no-print">
        <div>
          <div class="flex items-center gap-2 mb-1">
            <span class="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono text-[11px] font-black border border-amber-500/30">TRANSACTIONS</span>
            <h2 class="text-2xl font-black tracking-tight text-white">Salesmen Transactions Ledger</h2>
          </div>
          <p class="text-xs text-slate-300 font-medium">Complete record of shop sales, vehicle deliveries, returns, and collection receipts.</p>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <button type="button" onclick="Customers.closeTransactionsView()"
                  class="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 shadow-xs transition-all flex items-center gap-2 cursor-pointer active:scale-95" title="Return to Salesmen Khata">
            <i data-lucide="arrow-left" class="w-4 h-4 text-slate-600"></i> Back to Khata
          </button>
          <button type="button" onclick="Customers.printTransactionsReport()"
                  class="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer active:scale-95">
            <i data-lucide="printer" class="w-4 h-4 text-slate-950"></i> Print Transactions
          </button>
        </div>
      </div>

      <!-- KPI Summary Cards -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <div class="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Total Transactions</p>
          <h3 class="text-2xl font-black text-slate-900 mt-1" id="cust-tx-stat-count">0</h3>
          <p class="text-xs font-semibold text-slate-500 mt-0.5">Entries recorded</p>
        </div>

        <div class="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Total Sales / Bills</p>
          <h3 class="text-2xl font-black text-rose-600 mt-1" id="cust-tx-stat-sales">Rs. 0</h3>
          <p class="text-xs font-semibold text-rose-600 mt-0.5">Dispatched delivery value</p>
        </div>

        <div class="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Total Collected (Cash)</p>
          <h3 class="text-2xl font-black text-emerald-600 mt-1" id="cust-tx-stat-collected">Rs. 0</h3>
          <p class="text-xs font-semibold text-emerald-600 mt-0.5">Sales &amp; recovery cash</p>
        </div>

        <div class="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Net Outstanding</p>
          <h3 class="text-2xl font-black text-amber-600 mt-1" id="cust-tx-stat-balance">Rs. 0</h3>
          <p class="text-xs font-semibold text-amber-600 mt-0.5">Sales minus collected</p>
        </div>
      </div>

      <!-- Filter Controls Bar -->
      <div class="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div class="flex items-center gap-2.5 flex-1 min-w-[280px]">
          <div class="relative flex-1">
            <i data-lucide="search" class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"></i>
            <input type="text" id="cust-tx-search" value="${this.txSearchQuery || ''}" oninput="Customers.onTxSearch(this.value)"
                   placeholder="Search invoice #, salesman, vehicle, notes..."
                   class="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-amber-400">
          </div>

          <select id="cust-tx-shop-filter" onchange="Customers.onTxShopChange(this.value)"
                  class="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:bg-white focus:border-amber-400">
            <option value="">All Salesmen</option>
            ${shopOptions}
          </select>

          <select id="cust-tx-type-filter" onchange="Customers.onTxTypeChange(this.value)"
                  class="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:bg-white focus:border-amber-400">
            <option value="" ${!this.txTypeFilter ? 'selected' : ''}>All Types</option>
            <option value="delivery" ${this.txTypeFilter === 'delivery' ? 'selected' : ''}>Deliveries Only</option>
            <option value="payment" ${this.txTypeFilter === 'payment' ? 'selected' : ''}>Payments Only</option>
            <option value="return" ${this.txTypeFilter === 'return' ? 'selected' : ''}>Returns Only</option>
          </select>
        </div>

        <!-- Uniform Time Period Filter & Date Pickers -->
        <div class="flex items-center gap-2 flex-wrap">
          <div class="flex bg-slate-200/70 p-0.5 rounded-xl border border-slate-300/70 h-[34px] items-center shadow-inner">
            <button type="button" id="cust-tx-tab-day" onclick="Customers.setTxPeriod('day')" 
                    class="px-3 py-1 text-xs rounded-lg cursor-pointer transition-all ${this.txPeriodType === 'day' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/80 font-black' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">Daily</button>
            <button type="button" id="cust-tx-tab-month" onclick="Customers.setTxPeriod('month')" 
                    class="px-3 py-1 text-xs rounded-lg cursor-pointer transition-all ${this.txPeriodType === 'month' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/80 font-black' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">Monthly</button>
            <button type="button" id="cust-tx-tab-year" onclick="Customers.setTxPeriod('year')" 
                    class="px-3 py-1 text-xs rounded-lg cursor-pointer transition-all ${this.txPeriodType === 'year' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/80 font-black' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">Annual</button>
            <button type="button" id="cust-tx-tab-custom" onclick="Customers.setTxPeriod('custom')" 
                    class="px-3 py-1 text-xs rounded-lg cursor-pointer transition-all ${this.txPeriodType === 'custom' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/80 font-black' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">Custom Range</button>
            <button type="button" id="cust-tx-tab-all" onclick="Customers.setTxPeriod('all')" 
                    class="px-3 py-1 text-xs rounded-lg cursor-pointer transition-all ${this.txPeriodType === 'all' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/80 font-black' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">All</button>
          </div>

          <div id="cust-tx-date-picker-wrap">
            ${this.renderTxDatePickerHtml()}
          </div>

          <div id="cust-tx-reset-filter-wrap">
            ${this.isTxFilteredFromCurrent() ? `
              <button type="button" onclick="Customers.resetTxToCurrent()" 
                      class="w-8 h-8 rounded-xl flex items-center justify-center bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 hover:border-rose-300 shadow-2xs transition-all cursor-pointer active:scale-95" 
                      title="Reset period to All">
                <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
              </button>
            ` : ''}
          </div>
        </div>
      </div>

      <!-- Transactions Table Card -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xs flex-1 min-h-0 flex flex-col overflow-hidden">
        <div class="flex-1 overflow-y-auto custom-scrollbar" id="cust-tx-table-container">
          <!-- Injected by renderTxTable() -->
        </div>

        <!-- Sticky Table Footer with Totals -->
        <div id="cust-tx-table-footer" class="p-3 bg-slate-50 border-t border-slate-200 shrink-0 flex items-center justify-between text-xs font-bold text-slate-700">
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons();
  },

  renderTxTable() {
    const container = document.getElementById('cust-tx-table-container');
    const footer = document.getElementById('cust-tx-table-footer');
    if (!container) return;

    const list = this.txFilteredTransactions || [];

    if (list.length === 0) {
      container.innerHTML = `
        <div class="h-full flex flex-col items-center justify-center p-12 text-center text-slate-400">
          <i data-lucide="receipt" class="w-12 h-12 opacity-30 mb-2"></i>
          <h4 class="font-black text-slate-700 text-sm">No transactions found</h4>
          <p class="text-xs text-slate-500 mt-1">Try clearing your search query or selecting a different date range.</p>
        </div>
      `;
      if (footer) footer.innerHTML = '<span>0 records found</span>';
      if (window.lucide) lucide.createIcons();
      return;
    }

    let totalBills = 0;
    let totalCollected = 0;

    const rows = list.map((tx, idx) => {
      const isDelivery = tx.record_type === 'delivery';
      const isPayment = tx.record_type === 'payment';
      const isReturn = tx.record_type === 'return';

      const bill = Number(tx.total_amount) || 0;
      const collected = isReturn ? (Number(tx.refund_amount) || 0) : (Number(tx.received_amount) || 0);

      if (isDelivery) totalBills += bill;
      if (isPayment || isDelivery) totalCollected += (Number(tx.received_amount) || 0);
      if (isReturn) totalBills -= (Number(tx.refund_amount) || 0);

      const dateStr = (typeof app !== 'undefined' && app.formatDateTime) 
        ? app.formatDateTime(tx.date, tx.created_at) 
        : (tx.date || '');

      let typeBadge = '';
      let invBadge = '';
      let actionBtn = '';

      if (isDelivery) {
        typeBadge = `<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-black uppercase tracking-wider whitespace-nowrap">Sale Delivery</span>`;
        invBadge = `<span class="px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200 font-mono font-black text-xs whitespace-nowrap">${tx.invoice_no}</span>`;
        actionBtn = `<button type="button" onclick="if(window.ShopSales && ShopSales.printDeliveryInvoice) ShopSales.printDeliveryInvoice(${tx.id})"
                             class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs mx-auto"
                             title="Print Delivery Bill (A5)">
                       <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                     </button>`;
      } else if (isPayment) {
        typeBadge = `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-black uppercase tracking-wider whitespace-nowrap">Payment Cash</span>`;
        invBadge = `<span class="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-900 border border-emerald-200 font-mono font-black text-xs whitespace-nowrap">${tx.invoice_no}</span>`;
        actionBtn = `<button type="button" onclick="Customers.printPaymentReceipt(${tx.id}, ${tx.shop_id || 'null'})"
                             class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs mx-auto"
                             title="Print Payment Receipt (A5)">
                       <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                     </button>`;
      } else {
        typeBadge = `<span class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-black uppercase tracking-wider whitespace-nowrap">Return</span>`;
        invBadge = `<span class="px-2 py-0.5 rounded-md bg-rose-50 text-rose-900 border border-rose-200 font-mono font-black text-xs whitespace-nowrap">${tx.invoice_no}</span>`;
        actionBtn = `<button type="button" onclick="Customers.printReturnReceipt(${tx.id})"
                             class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs mx-auto"
                             title="Print Return Voucher">
                       <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                     </button>`;
      }

      let desc = '';
      if (isDelivery) {
        const vehicle = [tx.driver_name, tx.car_number].filter(Boolean).join(' • ');
        desc = `<div class="font-bold text-slate-800">${vehicle ? vehicle + ' — ' : ''}${tx.cartons_count || 0} ctns${tx.shopers_count > 0 ? ', ' + tx.shopers_count + ' shp' : ''}</div>`;
      } else if (isPayment) {
        desc = `<div class="font-bold text-slate-800">Direct Payment Collection</div>`;
      } else {
        desc = `<div class="font-bold text-slate-800">Product Return ${tx.cartons_count ? '(' + tx.cartons_count + ' ctns)' : ''}</div>`;
      }
      if (tx.notes) {
        desc += `<div class="text-[10px] text-slate-500 truncate" title="${tx.notes}">${tx.notes}</div>`;
      }

      return `
        <tr class="hover:bg-slate-50/80 transition-colors">
          <td class="py-2.5 px-3 border-r border-slate-200 text-center font-bold text-slate-600 text-xs tabular-nums">${idx + 1}</td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-xs font-bold text-slate-800 whitespace-nowrap">${dateStr}</td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-xs">
            <div class="font-black text-slate-900">${tx.shop_name || '—'}</div>
            ${tx.shop_phone ? `<div class="text-[10px] text-slate-500 font-medium">${tx.shop_phone}</div>` : ''}
          </td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-center">${invBadge}</td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-center">${typeBadge}</td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-xs text-slate-700 max-w-[200px]">
            ${desc}
          </td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-right font-black text-slate-900 text-xs tabular-nums whitespace-nowrap">
            ${isDelivery && bill > 0 ? `Rs. ${Math.round(bill).toLocaleString()}` : (isReturn ? `<span class="text-rose-600">-Rs. ${Math.round(tx.refund_amount || 0).toLocaleString()}</span>` : '<span class="text-slate-400 font-normal">—</span>')}
          </td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-right font-black text-emerald-600 text-xs tabular-nums whitespace-nowrap">
            ${collected > 0 ? `Rs. ${Math.round(collected).toLocaleString()}` : '<span class="text-slate-400 font-normal">—</span>'}
          </td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-xs font-semibold text-slate-600 text-center whitespace-nowrap">
            ${tx.payment_method || (isDelivery ? 'Credit' : 'Cash')}
          </td>
          <td class="py-2.5 px-2 text-center w-12">
            ${actionBtn}
          </td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <table class="w-full text-left text-xs border-collapse border border-slate-200">
        <thead class="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
          <tr class="text-[10px] font-black uppercase text-slate-600">
            <th class="py-2.5 px-3 border-r border-slate-200 w-10 text-center">#</th>
            <th class="py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">Date &amp; Time</th>
            <th class="py-2.5 px-3 border-r border-slate-200">Salesman</th>
            <th class="py-2.5 px-3 border-r border-slate-200 text-center whitespace-nowrap">Invoice #</th>
            <th class="py-2.5 px-3 border-r border-slate-200 text-center">Type</th>
            <th class="py-2.5 px-3 border-r border-slate-200">Details / Vehicle</th>
            <th class="py-2.5 px-3 text-right border-r border-slate-200 whitespace-nowrap">Bill Amount</th>
            <th class="py-2.5 px-3 text-right border-r border-slate-200 whitespace-nowrap">Collected</th>
            <th class="py-2.5 px-3 text-center border-r border-slate-200 whitespace-nowrap">Method</th>
            <th class="py-2.5 px-2 text-center w-12">Action</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 font-semibold text-slate-700 bg-white">
          ${rows}
        </tbody>
      </table>
    `;

    if (footer) {
      footer.innerHTML = `
        <div class="flex items-center gap-2 text-sm font-bold">
          <span>Showing <strong class="text-slate-900">${list.length}</strong> transactions</span>
        </div>
        <div class="flex items-center gap-6 text-sm font-bold">
          <span>Total Sales: <strong class="text-slate-900 font-black">Rs. ${Math.round(totalBills).toLocaleString()}</strong></span>
          <span>Total Collected: <strong class="text-emerald-700 font-black">Rs. ${Math.round(totalCollected).toLocaleString()}</strong></span>
          <span>Net Outstanding: <strong class="${totalBills - totalCollected >= 0 ? 'text-amber-700 font-black' : 'text-emerald-700 font-black'}">Rs. ${Math.round(totalBills - totalCollected).toLocaleString()}</strong></span>
        </div>
      `;
    }

    if (window.lucide) lucide.createIcons({ root: container });
  },

  updateTxKPIs() {
    const list = this.txFilteredTransactions || [];
    let totalBills = 0;
    let totalCollected = 0;

    list.forEach(t => {
      if (t.record_type === 'delivery') {
        totalBills += (Number(t.total_amount) || 0);
        totalCollected += (Number(t.received_amount) || 0);
      } else if (t.record_type === 'payment') {
        totalCollected += (Number(t.received_amount) || 0);
      } else if (t.record_type === 'return') {
        totalBills -= (Number(t.refund_amount) || 0);
      }
    });

    const cntEl = document.getElementById('cust-tx-stat-count');
    const salesEl = document.getElementById('cust-tx-stat-sales');
    const colEl = document.getElementById('cust-tx-stat-collected');
    const balEl = document.getElementById('cust-tx-stat-balance');

    if (cntEl) cntEl.textContent = `${list.length} Entries`;
    if (salesEl) salesEl.textContent = `Rs. ${Math.round(totalBills).toLocaleString()}`;
    if (colEl) colEl.textContent = `Rs. ${Math.round(totalCollected).toLocaleString()}`;
    if (balEl) balEl.textContent = `Rs. ${Math.round(totalBills - totalCollected).toLocaleString()}`;
  },

  printTransactionsReport() {
    const list = this.txFilteredTransactions || [];
    if (list.length === 0) {
      return app.showAlert({ title: 'No Transactions', message: 'There are no transactions in the current filter to print.' });
    }

    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const address = settings.company_address || '';
    const phone = settings.company_phone || '';
    const printDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const printTime = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

    let totalBills = 0;
    let totalCollected = 0;

    const rows = list.map((tx, idx) => {
      const isDelivery = tx.record_type === 'delivery';
      const isPayment = tx.record_type === 'payment';
      const isReturn = tx.record_type === 'return';

      const bill = Number(tx.total_amount) || 0;
      const collected = isReturn ? (Number(tx.refund_amount) || 0) : (Number(tx.received_amount) || 0);

      if (isDelivery) totalBills += bill;
      if (isPayment || isDelivery) totalCollected += (Number(tx.received_amount) || 0);
      if (isReturn) totalBills -= (Number(tx.refund_amount) || 0);

      return `
        <tr>
          <td style="border: 1px solid #000; padding: 4.5px 4px; text-align: center; font-size: 9px; color: #000;">${idx + 1}</td>
          <td style="border: 1px solid #000; padding: 4.5px 5px; font-size: 8.5px; font-weight: 700; color: #000; white-space: nowrap;">
            ${(typeof app !== 'undefined' && app.formatDateTime) ? app.formatDateTime(tx.date, tx.created_at) : (tx.date || '')}
          </td>
          <td style="border: 1px solid #000; padding: 4.5px 6px; font-size: 9.5px; font-weight: 800; color: #000;">
            ${tx.shop_name || '—'}
          </td>
          <td style="border: 1px solid #000; padding: 4.5px 5px; text-align: center; font-size: 8.5px; font-family: monospace; font-weight: 700; color: #000;">
            ${tx.invoice_no || ''}
          </td>
          <td style="border: 1px solid #000; padding: 4.5px 5px; text-align: center; font-size: 8px; font-weight: 800; text-transform: uppercase; color: #000;">
            ${isDelivery ? 'Delivery' : (isPayment ? 'Payment' : 'Return')}
          </td>
          <td style="border: 1px solid #000; padding: 4.5px 5px; font-size: 8.5px; color: #000;">
            ${tx.driver_name ? tx.driver_name + ' • ' : ''}${tx.car_number || ''} ${tx.notes ? '• ' + tx.notes : ''}
          </td>
          <td style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; font-size: 9px; font-weight: 700; color: #000; white-space: nowrap;">
            ${isDelivery && bill > 0 ? 'Rs. ' + Math.round(bill).toLocaleString() : (isReturn ? '-Rs. ' + Math.round(tx.refund_amount || 0).toLocaleString() : '-')}
          </td>
          <td style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; font-size: 9px; font-weight: 700; color: #000; white-space: nowrap;">
            ${collected > 0 ? 'Rs. ' + Math.round(collected).toLocaleString() : '-'}
          </td>
          <td style="border: 1px solid #000; padding: 4.5px 5px; text-align: center; font-size: 8px; font-weight: 600; color: #000;">
            ${tx.payment_method || (isDelivery ? 'Credit' : 'Cash')}
          </td>
        </tr>
      `;
    }).join('');

    const html = `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 6px 8px 0 8px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; background: #fff; box-sizing: border-box; line-height: 1.35;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px;">
          <h1 style="font-size: 17px; font-weight: 800; text-transform: uppercase; margin: 0; letter-spacing: 0.5px; color: #000;">${company}</h1>
          ${address ? `<p style="font-size: 10px; color: #000; margin: 2px 0 0 0; font-weight: 600;">${address}</p>` : ''}
          ${phone ? `<p style="font-size: 9.5px; color: #000; margin: 2px 0 0 0; font-weight: 500;">Tel: ${phone}</p>` : ''}
        </div>

        <div style="text-align: center; margin-bottom: 8px;">
          <h2 style="font-size: 13px; font-weight: 800; text-transform: uppercase; margin: 0; letter-spacing: 0.5px; color: #000;">
            Salesmen Transactions Ledger
          </h2>
          <div style="font-size: 8.5px; font-weight: 600; color: #333; margin-top: 2px;">
            Date: ${printDate} at ${printTime} • Total Entries: ${list.length}
            ${this.txDateFrom || this.txDateTo ? ` | Range: ${this.txDateFrom || 'Start'} to ${this.txDateTo || 'Today'}` : ''}
          </div>
        </div>

        <table style="width: 100%; border-collapse: collapse; margin-bottom: 8px;">
          <thead>
            <tr style="background: #f1f5f9; text-transform: uppercase; font-size: 8px; font-weight: 800; color: #000;">
              <th style="border: 1px solid #000; padding: 4px; width: 22px; text-align: center;">#</th>
              <th style="border: 1px solid #000; padding: 4px; width: 62px; text-align: left;">Date</th>
              <th style="border: 1px solid #000; padding: 4px; text-align: left;">Salesman</th>
              <th style="border: 1px solid #000; padding: 4px; width: 50px; text-align: center;">Invoice</th>
              <th style="border: 1px solid #000; padding: 4px; width: 45px; text-align: center;">Type</th>
              <th style="border: 1px solid #000; padding: 4px; text-align: left;">Vehicle / Description</th>
              <th style="border: 1px solid #000; padding: 4px; width: 60px; text-align: right;">Bill</th>
              <th style="border: 1px solid #000; padding: 4px; width: 60px; text-align: right;">Collected</th>
              <th style="border: 1px solid #000; padding: 4px; width: 45px; text-align: center;">Mode</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
          <tfoot>
            <tr style="background: #fff; font-weight: 800; border-top: 2px solid #000; color: #000;">
              <td colspan="6" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; text-transform: uppercase; font-size: 9px; color: #000;">TOTAL SALES:</td>
              <td colspan="3" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; font-size: 10px; font-weight: 800; color: #000;">Rs. ${Math.round(totalBills).toLocaleString()}</td>
            </tr>
            <tr style="background: #fff; font-weight: 800; color: #000;">
              <td colspan="6" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; text-transform: uppercase; font-size: 9px; color: #000;">TOTAL COLLECTED:</td>
              <td colspan="3" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; font-size: 10px; font-weight: 800; color: #000;">Rs. ${Math.round(totalCollected).toLocaleString()}</td>
            </tr>
            <tr style="background: #f8fafc; font-weight: 800; color: #000;">
              <td colspan="6" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; text-transform: uppercase; font-size: 9px; color: #000;">NET OUTSTANDING:</td>
              <td colspan="3" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; font-size: 10px; font-weight: 800; color: #000;">Rs. ${Math.round(totalBills - totalCollected).toLocaleString()}</td>
            </tr>
          </tfoot>
        </table>

        <div style="margin-top: 30px; display: flex; justify-content: space-between; font-size: 9px;">
          <div style="border-top: 1.5px solid #000; width: 38%; text-align: center; padding-top: 5px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Recovery Officer
          </div>
          <div style="border-top: 1.5px solid #000; width: 38%; text-align: center; padding-top: 5px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Authorized Signature
          </div>
        </div>
      </div>
    `;

    app.showA5Preview(html, 'Salesmen Transactions Report');
  }
};

// Suppliers & Vendor Khata Accounts for Factory Raw Materials
window.Suppliers = {
  suppliers: [],
  filteredSuppliers: [],
  selectedSupplierId: null,
  activeLedger: null,
  filterType: 'all', // 'all' | 'due' | 'zero'
  searchQuery: '',
  container: null,
  txTransactions: [],
  txFilteredTransactions: [],
  txSearchQuery: '',
  txSupplierFilter: '',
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
      <div id="suppliers-khata-view" class="h-full flex flex-col gap-3.5 w-full overflow-hidden">
        
        <!-- Header Banner -->
        <div class="bg-gradient-to-r from-blue-950 via-slate-900 to-slate-900 text-white p-4 px-5 rounded-2xl shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border border-blue-800/40 shrink-0 no-print">
          <div>
            <div class="flex items-center gap-2 mb-1">
              <span class="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-mono text-[11px] font-black border border-blue-500/30">SUPPLIERS</span>
              <h2 class="text-2xl font-black tracking-tight text-white">Suppliers &amp; Vendor Khata</h2>
            </div>
            <p class="text-xs text-slate-300 font-medium">Manage raw material suppliers, vendor payable debt, make debt payments, and print A5 ledger statements.</p>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            <button type="button" onclick="Suppliers.showTransactionsView()"
                    class="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95" title="View All Suppliers Transactions Table">
              <i data-lucide="receipt" class="w-4 h-4 text-blue-600"></i> Transactions
            </button>
            <button type="button" onclick="Suppliers.printSuppliersBalancesList()"
                    class="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95" title="Print Suppliers Balances & Advance List">
              <i data-lucide="printer" class="w-4 h-4 text-slate-600"></i> Print
            </button>
            <button type="button" onclick="Suppliers.openSupplierModal()"
                    class="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer active:scale-95">
              <i data-lucide="user-plus" class="w-4 h-4"></i> Add New Supplier
            </button>
          </div>
        </div>

        <!-- KPI Stats Cards -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Total Suppliers</p>
            <h3 class="text-2xl font-black text-slate-900 mt-1" id="sup-stat-count">0</h3>
            <p class="text-xs font-semibold text-slate-500 mt-1">All suppliers</p>
          </div>

          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Total Balance</p>
            <h3 class="text-2xl font-black text-rose-600 mt-1" id="sup-stat-due">Rs. 0</h3>
            <p class="text-xs font-semibold text-rose-600 mt-1" id="sup-stat-due-today">Today: Rs. 0</p>
          </div>

          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Paid Amount</p>
            <h3 class="text-2xl font-black text-emerald-600 mt-1" id="sup-stat-paid">Rs. 0</h3>
            <p class="text-xs font-semibold text-emerald-600 mt-1" id="sup-stat-paid-today">Today: Rs. 0</p>
          </div>

          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">To Pay</p>
            <h3 class="text-2xl font-black text-amber-600 mt-1" id="sup-stat-pending">0</h3>
            <p class="text-xs font-semibold text-amber-600 mt-1">Suppliers with balance</p>
          </div>
        </div>

        <!-- Master-Detail Split Grid -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0 overflow-hidden">
          
          <!-- Left 5 Cols: Supplier List -->
          <div class="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col min-h-0 overflow-hidden">
            <!-- Search & Filters -->
            <div class="p-3 border-b border-slate-100 bg-slate-50 flex flex-col gap-2 shrink-0">
              <div class="relative w-full">
                <i data-lucide="search" class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"></i>
                <input type="text" id="sup-search" oninput="Suppliers.onSearch(this.value)"
                       placeholder="Search supplier, contact, city, phone..."
                       class="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-400">
              </div>

              <!-- Filter tabs -->
              <div class="flex bg-slate-200/80 p-0.5 rounded-xl text-[11px] font-black border border-slate-300/70 shadow-inner">
                <button type="button" onclick="Suppliers.setFilter('all')" id="sup-filter-all"
                        class="flex-1 py-1 rounded-lg transition-all cursor-pointer bg-white text-slate-950 shadow-xs border border-slate-200/80 text-center font-black">
                  All Suppliers
                </button>
                <button type="button" onclick="Suppliers.setFilter('due')" id="sup-filter-due"
                        class="flex-1 py-1 rounded-lg transition-all cursor-pointer text-slate-700 hover:text-slate-950 hover:bg-white/60 text-center font-bold">
                  Balance
                </button>
                <button type="button" onclick="Suppliers.setFilter('advance')" id="sup-filter-advance"
                        class="flex-1 py-1 rounded-lg transition-all cursor-pointer text-slate-700 hover:text-slate-950 hover:bg-white/60 text-center font-bold">
                  Advance
                </button>
                <button type="button" onclick="Suppliers.setFilter('zero')" id="sup-filter-zero"
                        class="flex-1 py-1 rounded-lg transition-all cursor-pointer text-slate-500 hover:text-slate-900 text-center">
                  Zero Balance
                </button>
              </div>
            </div>

            <!-- Scrollable Suppliers List -->
            <div id="suppliers-list-container" class="flex-1 overflow-y-auto custom-scrollbar">
              <!-- Injected by renderSuppliersList() -->
            </div>

            <!-- Sticky Footer for Total (# and amount) -->
            <div id="suppliers-list-footer" class="p-2.5 px-3 bg-slate-50 border-t border-slate-200 shrink-0 flex items-center justify-between text-xs">
              <!-- Injected by renderSuppliersList() -->
            </div>
          </div>

          <!-- Right 7 Cols: Supplier Details & Ledger Statement -->
          <div class="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col min-h-0 overflow-hidden" id="supplier-detail-panel">
            <!-- Injected by renderSupplierDetail() -->
          </div>

        </div>

      </div>

      <!-- Full-Page Suppliers Transactions Ledger (Table View) -->
      <div id="suppliers-transactions-view" class="h-full flex flex-col gap-3.5 w-full overflow-hidden hidden"></div>

      <!-- Supplier Add/Edit Modal -->
      <div id="supplier-edit-modal" class="fixed inset-0 bg-slate-900/60 hidden items-center justify-center z-[1300] p-4 cursor-pointer" onclick="if(event.target===this) Suppliers.closeSupplierModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 flex flex-col cursor-default" onclick="event.stopPropagation()">
          <div class="px-6 py-4 bg-slate-50/90 border-b border-slate-200/80 flex justify-between items-center shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/80 flex items-center justify-center font-black shadow-2xs shrink-0">
                <i data-lucide="truck" class="w-4.5 h-4.5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900 tracking-tight leading-snug" id="supplier-modal-title">Add New Supplier</h3>
                <p class="text-[11px] font-semibold text-slate-400 leading-none mt-0.5" id="supplier-modal-subtitle">Supplier &amp; vendor profile, contact &amp; khata</p>
              </div>
            </div>
            <button type="button" onclick="Suppliers.closeSupplierModal()" class="w-8 h-8 rounded-full border border-slate-200 bg-white hover:bg-slate-100 active:scale-95 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-all cursor-pointer shadow-2xs" title="Close (Esc)">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>

          <form id="supplier-form" onsubmit="Suppliers.saveSupplierForm(event)" class="p-5 space-y-3">
            <input type="hidden" id="sup-sf-id">
            
            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Supplier / Business Name *</label>
              <input type="text" id="sup-sf-name" required placeholder="e.g. Fauji Foods, National Dairy..."
                     class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-400">
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Contact Person</label>
                <input type="text" id="sup-sf-contact" placeholder="e.g. Tariq Mehmood"
                       class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-400">
              </div>
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Phone Number</label>
                <input type="text" id="sup-sf-phone" placeholder="0300-1234567"
                       class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-400 font-mono">
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">City / Area</label>
                <input type="text" id="sup-sf-city" placeholder="e.g. Rawalpindi, Hasan Abdal"
                       class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-400">
              </div>
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Opening Payable Balance (Rs.)</label>
                <input type="number" step="any" min="0" id="sup-sf-amount" placeholder="0"
                       class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-400 tabular-nums">
              </div>
            </div>

            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Address</label>
              <input type="text" id="sup-sf-address" placeholder="e.g. Industrial Area, Plot # 12"
                     class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 outline-none focus:bg-white focus:border-blue-400">
            </div>

            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Notes / Remarks</label>
              <textarea id="sup-sf-notes" rows="2" placeholder="e.g. Milk & Sweeteners vendor, deliveries every Tuesday"
                        class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 outline-none focus:bg-white focus:border-blue-400"></textarea>
            </div>

            <div class="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button type="button" onclick="Suppliers.closeSupplierModal()" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer">
                Cancel
              </button>
              <button type="submit" id="sup-sf-submit-btn" class="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-black text-xs rounded-xl shadow-xs cursor-pointer">
                Save Supplier
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Pay Supplier Modal -->
      <div id="supplier-payment-modal" class="fixed inset-0 bg-slate-900/60 hidden items-center justify-center z-[1300] p-4 cursor-pointer" onclick="if(event.target===this) Suppliers.closePaymentModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden border border-slate-200 flex flex-col cursor-default" onclick="event.stopPropagation()">
          <div class="px-6 py-4 bg-slate-50/90 border-b border-slate-200/80 flex justify-between items-center shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center font-black shadow-2xs shrink-0">
                <i data-lucide="banknote" class="w-4.5 h-4.5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900 tracking-tight leading-snug">Pay Supplier / Advance</h3>
                <p class="text-[11px] font-semibold text-slate-400 leading-none mt-0.5">Pay outstanding khata debt or advance for future purchases</p>
              </div>
            </div>
            <button type="button" onclick="Suppliers.closePaymentModal()" class="w-8 h-8 rounded-full border border-slate-200 bg-white hover:bg-slate-100 active:scale-95 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-all cursor-pointer shadow-2xs" title="Close (Esc)">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>

          <form id="supplier-payment-form" onsubmit="Suppliers.savePaymentForm(event)" class="p-5 space-y-3">
            <input type="hidden" id="spf-supplier-id">

            <div class="p-3 bg-emerald-50 rounded-2xl border border-emerald-100 flex justify-between items-center text-xs">
              <div>
                <span class="text-[10px] font-black uppercase text-emerald-800 block">Supplier:</span>
                <span class="font-black text-slate-900 text-xs" id="spf-supplier-name">--</span>
              </div>
              <div class="text-right">
                <span id="spf-current-balance-label" class="text-[10px] font-black uppercase text-emerald-800 block">Balance:</span>
                <span class="font-black text-rose-600 text-sm tabular-nums" id="spf-current-balance">Rs. 0</span>
              </div>
            </div>

            <div>
              <div class="flex justify-between items-center mb-1">
                <label class="block text-[11px] font-black uppercase text-slate-500">Payment Amount (Rs.) *</label>
                <button type="button" onclick="Suppliers.fillFullPayment()" class="text-[10px] font-black text-emerald-700 hover:underline cursor-pointer">
                  Pay Full Balance
                </button>
              </div>
              <input type="number" step="any" min="1" id="spf-amount" required placeholder="Enter payment or advance amount..."
                     class="w-full px-3 py-2 text-base font-black text-slate-900 bg-white border-2 border-emerald-400 rounded-xl outline-none focus:ring-2 focus:ring-emerald-200 tabular-nums">
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Payment Method</label>
                <select id="spf-method" onchange="Suppliers.onPaymentMethodChange(this.value)" class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none">
                  <option value="Cash">💵 Cash</option>
                  <option value="Online">💳 Online</option>
                  <option value="Split">🔀 Both (Cash + Online)</option>
                </select>
                <div id="spf-split-wrap" class="hidden grid-cols-2 gap-1.5 mt-1.5">
                  <input type="number" min="0" step="any" id="spf-split-cash" placeholder="Cash Rs." oninput="Suppliers.syncSplitPayment('cash')" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 outline-none">
                  <input type="number" min="0" step="any" id="spf-split-online" placeholder="Online Rs." oninput="Suppliers.syncSplitPayment('online')" class="w-full px-2 py-1 bg-indigo-50/60 border border-indigo-300 rounded-lg text-xs font-bold text-indigo-950 outline-none">
                </div>
              </div>
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Payment Date &amp; Time</label>
                <input type="datetime-local" id="spf-date" value="${(() => { const n = new Date(); n.setMinutes(n.getMinutes() - n.getTimezoneOffset()); return n.toISOString().slice(0, 16); })()}"
                       class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none">
              </div>
            </div>

            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Notes / Paid By / Receipt #</label>
              <input type="text" id="spf-notes" placeholder="e.g. Paid by Factory Manager via Cash"
                     class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 outline-none">
            </div>

            <div class="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button type="button" onclick="Suppliers.closePaymentModal()" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer">
                Cancel
              </button>
              <button type="submit" id="spf-submit-btn" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 transition-all">
                <i data-lucide="check" class="w-3.5 h-3.5"></i> Record &amp; Print Voucher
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
      this.suppliers = await window.api.getSuppliers() || [];
      // Sort with balance high to low, then alphabetical A-Z
      this.suppliers.sort((a, b) => {
        const balA = Number(a.amount) || 0;
        const balB = Number(b.amount) || 0;
        if (balB !== balA) return balB - balA;
        return (a.name || '').localeCompare(b.name || '');
      });
      if (!this.selectedSupplierId && this.suppliers.length > 0) {
        this.selectedSupplierId = this.suppliers[0].id;
      }
      this.applyFilters();
    } catch (e) {
      console.error('Failed to load suppliers:', e);
    }
  },

  onSearch(val) {
    this.searchQuery = val.toLowerCase().trim();
    this.applyFilters();
  },

  setFilter(filter) {
    this.filterType = filter;
    ['all', 'due', 'advance', 'zero'].forEach(f => {
      const btn = document.getElementById(`sup-filter-${f}`);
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
    let list = [...this.suppliers];

    // Filter by balance
    if (this.filterType === 'due') {
      list = list.filter(s => (Number(s.amount) || 0) > 0);
    } else if (this.filterType === 'advance') {
      list = list.filter(s => (Number(s.amount) || 0) < 0);
    } else if (this.filterType === 'zero') {
      list = list.filter(s => (Number(s.amount) || 0) === 0);
    }

    // Search query
    if (this.searchQuery) {
      list = list.filter(s => {
        const name = (s.name || '').toLowerCase();
        const contact = (s.contact_person || '').toLowerCase();
        const city = (s.city || '').toLowerCase();
        const phone = (s.phone || '').toLowerCase();
        return name.includes(this.searchQuery) || contact.includes(this.searchQuery) || city.includes(this.searchQuery) || phone.includes(this.searchQuery);
      });
    }

    // Sort with balance high to low, then alphabetical A-Z
    list.sort((a, b) => {
      const balA = Number(a.amount) || 0;
      const balB = Number(b.amount) || 0;
      if (balB !== balA) return balB - balA;
      return (a.name || '').localeCompare(b.name || '');
    });

    this.filteredSuppliers = list;
    this.updateKPIs();
    this.renderSuppliersList();
    this.renderSupplierDetail();
  },

  updateKPIs() {
    let totalDue = 0;
    let totalDueToday = 0;
    let totalPaid = 0;
    let totalPaidToday = 0;
    let pendingSuppliers = 0;

    this.suppliers.forEach(s => {
      const bal = Number(s.amount) || 0;
      if (bal > 0) {
        totalDue += bal;
        pendingSuppliers++;
      }
      totalDueToday += (Number(s.today_balance) || 0);
      totalPaid += (Number(s.total_paid) || 0);
      totalPaidToday += (Number(s.today_paid) || 0);
    });

    const cntEl = document.getElementById('sup-stat-count');
    const dueEl = document.getElementById('sup-stat-due');
    const dueTodayEl = document.getElementById('sup-stat-due-today');
    const paidEl = document.getElementById('sup-stat-paid');
    const paidTodayEl = document.getElementById('sup-stat-paid-today');
    const pendEl = document.getElementById('sup-stat-pending');

    if (cntEl) cntEl.textContent = `${this.suppliers.length} Suppliers`;
    if (dueEl) dueEl.textContent = `Rs. ${Math.round(totalDue).toLocaleString()}`;
    if (dueTodayEl) dueTodayEl.textContent = `Today: Rs. ${Math.round(totalDueToday).toLocaleString()}`;
    if (paidEl) paidEl.textContent = `Rs. ${Math.round(totalPaid).toLocaleString()}`;
    if (paidTodayEl) paidTodayEl.textContent = `Today: Rs. ${Math.round(totalPaidToday).toLocaleString()}`;
    if (pendEl) pendEl.textContent = `${pendingSuppliers} Suppliers`;
  },

  renderSuppliersList() {
    const container = document.getElementById('suppliers-list-container');
    const footer = document.getElementById('suppliers-list-footer');
    if (!container) return;

    if (this.filteredSuppliers.length === 0) {
      container.innerHTML = `
        <div class="p-8 text-center text-slate-400 font-bold text-xs">
          No suppliers found matching your filter.
        </div>
      `;
      if (footer) {
        footer.innerHTML = `
          <div class="flex items-center justify-between w-full text-slate-400 font-bold text-[11px]">
            <span>Total: 0 Suppliers</span>
            <span>Rs. 0</span>
          </div>
        `;
      }
      return;
    }

    let totalAmount = 0;
    container.innerHTML = this.filteredSuppliers.map((s, idx) => {
      const isSelected = s.id === this.selectedSupplierId;
      const bal = Number(s.amount) || 0;
      totalAmount += bal;
      return `
        <div onclick="Suppliers.selectSupplier(${s.id})"
             class="relative py-2.5 px-3 transition-all cursor-pointer flex items-center justify-between gap-3 border-b border-slate-100 ${isSelected ? 'bg-blue-50/80 font-bold' : 'hover:bg-slate-50'}">
          ${isSelected ? '<span class="absolute left-0 top-0 bottom-0 w-1 bg-blue-600 rounded-r shadow-xs"></span>' : ''}
          <div class="min-w-0 flex-1">
            <h4 class="font-black text-sm text-slate-950 tracking-tight truncate">${s.name}</h4>
            <div class="text-[10px] text-slate-500 font-medium flex items-center gap-1.5 mt-0.5 leading-tight">
              <span>${s.contact_person || 'No Contact'}</span>
              <span>•</span>
              <span>${s.city || 'Factory Vendor'}</span>
            </div>
            ${s.phone ? `<div class="text-[10px] text-slate-600 font-mono font-semibold mt-0.5 leading-tight">${window.app && app.formatPhone ? app.formatPhone(s.phone) : s.phone}</div>` : ''}
          </div>

          <div class="text-right shrink-0">
            <span class="text-[10px] font-black uppercase ${bal < 0 ? 'text-emerald-700' : 'text-slate-600'} block">${bal < 0 ? 'Advance' : 'Balance'}</span>
            <span class="font-black text-xs tabular-nums ${bal > 0 ? 'text-rose-600 font-mono' : 'text-emerald-700 font-mono'}">
              Rs. ${Math.round(Math.abs(bal)).toLocaleString()}
            </span>
          </div>
        </div>
      `;
    }).join('');

    if (footer) {
      footer.innerHTML = `
        <div class="flex items-center gap-1.5">
          <span class="text-[10px] font-black uppercase text-slate-600">Total:</span>
          <span class="font-mono font-black text-xs text-slate-800 px-2 py-0.5 rounded-md bg-slate-200/80 border border-slate-300/60">${this.filteredSuppliers.length} Suppliers</span>
        </div>
        <div class="text-right">
          <span class="text-[10px] font-black uppercase text-slate-600 block leading-tight">Total Payable</span>
          <span class="font-black text-xs font-mono tabular-nums ${totalAmount > 0 ? 'text-rose-600' : 'text-emerald-700'}">
            Rs. ${Math.round(totalAmount).toLocaleString()}
          </span>
        </div>
      `;
    }
  },

  async selectSupplier(id) {
    this.selectedSupplierId = id;
    this.renderSuppliersList();
    await this.renderSupplierDetail();
  },

  async renderSupplierDetail() {
    const panel = document.getElementById('supplier-detail-panel');
    if (!panel) return;

    const supplier = this.suppliers.find(s => s.id === this.selectedSupplierId);
    if (!supplier) {
      panel.innerHTML = `
        <div class="p-12 text-center text-slate-400 font-bold flex flex-col items-center justify-center h-full">
          <i data-lucide="users" class="w-10 h-10 mb-2 opacity-30"></i>
          Select a supplier from the list to view profile and vendor khata ledger.
        </div>
      `;
      if (window.lucide) lucide.createIcons();
      return;
    }

    // Load ledger data
    let ledger = null;
    try {
      ledger = await window.api.getSupplierLedger(supplier.id);
    } catch (e) {
      console.warn('Could not load supplier ledger:', e);
    }
    this.activeLedger = ledger;

    const currentBal = Number(supplier.amount) || 0;
    const entries = ledger ? ledger.entries : [];

    let totalDebit = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    entries.forEach(e => {
      const isPurchase = e.record_type === 'purchase';
      const isOpening = e.record_type === 'opening_balance';
      if (isPurchase) {
        totalDebit += Number(e.total_cost) || 0;
        totalPaid += Number(e.paid_amount) || 0;
        totalRemaining += Number(e.remaining_balance) || 0;
      } else if (isOpening) {
        totalDebit += Number(e.total_cost || e.amount || 0);
        totalRemaining += Number(e.remaining_balance || e.amount || 0);
      } else {
        totalPaid += Number(e.paid_amount) || 0;
      }
    });

    panel.innerHTML = `
      <!-- Top Supplier Profile & Quick Action Bar -->
      <div class="p-4 bg-slate-50/90 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shrink-0">
        <div>
          <div class="flex items-center gap-2">
            <h3 class="font-black text-lg text-slate-950 tracking-tight">${supplier.name}</h3>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${currentBal > 0 ? 'bg-rose-100 text-rose-700' : (currentBal < 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700')}">
              ${currentBal > 0 ? 'Balance' : (currentBal < 0 ? 'Advance' : 'Settled')}
            </span>
          </div>
          <p class="text-[11px] text-slate-500 font-medium mt-0.5">
            Contact: <strong>${supplier.contact_person || 'N/A'}</strong> • Phone: <strong>${supplier.phone ? (window.app && app.formatPhone ? app.formatPhone(supplier.phone) : supplier.phone) : 'N/A'}</strong> • Area: <strong>${supplier.city || ''} ${supplier.address || ''}</strong>
          </p>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <button type="button" onclick="Suppliers.openPaymentModal(${supplier.id})"
                  class="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                  title="Record debt payment or advance payment to supplier">
            <i data-lucide="banknote" class="w-3.5 h-3.5"></i> Pay Supplier
          </button>

          <button type="button" onclick="Suppliers.printSupplierStatement(${supplier.id})"
                  class="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer">
            <i data-lucide="printer" class="w-3.5 h-3.5 text-blue-400"></i> Print Khata
          </button>

          <button type="button" onclick="Suppliers.openSupplierModal(${supplier.id})"
                  class="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="Edit Supplier Details">
            <i data-lucide="pencil" class="w-4 h-4"></i>
          </button>
          <button type="button" onclick="Suppliers.deleteSupplier(${supplier.id}, '${supplier.name}')"
                  class="w-8 h-8 rounded-xl bg-rose-50 border border-rose-200/70 text-rose-600 hover:bg-rose-100 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="Delete Supplier">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </div>

      <!-- Outstanding Khata Banner -->
      <div class="p-3 px-4 ${currentBal < 0 ? 'bg-emerald-50/70 border-b border-emerald-100' : 'bg-blue-50/70 border-b border-blue-100'} flex items-center justify-between shrink-0">
        <div class="flex items-center gap-2">
          <i data-lucide="wallet" class="w-4 h-4 ${currentBal < 0 ? 'text-emerald-600' : 'text-blue-600'}"></i>
          <span class="text-xs font-black ${currentBal < 0 ? 'text-emerald-950' : 'text-blue-950'}">
            ${currentBal < 0 ? 'Advance:' : 'Balance:'}
          </span>
        </div>
        <div class="font-black text-base ${currentBal > 0 ? 'text-rose-600 font-mono' : 'text-emerald-700 font-mono'} tabular-nums">
          Rs. ${Math.round(Math.abs(currentBal)).toLocaleString()}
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
              <th class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 text-amber-950 font-black">Total Bill</th>
              <th class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 text-amber-950 font-black">Paid</th>
              <th class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 text-amber-950 font-black">Balance</th>
              <th class="bg-amber-100 py-2.5 px-3 text-center text-amber-950 font-black">Action</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
            ${entries.length > 0 ? entries.map((e, idx) => {
              const isPurchase = e.record_type === 'purchase';
              const isOpening = e.record_type === 'opening_balance';
              const totalCost = Number(e.total_cost) || 0;
              const paidAmt = Number(e.paid_amount) || 0;
              const remaining = Number(e.remaining_balance) || 0;

              return `
                <tr class="hover:bg-slate-50/70 transition-colors ${isOpening ? 'bg-amber-50/40' : ''}">
                  <td class="py-1.5 px-2 text-center text-slate-600 font-bold border-r border-slate-200 text-xs">${idx + 1}</td>
                  <td class="py-1.5 px-3 text-[11px] font-bold text-slate-600 border-r border-slate-200 whitespace-nowrap">${app.formatDateTime(e.date, e.created_at)}</td>
                  <td class="py-1.5 px-3 font-mono font-black text-slate-900 border-r border-slate-200">${e.invoice_no || `REF-${e.id}`}</td>
                  <td class="py-1.5 px-3 border-r border-slate-200">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${
                      isOpening ? 'bg-amber-100 text-amber-900 border border-amber-300' :
                      isPurchase ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'
                    }">
                      ${isOpening ? '🏛️ Starting Amount' : isPurchase ? '📦 Raw Material Purchase' : '💵 Payment to Supplier'}
                    </span>
                    <div class="text-[10px] text-slate-500 mt-0.5 leading-tight font-medium">
                      ${isOpening ? 'Opening balance recorded on registration' : (e.summary_name || e.notes || '')}
                    </div>
                  </td>
                  <td class="py-1.5 px-3 text-right font-black ${isPurchase || isOpening ? 'text-slate-900 font-mono' : 'text-slate-400'} text-xs tabular-nums border-r border-slate-200">
                    ${isPurchase || isOpening ? `Rs. ${Math.round(totalCost).toLocaleString()}` : '-'}
                  </td>
                  <td class="py-1.5 px-3 text-right font-black ${!isOpening && paidAmt > 0 ? 'text-emerald-700 font-mono' : 'text-slate-400'} text-xs tabular-nums border-r border-slate-200">
                    ${isOpening ? '-' : `Rs. ${Math.round(paidAmt).toLocaleString()}`}
                  </td>
                  <td class="py-1.5 px-3 text-right font-black text-xs tabular-nums border-r border-slate-200">
                    ${isOpening ? `<span class="text-rose-600 font-mono">Rs. ${Math.round(remaining).toLocaleString()}</span>` : (isPurchase && remaining > 0 ? `<span class="text-rose-600 font-mono">Rs. ${Math.round(remaining).toLocaleString()}</span>` : (isPurchase ? '<span class="text-emerald-700">Paid</span>' : '-'))}
                  </td>
                  <td class="py-1.5 px-3 text-center">
                    ${isOpening ? `
                      <div class="flex items-center justify-center gap-1">
                        <button type="button" onclick="Suppliers.openSupplierModal(${supplier.id})"
                                class="w-7 h-7 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                                title="Edit Opening Balance in Supplier Details">
                          <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                        </button>
                      </div>
                    ` : isPurchase ? `
                      <div class="flex items-center justify-center gap-1">
                        <button type="button" onclick="Purchases.viewReceipt(${e.id})"
                                class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                                title="Print Purchase Inward Voucher (A5)">
                          <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" onclick="Purchases.openPurchaseModal(${e.id})"
                                class="w-7 h-7 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                                title="Edit Purchase">
                          <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" onclick="Purchases.deletePurchase(${e.id})"
                                class="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                                title="Delete Purchase (reverts stock &amp; balance)">
                          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                      </div>
                    ` : `
                      <div class="flex items-center justify-center gap-1">
                        <button type="button" onclick="Suppliers.printPaymentReceipt(${e.id})"
                                class="w-7 h-7 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                                title="Print Payment Receipt (A5)">
                          <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" onclick="Suppliers.openEditPaymentModal(${e.id})"
                                class="w-7 h-7 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                                title="Edit Payment Details">
                          <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" onclick="Suppliers.deletePayment(${e.id})"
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
                <td colspan="8" class="py-8 text-center text-slate-400 font-bold text-xs">
                  No purchase or payment records found for this supplier.
                </td>
              </tr>
            `}
          </tbody>
          ${entries.length > 0 ? `
            <tfoot class="sticky bottom-0 bg-slate-100/95 font-black text-slate-900 border-t-2 border-slate-300 shadow-sm z-10">
              <tr class="bg-slate-100/95 text-slate-900 border-t-2 border-slate-300">
                <td colspan="4" class="py-2.5 px-3 uppercase tracking-wider font-black text-[11px] border-r border-slate-200 text-left">
                  <div class="flex items-center gap-1.5 font-black text-slate-900 text-xs">
                    <span class="text-blue-700 font-black">TOTAL:</span>
                    <span>${entries.length} ${entries.length === 1 ? 'RECORD' : 'RECORDS'}</span>
                  </div>
                </td>
                <td class="py-2.5 px-3 text-right font-black text-slate-900 text-xs tabular-nums border-r border-slate-200">
                  Rs. ${Math.round(totalDebit).toLocaleString()}
                </td>
                <td class="py-2.5 px-3 text-right font-black text-emerald-700 text-xs tabular-nums border-r border-slate-200">
                  Rs. ${Math.round(totalPaid).toLocaleString()}
                </td>
                <td class="py-2.5 px-3 text-right font-black text-xs tabular-nums border-r border-slate-200 ${currentBal > 0 ? 'text-rose-600 font-mono' : 'text-emerald-700 font-mono'}">
                  Rs. ${Math.round(Math.abs(currentBal)).toLocaleString()}
                </td>
                <td class="py-2.5 px-3 text-center text-slate-400 font-bold text-xs">—</td>
              </tr>
            </tfoot>
          ` : ''}
        </table>
      </div>
    `;

    if (window.lucide) lucide.createIcons({ root: panel });
  },

  async openSupplierModal(supplierId = null) {
    if (supplierId && window.app && typeof app.checkActionPassword === 'function') {
      const allowed = await app.checkActionPassword('Edit Supplier');
      if (!allowed) return;
    }

    const isEdit = Boolean(supplierId);
    let s = null;
    if (isEdit) {
      s = (this.suppliers || []).find(x => x.id === Number(supplierId));
      if (!s && this.activeLedger && this.activeLedger.supplier && this.activeLedger.supplier.id === Number(supplierId)) {
        s = this.activeLedger.supplier;
      }
    }

    const modal = document.getElementById('supplier-edit-modal');
    if (!modal) return;

    const titleEl = document.getElementById('supplier-modal-title');
    const subtitleEl = document.getElementById('supplier-modal-subtitle');
    const submitBtn = document.getElementById('sup-sf-submit-btn');
    if (titleEl) titleEl.textContent = isEdit ? 'Edit Supplier' : 'Add New Supplier';
    if (subtitleEl) subtitleEl.textContent = isEdit ? 'Update vendor details, contact & khata' : 'Supplier & vendor profile, contact & khata';
    if (submitBtn) submitBtn.textContent = isEdit ? 'Update Supplier' : 'Save Supplier';

    document.getElementById('sup-sf-id').value = s ? s.id : '';
    document.getElementById('sup-sf-name').value = s ? s.name : '';
    document.getElementById('sup-sf-contact').value = s ? (s.contact_person || '') : '';
    document.getElementById('sup-sf-phone').value = s ? (s.phone || '') : '';
    document.getElementById('sup-sf-city').value = s ? (s.city || '') : '';
    document.getElementById('sup-sf-amount').value = s ? (s.opening_balance !== undefined && s.opening_balance !== null ? s.opening_balance : (s.amount || 0)) : '';
    document.getElementById('sup-sf-address').value = s ? (s.address || '') : '';
    document.getElementById('sup-sf-notes').value = s ? (s.notes || '') : '';

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (window.lucide) lucide.createIcons({ root: modal });
  },

  closeSupplierModal() {
    const modal = document.getElementById('supplier-edit-modal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  },

  async saveSupplierForm(e) {
    e.preventDefault();
    const id = document.getElementById('sup-sf-id').value;
    const name = document.getElementById('sup-sf-name').value.trim();
    const contact = document.getElementById('sup-sf-contact').value.trim();
    const phone = document.getElementById('sup-sf-phone').value.trim();
    const city = document.getElementById('sup-sf-city').value.trim();
    const amount = Number(document.getElementById('sup-sf-amount').value) || 0;
    const address = document.getElementById('sup-sf-address').value.trim();
    const notes = document.getElementById('sup-sf-notes').value.trim();

    if (!name) {
      return app.showAlert({ title: 'Validation Error', message: 'Supplier name is required.' });
    }

    const dup = (this.suppliers || []).find(s => (!id || s.id !== Number(id)) && s.name.trim().toLowerCase() === name.toLowerCase());
    if (dup) {
      return app.showAlert({ title: 'Duplicate Supplier', message: `A supplier with the name "<b>${name}</b>" already exists.<br><br>Duplicate supplier names are not allowed.` });
    }

    const payload = {
      id: id ? Number(id) : null,
      name,
      contact_person: contact,
      phone,
      city,
      amount,
      opening_balance: amount,
      address,
      notes
    };

    try {
      const res = await window.api.saveSupplier(payload);
      if (res && res.success) {
        this.closeSupplierModal();
        app.showToast(id ? 'Supplier updated successfully' : 'Supplier registered successfully', 'success');
        this.selectedSupplierId = id ? Number(id) : res.id;
        await this.loadData();
        if (window.Purchases && Purchases.container) {
          Purchases.loadData();
        }
      } else {
        app.showAlert({ title: 'Error', message: (res && res.error) || 'Failed to save supplier.' });
      }
    } catch (err) {
      console.error('Error saving supplier:', err);
      app.showAlert({ title: 'Error', message: err.message || 'Failed to save supplier.' });
    }
  },

  async deleteSupplier(id, name) {
    if (window.app && typeof app.checkActionPassword === 'function') {
      const allowed = await app.checkActionPassword('Delete Supplier');
      if (!allowed) return;
    }

    const ok = await new Promise(resolve => {
      app.showConfirm({
        title: `Delete Supplier "${name}"?`,
        message: `Are you sure you want to delete this supplier?<br><br>
          <span class="text-rose-600 font-bold">This will permanently remove the supplier profile and their balance record.</span>`,
        confirmText: 'Yes, Delete Supplier',
        confirmColor: 'red',
        onConfirm: () => resolve(true),
        onCancel: () => resolve(false)
      });
    });

    if (ok) {
      try {
        const res = await window.api.deleteSupplier(id);
        if (res && res.success) {
          app.showToast(`Supplier "${name}" deleted`, 'success');
          this.selectedSupplierId = null;
          this.activeLedger = null;
          await this.loadData();
          this.renderSupplierDetail();
          if (window.Purchases && Purchases.container) {
            Purchases.loadData();
          }
        } else {
          app.showAlert({ title: 'Cannot Delete', message: (res && res.error) || 'Failed to delete supplier.' });
        }
      } catch (err) {
        console.error('Error deleting supplier:', err);
        app.showAlert({ title: 'Cannot Delete', message: err.message || 'Failed to delete supplier.' });
      }
    }
  },

  // ==========================================
  // PAY SUPPLIER DEBT MODAL & PAYMENT RECEIPT
  // ==========================================

  openPaymentModal(supplierId) {
    const s = (this.suppliers || []).find(x => x.id === Number(supplierId));
    if (!s) return;

    const modal = document.getElementById('supplier-payment-modal');
    if (!modal) return;

    const bal = Number(s.amount) || 0;
    document.getElementById('spf-supplier-id').value = s.id;
    document.getElementById('spf-supplier-name').textContent = s.name;
    document.getElementById('spf-current-balance').textContent = `Rs. ${Math.round(Math.abs(bal)).toLocaleString()}`;
    const curBalLabel = document.getElementById('spf-current-balance-label');
    if (curBalLabel) curBalLabel.textContent = bal < 0 ? 'Advance:' : 'Balance:';
    document.getElementById('spf-amount').value = bal > 0 ? bal : '';
    document.getElementById('spf-amount').removeAttribute('max');
    document.getElementById('spf-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('spf-notes').value = '';

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (window.lucide) lucide.createIcons({ root: modal });
  },

  onPaymentMethodChange(val) {
    const wrap = document.getElementById('spf-split-wrap');
    if (!wrap) return;
    if (val === 'Split') {
      wrap.classList.remove('hidden');
      wrap.classList.add('grid');
      const total = Math.max(0, Number(document.getElementById('spf-amount')?.value) || 0);
      const cInp = document.getElementById('spf-split-cash');
      const oInp = document.getElementById('spf-split-online');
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
    const total = Math.max(0, Number(document.getElementById('spf-amount')?.value) || 0);
    const cInp = document.getElementById('spf-split-cash');
    const oInp = document.getElementById('spf-split-online');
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
    const modal = document.getElementById('supplier-payment-modal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  },

  fillFullPayment() {
    const sId = document.getElementById('spf-supplier-id').value;
    const s = (this.suppliers || []).find(x => x.id === Number(sId));
    if (s) {
      const bal = Number(s.amount) || 0;
      document.getElementById('spf-amount').value = bal > 0 ? Math.round(bal) : '';
    }
  },

  async savePaymentForm(e) {
    e.preventDefault();
    const supplierId = Number(document.getElementById('spf-supplier-id').value);
    const amount = Number(document.getElementById('spf-amount').value);
    const rawMethod = document.getElementById('spf-method').value;
    let paymentMethod = rawMethod;
    if (rawMethod === 'Split') {
      const c = Math.round(Number(document.getElementById('spf-split-cash')?.value) || 0);
      const o = Math.round(Number(document.getElementById('spf-split-online')?.value) || 0);
      if (c > 0 && o > 0) paymentMethod = `Cash: ${c.toLocaleString()} + Online: ${o.toLocaleString()}`;
      else if (o > 0) paymentMethod = 'Online';
      else if (c > 0) paymentMethod = 'Cash';
      else paymentMethod = 'Cash + Online';
    }
    const date = document.getElementById('spf-date').value;
    const notes = document.getElementById('spf-notes').value.trim();

    if (!supplierId || amount <= 0) {
      return app.showAlert({ title: 'Invalid Payment', message: 'Please enter a valid payment amount.' });
    }

    const supplier = this.suppliers.find(s => s.id === supplierId);
    const supplierName = supplier ? supplier.name : 'Supplier';
    const curBal = supplier ? (Number(supplier.amount) || 0) : 0;
    const newBal = curBal - amount;

    const payload = {
      supplier_id: supplierId,
      amount,
      payment_method: paymentMethod,
      date,
      notes
    };

    app.showConfirm({
      title: 'Confirm Supplier Payment',
      message: `
        <div class="space-y-2.5 text-left mt-2 text-xs">
          <p class="text-slate-600 font-medium">Please confirm recording cash outflow payment to supplier:</p>
          <div class="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
            <div class="flex justify-between">
              <span class="text-slate-500 font-bold">Supplier:</span>
              <span class="font-black text-slate-900">${supplierName}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-500 font-bold">Paid Outflow Amount:</span>
              <span class="font-mono font-black text-emerald-700">Rs. ${Math.round(amount).toLocaleString()}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-500 font-bold">${newBal < 0 ? 'Advance:' : 'Balance:'}</span>
              <span class="font-mono font-black ${newBal > 0 ? 'text-rose-600' : 'text-emerald-700'}">
                Rs. ${Math.round(Math.abs(newBal)).toLocaleString()}
              </span>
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
      confirmText: 'Confirm & Pay',
      confirmColor: 'green',
      onConfirm: async () => {
        try {
          const res = await window.api.paySupplier(payload);
          if (res && res.success) {
            this.closePaymentModal();
            const balNotice = res.new_balance < 0 
              ? `Advance: Rs. ${Math.round(Math.abs(res.new_balance)).toLocaleString()}`
              : `Balance: Rs. ${Math.round(res.new_balance).toLocaleString()}`;
            app.showToast(`Paid Rs. ${Math.round(amount).toLocaleString()} to ${res.supplier_name}. ${balNotice}`, 'success');
            
            await this.loadData();
            if (window.Purchases && Purchases.container) {
              Purchases.loadData();
            }

            // Automatically show A5 payment receipt preview
            setTimeout(() => {
              this.printPaymentReceipt(res.id);
            }, 200);
          } else {
            app.showAlert({ title: 'Payment Failed', message: (res && res.error) || 'Failed to record supplier payment.' });
          }
        } catch (err) {
          console.error('Error paying supplier:', err);
          app.showAlert({ title: 'Payment Failed', message: err.message || 'Failed to record supplier payment.' });
        }
      }
    });
  },

  async deletePayment(paymentId) {
    if (window.app && typeof app.checkActionPassword === 'function') {
      const allowed = await app.checkActionPassword('Delete Supplier Payment');
      if (!allowed) return;
    }

    const ok = await new Promise(resolve => {
      app.showConfirm({
        title: 'Delete Payment?',
        message: 'Are you sure you want to delete this payment record?<br><br><span class="text-rose-600 font-bold">This will add the payment amount back to the supplier\'s payable balance!</span>',
        confirmText: 'Yes, Revert Payment',
        confirmColor: 'red',
        onConfirm: () => resolve(true),
        onCancel: () => resolve(false)
      });
    });

    if (ok) {
      try {
        const res = await window.api.deleteSupplierPayment(paymentId);
        if (res && res.success) {
          app.showToast('Payment deleted and supplier balance reverted', 'success');
          await this.loadData();
          if (this.selectedSupplierId) {
            await this.selectSupplier(this.selectedSupplierId);
          }
          if (window.Purchases && Purchases.container) {
            Purchases.loadData();
          }
        } else {
          app.showAlert({ title: 'Error', message: (res && res.error) || 'Failed to revert payment.' });
        }
      } catch (err) {
        console.error('Error deleting payment:', err);
        app.showAlert({ title: 'Error', message: err.message || 'Failed to revert payment.' });
      }
    }
  },

  openEditPaymentModal(paymentId) {
    const entries = this.activeLedger ? this.activeLedger.entries : [];
    const pay = entries.find(e => e.id === Number(paymentId) && e.record_type === 'payment');
    if (!pay) return app.showAlert({ title: 'Error', message: 'Payment record not found.' });

    const rawDate = pay.date ? pay.date.split(' ')[0] : new Date().toISOString().split('T')[0];
    const currentMethod = (pay.payment_method || 'Cash').toLowerCase().includes('online') ? 'Online' : 'Cash';
    const s = (this.activeLedger && this.activeLedger.supplier) ? this.activeLedger.supplier : {};

    const content = `
      <form onsubmit="Suppliers.saveEditedPayment(event, ${pay.id})" class="space-y-4">
        <div class="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
          <div class="flex items-center justify-between text-xs text-slate-500">
            <span>Supplier: <strong class="text-slate-800">${s.name || 'Vendor'}</strong></span>
            <span>Receipt: <strong class="text-slate-800 font-mono">${pay.invoice_no || `PAY-${pay.id}`}</strong></span>
          </div>
          <div class="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-200">
            <span>Amount Paid: <strong class="text-emerald-700">Rs. ${Number(pay.amount || 0).toLocaleString()}</strong></span>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Payment Date</label>
            <input type="date" id="edit-sup-pay-date" value="${rawDate}" required
                   class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-emerald-500 bg-white">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Payment Method</label>
            <select id="edit-sup-pay-method" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-emerald-500 bg-white">
              <option value="Cash" ${currentMethod === 'Cash' ? 'selected' : ''}>Cash</option>
              <option value="Online" ${currentMethod === 'Online' ? 'selected' : ''}>Online</option>
            </select>
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Notes / Remarks</label>
          <input type="text" id="edit-sup-pay-notes" value="${pay.notes || ''}"
                 placeholder="Online transaction ref, remarks..."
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
      title: `Edit Payment Record (${pay.invoice_no || `PAY-${pay.id}`})`,
      content,
      maxWidth: 'max-w-md'
    });
  },

  async saveEditedPayment(e, paymentId) {
    e.preventDefault();
    const date = document.getElementById('edit-sup-pay-date')?.value;
    const payment_method = document.getElementById('edit-sup-pay-method')?.value || 'Cash';
    const notes = document.getElementById('edit-sup-pay-notes')?.value || '';

    try {
      app.showLoading();
      const res = await window.api.updateSupplierPayment(paymentId, { date, payment_method, notes });
      if (res && res.error) {
        app.showAlert({ title: 'Error', message: res.error });
        return;
      }
      app.closeModal();
      await this.loadData();
      if (this.selectedSupplierId) {
        await this.selectSupplier(this.selectedSupplierId);
      }
      app.showAlert({ title: 'Updated', message: 'Supplier payment details updated.' });
    } catch (err) {
      app.showAlert({ title: 'Error', message: err.message });
    } finally {
      app.hideLoading();
    }
  },

  async printPaymentReceipt(paymentId, supplierId = null) {
    let pay = null;
    let s = null;

    // 1. Fetch direct payment record from DB with joined supplier info
    if (window.api && window.api.getSupplierPayment) {
      try {
        const fullPay = await window.api.getSupplierPayment(paymentId);
        if (fullPay) {
          pay = {
            id: fullPay.id,
            invoice_no: fullPay.receipt_no || `PAY-${fullPay.id}`,
            date: fullPay.date,
            created_at: fullPay.created_at,
            paid_amount: fullPay.amount,
            payment_method: fullPay.payment_method || 'Cash',
            notes: fullPay.notes,
            supplier_id: fullPay.supplier_id
          };
          s = (this.suppliers || []).find(x => x.id === fullPay.supplier_id) || {
            id: fullPay.supplier_id,
            name: fullPay.supplier_name,
            contact_person: fullPay.contact_person,
            phone: fullPay.supplier_phone,
            amount: fullPay.supplier_balance
          };
        }
      } catch (err) {
        console.warn('Failed to load supplier payment directly:', err);
      }
    }

    // 2. Fallback to activeLedger or specified supplier ledger
    if (!pay) {
      const targetSupId = supplierId || this.selectedSupplierId;
      if (targetSupId) {
        if (!this.activeLedger || this.selectedSupplierId !== targetSupId) {
          this.activeLedger = await window.api.getSupplierLedger(targetSupId);
        }
      }
      const entries = this.activeLedger ? this.activeLedger.entries : [];
      pay = entries.find(e => e.id === Number(paymentId) && e.record_type === 'payment');
      if (pay && !s) {
        const supId = pay.supplier_id || targetSupId;
        s = (this.suppliers || []).find(x => x.id === supId);
      }
    }

    if (!s && (supplierId || this.selectedSupplierId)) {
      s = (this.suppliers || []).find(x => x.id === (supplierId || this.selectedSupplierId));
    }

    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const phone = settings.company_phone || '';
    const address = settings.company_address || '';

    const html = `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 6px 8px 0 8px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; background: #fff; box-sizing: border-box; line-height: 1.35;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px;">
          <h1 style="font-size: 17px; font-weight: 800; text-transform: uppercase; margin: 0; letter-spacing: 0.5px; color: #000;">${company}</h1>
          ${address ? `<p style="font-size: 10px; color: #000; margin: 2px 0 0 0; font-weight: 600;">${address}</p>` : ''}
          ${phone ? `<p style="font-size: 9.5px; color: #000; margin: 2px 0 0 0; font-weight: 500;">Tel: ${phone}</p>` : ''}
        </div>

        <div style="text-align: center; margin: 4px 0 6px 0;">
          <span style="display: inline-block; padding: 3px 14px; background: #fff; border: 1.5px solid #000; border-radius: 9999px; font-size: 11px; font-weight: 800; color: #000; letter-spacing: 0.8px; text-transform: uppercase;">
            SUPPLIER PAYMENT VOUCHER
          </span>
        </div>

        <div class="a5-meta-box" style="display: flex; justify-content: space-between; font-size: 10.5px; margin-bottom: 8px; padding: 7px 10px; background: #fff; border: 1.5px solid #000; color: #000; line-height: 1.55;">
          <div>
            <div><strong>Receipt / Ref #:</strong> <span style="font-weight: 800;">${pay ? pay.invoice_no : `PAY-${paymentId}`}</span></div>
            <div><strong>Paid To Supplier:</strong> ${s ? s.name : 'Supplier'}</div>
            ${s && (s.contact_person || s.phone) ? `<div><strong>Contact:</strong> ${s.contact_person ? s.contact_person + ' ' : ''}${s.phone ? '(' + s.phone + ')' : ''}</div>` : ''}
          </div>
          <div style="text-align: right; line-height: 1.55;">
            <div><strong>Date &amp; Time:</strong> ${app.formatDateTime(pay ? (pay.date || pay.created_at) : new Date(), pay ? pay.created_at : null)}</div>
            <div><strong>Payment Mode:</strong> <span style="font-weight: 800;">${pay ? (pay.payment_method || 'Cash') : 'Cash'}</span></div>
          </div>
        </div>

        <div style="background: #fff; border: 1.5px solid #000; border-radius: 4px; padding: 10px; text-align: center; margin: 8px 0; color: #000;">
          <span style="font-size: 9.5px; font-weight: 800; color: #000; text-transform: uppercase; letter-spacing: 0.8px; display: block;">AMOUNT PAID</span>
          <span style="font-size: 24px; font-weight: 800; color: #000; display: block; margin-top: 2px;">
            Rs. ${pay ? Math.round(Number(pay.paid_amount) || 0).toLocaleString() : '0'}
          </span>
          ${pay && pay.notes ? `<p style="font-size: 9.5px; color: #000; margin: 4px 0 0 0; font-weight: 600;">Remarks: ${pay.notes}</p>` : ''}
        </div>

        <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1px solid #000; font-size: 8.5px; margin-top: 6px; background: #fff;">
          <tr>
            <td style="border: 1px solid #000; padding: 4px 6px; font-weight: 600; color: #000; font-size: 8.5px;">${(s && Number(s.amount) < 0) ? 'Remaining Advance Balance:' : 'Remaining Payable Balance:'}</td>
            <td style="border: 1px solid #000; padding: 4px 6px; text-align: right; font-weight: 800; font-size: 10px; color: #000;">
              Rs. ${(s ? Math.round(Math.abs(Number(s.amount) || 0)).toLocaleString() : '0')}
            </td>
          </tr>
        </table>

        <div style="margin-top: 35px; display: flex; justify-content: space-between; font-size: 9px;">
          <div style="border-top: 1.5px solid #000; width: 38%; text-align: center; padding-top: 4px; font-weight: 700; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Paid By (Factory Cashier)
          </div>
          <div style="border-top: 1.5px solid #000; width: 38%; text-align: center; padding-top: 4px; font-weight: 700; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Received By (Supplier / Vendor)
          </div>
        </div>
      </div>
    `;

    app.showA5Preview(html, `Supplier Payment Voucher (${pay ? pay.invoice_no : `PAY-${paymentId}`})`);
  },

  async printSupplierStatement(supplierId) {
    const s = this.suppliers.find(x => x.id === Number(supplierId));
    if (!s) return;

    let ledger = null;
    try {
      ledger = await window.api.getSupplierLedger(s.id);
    } catch (e) {}
    const entries = ledger ? ledger.entries : [];

    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const date = new Date().toLocaleDateString('en-GB');

    let totalPurchased = 0;
    let totalPaid = 0;

    // 1. Calculate running balance chronologically (oldest first)
    const chronological = [...entries].sort((a, b) => {
      const dateA = (a.date || '').split('T')[0].split(' ')[0];
      const dateB = (b.date || '').split('T')[0].split(' ')[0];
      if (dateA && dateB && dateA !== dateB) {
        return dateA.localeCompare(dateB);
      }
      if (a.record_type === 'opening_balance' && b.record_type !== 'opening_balance') return -1;
      if (b.record_type === 'opening_balance' && a.record_type !== 'opening_balance') return 1;
      const ta = (new Date(a.created_at || a.date).getTime()) || 0;
      const tb = (new Date(b.created_at || b.date).getTime()) || 0;
      if (ta !== tb) return ta - tb;
      return (a.id || 0) - (b.id || 0);
    });

    let runningBalance = 0;
    chronological.forEach(e => {
      const isPurchase = e.record_type === 'purchase';
      const isOpening = e.record_type === 'opening_balance';
      const debit = isPurchase ? (Number(e.total_cost) || 0) : (isOpening ? (Number(e.total_cost || e.amount) || 0) : 0);
      const credit = Number(e.paid_amount) || 0;
      totalPurchased += debit;
      totalPaid += credit;
      runningBalance = runningBalance + debit - credit;
      e._runningBalance = runningBalance;
    });

    // 2. Display latest first
    const displayEntries = [...chronological].reverse();

    const rows = displayEntries.map((e, idx) => {
      const isPurchase = e.record_type === 'purchase';
      const isOpening = e.record_type === 'opening_balance';
      const debit = isPurchase ? (Number(e.total_cost) || 0) : (isOpening ? (Number(e.total_cost || e.amount) || 0) : 0);
      const credit = Number(e.paid_amount) || 0;

      return `
        <tr>
          <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-size: 8px; color: #000;">${idx + 1}</td>
          <td style="border: 1px solid #000; padding: 4px 5px; font-size: 8px; color: #000; white-space: nowrap;">${app.formatDateTime(e.date, e.created_at)}</td>
          <td style="border: 1px solid #000; padding: 4px 5px; font-weight: 700; font-size: 8.5px; color: #000;">${e.invoice_no || `REF-${e.id}`}</td>
          <td style="border: 1px solid #000; padding: 4px 5px; font-size: 8.5px; color: #000;">${isOpening ? 'Starting Balance' : (isPurchase ? 'Purchase' : 'Payment')} • ${e.summary_name || e.notes || ''}</td>
          <td style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-weight: 600; font-size: 8.5px; color: #000;">${debit > 0 ? `Rs. ${Math.round(debit).toLocaleString()}` : '-'}</td>
          <td style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-weight: 600; font-size: 8.5px; color: #000;">${credit > 0 ? `Rs. ${Math.round(credit).toLocaleString()}` : '-'}</td>
          <td style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-weight: 700; font-size: 8.5px; color: #000;">
            Rs. ${Math.round(e._runningBalance || 0).toLocaleString()}
          </td>
        </tr>
      `;
    }).join('');

    const html = `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 6px 8px 0 8px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; background: #fff; box-sizing: border-box; line-height: 1.35;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px;">
          <h1 style="font-size: 17px; font-weight: 800; text-transform: uppercase; margin: 0; letter-spacing: 0.5px; color: #000;">${company}</h1>
          <p style="font-size: 10px; color: #000; margin: 2px 0 0 0; font-weight: 600;">SUPPLIER KHATA LEDGER STATEMENT</p>
          <p style="font-size: 9.5px; color: #000; margin: 2px 0 0 0; font-weight: 500;">Statement Date: ${date}</p>
        </div>

        <div class="a5-meta-box" style="display: flex; justify-content: space-between; font-size: 10.5px; margin-bottom: 8px; padding: 7px 10px; background: #fff; border: 1.5px solid #000; color: #000; line-height: 1.55;">
          <div>
            <div><strong>Supplier:</strong> <span style="font-weight: 800;">${s.name}</span></div>
            ${s.contact_person ? `<div><strong>Contact:</strong> ${s.contact_person} (${s.phone || ''})</div>` : ''}
            ${s.city ? `<div><strong>Location:</strong> ${s.city} ${s.address || ''}</div>` : ''}
          </div>
          <div style="text-align: right; line-height: 1.55;">
            <div><strong>Total Billed:</strong> Rs. ${Math.round(totalPurchased).toLocaleString()}</div>
            <div><strong>Total Paid:</strong> Rs. ${Math.round(totalPaid).toLocaleString()}</div>
            <div><strong>${Number(s.amount) < 0 ? 'Advance:' : 'Balance:'}</strong> <span style="font-weight: 800; font-size: 11.5px;">Rs. ${Math.round(Math.abs(Number(s.amount) || 0)).toLocaleString()}</span></div>
          </div>
        </div>

        <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1px solid #000; font-size: 8.5px; margin-top: 4px; margin-bottom: 6px; background: #fff;">
          <thead>
            <tr style="background: #fff; border-bottom: 1.5px solid #000;">
              <th style="border: 1px solid #000; padding: 4.5px 4px; text-align: center; width: 20px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">#</th>
              <th style="border: 1px solid #000; padding: 4.5px 5px; text-align: left; width: 62px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Date</th>
              <th style="border: 1px solid #000; padding: 4.5px 5px; text-align: left; width: 50px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Ref #</th>
              <th style="border: 1px solid #000; padding: 4.5px 5px; text-align: left; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Description</th>
              <th style="border: 1px solid #000; padding: 4.5px 5px; text-align: right; width: 55px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Billed</th>
              <th style="border: 1px solid #000; padding: 4.5px 5px; text-align: right; width: 55px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Paid</th>
              <th style="border: 1px solid #000; padding: 4.5px 5px; text-align: right; width: 58px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Running Due</th>
            </tr>
          </thead>
          <tbody>
            ${rows || `<tr><td colspan="7" style="border: 1px solid #000; padding: 12px; text-align: center; color: #000;">No transactions found.</td></tr>`}
          </tbody>
          <tfoot>
            <tr style="background: #fff; font-weight: 800; border-top: 2px solid #000; color: #000;">
              <td colspan="4" style="border: 1px solid #000; padding: 4.5px 5px; text-align: right; text-transform: uppercase; font-size: 8.5px;">GRAND TOTALS:</td>
              <td style="border: 1px solid #000; padding: 4.5px 5px; text-align: right; font-size: 9px;">Rs. ${Math.round(totalPurchased).toLocaleString()}</td>
              <td style="border: 1px solid #000; padding: 4.5px 5px; text-align: right; font-size: 9px;">Rs. ${Math.round(totalPaid).toLocaleString()}</td>
              <td style="border: 1px solid #000; padding: 4.5px 5px; text-align: right; font-size: 9px;">
                Rs. ${Math.round(Math.abs(Number(s.amount) || 0)).toLocaleString()}
              </td>
            </tr>
          </tfoot>
        </table>

        <div style="margin-top: 32px; display: flex; justify-content: space-between; font-size: 9px;">
          <div style="border-top: 1.5px solid #000; width: 38%; text-align: center; padding-top: 4px; font-weight: 700; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Factory Accountant Signature
          </div>
          <div style="border-top: 1.5px solid #000; width: 38%; text-align: center; padding-top: 4px; font-weight: 700; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Supplier Confirmation Signature
          </div>
        </div>
      </div>
    `;

    app.showA5Preview(html, `Supplier Statement (${s.name})`);
  },

  printSuppliersBalancesList() {
    const list = (this.suppliers || []).filter(s => {
      const bal = Number(s.amount) || 0;
      return bal !== 0; // Exclude 0 balance value entries
    });

    if (list.length === 0) {
      return app.showAlert({
        title: 'No Balances to Print',
        message: 'There are currently no suppliers with an outstanding balance or advance payment (all suppliers have 0 balance).'
      });
    }

    // Sort: highest payable debt first, then advances
    list.sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0));

    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const address = settings.company_address || '';
    const phone = settings.company_phone || '';
    const printDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const printTime = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

    let totalPayable = 0;
    let totalAdvance = 0;
    let payableCount = 0;
    let advanceCount = 0;

    list.forEach(s => {
      const bal = Number(s.amount) || 0;
      if (bal > 0) {
        totalPayable += bal;
        payableCount++;
      } else if (bal < 0) {
        totalAdvance += Math.abs(bal);
        advanceCount++;
      }
    });

    const rows = list.map((s, idx) => {
      const bal = Number(s.amount) || 0;
      const isAdv = bal < 0;
      const absBal = Math.abs(bal);
      const typeLabel = isAdv ? 'Advance' : 'Balance';

      return `
        <tr>
          <td style="border: 1px solid #000; padding: 5px 4px; text-align: center; font-size: 9.5px; color: #000;">${idx + 1}</td>
          <td style="border: 1px solid #000; padding: 5px 6px; font-size: 10px; font-weight: 700; color: #000;">
            ${s.name}
            ${s.contact_person ? `<span style="display: block; font-size: 8.5px; font-weight: 500; color: #000;">Contact: ${s.contact_person}</span>` : ''}
          </td>
          <td style="border: 1px solid #000; padding: 4px 6px; font-size: 8.5px; font-weight: 500; color: #000;">${s.phone || '-'}</td>
          <td style="border: 1px solid #000; padding: 4px 6px; font-size: 8.5px; font-weight: 500; color: #000;">${s.city || s.address || '-'}</td>
          <td style="border: 1px solid #000; padding: 4px 6px; text-align: center; font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #000;">
            ${typeLabel}
          </td>
          <td style="border: 1px solid #000; padding: 4px 6px; text-align: right; font-size: 9px; font-weight: 700; color: #000;">
            Rs. ${Math.round(absBal).toLocaleString()}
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

        <div style="text-align: center; margin: 4px 0 6px 0;">
          <span style="display: inline-block; padding: 3px 14px; background: #fff; border: 1.5px solid #000; border-radius: 9999px; font-size: 11px; font-weight: 800; color: #000; letter-spacing: 0.8px; text-transform: uppercase;">
            SUPPLIERS BALANCE &amp; ADVANCE LIST
          </span>
        </div>

        <div class="a5-meta-box" style="display: flex; justify-content: space-between; font-size: 10.5px; margin-bottom: 8px; padding: 7px 10px; background: #fff; border: 1.5px solid #000; color: #000; line-height: 1.55;">
          <div>
            <div><strong>Report:</strong> Active Balances &amp; Advances</div>
            <div><strong>Generated:</strong> ${printDate} at ${printTime}</div>
          </div>
          <div style="text-align: right; line-height: 1.55;">
            <div><strong>Balance:</strong> Rs. ${Math.round(totalPayable).toLocaleString()} (${payableCount} ${payableCount === 1 ? 'vendor' : 'vendors'})</div>
            ${totalAdvance > 0 ? `<div><strong>Advance Paid:</strong> Rs. ${Math.round(totalAdvance).toLocaleString()} (${advanceCount} ${advanceCount === 1 ? 'vendor' : 'vendors'})</div>` : ''}
          </div>
        </div>

        <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1px solid #000; font-size: 8.5px; margin-top: 4px; margin-bottom: 6px; background: #fff;">
          <thead>
            <tr style="background: #fff; border-bottom: 1.5px solid #000;">
              <th style="border: 1px solid #000; padding: 4.5px 4px; text-align: center; width: 22px; font-weight: 800; font-size: 8.5px; text-transform: uppercase; color: #000;">#</th>
              <th style="border: 1px solid #000; padding: 4.5px 6px; text-align: left; font-weight: 800; font-size: 8.5px; text-transform: uppercase; color: #000;">Supplier Name</th>
              <th style="border: 1px solid #000; padding: 4.5px 6px; text-align: left; font-weight: 800; font-size: 8.5px; text-transform: uppercase; color: #000;">Phone</th>
              <th style="border: 1px solid #000; padding: 4.5px 6px; text-align: left; font-weight: 800; font-size: 8.5px; text-transform: uppercase; color: #000;">Area / City</th>
              <th style="border: 1px solid #000; padding: 4.5px 6px; text-align: center; font-weight: 800; font-size: 8.5px; text-transform: uppercase; width: 65px; color: #000;">Status</th>
              <th style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; font-weight: 800; font-size: 8.5px; text-transform: uppercase; width: 80px; color: #000;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
          <tfoot>
            <tr style="background: #fff; font-weight: 800; border-top: 2px solid #000; color: #000;">
              <td colspan="4" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; text-transform: uppercase; font-size: 9px; color: #000;">TOTAL BALANCE:</td>
              <td colspan="2" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; font-size: 10px; font-weight: 800; color: #000;">Rs. ${Math.round(totalPayable).toLocaleString()}</td>
            </tr>
            ${totalAdvance > 0 ? `
            <tr style="background: #fff; font-weight: 800;">
              <td colspan="4" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; text-transform: uppercase; font-size: 9px; color: #000;">TOTAL ADVANCE:</td>
              <td colspan="2" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; font-size: 10px; font-weight: 800; color: #000;">Rs. ${Math.round(totalAdvance).toLocaleString()}</td>
            </tr>
            ` : ''}
          </tfoot>
        </table>

        <div style="margin-top: 32px; display: flex; justify-content: space-between; font-size: 9.5px;">
          <div style="border-top: 1.5px solid #000; width: 38%; text-align: center; padding-top: 5px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Accountant
          </div>
          <div style="border-top: 1.5px solid #000; width: 38%; text-align: center; padding-top: 5px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Manager / Owner
          </div>
        </div>
      </div>
    `;

    app.showA5Preview(html, 'Suppliers Balance & Advance Summary');
  },

  // =============================================================
  // ALL SUPPLIERS TRANSACTIONS LEDGER (FULL PAGE TABLE VIEW)
  // =============================================================
  async showTransactionsView() {
    const khataView = document.getElementById('suppliers-khata-view');
    const txView = document.getElementById('suppliers-transactions-view');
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
    const khataView = document.getElementById('suppliers-khata-view');
    const txView = document.getElementById('suppliers-transactions-view');
    if (!khataView || !txView) return;

    txView.classList.add('hidden');
    khataView.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
  },

  async loadTransactions() {
    const txView = document.getElementById('suppliers-transactions-view');
    if (!txView) return;

    try {
      this.txTransactions = await window.api.getAllSupplierTransactions({
        supplierId: this.txSupplierFilter ? Number(this.txSupplierFilter) : undefined,
        fromDate: this.txDateFrom || undefined,
        toDate: this.txDateTo || undefined,
        type: this.txTypeFilter || undefined
      }) || [];
    } catch (e) {
      console.error('Failed to load supplier transactions:', e);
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
      const btn = document.getElementById(`sup-tx-tab-${p}`);
      if (btn) {
        if (p === period) {
          btn.className = 'px-3 py-1 text-xs rounded-lg cursor-pointer transition-all bg-white text-slate-950 shadow-xs border border-slate-200/80 font-black';
        } else {
          btn.className = 'px-3 py-1 text-xs rounded-lg cursor-pointer transition-all text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60';
        }
      }
    });

    const pickerWrap = document.getElementById('sup-tx-date-picker-wrap');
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
          <input type="date" id="sup-tx-start-date" value="${this.txStartDate || this.txSelectedDate || ''}" 
                 onchange="Suppliers.onTxCustomDateChange('start', this.value)"
                 oninput="Suppliers.onTxCustomDateChange('start', this.value)"
                 class="bg-transparent text-xs font-bold text-slate-900 outline-none cursor-pointer font-mono">
          <span class="text-[10px] font-black uppercase text-slate-600">To</span>
          <input type="date" id="sup-tx-end-date" value="${this.txEndDate || this.txSelectedDate || ''}" 
                 onchange="Suppliers.onTxCustomDateChange('end', this.value)"
                 oninput="Suppliers.onTxCustomDateChange('end', this.value)"
                 class="bg-transparent text-xs font-bold text-slate-900 outline-none cursor-pointer font-mono">
        </div>
      `;
    }

    if (this.txPeriodType === 'year') {
      const curYear = new Date().getFullYear();
      const years = [curYear, curYear - 1, curYear - 2, curYear + 1];
      return `
        <select id="sup-tx-date-input" onchange="Suppliers.onTxDateChange(this.value)" oninput="Suppliers.onTxDateChange(this.value)"
                class="px-3 py-1 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none cursor-pointer h-[34px]">
          ${years.map(y => `<option value="${y}" ${String(this.txSelectedYear) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
        </select>
      `;
    }

    if (this.txPeriodType === 'month') {
      const ym = (this.txSelectedDate || '').slice(0, 7) || new Date().toISOString().slice(0, 7);
      return `
        <input type="month" id="sup-tx-date-input" value="${ym}"
               onchange="Suppliers.onTxDateChange(this.value)"
               oninput="Suppliers.onTxDateChange(this.value)"
               class="px-2.5 py-1 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none cursor-pointer font-mono h-[34px]">
      `;
    }

    // day
    const curDate = this.txSelectedDate || (window.app && typeof app.getTodayDate === 'function' ? app.getTodayDate() : new Date().toISOString().slice(0, 10));
    return `
      <input type="date" id="sup-tx-date-input" value="${curDate}"
             onchange="Suppliers.onTxDateChange(this.value)"
             oninput="Suppliers.onTxDateChange(this.value)"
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
    const resetWrap = document.getElementById('sup-tx-reset-filter-wrap');
    if (resetWrap) {
      resetWrap.innerHTML = this.isTxFilteredFromCurrent() ? `
        <button type="button" onclick="Suppliers.resetTxToCurrent()" 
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

  onTxSupplierChange(val) {
    this.txSupplierFilter = val;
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
        (t.supplier_name || '').toLowerCase().includes(q) ||
        (t.invoice_no || '').toLowerCase().includes(q) ||
        (t.notes || '').toLowerCase().includes(q) ||
        (t.payment_method || '').toLowerCase().includes(q) ||
        (t.summary_name || '').toLowerCase().includes(q)
      );
    }
    this.txFilteredTransactions = list;
    this.renderTxTable();
    this.updateTxKPIs();
  },

  renderTransactionsViewSkeleton() {
    const txView = document.getElementById('suppliers-transactions-view');
    if (!txView) return;

    const supplierOptions = (this.suppliers || []).map(s => 
      `<option value="${s.id}" ${String(this.txSupplierFilter) === String(s.id) ? 'selected' : ''}>${s.name}</option>`
    ).join('');

    txView.innerHTML = `
      <!-- Header Banner -->
      <div class="bg-gradient-to-r from-blue-950 via-slate-900 to-slate-900 text-white p-4 px-5 rounded-2xl shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border border-blue-800/40 shrink-0 no-print">
        <div>
          <div class="flex items-center gap-2 mb-1">
            <span class="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-mono text-[11px] font-black border border-blue-500/30">TRANSACTIONS</span>
            <h2 class="text-2xl font-black tracking-tight text-white">Suppliers Transactions Ledger</h2>
          </div>
          <p class="text-xs text-slate-300 font-medium">Complete record of raw material purchases, invoices, and debt payment receipts.</p>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <button type="button" onclick="Suppliers.closeTransactionsView()"
                  class="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 shadow-xs transition-all flex items-center gap-2 cursor-pointer active:scale-95" title="Return to Khata Ledgers">
            <i data-lucide="arrow-left" class="w-4 h-4 text-slate-600"></i> Back to Khata
          </button>
          <button type="button" onclick="Suppliers.printTransactionsReport()"
                  class="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer active:scale-95">
            <i data-lucide="printer" class="w-4 h-4 text-white"></i> Print Transactions
          </button>
        </div>
      </div>

      <!-- KPI Summary Cards -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <div class="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Total Transactions</p>
          <h3 class="text-2xl font-black text-slate-900 mt-1" id="sup-tx-stat-count">0</h3>
          <p class="text-xs font-semibold text-slate-500 mt-0.5">Entries recorded</p>
        </div>

        <div class="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Total Purchases (Bill)</p>
          <h3 class="text-2xl font-black text-rose-600 mt-1" id="sup-tx-stat-purchases">Rs. 0</h3>
          <p class="text-xs font-semibold text-rose-600 mt-0.5">Total material cost</p>
        </div>

        <div class="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Total Paid (Payments)</p>
          <h3 class="text-2xl font-black text-emerald-600 mt-1" id="sup-tx-stat-paid">Rs. 0</h3>
          <p class="text-xs font-semibold text-emerald-600 mt-0.5">Cash &amp; bank payments</p>
        </div>

        <div class="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Net Difference</p>
          <h3 class="text-2xl font-black text-amber-600 mt-1" id="sup-tx-stat-balance">Rs. 0</h3>
          <p class="text-xs font-semibold text-amber-600 mt-0.5">Purchases minus payments</p>
        </div>
      </div>

      <!-- Filter Controls Bar -->
      <div class="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div class="flex items-center gap-2.5 flex-1 min-w-[280px]">
          <div class="relative flex-1">
            <i data-lucide="search" class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"></i>
            <input type="text" id="sup-tx-search" value="${this.txSearchQuery || ''}" oninput="Suppliers.onTxSearch(this.value)"
                   placeholder="Search invoice #, supplier name, notes..."
                   class="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-blue-400">
          </div>

          <select id="sup-tx-supplier-filter" onchange="Suppliers.onTxSupplierChange(this.value)"
                  class="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:bg-white focus:border-blue-400">
            <option value="">All Suppliers</option>
            ${supplierOptions}
          </select>

          <select id="sup-tx-type-filter" onchange="Suppliers.onTxTypeChange(this.value)"
                  class="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:bg-white focus:border-blue-400">
            <option value="" ${!this.txTypeFilter ? 'selected' : ''}>All Types</option>
            <option value="purchase" ${this.txTypeFilter === 'purchase' ? 'selected' : ''}>Purchases Only</option>
            <option value="payment" ${this.txTypeFilter === 'payment' ? 'selected' : ''}>Payments Only</option>
          </select>
        </div>

        <!-- Uniform Time Period Filter & Date Pickers -->
        <div class="flex items-center gap-2 flex-wrap">
          <div class="flex bg-slate-200/70 p-0.5 rounded-xl border border-slate-300/70 h-[34px] items-center shadow-inner">
            <button type="button" id="sup-tx-tab-day" onclick="Suppliers.setTxPeriod('day')" 
                    class="px-3 py-1 text-xs rounded-lg cursor-pointer transition-all ${this.txPeriodType === 'day' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/80 font-black' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">Daily</button>
            <button type="button" id="sup-tx-tab-month" onclick="Suppliers.setTxPeriod('month')" 
                    class="px-3 py-1 text-xs rounded-lg cursor-pointer transition-all ${this.txPeriodType === 'month' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/80 font-black' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">Monthly</button>
            <button type="button" id="sup-tx-tab-year" onclick="Suppliers.setTxPeriod('year')" 
                    class="px-3 py-1 text-xs rounded-lg cursor-pointer transition-all ${this.txPeriodType === 'year' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/80 font-black' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">Annual</button>
            <button type="button" id="sup-tx-tab-custom" onclick="Suppliers.setTxPeriod('custom')" 
                    class="px-3 py-1 text-xs rounded-lg cursor-pointer transition-all ${this.txPeriodType === 'custom' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/80 font-black' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">Custom Range</button>
            <button type="button" id="sup-tx-tab-all" onclick="Suppliers.setTxPeriod('all')" 
                    class="px-3 py-1 text-xs rounded-lg cursor-pointer transition-all ${this.txPeriodType === 'all' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/80 font-black' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">All</button>
          </div>

          <div id="sup-tx-date-picker-wrap">
            ${this.renderTxDatePickerHtml()}
          </div>

          <div id="sup-tx-reset-filter-wrap">
            ${this.isTxFilteredFromCurrent() ? `
              <button type="button" onclick="Suppliers.resetTxToCurrent()" 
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
        <div class="flex-1 overflow-y-auto custom-scrollbar" id="sup-tx-table-container">
          <!-- Injected by renderTxTable() -->
        </div>

        <!-- Sticky Table Footer with Totals -->
        <div id="sup-tx-table-footer" class="p-3 bg-slate-50 border-t border-slate-200 shrink-0 flex items-center justify-between text-xs font-bold text-slate-700">
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons();
  },

  renderTxTable() {
    const container = document.getElementById('sup-tx-table-container');
    const footer = document.getElementById('sup-tx-table-footer');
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
    let totalPaid = 0;

    const rows = list.map((tx, idx) => {
      const isPurchase = tx.record_type === 'purchase';
      const bill = Number(tx.total_cost) || 0;
      const paid = Number(tx.paid_amount) || 0;
      totalBills += bill;
      totalPaid += paid;

      const dateStr = (typeof app !== 'undefined' && app.formatDateTime) 
        ? app.formatDateTime(tx.date, tx.created_at) 
        : (tx.date || '');
      const typeBadge = isPurchase
        ? `<span class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-black uppercase tracking-wider whitespace-nowrap">Raw Purchase</span>`
        : `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black uppercase tracking-wider whitespace-nowrap">Debt Payment</span>`;

      const invBadge = isPurchase
        ? `<span class="px-2 py-0.5 rounded-md bg-blue-50 text-blue-900 border border-blue-200 font-mono font-black text-xs whitespace-nowrap">${tx.invoice_no || ('PUR-' + tx.id)}</span>`
        : `<span class="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-900 border border-emerald-200 font-mono font-black text-xs whitespace-nowrap">${tx.invoice_no || ('PAY-' + tx.id)}</span>`;

      const actionBtn = isPurchase
        ? `<button type="button" onclick="if(window.Purchases && Purchases.viewReceipt) Purchases.viewReceipt(${tx.id})"
                   class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs mx-auto"
                   title="Print Purchase Voucher (A5)">
             <i data-lucide="printer" class="w-3.5 h-3.5"></i>
           </button>`
        : `<button type="button" onclick="Suppliers.printPaymentReceipt(${tx.id}, ${tx.supplier_id || 'null'})"
                   class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs mx-auto"
                   title="Print Payment Receipt (A5)">
             <i data-lucide="printer" class="w-3.5 h-3.5"></i>
           </button>`;

      return `
        <tr class="hover:bg-slate-50/80 transition-colors">
          <td class="py-2.5 px-3 border-r border-slate-200 text-center font-bold text-slate-600 text-xs tabular-nums">${idx + 1}</td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-xs font-bold text-slate-800 whitespace-nowrap">${dateStr}</td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-xs">
            <div class="font-black text-slate-900">${tx.supplier_name || '—'}</div>
            ${tx.supplier_phone ? `<div class="text-[10px] text-slate-500 font-medium">${tx.supplier_phone}</div>` : ''}
          </td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-center">${invBadge}</td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-center">${typeBadge}</td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-xs text-slate-700 max-w-[200px]">
            <div class="font-bold text-slate-800 truncate" title="${tx.summary_name || ''}">${tx.summary_name || (isPurchase ? 'Raw Material' : 'Payment')}</div>
            ${tx.notes ? `<div class="text-[10px] text-slate-500 truncate" title="${tx.notes}">${tx.notes}</div>` : ''}
          </td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-right font-black text-slate-900 text-xs tabular-nums whitespace-nowrap">
            ${bill > 0 ? `Rs. ${Math.round(bill).toLocaleString()}` : '<span class="text-slate-400 font-normal">—</span>'}
          </td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-right font-black text-emerald-600 text-xs tabular-nums whitespace-nowrap">
            ${paid > 0 ? `Rs. ${Math.round(paid).toLocaleString()}` : '<span class="text-slate-400 font-normal">—</span>'}
          </td>
          <td class="py-2.5 px-3 border-r border-slate-200 text-xs font-semibold text-slate-600 text-center whitespace-nowrap">
            ${tx.payment_method || (isPurchase ? 'Credit' : 'Cash')}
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
            <th class="py-2.5 px-3 border-r border-slate-200">Supplier</th>
            <th class="py-2.5 px-3 border-r border-slate-200 text-center whitespace-nowrap">Invoice #</th>
            <th class="py-2.5 px-3 border-r border-slate-200 text-center">Type</th>
            <th class="py-2.5 px-3 border-r border-slate-200">Description</th>
            <th class="py-2.5 px-3 text-right border-r border-slate-200 whitespace-nowrap">Total Bill</th>
            <th class="py-2.5 px-3 text-right border-r border-slate-200 whitespace-nowrap">Paid Amount</th>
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
          <span>Total Bill: <strong class="text-slate-900 font-black">Rs. ${Math.round(totalBills).toLocaleString()}</strong></span>
          <span>Total Paid: <strong class="text-emerald-700 font-black">Rs. ${Math.round(totalPaid).toLocaleString()}</strong></span>
          <span>Net Difference: <strong class="${totalBills - totalPaid >= 0 ? 'text-amber-700 font-black' : 'text-emerald-700 font-black'}">Rs. ${Math.round(totalBills - totalPaid).toLocaleString()}</strong></span>
        </div>
      `;
    }

    if (window.lucide) lucide.createIcons({ root: container });
  },

  updateTxKPIs() {
    const list = this.txFilteredTransactions || [];
    let totalBills = 0;
    let totalPaid = 0;

    list.forEach(t => {
      totalBills += (Number(t.total_cost) || 0);
      totalPaid += (Number(t.paid_amount) || 0);
    });

    const cntEl = document.getElementById('sup-tx-stat-count');
    const purEl = document.getElementById('sup-tx-stat-purchases');
    const paidEl = document.getElementById('sup-tx-stat-paid');
    const balEl = document.getElementById('sup-tx-stat-balance');

    if (cntEl) cntEl.textContent = `${list.length} Entries`;
    if (purEl) purEl.textContent = `Rs. ${Math.round(totalBills).toLocaleString()}`;
    if (paidEl) paidEl.textContent = `Rs. ${Math.round(totalPaid).toLocaleString()}`;
    if (balEl) balEl.textContent = `Rs. ${Math.round(totalBills - totalPaid).toLocaleString()}`;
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
    let totalPaid = 0;

    const rows = list.map((tx, idx) => {
      const isPurchase = tx.record_type === 'purchase';
      const bill = Number(tx.total_cost) || 0;
      const paid = Number(tx.paid_amount) || 0;
      totalBills += bill;
      totalPaid += paid;

      return `
        <tr>
          <td style="border: 1px solid #000; padding: 4.5px 4px; text-align: center; font-size: 9px; color: #000;">${idx + 1}</td>
          <td style="border: 1px solid #000; padding: 4.5px 5px; font-size: 8.5px; font-weight: 700; color: #000; white-space: nowrap;">
            ${(typeof app !== 'undefined' && app.formatDateTime) ? app.formatDateTime(tx.date, tx.created_at) : (tx.date || '')}
          </td>
          <td style="border: 1px solid #000; padding: 4.5px 6px; font-size: 9.5px; font-weight: 800; color: #000;">
            ${tx.supplier_name || '—'}
          </td>
          <td style="border: 1px solid #000; padding: 4.5px 5px; text-align: center; font-size: 8.5px; font-family: monospace; font-weight: 700; color: #000;">
            ${tx.invoice_no || ''}
          </td>
          <td style="border: 1px solid #000; padding: 4.5px 5px; text-align: center; font-size: 8px; font-weight: 800; text-transform: uppercase; color: #000;">
            ${isPurchase ? 'Purchase' : 'Payment'}
          </td>
          <td style="border: 1px solid #000; padding: 4.5px 5px; font-size: 8.5px; color: #000;">
            ${tx.summary_name || (isPurchase ? 'Raw Material' : 'Payment')} ${tx.notes ? '• ' + tx.notes : ''}
          </td>
          <td style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; font-size: 9px; font-weight: 700; color: #000; white-space: nowrap;">
            ${bill > 0 ? 'Rs. ' + Math.round(bill).toLocaleString() : '-'}
          </td>
          <td style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; font-size: 9px; font-weight: 700; color: #000; white-space: nowrap;">
            ${paid > 0 ? 'Rs. ' + Math.round(paid).toLocaleString() : '-'}
          </td>
          <td style="border: 1px solid #000; padding: 4.5px 5px; text-align: center; font-size: 8px; font-weight: 600; color: #000;">
            ${tx.payment_method || (isPurchase ? 'Credit' : 'Cash')}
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
            Suppliers Transactions Ledger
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
              <th style="border: 1px solid #000; padding: 4px; text-align: left;">Supplier</th>
              <th style="border: 1px solid #000; padding: 4px; width: 50px; text-align: center;">Invoice</th>
              <th style="border: 1px solid #000; padding: 4px; width: 45px; text-align: center;">Type</th>
              <th style="border: 1px solid #000; padding: 4px; text-align: left;">Description</th>
              <th style="border: 1px solid #000; padding: 4px; width: 60px; text-align: right;">Bill</th>
              <th style="border: 1px solid #000; padding: 4px; width: 60px; text-align: right;">Paid</th>
              <th style="border: 1px solid #000; padding: 4px; width: 45px; text-align: center;">Mode</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
          <tfoot>
            <tr style="background: #fff; font-weight: 800; border-top: 2px solid #000; color: #000;">
              <td colspan="6" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; text-transform: uppercase; font-size: 9px; color: #000;">TOTAL BILL:</td>
              <td colspan="3" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; font-size: 10px; font-weight: 800; color: #000;">Rs. ${Math.round(totalBills).toLocaleString()}</td>
            </tr>
            <tr style="background: #fff; font-weight: 800; color: #000;">
              <td colspan="6" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; text-transform: uppercase; font-size: 9px; color: #000;">TOTAL PAID:</td>
              <td colspan="3" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; font-size: 10px; font-weight: 800; color: #000;">Rs. ${Math.round(totalPaid).toLocaleString()}</td>
            </tr>
            <tr style="background: #f8fafc; font-weight: 800; color: #000;">
              <td colspan="6" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; text-transform: uppercase; font-size: 9px; color: #000;">NET BALANCE:</td>
              <td colspan="3" style="border: 1px solid #000; padding: 4.5px 6px; text-align: right; font-size: 10px; font-weight: 800; color: #000;">Rs. ${Math.round(totalBills - totalPaid).toLocaleString()}</td>
            </tr>
          </tfoot>
        </table>

        <div style="margin-top: 30px; display: flex; justify-content: space-between; font-size: 9px;">
          <div style="border-top: 1.5px solid #000; width: 38%; text-align: center; padding-top: 5px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Prepared By
          </div>
          <div style="border-top: 1.5px solid #000; width: 38%; text-align: center; padding-top: 5px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Authorized Signature
          </div>
        </div>
      </div>
    `;

    app.showA5Preview(html, 'Suppliers Transactions Report');
  }
};

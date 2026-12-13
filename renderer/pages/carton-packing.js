// Stage 2: Carton Packing (Direct from Raw Materials -> Packed Cartons / Sellable Stock)
window.CartonPacking = {
  cartons: [],
  singleItems: [],
  batches: [],
  rawMaterials: [],
  selectedScanIds: [],
  activeTab: 'inventory', // 'inventory' | 'batches'
  searchQuery: '',
  packageFilter: 'all', // 'all' | 'carton' | 'shoper'
  sortField: 'name', // 'name' | 'spec' | 'stock' | 'loaded' | 'cost' | 'price' | 'value' | 'pool_pcs' for inventory; 'packing_number' | 'date' | 'item_name' | 'cartons_packed' | 'pieces_per_carton' | 'total_pieces_consumed' | 'carton_cost' | 'total_cost' | 'carton_sale_price' for batches
  sortOrder: 'asc', // 'asc' | 'desc'
  periodType: 'day', // 'day' | 'month' | 'year' | 'custom' | 'all'
  selectedDate: new Date().toISOString().slice(0, 10),
  startDate: new Date().toISOString().slice(0, 10),
  endDate: new Date().toISOString().slice(0, 10),
  expandedPackingBatches: new Set(),

  async render(container) {
    this.container = container;
    await this.loadData();
  },

  async loadData() {
    try {
      this.cartons = await window.api.getPackedCartons() || [];
      this.singleItems = await window.api.getIcecreamItems() || [];
      this.batches = await window.api.getPackingBatches() || [];
      this.rawMaterials = await window.api.getRawMaterials() || [];
      this.chocolateStock = (await window.api.getChocolateStock?.()) || { stock: 0, unit: 'Liters' };
      this.renderUI();
    } catch (e) {
      console.error('Failed to load packing data:', e);
      if (this.container) {
        this.container.innerHTML = `<div class="p-6 text-red-500 font-bold">Error loading packing: ${e.message}</div>`;
      }
    }
  },

  onPackagingFilterChange(val) {
    this.packageFilter = val || 'all';
    this.updateContentArea();
  },

  renderUI() {
    if (!this.container) return;

    const totalVariants = this.cartons.length;
    const whCtns = this.cartons.filter(c => (c.package_type || 'carton') !== 'shoper').reduce((sum, c) => sum + (c.factory_carton_stock || 0), 0);
    const whShopers = this.cartons.filter(c => c.package_type === 'shoper').reduce((sum, c) => sum + (c.factory_carton_stock || 0), 0);
    const totalWarehouseUnits = whCtns + whShopers;

    const carCtns = this.cartons.filter(c => (c.package_type || 'carton') !== 'shoper').reduce((sum, c) => sum + (c.total_loaded_in_cars || 0), 0);
    const carShopers = this.cartons.filter(c => c.package_type === 'shoper').reduce((sum, c) => sum + (c.total_loaded_in_cars || 0), 0);
    const totalInCars = carCtns + carShopers;

    const totalFinishedStock = totalWarehouseUnits + totalInCars;
    const totalWarehouseValue = this.cartons.reduce((sum, c) => sum + ((c.factory_carton_stock || 0) * (c.carton_sale_price || 0)), 0);

    const filtered = this.cartons.filter(c => {
      if (!this.searchQuery) return true;
      const q = this.searchQuery.toLowerCase();
      return (c.carton_name || '').toLowerCase().includes(q) || (c.item_name || '').toLowerCase().includes(q);
    });

    this.container.innerHTML = `
      <div class="h-full flex flex-col gap-3.5 w-full">
        
        <!-- Header Banner -->
        <div class="bg-gradient-to-r from-purple-950 via-slate-900 to-slate-900 text-white p-4 px-5 rounded-2xl shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border border-purple-800/40">
          <div>
            <div class="flex items-center gap-2 mb-1">
              <span class="px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-mono text-[11px] font-black border border-purple-500/30">STAGE 2</span>
              <h2 class="text-2xl font-black tracking-tight text-white">Carton &amp; Shoper Packing (Finished Inventory)</h2>
            </div>
            <p class="text-xs text-slate-300 font-medium">Produce and pack sellable cartons or shopers directly from raw materials.</p>
          </div>
          <div class="flex items-center gap-2.5 flex-wrap">
            <button onclick="CartonPacking.openScanCounterModal()" class="px-4 py-2.5 bg-white hover:bg-slate-100 active:scale-95 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 transition-all shadow-xs flex items-center gap-2 cursor-pointer" title="Daily Production Barcode Scanner & Temp List">
              <i data-lucide="scan-line" class="w-4 h-4 text-indigo-600"></i>
              <span>Daily Scan List</span>
              <span class="pck-scan-badge px-2 py-0.5 text-[11px] rounded-full bg-indigo-100 text-indigo-800 font-mono font-black border border-indigo-200">0</span>
            </button>
            <button onclick="app.openBarcodeStickerModal(null, 'carton')" class="px-4 py-2.5 bg-white hover:bg-slate-100 active:scale-95 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 transition-all shadow-xs flex items-center gap-2 cursor-pointer" title="Print Barcode Stickers (Speed-X SP-650UL / 4Barcode)">
              <i data-lucide="barcode" class="w-4 h-4 text-amber-600"></i> Barcode Stickers
            </button>
            <button onclick="CartonPacking.openCartonConfigModal()" class="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-95">
              <i data-lucide="settings" class="w-4 h-4 text-purple-600"></i> New Carton / Shoper
            </button>
            <button onclick="CartonPacking.printReport()" class="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-95" title="Print Warehouse Stock Sheet">
              <i data-lucide="printer" class="w-4 h-4 text-slate-600"></i> Print
            </button>
            <button onclick="CartonPacking.openPackModal()" class="px-5 py-2.5 bg-purple-600 hover:bg-purple-500 active:scale-95 text-white font-black text-xs rounded-xl transition-all shadow-md flex items-center gap-2 cursor-pointer">
              <i data-lucide="package-plus" class="w-4 h-4"></i> Pack Stock Now
            </button>
          </div>
        </div>

        <!-- Metric KPI Cards -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
            <div>
              <p class="text-[11px] font-black uppercase text-slate-600 tracking-wider">Warehouse Stock</p>
              <h3 class="text-2xl font-black text-purple-700 mt-1 tabular-nums">${totalWarehouseUnits.toLocaleString()} <span class="text-xs font-black text-purple-900 bg-purple-100 px-1.5 py-0.5 rounded-md">units</span></h3>
              <p class="text-[11px] font-black text-purple-950 mt-0.5">${whCtns.toLocaleString()} <span class="text-purple-700 font-bold">ctns</span> • ${whShopers.toLocaleString()} <span class="text-purple-700 font-bold">shopers</span></p>
            </div>
            <div class="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-black">
              <i data-lucide="warehouse" class="w-5 h-5"></i>
            </div>
          </div>

          <div class="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
            <div>
              <p class="text-[11px] font-black uppercase text-slate-600 tracking-wider">Loaded in Cars</p>
              <h3 class="text-2xl font-black text-blue-600 mt-1 tabular-nums">${totalInCars.toLocaleString()} <span class="text-xs font-black text-blue-900 bg-blue-100 px-1.5 py-0.5 rounded-md">units</span></h3>
              <p class="text-[11px] font-black text-blue-950 mt-0.5">${carCtns.toLocaleString()} <span class="text-blue-700 font-bold">ctns</span> • ${carShopers.toLocaleString()} <span class="text-sky-700 font-bold">shopers</span></p>
            </div>
            <div class="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-black">
              <i data-lucide="truck" class="w-5 h-5"></i>
            </div>
          </div>

          <div class="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
            <div>
              <p class="text-[11px] font-black uppercase text-slate-600 tracking-wider">Warehouse Sale Value</p>
              <h3 class="text-2xl font-black text-emerald-700 mt-1 tabular-nums">Rs. ${Math.round(totalWarehouseValue).toLocaleString()}</h3>
            </div>
            <div class="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-black">
              <i data-lucide="coins" class="w-5 h-5"></i>
            </div>
          </div>
        </div>

        <!-- Navigation Tabs & Search & Date Filters -->
        <div class="bg-white p-2.5 px-3 rounded-xl border border-slate-200 shadow-2xs flex flex-col lg:flex-row justify-between items-center gap-3">
          <div class="flex items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl border border-slate-300/70 w-full lg:w-auto shrink-0 shadow-inner">
            <button onclick="CartonPacking.switchTab('inventory')" class="px-4 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${this.activeTab === 'inventory' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/90' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">
              Carton &amp; Shoper Stock
            </button>
            <button onclick="CartonPacking.switchTab('batches')" class="px-4 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${this.activeTab === 'batches' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/90' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">
              Packing History
            </button>
          </div>

          <!-- Controls: Search + Packaging Filter + Sort + Time Filters -->
          ${this.activeTab !== 'scans' ? `
          <div class="flex items-center gap-2.5 flex-wrap w-full lg:w-auto justify-end">
            <!-- Search -->
            <div class="relative w-full sm:w-52">
              <i data-lucide="search" class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"></i>
              <input type="text" id="pck-search" placeholder="${this.activeTab === 'inventory' ? 'Search carton, shoper...' : 'Search packing #, name...'}"
                     value="${this.searchQuery}" oninput="CartonPacking.onSearch(this.value)"
                     class="w-full pl-9 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-purple-400">
              <button type="button" id="pck-search-clear" onclick="CartonPacking.clearSearch()" title="Clear search"
                      class="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer ${this.searchQuery ? '' : 'hidden'}">
                <i data-lucide="x" class="w-3.5 h-3.5"></i>
              </button>
            </div>

            <!-- Packaging Type Filter (Carton vs Shoper) -->
            ${this.activeTab === 'inventory' ? `
              <div class="flex items-center shrink-0">
                <select id="pck-pkg-filter" onchange="CartonPacking.onPackagingFilterChange(this.value)"
                        class="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none hover:bg-white focus:border-purple-400 cursor-pointer">
                  <option value="all" ${this.packageFilter === 'all' ? 'selected' : ''}>All Packaging</option>
                  <option value="carton" ${this.packageFilter === 'carton' ? 'selected' : ''}>Cartons Only (ctn)</option>
                  <option value="shoper" ${this.packageFilter === 'shoper' ? 'selected' : ''}>Shopers Only (bag)</option>
                </select>
              </div>
            ` : ''}

            <!-- Sort Dropdown -->
            <div class="flex items-center gap-1.5 shrink-0">
              <select id="pck-sort-select" onchange="CartonPacking.onSortSelect(this.value)"
                      class="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none hover:bg-white focus:border-purple-400 cursor-pointer">
                ${this.activeTab === 'inventory' ? `
                  <option value="name_asc" ${this.sortField==='name'&&this.sortOrder==='asc'?'selected':''}>Carton Name (A-Z)</option>
                  <option value="name_desc" ${this.sortField==='name'&&this.sortOrder==='desc'?'selected':''}>Carton Name (Z-A)</option>
                  <option value="stock_desc" ${this.sortField==='stock'&&this.sortOrder==='desc'?'selected':''}>Highest Warehouse Stock</option>
                  <option value="stock_asc" ${this.sortField==='stock'&&this.sortOrder==='asc'?'selected':''}>Lowest Warehouse Stock</option>
                  <option value="loaded_desc" ${this.sortField==='loaded'&&this.sortOrder==='desc'?'selected':''}>Most Loaded in Cars</option>
                  <option value="value_desc" ${this.sortField==='value'&&this.sortOrder==='desc'?'selected':''}>Highest Stock Value</option>
                  <option value="price_desc" ${this.sortField==='price'&&this.sortOrder==='desc'?'selected':''}>Highest Sale Price</option>
                  <option value="pool_pcs_desc" ${this.sortField==='pool_pcs'&&this.sortOrder==='desc'?'selected':''}>Most Loose Pcs in Stock</option>
                ` : `
                  <option value="date_desc" ${this.sortField==='date'&&this.sortOrder==='desc'?'selected':''}>Newest First</option>
                  <option value="date_asc" ${this.sortField==='date'&&this.sortOrder==='asc'?'selected':''}>Oldest First</option>
                  <option value="item_name_asc" ${this.sortField==='item_name'&&this.sortOrder==='asc'?'selected':''}>Item Packed (A-Z)</option>
                  <option value="cartons_packed_desc" ${this.sortField==='cartons_packed'&&this.sortOrder==='desc'?'selected':''}>Most Cartons Packed</option>
                  <option value="total_cost_desc" ${this.sortField==='total_cost'&&this.sortOrder==='desc'?'selected':''}>Highest Batch Cost</option>
                  <option value="packing_number_asc" ${this.sortField==='packing_number'&&this.sortOrder==='asc'?'selected':''}>Packing # (A-Z)</option>
                `}
              </select>
            </div>

            <!-- Period Switcher: Daily | Monthly | Annual | Custom Range | All -->
            <div class="flex bg-slate-200/70 p-0.5 rounded-xl border border-slate-300/70 shrink-0 shadow-inner">
              <button type="button" onclick="CartonPacking.setPeriod('day')" id="pck-tab-day"
                      class="px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-all ${this.periodType === 'day' ? 'font-black bg-white text-slate-950 shadow-xs border border-slate-200/80' : 'font-bold text-slate-700 hover:text-slate-950 hover:bg-white/60'}">
                Daily
              </button>
              <button type="button" onclick="CartonPacking.setPeriod('month')" id="pck-tab-month"
                      class="px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-all ${this.periodType === 'month' ? 'font-black bg-white text-slate-950 shadow-xs border border-slate-200/80' : 'font-bold text-slate-700 hover:text-slate-950 hover:bg-white/60'}">
                Monthly
              </button>
              <button type="button" onclick="CartonPacking.setPeriod('year')" id="pck-tab-year"
                      class="px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-all ${this.periodType === 'year' ? 'font-black bg-white text-slate-950 shadow-xs border border-slate-200/80' : 'font-bold text-slate-700 hover:text-slate-950 hover:bg-white/60'}">
                Annual
              </button>
              <button type="button" onclick="CartonPacking.setPeriod('custom')" id="pck-tab-custom"
                      class="px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-all ${this.periodType === 'custom' ? 'font-black bg-white text-slate-950 shadow-xs border border-slate-200/80' : 'font-bold text-slate-700 hover:text-slate-950 hover:bg-white/60'}">
                Custom Range
              </button>
              <button type="button" onclick="CartonPacking.setPeriod('all')" id="pck-tab-all"
                      class="px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-all ${this.periodType === 'all' ? 'font-black bg-white text-slate-950 shadow-xs border border-slate-200/80' : 'font-bold text-slate-700 hover:text-slate-950 hover:bg-white/60'}">
                All
              </button>
            </div>

            <!-- Date Picker for Day/Month/Year/Custom -->
            ${this.periodType !== 'all' ? `
              <div id="pck-date-picker-wrap" class="shrink-0">
                ${this.periodType === 'custom' ? `
                  <div class="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-xl">
                    <span class="text-[10px] font-black uppercase text-slate-600">From</span>
                    <input type="date" id="pck-start-date" value="${this.startDate || this.selectedDate}" 
                           onchange="CartonPacking.onCustomDateChange('start', this.value)"
                           oninput="CartonPacking.onCustomDateChange('start', this.value)"
                           class="bg-transparent text-xs font-bold text-slate-800 outline-none cursor-pointer">
                    <span class="text-[10px] font-black uppercase text-slate-600">To</span>
                    <input type="date" id="pck-end-date" value="${this.endDate || this.selectedDate}" 
                           onchange="CartonPacking.onCustomDateChange('end', this.value)"
                           oninput="CartonPacking.onCustomDateChange('end', this.value)"
                           class="bg-transparent text-xs font-bold text-slate-800 outline-none cursor-pointer">
                  </div>
                ` : this.periodType === 'year' ? `
                  <select id="pck-date-input" onchange="CartonPacking.onDateChange(this.value)" oninput="CartonPacking.onDateChange(this.value)"
                          class="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-purple-500 cursor-pointer">
                    ${this.getAvailableYears().map(y => `
                      <option value="${y}" ${String(this.selectedDate || '').startsWith(String(y)) ? 'selected' : ''}>${y}</option>
                    `).join('')}
                  </select>
                ` : `
                  <input type="${this.periodType === 'month' ? 'month' : 'date'}" id="pck-date-input" 
                         value="${this.periodType === 'month' ? this.selectedDate.slice(0, 7) : this.selectedDate}" 
                         onchange="CartonPacking.onDateChange(this.value)"
                         oninput="CartonPacking.onDateChange(this.value)"
                         class="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-purple-500 cursor-pointer">
                `}
              </div>
            ` : ''}

            <!-- Red Cross Reset to Current Date/Period -->
            <div id="pck-reset-filter-wrap" class="shrink-0 flex items-center">
              ${this.isFilteredFromCurrent() ? `
                <button type="button" onclick="CartonPacking.resetToCurrent()" 
                        class="w-7 h-7 rounded-xl flex items-center justify-center bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 hover:border-rose-300 shadow-2xs transition-all cursor-pointer active:scale-95" 
                        title="Go back to current (Today)">
                  <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
                </button>
              ` : ''}
            </div>
          </div>
          ` : `
          <div class="flex items-center gap-2 shrink-0">
            <button type="button" onclick="CartonPacking.printDailyScansReport()"
                    class="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer active:scale-95"
                    title="Print Daily Production Sheet (A5)">
              <i data-lucide="printer" class="w-3.5 h-3.5 text-amber-400"></i> Print Sheet
            </button>
            <button type="button" onclick="CartonPacking.clearDailyScans()"
                    class="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer active:scale-95"
                    title="Reset list of scanned cartons for today">
              <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i> Reset List
            </button>
          </div>
          `}
        </div>

        <!-- Period Packing Stats Bar -->
        <div id="pck-stats-container">
          ${this.renderStatsBar()}
        </div>

        <!-- Content Area -->
        <div id="pck-content-area" class="flex-1 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col">
          ${this.renderContentArea()}
        </div>

      </div>

      <!-- Modal Container -->
      <div id="pck-modal-container"></div>
    `;

    if (window.lucide) lucide.createIcons({ root: this.container });
    this.updateScanBadge();
  },

  renderStatsBar() {
    if (this.activeTab === 'scans') return '';
    if (this.periodType === 'all') return '';
    const stats = this.getPeriodStats();
    const periodLabel = this.periodType === 'day' 
      ? `Today (${app.formatDateOnly(this.selectedDate)})` 
      : (this.periodType === 'month' 
        ? `Month (${this.selectedDate.slice(5, 7)}/${this.selectedDate.slice(0, 4)})` 
        : (this.periodType === 'year' 
          ? `Annual (${this.selectedDate.slice(0, 4)})` 
          : `Custom (${app.formatDateOnly(this.startDate)} – ${app.formatDateOnly(this.endDate)})`));
    const badgeText = this.periodType === 'day' 
      ? 'Daily Packing' 
      : (this.periodType === 'month' 
        ? 'Monthly Packing' 
        : (this.periodType === 'year' 
          ? 'Annual Packing' 
          : 'Custom Range Packing'));

    const list = this.getFilteredBatches();
    const batchCtns = list.filter(b => (b.package_type || 'carton') !== 'shoper').reduce((s, b) => s + (b.cartons_packed || 0), 0);
    const batchShopers = list.filter(b => b.package_type === 'shoper').reduce((s, b) => s + (b.cartons_packed || 0), 0);
    const packedBreakdown = (batchCtns > 0 && batchShopers > 0)
      ? ` (${batchCtns} ctns, ${batchShopers} shopers)`
      : (batchShopers > 0 ? ` (${batchShopers} shopers)` : ` (${batchCtns} ctns)`);

    return `
      <div class="bg-purple-50/70 border border-purple-200/80 p-3 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
        <div class="flex items-center gap-2">
          <span class="px-2.5 py-0.5 rounded-lg bg-purple-700 text-white font-black text-[10px] uppercase tracking-wider">
            ${badgeText}
          </span>
          <span class="font-bold text-slate-700">
            Period: <span class="font-mono font-black text-slate-900">${periodLabel}</span>
          </span>
        </div>
        <div class="flex items-center gap-4 flex-wrap font-bold text-slate-600">
          <div>Packing Batches: <span class="font-black text-slate-900 font-mono">${stats.totalBatches} batches</span></div>
          <div>Units Packed: <span class="font-black text-purple-800 font-mono">+${stats.totalCartonsPacked.toLocaleString()}${packedBreakdown}</span></div>
          <div>Pcs Consumed: <span class="font-black text-rose-700 font-mono">-${stats.totalPiecesConsumed.toLocaleString()} pcs</span></div>
          <div>Sale Value: <span class="font-black text-emerald-700 font-mono">Rs. ${Math.round(stats.totalSaleValue).toLocaleString()}</span></div>
        </div>
      </div>
    `;
  },

  renderContentArea() {
    const q = (this.searchQuery || '').toLowerCase();
    let filtered = (this.cartons || []).filter(c => {
      if (this.packageFilter && this.packageFilter !== 'all') {
        if ((c.package_type || 'carton') !== this.packageFilter) return false;
      }
      if (!q) return true;
      return (c.carton_name || '').toLowerCase().includes(q) || (c.item_name || '').toLowerCase().includes(q);
    });

    if (this.activeTab === 'inventory') {
      const sf = this.sortField;
      const so = this.sortOrder === 'desc' ? -1 : 1;
      filtered.sort((a, b) => {
        if (sf === 'name') return so * (a.carton_name || '').localeCompare(b.carton_name || '');
        if (sf === 'spec') return so * ((a.pieces_per_carton || 0) - (b.pieces_per_carton || 0));
        if (sf === 'stock') return so * ((a.factory_carton_stock || 0) - (b.factory_carton_stock || 0));
        if (sf === 'loaded') return so * ((a.total_loaded_in_cars || 0) - (b.total_loaded_in_cars || 0));
        if (sf === 'cost') return so * ((a.carton_cost || 0) - (b.carton_cost || 0));
        if (sf === 'price') return so * ((a.carton_sale_price || 0) - (b.carton_sale_price || 0));
        if (sf === 'value') {
          const valA = (a.factory_carton_stock || 0) * (a.carton_sale_price || 0);
          const valB = (b.factory_carton_stock || 0) * (b.carton_sale_price || 0);
          return so * (valA - valB);
        }
        if (sf === 'pool_pcs') return so * ((a.available_single_pieces || 0) - (b.available_single_pieces || 0));
        return so * (a.carton_name || '').localeCompare(b.carton_name || '');
      });
      return this.renderInventoryTable(filtered);
    } else if (this.activeTab === 'scans') {
      return this.renderDailyScansView();
    } else {
      return this.renderBatchesTable();
    }
  },

  updateContentArea() {
    const statsContainer = document.getElementById('pck-stats-container');
    if (statsContainer) {
      statsContainer.innerHTML = this.renderStatsBar();
    }
    const contentArea = document.getElementById('pck-content-area');
    if (contentArea) {
      contentArea.innerHTML = this.renderContentArea();
      if (window.lucide) lucide.createIcons({ root: contentArea });
    }
  },

  setPeriod(period) {
    this.periodType = period;
    this.renderUI();
  },

  isFilteredFromCurrent() {
    const today = (window.app && typeof app.getTodayDate === 'function')
      ? app.getTodayDate()
      : (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
    if (this.periodType === 'custom') return true;
    if (this.periodType !== 'day') return true;
    if (this.selectedDate && this.selectedDate !== today) return true;
    return false;
  },

  resetToCurrent() {
    const today = (window.app && typeof app.getTodayDate === 'function')
      ? app.getTodayDate()
      : (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
    this.periodType = 'day';
    this.selectedDate = today;
    this.startDate = today;
    this.endDate = today;
    this.renderUI();
  },

  updateResetButton() {
    const wrap = document.getElementById('pck-reset-filter-wrap');
    if (wrap) {
      wrap.innerHTML = this.isFilteredFromCurrent() ? `
        <button type="button" onclick="CartonPacking.resetToCurrent()" 
                class="w-7 h-7 rounded-xl flex items-center justify-center bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 hover:border-rose-300 shadow-2xs transition-all cursor-pointer active:scale-95" 
                title="Go back to current (Today)">
          <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
        </button>
      ` : '';
      if (window.lucide) lucide.createIcons({ root: wrap });
    }
  },

  onDateChange(val) {
    if (!val) return;
    this.selectedDate = val;
    this.updateContentArea();
    this.updateResetButton();
  },

  onCustomDateChange(type, val) {
    if (!val) return;
    if (type === 'start') this.startDate = val;
    if (type === 'end') this.endDate = val;
    this.updateContentArea();
    this.updateResetButton();
  },

  getAvailableYears() {
    const curYear = new Date().getFullYear();
    const years = new Set([curYear, curYear - 1, curYear + 1]);
    (this.batches || []).forEach(b => {
      if (b.date) {
        const y = parseInt(b.date.slice(0, 4));
        if (!isNaN(y)) years.add(y);
      }
    });
    return Array.from(years).sort((a, b) => b - a);
  },

  getFilteredBatches() {
    let list = [...(this.batches || [])];
    if (this.periodType === 'day' && this.selectedDate) {
      list = list.filter(b => b.date === this.selectedDate);
    } else if (this.periodType === 'month' && this.selectedDate) {
      const ym = this.selectedDate.slice(0, 7);
      list = list.filter(b => b.date && b.date.startsWith(ym));
    } else if (this.periodType === 'year' && this.selectedDate) {
      const y = this.selectedDate.slice(0, 4);
      list = list.filter(b => b.date && b.date.startsWith(y));
    } else if (this.periodType === 'custom') {
      if (this.startDate) list = list.filter(b => (b.date || '').slice(0, 10) >= this.startDate);
      if (this.endDate) list = list.filter(b => (b.date || '').slice(0, 10) <= this.endDate);
    }
    if (this.searchQuery) {
      const q = this.searchQuery.toLowerCase();
      list = list.filter(b =>
        (b.packing_number || '').toLowerCase().includes(q) ||
        (b.item_name || '').toLowerCase().includes(q) ||
        (b.carton_name || '').toLowerCase().includes(q)
      );
    }

    if (this.activeTab === 'batches') {
      const sf = this.sortField;
      const so = this.sortOrder === 'desc' ? -1 : 1;
      list.sort((a, b) => {
        if (sf === 'date') {
          const dA = new Date(a.date || a.created_at || 0).getTime() || 0;
          const dB = new Date(b.date || b.created_at || 0).getTime() || 0;
          return so * (dA - dB);
        }
        if (sf === 'packing_number') return so * (a.packing_number || '').localeCompare(b.packing_number || '');
        if (sf === 'item_name') return so * (a.item_name || '').localeCompare(b.item_name || '');
        if (sf === 'cartons_packed') return so * ((a.cartons_packed || 0) - (b.cartons_packed || 0));
        if (sf === 'pieces_per_carton') return so * ((a.pieces_per_carton || 0) - (b.pieces_per_carton || 0));
        if (sf === 'total_pieces_consumed') return so * ((a.total_pieces_consumed || 0) - (b.total_pieces_consumed || 0));
        if (sf === 'carton_cost') return so * ((a.carton_cost || 0) - (b.carton_cost || 0));
        if (sf === 'total_cost') return so * ((a.total_cost || 0) - (b.total_cost || 0));
        if (sf === 'carton_sale_price') return so * ((a.carton_sale_price || 0) - (b.carton_sale_price || 0));
        const dA = new Date(a.date || a.created_at || 0).getTime() || 0;
        const dB = new Date(b.date || b.created_at || 0).getTime() || 0;
        return (dB - dA);
      });
    }

    return list;
  },

  getPackingEventKey(batch) {
    if (!batch) return '';
    const sharedMatch = (batch.raw_materials_summary || '').match(/\[Shared Batch\s+(PCK-[A-Z0-9-]+)\]/i);
    if (sharedMatch) return sharedMatch[1].toUpperCase();
    return (batch.packing_number || `single_${batch.id}`).toUpperCase();
  },

  togglePackingBatchGroup(key) {
    if (!this.expandedPackingBatches) this.expandedPackingBatches = new Set();
    const isExpanding = !this.expandedPackingBatches.has(key);
    if (isExpanding) this.expandedPackingBatches.add(key);
    else this.expandedPackingBatches.delete(key);

    document.querySelectorAll(`tr[data-pck-batch-child="${key}"]`).forEach(row => {
      row.classList.toggle('hidden', !isExpanding);
    });
    document.querySelectorAll(`[data-pck-batch-chevron="${key}"]`).forEach(icon => {
      icon.classList.toggle('rotate-90', isExpanding);
    });
  },

  getPeriodStats() {
    const list = this.getFilteredBatches();
    const totalBatches = new Set(list.map(b => this.getPackingEventKey(b))).size;
    const totalCartonsPacked = list.reduce((sum, b) => sum + (b.cartons_packed || 0), 0);
    const totalPiecesConsumed = list.reduce((sum, b) => sum + (b.total_pieces_consumed || 0), 0);
    const totalSaleValue = list.reduce((sum, b) => sum + ((b.cartons_packed || 0) * (b.carton_sale_price || 0)), 0);

    return {
      totalBatches,
      totalCartonsPacked,
      totalPiecesConsumed,
      totalSaleValue
    };
  },

  toggleSort(field) {
    if (this.sortField === field) {
      this.sortOrder = this.sortOrder === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortField = field;
      this.sortOrder = ['stock', 'loaded', 'cost', 'price', 'value', 'pool_pcs', 'cartons_packed', 'total_pieces_consumed', 'total_cost', 'date'].includes(field) ? 'desc' : 'asc';
    }
    const sel = document.getElementById('pck-sort-select');
    if (sel) sel.value = `${this.sortField}_${this.sortOrder}`;
    this.updateContentArea();
  },

  onSortSelect(val) {
    if (!val) return;
    const parts = val.split('_');
    const order = parts.pop();
    const field = parts.join('_');
    this.sortField = field;
    this.sortOrder = order || 'asc';
    this.updateContentArea();
  },

  getSortIcon(field) {
    if (this.sortField !== field) {
      return `<i data-lucide="arrow-up-down" class="w-3 h-3 text-amber-800/40 ml-1 inline-block"></i>`;
    }
    return this.sortOrder === 'asc'
      ? `<i data-lucide="arrow-up" class="w-3 h-3 text-amber-900 ml-1 inline-block"></i>`
      : `<i data-lucide="arrow-down" class="w-3 h-3 text-amber-900 ml-1 inline-block"></i>`;
  },

  clearSearch() {
    this.searchQuery = '';
    const inp = document.getElementById('pck-search');
    if (inp) {
      inp.value = '';
      inp.focus();
    }
    const clr = document.getElementById('pck-search-clear');
    if (clr) clr.classList.add('hidden');
    this.updateContentArea();
  },

  onSearch(q) {
    this.searchQuery = q;
    const clr = document.getElementById('pck-search-clear');
    if (clr) clr.classList.toggle('hidden', !q);
    this.updateContentArea();
  },

  switchTab(tab) {
    if (tab === 'scans') {
      this.openScanCounterModal();
      return;
    }
    this.activeTab = tab;
    if (tab === 'inventory') {
      this.sortField = 'name';
      this.sortOrder = 'asc';
    } else if (tab === 'batches') {
      this.sortField = 'date';
      this.sortOrder = 'desc';
    }
    this.renderUI();
  },

  renderInventoryTable(cartons) {
    if (cartons.length === 0) {
      return `
        <div class="p-12 text-center text-slate-400 flex flex-col items-center justify-center flex-1">
          <i data-lucide="package-x" class="w-12 h-12 mb-3 text-slate-300"></i>
          <h4 class="text-sm font-black text-slate-600">No packed products configured</h4>
          <p class="text-xs text-slate-400 mt-1">Click "+ New Carton / Shoper" to register packaging rules.</p>
        </div>
      `;
    }

    const totalCartonsCount = cartons.length;
    const totalWarehouseUnits = cartons.reduce((sum, c) => sum + (Number(c.factory_carton_stock) || 0), 0);
    const totalLoadedUnits = cartons.reduce((sum, c) => sum + (Number(c.total_loaded_in_cars) || 0), 0);
    const totalWarehouseValue = cartons.reduce((sum, c) => sum + ((Number(c.factory_carton_stock) || 0) * (Number(c.carton_sale_price) || 0)), 0);
    const totalPoolPcs = cartons.reduce((sum, c) => sum + (Number(c.available_single_pieces) || 0), 0);

    const totalWhCtns = cartons.filter(c => (c.package_type || 'carton') !== 'shoper').reduce((sum, c) => sum + (Number(c.factory_carton_stock) || 0), 0);
    const totalWhShopers = cartons.filter(c => c.package_type === 'shoper').reduce((sum, c) => sum + (Number(c.factory_carton_stock) || 0), 0);

    const totalCarCtns = cartons.filter(c => (c.package_type || 'carton') !== 'shoper').reduce((sum, c) => sum + (Number(c.total_loaded_in_cars) || 0), 0);
    const totalCarShopers = cartons.filter(c => c.package_type === 'shoper').reduce((sum, c) => sum + (Number(c.total_loaded_in_cars) || 0), 0);

    return `
      <div class="overflow-x-auto flex-1">
        <table class="w-full text-left text-xs border-collapse border border-slate-200">
          <thead class="sticky top-0 z-20 bg-amber-100 text-[11px] font-black uppercase tracking-wider text-amber-950 shadow-xs border-b-2 border-amber-300 select-none">
            <tr class="bg-amber-100 border-b-2 border-amber-300">
              <th class="bg-amber-100 py-2.5 px-2 text-center w-10 border-r border-amber-200 text-amber-950 font-black">#</th>
              <th onclick="CartonPacking.toggleSort('name')" class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-between gap-1">
                  <span>Item</span>
                  ${this.getSortIcon('name')}
                </div>
              </th>
              <th onclick="CartonPacking.toggleSort('spec')" class="bg-amber-100 py-2.5 px-3 text-center border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-center gap-1">
                  <span>Pack Size</span>
                  ${this.getSortIcon('spec')}
                </div>
              </th>
              <th onclick="CartonPacking.toggleSort('stock')" class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-end gap-1">
                  <span>Warehouse Stock</span>
                  ${this.getSortIcon('stock')}
                </div>
              </th>
              <th onclick="CartonPacking.toggleSort('loaded')" class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-end gap-1">
                  <span>In Cars</span>
                  ${this.getSortIcon('loaded')}
                </div>
              </th>
              <th onclick="CartonPacking.toggleSort('cost')" class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-end gap-1">
                  <span>Cost</span>
                  ${this.getSortIcon('cost')}
                </div>
              </th>
              <th onclick="CartonPacking.toggleSort('price')" class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-end gap-1">
                  <span>Price</span>
                  ${this.getSortIcon('price')}
                </div>
              </th>
              <th onclick="CartonPacking.toggleSort('value')" class="bg-amber-100 py-2.5 px-3 text-right font-black text-amber-950 border-r border-amber-200 cursor-pointer hover:bg-amber-200 select-none transition-colors">
                <div class="flex items-center justify-end gap-1">
                  <span>Stock Value</span>
                  ${this.getSortIcon('value')}
                </div>
              </th>
              <th class="bg-amber-100 py-2.5 px-3 text-right text-amber-950 font-black">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
            ${cartons.map((c, idx) => {
              const isShoper = (c.package_type || 'carton') === 'shoper';
              const unitAbbr = isShoper ? 'shoper' : 'ctn';
              const unitsAbbr = isShoper ? 'shopers' : 'ctns';
              const stock = c.factory_carton_stock || 0;
              const loaded = c.total_loaded_in_cars || 0;
              const val = Math.round(stock * (c.carton_sale_price || 0));

              return `
                <tr class="hover:bg-slate-50/60 transition-colors">
                  <td class="py-1.5 px-2 text-center text-slate-600 font-bold border-r border-slate-200 text-xs">${idx + 1}</td>
                  <td class="py-1.5 px-3 border-r border-slate-200">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="font-black text-slate-900 text-xs">${c.carton_name}</span>
                      <span class="px-1.5 py-0.5 rounded ${isShoper ? 'bg-sky-50 text-sky-800 border border-sky-300' : 'bg-purple-50 text-purple-800 border border-purple-200'} text-[9px] font-black uppercase tracking-tight">
                        ${isShoper ? 'Shoper' : 'Carton'}
                      </span>
                    </div>
                    <div class="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      ${c.barcode ? `<span class="px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-300 font-mono text-[9px] font-black" title="Barcode: ${c.barcode}">#${c.barcode}</span>` : '<span class="text-[9px] text-slate-500 font-medium italic">No barcode</span>'}
                    </div>
                  </td>
                  <td class="py-1.5 px-3 text-center border-r border-slate-200">
                    <span class="px-2 py-0.5 rounded-md ${isShoper ? 'bg-sky-50 text-sky-800 border border-sky-200' : 'bg-purple-50 text-purple-800 border border-purple-200'} font-mono text-[10px] font-black border whitespace-nowrap">
                      ${c.pieces_per_carton} pcs/${unitAbbr}
                    </span>
                  </td>
                  <td class="py-1.5 px-3 text-right border-r border-slate-200">
                    <span class="text-sm font-black ${stock > 0 ? (isShoper ? 'text-sky-700' : 'text-purple-700') : 'text-slate-500'} tabular-nums">
                      ${stock.toLocaleString()}
                    </span>
                    <span class="text-xs font-black text-slate-700 ml-1 inline-block">${unitsAbbr}</span>
                  </td>
                  <td class="py-1.5 px-3 text-right border-r border-slate-200">
                    <span class="text-xs font-black ${loaded > 0 ? 'text-blue-600' : 'text-slate-500'} tabular-nums">
                      ${loaded.toLocaleString()}
                    </span>
                    <span class="text-xs font-black text-slate-700 ml-1 inline-block">${unitsAbbr}</span>
                  </td>
                  <td class="py-1.5 px-3 text-right font-mono font-bold text-slate-600 tabular-nums border-r border-slate-200">
                    Rs. ${c.carton_cost_price}
                  </td>
                  <td class="py-1.5 px-3 text-right font-black text-slate-900 tabular-nums border-r border-slate-200">
                    Rs. ${c.carton_sale_price}
                  </td>
                  <td class="py-1.5 px-3 text-right font-black text-emerald-700 tabular-nums border-r border-slate-200">
                    Rs. ${val.toLocaleString()}
                  </td>
                  <td class="py-1.5 px-3 text-right">
                    <div class="flex items-center justify-end gap-1.5">
                      <button onclick="app.openBarcodeStickerModal(${c.id}, 'carton')" class="w-7 h-7 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="Print Barcode Stickers">
                        <i data-lucide="barcode" class="w-3.5 h-3.5"></i>
                      </button>
                      <button onclick="CartonPacking.openPackModal(${c.id})" class="w-7 h-7 rounded-lg ${isShoper ? 'bg-sky-50 hover:bg-sky-100 text-sky-700 border-sky-200/80' : 'bg-purple-50 hover:bg-purple-100 text-purple-700 border-purple-200/80'} border flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="${isShoper ? 'Pack Shopers' : 'Pack Cartons'}">
                        <i data-lucide="${isShoper ? 'shopping-bag' : 'package'}" class="w-3.5 h-3.5"></i>
                      </button>
                      <button onclick="CartonPacking.openCartonConfigModal(${c.id})" class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="Edit Pricing / Spec">
                        <i data-lucide="edit-2" class="w-3.5 h-3.5"></i>
                      </button>
                      <button onclick="CartonPacking.deleteCarton(${c.id})" class="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/70 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="Delete Product">
                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
          <tfoot class="bg-slate-100/95 border-t-2 border-slate-300 font-black text-xs text-slate-900 sticky bottom-0 z-10 shadow-sm">
            <tr class="bg-slate-100 border-t-2 border-slate-300">
              <td class="py-2.5 px-2 text-center text-slate-500 font-bold border-r border-slate-300">-</td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-left">
                <div class="flex items-center gap-1.5 font-black text-slate-900 text-xs uppercase tracking-wider">
                  <span class="text-purple-700 font-black">TOTAL:</span>
                  <span>${totalCartonsCount} ${totalCartonsCount === 1 ? 'Product' : 'Products'}</span>
                </div>
              </td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-center text-slate-500 font-bold">-</td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-right font-black text-purple-800 text-sm tabular-nums">
                ${totalWarehouseUnits.toLocaleString()} <span class="text-xs font-black text-slate-700 ml-1 inline-block">units</span>
                <div class="text-[9.5px] font-bold text-slate-500">${totalWhCtns} ctns • ${totalWhShopers} shopers</div>
              </td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-right font-black text-blue-700 text-sm tabular-nums">
                ${totalLoadedUnits.toLocaleString()} <span class="text-xs font-black text-slate-700 ml-1 inline-block">units</span>
                <div class="text-[9.5px] font-bold text-slate-500">${totalCarCtns} ctns • ${totalCarShopers} shopers</div>
              </td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-right font-mono font-bold text-slate-500 text-xs">-</td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-right font-mono font-bold text-slate-500 text-xs">-</td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-right font-black text-emerald-800 text-sm tabular-nums bg-purple-50/70">
                Rs. ${Math.round(totalWarehouseValue).toLocaleString()}
              </td>
              <td class="py-2.5 px-3 text-right text-slate-500 font-bold text-xs">-</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  },

  renderBatchesTable() {
    const batches = this.getFilteredBatches();
    if (batches.length === 0) {
      return `
        <div class="p-12 text-center text-slate-400 flex flex-col items-center justify-center flex-1">
          <i data-lucide="history" class="w-12 h-12 mb-3 text-slate-300"></i>
          <h4 class="text-sm font-black text-slate-600">No packing batches logged</h4>
          <p class="text-xs text-slate-400 mt-1">Pack cartons or shopers to record batch history.</p>
        </div>
      `;
    }

    const batchMap = new Map();
    const groupedEntries = [];
    batches.forEach(b => {
      const key = this.getPackingEventKey(b);
      if (batchMap.has(key)) {
        batchMap.get(key).items.push(b);
      } else {
        const grp = { key, items: [b] };
        batchMap.set(key, grp);
        groupedEntries.push(grp);
      }
    });

    const totalBatchesCount = groupedEntries.length;
    const totalPackedUnits = batches.reduce((sum, b) => sum + (Number(b.cartons_packed) || 0), 0);
    const totalPiecesUsed = batches.reduce((sum, b) => sum + (Number(b.total_pieces_consumed) || 0), 0);
    const grandTotalPackingCost = batches.reduce((sum, b) => sum + (Number(b.total_cost) || 0), 0);

    const batchCtns = batches.filter(b => (b.package_type || 'carton') !== 'shoper').reduce((sum, b) => sum + (Number(b.cartons_packed) || 0), 0);
    const batchShopers = batches.filter(b => b.package_type === 'shoper').reduce((sum, b) => sum + (Number(b.cartons_packed) || 0), 0);

    const renderSingleBatchRow = (b, rowNumCell, isChild = false, batchKey = '') => {
      const isShoper = (b.package_type || 'carton') === 'shoper';
      const unitAbbr = isShoper ? 'shoper' : 'ctn';
      const unitsAbbr = isShoper ? 'shopers' : 'ctns';
      const isExpanded = batchKey && this.expandedPackingBatches && this.expandedPackingBatches.has(batchKey);
      const cleanMat = (b.raw_materials_summary || '')
        .replace(/^\[Batch of \d+ items\]\s*/i, '')
        .replace(/^\[Shared Batch\s+PCK-[A-Z0-9-]+\]\s*/i, '');

      return `
      <tr ${isChild ? `data-pck-batch-child="${batchKey}"` : ''} class="${isChild ? `${isExpanded ? '' : 'hidden'} bg-slate-50/90 hover:bg-slate-100/70 text-[11px]` : 'hover:bg-slate-50/60'} transition-colors">
        <td class="py-1.5 px-2 text-center text-slate-600 font-bold border-r border-slate-200 text-xs">${rowNumCell}</td>
        <td class="py-1.5 px-3 font-mono font-bold ${isChild ? 'text-slate-500 pl-6 text-[11px]' : 'text-purple-800'} border-r border-slate-200">${b.packing_number}</td>
        <td class="py-1.5 px-3 font-mono text-slate-600 text-[11px] whitespace-nowrap border-r border-slate-200">${isChild ? '' : app.formatDateTime(b.date, b.created_at)}</td>
        <td class="py-1.5 px-3 font-black text-slate-900 border-r border-slate-200">
          <div class="flex items-center gap-1.5">
            <span>${b.item_name}</span>
            <span class="px-1.5 py-0.5 rounded ${isShoper ? 'bg-sky-50 text-sky-800 border border-sky-300' : 'bg-purple-50 text-purple-800 border border-purple-200'} text-[9px] font-black uppercase">
              ${isShoper ? 'Shoper' : 'Carton'}
            </span>
          </div>
        </td>
        <td class="py-1.5 px-3 text-right font-black ${isShoper ? 'text-sky-700' : 'text-purple-700'} text-xs tabular-nums border-r border-slate-200">
          +${b.cartons_packed} ${unitsAbbr}
        </td>
        <td class="py-1.5 px-3 text-center font-mono text-[11px] text-slate-500 border-r border-slate-200">${b.pieces_per_carton} pcs/${unitAbbr}</td>
        <td class="py-1.5 px-3 text-slate-600 text-[11px] max-w-xs truncate border-r border-slate-200" title="${cleanMat || 'Standard ingredients'}">${isChild ? '' : (cleanMat || (b.total_pieces_consumed ? b.total_pieces_consumed + ' pcs' : 'Direct packed'))}</td>
        <td class="py-1.5 px-3 text-right font-mono text-slate-700 tabular-nums border-r border-slate-200">Rs. ${b.carton_cost}</td>
        <td class="py-1.5 px-3 text-right font-black text-slate-900 tabular-nums border-r border-slate-200">Rs. ${Math.round(b.total_cost).toLocaleString()}</td>
        <td class="py-1.5 px-3 text-right font-black text-emerald-700 tabular-nums border-r border-slate-200">Rs. ${b.carton_sale_price}</td>
        <td class="py-1.5 px-3 text-center whitespace-nowrap">
          <div class="flex items-center justify-center gap-1.5">
            <button onclick="CartonPacking.printPackingSlip(${b.id})" class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="Print Packing Voucher (A5)">
              <i data-lucide="printer" class="w-3.5 h-3.5"></i>
            </button>
            <button onclick="CartonPacking.openEditBatchModal(${b.id})" class="w-7 h-7 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="Edit Packing Batch">
              <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
            </button>
            <button onclick="CartonPacking.deleteBatch(${b.id})" class="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/70 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="Delete &amp; Reverse Stock">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
    };

    return `
      <div class="overflow-x-auto flex-1">
        <table class="w-full text-left text-xs border-collapse border border-slate-200">
          <thead class="sticky top-0 z-20 bg-amber-100 text-[11px] font-black uppercase tracking-wider text-amber-950 shadow-xs border-b-2 border-amber-300 select-none">
            <tr class="bg-amber-100 border-b-2 border-amber-300">
              <th class="bg-amber-100 py-2.5 px-2 text-center w-10 border-r border-amber-200 text-amber-950 font-black">#</th>
              <th onclick="CartonPacking.toggleSort('packing_number')" class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-between gap-1">
                  <span>Batch #</span>
                  ${this.getSortIcon('packing_number')}
                </div>
              </th>
              <th onclick="CartonPacking.toggleSort('date')" class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 whitespace-nowrap min-w-[95px] cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-between gap-1">
                  <span>Date</span>
                  ${this.getSortIcon('date')}
                </div>
              </th>
              <th onclick="CartonPacking.toggleSort('item_name')" class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-between gap-1">
                  <span>Item</span>
                  ${this.getSortIcon('item_name')}
                </div>
              </th>
              <th onclick="CartonPacking.toggleSort('cartons_packed')" class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-end gap-1">
                  <span>Packed</span>
                  ${this.getSortIcon('cartons_packed')}
                </div>
              </th>
              <th onclick="CartonPacking.toggleSort('pieces_per_carton')" class="bg-amber-100 py-2.5 px-3 text-center border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-center gap-1">
                  <span>Pack Size</span>
                  ${this.getSortIcon('pieces_per_carton')}
                </div>
              </th>
              <th class="bg-amber-100 py-2.5 px-3 text-left border-r border-amber-200 text-amber-950 font-black">Materials Used</th>
              <th onclick="CartonPacking.toggleSort('carton_cost')" class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-end gap-1">
                  <span>Cost</span>
                  ${this.getSortIcon('carton_cost')}
                </div>
              </th>
              <th onclick="CartonPacking.toggleSort('total_cost')" class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-end gap-1">
                  <span>Total Cost</span>
                  ${this.getSortIcon('total_cost')}
                </div>
              </th>
              <th onclick="CartonPacking.toggleSort('carton_sale_price')" class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-end gap-1">
                  <span>Price</span>
                  ${this.getSortIcon('carton_sale_price')}
                </div>
              </th>
              <th class="bg-amber-100 py-2.5 px-3 text-center text-amber-950 font-black">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
            ${groupedEntries.map((grp, idx) => {
              if (grp.items.length === 1) {
                return renderSingleBatchRow(grp.items[0], idx + 1);
              }

              // Sort items so lead batch (matching grp.key) is first
              const sortedItems = [...grp.items].sort((a, b) => {
                if ((a.packing_number || '').toUpperCase() === grp.key) return -1;
                if ((b.packing_number || '').toUpperCase() === grp.key) return 1;
                return (a.id || 0) - (b.id || 0);
              });
              const lead = sortedItems[0];
              const isExpanded = this.expandedPackingBatches && this.expandedPackingBatches.has(grp.key);
              const grpUnits = sortedItems.reduce((s, x) => s + (Number(x.cartons_packed) || 0), 0);
              const grpCtns = sortedItems.filter(x => (x.package_type || 'carton') !== 'shoper').reduce((s, x) => s + (Number(x.cartons_packed) || 0), 0);
              const grpShopers = sortedItems.filter(x => x.package_type === 'shoper').reduce((s, x) => s + (Number(x.cartons_packed) || 0), 0);
              const grpTotalCost = sortedItems.reduce((s, x) => s + (Number(x.total_cost) || 0), 0);
              const grpTotalPcs = sortedItems.reduce((s, x) => s + (Number(x.total_pieces_consumed) || 0), 0);
              const cleanMat = (lead.raw_materials_summary || '')
                .replace(/^\[Batch of \d+ items\]\s*/i, '')
                .replace(/^\[Shared Batch\s+PCK-[A-Z0-9-]+\]\s*/i, '');
              const itemsLabel = sortedItems.map(x => `${x.cartons_packed} ${x.item_name}`).join(', ');
              const packedParts = [];
              if (grpCtns > 0) packedParts.push(`${grpCtns} ctns`);
              if (grpShopers > 0) packedParts.push(`${grpShopers} shopers`);

              const parentRow = `
                <tr class="hover:bg-purple-50/40 transition-colors">
                  <td class="py-1.5 px-2 text-center text-slate-600 font-bold border-r border-slate-200 text-xs">${idx + 1}</td>
                  <td class="py-1.5 px-3 font-mono font-bold text-purple-800 border-r border-slate-200 whitespace-nowrap">
                    <button type="button" onclick="CartonPacking.togglePackingBatchGroup('${grp.key}')"
                            class="inline-flex items-center gap-1.5 text-left hover:text-purple-950 transition-colors cursor-pointer group">
                      <span data-pck-batch-chevron="${grp.key}" class="inline-flex items-center justify-center w-4 h-4 rounded bg-purple-100 group-hover:bg-purple-200 text-purple-800 transition-transform ${isExpanded ? 'rotate-90' : ''}">
                        <i data-lucide="chevron-right" class="w-3 h-3"></i>
                      </span>
                      <span>${lead.packing_number}</span>
                    </button>
                  </td>
                  <td class="py-1.5 px-3 font-mono text-slate-600 text-[11px] whitespace-nowrap border-r border-slate-200">${app.formatDateTime(lead.date, lead.created_at)}</td>
                  <td class="py-1.5 px-3 font-black text-slate-900 border-r border-slate-200">
                    <button type="button" onclick="CartonPacking.togglePackingBatchGroup('${grp.key}')" class="flex items-center gap-1.5 text-left cursor-pointer hover:text-purple-800">
                      <span class="px-1.5 py-0.5 rounded bg-purple-100 text-purple-900 border border-purple-200 text-[10px] font-black shrink-0">${sortedItems.length} Items</span>
                      <span class="text-xs font-bold text-slate-700 truncate max-w-[200px]" title="${itemsLabel.replace(/"/g, '&quot;')}">${itemsLabel}</span>
                    </button>
                  </td>
                  <td class="py-1.5 px-3 text-right font-black text-purple-700 text-xs tabular-nums border-r border-slate-200">
                    +${grpUnits} units
                    ${packedParts.length > 0 ? `<div class="text-[9.5px] font-bold text-slate-500">${packedParts.join(' • ')}</div>` : ''}
                  </td>
                  <td class="py-1.5 px-3 text-center font-mono text-[11px] text-slate-500 border-r border-slate-200">${grpTotalPcs} pcs</td>
                  <td class="py-1.5 px-3 text-slate-600 text-[11px] max-w-xs truncate border-r border-slate-200" title="${cleanMat || 'Standard ingredients'}">${cleanMat || `${grpTotalPcs} pcs`}</td>
                  <td class="py-1.5 px-3 text-right font-mono text-slate-400 border-r border-slate-200">-</td>
                  <td class="py-1.5 px-3 text-right font-black text-slate-900 tabular-nums border-r border-slate-200">Rs. ${Math.round(grpTotalCost).toLocaleString()}</td>
                  <td class="py-1.5 px-3 text-right font-mono text-slate-400 border-r border-slate-200">-</td>
                  <td class="py-1.5 px-3 text-center whitespace-nowrap">
                    <div class="flex items-center justify-center gap-1.5">
                      <button onclick="CartonPacking.printPackingSlip(${lead.id})" class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="Print Packing Voucher (A5)">
                        <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              `;

              const childRows = sortedItems.map(item => renderSingleBatchRow(item, '↳', true, grp.key)).join('');
              return parentRow + childRows;
            }).join('')}
          </tbody>
          <tfoot class="bg-slate-100/95 border-t-2 border-slate-300 font-black text-xs text-slate-900 sticky bottom-0 z-10 shadow-sm">
            <tr class="bg-slate-100 border-t-2 border-slate-300">
              <td class="py-2.5 px-3 border-r border-slate-300 text-left" colspan="4">
                <div class="flex items-center gap-1.5 font-black text-slate-900 text-xs uppercase tracking-wider">
                  <span class="text-purple-700 font-black">TOTAL:</span>
                  <span>${totalBatchesCount} ${totalBatchesCount === 1 ? 'Packing Batch' : 'Packing Batches'}</span>
                </div>
              </td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-right font-black text-purple-700 text-xs tabular-nums">
                +${totalPackedUnits.toLocaleString()} units
                <div class="text-[9.5px] font-bold text-slate-500">+${batchCtns} ctns • +${batchShopers} shopers</div>
              </td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-center text-slate-400 font-bold">-</td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-right font-black text-rose-600 text-xs tabular-nums">
                -${totalPiecesUsed.toLocaleString()} pcs
              </td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-center text-slate-400 font-bold">-</td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-right font-black text-slate-900 text-xs tabular-nums bg-purple-50/70">
                Rs. ${Math.round(grandTotalPackingCost).toLocaleString()}
              </td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-center text-slate-400 font-bold">-</td>
              <td class="py-2.5 px-3"></td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  },

  async openPackModal(defaultCartonId = null, defaultQty = null) {
    const modalEl = document.getElementById('pck-modal-container');
    if (!modalEl) return;

    // Refresh fresh stock data
    try {
      this.rawMaterials = await window.api.getRawMaterials() || this.rawMaterials || [];
      this.chocolateStock = (await window.api.getChocolateStock?.()) || this.chocolateStock || { stock: 0, unit: 'Liters' };
    } catch (e) {}

    const defaultCarton = defaultCartonId ? this.cartons.find(x => x.id === Number(defaultCartonId)) : null;
    const isShoper = defaultCarton?.package_type === 'shoper';
    const unitSingular = isShoper ? 'Shoper' : 'Carton';
    const unitPlural = isShoper ? 'Shopers' : 'Cartons';

    modalEl.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1200] p-4" onclick="if(event.target===this) CartonPacking.closeModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-6xl w-full overflow-hidden border border-slate-200">
          <div class="px-6 py-4 bg-slate-50/90 border-b border-slate-200/80 flex justify-between items-center shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 border border-purple-200/80 flex items-center justify-center font-black shadow-2xs shrink-0">
                <i data-lucide="box" class="w-4.5 h-4.5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900 tracking-tight leading-snug">Pack &amp; Produce <span id="pk-header-unit">${unitPlural}</span></h3>
                <p class="text-[11px] font-semibold text-slate-400 leading-none mt-0.5">Stage 2 • Direct production from raw materials into warehouse inventory</p>
              </div>
            </div>
            <button type="button" onclick="CartonPacking.closeModal()" class="modal-close-btn" title="Close (Esc)">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>

          <form onsubmit="CartonPacking.handlePackingSubmit(event)" class="p-6 space-y-4">
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              
              <!-- LEFT COLUMN: Product, Quantity, Pricing & Summary -->
              <div class="lg:col-span-4 space-y-3.5">
                <!-- 1. Select Carton / Shoper Product (Searchable) -->
                <div class="relative dropdown-wrap" id="pk-carton-wrap">
                  <label class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1">Select Product *</label>
                  <input type="hidden" id="pk-carton-id" value="${defaultCarton ? defaultCarton.id : ''}">
                  
                  <div class="relative">
                    <i data-lucide="search" class="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"></i>
                    <input type="text" id="pk-carton-search" autocomplete="off"
                           placeholder="Type to search product (e.g. Chocbar, Lolly)..."
                           value="${defaultCarton ? defaultCarton.carton_name : ''}"
                           onclick="CartonPacking.openCartonDropdown()"
                           oninput="CartonPacking.filterCartonDropdown(this.value)"
                           onkeydown="CartonPacking.onCartonKeydown(event)"
                           class="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 outline-none focus:bg-white focus:border-purple-500 transition-all cursor-pointer">
                    <button type="button" onclick="CartonPacking.toggleCartonDropdown()"
                            class="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer">
                      <i data-lucide="chevron-down" class="w-4 h-4"></i>
                    </button>
                  </div>

                  <!-- Floating Searchable Dropdown -->
                  <div id="pk-carton-dropdown" class="search-dropdown absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden hidden max-h-56 overflow-y-auto z-[1300] divide-y divide-slate-100">
                  </div>
                </div>

                <!-- 2. Quantity & Pcs per carton/shoper -->
                <div class="grid grid-cols-2 gap-3 items-end">
                  <div>
                    <label id="pk-label-pcs" class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1 h-5 flex items-center truncate" title="Pieces Per ${unitSingular}">Pieces / ${unitSingular}</label>
                    <input type="number" step="1" min="1" id="pk-pcs-per-carton" value="${isShoper ? 25 : 20}" required oninput="CartonPacking.calcPackingTotal()"
                           class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-black text-slate-900 outline-none focus:bg-white focus:border-purple-500 tabular-nums">
                  </div>
                  <div>
                    <label id="pk-label-qty" class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1 h-5 flex items-center truncate" title="${unitPlural} to Pack">${unitPlural} to Pack *</label>
                    <input type="number" step="1" min="1" id="pk-cartons-qty" required placeholder="e.g. 5" oninput="CartonPacking.calcPackingTotal()"
                           class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-black text-purple-700 outline-none focus:bg-white focus:border-purple-500 tabular-nums">
                  </div>
                </div>

                <!-- 3. Prices & Date -->
                <div class="grid grid-cols-2 gap-3 items-end">
                  <div>
                    <label id="pk-label-price" class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1 h-5 flex items-center truncate" title="${unitSingular} Sale Price (Rs.)">${unitSingular} Sale Price (Rs.) *</label>
                    <input type="number" step="any" min="0" id="pk-sale-price" required placeholder="e.g. 250"
                           class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-black text-emerald-700 outline-none focus:bg-white focus:border-purple-500 tabular-nums">
                  </div>
                  <div>
                    <label class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1 h-5 flex items-center truncate">Packing Date</label>
                    <input type="date" id="pk-date" value="${new Date().toISOString().split('T')[0]}"
                           class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-purple-500 font-mono">
                  </div>
                </div>

                <!-- 4. Calculation Box -->
                <div class="p-3.5 bg-purple-50/80 border border-purple-200/80 rounded-2xl space-y-1.5 shadow-2xs">
                  <div class="flex justify-between items-center text-xs">
                    <span class="font-bold text-purple-900">Total Pieces Produced:</span>
                    <span id="pk-pcs-needed-display" class="font-black text-purple-900 tabular-nums">0 pieces</span>
                  </div>
                  <div class="flex justify-between items-center text-xs">
                    <span id="pk-label-cost" class="font-bold text-purple-900">Cost Per ${unitSingular}:</span>
                    <span id="pk-carton-cost-display" class="font-black text-purple-900 tabular-nums">Rs. 0</span>
                  </div>
                  <div class="flex justify-between items-center pt-1.5 border-t border-purple-200 text-sm font-black">
                    <span class="text-purple-950">Total Packing Cost:</span>
                    <span id="pk-total-cost-display" class="text-purple-700 tabular-nums">Rs. 0</span>
                  </div>
                </div>
              </div>

              <!-- RIGHT COLUMN: Deduct Raw Materials Consumed -->
              <div class="lg:col-span-8 bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200 flex flex-col h-full min-h-[350px]">
                <div class="flex items-center justify-between mb-2 shrink-0 pb-2 border-b border-slate-200">
                  <div>
                    <label class="text-[11px] font-black uppercase text-slate-800 tracking-wider block">Deduct Raw Materials Consumed</label>
                    <span class="text-[10px] text-slate-500 font-medium">Auto-deducted from factory inventory</span>
                  </div>
                  <button type="button" id="pk-add-mat-btn" onclick="CartonPacking.addMaterialDeductionRow()" 
                          class="px-2.5 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-black shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 shrink-0">
                    <i data-lucide="plus" class="w-3.5 h-3.5"></i> Add Material
                  </button>
                </div>

                <div id="pk-materials-list" class="space-y-2 overflow-y-auto max-h-[360px] pr-1 custom-scrollbar flex-1">
                  <!-- Injected dynamically -->
                </div>
              </div>

            </div>

            <!-- FOOTER BUTTONS -->
            <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onclick="CartonPacking.closeModal()" class="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" id="pk-submit-btn" class="px-6 py-2.5 bg-purple-600 hover:bg-purple-500 active:scale-95 text-white rounded-xl text-xs font-black shadow-md transition-all flex items-center gap-2 cursor-pointer">
                <i data-lucide="check" class="w-4 h-4"></i> Complete ${unitSingular} Packing
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons({ root: modalEl });

    if (defaultCartonId) {
      this.onCartonSelectChange(defaultCartonId);
      if (defaultQty && Number(defaultQty) > 0) {
        const qtyInp = document.getElementById('pk-cartons-qty');
        if (qtyInp) {
          qtyInp.value = Number(defaultQty);
          this.calcPackingTotal();
        }
      }
    }
    // Add one default raw material deduction row for convenience if raw materials exist
    this.addMaterialDeductionRow();
  },

  openCartonDropdown() {
    const dropdown = document.getElementById('pk-carton-dropdown');
    if (!dropdown) return;
    const searchVal = document.getElementById('pk-carton-search')?.value || '';
    this.filterCartonDropdown(searchVal);
    if (window.lucide) lucide.createIcons({ root: dropdown });
  },

  toggleCartonDropdown() {
    const dropdown = document.getElementById('pk-carton-dropdown');
    if (!dropdown) return;
    if (dropdown.classList.contains('hidden')) {
      this.openCartonDropdown();
      document.getElementById('pk-carton-search')?.focus();
    } else {
      dropdown.classList.add('hidden');
    }
  },

  filterCartonDropdown(query = '') {
    const dropdown = document.getElementById('pk-carton-dropdown');
    if (!dropdown) return;
    const q = (query || '').toLowerCase().trim();
    const currentId = Number(document.getElementById('pk-carton-id')?.value) || null;

    const allCartons = [...(this.cartons || [])].sort((a, b) => (a.carton_name || '').localeCompare(b.carton_name || ''));

    let matches = [];
    if (!q) {
      matches = allCartons;
    } else {
      const getWords = (str) => (str || '').toLowerCase().split(/[\s\-_\/,\.]+/).filter(Boolean);
      const scored = [];

      for (const c of allCartons) {
        const name = (c.carton_name || '').toLowerCase();
        const barcode = (c.barcode || '').toLowerCase();
        const words = getWords(name);

        let tier = 999;
        if (barcode === q) tier = 0;
        else if (name.startsWith(q)) tier = 1;
        else if (words.some(w => w.startsWith(q))) tier = 2;
        else if (barcode.startsWith(q)) tier = 3;
        else if (q.length >= 2 && name.includes(q)) tier = 4;
        else if (q.length >= 2 && barcode.includes(q)) tier = 5;

        if (tier < 999) {
          scored.push({ c, tier });
        }
      }

      scored.sort((a, b) => {
        if (a.tier !== b.tier) return a.tier - b.tier;
        return (a.c.carton_name || '').localeCompare(b.c.carton_name || '');
      });

      matches = scored.map(item => item.c);
    }

    if (matches.length === 0) {
      dropdown.innerHTML = `
        <div class="p-4 text-center text-xs font-bold text-slate-400">
          No products match "${query}"
        </div>
      `;
      dropdown.classList.remove('hidden');
      return;
    }

    this.cartonMatches = matches;
    this.cartonActiveIdx = 0;

    dropdown.innerHTML = matches.map((c, idx) => {
      const isSelected = c.id === currentId;
      const isShoper = c.package_type === 'shoper';
      return `
        <div class="px-3.5 py-2.5 hover:bg-purple-50/80 cursor-pointer flex items-center justify-between transition-colors ${isSelected ? 'bg-purple-50 font-black text-purple-950' : 'text-slate-800'}"
             onclick="CartonPacking.selectCartonProduct(${c.id})">
          <div>
            <div class="flex items-center gap-1.5">
              <span class="text-xs font-black text-slate-900">${c.carton_name}</span>
              <span class="px-1.5 py-0.5 rounded ${isShoper ? 'bg-sky-50 text-sky-800 border border-sky-300' : 'bg-purple-50 text-purple-800 border border-purple-200'} text-[9px] font-black uppercase">
                ${isShoper ? 'Shoper' : 'Carton'}
              </span>
            </div>
            <div class="text-[10px] text-slate-500 font-bold mt-0.5">Loose Pcs in Stock: <span class="font-black text-slate-700">${c.available_single_pieces || 0} pcs</span></div>
          </div>
          <div class="text-right">
            <span class="text-xs font-mono font-black text-purple-700">Rs. ${c.carton_sale_price || 0}</span>
            <span class="text-[10px] text-slate-400 block font-normal">${c.pieces_per_carton || 0} pcs/${isShoper ? 'shoper' : 'ctn'}</span>
          </div>
        </div>
      `;
    }).join('');

    dropdown.classList.remove('hidden');
  },

  selectCartonProduct(id) {
    const c = (this.cartons || []).find(x => x.id === Number(id));
    if (!c) return;
    const hiddenInp = document.getElementById('pk-carton-id');
    const searchInp = document.getElementById('pk-carton-search');
    const dropdown = document.getElementById('pk-carton-dropdown');

    if (hiddenInp) hiddenInp.value = c.id;
    if (searchInp) searchInp.value = c.carton_name;
    if (dropdown) dropdown.classList.add('hidden');

    this.onCartonSelectChange(c.id);
  },

  onCartonKeydown(e) {
    const dropdown = document.getElementById('pk-carton-dropdown');
    if (!dropdown || dropdown.classList.contains('hidden')) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        this.openCartonDropdown();
        e.preventDefault();
      }
      return;
    }

    if (e.key === 'Escape') {
      dropdown.classList.add('hidden');
      e.preventDefault();
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (this.cartonMatches && this.cartonMatches.length > 0) {
        const item = this.cartonMatches[this.cartonActiveIdx || 0] || this.cartonMatches[0];
        if (item) this.selectCartonProduct(item.id);
      }
    }
  },

  onCartonSelectChange(id) {
    const c = this.cartons.find(x => x.id === Number(id));
    if (c) {
      const isShoper = c.package_type === 'shoper';
      const unitSingular = isShoper ? 'Shoper' : 'Carton';
      const unitPlural = isShoper ? 'Shopers' : 'Cartons';

      const unitHeader = document.getElementById('pk-header-unit');
      if (unitHeader) unitHeader.textContent = unitPlural;

      const pcsLabel = document.getElementById('pk-label-pcs');
      if (pcsLabel) {
        pcsLabel.textContent = `Pieces / ${unitSingular}`;
        pcsLabel.title = `Pieces Per ${unitSingular}`;
      }

      const qtyLabel = document.getElementById('pk-label-qty');
      if (qtyLabel) {
        qtyLabel.textContent = `${unitPlural} to Pack *`;
        qtyLabel.title = `${unitPlural} to Pack`;
      }

      const priceLabel = document.getElementById('pk-label-price');
      if (priceLabel) {
        priceLabel.textContent = `${unitSingular} Sale Price (Rs.) *`;
        priceLabel.title = `${unitSingular} Sale Price (Rs.)`;
      }

      const costLabel = document.getElementById('pk-label-cost');
      if (costLabel) costLabel.textContent = `Cost Per ${unitSingular}:`;

      const submitBtn = document.getElementById('pk-submit-btn');
      if (submitBtn) {
        submitBtn.innerHTML = `<i data-lucide="check" class="w-4 h-4"></i> Complete ${unitSingular} Packing`;
        if (window.lucide) lucide.createIcons({ root: submitBtn });
      }

      document.getElementById('pk-pcs-per-carton').value = c.pieces_per_carton || (isShoper ? 25 : 20);
      document.getElementById('pk-sale-price').value = c.carton_sale_price || 250;
      this.calcPackingTotal();
    }
  },

  calcPackingTotal() {
    const cartonId = Number(document.getElementById('pk-carton-id')?.value);
    const c = this.cartons.find(x => x.id === cartonId);
    if (!c) return;

    const isShoper = c.package_type === 'shoper';
    const unitAbbr = isShoper ? 'shoper' : 'ctn';
    const unitsAbbr = isShoper ? 'shopers' : 'ctns';

    const pcsPerCarton = Number(document.getElementById('pk-pcs-per-carton')?.value) || (isShoper ? 25 : 20);
    const cartonsQty = Number(document.getElementById('pk-cartons-qty')?.value) || 0;
    const totalPcsNeeded = pcsPerCarton * cartonsQty;

    const singleCost = (c.carton_cost_price && c.pieces_per_carton) ? (c.carton_cost_price / c.pieces_per_carton) : 10;
    const cartonCost = pcsPerCarton * singleCost;
    const totalCost = cartonsQty * cartonCost;

    const pcsDisplay = document.getElementById('pk-pcs-needed-display');
    const costDisplay = document.getElementById('pk-carton-cost-display');
    const totalCostDisplay = document.getElementById('pk-total-cost-display');

    if (pcsDisplay) pcsDisplay.textContent = `${totalPcsNeeded.toLocaleString()} pieces (${cartonsQty} ${unitsAbbr} × ${pcsPerCarton} pcs)`;
    if (costDisplay) costDisplay.textContent = `Rs. ${Math.round(cartonCost)}`;
    if (totalCostDisplay) totalCostDisplay.textContent = `Rs. ${Math.round(totalCost).toLocaleString()}`;

    const isZeroOrNegative = cartonsQty <= 0;
    const qtyInput = document.getElementById('pk-cartons-qty');

    if (qtyInput) {
      if (isZeroOrNegative) {
        qtyInput.classList.remove('border-slate-300', 'text-purple-700');
        qtyInput.classList.add('border-amber-400', 'text-slate-900');
      } else {
        qtyInput.classList.remove('border-amber-400', 'border-rose-500', 'bg-rose-50/50', 'text-rose-700');
        qtyInput.classList.add('border-slate-300', 'text-purple-700');
      }
    }

    this.validateMaterialsStock();
  },

  addMaterialDeductionRow() {
    const list = document.getElementById('pk-materials-list');
    if (!list) return;

    const currentSelects = Array.from(list.querySelectorAll('.pk-mat-select'));
    const currentSelected = new Set(currentSelects.map(s => String(s.value)).filter(v => v && v !== ''));

    const chocolateSelected = currentSelected.has('chocolate');
    const unselectedMaterials = (this.rawMaterials || []).filter(m => !currentSelected.has(String(m.id)));
    const canAddMore = !chocolateSelected || unselectedMaterials.length > 0;

    if (!canAddMore) {
      app.showToast('All raw materials and chocolate have already been added.', 'info');
      return;
    }

    let defaultVal = '';

    const rowId = 'pk-mat-row-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
    const div = document.createElement('div');
    div.id = rowId;
    div.className = 'px-2 py-1 bg-white border border-slate-200/90 rounded-lg space-y-0.5 shadow-2xs hover:border-purple-300 transition-all relative';
    div.innerHTML = `
      <div class="flex items-center gap-1.5">
        <input type="hidden" class="pk-mat-select" id="${rowId}-val" value="${defaultVal}">
        <div id="${rowId}-selector-wrap" class="flex-1 min-w-0 relative dropdown-wrap"></div>
        <div id="${rowId}-inputs-wrap" class="flex items-center gap-1 shrink-0"></div>
        <button type="button" onclick="CartonPacking.removeMaterialRow('${rowId}')" 
                class="w-5 h-5 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer shrink-0" 
                title="Remove row">
          <i data-lucide="x" class="w-3.5 h-3.5 stroke-[2.5]"></i>
        </button>
      </div>
      <div id="${rowId}-hint" class="text-[9.5px] font-bold text-purple-700 bg-purple-50/70 border border-purple-200/60 rounded px-1.5 py-0.5 hidden leading-tight"></div>
    `;
    list.appendChild(div);
    if (window.lucide) lucide.createIcons({ root: div });

    this.renderRowSelector(rowId);
    this.renderRowInputs(rowId);
    this.updateMaterialDropdowns();
  },

  renderRowSelector(rowId) {
    const valInput = document.getElementById(`${rowId}-val`);
    const selectorWrap = document.getElementById(`${rowId}-selector-wrap`);
    if (!valInput || !selectorWrap) return;

    const val = String(valInput.value || '').trim();

    if (val === 'chocolate') {
      const curChoc = (this.chocolateStock && this.chocolateStock.stock) || 0;
      selectorWrap.innerHTML = `
        <div class="flex items-center justify-between px-2 py-1 bg-amber-50/90 border border-amber-300 rounded-md text-[11px] font-black text-amber-950 select-none shadow-2xs min-w-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-[11px] shrink-0">🍫</span>
            <span class="font-black text-amber-950 shrink-0">Prepared Chocolate</span>
            <span class="text-[10px] font-bold text-amber-800 ml-1 truncate shrink min-w-0">(Stock: ${curChoc} L)</span>
          </div>
          <button type="button" onclick="CartonPacking.unselectRowMaterial('${rowId}')"
                  class="ml-1 w-4 h-4 rounded hover:bg-amber-200/80 text-amber-900 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                  title="Unselect chocolate to choose another item">
            <i data-lucide="x" class="w-3 h-3 stroke-[2.5]"></i>
          </button>
        </div>
      `;
      if (window.lucide) lucide.createIcons({ root: selectorWrap });
      return;
    }

    if (val) {
      const matId = Number(val);
      const mat = (this.rawMaterials || []).find(m => m.id === matId);
      let stockTxt = '';
      let fullStockTxt = '';
      if (window.RawMaterials && mat) {
        fullStockTxt = RawMaterials.formatStockDisplay(mat);
        const spec = RawMaterials.getMaterialUnitSpecs(mat);
        if (spec.isBulk) {
          const current = Number(mat.current_stock) || 0;
          const packs = Math.floor(current / spec.packSize);
          const loose = Math.round((current % spec.packSize) * 10) / 10;
          const pUnit = packs === 1 ? spec.mainUnit : spec.mainPlural;
          if (packs > 0 && loose > 0) {
            stockTxt = `${packs} ${pUnit} ${loose} ${spec.subUnit}`;
          } else if (packs > 0) {
            stockTxt = `${packs} ${pUnit}`;
          } else {
            stockTxt = `${loose} ${spec.subUnit}`;
          }
        } else {
          stockTxt = `${Number(mat.current_stock || 0).toFixed(1).replace(/\.0$/, '')} ${spec.mainUnit}`;
        }
      } else {
        stockTxt = `${mat?.current_stock} ${mat?.unit}`;
        fullStockTxt = stockTxt;
      }
      selectorWrap.innerHTML = `
        <div class="flex items-center justify-between px-2 py-1 bg-purple-50/70 border border-purple-200 rounded-md text-[11px] font-black text-slate-900 select-none shadow-2xs min-w-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <i data-lucide="box" class="w-3 h-3 text-purple-600 shrink-0"></i>
            <span class="font-black text-slate-900 shrink-0 max-w-[220px] truncate" title="${mat ? mat.name : 'Raw Material'}">${mat ? mat.name : 'Raw Material'}</span>
            <span class="text-[10px] font-bold text-purple-700 ml-1 truncate shrink min-w-0" title="Available Stock: ${fullStockTxt}">(Stock: ${stockTxt})</span>
          </div>
          <button type="button" onclick="CartonPacking.unselectRowMaterial('${rowId}')"
                  class="ml-1 w-4 h-4 rounded hover:bg-purple-200/80 text-slate-500 hover:text-purple-900 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                  title="Unselect material to choose another item">
            <i data-lucide="x" class="w-3 h-3 stroke-[2.5]"></i>
          </button>
        </div>
      `;
      if (window.lucide) lucide.createIcons({ root: selectorWrap });
      return;
    }

    // Unselected state: Search input with dropdown
    selectorWrap.innerHTML = `
      <div class="relative w-full">
        <i data-lucide="search" class="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"></i>
        <input type="text" id="${rowId}-search" autocomplete="off"
               placeholder="Search material or chocolate..."
               onclick="CartonPacking.openMaterialDropdown('${rowId}')"
               oninput="CartonPacking.filterMaterialDropdown('${rowId}', this.value)"
               onkeydown="CartonPacking.onMaterialSearchKeydown('${rowId}', event)"
               class="pk-mat-search w-full pl-7 pr-6 py-1 bg-slate-50 border border-slate-300 rounded-md text-[11px] font-bold text-slate-800 outline-none focus:bg-white focus:border-purple-500 transition-all cursor-pointer">
        <button type="button" onclick="CartonPacking.toggleMaterialDropdown('${rowId}')"
                class="absolute right-1 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer">
          <i data-lucide="chevron-down" class="w-3 h-3"></i>
        </button>
        <div id="${rowId}-dropdown" class="search-dropdown fixed bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden hidden max-h-56 overflow-y-auto z-[2200] divide-y divide-slate-100">
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons({ root: selectorWrap });
  },

  selectRowMaterial(rowId, itemId) {
    const valInput = document.getElementById(`${rowId}-val`);
    if (!valInput) return;

    if (itemId) {
      const otherVals = Array.from(document.querySelectorAll('#pk-materials-list input[id$="-val"]'))
        .filter(inp => inp.id !== `${rowId}-val`)
        .map(inp => inp.value);
      if (otherVals.includes(String(itemId))) {
        app.showAlert({ title: 'Duplicate Item', message: 'This material or chocolate is already added to the carton packing recipe.' });
        return;
      }
    }

    valInput.value = itemId;

    const dropdown = document.getElementById(`${rowId}-dropdown`);
    if (dropdown) dropdown.classList.add('hidden');

    this.renderRowSelector(rowId);
    this.renderRowInputs(rowId);
    this.updateMaterialDropdowns();

    if (itemId) {
      const valInputs = Array.from(document.querySelectorAll('#pk-materials-list input[id$="-val"]'));
      const hasEmptyRow = valInputs.some(inp => !inp.value);
      const totalSelectable = (this.rawMaterials || []).length + 1; // raw materials + Prepared Chocolate
      if (!hasEmptyRow && valInputs.length < totalSelectable) {
        this.addMaterialDeductionRow();
      }
    }
  },

  unselectRowMaterial(rowId) {
    const valInput = document.getElementById(`${rowId}-val`);
    if (!valInput) return;
    valInput.value = '';

    this.renderRowSelector(rowId);
    this.renderRowInputs(rowId);
    this.updateMaterialDropdowns();
  },

  toggleMaterialDropdown(rowId) {
    const dropdown = document.getElementById(`${rowId}-dropdown`);
    if (!dropdown) return;
    if (dropdown.classList.contains('hidden')) {
      this.openMaterialDropdown(rowId);
      document.getElementById(`${rowId}-search`)?.focus();
    } else {
      dropdown.classList.add('hidden');
    }
  },

  openMaterialDropdown(rowId) {
    const dropdown = document.getElementById(`${rowId}-dropdown`);
    if (!dropdown) return;
    document.querySelectorAll('.search-dropdown').forEach(d => {
      if (d !== dropdown) d.classList.add('hidden');
    });
    const searchVal = document.getElementById(`${rowId}-search`)?.value || '';
    this.filterMaterialDropdown(rowId, searchVal);
  },

  onMaterialSearchKeydown(rowId, e) {
    if (e.key === 'Escape') {
      const dd = document.getElementById(`${rowId}-dropdown`);
      if (dd) dd.classList.add('hidden');
      e.preventDefault();
    }
  },

  filterMaterialDropdown(rowId, query = '') {
    const dropdown = document.getElementById(`${rowId}-dropdown`);
    if (!dropdown) return;
    const q = (query || '').toLowerCase().trim();

    const allSelects = Array.from(document.querySelectorAll('.pk-mat-select'));
    const selectedInOtherRows = new Set(
      allSelects
        .filter(s => s.id !== `${rowId}-val`)
        .map(s => String(s.value))
        .filter(Boolean)
    );

    const curChoc = (this.chocolateStock && this.chocolateStock.stock) || 0;
    const items = [];

    items.push({
      id: 'chocolate',
      name: 'Prepared Chocolate',
      category: 'Processed Raw Material',
      stockTxt: `${curChoc} Liters`,
      isChocolate: true
    });

    (this.rawMaterials || []).forEach(m => {
      const stockTxt = window.RawMaterials ? RawMaterials.formatStockDisplay(m) : `${m.current_stock} ${m.unit}`;
      items.push({
        id: String(m.id),
        name: m.name,
        category: m.category || 'Raw Material',
        stockTxt: stockTxt,
        isChocolate: false
      });
    });

    let matches = items;
    if (q) {
      matches = items.filter(it => 
        it.name.toLowerCase().includes(q) || 
        it.category.toLowerCase().includes(q)
      );
    }

    if (matches.length === 0) {
      dropdown.innerHTML = `
        <div class="p-3 text-center text-xs font-bold text-slate-400">
          No materials match "${query}"
        </div>
      `;
      dropdown.classList.remove('hidden');
      this.positionMaterialDropdown(rowId);
      return;
    }

    dropdown.innerHTML = matches.map(it => {
      const isAlreadyAdded = selectedInOtherRows.has(it.id);
      if (isAlreadyAdded) {
        return `
          <div class="px-3 py-2 bg-slate-50 opacity-50 flex items-center justify-between text-xs font-bold text-slate-400 cursor-not-allowed select-none">
            <div class="flex items-center gap-1.5 min-w-0 truncate">
              <span>${it.isChocolate ? '🍫' : '📦'}</span>
              <span class="truncate">${it.name}</span>
            </div>
            <span class="text-[10px] font-semibold text-slate-400 shrink-0">Already added</span>
          </div>
        `;
      }

      if (it.isChocolate) {
        return `
          <div onclick="CartonPacking.selectRowMaterial('${rowId}', 'chocolate')"
               class="px-3 py-2 hover:bg-amber-50 cursor-pointer flex items-center justify-between transition-colors border-b border-slate-100 last:border-b-0">
            <div class="min-w-0 truncate">
              <div class="text-xs font-black text-amber-950 flex items-center gap-1.5">
                <span>🍫</span>
                <span>Prepared Chocolate</span>
              </div>
              <div class="text-[10px] text-amber-800 font-bold mt-0.5">Stock Available: <span class="font-black text-amber-950">${it.stockTxt}</span></div>
            </div>
            <span class="text-[10px] font-black text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded shrink-0">Select</span>
          </div>
        `;
      }

      return `
        <div onclick="CartonPacking.selectRowMaterial('${rowId}', '${it.id}')"
             class="px-3 py-2 hover:bg-purple-50 cursor-pointer flex items-center justify-between transition-colors border-b border-slate-100 last:border-b-0">
          <div class="min-w-0 truncate">
            <div class="text-xs font-black text-slate-900">${it.name}</div>
            <div class="text-[10px] text-slate-500 font-bold mt-0.5">${it.category} • Stock: <span class="font-black text-slate-700">${it.stockTxt}</span></div>
          </div>
          <span class="text-[10px] font-black text-purple-700 bg-purple-100/80 px-2 py-0.5 rounded shrink-0">Select</span>
        </div>
      `;
    }).join('');

    dropdown.classList.remove('hidden');
    this.positionMaterialDropdown(rowId);
    if (window.lucide) lucide.createIcons({ root: dropdown });
  },

  positionMaterialDropdown(rowId) {
    const input = document.getElementById(`${rowId}-search`);
    const dropdown = document.getElementById(`${rowId}-dropdown`);
    if (!input || !dropdown) return;

    const rect = input.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const maxH = 224;

    dropdown.style.left = `${rect.left}px`;
    dropdown.style.width = `${rect.width}px`;

    if (spaceBelow < 160 && spaceAbove > spaceBelow) {
      dropdown.style.top = 'auto';
      dropdown.style.bottom = `${window.innerHeight - rect.top + 4}px`;
      dropdown.style.maxHeight = `${Math.min(maxH, spaceAbove)}px`;
    } else {
      dropdown.style.bottom = 'auto';
      dropdown.style.top = `${rect.bottom + 4}px`;
      dropdown.style.maxHeight = `${Math.min(maxH, Math.max(140, spaceBelow))}px`;
    }
  },

  renderRowInputs(rowId) {
    const row = document.getElementById(rowId);
    if (!row) return;
    const select = row.querySelector('.pk-mat-select');
    const wrap = document.getElementById(`${rowId}-inputs-wrap`);
    const hint = document.getElementById(`${rowId}-hint`);
    if (!wrap) return;

    const selVal = select?.value;
    const isChocolate = selVal === 'chocolate';

    if (isChocolate) {
      wrap.innerHTML = `
        <div class="relative w-24">
          <input type="number" step="any" min="0" placeholder="0"
                 oninput="CartonPacking.syncRowStock('${rowId}')"
                 class="pk-mat-qty w-full pr-11 pl-2 py-1 bg-amber-50/60 border border-amber-300 rounded-md text-[11px] font-black text-amber-950 outline-none tabular-nums focus:bg-white focus:border-amber-600 text-right"
                 title="Quantity of Chocolate consumed in Liters">
          <span class="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9.5px] font-bold text-amber-800 pointer-events-none">Liter</span>
        </div>
      `;
      this.syncRowStock(rowId);
      return;
    }

    const matId = Number(select?.value);
    const mat = (this.rawMaterials || []).find(m => m.id === matId);

    if (!mat) {
      wrap.innerHTML = `<span class="text-[10px] text-slate-400 italic">Select item</span>`;
      if (hint) { hint.classList.add('hidden'); hint.textContent = ''; }
      return;
    }

    const spec = (window.RawMaterials && RawMaterials.getMaterialUnitSpecs) ? RawMaterials.getMaterialUnitSpecs(mat) : null;
    const isBulk = spec ? spec.isBulk : Boolean((mat.has_bulk === 1 || mat.has_bulk === '1' || mat.has_bulk === true) && Number(mat.pack_size) > 1);
    const packUnit = spec ? spec.packageUnit : (mat.pack_unit || 'Pack').trim();
    const baseUnit = spec ? spec.contentUnit : (mat.unit || 'Units').trim();
    const packSize = Number(mat.pack_size) || 1;

    if (isBulk) {
      wrap.innerHTML = `
        <div class="relative w-24">
          <input type="number" step="any" min="0" placeholder="0"
                 oninput="CartonPacking.syncRowStock('${rowId}')"
                 class="pk-mat-packs w-full pr-11 pl-2 py-1 bg-slate-50 border border-slate-200 rounded-md text-[11px] font-black text-slate-900 outline-none tabular-nums focus:bg-white focus:border-purple-500 text-right"
                 title="Packs consumed">
          <span class="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9.5px] font-bold text-slate-500 uppercase pointer-events-none">${packUnit}</span>
        </div>

        <span class="text-[11px] font-bold text-slate-400 shrink-0">+</span>

        <div class="relative w-22">
          <input type="number" step="any" min="0" placeholder="0"
                 oninput="CartonPacking.syncRowStock('${rowId}')"
                 class="pk-mat-loose w-full pr-9 pl-2 py-1 bg-slate-50 border border-slate-200 rounded-md text-[11px] font-black text-slate-900 outline-none tabular-nums focus:bg-white focus:border-purple-500 text-right"
                 title="Loose ${baseUnit} consumed">
          <span class="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9.5px] font-bold text-slate-500 uppercase pointer-events-none">${baseUnit}</span>
        </div>

        <input type="hidden" class="pk-mat-qty" value="0">
      `;
    } else {
      wrap.innerHTML = `
        <div class="relative w-24">
          <input type="number" step="any" min="0" placeholder="0"
                 oninput="CartonPacking.syncRowStock('${rowId}')"
                 class="pk-mat-qty w-full pr-11 pl-2 py-1 bg-slate-50 border border-slate-200 rounded-md text-[11px] font-black text-slate-900 outline-none tabular-nums focus:bg-white focus:border-purple-500 text-right"
                 title="Quantity consumed (${baseUnit})">
          <span class="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9.5px] font-bold text-slate-500 uppercase pointer-events-none">${baseUnit}</span>
        </div>
      `;
    }

    this.syncRowStock(rowId);
  },

  syncRowStock(rowId) {
    const row = document.getElementById(rowId);
    if (!row) return;

    const select = row.querySelector('.pk-mat-select');
    const hint = document.getElementById(`${rowId}-hint`);
    const qtyInput = row.querySelector('.pk-mat-qty');

    if (select?.value === 'chocolate') {
      const curChoc = Math.max(0, (this.chocolateStock && Number(this.chocolateStock.stock)) || 0);
      let chocQty = Math.max(0, Number(qtyInput?.value) || 0);
      if (chocQty > curChoc) {
        chocQty = curChoc;
        if (qtyInput) qtyInput.value = curChoc > 0 ? curChoc : '';
        app.showToast?.(`Only ${curChoc} Liters of Prepared Chocolate available.`, 'warning');
      }
      if (hint) {
        if (chocQty > 0) {
          hint.className = 'text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 block';
          hint.innerHTML = `<span class="text-slate-500 font-semibold">Deducting:</span> <b class="text-amber-900">${chocQty} Liters Chocolate</b> (Stock left: ${Math.round((curChoc - chocQty) * 100) / 100} L)`;
          hint.classList.remove('hidden');
        } else {
          hint.className = 'text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 block';
          hint.innerHTML = `Available Chocolate: <b>${curChoc} Liters</b>`;
          hint.classList.remove('hidden');
        }
      }
      this.validateMaterialsStock();
      return;
    }

    const matId = Number(select?.value);
    const mat = (this.rawMaterials || []).find(m => m.id === matId);

    if (!mat) {
      if (qtyInput) qtyInput.value = 0;
      if (hint) { hint.classList.add('hidden'); hint.textContent = ''; }
      this.validateMaterialsStock();
      return;
    }

    const spec = (window.RawMaterials && RawMaterials.getMaterialUnitSpecs) ? RawMaterials.getMaterialUnitSpecs(mat) : null;
    const isBulk = spec ? spec.isBulk : Boolean((mat.has_bulk === 1 || mat.has_bulk === '1' || mat.has_bulk === true) && Number(mat.pack_size) > 1);
    const packUnit = spec ? spec.packageUnit : (mat.pack_unit || 'Pack').trim();
    const baseUnit = spec ? spec.contentUnit : (mat.unit || 'Units').trim();
    const packSize = Number(mat.pack_size) || 1;

    const avail = Math.max(0, Number(mat.current_stock) || 0);
    let totalQty = 0;
    if (isBulk) {
      const packsInput = row.querySelector('.pk-mat-packs');
      const looseInput = row.querySelector('.pk-mat-loose');
      let packs = Math.max(0, Number(packsInput?.value) || 0);
      let loose = Math.max(0, Number(looseInput?.value) || 0);
      totalQty = (packs * packSize) + loose;

      if (totalQty > avail) {
        if (packs * packSize > avail) {
          packs = Math.floor(avail / packSize);
          loose = Math.round((avail - (packs * packSize)) * 1000) / 1000;
          if (packsInput) packsInput.value = packs > 0 ? packs : '';
          if (looseInput) looseInput.value = loose > 0 ? loose : '';
        } else {
          loose = Math.max(0, Math.round((avail - (packs * packSize)) * 1000) / 1000);
          if (looseInput) looseInput.value = loose > 0 ? loose : '';
        }
        totalQty = (packs * packSize) + loose;
        const maxTxt = (window.RawMaterials && RawMaterials.formatStockDisplay)
          ? RawMaterials.formatStockDisplay(mat, avail)
          : `${avail} ${baseUnit}`;
        app.showToast?.(`Cannot exceed available stock for ${mat.name} (${maxTxt}).`, 'warning');
      }

      if (qtyInput) qtyInput.value = totalQty;

      if (hint) {
        if (totalQty > 0) {
          let desc = '';
          if (packs > 0 && loose > 0) {
            desc = `${packs} ${packs === 1 ? packUnit : packUnit + 's'} + ${loose} ${baseUnit} (= ${totalQty.toLocaleString()} ${baseUnit} total)`;
          } else if (packs > 0) {
            desc = `${packs} ${packs === 1 ? packUnit : packUnit + 's'} (= ${totalQty.toLocaleString()} ${baseUnit} total)`;
          } else {
            desc = `${loose} ${baseUnit}`;
          }
          const stockLeftTxt = (window.RawMaterials && RawMaterials.formatStockDisplay)
            ? RawMaterials.formatStockDisplay(mat, avail - totalQty)
            : `${(avail - totalQty).toLocaleString()} ${baseUnit}`;
          hint.innerHTML = `<span class="text-slate-500 font-semibold">Deducting:</span> <b class="text-purple-800">${desc}</b> <span class="text-slate-500 font-semibold">(Stock left: <b class="text-purple-900">${stockLeftTxt}</b>)</span>`;
          hint.classList.remove('hidden');
        } else {
          hint.classList.add('hidden');
          hint.textContent = '';
        }
      }
    } else {
      totalQty = Math.max(0, Number(qtyInput?.value) || 0);
      if (totalQty > avail) {
        totalQty = avail;
        if (qtyInput) qtyInput.value = avail > 0 ? avail : '';
        app.showToast?.(`Cannot exceed available stock for ${mat.name} (${avail} ${mat.unit || ''}).`, 'warning');
      }
      if (hint) {
        if (totalQty > 0) {
          const stockLeftTxt = (window.RawMaterials && RawMaterials.formatStockDisplay)
            ? RawMaterials.formatStockDisplay(mat, avail - totalQty)
            : `${(avail - totalQty).toLocaleString()} ${mat.unit || ''}`;
          hint.innerHTML = `<span class="text-slate-500 font-semibold">Deducting:</span> <b class="text-purple-800">${totalQty.toLocaleString()} ${mat.unit || ''}</b> <span class="text-slate-500 font-semibold">(Stock left: <b class="text-purple-900">${stockLeftTxt}</b>)</span>`;
          hint.classList.remove('hidden');
        } else {
          hint.classList.add('hidden');
          hint.textContent = '';
        }
      }
    }

    this.validateMaterialsStock();
  },

  removeMaterialRow(rowId) {
    const el = document.getElementById(rowId);
    if (el) el.remove();
    this.updateMaterialDropdowns();
  },

  updateMaterialDropdowns() {
    const list = document.getElementById('pk-materials-list');
    if (!list) return;

    const selects = Array.from(list.querySelectorAll('.pk-mat-select'));
    const selectedIds = new Set(selects.map(s => String(s.value)).filter(v => v && v !== ''));

    const addBtns = [
      document.getElementById('pk-add-mat-btn'),
      ...Array.from(document.querySelectorAll('.pk-add-mat-btn-extra'))
    ].filter(Boolean);

    if (addBtns.length > 0) {
      const chocolateSelected = selectedIds.has('chocolate');
      const unselectedMaterials = (this.rawMaterials || []).filter(m => !selectedIds.has(String(m.id)));
      const allSelected = chocolateSelected && unselectedMaterials.length === 0;

      addBtns.forEach(addBtn => {
        addBtn.disabled = allSelected;
        if (allSelected) {
          addBtn.classList.add('opacity-40', 'cursor-not-allowed');
          addBtn.title = 'All available raw materials and chocolate are already added';
        } else {
          addBtn.classList.remove('opacity-40', 'cursor-not-allowed');
          addBtn.title = 'Add another material or chocolate';
        }
      });
    }

    this.validateMaterialsStock();
  },

  validateMaterialsStock() {
    const list = document.getElementById('pk-materials-list');
    const submitBtn = document.getElementById('pk-submit-btn');
    const cartonsQty = Number(document.getElementById('pk-cartons-qty')?.value) || 0;
    const isZeroOrNegative = cartonsQty <= 0;

    let hasExceeding = false;
    if (list) {
      const matRows = list.querySelectorAll('div[id^="pk-mat-row-"]');
      matRows.forEach(row => {
        const select = row.querySelector('.pk-mat-select');
        const qtyInput = row.querySelector('.pk-mat-qty');
        const packsInput = row.querySelector('.pk-mat-packs');
        const looseInput = row.querySelector('.pk-mat-loose');
        const val = select?.value;
        const qty = Number(qtyInput?.value) || 0;

        if (val === 'chocolate') {
          const curChoc = (this.chocolateStock && this.chocolateStock.stock) || 0;
          if (qty > curChoc) {
            hasExceeding = true;
            if (qtyInput) {
              qtyInput.classList.add('border-rose-500', 'bg-rose-50/70', 'text-rose-700');
              qtyInput.title = `Exceeds available chocolate stock (${curChoc} Liters)`;
            }
          } else {
            if (qtyInput) {
              qtyInput.classList.remove('border-rose-500', 'bg-rose-50/70', 'text-rose-700');
              qtyInput.title = '';
            }
          }
          return;
        }

        const matId = Number(val);
        const mat = this.rawMaterials.find(m => m.id === matId);

        if (mat && qty > (mat.current_stock || 0)) {
          hasExceeding = true;
          const stockTxt = window.RawMaterials ? RawMaterials.formatStockDisplay(mat) : `${mat.current_stock} ${mat.unit}`;
          const errTitle = `Exceeds available stock (${stockTxt})`;

          if (qtyInput) {
            qtyInput.classList.add('border-rose-500', 'bg-rose-50/70', 'text-rose-700');
            qtyInput.classList.remove('border-slate-300', 'text-slate-900');
            qtyInput.title = errTitle;
          }
          if (packsInput) {
            packsInput.classList.add('border-rose-500', 'bg-rose-50/70', 'text-rose-700');
            packsInput.classList.remove('border-slate-300', 'text-slate-900');
            packsInput.title = errTitle;
          }
          if (looseInput) {
            looseInput.classList.add('border-rose-500', 'bg-rose-50/70', 'text-rose-700');
            looseInput.classList.remove('border-slate-300', 'text-slate-900');
            looseInput.title = errTitle;
          }
        } else {
          if (qtyInput) {
            qtyInput.classList.remove('border-rose-500', 'bg-rose-50/70', 'text-rose-700');
            qtyInput.classList.add('border-slate-300', 'text-slate-900');
            qtyInput.title = '';
          }
          if (packsInput) {
            packsInput.classList.remove('border-rose-500', 'bg-rose-50/70', 'text-rose-700');
            packsInput.classList.add('border-slate-300', 'text-slate-900');
            packsInput.title = '';
          }
          if (looseInput) {
            looseInput.classList.remove('border-rose-500', 'bg-rose-50/70', 'text-rose-700');
            looseInput.classList.add('border-slate-300', 'text-slate-900');
            looseInput.title = '';
          }
        }
      });
    }

    if (submitBtn) {
      if (isZeroOrNegative || hasExceeding) {
        submitBtn.disabled = true;
        submitBtn.classList.add('opacity-40', 'cursor-not-allowed', 'pointer-events-none');
        submitBtn.classList.remove('cursor-pointer', 'hover:bg-purple-500', 'active:scale-95');
        submitBtn.title = isZeroOrNegative ? 'Enter number of cartons/shopers to pack' : 'Cannot complete: raw material quantity exceeds available stock';
      } else {
        submitBtn.disabled = false;
        submitBtn.classList.remove('opacity-40', 'cursor-not-allowed', 'pointer-events-none');
        submitBtn.classList.add('cursor-pointer', 'hover:bg-purple-500', 'active:scale-95');
        submitBtn.title = 'Complete Packing';
      }
    }
  },

  openCartonConfigModal(id = null) {
    if (id) {
      app.authorizeAction(() => this._renderCartonConfigModal(id), 'editing product configuration');
    } else {
      this._renderCartonConfigModal(null);
    }
  },

  setPackagingType(type) {
    const isShoper = type === 'shoper';
    const hidden = document.getElementById('cfg-package-type');
    if (hidden) hidden.value = type;

    const cartonBtn = document.getElementById('cfg-type-carton-btn');
    const shoperBtn = document.getElementById('cfg-type-shoper-btn');

    if (cartonBtn && shoperBtn) {
      if (isShoper) {
        cartonBtn.className = 'py-2 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-black transition-all cursor-pointer bg-slate-50 text-slate-600 border-slate-300 hover:bg-slate-100';
        shoperBtn.className = 'py-2 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-black transition-all cursor-pointer bg-sky-600 text-white border-sky-600 shadow-sm';
      } else {
        cartonBtn.className = 'py-2 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-black transition-all cursor-pointer bg-purple-600 text-white border-purple-600 shadow-sm';
        shoperBtn.className = 'py-2 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-black transition-all cursor-pointer bg-slate-50 text-slate-600 border-slate-300 hover:bg-slate-100';
      }
    }

    const titleHeader = document.getElementById('cfg-modal-title');
    if (titleHeader) titleHeader.textContent = isShoper ? 'Shoper Product Configuration' : 'Carton Product Configuration';

    const nameLabel = document.getElementById('cfg-label-name');
    const nameInput = document.getElementById('cfg-name');
    const pcsLabel = document.getElementById('cfg-label-pcs');
    const pcsInput = document.getElementById('cfg-pcs');
    const stockLabel = document.getElementById('cfg-label-stock');
    const costLabel = document.getElementById('cfg-label-cost');
    const saleLabel = document.getElementById('cfg-label-sale');
    const saveBtn = document.getElementById('cfg-save-btn');
    const costCalc = document.getElementById('cfg-label-cost-calc');

    if (nameLabel) nameLabel.textContent = isShoper ? 'Shoper Full Title *' : 'Carton Full Title *';
    if (nameInput) {
      nameInput.placeholder = isShoper ? 'e.g. Ice Lolly Shoper (25 Pcs)...' : 'e.g. Chocbar Carton (20 Pcs)...';
      // If current title ends with carton or shoper, swap it
      if (nameInput.value.endsWith('Carton')) {
        nameInput.value = nameInput.value.replace(/Carton$/, 'Shoper');
      } else if (nameInput.value.endsWith('Shoper')) {
        nameInput.value = nameInput.value.replace(/Shoper$/, 'Carton');
      }
    }
    if (pcsLabel) pcsLabel.textContent = isShoper ? 'Pieces Per Shoper *' : 'Pieces Per Carton *';
    if (pcsInput && (!pcsInput.value || pcsInput.value === '20' || pcsInput.value === '25')) {
      pcsInput.value = isShoper ? 25 : 20;
    }
    if (stockLabel) stockLabel.textContent = isShoper ? 'Warehouse Shopers Stock' : 'Warehouse Cartons Stock';
    if (costLabel) costLabel.textContent = isShoper ? 'Shoper Cost (Rs.)' : 'Carton Cost (Rs.)';
    if (saleLabel) saleLabel.textContent = isShoper ? 'Shoper Sale Price (Rs.) *' : 'Carton Sale Price (Rs.) *';
    if (saveBtn) saveBtn.textContent = isShoper ? 'Save Shoper Config' : 'Save Carton Config';
    if (costCalc) costCalc.textContent = isShoper ? '(Cost × Shopers Stock)' : '(Cost × Cartons Stock)';

    if (window.lucide) lucide.createIcons();
  },

  _renderCartonConfigModal(id = null) {
    const c = id ? this.cartons.find(x => x.id === id) : {
      id: null,
      item_id: null,
      package_type: 'carton',
      carton_name: '',
      pieces_per_carton: 20,
      carton_cost_price: 200,
      carton_sale_price: 250,
      carton_wholesale_price: 240,
      factory_carton_stock: 0
    };
    if (!c) return;

    const isNew = !c.id;
    const isShoper = c.package_type === 'shoper';
    const hasBarcode = Boolean(c && c.barcode && c.barcode.trim());
    const initStockVal = isNew ? 0 : ((Number(c.factory_carton_stock) || 0) * (Number(c.carton_cost_price) || 0));

    const modalEl = document.getElementById('pck-modal-container');
    if (!modalEl) return;

    modalEl.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1200] p-4" onclick="if(event.target===this) CartonPacking.closeModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
          <div class="px-6 py-4 bg-slate-50/90 border-b border-slate-200/80 flex justify-between items-center">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 border border-purple-200/80 flex items-center justify-center font-black shadow-2xs shrink-0">
                <i data-lucide="package" class="w-4.5 h-4.5"></i>
              </div>
              <div>
                <h3 id="cfg-modal-title" class="text-base font-black text-slate-900 tracking-tight leading-snug">${c.id ? (isShoper ? 'Edit Shoper Product' : 'Edit Carton Product') : 'New Product Configuration'}</h3>
                <p class="text-[11px] font-semibold text-slate-400 leading-none mt-0.5">Stage 3 • Ready-to-Sell Variant</p>
              </div>
            </div>
            <button type="button" onclick="CartonPacking.closeModal()" class="modal-close-btn" title="Close (Esc)">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>
          <form onsubmit="CartonPacking.handleCartonConfigSubmit(event)" class="p-6 space-y-4">
            <input type="hidden" id="cfg-id" value="${c.id || ''}">
            <input type="hidden" id="cfg-item-id" value="${c.item_id || 0}">
            
            <!-- Packaging Format Toggle: Carton vs Shoper -->
            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1.5">Packaging Format *</label>
              <input type="hidden" id="cfg-package-type" value="${c.package_type || 'carton'}">
              <div class="grid grid-cols-2 gap-2">
                <button type="button" id="cfg-type-carton-btn" onclick="CartonPacking.setPackagingType('carton')"
                        class="py-2.5 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-black transition-all cursor-pointer ${!isShoper ? 'bg-purple-600 text-white border-purple-600 shadow-sm' : 'bg-slate-50 text-slate-600 border-slate-300 hover:bg-slate-100'}">
                  <i data-lucide="package" class="w-4 h-4"></i> Carton (ctn)
                </button>
                <button type="button" id="cfg-type-shoper-btn" onclick="CartonPacking.setPackagingType('shoper')"
                        class="py-2.5 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-black transition-all cursor-pointer ${isShoper ? 'bg-sky-600 text-white border-sky-600 shadow-sm' : 'bg-slate-50 text-slate-600 border-slate-300 hover:bg-slate-100'}">
                  <i data-lucide="shopping-bag" class="w-4 h-4"></i> Shoper (bag)
                </button>
              </div>
            </div>

            <div>
              <label id="cfg-label-name" class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1">${isShoper ? 'Shoper Full Title *' : 'Carton Full Title *'}</label>
              <input type="text" id="cfg-name" required value="${c.carton_name || ''}" placeholder="${isShoper ? 'e.g. Ice Lolly Shoper...' : 'e.g. Chocbar Carton...'}"
                     class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 outline-none focus:bg-white focus:border-purple-500 transition-all">
            </div>

            <div id="cfg-barcode-wrap">
              <label class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1 flex items-center justify-between">
                <span>Barcode</span>
                ${hasBarcode ? `
                  <span class="text-[10px] text-slate-500 font-bold flex items-center gap-1">
                    <i data-lucide="lock" class="w-3 h-3 text-slate-400"></i> Permanent Barcode (Locked)
                  </span>
                ` : `
                  <button type="button" id="cfg-btn-gen-barcode" onclick="CartonPacking.generateConfigBarcode()" class="text-[10px] text-purple-600 hover:text-purple-700 font-bold cursor-pointer transition-colors">+ Auto Generate</button>
                `}
              </label>
              <div class="relative">
                <input type="text" id="cfg-barcode" value="${c.barcode || ''}" placeholder="Scan barcode with scanner or click generate..."
                       ${hasBarcode ? 'readonly' : ''}
                       class="w-full pl-3.5 pr-8 py-2 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 outline-none focus:bg-white focus:border-purple-500 ${hasBarcode ? 'bg-slate-100 cursor-not-allowed text-slate-600' : 'bg-slate-50'}">
                <i data-lucide="${hasBarcode ? 'lock' : 'scan-barcode'}" class="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
              </div>
              <p class="text-[10px] text-slate-400 mt-1 font-medium">Barcode can only be generated once and remains permanently linked to this product.</p>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label id="cfg-label-pcs" class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1">${isShoper ? 'Pieces Per Shoper *' : 'Pieces Per Carton *'}</label>
                <input type="number" step="1" min="1" id="cfg-pcs" value="${isNew ? (isShoper ? 25 : 20) : (c.pieces_per_carton || '')}" placeholder="${isShoper ? '25' : '20'}" required
                       class="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-purple-500 tabular-nums">
              </div>
              <div>
                <label id="cfg-label-stock" class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1">${isShoper ? 'Warehouse Shopers Stock' : 'Warehouse Cartons Stock'}</label>
                <input type="number" step="1" min="0" id="cfg-stock" value="${isNew ? '' : (c.factory_carton_stock ?? '')}" placeholder="0"
                       oninput="CartonPacking.calcConfigValue()"
                       class="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-purple-500 tabular-nums">
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label id="cfg-label-cost" class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1">${isShoper ? 'Shoper Cost (Rs.)' : 'Carton Cost (Rs.)'}</label>
                <input type="number" step="any" min="0" id="cfg-cost" value="${isNew ? '' : (c.carton_cost_price ?? '')}" placeholder="200" required
                       oninput="CartonPacking.calcConfigValue()"
                       class="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-black text-slate-900 outline-none focus:bg-white focus:border-purple-500 tabular-nums">
              </div>
              <div>
                <label id="cfg-label-sale" class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1">${isShoper ? 'Shoper Sale Price (Rs.) *' : 'Carton Sale Price (Rs.) *'}</label>
                <input type="number" step="any" min="0" id="cfg-sale" value="${isNew ? '' : (c.carton_sale_price ?? '')}" placeholder="250" required
                       class="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-black text-emerald-700 outline-none focus:bg-white focus:border-purple-500 tabular-nums">
              </div>
            </div>

            <!-- Total Stock Value Display (Cost x Units Stock) -->
            <div class="bg-purple-50/80 border border-purple-200/90 rounded-xl p-2.5 px-3.5 flex items-center justify-between">
              <div class="flex items-center gap-2">
                <i data-lucide="calculator" class="w-4 h-4 text-purple-600"></i>
                <div>
                  <span class="text-[11px] font-black uppercase text-purple-900 tracking-wider block">Total Stock Value</span>
                  <span id="cfg-label-cost-calc" class="text-[10px] text-purple-600 font-bold block">${isShoper ? '(Cost × Shopers Stock)' : '(Cost × Cartons Stock)'}</span>
                </div>
              </div>
              <div class="text-right">
                <span id="cfg-stock-value" class="font-mono font-black text-sm text-purple-800 tabular-nums">
                  Rs. ${Math.round(initStockVal).toLocaleString()}
                </span>
              </div>
            </div>

            <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onclick="CartonPacking.closeModal()" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" id="cfg-save-btn" class="px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-black shadow-md cursor-pointer">${isShoper ? 'Save Shoper Config' : 'Save Carton Config'}</button>
            </div>
          </form>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons({ root: modalEl });
  },

  closeModal() {
    const modalEl = document.getElementById('pck-modal-container');
    if (modalEl) modalEl.innerHTML = '';
    if (window._resetCartonScanBuffer) {
      window._resetCartonScanBuffer();
    }
  },

  async handlePackingSubmit(e) {
    e.preventDefault();
    const cartonId = Number(document.getElementById('pk-carton-id').value);
    const cartonsPacked = Number(document.getElementById('pk-cartons-qty').value);
    const pcsPerCarton = Number(document.getElementById('pk-pcs-per-carton').value);
    const salePrice = Number(document.getElementById('pk-sale-price').value);

    const c = this.cartons.find(x => x.id === cartonId);
    const totalPcsNeeded = pcsPerCarton * cartonsPacked;

    if (!cartonId || cartonsPacked <= 0) {
      this.calcPackingTotal();
      return;
    }

    // Collect raw materials to deduct
    const materials = [];
    const matRows = document.querySelectorAll('#pk-materials-list > div');
    const usedMatIds = new Set();
    let hasDup = false;

    matRows.forEach(row => {
      const select = row.querySelector('.pk-mat-select');
      const qtyInput = row.querySelector('.pk-mat-qty');
      const val = select?.value;
      const qty = Number(qtyInput?.value) || 0;

      if (val && qty > 0) {
        if (usedMatIds.has(val)) {
          hasDup = true;
        }
        usedMatIds.add(val);
        if (val === 'chocolate') {
          materials.push({ material_id: 'chocolate', is_chocolate: true, qty_used: qty });
        } else {
          materials.push({ material_id: Number(val), qty_used: qty });
        }
      }
    });

    if (hasDup) {
      app.showAlert({ title: 'Duplicate Material', message: 'The same material cannot be deducted multiple times in one batch.' });
      return;
    }

    // Validate raw material and chocolate stock
    for (const m of materials) {
      if (m.is_chocolate) {
        const curChoc = (this.chocolateStock && this.chocolateStock.stock) || 0;
        if (m.qty_used > curChoc) {
          app.showAlert({ title: 'Insufficient Chocolate Stock', message: `Cannot pack: Requires ${m.qty_used} Liters Chocolate, but only ${curChoc} Liters available in stock.` });
          return;
        }
        continue;
      }
      const mat = this.rawMaterials.find(x => x.id === m.material_id);
      if (mat && m.qty_used > (mat.current_stock || 0)) {
        const stockTxt = window.RawMaterials ? RawMaterials.formatStockDisplay(mat) : `${mat.current_stock} ${mat.unit}`;
        const reqTxt = window.RawMaterials ? RawMaterials.formatUsageQuantity(m.qty_used, mat) : `${m.qty_used} ${mat.unit}`;
        app.showAlert({ title: 'Insufficient Material Stock', message: `Cannot pack: ${mat.name} requires ${reqTxt}, but only ${stockTxt} available in stock.` });
        return;
      }
    }

    const singleCost = (c && c.carton_cost_price && c.pieces_per_carton) ? (c.carton_cost_price / c.pieces_per_carton) : 10;
    const cartonCost = pcsPerCarton * singleCost;

    const data = {
      carton_id: cartonId,
      cartons_packed: cartonsPacked,
      pieces_per_carton: pcsPerCarton,
      carton_cost: cartonCost,
      carton_sale_price: salePrice,
      date: document.getElementById('pk-date').value,
      materials: materials
    };

    const isShoper = c?.package_type === 'shoper';
    const unitLabel = isShoper ? 'Shoper' : 'Carton';
    const unitPlural = isShoper ? 'shopers' : 'cartons';

    const materialsListHtml = materials.map(m => {
      if (m.is_chocolate) {
        return `
          <div class="flex justify-between py-1 border-b border-purple-200/50 text-[11px]">
            <span class="font-bold text-amber-900">🍫 Prepared Chocolate:</span>
            <span class="font-mono font-black text-rose-600">-${m.qty_used} Liters</span>
          </div>
        `;
      }
      const mat = (this.rawMaterials || []).find(x => x.id === m.material_id);
      const desc = this.formatMaterialDeductionLabel(mat, m.qty_used);
      return `
        <div class="flex justify-between py-1 border-b border-purple-200/50 text-[11px]">
          <span class="font-bold text-slate-700">${mat ? mat.name : 'Material'}</span>
          <span class="font-mono font-black text-rose-600">${desc}</span>
        </div>
      `;
    }).join('');

    app.showConfirm({
      title: 'Confirm Carton Packing & Production',
      message: `
        <div class="space-y-3 text-left mt-2 text-xs">
          <p class="text-slate-600 font-medium">Please confirm producing and packing finished ${unitPlural}:</p>
          <div class="p-3 bg-purple-50/70 rounded-xl border border-purple-200 space-y-1.5">
            <div class="flex justify-between">
              <span class="text-purple-900 font-bold">Product:</span>
              <span class="font-black text-purple-950">${c?.carton_name || 'Carton'}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-purple-900 font-bold">Packing Into:</span>
              <span class="font-mono font-black text-purple-800 text-sm">+${cartonsPacked} ${unitPlural}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-600 font-bold">Pack Spec:</span>
              <span class="font-mono font-bold text-slate-800">${pcsPerCarton} pcs / ${unitLabel.toLowerCase()} (${totalPcsNeeded} pcs total)</span>
            </div>
            ${materials.length > 0 ? `
              <div class="pt-1.5 border-t border-purple-200/80">
                <div class="text-[10px] font-black uppercase text-purple-900 mb-1 tracking-wider">Raw Materials To Deduct (${materials.length}):</div>
                ${materialsListHtml}
              </div>
            ` : '<div class="text-[10px] text-slate-500 italic">No raw materials specified for this batch</div>'}
            <div class="flex justify-between pt-1 border-t border-purple-200/80">
              <span class="text-slate-600 font-bold">Carton Sale Rate:</span>
              <span class="font-mono font-bold text-slate-800">Rs. ${salePrice.toLocaleString()}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-600 font-bold">Date:</span>
              <span class="font-mono font-bold text-slate-800">${data.date}</span>
            </div>
          </div>
        </div>
      `,
      confirmText: 'Confirm & Pack',
      confirmColor: 'blue',
      onConfirm: async () => {
        app.showLoading?.();
        try {
          const res = await window.api.runCartonPacking(data);
          if (res && res.success) {
            this.closeModal();
            app.showToast(`Packed +${cartonsPacked} ${unitPlural} successfully!`, 'success');
            await this.loadData();
            this.markScanAsPacked(cartonId, cartonsPacked);
            if (window.RawMaterials && RawMaterials.container) {
              RawMaterials.loadData();
            }
          } else {
            app.showAlert({ title: 'Packing Error', message: res?.error || 'Failed to complete packing' });
          }
        } finally {
          app.hideLoading?.();
        }
      }
    });
  },

  generateConfigBarcode() {
    const inp = document.getElementById('cfg-barcode');
    if (!inp) return;
    if (inp.value && inp.value.trim()) {
      app.showToast('Barcode has already been generated and cannot be re-generated.', 'info');
      return;
    }
    const code = Math.floor(100000000000 + Math.random() * 900000000000).toString();
    inp.value = code;
    inp.readOnly = true;
    inp.classList.remove('bg-slate-50');
    inp.classList.add('bg-slate-100', 'cursor-not-allowed', 'text-slate-600');

    const btn = document.getElementById('cfg-btn-gen-barcode');
    if (btn) {
      btn.outerHTML = `<span class="text-[10px] text-emerald-600 font-bold flex items-center gap-1"><i data-lucide="check" class="w-3 h-3"></i> Generated (Locked)</span>`;
    }
    const wrap = document.getElementById('cfg-barcode-wrap');
    if (wrap && window.lucide) lucide.createIcons({ root: wrap });

    app.showToast('Barcode generated and permanently locked!', 'success');
  },

  calcConfigValue() {
    const stock = Number(document.getElementById('cfg-stock')?.value) || 0;
    const cost = Number(document.getElementById('cfg-cost')?.value) || 0;
    const total = stock * cost;
    const el = document.getElementById('cfg-stock-value');
    if (el) {
      el.textContent = `Rs. ${Math.round(total).toLocaleString()}`;
    }
  },

  async handleCartonConfigSubmit(e) {
    e.preventDefault();
    try {
      const id = document.getElementById('cfg-id')?.value;
      const existing = id ? (this.cartons || []).find(x => x.id === Number(id)) : null;
      const nameVal = (document.getElementById('cfg-name')?.value || '').trim();
      if (!nameVal) {
        app.showAlert({ title: 'Product Name Required', message: 'Please enter a product title.' });
        return;
      }

      const dup = (this.cartons || []).find(c => (!id || c.id !== Number(id)) && c.carton_name.trim().toLowerCase() === nameVal.toLowerCase());
      if (dup) {
        return app.showAlert({ title: 'Duplicate Carton Name', message: `A carton product with the name "<b>${nameVal}</b>" already exists.<br><br>Duplicate carton names are not allowed.` });
      }
      const data = {
        id: id ? Number(id) : null,
        item_id: existing?.item_id || Number(document.getElementById('cfg-item-id')?.value) || 0,
        carton_name: nameVal,
        package_type: document.getElementById('cfg-package-type')?.value || 'carton',
        pieces_per_carton: Number(document.getElementById('cfg-pcs').value) || 20,
        factory_carton_stock: Number(document.getElementById('cfg-stock').value) || 0,
        carton_cost_price: Number(document.getElementById('cfg-cost').value) || 0,
        carton_sale_price: Number(document.getElementById('cfg-sale').value) || 0,
        barcode: (document.getElementById('cfg-barcode')?.value || '').trim()
      };

      const res = await window.api.savePackedCarton(data);
      if (res && res.success) {
        this.closeModal();
        app.showToast('Product configuration saved!', 'success');
        await this.loadData();
      } else {
        app.showAlert({ title: 'Error', message: res?.error || 'Failed to save product config.' });
      }
    } catch (err) {
      console.error('Failed to save carton config:', err);
      app.showAlert({ title: 'Error', message: err?.message || 'Failed to save product config.' });
    }
  },

  async deleteCarton(id) {
    app.authorizeAction(async () => {
      const c = (this.cartons || []).find(x => x.id === id);
      const name = c ? c.carton_name : 'this carton product';
      const ok = await new Promise(resolve => {
        app.showConfirm({
          title: 'Delete Carton Product?',
          message: `Are you sure you want to delete "${name}"?<br><br><span class="text-rose-600 font-bold">This carton variant definition will be permanently removed.</span>`,
          confirmText: 'Delete Carton',
          confirmColor: 'red',
          onConfirm: () => resolve(true),
          onCancel: () => resolve(false)
        });
      });

      if (ok) {
        try {
          const res = await window.api.deletePackedCarton(id);
          if (res && res.success) {
            app.showToast('Carton product deleted successfully.', 'success');
            await this.loadData();
          } else {
            app.showAlert({ title: 'Cannot Delete', message: (res && res.error) || 'Failed to delete carton product.' });
          }
        } catch (err) {
          console.error('Error deleting carton product:', err);
          app.showAlert({ title: 'Cannot Delete', message: err.message || 'Failed to delete carton product.' });
        }
      }
    }, 'deleting carton product');
  },

  async deleteBatch(id) {
    app.authorizeAction(async () => {
      const ok = await new Promise(resolve => {
        app.showConfirm({
          title: 'Delete Packing Batch?',
          message: 'Are you sure? This will reverse the stock (cartons deducted from warehouse, raw materials restored).',
          confirmText: 'Delete Batch',
          confirmColor: 'red',
          onConfirm: () => resolve(true),
          onCancel: () => resolve(false)
        });
      });

      if (ok) {
        try {
          const res = await window.api.deletePackingBatch(id);
          if (res && res.success) {
            app.showToast('Packing batch reversed', 'success');
            await this.loadData();
            if (window.RawMaterials && RawMaterials.container) {
              RawMaterials.loadData();
            }
          } else {
            app.showAlert({ title: 'Error', message: (res && res.error) || 'Failed to reverse batch.' });
          }
        } catch (err) {
          console.error('Error deleting packing batch:', err);
          app.showAlert({ title: 'Error', message: err.message || 'Failed to reverse batch.' });
        }
      }
    }, 'deleting packing batch');
  },

  printPackingHistoryReport() {
    const batches = this.getFilteredBatches();
    if (batches.length === 0) {
      return app.showAlert({ title: 'No Data to Print', message: 'No packing history batches match the selected filters.' });
    }

    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const batchMap = new Map();
    const groupedEntries = [];
    batches.forEach(b => {
      const key = this.getPackingEventKey(b);
      if (batchMap.has(key)) {
        batchMap.get(key).items.push(b);
      } else {
        const grp = { key, items: [b] };
        batchMap.set(key, grp);
        groupedEntries.push(grp);
      }
    });

    const totalBatches = groupedEntries.length;
    const totalUnits = batches.reduce((s, b) => s + (Number(b.cartons_packed) || 0), 0);
    const totalCtns = batches.filter(b => (b.package_type || 'carton') !== 'shoper').reduce((s, b) => s + (Number(b.cartons_packed) || 0), 0);
    const totalShopers = batches.filter(b => b.package_type === 'shoper').reduce((s, b) => s + (Number(b.cartons_packed) || 0), 0);
    const totalPcs = batches.reduce((s, b) => s + (Number(b.total_pieces_consumed) || 0), 0);
    const totalCost = batches.reduce((s, b) => s + (Number(b.total_cost) || 0), 0);
    const periodText = this.periodType === 'all' ? 'All Time' : `${this.periodType.toUpperCase()} (${this.selectedDate || ''})`;

    const rowsHtml = groupedEntries.map((grp, idx) => {
      const sortedItems = [...grp.items].sort((a, b) => {
        if ((a.packing_number || '').toUpperCase() === grp.key) return -1;
        if ((b.packing_number || '').toUpperCase() === grp.key) return 1;
        return (a.id || 0) - (b.id || 0);
      });
      const lead = sortedItems[0];
      const grpUnits = sortedItems.reduce((s, x) => s + (Number(x.cartons_packed) || 0), 0);
      const grpCost = sortedItems.reduce((s, x) => s + (Number(x.total_cost) || 0), 0);
      const cleanMat = (lead.raw_materials_summary || '')
        .replace(/^\[Batch of \d+ items\]\s*/i, '')
        .replace(/^\[Shared Batch\s+PCK-[A-Z0-9-]+\]\s*/i, '');
      const itemsLabel = sortedItems.length > 1
        ? sortedItems.map(x => `${x.cartons_packed} ${x.item_name}`).join(', ')
        : `${lead.item_name} (${(lead.package_type || 'carton').toUpperCase()})`;

      return `
        <tr>
          <td style="border: 1px solid #000; padding: 3px 5px; font-size: 8.5px; color: #000;">${idx + 1}</td>
          <td style="border: 1px solid #000; padding: 3px 5px; font-size: 8.5px; font-weight: 700; color: #000; white-space: nowrap;">${lead.packing_number}</td>
          <td style="border: 1px solid #000; padding: 3px 5px; font-size: 8px; color: #000; white-space: nowrap;">${app.formatDateTime(lead.date, lead.created_at)}</td>
          <td style="border: 1px solid #000; padding: 3px 5px; font-size: 8.5px; font-weight: 600; color: #000;">${itemsLabel}</td>
          <td style="border: 1px solid #000; padding: 3px 5px; text-align: right; font-size: 8.5px; font-weight: 700; color: #000; white-space: nowrap;">+${grpUnits} units</td>
          <td style="border: 1px solid #000; padding: 3px 5px; font-size: 8px; color: #000;">${cleanMat || '-'}</td>
          <td style="border: 1px solid #000; padding: 3px 5px; text-align: right; font-size: 8.5px; font-weight: 700; color: #000; white-space: nowrap;">Rs. ${Math.round(grpCost).toLocaleString()}</td>
        </tr>
      `;
    }).join('');

    const html = `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 4px 4px 0 4px; font-family: 'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; box-sizing: border-box;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px;">
          <h1 style="font-size: 16px; font-weight: 700; text-transform: uppercase; margin: 0; color: #000;">${company}</h1>
          <p style="font-size: 9px; color: #000; margin: 2px 0 0 0; font-weight: 600;">Period: ${periodText} | Printed: ${app.formatDateTime(new Date())}</p>
        </div>
        <div style="border: 1.5px solid #000; color: #000; background: #fff; text-align: center; padding: 3px 10px; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin: 4px 0 6px 0;">
          PACKING HISTORY REPORT (${totalBatches} ${totalBatches === 1 ? 'BATCH' : 'BATCHES'})
        </div>
        <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 8.5px; margin-top: 4px; margin-bottom: 6px; background: #fff;">
          <thead>
            <tr>
              <th style="border: 1px solid #000; padding: 4px 5px; text-align: left; font-size: 8px; text-transform: uppercase; color: #000;">#</th>
              <th style="border: 1px solid #000; padding: 4px 5px; text-align: left; font-size: 8px; text-transform: uppercase; color: #000;">Batch #</th>
              <th style="border: 1px solid #000; padding: 4px 5px; text-align: left; font-size: 8px; text-transform: uppercase; color: #000;">Date</th>
              <th style="border: 1px solid #000; padding: 4px 5px; text-align: left; font-size: 8px; text-transform: uppercase; color: #000;">Items</th>
              <th style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-size: 8px; text-transform: uppercase; color: #000;">Packed</th>
              <th style="border: 1px solid #000; padding: 4px 5px; text-align: left; font-size: 8px; text-transform: uppercase; color: #000;">Materials Used</th>
              <th style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-size: 8px; text-transform: uppercase; color: #000;">Total Cost</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div style="margin-top: 6px; display: flex; justify-content: space-between; align-items: center; border-top: 1.5px solid #000; border-bottom: 1.5px solid #000; padding: 5px 8px; font-size: 9px; font-weight: 700; color: #000;">
          <span>Packed: +${totalUnits} units (${totalCtns} ctns, ${totalShopers} shopers) | Pcs: -${totalPcs}</span>
          <span>Total Cost: Rs. ${Math.round(totalCost).toLocaleString()}</span>
        </div>
      </div>
    `;
    app.showA5Preview(html, `Packing History Report (${periodText}) (A5)`);
  },

  printReport() {
    if (this.activeTab === 'batches') {
      return this.printPackingHistoryReport();
    }
    const settings = app.settings || {};
    const company = settings.company_name || 'Ice Cream Factory';
    const date = new Date().toLocaleDateString('en-GB');

    const whCtns = this.cartons.filter(c => (c.package_type || 'carton') !== 'shoper').reduce((sum, c) => sum + (c.factory_carton_stock || 0), 0);
    const whShopers = this.cartons.filter(c => c.package_type === 'shoper').reduce((sum, c) => sum + (c.factory_carton_stock || 0), 0);
    const totalWarehouseUnits = whCtns + whShopers;

    const carCtns = this.cartons.filter(c => (c.package_type || 'carton') !== 'shoper').reduce((sum, c) => sum + (c.total_loaded_in_cars || 0), 0);
    const carShopers = this.cartons.filter(c => c.package_type === 'shoper').reduce((sum, c) => sum + (c.total_loaded_in_cars || 0), 0);
    const totalLoaded = carCtns + carShopers;

    const totalVal = this.cartons.reduce((sum, c) => sum + ((c.factory_carton_stock || 0) * (c.carton_sale_price || 0)), 0);

    const html = `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 4px 4px 0 4px; font-family: 'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; box-sizing: border-box;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px;">
          <h1 style="font-size: 16px; font-weight: 700; text-transform: uppercase; margin: 0; color: #000;">${company}</h1>
          <p style="font-size: 9px; color: #000; margin: 2px 0 0 0; font-weight: 600;">Date: ${app.formatDateTime(new Date())} | Factory Stock &amp; Car Loaded Stock</p>
        </div>

        <div style="border: 1.5px solid #000; color: #000; background: #fff; text-align: center; padding: 3px 10px; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin: 4px 0 6px 0;">
          STAGE 2: PACKED STOCK (CARTONS &amp; SHOPERS) REPORT
        </div>

        <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 8.5px; margin-top: 4px; margin-bottom: 6px; background: #fff;">
          <thead>
            <tr>
              <th style="border: 1px solid #000; padding: 4px 6px; text-align: left; font-weight: 600; font-size: 8.5px; text-transform: uppercase; color: #000; background: #fff;">S#</th>
              <th style="border: 1px solid #000; padding: 4px 6px; text-align: left; font-weight: 600; font-size: 8.5px; text-transform: uppercase; color: #000; background: #fff;">Item / Packaging</th>
              <th style="border: 1px solid #000; padding: 4px 6px; text-align: center; width: 65px; font-weight: 600; font-size: 8.5px; text-transform: uppercase; color: #000; background: #fff;">Packing</th>
              <th style="border: 1px solid #000; padding: 4px 6px; text-align: right; width: 75px; font-weight: 600; font-size: 8.5px; text-transform: uppercase; color: #000; background: #fff;">Factory Stock</th>
              <th style="border: 1px solid #000; padding: 4px 6px; text-align: right; width: 60px; font-weight: 600; font-size: 8.5px; text-transform: uppercase; color: #000; background: #fff;">In Cars</th>
              <th style="border: 1px solid #000; padding: 4px 6px; text-align: right; width: 65px; font-weight: 600; font-size: 8.5px; text-transform: uppercase; color: #000; background: #fff;">Total Stock</th>
              <th style="border: 1px solid #000; padding: 4px 6px; text-align: right; width: 65px; font-weight: 600; font-size: 8.5px; text-transform: uppercase; color: #000; background: #fff;">Sale Rate</th>
              <th style="border: 1px solid #000; padding: 4px 6px; text-align: right; width: 85px; font-weight: 600; font-size: 8.5px; text-transform: uppercase; color: #000; background: #fff;">Stock Value</th>
            </tr>
          </thead>
          <tbody>
            ${this.cartons.map((c, idx) => {
              const isShoper = c.package_type === 'shoper';
              const unitAbbr = isShoper ? 'shoper' : 'ctn';
              const unitsAbbr = isShoper ? 'shopers' : 'ctns';
              return `
              <tr>
                <td style="border: 1px solid #000; padding: 3px 6px; font-size: 8.5px; color: #000;">${idx + 1}</td>
                <td style="border: 1px solid #000; padding: 3px 6px; font-size: 8.5px; font-weight: 500; color: #000;">
                  ${c.carton_name}
                  <span style="font-size: 7.5px; font-weight: 700; text-transform: uppercase; border: 1px solid #000; padding: 0.5px 3px; border-radius: 3px; margin-left: 3px;">${isShoper ? 'Shoper' : 'Carton'}</span>
                </td>
                <td style="border: 1px solid #000; padding: 3px 6px; text-align: center; font-size: 8.5px; color: #000;">${c.pieces_per_carton} pcs/${unitAbbr}</td>
                <td style="border: 1px solid #000; padding: 3px 6px; text-align: right; font-weight: 500; font-size: 8.5px; color: #000;">${c.factory_carton_stock} ${unitsAbbr}</td>
                <td style="border: 1px solid #000; padding: 3px 6px; text-align: right; font-size: 8.5px; color: #000;">${c.total_loaded_in_cars || 0} ${unitsAbbr}</td>
                <td style="border: 1px solid #000; padding: 3px 6px; text-align: right; font-weight: 500; font-size: 8.5px; color: #000;">${(c.factory_carton_stock || 0) + (c.total_loaded_in_cars || 0)} ${unitsAbbr}</td>
                <td style="border: 1px solid #000; padding: 3px 6px; text-align: right; font-size: 8.5px; color: #000;">Rs. ${c.carton_sale_price}</td>
                <td style="border: 1px solid #000; padding: 3px 6px; text-align: right; font-weight: 500; font-size: 8.5px; color: #000;">Rs. ${Math.round((c.factory_carton_stock || 0) * c.carton_sale_price).toLocaleString()}</td>
              </tr>
            `;
            }).join('')}
          </tbody>
        </table>

        <div style="margin-top: 6px; display: flex; justify-content: space-between; align-items: center; border-top: 1.5px solid #000; border-bottom: 1.5px solid #000; padding: 5px 8px; font-size: 9px; font-weight: 700; color: #000;">
          <span>Factory Stock: ${totalWarehouseUnits} units (${whCtns} ctns, ${whShopers} shopers) | In Cars: ${totalLoaded} (${carCtns} ctns, ${carShopers} shopers)</span>
          <span>TOTAL STOCK VALUE: Rs. ${Math.round(totalVal).toLocaleString()}</span>
        </div>

        <div class="a5-signatures" style="margin-top: 18px; display: flex; justify-content: space-between;">
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 40%; text-align: center; font-size: 9px; padding-top: 4px; font-weight: 600; text-transform: uppercase;">
            Factory Store Keeper
          </div>
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 40%; text-align: center; font-size: 9px; padding-top: 4px; font-weight: 600; text-transform: uppercase;">
            Managing Director Signature
          </div>
        </div>
      </div>
    `;

    app.showA5Preview(html, 'Packed Stock (Cartons & Shopers) Report (A5)');
  },

  async printPackingSlip(batchId) {
    try {
      app.showLoading();
      const batch = await window.api.getPackingBatch(batchId);
      app.hideLoading();
      if (!batch) {
        app.showAlert({ title: 'Error', message: 'Packing batch record not found.' });
        return;
      }

      const settings = app.settings || {};
      const company = settings.company_name || 'Delicious Superstar Foods';
      const address = settings.address || 'Hasan Abdal';
      const phone = settings.phone || '0315-6795995';

      const eventKey = typeof this.getPackingEventKey === 'function' ? this.getPackingEventKey(batch) : null;
      const relatedBatches = (eventKey && Array.isArray(this.batches))
        ? this.batches.filter(b => this.getPackingEventKey(b) === eventKey)
        : [];
      const eventBatches = relatedBatches.length > 0 ? relatedBatches : [batch];
      const isMultiItem = eventBatches.length > 1;

      const isShoper = (batch.package_type || 'carton') === 'shoper';
      const unitLabel = isShoper ? 'Shoper' : 'Carton';
      const unitsLabel = isShoper ? 'Shopers' : 'Cartons';

      const totalCost = eventBatches.reduce((sum, b) => sum + (Number(b.total_cost) || 0), 0);
      const totalCartons = eventBatches.reduce((sum, b) => sum + ((b.package_type || 'carton') === 'carton' ? (Number(b.cartons_packed) || 0) : 0), 0);
      const totalShopers = eventBatches.reduce((sum, b) => sum + ((b.package_type || 'carton') === 'shoper' ? (Number(b.cartons_packed) || 0) : 0), 0);
      const totalUnits = totalCartons + totalShopers;
      const packedSummaryParts = [];
      if (totalCartons > 0) packedSummaryParts.push(`${totalCartons} ctns`);
      if (totalShopers > 0) packedSummaryParts.push(`${totalShopers} shopers`);
      const packedSummaryText = isMultiItem
        ? `+${totalUnits} Units${packedSummaryParts.length ? ` (${packedSummaryParts.join(', ')})` : ''}`
        : `+${batch.cartons_packed} ${unitsLabel}`;

      // Build structured list of raw materials
      let materialsList = [];
      if (batch.materials && batch.materials.length > 0) {
        materialsList = batch.materials.map((m, idx) => {
          let usageStr = '';
          if (m.isChocolate) {
            usageStr = `${m.qty_used} Liters`;
          } else if (m.has_bulk && m.pack_size > 1) {
            const p = Math.floor(m.qty_used / m.pack_size);
            const l = Math.round((m.qty_used % m.pack_size) * 10) / 10;
            const pUnit = m.unit || 'Pack';
            const subUnit = m.pack_unit || 'Unit';
            if (p > 0 && l > 0) usageStr = `${p} ${p === 1 ? pUnit : pUnit + 's'} + ${l} ${subUnit} (${m.qty_used} ${subUnit})`;
            else if (p > 0) usageStr = `${p} ${p === 1 ? pUnit : pUnit + 's'} (${m.qty_used} ${subUnit})`;
            else usageStr = `${l} ${subUnit}`;
          } else {
            usageStr = `${m.qty_used} ${m.unit || ''}`;
          }
          return {
            index: idx + 1,
            name: m.name,
            qty: usageStr
          };
        });
      } else if (batch.raw_materials_summary && batch.raw_materials_summary.trim()) {
        const parts = batch.raw_materials_summary.split(/,\s*(?=[^:]+:)/).map(s => s.trim()).filter(Boolean);
        materialsList = parts.map((part, idx) => {
          const colonIdx = part.indexOf(':');
          if (colonIdx !== -1) {
            return {
              index: idx + 1,
              name: part.substring(0, colonIdx).trim(),
              qty: part.substring(colonIdx + 1).trim()
            };
          }
          return {
            index: idx + 1,
            name: part,
            qty: '-'
          };
        });
      }

      const html = `
        <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 4px; font-family: 'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; background: #fff; box-sizing: border-box; font-size: 9.5px; line-height: 1.35;">
          <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px;">
            <h1 style="font-size: 16px; font-weight: 700; text-transform: uppercase; margin: 0; letter-spacing: 0.5px; color: #000;">${company}</h1>
            <p style="font-size: 9.5px; color: #000; margin: 2px 0 0 0; font-weight: 600;">${address}</p>
            <p style="font-size: 9px; color: #000; margin: 1px 0 0 0; font-weight: 500;">Tel: ${phone}</p>
          </div>

          <div style="border: 1.5px solid #000; color: #000; background: #fff; text-align: center; padding: 3px 10px; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin: 4px 0 6px 0;">
            PACKAGING VOUCHER &amp; WAREHOUSE INWARD SLIP
          </div>

          <div class="a5-meta-box" style="display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 7px; padding: 7px 11px; background: #fff; border: 1.5px solid #000; color: #000; line-height: 1.55;">
            <div>
              <div><strong>Packing Batch #:</strong> ${batch.packing_number}</div>
              <div><strong>Packaged Product:</strong> <strong>${isMultiItem ? `${eventBatches.length} Items` : `${batch.item_name} (${unitLabel})`}</strong></div>
              <div><strong>Total Packed:</strong> <strong>${packedSummaryText}</strong></div>
            </div>
            <div style="text-align: right;">
              <div><strong>Packing Date:</strong> ${app.formatDateTime(batch.date, batch.created_at)}</div>
              ${isMultiItem
                ? `<div><strong>Items Count:</strong> ${eventBatches.length} Items</div>`
                : `<div><strong>Cost Per ${unitLabel}:</strong> Rs. ${batch.carton_cost}</div>`}
              <div><strong>Total Pack Cost:</strong> <strong>Rs. ${Math.round(totalCost).toLocaleString()}</strong></div>
            </div>
          </div>

          <!-- FINISHED PRODUCT INWARD DETAILS -->
          <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 8.5px; margin: 5px 0; background: #fff;">
            <thead>
              <tr style="background: #fff; border-bottom: 1.5px solid #000;">
                <th style="border: 1px solid #000; padding: 4px 6px; text-align: left; font-weight: 600; font-size: 8.5px; color: #000;">Item Name</th>
                <th style="border: 1px solid #000; padding: 4px 6px; text-align: center; font-weight: 600; font-size: 8.5px; color: #000;">Type &amp; Pack Size</th>
                <th style="border: 1px solid #000; padding: 4px 6px; text-align: right; font-weight: 600; font-size: 8.5px; color: #000;">Qty Packed</th>
                <th style="border: 1px solid #000; padding: 4px 6px; text-align: right; font-weight: 600; font-size: 8.5px; color: #000;">Cost / Pack</th>
                <th style="border: 1px solid #000; padding: 4px 6px; text-align: right; font-weight: 600; font-size: 8.5px; color: #000;">Wholesale Sale Price</th>
              </tr>
            </thead>
            <tbody>
              ${eventBatches.map(b => {
                const bIsShoper = (b.package_type || 'carton') === 'shoper';
                const bUnitLabel = bIsShoper ? 'Shoper' : 'Carton';
                const bUnitsLabel = bIsShoper ? 'Shopers' : 'Cartons';
                return `
              <tr>
                <td style="border: 1px solid #000; padding: 5px 6px; font-weight: 500; font-size: 8.5px; color: #000;">${b.item_name}</td>
                <td style="border: 1px solid #000; padding: 5px 6px; text-align: center; font-size: 8.5px; color: #000;">${bUnitLabel} (${b.pieces_per_carton} pcs/${bUnitLabel.toLowerCase()})</td>
                <td style="border: 1px solid #000; padding: 5px 6px; text-align: right; font-weight: 500; font-size: 8.5px; color: #000;">${b.cartons_packed} ${bUnitsLabel}</td>
                <td style="border: 1px solid #000; padding: 5px 6px; text-align: right; font-size: 8.5px; color: #000;">Rs. ${b.carton_cost}</td>
                <td style="border: 1px solid #000; padding: 5px 6px; text-align: right; font-weight: 500; font-size: 8.5px; color: #000;">Rs. ${b.carton_sale_price}</td>
              </tr>`;
              }).join('')}
            </tbody>
            <tfoot>
              <tr style="background: #fff; font-weight: 700; border-top: 1.5px solid #000; color: #000;">
                <td colspan="3" style="border: 1px solid #000; padding: 4px 6px; text-align: right; text-transform: uppercase; font-size: 8.5px;">Total Stock Manufacturing Value:</td>
                <td colspan="2" style="border: 1px solid #000; padding: 4px 6px; text-align: right; font-size: 8.5px;">Rs. ${Math.round(totalCost).toLocaleString()}</td>
              </tr>
            </tfoot>
          </table>

          <!-- SEPARATE BOXED SECTION: RAW MATERIALS CONSUMED -->
          <div style="border: 1.5px solid #000; margin: 7px 0; background: #fff; color: #000;">
            <div style="background: #f8fafc; border-bottom: 1.5px solid #000; padding: 4px 8px; display: flex; justify-content: space-between; align-items: center;">
              <span style="font-weight: 700; font-size: 9px; text-transform: uppercase; letter-spacing: 0.5px; color: #000;">
                Raw Materials Consumed (Factory Stock Deducted)
              </span>
              <span style="font-size: 8.5px; font-weight: 600; color: #334155;">
                ${materialsList.length > 0 ? `${materialsList.length} Items Used` : 'Standard Ingredients'}
              </span>
            </div>

            <table style="width: 100%; border-collapse: collapse; font-size: 8.5px;">
              <thead>
                <tr style="border-bottom: 1px solid #000; background: #fff;">
                  <th style="border-right: 1px solid #000; padding: 3px 6px; width: 28px; text-align: center; font-weight: 700; color: #000;">#</th>
                  <th style="border-right: 1px solid #000; padding: 3px 8px; text-align: left; font-weight: 700; color: #000;">Raw Material / Ingredient</th>
                  <th style="padding: 3px 8px; text-align: right; width: 150px; font-weight: 700; color: #000;">Quantity Consumed</th>
                </tr>
              </thead>
              <tbody>
                ${materialsList.length > 0 ? materialsList.map(it => `
                  <tr style="border-bottom: 1px solid #000;">
                    <td style="border-right: 1px solid #000; padding: 3.5px 6px; text-align: center; font-weight: 600; color: #475569;">${it.index}</td>
                    <td style="border-right: 1px solid #000; padding: 3.5px 8px; font-weight: 600; color: #000;">${it.name}</td>
                    <td style="padding: 3.5px 8px; text-align: right; font-weight: 700; color: #000;">${it.qty}</td>
                  </tr>
                `).join('') : `
                  <tr>
                    <td colspan="3" style="padding: 6px 8px; text-align: center; color: #64748b; font-style: italic;">
                      ${batch.raw_materials_summary || 'Standard ingredients consumed.'}
                    </td>
                  </tr>
                `}
              </tbody>
            </table>
          </div>

          ${batch.notes ? `
            <div style="border: 1px solid #000; padding: 4px 8px; font-size: 9px; margin-top: 4px; background: #fff; color: #000;">
              <strong>Remarks:</strong> ${batch.notes}
            </div>
          ` : ''}

          <div class="a5-signatures" style="margin-top: 35px; display: flex; justify-content: space-between; font-size: 9px;">
            <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 42%; text-align: center; padding-top: 4px; font-weight: 600; text-transform: uppercase; color: #000;">
              Packaging Floor Incharge
            </div>
            <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 42%; text-align: center; padding-top: 4px; font-weight: 600; text-transform: uppercase; color: #000;">
              Warehouse Stock Receiver
            </div>
          </div>
        </div>
      `;

      app.showA5Preview(html, `Packaging Voucher (${batch.packing_number})`);
    } catch (err) {
      app.hideLoading();
      app.showAlert({ title: 'Error', message: err.message });
    }
  },

  openEditBatchModal(batchId) {
    const batch = (this.batches || []).find(b => b.id === batchId);
    if (!batch) return;
    const container = this.getModalContainer();
    const dVal = (batch.date || '').split('T')[0] || new Date().toISOString().split('T')[0];

    container.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1200] p-4 animate-in fade-in duration-150" onclick="if(event.target===this) CartonPacking.closeModal()">
        <div class="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden">
          <div class="px-6 py-4 bg-slate-50/90 border-b border-slate-200/80 flex justify-between items-center shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80 flex items-center justify-center font-black shadow-2xs shrink-0">
                <i data-lucide="edit-3" class="w-4.5 h-4.5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900 tracking-tight leading-snug">Edit Packing Batch (${batch.packing_number})</h3>
                <p class="text-[11px] font-semibold text-slate-400 leading-none mt-0.5">Stage 3 • Update packing details</p>
              </div>
            </div>
            <button type="button" onclick="CartonPacking.closeModal()" class="modal-close-btn" title="Close (Esc)">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>
          <form onsubmit="CartonPacking.saveEditedBatch(event, ${batch.id})" class="p-5 space-y-4">
            <div>
              <label class="block text-xs font-black uppercase text-slate-500 mb-1">Product Packaged</label>
              <input type="text" value="${batch.item_name} (+${batch.cartons_packed} packed)" disabled class="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 outline-none">
            </div>
            <div>
              <label class="block text-xs font-black uppercase text-slate-500 mb-1">Packing Date *</label>
              <input type="date" id="edit-pack-date" value="${dVal}" required class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-amber-500">
            </div>
            <div>
              <label class="block text-xs font-black uppercase text-slate-500 mb-1">Remarks / Packaging Notes</label>
              <textarea id="edit-pack-notes" rows="3" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none focus:border-amber-500">${batch.notes || ''}</textarea>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" onclick="CartonPacking.closeModal()" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" class="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-black cursor-pointer shadow-md">Save Changes</button>
            </div>
          </form>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons({ root: container });
  },

  async saveEditedBatch(e, batchId) {
    e.preventDefault();
    const date = document.getElementById('edit-pack-date')?.value;
    const notes = document.getElementById('edit-pack-notes')?.value;
    try {
      app.showLoading();
      const res = await window.api.updatePackingBatch(batchId, { date, notes });
      app.hideLoading();
      if (res && res.error) {
        app.showAlert({ title: 'Error', message: res.error });
        return;
      }
      this.closeModal();
      app.showToast('Packing batch updated successfully', 'success');
      await this.loadData();
    } catch (err) {
      app.hideLoading();
      app.showAlert({ title: 'Error', message: err.message });
    }
  },

  // =========================================================================
  // DAILY PRODUCTION SCAN COUNTER (STAGE 2 TEMP SCANNING BUFFER)
  // =========================================================================

  isScanWindowOpen() {
    // Returns true ONLY when the Daily Production Scan Counter window is actually open
    const modalEl = document.getElementById('daily-scan-counter-modal');
    const modalWrap = document.getElementById('modal-scan-content-wrap');
    if (modalEl || modalWrap) return true;

    // Or if currently on the scans tab with active scan input
    if (this.activeTab === 'scans' && document.getElementById('daily-scan-input')) {
      return true;
    }
    return false;
  },

  onScanModalClick(event) {
    const target = event.target;
    if (!target) return;
    const tag = (target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'button' || tag === 'select' || tag === 'textarea' || target.closest('button, select, a, input, textarea')) {
      return;
    }
    const inp = document.getElementById('daily-scan-input');
    if (inp) {
      inp.focus();
    }
  },

  getDailyScans() {
    try {
      const list = (window.storage && typeof window.storage.get === 'function')
        ? window.storage.get('icecream_daily_temp_scans')
        : JSON.parse(localStorage.getItem('icecream_daily_temp_scans') || '[]');
      // Clean up any previously stored items marked as packed
      return Array.isArray(list) ? list.filter(item => !item.isPacked) : [];
    } catch (e) {
      return [];
    }
  },

  saveDailyScans(list) {
    try {
      const cleanList = Array.isArray(list) ? list : [];
      if (window.storage && typeof window.storage.set === 'function') {
        window.storage.set('icecream_daily_temp_scans', cleanList);
      } else {
        const jsonStr = JSON.stringify(cleanList);
        localStorage.setItem('icecream_daily_temp_scans', jsonStr);
        if (window.api && window.api.setKv) {
          window.api.setKv('icecream_daily_temp_scans', jsonStr);
        }
      }
    } catch (e) {}
    this.updateScanBadge();
  },

  updateScanBadge() {
    const list = this.getDailyScans();
    const totalUnits = list.reduce((sum, item) => sum + (Number(item.count) || 0), 0);
    const badges = document.querySelectorAll('.pck-scan-badge');
    badges.forEach(b => {
      b.textContent = totalUnits;
    });
  },

  playScanBeep(isSuccess = true) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      if (isSuccess) {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
      } else {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, ctx.currentTime);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
      }
    } catch (e) {}
  },

  onScanInputSubmit(rawCode) {
    if (!rawCode || !rawCode.trim()) return false;
    const code = rawCode.trim().toLowerCase();

    // Match by barcode, qr_code, id, or carton_name
    const c = (this.cartons || []).find(x => 
      (x.barcode && String(x.barcode).trim().toLowerCase() === code) ||
      (x.qr_code && String(x.qr_code).trim().toLowerCase() === code) ||
      String(x.id) === code ||
      (x.carton_name && x.carton_name.trim().toLowerCase() === code)
    );

    if (!c) {
      this.playScanBeep(false);
      app.showToast(`Unrecognized barcode: "${rawCode.trim()}". Product not found.`, 'error');
      return false;
    }

    if (!this.isScanWindowOpen()) {
      this.openScanCounterModal();
    }
    this.addCartonToScans(c.id);
    return true;
  },

  addCartonToScans(cartonId) {
    const c = (this.cartons || []).find(x => x.id === Number(cartonId));
    if (!c) return;

    this.playScanBeep(true);
    const list = this.getDailyScans();
    let item = list.find(x => x.cartonId === c.id);

    if (item) {
      item.count = (Number(item.count) || 0) + 1;
      item.lastScanned = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      item.cartonName = c.carton_name;
      item.packageType = c.package_type || 'carton';
      item.piecesPerCarton = c.pieces_per_carton || 20;
      item.cartonSalePrice = c.carton_sale_price || 0;
    } else {
      item = {
        cartonId: c.id,
        cartonName: c.carton_name,
        packageType: c.package_type || 'carton',
        barcode: c.barcode || '',
        piecesPerCarton: c.pieces_per_carton || 20,
        cartonSalePrice: c.carton_sale_price || 0,
        count: 1,
        lastScanned: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isPacked: false
      };
      list.unshift(item);
    }

    this.saveDailyScans(list);
    const isShoper = c.package_type === 'shoper';
    app.showToast(`Scanned: ${c.carton_name} (+1, Total: ${item.count} ${isShoper ? 'shopers' : 'ctns'})`, 'success');
    this.refreshScansUI();
  },

  changeScanCount(cartonId, delta) {
    const list = this.getDailyScans();
    const idx = list.findIndex(x => x.cartonId === Number(cartonId));
    if (idx === -1) return;

    const newCount = (Number(list[idx].count) || 0) + delta;
    if (newCount <= 0) {
      this.removeScanItem(cartonId);
      return;
    } else {
      list[idx].count = newCount;
      list[idx].lastScanned = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    this.saveDailyScans(list);
    this.refreshScansUI();
  },

  removeScanItem(cartonId) {
    const list = this.getDailyScans();
    const item = list.find(x => Number(x.cartonId) === Number(cartonId));
    if (!item) return;

    const unitLabel = item.packageType === 'shoper' ? 'shopers' : 'ctns';
    app.showConfirm({
      title: 'Remove Scanned Item?',
      message: `Are you sure you want to remove <b>${item.cartonName}</b> (${item.count} ${unitLabel}) from today's scan list?`,
      confirmText: 'Yes, Remove',
      confirmColor: 'red',
      onConfirm: () => {
        const latest = this.getDailyScans();
        const updated = latest.filter(x => Number(x.cartonId) !== Number(cartonId));
        this.selectedScanIds = (this.selectedScanIds || []).filter(id => Number(id) !== Number(cartonId));
        this.saveDailyScans(updated);
        app.showToast(`Removed "${item.cartonName}" from scan list.`, 'info');
        this.refreshScansUI();
      }
    });
  },

  clearDailyScans() {
    const list = this.getDailyScans();
    if (list.length === 0) {
      app.showToast('Daily scan list is already empty.', 'info');
      return;
    }

    app.showConfirm({
      title: 'Reset Daily Scan List?',
      message: `Are you sure you want to clear all <b>${list.length}</b> scanned product entries?<br><span class="text-xs text-rose-600 font-bold">This will wipe the temporary production counts for today.</span>`,
      confirmText: 'Yes, Reset List',
      confirmColor: 'red',
      onConfirm: () => {
        this.saveDailyScans([]);
        app.showToast('Daily scan list cleared successfully.', 'info');
        this.refreshScansUI();
      }
    });
  },

  packScannedItem(cartonId) {
    const list = this.getDailyScans();
    const item = list.find(x => x.cartonId === Number(cartonId));
    if (!item) return;

    // Close any open scan modal first
    const modalEl = document.getElementById('pck-modal-container');
    if (modalEl) modalEl.innerHTML = '';

    // Switch to inventory tab if needed
    if (this.activeTab !== 'inventory') {
      this.switchTab('inventory');
    }

    // Open pack modal with this carton and exact count pre-filled
    this.openPackModal(item.cartonId, item.count);
  },

  markScanAsPacked(cartonId, packedQty) {
    let list = this.getDailyScans();
    const idx = list.findIndex(x => x.cartonId === Number(cartonId));
    if (idx !== -1) {
      const item = list[idx];
      const packed = Number(packedQty) || 0;
      if (packed > 0 && item.count > packed) {
        item.count -= packed;
      } else {
        list.splice(idx, 1);
      }
      this.saveDailyScans(list);
      this.refreshScansUI();
    }
  },

  refreshScansUI(keepFocus = true) {
    this.updateScanBadge();
    const modalWrap = document.getElementById('modal-scan-content-wrap');
    if (modalWrap) {
      const wasFocused = document.activeElement && document.activeElement.id === 'daily-scan-input';
      modalWrap.innerHTML = this.renderDailyScansView();
      if (window.lucide) lucide.createIcons({ root: modalWrap });
      if (keepFocus || wasFocused) {
        const inp = modalWrap.querySelector('#daily-scan-input');
        if (inp) inp.focus();
        setTimeout(() => {
          const inp2 = document.getElementById('daily-scan-input');
          if (inp2 && document.activeElement !== inp2) inp2.focus();
        }, 25);
      }
      return;
    }

    if (this.activeTab === 'scans') {
      this.updateContentArea();
      if (keepFocus) {
        const inp = document.getElementById('daily-scan-input');
        if (inp) inp.focus();
      }
    }
  },

  getValidSelectedScanIds() {
    const list = this.getDailyScans();
    const validIds = new Set(list.map(i => Number(i.cartonId)));
    this.selectedScanIds = (this.selectedScanIds || []).map(Number).filter(id => validIds.has(id));
    return this.selectedScanIds;
  },

  toggleScanSelection(cartonId, isChecked) {
    const id = Number(cartonId);
    const set = new Set(this.getValidSelectedScanIds());
    if (isChecked) set.add(id);
    else set.delete(id);
    this.selectedScanIds = Array.from(set);
    this.refreshScansUI(false);
  },

  toggleSelectAllScans(isChecked) {
    const list = this.getDailyScans();
    this.selectedScanIds = isChecked ? list.map(i => Number(i.cartonId)) : [];
    this.refreshScansUI(false);
  },

  openBatchPackModal(selectAllIfEmpty = false) {
    const list = this.getDailyScans();
    if (list.length === 0) {
      app.showToast('No scanned items to pack.', 'info');
      return;
    }

    let selectedIds = this.getValidSelectedScanIds();
    if (selectedIds.length === 0 && selectAllIfEmpty) {
      selectedIds = list.map(i => Number(i.cartonId));
      this.selectedScanIds = selectedIds;
    }

    const selectedItems = list.filter(i => selectedIds.includes(Number(i.cartonId)));
    if (selectedItems.length === 0) {
      app.showToast('Please select at least one item from the list.', 'info');
      return;
    }

    const modalEl = document.getElementById('pck-modal-container');
    if (!modalEl) return;

    const totalUnits = selectedItems.reduce((s, i) => s + (Number(i.count) || 0), 0);
    const totalPieces = selectedItems.reduce((s, i) => s + ((Number(i.count) || 0) * (Number(i.piecesPerCarton) || 0)), 0);
    const todayStr = new Date().toISOString().slice(0, 10);

    modalEl.innerHTML = `
      <div id="batch-pack-modal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1250] p-4" onclick="if(event.target===this) CartonPacking.openScanCounterModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-4xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]" onclick="event.stopPropagation()">
          <!-- Modal Header -->
          <div class="px-6 py-4 bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-900 text-white border-b border-purple-800/40 flex justify-between items-center shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-400/30 flex items-center justify-center shrink-0 shadow-2xs">
                <i data-lucide="layers" class="w-5 h-5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-white tracking-tight">Batch Pack &amp; Deduct Raw Materials</h3>
                <p class="text-[11px] font-medium text-slate-300">
                  Pack <b class="text-white">${selectedItems.length}</b> selected products together and deduct their combined raw materials in one go.
                </p>
              </div>
            </div>
            <button type="button" onclick="CartonPacking.closeModal()" class="modal-close-btn" title="Close">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>

          <form id="batch-pack-form" onsubmit="CartonPacking.confirmBatchPack(event)" class="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-4">
            <input type="hidden" id="pk-cartons-qty" value="${totalUnits}">

            <!-- 1. Selected Products Table -->
            <div class="bg-slate-50 rounded-xl border border-slate-200 overflow-hidden">
              <div class="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                <span class="text-[11px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <i data-lucide="package-check" class="w-3.5 h-3.5 text-purple-600"></i>
                  Selected Finished Products (${selectedItems.length})
                </span>
                <span class="text-xs font-black text-purple-800" id="bpk-summary-pill">
                  Total: ${totalUnits} Units • ${totalPieces.toLocaleString()} pcs
                </span>
              </div>
              <div class="max-h-52 overflow-y-auto custom-scrollbar">
                <table class="w-full text-left text-xs border-collapse">
                  <thead class="bg-white text-[10px] font-black uppercase text-slate-500 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th class="py-1.5 px-3">#</th>
                      <th class="py-1.5 px-3">Product / Flavor</th>
                      <th class="py-1.5 px-2.5 text-center">Pack Size</th>
                      <th class="py-1.5 px-2.5 text-center w-32">Qty to Pack</th>
                      <th class="py-1.5 px-3 text-right">Total Pieces</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-200/70 bg-white">
                    ${selectedItems.map((it, idx) => {
                      const isShoper = it.packageType === 'shoper';
                      const pcsPer = Number(it.piecesPerCarton) || 20;
                      const cnt = Number(it.count) || 0;
                      return `
                        <tr class="hover:bg-purple-50/30">
                          <td class="py-1.5 px-3 text-slate-500 font-bold">${idx + 1}</td>
                          <td class="py-1.5 px-3">
                            <div class="flex items-center gap-1.5">
                              <span class="font-black text-slate-900">${it.cartonName}</span>
                              <span class="px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${isShoper ? 'bg-sky-50 text-sky-800 border border-sky-200' : 'bg-purple-50 text-purple-800 border border-purple-200'}">
                                ${isShoper ? 'Shoper' : 'Carton'}
                              </span>
                            </div>
                          </td>
                          <td class="py-1.5 px-2.5 text-center text-slate-600 font-semibold">${pcsPer} pcs/${isShoper ? 'shoper' : 'ctn'}</td>
                          <td class="py-1.5 px-2.5 text-center">
                            <input type="number" min="1" step="1" value="${cnt}"
                                   data-carton-id="${it.cartonId}"
                                   data-pcs-per="${pcsPer}"
                                   data-name="${(it.cartonName || '').replace(/"/g, '&quot;')}"
                                   oninput="CartonPacking.updateBatchPackTotals()"
                                   class="bpk-item-qty w-24 px-2 py-1 bg-purple-50/60 border border-purple-300 rounded-lg text-xs font-black text-purple-950 text-center outline-none focus:bg-white focus:border-purple-600 tabular-nums">
                          </td>
                          <td class="py-1.5 px-3 text-right font-bold text-purple-700 tabular-nums bpk-item-pcs">
                            ${(cnt * pcsPer).toLocaleString()} pcs
                          </td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            </div>

            <!-- 2. Shared Raw Materials Consumed -->
            <div class="bg-slate-50 p-2.5 rounded-xl border border-slate-200 space-y-1.5">
              <div class="flex items-center justify-between pb-1.5 border-b border-slate-200/80 flex-wrap gap-2">
                <div>
                  <h4 class="text-xs font-black uppercase text-slate-800 tracking-wider flex items-center gap-1.5">
                    <i data-lucide="boxes" class="w-3.5 h-3.5 text-purple-600"></i>
                    Combined Raw Materials Consumed (One-Time Deduction)
                  </h4>
                  <p class="text-[10.5px] text-slate-500 font-medium">
                    Enter total Milk, Sugar, Chocolate, etc. used across all selected cartons/shopers above.
                  </p>
                </div>
                <button type="button" id="pk-add-mat-btn" onclick="CartonPacking.addMaterialDeductionRow()"
                        class="px-2.5 py-1 bg-purple-100 hover:bg-purple-200 text-purple-900 font-black text-[11px] rounded-lg border border-purple-300 transition-all flex items-center gap-1 cursor-pointer active:scale-95">
                  <i data-lucide="plus" class="w-3.5 h-3.5"></i> Add Material
                </button>
              </div>
              <div id="pk-materials-list" class="space-y-1">
                <!-- Injected via addMaterialDeductionRow() -->
              </div>
            </div>

            <!-- 3. Date & Notes -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">Packing Date *</label>
                <input type="date" id="bpk-date" value="${todayStr}" required
                       class="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-purple-500">
              </div>
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">Batch Notes (Optional)</label>
                <input type="text" id="bpk-notes" placeholder="e.g. Daily combined production batch..."
                       class="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-purple-500">
              </div>
            </div>

            <!-- Footer Buttons -->
            <div class="pt-3 border-t border-slate-200 flex items-center justify-between gap-2 flex-wrap">
              <button type="button" onclick="CartonPacking.openScanCounterModal()"
                      class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer">
                <i data-lucide="arrow-left" class="w-3.5 h-3.5"></i> Back to Scan List
              </button>
              <button type="submit" id="pk-submit-btn"
                      class="px-5 py-2.5 bg-purple-600 hover:bg-purple-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer active:scale-95">
                <i data-lucide="check-circle-2" class="w-4 h-4"></i>
                <span>Complete Batch Pack &amp; Deduct Materials</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons({ root: modalEl });
    this.addMaterialDeductionRow();
  },

  updateBatchPackTotals() {
    const qtyInputs = Array.from(document.querySelectorAll('.bpk-item-qty'));
    let totalUnits = 0;
    let totalPieces = 0;
    qtyInputs.forEach(inp => {
      const qty = Math.max(0, Number(inp.value) || 0);
      const pcsPer = Number(inp.dataset.pcsPer) || 20;
      const linePcs = qty * pcsPer;
      totalUnits += qty;
      totalPieces += linePcs;
      const row = inp.closest('tr');
      const pcsCell = row ? row.querySelector('.bpk-item-pcs') : null;
      if (pcsCell) pcsCell.textContent = `${linePcs.toLocaleString()} pcs`;
    });
    const hiddenTotal = document.getElementById('pk-cartons-qty');
    if (hiddenTotal) hiddenTotal.value = totalUnits;
    const pill = document.getElementById('bpk-summary-pill');
    if (pill) pill.textContent = `Total: ${totalUnits} Units • ${totalPieces.toLocaleString()} pcs`;
    this.validateMaterialsStock();
  },

  formatMaterialDeductionLabel(mat, qtyUsed) {
    const qty = Math.round((Number(qtyUsed) || 0) * 10) / 10;
    const spec = (mat && window.RawMaterials && RawMaterials.getMaterialUnitSpecs) ? RawMaterials.getMaterialUnitSpecs(mat) : null;
    const isBulk = spec ? spec.isBulk : Boolean(mat && (mat.has_bulk === 1 || mat.has_bulk === '1' || mat.has_bulk === true) && Number(mat.pack_size) > 1);
    const cUnit = spec ? spec.contentUnit : (mat ? (mat.pack_unit || mat.unit || '') : '');
    if (isBulk) {
      const packSize = spec ? spec.packSize : Number(mat.pack_size);
      const p = Math.floor(qty / packSize);
      const l = Math.round((qty % packSize) * 10) / 10;
      const pUnit = spec ? (p === 1 ? spec.packageUnit : spec.packagePlural) : (mat.pack_unit || 'Pack');
      if (p > 0 && l > 0) return `-${p} ${pUnit} ${l} ${cUnit} (${qty} ${cUnit})`;
      if (p > 0) return `-${p} ${pUnit} (${qty} ${cUnit})`;
    }
    return `-${qty} ${cUnit}`.trim();
  },

  confirmBatchPack(e) {
    if (e) e.preventDefault();

    const itemInputs = Array.from(document.querySelectorAll('.bpk-item-qty'));
    const items = itemInputs
      .map(inp => ({
        carton_id: Number(inp.dataset.cartonId),
        carton_name: inp.dataset.name || 'Product',
        cartons_packed: Number(inp.value) || 0,
        pieces_per_carton: Number(inp.dataset.pcsPer) || 20
      }))
      .filter(it => it.carton_id > 0 && it.cartons_packed > 0);

    if (items.length === 0) {
      app.showAlert({ title: 'Invalid Quantities', message: 'Please enter at least 1 unit to pack.' });
      return;
    }

    const materials = [];
    const listEl = document.getElementById('pk-materials-list');
    if (listEl) {
      const matRows = listEl.querySelectorAll('div[id^="pk-mat-row-"]');
      matRows.forEach(row => {
        const val = row.querySelector('.pk-mat-select')?.value;
        if (!val) return;
        let qtyUsed = 0;
        if (val === 'chocolate') {
          qtyUsed = Number(row.querySelector('.pk-mat-qty')?.value) || 0;
          if (qtyUsed > 0) materials.push({ material_id: 'chocolate', is_chocolate: true, qty_used: qtyUsed });
          return;
        }
        const matId = Number(val);
        const mat = (this.rawMaterials || []).find(m => m.id === matId);
        if (!mat) return;
        const spec = (window.RawMaterials && RawMaterials.getMaterialUnitSpecs) ? RawMaterials.getMaterialUnitSpecs(mat) : null;
        const isBulk = spec ? spec.isBulk : Boolean(mat.has_bulk && Number(mat.pack_size) > 1);
        if (isBulk) {
          const packSize = spec ? spec.packSize : Number(mat.pack_size);
          const packs = Number(row.querySelector('.pk-mat-packs')?.value) || 0;
          const loose = Number(row.querySelector('.pk-mat-loose')?.value) || 0;
          qtyUsed = (packs * packSize) + loose;
        } else {
          qtyUsed = Number(row.querySelector('.pk-mat-qty')?.value) || 0;
        }
        if (qtyUsed > 0) {
          materials.push({ material_id: matId, qty_used: Math.round(qtyUsed * 1000) / 1000 });
        }
      });
    }

    const dateVal = document.getElementById('bpk-date')?.value || new Date().toISOString().slice(0, 10);
    const notesVal = document.getElementById('bpk-notes')?.value?.trim() || '';

    const itemsListHtml = items.map(it => `
      <div class="flex justify-between py-0.5 text-[11px]">
        <span class="font-bold text-slate-800">${it.carton_name}</span>
        <span class="font-mono font-black text-purple-800">+${it.cartons_packed} (${(it.cartons_packed * it.pieces_per_carton).toLocaleString()} pcs)</span>
      </div>
    `).join('');

    const materialsListHtml = materials.map(m => {
      if (m.is_chocolate) {
        return `<div class="flex justify-between py-0.5 text-[11px]"><span class="font-bold text-amber-900">🍫 Prepared Chocolate:</span><span class="font-mono font-black text-rose-600">-${m.qty_used} Liters</span></div>`;
      }
      const mat = (this.rawMaterials || []).find(x => x.id === m.material_id);
      const desc = this.formatMaterialDeductionLabel(mat, m.qty_used);
      return `<div class="flex justify-between py-0.5 text-[11px]"><span class="font-bold text-slate-700">${mat ? mat.name : 'Material'}:</span><span class="font-mono font-black text-rose-600">${desc}</span></div>`;
    }).join('');

    app.showConfirm({
      title: 'Confirm Batch Pack & Deduction',
      message: `
        <div class="space-y-3 text-left mt-2 text-xs">
          <div class="p-3 bg-purple-50/70 rounded-xl border border-purple-200 space-y-1">
            <div class="text-[10px] font-black uppercase text-purple-900 mb-1 tracking-wider">Products To Pack (${items.length}):</div>
            ${itemsListHtml}
          </div>
          <div class="p-3 bg-rose-50/50 rounded-xl border border-rose-200 space-y-1">
            <div class="text-[10px] font-black uppercase text-rose-900 mb-1 tracking-wider">Raw Materials To Deduct (${materials.length}):</div>
            ${materials.length > 0 ? materialsListHtml : '<div class="text-[11px] text-slate-500 italic">No raw materials specified</div>'}
          </div>
        </div>
      `,
      confirmText: 'Confirm & Pack All',
      confirmColor: 'blue',
      onConfirm: async () => {
        app.showLoading?.();
        try {
          const res = await window.api.runBatchCartonPacking({
            items,
            materials,
            date: dateVal,
            notes: notesVal
          });
          if (res && res.success) {
            items.forEach(it => this.markScanAsPacked(it.carton_id, it.cartons_packed));
            this.selectedScanIds = [];
            this.closeModal();
            app.showToast(`Batch packed ${res.totalItemsPacked} products (+${res.totalUnitsPacked} units) & deducted raw materials!`, 'success');
            await this.loadData();
            if (window.RawMaterials && RawMaterials.container) {
              RawMaterials.loadData();
            }
            if (this.getDailyScans().length > 0) {
              this.openScanCounterModal();
            }
          } else {
            app.showAlert({ title: 'Batch Packing Error', message: res?.error || 'Failed to complete batch packing.' });
          }
        } finally {
          app.hideLoading?.();
        }
      }
    });
  },

  renderDailyScansView() {
    const list = this.getDailyScans();
    const isPackingTerminal = Boolean(window.app && window.app.lanConfig && window.app.lanConfig.role === 'packing');
    const totalUnits = list.reduce((sum, item) => sum + (Number(item.count) || 0), 0);
    const totalPcs = list.reduce((sum, item) => sum + ((Number(item.count) || 0) * (Number(item.piecesPerCarton) || 0)), 0);
    const totalValue = list.reduce((sum, item) => sum + ((Number(item.count) || 0) * (Number(item.cartonSalePrice) || 0)), 0);

    const selectedIds = this.getValidSelectedScanIds();
    const selectedSet = new Set(selectedIds);
    const selectedItems = list.filter(i => selectedSet.has(Number(i.cartonId)));
    const allSelected = list.length > 0 && selectedItems.length === list.length;
    const selectedUnits = selectedItems.reduce((s, i) => s + (Number(i.count) || 0), 0);
    const selectedPcs = selectedItems.reduce((s, i) => s + ((Number(i.count) || 0) * (Number(i.piecesPerCarton) || 0)), 0);

    return `
      <div class="flex flex-col h-full overflow-hidden">
        <!-- Scan Bar Header -->
        <div class="p-2.5 px-4 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row justify-between items-center gap-2.5 shrink-0">
          <div class="flex items-center gap-2 w-full md:w-auto flex-1 max-w-xl">
            <div class="relative flex-1">
              <i data-lucide="scan-line" class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-indigo-500 animate-pulse"></i>
              <input type="text" id="daily-scan-input" autofocus
                     placeholder="⚡ Point scanner here or type barcode / item name and press Enter..."
                     onkeydown="if(event.key==='Enter'){ event.preventDefault(); CartonPacking.onScanInputSubmit(this.value); this.value=''; }"
                     class="w-full pl-9 pr-16 py-1.5 bg-white border-2 border-indigo-500/60 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-indigo-600 shadow-xs transition-all">
              <button type="button" onclick="const inp=document.getElementById('daily-scan-input'); if(inp){ CartonPacking.onScanInputSubmit(inp.value); inp.value=''; inp.focus(); }"
                      class="absolute right-1 top-1/2 -translate-y-1/2 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-[10.5px] font-black cursor-pointer active:scale-95 shadow-2xs">
                Scan
              </button>
            </div>
            
            <!-- Manual Add Dropdown -->
            <div class="relative shrink-0">
              <select onchange="if(this.value){ CartonPacking.addCartonToScans(this.value); this.value=''; }"
                      class="px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none hover:border-slate-300 cursor-pointer shadow-2xs">
                <option value="">+ Add Manually...</option>
                ${(this.cartons || []).map(c => `<option value="${c.id}">${c.carton_name} (${(c.package_type || 'Carton').toUpperCase()})</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button type="button" onclick="CartonPacking.printDailyScansReport()"
                    class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer active:scale-95"
                    title="Print Daily Production Sheet (A5)">
              <i data-lucide="printer" class="w-3.5 h-3.5 text-amber-400"></i> Print Sheet
            </button>
            <button type="button" onclick="CartonPacking.clearDailyScans()"
                    class="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer active:scale-95"
                    title="Reset list of scanned cartons for today">
              <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i> Reset List
            </button>
          </div>
        </div>

        <!-- KPI Mini Cards -->
        <div class="grid grid-cols-2 ${isPackingTerminal ? 'sm:grid-cols-3' : 'sm:grid-cols-4'} gap-2.5 p-2 px-4 bg-indigo-50/40 border-b border-indigo-100/60 shrink-0">
          <div class="bg-white p-2 px-3 rounded-xl border border-indigo-100 shadow-2xs">
            <p class="text-[9.5px] font-black uppercase text-indigo-900 tracking-wider">Total Scanned</p>
            <h4 class="text-base font-black text-indigo-700 tabular-nums mt-0.5">${totalUnits.toLocaleString()} <span class="text-[11px] font-black text-indigo-900 bg-indigo-100 px-1.5 py-0.5 rounded">Units</span></h4>
          </div>
          <div class="bg-white p-2 px-3 rounded-xl border border-indigo-100 shadow-2xs">
            <p class="text-[9.5px] font-black uppercase text-purple-900 tracking-wider">Produced Pieces</p>
            <h4 class="text-base font-black text-purple-700 tabular-nums mt-0.5">${totalPcs.toLocaleString()} <span class="text-[11px] font-black text-purple-900 bg-purple-100 px-1.5 py-0.5 rounded">pcs</span></h4>
          </div>
          ${!isPackingTerminal ? `
            <div class="bg-white p-2 px-3 rounded-xl border border-indigo-100 shadow-2xs">
              <p class="text-[9.5px] font-black uppercase text-emerald-900 tracking-wider">Est. Sale Value</p>
              <h4 class="text-base font-black text-emerald-700 tabular-nums mt-0.5">Rs. ${Math.round(totalValue).toLocaleString()}</h4>
            </div>
          ` : ''}
          <div class="bg-white p-2 px-3 rounded-xl border border-indigo-100 shadow-2xs">
            <p class="text-[9.5px] font-black uppercase text-slate-600 tracking-wider">Queue Status</p>
            <h4 class="text-xs font-black text-amber-700 tabular-nums mt-1">
              ${list.length} Items Pending Pack
            </h4>
          </div>
        </div>

        <!-- Scanned Items Table -->
        <div class="flex-1 overflow-y-auto custom-scrollbar p-0">
          ${list.length === 0 ? `
            <div class="p-12 text-center text-slate-400 flex flex-col items-center justify-center h-full">
              <div class="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-500 mb-3 shadow-2xs">
                <i data-lucide="scan-line" class="w-8 h-8"></i>
              </div>
              <h3 class="text-base font-black text-slate-700">No Cartons Scanned Today</h3>
              <p class="text-xs text-slate-400 max-w-sm mt-1">
                Point your barcode scanner at any carton or shoper sticker to start counting today's production. The count increments automatically on every scan!
              </p>
            </div>
          ` : `
            <table class="w-full text-left text-xs border-collapse">
              <thead class="bg-slate-100 text-[10px] font-black uppercase tracking-wider text-slate-600 border-b border-slate-200 sticky top-0 z-10 select-none">
                <tr>
                  <th class="py-2 px-2.5 text-center w-10 border-r border-slate-200">
                    <input type="checkbox" ${allSelected ? 'checked' : ''}
                           onchange="CartonPacking.toggleSelectAllScans(this.checked)"
                           class="w-4 h-4 rounded accent-indigo-600 cursor-pointer align-middle"
                           title="Select / Deselect All">
                  </th>
                  <th class="py-2 px-2.5 text-center w-10 border-r border-slate-200">#</th>
                  <th class="py-2 px-3 border-r border-slate-200">Product / Flavor</th>
                  <th class="py-2 px-2.5 text-center border-r border-slate-200">Pack Size</th>
                  <th class="py-2 px-2.5 text-center border-r border-slate-200">Scanned Qty</th>
                  <th class="py-2 px-2.5 text-center border-r border-slate-200">Total Pieces</th>
                  ${!isPackingTerminal ? '<th class="py-2 px-2.5 text-right border-r border-slate-200">Est. Value</th>' : ''}
                  <th class="py-2 px-2.5 text-center border-r border-slate-200">Last Scan</th>
                  <th class="py-2 px-2.5 text-center border-r border-slate-200">Status</th>
                  <th class="py-2 px-2.5 text-center">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
                ${list.map((item, idx) => {
                  const isShoper = item.packageType === 'shoper';
                  const unitLabel = isShoper ? 'shoper' : 'ctn';
                  const totalPcsLine = (Number(item.count) || 0) * (Number(item.piecesPerCarton) || 0);
                  const totalValLine = (Number(item.count) || 0) * (Number(item.cartonSalePrice) || 0);
                  const isSelected = selectedSet.has(Number(item.cartonId));

                  return `
                    <tr class="${isSelected ? 'bg-indigo-50/70' : 'hover:bg-indigo-50/30'} transition-colors border-b border-slate-100">
                      <td class="py-1.5 px-2.5 text-center border-r border-slate-200">
                        <input type="checkbox" ${isSelected ? 'checked' : ''}
                               onchange="CartonPacking.toggleScanSelection(${item.cartonId}, this.checked)"
                               class="w-4 h-4 rounded accent-indigo-600 cursor-pointer align-middle"
                               title="Select ${item.cartonName} for combined raw material deduction">
                      </td>
                      <td class="py-1.5 px-2.5 text-center text-slate-600 font-bold border-r border-slate-200">${idx + 1}</td>
                      <td class="py-1.5 px-3 border-r border-slate-200">
                        <div class="flex items-center gap-1.5">
                          <span class="font-black text-slate-900 text-xs">${item.cartonName}</span>
                          <span class="px-1.5 py-0.5 rounded text-[9.5px] font-black uppercase ${isShoper ? 'bg-sky-50 text-sky-800 border border-sky-200' : 'bg-purple-50 text-purple-800 border border-purple-200'}">
                            ${isShoper ? 'Shoper' : 'Carton'}
                          </span>
                          ${item.barcode ? `<span class="font-mono text-[9px] text-slate-600 font-bold bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">#${item.barcode}</span>` : ''}
                        </div>
                      </td>
                      <td class="py-1.5 px-2.5 text-center text-slate-700 font-bold text-xs border-r border-slate-200">
                        ${item.piecesPerCarton} pcs/${unitLabel}
                      </td>
                      <td class="py-1.5 px-2.5 text-center border-r border-slate-200">
                        <div class="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 shadow-2xs">
                          <button type="button" onclick="CartonPacking.changeScanCount(${item.cartonId}, -1)"
                                  class="w-5 h-5 rounded-md bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 font-black flex items-center justify-center shadow-2xs transition-colors cursor-pointer active:scale-95 text-xs" title="Decrease count">
                            -
                          </button>
                          <span class="px-2 font-black text-indigo-700 text-xs tabular-nums">${item.count}</span>
                          <button type="button" onclick="CartonPacking.changeScanCount(${item.cartonId}, 1)"
                                  class="w-5 h-5 rounded-md bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-600 font-black flex items-center justify-center shadow-2xs transition-colors cursor-pointer active:scale-95 text-xs" title="Increase count">
                            +
                          </button>
                        </div>
                      </td>
                      <td class="py-1.5 px-2.5 text-center font-bold text-purple-700 text-xs tabular-nums border-r border-slate-200">
                        ${totalPcsLine.toLocaleString()} pcs
                      </td>
                      ${!isPackingTerminal ? `
                        <td class="py-1.5 px-2.5 text-right font-black text-slate-900 text-xs tabular-nums border-r border-slate-200">
                          Rs. ${Math.round(totalValLine).toLocaleString()}
                        </td>
                      ` : ''}
                      <td class="py-1.5 px-2.5 text-center text-[10.5px] text-slate-700 font-semibold font-mono border-r border-slate-200">
                        ${item.lastScanned || '—'}
                      </td>
                      <td class="py-1.5 px-2.5 text-center border-r border-slate-200">
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300">
                          <i data-lucide="clock" class="w-3 h-3"></i> Pending
                        </span>
                      </td>
                      <td class="py-1.5 px-2.5 text-center">
                        <div class="flex items-center justify-center gap-1.5">
                          <button type="button" onclick="CartonPacking.packScannedItem(${item.cartonId})"
                                  class="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-[11px] font-black transition-all flex items-center gap-1 cursor-pointer active:scale-95 shadow-xs"
                                  title="Load into Pack Carton Modal with ${item.count} ${unitLabel}s">
                            <i data-lucide="package-plus" class="w-3.5 h-3.5"></i>
                            <span>Pack This</span>
                          </button>
                          <button type="button" onclick="CartonPacking.removeScanItem(${item.cartonId})"
                                  class="w-6 h-6 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 text-xs"
                                  title="Remove from scan list">
                            <i data-lucide="trash-2" class="w-3 h-3"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
              <tfoot class="sticky bottom-0 bg-slate-100 font-black text-slate-900 border-t-2 border-slate-300 shadow-sm text-xs">
                <tr>
                  <td colspan="4" class="py-2 px-3 text-right uppercase tracking-wider text-[10.5px] border-r border-slate-200">
                    TOTAL (${list.length} Items):
                  </td>
                  <td class="py-2 px-2.5 text-center text-xs font-black text-indigo-700 tabular-nums border-r border-slate-200">
                    ${totalUnits} Units
                  </td>
                  <td class="py-2 px-2.5 text-center text-xs font-black text-purple-700 tabular-nums border-r border-slate-200">
                    ${totalPcs.toLocaleString()} pcs
                  </td>
                  ${!isPackingTerminal ? `
                    <td class="py-2 px-2.5 text-right text-xs font-black text-slate-900 tabular-nums border-r border-slate-200">
                      Rs. ${Math.round(totalValue).toLocaleString()}
                    </td>
                  ` : ''}
                  <td colspan="3" class="py-2 px-2.5"></td>
                </tr>
              </tfoot>
            </table>
          `}
        </div>

        ${list.length > 0 ? `
          <!-- Batch Action Footer Bar -->
          <div class="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div class="flex items-center gap-2.5 text-xs">
              ${selectedItems.length > 0 ? `
                <span class="px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-900 font-black border border-indigo-200">
                  ${selectedItems.length} Selected
                </span>
                <span class="font-bold text-slate-700">
                  ${selectedUnits} Units (${selectedPcs.toLocaleString()} pcs) ready to pack &amp; deduct raw materials together
                </span>
              ` : `
                <span class="text-slate-500 font-semibold flex items-center gap-1.5">
                  <i data-lucide="check-square" class="w-4 h-4 text-indigo-500"></i>
                  Tick checkboxes above to select multiple cartons/shopers and deduct their combined raw materials in one go.
                </span>
              `}
            </div>
            <div class="flex items-center gap-2">
              ${selectedItems.length === 0 ? `
                <button type="button" onclick="CartonPacking.openBatchPackModal(true)"
                        class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer active:scale-95">
                  <i data-lucide="layers" class="w-4 h-4"></i>
                  <span>Pack All (${list.length}) &amp; Deduct Raw Materials</span>
                </button>
              ` : `
                <button type="button" onclick="CartonPacking.toggleSelectAllScans(false)"
                        class="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs rounded-xl transition-all cursor-pointer">
                  Clear Selection
                </button>
                <button type="button" onclick="CartonPacking.openBatchPackModal(false)"
                        class="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer active:scale-95">
                  <i data-lucide="layers" class="w-4 h-4"></i>
                  <span>Pack Selected (${selectedItems.length}) &amp; Deduct Raw Materials</span>
                </button>
              `}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  },

  openScanCounterModal() {
    const modalEl = document.getElementById('pck-modal-container');
    if (!modalEl) {
      if (window.app && typeof app.navigate === 'function') {
        app.navigate('carton-packing');
        setTimeout(() => this.openScanCounterModal(), 100);
      }
      return;
    }

    if (window._resetCartonScanBuffer) {
      window._resetCartonScanBuffer();
    }

    modalEl.innerHTML = `
      <div id="daily-scan-counter-modal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1200] p-3 sm:p-4" onclick="if(event.target===this) CartonPacking.closeModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-[95vw] xl:max-w-7xl w-full overflow-hidden border border-slate-200 flex flex-col h-[90vh] max-h-[92vh]" onclick="CartonPacking.onScanModalClick(event)">
          <!-- Modal Header -->
          <div class="px-6 py-4 bg-gradient-to-r from-indigo-950 via-slate-900 to-slate-900 text-white border-b border-indigo-800/40 flex justify-between items-center shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center justify-center shrink-0 shadow-2xs font-black">
                <i data-lucide="scan-line" class="w-5 h-5 text-indigo-300"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-white tracking-tight flex items-center gap-2">
                  <span>Daily Production Scan Counter</span>
                  <span class="pck-scan-badge px-2 py-0.5 text-[11px] rounded-full bg-indigo-600 text-white font-mono font-black">0</span>
                </h3>
                <p class="text-[11px] font-medium text-slate-300">Scan finished cartons / shopers throughout the day • Stored safely until you reset</p>
              </div>
            </div>
            <button type="button" onclick="CartonPacking.closeModal()" class="modal-close-btn" title="Close (Esc)">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>

          <!-- Modal Body containing the scans view -->
          <div id="modal-scan-content-wrap" class="flex-1 overflow-hidden flex flex-col min-h-[380px]">
            ${this.renderDailyScansView()}
          </div>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons({ root: modalEl });
    this.updateScanBadge();

    setTimeout(() => {
      const inp = document.getElementById('daily-scan-input');
      if (inp) {
        inp.focus();
        inp.select?.();
      }
    }, 80);
  },

  printDailyScansReport() {
    const list = this.getDailyScans();
    if (!list || list.length === 0) {
      app.showAlert({ title: 'No Data', message: 'No cartons have been scanned yet today.' });
      return;
    }

    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const phone = settings.phone || '0315-6795995';
    const address = settings.address || 'Hasan Abdal';

    const isPackingTerminal = Boolean(window.app && window.app.lanConfig && window.app.lanConfig.role === 'packing');
    let totalUnits = 0;
    let totalPcs = 0;
    let totalValue = 0;

    const rowsHtml = list.map((item, idx) => {
      const ctns = Number(item.count) || 0;
      const pcs = ctns * (Number(item.piecesPerCarton) || 0);
      const val = ctns * (Number(item.cartonSalePrice) || 0);
      totalUnits += ctns;
      totalPcs += pcs;
      totalValue += val;

      const isShoper = item.packageType === 'shoper';
      const pkg = isShoper ? 'SHOPER' : 'CARTON';

      return `
        <tr style="border-bottom: 1px solid #ccc; font-size: 9.5px;">
          <td style="padding: 5px 3px; text-align: center;">${idx + 1}</td>
          <td style="padding: 5px 4px; font-weight: bold;">${item.cartonName}</td>
          <td style="padding: 5px 4px; text-align: center;">${pkg}</td>
          <td style="padding: 5px 4px; text-align: center;">${item.piecesPerCarton} pcs</td>
          <td style="padding: 5px 4px; text-align: center; font-weight: bold; font-size: 11px;">${ctns}</td>
          <td style="padding: 5px 4px; text-align: center;">${pcs.toLocaleString()}</td>
          ${!isPackingTerminal ? `<td style="padding: 5px 4px; text-align: right; font-weight: bold;">Rs. ${Math.round(val).toLocaleString()}</td>` : ''}
          <td style="padding: 5px 4px; text-align: center;">${item.isPacked ? '✓ Packed' : 'Pending'}</td>
        </tr>
      `;
    }).join('');

    const html = `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 4px 4px 0 4px; font-family: 'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; font-size: 10px;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 4px; margin-bottom: 6px;">
          <h2 style="font-size: 15px; font-weight: bold; margin: 0; text-transform: uppercase;">${company}</h2>
          <p style="font-size: 9px; margin: 2px 0 0 0;">${address} • Phone: ${phone}</p>
          <h3 style="font-size: 12px; font-weight: bold; margin: 5px 0 0 0; text-transform: uppercase; border: 1px solid #000; display: inline-block; padding: 2px 8px;">
            DAILY PRODUCTION SCAN SHEET
          </h3>
        </div>

        <div style="font-size: 9.5px; margin-bottom: 6px; display: flex; justify-content: space-between;">
          <span><strong>Date:</strong> ${new Date().toLocaleDateString('en-GB')}</span>
          <span><strong>Time:</strong> ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>

        <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 8.5px;">
          <thead>
            <tr style="background: #f0f0f0; border-bottom: 1.5px solid #000;">
              <th style="padding: 4px 2px; text-align: center; width: 20px;">#</th>
              <th style="padding: 4px; text-align: left;">Product / Flavor</th>
              <th style="padding: 4px; text-align: center;">Pack</th>
              <th style="padding: 4px; text-align: center;">Spec</th>
              <th style="padding: 4px; text-align: center;">Scanned Qty</th>
              <th style="padding: 4px; text-align: center;">Total Pcs</th>
              ${!isPackingTerminal ? '<th style="padding: 4px; text-align: right;">Est. Value</th>' : ''}
              <th style="padding: 4px; text-align: center;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
          <tfoot>
            <tr style="background: #f0f0f0; border-top: 2px solid #000; font-weight: bold;">
              <td colspan="4" style="padding: 5px 4px; text-align: right;">TOTAL (${list.length} Products):</td>
              <td style="padding: 5px 4px; text-align: center; font-size: 11px;">${totalUnits}</td>
              <td style="padding: 5px 4px; text-align: center;">${totalPcs.toLocaleString()}</td>
              ${!isPackingTerminal ? `<td style="padding: 5px 4px; text-align: right;">Rs. ${Math.round(totalValue).toLocaleString()}</td>` : ''}
              <td></td>
            </tr>
          </tfoot>
        </table>

        <div class="a5-signatures" style="display: flex; justify-content: space-between; margin-top: 14px; padding: 0 15px; font-size: 9.5px;">
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 40%; text-align: center; padding-top: 3px;">
            <b>Production Incharge</b>
          </div>
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 40%; text-align: center; padding-top: 3px;">
            <b>Factory Manager</b>
          </div>
        </div>
      </div>
    `;

    app.showA5Preview(html, 'Daily Production Scan Sheet (A5)');
  }
};

// Global key listener for barcode scanners on CartonPacking page
if (!window._cartonPackingScanListenerAttached) {
  window._cartonPackingScanListenerAttached = true;
  let _scanBuffer = '';
  let _lastKeyTime = 0;
  window._resetCartonScanBuffer = () => { _scanBuffer = ''; };

  window.addEventListener('keydown', (e) => {
    // Only process when currently on carton-packing page
    if (!window.app || window.app.currentPage !== 'carton-packing') {
      _scanBuffer = '';
      return;
    }

    if (!window.CartonPacking) {
      _scanBuffer = '';
      return;
    }

    // Do not hijack scans if another modal (e.g. Edit Carton, Batch Pack) is open
    const modalEl = document.getElementById('pck-modal-container');
    const isScanOpen = typeof window.CartonPacking.isScanWindowOpen === 'function' && window.CartonPacking.isScanWindowOpen();
    if (modalEl && modalEl.innerHTML.trim() !== '' && !isScanOpen) {
      _scanBuffer = '';
      return;
    }

    const activeEl = document.activeElement;
    const tag = activeEl ? (activeEl.tagName || '').toLowerCase() : '';
    const id = activeEl ? (activeEl.id || '') : '';
    
    // If typing in another normal input field, ignore
    if ((tag === 'input' || tag === 'textarea' || tag === 'select') && id !== 'daily-scan-input') {
      _scanBuffer = '';
      return;
    }
    
    // If inside daily-scan-input, its own onkeydown already handles it
    if (id === 'daily-scan-input') {
      _scanBuffer = '';
      return;
    }

    const now = Date.now();
    if (e.key === 'Enter') {
      if (_scanBuffer.trim().length >= 3) {
        const scannedCode = _scanBuffer.trim();
        _scanBuffer = '';
        if (window.CartonPacking && typeof window.CartonPacking.onScanInputSubmit === 'function') {
          window.CartonPacking.onScanInputSubmit(scannedCode);
        }
        e.preventDefault();
      }
      _scanBuffer = '';
      return;
    }

    if (e.key && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (now - _lastKeyTime > 400) {
        _scanBuffer = '';
      }
      _scanBuffer += e.key;
      _lastKeyTime = now;
    }
  });
}

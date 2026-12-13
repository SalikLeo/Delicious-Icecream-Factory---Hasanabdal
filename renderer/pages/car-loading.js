// Stage 4: Cars & Delivery Loading (Factory Warehouse -> Delivery Cars/Vans)
window.CarLoading = {
  cars: [],
  cartons: [],
  selectedCarId: null,
  activeTab: 'cars', // 'cars' | 'dispatch' | 'history'
  dispatchItems: {}, // { carton_id: qty_to_load }
  editingBatch: null,
  editingDate: null,
  editingNotes: '',
  dispatches: [],
  searchQuery: '',
  sortField: 'car_number', // 'car_number' | 'driver_name' | 'loaded_cartons' | 'deliveries' for cars; 'date' | 'dispatch_no' | 'car_number' | 'driver_name' | 'total_cartons' for history
  sortOrder: 'asc', // 'asc' | 'desc'
  carInventories: {},
  expandedCarIds: new Set(),
  selectedUnloadItems: {},

  async render(container) {
    this.container = container;
    this.initScannerListener();
    await this.loadData();
  },

  async loadData() {
    try {
      this.cars = await window.api.getCars() || [];
      this.cartons = await window.api.getPackedCartons() || [];
      this.dispatches = await window.api.getCarLoadingBatches() || [];
      this.shops = (window.api && window.api.getShops) ? (await window.api.getShops() || []) : [];

      this.carInventories = {};
      await Promise.all((this.cars || []).map(async (c) => {
        try {
          const inv = await window.api.getCarInventory(c.id) || [];
          this.carInventories[c.id] = inv;
        } catch(err) {
          this.carInventories[c.id] = [];
        }
      }));

      if (this.selectedCarId && !this.cars.some(c => c.id === this.selectedCarId)) {
        this.selectedCarId = null;
      }

      this.renderUI();
      if (document.getElementById('cars-list-search-inp')) {
        this.openCarsListModal(this.carsListSearchQuery || '');
      }
    } catch (e) {
      console.error('Failed to load cars/loading data:', e);
      if (this.container) {
        this.container.innerHTML = `<div class="p-6 text-red-500 font-bold">Error loading cars: ${e.message}</div>`;
      }
    }
  },

  initScannerListener() {
    if (this._scannerBound) return;
    this._scannerBound = true;
    this._scanBuffer = '';
    this._lastScanTime = 0;
    this._isScanning = false;

    this._boundKeydown = (e) => {
      // Only process when currently on car-loading page
      if (app.currentPage !== 'car-loading') return;

      const now = performance.now();
      const diff = now - this._lastScanTime;
      this._lastScanTime = now;

      // Burst detection: scanner enters keystrokes rapidly (< 55ms)
      if (diff > 120) {
        this._scanBuffer = '';
        this._isScanning = false;
      } else if (diff < 55 && this._scanBuffer.length >= 2) {
        this._isScanning = true;
      }

      if (e.key === 'Enter') {
        if (this._scanBuffer.length >= 3) {
          const scannedCode = this._scanBuffer.trim();
          this._scanBuffer = '';
          this._isScanning = false;
          const handled = this.handleBarcodeScan(scannedCode);
          if (handled) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
        }
        this._scanBuffer = '';
        this._isScanning = false;
      } else if (e.key && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (this._isScanning) {
          e.preventDefault();
          e.stopPropagation();
        }
        this._scanBuffer += e.key;
      }
    };

    document.addEventListener('keydown', this._boundKeydown, true);
  },

  handleManualBarcodeScan(val) {
    if (!val) return;
    this.handleBarcodeScan(val.trim());
  },

  handleBarcodeScan(rawBarcode) {
    if (!rawBarcode) return false;
    if (document.getElementById('pre-load-scan-modal')) {
      return this.handlePreLoadScanBarcode(rawBarcode);
    }
    if (document.getElementById('pre-slip-create-modal')) {
      return false;
    }
    if (this.activeTab === 'pre-slips') {
      app.playBeep?.('warning');
      app.showToast('Please select a car / Pre-Loading Slip and click "Load Now" first before scanning.', 'warning');
      return false;
    }
    const barcode = String(rawBarcode).trim().toLowerCase();
    if (!barcode) return false;

    // Look up carton by barcode or carton_name
    let carton = (this.cartons || []).find(c => String(c.barcode || '').trim().toLowerCase() === barcode);
    if (!carton) {
      carton = (this.cartons || []).find(c => (c.carton_name || '').toLowerCase().includes(barcode));
    }

    if (!carton) {
      app.playBeep('warning');
      app.showToast(`No carton found matching barcode: "${rawBarcode}"`, 'warning');
      return false;
    }

    // If not currently on dispatch tab, pre-add to dispatchItems and switch to dispatch tab
    if (this.activeTab !== 'dispatch') {
      const warehouse = Number(carton.factory_carton_stock) || 0;
      const cur = Number(this.dispatchItems[carton.id]) || 0;
      if (cur < warehouse) {
        this.dispatchItems[carton.id] = cur + 1;
        this.switchTab('dispatch');
        app.playBeep('success');
        app.showToast(`Scanned: ${carton.carton_name} (+1 ctn, To load: ${this.dispatchItems[carton.id]})`, 'success');
        return true;
      } else {
        this.switchTab('dispatch');
        app.playBeep('warning');
        app.showToast(`Cannot load more ${carton.carton_name}. Stock limit (${warehouse} ctns) reached.`, 'warning');
        return false;
      }
    }

    const input = document.querySelector(`.dsp-qty-input[data-carton-id="${carton.id}"]`);
    if (input) {
      const cur = Number(input.value) || 0;
      const warehouse = Number(input.dataset.warehouse) || 0;
      if (cur < warehouse) {
        input.value = cur + 1;
        this.onLoadQtyChange(input);
        app.playBeep('success');
        app.showToast(`Scanned: ${carton.carton_name} (+1 ctn, To load: ${input.value})`, 'success');
        return true;
      } else {
        app.playBeep('warning');
        app.showToast(`Cannot load more ${carton.carton_name}. Stock limit (${warehouse} ctns) reached.`, 'warning');
        return false;
      }
    } else {
      app.playBeep('warning');
      app.showToast(`Carton "${carton.carton_name}" not available in current loading list.`, 'warning');
      return false;
    }
  },

  renderUI() {
    if (!this.container) return;

    const totalCars = this.cars.length;
    const totalCartonsLoaded = this.cars.reduce((sum, c) => sum + (c.total_loaded_cartons || 0), 0);
    const totalCtnsLoaded = this.cars.reduce((sum, c) => sum + (c.total_loaded_ctns !== undefined ? c.total_loaded_ctns : (c.total_loaded_cartons || 0)), 0);
    const totalShopersLoaded = this.cars.reduce((sum, c) => sum + (c.total_loaded_shopers || 0), 0);
    const factoryCtns = (this.cartons || []).filter(c => (c.package_type || 'carton').toLowerCase() !== 'shoper').reduce((sum, c) => sum + (c.factory_carton_stock || 0), 0);
    const factoryShopers = (this.cartons || []).filter(c => (c.package_type || '').toLowerCase() === 'shoper').reduce((sum, c) => sum + (c.factory_carton_stock || 0), 0);

    this.container.innerHTML = `
      <div class="h-full flex flex-col gap-3.5 w-full">
        
        <!-- Header Banner -->
        <div class="bg-gradient-to-r from-blue-950 via-slate-900 to-slate-900 text-white p-4 px-5 rounded-2xl shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border border-blue-800/40">
          <div>
            <div class="flex items-center gap-2 mb-1">
              <span class="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-mono text-[11px] font-black border border-blue-500/30">STAGE 4</span>
              <h2 class="text-2xl font-black tracking-tight text-white">Car Loading &amp; Delivery Vans</h2>
            </div>
            <p class="text-xs text-slate-300 font-medium">Load packed cartons into delivery cars/vans. Always know what is loaded in each car right now.</p>
          </div>
          <div class="flex items-center gap-2.5 flex-wrap">
            <button onclick="CarLoading.openCarsListModal()" class="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-95" title="View & Edit Registered Cars">
              <i data-lucide="list" class="w-4 h-4 text-amber-600"></i> Cars List
            </button>
            <button onclick="CarLoading.openCarModal()" class="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-95">
              <i data-lucide="truck" class="w-4 h-4 text-blue-600"></i> Add Car / Van
            </button>
            <button onclick="CarLoading.openNewLoadingSlipModal()" class="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-black text-xs rounded-xl transition-all shadow-md flex items-center gap-2 cursor-pointer">
              <i data-lucide="clipboard-list" class="w-4 h-4"></i> New Loading Slips
            </button>
            <button onclick="CarLoading.switchTab('dispatch')" class="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-black text-xs rounded-xl transition-all shadow-md flex items-center gap-2 cursor-pointer">
              <i data-lucide="package-check" class="w-4 h-4"></i> Load Car
            </button>
          </div>
        </div>

        <!-- Metric KPI Cards -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div onclick="CarLoading.openCarsListModal()" class="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between cursor-pointer hover:border-blue-300 hover:shadow-xs transition-all group" title="Click to View & Edit Cars List">
            <div>
              <p class="text-[11px] font-black uppercase text-slate-600 tracking-wider group-hover:text-blue-600 transition-colors">Registered Delivery Cars</p>
              <h3 class="text-2xl font-black text-slate-900 mt-1 tabular-nums">${totalCars} <span class="text-xs font-bold text-slate-600">vehicles</span></h3>
            </div>
            <div class="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-black group-hover:bg-blue-600 group-hover:text-white transition-all">
              <i data-lucide="truck" class="w-5 h-5"></i>
            </div>
          </div>

          <div class="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
            <div>
              <p class="text-[11px] font-black uppercase text-slate-600 tracking-wider">Loaded in Cars</p>
              <h3 class="text-2xl font-black text-blue-700 mt-1 tabular-nums">
                <span class="text-xl">${totalCtnsLoaded.toLocaleString()}</span> <span class="text-xs font-black text-blue-900 bg-blue-100 px-1.5 py-0.5 rounded-md">ctns</span> <span class="text-blue-300 font-bold text-sm">•</span> <span class="text-xl text-sky-600">${totalShopersLoaded.toLocaleString()}</span> <span class="text-xs font-black text-sky-900 bg-sky-100 px-1.5 py-0.5 rounded-md">shopers</span>
              </h3>
            </div>
            <div class="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-black">
              <i data-lucide="package" class="w-5 h-5"></i>
            </div>
          </div>

          <div class="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
            <div>
              <p class="text-[11px] font-black uppercase text-slate-600 tracking-wider">Available in Factory Stock</p>
              <h3 class="text-2xl font-black text-purple-700 mt-1 tabular-nums">
                <span class="text-xl">${factoryCtns.toLocaleString()}</span> <span class="text-xs font-black text-purple-900 bg-purple-100 px-1.5 py-0.5 rounded-md">ctns</span> <span class="text-purple-300 font-bold text-sm">•</span> <span class="text-xl text-purple-600">${factoryShopers.toLocaleString()}</span> <span class="text-xs font-black text-purple-900 bg-purple-100 px-1.5 py-0.5 rounded-md">shopers</span>
              </h3>
            </div>
            <div class="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-black">
              <i data-lucide="warehouse" class="w-5 h-5"></i>
            </div>
          </div>
        </div>

        <!-- Navigation Tabs & Search & Sort -->
        <div class="bg-white p-2.5 px-3 rounded-xl border border-slate-200 shadow-2xs flex flex-col lg:flex-row justify-between items-center gap-3">
          <div class="flex items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl border border-slate-300/70 w-full lg:w-auto shrink-0 shadow-inner">
            <button onclick="CarLoading.switchTab('cars')" class="px-4 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${this.activeTab === 'cars' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/90' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">
              Delivery Cars &amp; Stock
            </button>
            <button onclick="CarLoading.switchTab('dispatch')" class="px-4 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${this.activeTab === 'dispatch' ? (this.editingBatch ? 'bg-amber-500 text-slate-950 shadow-xs border border-amber-400' : 'bg-white text-slate-950 shadow-xs border border-slate-200/90') : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">
              ${this.editingBatch && this.activeTab === 'dispatch' ? `✏️ Edit Slip #${this.editingBatch.dispatch_no}` : '+ Load Car'}
            </button>
            <button onclick="CarLoading.switchTab('pre-slips')" class="px-4 py-2 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${this.activeTab === 'pre-slips' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/90' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">
              <span>Pre-Loading Slips</span>
              ${this.getPreLoadingSlips().length > 0 ? `<span class="px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black">${this.getPreLoadingSlips().length}</span>` : ''}
            </button>
            <button onclick="CarLoading.switchTab('history')" class="px-4 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${this.activeTab === 'history' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/90' : 'text-slate-700 font-bold hover:text-slate-950 hover:bg-white/60'}">
              Loading Slips
            </button>
          </div>

          ${this.activeTab !== 'dispatch' ? `
            <!-- Controls: Search + Sort -->
            <div class="flex items-center gap-2.5 flex-wrap w-full lg:w-auto justify-end">
              <!-- Search -->
              <div class="relative w-full sm:w-56">
                <i data-lucide="search" class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"></i>
                <input type="text" id="cld-search" placeholder="${this.activeTab === 'cars' ? 'Search vehicle, driver, plate...' : 'Search loading slip #, vehicle, driver...'}"
                       value="${this.searchQuery}" oninput="CarLoading.onSearch(this.value)"
                       class="w-full pl-9 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-blue-400">
                <button type="button" id="cld-search-clear" onclick="CarLoading.clearSearch()" title="Clear search"
                        class="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer ${this.searchQuery ? '' : 'hidden'}">
                  <i data-lucide="x" class="w-3.5 h-3.5"></i>
                </button>
              </div>

              <!-- Sort Dropdown -->
              <div class="flex items-center gap-1.5 shrink-0">
                <select id="cld-sort-select" onchange="CarLoading.onSortSelect(this.value)"
                        class="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none hover:bg-white focus:border-blue-400 cursor-pointer">
                  ${this.activeTab === 'cars' ? `
                    <option value="car_number_asc" ${this.sortField==='car_number'&&this.sortOrder==='asc'?'selected':''}>Vehicle / Plate (A-Z)</option>
                    <option value="car_number_desc" ${this.sortField==='car_number'&&this.sortOrder==='desc'?'selected':''}>Vehicle / Plate (Z-A)</option>
                    <option value="driver_name_asc" ${this.sortField==='driver_name'&&this.sortOrder==='asc'?'selected':''}>Driver Name (A-Z)</option>
                    <option value="loaded_cartons_desc" ${this.sortField==='loaded_cartons'&&this.sortOrder==='desc'?'selected':''}>Most Cartons Loaded</option>
                    <option value="deliveries_desc" ${this.sortField==='deliveries'&&this.sortOrder==='desc'?'selected':''}>Most Deliveries Done</option>
                    <option value="loaded_value_desc" ${this.sortField==='loaded_value'&&this.sortOrder==='desc'?'selected':''}>Highest Stock Value</option>
                  ` : `
                    <option value="date_desc" ${this.sortField==='date'&&this.sortOrder==='desc'?'selected':''}>Newest First</option>
                    <option value="date_asc" ${this.sortField==='date'&&this.sortOrder==='asc'?'selected':''}>Oldest First</option>
                    <option value="total_cartons_desc" ${this.sortField==='total_cartons'&&this.sortOrder==='desc'?'selected':''}>Most Cartons Loaded</option>
                    <option value="car_number_asc" ${this.sortField==='car_number'&&this.sortOrder==='asc'?'selected':''}>Vehicle (A-Z)</option>
                    <option value="driver_name_asc" ${this.sortField==='driver_name'&&this.sortOrder==='asc'?'selected':''}>Driver (A-Z)</option>
                    <option value="dispatch_no_asc" ${this.sortField==='dispatch_no'&&this.sortOrder==='asc'?'selected':''}>Loading Slip # (A-Z)</option>
                  `}
                </select>
              </div>
            </div>
          ` : (this.editingBatch ? `
            <!-- Compact Editing Loading Slip Status in Top Tab Bar -->
            <div class="flex items-center gap-2.5 flex-wrap w-full lg:w-auto justify-end">
              <div class="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 text-white border border-amber-500/40 shadow-xs">
                <span class="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-black text-[10px] uppercase tracking-wider">Editing Slip</span>
                <span class="font-mono font-black text-xs text-amber-300">#${this.editingBatch.dispatch_no}</span>
                <span class="hidden xl:inline text-[11px] text-slate-300 font-medium">• Add, remove, or adjust items below</span>
              </div>
              <button type="button" onclick="CarLoading.cancelEditLoading()"
                      class="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer active:scale-95 shrink-0">
                <i data-lucide="x" class="w-3.5 h-3.5"></i> Cancel Edit
              </button>
            </div>
          ` : '')}
        </div>

        <!-- Content Area -->
        <div id="cld-content-area" class="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col">
          ${this.renderActiveTabContent()}
        </div>

      </div>

      <!-- Modal Container -->
      <div id="car-modal-container"></div>
    `;

    if (window.lucide) lucide.createIcons({ root: this.container });

    if (this.activeTab === 'dispatch') {
      this.renderDispatchRows();
    }
  },

  renderActiveTabContent() {
    if (this.activeTab === 'cars') return this.renderCarsView();
    if (this.activeTab === 'dispatch') return this.renderDispatchView();
    if (this.activeTab === 'pre-slips') return this.renderPreLoadingSlipsView();
    if (this.activeTab === 'history') return this.renderHistoryView();
    return '';
  },

  setPeriod(period) {
    this.periodType = period;
    this.renderUI();
  },

  onDateChange(val) {
    this.selectedDate = val;
    this.renderUI();
  },

  getFilteredBatches() {
    let list = this.batches || [];
    if (this.periodType === 'day' && this.selectedDate) {
      list = list.filter(b => b.date === this.selectedDate);
    } else if (this.periodType === 'month' && this.selectedDate) {
      const ym = this.selectedDate.slice(0, 7);
      list = list.filter(b => b.date && b.date.startsWith(ym));
    }
    if (this.searchQuery) {
      const q = this.searchQuery.toLowerCase();
      list = list.filter(b =>
        (b.dispatch_no || '').toLowerCase().includes(q) ||
        (b.car_number || '').toLowerCase().includes(q) ||
        (b.driver_name || '').toLowerCase().includes(q)
      );
    }
    return list;
  },

  getPeriodStats() {
    const list = this.getFilteredBatches();
    const totalDispatches = list.length;
    const totalCartonsLoaded = list.reduce((sum, b) => sum + (b.total_cartons || 0), 0);
    return {
      totalDispatches,
      totalCartonsLoaded
    };
  },

  toggleSort(field) {
    if (this.sortField === field) {
      this.sortOrder = this.sortOrder === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortField = field;
      this.sortOrder = ['loaded_cartons', 'deliveries', 'total_cartons', 'date'].includes(field) ? 'desc' : 'asc';
    }
    const sel = document.getElementById('cld-sort-select');
    if (sel) sel.value = `${this.sortField}_${this.sortOrder}`;
    this.renderActiveTabContentInPlace();
  },

  onSortSelect(val) {
    if (!val) return;
    const parts = val.split('_');
    const order = parts.pop();
    const field = parts.join('_');
    this.sortField = field;
    this.sortOrder = order || 'asc';
    this.renderActiveTabContentInPlace();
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
    const inp = document.getElementById('cld-search');
    if (inp) {
      inp.value = '';
      inp.focus();
    }
    const clr = document.getElementById('cld-search-clear');
    if (clr) clr.classList.add('hidden');
    this.renderActiveTabContentInPlace();
  },

  onSearch(q) {
    this.searchQuery = q;
    const clr = document.getElementById('cld-search-clear');
    if (clr) clr.classList.toggle('hidden', !q);
    this.renderActiveTabContentInPlace();
  },

  renderActiveTabContentInPlace() {
    const area = document.getElementById('cld-content-area');
    if (area) {
      area.innerHTML = this.renderActiveTabContent();
      if (window.lucide) lucide.createIcons({ root: area });
      if (this.activeTab === 'cars') {
        if (this.selectedCarId) {
          this.loadSelectedCarInventory();
        }
      } else if (this.activeTab === 'dispatch') {
        this.renderDispatchRows();
      }
    } else {
      this.renderUI();
      if (document.getElementById('cars-list-search-inp')) {
        this.openCarsListModal(this.carsListSearchQuery || '');
      }
    }
  },

  renderCarsView() {
    if (this.cars.length === 0) {
      return `
        <div class="p-12 text-center text-slate-400 flex flex-col items-center justify-center flex-1">
          <i data-lucide="truck" class="w-12 h-12 mb-3 text-slate-300"></i>
          <h4 class="text-sm font-black text-slate-600">No delivery cars registered</h4>
          <p class="text-xs text-slate-400 mt-1">Click "+ Add Car / Van" to add your vehicles and drivers.</p>
        </div>
      `;
    }

    let filteredCars = [...this.cars];
    if (this.searchQuery) {
      const q = this.searchQuery.toLowerCase();
      filteredCars = filteredCars.filter(c =>
        (c.car_number || '').toLowerCase().includes(q) ||
        (c.driver_name || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
      );
    }

    const sf = this.sortField;
    const so = this.sortOrder === 'desc' ? -1 : 1;
    filteredCars.sort((a, b) => {
      if (sf === 'car_number') return so * (a.car_number || '').localeCompare(b.car_number || '');
      if (sf === 'driver_name') return so * (a.driver_name || '').localeCompare(b.driver_name || '');
      if (sf === 'loaded_cartons') return so * ((a.total_loaded_cartons || 0) - (b.total_loaded_cartons || 0));
      if (sf === 'deliveries') return so * ((a.total_deliveries_count || 0) - (b.total_deliveries_count || 0));
      if (sf === 'loaded_value') {
        const valA = (this.carInventories[a.id] || []).reduce((s, x) => s + (x.loaded_value || 0), 0);
        const valB = (this.carInventories[b.id] || []).reduce((s, x) => s + (x.loaded_value || 0), 0);
        return so * (valA - valB);
      }
      return so * (a.car_number || '').localeCompare(b.car_number || '');
    });

    const totalDeliveriesAll = filteredCars.reduce((sum, c) => sum + (c.total_deliveries_count || 0), 0);
    const totalCartonsLoaded = filteredCars.reduce((sum, c) => sum + (c.total_loaded_cartons || 0), 0);
    let grandTotalValue = 0;
    let totalAllCtns = 0;
    let totalAllShopers = 0;
    filteredCars.forEach(c => {
      const inv = this.carInventories[c.id] || [];
      const loadedCartonsList = inv.filter(it => (it.cartons_loaded || 0) > 0);
      const cCtns = c.total_loaded_ctns !== undefined ? c.total_loaded_ctns : loadedCartonsList.filter(it => (it.package_type || 'carton').toLowerCase() !== 'shoper').reduce((sum, it) => sum + (it.cartons_loaded || 0), 0);
      const cShopers = c.total_loaded_shopers !== undefined ? c.total_loaded_shopers : loadedCartonsList.filter(it => (it.package_type || '').toLowerCase() === 'shoper').reduce((sum, it) => sum + (it.cartons_loaded || 0), 0);
      totalAllCtns += cCtns;
      totalAllShopers += cShopers;
      grandTotalValue += inv.reduce((sum, it) => sum + (it.loaded_value || 0), 0);
    });

    return `
      <div class="flex-1 overflow-auto custom-scrollbar flex flex-col">
        <table class="w-full text-left text-xs border-collapse">
          <thead class="sticky top-0 z-20 bg-amber-100 text-[11px] font-black uppercase tracking-wider text-amber-950 shadow-xs border-b-2 border-amber-300 select-none">
            <tr class="bg-amber-100 border-b-2 border-amber-300">
              <th class="bg-amber-100 py-2.5 px-2 text-center w-10 border-r border-amber-200 text-amber-950 font-black">#</th>
              <th onclick="CarLoading.toggleCarSort('car_number')" class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-between gap-1">
                  <span>Vehicle #</span>
                  ${this.getCarSortIcon('car_number')}
                </div>
              </th>
              <th onclick="CarLoading.toggleCarSort('driver_name')" class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-between gap-1">
                  <span>Driver</span>
                  ${this.getCarSortIcon('driver_name')}
                </div>
              </th>
              <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 text-amber-950 font-black">Phone</th>
              <th onclick="CarLoading.toggleCarSort('deliveries')" class="bg-amber-100 py-2.5 px-3 text-center border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-center gap-1">
                  <span>Trips</span>
                  ${this.getCarSortIcon('deliveries')}
                </div>
              </th>
              <th onclick="CarLoading.toggleCarSort('loaded_cartons')" class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-end gap-1">
                  <span>Loaded Stock</span>
                  ${this.getCarSortIcon('loaded_cartons')}
                </div>
              </th>
              <th onclick="CarLoading.toggleCarSort('loaded_value')" class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-end gap-1">
                  <span>Stock Value</span>
                  ${this.getCarSortIcon('loaded_value')}
                </div>
              </th>
              <th class="bg-amber-100 py-2.5 px-3 text-right w-36 text-amber-950 font-black">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
            ${filteredCars.length === 0 ? `
              <tr>
                <td colspan="8" class="p-8 text-center text-slate-400">
                  <p class="text-xs font-bold text-slate-500">No vehicles match "${this.searchQuery}"</p>
                  <button onclick="CarLoading.clearSearch()" class="text-xs text-blue-600 font-bold mt-1.5 underline cursor-pointer">Clear Search</button>
                </td>
              </tr>
            ` : filteredCars.map((c, idx) => {
                const inv = this.carInventories[c.id] || [];
                const loadedCartonsList = inv.filter(it => (it.cartons_loaded || 0) > 0);
                const loaded = c.total_loaded_cartons || 0;
                const carCtns = c.total_loaded_ctns !== undefined ? c.total_loaded_ctns : loadedCartonsList.filter(it => (it.package_type || 'carton').toLowerCase() !== 'shoper').reduce((sum, it) => sum + (it.cartons_loaded || 0), 0);
                const carShopers = c.total_loaded_shopers !== undefined ? c.total_loaded_shopers : loadedCartonsList.filter(it => (it.package_type || '').toLowerCase() === 'shoper').reduce((sum, it) => sum + (it.cartons_loaded || 0), 0);
                const totalUnits = carCtns + carShopers;
                const loadedValue = loadedCartonsList.reduce((sum, it) => sum + (it.loaded_value || 0), 0);
                const isExpanded = this.expandedCarIds && this.expandedCarIds.has(c.id);

                return `
                  <tr class="${isExpanded ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'} transition-colors">
                    <td class="py-2 px-2 text-center text-slate-600 font-bold border-r border-slate-200 text-xs">${idx + 1}</td>
                    <td class="py-2 px-3 border-r border-slate-200">
                      <div class="flex items-center gap-2">
                        <div class="w-7 h-7 rounded-lg ${loaded > 0 ? 'bg-blue-100 text-blue-700 border border-blue-200' : 'bg-slate-100 text-slate-500 border border-slate-200'} flex items-center justify-center font-black shrink-0">
                          <i data-lucide="truck" class="w-3.5 h-3.5"></i>
                        </div>
                        <div>
                          <div class="font-black text-slate-900 text-xs">${c.car_number}</div>
                        </div>
                      </div>
                    </td>
                    <td class="py-2 px-3 border-r border-slate-200">
                      <div class="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                        <i data-lucide="user" class="w-3.5 h-3.5 text-slate-500"></i> ${c.driver_name}
                      </div>
                    </td>
                    <td class="py-2 px-3 border-r border-slate-200 font-mono text-xs font-bold text-slate-600">
                      ${c.phone ? (window.app && app.formatPhone ? app.formatPhone(c.phone) : c.phone) : '<span class="text-slate-300">-</span>'}
                    </td>
                    <td class="py-2 px-3 text-center border-r border-slate-200">
                      <span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px] font-black border border-slate-200">
                        ${c.total_deliveries_count || 0} deliveries
                      </span>
                    </td>
                    <td class="py-2 px-3 text-right border-r border-slate-200">
                      ${carCtns > 0 && carShopers > 0 ? `
                        <div class="flex flex-col items-end leading-tight">
                          <span class="text-sm font-black text-blue-700 tabular-nums">${totalUnits} units</span>
                          <span class="text-[10px] font-bold text-slate-500 tabular-nums">${carCtns} ctns, ${carShopers} shopers</span>
                        </div>
                      ` : (carShopers > 0 ? `
                        <span class="text-sm font-black text-blue-700 tabular-nums">${carShopers}</span>
                        <span class="text-xs font-black text-slate-700 ml-1 inline-block">shopers</span>
                      ` : (carCtns > 0 ? `
                        <span class="text-sm font-black text-blue-700 tabular-nums">${carCtns}</span>
                        <span class="text-xs font-black text-slate-700 ml-1 inline-block">ctns</span>
                      ` : `
                        <span class="text-sm font-black text-slate-500 tabular-nums">0</span>
                        <span class="text-xs font-bold text-slate-500 ml-1 inline-block">units</span>
                      `))}
                    </td>
                    <td class="py-2 px-3 text-right border-r border-slate-200 font-mono font-black ${loadedValue > 0 ? 'text-emerald-700' : 'text-slate-500'} tabular-nums">
                      Rs. ${Math.round(loadedValue).toLocaleString()}
                    </td>
                    <td class="py-2 px-3 text-right">
                      <div class="flex items-center justify-end gap-1.5">
                        <button onclick="CarLoading.toggleCarExpand(${c.id})" class="px-2 py-1 rounded-lg ${isExpanded ? 'bg-blue-600 text-white' : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80'} text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 shadow-2xs" title="${isExpanded ? 'Hide Loaded Stock' : 'View Loaded Stock'}">
                          <i data-lucide="${isExpanded ? 'chevron-up' : 'package'}" class="w-3.5 h-3.5"></i>
                          <span>${isExpanded ? 'Close' : 'View Stock'}</span>
                        </button>
                        <button onclick="CarLoading.startLoadingForCar(${c.id})" class="w-7 h-7 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="Load Stock into this Car">
                          <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                        </button>
                        <button onclick="CarLoading.printCarStockSheet(${c.id})" class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="Print Vehicle Stock Sheet">
                          <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                        </button>
                      </div>
                    </td>
                  </tr>

                  ${isExpanded ? `
                    <tr class="bg-blue-50/20 border-b-2 border-blue-200">
                      <td colspan="7" class="p-4 pl-10 bg-gradient-to-b from-blue-50/30 to-slate-50/50">
                        <div class="bg-white rounded-xl border border-blue-200/80 shadow-xs p-4 space-y-3">
                          <div class="flex items-center justify-between pb-2.5 border-b border-slate-100">
                            <div class="flex items-center gap-2">
                              <span class="w-6 h-6 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center"><i data-lucide="package" class="w-3.5 h-3.5"></i></span>
                              <h4 class="font-black text-xs text-slate-900 uppercase tracking-wider">Loaded Items in ${c.car_number}</h4>
                              <span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-[10px]">${loadedCartonsList.length} items (${carCtns > 0 && carShopers > 0 ? `${carCtns} ctns, ${carShopers} shopers` : (carShopers > 0 ? `${carShopers} shopers` : `${carCtns} ctns`)})</span>
                            </div>
                            <div class="flex items-center gap-2">
                              ${(() => {
                                const selSet = this.selectedUnloadItems && this.selectedUnloadItems[c.id];
                                const selCount = selSet ? selSet.size : 0;
                                return selCount > 0 ? `
                                  <button type="button" onclick="CarLoading.unloadSelectedItems(${c.id})"
                                          class="px-3 py-1 bg-rose-600 hover:bg-rose-500 text-white font-black text-xs rounded-lg transition-all flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95">
                                    <i data-lucide="package-minus" class="w-3.5 h-3.5"></i> Unload Selected (${selCount})
                                  </button>
                                ` : '';
                              })()}
                              <button onclick="CarLoading.startLoadingForCar(${c.id})" class="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-lg transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer">
                                <i data-lucide="plus" class="w-3.5 h-3.5"></i> Load More Cartons
                              </button>
                              <button onclick="CarLoading.printCarStockSheet(${c.id})" class="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg transition-all flex items-center gap-1.5 border border-slate-200 cursor-pointer" title="Print Stock Sheet">
                                <i data-lucide="printer" class="w-3.5 h-3.5"></i> Print Stock Sheet
                              </button>
                            </div>
                          </div>

                          ${loadedCartonsList.length === 0 ? `
                            <div class="py-6 text-center text-slate-400">
                              <p class="text-xs font-bold text-slate-500">This vehicle is currently empty (0 items loaded).</p>
                              <button onclick="CarLoading.startLoadingForCar(${c.id})" class="text-xs text-blue-600 font-bold mt-1 underline cursor-pointer">+ Click here to load stock into this vehicle</button>
                            </div>
                          ` : `
                            <table class="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden">
                              <thead class="bg-slate-50 text-[10px] font-black uppercase text-slate-500 border-b border-slate-200">
                                <tr>
                                  <th class="py-2 px-2 text-center w-9 border-r border-slate-200">
                                    <input type="checkbox"
                                           ${loadedCartonsList.length > 0 && this.selectedUnloadItems[c.id] && loadedCartonsList.every(x => this.selectedUnloadItems[c.id].has(Number(x.carton_id))) ? 'checked' : ''}
                                           onchange="CarLoading.toggleSelectAllUnload(${c.id}, this.checked)"
                                           class="w-3.5 h-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                                           title="Select All to Unload">
                                  </th>
                                  <th class="py-2 px-2 text-center w-10 border-r border-slate-200 text-slate-600 font-black">#</th>
                                  <th class="py-2 px-3 border-r border-slate-200">Item</th>
                                  <th class="py-2 px-3 text-center border-r border-slate-200">Pack Size</th>
                                  <th class="py-2 px-3 text-right border-r border-slate-200">Loaded</th>
                                  <th class="py-2 px-3 text-right border-r border-slate-200">Rate</th>
                                  <th class="py-2 px-3 text-right border-r border-slate-200">Total</th>
                                  <th class="py-2 px-2 text-center w-28">Action</th>
                                </tr>
                              </thead>
                              <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
                                ${loadedCartonsList.map((it, itIdx) => {
                                  const isShoper = it.package_type === 'shoper';
                                  const unitAbbr = isShoper ? 'shoper' : 'ctn';
                                  const unitsAbbr = isShoper ? 'shopers' : 'ctns';
                                  const isChecked = this.selectedUnloadItems[c.id] && this.selectedUnloadItems[c.id].has(Number(it.carton_id));
                                  return `
                                  <tr class="${isChecked ? 'bg-rose-50/50' : 'hover:bg-slate-50'}">
                                    <td class="py-1.5 px-2 text-center border-r border-slate-200">
                                      <input type="checkbox" ${isChecked ? 'checked' : ''}
                                             onchange="CarLoading.toggleUnloadItemSelection(${c.id}, ${it.carton_id}, this.checked)"
                                             class="w-3.5 h-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer">
                                    </td>
                                    <td class="py-1.5 px-2 text-center text-slate-600 font-bold border-r border-slate-200 text-xs">${itIdx + 1}</td>
                                    <td class="py-1.5 px-3 border-r border-slate-200 font-bold text-slate-900">
                                      <div class="flex items-center gap-1.5">
                                        <span>${it.carton_name}</span>
                                        <span class="px-1.5 py-0.5 rounded ${isShoper ? 'bg-sky-50 text-sky-800 border-sky-300' : 'bg-purple-50 text-purple-800 border-purple-200'} border text-[9px] font-black uppercase">${isShoper ? 'Shoper' : 'Carton'}</span>
                                      </div>
                                    </td>
                                    <td class="py-1.5 px-3 text-center border-r border-slate-200">
                                      <span class="px-2 py-0.5 rounded-md ${isShoper ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-purple-50 text-purple-700 border-purple-200'} font-mono text-[10px] font-bold border">${it.pieces_per_carton || 20} pcs/${unitAbbr}</span>
                                    </td>
                                    <td class="py-1.5 px-3 text-right border-r border-slate-200 font-black text-blue-700 tabular-nums">
                                      ${it.cartons_loaded} <span class="text-[11px] font-bold text-slate-500">${unitsAbbr}</span>
                                    </td>
                                    <td class="py-1.5 px-3 text-right border-r border-slate-200 font-mono font-bold text-slate-700 tabular-nums">
                                      Rs. ${(it.carton_sale_price || 0).toLocaleString()}
                                    </td>
                                    <td class="py-1.5 px-3 text-right border-r border-slate-200 font-black text-emerald-700 tabular-nums">
                                      Rs. ${Math.round(it.loaded_value || 0).toLocaleString()}
                                    </td>
                                    <td class="py-1.5 px-2 text-center">
                                      <button type="button" onclick="CarLoading.openUnloadModal(${it.carton_id}, ${c.id})"
                                              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition-all cursor-pointer active:scale-95 shadow-2xs"
                                              title="Unload / Move back to Factory Stock">
                                        <i data-lucide="package-minus" class="w-3.5 h-3.5 text-rose-600"></i>
                                        <span>To Stock</span>
                                      </button>
                                    </td>
                                  </tr>
                                `;
                                }).join('')}
                              </tbody>
                              <tfoot class="bg-slate-100 font-black text-xs text-slate-900 border-t border-slate-200">
                                <tr>
                                  <td class="py-2 px-2 text-center text-slate-500 font-bold border-r border-slate-200"></td>
                                  <td class="py-2 px-2 text-center text-slate-500 font-bold border-r border-slate-200">-</td>
                                  <td class="py-2 px-3 border-r border-slate-200 text-slate-800 uppercase">Subtotal Inside Car</td>
                                  <td class="py-2 px-3 text-center border-r border-slate-200 text-slate-500 font-bold">-</td>
                                  <td class="py-2 px-3 text-right border-r border-slate-200 text-blue-700 font-black tabular-nums">
                                    ${carCtns > 0 && carShopers > 0 ? `${totalUnits} units <span class="text-[10px] font-bold text-slate-500">(${carCtns} ctns, ${carShopers} shopers)</span>` : (carShopers > 0 ? `${carShopers} shopers` : `${carCtns} ctns`)}
                                  </td>
                                  <td class="py-2 px-3 text-right border-r border-slate-200 text-slate-500 font-bold">-</td>
                                  <td class="py-2 px-3 text-right border-r border-slate-200 text-emerald-700 tabular-nums">Rs. ${Math.round(loadedValue).toLocaleString()}</td>
                                  <td class="py-2 px-2 text-center text-slate-500 font-bold">-</td>
                                </tr>
                              </tfoot>
                            </table>
                          `}
                        </div>
                      </td>
                    </tr>
                  ` : ''}
                `;
              }).join('')
            }
          </tbody>
          <tfoot class="bg-slate-100/95 border-t-2 border-slate-300 font-black text-xs text-slate-900 sticky bottom-0 z-10 shadow-sm">
            <tr class="bg-slate-100 border-t-2 border-slate-300">
              <td class="py-2.5 px-2 text-center text-slate-500 font-bold border-r border-slate-300">-</td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-left">
                <div class="flex items-center gap-1.5 font-black text-slate-900 text-xs uppercase tracking-wider">
                  <span class="w-2 h-2 rounded-full bg-blue-600"></span>
                  TOTAL: ${filteredCars.length} VEHICLES
                </div>
              </td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-center text-slate-500 font-bold">-</td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-center text-slate-500 font-bold">-</td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-center font-black text-slate-900 tabular-nums">
                ${totalDeliveriesAll.toLocaleString()} deliveries
              </td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-right font-black text-blue-700 text-sm tabular-nums">
                ${totalAllCtns > 0 && totalAllShopers > 0 ? `${(totalAllCtns + totalAllShopers).toLocaleString()} units <span class="text-[10px] font-bold text-slate-500">(${totalAllCtns} ctns, ${totalAllShopers} shopers)</span>` : (totalAllShopers > 0 ? `${totalAllShopers} shopers` : `${totalAllCtns} ctns`)}
              </td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-right font-black text-emerald-800 text-sm tabular-nums">
                Rs. ${Math.round(grandTotalValue).toLocaleString()}
              </td>
              <td class="py-2.5 px-3 text-right text-slate-500 font-bold">-</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  },

  toggleCarExpand(carId) {
    if (!this.expandedCarIds) this.expandedCarIds = new Set();
    if (this.expandedCarIds.has(carId)) {
      this.expandedCarIds.delete(carId);
    } else {
      this.expandedCarIds.add(carId);
    }
    this.renderUI();
  },

  toggleCarSort(field) {
    if (this.sortField === field) {
      this.sortOrder = this.sortOrder === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortField = field;
      this.sortOrder = ['loaded_cartons', 'loaded_value', 'deliveries'].includes(field) ? 'desc' : 'asc';
    }
    this.renderUI();
  },

  getCarSortIcon(field) {
    if (this.sortField !== field) {
      return `<i data-lucide="arrow-up-down" class="w-3 h-3 text-amber-800/40 ml-1 inline-block"></i>`;
    }
    return this.sortOrder === 'asc'
      ? `<i data-lucide="arrow-up" class="w-3 h-3 text-amber-900 ml-1 inline-block"></i>`
      : `<i data-lucide="arrow-down" class="w-3 h-3 text-amber-900 ml-1 inline-block"></i>`;
  },

  async selectCar(carId) {
    this.selectedCarId = carId;
    this.toggleCarExpand(carId);
  },

  carInvSortField: 'carton_name',
  carInvSortOrder: 'asc',

  toggleCarInvSort(field) {
    if (this.carInvSortField === field) {
      this.carInvSortOrder = this.carInvSortOrder === 'asc' ? 'desc' : 'asc';
    } else {
      this.carInvSortField = field;
      this.carInvSortOrder = ['cartons_loaded', 'loaded_value', 'carton_sale_price'].includes(field) ? 'desc' : 'asc';
    }
    this.loadSelectedCarInventory();
  },

  getCarInvSortIcon(field) {
    if (this.carInvSortField !== field) {
      return `<i data-lucide="arrow-up-down" class="w-3 h-3 text-slate-300 ml-1 inline-block"></i>`;
    }
    return this.carInvSortOrder === 'asc'
      ? `<i data-lucide="arrow-up" class="w-3 h-3 text-blue-600 ml-1 inline-block"></i>`
      : `<i data-lucide="arrow-down" class="w-3 h-3 text-blue-600 ml-1 inline-block"></i>`;
  },

  async loadSelectedCarInventory() {
    const target = document.getElementById('car-inventory-breakdown');
    if (!target) return;

    if (!this.selectedCarId) {
      target.innerHTML = `
        <div class="h-full min-h-[360px] flex flex-col items-center justify-center p-8 text-center my-auto">
          <div class="w-16 h-16 rounded-2xl bg-blue-50 text-blue-500 border border-blue-100 flex items-center justify-center mb-3 shadow-2xs">
            <i data-lucide="truck" class="w-8 h-8 text-blue-600"></i>
          </div>
          <h4 class="text-base font-black text-slate-800 tracking-tight">Click on a car to view</h4>
          <p class="text-xs text-slate-400 font-medium max-w-sm mt-1 leading-relaxed">
            Select any vehicle from the list on the left to view loaded cartons, driver details, and inventory value.
          </p>
        </div>
      `;
      if (window.lucide) lucide.createIcons({ root: target });
      return;
    }

    const car = this.cars.find(c => c.id === this.selectedCarId);
    if (!car) return;

    const inv = await window.api.getCarInventory(car.id) || [];
    let loadedItems = inv.filter(it => (it.cartons_loaded || 0) > 0);
    const totalCartons = loadedItems.reduce((sum, it) => sum + it.cartons_loaded, 0);
    const totalLoadedValue = loadedItems.reduce((sum, it) => sum + (it.loaded_value || 0), 0);

    const csf = this.carInvSortField || 'carton_name';
    const cso = this.carInvSortOrder === 'desc' ? -1 : 1;
    loadedItems.sort((a, b) => {
      if (csf === 'carton_name') return cso * (a.carton_name || '').localeCompare(b.carton_name || '');
      if (csf === 'pieces_per_carton') return cso * ((a.pieces_per_carton || 0) - (b.pieces_per_carton || 0));
      if (csf === 'cartons_loaded') return cso * ((a.cartons_loaded || 0) - (b.cartons_loaded || 0));
      if (csf === 'carton_sale_price') return cso * ((a.carton_sale_price || 0) - (b.carton_sale_price || 0));
      if (csf === 'loaded_value') return cso * ((a.loaded_value || 0) - (b.loaded_value || 0));
      return cso * (a.carton_name || '').localeCompare(b.carton_name || '');
    });

    target.innerHTML = `
      <div class="flex items-start justify-between pb-4 border-b border-slate-200">
        <div>
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-900 font-mono text-[10px] font-black">CAR INVENTORY</span>
            <h3 class="text-lg font-black text-slate-900">${car.car_number}</h3>
          </div>
          <p class="text-xs text-slate-500 font-bold mt-1">Driver: ${car.driver_name} • Phone: ${car.phone ? (window.app && app.formatPhone ? app.formatPhone(car.phone) : car.phone) : 'N/A'}</p>
        </div>
        <div class="flex items-center gap-2">
          <button onclick="CarLoading.startLoadingForCar(${car.id})" class="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer">
            <i data-lucide="plus" class="w-4 h-4"></i> Load Stock
          </button>
          <button onclick="CarLoading.printCarStockSheet(${car.id})" class="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-all cursor-pointer" title="Print Car Stock Sheet">
            <i data-lucide="printer" class="w-4 h-4"></i>
          </button>
        </div>
      </div>

      <div class="my-4 grid grid-cols-2 gap-3">
        <div class="p-3 bg-blue-50/70 border border-blue-200 rounded-xl">
          <span class="text-[10px] font-black uppercase text-blue-900 tracking-wider block">Total Stock in Car</span>
          <span class="text-xl font-black text-blue-700 tabular-nums">
            ${(() => {
              const carCtns = loadedItems.filter(it => (it.package_type || '').toLowerCase() !== 'shoper' && !(it.carton_name && it.carton_name.toLowerCase().includes('shoper'))).reduce((sum, it) => sum + (it.cartons_loaded || 0), 0);
              const carShopers = loadedItems.filter(it => (it.package_type || '').toLowerCase() === 'shoper' || (it.carton_name && it.carton_name.toLowerCase().includes('shoper'))).reduce((sum, it) => sum + (it.cartons_loaded || 0), 0);
              if (carCtns > 0 && carShopers > 0) {
                return `${carCtns + carShopers} <span class="text-xs font-bold text-slate-500">(${carCtns} ctns, ${carShopers} shopers)</span>`;
              } else if (carShopers > 0) {
                return `${carShopers} <span class="text-xs font-bold text-slate-500">shopers</span>`;
              } else {
                return `${carCtns} <span class="text-xs font-bold text-slate-500">cartons</span>`;
              }
            })()}
          </span>
        </div>
        <div class="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl">
          <span class="text-[10px] font-black uppercase text-emerald-900 tracking-wider block">Estimated Stock Value</span>
          <span class="text-xl font-black text-emerald-700 tabular-nums">Rs. ${Math.round(totalLoadedValue).toLocaleString()}</span>
        </div>
      </div>

      <h4 class="text-xs font-black uppercase text-slate-500 tracking-wider mb-2">Cartons Currently Loaded Inside This Car</h4>
      
      ${loadedItems.length === 0 ? `
        <div class="p-8 text-center text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
          <p class="font-bold text-xs text-slate-500">This vehicle is currently empty.</p>
          <p class="text-[11px] text-slate-400 mt-0.5">Click "Load Stock" to add cartons from factory stock into this car.</p>
        </div>
      ` : `
        <div class="border border-slate-200 rounded-2xl overflow-hidden">
          <table class="w-full text-left text-xs border-collapse border border-slate-200">
            <thead class="bg-slate-50 text-[10px] font-black uppercase text-slate-500">
              <tr>
                <th onclick="CarLoading.toggleCarInvSort('carton_name')" class="py-2 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-100 select-none transition-colors">
                  <div class="flex items-center justify-between gap-1">
                    <span>Item</span>
                    ${this.getCarInvSortIcon('carton_name')}
                  </div>
                </th>
                <th onclick="CarLoading.toggleCarInvSort('pieces_per_carton')" class="py-2 px-3 text-center border-r border-slate-200 cursor-pointer hover:bg-slate-100 select-none transition-colors">
                  <div class="flex items-center justify-center gap-1">
                    <span>Pack Size</span>
                    ${this.getCarInvSortIcon('pieces_per_carton')}
                  </div>
                </th>
                <th onclick="CarLoading.toggleCarInvSort('cartons_loaded')" class="py-2 px-3 text-right border-r border-slate-200 cursor-pointer hover:bg-slate-100 select-none transition-colors">
                  <div class="flex items-center justify-end gap-1">
                    <span>Loaded</span>
                    ${this.getCarInvSortIcon('cartons_loaded')}
                  </div>
                </th>
                <th onclick="CarLoading.toggleCarInvSort('carton_sale_price')" class="py-2 px-3 text-right border-r border-slate-200 cursor-pointer hover:bg-slate-100 select-none transition-colors">
                  <div class="flex items-center justify-end gap-1">
                    <span>Rate</span>
                    ${this.getCarInvSortIcon('carton_sale_price')}
                  </div>
                </th>
                <th onclick="CarLoading.toggleCarInvSort('loaded_value')" class="py-2 px-3 text-right border-r border-slate-200 cursor-pointer hover:bg-slate-100 select-none transition-colors">
                  <div class="flex items-center justify-end gap-1">
                    <span>Total</span>
                    ${this.getCarInvSortIcon('loaded_value')}
                  </div>
                </th>
                <th class="py-2 px-2 text-center w-14">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
              ${loadedItems.map(it => {
                const isShoper = (it.package_type || '').toLowerCase() === 'shoper' || (it.carton_name && it.carton_name.toLowerCase().includes('shoper'));
                const unitAbbr = isShoper ? 'shopers' : 'ctns';
                const packUnit = isShoper ? 'pcs/shoper' : 'pcs/ctn';
                return `
                <tr class="hover:bg-slate-50">
                  <td class="py-1.5 px-3 font-black text-slate-900 text-xs border-r border-slate-200">
                    <div class="flex items-center gap-1.5">
                      <span>${it.carton_name}</span>
                      <span class="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${isShoper ? 'bg-sky-100 text-sky-800 border border-sky-200' : 'bg-purple-100 text-purple-800 border border-purple-200'}">
                        ${isShoper ? 'Shoper' : 'Carton'}
                      </span>
                    </div>
                  </td>
                  <td class="py-1.5 px-3 text-center font-mono text-[10px] text-slate-500 border-r border-slate-200">${it.pieces_per_carton} ${packUnit}</td>
                  <td class="py-1.5 px-3 text-right font-black text-blue-700 text-xs tabular-nums border-r border-slate-200">${it.cartons_loaded} ${unitAbbr}</td>
                  <td class="py-1.5 px-3 text-right font-mono text-slate-600 text-xs tabular-nums border-r border-slate-200">Rs. ${it.carton_sale_price}</td>
                  <td class="py-1.5 px-3 text-right font-black text-emerald-700 text-xs tabular-nums border-r border-slate-200">Rs. ${Math.round(it.loaded_value).toLocaleString()}</td>
                  <td class="py-1.5 px-2 text-center">
                    <button type="button" onclick="CarLoading.openUnloadModal(${it.carton_id})"
                            class="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/70 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs mx-auto"
                            title="Remove from car & move back to factory stock">
                      <i data-lucide="package-minus" class="w-3.5 h-3.5"></i>
                    </button>
                  </td>
                </tr>
              `;
              }).join('')}
            </tbody>
            <tfoot class="bg-slate-100/95 border-t-2 border-slate-300 font-black text-xs text-slate-900 sticky bottom-0 z-10 shadow-sm">
              <tr class="bg-slate-100 border-t-2 border-slate-300">
                <td class="py-2.5 px-3 border-r border-slate-300 text-left">
                  <div class="flex items-center gap-1.5 font-black text-slate-900 text-xs uppercase tracking-wider">
                    <span class="text-blue-700 font-black">TOTAL:</span>
                    <span>${loadedItems.length} ${loadedItems.length === 1 ? 'Product' : 'Products'}</span>
                  </div>
                </td>
                <td class="py-2.5 px-3 border-r border-slate-300 text-center text-slate-400 font-bold">-</td>
                <td class="py-2.5 px-3 border-r border-slate-300 text-right font-black text-blue-700 text-sm tabular-nums">
                  ${(() => {
                    const carCtns = loadedItems.filter(it => (it.package_type || '').toLowerCase() !== 'shoper' && !(it.carton_name && it.carton_name.toLowerCase().includes('shoper'))).reduce((sum, it) => sum + (it.cartons_loaded || 0), 0);
                    const carShopers = loadedItems.filter(it => (it.package_type || '').toLowerCase() === 'shoper' || (it.carton_name && it.carton_name.toLowerCase().includes('shoper'))).reduce((sum, it) => sum + (it.cartons_loaded || 0), 0);
                    if (carCtns > 0 && carShopers > 0) {
                      return `${carCtns + carShopers} units <span class="text-[10px] font-bold text-slate-500">(${carCtns} ctns, ${carShopers} shopers)</span>`;
                    } else if (carShopers > 0) {
                      return `${carShopers} <span class="text-xs font-black text-slate-700 ml-1 inline-block">shopers</span>`;
                    } else {
                      return `${carCtns} <span class="text-xs font-black text-slate-700 ml-1 inline-block">ctns</span>`;
                    }
                  })()}
                </td>
                <td class="py-2.5 px-3 border-r border-slate-300 text-right font-mono font-bold text-slate-400 text-xs">-</td>
                <td class="py-2.5 px-3 border-r border-slate-300 text-right font-black text-emerald-800 text-sm tabular-nums bg-blue-50/70">
                  Rs. ${Math.round(loadedItems.reduce((sum, it) => sum + (Number(it.loaded_value) || 0), 0)).toLocaleString()}
                </td>
                <td class="py-2.5 px-3 text-center text-slate-400 font-bold text-xs">-</td>
              </tr>
            </tfoot>
          </table>
        </div>
      `}
    `;

    if (window.lucide) lucide.createIcons({ root: target });
  },

  renderDispatchView() {
    const isEditing = Boolean(this.editingBatch);
    const activeCar = this.cars.find(c => c.id === this.selectedCarId) || this.cars[0];
    const dateVal = isEditing
      ? (this.editingDate || new Date().toISOString().split('T')[0])
      : new Date().toISOString().split('T')[0];
    const notesVal = isEditing ? (this.editingNotes || '') : '';

    return `
      <div class="p-3 md:p-4 flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden w-full">
        <!-- Compact Dispatch Form Header -->
        <div class="shrink-0 p-2.5 px-3.5 bg-gradient-to-r from-blue-50 to-slate-50 border border-blue-200 rounded-xl flex flex-col lg:flex-row justify-between items-start lg:items-center gap-2.5">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="text-[10px] font-black uppercase tracking-wider ${isEditing ? 'text-amber-900 bg-amber-100 border border-amber-300/60' : 'text-blue-800 bg-blue-100'} px-2 py-0.5 rounded-md shrink-0">${isEditing ? 'EDIT LOADING SLIP' : 'CAR LOADING'}</span>
              <h3 class="text-sm font-black text-slate-900 truncate">${isEditing ? `Update Items on ${this.editingBatch.dispatch_no}` : 'Load Cartons into Car'}</h3>
            </div>
            <p class="text-[11px] text-slate-500 font-medium mt-0.5">Cartons are deducted from factory freezer and synced with vehicle inventory.</p>
          </div>
          <div class="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
            <div class="flex-1 sm:flex-initial min-w-[190px]">
              <input type="text" id="dsp-notes" value="${notesVal.replace(/"/g, '&quot;')}" placeholder="Gatepass remarks / notes..."
                     class="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500 shadow-2xs">
            </div>
            <div>
              <select id="dsp-car-select" onchange="CarLoading.onDispatchCarChange(this.value)"
                      class="px-3 py-1.5 bg-white border-2 border-blue-400 rounded-xl text-xs font-black text-slate-900 outline-none focus:ring-2 focus:ring-blue-100 shadow-sm">
                ${this.cars.map(c => {
                  const ctns = c.total_loaded_ctns !== undefined ? c.total_loaded_ctns : (c.total_loaded_cartons || 0);
                  const shopers = c.total_loaded_shopers || 0;
                  const stockText = (shopers > 0 && ctns > 0) ? `${ctns} ctns, ${shopers} shopers` : (shopers > 0 ? `${shopers} shopers` : `${ctns} ctns`);
                  return `
                  <option value="${c.id}" ${activeCar && c.id === activeCar.id ? 'selected' : ''}>
                    ${c.car_number} (${c.driver_name} - currently has ${stockText})
                  </option>
                `}).join('')}
              </select>
            </div>
          </div>
        </div>

        <!-- Table of Carton Products to Load -->
        <div class="flex-1 min-h-0 border border-slate-200 rounded-xl overflow-hidden shadow-2xs bg-white flex flex-col">
          <div class="shrink-0 px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <div>
              <h4 class="font-black text-xs text-slate-900">Select Cartons to Load</h4>
              <p class="text-[10.5px] text-slate-400 font-medium">Scan carton barcode or enter quantity to load (set 0 to remove an item)</p>
            </div>
            <div class="flex items-center gap-2.5 flex-wrap">
              <!-- Barcode scan input -->
              <div class="relative min-w-[190px]">
                <i data-lucide="scan-barcode" class="w-3.5 h-3.5 text-blue-500 absolute left-2.5 top-1/2 -translate-y-1/2"></i>
                <input type="text" id="dsp-barcode-scan"
                       onkeydown="if(event.key==='Enter'){event.preventDefault(); CarLoading.handleBarcodeScan(this.value); this.value='';}"
                       placeholder="Scan carton barcode..."
                       class="pl-8 pr-3 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 outline-none focus:border-blue-500 shadow-2xs">
              </div>
              <div class="text-right">
                <span class="text-xs font-bold text-slate-500">Loading Date:</span>
                <input type="date" id="dsp-date" value="${dateVal}" class="ml-1 px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800 outline-none">
              </div>
            </div>
          </div>

          <div class="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
            <table class="w-full text-left text-xs border-collapse">
              <thead class="bg-slate-100 text-[10px] font-black uppercase text-slate-500 border-b border-slate-200 sticky top-0 z-10">
                <tr>
                  <th class="py-2 px-3 border-r border-slate-200">Item</th>
                  <th class="py-2 px-3 text-center border-r border-slate-200">Pack Size</th>
                  <th class="py-2 px-3 text-right border-r border-slate-200">In Car</th>
                  <th class="py-2 px-3 text-right border-r border-slate-200">Stock</th>
                  <th class="py-2 px-3 text-right w-44 border-r border-slate-200">To Load</th>
                  <th class="py-2 px-3 text-right">Car After</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 font-semibold text-slate-700" id="dsp-table-body">
                <!-- Injected by loadDispatchTable -->
              </tbody>
              <tfoot class="bg-slate-100/95 border-t-2 border-slate-300 font-black text-xs text-slate-900 sticky bottom-0 z-10 shadow-sm" id="dsp-table-foot">
                <tr class="bg-slate-100 border-t-2 border-slate-300">
                  <td class="py-2 px-3 border-r border-slate-300 text-left">
                    <div class="flex items-center gap-1.5 font-black text-slate-900 text-xs uppercase tracking-wider">
                      <span class="text-blue-700 font-black">TOTAL:</span>
                      <span id="dsp-foot-items">0 Items</span>
                    </div>
                  </td>
                  <td class="py-2 px-3 border-r border-slate-300 text-center text-slate-400 font-bold">-</td>
                  <td class="py-2 px-3 border-r border-slate-300 text-right font-black text-blue-700 text-sm tabular-nums" id="dsp-foot-already">
                    0 ctns
                  </td>
                  <td class="py-2 px-3 border-r border-slate-300 text-right font-black text-purple-800 text-sm tabular-nums" id="dsp-foot-warehouse">
                    0 ctns
                  </td>
                  <td class="py-2 px-3 border-r border-slate-300 text-right font-black text-blue-700 text-sm tabular-nums bg-blue-50/70" id="dsp-foot-loading">
                    0 ctns
                  </td>
                  <td class="py-2 px-3 text-right font-black text-slate-900 text-sm tabular-nums" id="dsp-foot-after">
                    0 ctns
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <!-- Sticky Action Footer -->
          <div class="shrink-0 px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-2 z-20">
            <div class="text-xs font-black text-slate-700" id="dsp-summary-text">
              Total Cartons Being Loaded: <span class="text-blue-600 text-sm" id="dsp-total-load-count">0</span>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" onclick="${isEditing ? 'CarLoading.cancelEditLoading()' : "CarLoading.dispatchItems = {}; CarLoading.switchTab('cars')"}" class="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-100 cursor-pointer">Cancel</button>
              <button type="button" id="dsp-submit-btn" onclick="CarLoading.submitDispatch()" class="px-5 py-2 ${isEditing ? 'bg-amber-600 hover:bg-amber-500' : 'bg-blue-600 hover:bg-blue-500'} active:scale-95 text-white rounded-xl text-xs font-black shadow-md transition-all flex items-center gap-2 cursor-pointer">
                <i data-lucide="check-circle" class="w-4 h-4"></i> ${isEditing ? 'Update Loading Slip & Print' : 'Confirm Loading & Print Sheet'}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  async onDispatchCarChange(carId) {
    this.selectedCarId = Number(carId);
    if (!this.editingBatch) {
      this.dispatchItems = {};
    }
    await this.renderDispatchRows();
  },

  async renderDispatchRows() {
    const tbody = document.getElementById('dsp-table-body');
    if (!tbody) return;

    if (!this.cartons || this.cartons.length === 0) {
      this.cartons = await window.api.getPackedCartons() || [];
    }
    if (!this.cars || this.cars.length === 0) {
      this.cars = await window.api.getCars() || [];
    }

    const selectEl = document.getElementById('dsp-car-select');
    const carId = Number(selectEl?.value) || this.selectedCarId || this.cars[0]?.id;
    if (!carId) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-slate-400">Please register or select a delivery vehicle.</td></tr>`;
      return;
    }

    const inv = await window.api.getCarInventory(carId) || [];
    const invMap = {};
    inv.forEach(i => invMap[i.carton_id] = i.cartons_loaded || 0);

    const isEditingSameCar = Boolean(this.editingBatch && Number(this.editingBatch.car_id) === Number(carId));
    const origMap = {};
    if (isEditingSameCar && Array.isArray(this.editingBatch.items)) {
      this.editingBatch.items.forEach(it => {
        origMap[it.carton_id] = (origMap[it.carton_id] || 0) + (Number(it.cartons_loaded) || 0);
      });
    }

    if (this.cartons.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-slate-400">No carton products registered in factory stock.</td></tr>`;
      return;
    }

    tbody.innerHTML = this.cartons.map(c => {
      const isShoper = c.package_type === 'shoper';
      const unitAbbr = isShoper ? 'shoper' : 'ctn';
      const unitsAbbr = isShoper ? 'shopers' : 'ctns';
      const rawInCar = invMap[c.id] || 0;
      const origQty = origMap[c.id] || 0;
      const inCar = isEditingSameCar ? Math.max(0, rawInCar - origQty) : rawInCar;
      const warehouse = c.factory_carton_stock || 0;
      const maxAllowed = warehouse + origQty;
      const curQty = this.dispatchItems?.[c.id] || '';

      return `
        <tr class="${Number(curQty) > 0 ? 'bg-blue-50/40' : 'hover:bg-slate-50'}">
          <td class="py-1.5 px-3 border-r border-slate-200">
            <div class="flex items-center gap-1.5">
              <span class="font-black text-slate-900 text-xs">${c.carton_name}</span>
              <span class="px-1.5 py-0.5 rounded ${isShoper ? 'bg-sky-50 text-sky-800 border-sky-300' : 'bg-purple-50 text-purple-800 border-purple-200'} border text-[9px] font-black uppercase">${isShoper ? 'Shoper' : 'Carton'}</span>
              ${origQty > 0 ? `<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[9px] font-black">On Slip: ${origQty}</span>` : ''}
            </div>
            <div class="text-[10px] text-slate-400 leading-tight">Rate: Rs. ${c.carton_sale_price}</div>
          </td>
          <td class="py-1.5 px-3 text-center font-mono text-[10px] text-slate-500 border-r border-slate-200">${c.pieces_per_carton} pcs/${unitAbbr}</td>
          <td class="py-1.5 px-3 text-right font-mono font-bold text-blue-600 text-xs tabular-nums border-r border-slate-200">${inCar} ${unitsAbbr}</td>
          <td class="py-1.5 px-3 text-right font-black ${warehouse > 0 ? (isShoper ? 'text-sky-700' : 'text-purple-700') : 'text-slate-400'} text-xs tabular-nums border-r border-slate-200">
            ${warehouse} ${unitsAbbr}
          </td>
          <td class="py-1.5 px-3 text-right border-r border-slate-200">
            <div class="flex items-center justify-end gap-1.5">
              <input type="number" min="0" max="${maxAllowed}" data-carton-id="${c.id}" data-in-car="${inCar}" data-warehouse="${maxAllowed}"
                     value="${curQty}" placeholder="0" oninput="CarLoading.onLoadQtyChange(this)"
                     class="dsp-qty-input w-20 px-2 py-1 bg-white border border-slate-300 rounded-lg text-center font-black text-xs text-slate-900 outline-none focus:border-blue-500 tabular-nums">
            </div>
          </td>
          <td class="py-1.5 px-3 text-right font-black text-slate-900 text-xs tabular-nums dsp-total-after" id="dsp-after-${c.id}">
            ${inCar + (Number(curQty) || 0)} ${unitsAbbr}
          </td>
        </tr>
      `;
    }).join('');

    const totalItems = this.cartons.length;
    const totalOrigOnSlip = Object.values(origMap).reduce((s, v) => s + v, 0);
    const totalAlreadyInCar = Math.max(0, this.cartons.reduce((sum, c) => sum + (invMap[c.id] || 0), 0) - totalOrigOnSlip);
    const totalWarehouseStock = this.cartons.reduce((sum, c) => sum + (c.factory_carton_stock || 0), 0);
    this._dispatchTotalAlready = totalAlreadyInCar;

    const footItems = document.getElementById('dsp-foot-items');
    if (footItems) footItems.textContent = `${totalItems} Items`;
    const footAlready = document.getElementById('dsp-foot-already');
    if (footAlready) footAlready.textContent = `${totalAlreadyInCar.toLocaleString()} ctns`;
    const footWarehouse = document.getElementById('dsp-foot-warehouse');
    if (footWarehouse) footWarehouse.textContent = `${totalWarehouseStock.toLocaleString()} ctns`;

    this.updateDispatchTotalCount();
  },

  onLoadQtyChange(input) {
    if (!this.dispatchItems) this.dispatchItems = {};
    const cartonId = input.dataset.cartonId;
    const inCar = Number(input.dataset.inCar) || 0;
    const warehouse = Number(input.dataset.warehouse) || 0;
    const qty = Number(input.value) || 0;
    if (qty > 0) {
      this.dispatchItems[cartonId] = qty;
    } else {
      delete this.dispatchItems[cartonId];
    }
    const afterEl = document.getElementById(`dsp-after-${cartonId}`);
    if (afterEl) {
      afterEl.textContent = `${inCar + qty} ctns`;
    }

    if (qty > warehouse) {
      input.classList.add('border-rose-500', 'bg-rose-50/70', 'text-rose-700');
      input.classList.remove('border-slate-300', 'text-slate-900');
      input.title = `Exceeds available factory stock (${warehouse} ctns)`;
    } else {
      input.classList.remove('border-rose-500', 'bg-rose-50/70', 'text-rose-700');
      input.classList.add('border-slate-300', 'text-slate-900');
      input.title = '';
    }

    this.updateDispatchTotalCount();
  },

  updateDispatchTotalCount() {
    let total = 0;
    document.querySelectorAll('.dsp-qty-input').forEach(inp => {
      total += Number(inp.value) || 0;
    });
    const countEl = document.getElementById('dsp-total-load-count');
    if (countEl) countEl.textContent = `${total} cartons`;

    const footLoading = document.getElementById('dsp-foot-loading');
    if (footLoading) footLoading.textContent = `${total.toLocaleString()} ctns`;

    const footAfter = document.getElementById('dsp-foot-after');
    if (footAfter) {
      const already = this._dispatchTotalAlready || 0;
      footAfter.textContent = `${(already + total).toLocaleString()} ctns`;
    }

    const submitBtn = document.getElementById('dsp-submit-btn');
    let hasExceeding = false;
    document.querySelectorAll('.dsp-qty-input').forEach(inp => {
      const q = Number(inp.value) || 0;
      const w = Number(inp.dataset.warehouse) || 0;
      if (q > w) hasExceeding = true;
    });

    if (submitBtn) {
      if (hasExceeding || total <= 0) {
        submitBtn.disabled = true;
        submitBtn.classList.add('opacity-40', 'cursor-not-allowed', 'pointer-events-none');
        submitBtn.classList.remove('cursor-pointer', 'hover:bg-blue-500', 'active:scale-95');
      } else {
        submitBtn.disabled = false;
        submitBtn.classList.remove('opacity-40', 'cursor-not-allowed', 'pointer-events-none');
        submitBtn.classList.add('cursor-pointer', 'hover:bg-blue-500', 'active:scale-95');
      }
    }
  },

  async submitDispatch() {
    const carId = Number(document.getElementById('dsp-car-select')?.value);
    const date = document.getElementById('dsp-date')?.value || new Date().toISOString().split('T')[0];
    const notes = document.getElementById('dsp-notes')?.value?.trim() || '';
    const isEditing = Boolean(this.editingBatch);

    if (!carId) {
      app.showAlert({ title: 'Select Vehicle', message: 'Please select a delivery vehicle.' });
      return;
    }

    const items = [];
    document.querySelectorAll('.dsp-qty-input').forEach(inp => {
      const qty = Number(inp.value) || 0;
      if (qty > 0) {
        items.push({
          carton_id: Number(inp.dataset.cartonId),
          cartons_to_load: qty
        });
      }
    });

    if (items.length === 0) {
      app.showAlert({ title: 'No Cartons Selected', message: 'Please enter cartons to load for at least one item.' });
      return;
    }

    const targetCar = this.cars.find(c => c.id === carId);
    const carName = targetCar ? targetCar.car_number : `Vehicle #${carId}`;
    const driverName = targetCar ? targetCar.driver_name : '';
    const totalCtns = items.filter(it => {
      const c = this.cartons.find(x => x.id === it.carton_id);
      return !c || ((c.package_type || '').toLowerCase() !== 'shoper' && !(c.carton_name && c.carton_name.toLowerCase().includes('shoper')));
    }).reduce((sum, it) => sum + it.cartons_to_load, 0);
    const totalShopers = items.filter(it => {
      const c = this.cartons.find(x => x.id === it.carton_id);
      return c && ((c.package_type || '').toLowerCase() === 'shoper' || (c.carton_name && c.carton_name.toLowerCase().includes('shoper')));
    }).reduce((sum, it) => sum + it.cartons_to_load, 0);

    const itemsListHtml = items.map(it => {
      const c = this.cartons.find(x => x.id === it.carton_id);
      const name = c ? c.carton_name : `Carton #${it.carton_id}`;
      const isShoper = c && ((c.package_type || '').toLowerCase() === 'shoper' || (c.carton_name && c.carton_name.toLowerCase().includes('shoper')));
      const unit = isShoper ? 'shopers' : 'ctns';
      return `
        <div class="flex items-center justify-between py-1 px-2 border-b border-slate-100 last:border-0 text-xs">
          <span class="font-bold text-slate-800">${name}</span>
          <span class="font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md tabular-nums">${it.cartons_to_load} ${unit}</span>
        </div>
      `;
    }).join('');

    const loadingSummaryStr = totalCtns > 0 && totalShopers > 0
      ? `${totalCtns + totalShopers} units (${totalCtns} cartons, ${totalShopers} shopers)`
      : (totalShopers > 0 ? `${totalShopers} shopers` : `${totalCtns} cartons`);

    if (isEditing) {
      const oldMap = {};
      (this.editingBatch.items || []).forEach(it => {
        oldMap[it.carton_id] = (oldMap[it.carton_id] || 0) + (Number(it.cartons_loaded) || 0);
      });
      const newMap = {};
      items.forEach(it => {
        newMap[it.carton_id] = (newMap[it.carton_id] || 0) + (Number(it.cartons_to_load) || 0);
      });
      const allIds = new Set([...Object.keys(oldMap).map(Number), ...Object.keys(newMap).map(Number)]);
      const editChanges = Array.from(allIds).map(cId => {
        const prevQty = oldMap[cId] || 0;
        const newQty = newMap[cId] || 0;
        const c = this.cartons.find(x => x.id === cId);
        const oldRow = (this.editingBatch.items || []).find(o => o.carton_id === cId);
        return {
          carton_id: cId,
          carton_name: c ? c.carton_name : (oldRow ? oldRow.carton_name : `Item #${cId}`),
          package_type: c ? (c.package_type || 'carton') : (oldRow?.package_type || 'carton'),
          pieces_per_carton: c ? c.pieces_per_carton : (oldRow?.pieces_per_carton || 20),
          sale_price: c ? c.carton_sale_price : (oldRow?.sale_price || 0),
          prev_qty: prevQty,
          new_qty: newQty,
          delta: newQty - prevQty
        };
      });

      const previewBatch = {
        ...this.editingBatch,
        car_id: carId,
        car_number: targetCar ? targetCar.car_number : this.editingBatch.car_number,
        driver_name: targetCar ? targetCar.driver_name : this.editingBatch.driver_name,
        phone: targetCar ? targetCar.phone : this.editingBatch.phone,
        date,
        notes,
        total_cartons: items.reduce((s, it) => s + it.cartons_to_load, 0),
        total_ctns: totalCtns,
        total_shopers: totalShopers,
        items: items.map(it => {
          const c = this.cartons.find(x => x.id === it.carton_id);
          return {
            carton_id: it.carton_id,
            carton_name: c ? c.carton_name : `Item #${it.carton_id}`,
            package_type: c ? (c.package_type || 'carton') : 'carton',
            pieces_per_carton: c ? c.pieces_per_carton : 20,
            cartons_loaded: it.cartons_to_load,
            sale_price: c ? c.carton_sale_price : 0
          };
        })
      };

      const html = this.buildLoadingGatePassHtml(previewBatch, editChanges);
      const batchIdToUpdate = this.editingBatch.id;

      app.showA5Preview(html, `Preview Updated Loading Slip - ${this.editingBatch.dispatch_no} (A5)`, {
        confirmText: 'Confirm & Print',
        cancelText: 'Back to Edit',
        onConfirm: async () => {
          app.showLoading?.();
          try {
            const res = await window.api.updateCarLoadingBatch(batchIdToUpdate, {
              car_id: carId,
              date,
              notes,
              items
            });

            if (res && res.success) {
              try {
                localStorage.setItem(`car_loading_edit_changes_${batchIdToUpdate}`, JSON.stringify(editChanges));
              } catch (e) {}
              this.editingBatch = null;
              this.editingDate = null;
              this.editingNotes = '';
              this.dispatchItems = {};
              app.showToast(`Loading Slip #${res.dispatchNo} updated!`, 'success');
              await app.printA5Document(html, `Vehicle Loading Slip - ${res.dispatchNo}`);
              await this.loadData();
              this.switchTab('history');
            } else {
              app.showAlert({ title: 'Loading Error', message: res?.error || 'Failed to update loading slip.' });
            }
          } finally {
            app.hideLoading?.();
          }
        }
      });
      return;
    }

    app.showConfirm({
      title: 'Confirm Car Loading',
      message: `
        <div class="text-left space-y-3">
          <p class="text-xs text-slate-600">
            ${isEditing
              ? `Update loading slip <b>#${this.editingBatch.dispatch_no}</b> with <b class="font-black text-blue-700 text-sm">${loadingSummaryStr}</b> for vehicle <b class="font-black text-slate-900">${carName}</b>${driverName ? ` (Driver: <b>${driverName}</b>)` : ''}?`
              : `Are you sure you want to load <b class="font-black text-blue-700 text-sm">${loadingSummaryStr}</b> into vehicle <b class="font-black text-slate-900">${carName}</b>${driverName ? ` (Driver: <b>${driverName}</b>)` : ''}?`}
          </p>
          <div class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl max-h-48 overflow-y-auto">
            <div class="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-1">Cartons ${isEditing ? 'On Updated Slip' : 'Being Transferred'}:</div>
            ${itemsListHtml}
          </div>
          <p class="text-[11px] text-amber-700 bg-amber-50 p-2 rounded-lg border border-amber-200 font-medium">
            ⚠️ ${isEditing
              ? 'Warehouse stock and vehicle inventory will be automatically adjusted for any added, removed, or changed items.'
              : "Cartons will be deducted from Factory Warehouse Stock and transferred into this car's inventory."}
          </p>
        </div>
      `,
      confirmText: isEditing ? 'Update & Print' : 'Confirm & Load',
      confirmColor: 'blue',
      onConfirm: async () => {
        app.showLoading?.();
        try {
          const res = isEditing
            ? await window.api.updateCarLoadingBatch(this.editingBatch.id, {
                car_id: carId,
                date,
                notes,
                items
              })
            : await window.api.loadCarStock({
                car_id: carId,
                date,
                notes,
                items
              });

          if (res && res.success) {
            const wasEditing = isEditing;
            this.editingBatch = null;
            this.editingDate = null;
            this.editingNotes = '';
            this.dispatchItems = {};
            app.showToast(
              wasEditing
                ? `Loading Slip #${res.dispatchNo} updated!`
                : `Stock loaded! Loading Slip #: ${res.dispatchNo}`,
              'success'
            );
            // Generate & preview A5 Loading Sheet
            await this.printLoadingGatePass(res.batchId);
            await this.loadData();
            this.switchTab(wasEditing ? 'history' : 'cars');
          } else {
            app.showAlert({ title: 'Loading Error', message: res?.error || 'Failed to save loading slip.' });
          }
        } finally {
          app.hideLoading?.();
        }
      }
    });
  },

  renderHistoryView() {
    let list = [...this.dispatches];
    if (this.searchQuery) {
      const q = this.searchQuery.toLowerCase();
      list = list.filter(d =>
        (d.dispatch_no || '').toLowerCase().includes(q) ||
        (d.car_number || '').toLowerCase().includes(q) ||
        (d.driver_name || '').toLowerCase().includes(q) ||
        (d.notes || '').toLowerCase().includes(q)
      );
    }

    const sf = this.sortField;
    const so = this.sortOrder === 'desc' ? -1 : 1;
    list.sort((a, b) => {
      if (sf === 'date') {
        const dA = new Date(a.date || a.created_at || 0).getTime() || 0;
        const dB = new Date(b.date || b.created_at || 0).getTime() || 0;
        return so * (dA - dB);
      }
      if (sf === 'dispatch_no') return so * (a.dispatch_no || '').localeCompare(b.dispatch_no || '');
      if (sf === 'car_number') return so * (a.car_number || '').localeCompare(b.car_number || '');
      if (sf === 'driver_name') return so * (a.driver_name || '').localeCompare(b.driver_name || '');
      if (sf === 'total_cartons') return so * ((a.total_cartons || 0) - (b.total_cartons || 0));
      const dA = new Date(a.date || a.created_at || 0).getTime() || 0;
      const dB = new Date(b.date || b.created_at || 0).getTime() || 0;
      return (dB - dA);
    });

    if (list.length === 0) {
      return `
        <div class="p-12 text-center text-slate-400 flex flex-col items-center justify-center flex-1">
          <i data-lucide="history" class="w-12 h-12 mb-3 text-slate-300"></i>
          <h4 class="text-sm font-black text-slate-600">${this.searchQuery ? 'No matching loading records found' : 'No completed loading slips yet'}</h4>
          <p class="text-xs text-slate-400 mt-1">${this.searchQuery ? `No records matched "${this.searchQuery}"` : 'Create a Pre-Loading Slip and click Load Now, or use Load Car.'}</p>
          ${this.searchQuery ? `<button onclick="CarLoading.clearSearch()" class="text-xs text-blue-600 font-bold mt-2 underline cursor-pointer">Clear Search</button>` : ''}
        </div>
      `;
    }

    const totalDispatchesCount = list.length;
    const grandTotalCtns = list.reduce((sum, d) => sum + (Number(d.total_ctns) || 0), 0);
    const grandTotalShopers = list.reduce((sum, d) => sum + (Number(d.total_shopers) || 0), 0);
    const grandTotalCartonsLoaded = list.reduce((sum, d) => sum + (Number(d.total_cartons) || 0), 0);

    return `
      <div class="overflow-x-auto flex-1">
        <table class="w-full text-left text-xs border-collapse">
          <thead class="sticky top-0 z-20 bg-amber-100 text-[11px] font-black uppercase tracking-wider text-amber-950 shadow-xs border-b-2 border-amber-300 select-none">
            <tr class="bg-amber-100 border-b-2 border-amber-300">
              <th class="bg-amber-100 py-2.5 px-2 text-center w-10 border-r border-amber-200 text-amber-950 font-black">#</th>
              <th onclick="CarLoading.toggleSort('dispatch_no')" class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-between gap-1">
                  <span>Loading Slip #</span>
                  ${this.getSortIcon('dispatch_no')}
                </div>
              </th>
              <th onclick="CarLoading.toggleSort('date')" class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 whitespace-nowrap min-w-[95px] cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-between gap-1">
                  <span>Date</span>
                  ${this.getSortIcon('date')}
                </div>
              </th>
              <th onclick="CarLoading.toggleSort('car_number')" class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-between gap-1">
                  <span>Vehicle</span>
                  ${this.getSortIcon('car_number')}
                </div>
              </th>
              <th onclick="CarLoading.toggleSort('driver_name')" class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-between gap-1">
                  <span>Driver</span>
                  ${this.getSortIcon('driver_name')}
                </div>
              </th>
              <th onclick="CarLoading.toggleSort('total_cartons')" class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 cursor-pointer hover:bg-amber-200 text-amber-950 font-black select-none transition-colors">
                <div class="flex items-center justify-end gap-1">
                  <span>Loaded</span>
                  ${this.getSortIcon('total_cartons')}
                </div>
              </th>
              <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 text-amber-950 font-black">Notes</th>
              <th class="bg-amber-100 py-2.5 px-3 text-center text-amber-950 font-black">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
            ${list.map((d, idx) => `
              <tr class="hover:bg-slate-50/60 transition-colors">
                <td class="py-1.5 px-2 text-center text-slate-400 font-bold border-r border-slate-200 text-xs">${idx + 1}</td>
                <td class="py-1.5 px-3 font-mono font-bold text-blue-800 text-xs border-r border-slate-200 whitespace-nowrap">${d.dispatch_no}</td>
                <td class="py-1.5 px-3 font-mono text-slate-600 text-[11px] border-r border-slate-200 whitespace-nowrap">${app.formatDateTime(d.date, d.created_at)}</td>
                <td class="py-1.5 px-3 font-black text-slate-900 text-xs border-r border-slate-200">${d.car_number}</td>
                <td class="py-1.5 px-3 font-bold text-slate-700 text-xs border-r border-slate-200">${d.driver_name}</td>
                <td class="py-1.5 px-3 text-right font-black text-blue-700 text-xs tabular-nums border-r border-slate-200">
                  ${(() => {
                    let ctnCount = Number(d.total_ctns) || 0;
                    let shpCount = Number(d.total_shopers) || 0;
                    if (ctnCount === 0 && shpCount === 0 && !(Number(d.total_cartons) || 0)) {
                      try {
                        const rawChg = d.edit_changes_json || localStorage.getItem(`car_loading_edit_changes_${d.id}`);
                        if (rawChg) {
                          const chgs = JSON.parse(rawChg);
                          if (Array.isArray(chgs)) {
                            chgs.forEach(it => {
                              const qty = Number(it.new_qty) || 0;
                              const isShp = (it.package_type || '').toLowerCase() === 'shoper' || (it.carton_name && it.carton_name.toLowerCase().includes('shoper'));
                              if (isShp) shpCount += qty;
                              else ctnCount += qty;
                            });
                          }
                        }
                      } catch (e) {}
                    }
                    if (shpCount > 0 && ctnCount > 0) return `${ctnCount} ctns, ${shpCount} shopers`;
                    if (shpCount > 0) return `${shpCount} shopers`;
                    return `${ctnCount || d.total_cartons || 0} ctns`;
                  })()}
                </td>
                <td class="py-1.5 px-3 text-slate-400 text-[10px] border-r border-slate-200">${d.notes || ''}</td>
                <td class="py-1.5 px-3 text-center">
                  <div class="flex items-center justify-center gap-1.5">
                    <button onclick="CarLoading.printLoadingGatePass(${d.id})"
                            class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                            title="Print Loading Slip (A5)">
                      <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                    </button>
                    <button onclick="CarLoading.openEditLoadingModal(${d.id})"
                            class="w-7 h-7 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                            title="Edit Loading Record">
                      <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                    </button>
                    <button onclick="CarLoading.deleteLoadingBatch(${d.id})"
                            class="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                            title="Delete Loading Record">
                      <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                    </button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
          <tfoot class="bg-slate-100/95 border-t-2 border-slate-300 font-black text-xs text-slate-900 sticky bottom-0 z-10 shadow-sm">
            <tr class="bg-slate-100 border-t-2 border-slate-300">
              <td class="py-2.5 px-3 border-r border-slate-300 text-left" colspan="5">
                <div class="flex items-center gap-1.5 font-black text-slate-900 text-xs uppercase tracking-wider">
                  <span class="text-blue-700 font-black">TOTAL:</span>
                  <span>${totalDispatchesCount} ${totalDispatchesCount === 1 ? 'Loading Record' : 'Loading Records'}</span>
                </div>
              </td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-right font-black text-blue-700 text-sm tabular-nums">
                ${grandTotalCtns > 0 && grandTotalShopers > 0
                  ? `${(grandTotalCtns + grandTotalShopers).toLocaleString()} units <span class="text-[10px] font-bold text-slate-500">(${grandTotalCtns} ctns, ${grandTotalShopers} shopers)</span>`
                  : (grandTotalShopers > 0 ? `${grandTotalShopers.toLocaleString()} shopers` : `${(grandTotalCtns || grandTotalCartonsLoaded).toLocaleString()} ctns`)
                }
              </td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-slate-400 font-bold text-center">-</td>
              <td class="py-2.5 px-3 text-slate-400 font-bold text-center">-</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  },

  async deleteLoadingBatch(batchId) {
    const batch = (this.dispatches || []).find(d => d.id === batchId);
    const slipNo = batch ? batch.dispatch_no : `#${batchId}`;

    app.showConfirm({
      title: 'Delete Loading Record',
      message: `
        <div class="text-left space-y-2">
          <p class="text-xs text-slate-700">Are you sure you want to delete loading record <b>${slipNo}</b>?</p>
          <div class="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
            <p class="font-bold">⚠️ This will reverse the stock movements:</p>
            <p class="mt-1">• Cartons loaded into vehicle will be deducted from vehicle stock.</p>
            <p>• Cartons will be returned back to factory warehouse freezer stock.</p>
          </div>
        </div>
      `,
      confirmText: 'Yes, Delete Record',
      confirmColor: 'red',
      onConfirm: async () => {
        app.showLoading?.();
        try {
          const res = await window.api.deleteCarLoadingBatch(batchId);
          if (res && res.success) {
            app.showToast(`Loading record ${slipNo} deleted and stock reversed!`, 'success');
            await this.loadData();
            this.renderUI();
      if (document.getElementById('cars-list-search-inp')) {
        this.openCarsListModal(this.carsListSearchQuery || '');
      }
          } else {
            app.showAlert({ title: 'Cannot Delete Loading Record', message: res.error || 'Failed to delete loading record.' });
          }
        } catch (err) {
          console.error('[CAR-LOADING] Delete error:', err);
          app.showAlert({ title: 'Error', message: 'Failed to delete loading record: ' + (err.message || err) });
        } finally {
          app.hideLoading?.();
        }
      }
    });
  },

  async openEditLoadingModal(batchId) {
    try {
      app.showLoading?.();
      const batch = await window.api.getCarLoadingBatch(batchId);
      app.hideLoading?.();
      if (!batch) {
        app.showAlert({ title: 'Not Found', message: 'Loading slip record could not be loaded.' });
        return;
      }

      this.editingBatch = batch;
      this.selectedCarId = batch.car_id;
      this.editingDate = (batch.date || '').split('T')[0] || new Date().toISOString().split('T')[0];
      this.editingNotes = batch.notes || '';
      this.dispatchItems = {};
      (batch.items || []).forEach(it => {
        if ((Number(it.cartons_loaded) || 0) > 0) {
          this.dispatchItems[it.carton_id] = Number(it.cartons_loaded);
        }
      });

      this.switchTab('dispatch');
    } catch (err) {
      app.hideLoading?.();
      app.showAlert({ title: 'Error', message: err.message || 'Failed to open loading slip for editing.' });
    }
  },

  cancelEditLoading() {
    this.editingBatch = null;
    this.editingDate = null;
    this.editingNotes = '';
    this.dispatchItems = {};
    this.switchTab('history');
  },

  switchTab(tab) {
    if (tab !== 'dispatch') {
      this.editingBatch = null;
      this.editingDate = null;
      this.editingNotes = '';
      this.dispatchItems = {};
    }
    this.activeTab = tab;
    if (tab === 'cars') {
      this.sortField = 'car_number';
      this.sortOrder = 'asc';
    } else if (tab === 'history') {
      this.sortField = 'date';
      this.sortOrder = 'desc';
    }
    this.renderUI();
    if (tab === 'cars') {
      this.loadSelectedCarInventory();
    } else if (tab === 'dispatch') {
      this.renderDispatchRows();
    }
  },

  startLoadingForCar(carId) {
    this.selectedCarId = carId;
    this.switchTab('dispatch');
  },

  openCarsListModal(searchQuery = '') {
    const modalEl = document.getElementById('car-modal-container');
    if (!modalEl) return;

    this.carsListSearchQuery = searchQuery !== undefined ? searchQuery : (this.carsListSearchQuery || '');
    const query = (this.carsListSearchQuery || '').trim().toLowerCase();
    const filtered = (this.cars || []).filter(c => {
      if (!query) return true;
      return (c.car_number && c.car_number.toLowerCase().includes(query)) ||
             (c.driver_name && c.driver_name.toLowerCase().includes(query)) ||
             (c.default_shop_name && c.default_shop_name.toLowerCase().includes(query)) ||
             (c.phone && c.phone.toLowerCase().includes(query)) ||
             (c.notes && c.notes.toLowerCase().includes(query));
    });

    modalEl.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1200] p-4" onclick="if(event.target===this) CarLoading.closeModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-5xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[85vh] animate-in fade-in duration-150">
          
          <!-- Modal Header -->
          <div class="px-6 py-4 bg-slate-50/90 border-b border-slate-200/80 flex justify-between items-center shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/80 flex items-center justify-center font-black shadow-2xs shrink-0">
                <i data-lucide="truck" class="w-4.5 h-4.5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900 tracking-tight leading-snug">Delivery Cars List</h3>
                <p class="text-[11px] font-semibold text-slate-400 leading-none mt-0.5">View, search, edit and manage registered delivery vehicles &amp; drivers</p>
              </div>
            </div>
            <div class="flex items-center gap-2.5">
              <button onclick="CarLoading.openCarModal(null, true)" class="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95">
                <i data-lucide="plus" class="w-3.5 h-3.5"></i> Add Vehicle
              </button>
              <button type="button" onclick="CarLoading.closeModal()" class="modal-close-btn" title="Close (Esc)">
                <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
              </button>
            </div>
          </div>

          <!-- Search & Filter Strip -->
          <div class="p-3 px-6 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
            <div class="relative flex-1 max-w-md">
              <i data-lucide="search" class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"></i>
              <input type="text" id="cars-list-search-inp" placeholder="Search by vehicle #, driver name, phone..."
                     value="${this.carsListSearchQuery || ''}"
                     oninput="CarLoading.onCarsListSearch(this.value)"
                     class="w-full pl-9 pr-8 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all">
              ${this.carsListSearchQuery ? `
                <button onclick="CarLoading.onCarsListSearch('')" class="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer">
                  <i data-lucide="x" class="w-3.5 h-3.5"></i>
                </button>
              ` : ''}
            </div>
            <div class="text-xs font-bold text-slate-500 shrink-0">
              Showing <span class="font-black text-slate-900">${filtered.length}</span> of ${this.cars.length} vehicles
            </div>
          </div>

          <!-- Cars Table Area -->
          <div class="flex-1 overflow-y-auto custom-scrollbar p-6 pt-3">
            ${filtered.length === 0 ? `
              <div class="text-center py-12 text-slate-400">
                <div class="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2.5">
                  <i data-lucide="truck" class="w-6 h-6"></i>
                </div>
                <p class="text-sm font-bold text-slate-700">No vehicles match your search</p>
                <p class="text-xs text-slate-400 mt-0.5">Try searching with a different keyword or add a new vehicle.</p>
                <button onclick="CarLoading.openCarModal(null, true)" class="mt-3 px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs">
                  <i data-lucide="plus" class="w-3.5 h-3.5"></i> Add New Vehicle
                </button>
              </div>
            ` : `
              <div class="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                <table class="w-full text-left text-xs border-collapse">
                  <thead class="bg-slate-100 text-[10px] font-black uppercase text-slate-600 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th class="py-2.5 px-2 text-center w-10 border-r border-slate-200 text-slate-400 font-black">#</th>
                      <th class="py-2.5 px-3 border-r border-slate-200">Vehicle #</th>
                      <th class="py-2.5 px-3 border-r border-slate-200">Driver</th>
                      <th class="py-2.5 px-3 border-r border-slate-200">Default Salesman</th>
                      <th class="py-2.5 px-3 border-r border-slate-200">Phone</th>
                      <th class="py-2.5 px-3 text-center border-r border-slate-200">Trips</th>
                      <th class="py-2.5 px-3 text-right w-28">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100 font-semibold text-slate-700 bg-white">
                    ${filtered.map((c, idx) => `
                      <tr class="hover:bg-blue-50/30 transition-colors">
                        <td class="py-2.5 px-2 text-center text-slate-400 font-bold border-r border-slate-200 text-xs">${idx + 1}</td>
                        <td class="py-2.5 px-3 border-r border-slate-200">
                          <div class="flex items-center gap-2">
                            <div class="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 border border-blue-200 flex items-center justify-center font-black shrink-0">
                              <i data-lucide="truck" class="w-3.5 h-3.5"></i>
                            </div>
                            <div>
                              <div class="font-black text-slate-900 text-xs">${c.car_number}</div>
                            </div>
                          </div>
                        </td>
                        <td class="py-2.5 px-3 border-r border-slate-200">
                          <div class="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                            <i data-lucide="user" class="w-3.5 h-3.5 text-slate-400"></i> ${c.driver_name || '<span class="text-slate-300">-</span>'}
                          </div>
                        </td>
                        <td class="py-2.5 px-3 border-r border-slate-200">
                          ${c.default_shop_name
                            ? `<span class="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">${c.default_shop_name}</span>`
                            : '<span class="text-slate-300 text-xs">-</span>'}
                        </td>
                        <td class="py-2.5 px-3 border-r border-slate-200 font-mono text-xs font-bold text-slate-600">
                          ${c.phone ? (window.app && app.formatPhone ? app.formatPhone(c.phone) : c.phone) : '<span class="text-slate-300">-</span>'}
                        </td>
                        <td class="py-2.5 px-3 text-center border-r border-slate-200">
                          <span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px] font-black border border-slate-200">
                            ${c.total_deliveries_count || 0} deliveries
                          </span>
                        </td>
                        <td class="py-2.5 px-3 text-right">
                          <div class="flex items-center justify-end gap-1.5">
                            <button onclick="CarLoading.openCarModal(${c.id}, true)" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 shadow-2xs" title="Edit Vehicle Details">
                              <i data-lucide="edit-2" class="w-3.5 h-3.5"></i>
                              <span>Edit</span>
                            </button>
                            <button onclick="CarLoading.deleteCar(${c.id}, true)" class="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/70 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs" title="Delete Vehicle">
                              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            `}
          </div>

          <!-- Modal Footer -->
          <div class="p-3 px-6 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
            <span class="text-xs text-slate-500">Click <b class="text-slate-700">Edit</b> on any vehicle to modify car number, driver, or phone number.</span>
            <button type="button" onclick="CarLoading.closeModal()" class="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold cursor-pointer transition-colors">
              Close
            </button>
          </div>

        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons({ root: modalEl });
  },

  onCarsListSearch(val) {
    this.openCarsListModal(val);
    const inp = document.getElementById('cars-list-search-inp');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  },

  openCarModal(id = null, returnToCarsList = false) {
    this._returnToCarsList = returnToCarsList;
    if (id) {
      app.authorizeAction(() => this._renderCarModal(id, returnToCarsList), 'editing vehicle');
    } else {
      this._renderCarModal(null, returnToCarsList);
    }
  },

  _renderCarModal(id = null, returnToCarsList = false) {
    this._returnToCarsList = returnToCarsList;
    const car = id ? this.cars.find(x => x.id === id) : {
      id: null,
      car_number: '',
      driver_name: '',
      phone: '',
      area: '',
      is_active: 1,
      notes: ''
    };
    if (!car) return;

    const modalEl = document.getElementById('car-modal-container');
    if (!modalEl) return;

    modalEl.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1200] p-4" onclick="if(event.target===this) ${returnToCarsList ? 'CarLoading.openCarsListModal()' : 'CarLoading.closeModal()'}">
        <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 animate-in fade-in duration-150">
          <div class="px-6 py-4 bg-slate-50/90 border-b border-slate-200/80 flex justify-between items-center">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/80 flex items-center justify-center font-black shadow-2xs shrink-0">
                <i data-lucide="${car.id ? 'edit-2' : 'truck'}" class="w-4.5 h-4.5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900 tracking-tight leading-snug">${car.id ? 'Edit Delivery Vehicle' : 'Add New Delivery Vehicle'}</h3>
                <p class="text-[11px] font-semibold text-slate-400 leading-none mt-0.5">Stage 4 • Fleet specifications &amp; salesman assignment</p>
              </div>
            </div>
            <button type="button" onclick="${returnToCarsList ? 'CarLoading.openCarsListModal()' : 'CarLoading.closeModal()'}" class="modal-close-btn" title="Close (Esc)">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>
          <form onsubmit="CarLoading.handleCarSubmit(event)" class="p-6 space-y-4">
            <input type="hidden" id="car-id" value="${car.id || ''}">
            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1">Car / Van Number *</label>
              <input type="text" id="car-number" required value="${car.car_number || ''}" placeholder="e.g. SUKUZI BOLAN ABC-123..."
                     class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-500">
            </div>
            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1">Driver / Salesman Name *</label>
              <input type="text" id="car-driver" required value="${car.driver_name || ''}" placeholder="e.g. Salik..."
                     class="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-500">
            </div>
            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1">Phone Number</label>
              <input type="text" id="car-phone" value="${car.phone || ''}" placeholder="0300-1234567"
                     class="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-500 font-mono">
            </div>
            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1">Default Salesman (Optional)</label>
              <select id="car-default-shop"
                      class="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-500">
                <option value="">-- No Default Salesman --</option>
                ${(this.shops || []).map(s => `
                  <option value="${s.id}" ${Number(car.default_shop_id) === Number(s.id) ? 'selected' : ''}>${s.name}</option>
                `).join('')}
              </select>
              <p class="text-[10px] text-slate-400 font-medium mt-1">Auto-selects this salesman when you choose this car in New Sale (can still be changed).</p>
            </div>
            <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onclick="${returnToCarsList ? 'CarLoading.openCarsListModal()' : 'CarLoading.closeModal()'}" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer">
                ${returnToCarsList ? 'Back to List' : 'Cancel'}
              </button>
              <button type="submit" class="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black shadow-md cursor-pointer">Save Vehicle</button>
            </div>
          </form>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons({ root: modalEl });
  },

  closeModal() {
    this._returnToCarsList = false;
    const modalEl = document.getElementById('car-modal-container');
    if (modalEl) modalEl.innerHTML = '';
  },

  async handleCarSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('car-id').value;
    const carNum = (document.getElementById('car-number')?.value || '').trim();
    if (!carNum) {
      return app.showAlert({ title: 'Vehicle Number Required', message: 'Please enter a vehicle number.' });
    }

    const dup = (this.cars || []).find(c => (!id || c.id !== Number(id)) && c.car_number.trim().toLowerCase() === carNum.toLowerCase());
    if (dup) {
      return app.showAlert({ title: 'Duplicate Vehicle', message: `A vehicle with the number "<b>${carNum}</b>" already exists.<br><br>Duplicate vehicle numbers are not allowed.` });
    }

    const data = {
      id: id ? Number(id) : null,
      car_number: carNum,
      driver_name: document.getElementById('car-driver').value.trim(),
      phone: document.getElementById('car-phone') ? document.getElementById('car-phone').value.trim() : '',
      default_shop_id: document.getElementById('car-default-shop')?.value ? Number(document.getElementById('car-default-shop').value) : null,
      area: '',
      notes: document.getElementById('car-notes') ? document.getElementById('car-notes').value.trim() : ''
    };

    try {
      const res = await window.api.saveCar(data);
      if (res && res.success) {
        app.showToast(id ? 'Vehicle updated successfully!' : 'Vehicle added successfully!', 'success');
        await this.loadData();
        this.render();
        if (this._returnToCarsList) {
          this.openCarsListModal();
        } else {
          this.closeModal();
        }
      } else {
        app.showAlert({ title: 'Error', message: res?.error || 'Failed to save vehicle.' });
      }
    } catch (err) {
      console.error('Error saving vehicle:', err);
      app.showAlert({ title: 'Error', message: err.message || 'Failed to save vehicle.' });
    }
  },

  toggleUnloadItemSelection(carId, cartonId, isChecked) {
    if (!this.selectedUnloadItems) this.selectedUnloadItems = {};
    if (!this.selectedUnloadItems[carId]) this.selectedUnloadItems[carId] = new Set();
    if (isChecked) this.selectedUnloadItems[carId].add(Number(cartonId));
    else this.selectedUnloadItems[carId].delete(Number(cartonId));
    this.renderUI();
  },

  toggleSelectAllUnload(carId, isChecked) {
    if (!this.selectedUnloadItems) this.selectedUnloadItems = {};
    if (isChecked) {
      const inv = (this.carInventories[carId] || []).filter(i => (i.cartons_loaded || 0) > 0);
      this.selectedUnloadItems[carId] = new Set(inv.map(i => Number(i.carton_id)));
    } else {
      this.selectedUnloadItems[carId] = new Set();
    }
    this.renderUI();
  },

  async unloadSelectedItems(carId) {
    const selSet = this.selectedUnloadItems && this.selectedUnloadItems[carId];
    if (!selSet || selSet.size === 0) return;
    const inv = (this.carInventories[carId] || []).filter(i => (i.cartons_loaded || 0) > 0 && selSet.has(Number(i.carton_id)));
    if (inv.length === 0) return;

    const car = (this.cars || []).find(c => Number(c.id) === Number(carId));
    const totalUnits = inv.reduce((s, it) => s + (Number(it.cartons_loaded) || 0), 0);

    app.showConfirm({
      title: 'Unload Selected Items to Stock?',
      message: `Move <b>${inv.length} items (${totalUnits} units)</b> from <b>${car ? car.car_number : 'Vehicle'}</b> back to Factory Stock?`,
      confirmText: 'Unload All Selected',
      confirmColor: 'red',
      onConfirm: async () => {
        app.showLoading?.();
        try {
          const res = await window.api.unloadCarStock({
            car_id: Number(carId),
            items: inv.map(it => ({
              carton_id: Number(it.carton_id),
              cartons_to_unload: Number(it.cartons_loaded)
            }))
          });
          if (res && res.success) {
            this.selectedUnloadItems[carId] = new Set();
            app.showToast(`Unloaded ${inv.length} items (${totalUnits} units) in one slip (${res.unloadNo || 'UNLOAD'})!`, 'success');
            await this.loadData();
          } else {
            app.showAlert({ title: 'Unload Error', message: res?.error || 'Failed to unload selected items.' });
          }
        } finally {
          app.hideLoading?.();
        }
      }
    });
  },

  async openUnloadModal(cartonId, carId = null) {
    if (carId) this.selectedCarId = carId;
    const activeCar = this.cars.find(c => c.id === (carId || this.selectedCarId));
    if (!activeCar) return;

    const modalEl = document.getElementById('car-modal-container');
    if (!modalEl) return;

    const inv = await window.api.getCarInventory(activeCar.id) || [];
    const it = inv.find(x => x.carton_id === cartonId);
    if (!it || (it.cartons_loaded || 0) <= 0) {
      app.showAlert({ title: 'Not Loaded', message: 'This carton flavor is no longer loaded in this vehicle.' });
      return;
    }

    const carton = (this.cartons || []).find(c => c.id === cartonId);
    const cartonName = it.carton_name || (carton ? carton.carton_name : 'Carton');
    const isShoper = it.package_type === 'shoper' || (carton && carton.package_type === 'shoper') || (cartonName || '').toLowerCase().includes('shoper');
    const unitLabelPlural = isShoper ? 'Shopers' : 'Cartons';
    const unitLabelPluralLower = isShoper ? 'shopers' : 'cartons';
    const unitLabelShort = isShoper ? 'shopers' : 'ctns';
    const loadedQty = it.cartons_loaded || 0;
    const warehouseStock = (carton ? carton.factory_carton_stock : it.factory_carton_stock) || 0;

    modalEl.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1200] p-4 animate-in fade-in duration-150" onclick="if(event.target===this) CarLoading.closeModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
          <div class="bg-slate-900 py-3.5 px-6 text-white flex justify-between items-center">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center font-bold">
                <i data-lucide="package-minus" class="w-4 h-4"></i>
              </div>
              <div>
                <h3 class="text-sm font-black tracking-tight text-white">Unload ${unitLabelPlural} to Factory Stock</h3>
                <p class="text-[10px] text-slate-400 font-medium">Return ${unitLabelPluralLower} back to factory stock</p>
              </div>
            </div>
            <button onclick="CarLoading.closeModal()" class="text-slate-400 hover:text-white cursor-pointer"><i data-lucide="x" class="w-5 h-5"></i></button>
          </div>
          
          <form onsubmit="CarLoading.handleUnloadSubmit(event)" class="p-6 space-y-4">
            <input type="hidden" id="unload-car-id" value="${activeCar.id}">
            <input type="hidden" id="unload-carton-id" value="${cartonId}">
            <input type="hidden" id="unload-max-qty" value="${loadedQty}">
            <input type="hidden" id="unload-unit-label" value="${unitLabelShort}">
            
            <div class="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div class="flex justify-between items-center text-xs">
                <span class="text-slate-500 font-bold">Delivery Vehicle:</span>
                <span class="font-black text-slate-900">${activeCar.car_number}</span>
              </div>
              <div class="flex justify-between items-center text-xs">
                <span class="text-slate-500 font-bold">Item / Flavor:</span>
                <span class="font-black text-blue-700">${cartonName}</span>
              </div>
              <div class="flex justify-between items-center text-xs pt-1.5 border-t border-slate-200">
                <span class="text-slate-500 font-bold">Currently in Car:</span>
                <span class="font-black text-blue-800 tabular-nums">${loadedQty} ${unitLabelShort}</span>
              </div>
              <div class="flex justify-between items-center text-xs">
                <span class="text-slate-500 font-bold">Factory Stock:</span>
                <span class="font-black text-purple-700 tabular-nums">${warehouseStock} ${unitLabelShort}</span>
              </div>
            </div>

            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 tracking-wider mb-1.5">
                ${unitLabelPlural} to Move Back to Factory Stock *
              </label>
              <div class="flex items-center gap-2">
                <button type="button" onclick="CarLoading.stepUnloadQty(-1, ${loadedQty}, ${warehouseStock}, '${unitLabelShort}')"
                        class="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 font-bold flex items-center justify-center cursor-pointer transition-all border border-slate-200 shadow-2xs">
                  <i data-lucide="minus" class="w-4 h-4"></i>
                </button>
                <input type="number" id="unload-qty" required min="1" max="${loadedQty}" value="${loadedQty}"
                       oninput="CarLoading.handleUnloadInputChange(${loadedQty}, ${warehouseStock}, '${unitLabelShort}')"
                       onblur="CarLoading.handleUnloadInputBlur(${loadedQty}, ${warehouseStock}, '${unitLabelShort}')"
                       onkeydown="CarLoading.handleUnloadKeydown(event, ${loadedQty}, ${warehouseStock}, '${unitLabelShort}')"
                       class="flex-1 px-3.5 py-2.5 bg-white border-2 border-rose-300 rounded-xl text-base font-black text-slate-900 outline-none focus:border-rose-500 font-mono text-center">
                <button type="button" onclick="CarLoading.stepUnloadQty(1, ${loadedQty}, ${warehouseStock}, '${unitLabelShort}')"
                        class="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 font-bold flex items-center justify-center cursor-pointer transition-all border border-slate-200 shadow-2xs">
                  <i data-lucide="plus" class="w-4 h-4"></i>
                </button>
                <button type="button" onclick="CarLoading.setUnloadQty(${loadedQty}, ${loadedQty}, ${warehouseStock}, '${unitLabelShort}')"
                        class="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-black cursor-pointer transition-colors shadow-2xs"
                        title="Unload all ${unitLabelPluralLower}">
                  All (${loadedQty})
                </button>
              </div>
              <p class="text-[10px] text-slate-400 font-medium mt-1">Specify how many ${unitLabelPluralLower} to remove from this car and restore to factory inventory (Maximum: ${loadedQty} ${unitLabelShort}).</p>
            </div>

            <div class="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs space-y-1">
              <div class="flex justify-between text-slate-600 font-bold">
                <span>Car stock after remove:</span>
                <span class="font-black text-slate-800 tabular-nums" id="unload-car-after">0 ${unitLabelShort}</span>
              </div>
              <div class="flex justify-between text-slate-600 font-bold">
                <span>Factory stock after:</span>
                <span class="font-black text-emerald-800 tabular-nums" id="unload-factory-after">${warehouseStock + loadedQty} ${unitLabelShort}</span>
              </div>
            </div>

            <div class="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onclick="CarLoading.closeModal()" class="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" id="unload-submit-btn" class="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 active:scale-95 text-white rounded-xl text-xs font-black shadow-md cursor-pointer flex items-center gap-2 transition-all">
                <i data-lucide="corner-up-left" class="w-4 h-4"></i> Move Back to Factory Stock
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons({ root: modalEl });
    setTimeout(() => {
      const inp = document.getElementById('unload-qty');
      if (inp) { inp.focus(); inp.select(); }
    }, 50);
  },

  handleUnloadInputChange(maxQty, warehouseStock, unitLabel = 'ctns') {
    const inp = document.getElementById('unload-qty');
    if (!inp) return;
    const rawVal = inp.value;
    if (rawVal === '') {
      this.updateUnloadPreview(maxQty, warehouseStock, 0, unitLabel);
      return;
    }
    let num = parseInt(rawVal, 10);
    if (isNaN(num)) num = 0;

    if (num > maxQty) {
      num = maxQty;
      inp.value = maxQty;
      app.showToast(`Cannot enter more than loaded in car (${maxQty} ${unitLabel})`, 'warning');
    } else if (num < 0) {
      num = 0;
      inp.value = 0;
    }

    this.updateUnloadPreview(maxQty, warehouseStock, num, unitLabel);
  },

  handleUnloadInputBlur(maxQty, warehouseStock, unitLabel = 'ctns') {
    const inp = document.getElementById('unload-qty');
    if (!inp) return;
    let num = parseInt(inp.value, 10);
    if (isNaN(num) || num < 1) {
      num = 1;
      inp.value = 1;
    } else if (num > maxQty) {
      num = maxQty;
      inp.value = maxQty;
    }
    this.updateUnloadPreview(maxQty, warehouseStock, num, unitLabel);
  },

  handleUnloadKeydown(e, maxQty, warehouseStock, unitLabel = 'ctns') {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.stepUnloadQty(1, maxQty, warehouseStock, unitLabel);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.stepUnloadQty(-1, maxQty, warehouseStock, unitLabel);
    }
  },

  setUnloadQty(qty, maxQty, warehouseStock, unitLabel = 'ctns') {
    const inp = document.getElementById('unload-qty');
    if (!inp) return;
    const safeQty = Math.max(1, Math.min(qty, maxQty));
    inp.value = safeQty;
    this.updateUnloadPreview(maxQty, warehouseStock, safeQty, unitLabel);
  },

  stepUnloadQty(delta, maxQty, warehouseStock, unitLabel = 'ctns') {
    const inp = document.getElementById('unload-qty');
    if (!inp) return;
    let val = (parseInt(inp.value, 10) || 0) + delta;
    if (val < 1) val = 1;
    if (val > maxQty) {
      val = maxQty;
      app.showToast(`Cannot exceed ${maxQty} ${unitLabel} (currently inside car)`, 'warning');
    }
    inp.value = val;
    this.updateUnloadPreview(maxQty, warehouseStock, val, unitLabel);
  },

  updateUnloadPreview(loadedQty, warehouseStock, currentVal = null, unitLabel = 'ctns') {
    const inp = document.getElementById('unload-qty');
    const qty = currentVal !== null ? currentVal : (Number(inp?.value) || 0);
    const safeQty = Math.min(loadedQty, Math.max(0, qty));
    const carAfter = Math.max(0, loadedQty - safeQty);
    const factoryAfter = warehouseStock + safeQty;
    const carAfterEl = document.getElementById('unload-car-after');
    const factoryAfterEl = document.getElementById('unload-factory-after');
    if (carAfterEl) carAfterEl.textContent = `${carAfter} ${unitLabel}`;
    if (factoryAfterEl) factoryAfterEl.textContent = `${factoryAfter} ${unitLabel}`;

    const submitBtn = document.getElementById('unload-submit-btn');
    if (submitBtn) {
      if (qty <= 0 || qty > loadedQty) {
        submitBtn.disabled = true;
        submitBtn.classList.add('opacity-40', 'cursor-not-allowed', 'pointer-events-none');
      } else {
        submitBtn.disabled = false;
        submitBtn.classList.remove('opacity-40', 'cursor-not-allowed', 'pointer-events-none');
      }
    }
  },

  async handleUnloadSubmit(e) {
    e.preventDefault();
    const carId = Number(document.getElementById('unload-car-id')?.value);
    const cartonId = Number(document.getElementById('unload-carton-id')?.value);
    const maxQty = Number(document.getElementById('unload-max-qty')?.value) || 0;
    const unitLabel = document.getElementById('unload-unit-label')?.value || 'ctns';
    const inp = document.getElementById('unload-qty');
    let qty = Number(inp?.value);

    if (!carId || !cartonId || isNaN(qty) || qty <= 0) {
      app.showAlert({ title: 'Invalid Quantity', message: `Please enter a valid quantity of ${unitLabel} to unload.` });
      return;
    }

    if (qty > maxQty) {
      inp.value = maxQty;
      this.updateUnloadPreview(maxQty, 0, maxQty, unitLabel);
      app.showAlert({
        title: 'Quantity Exceeded',
        message: `Value cannot exceed ${maxQty} ${unitLabel} (currently inside this car). Value has been adjusted to ${maxQty}.`
      });
      return;
    }

    const activeCar = this.cars.find(c => c.id === carId);
    const carName = activeCar ? `${activeCar.car_number}${activeCar.driver_name ? ` (${activeCar.driver_name})` : ''}` : 'Vehicle';
    const carton = (this.cartons || []).find(c => c.id === cartonId);
    const cartonName = carton ? carton.carton_name : 'Product';

    app.showConfirm({
      title: 'Confirm Unloading Stock',
      message: `
        <div class="space-y-2.5 text-left mt-2 text-xs">
          <p class="text-slate-600 font-medium">Are you sure you want to unload cartons from this vehicle back into factory cold storage?</p>
          <div class="p-3 bg-amber-50/70 rounded-xl border border-amber-200 space-y-1.5">
            <div class="flex justify-between">
              <span class="text-slate-500 font-bold">Vehicle:</span>
              <span class="font-black text-slate-900">${carName}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-500 font-bold">Product:</span>
              <span class="font-black text-slate-900">${cartonName}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-amber-900 font-bold">Returning To Factory:</span>
              <span class="font-mono font-black text-amber-800 text-sm">${qty} ${unitLabel}</span>
            </div>
          </div>
        </div>
      `,
      confirmText: 'Confirm & Unload',
      confirmColor: 'orange',
      onConfirm: async () => {
        app.showLoading();
        try {
          const res = await window.api.unloadCarStock({
            car_id: carId,
            carton_id: cartonId,
            cartons_to_unload: qty
          });

          if (res && res.success) {
            this.closeModal();
            app.showToast(`Moved ${qty} ${unitLabel} back to factory stock!`, 'success');
            await this.loadData();
          } else {
            app.showAlert({ title: 'Error', message: (res && res.error) || 'Failed to unload cartons.' });
          }
        } catch (err) {
          console.error('Unload stock error:', err);
          app.showAlert({ title: 'Error', message: err.message || 'An unexpected error occurred.' });
        } finally {
          app.hideLoading();
        }
      }
    });
  },

  async deleteCar(id, returnToCarsList = false) {
    app.authorizeAction(async () => {
      const ok = await new Promise(resolve => {
        app.showConfirm({
          title: 'Delete Vehicle?',
          message: 'Are you sure you want to remove this delivery car?',
          confirmText: 'Delete',
          confirmColor: 'red',
          onConfirm: () => resolve(true),
          onCancel: () => resolve(false)
        });
      });

      if (ok) {
        try {
          const res = await window.api.deleteCar(id);
          if (res && res.success) {
            app.showToast('Vehicle deleted', 'success');
            if (this.selectedCarId === id) {
              this.selectedCarId = null;
            }
            await this.loadData();
            this.render();
            if (returnToCarsList) {
              this.openCarsListModal();
            }
          } else {
            app.showAlert({ title: 'Cannot Delete', message: (res && res.error) || 'Failed to delete vehicle.' });
          }
        } catch (err) {
          console.error('Error deleting car:', err);
          app.showAlert({ title: 'Cannot Delete', message: err.message || 'Failed to delete vehicle.' });
        }
      }
    }, 'deleting vehicle');
  },

  async printCarStockSheet(carId) {
    const car = this.cars.find(c => c.id === carId);
    if (!car) return;

    const inv = await window.api.getCarInventory(car.id) || [];
    const loadedItems = inv.filter(it => (it.cartons_loaded || 0) > 0);
    const totalCartons = loadedItems.reduce((sum, it) => sum + it.cartons_loaded, 0);
    const totalValue = loadedItems.reduce((sum, it) => sum + (it.loaded_value || 0), 0);

    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const date = new Date().toLocaleDateString('en-GB');

    const html = `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 6px 10px 0 10px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; box-sizing: border-box; line-height: 1.4;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 8px;">
          <h1 style="font-size: 17px; font-weight: 800; text-transform: uppercase; margin: 0; color: #000; letter-spacing: 0.5px;">${company}</h1>
          <p style="font-size: 9px; color: #000; margin: 2px 0 0 0; font-weight: 600;">Date: ${app.formatDateTime(new Date())} | Vehicle: ${car.car_number}</p>
        </div>

        <div style="text-align: center; margin: 4px 0 8px 0;">
          <span style="display: inline-block; padding: 3px 14px; background: #fff; border: 1.5px solid #000; border-radius: 9999px; font-size: 10.5px; font-weight: 800; color: #000; letter-spacing: 0.8px; text-transform: uppercase;">
            CAR LOADED STOCK INVENTORY SHEET
          </span>
        </div>

        <div class="a5-meta-box" style="display: flex; justify-content: space-between; font-size: 10.5px; margin-bottom: 8px; border: 1.5px solid #000; padding: 7px 11px; background: #fff; color: #000; line-height: 1.55;">
          <div>
            <div><strong style="color: #000;">Car / Van:</strong> <span style="font-weight: 800; color: #000;">${car.car_number}</span></div>
            <div><strong style="color: #000;">Driver / Salesman:</strong> ${car.driver_name}</div>
          </div>
          <div style="text-align: right; line-height: 1.5;">
            <div><strong style="color: #000;">Contact:</strong> ${car.phone || 'N/A'}</div>
          </div>
        </div>

        <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 8.5px; margin-top: 4px; margin-bottom: 8px; background: #fff;">
          <thead>
            <tr style="background: #fff; border-bottom: 1.5px solid #000;">
              <th style="border: 1px solid #000; padding: 5px 4px; text-align: left; width: 20px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">#</th>
              <th style="border: 1px solid #000; padding: 5px 6px; text-align: left; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Item Description</th>
              <th style="border: 1px solid #000; padding: 5px 5px; text-align: center; width: 55px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Spec</th>
              <th style="border: 1px solid #000; padding: 5px 5px; text-align: right; width: 65px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Loaded</th>
              <th style="border: 1px solid #000; padding: 5px 5px; text-align: right; width: 65px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Rate</th>
              <th style="border: 1px solid #000; padding: 5px 6px; text-align: right; width: 75px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${loadedItems.length === 0 ? `
              <tr><td colspan="6" style="border: 1px solid #000; padding: 12px; text-align: center; color: #000; font-weight: 600;">No items currently loaded in this vehicle.</td></tr>
            ` : loadedItems.map((it, idx) => {
              const isShoper = (it.package_type || '').toLowerCase() === 'shoper' || (it.carton_name && it.carton_name.toLowerCase().includes('shoper'));
              const unitAbbr = isShoper ? 'shopers' : 'ctns';
              const packSpec = isShoper ? `${it.pieces_per_carton} pcs/shoper` : `${it.pieces_per_carton} pcs`;
              return `
              <tr>
                <td style="border: 1px solid #000; padding: 4px 4px; font-size: 8px; color: #000;">${idx + 1}</td>
                <td style="border: 1px solid #000; padding: 4px 6px; font-size: 8.5px; font-weight: 700; color: #000;">
                  ${it.carton_name} ${isShoper ? '<span style="font-size: 7.5px; border: 1px solid #000; padding: 0.5px 3px; border-radius: 3px; font-weight: 800; margin-left: 3px;">SHOPER</span>' : ''}
                </td>
                <td style="border: 1px solid #000; padding: 4px 5px; text-align: center; font-size: 8px; color: #000;">${packSpec}</td>
                <td style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-weight: 700; font-size: 8.5px; color: #000;">${it.cartons_loaded} ${unitAbbr}</td>
                <td style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-size: 8.5px; color: #000;">Rs. ${it.carton_sale_price}</td>
                <td style="border: 1px solid #000; padding: 4px 6px; text-align: right; font-weight: 800; font-size: 8.5px; color: #000;">Rs. ${Math.round(it.loaded_value).toLocaleString()}</td>
              </tr>
            `;
            }).join('')}
          </tbody>
        </table>

        <div style="margin-top: 8px; display: flex; justify-content: space-between; align-items: center; border: 1.5px solid #000; background: #fff; padding: 6px 10px; font-size: 10px; font-weight: 800; color: #000;">
          <span>${(() => {
            const carCtns = loadedItems.filter(it => (it.package_type || '').toLowerCase() !== 'shoper' && !(it.carton_name && it.carton_name.toLowerCase().includes('shoper'))).reduce((sum, it) => sum + (it.cartons_loaded || 0), 0);
            const carShopers = loadedItems.filter(it => (it.package_type || '').toLowerCase() === 'shoper' || (it.carton_name && it.carton_name.toLowerCase().includes('shoper'))).reduce((sum, it) => sum + (it.cartons_loaded || 0), 0);
            if (carCtns > 0 && carShopers > 0) {
              return `TOTAL IN VEHICLE: ${carCtns + carShopers} UNITS (${carCtns} CARTONS, ${carShopers} SHOPERS)`;
            } else if (carShopers > 0) {
              return `TOTAL SHOPERS IN VEHICLE: ${carShopers}`;
            } else {
              return `TOTAL CARTONS IN VEHICLE: ${carCtns || totalCartons}`;
            }
          })()}</span>
          <span>ESTIMATED VALUE: Rs. ${Math.round(totalValue).toLocaleString()}</span>
        </div>

        <div class="a5-signatures" style="margin-top: 12px; display: flex; justify-content: space-between;">
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 38%; text-align: center; font-size: 9px; padding-top: 4px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Driver / Salesman
          </div>
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 38%; text-align: center; font-size: 9px; padding-top: 4px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Loading Supervisor
          </div>
        </div>
      </div>
    `;

    app.showA5Preview(html, `Car Stock Sheet - ${car.car_number} (A5)`);
  },

  async printLoadingGatePass(batchId) {
    const batch = await window.api.getCarLoadingBatch(batchId);
    if (!batch) return;

    let editChanges = null;
    try {
      const rawJson = batch.edit_changes_json || localStorage.getItem(`car_loading_edit_changes_${batchId}`);
      if (rawJson) {
        const parsed = JSON.parse(rawJson);
        if (Array.isArray(parsed) && parsed.length > 0) editChanges = parsed;
      }
    } catch (e) {}

    const html = this.buildLoadingGatePassHtml(batch, editChanges);
    app.showA5Preview(html, `Vehicle Loading Slip - ${batch.dispatch_no} (A5)`);
  },

  buildLoadingGatePassHtml(batch, editChanges = null) {
    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const hasItems = Array.isArray(batch.items) && batch.items.length > 0;
    const totalVal = hasItems
      ? batch.items.reduce((sum, it) => sum + ((Number(it.cartons_loaded) || 0) * (Number(it.sale_price) || 0)), 0)
      : (Array.isArray(editChanges) ? editChanges.reduce((sum, it) => sum + ((Number(it.new_qty) || 0) * (Number(it.sale_price) || 0)), 0) : 0);

    let totalCtns = hasItems
      ? (batch.total_ctns !== undefined ? batch.total_ctns : batch.items.filter(it => (it.package_type || '').toLowerCase() !== 'shoper' && !(it.carton_name && it.carton_name.toLowerCase().includes('shoper'))).reduce((sum, it) => sum + (Number(it.cartons_loaded) || 0), 0))
      : (Array.isArray(editChanges) ? editChanges.filter(it => (it.package_type || '').toLowerCase() !== 'shoper' && !(it.carton_name && it.carton_name.toLowerCase().includes('shoper'))).reduce((sum, it) => sum + (Number(it.new_qty) || 0), 0) : (batch.total_ctns || 0));

    let totalShopers = hasItems
      ? (batch.total_shopers !== undefined ? batch.total_shopers : batch.items.filter(it => (it.package_type || '').toLowerCase() === 'shoper' || (it.carton_name && it.carton_name.toLowerCase().includes('shoper'))).reduce((sum, it) => sum + (Number(it.cartons_loaded) || 0), 0))
      : (Array.isArray(editChanges) ? editChanges.filter(it => (it.package_type || '').toLowerCase() === 'shoper' || (it.carton_name && it.carton_name.toLowerCase().includes('shoper'))).reduce((sum, it) => sum + (Number(it.new_qty) || 0), 0) : (batch.total_shopers || 0));

    let totalLoadedSummary = '';
    if (totalCtns > 0 && totalShopers > 0) {
      totalLoadedSummary = `TOTAL LOADED: ${totalCtns + totalShopers} UNITS (${totalCtns} CARTONS, ${totalShopers} SHOPERS)`;
    } else if (totalShopers > 0) {
      totalLoadedSummary = `TOTAL SHOPERS LOADED: ${totalShopers}`;
    } else {
      totalLoadedSummary = `TOTAL CARTONS LOADED: ${totalCtns || batch.total_cartons || 0}`;
    }

    return `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 6px 10px 0 10px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; box-sizing: border-box; line-height: 1.4;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 8px;">
          <h1 style="font-size: 17px; font-weight: 800; text-transform: uppercase; margin: 0; color: #000; letter-spacing: 0.5px;">${company}</h1>
          <p style="font-size: 9px; color: #000; margin: 2px 0 0 0; font-weight: 600;">Slip #: ${batch.dispatch_no} | Date &amp; Time: ${app.formatDateTime(batch.date, batch.created_at)}</p>
        </div>

        <div style="text-align: center; margin: 4px 0 8px 0;">
          <span style="display: inline-block; padding: 3px 14px; background: #fff; border: 1.5px solid #000; border-radius: 9999px; font-size: 10.5px; font-weight: 800; color: #000; letter-spacing: 0.8px; text-transform: uppercase;">
            ${editChanges ? (batch._isPreLoadPreview ? 'VEHICLE LOADING SLIP' : 'VEHICLE LOADING SLIP (EDITED)') : 'VEHICLE LOADING SLIP'}
          </span>
        </div>

        <div class="a5-meta-box" style="display: flex; justify-content: space-between; font-size: 10.5px; margin-bottom: 8px; border: 1.5px solid #000; padding: 7px 11px; background: #fff; color: #000; line-height: 1.55;">
          <div>
            <div><strong style="color: #000;">Vehicle:</strong> <span style="font-weight: 800; color: #000;">${batch.car_number}</span></div>
            <div><strong style="color: #000;">Driver:</strong> ${batch.driver_name}</div>
          </div>
          <div style="text-align: right; line-height: 1.5;">
            <div><strong style="color: #000;">Driver Phone:</strong> ${batch.phone || 'N/A'}</div>
          </div>
        </div>

        <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 8.5px; margin-top: 4px; margin-bottom: 8px; background: #fff;">
          <thead>
            <tr style="background: #fff; border-bottom: 1.5px solid #000;">
              <th style="border: 1px solid #000; padding: 5px 4px; text-align: left; width: 18px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">#</th>
              <th style="border: 1px solid #000; padding: 5px 5px; text-align: left; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Item Description</th>
              <th style="border: 1px solid #000; padding: 5px 4px; text-align: center; width: 46px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Packing</th>
              ${editChanges ? `
                <th style="border: 1px solid #000; padding: 5px 4px; text-align: right; width: 46px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">${batch._isPreLoadPreview ? 'Plan' : 'Prev'}</th>
                <th style="border: 1px solid #000; padding: 5px 4px; text-align: right; width: 58px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Change</th>
                <th style="border: 1px solid #000; padding: 5px 4px; text-align: right; width: 48px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">${batch._isPreLoadPreview ? 'Loaded' : 'Total'}</th>
              ` : `
                <th style="border: 1px solid #000; padding: 5px 4px; text-align: center; width: 38px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Prev.</th>
                <th style="border: 1px solid #000; padding: 5px 4px; text-align: center; width: 38px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">New</th>
                <th style="border: 1px solid #000; padding: 5px 4px; text-align: center; width: 42px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Total</th>
              `}
              <th style="border: 1px solid #000; padding: 5px 4px; text-align: right; width: 48px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Rate</th>
              <th style="border: 1px solid #000; padding: 5px 5px; text-align: right; width: 58px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">${editChanges ? 'Amount' : 'Total'}</th>
            </tr>
          </thead>
          <tbody>
            ${editChanges ? editChanges.map((it, idx) => {
              const isShoper = (it.package_type || '').toLowerCase() === 'shoper' || (it.carton_name && it.carton_name.toLowerCase().includes('shoper'));
              const unitAbbr = isShoper ? 'shopers' : 'ctns';
              const packSpec = isShoper ? `${it.pieces_per_carton} pcs/shoper` : `${it.pieces_per_carton} pcs`;
              const delta = Number(it.delta) || 0;
              let changeText = '0';
              if (delta > 0) {
                changeText = it.prev_qty === 0 ? `+${delta} ${unitAbbr} (New)` : `+${delta} ${unitAbbr}`;
              } else if (delta < 0) {
                changeText = it.new_qty === 0 ? `${delta} ${unitAbbr} (Removed)` : `${delta} ${unitAbbr}`;
              }
              return `
              <tr>
                <td style="border: 1px solid #000; padding: 4px 4px; font-size: 8px; color: #000;">${idx + 1}</td>
                <td style="border: 1px solid #000; padding: 4px 6px; font-size: 8.5px; font-weight: 700; color: #000;">
                  ${it.carton_name} ${isShoper ? '<span style="font-size: 7.5px; border: 1px solid #000; padding: 0.5px 3px; border-radius: 3px; font-weight: 800; margin-left: 3px;">SHOPER</span>' : ''}
                </td>
                <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-size: 8px; color: #000;">${packSpec}</td>
                <td style="border: 1px solid #000; padding: 4px 4px; text-align: right; font-size: 8px; color: #000;">${it.prev_qty || 0} ${unitAbbr}</td>
                <td style="border: 1px solid #000; padding: 4px 4px; text-align: right; font-weight: 800; font-size: 8px; color: #000;">${changeText}</td>
                <td style="border: 1px solid #000; padding: 4px 4px; text-align: right; font-weight: 800; font-size: 8.5px; color: #000;">${it.new_qty} ${unitAbbr}</td>
                <td style="border: 1px solid #000; padding: 4px 4px; text-align: right; font-size: 8.5px; color: #000;">Rs. ${it.sale_price}</td>
                <td style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-weight: 800; font-size: 8.5px; color: #000;">Rs. ${Math.round(it.new_qty * (it.sale_price || 0)).toLocaleString()}</td>
              </tr>
              `;
            }).join('') : (batch.items || []).map((it, idx) => {
              const isShoper = (it.package_type || '').toLowerCase() === 'shoper' || (it.carton_name && it.carton_name.toLowerCase().includes('shoper'));
              const packSpec = isShoper ? `${it.pieces_per_carton} pcs/shoper` : `${it.pieces_per_carton} pcs`;
              const carInv = (this.carInventories && Array.isArray(this.carInventories[batch.car_id])) ? this.carInventories[batch.car_id] : [];
              const invMatch = carInv.find(x => Number(x.carton_id) === Number(it.carton_id));
              const currentInCar = invMatch ? (Number(invMatch.cartons_loaded) || 0) : 0;
              const newQty = Number(it.cartons_loaded) || 0;
              const prevQty = it.prev_qty !== undefined ? Number(it.prev_qty) : Math.max(0, currentInCar - newQty);
              const totalQty = prevQty + newQty;
              return `
              <tr>
                <td style="border: 1px solid #000; padding: 4px 4px; font-size: 8px; color: #000;">${idx + 1}</td>
                <td style="border: 1px solid #000; padding: 4px 6px; font-size: 8.5px; font-weight: 700; color: #000;">
                  ${it.carton_name} ${isShoper ? '<span style="font-size: 7.5px; border: 1px solid #000; padding: 0.5px 3px; border-radius: 3px; font-weight: 800; margin-left: 3px;">SHOPER</span>' : ''}
                </td>
                <td style="border: 1px solid #000; padding: 4px 5px; text-align: center; font-size: 8px; color: #000;">${packSpec}</td>
                <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-size: 8.5px; color: #000;">${prevQty}</td>
                <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-weight: 700; font-size: 8.5px; color: #000;">${newQty}</td>
                <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-weight: 800; font-size: 8.5px; color: #000;">${totalQty}</td>
                <td style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-size: 8.5px; color: #000;">Rs. ${it.sale_price}</td>
                <td style="border: 1px solid #000; padding: 4px 6px; text-align: right; font-weight: 800; font-size: 8.5px; color: #000;">Rs. ${Math.round(it.cartons_loaded * (it.sale_price || 0)).toLocaleString()}</td>
              </tr>
            `;
            }).join('')}
          </tbody>
        </table>

        <div style="margin-top: 8px; display: flex; justify-content: space-between; align-items: center; border: 1.5px solid #000; background: #fff; padding: 6px 10px; font-size: 10px; font-weight: 800; color: #000;">
          <span>${totalLoadedSummary}</span>
          <span>ESTIMATED VALUE: Rs. ${Math.round(totalVal).toLocaleString()}</span>
        </div>

        <div class="a5-signatures" style="margin-top: 12px; display: flex; justify-content: space-between;">
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 38%; text-align: center; font-size: 9px; padding-top: 4px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Driver / Receiver
          </div>
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 38%; text-align: center; font-size: 9px; padding-top: 4px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Security / Gate Officer
          </div>
        </div>
      </div>
    `;
  },

  renderPreLoadingSlipsView() {
    let list = this.getPreLoadingSlips();
    if (this.searchQuery) {
      const q = this.searchQuery.toLowerCase();
      list = list.filter(slip => {
        const car = (this.cars || []).find(c => Number(c.id) === Number(slip.car_id));
        return (slip.slip_no || '').toLowerCase().includes(q) ||
               (car && (car.car_number || '').toLowerCase().includes(q)) ||
               (car && (car.driver_name || '').toLowerCase().includes(q)) ||
               (slip.notes || '').toLowerCase().includes(q);
      });
    }

    if (list.length === 0) {
      return `
        <div class="p-12 text-center text-slate-400 flex flex-col items-center justify-center flex-1">
          <i data-lucide="clipboard-list" class="w-12 h-12 mb-3 text-slate-300"></i>
          <h4 class="text-sm font-black text-slate-600">${this.searchQuery ? 'No matching pre-loading slips found' : 'No pre-loading slips yet'}</h4>
          <p class="text-xs text-slate-400 mt-1">${this.searchQuery ? `No records matched "${this.searchQuery}"` : 'Click "New Loading Slips" above to create a planned loading list.'}</p>
          ${this.searchQuery
            ? `<button onclick="CarLoading.clearSearch()" class="text-xs text-blue-600 font-bold mt-2 underline cursor-pointer">Clear Search</button>`
            : `<button onclick="CarLoading.openNewLoadingSlipModal()" class="mt-3 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black cursor-pointer shadow-xs">+ New Loading Slips</button>`}
        </div>
      `;
    }

    let totalPlannedUnits = 0;
    let totalPlannedCtns = 0;
    let totalPlannedShopers = 0;
    list.forEach(slip => {
      (slip.items || []).forEach(it => {
        const qty = Number(it.planned_qty) || 0;
        const c = (this.cartons || []).find(x => Number(x.id) === Number(it.carton_id));
        const isShp = (c?.package_type || '').toLowerCase() === 'shoper';
        totalPlannedUnits += qty;
        if (isShp) totalPlannedShopers += qty;
        else totalPlannedCtns += qty;
      });
    });

    return `
      <div class="overflow-x-auto flex-1">
        <table class="w-full text-left text-xs border-collapse">
          <thead class="sticky top-0 z-20 bg-amber-100 text-[11px] font-black uppercase tracking-wider text-amber-950 shadow-xs border-b-2 border-amber-300 select-none">
            <tr class="bg-amber-100 border-b-2 border-amber-300">
              <th class="bg-amber-100 py-2.5 px-2 text-center w-10 border-r border-amber-200 text-amber-950 font-black">#</th>
              <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 text-amber-950 font-black">Pre-Slip #</th>
              <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 text-amber-950 font-black whitespace-nowrap">Date</th>
              <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 text-amber-950 font-black">Vehicle</th>
              <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 text-amber-950 font-black">Driver</th>
              <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 text-amber-950 font-black">Planned Items</th>
              <th class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 text-amber-950 font-black">Planned Qty</th>
              <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 text-amber-950 font-black">Notes</th>
              <th class="bg-amber-100 py-2.5 px-3 text-center text-amber-950 font-black">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
            ${list.map((slip, idx) => {
              const car = (this.cars || []).find(c => Number(c.id) === Number(slip.car_id));
              let slipCtns = 0;
              let slipShopers = 0;
              const itemsText = (slip.items || []).map(it => {
                const qty = Number(it.planned_qty) || 0;
                const c = (this.cartons || []).find(x => Number(x.id) === Number(it.carton_id));
                const isShp = (c?.package_type || '').toLowerCase() === 'shoper';
                if (isShp) slipShopers += qty;
                else slipCtns += qty;
                return `${c ? c.carton_name : 'Item'} (${qty})`;
              }).join(', ');
              const qtyLabel = (slipShopers > 0 && slipCtns > 0)
                ? `${slipCtns} ctns, ${slipShopers} shopers`
                : (slipShopers > 0 ? `${slipShopers} shopers` : `${slipCtns} ctns`);

              return `
                <tr class="hover:bg-amber-50/40 transition-colors">
                  <td class="py-1.5 px-2 text-center text-slate-400 font-bold border-r border-slate-200 text-xs">${idx + 1}</td>
                  <td class="py-1.5 px-3 font-mono font-bold text-amber-800 text-xs border-r border-slate-200 whitespace-nowrap">${slip.slip_no}</td>
                  <td class="py-1.5 px-3 font-mono text-slate-600 text-[11px] border-r border-slate-200 whitespace-nowrap">${app.formatDateOnly ? app.formatDateOnly(slip.date) : slip.date}</td>
                  <td class="py-1.5 px-3 font-black text-slate-900 text-xs border-r border-slate-200">${car ? car.car_number : 'Vehicle'}</td>
                  <td class="py-1.5 px-3 font-bold text-slate-700 text-xs border-r border-slate-200">${car ? (car.driver_name || '-') : '-'}</td>
                  <td class="py-1.5 px-3 text-slate-700 text-[11px] border-r border-slate-200 max-w-xs truncate" title="${itemsText.replace(/"/g, '&quot;')}">${itemsText || '-'}</td>
                  <td class="py-1.5 px-3 text-right font-black text-blue-700 text-xs tabular-nums border-r border-slate-200 whitespace-nowrap">${qtyLabel}</td>
                  <td class="py-1.5 px-3 text-slate-400 text-[10px] border-r border-slate-200">${slip.notes || ''}</td>
                  <td class="py-1.5 px-3 text-center whitespace-nowrap">
                    <div class="flex items-center justify-center gap-1.5">
                      <button type="button" onclick="CarLoading.startLoadNowFromPreSlip('${slip.id}')"
                              class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer shadow-2xs active:scale-95"
                              title="Start Scanning & Load Car">
                        <i data-lucide="scan-barcode" class="w-3.5 h-3.5"></i> Load Now
                      </button>
                      <button type="button" onclick="CarLoading.printPreLoadingSlip('${slip.id}')"
                              class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                              title="Print Pre-Loading Slip (A5)">
                        <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                      </button>
                      <button type="button" onclick="CarLoading.openNewLoadingSlipModal('${slip.id}')"
                              class="w-7 h-7 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                              title="Edit Pre-Loading Slip">
                        <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                      </button>
                      <button type="button" onclick="CarLoading.deletePreLoadingSlip('${slip.id}')"
                              class="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/70 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                              title="Delete Pre-Loading Slip">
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
              <td class="py-2.5 px-3 border-r border-slate-300 text-left" colspan="6">
                <div class="flex items-center gap-1.5 font-black text-slate-900 text-xs uppercase tracking-wider">
                  <span class="text-amber-700 font-black">TOTAL:</span>
                  <span>${list.length} ${list.length === 1 ? 'PRE-LOADING SLIP' : 'PRE-LOADING SLIPS'}</span>
                </div>
              </td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-right font-black text-blue-800 text-xs tabular-nums">
                ${totalPlannedUnits.toLocaleString()} units <span class="text-slate-500 font-bold text-[10px]">(${totalPlannedCtns} ctns, ${totalPlannedShopers} shopers)</span>
              </td>
              <td class="py-2.5 px-3 border-r border-slate-300 text-center text-slate-400 font-bold">-</td>
              <td class="py-2.5 px-3"></td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  },

  printPreLoadingSlip(slipId) {
    const slip = this.getPreLoadingSlips().find(s => String(s.id) === String(slipId));
    if (!slip) return;
    const car = (this.cars || []).find(c => Number(c.id) === Number(slip.car_id));
    const preBatch = {
      dispatch_no: `${slip.slip_no} (PRE-LOADING)`,
      date: slip.date,
      created_at: slip.created_at || new Date().toISOString(),
      car_number: car ? car.car_number : 'Vehicle',
      driver_name: car ? (car.driver_name || '') : '',
      phone: car ? (car.phone || '') : '',
      notes: slip.notes || '',
      items: (slip.items || []).map(it => {
        const c = (this.cartons || []).find(x => Number(x.id) === Number(it.carton_id));
        return {
          carton_id: it.carton_id,
          carton_name: c ? c.carton_name : 'Item',
          package_type: c ? (c.package_type || 'carton') : 'carton',
          pieces_per_carton: c ? (c.pieces_per_carton || 1) : 1,
          cartons_loaded: Number(it.planned_qty) || 0,
          sale_price: Number(c?.carton_sale_price) || 0
        };
      })
    };
    app.showA5Preview(this.buildLoadingGatePassHtml(preBatch), `Pre-Loading Slip - ${slip.slip_no} (A5)`);
  },

  // =========================================================================
  // PRE-LOADING SLIPS & LIVE SCAN VERIFICATION ("Load Now")
  // =========================================================================
  getPreLoadingSlips() {
    try {
      const list = (window.storage && typeof window.storage.get === 'function')
        ? window.storage.get('icecream_pre_loading_slips')
        : JSON.parse(localStorage.getItem('icecream_pre_loading_slips') || '[]');
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  },

  savePreLoadingSlips(list) {
    try {
      const clean = Array.isArray(list) ? list : [];
      if (window.storage && typeof window.storage.set === 'function') {
        window.storage.set('icecream_pre_loading_slips', clean);
      } else {
        const jsonStr = JSON.stringify(clean);
        localStorage.setItem('icecream_pre_loading_slips', jsonStr);
        if (window.api && window.api.setKv) {
          window.api.setKv('icecream_pre_loading_slips', jsonStr);
        }
      }
    } catch (e) {}
  },

  openNewLoadingSlipModal(slipId = null) {
    if (!this.cars || this.cars.length === 0) {
      return app.showAlert({ title: 'No Cars Found', message: 'Please add a delivery car/van first.' });
    }
    const existing = slipId ? this.getPreLoadingSlips().find(s => String(s.id) === String(slipId)) : null;
    const today = new Date().toISOString().split('T')[0];
    this._preSlipDraft = existing
      ? JSON.parse(JSON.stringify(existing))
      : {
          id: 'pre_' + Date.now(),
          slip_no: 'PRE-' + String(Date.now()).slice(-6),
          car_id: this.selectedCarId || this.cars[0].id,
          date: today,
          notes: '',
          items: []
        };
    this.renderPreSlipBuilderModal();
  },

  renderPreSlipBuilderModal() {
    const modalEl = document.getElementById('car-modal-container');
    if (!modalEl || !this._preSlipDraft) return;
    const draft = this._preSlipDraft;
    const availableCartons = (this.cartons || []).filter(c => (Number(c.factory_carton_stock) || 0) > 0);
    const totalPlanned = (draft.items || []).reduce((s, it) => s + (Number(it.planned_qty) || 0), 0);

    modalEl.innerHTML = `
      <div id="pre-slip-create-modal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1250] p-4" onclick="if(event.target===this) CarLoading.closeModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-3xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
          <div class="px-6 py-4 bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 flex justify-between items-center shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-slate-950/10 flex items-center justify-center font-black shrink-0">
                <i data-lucide="clipboard-list" class="w-5 h-5"></i>
              </div>
              <div>
                <h3 class="text-base font-black tracking-tight leading-snug">Pre-Loading Slip (${draft.slip_no})</h3>
                <p class="text-[11px] font-bold text-slate-900/75 leading-none mt-0.5">Select stock items to be loaded, then click Load Now to scan &amp; verify</p>
              </div>
            </div>
            <button type="button" onclick="CarLoading.closeModal()" class="w-8 h-8 rounded-lg bg-slate-950/10 hover:bg-slate-950/20 flex items-center justify-center cursor-pointer">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>

          <div class="p-5 space-y-4 overflow-y-auto custom-scrollbar flex-1">
            <!-- Car, Date, Notes -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-[10.5px] font-black uppercase text-slate-500 tracking-wider mb-1">Vehicle / Car *</label>
                <select id="pre-slip-car" onchange="CarLoading._preSlipDraft.car_id = Number(this.value)"
                        class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-black text-slate-900 outline-none focus:bg-white focus:border-amber-500">
                  ${this.cars.map(c => `<option value="${c.id}" ${Number(draft.car_id) === Number(c.id) ? 'selected' : ''}>${c.car_number} (${c.driver_name || 'N/A'})</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-[10.5px] font-black uppercase text-slate-500 tracking-wider mb-1">Loading Date *</label>
                <input type="date" id="pre-slip-date" value="${draft.date}" onchange="CarLoading._preSlipDraft.date = this.value"
                       class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-500">
              </div>
              <div>
                <label class="block text-[10.5px] font-black uppercase text-slate-500 tracking-wider mb-1">Notes (Optional)</label>
                <input type="text" id="pre-slip-notes" value="${(draft.notes || '').replace(/"/g, '&quot;')}" oninput="CarLoading._preSlipDraft.notes = this.value" placeholder="Remarks..."
                       class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-500">
              </div>
            </div>

            <!-- Filter Stock Items Bar -->
            <div class="flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl">
              <div class="relative flex-1">
                <i data-lucide="search" class="w-4 h-4 text-amber-600 absolute left-3 top-1/2 -translate-y-1/2"></i>
                <input type="text" id="pre-slip-search" autocomplete="off" placeholder="Filter stock items by name..."
                       oninput="CarLoading.filterPreSlipTable(this.value)"
                       class="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 outline-none focus:border-amber-500">
              </div>
              <span class="text-[11px] font-bold text-slate-500 px-2 shrink-0">Adjust quantities below (0 = not included)</span>
            </div>

            <!-- All Available Stock Items Table -->
            <div class="border border-slate-200 rounded-xl overflow-hidden">
              <table class="w-full text-left text-xs border-collapse">
                <thead class="bg-slate-100 text-[10px] font-black uppercase text-slate-600 border-b border-slate-200 sticky top-0 z-10">
                  <tr>
                    <th class="py-2 px-2.5 w-10 text-center border-r border-slate-200">#</th>
                    <th class="py-2 px-2.5 border-r border-slate-200">Stock Item</th>
                    <th class="py-2 px-2.5 text-right border-r border-slate-200">Warehouse Stock</th>
                    <th class="py-2 px-2.5 text-center border-r border-slate-200 w-40">Qty to Load</th>
                  </tr>
                </thead>
                <tbody id="pre-slip-items-tbody" class="divide-y divide-slate-100 font-semibold text-slate-700 bg-white">
                  ${availableCartons.length === 0 ? `
                    <tr><td colspan="4" class="py-8 text-center text-slate-400 text-xs">No warehouse stock available to load.</td></tr>
                  ` : availableCartons.map((c, idx) => {
                    const existing = (draft.items || []).find(it => Number(it.carton_id) === Number(c.id));
                    const qty = existing ? (Number(existing.planned_qty) || 0) : 0;
                    const stock = Number(c.factory_carton_stock) || 0;
                    const isShoper = (c.package_type || '').toLowerCase() === 'shoper';
                    const unit = isShoper ? 'shopers' : 'ctns';
                    return `
                      <tr data-pre-name="${(c.carton_name || '').toLowerCase().replace(/"/g, '&quot;')}" class="${qty > 0 ? 'bg-amber-50/70' : 'hover:bg-slate-50'}">
                        <td class="py-1 px-2.5 text-center text-slate-400 border-r border-slate-200 text-[11px]">${idx + 1}</td>
                        <td class="py-1 px-2.5 border-r border-slate-200 font-black text-slate-900 text-xs">
                          ${c.carton_name}
                          <span class="ml-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${isShoper ? 'bg-sky-100 text-sky-800' : 'bg-purple-100 text-purple-800'}">${isShoper ? 'SHOPER' : 'CARTON'}</span>
                        </td>
                        <td class="py-1 px-2.5 text-right font-mono text-purple-700 font-bold border-r border-slate-200 text-[11px]">${stock} ${unit}</td>
                        <td class="py-1 px-2.5 border-r border-slate-200">
                          <div class="flex items-center justify-center gap-1">
                            <button type="button" onclick="CarLoading.adjustPreSlipItemQty(${c.id}, -1)" class="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 font-black text-slate-700 cursor-pointer text-xs">-</button>
                            <input type="number" min="0" max="${stock}" value="${qty || ''}" placeholder="0" id="pre-qty-inp-${c.id}"
                                   onchange="CarLoading.setPreSlipItemQtyDirect(${c.id}, this.value)"
                                   class="w-14 text-center py-0.5 text-xs border border-slate-300 rounded-md font-black text-slate-900 outline-none focus:border-amber-500">
                            <button type="button" onclick="CarLoading.adjustPreSlipItemQty(${c.id}, 1)" class="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 font-black text-slate-700 cursor-pointer text-xs">+</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div class="text-xs font-black text-slate-700">
              Total Planned: <span id="pre-slip-total-planned" class="text-amber-700">${draft.items.length} items (${totalPlanned} units)</span>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" onclick="CarLoading.closeModal()" class="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold cursor-pointer">Cancel</button>
              <button type="button" onclick="CarLoading.saveCurrentPreSlip(false)" class="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black cursor-pointer shadow-sm">
                Save Pre-Loading Slip
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons({ root: modalEl });
  },

  filterPreSlipTable(query = '') {
    const q = (query || '').trim().toLowerCase();
    document.querySelectorAll('#pre-slip-items-tbody tr[data-pre-name]').forEach(row => {
      const name = row.getAttribute('data-pre-name') || '';
      row.classList.toggle('hidden', Boolean(q && !name.includes(q)));
    });
  },

  adjustPreSlipItemQty(cartonId, delta) {
    if (!this._preSlipDraft) return;
    const existing = this._preSlipDraft.items.find(it => Number(it.carton_id) === Number(cartonId));
    const cur = existing ? (Number(existing.planned_qty) || 0) : 0;
    this.setPreSlipItemQtyDirect(cartonId, cur + delta);
  },

  setPreSlipItemQtyDirect(cartonId, val) {
    if (!this._preSlipDraft) return;
    const c = (this.cartons || []).find(x => Number(x.id) === Number(cartonId));
    const stock = Number(c?.factory_carton_stock) || 0;
    const qty = Math.max(0, Math.min(stock, Number(val) || 0));

    const idx = this._preSlipDraft.items.findIndex(it => Number(it.carton_id) === Number(cartonId));
    if (qty > 0) {
      if (idx >= 0) this._preSlipDraft.items[idx].planned_qty = qty;
      else this._preSlipDraft.items.push({ carton_id: Number(cartonId), planned_qty: qty });
    } else if (idx >= 0) {
      this._preSlipDraft.items.splice(idx, 1);
    }

    const inp = document.getElementById(`pre-qty-inp-${cartonId}`);
    if (inp) {
      inp.value = qty || '';
      const row = inp.closest('tr');
      if (row) {
        row.classList.toggle('bg-amber-50/70', qty > 0);
      }
    }
    const totalEl = document.getElementById('pre-slip-total-planned');
    if (totalEl) {
      const totalPlanned = this._preSlipDraft.items.reduce((s, it) => s + (Number(it.planned_qty) || 0), 0);
      totalEl.textContent = `${this._preSlipDraft.items.length} items (${totalPlanned} units)`;
    }
  },

  selectFirstPreSlipMatch() {
    if (this._preSlipSearchMatches && this._preSlipSearchMatches.length > 0) {
      this.addItemToPreSlip(this._preSlipSearchMatches[0].id);
    }
  },

  addItemToPreSlip(cartonId) {
    if (!this._preSlipDraft) return;
    const c = (this.cartons || []).find(x => Number(x.id) === Number(cartonId));
    if (!c) return;
    const stock = Number(c.factory_carton_stock) || 0;
    if (stock <= 0) {
      app.showToast(`${c.carton_name} is out of warehouse stock.`, 'warning');
      return;
    }
    const existing = this._preSlipDraft.items.find(it => Number(it.carton_id) === Number(cartonId));
    if (existing) {
      if (existing.planned_qty < stock) existing.planned_qty += 1;
      else app.showToast(`Max warehouse stock (${stock}) reached for ${c.carton_name}.`, 'warning');
    } else {
      this._preSlipDraft.items.push({ carton_id: Number(cartonId), planned_qty: 1 });
    }
    this.renderPreSlipBuilderModal();
  },

  updatePreSlipItemQty(cartonId, delta) {
    if (!this._preSlipDraft) return;
    const item = this._preSlipDraft.items.find(it => Number(it.carton_id) === Number(cartonId));
    if (!item) return;
    const c = (this.cartons || []).find(x => Number(x.id) === Number(cartonId));
    const stock = Number(c?.factory_carton_stock) || 0;
    item.planned_qty = Math.max(1, Math.min(stock, (Number(item.planned_qty) || 1) + delta));
    this.renderPreSlipBuilderModal();
  },

  setPreSlipItemQty(cartonId, val) {
    if (!this._preSlipDraft) return;
    const item = this._preSlipDraft.items.find(it => Number(it.carton_id) === Number(cartonId));
    if (!item) return;
    const c = (this.cartons || []).find(x => Number(x.id) === Number(cartonId));
    const stock = Number(c?.factory_carton_stock) || 0;
    item.planned_qty = Math.max(1, Math.min(stock, Number(val) || 1));
    this.renderPreSlipBuilderModal();
  },

  removePreSlipItem(cartonId) {
    if (!this._preSlipDraft) return;
    this._preSlipDraft.items = this._preSlipDraft.items.filter(it => Number(it.carton_id) !== Number(cartonId));
    this.renderPreSlipBuilderModal();
  },

  saveCurrentPreSlip(startLoadNow = false) {
    const draft = this._preSlipDraft;
    if (!draft) return;
    if (!draft.items || draft.items.length === 0) {
      app.showAlert({ title: 'No Items Added', message: 'Please add at least one stock item to the pre-loading slip.' });
      return;
    }

    const commitSave = () => {
      const list = this.getPreLoadingSlips();
      const idx = list.findIndex(s => String(s.id) === String(draft.id));
      if (idx >= 0) list[idx] = draft;
      else list.unshift(draft);
      this.savePreLoadingSlips(list);
      this._preSlipDraft = null;

      if (startLoadNow) {
        this.startLoadNowFromPreSlip(draft.id);
      } else {
        this.closeModal();
        app.showToast(`Pre-Loading Slip ${draft.slip_no} saved! Click "Load Now" when ready to scan.`, 'success');
        this.switchTab('pre-slips');
      }
    };

    if (startLoadNow) {
      commitSave();
      return;
    }

    const car = (this.cars || []).find(c => Number(c.id) === Number(draft.car_id));
    const preBatch = {
      dispatch_no: `${draft.slip_no} (PRE-LOADING)`,
      date: draft.date,
      created_at: new Date().toISOString(),
      car_number: car ? car.car_number : 'Vehicle',
      driver_name: car ? (car.driver_name || '') : '',
      notes: draft.notes || '',
      items: draft.items.map(it => {
        const c = (this.cartons || []).find(x => Number(x.id) === Number(it.carton_id));
        return {
          carton_id: it.carton_id,
          carton_name: c ? c.carton_name : 'Item',
          package_type: c ? (c.package_type || 'carton') : 'carton',
          pieces_per_carton: c ? (c.pieces_per_carton || 1) : 1,
          cartons_loaded: Number(it.planned_qty) || 0,
          sale_price: Number(c?.carton_sale_price) || 0
        };
      })
    };

    const html = this.buildLoadingGatePassHtml(preBatch);
    app.showA5Preview(html, `Pre-Loading Slip Preview - ${draft.slip_no}`, {
      confirmText: 'Confirm & Save Slip',
      cancelText: 'Back to Edit',
      onConfirm: commitSave
    });
  },

  deletePreLoadingSlip(slipId) {
    const list = this.getPreLoadingSlips();
    const slip = list.find(s => String(s.id) === String(slipId));
    if (!slip) return;
    app.showConfirm({
      title: 'Delete Pre-Loading Slip?',
      message: `Remove pre-loading slip <b>${slip.slip_no}</b>?`,
      confirmText: 'Delete',
      confirmColor: 'red',
      onConfirm: () => {
        this.savePreLoadingSlips(list.filter(s => String(s.id) !== String(slipId)));
        this.renderUI();
      }
    });
  },

  startLoadNowFromPreSlip(slipId) {
    const slip = this.getPreLoadingSlips().find(s => String(s.id) === String(slipId));
    if (!slip) return;
    this._activeLoadNow = {
      slipId: slip.id,
      slip_no: slip.slip_no,
      car_id: Number(slip.car_id),
      date: slip.date || new Date().toISOString().split('T')[0],
      notes: slip.notes || '',
      items: (slip.items || []).map(it => {
        const c = (this.cartons || []).find(x => Number(x.id) === Number(it.carton_id));
        return {
          carton_id: Number(it.carton_id),
          carton_name: c ? c.carton_name : 'Item',
          package_type: c ? (c.package_type || 'carton') : 'carton',
          pieces_per_carton: c ? (c.pieces_per_carton || 1) : 1,
          factory_stock: Number(c?.factory_carton_stock) || 0,
          planned_qty: Number(it.planned_qty) || 0,
          loaded_qty: 0
        };
      })
    };
    this.renderLoadNowScanModal();
  },

  renderLoadNowScanModal() {
    const modalEl = document.getElementById('car-modal-container');
    const session = this._activeLoadNow;
    if (!modalEl || !session) return;

    const car = (this.cars || []).find(c => Number(c.id) === Number(session.car_id));
    const fullyLoadedItems = session.items.filter(it => it.planned_qty > 0 && it.loaded_qty >= it.planned_qty).length;
    const totalPlannedItems = session.items.filter(it => it.planned_qty > 0).length;
    const totalLoadedUnits = session.items.reduce((s, it) => s + (Number(it.loaded_qty) || 0), 0);
    const totalPlannedUnits = session.items.reduce((s, it) => s + (Number(it.planned_qty) || 0), 0);

    modalEl.innerHTML = `
      <div id="pre-load-scan-modal" class="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-[1300] p-4">
        <div class="bg-white rounded-2xl shadow-2xl max-w-4xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
          <!-- Header -->
          <div class="px-6 py-4 bg-gradient-to-r from-emerald-700 to-teal-700 text-white flex justify-between items-center shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <i data-lucide="scan-barcode" class="w-5 h-5"></i>
              </div>
              <div>
                <h3 class="text-base font-black tracking-tight">Load Now — Scan &amp; Verify (${session.slip_no})</h3>
                <p class="text-xs text-emerald-100 font-semibold">${car ? `${car.car_number} (${car.driver_name || ''})` : 'Vehicle'} • Date: ${session.date}</p>
              </div>
            </div>
            <div class="flex items-center gap-3">
              <div class="px-3 py-1 rounded-xl bg-white/15 text-xs font-black">
                ${fullyLoadedItems} / ${totalPlannedItems} Items Ready • ${totalLoadedUnits} / ${totalPlannedUnits} Units
              </div>
              <button type="button" onclick="CarLoading.closeLoadNowModal()" class="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer">
                <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
              </button>
            </div>
          </div>

          <!-- Scanner Bar -->
          <div class="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row items-center gap-3 shrink-0">
            <div class="relative flex-1 w-full">
              <i data-lucide="scan-barcode" class="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2"></i>
              <input type="text" id="pre-load-barcode-input" autofocus
                     onkeydown="if(event.key==='Enter'){event.preventDefault(); CarLoading.handlePreLoadScanBarcode(this.value); this.value='';}"
                     placeholder="Scan carton barcode here to mark items as loaded..."
                     class="w-full pl-10 pr-4 py-2.5 bg-white border-2 border-emerald-400 rounded-xl text-sm font-black text-slate-900 outline-none focus:ring-2 focus:ring-emerald-200 shadow-xs">
            </div>
            <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-black shrink-0">
              <span class="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span> Scanner Active
            </span>
          </div>

          <!-- Items Verification Table -->
          <div class="flex-1 overflow-y-auto custom-scrollbar p-4">
            <div class="border border-slate-200 rounded-xl overflow-hidden">
              <table class="w-full text-left text-xs border-collapse">
                <thead class="bg-amber-100 text-[10.5px] font-black uppercase text-amber-950 border-b-2 border-amber-300 sticky top-0">
                  <tr>
                    <th class="py-2.5 px-3 w-10 text-center border-r border-amber-200">#</th>
                    <th class="py-2.5 px-3 border-r border-amber-200">Item</th>
                    <th class="py-2.5 px-3 text-center border-r border-amber-200">Planned</th>
                    <th class="py-2.5 px-3 text-center border-r border-amber-200 w-44">Scanned / Loaded</th>
                    <th class="py-2.5 px-3 text-center">Verification Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 font-semibold text-slate-700 bg-white">
                  ${session.items.map((it, idx) => {
                    const isShoper = (it.package_type || '').toLowerCase() === 'shoper';
                    const unit = isShoper ? 'shopers' : 'ctns';
                    const diff = it.loaded_qty - it.planned_qty;
                    let statusHtml = '';
                    if (it.planned_qty > 0 && diff === 0) {
                      statusHtml = `
                        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-300 font-black text-xs">
                          <i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i> ${it.loaded_qty} / ${it.planned_qty} Fully Loaded
                        </span>
                      `;
                    } else if (diff < 0) {
                      statusHtml = `
                        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 font-black text-xs">
                          <i data-lucide="alert-triangle" class="w-3.5 h-3.5 text-amber-600"></i> ${it.loaded_qty} / ${it.planned_qty} (${diff} loaded)
                        </span>
                      `;
                    } else {
                      statusHtml = `
                        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-100 text-blue-900 border border-blue-300 font-black text-xs">
                          <i data-lucide="check-circle-2" class="w-3.5 h-3.5 text-blue-700"></i> ${it.loaded_qty} / ${it.planned_qty} (+${diff} extra)
                        </span>
                      `;
                    }

                    return `
                      <tr class="${diff === 0 && it.planned_qty > 0 ? 'bg-emerald-50/40' : ''}">
                        <td class="py-2.5 px-3 text-center text-slate-400 border-r border-slate-200">${idx + 1}</td>
                        <td class="py-2.5 px-3 border-r border-slate-200">
                          <div class="font-black text-slate-900 flex items-center gap-1.5">
                            ${diff >= 0 && it.planned_qty > 0 ? '<i data-lucide="check" class="w-4 h-4 text-emerald-600 stroke-[3]"></i>' : ''}
                            <span>${it.carton_name}</span>
                            <span class="px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${isShoper ? 'bg-sky-100 text-sky-800' : 'bg-purple-100 text-purple-800'}">${isShoper ? 'SHOPER' : 'CARTON'}</span>
                          </div>
                          <div class="text-[10px] text-slate-400 mt-0.5">Warehouse Stock: ${it.factory_stock} ${unit}</div>
                        </td>
                        <td class="py-2.5 px-3 text-center font-black text-slate-800 border-r border-slate-200">${it.planned_qty} ${unit}</td>
                        <td class="py-2.5 px-3 border-r border-slate-200">
                          <div class="flex items-center justify-center gap-1">
                            <button type="button" onclick="CarLoading.adjustLoadNowQty(${it.carton_id}, -1)" class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 font-black text-slate-700 cursor-pointer">-</button>
                            <input type="number" min="0" max="${it.factory_stock}" value="${it.loaded_qty || ''}" placeholder="0"
                                   onchange="CarLoading.setLoadNowQty(${it.carton_id}, this.value)"
                                   class="w-16 text-center py-1 border border-slate-300 rounded-lg font-black text-slate-900 outline-none focus:border-emerald-500">
                            <button type="button" onclick="CarLoading.adjustLoadNowQty(${it.carton_id}, 1)" class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 font-black text-slate-700 cursor-pointer">+</button>
                            ${it.planned_qty > 0 ? `<button type="button" onclick="CarLoading.setLoadNowQty(${it.carton_id}, ${it.planned_qty})" class="px-2 h-7 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-black cursor-pointer" title="Load full planned quantity (${it.planned_qty})">All</button>` : ''}
                          </div>
                        </td>
                        <td class="py-2.5 px-3 text-center">${statusHtml}</td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <!-- Footer -->
          <div class="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
            <button type="button" onclick="CarLoading.closeLoadNowModal()" class="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold cursor-pointer">
              Cancel
            </button>
            <button type="button" onclick="CarLoading.completeLoadNow()"
                    class="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black shadow-md flex items-center gap-2 cursor-pointer active:scale-95">
              <i data-lucide="check-circle-2" class="w-4 h-4"></i> Complete &amp; Save Loading Slip
            </button>
          </div>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons({ root: modalEl });
    setTimeout(() => document.getElementById('pre-load-barcode-input')?.focus(), 40);
  },

  handlePreLoadScanBarcode(rawBarcode) {
    const session = this._activeLoadNow;
    if (!rawBarcode || !session) return false;
    const code = String(rawBarcode).trim().toLowerCase();
    let carton = (this.cartons || []).find(c => String(c.barcode || '').trim().toLowerCase() === code || String(c.qr_code || '').trim().toLowerCase() === code);
    if (!carton) carton = (this.cartons || []).find(c => (c.carton_name || '').toLowerCase().includes(code));
    if (!carton) {
      app.playBeep?.('warning');
      app.showToast(`No carton found matching "${rawBarcode}"`, 'warning');
      return false;
    }

    const stock = Number(carton.factory_carton_stock) || 0;
    let entry = session.items.find(it => Number(it.carton_id) === Number(carton.id));
    if (!entry) {
      if (stock <= 0) {
        app.playBeep?.('warning');
        app.showToast(`${carton.carton_name} has 0 warehouse stock.`, 'warning');
        return false;
      }
      entry = {
        carton_id: Number(carton.id),
        carton_name: carton.carton_name,
        package_type: carton.package_type || 'carton',
        pieces_per_carton: carton.pieces_per_carton || 1,
        factory_stock: stock,
        planned_qty: 0,
        loaded_qty: 1
      };
      session.items.push(entry);
    } else {
      if (entry.loaded_qty < entry.factory_stock) {
        entry.loaded_qty += 1;
      } else {
        app.playBeep?.('warning');
        app.showToast(`Max warehouse stock (${entry.factory_stock}) reached for ${entry.carton_name}.`, 'warning');
        return false;
      }
    }

    app.playBeep?.('success');
    this.renderLoadNowScanModal();
    return true;
  },

  adjustLoadNowQty(cartonId, delta) {
    if (!this._activeLoadNow) return;
    const entry = this._activeLoadNow.items.find(it => Number(it.carton_id) === Number(cartonId));
    if (!entry) return;
    entry.loaded_qty = Math.max(0, Math.min(entry.factory_stock, (Number(entry.loaded_qty) || 0) + delta));
    this.renderLoadNowScanModal();
  },

  setLoadNowQty(cartonId, val) {
    if (!this._activeLoadNow) return;
    const entry = this._activeLoadNow.items.find(it => Number(it.carton_id) === Number(cartonId));
    if (!entry) return;
    entry.loaded_qty = Math.max(0, Math.min(entry.factory_stock, Number(val) || 0));
    this.renderLoadNowScanModal();
  },

  closeLoadNowModal() {
    this._activeLoadNow = null;
    this.closeModal();
  },

  async completeLoadNow() {
    const session = this._activeLoadNow;
    if (!session) return;
    const itemsToLoad = session.items
      .filter(it => (Number(it.loaded_qty) || 0) > 0)
      .map(it => ({ carton_id: it.carton_id, cartons_to_load: Number(it.loaded_qty) }));

    if (itemsToLoad.length === 0) {
      return app.showAlert({ title: 'Nothing Scanned', message: 'Please scan or enter at least 1 item quantity to load.' });
    }

    const hasDiff = session.items.some(it => (Number(it.loaded_qty) || 0) !== (Number(it.planned_qty) || 0));
    const preLoadChanges = hasDiff ? session.items.map(it => {
      const c = (this.cartons || []).find(x => Number(x.id) === Number(it.carton_id));
      const prevQty = Number(it.planned_qty) || 0;
      const newQty = Number(it.loaded_qty) || 0;
      return {
        carton_id: it.carton_id,
        carton_name: it.carton_name,
        package_type: it.package_type || 'carton',
        pieces_per_carton: it.pieces_per_carton || 1,
        prev_qty: prevQty,
        new_qty: newQty,
        delta: newQty - prevQty,
        sale_price: Number(c?.carton_sale_price) || 0
      };
    }) : null;

    const doSave = async () => {
      app.showLoading?.();
      try {
        const res = await window.api.loadCarStock({
          car_id: session.car_id,
          date: session.date,
          notes: session.notes,
          items: itemsToLoad
        });
        if (res && res.success) {
          if (preLoadChanges && res.batchId) {
            try { localStorage.setItem(`car_loading_edit_changes_${res.batchId}`, JSON.stringify(preLoadChanges)); } catch (e) {}
          }
          const remaining = this.getPreLoadingSlips().filter(s => String(s.id) !== String(session.slipId));
          this.savePreLoadingSlips(remaining);
          this._activeLoadNow = null;
          this.closeModal();
          app.showToast(`Stock loaded! Loading Slip #: ${res.dispatchNo}`, 'success');
          await this.loadData();
          this.switchTab('history');
        } else {
          app.showAlert({ title: 'Loading Error', message: res?.error || 'Failed to save loading slip.' });
        }
      } finally {
        app.hideLoading?.();
      }
    };

    const car = (this.cars || []).find(c => Number(c.id) === Number(session.car_id));
    const loadedItems = session.items.filter(it => (Number(it.loaded_qty) || 0) > 0);
    const previewBatch = {
      dispatch_no: session.slip_no,
      date: session.date,
      created_at: new Date().toISOString(),
      car_number: car ? car.car_number : 'Vehicle',
      driver_name: car ? (car.driver_name || '') : '',
      phone: car ? (car.phone || '') : '',
      notes: session.notes || '',
      _isPreLoadPreview: true,
      items: loadedItems.map(it => {
        const c = (this.cartons || []).find(x => Number(x.id) === Number(it.carton_id));
        return {
          carton_id: it.carton_id,
          carton_name: it.carton_name,
          package_type: it.package_type || 'carton',
          pieces_per_carton: it.pieces_per_carton || 1,
          cartons_loaded: Number(it.loaded_qty) || 0,
          sale_price: Number(c?.carton_sale_price) || 0
        };
      })
    };

    const html = this.buildLoadingGatePassHtml(previewBatch, preLoadChanges);
    app.showA5Preview(html, `Loading Slip Preview - ${session.slip_no}`, {
      confirmText: 'Confirm & Add to Loading Slips',
      cancelText: 'Back to Scan',
      onConfirm: doSave
    });
  }
};

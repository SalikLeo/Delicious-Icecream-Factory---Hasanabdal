// Chocolate Production (Processed Material Page)
window.Chocolate = {
  activeTab: 'produce', // 'produce' | 'batches' | 'movements'
  periodType: 'day', // 'day' | 'month' | 'year' | 'custom' | 'all'
  selectedDate: new Date().toISOString().slice(0, 10),
  startDate: new Date().toISOString().slice(0, 10),
  endDate: new Date().toISOString().slice(0, 10),
  searchQuery: '',
  sortField: 'date',
  sortOrder: 'desc',
  stock: { stock: 0, unit: 'Liters' },
  batches: [],
  logs: [],
  materials: [],

  getNowDateTimeLocalString() {
    const n = new Date();
    n.setMinutes(n.getMinutes() - n.getTimezoneOffset());
    return n.toISOString().slice(0, 16);
  },

  getAvailableYears() {
    const years = new Set();
    const currentYear = new Date().getFullYear();
    years.add(currentYear);
    (this.batches || []).forEach(b => {
      if (b.date) {
        const y = parseInt(b.date.slice(0, 4), 10);
        if (!isNaN(y)) years.add(y);
      }
    });
    (this.logs || []).forEach(l => {
      if (l.date) {
        const y = parseInt(l.date.slice(0, 4), 10);
        if (!isNaN(y)) years.add(y);
      }
    });
    return Array.from(years).sort((a, b) => b - a);
  },

  getMaterialUnitSpecs(m) {
    if (!m) {
      return {
        isBulk: false,
        mainUnit: 'PCS',
        subUnit: 'PCS',
        mainPlural: 'PCS',
        subPlural: 'PCS',
        packageUnit: 'PCS',
        contentUnit: 'PCS',
        packagePlural: 'PCS',
        contentPlural: 'PCS',
        packSize: 1
      };
    }
    const mainUnit = (m.unit || 'PCS').trim();
    const subUnit = (m.pack_unit || 'Pack').trim();
    const packSize = Number(m.pack_size) > 0 ? Number(m.pack_size) : 1;
    const isBulk = Boolean((m.has_bulk === 1 || m.has_bulk === '1' || m.has_bulk === true) && packSize > 1);

    const getPlural = (u) => {
      const trimmed = (u || '').trim();
      if (!trimmed) return '';
      const lower = trimmed.toLowerCase();
      if (lower.endsWith('s')) return trimmed;
      if (lower === 'box') return 'Boxes';
      if (['kg', 'gm', 'g', 'l', 'ltr', 'liter', 'litre', 'ml', 'pcs'].includes(lower)) return trimmed;
      return `${trimmed}s`;
    };

    if (!isBulk) {
      return {
        isBulk: false,
        mainUnit,
        subUnit: mainUnit,
        mainPlural: getPlural(mainUnit),
        subPlural: getPlural(mainUnit),
        packageUnit: mainUnit,
        contentUnit: mainUnit,
        packagePlural: getPlural(mainUnit),
        contentPlural: getPlural(mainUnit),
        packSize: 1
      };
    }

    const mainPlural = getPlural(mainUnit);
    const subPlural = getPlural(subUnit);

    return {
      isBulk: true,
      mainUnit,
      subUnit,
      mainPlural,
      subPlural,
      packageUnit: mainUnit,
      contentUnit: subUnit,
      packagePlural: mainPlural,
      contentPlural: subPlural,
      packSize
    };
  },

  formatStockDisplay(m, customQty = null) {
    if (!m) return '0';
    const current = customQty !== null ? (Number(customQty) || 0) : (Number(m.current_stock) || 0);
    const spec = this.getMaterialUnitSpecs(m);
    const formatted = Number(current).toLocaleString();
    if (!spec.isBulk) {
      return `${formatted} ${spec.mainUnit}`;
    }
    const absCurrent = Math.abs(current);
    const packs = Math.floor(absCurrent / spec.packSize);
    const loose = Math.round((absCurrent % spec.packSize) * 10) / 10;
    const pUnit = packs === 1 ? spec.mainUnit : spec.mainPlural;
    const sign = current < 0 ? '-' : '';
    if (packs > 0 && loose > 0) {
      return `${sign}${formatted} ${spec.subUnit} (${sign}${packs} ${pUnit} ${loose} ${spec.subUnit})`;
    } else if (packs > 0) {
      return `${sign}${formatted} ${spec.subUnit} (${sign}${packs} ${pUnit})`;
    } else {
      return `${formatted} ${spec.subUnit}`;
    }
  },

  formatUsageQuantity(qty, mat) {
    if (!mat) return `${qty}`;
    const num = Number(qty) || 0;
    const spec = this.getMaterialUnitSpecs(mat);
    if (!spec.isBulk) {
      return `${Number(num.toFixed(2)).toLocaleString()} ${spec.mainUnit}`;
    }
    const packSize = spec.packSize || 1;
    const p = Math.floor(num / packSize);
    const l = Math.round((num % packSize) * 10) / 10;
    const pUnit = p === 1 ? spec.packageUnit : spec.packagePlural;
    if (p > 0 && l > 0) {
      return `${p} ${pUnit} + ${l} ${spec.subUnit} (${num.toLocaleString()} ${spec.subUnit})`;
    } else if (p > 0) {
      return `${p} ${pUnit} (${num.toLocaleString()} ${spec.subUnit})`;
    } else {
      return `${num.toLocaleString()} ${spec.subUnit}`;
    }
  },

  async render(container, args = {}) {
    this.container = container;
    if (args && args.tab) {
      this.activeTab = args.tab;
    }
    await this.loadData();
  },

  async loadData() {
    try {
      app.showLoading?.();
      const [stock, batches, logs, materials] = await Promise.all([
        window.api.getChocolateStock?.() || { stock: 0, unit: 'Liters' },
        window.api.getChocolateBatches?.() || [],
        window.api.getChocolateLogs?.() || [],
        window.api.getRawMaterials?.() || []
      ]);
      this.stock = stock;
      this.batches = batches;
      this.logs = logs;
      this.materials = materials;
      app.hideLoading?.();
      this.renderUI();
    } catch (e) {
      app.hideLoading?.();
      console.error('Failed to load chocolate data:', e);
      if (this.container) {
        this.container.innerHTML = `<div class="p-6 text-red-500 font-bold">Error loading chocolate production: ${e.message}</div>`;
      }
    }
  },

  renderUI() {
    if (!this.container) return;

    const currentStockLiters = Number(this.stock?.stock || 0);
    const totalBatches = this.batches.length;
    const totalProducedLiters = this.batches.reduce((sum, b) => sum + (Number(b.liters_produced) || 0), 0);
    const totalRecipeCost = this.batches.reduce((sum, b) => sum + (Number(b.total_cost) || 0), 0);
    const nowDateTimeStr = this.getNowDateTimeLocalString();

    this.container.innerHTML = `
      <div class="h-full flex flex-col gap-3 w-full overflow-hidden">
        
        <!-- Header Banner (Exact Uniform Style With Other Tabs) -->
        <div class="bg-gradient-to-r from-amber-950 via-slate-900 to-amber-950 text-white p-3.5 px-5 rounded-2xl shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border border-amber-800/40 shrink-0 no-print">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 shadow-2xs text-2xl">
              🍫
            </div>
            <div>
              <div class="flex items-center gap-2 mb-0.5">
                <span class="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono text-[10px] font-black border border-amber-500/30 uppercase tracking-wider">Processed Material</span>
                <h2 class="text-xl md:text-2xl font-black tracking-tight text-white">Chocolate Production</h2>
              </div>
              <p class="text-xs text-slate-300 font-medium">Prepare liquid chocolate in Liters from raw materials for carton packaging.</p>
            </div>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <button onclick="app.navigate('raw-materials')" class="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-95" title="Back to Raw Materials">
              <i data-lucide="arrow-left" class="w-4 h-4 text-slate-600"></i> Back to Raw Materials
            </button>
            <button onclick="Chocolate.printActiveReport()" class="px-3.5 py-2.5 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer active:scale-95" title="Print Report (A5)">
              <i data-lucide="printer" class="w-4 h-4 text-slate-950"></i> Print Report
            </button>
          </div>
        </div>

        <!-- KPI Summary Cards (Compact Uniform Design) -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0 no-print">
          
          <!-- Card 1: Current In Stock -->
          <div class="bg-white p-3 px-3.5 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between hover:border-amber-400 transition-all">
            <div>
              <p class="text-[10px] font-black uppercase text-slate-500 tracking-wider">Chocolate in Stock</p>
              <h3 class="text-xl font-black text-amber-950 mt-0.5 tabular-nums">${currentStockLiters.toLocaleString()} <span class="text-xs font-black text-amber-800 uppercase">Liters</span></h3>
              <p class="text-[10px] font-bold text-emerald-600 mt-0.5 flex items-center gap-1">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
                Ready for packing
              </p>
            </div>
            <div class="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 shadow-2xs font-black">
              <i data-lucide="droplet" class="w-5 h-5"></i>
            </div>
          </div>

          <!-- Card 2: Total Batches -->
          <div class="bg-white p-3 px-3.5 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between hover:border-slate-300 transition-all">
            <div>
              <p class="text-[10px] font-black uppercase text-slate-500 tracking-wider">Total Batches</p>
              <h3 class="text-xl font-black text-slate-900 mt-0.5 tabular-nums">${totalBatches.toLocaleString()} <span class="text-xs font-bold text-slate-500">Batches</span></h3>
              <p class="text-[10px] font-bold text-slate-400 mt-0.5">Total batches made</p>
            </div>
            <div class="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 shadow-2xs font-black">
              <i data-lucide="layers" class="w-5 h-5"></i>
            </div>
          </div>

          <!-- Card 3: Total Volume Produced -->
          <div class="bg-white p-3 px-3.5 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between hover:border-emerald-300 transition-all">
            <div>
              <p class="text-[10px] font-black uppercase text-slate-500 tracking-wider">Total Produced</p>
              <h3 class="text-xl font-black text-emerald-700 mt-0.5 tabular-nums">+${totalProducedLiters.toLocaleString()} <span class="text-xs font-bold text-emerald-900 uppercase">Liters</span></h3>
              <p class="text-[10px] font-bold text-slate-400 mt-0.5">Total liters made</p>
            </div>
            <div class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 shadow-2xs font-black">
              <i data-lucide="trending-up" class="w-5 h-5"></i>
            </div>
          </div>

          <!-- Card 4: Total Recipe Material Cost -->
          <div class="bg-white p-3 px-3.5 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between hover:border-rose-300 transition-all">
            <div>
              <p class="text-[10px] font-black uppercase text-slate-500 tracking-wider">Raw Material Cost</p>
              <h3 class="text-xl font-black text-slate-900 mt-0.5 tabular-nums">Rs. ${Math.round(totalRecipeCost).toLocaleString()}</h3>
              <p class="text-[10px] font-bold text-slate-400 mt-0.5">Avg: Rs. ${totalProducedLiters > 0 ? Math.round(totalRecipeCost / totalProducedLiters).toLocaleString() : 0} per liter</p>
            </div>
            <div class="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0 shadow-2xs font-black">
              <i data-lucide="receipt" class="w-5 h-5"></i>
            </div>
          </div>

        </div>

        <!-- Sub Navigation Tabs Bar -->
        <div class="bg-white p-2 px-3 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between gap-3 shrink-0 no-print flex-wrap">
          <div class="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button type="button" onclick="Chocolate.switchTab('produce')" id="choc-tab-btn-produce"
                    class="px-4 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-2 ${this.activeTab === 'produce' ? 'bg-amber-900 text-white shadow-xs' : 'text-slate-700 hover:text-slate-950 hover:bg-white'}">
              <i data-lucide="plus-circle" class="w-3.5 h-3.5"></i>
              <span>+ Prepare Chocolate</span>
            </button>
            <button type="button" onclick="Chocolate.switchTab('batches')" id="choc-tab-btn-batches"
                    class="px-4 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-2 ${this.activeTab === 'batches' ? 'bg-amber-900 text-white shadow-xs' : 'text-slate-700 hover:text-slate-950 hover:bg-white'}">
              <i data-lucide="history" class="w-3.5 h-3.5"></i>
              <span>Production History (${this.batches.length})</span>
            </button>
            <button type="button" onclick="Chocolate.switchTab('movements')" id="choc-tab-btn-movements"
                    class="px-4 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-2 ${this.activeTab === 'movements' ? 'bg-amber-900 text-white shadow-xs' : 'text-slate-700 hover:text-slate-950 hover:bg-white'}">
              <i data-lucide="activity" class="w-3.5 h-3.5"></i>
              <span>Stock History (${this.logs.length})</span>
            </button>
          </div>

          <div class="flex items-center gap-2 text-xs font-bold text-slate-500 pr-2">
            <span class="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
            <span>Stock: <strong class="text-slate-900 font-mono">${currentStockLiters.toLocaleString()} Liters</strong></span>
          </div>
        </div>

        <!-- Main Tab Content Area (Fixed Container with internal scroll) -->
        <div id="choc-page-tab-content" class="flex-1 min-h-0 flex flex-col overflow-hidden">
          ${this.activeTab === 'produce' ? this.renderProduceTab(nowDateTimeStr) : ''}
          ${this.activeTab === 'batches' ? this.renderBatchesTab() : ''}
          ${this.activeTab === 'movements' ? this.renderMovementsTab() : ''}
        </div>

      </div>
    `;

    if (window.lucide) lucide.createIcons({ root: this.container });

    if (this.activeTab === 'produce') {
      this.addMaterialRow();
      const dateEl = document.getElementById('choc-page-date');
      if (dateEl) dateEl.value = nowDateTimeStr;
    }
  },

  switchTab(tab) {
    this.activeTab = tab;
    ['produce', 'batches', 'movements'].forEach(t => {
      const btn = document.getElementById(`choc-tab-btn-${t}`);
      if (btn) {
        if (t === tab) {
          btn.className = 'px-4 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-2 bg-amber-900 text-white shadow-xs';
        } else {
          btn.className = 'px-4 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-2 text-slate-700 hover:text-slate-950 hover:bg-white';
        }
      }
    });

    const content = document.getElementById('choc-page-tab-content');
    if (!content) return;

    if (tab === 'produce') {
      const nowDateTimeStr = this.getNowDateTimeLocalString();
      content.innerHTML = this.renderProduceTab(nowDateTimeStr);
      this.addMaterialRow();
      const dateEl = document.getElementById('choc-page-date');
      if (dateEl) dateEl.value = nowDateTimeStr;
    } else if (tab === 'batches') {
      content.innerHTML = this.renderBatchesTab();
    } else if (tab === 'movements') {
      content.innerHTML = this.renderMovementsTab();
    }

    if (window.lucide) lucide.createIcons({ root: content });
  },

  // -------------------------------------------------------------
  // TAB 1: PREPARE CHOCOLATE (RECIPE MAKER)
  // -------------------------------------------------------------
  renderProduceTab(nowDateTimeStr) {
    return `
      <div class="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-y-auto custom-scrollbar p-3.5 sm:p-4">
        <div class="max-w-4xl mx-auto">
          <form onsubmit="Chocolate.handleSubmit(event)" class="space-y-3">
            
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <!-- Quantity to Produce -->
              <div class="bg-slate-50 p-2.5 sm:p-3 rounded-xl border border-slate-200/80">
                <label class="block text-[11px] font-black uppercase text-slate-700 tracking-wider mb-1">
                  Quantity of Chocolate to Produce (Liters) *
                </label>
                <div class="relative">
                  <input type="number" step="any" min="0.1" id="choc-page-liters" required placeholder="e.g. 100"
                         oninput="Chocolate.calcCost()"
                         class="w-full pl-3 pr-14 py-1.5 bg-white border border-slate-300 rounded-lg text-sm font-black text-slate-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-500/20 tabular-nums">
                  <span class="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-black text-amber-800 uppercase pointer-events-none">Liters</span>
                </div>
                <p class="text-[10px] font-medium text-slate-500 mt-1">This prepared volume will be added directly into liquid Chocolate inventory.</p>
              </div>

              <!-- Date & Time -->
              <div class="bg-slate-50 p-2.5 sm:p-3 rounded-xl border border-slate-200/80">
                <label class="block text-[11px] font-black uppercase text-slate-700 tracking-wider mb-1">Production Date &amp; Time *</label>
                <input type="datetime-local" id="choc-page-date" required value="${nowDateTimeStr}"
                       class="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-500/20 font-mono">
                <p class="text-[10px] font-medium text-slate-500 mt-1">Timestamp recorded on the production voucher.</p>
              </div>
            </div>

            <!-- RAW MATERIALS CONSUMED -->
            <div class="bg-slate-50 p-3 sm:p-3.5 rounded-xl border border-slate-200 space-y-2.5">
              <div class="flex items-center justify-between pb-2 border-b border-slate-200/80 flex-wrap gap-2">
                <div>
                  <h4 class="text-xs font-black uppercase text-slate-800 tracking-wider flex items-center gap-1.5">
                    <i data-lucide="layers" class="w-3.5 h-3.5 text-amber-700"></i>
                    Raw Materials Consumed (Recipe)
                  </h4>
                  <p class="text-[11px] text-slate-500 font-medium">Select the raw materials and exact quantities consumed to produce this chocolate batch</p>
                </div>
                <button type="button" id="choc-page-add-mat-btn" onclick="Chocolate.addMaterialRow()"
                        class="px-3 py-1.5 bg-amber-800 hover:bg-amber-700 text-white rounded-lg text-xs font-black shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95">
                  <i data-lucide="plus" class="w-3.5 h-3.5"></i> Add Material
                </button>
              </div>

              <div id="choc-page-mat-list" class="space-y-2">
                <!-- Dynamic rows inserted here -->
              </div>

              <!-- Add Material under items button -->
              <div class="flex items-center justify-start pt-0.5">
                <button type="button" id="choc-page-add-mat-btn-bottom" onclick="Chocolate.addMaterialRow()"
                        class="px-3 py-1.5 bg-amber-800 hover:bg-amber-700 text-white rounded-lg text-xs font-black shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                        title="Add another raw material">
                  <i data-lucide="plus" class="w-3.5 h-3.5 text-amber-300"></i>
                  <span>Add Material</span>
                </button>
              </div>

              <!-- Live Cost Estimator -->
              <div class="bg-amber-50 border border-amber-200/90 py-2 px-3.5 rounded-lg flex items-center justify-between text-xs flex-wrap gap-2">
                <div class="flex items-center gap-1.5 text-amber-900 font-bold">
                  <i data-lucide="calculator" class="w-3.5 h-3.5 text-amber-700"></i>
                  <span>Total Calculated Material Cost:</span>
                </div>
                <div class="flex items-baseline gap-3">
                  <span id="choc-page-total-cost" class="font-mono font-black text-base text-amber-950">Rs. 0</span>
                  <span id="choc-page-per-liter" class="text-xs font-bold text-amber-800">(= Rs. 0 / Liter)</span>
                </div>
              </div>
            </div>

            <!-- Bottom Action Bar -->
            <div class="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="submit" id="choc-page-submit-btn" class="px-5 py-2 bg-amber-800 hover:bg-amber-700 active:scale-95 text-white rounded-lg text-xs font-black shadow-xs transition-all flex items-center gap-2 cursor-pointer">
                <i data-lucide="check-circle" class="w-3.5 h-3.5 text-amber-300"></i>
                <span>Confirm &amp; Prepare Chocolate</span>
              </button>
            </div>

          </form>
        </div>
      </div>
    `;
  },

  addMaterialRow() {
    const list = document.getElementById('choc-page-mat-list');
    if (!list) return;

    const materials = this.materials || [];
    const currentSelects = Array.from(list.querySelectorAll('.choc-mat-select'));
    const currentSelected = new Set(currentSelects.map(s => String(s.value)).filter(v => v && v !== ''));

    if (materials.length > 0 && currentSelected.size >= materials.length) {
      app.showToast('All raw materials have already been added to the recipe.', 'info');
      return;
    }

    const rowId = 'choc-row-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
    const div = document.createElement('div');
    div.id = rowId;
    div.className = 'p-2 bg-white border border-slate-200 rounded-xl space-y-1 shadow-2xs hover:border-amber-400 transition-all';
    div.innerHTML = `
      <div class="flex items-center gap-2 flex-wrap sm:flex-nowrap">
        <input type="hidden" class="choc-mat-select" id="${rowId}-val" value="">
        <div id="${rowId}-selector-wrap" class="flex-1 min-w-[200px] relative dropdown-wrap"></div>
        <div id="${rowId}-inputs-wrap" class="flex items-center gap-1.5 shrink-0"></div>
        <button type="button" onclick="Chocolate.removeMaterialRow('${rowId}')"
                class="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer shrink-0"
                title="Remove ingredient">
          <i data-lucide="trash-2" class="w-4 h-4"></i>
        </button>
      </div>
      <div id="${rowId}-hint" class="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-0.5 hidden"></div>
    `;
    list.appendChild(div);
    if (window.lucide) lucide.createIcons({ root: div });

    this.renderRowSelector(rowId);
    this.renderRowInputs(rowId);
    this.updateMatDropdowns();
  },

  renderRowSelector(rowId) {
    const valInput = document.getElementById(`${rowId}-val`);
    const selectorWrap = document.getElementById(`${rowId}-selector-wrap`);
    if (!valInput || !selectorWrap) return;

    const val = String(valInput.value || '').trim();

    if (val) {
      const matId = Number(val);
      const mat = (this.materials || []).find(m => m.id === matId);
      const stockTxt = mat ? this.formatStockDisplay(mat) : '';
      selectorWrap.innerHTML = `
        <div class="flex items-center justify-between px-2.5 py-1.5 bg-amber-50/70 border border-amber-200 rounded-lg text-xs font-black text-slate-900 select-none shadow-2xs min-w-0">
          <div class="flex items-center gap-2 min-w-0 truncate">
            <i data-lucide="box" class="w-3.5 h-3.5 text-amber-700 shrink-0"></i>
            <span class="truncate">${mat ? mat.name : 'Raw Material'}</span>
            <span class="text-[11px] font-bold text-amber-800 ml-1 shrink-0">(Stock: ${stockTxt})</span>
          </div>
          <button type="button" onclick="Chocolate.unselectRowMaterial('${rowId}')"
                  class="ml-2 w-5 h-5 rounded-md hover:bg-amber-200/80 text-slate-500 hover:text-amber-900 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                  title="Unselect material to choose another item">
            <i data-lucide="x" class="w-3.5 h-3.5 stroke-[2.5]"></i>
          </button>
        </div>
      `;
      if (window.lucide) lucide.createIcons({ root: selectorWrap });
      return;
    }

    // Unselected state: Search input with dropdown
    selectorWrap.innerHTML = `
      <div class="relative w-full">
        <i data-lucide="search" class="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"></i>
        <input type="text" id="${rowId}-search" autocomplete="off"
               placeholder="Search material..."
               onclick="Chocolate.openMatDropdown('${rowId}')"
               oninput="Chocolate.filterMatDropdown('${rowId}', this.value)"
               onkeydown="Chocolate.onMatSearchKeydown('${rowId}', event)"
               class="choc-mat-search w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-amber-600 transition-all cursor-pointer">
        <button type="button" onclick="Chocolate.toggleMatDropdown('${rowId}')"
                class="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer">
          <i data-lucide="chevron-down" class="w-3.5 h-3.5"></i>
        </button>
        <div id="${rowId}-dropdown" class="search-dropdown absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden hidden max-h-56 overflow-y-auto z-[1300] divide-y divide-slate-100">
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons({ root: selectorWrap });
  },

  selectRowMaterial(rowId, itemId) {
    const valInput = document.getElementById(`${rowId}-val`);
    if (!valInput) return;

    if (itemId) {
      const otherVals = Array.from(document.querySelectorAll('#choc-page-mat-list input[id$="-val"]'))
        .filter(inp => inp.id !== `${rowId}-val`)
        .map(inp => inp.value);
      if (otherVals.includes(String(itemId))) {
        app.showAlert({ title: 'Duplicate Item', message: 'This raw material is already added to the recipe.' });
        return;
      }
    }

    valInput.value = itemId;

    const dropdown = document.getElementById(`${rowId}-dropdown`);
    if (dropdown) dropdown.classList.add('hidden');

    this.renderRowSelector(rowId);
    this.renderRowInputs(rowId);
    this.updateMatDropdowns();
    this.calcCost();
  },

  unselectRowMaterial(rowId) {
    const valInput = document.getElementById(`${rowId}-val`);
    if (!valInput) return;
    valInput.value = '';

    this.renderRowSelector(rowId);
    this.renderRowInputs(rowId);
    this.updateMatDropdowns();
    this.calcCost();
  },

  toggleMatDropdown(rowId) {
    const dropdown = document.getElementById(`${rowId}-dropdown`);
    if (!dropdown) return;
    if (dropdown.classList.contains('hidden')) {
      this.openMatDropdown(rowId);
      document.getElementById(`${rowId}-search`)?.focus();
    } else {
      dropdown.classList.add('hidden');
    }
  },

  openMatDropdown(rowId) {
    const dropdown = document.getElementById(`${rowId}-dropdown`);
    if (!dropdown) return;
    document.querySelectorAll('.search-dropdown').forEach(d => {
      if (d !== dropdown) d.classList.add('hidden');
    });
    const searchVal = document.getElementById(`${rowId}-search`)?.value || '';
    this.filterMatDropdown(rowId, searchVal);
  },

  onMatSearchKeydown(rowId, e) {
    if (e.key === 'Escape') {
      const dd = document.getElementById(`${rowId}-dropdown`);
      if (dd) dd.classList.add('hidden');
      e.preventDefault();
    }
  },

  filterMatDropdown(rowId, query = '') {
    const dropdown = document.getElementById(`${rowId}-dropdown`);
    if (!dropdown) return;
    const q = (query || '').toLowerCase().trim();

    const allSelects = Array.from(document.querySelectorAll('.choc-mat-select'));
    const selectedInOtherRows = new Set(
      allSelects
        .filter(s => s.id !== `${rowId}-val`)
        .map(s => String(s.value))
        .filter(Boolean)
    );

    const items = (this.materials || []).map(m => ({
      id: String(m.id),
      name: m.name,
      category: m.category || 'Raw Material',
      stockTxt: this.formatStockDisplay(m)
    }));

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
      return;
    }

    dropdown.innerHTML = matches.map(it => {
      const isAlreadyAdded = selectedInOtherRows.has(it.id);
      if (isAlreadyAdded) {
        return `
          <div class="px-3 py-2 bg-slate-50 opacity-50 flex items-center justify-between text-xs font-bold text-slate-400 cursor-not-allowed select-none">
            <div class="flex items-center gap-1.5 min-w-0 truncate">
              <span>📦</span>
              <span class="truncate">${it.name}</span>
            </div>
            <span class="text-[10px] font-semibold text-slate-400 shrink-0">Already added</span>
          </div>
        `;
      }

      return `
        <div onclick="Chocolate.selectRowMaterial('${rowId}', '${it.id}')"
             class="px-3 py-2 hover:bg-amber-50 cursor-pointer flex items-center justify-between transition-colors border-b border-slate-100 last:border-b-0">
          <div class="min-w-0 truncate">
            <div class="text-xs font-black text-slate-900">${it.name}</div>
            <div class="text-[10px] text-slate-500 font-bold mt-0.5">${it.category} • Stock: <span class="font-black text-slate-700">${it.stockTxt}</span></div>
          </div>
          <span class="text-[10px] font-black text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded shrink-0">Select</span>
        </div>
      `;
    }).join('');

    dropdown.classList.remove('hidden');
    if (window.lucide) lucide.createIcons({ root: dropdown });
  },

  removeMaterialRow(rowId) {
    const row = document.getElementById(rowId);
    if (row) row.remove();
    this.updateMatDropdowns();
    this.calcCost();
  },

  updateMatDropdowns() {
    const list = document.getElementById('choc-page-mat-list');
    if (!list) return;

    const selects = Array.from(list.querySelectorAll('.choc-mat-select'));
    const selectedIds = new Set(selects.map(s => String(s.value)).filter(Boolean));

    const addBtns = [
      document.getElementById('choc-page-add-mat-btn'),
      document.getElementById('choc-page-add-mat-btn-bottom')
    ].filter(Boolean);

    const allSelected = selectedIds.size >= (this.materials || []).length && (this.materials || []).length > 0;
    addBtns.forEach(btn => {
      btn.disabled = allSelected;
      if (allSelected) {
        btn.classList.add('opacity-40', 'cursor-not-allowed');
        btn.title = 'All raw materials have already been added';
      } else {
        btn.classList.remove('opacity-40', 'cursor-not-allowed');
        btn.title = 'Add another raw material';
      }
    });
  },

  renderRowInputs(rowId) {
    const row = document.getElementById(rowId);
    if (!row) return;
    const select = row.querySelector('.choc-mat-select');
    const wrap = document.getElementById(`${rowId}-inputs-wrap`);
    const hint = document.getElementById(`${rowId}-hint`);
    if (!wrap) return;

    const matId = Number(select?.value);
    const mat = (this.materials || []).find(m => m.id === matId);

    if (!mat) {
      wrap.innerHTML = `<span class="text-[10px] text-slate-400 italic">Select material</span>`;
      if (hint) { hint.classList.add('hidden'); hint.textContent = ''; }
      return;
    }

    const spec = this.getMaterialUnitSpecs(mat);
    const isBulk = spec.isBulk;
    const packUnit = spec.packageUnit;
    const baseUnit = spec.contentUnit;

    if (isBulk) {
      wrap.innerHTML = `
        <div class="relative w-28">
          <input type="number" step="any" min="0" placeholder="0"
                 oninput="Chocolate.syncRowStock('${rowId}')"
                 class="choc-mat-packs w-full pr-14 pl-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-black text-slate-900 outline-none tabular-nums focus:bg-white focus:border-amber-600 text-right"
                 title="Packs consumed">
          <span class="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-500 uppercase pointer-events-none">${packUnit}</span>
        </div>

        <span class="text-xs font-bold text-slate-400 shrink-0">+</span>

        <div class="relative w-24">
          <input type="number" step="any" min="0" placeholder="0"
                 oninput="Chocolate.syncRowStock('${rowId}')"
                 class="choc-mat-loose w-full pr-10 pl-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-black text-slate-900 outline-none tabular-nums focus:bg-white focus:border-amber-600 text-right"
                 title="Loose ${baseUnit} consumed">
          <span class="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-500 uppercase pointer-events-none">${baseUnit}</span>
        </div>

        <input type="hidden" class="choc-mat-qty" value="0">
      `;
    } else {
      wrap.innerHTML = `
        <div class="relative w-28">
          <input type="number" step="any" min="0" placeholder="0"
                 oninput="Chocolate.syncRowStock('${rowId}')"
                 class="choc-mat-qty w-full pr-14 pl-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-black text-slate-900 outline-none tabular-nums focus:bg-white focus:border-amber-600 text-right"
                 title="Quantity consumed (${baseUnit})">
          <span class="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-500 uppercase pointer-events-none">${baseUnit}</span>
        </div>
      `;
    }

    this.syncRowStock(rowId);
  },

  syncRowStock(rowId) {
    const row = document.getElementById(rowId);
    if (!row) return;

    const select = row.querySelector('.choc-mat-select');
    const matId = Number(select?.value);
    const mat = (this.materials || []).find(m => m.id === matId);
    const hint = document.getElementById(`${rowId}-hint`);
    const qtyInput = row.querySelector('.choc-mat-qty');

    if (!mat) {
      if (qtyInput) qtyInput.value = 0;
      if (hint) { hint.classList.add('hidden'); hint.textContent = ''; }
      this.calcCost();
      return;
    }

    const spec = this.getMaterialUnitSpecs(mat);
    const packSize = spec.packSize;
    let totalQty = 0;

    if (spec.isBulk) {
      const packsInput = row.querySelector('.choc-mat-packs');
      const looseInput = row.querySelector('.choc-mat-loose');
      const packs = Number(packsInput?.value) || 0;
      const loose = Number(looseInput?.value) || 0;
      totalQty = (packs * packSize) + loose;
      if (qtyInput) qtyInput.value = totalQty;
    } else {
      totalQty = Number(qtyInput?.value) || 0;
    }

    const avail = Number(mat.current_stock) || 0;
    if (hint) {
      if (totalQty > 0) {
        if (totalQty > avail) {
          hint.className = 'text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded px-2.5 py-0.5 block';
          hint.innerHTML = `⚠️ Insufficient Stock! Only ${this.formatStockDisplay(mat)} available (need ${totalQty.toLocaleString()} ${spec.subUnit})`;
        } else {
          hint.className = 'text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-0.5 block';
          hint.innerHTML = `✓ Consumes ${totalQty.toLocaleString()} ${spec.subUnit} (Stock left: ${this.formatStockDisplay(mat, avail - totalQty)})`;
        }
      } else {
        hint.classList.add('hidden');
        hint.textContent = '';
      }
    }

    this.calcCost();
  },

  calcCost() {
    const rows = document.querySelectorAll('#choc-page-mat-list > div');
    let totalCost = 0;

    rows.forEach(r => {
      const matId = Number(r.querySelector('.choc-mat-select')?.value);
      const qty = Number(r.querySelector('.choc-mat-qty')?.value) || 0;
      const mat = (this.materials || []).find(m => m.id === matId);
      if (mat && qty > 0) {
        const spec = this.getMaterialUnitSpecs(mat);
        const unitCost = spec.isBulk ? ((Number(mat.cost_price) || 0) / spec.packSize) : (Number(mat.cost_price) || 0);
        totalCost += (qty * unitCost);
      }
    });

    const liters = Number(document.getElementById('choc-page-liters')?.value) || 0;
    const perLiter = liters > 0 ? (totalCost / liters) : 0;

    const totalEl = document.getElementById('choc-page-total-cost');
    const perLiterEl = document.getElementById('choc-page-per-liter');
    if (totalEl) totalEl.textContent = `Rs. ${Math.round(totalCost).toLocaleString()}`;
    if (perLiterEl) perLiterEl.textContent = `(= Rs. ${Math.round(perLiter).toLocaleString()} / Liter)`;
  },

  async handleSubmit(e) {
    e.preventDefault();
    const liters = Number(document.getElementById('choc-page-liters')?.value) || 0;
    if (liters <= 0) {
      return app.showAlert({ title: 'Invalid Quantity', message: 'Please enter a valid quantity of chocolate in Liters.' });
    }

    const rawDate = document.getElementById('choc-page-date')?.value || this.getNowDateTimeLocalString();
    const date = rawDate.includes('T') ? rawDate.replace('T', ' ') : rawDate;
    const notes = '';

    const rows = document.querySelectorAll('#choc-page-mat-list > div');
    const materials = [];
    const seenMatIds = new Set();
    for (const r of rows) {
      const matId = Number(r.querySelector('.choc-mat-select')?.value);
      const qty = Number(r.querySelector('.choc-mat-qty')?.value) || 0;
      if (matId && qty > 0) {
        if (seenMatIds.has(matId)) {
          return app.showAlert({
            title: 'Duplicate Material',
            message: 'Duplicate raw materials cannot be added to the recipe. Please remove the duplicate entry.'
          });
        }
        seenMatIds.add(matId);
        const mat = (this.materials || []).find(m => m.id === matId);
        if (mat && (mat.current_stock || 0) < qty) {
          return app.showAlert({
            title: 'Insufficient Stock',
            message: `Not enough stock for <b>${mat.name}</b>.<br>Available: ${this.formatStockDisplay(mat)}<br>Required: ${this.formatUsageQuantity(qty, mat)}`
          });
        }
        materials.push({ material_id: matId, qty_used: qty });
      }
    }

    if (materials.length === 0) {
      return app.showAlert({ title: 'Materials Required', message: 'Please select at least one raw material and enter the quantity consumed to prepare chocolate.' });
    }

    const matSummaryHtml = materials.map(m => {
      const mat = (this.materials || []).find(x => x.id === m.material_id);
      return `<li class="font-bold text-slate-800">${mat ? mat.name : 'Material'}: <span class="font-mono text-amber-900">${this.formatUsageQuantity(m.qty_used, mat)}</span></li>`;
    }).join('');

    app.showConfirm({
      title: 'Confirm Chocolate Production',
      message: `
        <div class="space-y-3 text-left mt-2 text-xs">
          <p class="text-slate-600 font-medium">Please confirm preparing this chocolate batch:</p>
          <div class="p-3 bg-amber-50 rounded-xl border border-amber-200 space-y-1.5">
            <div class="flex justify-between">
              <span class="text-amber-900 font-bold">Liters to Produce:</span>
              <span class="font-mono font-black text-amber-950 text-base">${liters} Liters</span>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-600 font-bold">Production Date &amp; Time:</span>
              <span class="font-mono font-bold text-slate-800">${app.formatDateTime ? app.formatDateTime(date) : date}</span>
            </div>
            <div class="border-t border-amber-200 pt-1.5 mt-1.5">
              <span class="text-[11px] font-black uppercase text-amber-900 tracking-wider">Raw Materials To Deduct:</span>
              <ul class="list-disc list-inside mt-1 space-y-0.5">
                ${matSummaryHtml}
              </ul>
            </div>
          </div>
        </div>
      `,
      confirmText: 'Confirm & Prepare',
      confirmColor: 'green',
      onConfirm: async () => {
        app.showLoading?.();
        try {
          const res = await window.api.createChocolateBatch({
            liters_produced: liters,
            date,
            notes,
            materials
          });
          app.hideLoading?.();

          if (res && res.success) {
            app.showToast(`Chocolate production of ${liters} Liters recorded! Stock is now ${res.newStock} Liters.`, 'success');
            await this.loadData();
            this.switchTab('batches');
          } else {
            app.showAlert({ title: 'Error', message: (res && res.error) || 'Failed to create chocolate production.' });
          }
        } catch (err) {
          app.hideLoading?.();
          console.error('Error creating chocolate batch:', err);
          app.showAlert({ title: 'Error', message: err.message || 'Failed to create chocolate production.' });
        }
      }
    });
  },

  // -------------------------------------------------------------
  // TAB 2 & 3: PRODUCTION HISTORY & STOCK MOVEMENTS
  // -------------------------------------------------------------
  setPeriod(type) {
    this.periodType = type;
    this.refreshTabContent();
  },

  onDateChange(val) {
    this.selectedDate = val;
    this.refreshTabContent();
  },

  onCustomDateChange(type, val) {
    if (type === 'start') this.startDate = val;
    if (type === 'end') this.endDate = val;
    this.refreshTabContent();
  },

  resetToCurrent() {
    const today = new Date().toISOString().slice(0, 10);
    this.periodType = 'day';
    this.selectedDate = today;
    this.startDate = today;
    this.endDate = today;
    this.searchQuery = '';
    const inp = document.getElementById('choc-search-input');
    if (inp) inp.value = '';
    const clr = document.getElementById('choc-search-clear');
    if (clr) clr.classList.add('hidden');
    this.refreshTabContent();
  },

  onSearch(val) {
    this.searchQuery = (val || '').trim();
    const clr = document.getElementById('choc-search-clear');
    if (clr) clr.classList.toggle('hidden', !this.searchQuery);

    const resetWrap = document.getElementById('choc-reset-filter-wrap');
    if (resetWrap) {
      const today = new Date().toISOString().slice(0, 10);
      const isFiltered = this.periodType !== 'day' || this.selectedDate !== today || Boolean(this.searchQuery);
      resetWrap.innerHTML = isFiltered ? `
        <button type="button" onclick="Chocolate.resetToCurrent()"
                class="w-7 h-7 rounded-xl flex items-center justify-center bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 hover:border-rose-300 shadow-2xs transition-all cursor-pointer active:scale-95 shrink-0"
                title="Go back to current (Today)">
          <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
        </button>
      ` : '';
      if (window.lucide) lucide.createIcons({ root: resetWrap });
    }

    this.renderTableContentOnly();
  },

  clearSearch() {
    this.searchQuery = '';
    const inp = document.getElementById('choc-search-input');
    if (inp) {
      inp.value = '';
      inp.focus();
    }
    const clr = document.getElementById('choc-search-clear');
    if (clr) clr.classList.add('hidden');

    const resetWrap = document.getElementById('choc-reset-filter-wrap');
    if (resetWrap) {
      const today = new Date().toISOString().slice(0, 10);
      const isFiltered = this.periodType !== 'day' || this.selectedDate !== today;
      resetWrap.innerHTML = isFiltered ? `
        <button type="button" onclick="Chocolate.resetToCurrent()"
                class="w-7 h-7 rounded-xl flex items-center justify-center bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 hover:border-rose-300 shadow-2xs transition-all cursor-pointer active:scale-95 shrink-0"
                title="Go back to current (Today)">
          <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
        </button>
      ` : '';
      if (window.lucide) lucide.createIcons({ root: resetWrap });
    }

    this.renderTableContentOnly();
  },

  sortBatches(field) {
    if (this.sortField === field) {
      this.sortOrder = this.sortOrder === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortField = field;
      this.sortOrder = 'desc';
    }
    this.renderTableContentOnly();
  },

  renderTableContentOnly() {
    const area = document.getElementById('choc-table-area');
    if (!area) return;
    if (this.activeTab === 'batches') {
      const list = this.getFilteredBatches();
      area.innerHTML = this.renderBatchesTableHtml(list);
    } else if (this.activeTab === 'movements') {
      const list = this.getFilteredMovements();
      area.innerHTML = this.renderMovementsTableHtml(list);
    }
    if (window.lucide) lucide.createIcons({ root: area });
  },

  refreshTabContent() {
    const content = document.getElementById('choc-page-tab-content');
    if (!content) return;
    if (this.activeTab === 'batches') {
      content.innerHTML = this.renderBatchesTab();
    } else if (this.activeTab === 'movements') {
      content.innerHTML = this.renderMovementsTab();
    }
    if (window.lucide) lucide.createIcons({ root: content });
  },

  renderFilterToolbar(type = 'batches') {
    const today = new Date().toISOString().slice(0, 10);
    const isFilteredFromToday = this.periodType !== 'day' || this.selectedDate !== today || Boolean(this.searchQuery);

    return `
      <div class="bg-white p-2.5 px-3.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 mb-3 shrink-0">
        <div class="flex items-center gap-2 flex-wrap">
          <!-- Period Switcher: Daily | Monthly | Annual | Custom Range | All -->
          <div class="flex bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
            <button type="button" onclick="Chocolate.setPeriod('day')"
                    class="px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-all ${this.periodType === 'day' ? 'font-black bg-white text-slate-950 shadow-xs border border-slate-200' : 'font-bold text-slate-700 hover:text-slate-950 hover:bg-white/60'}">
              Daily
            </button>
            <button type="button" onclick="Chocolate.setPeriod('month')"
                    class="px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-all ${this.periodType === 'month' ? 'font-black bg-white text-slate-950 shadow-xs border border-slate-200' : 'font-bold text-slate-700 hover:text-slate-950 hover:bg-white/60'}">
              Monthly
            </button>
            <button type="button" onclick="Chocolate.setPeriod('year')"
                    class="px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-all ${this.periodType === 'year' ? 'font-black bg-white text-slate-950 shadow-xs border border-slate-200' : 'font-bold text-slate-700 hover:text-slate-950 hover:bg-white/60'}">
              Annual
            </button>
            <button type="button" onclick="Chocolate.setPeriod('custom')"
                    class="px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-all ${this.periodType === 'custom' ? 'font-black bg-white text-slate-950 shadow-xs border border-slate-200' : 'font-bold text-slate-700 hover:text-slate-950 hover:bg-white/60'}">
              Custom Range
            </button>
            <button type="button" onclick="Chocolate.setPeriod('all')"
                    class="px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-all ${this.periodType === 'all' ? 'font-black bg-white text-slate-950 shadow-xs border border-slate-200' : 'font-bold text-slate-700 hover:text-slate-950 hover:bg-white/60'}">
              All
            </button>
          </div>

          <!-- Date Picker for Day/Month/Year/Custom -->
          ${this.periodType !== 'all' ? `
            <div class="shrink-0">
              ${this.periodType === 'custom' ? `
                <div class="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1 rounded-xl">
                  <span class="text-[10px] font-black uppercase text-slate-600">From</span>
                  <input type="date" value="${this.startDate || today}"
                         onchange="Chocolate.onCustomDateChange('start', this.value)"
                         oninput="Chocolate.onCustomDateChange('start', this.value)"
                         class="bg-transparent text-xs font-bold text-slate-800 outline-none cursor-pointer">
                  <span class="text-[10px] font-black uppercase text-slate-600">To</span>
                  <input type="date" value="${this.endDate || today}"
                         onchange="Chocolate.onCustomDateChange('end', this.value)"
                         oninput="Chocolate.onCustomDateChange('end', this.value)"
                         class="bg-transparent text-xs font-bold text-slate-800 outline-none cursor-pointer">
                </div>
              ` : this.periodType === 'year' ? `
                <select onchange="Chocolate.onDateChange(this.value)"
                        class="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-amber-600 cursor-pointer">
                  ${this.getAvailableYears().map(y => `
                    <option value="${y}" ${String(this.selectedDate || today).startsWith(String(y)) ? 'selected' : ''}>${y}</option>
                  `).join('')}
                </select>
              ` : `
                <input type="${this.periodType === 'month' ? 'month' : 'date'}"
                       value="${this.periodType === 'month' ? (this.selectedDate || today).slice(0, 7) : (this.selectedDate || today)}"
                       onchange="Chocolate.onDateChange(this.value)"
                       oninput="Chocolate.onDateChange(this.value)"
                       class="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-amber-600 cursor-pointer">
              `}
            </div>
          ` : ''}

          <!-- Reset Filter Button -->
          <div id="choc-reset-filter-wrap" class="shrink-0 flex items-center">
            ${isFilteredFromToday ? `
              <button type="button" onclick="Chocolate.resetToCurrent()"
                      class="w-7 h-7 rounded-xl flex items-center justify-center bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 hover:border-rose-300 shadow-2xs transition-all cursor-pointer active:scale-95 shrink-0"
                      title="Go back to current (Today)">
                <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
              </button>
            ` : ''}
          </div>
        </div>

        <div class="flex items-center gap-2">
          <!-- Search Input with Cross (x) Clear Button -->
          <div class="relative w-full sm:w-64">
            <i data-lucide="search" class="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"></i>
            <input type="text" id="choc-search-input" value="${this.searchQuery || ''}"
                   oninput="Chocolate.onSearch(this.value)"
                   placeholder="Search ${type === 'batches' ? 'production records' : 'movements'}..."
                   class="w-full pl-9 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-amber-600 shadow-2xs transition-all">
            <button type="button" id="choc-search-clear" onclick="Chocolate.clearSearch()" title="Clear search"
                    class="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer transition-colors ${this.searchQuery ? '' : 'hidden'}">
              <i data-lucide="x" class="w-3.5 h-3.5 stroke-[2.5]"></i>
            </button>
          </div>
        </div>
      </div>
    `;
  },

  getFilteredBatches() {
    let list = [...(this.batches || [])];

    if (this.periodType === 'day' && this.selectedDate) {
      list = list.filter(b => (b.date || '').slice(0, 10) === this.selectedDate);
    } else if (this.periodType === 'month' && this.selectedDate) {
      const ym = this.selectedDate.slice(0, 7);
      list = list.filter(b => (b.date || '').startsWith(ym));
    } else if (this.periodType === 'year' && this.selectedDate) {
      const y = this.selectedDate.slice(0, 4);
      list = list.filter(b => (b.date || '').startsWith(y));
    } else if (this.periodType === 'custom') {
      if (this.startDate) list = list.filter(b => (b.date || '').slice(0, 10) >= this.startDate);
      if (this.endDate) list = list.filter(b => (b.date || '').slice(0, 10) <= this.endDate);
    }

    if (this.searchQuery) {
      const q = this.searchQuery.toLowerCase();
      list = list.filter(b =>
        (b.materials_summary || '').toLowerCase().includes(q)
      );
    }

    const sf = this.sortField || 'date';
    const so = this.sortOrder === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      if (sf === 'date') {
        const dA = new Date(a.date || a.created_at || 0).getTime();
        const dB = new Date(b.date || b.created_at || 0).getTime();
        return so * (dA - dB);
      }
      if (sf === 'liters') return so * ((Number(a.liters_produced) || 0) - (Number(b.liters_produced) || 0));
      if (sf === 'cost') return so * ((Number(a.total_cost) || 0) - (Number(b.total_cost) || 0));
      if (sf === 'cost_per_liter') return so * ((Number(a.cost_per_liter) || 0) - (Number(b.cost_per_liter) || 0));
      return so * String(a[sf] || '').localeCompare(String(b[sf] || ''));
    });

    return list;
  },

  renderBatchesTableHtml(list) {
    if (list.length === 0) {
      return `
        <div class="p-16 text-center text-slate-400 flex flex-col items-center justify-center bg-white rounded-2xl flex-1">
          <div class="w-14 h-14 mb-3 rounded-2xl bg-amber-50 text-amber-800 flex items-center justify-center text-3xl shadow-inner">🍫</div>
          <h4 class="text-base font-black text-slate-800">No Chocolate Production Records Found</h4>
          <p class="text-xs text-slate-500 mt-1">No production batches match the selected date period or search query.</p>
        </div>
      `;
    }

    const totalLiters = list.reduce((sum, b) => sum + (Number(b.liters_produced) || 0), 0);
    const totalCost = list.reduce((sum, b) => sum + (Number(b.total_cost) || 0), 0);

    return `
      <div class="overflow-y-auto overflow-x-auto flex-1 custom-scrollbar">
        <table class="w-full text-left text-xs border-collapse">
          <thead class="sticky top-0 z-20 bg-amber-100 text-[11px] font-black uppercase tracking-wider text-amber-950 border-b-2 border-amber-300 shadow-xs select-none">
            <tr class="bg-amber-100 border-b-2 border-amber-300">
              <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 text-center w-12 text-amber-950 font-black">#</th>
              <th onclick="Chocolate.sortBatches('date')" class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 cursor-pointer hover:bg-amber-200 transition-colors text-amber-950 font-black select-none">
                <div class="flex items-center gap-1.5">
                  <span>Date &amp; Time</span>
                  <i data-lucide="arrow-up-down" class="w-3.5 h-3.5 text-amber-800"></i>
                </div>
              </th>
              <th onclick="Chocolate.sortBatches('liters')" class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 cursor-pointer hover:bg-amber-200 transition-colors text-amber-950 font-black select-none">
                <div class="flex items-center justify-end gap-1.5">
                  <span>Liters Produced</span>
                  <i data-lucide="arrow-up-down" class="w-3.5 h-3.5 text-amber-800"></i>
                </div>
              </th>
              <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200 text-amber-950 font-black">Raw Materials Consumed (Recipe)</th>
              <th onclick="Chocolate.sortBatches('cost')" class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 cursor-pointer hover:bg-amber-200 transition-colors text-amber-950 font-black select-none">
                <div class="flex items-center justify-end gap-1.5">
                  <span>Total Cost</span>
                  <i data-lucide="arrow-up-down" class="w-3.5 h-3.5 text-amber-800"></i>
                </div>
              </th>
              <th onclick="Chocolate.sortBatches('cost_per_liter')" class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200 cursor-pointer hover:bg-amber-200 transition-colors text-amber-950 font-black select-none">
                <div class="flex items-center justify-end gap-1.5">
                  <span>Cost / Liter</span>
                  <i data-lucide="arrow-up-down" class="w-3.5 h-3.5 text-amber-800"></i>
                </div>
              </th>
              <th class="bg-amber-100 py-2.5 px-3 text-center w-24 text-amber-950 font-black">Actions</th>
            </tr>
          </thead>
          <tbody id="choc-batches-tbody" class="divide-y divide-slate-100 font-semibold text-slate-700">
            ${list.map((b, idx) => `
              <tr class="hover:bg-amber-50/40 transition-colors">
                <td class="py-3 px-3.5 text-center text-slate-400 font-bold border-r border-slate-200 tabular-nums">${idx + 1}</td>
                <td class="py-3 px-3.5 font-mono text-xs text-slate-800 whitespace-nowrap border-r border-slate-200 font-bold">
                  ${app.formatDateTime ? app.formatDateTime(b.date, b.created_at) : b.date}
                </td>
                <td class="py-3 px-3.5 text-right font-black font-mono text-emerald-800 text-xs border-r border-slate-200 tabular-nums whitespace-nowrap">
                  +${Number(b.liters_produced).toLocaleString()} Liters
                </td>
                <td class="py-3 px-3.5 text-xs text-slate-700 border-r border-slate-200">
                  ${b.materials_summary || '—'}
                </td>
                <td class="py-3 px-3.5 text-right font-mono font-bold text-slate-900 border-r border-slate-200 tabular-nums whitespace-nowrap">
                  Rs. ${Math.round(b.total_cost || 0).toLocaleString()}
                </td>
                <td class="py-3 px-3.5 text-right font-mono font-bold text-amber-900 border-r border-slate-200 tabular-nums whitespace-nowrap">
                  Rs. ${Math.round(b.cost_per_liter || 0).toLocaleString()}
                </td>
                <td class="py-3 px-3.5 text-center whitespace-nowrap">
                  <div class="flex items-center justify-center gap-1.5">
                    <button type="button" onclick="Chocolate.printBatchSlip(${b.id})"
                            class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs"
                            title="View &amp; Print Slip (A5)">
                      <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                    </button>
                    <button type="button" onclick="Chocolate.deleteBatch(${b.id})"
                            class="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center transition-colors cursor-pointer" title="Delete &amp; Revert Production">
                      <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                    </button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
          <tfoot id="choc-batches-tfoot" class="sticky bottom-0 bg-slate-100/95 backdrop-blur-xs text-slate-900 border-t-2 border-slate-300 font-black text-[13px] shadow-inner">
            <tr>
              <td colspan="2" class="py-3 px-3.5 uppercase tracking-wider text-left border-r border-slate-200">
                <div class="flex items-center gap-2">
                  <span class="text-amber-700">TOTAL:</span>
                  <span>${list.length} ${list.length === 1 ? 'BATCH' : 'BATCHES'}</span>
                </div>
              </td>
              <td class="py-3 px-3.5 text-right text-emerald-800 font-mono border-r border-slate-200 tabular-nums whitespace-nowrap">
                +${totalLiters.toLocaleString()} Liters
              </td>
              <td class="py-3 px-3.5 border-r border-slate-200 text-slate-500 font-medium text-xs">All recipe items consumed</td>
              <td class="py-3 px-3.5 text-right font-mono border-r border-slate-200 tabular-nums whitespace-nowrap">
                Rs. ${Math.round(totalCost).toLocaleString()}
              </td>
              <td class="py-3 px-3.5 text-right font-mono text-amber-900 border-r border-slate-200 tabular-nums whitespace-nowrap">
                Rs. ${totalLiters > 0 ? Math.round(totalCost / totalLiters).toLocaleString() : 0}
              </td>
              <td class="py-3 px-3.5 text-center text-slate-400 font-bold text-xs">—</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  },

  renderBatchesTab() {
    const list = this.getFilteredBatches();
    return `
      <div class="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div id="choc-toolbar-wrap" class="shrink-0">
          ${this.renderFilterToolbar('batches')}
        </div>
        <div id="choc-table-area" class="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col">
          ${this.renderBatchesTableHtml(list)}
        </div>
      </div>
    `;
  },

  getFilteredMovements() {
    let list = [...(this.logs || [])];

    if (this.periodType === 'day' && this.selectedDate) {
      list = list.filter(l => (l.date || '').slice(0, 10) === this.selectedDate);
    } else if (this.periodType === 'month' && this.selectedDate) {
      const ym = this.selectedDate.slice(0, 7);
      list = list.filter(l => (l.date || '').startsWith(ym));
    } else if (this.periodType === 'year' && this.selectedDate) {
      const y = this.selectedDate.slice(0, 4);
      list = list.filter(l => (l.date || '').startsWith(y));
    } else if (this.periodType === 'custom') {
      if (this.startDate) list = list.filter(l => (l.date || '').slice(0, 10) >= this.startDate);
      if (this.endDate) list = list.filter(l => (l.date || '').slice(0, 10) <= this.endDate);
    }

    if (this.searchQuery) {
      const q = this.searchQuery.toLowerCase();
      list = list.filter(l =>
        (l.action || '').toLowerCase().includes(q) ||
        (l.notes || '').toLowerCase().includes(q)
      );
    }

    return list;
  },

  renderMovementsTableHtml(list) {
    if (list.length === 0) {
      return `
        <div class="p-16 text-center text-slate-400 flex flex-col items-center justify-center bg-white rounded-2xl flex-1">
          <i data-lucide="history" class="w-12 h-12 mb-3 text-slate-300"></i>
          <h4 class="text-base font-black text-slate-800">No Chocolate Movements Found</h4>
          <p class="text-xs text-slate-500 mt-1">No stock movements match the selected period or search query.</p>
        </div>
      `;
    }

    let totalInflow = 0;
    let totalOutflow = 0;
    list.forEach(l => {
      const change = Number(l.liters_change) || 0;
      if (change > 0) totalInflow += change;
      else totalOutflow += Math.abs(change);
    });
    const netChange = totalInflow - totalOutflow;

    return `
      <div class="overflow-y-auto overflow-x-auto flex-1 custom-scrollbar">
        <table class="w-full text-left text-xs border-collapse">
          <thead class="sticky top-0 z-20 bg-amber-100 text-[11px] font-black uppercase tracking-wider text-amber-950 border-b-2 border-amber-300 shadow-xs select-none">
            <tr class="bg-amber-100 border-b-2 border-amber-300">
              <th class="bg-amber-100 py-2.5 px-3.5 border-r border-amber-200 text-center w-12 text-amber-950 font-black">#</th>
              <th class="bg-amber-100 py-2.5 px-3.5 border-r border-amber-200 text-amber-950 font-black">Date &amp; Time</th>
              <th class="bg-amber-100 py-2.5 px-3.5 border-r border-amber-200 text-amber-950 font-black">Action Type</th>
              <th class="bg-amber-100 py-2.5 px-3.5 text-right border-r border-amber-200 text-amber-950 font-black">Quantity (Liters)</th>
              <th class="bg-amber-100 py-2.5 px-3.5 text-right border-r border-amber-200 text-amber-950 font-black">Before</th>
              <th class="bg-amber-100 py-2.5 px-3.5 text-right border-r border-amber-200 text-amber-950 font-black">Current</th>
              <th class="bg-amber-100 py-2.5 px-3.5 text-amber-950 font-black">Details &amp; Reference</th>
            </tr>
          </thead>
          <tbody id="choc-movements-tbody" class="divide-y divide-slate-100 font-semibold text-slate-700">
            ${list.map((l, idx) => {
              const isAdd = (l.liters_change || 0) > 0;
              const actionBadge = l.action === 'PRODUCTION'
                ? `<span class="px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-800 font-black text-[10px] tracking-wider uppercase">PRODUCTION</span>`
                : (l.action === 'CARTON_PACKED'
                    ? `<span class="px-2.5 py-1 rounded-md bg-purple-100 text-purple-800 font-black text-[10px] tracking-wider uppercase">PACKED IN CARTON</span>`
                    : `<span class="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-black text-[10px] tracking-wider uppercase">${l.action}</span>`
                  );
              return `
                <tr class="hover:bg-slate-50/60 transition-colors">
                  <td class="py-3 px-3.5 text-center text-slate-400 font-bold border-r border-slate-200 tabular-nums">${idx + 1}</td>
                  <td class="py-3 px-3.5 font-mono text-xs text-slate-800 font-bold whitespace-nowrap border-r border-slate-200">
                    ${app.formatDateTime ? app.formatDateTime(l.date, l.created_at) : l.date}
                  </td>
                  <td class="py-3 px-3.5 border-r border-slate-200">${actionBadge}</td>
                  <td class="py-3 px-3.5 text-right font-black font-mono text-xs border-r border-slate-200 tabular-nums whitespace-nowrap ${isAdd ? 'text-emerald-700' : 'text-rose-600'}">
                    ${isAdd ? '+' : ''}${Number(l.liters_change).toLocaleString()} L
                  </td>
                  <td class="py-3 px-3.5 text-right font-mono text-slate-500 border-r border-slate-200 tabular-nums whitespace-nowrap">${l.stock_before} L</td>
                  <td class="py-3 px-3.5 text-right font-mono font-black text-slate-900 border-r border-slate-200 tabular-nums whitespace-nowrap">${l.stock_after} L</td>
                  <td class="py-3 px-3.5 text-slate-600 text-xs font-medium">${l.notes || '—'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
          <tfoot id="choc-movements-tfoot" class="sticky bottom-0 bg-slate-100/95 backdrop-blur-xs text-slate-900 border-t-2 border-slate-300 font-black text-[13px] shadow-inner">
            <tr>
              <td colspan="3" class="py-3 px-3.5 uppercase tracking-wider text-left border-r border-slate-200">
                <div class="flex items-center gap-2">
                  <span class="text-amber-700">TOTAL MOVEMENTS:</span>
                  <span>${list.length} RECORDS</span>
                </div>
              </td>
              <td class="py-3 px-3.5 text-right font-mono border-r border-slate-200 tabular-nums whitespace-nowrap ${netChange >= 0 ? 'text-emerald-700' : 'text-rose-600'}">
                ${netChange >= 0 ? '+' : ''}${netChange.toLocaleString()} Liters
              </td>
              <td colspan="3" class="py-3 px-3.5 text-right font-bold text-slate-600 text-xs">
                Produced: <span class="text-emerald-700 font-black font-mono">+${totalInflow.toLocaleString()} L</span> &bull; 
                Used: <span class="text-rose-600 font-black font-mono">-${totalOutflow.toLocaleString()} L</span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  },

  renderMovementsTab() {
    const list = this.getFilteredMovements();
    return `
      <div class="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div id="choc-toolbar-wrap" class="shrink-0">
          ${this.renderFilterToolbar('movements')}
        </div>
        <div id="choc-table-area" class="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col">
          ${this.renderMovementsTableHtml(list)}
        </div>
      </div>
    `;
  },

  // -------------------------------------------------------------
  // PRINTING: A5 PAPER REPORTS & VOUCHERS (B&W THEME)
  // -------------------------------------------------------------
  printActiveReport() {
    this.printReport(this.activeTab === 'movements' ? 'movements' : 'batches');
  },

  printReport(type = 'movements') {
    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const address = settings.address || 'Hasan Abdal';
    const phone = settings.phone || '0315-6795995';
    const currentStockLiters = Number(this.stock?.stock || 0);

    let periodLabel = 'ALL DATES';
    if (this.periodType === 'day') {
      periodLabel = `DAILY (${this.selectedDate || 'Today'})`;
    } else if (this.periodType === 'month') {
      periodLabel = `MONTHLY (${this.selectedDate ? this.selectedDate.slice(0, 7) : 'Current'})`;
    } else if (this.periodType === 'year') {
      periodLabel = `ANNUAL (${this.selectedDate ? this.selectedDate.slice(0, 4) : 'Current'})`;
    } else if (this.periodType === 'custom') {
      periodLabel = `CUSTOM (${this.startDate || ''} to ${this.endDate || ''})`;
    }

    if (type === 'batches') {
      const list = this.getFilteredBatches();

      if (list.length === 0) {
        return app.showAlert({ title: 'No Data to Print', message: 'No chocolate batches match the selected filters.' });
      }

      const totalLiters = list.reduce((sum, b) => sum + (Number(b.liters_produced) || 0), 0);
      const totalCost = list.reduce((sum, b) => sum + (Number(b.total_cost) || 0), 0);

      const html = `
        <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 4px 4px 0 4px; font-family: 'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; background: #fff; box-sizing: border-box; font-size: 9px; line-height: 1.35;">
          <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px;">
            <h1 style="font-size: 16px; font-weight: 700; text-transform: uppercase; margin: 0; letter-spacing: 0.5px; color: #000;">${company}</h1>
            <p style="font-size: 9.5px; color: #000; margin: 2px 0 0 0; font-weight: 600;">${address} • Phone: ${phone}</p>
          </div>

          <div style="border: 1.5px solid #000; color: #000; background: #fff; text-align: center; padding: 3px 10px; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin: 4px 0 6px 0;">
            CHOCOLATE PRODUCTION REPORT
          </div>

          <div class="a5-meta-box" style="display: flex; justify-content: space-between; font-size: 9.5px; margin-bottom: 6px; padding: 5px 9px; background: #fff; border: 1.5px solid #000; color: #000; line-height: 1.5;">
            <div>
              <div><strong>Filter Period:</strong> ${periodLabel}</div>
              <div><strong>Total Productions:</strong> <b>${list.length}</b></div>
            </div>
            <div style="text-align: right;">
              <div><strong>Generated:</strong> ${app.formatDateTime ? app.formatDateTime(new Date()) : new Date().toLocaleDateString('en-GB')}</div>
              <div><strong>Current Stock:</strong> <b>${currentStockLiters.toLocaleString()} Liters</b></div>
            </div>
          </div>

          <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 8px; margin: 4px 0; background: #fff;">
            <thead>
              <tr style="background: #fff; border-bottom: 1.5px solid #000;">
                <th style="border: 1px solid #000; padding: 3px 4px; text-align: center; width: 22px; font-weight: 700; color: #000;">#</th>
                <th style="border: 1px solid #000; padding: 3px 5px; text-align: left; font-weight: 700; color: #000; width: 85px;">Date</th>
                <th style="border: 1px solid #000; padding: 3px 5px; text-align: right; font-weight: 700; color: #000; width: 60px;">Liters</th>
                <th style="border: 1px solid #000; padding: 3px 5px; text-align: left; font-weight: 700; color: #000;">Materials Consumed</th>
                <th style="border: 1px solid #000; padding: 3px 5px; text-align: right; font-weight: 700; color: #000; width: 70px;">Total Cost</th>
                <th style="border: 1px solid #000; padding: 3px 5px; text-align: right; font-weight: 700; color: #000; width: 60px;">Cost / L</th>
              </tr>
            </thead>
            <tbody>
              ${list.map((b, idx) => `
                <tr>
                  <td style="border: 1px solid #000; padding: 3px 4px; text-align: center; color: #000;">${idx + 1}</td>
                  <td style="border: 1px solid #000; padding: 3px 5px; color: #000; white-space: nowrap;">${app.formatDateTime ? app.formatDateTime(b.date, b.created_at) : b.date}</td>
                  <td style="border: 1px solid #000; padding: 3px 5px; text-align: right; font-weight: 700; color: #000;">+${Number(b.liters_produced).toLocaleString()} L</td>
                  <td style="border: 1px solid #000; padding: 3px 5px; color: #000;">${b.materials_summary || '—'}</td>
                  <td style="border: 1px solid #000; padding: 3px 5px; text-align: right; font-weight: 600; color: #000;">Rs. ${Math.round(b.total_cost || 0).toLocaleString()}</td>
                  <td style="border: 1px solid #000; padding: 3px 5px; text-align: right; color: #000;">Rs. ${Math.round(b.cost_per_liter || 0).toLocaleString()}</td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr style="background: #fff; font-weight: 700; border-top: 1.5px solid #000; color: #000;">
                <td colspan="2" style="border: 1px solid #000; padding: 4px 5px; text-align: right; text-transform: uppercase;">TOTAL (${list.length} Productions):</td>
                <td style="border: 1px solid #000; padding: 4px 5px; text-align: right;">+${totalLiters.toLocaleString()} L</td>
                <td style="border: 1px solid #000; padding: 4px 5px;"></td>
                <td style="border: 1px solid #000; padding: 4px 5px; text-align: right;">Rs. ${Math.round(totalCost).toLocaleString()}</td>
                <td style="border: 1px solid #000; padding: 4px 5px; text-align: right;">Rs. ${totalLiters > 0 ? Math.round(totalCost / totalLiters).toLocaleString() : 0}</td>
              </tr>
            </tfoot>
          </table>

          <div class="a5-signatures" style="margin-top: 25px; display: flex; justify-content: space-between; font-size: 8.5px;">
            <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 42%; text-align: center; padding-top: 4px; font-weight: 600; text-transform: uppercase; color: #000;">
              Production Incharge
            </div>
            <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 42%; text-align: center; padding-top: 4px; font-weight: 600; text-transform: uppercase; color: #000;">
              Factory Manager
            </div>
          </div>
        </div>
      `;

      app.showA5Preview(html, `Chocolate Production Report (${periodLabel})`);
      return;
    }

    // Movements report
    const list = this.getFilteredMovements();

    if (list.length === 0) {
      return app.showAlert({ title: 'No Data to Print', message: 'No chocolate stock history movements match the selected filters.' });
    }

    let totalInflow = 0;
    let totalOutflow = 0;
    list.forEach(l => {
      const change = Number(l.liters_change) || 0;
      if (change > 0) totalInflow += change;
      else totalOutflow += Math.abs(change);
    });
    const netChange = totalInflow - totalOutflow;

    const html = `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 4px 4px 0 4px; font-family: 'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; background: #fff; box-sizing: border-box; font-size: 9px; line-height: 1.35;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px;">
          <h1 style="font-size: 16px; font-weight: 700; text-transform: uppercase; margin: 0; letter-spacing: 0.5px; color: #000;">${company}</h1>
          <p style="font-size: 9.5px; color: #000; margin: 2px 0 0 0; font-weight: 600;">${address} • Phone: ${phone}</p>
        </div>

        <div style="border: 1.5px solid #000; color: #000; background: #fff; text-align: center; padding: 3px 10px; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin: 4px 0 6px 0;">
          CHOCOLATE STOCK MOVEMENTS REPORT
        </div>

        <div class="a5-meta-box" style="display: flex; justify-content: space-between; font-size: 9.5px; margin-bottom: 6px; padding: 5px 9px; background: #fff; border: 1.5px solid #000; color: #000; line-height: 1.5;">
          <div>
            <div><strong>Filter Period:</strong> ${periodLabel}</div>
            <div><strong>Total Records:</strong> <b>${list.length} Movements</b></div>
          </div>
          <div style="text-align: right;">
            <div><strong>Generated:</strong> ${app.formatDateTime ? app.formatDateTime(new Date()) : new Date().toLocaleDateString('en-GB')}</div>
            <div><strong>Current Stock:</strong> <b>${currentStockLiters.toLocaleString()} Liters</b></div>
          </div>
        </div>

        <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 8px; margin: 4px 0; background: #fff;">
          <thead>
            <tr style="background: #fff; border-bottom: 1.5px solid #000;">
              <th style="border: 1px solid #000; padding: 3px 4px; text-align: center; width: 22px; font-weight: 700; color: #000;">#</th>
              <th style="border: 1px solid #000; padding: 3px 5px; text-align: left; font-weight: 700; color: #000; width: 85px;">Date &amp; Time</th>
              <th style="border: 1px solid #000; padding: 3px 5px; text-align: left; font-weight: 700; color: #000; width: 75px;">Action</th>
              <th style="border: 1px solid #000; padding: 3px 5px; text-align: right; font-weight: 700; color: #000; width: 55px;">Quantity</th>
              <th style="border: 1px solid #000; padding: 3px 5px; text-align: right; font-weight: 700; color: #000; width: 45px;">Before</th>
              <th style="border: 1px solid #000; padding: 3px 5px; text-align: right; font-weight: 700; color: #000; width: 45px;">Current</th>
              <th style="border: 1px solid #000; padding: 3px 5px; text-align: left; font-weight: 700; color: #000;">Details</th>
            </tr>
          </thead>
          <tbody>
            ${list.map((l, idx) => {
              const isAdd = (l.liters_change || 0) > 0;
              const actionTxt = l.action === 'PRODUCTION' ? 'PRODUCTION' : (l.action === 'CARTON_PACKED' ? 'PACKED IN CTN' : l.action);
              return `
                <tr>
                  <td style="border: 1px solid #000; padding: 3px 4px; text-align: center; color: #000;">${idx + 1}</td>
                  <td style="border: 1px solid #000; padding: 3px 5px; color: #000; white-space: nowrap;">${app.formatDateTime ? app.formatDateTime(l.date, l.created_at) : l.date}</td>
                  <td style="border: 1px solid #000; padding: 3px 5px; font-weight: 600; color: #000;">${actionTxt}</td>
                  <td style="border: 1px solid #000; padding: 3px 5px; text-align: right; font-weight: 700; color: #000; white-space: nowrap;">${isAdd ? '+' : ''}${Number(l.liters_change).toLocaleString()} L</td>
                  <td style="border: 1px solid #000; padding: 3px 5px; text-align: right; color: #000;">${l.stock_before} L</td>
                  <td style="border: 1px solid #000; padding: 3px 5px; text-align: right; font-weight: 700; color: #000;">${l.stock_after} L</td>
                  <td style="border: 1px solid #000; padding: 3px 5px; color: #000;">${l.notes || '—'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
          <tfoot>
            <tr style="background: #fff; font-weight: 700; border-top: 1.5px solid #000; color: #000;">
              <td colspan="3" style="border: 1px solid #000; padding: 4px 5px; text-align: right; text-transform: uppercase;">
                TOTALS: Produced: +${totalInflow.toLocaleString()} L | Used: -${totalOutflow.toLocaleString()} L
              </td>
              <td style="border: 1px solid #000; padding: 4px 5px; text-align: right;">${netChange >= 0 ? '+' : ''}${netChange.toLocaleString()} L</td>
              <td colspan="3" style="border: 1px solid #000; padding: 4px 5px; text-align: right; text-transform: uppercase;">
                CURRENT STOCK: ${currentStockLiters.toLocaleString()} LITERS
              </td>
            </tr>
          </tfoot>
        </table>

        <div class="a5-signatures" style="margin-top: 25px; display: flex; justify-content: space-between; font-size: 8.5px;">
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 42%; text-align: center; padding-top: 4px; font-weight: 600; text-transform: uppercase; color: #000;">
            Stock Incharge
          </div>
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 42%; text-align: center; padding-top: 4px; font-weight: 600; text-transform: uppercase; color: #000;">
            Factory Manager
          </div>
        </div>
      </div>
    `;

    app.showA5Preview(html, `Chocolate Stock Movements (${periodLabel})`);
  },

  async printBatchSlip(batchId) {
    try {
      app.showLoading?.();
      const batches = (await window.api.getChocolateBatches?.()) || [];
      app.hideLoading?.();
      const batch = batches.find(b => b.id === batchId);
      if (!batch) {
        return app.showAlert({ title: 'Error', message: 'Chocolate batch record not found.' });
      }

      const settings = app.settings || {};
      const company = settings.company_name || 'Delicious Superstar Foods';
      const address = settings.address || 'Hasan Abdal';
      const phone = settings.phone || '0315-6795995';

      let materialsList = [];
      try {
        materialsList = typeof batch.materials_json === 'string' ? JSON.parse(batch.materials_json) : (batch.materials_json || []);
      } catch (e) {
        materialsList = [];
      }

      const html = `
        <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 4px; font-family: 'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; background: #fff; box-sizing: border-box; font-size: 9.5px; line-height: 1.35;">
          <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px;">
            <h1 style="font-size: 16px; font-weight: 700; text-transform: uppercase; margin: 0; letter-spacing: 0.5px; color: #000;">${company}</h1>
            <p style="font-size: 9.5px; color: #000; margin: 2px 0 0 0; font-weight: 600;">${address}</p>
            <p style="font-size: 9px; color: #000; margin: 1px 0 0 0; font-weight: 500;">Tel: ${phone}</p>
          </div>

          <div style="border: 1.5px solid #000; color: #000; background: #fff; text-align: center; padding: 3px 10px; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin: 4px 0 6px 0;">
            CHOCOLATE PRODUCTION VOUCHER
          </div>

          <div class="a5-meta-box" style="display: flex; justify-content: space-between; font-size: 10.5px; margin-bottom: 8px; padding: 7px 11px; background: #fff; border: 1.5px solid #000; color: #000; line-height: 1.55;">
            <div>
              <div><strong>Item Produced:</strong> <strong>Prepared Chocolate</strong></div>
              <div><strong>Liters Produced:</strong> <strong>+${Number(batch.liters_produced).toLocaleString()} Liters</strong></div>
            </div>
            <div style="text-align: right;">
              <div><strong>Production Date:</strong> ${batch.date}</div>
              <div><strong>Total Material Cost:</strong> <strong>Rs. ${Math.round(batch.total_cost || 0).toLocaleString()}</strong></div>
              <div><strong>Cost / Liter:</strong> <strong>Rs. ${Math.round(batch.cost_per_liter || 0).toLocaleString()} / Liter</strong></div>
            </div>
          </div>

          <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 8.5px; margin: 6px 0; background: #fff;">
            <thead>
              <tr style="background: #fff; border-bottom: 1.5px solid #000;">
                <th style="border: 1px solid #000; padding: 4px 5px; text-align: center; width: 26px; font-weight: 600; font-size: 8.5px; color: #000;">#</th>
                <th style="border: 1px solid #000; padding: 4px 6px; text-align: left; font-weight: 600; font-size: 8.5px; color: #000;">Recipe Raw Material</th>
                <th style="border: 1px solid #000; padding: 4px 6px; text-align: right; width: 110px; font-weight: 600; font-size: 8.5px; color: #000;">Qty Consumed</th>
                <th style="border: 1px solid #000; padding: 4px 6px; text-align: right; width: 95px; font-weight: 600; font-size: 8.5px; color: #000;">Total Line Cost</th>
              </tr>
            </thead>
            <tbody>
              ${materialsList.length > 0 ? materialsList.map((m, idx) => `
                <tr>
                  <td style="border: 1px solid #000; padding: 4px 5px; text-align: center; font-size: 8.5px; color: #000;">${idx + 1}</td>
                  <td style="border: 1px solid #000; padding: 4px 6px; font-weight: 600; font-size: 8.5px; color: #000;">${m.material_name}</td>
                  <td style="border: 1px solid #000; padding: 4px 6px; text-align: right; font-weight: 700; font-size: 8.5px; color: #000;">${m.display_qty || this.formatUsageQuantity(m.qty_used, (this.materials || []).find(x => x.id === m.material_id)) || `${m.qty_used} ${m.unit || ''}`}</td>
                  <td style="border: 1px solid #000; padding: 4px 6px; text-align: right; font-size: 8.5px; color: #000;">Rs. ${Math.round(m.line_cost || 0).toLocaleString()}</td>
                </tr>
              `).join('') : `
                <tr>
                  <td colspan="4" style="border: 1px solid #000; padding: 8px; text-align: center; color: #000;">
                    ${batch.materials_summary || 'Standard ingredients consumed.'}
                  </td>
                </tr>
              `}
            </tbody>
            <tfoot>
              <tr style="background: #fff; font-weight: 700; border-top: 1.5px solid #000; color: #000;">
                <td colspan="2" style="border: 1px solid #000; padding: 4px 6px; text-align: right; text-transform: uppercase; font-size: 8.5px;">Total Recipe Material Cost:</td>
                <td colspan="2" style="border: 1px solid #000; padding: 4px 6px; text-align: right; font-size: 8.5px;">Rs. ${Math.round(batch.total_cost || 0).toLocaleString()}</td>
              </tr>
            </tfoot>
          </table>

          <div class="a5-signatures" style="margin-top: 35px; display: flex; justify-content: space-between; font-size: 9px;">
            <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 42%; text-align: center; padding-top: 4px; font-weight: 600; text-transform: uppercase; color: #000;">
              Chocolate Preparation Incharge
            </div>
            <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 42%; text-align: center; padding-top: 4px; font-weight: 600; text-transform: uppercase; color: #000;">
              Factory / Store Incharge
            </div>
          </div>
        </div>
      `;

      app.showA5Preview(html, `Chocolate Production Voucher (${batch.date})`);
    } catch (err) {
      app.hideLoading?.();
      console.error('Error generating chocolate batch slip:', err);
      app.showAlert({ title: 'Error', message: err.message || 'Failed to print chocolate production voucher.' });
    }
  },

  deleteBatch(id) {
    app.authorizeAction(() => {
      app.showConfirm({
        title: 'Delete & Revert Chocolate Production?',
        message: `Are you sure you want to delete this chocolate production record?<br><br>&bull; Deducted raw materials will be restored back to stock.<br>&bull; Produced liters will be removed from Chocolate stock.`,
        confirmText: 'Yes, Delete & Revert',
        confirmColor: 'bg-rose-600 hover:bg-rose-700 text-white',
        onConfirm: async () => {
          app.showLoading?.();
          try {
            const res = await window.api.deleteChocolateBatch(id);
            app.hideLoading?.();
            if (res && res.success) {
              app.showToast('Chocolate production record deleted and stock reverted successfully!', 'success');
              await this.loadData();
              this.switchTab('batches');
            } else {
              app.showAlert({ title: 'Error', message: (res && res.error) || 'Failed to delete production record.' });
            }
          } catch (err) {
            app.hideLoading?.();
            console.error('Error deleting chocolate batch:', err);
            app.showAlert({ title: 'Error', message: err.message });
          }
        }
      });
    }, 'delete chocolate production');
  }
};

// Unified Ice Cream Factory Dashboard
window.Dashboard = {
  summary: null,
  recentDeliveries: [],
  recentExpenses: [],
  cars: [],

  async render(container) {
    this.container = container;
    // Immediate render so the dashboard layout is visible instantly without a blank screen
    this.renderUI();
    await this.loadStats();
  },

  async loadStats() {
    try {
      const today = (window.app && typeof app.getTodayDate === 'function') 
        ? app.getTodayDate() 
        : (() => {
            const d = new Date();
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          })();
      const [summary, cars, recentDeliveries, recentExpenses] = await Promise.all([
        window.api.getIcecreamFactorySummary(today),
        window.api.getCars(),
        window.api.getShopDeliveries({ fromDate: today, toDate: today }),
        window.api.getExpenses({ limit: 5 })
      ]);
      this.summary = summary || {};
      this.cars = cars || [];
      this.recentDeliveries = recentDeliveries || [];
      this.recentExpenses = (recentExpenses || []).slice(0, 3);
      this.renderUI();
    } catch (e) {
      console.error('Failed to load factory dashboard:', e);
      if (this.container && !this.container.firstElementChild) {
        this.container.innerHTML = `<div class="p-6 text-red-500 font-bold">Error loading dashboard: ${e.message}</div>`;
      }
    }
  },

  renderUI() {
    if (!this.container) return;

    const s = this.summary || {};
    const raw = s.rawMaterials || { total_materials: 0, total_raw_value: 0, low_stock_count: 0 };
    const single = s.singleItems || { total_items: 0, total_single_pieces: 0, total_single_cost: 0 };
    const cartons = s.packedCartons || { total_carton_variants: 0, total_warehouse_cartons: 0, total_warehouse_sale_value: 0 };
    const carStats = s.cars || { total_cars: 0, active_cars: 0, total_cartons_in_cars: 0 };
    const today = s.today || { date: '', sales: 0, received: 0, invoices: 0, cartons_sold: 0 };
    const salesmenKhata = s.salesmenKhata || { total_salesmen: 0, total_receivable: 0, salesmen_with_balance: 0, total_collected_today: 0, total_collected_all_time: 0 };
    const suppliersKhata = s.suppliersKhata || { total_suppliers: 0, total_payable: 0, suppliers_with_balance: 0, total_paid_today: 0, total_paid_all_time: 0 };

    const settings = app.settings || {};
    const company = (settings.company_name || 'Delicious Superstar Foods').replace(/\s*\(Branch \d+\)/i, '').trim() || 'Delicious Superstar Foods';

    // Prioritize cars by total loaded items (cartons + shopers) descending, max 2
    const sortedCars = [...(this.cars || [])].sort((a, b) => {
      const aTotal = ((a.total_loaded_ctns !== undefined ? a.total_loaded_ctns : a.total_loaded_cartons) || 0) + (a.total_loaded_shopers || 0);
      const bTotal = ((b.total_loaded_ctns !== undefined ? b.total_loaded_ctns : b.total_loaded_cartons) || 0) + (b.total_loaded_shopers || 0);
      if (bTotal !== aTotal) return bTotal - aTotal;
      return (b.id || 0) - (a.id || 0);
    }).slice(0, 2);

    this.container.innerHTML = `
      <div class="h-full flex flex-col gap-3.5 w-full overflow-y-auto custom-scrollbar">
        
        <!-- Welcome & Factory Header -->
        <div class="relative overflow-hidden bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950 text-white py-4.5 px-6 rounded-2xl shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border border-slate-800/80 min-h-[82px]">
          <div class="absolute -right-10 -top-10 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>
          <div class="absolute right-48 -bottom-10 w-44 h-44 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>

          <div class="relative z-10 flex items-center gap-4">
            <div class="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/25 text-amber-300 flex items-center justify-center shrink-0 shadow-inner">
              <i data-lucide="factory" class="w-6 h-6"></i>
            </div>
            <div>
              <h2 class="text-2xl font-black tracking-tight text-white leading-tight">${company}</h2>
              <p class="text-[12.5px] text-slate-300 font-medium mt-1">Real-time control center for factory inventory, packaging, delivery vehicles &amp; sales.</p>
            </div>
          </div>

          <div class="relative z-10 flex items-center gap-3 flex-wrap">
            <span class="inline-flex items-center gap-2 text-xs text-slate-300 font-mono font-semibold bg-white/5 border border-white/10 px-3.5 h-10 rounded-xl backdrop-blur-xs shadow-2xs">
              <i data-lucide="clock" class="w-4 h-4 text-amber-400"></i>
              <span id="dashboard-live-clock" class="tabular-nums">${app.formatDateTime(new Date())}</span>
            </span>
            <button onclick="app.navigate('shop-sales')" class="px-5 h-10 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs rounded-xl transition-all shadow-md hover:shadow-lg flex items-center gap-2 cursor-pointer active:scale-95">
              <i data-lucide="shopping-cart" class="w-4 h-4"></i>
              <span>New Sale</span>
            </button>
          </div>
        </div>

        <!-- 4-STAGE FACTORY WORKFLOW INTERACTIVE STEPPER -->
        <div>
          <div class="flex items-center justify-between mb-3 px-1">
            <h3 class="text-xs font-black uppercase text-slate-500 tracking-wider flex items-center gap-2">
              <i data-lucide="git-commit" class="w-4 h-4 text-amber-500"></i> The 4 Factory Stages Workflow
            </h3>
            <span class="text-[11px] font-bold text-slate-500">Click any stage to open</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            
            <!-- Stage 1 Card: Raw Materials -->
            <div onclick="app.navigate('raw-materials')" class="bg-white py-3 px-3.5 rounded-2xl border-2 border-emerald-300/80 hover:border-emerald-500 hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between group shadow-xs">
              <div>
                <div class="flex items-center justify-between">
                  <span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[10px] tracking-wider uppercase">Stage 1</span>
                  <div class="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-all shadow-2xs">
                    <i data-lucide="boxes" class="w-3.5 h-3.5"></i>
                  </div>
                </div>
                <div class="mt-2">
                  <h4 class="font-black text-xs text-slate-800 group-hover:text-emerald-700 transition-colors">Raw Materials</h4>
                  <div class="text-2xl font-black text-slate-900 tabular-nums mt-0.5">Rs. ${Math.round(raw.total_raw_value).toLocaleString()}</div>
                </div>
              </div>
              <div class="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                ${raw.low_stock_count > 0 ? `<span class="font-black text-rose-600">⚠️ ${raw.low_stock_count} low stock</span>` : `<span class="font-bold text-emerald-700">✓ Stock healthy</span>`}
                <div class="w-6 h-6 rounded-lg bg-emerald-50 border border-emerald-200/90 text-emerald-700 flex items-center justify-center shadow-2xs group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600 transition-all shrink-0">
                  <i data-lucide="arrow-right" class="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"></i>
                </div>
              </div>
            </div>

            <!-- Stage 2 Card: Carton Packing -->
            <div onclick="app.navigate('carton-packing')" class="bg-white py-3 px-3.5 rounded-2xl border-2 border-purple-300/80 hover:border-purple-500 hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between group shadow-xs">
              <div>
                <div class="flex items-center justify-between">
                  <span class="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-black text-[10px] tracking-wider uppercase">Stage 2</span>
                  <div class="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center group-hover:bg-purple-600 group-hover:text-white transition-all shadow-2xs">
                    <i data-lucide="package" class="w-3.5 h-3.5"></i>
                  </div>
                </div>
                <div class="mt-2">
                  <h4 class="font-black text-xs text-slate-800 group-hover:text-purple-700 transition-colors">Carton Packing</h4>
                  <div class="text-2xl font-black text-purple-700 tabular-nums mt-0.5 flex items-baseline gap-1.5 flex-wrap">
                    <span class="text-2xl">${(cartons.total_warehouse_cartons || 0).toLocaleString()}</span> <span class="text-xs font-black text-purple-900 bg-purple-100 px-1.5 py-0.5 rounded-md">ctns</span> <span class="text-purple-300 font-bold text-sm">•</span> <span class="text-2xl text-purple-700">${(cartons.total_warehouse_shopers || 0).toLocaleString()}</span> <span class="text-xs font-black text-purple-900 bg-purple-100 px-1.5 py-0.5 rounded-md">shopers</span>
                  </div>
                </div>
              </div>
              <div class="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                <span class="font-bold text-slate-700">Total Stock Value: <span class="font-black text-slate-900">Rs. ${Math.round(cartons.total_warehouse_sale_value || 0).toLocaleString()}</span></span>
                <div class="w-6 h-6 rounded-lg bg-purple-50 border border-purple-200/90 text-purple-700 flex items-center justify-center shadow-2xs group-hover:bg-purple-600 group-hover:text-white group-hover:border-purple-600 transition-all shrink-0">
                  <i data-lucide="arrow-right" class="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"></i>
                </div>
              </div>
            </div>

            <!-- Stage 3 Card: Cars & Delivery Loading -->
            <div onclick="app.navigate('car-loading')" class="bg-white py-3 px-3.5 rounded-2xl border-2 border-blue-300/80 hover:border-blue-500 hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between group shadow-xs">
              <div>
                <div class="flex items-center justify-between">
                  <span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-black text-[10px] tracking-wider uppercase">Stage 3</span>
                  <div class="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-all shadow-2xs">
                    <i data-lucide="truck" class="w-3.5 h-3.5"></i>
                  </div>
                </div>
                <div class="mt-2">
                  <h4 class="font-black text-xs text-slate-800 group-hover:text-blue-700 transition-colors">Car Loading</h4>
                  <div class="text-2xl font-black text-blue-700 tabular-nums mt-0.5 flex items-baseline gap-1.5 flex-wrap">
                    <span class="text-2xl">${(carStats.total_ctns_in_cars !== undefined ? carStats.total_ctns_in_cars : (carStats.total_cartons_in_cars || 0)).toLocaleString()}</span> <span class="text-xs font-black text-blue-900 bg-blue-100 px-1.5 py-0.5 rounded-md">ctns</span> <span class="text-blue-300 font-bold text-sm">•</span> <span class="text-2xl text-sky-700">${(carStats.total_shopers_in_cars || 0).toLocaleString()}</span> <span class="text-xs font-black text-sky-900 bg-sky-100 px-1.5 py-0.5 rounded-md">shopers</span>
                  </div>
                </div>
              </div>
              <div class="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                <span class="font-bold text-slate-700"><span class="font-black text-slate-900">${carStats.total_cars || 0}</span> delivery vehicles</span>
                <div class="w-6 h-6 rounded-lg bg-blue-50 border border-blue-200/90 text-blue-700 flex items-center justify-center shadow-2xs group-hover:bg-blue-600 group-hover:text-white group-hover:border-blue-600 transition-all shrink-0">
                  <i data-lucide="arrow-right" class="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"></i>
                </div>
              </div>
            </div>

            <!-- Stage 4 Card: New Sale -->
            <div onclick="app.navigate('shop-sales')" class="bg-white py-3 px-3.5 rounded-2xl border-2 border-amber-300/80 hover:border-amber-500 hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between group shadow-xs">
              <div>
                <div class="flex items-center justify-between">
                  <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-black text-[10px] tracking-wider uppercase">Stage 4</span>
                  <div class="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center group-hover:bg-amber-500 group-hover:text-slate-950 transition-all shadow-2xs">
                    <i data-lucide="shopping-cart" class="w-3.5 h-3.5"></i>
                  </div>
                </div>
                <div class="mt-2">
                  <h4 class="font-black text-xs text-slate-800 group-hover:text-amber-700 transition-colors">New Sale</h4>
                  <div class="text-2xl font-black text-emerald-700 tabular-nums mt-0.5">Rs. ${Math.round(today.sales).toLocaleString()}</div>
                </div>
              </div>
              <div class="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                <span class="font-bold text-slate-700">
                  ${(today.shopers_sold > 0 && today.ctns_sold > 0)
                    ? `<span class="font-black text-slate-900">${today.ctns_sold}</span> <span class="text-[10px] font-black uppercase text-amber-950 bg-amber-100 px-1.5 py-0.5 rounded">ctns</span>, <span class="font-black text-slate-900">${today.shopers_sold}</span> <span class="text-[10px] font-black uppercase text-amber-950 bg-amber-100 px-1.5 py-0.5 rounded">shopers</span> sold today`
                    : (today.shopers_sold > 0
                      ? `<span class="font-black text-slate-900">${today.shopers_sold}</span> <span class="text-[10px] font-black uppercase text-amber-950 bg-amber-100 px-1.5 py-0.5 rounded">shopers</span> sold today`
                      : `<span class="font-black text-slate-900">${today.ctns_sold !== undefined ? today.ctns_sold : (today.cartons_sold || 0)}</span> <span class="text-[10px] font-black uppercase text-amber-950 bg-amber-100 px-1.5 py-0.5 rounded">ctns</span> sold today`
                    )
                  }
                </span>
                <div class="w-6 h-6 rounded-lg bg-amber-50 border border-amber-200/90 text-amber-800 flex items-center justify-center shadow-2xs group-hover:bg-amber-500 group-hover:text-slate-950 group-hover:border-amber-500 transition-all shrink-0">
                  <i data-lucide="arrow-right" class="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"></i>
                </div>
              </div>
            </div>

          </div>
        </div>

        <!-- Khata Accounts Real-Time Health Bar -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <!-- Salesmen Khata Quick Card -->
          <div onclick="app.navigate('customers')" class="bg-white px-3.5 py-3 rounded-2xl border border-slate-200/90 hover:border-amber-400 hover:shadow-xs transition-all cursor-pointer flex items-center justify-between group">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 flex items-center justify-center font-bold group-hover:bg-amber-500 group-hover:text-slate-950 transition-all shadow-2xs shrink-0">
                <i data-lucide="users" class="w-5 h-5"></i>
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <h4 class="font-black text-xs text-slate-900 group-hover:text-amber-700 transition-colors uppercase tracking-wider">Salesmen Khata</h4>
                  <span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200/90 text-[11px] font-black tracking-tight whitespace-nowrap shadow-2xs">${salesmenKhata.total_salesmen || 0} salesmen</span>
                </div>
                <div class="text-xs font-bold text-slate-600 mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <span>To Receive:</span>
                  <span class="font-black text-rose-600 tabular-nums">Rs. ${Math.round(salesmenKhata.total_receivable || 0).toLocaleString()}</span>
                  ${salesmenKhata.total_collected_today > 0 ? `<span class="text-slate-300">•</span><span class="text-emerald-700 font-black tabular-nums">Today: Rs. ${Math.round(salesmenKhata.total_collected_today).toLocaleString()}</span>` : ''}
                </div>
              </div>
            </div>
            <div class="px-3 py-1 rounded-xl bg-amber-50 group-hover:bg-amber-100 text-amber-900 border border-amber-300/80 font-black text-xs flex items-center gap-1.5 shadow-2xs transition-all shrink-0">
              <span>View</span>
              <i data-lucide="arrow-right" class="w-3.5 h-3.5 text-amber-700 group-hover:translate-x-0.5 transition-transform"></i>
            </div>
          </div>

          <!-- Suppliers Khata Quick Card -->
          <div onclick="app.navigate('suppliers')" class="bg-white px-3.5 py-3 rounded-2xl border border-slate-200/90 hover:border-blue-400 hover:shadow-xs transition-all cursor-pointer flex items-center justify-between group">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 flex items-center justify-center font-bold group-hover:bg-blue-600 group-hover:text-white transition-all shadow-2xs shrink-0">
                <i data-lucide="truck" class="w-5 h-5"></i>
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <h4 class="font-black text-xs text-slate-900 group-hover:text-blue-700 transition-colors uppercase tracking-wider">Suppliers Khata</h4>
                  <span class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-900 border border-blue-200/90 text-[11px] font-black tracking-tight whitespace-nowrap shadow-2xs">${suppliersKhata.total_suppliers || 0} ${(suppliersKhata.total_suppliers === 1) ? 'supplier' : 'suppliers'}</span>
                </div>
                <div class="text-xs font-bold text-slate-600 mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <span>To Pay:</span>
                  <span class="font-black text-amber-700 tabular-nums">Rs. ${Math.round(suppliersKhata.total_payable || 0).toLocaleString()}</span>
                  ${suppliersKhata.total_paid_today > 0 ? `<span class="text-slate-300">•</span><span class="text-emerald-700 font-black tabular-nums">Today: Rs. ${Math.round(suppliersKhata.total_paid_today).toLocaleString()}</span>` : ''}
                </div>
              </div>
            </div>
            <div class="px-3 py-1 rounded-xl bg-blue-50 group-hover:bg-blue-100 text-blue-900 border border-blue-300/80 font-black text-xs flex items-center gap-1.5 shadow-2xs transition-all shrink-0">
              <span>View</span>
              <i data-lucide="arrow-right" class="w-3.5 h-3.5 text-blue-700 group-hover:translate-x-0.5 transition-transform"></i>
            </div>
          </div>
        </div>

        <!-- Middle: Today's Sales (Full Width directly under top 5 boxes) -->
        <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-2.5">
          <div class="flex items-center justify-between pb-2 border-b border-slate-100">
            <div class="flex items-center gap-2">
              <i data-lucide="receipt" class="w-4 h-4 text-amber-500"></i>
              <h3 class="font-black text-sm text-slate-900">Today's Sales</h3>
            </div>
            <button onclick="app.navigate('proposals')" class="px-3 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300/80 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shadow-2xs hover:shadow-xs active:scale-95 cursor-pointer">
              <span>View All Sales</span>
              <i data-lucide="arrow-right" class="w-3.5 h-3.5 text-amber-600"></i>
            </button>
          </div>

          ${this.recentDeliveries.length === 0 ? `
            <div class="p-8 text-center text-slate-500 bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
              <p class="font-bold text-xs text-slate-600">No sales recorded yet today.</p>
              <p class="text-[11px] text-slate-500 mt-0.5 font-medium">Click "+ New Sale" to record your first sale for today.</p>
            </div>
          ` : `
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs border-collapse border border-slate-200">
                <thead class="bg-amber-100 text-[11px] font-black uppercase tracking-wider text-amber-950 border-b-2 border-amber-300 select-none">
                  <tr class="bg-amber-100 border-b-2 border-amber-300">
                    <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200">Invoice #</th>
                    <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200">Salesman</th>
                    <th class="bg-amber-100 py-2.5 px-3 border-r border-amber-200">Vehicle</th>
                    <th class="bg-amber-100 py-2.5 px-3 text-center border-r border-amber-200">Cartons / Shopers</th>
                    <th class="bg-amber-100 py-2.5 px-3 text-right border-r border-amber-200">Total</th>
                    <th class="bg-amber-100 py-2.5 px-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
                  ${this.recentDeliveries.slice(0, 5).map(d => `
                    <tr class="hover:bg-slate-50">
                      <td class="py-1.5 px-3 border-r border-slate-200">
                        <div class="font-mono font-bold text-slate-900 text-xs">${d.invoice_no}</div>
                        <div class="text-[10px] text-slate-500 font-bold whitespace-nowrap leading-tight">${app.formatDateTime(d.date, d.created_at)}</div>
                      </td>
                      <td class="py-1.5 px-3 font-black text-slate-900 text-xs border-r border-slate-200">${d.shop_name}</td>
                      <td class="py-1.5 px-3 text-slate-700 font-bold text-[11px] border-r border-slate-200">${d.car_number || 'Direct'}</td>
                      <td class="py-1.5 px-3 text-center font-black text-xs tabular-nums border-r border-slate-200">
                        ${(() => {
                          const delCtns = d.delivered_ctns !== undefined ? (Number(d.delivered_ctns) || 0) : (Number(d.total_cartons_delivered) || 0);
                          const delShopers = Number(d.delivered_shopers) || 0;
                          const retCtns = d.returned_ctns !== undefined ? (Number(d.returned_ctns) || 0) : (Number(d.total_cartons_returned) || 0);
                          const retShopers = Number(d.returned_shopers) || 0;

                          const netCtns = Math.max(0, delCtns - retCtns);
                          const netShopers = Math.max(0, delShopers - retShopers);
                          const retTotal = retCtns + retShopers;

                          let qtyDisplay = '';
                          if (netCtns > 0 && netShopers > 0) {
                            qtyDisplay = `<span class="font-black text-blue-700 text-xs">${netCtns} <span class="text-[10px] font-black text-blue-900 bg-blue-100 px-1.5 py-0.5 rounded-md">ctns</span></span> <span class="text-slate-300 font-bold mx-0.5">•</span> <span class="font-black text-sky-700 text-xs">${netShopers} <span class="text-[10px] font-black text-sky-900 bg-sky-100 px-1.5 py-0.5 rounded-md">shopers</span></span>`;
                          } else if (netShopers > 0) {
                            qtyDisplay = `<span class="font-black text-sky-700 text-xs">${netShopers} <span class="text-[10px] font-black text-sky-900 bg-sky-100 px-1.5 py-0.5 rounded-md">shopers</span></span>`;
                          } else {
                            qtyDisplay = `<span class="font-black text-blue-700 text-xs">${netCtns} <span class="text-[10px] font-black text-blue-900 bg-blue-100 px-1.5 py-0.5 rounded-md">ctns</span></span>`;
                          }

                          return `
                            <div class="flex items-center justify-center gap-1.5 whitespace-nowrap">
                              ${qtyDisplay}
                              ${retTotal > 0 ? `
                                <span class="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[9px] font-black leading-none" title="${retTotal} returned (${retCtns} ctns, ${retShopers} shopers)">
                                  -${retTotal} ret
                                </span>
                              ` : ''}
                            </div>
                          `;
                        })()}
                      </td>
                      <td class="py-1.5 px-3 text-right font-black text-slate-900 text-xs tabular-nums border-r border-slate-200">Rs. ${Math.round(d.total_amount).toLocaleString()}</td>
                      <td class="py-1.5 px-3 text-center">
                        <button type="button" onclick="ShopSales.printDeliveryInvoice(${d.id})"
                                class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs mx-auto"
                                title="Print Delivery Invoice (A5)">
                          <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                        </button>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>

        <!-- Bottom 2 Columns: Delivery Cars & Van Balances vs Factory Expenses (50% / 50% Space) -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          
          <!-- Left (50%): Active Delivery Cars on Route -->
          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-2.5">
            <div class="flex items-center justify-between pb-2 border-b border-slate-100">
              <div class="flex items-center gap-2">
                <i data-lucide="truck" class="w-4 h-4 text-blue-600"></i>
                <h3 class="font-black text-sm text-slate-900">Delivery Cars &amp; Van Balances</h3>
              </div>
              <button onclick="app.navigate('car-loading')" class="px-3 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300/80 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shadow-2xs hover:shadow-xs active:scale-95 cursor-pointer">
                <span>Manage Cars</span>
                <i data-lucide="arrow-right" class="w-3.5 h-3.5 text-blue-600"></i>
              </button>
            </div>

            <div class="space-y-2.5">
              ${sortedCars.length === 0 ? `
                <div class="p-8 text-center text-slate-500 bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
                  <p class="font-bold text-xs text-slate-600">No delivery cars registered yet.</p>
                </div>
              ` : sortedCars.map(c => {
                const ctns = c.total_loaded_ctns !== undefined ? c.total_loaded_ctns : (c.total_loaded_cartons || 0);
                const shopers = c.total_loaded_shopers || 0;
                return `
                <div onclick="app.navigate('car-loading')" class="p-3 bg-slate-50 hover:bg-blue-50/60 rounded-2xl border border-slate-200/80 transition-all cursor-pointer flex items-center justify-between">
                  <div>
                    <h4 class="font-black text-xs text-slate-900">${c.car_number}</h4>
                    <p class="text-[11px] text-slate-700 font-semibold">${c.driver_name} ${c.phone ? `• ${c.phone}` : ''}</p>
                  </div>
                  <div class="text-right">
                    ${(ctns > 0 && shopers > 0) ? `
                      <div class="flex items-center gap-1.5 justify-end">
                        <span class="px-2 py-0.5 rounded-lg bg-blue-600 text-white font-black text-xs tabular-nums" title="Cartons loaded">
                          ${ctns} ctns
                        </span>
                        <span class="px-2 py-0.5 rounded-lg bg-sky-600 text-white font-black text-xs tabular-nums" title="Shopers loaded">
                          ${shopers} shopers
                        </span>
                      </div>
                    ` : (shopers > 0 ? `
                      <span class="px-2.5 py-1 rounded-xl bg-sky-600 text-white font-black text-xs tabular-nums block">
                        ${shopers} shopers
                      </span>
                    ` : (ctns > 0 ? `
                      <span class="px-2.5 py-1 rounded-xl bg-blue-600 text-white font-black text-xs tabular-nums block">
                        ${ctns} ctns
                      </span>
                    ` : `
                      <span class="px-2.5 py-1 rounded-xl bg-slate-200 text-slate-600 font-black text-xs tabular-nums block">
                        0 loaded
                      </span>
                    `))}
                    <span class="text-[10px] font-black uppercase text-slate-600 tracking-wider mt-0.5 block">loaded now</span>
                  </div>
                </div>
              `}).join('')}
            </div>
          </div>

          <!-- Right (50%): Recent Factory Expenses -->
          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-2.5">
            <div class="flex items-center justify-between pb-2 border-b border-slate-100">
              <div class="flex items-center gap-2">
                <i data-lucide="receipt" class="w-4 h-4 text-rose-500"></i>
                <h3 class="font-black text-sm text-slate-900">Recent Factory Expenses</h3>
              </div>
              <button onclick="app.navigate('expenses')" class="px-3 py-1 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300/80 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shadow-2xs hover:shadow-xs active:scale-95 cursor-pointer">
                <span>View All Expenses</span>
                <i data-lucide="arrow-right" class="w-3.5 h-3.5 text-rose-600"></i>
              </button>
            </div>

            ${this.recentExpenses.length === 0 ? `
              <div class="p-8 text-center text-slate-500 bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
                <p class="font-bold text-xs text-slate-600">No factory expenses recorded yet.</p>
                <p class="text-[11px] text-slate-500 mt-0.5 font-medium">Click "View All Expenses" to record factory utility, fuel, or operational expenses.</p>
              </div>
            ` : `
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs border-collapse border border-slate-200">
                  <thead class="bg-amber-100 text-[11px] font-black uppercase tracking-wider text-amber-950 border-b-2 border-amber-300 select-none">
                    <tr class="bg-amber-100 border-b-2 border-amber-300">
                      <th class="bg-amber-100 py-2.5 px-2.5 border-r border-amber-200 w-10 text-center">#</th>
                      <th class="bg-amber-100 py-2.5 px-2.5 border-r border-amber-200">Date</th>
                      <th class="bg-amber-100 py-2.5 px-2.5 border-r border-amber-200">Category</th>
                      <th class="bg-amber-100 py-2.5 px-2.5 border-r border-amber-200">Description</th>
                      <th class="bg-amber-100 py-2.5 px-2.5 text-right border-r border-amber-200">Amount</th>
                      <th class="bg-amber-100 py-2.5 px-2 text-center w-12">Action</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
                    ${this.recentExpenses.slice(0, 3).map((exp, idx) => `
                      <tr class="hover:bg-slate-50">
                        <td class="py-1.5 px-2.5 border-r border-slate-200 text-center font-bold text-slate-600 tabular-nums text-xs">${idx + 1}</td>
                        <td class="py-1.5 px-2.5 border-r border-slate-200 font-bold text-slate-800 text-xs whitespace-nowrap">
                          ${app.formatDateTime(exp.date, exp.created_at)}
                        </td>
                        <td class="py-1.5 px-2.5 border-r border-slate-200 whitespace-nowrap">
                          <span class="px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-100 rounded-md text-[10px] font-black uppercase tracking-wider">
                            ${exp.category || 'General'}
                          </span>
                        </td>
                        <td class="py-1.5 px-2.5 border-r border-slate-200">
                          <div class="font-bold text-slate-900 text-xs truncate max-w-[150px] lg:max-w-[200px]" title="${exp.description || ''}">${exp.description || '—'}</div>
                        </td>
                        <td class="py-1.5 px-2.5 text-right font-black text-rose-600 text-xs tabular-nums border-r border-slate-200 whitespace-nowrap">
                          Rs. ${Math.round(exp.amount || 0).toLocaleString()}
                        </td>
                        <td class="py-1.5 px-2 text-center">
                          <button type="button" onclick="Expenses.printExpenseVoucher(${exp.id})"
                                  class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs mx-auto"
                                  title="Print Expense Voucher (A5)">
                            <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                          </button>
                        </td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            `}
          </div>

        </div>

      </div>
    `;

    if (window.lucide) lucide.createIcons({ root: this.container });
    if (window.app && typeof app.startLiveClock === 'function') {
      app.startLiveClock();
    }
  }
};

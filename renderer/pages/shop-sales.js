// Stage 5: Shop Deliveries, Sales & Returns (With A5 Paper Invoicing)
window.ShopSales = {
  cars: [],
  cartons: [],
  shops: [],
  selectedCarId: null,
  selectedShopId: null,
  carInventory: [],
  items: [], // [{ carton_id, carton_name, barcode, pieces_per_carton, quantity, delivered_cartons, ordered_cartons, carton_price, original_price, discount, discountType, line_total }]
  searchQuery: '',
  searchResults: [],
  highlightedSearchIndex: 0,
  discount: 0,
  discountType: 'amount', // 'amount' (Rs.) | 'percent' (%)
  discountValue: '',
  deductionType: 'commission', // 'commission' | 'expense'
  deductionRateType: 'percent', // 'percent' | 'amount'
  deductionValue: 0,
  deductionAmount: 0,
  receivedAmount: 0,
  isReceivedManuallyEdited: false,
  paymentMethod: 'Cash',
  isCarLoadedVisible: true, // true: View loaded items, false: Hide to save screen space
  editingDeliveryId: null,
  editingInvoiceNo: null,
  originalDeliveryItems: {},
  currentReturnDelivery: null,
  returnDestination: 'car', // 'car' | 'stock'
  returnAdjustmentType: 'cash', // 'cash'
  returnItemQuantities: {}, // deliveryItemId -> qty

  async render(container, args = {}) {
    this.container = container;
    this.initScannerListener();
    await this.loadData(args);
  },

  async loadData(args = {}) {
    try {
      this.cars = await window.api.getCars() || [];
      this.cartons = await window.api.getPackedCartons() || [];
      this.shops = await window.api.getShops() || [];

      if (args && (args.editDeliveryId || args.id)) {
        const deliveryId = args.editDeliveryId || args.id;
        await this.loadDeliveryForEditing(deliveryId);
      } else {
        // Normal New Sale: If previously editing or if items were loaded from an edit, cleanly reset
        if (this.editingDeliveryId || this.editingInvoiceNo) {
          this.editingDeliveryId = null;
          this.editingInvoiceNo = null;
          this.originalDeliveryItems = {};
          this.items = [];
          this.selectedShopId = null;
          this.discount = 0;
          this.discountValue = '';
          this.deductionValue = 0;
          this.deductionAmount = 0;
          this.receivedAmount = 0;
          this.isReceivedManuallyEdited = false;
          this.paymentMethod = 'Cash';
        }
      }

      if (!this.selectedCarId && this.cars.length > 0) {
        this.selectedCarId = this.cars[0].id;
      }

      if (!this.editingDeliveryId && !this.selectedShopId && this.selectedCarId) {
        const defaultCar = this.cars.find(c => c.id === this.selectedCarId);
        if (defaultCar && defaultCar.default_shop_id && (this.shops || []).some(s => s.id === Number(defaultCar.default_shop_id))) {
          this.selectedShopId = Number(defaultCar.default_shop_id);
        }
      }

      if (this.selectedCarId) {
        this.carInventory = await window.api.getCarInventory(this.selectedCarId) || [];
      }

      if (!this.editingDeliveryId && this.items.length === 0 && !this._skipAutoPopulateCar) {
        this.populateItemsFromCarInventory();
      }
      this._skipAutoPopulateCar = false;

      if (window.api && window.api.getNextDeliveryInvoiceNo) {
        try {
          this.nextInvoiceNo = await window.api.getNextDeliveryInvoiceNo();
        } catch (e) {}
      }

      this.renderUI();
    } catch (e) {
      console.error('Failed to load shop sales:', e);
      if (this.container) {
        this.container.innerHTML = `<div class="p-6 text-red-500 font-bold">Error loading shop deliveries: ${e.message}</div>`;
      }
    }
  },

  async loadDeliveryForEditing(deliveryId) {
    try {
      app.showLoading?.();
      const delivery = await window.api.getShopDelivery(deliveryId);
      if (!delivery || delivery.error) {
        app.showAlert({ title: 'Error', message: 'Could not load delivery order to edit.' });
        return;
      }
      this.editingDeliveryId = delivery.id;
      this.editingInvoiceNo = delivery.invoice_no || `INV-${delivery.id}`;
      this.selectedCarId = delivery.car_id || (this.cars.length > 0 ? this.cars[0].id : null);
      this.selectedShopId = delivery.shop_id || null;
      this.discount = Number(delivery.discount) || 0;
      this.discountType = delivery.discount_type || 'amount';
      this.discountValue = (delivery.discount_value !== undefined && delivery.discount_value !== null) ? delivery.discount_value : (delivery.discount || '');
      this.deductionType = delivery.deduction_type || 'commission';
      this.deductionRateType = delivery.deduction_rate_type || 'percent';
      this.deductionValue = Number(delivery.deduction_value) || 0;
      this.deductionAmount = Number(delivery.deduction_amount) || 0;
      this.receivedAmount = Number(delivery.received_amount) || 0;
      this.isReceivedManuallyEdited = true;
      const rawPm = delivery.payment_method || 'Cash';
      const splitMatch = rawPm.match(/Cash:\s*Rs\.?\s*([\d,]+)\s*\+\s*Online:\s*Rs\.?\s*([\d,]+)/i);
      if (splitMatch) {
        this.paymentMethod = 'Split';
        this.splitCashAmount = Number(splitMatch[1].replace(/,/g, '')) || 0;
        this.splitOnlineAmount = Number(splitMatch[2].replace(/,/g, '')) || 0;
      } else {
        this.paymentMethod = rawPm.toLowerCase().includes('online') ? 'Online' : 'Cash';
        this.splitCashAmount = 0;
        this.splitOnlineAmount = 0;
      }
      this.notes = delivery.notes || '';

      this.originalDeliveryItems = {};
      (delivery.items || []).forEach(it => {
        this.originalDeliveryItems[it.carton_id] = Number(it.delivered_cartons || it.ordered_cartons) || 0;
      });

      this.items = (delivery.items || []).map(it => {
        const qty = Number(it.delivered_cartons || it.ordered_cartons || it.quantity) || 1;
        const price = Number(it.carton_price) || 0;
        return {
          carton_id: it.carton_id,
          carton_name: it.carton_name,
          package_type: it.package_type || 'carton',
          barcode: it.barcode || '',
          pieces_per_carton: it.pieces_per_carton || 20,
          quantity: qty,
          ordered_cartons: qty,
          delivered_cartons: qty,
          returned_cartons: Number(it.returned_cartons) || 0,
          return_destination: it.return_destination || 'car',
          carton_price: price,
          original_price: Number(it.carton_sale_price) || price,
          discount: it.discount || '',
          discountType: it.discountType || 'flat',
          line_total: it.line_total !== undefined ? Number(it.line_total) : (qty * price)
        };
      });
    } catch (err) {
      console.error('Failed to load delivery for editing:', err);
      app.showAlert({ title: 'Error', message: err.message });
    } finally {
      app.hideLoading?.();
    }
  },

  cancelEdit() {
    this.editingDeliveryId = null;
    this.editingInvoiceNo = null;
    this.originalDeliveryItems = {};
    this.resetForm();
    app.navigate('proposals');
  },

  initScannerListener() {
    if (this._scannerBound) return;
    this._scannerBound = true;
    this._scanBuffer = '';
    this._lastScanTime = 0;
    this._isScanning = false;

    this._boundKeydown = (e) => {
      // Only process when currently on shop-sales page
      if (app.currentPage !== 'shop-sales') return;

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

      if (e.key === 'F2') {
        e.preventDefault();
        ShopSales.focusSearchInput();
        return;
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
    const barcode = String(rawBarcode).trim().toLowerCase();
    if (!barcode) return false;

    // Look up carton by barcode, QR code or partial name
    let carton = this.cartons.find(c => 
      String(c.barcode || '').trim().toLowerCase() === barcode ||
      String(c.qr_code || '').trim().toLowerCase() === barcode
    );
    if (!carton) {
      carton = this.cartons.find(c => (c.carton_name || '').toLowerCase().includes(barcode));
    }

    if (!carton) {
      app.playBeep('warning');
      app.showToast(`No carton found matching barcode: "${rawBarcode}"`, 'warning');
      return false;
    }

    this.addToCart(carton);
    this.searchQuery = '';
    this.searchResults = [];
    const dd = document.getElementById('ss-search-dropdown');
    if (dd) dd.classList.add('hidden');
    const clearBtn = document.getElementById('ss-search-clear-btn');
    if (clearBtn) clearBtn.classList.add('hidden');

    setTimeout(() => {
      const scanInput = document.getElementById('ss-fast-carton-search');
      if (scanInput) {
        scanInput.value = '';
        this._suppressSearchFocusDropdown = true;
        scanInput.focus();
      }
      const dd2 = document.getElementById('ss-search-dropdown');
      if (dd2) dd2.classList.add('hidden');
    }, 60);
    return true;
  },

  getItemStock(cartonId) {
    if (!this.carInventory || this.carInventory.length === 0) return 0;
    const match = this.carInventory.find(x => x.carton_id === Number(cartonId));
    return match ? (Number(match.cartons_loaded) || 0) : 0;
  },

  getTotalCartonStock(cartonId) {
    const cId = Number(cartonId);
    const carton = (this.cartons || []).find(c => c.id === cId);
    const whStock = carton ? (Number(carton.factory_carton_stock) || 0) : 0;
    const carStock = this.getItemStock(cId);
    const origQty = (this.editingDeliveryId && this.originalDeliveryItems && this.originalDeliveryItems[cId]) || 0;
    return {
      carStock,
      whStock,
      total: carStock + whStock + origQty
    };
  },

  addToCart(carton) {
    if (!carton) return;
    const stockInfo = this.getTotalCartonStock(carton.id);
    if (stockInfo.total <= 0) {
      app.playBeep('warning');
      app.showAlert({
        title: 'Out of Stock',
        message: `<b>${carton.carton_name}</b> has 0 cartons available (0 in vehicle and 0 in factory warehouse freezer).<br><br>Please produce single pieces and pack cartons first.`
      });
      return;
    }

    const existingIdx = this.items.findIndex(i => i.carton_id === carton.id);
    if (existingIdx !== -1) {
      const existing = this.items[existingIdx];
      if (existing.quantity < stockInfo.total) {
        existing.quantity++;
        existing.delivered_cartons = existing.quantity;
        existing.ordered_cartons = existing.quantity;
        this.updateLineTotal(existingIdx);
        this.updateFinancialSummary();
        this.renderCartTable();
        app.showToast('Added ' + carton.carton_name + ' (Total: ' + existing.quantity + ' ctns)', 'success');
      } else {
        app.playBeep('warning');
        app.showToast(`Cannot add more. Total stock limit is ${stockInfo.total} ctns (${stockInfo.carStock} in car + ${stockInfo.whStock} in warehouse)`, 'warning');
      }
      setTimeout(() => this.focusCartField(existingIdx, 'qty'), 40);
    } else {
      const price = carton.carton_sale_price || 0;
      this.items.push({
        carton_id: carton.id,
        carton_name: carton.carton_name,
        package_type: carton.package_type || 'carton',
        barcode: carton.barcode || '',
        pieces_per_carton: carton.pieces_per_carton || 20,
        quantity: 1,
        ordered_cartons: 1,
        delivered_cartons: 1,
        returned_cartons: 0,
        return_destination: 'car',
        carton_price: price,
        original_price: price,
        discount: '',
        discountType: 'flat',
        line_total: price
      });
      const newIdx = this.items.length - 1;
      this.renderCartTable();
      this.updateFinancialSummary();
      app.playBeep('success');
      setTimeout(() => this.focusCartField(newIdx, 'qty'), 40);
    }
  },

  addItemRow(defaultCartonId = null) {
    const selectedCartonIds = new Set(this.items.map(it => it.carton_id));
    const availableCartons = (this.cartons || []).filter(c => !selectedCartonIds.has(c.id));
    if (availableCartons.length > 0) {
      this.addToCart(availableCartons[0]);
    } else {
      app.showToast('All available carton products have already been added to the bill.', 'info');
    }
  },

  renderUI() {
    if (!this.container) return;

    const activeCar = this.cars.find(c => c.id === this.selectedCarId);
    const activeShop = this.shops.find(s => s.id === this.selectedShopId);

    // Calculate totals
    let subtotal = 0;
    let totalCartons = 0;

    this.items.forEach(it => {
      const qty = Number(it.quantity || it.delivered_cartons) || 1;
      const price = Number(it.carton_price) || 0;
      it.quantity = qty;
      it.delivered_cartons = qty;
      it.ordered_cartons = qty;
      const sub = qty * price;
      let discAmt = 0;
      const discNum = parseFloat(it.discount) || 0;
      if (it.discountType === 'percent') {
        discAmt = (sub * discNum) / 100;
      } else {
        discAmt = discNum * qty;
      }
      it.line_total = Math.max(0, sub - discAmt);
      subtotal += it.line_total;
      totalCartons += qty;
    });

    const deductionAmount = this.calculateDeduction(subtotal);
    this.deductionAmount = deductionAmount;
    const netTotal = Math.max(0, subtotal - deductionAmount);

    let discountAmount = 0;
    const discVal = (this.discountValue !== undefined && this.discountValue !== null && this.discountValue !== '')
      ? Math.max(0, Number(this.discountValue) || 0)
      : 0;
    if (this.discountType === 'percent') {
      discountAmount = (netTotal * discVal) / 100;
    } else {
      discountAmount = discVal;
    }
    discountAmount = Math.min(netTotal, Math.max(0, discountAmount));
    this.discount = discountAmount;

    const totalAmount = Math.max(0, netTotal - discountAmount);
    if (!this.isReceivedManuallyEdited && this.items.length > 0) {
      this.receivedAmount = totalAmount;
    } else if (this.items.length === 0) {
      this.receivedAmount = 0;
    } else if (this.receivedAmount > totalAmount) {
      this.receivedAmount = totalAmount;
    }
    const previousBalance = activeShop ? Number(activeShop.amount || 0) : 0;
    const remainingBill = Math.max(0, totalAmount - (Number(this.receivedAmount) || 0));
    const netShopBalance = previousBalance + remainingBill;

    // Filter available stock inside selected car
    const loadedCarItems = this.carInventory.filter(it => (it.cartons_loaded || 0) > 0);

    this.container.innerHTML = `
      <div class="h-full flex flex-col gap-3.5 w-full overflow-y-auto custom-scrollbar">
        
        <!-- Header Banner -->
        <div class="bg-gradient-to-r from-amber-950 via-slate-900 to-slate-900 text-white p-4 px-5 rounded-2xl shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border border-amber-800/40 shrink-0">
          <div>
            <div class="flex items-center gap-2 mb-1">
              <span class="px-2.5 py-0.5 rounded-full ${this.editingDeliveryId ? 'bg-amber-400 text-slate-950 animate-pulse font-black' : 'bg-amber-400 text-slate-950 font-black'} font-mono text-[11px]">
                ${this.editingDeliveryId ? 'EDITING SALE' : 'STAGE 5'}
              </span>
              <h2 class="text-xl md:text-2xl font-black tracking-tight text-white flex items-center gap-2">
                ${this.editingDeliveryId ? `Edit Sale #${this.editingInvoiceNo}` : 'New Sale'}
                ${this.editingDeliveryId ? `<span class="text-xs font-bold text-amber-300 bg-amber-950/80 border border-amber-500/50 px-2.5 py-0.5 rounded-lg">Order Modification Mode</span>` : ''}
              </h2>
            </div>
            <p class="text-xs text-slate-300 font-medium">
              ${this.editingDeliveryId ? 'Update carton quantities, prices, discounts, salesman khata or delivery vehicle for this order.' : 'Fast sales, barcode scanning, salesman khata, and instant bill printing.'}
            </p>
          </div>
          ${this.editingDeliveryId ? `
            <div class="flex items-center gap-2">
              <button type="button" onclick="ShopSales.cancelEdit()" class="px-3.5 py-1.5 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl border border-white/20 transition-all flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95">
                <i data-lucide="x" class="w-3.5 h-3.5 text-rose-400"></i> Cancel Edit
              </button>
            </div>
          ` : ''}
        </div>

        <!-- Top Controls: Vehicle & Salesman Selection (70% / 30%) -->
        <div class="grid grid-cols-1 md:grid-cols-10 gap-4 relative z-30">
          
          <!-- Car Selection (70%) -->
          <div class="md:col-span-7 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <div class="flex items-center justify-between pb-2 border-b border-slate-100">
              <label class="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                <i data-lucide="truck" class="w-4 h-4 text-blue-600"></i> Delivering Vehicle / Car *
              </label>
              <div class="flex items-center gap-2">
                <span class="text-[10px] font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
                  ${activeCar ? (
                    (activeCar.total_loaded_ctns > 0 && activeCar.total_loaded_shopers > 0)
                      ? `${activeCar.total_loaded_ctns + activeCar.total_loaded_shopers} units in car (${activeCar.total_loaded_ctns} ctns, ${activeCar.total_loaded_shopers} shopers)`
                      : (activeCar.total_loaded_shopers > 0
                          ? `${activeCar.total_loaded_shopers} shopers in car`
                          : `${activeCar.total_loaded_ctns || activeCar.total_loaded_cartons || 0} ctns in car`)
                  ) : ''}
                </span>
                <button type="button" onclick="ShopSales.openQuickLoadCarModal()" class="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white font-black text-xs rounded-lg transition-all flex items-center gap-1 cursor-pointer active:scale-95 shadow-xs" title="Load stock into this car right now">
                  <i data-lucide="package-plus" class="w-3.5 h-3.5"></i> Load Stock
                </button>
              </div>
            </div>

            <select id="ss-car-id" onchange="ShopSales.onCarChange(this.value)"
                    class="w-full px-3.5 py-2.5 bg-slate-50 border-2 border-blue-400 rounded-xl text-xs font-black text-slate-900 outline-none focus:ring-2 focus:ring-blue-100">
              ${this.cars.map(c => {
                const stockSummary = (c.total_loaded_ctns > 0 && c.total_loaded_shopers > 0)
                  ? `${c.total_loaded_ctns + c.total_loaded_shopers} units inside (${c.total_loaded_ctns} ctns, ${c.total_loaded_shopers} shopers)`
                  : (c.total_loaded_shopers > 0
                      ? `${c.total_loaded_shopers} shopers inside`
                      : `${c.total_loaded_ctns || c.total_loaded_cartons || 0} cartons inside`);
                return `
                  <option value="${c.id}" ${activeCar && c.id === activeCar.id ? 'selected' : ''}>
                    ${c.car_number} (${c.driver_name} - ${stockSummary})
                  </option>
                `;
              }).join('')}
            </select>

            <!-- Quick In-Car Stock Pill List with Interactive Checkboxes -->
            <div class="p-2 bg-blue-50/60 rounded-xl border border-blue-100 text-xs">
              <div class="flex items-center justify-between mb-1 flex-wrap gap-1.5">
                <div class="flex items-center gap-2">
                  <span class="text-[10px] font-black uppercase text-blue-900 tracking-wider">Loaded In This Car:</span>
                  <div class="inline-flex items-center bg-blue-100/80 p-0.5 rounded-lg border border-blue-200/90 shadow-2xs select-none" role="group">
                    <button type="button" onclick="ShopSales.setCarLoadedView('view')" id="ss-car-toggle-view"
                            class="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] transition-all cursor-pointer ${this.isCarLoadedVisible !== false ? 'bg-blue-600 text-white font-black shadow-2xs' : 'text-blue-700 hover:text-blue-900 font-bold'}">
                      <i data-lucide="eye" class="w-3 h-3"></i>
                      <span>View</span>
                    </button>
                    <button type="button" onclick="ShopSales.setCarLoadedView('hide')" id="ss-car-toggle-hide"
                            class="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] transition-all cursor-pointer ${this.isCarLoadedVisible === false ? 'bg-slate-700 text-white font-black shadow-2xs' : 'text-blue-700 hover:text-blue-900 font-bold'}">
                      <i data-lucide="eye-off" class="w-3 h-3"></i>
                      <span>Hide</span>
                    </button>
                  </div>
                </div>
                <div class="flex items-center gap-2">
                  <button type="button" onclick="ShopSales.openQuickLoadCarModal()" class="text-[10px] text-blue-700 hover:text-blue-900 font-black underline cursor-pointer">+ Load More</button>
                </div>
              </div>
              <div id="ss-car-loaded-body" class="${this.isCarLoadedVisible !== false ? '' : 'hidden'} space-y-1">
                <div class="text-[9.5px] text-blue-600 font-bold">Select quantity to add in sale (rest remain in car)</div>
                <div id="ss-car-loaded-pills" class="grid grid-cols-1 xl:grid-cols-2 gap-1.5 max-h-[160px] overflow-y-auto custom-scrollbar pr-0.5">
                  ${this.renderLoadedCarPillsHtml()}
                </div>
              </div>
            </div>
          </div>

          <!-- Salesman Selection (30%) -->
          <div class="md:col-span-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3 relative z-30">
            <div class="flex items-center justify-between pb-2 border-b border-slate-100">
              <label class="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                <i data-lucide="user-check" class="w-4 h-4 text-amber-600"></i> Salesman *
              </label>
            </div>

            <div class="flex items-center gap-2">
              <div class="relative flex-1 dropdown-wrap z-40" id="ss-shop-wrap">
                <input type="hidden" id="ss-shop-id" value="${activeShop ? activeShop.id : ''}">
                <div class="relative">
                  <i data-lucide="search" class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"></i>
                  <input type="text" id="ss-shop-search" autocomplete="off"
                         placeholder="Search or choose registered salesman..."
                         value="${activeShop ? `${activeShop.name}${activeShop.owner_name ? ` (${activeShop.owner_name})` : ''}` : ''}"
                         onfocus="this.select()"
                         onclick="ShopSales.openShopDropdown()"
                         oninput="ShopSales.filterShopDropdown(this.value)"
                         onkeydown="ShopSales.onShopKeydown(event)"
                         class="w-full pl-9 pr-8 py-2 bg-slate-50 border-2 ${activeShop ? 'border-amber-400 bg-amber-50/20' : 'border-slate-300'} rounded-xl text-xs font-black text-slate-900 outline-none focus:bg-white focus:border-amber-500 transition-all cursor-pointer">
                  <button type="button" onclick="ShopSales.toggleShopDropdown()"
                          class="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer">
                    <i data-lucide="chevron-down" class="w-3.5 h-3.5"></i>
                  </button>
                </div>
                <!-- Floating Searchable Dropdown -->
                <div id="ss-shop-dropdown" class="search-dropdown absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden hidden max-h-56 overflow-y-auto z-[2000] divide-y divide-slate-100">
                </div>
              </div>
              ${activeShop ? `
                <button type="button" onclick="ShopSales.clearShopSelection()" title="Clear Salesman Selection"
                        class="p-2 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0 active:scale-95" aria-label="Clear Salesman">
                  <i data-lucide="x" class="w-4 h-4 text-rose-600"></i>
                </button>
              ` : ''}
            </div>

            <!-- Salesman Info & Previous Khata -->
            ${activeShop ? `
              <div class="p-2.5 bg-amber-50/60 rounded-xl border border-amber-100 flex items-center justify-between text-xs">
                <div>
                  <div class="flex items-center gap-1.5">
                    <span class="text-[10px] font-black uppercase text-amber-900 block">Salesman Contact &amp; Area:</span>
                  </div>
                  <span class="font-bold text-slate-700">${activeShop.phone ? (window.app && app.formatPhone ? app.formatPhone(activeShop.phone) : activeShop.phone) : 'No Phone'} • ${activeShop.address || activeShop.city || 'Local Area'}</span>
                </div>
                <div class="text-right">
                  <span class="text-[10px] font-black uppercase text-amber-900 block">Previous Balance</span>
                  <span class="font-black text-sm ${previousBalance > 0 ? 'text-rose-600' : 'text-slate-800'} tabular-nums">
                    Rs. ${Math.round(previousBalance).toLocaleString()}
                  </span>
                </div>
              </div>
            ` : `
              <div class="p-2.5 bg-amber-50/40 rounded-xl border-2 border-dashed border-amber-300 flex items-center justify-between text-xs cursor-pointer hover:bg-amber-50 transition-all select-none" onclick="ShopSales.openShopDropdown(); document.getElementById('ss-shop-search')?.focus();">
                <div class="flex items-center gap-2 text-amber-900 font-bold">
                  <i data-lucide="alert-circle" class="w-4 h-4 text-amber-600 shrink-0"></i>
                  <span>Select a salesman above to proceed with bill</span>
                </div>
                <span class="text-[10px] font-black uppercase text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md">Required</span>
              </div>
            `}
          </div>

        </div>

        <!-- Middle: Product Fast Search & Al-Baari Style Invoice Items Table -->
        <div class="space-y-3 relative z-20">
          
          <!-- Product Search Box with Instant Autocomplete Dropdown & Barcode Ready -->
          <div class="relative shrink-0 z-40" id="ss-search-container">
            <div class="relative bg-white rounded-xl shadow-xs border-2 border-amber-400 focus-within:ring-3 focus-within:ring-amber-100 transition-all">
              <i data-lucide="scan-barcode" class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-500"></i>
              <input type="text" 
                     id="ss-fast-carton-search" 
                     autocomplete="off"
                     oninput="ShopSales.handleSearchInput(this.value)"
                     onfocus="ShopSales.handleSearchFocus()"
                     onclick="ShopSales.handleSearchFocus()"
                     onkeydown="ShopSales.handleSearchKeyDown(event)"
                     placeholder="Scan carton barcode or search product..." 
                     class="w-full pl-10 pr-48 py-2 bg-transparent text-slate-900 font-bold text-sm outline-none placeholder:text-slate-400">
              <div class="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                <span class="inline-flex items-center gap-1 text-[10px] font-black text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded shadow-2xs select-none">
                  <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> Scanner Ready
                </span>
                <button type="button" 
                        id="ss-search-clear-btn" 
                        onclick="ShopSales.clearSearchInput()" 
                        title="Clear search text"
                        class="w-5 h-5 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-all cursor-pointer hidden">
                  <i data-lucide="x" class="w-3.5 h-3.5"></i>
                </button>
                <kbd class="px-1.5 py-0.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 font-mono text-[9px] font-black shadow-2xs pointer-events-none select-none">F2</kbd>
                <button type="button" onclick="ShopSales.addNewRow()" class="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-lg shadow-2xs transition-all flex items-center gap-1 cursor-pointer active:scale-95">
                  <i data-lucide="plus" class="w-3 h-3"></i> Add Item
                </button>
              </div>
            </div>

            <!-- Autocomplete Dropdown List -->
            <div id="ss-search-dropdown" class="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden hidden max-h-[360px] overflow-y-auto z-[1500]">
              <!-- Injected dynamically via renderSearchDropdown() -->
            </div>
          </div>

          <!-- Items Table (Al-Baari Design) -->
          <div class="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col relative z-10">
            
            <!-- Table Header Bar -->
            <div class="px-3.5 py-2 border-b border-slate-100 bg-slate-50 flex justify-between items-center shrink-0 flex-wrap gap-2">
              <div class="flex items-center gap-2">
                <i data-lucide="shopping-cart" class="w-4 h-4 text-amber-500"></i>
                <h3 class="font-black text-sm text-slate-800 tracking-tight" id="ss-cart-header-title">Invoice Items (${this.items.length})</h3>
              </div>
              
              <div class="flex items-center gap-2 flex-wrap">
                <!-- Clear Bill Button -->
                <button type="button" 
                        onclick="ShopSales.clearBill()" 
                        class="px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 hover:border-rose-600 rounded-lg transition-all flex items-center gap-1 shadow-2xs cursor-pointer active:scale-95" 
                        title="Clear all added items and start a fresh bill">
                  <i data-lucide="rotate-ccw" class="w-3 h-3"></i>
                  <span>Clear Bill</span>
                </button>

                <!-- Invoice Number Field -->
                <div class="flex items-center gap-1.5 bg-white border border-slate-200 px-2 py-0.5 rounded-lg shadow-2xs">
                  <span class="text-slate-600 text-[10px] uppercase font-black tracking-wider">INV:</span>
                  <span class="text-slate-900 font-black text-xs uppercase tabular-nums font-mono">#${this.nextInvoiceNo || '1'}</span>
                </div>

                <!-- Payment Method (Cash / Online / Split) -->
                <div class="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2 py-0.5 shadow-2xs flex-wrap">
                  <span class="text-xs font-bold text-slate-500">Method:</span>
                  <div class="flex bg-slate-100 p-0.5 rounded-md border border-slate-200">
                    <button type="button" id="btn-method-cash" onclick="ShopSales.setPaymentMethod('Cash')"
                            class="px-2 py-0.5 text-[11px] font-black rounded transition-all cursor-pointer ${this.paymentMethod === 'Cash' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}">
                      CASH
                    </button>
                    <button type="button" id="btn-method-online" onclick="ShopSales.setPaymentMethod('Online')"
                            class="px-2 py-0.5 text-[11px] font-black rounded transition-all cursor-pointer ${this.paymentMethod === 'Online' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-indigo-600'}">
                      ONLINE
                    </button>
                    <button type="button" id="btn-method-split" onclick="ShopSales.setPaymentMethod('Split')"
                            class="px-2 py-0.5 text-[11px] font-black rounded transition-all cursor-pointer ${this.paymentMethod === 'Split' ? 'bg-purple-600 text-white shadow-xs' : 'text-slate-600 hover:text-purple-700'}">
                      BOTH
                    </button>
                  </div>
                  <div id="ss-split-inputs" class="flex items-center gap-1.5 ${this.paymentMethod === 'Split' ? '' : 'hidden'}">
                    <div class="flex items-center gap-1 bg-slate-50 border border-slate-300 rounded-md px-1.5 py-0.5">
                      <span class="text-[10px] font-black text-slate-600">Cash:</span>
                      <input type="number" min="0" step="any" id="ss-split-cash" value="${this.splitCashAmount || ''}" placeholder="0"
                             oninput="ShopSales.onSplitPaymentChange('cash')"
                             class="w-16 bg-transparent text-right text-[11px] font-black text-slate-900 outline-none tabular-nums">
                    </div>
                    <div class="flex items-center gap-1 bg-indigo-50/70 border border-indigo-300 rounded-md px-1.5 py-0.5">
                      <span class="text-[10px] font-black text-indigo-800">Online:</span>
                      <input type="number" min="0" step="any" id="ss-split-online" value="${this.splitOnlineAmount || ''}" placeholder="0"
                             oninput="ShopSales.onSplitPaymentChange('online')"
                             class="w-16 bg-transparent text-right text-[11px] font-black text-indigo-950 outline-none tabular-nums">
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Table Body -->
            <div class="overflow-x-auto min-h-[160px]">
              <table class="w-full text-left border-collapse" id="ss-cart-table">
                <thead class="bg-amber-100 sticky top-0 z-10 border-b-2 border-amber-300 text-[11px] font-black text-amber-950 uppercase tracking-wider select-none shadow-xs">
                  <tr class="bg-amber-100 border-b-2 border-amber-300">
                    <th class="bg-amber-100 py-2 px-2 w-10 text-center border-r border-amber-200 text-amber-950 font-black">#</th>
                    <th class="bg-amber-100 py-2 px-3 border-r border-amber-200 text-amber-950 font-black">Item Description</th>
                    <th class="bg-amber-100 py-2 px-2 w-28 text-center border-r border-amber-200 text-amber-950 font-black">Qty</th>
                    <th class="bg-amber-100 py-2 px-2 w-28 text-right border-r border-amber-200 text-amber-950 font-black">Rate (Rs.)</th>
                    <th class="bg-amber-100 py-2 px-2 w-32 text-center border-r border-amber-200 text-amber-950 font-black">Discount</th>
                    <th class="bg-amber-100 py-2 px-3 w-28 text-right border-r border-amber-200 text-amber-950 font-black">Line Total</th>
                    <th class="bg-amber-100 py-2 px-2 w-16 text-center text-amber-950 font-black">Action</th>
                  </tr>
                </thead>
                <tbody id="ss-cart-tbody" class="divide-y divide-slate-200 border-b border-slate-200">
                  <!-- Injected via renderCartTable() -->
                </tbody>
              </table>

              <div id="ss-cart-empty-state" class="p-12 text-center flex flex-col items-center justify-center text-slate-500 ${this.items.length > 0 ? 'hidden' : ''}">
                <div class="w-16 h-16 rounded-2xl bg-amber-50 text-amber-500 border border-amber-200/80 flex items-center justify-center mb-3 shadow-2xs">
                  <i data-lucide="scan-barcode" class="w-8 h-8"></i>
                </div>
                <p class="font-bold text-slate-700 text-sm">No items in cart</p>
                <p class="text-xs text-slate-500 mt-1 max-w-sm font-medium">Type any carton name or scan barcode in the search box above, or press <kbd class="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-700 font-mono text-[11px]">F2</kbd> / <kbd class="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-700 font-mono text-[11px]">Enter</kbd> to add items.</p>
              </div>
            </div>

          </div>
        </div>

        <!-- Bottom: Streamlined Settlement Bar (Sticky Footer, Light Mode, Compact & Prominent) -->
        <div class="sticky bottom-0 z-20 bg-white/95 backdrop-blur-md text-slate-800 p-2 px-3 rounded-2xl shadow-[0_-4px_24px_-2px_rgba(0,0,0,0.08),0_2px_6px_-1px_rgba(0,0,0,0.04)] border border-slate-200/90 flex flex-wrap items-center gap-1.5 mt-auto mb-1">
          
          <!-- Bill Summary -->
          <div class="flex items-center gap-2 text-xs font-bold shrink-0 pr-1">
            <div class="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center border border-amber-200/60 font-black shadow-2xs shrink-0">
              <i data-lucide="receipt" class="w-3.5 h-3.5"></i>
            </div>
            <div class="leading-tight">
              <div class="text-[11px] uppercase font-black tracking-wider text-slate-500">Bill Summary</div>
              <div class="text-[14px] font-black text-slate-900 font-mono" id="ss-footer-items-count">${this.items.length} item(s) • ${totalCartons} ctns</div>
            </div>
          </div>

          <!-- Subtotal -->
          <div class="bg-slate-50/90 border border-slate-200/90 rounded-xl px-2.5 py-1 h-[48px] w-[125px] flex flex-col justify-between shrink-0 shadow-2xs">
            <div class="flex items-center justify-between gap-1 text-[11px] font-black uppercase text-slate-500 tracking-wider leading-none">
              <span>Subtotal</span>
            </div>
            <div id="ss-subtotal-val" class="text-[15px] font-black text-slate-900 font-mono tabular-nums leading-none whitespace-nowrap">Rs. ${Math.round(subtotal).toLocaleString()}</div>
          </div>

          <!-- Commission / Expense Deduction Card -->
          <div id="ss-deduction-card" class="rounded-xl px-2.5 py-1 h-[48px] w-[175px] flex flex-col justify-between shrink-0 transition-all shadow-2xs ${this.deductionType === 'commission' ? 'bg-amber-50/70 border border-amber-300 focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-200/60' : 'bg-rose-50/70 border border-rose-300 focus-within:border-rose-500 focus-within:ring-2 focus-within:ring-rose-200/60'}">
            <div class="flex items-center justify-between gap-1 leading-none">
              <div class="inline-flex p-0.5 bg-white/90 rounded border border-slate-200 shadow-2xs text-[10px] leading-none shrink-0">
                <button type="button" onclick="ShopSales.setDeductionType('commission')" id="ss-ded-type-comm"
                        class="px-1.5 py-0.5 rounded font-black transition-all cursor-pointer leading-none text-[10px] ${this.deductionType === 'commission' ? 'bg-amber-500 text-slate-950 shadow-2xs' : 'text-slate-600 hover:text-slate-900 font-bold'}">Comm.</button>
                <button type="button" onclick="ShopSales.setDeductionType('expense')" id="ss-ded-type-exp"
                        class="px-1.5 py-0.5 rounded font-black transition-all cursor-pointer leading-none text-[10px] ${this.deductionType === 'expense' ? 'bg-rose-500 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900 font-bold'}">Exp.</button>
              </div>
              <span id="ss-deduction-badge" class="text-[10px] font-mono font-black text-rose-700 bg-rose-100/90 border border-rose-300/80 px-1.5 py-0.5 rounded shadow-2xs leading-none whitespace-nowrap">
                -Rs. ${Math.round(deductionAmount).toLocaleString()}
              </span>
            </div>
            <div class="flex items-center gap-1.5 leading-none">
              <div class="inline-flex p-0.5 bg-white/90 rounded border border-slate-200 shadow-2xs text-[10px] leading-none shrink-0">
                <button type="button" onclick="ShopSales.setDeductionRateType('percent')" id="ss-ded-rate-pct"
                        class="px-1 py-0.5 rounded font-black transition-all cursor-pointer leading-none text-[10px] ${this.deductionRateType === 'percent' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900 font-bold'}">%</button>
                <button type="button" onclick="ShopSales.setDeductionRateType('amount')" id="ss-ded-rate-amt"
                        class="px-1 py-0.5 rounded font-black transition-all cursor-pointer leading-none text-[10px] ${this.deductionRateType === 'amount' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900 font-bold'}">Rs.</button>
              </div>
              <input type="number" min="0" step="any" id="ss-deduction-val-input" value="${this.deductionValue || ''}"
                     oninput="ShopSales.onDeductionValueChange(this.value)"
                     placeholder="0"
                     class="w-full min-w-0 bg-transparent text-right text-slate-900 font-black text-[15px] outline-none tabular-nums font-mono p-0 leading-none h-4.5">
            </div>
          </div>

          <!-- Net Total (Subtotal - Comm/Exp) -->
          <div class="bg-slate-50/90 border border-slate-200/90 rounded-xl px-2.5 py-1 h-[48px] w-[125px] flex flex-col justify-between shrink-0 shadow-2xs">
            <div class="flex items-center justify-between gap-1 text-[11px] font-black uppercase text-slate-500 tracking-wider leading-none">
              <span>Net Total</span>
            </div>
            <div id="ss-net-total-val" class="text-[15px] font-black text-slate-900 font-mono tabular-nums leading-none whitespace-nowrap">Rs. ${Math.round(netTotal).toLocaleString()}</div>
          </div>

          <!-- Discount (Rs. or %) - Applied on Net Total -->
          <div class="bg-slate-50/90 border border-slate-200/90 hover:border-slate-300 focus-within:border-amber-400 focus-within:ring-2 focus-within:ring-amber-100 rounded-xl px-2 py-1 h-[48px] w-[135px] flex flex-col justify-between shrink-0 transition-all shadow-2xs">
            <div class="flex items-center justify-between gap-1 leading-none">
              <span class="text-[11px] font-black uppercase text-slate-500 tracking-wider leading-none">Discount</span>
              <span id="ss-discount-badge" class="text-[10px] font-mono font-black text-amber-700 bg-amber-100/90 border border-amber-300/80 px-1 py-0.5 rounded shadow-2xs leading-none" style="display: ${this.discountType === 'percent' && discountAmount > 0 ? 'inline-block' : 'none'}">
                -Rs. ${Math.round(discountAmount).toLocaleString()}
              </span>
            </div>
            <div class="flex items-center gap-1.5 leading-none">
              <div class="inline-flex p-0.5 bg-white/90 rounded border border-slate-200 shadow-2xs text-[10px] leading-none shrink-0">
                <button type="button" onclick="ShopSales.setDiscountType('amount')" id="ss-disc-type-amt"
                        class="px-1.5 py-0.5 rounded font-black transition-all cursor-pointer leading-none text-[10px] ${this.discountType !== 'percent' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900 font-bold'}">Rs.</button>
                <button type="button" onclick="ShopSales.setDiscountType('percent')" id="ss-disc-type-pct"
                        class="px-1.5 py-0.5 rounded font-black transition-all cursor-pointer leading-none text-[10px] ${this.discountType === 'percent' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900 font-bold'}">%</button>
              </div>
              <input type="number" min="0" ${this.discountType === 'percent' ? 'max="100"' : ''} step="any" id="ss-discount-input" 
                     placeholder="0"
                     value="${this.discountValue !== undefined && this.discountValue !== null ? this.discountValue : ''}" 
                     oninput="ShopSales.onDiscountValueChange(this.value)"
                     class="w-full min-w-0 bg-transparent text-right text-slate-900 font-black text-[15px] outline-none tabular-nums font-mono p-0 placeholder:text-slate-400 leading-none">
            </div>
          </div>

          <!-- Total Bill (Hero Highlight) -->
          <div class="bg-gradient-to-br from-amber-500 to-amber-600 text-slate-950 border border-amber-500/80 rounded-xl px-2.5 py-1 h-[48px] w-[130px] flex flex-col justify-between shrink-0 shadow-sm">
            <div class="flex items-center justify-between gap-1 leading-none">
              <span class="text-[11px] font-black uppercase tracking-wider text-amber-950 whitespace-nowrap">Total Bill</span>
              <span class="w-1.5 h-1.5 rounded-full bg-slate-950 animate-pulse"></span>
            </div>
            <div id="ss-total-bill-val" class="text-[15.5px] font-black text-slate-950 font-mono tabular-nums leading-none whitespace-nowrap">Rs. ${Math.round(totalAmount).toLocaleString()}</div>
          </div>

          <!-- Received Input -->
          <div class="bg-emerald-50/80 border border-emerald-300 hover:border-emerald-400 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-100 rounded-xl px-2.5 py-1 h-[48px] w-[125px] flex flex-col justify-between shrink-0 transition-all shadow-2xs">
            <div class="flex items-center justify-between gap-1 leading-none">
              <span class="text-[11px] font-black uppercase text-emerald-900 tracking-normal whitespace-nowrap">Received</span>
              <button type="button" onclick="ShopSales.setFullPayment()" class="text-[9.5px] font-black uppercase tracking-tight text-emerald-800 hover:text-emerald-950 bg-emerald-100/90 hover:bg-emerald-200/90 border border-emerald-300/60 px-1.5 py-[1px] rounded transition-colors cursor-pointer shrink-0 leading-tight" title="Auto-fill Full Amount">Full</button>
            </div>
            <div class="flex items-center gap-1">
              <span class="text-[11px] font-black text-emerald-700 font-mono">Rs.</span>
              <input type="number" min="0" max="${totalAmount}" step="any" id="ss-received-input" value="${this.receivedAmount}"
                     oninput="ShopSales.onReceivedChange(this.value)"
                     onchange="ShopSales.onReceivedChange(this.value)"
                     onblur="if (!this.value) { this.value = ShopSales.receivedAmount; }"
                     placeholder="0"
                     class="w-full min-w-0 bg-transparent text-right text-emerald-950 font-black text-[15px] outline-none tabular-nums font-mono p-0 leading-none">
            </div>
          </div>

          <!-- Remaining Bill Balance -->
          <div class="bg-slate-50/90 border border-slate-200/90 rounded-xl px-2.5 py-1 h-[48px] w-[115px] flex flex-col justify-between shrink-0 shadow-2xs">
            <div class="flex items-center justify-between gap-1 text-[11px] font-black uppercase text-slate-500 tracking-wider leading-none">
              <span>Balance</span>
            </div>
            <div id="ss-rem-balance-val" class="text-[15px] font-black font-mono tabular-nums leading-none whitespace-nowrap ${remainingBill > 0 ? 'text-rose-600' : 'text-emerald-600'}">
              Rs. ${Math.round(remainingBill).toLocaleString()}
            </div>
          </div>

          <!-- Complete / Update Sale Button -->
          <button type="button" id="ss-submit-btn" onclick="ShopSales.submitSaleAndPrint()"
                  ${this.items.length === 0 ? 'disabled' : ''}
                  class="h-[48px] px-5 ${this.items.length === 0 ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-60' : (this.editingDeliveryId ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md hover:shadow-lg cursor-pointer active:scale-95' : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md hover:shadow-lg cursor-pointer active:scale-95')} font-black text-xs rounded-xl flex items-center justify-center gap-2 transition-all shrink-0 whitespace-nowrap">
            <i data-lucide="${this.editingDeliveryId ? 'check-circle' : 'printer'}" class="w-4 h-4"></i>
            <span>${this.editingDeliveryId ? 'Update &amp; Print Sale' : 'Complete &amp; Print'}</span>
          </button>

        </div>

        </div>

      </div>

      <!-- Quick Add Shop Modal Container -->
      <div id="shop-quick-modal-container"></div>
      <!-- Quick Load Stock into Car Modal Container -->
      <div id="car-load-quick-modal-container"></div>
    `;

    if (window.lucide) lucide.createIcons({ root: this.container });
    this.renderCartTable();
  },

  onCarChange(carId) {
    this.selectedCarId = Number(carId);
    if (!this.editingDeliveryId) {
      this.items = [];
      const car = (this.cars || []).find(c => c.id === this.selectedCarId);
      if (car && car.default_shop_id && (this.shops || []).some(s => s.id === Number(car.default_shop_id))) {
        this.selectedShopId = Number(car.default_shop_id);
      } else {
        this.selectedShopId = null;
      }
    }
    this.loadData();
  },

  populateItemsFromCarInventory() {
    const loadedCarItems = (this.carInventory || []).filter(it => (Number(it.cartons_loaded) || 0) > 0);
    if (loadedCarItems.length === 0) return;

    loadedCarItems.forEach(it => {
      const cId = Number(it.carton_id);
      const carton = (this.cartons || []).find(c => c.id === cId);
      if (!carton) return;
      if (this.items.some(x => x.carton_id === cId)) return;

      const qty = Number(it.cartons_loaded) || 0;
      const price = Number(carton.carton_sale_price) || 0;
      this.items.push({
        carton_id: carton.id,
        item_id: carton.item_id,
        carton_name: carton.carton_name,
        package_type: carton.package_type || 'carton',
        pieces_per_carton: carton.pieces_per_carton || 1,
        quantity: qty,
        delivered_cartons: qty,
        ordered_cartons: qty,
        returned_cartons: 0,
        return_destination: 'car',
        carton_price: price,
        original_price: price,
        discount: '',
        discountType: 'flat',
        line_total: qty * price
      });
    });
  },

  setCarLoadedView(val) {
    this.isCarLoadedVisible = (val === 'view');
    const body = document.getElementById('ss-car-loaded-body');
    const btnView = document.getElementById('ss-car-toggle-view');
    const btnHide = document.getElementById('ss-car-toggle-hide');

    if (body) {
      if (this.isCarLoadedVisible) {
        body.classList.remove('hidden');
      } else {
        body.classList.add('hidden');
      }
    }

    if (btnView && btnHide) {
      if (this.isCarLoadedVisible) {
        btnView.className = 'flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] transition-all cursor-pointer bg-blue-600 text-white font-black shadow-2xs';
        btnHide.className = 'flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] transition-all cursor-pointer text-blue-700 hover:text-blue-900 font-bold';
      } else {
        btnView.className = 'flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] transition-all cursor-pointer text-blue-700 hover:text-blue-900 font-bold';
        btnHide.className = 'flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] transition-all cursor-pointer bg-slate-700 text-white font-black shadow-2xs';
      }
    }
  },

  toggleCarLoadedView() {
    this.setCarLoadedView(this.isCarLoadedVisible === false ? 'view' : 'hide');
  },

  onShopChange(shopId) {
    this.selectedShopId = shopId ? Number(shopId) : null;
    this.renderUI();
  },

  clearShopSelection() {
    this.selectedShopId = null;
    this.renderUI();
  },

  openShopDropdown() {
    const dropdown = document.getElementById('ss-shop-dropdown');
    if (!dropdown) return;
    const inp = document.getElementById('ss-shop-search');
    const searchVal = (inp?.value || '').trim();
    
    // If input value matches the currently selected salesman's full label, show full list without filtering out
    const activeShop = (this.shops || []).find(s => s.id === this.selectedShopId);
    const activeLabel = activeShop ? `${activeShop.name}${activeShop.owner_name ? ` (${activeShop.owner_name})` : ''}`.trim() : '';

    if (activeLabel && searchVal.toLowerCase() === activeLabel.toLowerCase()) {
      this.filterShopDropdown('');
    } else {
      this.filterShopDropdown(searchVal);
    }
    if (window.lucide) lucide.createIcons({ root: dropdown });
  },

  toggleShopDropdown() {
    const dropdown = document.getElementById('ss-shop-dropdown');
    if (!dropdown) return;
    if (dropdown.classList.contains('hidden')) {
      this.openShopDropdown();
      document.getElementById('ss-shop-search')?.focus();
    } else {
      dropdown.classList.add('hidden');
    }
  },

  filterShopDropdown(query = '') {
    const dropdown = document.getElementById('ss-shop-dropdown');
    if (!dropdown) return;
    const q = (query || '').toLowerCase().trim();
    const currentId = this.selectedShopId;

    const allShops = [...(this.shops || [])].sort((a, b) => (a.name || '').localeCompare(b.name || ''));

    let matches = [];
    if (!q) {
      matches = allShops;
    } else {
      const getWords = (str) => (str || '').toLowerCase().split(/[\s\-_\/,\.\(\)]+/).filter(Boolean);
      const queryWords = getWords(q);
      const scored = [];

      for (const s of allShops) {
        const name = (s.name || '').toLowerCase();
        const owner = (s.owner_name || '').toLowerCase();
        const city = (s.city || '').toLowerCase();
        const address = (s.address || '').toLowerCase();
        const phone = (s.phone || '');
        const fullCombo = `${name} ${owner} ${city} ${address} ${phone}`;

        let tier = 999;
        if (name === q) {
          tier = 0;
        } else if (name.startsWith(q)) {
          tier = 1;
        } else if (fullCombo.includes(q)) {
          tier = 2;
        } else if (queryWords.length > 0 && queryWords.every(w => fullCombo.includes(w))) {
          tier = 3;
        } else if (queryWords.some(w => fullCombo.includes(w))) {
          tier = 4;
        }

        if (tier < 999) {
          scored.push({ s, tier });
        }
      }

      scored.sort((a, b) => {
        if (a.tier !== b.tier) return a.tier - b.tier;
        return (a.s.name || '').localeCompare(b.s.name || '');
      });

      matches = scored.map(item => item.s);
    }

    if (matches.length === 0) {
      dropdown.innerHTML = `
        <div class="p-3 text-center text-xs font-bold text-slate-400">
          No registered salesmen match "${query}"
        </div>
      `;
      dropdown.classList.remove('hidden');
      return;
    }

    this.shopMatches = matches;
    this.shopActiveIdx = 0;

    dropdown.innerHTML = matches.map((s, idx) => {
      const isSelected = s.id === currentId;
      return `
        <div class="px-3 py-2 hover:bg-amber-50/80 cursor-pointer flex items-center justify-between transition-colors ${isSelected ? 'bg-amber-50 font-black text-amber-950' : 'text-slate-800'}"
             onclick="ShopSales.onShopChange(${s.id})">
          <div>
            <div class="text-xs font-black text-slate-900">${s.name} ${s.owner_name ? `<span class="text-[11px] font-bold text-slate-500 font-normal">(${s.owner_name})</span>` : ''}</div>
            <div class="text-[10px] text-slate-500 font-bold mt-0.5">${s.city || 'Local Area'} • ${s.phone ? (window.app && app.formatPhone ? app.formatPhone(s.phone) : s.phone) : 'No Phone'}</div>
          </div>
          <div class="text-right">
            <span class="text-[10px] font-black uppercase text-amber-800 block">Balance</span>
            <span class="text-xs font-mono font-black ${Number(s.amount ?? s.current_balance ?? 0) > 0 ? 'text-rose-600' : 'text-slate-700'}">Rs. ${Math.round(Number(s.amount ?? s.current_balance ?? 0)).toLocaleString()}</span>
          </div>
        </div>
      `;
    }).join('');

    dropdown.classList.remove('hidden');
  },

  onShopKeydown(e) {
    const dropdown = document.getElementById('ss-shop-dropdown');
    if (!dropdown || dropdown.classList.contains('hidden')) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        this.openShopDropdown();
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
      if (this.shopMatches && this.shopMatches.length > 0) {
        const item = this.shopMatches[this.shopActiveIdx || 0] || this.shopMatches[0];
        if (item) this.onShopChange(item.id);
      }
    }
  },

  renderLoadedCarPillsHtml() {
    const loadedCarItems = (this.carInventory || []).filter(it => (it.cartons_loaded || 0) > 0);
    if (loadedCarItems.length === 0) {
      return '<span class="text-[11px] text-slate-400 font-bold italic py-1">No cartons loaded in this car yet.</span>';
    }

    return loadedCarItems.map(it => {
      const isShoper = it.package_type === 'shoper';
      const unitAbbr = isShoper ? 'shoper' : 'ctn';
      const unitsAbbr = isShoper ? 'shopers' : 'ctns';

      const stockInfo = this.getTotalCartonStock(it.carton_id);
      const maxAllowed = stockInfo.total;
      const cartItem = this.items.find(x => x.carton_id === it.carton_id);
      const inSaleQty = cartItem ? (Number(cartItem.quantity) || 0) : 0;
      const remainInCar = Math.max(0, it.cartons_loaded - inSaleQty);
      const isAllCarSold = inSaleQty >= it.cartons_loaded;

      let remainText = 'all in car';
      let remainClass = 'text-emerald-700 bg-emerald-50 border border-emerald-200';
      if (inSaleQty > 0) {
        if (inSaleQty <= it.cartons_loaded) {
          remainText = `${remainInCar} remain in car`;
          remainClass = remainInCar > 0 ? 'text-amber-800 bg-amber-50 border border-amber-200' : 'text-blue-800 bg-blue-50 border border-blue-200';
        } else {
          const fromWh = inSaleQty - it.cartons_loaded;
          remainText = `0 in car (+${fromWh} factory)`;
          remainClass = 'text-purple-800 bg-purple-50 border border-purple-200';
        }
      }

      return `
        <div id="pill-card-${it.carton_id}"
             class="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg border transition-all shadow-2xs w-full ${inSaleQty > 0 ? 'bg-white border-blue-400 ring-1 ring-blue-200 shadow-xs' : 'bg-white/95 border-slate-200 hover:border-slate-300'}">
          
          <!-- Carton Name & Loaded Badge -->
          <div class="flex items-center gap-1 min-w-0 flex-1">
            <span class="font-black text-slate-900 text-[11px] truncate" title="${it.carton_name}">${it.carton_name}</span>
            <span class="text-[9.5px] font-black text-blue-700 bg-blue-50 border border-blue-200 px-1 py-0 rounded tabular-nums shrink-0" title="Currently in car: ${it.cartons_loaded} ${unitsAbbr} | Factory Stock: ${stockInfo.whStock} | Total: ${maxAllowed}">
              ${it.cartons_loaded} in car
            </span>
          </div>

          <!-- Controls Group (Aligned Right) -->
          <div class="flex items-center gap-1 shrink-0">
            <!-- In-Sale Stepper / Selector with strict maxAllowed -->
            <div class="inline-flex items-center rounded-md border border-slate-300 bg-slate-50 overflow-hidden shadow-2xs">
              <button type="button" 
                      id="pill-dec-${it.carton_id}"
                      onclick="ShopSales.changeCarPillQty(${it.carton_id}, -1)" 
                      class="w-5 h-5 flex items-center justify-center font-black text-slate-700 hover:bg-slate-200 active:scale-90 transition-all text-[11px] cursor-pointer select-none border-r border-slate-200 disabled:opacity-25 disabled:cursor-not-allowed"
                      ${inSaleQty <= 0 ? 'disabled' : ''}
                      title="Decrease sale quantity (leaves more in car)">−</button>

              <input type="number" 
                     id="pill-qty-${it.carton_id}"
                     min="0" 
                     max="${maxAllowed}" 
                     value="${inSaleQty}"
                     onchange="ShopSales.setCarPillQty(${it.carton_id}, this.value)"
                     oninput="ShopSales.setCarPillQty(${it.carton_id}, this.value, true)"
                     class="w-8 h-5 text-center font-black text-[11px] text-slate-900 bg-white outline-none focus:bg-amber-50 focus:ring-1 focus:ring-blue-400 tabular-nums"
                     title="Max available: ${maxAllowed} ${unitsAbbr} (${it.cartons_loaded} in car + ${stockInfo.whStock} in factory stock)">

              <button type="button" 
                      id="pill-inc-${it.carton_id}"
                      onclick="ShopSales.changeCarPillQty(${it.carton_id}, 1)" 
                      class="w-5 h-5 flex items-center justify-center font-black text-slate-700 hover:bg-slate-200 active:scale-90 transition-all text-[11px] cursor-pointer select-none border-l border-slate-200 disabled:opacity-25 disabled:cursor-not-allowed"
                      ${inSaleQty >= maxAllowed ? 'disabled' : ''}
                      title="Add 1 more (Max ${maxAllowed} ${unitsAbbr})">+</button>
            </div>
            <span class="text-[9.5px] text-slate-500 font-bold w-9 truncate">${unitsAbbr}</span>

            <!-- Quick All Car Button -->
            <button type="button" 
                    id="pill-all-${it.carton_id}"
                    onclick="ShopSales.setCarPillQty(${it.carton_id}, ${it.cartons_loaded})" 
                    class="px-1.5 py-0 h-5 text-[9.5px] font-black rounded border transition-all cursor-pointer ${isAllCarSold ? 'bg-blue-600 text-white border-blue-600 shadow-2xs' : 'bg-slate-100 hover:bg-blue-50 text-blue-700 border-slate-200'}"
                    title="Add all ${it.cartons_loaded} loaded car ${unitsAbbr} to current sale">
              All
            </button>

            <!-- Remaining in Car Badge -->
            <span id="pill-remain-${it.carton_id}" 
                  class="text-[9.5px] font-black px-1.5 py-0 rounded tabular-nums min-w-[76px] text-center ${remainClass}">
              ${remainText}
            </span>
          </div>
        </div>
      `;
    }).join('');
  },

  renderLoadedCarPills() {
    const container = document.getElementById('ss-car-loaded-pills');
    if (!container) return;

    // Check if user is actively typing in one of the pill inputs
    const activeEl = document.activeElement;
    const isTypingInPill = activeEl && activeEl.id && activeEl.id.startsWith('pill-qty-');

    if (isTypingInPill) {
      const loadedCarItems = (this.carInventory || []).filter(it => (it.cartons_loaded || 0) > 0);
      loadedCarItems.forEach(it => {
        const cartItem = this.items.find(x => x.carton_id === it.carton_id);
        const inSaleQty = cartItem ? (Number(cartItem.quantity) || 0) : 0;
        const remainInCar = Math.max(0, it.cartons_loaded - inSaleQty);
        const isAll = inSaleQty >= it.cartons_loaded;

        const remainEl = document.getElementById(`pill-remain-${it.carton_id}`);
        const decBtn = document.getElementById(`pill-dec-${it.carton_id}`);
        const inputEl = document.getElementById(`pill-qty-${it.carton_id}`);
        const cardEl = document.getElementById(`pill-card-${it.carton_id}`);
        const allBtn = document.getElementById(`pill-all-${it.carton_id}`);

        if (remainEl) {
          remainEl.textContent = inSaleQty > 0 ? `${remainInCar} remain in car` : 'all in car';
          remainEl.className = `text-[10px] font-black px-1.5 py-0.5 rounded-md tabular-nums ${inSaleQty > 0 ? (remainInCar > 0 ? 'text-amber-800 bg-amber-50 border border-amber-200' : 'text-slate-600 bg-slate-100 border border-slate-200') : 'text-emerald-700 bg-emerald-50 border border-emerald-200'}`;
        }
        if (decBtn) decBtn.disabled = inSaleQty <= 0;
        if (inputEl && document.activeElement !== inputEl) inputEl.value = inSaleQty;
        if (cardEl) {
          cardEl.className = `inline-flex items-center flex-wrap gap-2 px-2.5 py-1.5 rounded-xl border transition-all shadow-2xs ${inSaleQty > 0 ? 'bg-white border-blue-400 ring-2 ring-blue-100 shadow-xs' : 'bg-white/95 border-slate-200 hover:border-slate-300'}`;
        }
        if (allBtn) {
          allBtn.className = `px-1.5 py-0.5 text-[10px] font-black rounded border transition-all cursor-pointer ${isAll ? 'bg-blue-600 text-white border-blue-600 shadow-2xs' : 'bg-slate-100 hover:bg-blue-50 text-blue-700 border-slate-200'}`;
        }
      });
      return;
    }

    container.innerHTML = this.renderLoadedCarPillsHtml();
  },

  setCarPillQty(cartonId, qty, fromInput = false) {
    const cId = Number(cartonId);
    const carton = (this.cartons || []).find(c => c.id === cId);
    if (!carton) return;

    const stockInfo = this.getTotalCartonStock(cId);
    const maxAllowed = stockInfo.total;

    let parsed = parseInt(qty, 10);
    if (isNaN(parsed) || parsed < 0) parsed = 0;

    // Strict clamping to total available stock (Car + Warehouse)
    if (parsed > maxAllowed) {
      parsed = maxAllowed;
      const inputEl = document.getElementById(`pill-qty-${cId}`);
      if (inputEl) inputEl.value = maxAllowed;
      app.playBeep('warning');
      app.showToast(`Total available stock for ${carton.carton_name} is ${maxAllowed} ctns (${stockInfo.carStock} in car + ${stockInfo.whStock} in factory stock)`, 'warning');
    }

    const existingIdx = this.items.findIndex(i => i.carton_id === cId);
    if (parsed === 0) {
      if (existingIdx !== -1) {
        this.items.splice(existingIdx, 1);
        this.renderCartTable();
      }
      this.renderLoadedCarPills();
      return;
    }

    if (existingIdx !== -1) {
      const existing = this.items[existingIdx];
      existing.quantity = parsed;
      existing.delivered_cartons = parsed;
      existing.ordered_cartons = parsed;
      this.updateLineTotal(existingIdx);
      this.updateFinancialSummary();
      this.renderCartTable();
    } else {
      const price = carton.carton_sale_price || 0;
      this.items.push({
        carton_id: carton.id,
        carton_name: carton.carton_name,
        barcode: carton.barcode || '',
        pieces_per_carton: carton.pieces_per_carton || 20,
        quantity: parsed,
        ordered_cartons: parsed,
        delivered_cartons: parsed,
        returned_cartons: 0,
        return_destination: 'car',
        carton_price: price,
        original_price: price,
        discount: '',
        discountType: 'flat',
        line_total: price * parsed
      });
      this.renderCartTable();
    }
  },

  changeCarPillQty(cartonId, delta) {
    const cId = Number(cartonId);
    const stockInfo = this.getTotalCartonStock(cId);
    const existing = this.items.find(i => i.carton_id === cId);
    const current = existing ? (Number(existing.quantity) || 0) : 0;
    const next = Math.min(stockInfo.total, Math.max(0, current + delta));
    if (delta > 0 && current >= stockInfo.total) {
      app.playBeep('warning');
      app.showToast(`Reached maximum available stock (${stockInfo.total} ctns: ${stockInfo.carStock} in car + ${stockInfo.whStock} in factory stock)`, 'warning');
      return;
    }
    this.setCarPillQty(cId, next);
  },

  toggleLoadedCarItem(cartonId, isChecked) {
    const cId = Number(cartonId);
    this.setCarPillQty(cId, isChecked ? 1 : 0);
  },

  renderCartTable() {
    const tbody = document.getElementById('ss-cart-tbody');
    const emptyState = document.getElementById('ss-cart-empty-state');
    const headerTitle = document.getElementById('ss-cart-header-title');

    if (headerTitle) {
      headerTitle.textContent = `Invoice Items (${this.items.length})`;
    }

    if (!tbody) return;

    if (this.items.length === 0) {
      tbody.innerHTML = '';
      if (emptyState) emptyState.classList.remove('hidden');
      this.renderLoadedCarPills();
      this.updateFinancialSummary();
      return;
    }

    if (emptyState) emptyState.classList.add('hidden');

    tbody.innerHTML = this.items.map((item, idx) => {
      const stock = this.getItemStock(item.carton_id);
      const subtotal = (Number(item.quantity) || 0) * (Number(item.carton_price) || 0);
      const discNum = parseFloat(item.discount) || 0;
      const discountVal = item.discountType === 'percent' 
        ? (subtotal * discNum / 100) 
        : (discNum * (Number(item.quantity) || 0));
      const lineTotal = Math.max(0, subtotal - discountVal);
      item.line_total = lineTotal;

      return `
        <tr class="hover:bg-amber-50/40 transition-colors group">
          <!-- Row Number -->
          <td class="py-1 px-2 text-center text-xs font-bold text-slate-500 tabular-nums border-r border-slate-200">
            ${idx + 1}
          </td>

          <!-- Item Description & Barcode & In-Car Stock -->
          <td class="py-1 px-3 border-r border-slate-200">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="font-black text-slate-900 text-xs truncate max-w-[280px]">${item.carton_name}</span>
              ${item.barcode ? `<span class="text-[9px] font-mono font-bold text-slate-600 bg-slate-100 border border-slate-300 px-1 py-0.5 rounded" title="Barcode: ${item.barcode}">#${item.barcode}</span>` : ''}
              ${item.pieces_per_carton ? `<span class="text-[9px] font-bold text-slate-400 uppercase tracking-tight font-sans">(${item.pieces_per_carton} pcs/${item.package_type === 'shoper' ? 'shoper' : 'ctn'})</span>` : ''}
              ${(() => {
                if (stock > 0) {
                  const qtyNum = Number(item.quantity) || 0;
                  const remain = Math.max(0, stock - qtyNum);
                  const badgeText = qtyNum > stock
                    ? `${stock} in car (0 remain, +${qtyNum - stock} factory)`
                    : `${stock} in car (${remain} remain)`;
                  return `<span class="text-[9px] font-bold text-blue-700 bg-blue-50 border border-blue-200/60 px-1.5 py-0.5 rounded tabular-nums ml-auto sm:ml-0">${badgeText}</span>`;
                }
                return `<span class="text-[9px] font-bold text-slate-500 bg-slate-100 border border-slate-200/60 px-1.5 py-0.5 rounded tabular-nums ml-auto sm:ml-0">Direct Factory</span>`;
              })()}
            </div>
          </td>

          <!-- Qty Input with Unit Badge & Strict Max Stock Clamping -->
          <td class="py-1 px-2 text-center border-r border-slate-200">
            <div class="inline-flex items-center justify-center gap-1">
              <button type="button" onclick="const inp=document.getElementById('cart-qty-input-${idx}'); const nv=Math.max(1,(parseInt(inp.value,10)||1)-1); inp.value=nv; ShopSales.updateCartQty(${idx}, nv, inp);" class="w-5 h-6 flex items-center justify-center rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-black text-xs cursor-pointer transition-colors">-</button>
              <input type="number" 
                     id="cart-qty-input-${idx}"
                     value="${item.quantity}"
                     min="1"
                     max="${this.getTotalCartonStock(item.carton_id).total}"
                     step="1"
                     onkeydown="ShopSales.handleCartKeyDown(event, ${idx}, 'qty')"
                     oninput="ShopSales.updateCartQty(${idx}, this.value, this)"
                     onblur="ShopSales.onCartQtyBlur(${idx}, this)"
                     class="w-12 bg-white/60 focus:bg-amber-100 border border-slate-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-200 text-center font-black text-slate-900 text-xs outline-none transition-all tabular-nums py-0.5 px-1 rounded shadow-2xs">
              <button type="button" onclick="const inp=document.getElementById('cart-qty-input-${idx}'); const nv=(parseInt(inp.value,10)||0)+1; inp.value=nv; ShopSales.updateCartQty(${idx}, nv, inp);" class="w-5 h-6 flex items-center justify-center rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-black text-xs cursor-pointer transition-colors">+</button>
              <span class="w-12 text-left text-[10px] font-bold text-slate-400 uppercase tracking-tight truncate shrink-0">${item.package_type === 'shoper' ? 'SHOPER' : 'CTN'}</span>
            </div>
          </td>

          <!-- Rate (Rs.) Input -->
          <td class="py-1 px-2 text-right border-r border-slate-200">
            <div class="inline-flex items-center justify-end">
              <span class="text-[10px] font-bold text-slate-400 mr-1">Rs.</span>
              <input type="number" 
                     id="cart-price-input-${idx}"
                     value="${item.carton_price}"
                     step="any"
                     min="0"
                     onkeydown="ShopSales.handleCartKeyDown(event, ${idx}, 'price')"
                     oninput="ShopSales.updateCartPrice(${idx}, this.value)"
                     class="w-20 bg-white/60 focus:bg-amber-100 border border-slate-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-200 text-right font-black text-slate-900 text-xs outline-none transition-all tabular-nums py-0.5 px-1 rounded shadow-2xs">
            </div>
          </td>

          <!-- Item Discount (RS. / %) -->
          <td class="py-1 px-2 border-r border-slate-200">
            <div class="flex items-center gap-1 justify-center">
              <div class="flex p-0.5 shrink-0 gap-0.5">
                <button type="button" onclick="ShopSales.toggleItemDiscountType(${idx}, 'flat')" class="px-1 py-0.5 text-[9px] font-black rounded ${item.discountType === 'flat' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-900 bg-slate-100'}">RS.</button>
                <button type="button" onclick="ShopSales.toggleItemDiscountType(${idx}, 'percent')" class="px-1 py-0.5 text-[9px] font-black rounded ${item.discountType === 'percent' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-900 bg-slate-100'}">%</button>
              </div>
              <input type="number" 
                     id="cart-discount-input-${idx}"
                     value="${item.discount || ''}"
                     placeholder="0"
                     min="0"
                     step="any"
                     onkeydown="ShopSales.handleCartKeyDown(event, ${idx}, 'discount')"
                     oninput="ShopSales.updateItemDiscount(${idx}, this.value)"
                     class="w-14 bg-white/60 focus:bg-amber-100 border border-slate-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-200 text-right font-black text-slate-900 text-xs outline-none transition-all tabular-nums py-0.5 px-1 rounded shadow-2xs">
            </div>
          </td>

          <!-- Line Total -->
          <td class="py-1 px-3 text-right border-r border-slate-200">
            <p id="cart-line-discount-${idx}" class="text-[9px] font-bold text-rose-500 leading-none mb-0.5" style="display: ${discountVal > 0 ? 'block' : 'none'}">- Rs. ${Math.round(discountVal).toLocaleString()}</p>
            <p class="text-xs font-black text-slate-900 tabular-nums leading-none" id="cart-line-total-${idx}">Rs. ${Math.round(lineTotal).toLocaleString()}</p>
          </td>

          <!-- Actions -->
          <td class="py-1 px-2 text-center">
            <div class="flex items-center justify-center gap-1">
              <button type="button" onclick="ShopSales.resetCartPrice(${idx})" class="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer" title="Reset Rate to Default">
                <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
              </button>
              <button type="button" onclick="ShopSales.removeRow(${idx})" class="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer" title="Remove Item">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    if (window.lucide) lucide.createIcons({ root: tbody });
    this.renderLoadedCarPills();
    this.updateFinancialSummary();
  },

  focusCartField(index, fieldName) {
    const id = `cart-${fieldName}-input-${index}`;
    const el = document.getElementById(id);
    if (el) {
      el.focus();
      el.select();
    }
  },

  focusSearchInput() {
    const searchInput = document.getElementById('ss-fast-carton-search');
    if (searchInput) {
      searchInput.focus();
      searchInput.select();
    }
  },

  handleCartKeyDown(e, rowIdx, fieldName) {
    const numRows = this.items.length;

    if (e.key === 'Tab') {
      return;
    }

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (fieldName === 'qty') {
        this.focusCartField(rowIdx, 'price');
      } else if (fieldName === 'price') {
        this.focusCartField(rowIdx, 'discount');
      } else if (fieldName === 'discount') {
        if (rowIdx < numRows - 1) {
          this.focusCartField(rowIdx + 1, 'qty');
        } else {
          this.focusSearchInput();
        }
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (fieldName === 'discount') {
        this.focusCartField(rowIdx, 'price');
      } else if (fieldName === 'price') {
        this.focusCartField(rowIdx, 'qty');
      } else if (fieldName === 'qty') {
        if (rowIdx > 0) {
          this.focusCartField(rowIdx - 1, 'discount');
        } else {
          this.focusSearchInput();
        }
      }
    } else if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      if (rowIdx < numRows - 1) {
        this.focusCartField(rowIdx + 1, fieldName);
      } else {
        this.focusSearchInput();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (rowIdx > 0) {
        this.focusCartField(rowIdx - 1, fieldName);
      } else {
        this.focusSearchInput();
      }
    }
  },

  updateCartQty(index, qty, inputEl) {
    const item = this.items[index];
    if (!item) return;

    if (qty === '' || qty === null || qty === undefined) {
      item.quantity = 0;
      item.delivered_cartons = 0;
      item.ordered_cartons = 0;
      this.updateLineTotal(index);
      this.updateFinancialSummary();
      return;
    }

    let parsed = parseInt(qty, 10);
    if (isNaN(parsed)) parsed = 1;
    if (parsed < 1) {
      parsed = 1;
      if (inputEl) inputEl.value = 1;
    }

    item.quantity = parsed;
    item.delivered_cartons = parsed;
    item.ordered_cartons = parsed;
    this.updateLineTotal(index);
    this.updateFinancialSummary();
    this.renderLoadedCarPills();
  },

  onCartQtyBlur(index, inputEl) {
    const item = this.items[index];
    if (!item) return;
    let parsed = parseInt(inputEl.value, 10);

    if (isNaN(parsed) || parsed <= 0) {
      parsed = 1;
      inputEl.value = 1;
    }

    item.quantity = parsed;
    item.delivered_cartons = parsed;
    item.ordered_cartons = parsed;
    this.updateLineTotal(index);
    this.updateFinancialSummary();
    this.renderLoadedCarPills();
  },

  updateCartPrice(index, price) {
    const item = this.items[index];
    if (!item) return;
    item.carton_price = parseFloat(price) || 0;
    this.updateLineTotal(index);
    this.updateFinancialSummary();
    this.renderLoadedCarPills();
  },

  resetCartPrice(index) {
    const item = this.items[index];
    if (!item) return;
    item.carton_price = item.original_price || item.carton_sale_price || 0;
    item.discount = '';
    item.discountType = 'flat';
    this.renderCartTable();
  },

  toggleItemDiscountType(index, type) {
    if (!this.items[index]) return;
    this.items[index].discountType = type;
    this.renderCartTable();
  },

  updateItemDiscount(index, val) {
    const item = this.items[index];
    if (!item) return;

    if (val === '' || val === null || val === undefined || parseFloat(val) === 0) {
      item.discount = '';
      const input = document.getElementById(`cart-discount-input-${index}`);
      if (input && input.value !== '') input.value = '';
      this.updateLineTotal(index);
      this.updateFinancialSummary();
      return;
    }

    let disc = parseFloat(val);
    if (isNaN(disc)) disc = 0;
    const maxVal = item.discountType === 'percent' ? 100 : item.carton_price;
    if (disc > maxVal) {
      disc = maxVal;
      const input = document.getElementById(`cart-discount-input-${index}`);
      if (input) input.value = disc;
      item.discount = disc;
    } else if (disc < 0) {
      disc = 0;
      item.discount = '';
    } else {
      item.discount = val;
    }

    this.updateLineTotal(index);
    this.updateFinancialSummary();
    this.renderLoadedCarPills();
  },

  updateLineTotal(index) {
    const item = this.items[index];
    if (!item) return;
    const sub = (Number(item.quantity) || 0) * (Number(item.carton_price) || 0);
    let discAmt = 0;
    const discNum = parseFloat(item.discount) || 0;
    if (item.discountType === 'percent') {
      discAmt = (sub * discNum) / 100;
    } else {
      discAmt = discNum * (Number(item.quantity) || 0);
    }
    const lineTotal = Math.max(0, sub - discAmt);
    item.line_total = lineTotal;

    const el = document.getElementById(`cart-line-total-${index}`);
    const discEl = document.getElementById(`cart-line-discount-${index}`);
    if (el) el.textContent = `Rs. ${Math.round(lineTotal).toLocaleString()}`;
    if (discEl) {
      discEl.textContent = discAmt > 0 ? `- Rs. ${Math.round(discAmt).toLocaleString()}` : '';
      discEl.style.display = discAmt > 0 ? 'block' : 'none';
    }
  },

  clearBill() {
    if (this.items.length === 0) return;
    app.showConfirm({
      title: 'Clear Bill?',
      message: 'Are you sure you want to clear all items from this bill?',
      confirmText: 'Clear Items',
      confirmColor: 'red',
      onConfirm: () => {
        this.items = [];
        this.discount = 0;
        this.discountValue = '';
        this.discountType = 'amount';
        this.deductionValue = 0;
        this.deductionAmount = 0;
        const dedInput = document.getElementById('ss-deduction-val-input');
        if (dedInput) dedInput.value = '';
        const discInput = document.getElementById('ss-discount-input');
        if (discInput) discInput.value = '';
        const btnAmt = document.getElementById('ss-disc-type-amt');
        const btnPct = document.getElementById('ss-disc-type-pct');
        if (btnAmt && btnPct) {
          btnAmt.className = 'px-1.5 py-0.5 rounded font-black transition-all cursor-pointer leading-none text-[10px] bg-slate-900 text-white shadow-2xs';
          btnPct.className = 'px-1.5 py-0.5 rounded font-bold transition-all cursor-pointer leading-none text-[10px] text-slate-600 hover:text-slate-900';
        }
        this.renderCartTable();
        this.renderLoadedCarPills();
        this.updateFinancialSummary();
        this.focusSearchInput();
      }
    });
  },

  addNewRow() {
    this.addItemRow();
  },

  removeRow(index) {
    this.items.splice(index, 1);
    this.renderCartTable();
    this.renderLoadedCarPills();
  },

  handleSearchInput(val) {
    if (this._isScanning) return;
    this.searchQuery = (val || '').trim();
    const dropdown = document.getElementById('ss-search-dropdown');
    const clearBtn = document.getElementById('ss-search-clear-btn');
    if (clearBtn) clearBtn.classList.toggle('hidden', !this.searchQuery);

    if (!this.searchQuery) {
      if (dropdown) dropdown.classList.add('hidden');
      this.searchResults = [];
      return;
    }

    const q = this.searchQuery.toLowerCase();
    const getWords = (str) => (str || '').toLowerCase().split(/[\s\-_\/,\.]+/).filter(Boolean);
    const scored = [];

    for (const c of (this.cartons || [])) {
      const name = (c.carton_name || '').toLowerCase();
      const barcode = (c.barcode || '').toLowerCase();
      const words = getWords(name);

      let tier = 999;
      if (barcode === q) {
        tier = 0; // exact barcode match
      } else if (name.startsWith(q)) {
        tier = 1; // carton name starts with query
      } else if (words.some(w => w.startsWith(q))) {
        tier = 2; // word in carton name starts with query
      } else if (barcode.startsWith(q)) {
        tier = 3;
      } else if (q.length >= 2 && name.includes(q)) {
        tier = 4;
      } else if (q.length >= 2 && barcode.includes(q)) {
        tier = 5;
      }

      if (tier < 999) {
        scored.push({ c, tier });
      }
    }

    scored.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      return (a.c.carton_name || '').localeCompare(b.c.carton_name || '');
    });

    this.searchResults = scored.map(item => item.c);
    this.highlightedSearchIndex = 0;
    this.renderSearchDropdown();
  },

  handleSearchFocus() {
    if (this._suppressSearchFocusDropdown) {
      this._suppressSearchFocusDropdown = false;
      return;
    }
    if (this._isScanning) return;
    if (this.searchQuery) {
      this.handleSearchInput(this.searchQuery);
    } else {
      this.searchResults = [...(this.cartons || [])].sort((a, b) => 
        (a.carton_name || '').localeCompare(b.carton_name || '')
      );
      this.highlightedSearchIndex = 0;
      this.renderSearchDropdown();
    }
  },

  renderSearchDropdown() {
    const dropdown = document.getElementById('ss-search-dropdown');
    if (!dropdown) return;

    if (!this.searchResults || this.searchResults.length === 0) {
      dropdown.innerHTML = `
        <div class="p-4 text-center text-slate-400 text-xs">
          No carton products match "${this.searchQuery}"
        </div>
      `;
      dropdown.classList.remove('hidden');
      return;
    }

    dropdown.innerHTML = this.searchResults.map((item, idx) => {
      const isAlreadyInCart = this.items.some(c => c.carton_id === item.id);
      const isHighlighted = idx === this.highlightedSearchIndex && !isAlreadyInCart;
      const stock = this.getItemStock(item.id);
      const price = item.carton_sale_price || 0;

      const isShoper = item.package_type === 'shoper';
      const unitAbbr = isShoper ? 'shoper' : 'ctn';
      const unitsAbbr = isShoper ? 'shopers' : 'ctns';

      if (isAlreadyInCart) {
        return `
          <div class="px-3.5 py-2 flex items-center justify-between border-b border-slate-100 last:border-0 bg-slate-50/80 text-slate-400 cursor-not-allowed select-none opacity-60">
            <div class="flex items-center gap-2 min-w-0 flex-1">
              <span class="w-5.5 h-5.5 rounded bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-black shrink-0 font-mono">✓</span>
              <span class="text-xs font-bold text-slate-500 truncate line-through">${item.carton_name}</span>
              <span class="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider shrink-0 ${isShoper ? 'bg-sky-100 text-sky-800 border border-sky-200' : 'bg-purple-100 text-purple-800 border border-purple-200'}">${isShoper ? 'SHOPER' : 'CARTON'}</span>
              ${item.pieces_per_carton ? `<span class="text-[10px] text-slate-400 shrink-0">(${item.pieces_per_carton} pcs/${unitAbbr})</span>` : ''}
            </div>
            <div class="flex items-center gap-2.5 shrink-0 text-right">
              <span class="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-slate-200 text-slate-600">In Bill</span>
              <span class="text-xs font-bold tabular-nums text-slate-400">Rs. ${price}</span>
            </div>
          </div>
        `;
      }

      return `
        <div onmousedown="ShopSales.selectSearchItem(${idx})"
             class="px-3.5 py-2 flex items-center justify-between border-b border-slate-100 last:border-0 cursor-pointer transition-all ${isHighlighted ? 'bg-amber-600 text-white font-bold shadow-xs' : 'hover:bg-slate-50 text-slate-800'}">
          <div class="flex items-center gap-2 min-w-0 flex-1">
            <span class="w-5.5 h-5.5 rounded ${isHighlighted ? 'bg-white/25 text-white border border-white/30' : 'bg-slate-100 text-slate-600'} flex items-center justify-center text-xs font-black shrink-0 font-mono">${idx + 1}</span>
            <span class="text-xs font-black truncate ${isHighlighted ? 'text-white' : 'text-slate-900'}">${item.carton_name}</span>
            <span class="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider shrink-0 ${isHighlighted ? 'bg-white font-black shadow-xs ' + (isShoper ? 'text-sky-900' : 'text-purple-900') : (isShoper ? 'bg-sky-100 text-sky-800 border border-sky-300' : 'bg-purple-100 text-purple-800 border border-purple-300')}">${isShoper ? 'SHOPER' : 'CARTON'}</span>
            ${item.barcode ? `<span class="text-[9px] font-mono font-bold ${isHighlighted ? 'text-amber-100 bg-amber-700/60 border-amber-400/40' : 'text-slate-600 bg-slate-100 border-slate-300'} px-1.5 py-0.5 rounded border">#${item.barcode}</span>` : ''}
            ${item.pieces_per_carton ? `<span class="text-[10px] ${isHighlighted ? 'text-amber-100 font-bold' : 'text-slate-600 font-semibold'} shrink-0">(${item.pieces_per_carton} pcs/${unitAbbr})</span>` : ''}
          </div>
          <div class="flex items-center gap-3 shrink-0 text-right">
            <div class="text-right">
              <span class="text-xs font-black ${stock > 0 ? (isHighlighted ? 'text-amber-100' : 'text-blue-700') : (isHighlighted ? 'text-slate-200' : 'text-slate-500')} tabular-nums block">
                ${stock > 0 ? `${stock} in car` : 'Direct Factory'}
              </span>
              <span class="text-[10px] ${isHighlighted ? 'text-amber-200' : 'text-slate-500'} font-bold block">(In Stock: ${item.factory_carton_stock || 0} ${unitsAbbr})</span>
            </div>
            <span class="text-xs font-black tabular-nums ${isHighlighted ? 'text-white' : 'text-slate-900'} min-w-[65px] text-right">
              Rs. ${price}
            </span>
          </div>
        </div>
      `;
    }).join('');

    dropdown.classList.remove('hidden');
    if (window.lucide) lucide.createIcons({ root: dropdown });
  },

  handleSearchKeyDown(e) {
    const dropdown = document.getElementById('ss-search-dropdown');
    const isDropdownOpen = dropdown && !dropdown.classList.contains('hidden');

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isDropdownOpen) {
        this.handleSearchFocus();
        return;
      }
      if (this.searchResults && this.searchResults.length > 0) {
        this.highlightedSearchIndex = (this.highlightedSearchIndex + 1) % this.searchResults.length;
        this.renderSearchDropdown();
      } else if (this.items.length > 0) {
        this.focusCartField(0, 'qty');
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (this.searchResults && this.searchResults.length > 0) {
        this.highlightedSearchIndex = (this.highlightedSearchIndex - 1 + this.searchResults.length) % this.searchResults.length;
        this.renderSearchDropdown();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isDropdownOpen && this.searchResults && this.searchResults[this.highlightedSearchIndex]) {
        this.selectSearchItem(this.highlightedSearchIndex);
      } else {
        const inp = document.getElementById('ss-fast-carton-search');
        if (inp && inp.value.trim()) {
          this.handleBarcodeScan(inp.value.trim());
        }
      }
    } else if (e.key === 'Escape') {
      if (dropdown) dropdown.classList.add('hidden');
    }
  },

  selectSearchItem(idx) {
    const carton = this.searchResults[idx];
    if (!carton) return;
    const dropdown = document.getElementById('ss-search-dropdown');
    if (dropdown) dropdown.classList.add('hidden');
    this.searchQuery = '';
    const inp = document.getElementById('ss-fast-carton-search');
    if (inp) inp.value = '';
    const clearBtn = document.getElementById('ss-search-clear-btn');
    if (clearBtn) clearBtn.classList.add('hidden');

    this.addToCart(carton);
  },

  clearSearchInput() {
    this.searchQuery = '';
    const inp = document.getElementById('ss-fast-carton-search');
    if (inp) {
      inp.value = '';
      inp.focus();
    }
    const dropdown = document.getElementById('ss-search-dropdown');
    if (dropdown) dropdown.classList.add('hidden');
    const clearBtn = document.getElementById('ss-search-clear-btn');
    if (clearBtn) clearBtn.classList.add('hidden');
  },

  calculateDeduction(baseAmount) {
    const val = Number(this.deductionValue) || 0;
    if (val <= 0 || baseAmount <= 0) return 0;
    if (this.deductionRateType === 'percent') {
      return Math.round(baseAmount * (val / 100));
    }
    return Math.min(baseAmount, val);
  },

  setDeductionType(type) {
    this.deductionType = type === 'expense' ? 'expense' : 'commission';
    this.updateDeductionUIState();
    this.updateFinancialSummary();
  },

  setDeductionRateType(rateType) {
    this.deductionRateType = rateType === 'amount' ? 'amount' : 'percent';
    this.updateDeductionUIState();
    this.updateFinancialSummary();
  },

  updateDeductionUIState() {
    const card = document.getElementById('ss-deduction-card');
    const isComm = this.deductionType === 'commission';
    if (card) {
      card.className = `rounded-xl px-2.5 py-1 h-[48px] w-[180px] flex flex-col justify-between shrink-0 transition-all shadow-2xs ${isComm ? 'bg-amber-50/70 border border-amber-300 focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-200/60' : 'bg-rose-50/70 border border-rose-300 focus-within:border-rose-500 focus-within:ring-2 focus-within:ring-rose-200/60'}`;
    }

    const btnComm = document.getElementById('ss-ded-type-comm');
    const btnExp = document.getElementById('ss-ded-type-exp');
    if (btnComm && btnExp) {
      if (isComm) {
        btnComm.className = 'px-1.5 py-0.5 rounded font-black transition-all cursor-pointer leading-none text-[10.5px] bg-amber-500 text-slate-950 shadow-2xs';
        btnExp.className = 'px-1.5 py-0.5 rounded font-bold transition-all cursor-pointer leading-none text-[10.5px] text-slate-600 hover:text-slate-900';
      } else {
        btnComm.className = 'px-1.5 py-0.5 rounded font-bold transition-all cursor-pointer leading-none text-[10.5px] text-slate-600 hover:text-slate-900';
        btnExp.className = 'px-1.5 py-0.5 rounded font-black transition-all cursor-pointer leading-none text-[10.5px] bg-rose-500 text-white shadow-2xs';
      }
    }

    const btnPct = document.getElementById('ss-ded-rate-pct');
    const btnAmt = document.getElementById('ss-ded-rate-amt');
    if (btnPct && btnAmt) {
      if (this.deductionRateType === 'percent') {
        btnPct.className = 'px-1 py-0.5 rounded font-black transition-all cursor-pointer leading-none text-[10.5px] bg-slate-900 text-white shadow-2xs';
        btnAmt.className = 'px-1 py-0.5 rounded font-bold transition-all cursor-pointer leading-none text-[10.5px] text-slate-600 hover:text-slate-900';
      } else {
        btnPct.className = 'px-1 py-0.5 rounded font-bold transition-all cursor-pointer leading-none text-[10.5px] text-slate-600 hover:text-slate-900';
        btnAmt.className = 'px-1 py-0.5 rounded font-black transition-all cursor-pointer leading-none text-[10.5px] bg-slate-900 text-white shadow-2xs';
      }
    }
  },

  onDeductionValueChange(val) {
    this.deductionValue = Math.max(0, parseFloat(val) || 0);
    this.updateFinancialSummary();
  },

  getCalculatedDiscount(baseNetTotal) {
    let discountAmount = 0;
    const discVal = (this.discountValue !== undefined && this.discountValue !== null && this.discountValue !== '')
      ? Math.max(0, Number(this.discountValue) || 0)
      : 0;
    if (this.discountType === 'percent') {
      discountAmount = (baseNetTotal * discVal) / 100;
    } else {
      discountAmount = discVal;
    }
    discountAmount = Math.min(baseNetTotal, Math.max(0, discountAmount));
    this.discount = discountAmount;
    return discountAmount;
  },

  setDiscountType(type) {
    this.discountType = type === 'percent' ? 'percent' : 'amount';
    const btnAmt = document.getElementById('ss-disc-type-amt');
    const btnPct = document.getElementById('ss-disc-type-pct');
    if (btnAmt && btnPct) {
      if (this.discountType === 'percent') {
        btnPct.className = 'px-1.5 py-0.5 rounded font-black transition-all cursor-pointer leading-none text-[10px] bg-slate-900 text-white shadow-2xs';
        btnAmt.className = 'px-1.5 py-0.5 rounded font-bold transition-all cursor-pointer leading-none text-[10px] text-slate-600 hover:text-slate-900';
      } else {
        btnAmt.className = 'px-1.5 py-0.5 rounded font-black transition-all cursor-pointer leading-none text-[10px] bg-slate-900 text-white shadow-2xs';
        btnPct.className = 'px-1.5 py-0.5 rounded font-bold transition-all cursor-pointer leading-none text-[10px] text-slate-600 hover:text-slate-900';
      }
    }
    const input = document.getElementById('ss-discount-input');
    if (input) {
      if (this.discountType === 'percent') {
        input.max = '100';
      } else {
        input.removeAttribute('max');
      }
      this.onDiscountValueChange(input.value);
    }
  },

  onDiscountValueChange(val) {
    let num = val === '' ? '' : (parseFloat(val) || 0);
    if (this.discountType === 'percent' && typeof num === 'number' && num > 100) {
      num = 100;
      const input = document.getElementById('ss-discount-input');
      if (input) input.value = 100;
    }
    this.discountValue = num;
    this.updateFinancialSummary();
  },

  onDiscountChange(val) {
    this.onDiscountValueChange(val);
  },

  onReceivedChange(val) {
    this.isReceivedManuallyEdited = true;
    let subtotal = 0;
    this.items.forEach(it => {
      subtotal += (Number(it.line_total) || 0);
    });
    const deductionAmount = this.calculateDeduction(subtotal);
    this.deductionAmount = deductionAmount;
    const netTotal = Math.max(0, subtotal - deductionAmount);
    const discount = this.getCalculatedDiscount(netTotal);
    const totalAmount = Math.max(0, netTotal - discount);

    if (val === '' || val === null || val === undefined) {
      this.receivedAmount = 0;
      this.updateFinancialSummary();
      return;
    }

    let amt = Number(val);
    if (isNaN(amt) || amt < 0) {
      amt = 0;
    }
    if (amt > totalAmount) {
      amt = totalAmount;
      const recvInput = document.getElementById('ss-received-input');
      if (recvInput) {
        recvInput.value = totalAmount;
      }
    }
    this.receivedAmount = amt;
    if (this.paymentMethod === 'Split') {
      const curOnline = Math.min(amt, Math.max(0, Number(this.splitOnlineAmount) || 0));
      this.splitOnlineAmount = curOnline;
      this.splitCashAmount = Math.max(0, amt - curOnline);
      const cInp = document.getElementById('ss-split-cash');
      const oInp = document.getElementById('ss-split-online');
      if (cInp) cInp.value = this.splitCashAmount || '';
      if (oInp) oInp.value = this.splitOnlineAmount || '';
    }
    this.updateFinancialSummary();
  },

  setPaymentMethod(pm) {
    this.paymentMethod = pm === 'Online' ? 'Online' : (pm === 'Split' ? 'Split' : 'Cash');
    const btnCash = document.getElementById('btn-method-cash');
    const btnOnline = document.getElementById('btn-method-online');
    const btnSplit = document.getElementById('btn-method-split');
    const splitBox = document.getElementById('ss-split-inputs');

    if (btnCash) {
      btnCash.className = `px-2 py-0.5 text-[11px] font-black rounded transition-all cursor-pointer ${this.paymentMethod === 'Cash' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`;
    }
    if (btnOnline) {
      btnOnline.className = `px-2 py-0.5 text-[11px] font-black rounded transition-all cursor-pointer ${this.paymentMethod === 'Online' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-indigo-600'}`;
    }
    if (btnSplit) {
      btnSplit.className = `px-2 py-0.5 text-[11px] font-black rounded transition-all cursor-pointer ${this.paymentMethod === 'Split' ? 'bg-purple-600 text-white shadow-xs' : 'text-slate-600 hover:text-purple-700'}`;
    }

    if (splitBox) {
      if (this.paymentMethod === 'Split') {
        splitBox.classList.remove('hidden');
        const totalRecv = Math.max(0, Number(this.receivedAmount) || 0);
        if ((Number(this.splitCashAmount) || 0) + (Number(this.splitOnlineAmount) || 0) !== totalRecv || ((Number(this.splitCashAmount) || 0) === 0 && (Number(this.splitOnlineAmount) || 0) === 0)) {
          this.splitCashAmount = totalRecv;
          this.splitOnlineAmount = 0;
        }
        const cInp = document.getElementById('ss-split-cash');
        const oInp = document.getElementById('ss-split-online');
        if (cInp) cInp.value = this.splitCashAmount || '';
        if (oInp) oInp.value = this.splitOnlineAmount || '';
        setTimeout(() => oInp?.focus(), 30);
      } else {
        splitBox.classList.add('hidden');
      }
    }
  },

  onSplitPaymentChange(source = 'online') {
    const totalRecv = Math.max(0, Number(this.receivedAmount) || 0);
    const cInp = document.getElementById('ss-split-cash');
    const oInp = document.getElementById('ss-split-online');

    if (source === 'online') {
      let o = Math.max(0, Number(oInp?.value) || 0);
      if (o > totalRecv) {
        o = totalRecv;
        if (oInp) oInp.value = o;
      }
      const c = Math.max(0, totalRecv - o);
      this.splitOnlineAmount = o;
      this.splitCashAmount = c;
      if (cInp) cInp.value = c || '';
    } else {
      let c = Math.max(0, Number(cInp?.value) || 0);
      if (c > totalRecv) {
        c = totalRecv;
        if (cInp) cInp.value = c || '';
      }
      const o = Math.max(0, totalRecv - c);
      this.splitCashAmount = c;
      this.splitOnlineAmount = o;
      if (oInp) oInp.value = o || '';
    }
  },

  getFormattedPaymentMethod() {
    if (this.paymentMethod === 'Split') {
      const c = Math.round(Number(this.splitCashAmount) || 0);
      const o = Math.round(Number(this.splitOnlineAmount) || 0);
      if (c > 0 && o > 0) return `Cash: ${c.toLocaleString()} + Online: ${o.toLocaleString()}`;
      if (o > 0) return 'Online';
      if (c > 0) return 'Cash';
      return 'Cash + Online';
    }
    return this.paymentMethod || 'Cash';
  },

  setFullPayment() {
    let subtotal = 0;
    this.items.forEach(it => {
      subtotal += (Number(it.line_total) || 0);
    });
    const deductionAmount = this.calculateDeduction(subtotal);
    this.deductionAmount = deductionAmount;
    const netTotal = Math.max(0, subtotal - deductionAmount);
    const discount = this.getCalculatedDiscount(netTotal);
    const totalAmount = Math.max(0, netTotal - discount);
    this.onReceivedChange(totalAmount);
    const recvInput = document.getElementById('ss-received-input');
    if (recvInput) recvInput.value = totalAmount;
  },

  updateFinancialSummary() {
    let subtotal = 0;
    let totalCartons = 0;
    this.items.forEach(it => {
      const q = Number(it.quantity || it.delivered_cartons) || 1;
      subtotal += (Number(it.line_total) || 0);
      totalCartons += q;
    });

    const deductionAmount = this.calculateDeduction(subtotal);
    this.deductionAmount = deductionAmount;
    const netTotal = Math.max(0, subtotal - deductionAmount);

    const discount = this.getCalculatedDiscount(netTotal);
    const totalAmount = Math.max(0, netTotal - discount);

    if (this.items.length === 0) {
      this.isReceivedManuallyEdited = false;
      this.receivedAmount = 0;
    } else if (!this.isReceivedManuallyEdited) {
      this.receivedAmount = totalAmount;
    } else if (this.receivedAmount > totalAmount) {
      this.receivedAmount = totalAmount;
    }
    const remainingBill = Math.max(0, totalAmount - (Number(this.receivedAmount) || 0));
    const activeShop = this.shops.find(s => s.id === this.selectedShopId);
    const previousBalance = Number(activeShop?.amount) || 0;
    const netShopBalance = previousBalance + remainingBill;

    const subtotalEl = document.getElementById('ss-subtotal-val');
    if (subtotalEl) subtotalEl.textContent = `Rs. ${Math.round(subtotal).toLocaleString()}`;
    const ctnCountEl = document.getElementById('ss-subtotal-ctns');
    if (ctnCountEl) ctnCountEl.textContent = `(${totalCartons} ctns)`;

    const dedBadge = document.getElementById('ss-deduction-badge');
    if (dedBadge) dedBadge.textContent = `-Rs. ${Math.round(deductionAmount).toLocaleString()}`;

    const netEl = document.getElementById('ss-net-total-val');
    if (netEl) netEl.textContent = `Rs. ${Math.round(netTotal).toLocaleString()}`;

    const discBadge = document.getElementById('ss-discount-badge');
    if (discBadge) {
      if (this.discountType === 'percent' && discount > 0) {
        discBadge.textContent = `-Rs. ${Math.round(discount).toLocaleString()}`;
        discBadge.style.display = 'inline-block';
      } else {
        discBadge.style.display = 'none';
      }
    }

    const totalBillEl = document.getElementById('ss-total-bill-val');
    if (totalBillEl) totalBillEl.textContent = `Rs. ${Math.round(totalAmount).toLocaleString()}`;

    const remEl = document.getElementById('ss-rem-balance-val');
    if (remEl) {
      remEl.textContent = `Rs. ${Math.round(remainingBill).toLocaleString()}`;
      remEl.className = `text-[15px] font-black font-mono tabular-nums leading-none whitespace-nowrap ${remainingBill > 0 ? 'text-rose-600' : 'text-emerald-600'}`;
    }

    const shopBalEl = document.getElementById('ss-total-shop-balance-val');
    if (shopBalEl) {
      shopBalEl.textContent = previousBalance > 0 ? `(Khata: Rs. ${Math.round(netShopBalance).toLocaleString()})` : '';
    }

    const recvInput = document.getElementById('ss-received-input');
    if (recvInput) {
      recvInput.max = totalAmount;
      if (!this.isReceivedManuallyEdited || this.items.length === 0 || Number(recvInput.value) > totalAmount) {
        recvInput.value = this.receivedAmount;
      }
    }

    const itemsCountEl = document.getElementById('ss-footer-items-count');
    if (itemsCountEl) {
      itemsCountEl.textContent = `${this.items.length} item(s) • ${totalCartons} ctns`;
    }

    const submitBtn = document.getElementById('ss-submit-btn');
    const hasItems = this.items.length > 0;
    if (submitBtn) {
      if (!hasItems) {
        submitBtn.disabled = true;
        submitBtn.className = 'h-[48px] px-5 bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-60 font-black text-xs rounded-xl flex items-center justify-center gap-2 transition-all shrink-0 whitespace-nowrap';
      } else {
        submitBtn.disabled = false;
        submitBtn.className = this.editingDeliveryId
          ? 'h-[48px] px-5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md hover:shadow-lg cursor-pointer active:scale-95 font-black text-xs rounded-xl flex items-center justify-center gap-2 transition-all shrink-0 whitespace-nowrap'
          : 'h-[48px] px-5 bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md hover:shadow-lg cursor-pointer active:scale-95 font-black text-xs rounded-xl flex items-center justify-center gap-2 transition-all shrink-0 whitespace-nowrap';
      }
    }
  },

  resetForm() {
    this.items = [];
    this.discount = 0;
    this.discountValue = '';
    this.discountType = 'amount';
    this.deductionType = 'commission';
    this.deductionRateType = 'percent';
    this.deductionValue = 0;
    this.deductionAmount = 0;
    this.receivedAmount = 0;
    this.isReceivedManuallyEdited = false;
    this.paymentMethod = 'Cash';
    this.splitCashAmount = 0;
    this.splitOnlineAmount = 0;
    this.selectedShopId = null;
    this.editingDeliveryId = null;
    this.editingInvoiceNo = null;
    this.originalDeliveryItems = {};
    this.renderUI();
  },

  openQuickAddShopModal() {
    const modalEl = document.getElementById('shop-quick-modal-container');
    if (!modalEl) return;

    modalEl.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1200] p-4" onclick="if(event.target===this) ShopSales.closeShopModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
          <div class="px-6 py-4 bg-slate-50/90 border-b border-slate-200/80 flex justify-between items-center">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80 flex items-center justify-center font-black shadow-2xs shrink-0">
                <i data-lucide="user-check" class="w-4.5 h-4.5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900 tracking-tight leading-snug">Quick Add New Salesman</h3>
                <p class="text-[11px] font-semibold text-slate-400 leading-none mt-0.5">Stage 5 • Salesman Profile &amp; Area</p>
              </div>
            </div>
            <button type="button" onclick="ShopSales.closeShopModal()" class="modal-close-btn" title="Close (Esc)">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>
          <form onsubmit="ShopSales.handleQuickShopSubmit(event)" class="p-6 space-y-3.5">
            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Salesman Name *</label>
              <input type="text" id="qs-name" required placeholder="e.g. Tariq Mehmood, Ali Khan..."
                     class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-400">
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Phone Number *</label>
                <input type="text" id="qs-phone" required placeholder="0300-1234567"
                       class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-400 font-mono">
              </div>
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Opening Khata Balance</label>
                <input type="number" step="any" min="0" id="qs-balance" value="" placeholder="0"
                       class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-400 tabular-nums">
              </div>
            </div>
            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Address</label>
              <input type="text" id="qs-address" placeholder="e.g. Main GT Road, Hasan Abdal..."
                     class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-400">
            </div>
            <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onclick="ShopSales.closeShopModal()" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" class="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black shadow-md cursor-pointer">Save Salesman</button>
            </div>
          </form>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons({ root: modalEl });
  },

  openQuickEditShopModal(shopId = null) {
    const id = shopId || this.selectedShopId;
    const shop = (this.shops || []).find(s => s.id === Number(id));
    if (!shop) {
      app.showToast('Please select a salesman to edit', 'info');
      return;
    }

    const modalEl = document.getElementById('shop-quick-modal-container');
    if (!modalEl) return;

    modalEl.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1200] p-4" onclick="if(event.target===this) ShopSales.closeShopModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
          <div class="px-6 py-4 bg-slate-50/90 border-b border-slate-200/80 flex justify-between items-center">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80 flex items-center justify-center font-black shadow-2xs shrink-0">
                <i data-lucide="user-check" class="w-4.5 h-4.5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900 tracking-tight leading-snug">Edit Salesman Profile</h3>
                <p class="text-[11px] font-semibold text-slate-400 leading-none mt-0.5">Stage 5 • Update salesman name, contact &amp; area</p>
              </div>
            </div>
            <button type="button" onclick="ShopSales.closeShopModal()" class="modal-close-btn" title="Close (Esc)">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>
          <form onsubmit="ShopSales.handleQuickShopSubmit(event)" class="p-6 space-y-3.5">
            <input type="hidden" id="qs-id" value="${shop.id}">
            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Salesman Full Name *</label>
              <input type="text" id="qs-name" required value="${shop.name || ''}" placeholder="e.g. Counter Walk-in Customer, Tariq Mehmood..."
                     class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-400">
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Phone Number *</label>
                <input type="text" id="qs-phone" required value="${shop.phone || ''}" placeholder="0300-1234567"
                       class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-400 font-mono">
              </div>
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Sub-label / Owner</label>
                <input type="text" id="qs-owner" value="${shop.owner_name || ''}" placeholder="e.g. Cash Walk-in"
                       class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-400">
              </div>
            </div>
            <div>
              <label class="block text-[11px] font-black uppercase text-slate-500 mb-1">Address / Area</label>
              <input type="text" id="qs-address" value="${shop.address || shop.city || ''}" placeholder="e.g. Main GT Road, Hasan Abdal..."
                     class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-400">
            </div>
            <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onclick="ShopSales.closeShopModal()" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" class="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black shadow-md cursor-pointer">Update Salesman</button>
            </div>
          </form>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons({ root: modalEl });
  },

  closeShopModal() {
    const modalEl = document.getElementById('shop-quick-modal-container');
    if (modalEl) modalEl.innerHTML = '';
  },

  async handleQuickShopSubmit(e) {
    e.preventDefault();
    const idInput = document.getElementById('qs-id');
    const isEdit = Boolean(idInput && idInput.value);
    const balanceInput = document.getElementById('qs-balance');
    const balanceVal = balanceInput ? (Number(balanceInput.value) || 0) : undefined;
    
    const nameVal = document.getElementById('qs-name').value.trim();
    if (!nameVal) {
      return app.showAlert({ title: 'Salesman Name Required', message: 'Please enter a salesman name.' });
    }

    const editId = isEdit ? Number(idInput.value) : null;
    const dup = (this.shops || []).find(s => (!editId || s.id !== editId) && s.name.trim().toLowerCase() === nameVal.toLowerCase());
    if (dup) {
      return app.showAlert({ title: 'Duplicate Salesman', message: `A salesman with the name "<b>${nameVal}</b>" already exists.<br><br>Duplicate salesman names are not allowed.` });
    }

    const data = {
      name: nameVal,
      owner_name: (document.getElementById('qs-owner')?.value || '').trim(),
      phone: document.getElementById('qs-phone').value.trim(),
      address: document.getElementById('qs-address').value.trim()
    };

    if (isEdit) {
      data.id = Number(idInput.value);
    } else {
      data.amount = balanceVal || 0;
      data.opening_balance = balanceVal || 0;
    }

    try {
      const res = await window.api.saveShop(data);
      const savedId = (res && typeof res === 'object' && res.id) ? res.id : (typeof res === 'number' ? res : (data.id || (res && res.success ? res.id : null)));
      
      if (savedId) {
        this.closeShopModal();
        app.showToast(isEdit ? 'Salesman updated successfully!' : 'Salesman added successfully!', 'success');
        this.shops = await window.api.getShops() || [];
        this.selectedShopId = Number(savedId);
        this.renderUI();
      } else {
        app.showAlert({ title: 'Error', message: (res && res.error) || 'Failed to save salesman.' });
      }
    } catch (err) {
      console.error('Error saving salesman:', err);
      app.showAlert({ title: 'Error', message: err.message || 'Failed to save salesman.' });
    }
  },

  openQuickLoadCarModal(preselectCartonId = null) {
    const activeCar = this.cars.find(c => c.id === this.selectedCarId) || this.cars[0];
    if (!activeCar) {
      app.showAlert({ title: 'No Vehicle', message: 'Please create or select a delivery vehicle first.' });
      return;
    }
    this.selectedCarId = activeCar.id;

    const dropdown = document.getElementById('ss-search-dropdown');
    if (dropdown) dropdown.classList.add('hidden');

    this._quickLoadCartons = {};
    if (preselectCartonId) {
      const carton = (this.cartons || []).find(c => c.id === preselectCartonId);
      const whStock = carton ? (carton.factory_carton_stock || 0) : 0;
      this._quickLoadCartons[preselectCartonId] = Math.min(1, Math.max(1, whStock));
    }
    this._quickLoadAutoAdd = true;
    this._quickLoadSearch = '';

    let modalEl = document.getElementById('car-load-quick-modal-container');
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = 'car-load-quick-modal-container';
      document.body.appendChild(modalEl);
    }

    this.renderQuickLoadModalContent();
    if (preselectCartonId) {
      setTimeout(() => {
        const inp = document.getElementById(`ql-qty-${preselectCartonId}`);
        if (inp) {
          inp.focus();
          inp.select();
        }
      }, 50);
    }
  },

  closeQuickLoadModal() {
    const modalEl = document.getElementById('car-load-quick-modal-container');
    if (modalEl) modalEl.innerHTML = '';
    this._quickLoadCartons = {};
  },

  onQuickLoadSearch(val) {
    this._quickLoadSearch = (val || '').toLowerCase();
    this.renderQuickLoadModalContent();
    const sInput = document.getElementById('ql-search-inp');
    if (sInput) {
      sInput.value = val;
      sInput.focus();
    }
  },

  stepQuickLoadQty(cartonId, maxWh, delta) {
    const cur = Number(this._quickLoadCartons[cartonId] || 0);
    let next = cur + delta;
    if (next < 0) next = 0;
    if (next > maxWh) next = maxWh;
    this._quickLoadCartons[cartonId] = next;
    const input = document.getElementById(`ql-qty-${cartonId}`);
    if (input) input.value = next;
    this.updateQuickLoadSummary();
  },

  setQuickLoadQty(cartonId, maxWh, val) {
    let num = parseInt(val) || 0;
    if (num < 0) num = 0;
    if (num > maxWh) num = maxWh;
    this._quickLoadCartons[cartonId] = num;
    const input = document.getElementById(`ql-qty-${cartonId}`);
    if (input && input.value !== String(num)) input.value = num;
    this.updateQuickLoadSummary();
  },

  updateQuickLoadSummary() {
    let totalCartons = 0;
    let totalValue = 0;
    (this.cartons || []).forEach(c => {
      const q = Number(this._quickLoadCartons[c.id]) || 0;
      if (q > 0) {
        totalCartons += q;
        totalValue += q * (c.carton_sale_price || 0);
      }
    });

    const ctnsEl = document.getElementById('ql-summary-cartons');
    const valEl = document.getElementById('ql-summary-value');
    const submitBtn = document.getElementById('ql-submit-btn');

    if (ctnsEl) ctnsEl.textContent = `${totalCartons} cartons`;
    if (valEl) valEl.textContent = `Rs. ${Math.round(totalValue).toLocaleString()}`;
    if (submitBtn) {
      submitBtn.disabled = totalCartons === 0;
      if (totalCartons === 0) {
        submitBtn.classList.add('opacity-50', 'cursor-not-allowed');
      } else {
        submitBtn.classList.remove('opacity-50', 'cursor-not-allowed');
      }
    }
  },

  renderQuickLoadModalContent() {
    const modalEl = document.getElementById('car-load-quick-modal-container');
    if (!modalEl) return;

    const activeCar = this.cars.find(c => c.id === this.selectedCarId) || this.cars[0];
    if (!activeCar) return;

    let filteredCartons = [...(this.cartons || [])];
    if (this._quickLoadSearch) {
      const q = this._quickLoadSearch;
      filteredCartons = filteredCartons.filter(c =>
        (c.carton_name || '').toLowerCase().includes(q) ||
        (c.barcode || '').toLowerCase().includes(q)
      );
    }

    let totalCartons = 0;
    let totalValue = 0;
    (this.cartons || []).forEach(c => {
      const q = Number(this._quickLoadCartons[c.id]) || 0;
      if (q > 0) {
        totalCartons += q;
        totalValue += q * (c.carton_sale_price || 0);
      }
    });

    modalEl.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1200] p-4" onclick="if(event.target===this) ShopSales.closeQuickLoadModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
          
          <!-- Header -->
          <div class="px-6 py-4 bg-slate-50/90 border-b border-slate-200/80 flex justify-between items-center shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/80 flex items-center justify-center font-black shadow-2xs shrink-0">
                <i data-lucide="package-plus" class="w-4.5 h-4.5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900 tracking-tight leading-snug">Load Items into Vehicle for Sale</h3>
                <p class="text-xs text-slate-500 mt-0.5">
                  Vehicle: <b class="text-blue-700 font-mono">${activeCar.car_number}</b> (${activeCar.driver_name}) • Transferred from Factory Stock
                </p>
              </div>
            </div>
            <button type="button" onclick="ShopSales.closeQuickLoadModal()" class="modal-close-btn" title="Close (Esc)">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>

          <!-- Search & Filter Bar -->
          <div class="p-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2 shrink-0">
            <div class="relative flex-1">
              <i data-lucide="search" class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"></i>
              <input type="text" id="ql-search-inp" value="${this._quickLoadSearch || ''}" oninput="ShopSales.onQuickLoadSearch(this.value)" placeholder="Filter carton products..."
                     class="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500">
            </div>
            <span class="text-xs text-slate-500 font-bold px-2 shrink-0">${filteredCartons.length} products</span>
          </div>

          <!-- Items Table -->
          <div class="p-4 overflow-y-auto flex-1 custom-scrollbar">
            <table class="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
              <thead class="bg-slate-100 text-[11px] font-black uppercase text-slate-600 border-b border-slate-200">
                <tr>
                  <th class="py-2.5 px-3">Carton Product</th>
                  <th class="py-2.5 px-3 text-center">In Car</th>
                  <th class="py-2.5 px-3 text-center">Factory Stock</th>
                  <th class="py-2.5 px-3 text-right">Sale Price</th>
                  <th class="py-2.5 px-3 text-center w-40">Cartons to Load</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${filteredCartons.map(c => {
                  const inCar = this.getItemStock(c.id);
                  const whStock = c.factory_carton_stock || 0;
                  const loadQty = this._quickLoadCartons[c.id] || 0;
                  const isOutOfWarehouse = whStock <= 0;

                  return `
                    <tr class="hover:bg-slate-50/80 transition-colors ${loadQty > 0 ? 'bg-blue-50/60' : ''}">
                      <td class="py-2 px-3">
                        <div class="flex items-center gap-1.5">
                          <span class="font-bold text-slate-900">${c.carton_name}</span>
                          <span class="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider shrink-0 ${c.package_type === 'shoper' ? 'bg-sky-100 text-sky-800 border border-sky-300' : 'bg-purple-100 text-purple-800 border border-purple-300'}">${c.package_type === 'shoper' ? 'SHOPER' : 'CARTON'}</span>
                        </div>
                        <div class="text-[10px] text-slate-500 font-mono mt-0.5">
                          ${c.barcode ? `#${c.barcode} • ` : ''}${c.pieces_per_carton} pcs/${c.package_type === 'shoper' ? 'shoper' : 'carton'}
                        </div>
                      </td>
                      <td class="py-2 px-3 text-center font-bold tabular-nums">
                        <span class="px-2 py-0.5 rounded-full text-[11px] ${inCar > 0 ? 'bg-blue-100 text-blue-800 font-black' : 'text-slate-400'}">
                          ${inCar} ${c.package_type === 'shoper' ? 'shopers' : 'ctns'}
                        </span>
                      </td>
                      <td class="py-2 px-3 text-center font-bold tabular-nums">
                        <span class="px-2 py-0.5 rounded-full text-[11px] ${whStock > 0 ? 'bg-purple-100 text-purple-800 font-black' : 'bg-rose-50 text-rose-500 font-bold'}">
                          ${whStock} ${c.package_type === 'shoper' ? 'shopers' : 'ctns'}
                        </span>
                      </td>
                      <td class="py-2 px-3 text-right font-black tabular-nums text-slate-800">
                        Rs. ${c.carton_sale_price || 0}
                      </td>
                      <td class="py-2 px-3 text-center">
                        ${isOutOfWarehouse ? `
                          <span class="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-1 rounded-md">Out of Stock</span>
                        ` : `
                          <div class="inline-flex items-center gap-1">
                            <button type="button" onclick="ShopSales.stepQuickLoadQty(${c.id}, ${whStock}, -1)" class="w-6 h-6 rounded-md bg-slate-200 hover:bg-slate-300 text-slate-700 font-black text-xs flex items-center justify-center cursor-pointer active:scale-95 transition-all">-</button>
                            <input type="number" id="ql-qty-${c.id}" min="0" max="${whStock}" value="${loadQty}"
                                   oninput="ShopSales.setQuickLoadQty(${c.id}, ${whStock}, this.value)"
                                   class="w-14 text-center py-1 bg-white border border-slate-300 rounded-md text-xs font-black text-slate-900 outline-none focus:border-blue-500 tabular-nums">
                            <button type="button" onclick="ShopSales.stepQuickLoadQty(${c.id}, ${whStock}, 1)" class="w-6 h-6 rounded-md bg-blue-100 hover:bg-blue-200 text-blue-700 font-black text-xs flex items-center justify-center cursor-pointer active:scale-95 transition-all">+</button>
                          </div>
                        `}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <!-- Footer -->
          <div class="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-4 shrink-0 flex-wrap">
            <div class="flex items-center gap-3">
              <label class="inline-flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" id="ql-auto-add-check" ${this._quickLoadAutoAdd ? 'checked' : ''} onchange="ShopSales._quickLoadAutoAdd = this.checked" class="w-4 h-4 rounded text-blue-600 accent-blue-600">
                <span class="text-xs font-bold text-slate-700">Add loaded items to current sale bill</span>
              </label>
            </div>
            <div class="flex items-center gap-3">
              <div class="text-right">
                <div id="ql-summary-cartons" class="text-xs font-black text-blue-700 tabular-nums">${totalCartons} cartons</div>
                <div id="ql-summary-value" class="text-[10px] font-bold text-slate-500 tabular-nums">Rs. ${Math.round(totalValue).toLocaleString()}</div>
              </div>
              <button type="button" onclick="ShopSales.closeQuickLoadModal()" class="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-all">Cancel</button>
              <button type="button" id="ql-submit-btn" onclick="ShopSales.submitQuickLoadModal()" ${totalCartons === 0 ? 'disabled' : ''}
                      class="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-black text-xs rounded-xl shadow-md cursor-pointer transition-all flex items-center gap-1.5 ${totalCartons === 0 ? 'opacity-50 cursor-not-allowed' : 'active:scale-95'}">
                <i data-lucide="check" class="w-4 h-4"></i> Confirm & Load into Car
              </button>
            </div>
          </div>

        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons({ root: modalEl });
  },

  async submitQuickLoadModal() {
    const activeCar = this.cars.find(c => c.id === this.selectedCarId);
    if (!activeCar) return;

    const itemsToLoad = Object.entries(this._quickLoadCartons || {})
      .map(([cId, qty]) => ({ carton_id: Number(cId), cartons_to_load: Number(qty) }))
      .filter(x => x.cartons_to_load > 0);

    if (itemsToLoad.length === 0) {
      app.showToast('Please specify at least 1 carton to load.', 'warning');
      return;
    }

    const totalCtns = itemsToLoad.reduce((sum, it) => sum + it.cartons_to_load, 0);

    app.showLoading?.();
    try {
      const res = await window.api.loadCarStock({
        car_id: activeCar.id,
        date: (window.app && typeof app.getTodayDate === 'function') ? app.getTodayDate() : (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })(),
        items: itemsToLoad
      });

      if (res && res.success) {
        app.playBeep('success');
        app.showToast(`Loaded +${totalCtns} cartons into ${activeCar.car_number}!`, 'success');

        // Reload data from DB
        this.cars = await window.api.getCars() || [];
        this.cartons = await window.api.getPackedCartons() || [];
        this.carInventory = await window.api.getCarInventory(activeCar.id) || [];

        // If auto add to bill is checked:
        if (this._quickLoadAutoAdd) {
          itemsToLoad.forEach(loaded => {
            const carton = this.cartons.find(c => c.id === loaded.carton_id);
            if (!carton) return;
            const existingIdx = this.items.findIndex(i => i.carton_id === carton.id);
            if (existingIdx !== -1) {
              this.items[existingIdx].quantity += loaded.cartons_to_load;
              this.items[existingIdx].delivered_cartons = this.items[existingIdx].quantity;
              this.items[existingIdx].ordered_cartons = this.items[existingIdx].quantity;
              this.updateLineTotal(existingIdx);
            } else {
              this.items.push({
                carton_id: carton.id,
                carton_name: carton.carton_name,
                barcode: carton.barcode || '',
                pieces_per_carton: carton.pieces_per_carton || 20,
                quantity: loaded.cartons_to_load,
                ordered_cartons: loaded.cartons_to_load,
                delivered_cartons: loaded.cartons_to_load,
                carton_price: carton.carton_sale_price || 0,
                discount: '',
                discountType: 'flat',
                line_total: (loaded.cartons_to_load) * (carton.carton_sale_price || 0)
              });
            }
          });
          this.updateFinancialSummary();
        }

        this.closeQuickLoadModal();
        this.renderUI();
      } else {
        app.showAlert({ title: 'Loading Error', message: res.error || 'Failed to load cartons into car.' });
      }
    } finally {
      app.hideLoading?.();
    }
  },

  openRemainingCarStockModal(remainingItems, activeCar, onProceed) {
    const existing = document.getElementById('ss-remaining-car-modal');
    if (existing) existing.remove();

    this._remainingCarItems = remainingItems.map(it => ({
      ...it,
      destination: 'car',
      qty: it.remain
    }));
    this._remainingCarOnProceed = onProceed;

    const modal = document.createElement('div');
    modal.id = 'ss-remaining-car-modal';
    modal.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1300] p-4';
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

    const carLabel = activeCar ? `${activeCar.car_number} (${activeCar.driver_name})` : 'Selected Vehicle';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[88vh]" onclick="event.stopPropagation()">
        <div class="px-5 py-3.5 bg-gradient-to-r from-blue-950 via-slate-900 to-slate-900 text-white border-b border-blue-800/40 flex justify-between items-center shrink-0">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-blue-500/20 text-blue-300 border border-blue-400/30 flex items-center justify-center shrink-0">
              <i data-lucide="truck" class="w-4.5 h-4.5"></i>
            </div>
            <div>
              <h3 class="text-sm font-black text-white tracking-tight">Remaining Stock in Vehicle</h3>
              <p class="text-[11px] text-slate-300 font-medium">${carLabel} still has remaining items after this sale.</p>
            </div>
          </div>
          <button type="button" onclick="document.getElementById('ss-remaining-car-modal')?.remove()" class="modal-close-btn" title="Close">
            <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
          </button>
        </div>

        <div class="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2 shrink-0">
          <span class="text-xs font-bold text-slate-600">Choose what to do with remaining cartons/shopers:</span>
          <div class="flex items-center gap-2">
            <button type="button" onclick="ShopSales.setAllRemainingDest('car')"
                    class="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg text-[11px] font-black cursor-pointer">
              All Stay in Car
            </button>
            <button type="button" onclick="ShopSales.setAllRemainingDest('stock')"
                    class="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-black cursor-pointer">
              All Return to Stock
            </button>
          </div>
        </div>

        <div class="flex-1 overflow-y-auto custom-scrollbar p-4">
          <table class="w-full text-left text-xs border-collapse border border-slate-200 rounded-xl overflow-hidden">
            <thead class="bg-slate-100 text-[10px] font-black uppercase text-slate-600 border-b border-slate-200">
              <tr>
                <th class="py-2 px-3 border-r border-slate-200">Item</th>
                <th class="py-2 px-2.5 text-center border-r border-slate-200">In Car</th>
                <th class="py-2 px-2.5 text-center border-r border-slate-200">Sold</th>
                <th class="py-2 px-2.5 text-center border-r border-slate-200">Remaining</th>
                <th class="py-2 px-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${this._remainingCarItems.map((it, idx) => {
                const unitAbbr = it.package_type === 'shoper' ? 'shopers' : 'ctns';
                return `
                  <tr class="hover:bg-slate-50">
                    <td class="py-2 px-3 font-black text-slate-900 border-r border-slate-200">${it.carton_name}</td>
                    <td class="py-2 px-2.5 text-center text-slate-600 font-bold border-r border-slate-200">${it.loaded} ${unitAbbr}</td>
                    <td class="py-2 px-2.5 text-center text-blue-700 font-bold border-r border-slate-200">${it.sold} ${unitAbbr}</td>
                    <td class="py-2 px-2.5 text-center font-black text-amber-700 border-r border-slate-200">${it.remain} ${unitAbbr}</td>
                    <td class="py-2 px-3 text-center">
                      <div class="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 gap-0.5">
                        <button type="button" id="rem-btn-car-${idx}" onclick="ShopSales.setRemainingItemDest(${idx}, 'car')"
                                class="px-2 py-1 rounded-md text-[10.5px] font-black transition-all cursor-pointer bg-blue-600 text-white shadow-2xs">
                          Stay in Car
                        </button>
                        <button type="button" id="rem-btn-stock-${idx}" onclick="ShopSales.setRemainingItemDest(${idx}, 'stock')"
                                class="px-2 py-1 rounded-md text-[10.5px] font-bold transition-all cursor-pointer text-slate-600 hover:text-slate-900">
                          Return to Stock
                        </button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
          <button type="button" onclick="document.getElementById('ss-remaining-car-modal')?.remove()"
                  class="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold cursor-pointer">
            Cancel
          </button>
          <button type="button" onclick="ShopSales.confirmRemainingCarChoices()"
                  class="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black shadow-md cursor-pointer flex items-center gap-1.5">
            <i data-lucide="arrow-right" class="w-4 h-4"></i>
            <span>Continue to Invoice Preview</span>
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    if (window.lucide) lucide.createIcons({ root: modal });
  },

  setRemainingItemDest(idx, dest) {
    if (!this._remainingCarItems || !this._remainingCarItems[idx]) return;
    this._remainingCarItems[idx].destination = dest;
    const carBtn = document.getElementById(`rem-btn-car-${idx}`);
    const stockBtn = document.getElementById(`rem-btn-stock-${idx}`);
    if (carBtn && stockBtn) {
      if (dest === 'car') {
        carBtn.className = 'px-2 py-1 rounded-md text-[10.5px] font-black transition-all cursor-pointer bg-blue-600 text-white shadow-2xs';
        stockBtn.className = 'px-2 py-1 rounded-md text-[10.5px] font-bold transition-all cursor-pointer text-slate-600 hover:text-slate-900';
      } else {
        carBtn.className = 'px-2 py-1 rounded-md text-[10.5px] font-bold transition-all cursor-pointer text-slate-600 hover:text-slate-900';
        stockBtn.className = 'px-2 py-1 rounded-md text-[10.5px] font-black transition-all cursor-pointer bg-emerald-600 text-white shadow-2xs';
      }
    }
  },

  setAllRemainingDest(dest) {
    if (!this._remainingCarItems) return;
    this._remainingCarItems.forEach((_, idx) => this.setRemainingItemDest(idx, dest));
  },

  confirmRemainingCarChoices() {
    const modal = document.getElementById('ss-remaining-car-modal');
    if (modal) modal.remove();
    const actions = this._remainingCarItems || [];
    const cb = this._remainingCarOnProceed;
    this._remainingCarItems = null;
    this._remainingCarOnProceed = null;
    if (typeof cb === 'function') cb(actions);
  },

  async submitSaleAndPrint() {
    if (!this.selectedShopId) {
      app.playBeep('warning');
      app.showAlert({
        title: 'Salesman Required',
        message: 'A <b>Salesman</b> must be selected before completing and printing this sale.<br><br>Please select a salesman from the top-right search box.'
      });
      const shopInput = document.getElementById('ss-shop-search');
      if (shopInput) {
        shopInput.focus();
        this.openShopDropdown();
      }
      return;
    }

    const activeShop = this.shops.find(s => s.id === this.selectedShopId);
    if (!activeShop) {
      app.playBeep('warning');
      app.showAlert({
        title: 'Salesman Required',
        message: 'The selected salesman could not be found. Please choose a registered salesman from the list.'
      });
      const shopInput = document.getElementById('ss-shop-search');
      if (shopInput) {
        shopInput.focus();
        this.openShopDropdown();
      }
      return;
    }

    if (this.items.length === 0) {
      app.showAlert({ title: 'No Items', message: 'Please add at least one carton product to the delivery.' });
      return;
    }

    const activeCar = this.cars.find(c => c.id === this.selectedCarId);
    const shopName = activeShop.name;
    const notes = '';

    // Validate quantities against total available stock
    for (const it of this.items) {
      const q = Number(it.quantity) || 0;
      if (q <= 0) {
        app.showAlert({ title: 'Invalid Quantity', message: `Quantity for <b>${it.carton_name}</b> must be at least 1.` });
        return;
      }
      const stockInfo = this.getTotalCartonStock(it.carton_id);
      if (q > stockInfo.total) {
        app.showAlert({
          title: 'Stock Limit Exceeded',
          message: `Quantity for <b>${it.carton_name}</b> is ${q} ctns, but only <b>${stockInfo.total} ctns</b> are available in total (${stockInfo.carStock} in car + ${stockInfo.whStock} in factory warehouse freezer). Please adjust quantity to ${stockInfo.total} or less.`
        });
        return;
      }
    }

    const validItems = this.items.map(it => {
      const q = Math.max(1, Number(it.quantity || it.delivered_cartons) || 1);
      const price = Number(it.carton_price) || 0;
      const sub = q * price;
      let discAmt = 0;
      const discNum = parseFloat(it.discount) || 0;
      if (it.discountType === 'percent') {
        discAmt = (sub * discNum) / 100;
      } else {
        discAmt = discNum * q;
      }
      const lineTotal = it.line_total !== undefined ? Number(it.line_total) : Math.max(0, sub - discAmt);
      return {
        ...it,
        quantity: q,
        delivered_cartons: q,
        ordered_cartons: q,
        returned_cartons: 0,
        return_destination: 'car',
        discount: it.discount || '',
        discountType: it.discountType || 'flat',
        line_total: lineTotal
      };
    });

    if (validItems.length === 0) {
      app.showAlert({ title: 'Zero Quantities', message: 'Sold cartons must be greater than zero.' });
      return;
    }

    const seenCartonIds = new Set();
    let subtotal = 0;
    for (const it of validItems) {
      if (seenCartonIds.has(it.carton_id)) {
        app.showAlert({ title: 'Duplicate Item', message: 'The same carton product cannot be selected multiple times in one sale.' });
        return;
      }
      seenCartonIds.add(it.carton_id);
      subtotal += (Number(it.line_total) || 0);
    }

    const deductionAmount = this.calculateDeduction(subtotal);
    const netTotal = Math.max(0, subtotal - deductionAmount);
    const discount = this.getCalculatedDiscount(netTotal);
    const netBillTotal = Math.max(0, netTotal - discount);
    if (this.receivedAmount > netBillTotal) {
      app.showAlert({
        title: 'Amount Exceeds Bill',
        message: `Received amount (Rs. ${this.receivedAmount.toLocaleString()}) cannot be more than the net bill total (Rs. ${Math.round(netBillTotal).toLocaleString()}).`
      });
      return;
    }

    const previousBalance = activeShop ? Number(activeShop.amount || 0) : 0;
    const date = (window.app && typeof app.getTodayDate === 'function') ? app.getTodayDate() : (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
    const isEditing = Boolean(this.editingDeliveryId);
    let invoiceNo = isEditing ? this.editingInvoiceNo : null;
    if (!invoiceNo) {
      if (window.api && window.api.getNextDeliveryInvoiceNo) {
        try {
          invoiceNo = await window.api.getNextDeliveryInvoiceNo();
        } catch (err) {
          console.warn('getNextDeliveryInvoiceNo failed', err);
        }
      }
      if (!invoiceNo) {
        let maxNum = 0;
        (this.deliveries || []).forEach(d => {
          const m = String(d.invoice_no || '').match(/(\d+)$/);
          const num = m ? parseInt(m[1], 10) : parseInt(d.invoice_no, 10);
          if (!isNaN(num) && num > maxNum) maxNum = num;
          if (d.id && d.id > maxNum) maxNum = d.id;
        });
        invoiceNo = `INV-${maxNum + 1}`;
      }
    }

    const payload = {
      id: isEditing ? this.editingDeliveryId : undefined,
      invoice_no: invoiceNo,
      shop_id: this.selectedShopId || null,
      shop_name: shopName,
      shop_phone: activeShop?.phone || '',
      shop_address: activeShop?.address || '',
      car_id: this.selectedCarId,
      discount: this.discount,
      discount_type: this.discountType || 'amount',
      discount_value: this.discountValue || 0,
      deduction_type: this.deductionType || 'commission',
      deduction_rate_type: this.deductionRateType || 'percent',
      deduction_value: this.deductionValue || 0,
      deduction_amount: deductionAmount,
      received_amount: this.receivedAmount,
      payment_method: this.getFormattedPaymentMethod(),
      notes,
      items: validItems
    };

    const proceedToPreview = (remainingActions = []) => {
      const returnedToStock = remainingActions.filter(a => a.destination === 'stock' && a.qty > 0);
      const stayedInCar = remainingActions.filter(a => a.destination === 'car' && a.qty > 0);

      const draftDelivery = {
        invoice_no: invoiceNo,
        date,
        created_at: new Date().toISOString(),
        car_number: activeCar ? activeCar.car_number : 'Direct Warehouse',
        driver_name: activeCar ? activeCar.driver_name : 'N/A',
        shop_name: shopName,
        shop_phone: activeShop?.phone || 'Walk-in',
        shop_address: activeShop?.address || 'Hasan Abdal',
        payment_method: this.getFormattedPaymentMethod(),
        notes,
        subtotal,
        discount: this.discount,
        discount_type: this.discountType || 'amount',
        discount_value: this.discountValue || 0,
        deduction_type: this.deductionType || 'commission',
        deduction_rate_type: this.deductionRateType || 'percent',
        deduction_value: this.deductionValue || 0,
        deduction_amount: deductionAmount,
        total_amount: netBillTotal,
        received_amount: this.receivedAmount,
        remaining_balance: Math.max(0, netBillTotal - (this.receivedAmount || 0)),
        previous_balance: previousBalance,
        remaining_car_returned: returnedToStock,
        remaining_car_stayed: stayedInCar,
        items: validItems.map(it => ({
          ...it,
          returned_cartons: 0,
          pieces_per_carton: it.pieces_per_carton || 1
        }))
      };

      const previewHtml = this.generateA5InvoiceHtml(draftDelivery);

      app.showA5Preview(previewHtml, isEditing ? `Confirm Updated Invoice - ${invoiceNo}` : `Confirm Delivery Invoice - ${invoiceNo}`, {
        confirmText: isEditing ? 'Update & Print Invoice' : 'Save & Print Invoice',
        subtitle: isEditing ? 'CONFIRM UPDATED INVOICE DETAILS BEFORE SAVING (A5 FORMAT)' : 'CONFIRM INVOICE DETAILS BEFORE FINAL RECORDING (A5 FORMAT)',
        onConfirm: async () => {
          let res;
          if (isEditing) {
            res = await window.api.updateShopDelivery(this.editingDeliveryId, payload);
          } else {
            res = await window.api.saveShopDelivery(payload);
          }
          if (res && res.success) {
            if (!isEditing && this.selectedCarId && returnedToStock.length > 0 && window.api && window.api.unloadCarStock) {
              for (const ret of returnedToStock) {
                try {
                  await window.api.unloadCarStock({
                    car_id: this.selectedCarId,
                    carton_id: ret.carton_id,
                    cartons_to_unload: ret.qty,
                    date
                  });
                } catch (unloadErr) {
                  console.warn('Error returning remaining car stock:', unloadErr);
                }
              }
            }

            app.playBeep('success');
            app.showToast(isEditing ? `Delivery Invoice ${invoiceNo} updated successfully!` : `Delivery Invoice ${res.invoice_no} saved successfully!`, 'success');
            const savedId = isEditing ? this.editingDeliveryId : res.id;
            if (!isEditing && savedId && (returnedToStock.length > 0 || stayedInCar.length > 0)) {
              try {
                localStorage.setItem(`delivery_car_remain_${savedId}`, JSON.stringify({
                  remaining_car_returned: returnedToStock,
                  remaining_car_stayed: stayedInCar
                }));
              } catch (e) {}
            }
            const savedDelivery = await window.api.getShopDelivery(savedId);
            const finalDeliveryObj = savedDelivery
              ? { ...savedDelivery, remaining_car_returned: returnedToStock, remaining_car_stayed: stayedInCar }
              : { ...draftDelivery, invoice_no: isEditing ? invoiceNo : res.invoice_no };
            const finalHtml = this.generateA5InvoiceHtml(finalDeliveryObj);
            await app.printA5Document(finalHtml, `Delivery Invoice - ${isEditing ? invoiceNo : res.invoice_no}`);
            
            if (isEditing) {
              this.editingDeliveryId = null;
              this.editingInvoiceNo = null;
              this.originalDeliveryItems = {};
              this.resetForm();
              if (window.Proposals && typeof Proposals.loadData === 'function') {
                Proposals.loadData();
              }
              if (window.Customers && typeof Customers.loadData === 'function') {
                Customers.loadData();
              }
              if (window.Dashboard && typeof Dashboard.loadStats === 'function') {
                Dashboard.loadStats();
              }
              app.navigate('proposals');
            } else {
              this.resetForm();
              await this.loadData();
            }
          } else {
            app.showAlert({ title: isEditing ? 'Error Updating Sale' : 'Error Saving Sale', message: res?.error || (isEditing ? 'Failed to update delivery.' : 'Failed to record delivery.') });
          }
        },
        onDiscard: () => {
          app.showToast(isEditing ? 'Changes not saved. You can continue editing.' : 'Delivery invoice not saved. You can continue editing.', 'info');
        }
      });
    };

    if (!isEditing && this.selectedCarId && Array.isArray(this.carInventory) && this.carInventory.length > 0) {
      const remainingCarItems = this.carInventory
        .filter(it => (Number(it.cartons_loaded) || 0) > 0)
        .map(it => {
          const soldItem = validItems.find(v => v.carton_id === it.carton_id);
          const soldQty = soldItem ? (Number(soldItem.quantity) || 0) : 0;
          const remainQty = Math.max(0, (Number(it.cartons_loaded) || 0) - soldQty);
          return {
            carton_id: it.carton_id,
            carton_name: it.carton_name,
            package_type: it.package_type || 'carton',
            loaded: Number(it.cartons_loaded) || 0,
            sold: soldQty,
            remain: remainQty
          };
        })
        .filter(it => it.remain > 0);

      if (remainingCarItems.length > 0) {
        this.openRemainingCarStockModal(remainingCarItems, activeCar, proceedToPreview);
        return;
      }
    }

    proceedToPreview([]);
  },

  async printDeliveryInvoice(deliveryId) {
    return this.printA5Invoice(deliveryId);
  },

  generateA5InvoiceHtml(delivery) {
    if (!delivery) return '';
    if (!delivery.remaining_car_returned && !delivery.remaining_car_stayed && delivery.id) {
      try {
        const cached = localStorage.getItem(`delivery_car_remain_${delivery.id}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          delivery = {
            ...delivery,
            remaining_car_returned: parsed.remaining_car_returned || [],
            remaining_car_stayed: parsed.remaining_car_stayed || []
          };
        }
      } catch (e) {}
    }
    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const phone = settings.phone || '0315-6795995';
    const address = settings.address || 'Hasan Abdal';
    const tagline = settings.tagline || 'Delicious Superstar Foods & Ice Cream Products';

    const items = delivery.items || [];
    const totalDelivered = items.reduce((sum, it) => {
      const gross = Number(it.delivered_cartons || it.ordered_cartons) || 0;
      const ret = Number(it.returned_cartons) || 0;
      return sum + Math.max(0, gross - ret);
    }, 0);
    const totalReturned = items.reduce((sum, it) => sum + (Number(it.returned_cartons) || 0), 0);

    return `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 4px 6px 0 6px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000; background: #fff; box-sizing: border-box; line-height: 1.35; font-size: 9.5px;">
        
        <!-- Factory Header -->
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 8px;">
          <h1 style="font-size: 17px; font-weight: 800; text-transform: uppercase; margin: 0; letter-spacing: 0.5px; color: #000;">${company}</h1>
          <p style="font-size: 9.5px; color: #000; margin: 2px 0 0 0; font-weight: 600;">${tagline}</p>
          <p style="font-size: 9px; color: #000; margin: 2px 0 0 0; font-weight: 500;">${address} • Phone: ${phone}</p>
        </div>

        <!-- Document Title -->
        <div style="text-align: center; margin: 4px 0 8px 0;">
          <span style="display: inline-block; padding: 3px 14px; background: #fff; border: 1.5px solid #000; border-radius: 9999px; font-size: 10.5px; font-weight: 800; color: #000; letter-spacing: 0.8px; text-transform: uppercase;">
            DELIVERY INVOICE &amp; BILL
          </span>
        </div>

        <!-- Invoice Details Meta Grid -->
        <div class="a5-meta-box" style="display: flex; justify-content: space-between; font-size: 10.5px; margin-bottom: 8px; border: 1.5px solid #000; padding: 7px 11px; background: #fff; color: #000; line-height: 1.55;">
          <div>
            <div><strong style="color: #000;">Invoice #:</strong> <span style="font-weight: 800; color: #000;">${delivery.invoice_no}</span></div>
            <div><strong style="color: #000;">Date &amp; Time:</strong> ${app.formatDateTime(delivery.date, delivery.created_at)}</div>
            <div><strong style="color: #000;">Vehicle:</strong> ${delivery.car_number || 'Direct Warehouse'}</div>
            <div><strong style="color: #000;">Driver / Salesman:</strong> ${delivery.driver_name || 'N/A'}</div>
          </div>
          <div style="text-align: right; line-height: 1.5;">
            <div><strong style="color: #000;">Salesman:</strong> <span style="font-weight: 800; color: #000;">${delivery.shop_name}</span></div>
            <div><strong style="color: #000;">Contact:</strong> ${delivery.shop_phone || 'Walk-in'}</div>
            <div><strong style="color: #000;">Area / Address:</strong> ${delivery.shop_address || 'Hasan Abdal'}</div>
            <div><strong style="color: #000;">Payment Mode:</strong> <span style="font-weight: 800; color: #000;">${delivery.payment_method || 'Cash'}</span></div>
          </div>
        </div>

        <!-- Itemized Table(s) -->
        ${(() => {
          const prevCarItems = [];
          const newAddedItems = [];

          items.forEach((it) => {
            const carMatch = Array.isArray(this.carInventory)
              ? this.carInventory.find(c => Number(c.carton_id) === Number(it.carton_id))
              : null;
            const carStock = Number(it.car_stock) || (carMatch ? (Number(carMatch.cartons_loaded) || 0) : 0);
            const orderedQty = Number(it.ordered_cartons || it.delivered_cartons) || 1;
            const retQty = Number(it.returned_cartons) || 0;
            const grossDeliv = Number(it.delivered_cartons || orderedQty) || 1;
            const netDeliv = Math.max(0, grossDeliv - retQty);
            const remRet = (delivery.remaining_car_returned || []).find(r => Number(r.carton_id) === Number(it.carton_id));
            const remStay = (delivery.remaining_car_stayed || []).find(r => Number(r.carton_id) === Number(it.carton_id));
            const remQty = (Number(remRet?.qty) || 0) + (Number(remStay?.qty) || 0);
            const displayRetQty = retQty + remQty;
            const displayOrderQty = netDeliv + displayRetQty;

            if (carStock > 0) {
              const prevQty = Math.min(carStock, displayOrderQty);
              const prevDeliv = Math.min(carStock, netDeliv);
              const prevTotal = Math.round((Number(it.line_total) || 0) * (netDeliv > 0 ? (prevDeliv / netDeliv) : 0));
              prevCarItems.push({
                ...it,
                _orderQty: prevQty,
                _retQty: displayRetQty,
                _delivQty: prevDeliv,
                _lineTotal: prevTotal,
                _remRet: remRet,
                _remStay: remStay,
                _rawRetQty: retQty
              });

              if (displayOrderQty > carStock) {
                const newQty = displayOrderQty - carStock;
                const newDeliv = Math.max(0, netDeliv - prevDeliv);
                const newTotal = Math.round((Number(it.line_total) || 0) - prevTotal);
                newAddedItems.push({
                  ...it,
                  _newQty: newQty,
                  _totalQty: displayOrderQty,
                  _retQty: 0,
                  _delivQty: netDeliv,
                  _lineTotal: newTotal,
                  _rawRetQty: 0
                });
              }
            } else {
              newAddedItems.push({
                ...it,
                _newQty: displayOrderQty,
                _totalQty: displayOrderQty,
                _retQty: displayRetQty,
                _delivQty: netDeliv,
                _lineTotal: Number(it.line_total) || 0,
                _remRet: remRet,
                _remStay: remStay,
                _rawRetQty: retQty
              });
            }
          });

          const renderRow = (it, idx, isNewTable) => {
            const isShoper = it.package_type === 'shoper' || (it.carton_name && it.carton_name.toLowerCase().includes('shoper'));
            const unitAbbr = isShoper ? 'shoper' : 'ctn';
            const unitsAbbr = isShoper ? 'shopers' : 'ctns';
            const discText = (() => {
              if (!it.discount || parseFloat(it.discount) === 0) return '—';
              if (it.discountType === 'percent') return `${it.discount}%`;
              return `Rs. ${it.discount}`;
            })();

            return `
              <tr>
                <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-size: 9px; color: #000;">${idx + 1}</td>
                <td style="border: 1px solid #000; padding: 4px 5px; font-size: 9.5px; color: #000;">
                  <span style="font-weight: 800; color: #000;">${it.carton_name}</span>
                  <span style="font-size: 7.5px; font-weight: 700; text-transform: uppercase; border: 1px solid #000; background: #fff; padding: 0.5px 3px; margin-left: 3px; color: #000;">${isShoper ? 'Shoper' : 'Carton'}</span>
                  ${it._rawRetQty > 0 ? `<span style="font-size: 9.5px; font-weight: 700; color: #000; display: block; margin-top: 1px;">(Ret: ${it._rawRetQty} ${unitsAbbr} ${it.return_destination === 'car' ? 'kept in car' : 'sent to stock'})</span>` : ''}
                  ${it._remRet ? `<span style="font-size: 9.5px; font-weight: 700; color: #000; display: block; margin-top: 1px;">(Remaining: ${it._remRet.qty} ${unitsAbbr} returned to stock)</span>` : ''}
                  ${it._remStay ? `<span style="font-size: 9.5px; font-weight: 700; color: #000; display: block; margin-top: 1px;">(Remaining: ${it._remStay.qty} ${unitsAbbr} stayed in car)</span>` : ''}
                </td>
                <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-size: 9px; color: #000;">${it.pieces_per_carton || 1} pcs/${unitAbbr}</td>
                ${isNewTable
                  ? `<td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-size: 9.5px; color: #000;">${it._newQty}</td>
                     <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-weight: 800; font-size: 9.5px; color: #000;">${it._totalQty}</td>`
                  : `<td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-size: 9.5px; color: #000;">${it._orderQty}</td>`
                }
                <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-weight: ${it._retQty > 0 ? '800' : '500'}; font-size: 9.5px; color: #000;">${it._retQty}</td>
                <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-weight: 700; font-size: 9.5px; color: #000;">${it._delivQty}</td>
                <td style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-size: 9.5px; color: #000;">Rs. ${it.carton_price}</td>
                <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-size: 9px; color: #000; font-weight: ${it.discount ? '700' : '400'};">${discText}</td>
                <td style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-weight: 800; font-size: 9.5px; color: #000;">Rs. ${Math.round(it._lineTotal).toLocaleString()}</td>
              </tr>
            `;
          };

          const extraRemainsHtml = (() => {
            const soldIds = new Set(items.map(x => Number(x.carton_id)));
            const extraRemains = [
              ...(delivery.remaining_car_returned || []).map(r => ({ ...r, _dest: 'stock' })),
              ...(delivery.remaining_car_stayed || []).map(r => ({ ...r, _dest: 'car' }))
            ].filter(r => !soldIds.has(Number(r.carton_id)) && (Number(r.qty) || 0) > 0);

            return extraRemains.map((r, eIdx) => {
              const cartonInfo = (this.cartons || []).find(c => Number(c.id) === Number(r.carton_id));
                const isShoper = r.package_type === 'shoper' || (cartonInfo && cartonInfo.package_type === 'shoper') || (r.carton_name && r.carton_name.toLowerCase().includes('shoper'));
                const unitAbbr = isShoper ? 'shoper' : 'ctn';
                const unitsAbbr = isShoper ? 'shopers' : 'ctns';
                const pcs = cartonInfo ? cartonInfo.pieces_per_carton : 1;
                const price = cartonInfo ? cartonInfo.carton_sale_price : 0;
                const statusLabel = r._dest === 'stock'
                  ? `(${r.qty} ${unitsAbbr} returned to stock)`
                  : `(${r.qty} ${unitsAbbr} stayed in car)`;

                return `
                  <tr>
                    <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-size: 9px; color: #000;">${items.length + eIdx + 1}</td>
                    <td style="border: 1px solid #000; padding: 4px 5px; font-size: 9.5px; color: #000;">
                      <span style="font-weight: 800; color: #000;">${r.carton_name}</span>
                      <span style="font-size: 7.5px; font-weight: 700; text-transform: uppercase; border: 1px solid #000; background: #fff; padding: 0.5px 3px; margin-left: 3px; color: #000;">${isShoper ? 'Shoper' : 'Carton'}</span>
                      <span style="font-size: 9.5px; font-weight: 700; color: #000; display: block; margin-top: 1px;">${statusLabel}</span>
                    </td>
                    <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-size: 9px; color: #000;">${pcs} pcs/${unitAbbr}</td>
                    <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-size: 9.5px; color: #000;">${r.loaded || r.qty}</td>
                    <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-weight: 800; font-size: 9.5px; color: #000;">${r.qty}</td>
                    <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-weight: 700; font-size: 9.5px; color: #000;">0</td>
                    <td style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-size: 9.5px; color: #000;">${price ? `Rs. ${price}` : '—'}</td>
                    <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-size: 9px; color: #000;">—</td>
                    <td style="border: 1px solid #000; padding: 4px 5px; text-align: right; font-weight: 800; font-size: 9.5px; color: #000;">Rs. 0</td>
                  </tr>
                `;
              }).join('');
          })();

          const buildTableHtml = (title, rows, isNewTable, extraRows = '') => `
            ${title ? `<div style="font-size: 8.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; margin-top: 4px; margin-bottom: 2px; color: #000;">${title}</div>` : ''}
            <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 9.5px; margin-top: 2px; margin-bottom: 6px; background: #fff;">
              <thead>
                <tr style="background: #fff; border-bottom: 1.5px solid #000;">
                  <th style="border: 1px solid #000; padding: 5px 4px; text-align: left; width: 20px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">#</th>
                  <th style="border: 1px solid #000; padding: 5px 5px; text-align: left; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Item Description / Flavor</th>
                  <th style="border: 1px solid #000; padding: 5px 4px; text-align: center; width: 52px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Pack</th>
                  ${isNewTable
                    ? `<th style="border: 1px solid #000; padding: 5px 4px; text-align: center; width: 32px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">New</th>
                       <th style="border: 1px solid #000; padding: 5px 4px; text-align: center; width: 34px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Total</th>`
                    : `<th style="border: 1px solid #000; padding: 5px 4px; text-align: center; width: 36px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Order</th>`
                  }
                  <th style="border: 1px solid #000; padding: 5px 4px; text-align: center; width: 32px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Ret.</th>
                  <th style="border: 1px solid #000; padding: 5px 4px; text-align: center; width: 36px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Deliv.</th>
                  <th style="border: 1px solid #000; padding: 5px 5px; text-align: right; width: 54px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Rate</th>
                  <th style="border: 1px solid #000; padding: 5px 4px; text-align: center; width: 52px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Discount</th>
                  <th style="border: 1px solid #000; padding: 5px 5px; text-align: right; width: 66px; font-weight: 800; font-size: 8px; text-transform: uppercase; color: #000;">Total</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map((it, idx) => renderRow(it, idx, isNewTable)).join('')}
                ${extraRows}
              </tbody>
            </table>
          `;

          if (prevCarItems.length > 0 && newAddedItems.length > 0) {
            return buildTableHtml('Previous Car Items', prevCarItems, false, extraRemainsHtml) +
                   buildTableHtml('New Added Items', newAddedItems, true);
          }
          if (prevCarItems.length > 0) {
            return buildTableHtml('Previous Car Items', prevCarItems, false, extraRemainsHtml);
          }
          return buildTableHtml('', newAddedItems, false, extraRemainsHtml);
        })()}

        <!-- Summary & Settlement Box (50 / 50) -->
        <div style="margin-top: 6px; display: flex; justify-content: space-between; gap: 8px;">
          <!-- Left: Return Note (50%) -->
          <div style="flex: 1; min-width: 0; border: 1.5px solid #000; padding: 6px 8px; font-size: 9.5px; color: #000; background: #fff; line-height: 1.45;">
            ${(() => {
              const delCtns = items.filter(it => (it.package_type || 'carton') !== 'shoper').reduce((sum, it) => {
                const gross = Number(it.delivered_cartons || it.ordered_cartons) || 0;
                const ret = Number(it.returned_cartons) || 0;
                return sum + Math.max(0, gross - ret);
              }, 0);
              const delShopers = items.filter(it => it.package_type === 'shoper').reduce((sum, it) => {
                const gross = Number(it.delivered_cartons || it.ordered_cartons) || 0;
                const ret = Number(it.returned_cartons) || 0;
                return sum + Math.max(0, gross - ret);
              }, 0);
              const totalNetDelivered = delCtns + delShopers;
              const breakdown = (delCtns > 0 && delShopers > 0)
                ? ` (${delCtns} Cartons, ${delShopers} Shopers)`
                : (delShopers > 0 ? ` (${delShopers} Shopers)` : ` (${delCtns} Cartons)`);
              return `<div><strong style="color: #000;">Packaging Delivered:</strong> <strong style="color: #000;">${totalNetDelivered} units${breakdown}</strong></div>`;
            })()}
            ${totalReturned > 0 ? `<div style="color: #000; font-weight: 700;">Returned: ${totalReturned} Units</div>` : ''}
            ${Array.isArray(delivery.remaining_car_returned) && delivery.remaining_car_returned.length > 0 ? `
              <div style="margin-top: 2px; font-size: 8.5px; color: #000;">
                <strong>Returned to Stock:</strong> ${delivery.remaining_car_returned.map(r => `${r.carton_name} (${r.qty} ${r.package_type === 'shoper' ? 'shopers' : 'ctns'})`).join(', ')}
              </div>
            ` : ''}
            ${Array.isArray(delivery.remaining_car_stayed) && delivery.remaining_car_stayed.length > 0 ? `
              <div style="margin-top: 2px; font-size: 8.5px; color: #000;">
                <strong>Stayed in Car:</strong> ${delivery.remaining_car_stayed.map(r => `${r.carton_name} (${r.qty} ${r.package_type === 'shoper' ? 'shopers' : 'ctns'})`).join(', ')}
              </div>
            ` : ''}
            ${delivery.notes ? `<div style="margin-top: 2px;"><strong>Notes:</strong> ${delivery.notes}</div>` : ''}
            <div style="margin-top: 4px; font-size: 8.5px; font-weight: 600; color: #000;">* Please inspect all cartons upon delivery. Cold chain maintenance is required.</div>
          </div>

          <!-- Right: Bill Financials (50%) -->
          <div style="flex: 1; min-width: 0; border: 1.5px solid #000; padding: 6px 10px; font-size: 9.5px; background: #fff; color: #000;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
              <span>Subtotal:</span>
              <span style="font-weight: 700; color: #000;">Rs. ${Math.round(delivery.subtotal || delivery.total_amount).toLocaleString()}</span>
            </div>
            ${(delivery.deduction_amount > 0) ? `
              <div style="display: flex; justify-content: space-between; margin-bottom: 2px; color: #000;">
                <span>${delivery.deduction_type === 'expense' ? 'Expense' : 'Commission'}${delivery.deduction_rate_type === 'percent' ? ` (${delivery.deduction_value}%)` : ''}:</span>
                <span style="font-weight: 700;">- Rs. ${Math.round(delivery.deduction_amount).toLocaleString()}</span>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 2px; font-weight: 700;">
                <span>Net Total:</span>
                <span style="color: #000;">Rs. ${Math.round(Math.max(0, (delivery.subtotal || 0) - (delivery.deduction_amount || 0))).toLocaleString()}</span>
              </div>
            ` : ''}
            ${delivery.discount > 0 ? `
              <div style="display: flex; justify-content: space-between; margin-bottom: 2px; color: #000;">
                <span>Discount${delivery.discount_type === 'percent' ? ` (${delivery.discount_value}%)` : ''}:</span>
                <span style="font-weight: 700;">- Rs. ${Math.round(delivery.discount).toLocaleString()}</span>
              </div>
            ` : ''}
            <div style="display: flex; justify-content: space-between; font-weight: 800; border-top: 1px solid #000; padding-top: 3px; margin-bottom: 2px; color: #000;">
              <span>Total Bill:</span>
              <span>Rs. ${Math.round(delivery.total_amount).toLocaleString()}</span>
            </div>
            <div style="display: flex; justify-content: space-between; gap: 8px; font-weight: 700; margin-bottom: 2px; color: #000;">
              <span>Received (${(delivery.payment_method || 'Cash').replace(/\bRs\.\s*/gi, '')}):</span>
              <span style="white-space: nowrap; flex-shrink: 0;">Rs. ${Math.round(delivery.received_amount || 0).toLocaleString()}</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-weight: 800; margin-bottom: 2px; color: #000;">
              <span>Balance:</span>
              <span>Rs. ${Math.round(delivery.remaining_balance || 0).toLocaleString()}</span>
            </div>
            ${delivery.previous_balance > 0 ? `
              <div style="display: flex; justify-content: space-between; font-size: 9px; margin-bottom: 2px; color: #000;">
                <span>Previous Balance:</span>
                <span>Rs. ${Math.round(delivery.previous_balance).toLocaleString()}</span>
              </div>
            ` : ''}
            <div style="display: flex; justify-content: space-between; font-weight: 800; border-top: 1.5px solid #000; padding-top: 4px; font-size: 11px; margin-top: 3px; color: #000;">
              <span>Net Total Due:</span>
              <span style="color: #000;">Rs. ${Math.round((delivery.previous_balance || 0) + (delivery.remaining_balance || 0)).toLocaleString()}</span>
            </div>
          </div>
        </div>

        <!-- Authorized Signatures -->
        <div class="a5-signatures" style="margin-top: 12px; display: flex; justify-content: space-between;">
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 38%; text-align: center; font-size: 9px; padding-top: 4px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Shopkeeper / Receiver
          </div>
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 38%; text-align: center; font-size: 9px; padding-top: 4px; font-weight: 800; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">
            Driver / Salesman
          </div>
        </div>

        <!-- Footer -->
        <div style="text-align: center; margin-top: 5px; margin-bottom: 0; padding-bottom: 0; font-size: 8.5px; color: #000; border-top: 1px dotted #000; padding-top: 3px; font-weight: 600;">
          Computer Generated A5 Invoice • Software by PrimeSoft (0309-5369472)
        </div>
      </div>
    `;
  },

  async printA5Invoice(deliveryId) {
    const delivery = await window.api.getShopDelivery(deliveryId);
    if (!delivery) return;
    const html = this.generateA5InvoiceHtml(delivery);
    app.showA5Preview(html, `Delivery Invoice - ${delivery.invoice_no} (A5)`);
  },

  // ---------------- Return Modal & Stock Adjustment ----------------
  getReturnModalContainer() {
    let modalEl = document.getElementById('sale-return-modal-container');
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = 'sale-return-modal-container';
      document.body.appendChild(modalEl);
    } else if (modalEl.parentElement !== document.body) {
      document.body.appendChild(modalEl);
    }
    return modalEl;
  },

  async openReturnModal(deliveryId) {
    try {
      const delivery = await window.api.getShopDelivery(deliveryId);
      if (!delivery) {
        app.showAlert({ title: 'Invoice Not Found', message: 'Could not find delivery sale record.' });
        return;
      }

      this.currentReturnDelivery = delivery;
      this.returnDestination = delivery.car_id ? 'car' : 'stock';
      this.returnAdjustmentType = 'cash';
      this.returnItemQuantities = {};
      this.returnReason = '';

      const items = delivery.items || [];
      // By default, start with 0 with placeholder 0 so user chooses what to return
      items.forEach(it => {
        this.returnItemQuantities[it.id] = 0;
      });

      this.renderReturnModal();
    } catch (err) {
      console.error('Failed to open return modal:', err);
      app.showAlert({ title: 'Return Error', message: err.message || 'Could not open return modal.' });
    }
  },

  renderReturnModal() {
    const modalEl = this.getReturnModalContainer();
    if (!modalEl) return;

    const delivery = this.currentReturnDelivery;
    if (!delivery) return;

    const items = delivery.items || [];
    let totalRetCartons = 0;
    let totalRefundAmount = 0;

    items.forEach(it => {
      const retQty = Number(this.returnItemQuantities[it.id]) || 0;
      totalRetCartons += retQty;
      totalRefundAmount += retQty * (Number(it.carton_price) || 0);
    });

    const isCarSelected = this.returnDestination === 'car' && delivery.car_id;
    const isKhataSelected = this.returnAdjustmentType === 'khata';

    modalEl.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1300] p-4" onclick="if(event.target===this) ShopSales.closeReturnModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-150">
          
          <!-- Header -->
          <div class="px-6 py-4 bg-slate-50/90 border-b border-slate-200/80 flex justify-between items-center shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80 flex items-center justify-center font-black shadow-2xs shrink-0">
                <i data-lucide="rotate-ccw" class="w-4.5 h-4.5"></i>
              </div>
              <div>
                <div class="flex items-center gap-2">
                  <h3 class="text-base font-black text-slate-900 tracking-tight leading-snug">Return Packages for ${delivery.shop_name}</h3>
                  <span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 font-mono text-[10px] font-bold border border-amber-200">#${delivery.invoice_no}</span>
                </div>
                <p class="text-[11px] font-semibold text-slate-400 leading-none mt-0.5">Stage 5 • ${delivery.car_number || 'Direct Warehouse'} (${delivery.driver_name || 'Direct'}) • ${delivery.date}</p>
              </div>
            </div>
            <button type="button" onclick="ShopSales.closeReturnModal()" class="modal-close-btn" title="Close (Esc)">
              <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
            </button>
          </div>

          <div class="p-6 overflow-y-auto space-y-5 custom-scrollbar flex-1">
            
            <!-- Step 1: Return Destination Cards (Stay in Car vs Return to Stock) -->
            <div>
              <label class="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-2">
                1. Where should returned cartons go? *
              </label>
              <div class="grid grid-cols-1 ${delivery.car_id ? 'sm:grid-cols-2' : ''} gap-3">
                ${delivery.car_id ? `
                  <!-- Stay in Car Option -->
                  <div onclick="ShopSales.setModalReturnDestination('car')"
                       class="p-3.5 rounded-2xl border-2 cursor-pointer transition-all ${isCarSelected ? 'border-blue-500 bg-blue-50/70 shadow-xs' : 'border-slate-200 hover:border-slate-300 bg-slate-50/50'} flex items-start gap-3">
                    <div class="w-9 h-9 rounded-xl ${isCarSelected ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'} flex items-center justify-center shrink-0">
                      <i data-lucide="truck" class="w-5 h-5"></i>
                    </div>
                    <div class="flex-1">
                      <div class="flex items-center justify-between">
                        <span class="font-black text-xs text-slate-900">Stay in That Car</span>
                        <input type="radio" name="modal_ret_dest" value="car" ${isCarSelected ? 'checked' : ''} class="w-4 h-4 text-blue-600">
                      </div>
                      <p class="text-[11px] font-bold text-blue-900 mt-0.5">${delivery.car_number || 'Delivering Vehicle'}</p>
                      <p class="text-[10px] text-slate-500 font-medium mt-0.5">Kept in driver's vehicle inventory for selling to next shops.</p>
                    </div>
                  </div>
                ` : ''}

                <!-- Return to Factory Stock Option -->
                <div onclick="ShopSales.setModalReturnDestination('stock')"
                     class="p-3.5 rounded-2xl border-2 cursor-pointer transition-all ${!isCarSelected ? 'border-purple-500 bg-purple-50/70 shadow-xs' : 'border-slate-200 hover:border-slate-300 bg-slate-50/50'} flex items-start gap-3">
                  <div class="w-9 h-9 rounded-xl ${!isCarSelected ? 'bg-purple-600 text-white' : 'bg-slate-200 text-slate-600'} flex items-center justify-center shrink-0">
                    <i data-lucide="warehouse" class="w-5 h-5"></i>
                  </div>
                  <div class="flex-1">
                    <div class="flex items-center justify-between">
                      <span class="font-black text-xs text-slate-900">Return to Factory Stock</span>
                      <input type="radio" name="modal_ret_dest" value="stock" ${!isCarSelected ? 'checked' : ''} class="w-4 h-4 text-purple-600">
                    </div>
                    <p class="text-[11px] font-bold text-purple-900 mt-0.5">Factory Stock</p>
                    <p class="text-[10px] text-slate-500 font-medium mt-0.5">Adds cartons back to factory stock.</p>
                  </div>
                </div>
              </div>
            </div>

            <!-- Step 2: Items Table with Quantity to Return -->
            <div>
              <div class="flex items-center justify-between mb-2">
                <label class="block text-[11px] font-black uppercase tracking-wider text-slate-500">
                  2. Specify Items &amp; Return Quantities *
                </label>
                <div class="flex items-center gap-1.5">
                  <button type="button" onclick="ShopSales.setModalReturnAll()" class="px-2 py-0.5 text-[10px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md border border-blue-200 cursor-pointer transition-all">
                    Return All
                  </button>
                  <button type="button" onclick="ShopSales.setModalReturnNone()" class="px-2 py-0.5 text-[10px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md border border-slate-200 cursor-pointer transition-all">
                    Reset (0)
                  </button>
                </div>
              </div>
              <div class="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                <table class="w-full text-left text-xs border-collapse">
                  <thead class="bg-slate-100/90 text-[10px] font-black uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th class="py-2 px-3 border-r border-slate-200">Carton Product</th>
                      <th class="py-2 px-2 text-center w-20 border-r border-slate-200">Delivered</th>
                      <th class="py-2 px-2 text-center w-20 border-r border-slate-200">Already Ret.</th>
                      <th class="py-2 px-2 text-center w-28 text-rose-800 bg-rose-50/60 border-r border-slate-200">Return Now</th>
                      <th class="py-2 px-2 text-right w-24 border-r border-slate-200">Rate/Ctn</th>
                      <th class="py-2 px-3 text-right w-28">Refund (Rs.)</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
                    ${items.map(it => {
                      const delivered = Number(it.delivered_cartons) || 0;
                      const alreadyRet = Number(it.returned_cartons) || 0;
                      const maxAvailable = Math.max(0, delivered - alreadyRet);
                      const curVal = Number(this.returnItemQuantities[it.id]) || 0;
                      const lineRefund = curVal * (Number(it.carton_price) || 0);

                      return `
                        <tr class="hover:bg-slate-50/70 transition-colors">
                          <td class="py-2 px-3 border-r border-slate-200">
                            <span class="font-black text-slate-900 block">${it.carton_name}</span>
                            <span class="text-[10px] text-slate-400 font-medium">${it.pieces_per_carton} pcs/ctn</span>
                          </td>
                          <td class="py-2 px-2 text-center font-bold text-slate-700 border-r border-slate-200">
                            ${delivered}
                          </td>
                          <td class="py-2 px-2 text-center font-bold text-slate-400 border-r border-slate-200">
                            ${alreadyRet}
                          </td>
                          <td class="py-2 px-2 text-center bg-rose-50/20 border-r border-slate-200">
                            ${maxAvailable <= 0 ? `
                              <span class="text-[10px] font-bold text-slate-400 italic">Fully Returned</span>
                            ` : `
                              <div class="inline-flex items-center justify-center gap-1">
                                <button type="button" onclick="ShopSales.stepModalItemReturnQty(${it.id}, ${maxAvailable}, -1)"
                                        class="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs flex items-center justify-center cursor-pointer active:scale-95 transition-all">
                                  <i data-lucide="minus" class="w-3 h-3"></i>
                                </button>
                                <input type="number" id="modal-ret-input-${it.id}" min="0" max="${maxAvailable}" value="${curVal > 0 ? curVal : ''}" placeholder="0"
                                       oninput="ShopSales.onModalItemReturnQtyChange(${it.id}, ${maxAvailable}, this.value)"
                                       class="w-12 px-1 py-1 text-center font-black text-xs text-rose-700 bg-white border border-rose-300 rounded-lg outline-none tabular-nums focus:border-rose-500 shadow-2xs">
                                <button type="button" onclick="ShopSales.stepModalItemReturnQty(${it.id}, ${maxAvailable}, 1)"
                                        class="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs flex items-center justify-center cursor-pointer active:scale-95 transition-all">
                                  <i data-lucide="plus" class="w-3 h-3"></i>
                                </button>
                              </div>
                            `}
                          </td>
                          <td class="py-2 px-2 text-right font-bold text-slate-600 border-r border-slate-200 tabular-nums">
                            Rs. ${it.carton_price}
                          </td>
                          <td id="modal-ret-line-${it.id}" class="py-2 px-3 text-right font-black text-rose-700 tabular-nums">
                            Rs. ${Math.round(lineRefund).toLocaleString()}
                          </td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            </div>

            <!-- Step 3: Refund Method & Reason -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <!-- Refund Method -->
              <div>
                <label class="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  3. Refund Method
                </label>
                <div class="p-3 rounded-xl border border-emerald-200 bg-emerald-50/70 flex items-center gap-3">
                  <div class="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold shrink-0 shadow-2xs">
                    <i data-lucide="banknote" class="w-4 h-4"></i>
                  </div>
                  <div>
                    <span class="text-xs font-black text-emerald-950 block">Cash Refund</span>
                    <span class="text-[10px] text-emerald-800 font-medium">Cash is returned directly to shopkeeper</span>
                  </div>
                </div>
              </div>

              <!-- Reason / Remarks -->
              <div>
                <label class="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  Return Remarks / Reason (Optional)
                </label>
                <textarea id="modal-ret-reason" rows="2" placeholder="e.g. Broken packaging, melted during transit..."
                          oninput="ShopSales.returnReason = this.value"
                          class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none focus:bg-white focus:border-amber-400">${this.returnReason || ''}</textarea>
              </div>
            </div>

          </div>

          <!-- Footer Summary & Actions -->
          <div class="p-4 px-6 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
            <div class="flex items-center gap-4 text-xs">
              <div>
                <span class="text-[10px] font-black uppercase text-slate-400 block">Total Returning:</span>
                <span id="modal-ret-total-cartons" class="font-black text-sm text-slate-900">${totalRetCartons} Cartons</span>
              </div>
              <div class="h-8 w-px bg-slate-200"></div>
              <div>
                <span class="text-[10px] font-black uppercase text-slate-400 block">Total Refund:</span>
                <span id="modal-ret-total-refund" class="font-black text-base text-rose-600">Rs. ${Math.round(totalRefundAmount).toLocaleString()}</span>
              </div>
            </div>

            <div class="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button type="button" onclick="ShopSales.closeReturnModal()"
                      class="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl cursor-pointer transition-all">
                Cancel
              </button>
              <button type="button" id="modal-ret-submit-btn" onclick="ShopSales.submitReturnModal()"
                      ${totalRetCartons === 0 ? 'disabled' : ''}
                      class="px-5 py-2.5 ${totalRetCartons === 0 ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-md cursor-pointer active:scale-95'} font-black text-xs rounded-xl transition-all flex items-center gap-2">
                <i data-lucide="check" class="w-4 h-4"></i> Confirm Return &amp; Print Note
              </button>
            </div>
          </div>

        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons({ root: modalEl });
  },

  setModalReturnDestination(dest) {
    const reasonEl = document.getElementById('modal-ret-reason');
    if (reasonEl) this.returnReason = reasonEl.value;
    this.returnDestination = dest;
    this.renderReturnModal();
  },

  setModalAdjustmentType(adj) {
    const reasonEl = document.getElementById('modal-ret-reason');
    if (reasonEl) this.returnReason = reasonEl.value;
    this.returnAdjustmentType = adj;
    this.renderReturnModal();
  },

  setModalReturnAll() {
    const delivery = this.currentReturnDelivery;
    if (!delivery) return;
    (delivery.items || []).forEach(it => {
      const maxAvailable = Math.max(0, (Number(it.delivered_cartons) || 0) - (Number(it.returned_cartons) || 0));
      this.returnItemQuantities[it.id] = maxAvailable;
      const inp = document.getElementById(`modal-ret-input-${it.id}`);
      if (inp) inp.value = maxAvailable;
    });
    this.updateReturnTotalsUI();
  },

  setModalReturnNone() {
    const delivery = this.currentReturnDelivery;
    if (!delivery) return;
    (delivery.items || []).forEach(it => {
      this.returnItemQuantities[it.id] = 0;
      const inp = document.getElementById(`modal-ret-input-${it.id}`);
      if (inp) inp.value = '';
    });
    this.updateReturnTotalsUI();
  },

  onModalItemReturnQtyChange(itemId, maxAvailable, val) {
    if (val === '') {
      this.returnItemQuantities[itemId] = 0;
      this.updateReturnTotalsUI();
      return;
    }
    let raw = parseInt(val, 10);
    if (isNaN(raw)) raw = 0;
    if (raw > maxAvailable) {
      raw = maxAvailable;
      const inp = document.getElementById(`modal-ret-input-${itemId}`);
      if (inp) inp.value = maxAvailable;
      app.showToast(`Cannot return more than delivered (${maxAvailable})`, 'warning');
    } else if (raw < 0) {
      raw = 0;
      const inp = document.getElementById(`modal-ret-input-${itemId}`);
      if (inp) inp.value = 0;
    }
    this.returnItemQuantities[itemId] = raw;
    this.updateReturnTotalsUI();
  },

  stepModalItemReturnQty(itemId, maxAvailable, delta) {
    const cur = Number(this.returnItemQuantities[itemId]) || 0;
    const next = Math.max(0, Math.min(maxAvailable, cur + delta));
    this.returnItemQuantities[itemId] = next;
    const inp = document.getElementById(`modal-ret-input-${itemId}`);
    if (inp) inp.value = next > 0 ? next : '';
    this.updateReturnTotalsUI();
  },

  updateReturnTotalsUI() {
    const delivery = this.currentReturnDelivery;
    if (!delivery) return;
    const items = delivery.items || [];
    let totalRetCartons = 0;
    let totalRefundAmount = 0;

    items.forEach(it => {
      const retQty = Number(this.returnItemQuantities[it.id]) || 0;
      totalRetCartons += retQty;
      const lineRefund = retQty * (Number(it.carton_price) || 0);
      totalRefundAmount += lineRefund;
      const lineRefundEl = document.getElementById(`modal-ret-line-${it.id}`);
      if (lineRefundEl) lineRefundEl.textContent = `Rs. ${Math.round(lineRefund).toLocaleString()}`;
    });

    const totalCtnsEl = document.getElementById('modal-ret-total-cartons');
    if (totalCtnsEl) totalCtnsEl.textContent = `${totalRetCartons} Cartons`;

    const totalRefundEl = document.getElementById('modal-ret-total-refund');
    if (totalRefundEl) totalRefundEl.textContent = `Rs. ${Math.round(totalRefundAmount).toLocaleString()}`;

    const submitBtn = document.getElementById('modal-ret-submit-btn');
    if (submitBtn) {
      if (totalRetCartons === 0) {
        submitBtn.disabled = true;
        submitBtn.className = 'px-5 py-2.5 bg-slate-300 text-slate-500 cursor-not-allowed font-black text-xs rounded-xl transition-all flex items-center gap-2';
      } else {
        submitBtn.disabled = false;
        submitBtn.className = 'px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-md cursor-pointer active:scale-95 font-black text-xs rounded-xl transition-all flex items-center gap-2';
      }
    }
  },

  closeReturnModal() {
    this.currentReturnDelivery = null;
    this.returnItemQuantities = {};
    this.returnReason = '';
    const modalEl = this.getReturnModalContainer();
    if (modalEl) modalEl.innerHTML = '';
  },

  async submitReturnModal() {
    const delivery = this.currentReturnDelivery;
    if (!delivery) return;

    const items = (delivery.items || []).filter(it => (Number(this.returnItemQuantities[it.id]) || 0) > 0);
    if (items.length === 0) {
      app.showAlert({ title: 'Zero Quantities', message: 'Please specify a return quantity greater than 0 for at least one item.' });
      return;
    }

    const reasonEl = document.getElementById('modal-ret-reason');
    const reason = reasonEl ? reasonEl.value.trim() : (this.returnReason || '');

    const payload = {
      delivery_id: delivery.id,
      return_destination: this.returnDestination, // 'car' or 'stock'
      adjustment_type: this.returnAdjustmentType, // 'khata' or 'cash'
      reason,
      date: (window.app && typeof app.getTodayDate === 'function') ? app.getTodayDate() : (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })(),
      items: items.map(it => ({
        delivery_item_id: it.id,
        carton_id: it.carton_id,
        carton_name: it.carton_name,
        pieces_per_carton: it.pieces_per_carton,
        carton_price: it.carton_price,
        return_quantity: Number(this.returnItemQuantities[it.id]) || 0
      }))
    };

    let totalCartons = 0;
    let totalRefund = 0;
    const itemListHtml = items.map(it => {
      const qty = Number(this.returnItemQuantities[it.id]) || 0;
      const lineRefund = qty * (Number(it.carton_price) || 0);
      totalCartons += qty;
      totalRefund += lineRefund;
      return `<div class="flex justify-between py-1 border-b border-slate-100 last:border-0 text-xs">
        <span class="font-bold text-slate-800">${it.carton_name} (${qty} ctns @ Rs. ${it.carton_price})</span>
        <span class="font-black text-rose-600">Rs. ${Math.round(lineRefund).toLocaleString()}</span>
      </div>`;
    }).join('');

    const destText = this.returnDestination === 'car'
      ? `Stay in Vehicle (${delivery.car_number || 'Car'})`
      : 'Return to Factory Stock';

    const confirmHtml = `
      <div class="space-y-3 text-left">
        <p class="text-xs text-slate-600 font-medium leading-relaxed">
          Are you sure you want to finalize this return for <strong class="text-slate-900">${delivery.shop_name}</strong>?
        </p>
        <div class="p-3 bg-slate-50 rounded-xl border border-slate-200">
          <div class="text-[10px] font-black uppercase text-slate-400 mb-1">Return Summary</div>
          ${itemListHtml}
          <div class="pt-2 mt-2 border-t border-slate-200 flex justify-between text-xs font-black">
            <span class="text-slate-700">Total Refund (${totalCartons} ctns):</span>
            <span class="text-rose-700">Rs. ${Math.round(totalRefund).toLocaleString()}</span>
          </div>
        </div>
        <div class="text-[11px] text-slate-500 font-medium space-y-0.5">
          <div>📦 <b>Destination:</b> ${destText}</div>
          <div>💵 <b>Refund Method:</b> Cash Refund</div>
          ${reason ? `<div>📝 <b>Reason:</b> ${reason}</div>` : ''}
        </div>
      </div>
    `;

    app.showConfirm({
      title: 'Confirm Sale Return?',
      message: confirmHtml,
      confirmText: 'Confirm & Finalize Return',
      confirmColor: 'orange',
      onConfirm: async () => {
        try {
          app.showLoading?.();
          const res = await window.api.processShopReturn(payload);
          if (res && res.success) {
            app.playBeep('success');
            const reduction = res.netBillDelta !== undefined ? res.netBillDelta : res.totalRefund;
            app.showToast(`Return ${res.returnNo} processed! Net bill reduced by Rs. ${Math.round(reduction).toLocaleString()} (${res.totalCartonsReturned} cartons returned to ${res.returnDest === 'car' ? 'Car' : 'Factory Stock'}).`, 'success');
            this.closeReturnModal();

            // Refresh all related views immediately
            if (window.Proposals && typeof window.Proposals.loadData === 'function') {
              window.Proposals.loadData();
            }
            if (window.Reports && typeof window.Reports.loadData === 'function') {
              window.Reports.loadData();
            }
            if (window.Customers && typeof window.Customers.loadData === 'function') {
              window.Customers.loadData();
            }
            if (window.ShopSales && typeof window.ShopSales.loadData === 'function' && app.currentPage === 'shop-sales') {
              this.loadData();
            }

            // Automatically preview A5 Return Note
            await this.printReturnNote(res.returnId);
          } else {
            app.showAlert({ title: 'Return Failed', message: res?.error || 'Could not record return.' });
          }
        } catch (err) {
          console.error('submitReturnModal error', err);
          app.showAlert({ title: 'Return Error', message: err.message || 'An unexpected error occurred.' });
        } finally {
          app.hideLoading?.();
        }
      }
    });
  },

  async printReturnNote(returnId) {
    const ret = await window.api.getShopReturn(returnId);
    if (!ret) {
      if (window.app && app.showAlert) {
        app.showAlert({ title: 'Return Not Found', message: `Could not find return details for ID #${returnId}.` });
      }
      return;
    }

    let settings = app.settings;
    if (!settings && window.api && window.api.getSettings) {
      try { settings = await window.api.getSettings(); } catch (e) {}
    }
    settings = settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const phone = settings.phone || '0315-6795995';
    const address = settings.address || 'Hasan Abdal';
    const tagline = settings.tagline || 'Delicious Superstar Foods & Ice Cream Products';

    const items = ret.items || [];
    const destLabel = ret.return_destination === 'car' ? `Stayed in Vehicle (${ret.car_number || 'Car'})` : 'Returned to Factory Stock';
    const adjLabel = ret.adjustment_type === 'khata' ? 'Khata Balance Credited' : 'Cash Refund Paid';

    const html = `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 2px; font-family: 'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif'Segoe UI', Roboto, sans-serif; color: #000; background: #fff; box-sizing: border-box; line-height: 1.35; font-size: 10px;">
        
        <!-- Factory Header -->
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px;">
          <h1 style="font-size: 16px; font-weight: 700; text-transform: uppercase; margin: 0; letter-spacing: 0.5px; color: #000;">${company}</h1>
          <p style="font-size: 9.5px; color: #000; margin: 2px 0 0 0; font-weight: 600;">${tagline}</p>
          <p style="font-size: 9px; color: #000; margin: 1px 0 0 0; font-weight: 500;">${address} • Phone: ${phone}</p>
        </div>

        <!-- Document Title -->
        <div style="border: 1.5px solid #000; color: #000; background: #fff; text-align: center; padding: 3px 10px; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin: 4px 0 6px 0;">
          CARTON RETURN NOTE / CREDIT VOUCHER
        </div>

        <!-- Meta Details Box -->
        <div class="a5-meta-box" style="display: flex; justify-content: space-between; font-size: 10.5px; margin-bottom: 8px; border: 1.5px solid #000; padding: 7px 11px; background: #fff; color: #000; line-height: 1.55;">
          <div style="line-height: 1.45;">
            <div><strong>Return Voucher #:</strong> <span style=" font-weight: 600;">${ret.return_no}</span></div>
            <div><strong>Original Invoice #:</strong> <span style=" font-weight: 700;">${ret.invoice_no}</span></div>
            <div><strong>Return Date:</strong> ${app.formatDateTime(ret.date, ret.created_at)}</div>
            <div><strong>Vehicle:</strong> ${ret.car_number || 'Direct'}</div>
          </div>
          <div style="text-align: right; line-height: 1.45;">
            <div><strong>Salesman:</strong> <span style="font-weight: 600;">${ret.shop_name}</span></div>
            <div><strong>Destination:</strong> ${destLabel}</div>
            <div><strong>Settlement:</strong> ${adjLabel}</div>
            ${ret.reason ? `<div><strong>Reason:</strong> ${ret.reason}</div>` : ''}
          </div>
        </div>

        <!-- Itemized Table -->
        <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 8.5px; margin-top: 4px; margin-bottom: 6px; background: #fff;">
          <thead>
            <tr>
              <th style="border: 1px solid #000; padding: 4px 5px; text-align: center; width: 25px; font-weight: 600; font-size: 8.5px; text-transform: uppercase; color: #000; background: #fff;">S#</th>
              <th style="border: 1px solid #000; padding: 4px 6px; text-align: left; font-weight: 600; font-size: 8.5px; text-transform: uppercase; color: #000; background: #fff;">Item / Flavor Returned</th>
              <th style="border: 1px solid #000; padding: 4px 5px; text-align: center; width: 50px; font-weight: 600; font-size: 8.5px; text-transform: uppercase; color: #000; background: #fff;">Pack Spec</th>
              <th style="border: 1px solid #000; padding: 4px 5px; text-align: center; width: 60px; font-weight: 600; font-size: 8.5px; text-transform: uppercase; color: #000; background: #fff;">Cartons Ret.</th>
              <th style="border: 1px solid #000; padding: 4px 6px; text-align: right; width: 65px; font-weight: 600; font-size: 8.5px; text-transform: uppercase; color: #000; background: #fff;">Rate / Ctn</th>
              <th style="border: 1px solid #000; padding: 4px 6px; text-align: right; width: 75px; font-weight: 600; font-size: 8.5px; text-transform: uppercase; color: #000; background: #fff;">Refund (Rs.)</th>
            </tr>
          </thead>
          <tbody>
            ${items.map((it, idx) => `
              <tr>
                <td style="border: 1px solid #000; padding: 3px 5px; text-align: center; font-size: 8.5px; color: #000;">${idx + 1}</td>
                <td style="border: 1px solid #000; padding: 3px 6px; font-size: 8.5px; color: #000; font-weight: 500;">${it.carton_name}</td>
                <td style="border: 1px solid #000; padding: 3px 5px; text-align: center; font-size: 8.5px; color: #000;">${it.pieces_per_carton} pcs</td>
                <td style="border: 1px solid #000; padding: 3px 5px; text-align: center; font-weight: 500; font-size: 8.5px; color: #000;">${it.returned_cartons}</td>
                <td style="border: 1px solid #000; padding: 3px 6px; text-align: right;  font-size: 8.5px; color: #000;">Rs. ${it.carton_price}</td>
                <td style="border: 1px solid #000; padding: 3px 6px; text-align: right; font-weight: 500;  font-size: 8.5px; color: #000;">Rs. ${Math.round(it.refund_amount).toLocaleString()}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <!-- Summary & Totals Box -->
        <div style="margin-top: 6px; display: flex; justify-content: space-between; gap: 8px;">
          <div style="flex: 1; border: 1px solid #000; padding: 5px 8px; font-size: 9.5px; color: #000; background: #fff; line-height: 1.4;">
            <div><strong>Total Cartons Returned:</strong> <strong>${ret.total_cartons_returned} Cartons</strong></div>
            <div><strong>Returned Stock Location:</strong> ${destLabel}</div>
            <div><strong>Khata Adjustment:</strong> ${adjLabel}</div>
            <div style="margin-top: 4px; font-size: 8.5px; font-weight: 600;">* Stock inventory has been adjusted accordingly in the system database.</div>
          </div>

          <div style="width: 210px; border: 1.5px solid #000; padding: 5px 8px; font-size: 9.5px; background: #fff; color: #000;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
              <span>Total Ret. Cartons:</span>
              <span style="font-weight: 700;">${ret.total_cartons_returned} ctns</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-weight: 700; border-top: 1.5px solid #000; padding-top: 4px; font-size: 11px;">
              <span>Total Refund Amount:</span>
              <span style="">Rs. ${Math.round(ret.total_refund_amount).toLocaleString()}</span>
            </div>
          </div>
        </div>

        <!-- Signatures -->
        <div class="a5-signatures" style="margin-top: 30px; display: flex; justify-content: space-between;">
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 42%; text-align: center; font-size: 9.5px; padding-top: 4px; font-weight: 600; text-transform: uppercase;">
            Shopkeeper / Returnee Signature
          </div>
          <div class="a5-sig-line" style="border-top: 1.5px solid #000; width: 42%; text-align: center; font-size: 9.5px; padding-top: 4px; font-weight: 600; text-transform: uppercase;">
            Driver / Factory Stock Receiver
          </div>
        </div>

        <!-- Footer -->
        <div style="text-align: center; margin-top: 10px; font-size: 8.5px; color: #000; border-top: 1px dotted #000; padding-top: 3px; font-weight: 500;">
          Computer Generated A5 Return Note • Software by PrimeSoft (0309-5369472)
        </div>
      </div>
    `;

    app.showA5Preview(html, `Return Note - ${ret.return_no} (A5)`);
  }
};

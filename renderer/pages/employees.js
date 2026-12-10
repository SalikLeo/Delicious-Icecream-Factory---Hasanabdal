/**
 * Employees & Payroll Page
 * Staff Management, Salaries (Partial Payments) & Monthly Attendance Sheet (Excel Grid)
 */

const Employees = {
  activeSubTab: 'salaries', // 'salaries' | 'attendance' | 'history'
  selectedMonth: '', // 'YYYY-MM'
  searchQuery: '',
  statusFilter: 'all',
  paymentEmployeeFilter: 'all', // 'all' or employee_id
  paymentSearchQuery: '',
  paymentScope: 'month', // 'month' | 'all'
  allEmployees: [],
  employees: [],
  payments: [],
  attendanceData: null,
  _unlockedPastAttendance: false,
  container: null,

  async render(container, args = {}) {
    this.container = container;
    if (!this.selectedMonth) {
      this.selectedMonth = this.getCurrentMonth();
    }
    if (args && args.subTab) {
      this.activeSubTab = args.subTab;
    }
    if (args && args.employeeId) {
      this.paymentEmployeeFilter = String(args.employeeId);
    }

    // Preload records before rendering HTML so initial paint displays completed UI with zero flash
    try {
      this.employees = (await window.api.getEmployees({
        month: this.selectedMonth,
        status: this.statusFilter === 'all' ? null : this.statusFilter,
        search: this.searchQuery
      })) || [];
      this.allEmployees = (await window.api.getEmployees({
        month: this.selectedMonth
      })) || [];
      this.attendanceData = (await window.api.getMonthlyAttendance(this.selectedMonth)) || null;

      const paymentFilters = {};
      if (this.paymentScope !== 'all') paymentFilters.month = this.selectedMonth;
      if (this.paymentEmployeeFilter && this.paymentEmployeeFilter !== 'all') {
        paymentFilters.employee_id = Number(this.paymentEmployeeFilter);
      }
      this.payments = (await window.api.getSalaryPayments(paymentFilters)) || [];
    } catch (err) {
      console.error('Error preloading employee records:', err);
    }

    this.renderFullLayout();
  },

  renderFullLayout() {
    if (!this.container) return;

    this.container.innerHTML = `
      <div class="space-y-4">
        <!-- Top Header & Navigation -->
        <div class="bg-gradient-to-r from-indigo-950 via-slate-900 to-slate-900 text-white p-4 px-5 rounded-2xl shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border border-indigo-800/40 shrink-0 no-print">
          <div>
            <div class="flex items-center gap-2 mb-1">
              <span class="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-mono text-[11px] font-black border border-indigo-500/30">EMPLOYEES</span>
              <h2 class="text-2xl font-black tracking-tight text-white">Employees &amp; Payroll</h2>
            </div>
            <p class="text-xs text-slate-300 font-medium">Staff management, salaries &amp; monthly attendance sheet.</p>
          </div>

          <!-- Top Action Controls -->
          <div class="flex flex-wrap items-center gap-2">
            <!-- Month Selector -->
            <div class="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200 shadow-xs">
              <span class="text-[10px] font-black uppercase text-slate-600 pl-1.5 select-none">Month</span>
              <select id="emp-month-select" onchange="Employees.onMonthChange(this.value)" class="bg-slate-50 border border-slate-200 shadow-2xs rounded-lg px-2.5 py-1 text-xs font-black text-slate-800 outline-none cursor-pointer">
                ${this.renderMonthOptions()}
              </select>
            </div>

            <!-- Red Cross Reset to Current Month -->
            <div id="emp-reset-filter-wrap" class="shrink-0 flex items-center">
              ${this.isFilteredFromCurrent() ? `
                <button type="button" onclick="Employees.resetToCurrent()" 
                        class="w-7 h-7 rounded-xl flex items-center justify-center bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 shadow-2xs transition-all cursor-pointer active:scale-95" 
                        title="Go back to current month">
                  <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
                </button>
              ` : ''}
            </div>

            <!-- View Sub-Tabs -->
            <div class="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-xs">
              <button type="button" onclick="Employees.switchSubTab('salaries')" id="emp-tab-salaries"
                      class="px-3 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${this.activeSubTab === 'salaries' ? 'bg-slate-900 shadow-xs text-white' : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'}">
                <i data-lucide="wallet" class="w-3.5 h-3.5"></i>
                <span>Salaries</span>
              </button>
              <button type="button" onclick="Employees.switchSubTab('attendance')" id="emp-tab-attendance"
                      class="px-3 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${this.activeSubTab === 'attendance' ? 'bg-slate-900 shadow-xs text-white' : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'}">
                <i data-lucide="calendar-check" class="w-3.5 h-3.5"></i>
                <span>Attendance Sheet</span>
              </button>
              <button type="button" onclick="Employees.switchSubTab('history')" id="emp-tab-history"
                      class="px-3 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${this.activeSubTab === 'history' ? 'bg-slate-900 shadow-xs text-white' : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'}">
                <i data-lucide="history" class="w-3.5 h-3.5"></i>
                <span>Payments</span>
              </button>
            </div>

            <!-- Action Buttons -->
            <button type="button" onclick="Employees.printCurrentView()" class="h-9 px-3 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95" title="Print Current View">
              <i data-lucide="printer" class="w-3.5 h-3.5 text-slate-600"></i>
              <span class="hidden sm:inline">Print</span>
            </button>
            <button type="button" onclick="Employees.openPaySalaryModal()" class="h-9 px-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95">
              <i data-lucide="banknote" class="w-4 h-4"></i>
              <span>Pay Salary</span>
            </button>
            <button type="button" onclick="Employees.openAddEmployeeModal()" class="h-9 px-3.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer active:scale-95">
              <i data-lucide="user-plus" class="w-4 h-4 stroke-[2.5]"></i>
              <span>New Employee</span>
            </button>
          </div>
        </div>

        <!-- Metric KPI Cards -->
        <div id="emp-kpi-container" class="grid grid-cols-2 md:grid-cols-4 gap-3">
          ${this.getKPIsHtml()}
        </div>

        <!-- Main Content Area -->
        <div id="emp-main-content">
          ${this.getActiveViewHtml()}
        </div>
      </div>

      <!-- Modals Container -->
      <div id="emp-modals-container"></div>
    `;

    if (window.lucide) lucide.createIcons({ root: this.container });
  },

  renderMonthOptions() {
    const curVal = this.getCurrentMonth();
    const [curYStr] = curVal.split('-');
    const curYear = parseInt(curYStr, 10);

    let options = '';
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

    // Generate past 2 years + next 1 year
    for (let y = curYear + 1; y >= curYear - 2; y--) {
      for (let m = 12; m >= 1; m--) {
        const val = `${y}-${String(m).padStart(2, '0')}`;
        const isSelected = val === this.selectedMonth;
        const isCurrent = val === curVal;
        const label = isCurrent ? `★ ${monthNames[m - 1]} ${y} (Current)` : `${monthNames[m - 1]} ${y}`;
        const style = isCurrent ? 'font-weight: 800; color: #1d4ed8; background-color: #eff6ff;' : '';
        options += `<option value="${val}" ${isSelected ? 'selected' : ''} style="${style}">${label}</option>`;
      }
    }
    return options;
  },

  getCurrentMonth() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  },

  isFilteredFromCurrent() {
    return Boolean(this.selectedMonth && this.selectedMonth !== this.getCurrentMonth());
  },

  async resetToCurrent() {
    this.selectedMonth = this.getCurrentMonth();
    const select = document.getElementById('emp-month-select');
    if (select) select.value = this.selectedMonth;
    this.updateResetButton();
    await this.loadData();
  },

  updateResetButton() {
    const wrap = document.getElementById('emp-reset-filter-wrap');
    if (wrap) {
      wrap.innerHTML = this.isFilteredFromCurrent() ? `
        <button type="button" onclick="Employees.resetToCurrent()" 
                class="w-7 h-7 rounded-xl flex items-center justify-center bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 hover:border-rose-300 shadow-2xs transition-all cursor-pointer active:scale-95" 
                title="Go back to current month">
          <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
        </button>
      ` : '';
      if (window.lucide) lucide.createIcons({ root: wrap });
    }
    const attWrap = document.getElementById('emp-att-reset-filter-wrap');
    if (attWrap) {
      attWrap.innerHTML = this.isFilteredFromCurrent() ? `
        <button type="button" onclick="Employees.resetToCurrent()" 
                class="w-7 h-7 rounded-xl flex items-center justify-center bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 hover:border-rose-300 shadow-2xs transition-all cursor-pointer active:scale-95 ml-1" 
                title="Go back to current month">
          <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
        </button>
      ` : '';
      if (window.lucide) lucide.createIcons({ root: attWrap });
    }
  },

  async onMonthChange(val) {
    this.selectedMonth = val;
    this.updateResetButton();
    await this.loadData();
  },

  async switchSubTab(tab) {
    this.activeSubTab = tab;
    // Update button states
    ['salaries', 'attendance', 'history'].forEach(t => {
      const btn = document.getElementById(`emp-tab-${t}`);
      if (btn) {
        if (t === tab) {
          btn.className = 'px-3 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer flex items-center gap-1.5 bg-slate-900 shadow-xs text-white';
        } else {
          btn.className = 'px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 text-slate-600 hover:text-slate-950 hover:bg-slate-100';
        }
      }
    });

    await this.renderActiveView();
  },

  async loadData() {
    try {
      // 1. Load employees with salary info for this month
      this.employees = await window.api.getEmployees({
        month: this.selectedMonth,
        status: this.statusFilter === 'all' ? null : this.statusFilter,
        search: this.searchQuery
      });

      this.allEmployees = (await window.api.getEmployees({
        month: this.selectedMonth
      })) || [];

      // 2. Load attendance for this month
      this.attendanceData = await window.api.getMonthlyAttendance(this.selectedMonth);

      // 3. Load payments ledger
      const paymentFilters = {};
      if (this.paymentScope !== 'all') {
        paymentFilters.month = this.selectedMonth;
      }
      if (this.paymentEmployeeFilter && this.paymentEmployeeFilter !== 'all') {
        paymentFilters.employee_id = Number(this.paymentEmployeeFilter);
      }
      this.payments = (await window.api.getSalaryPayments(paymentFilters)) || [];

      this.renderKPIs();
      await this.renderActiveView();
    } catch (err) {
      console.error('Error loading employee data:', err);
      app.showAlert({ title: 'Error', message: 'Failed to load employee records: ' + (err.message || err) });
    }
  },

  renderKPIs() {
    const kpiBox = document.getElementById('emp-kpi-container');
    if (!kpiBox) return;
    kpiBox.innerHTML = this.getKPIsHtml();
    if (window.lucide) lucide.createIcons({ root: kpiBox });
  },

  getKPIsHtml() {
    const allEmps = this.employees || [];
    const activeEmps = allEmps.filter(e => e.status !== 'inactive');
    const totalStaff = allEmps.length;
    const activeCount = activeEmps.length;

    const totalBaseSalary = activeEmps.reduce((sum, e) => sum + (Number(e.base_salary || e.salary) || 0), 0);
    const totalPayable = allEmps.reduce((sum, e) => sum + (Number(e.payable_salary != null ? e.payable_salary : e.total_payable) || 0), 0);
    const totalPaid = allEmps.reduce((sum, e) => sum + (Number(e.paid_amount) || 0), 0);
    const totalRemaining = allEmps.reduce((sum, e) => sum + (Number(e.remaining_salary) || 0), 0);

    const [y, m] = (this.selectedMonth || '').split('-');
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthShort = monthNames[parseInt(m, 10) - 1] ? `${monthNames[parseInt(m, 10) - 1]} ${y}` : (this.selectedMonth || '');

    return `
      <div class="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
        <div>
          <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Total Employees</p>
          <h3 class="text-2xl font-black text-slate-900 mt-0.5 tabular-nums">${activeCount} <span class="text-xs font-bold text-slate-600">Active</span></h3>
          <p class="text-[10.5px] font-bold text-slate-500 mt-0.5">${totalStaff} total staff registered</p>
        </div>
        <div class="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-black">
          <i data-lucide="users" class="w-5 h-5"></i>
        </div>
      </div>

      <div class="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
        <div>
          <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Payable Salary (${monthShort})</p>
          <h3 class="text-2xl font-black text-slate-900 mt-0.5 tabular-nums">Rs. ${Math.round(totalPayable).toLocaleString()}</h3>
          <p class="text-[10.5px] font-bold text-slate-500 mt-0.5">Based on presents &bull; Base: Rs. ${Math.round(totalBaseSalary).toLocaleString()}</p>
        </div>
        <div class="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-black">
          <i data-lucide="wallet" class="w-5 h-5"></i>
        </div>
      </div>

      <div class="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
        <div>
          <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Salary Paid (${monthShort})</p>
          <h3 class="text-2xl font-black text-emerald-600 mt-0.5 tabular-nums">Rs. ${Math.round(totalPaid).toLocaleString()}</h3>
          <p class="text-[10.5px] font-bold text-emerald-700/80 mt-0.5">Paid to staff this month</p>
        </div>
        <div class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-black">
          <i data-lucide="badge-check" class="w-5 h-5"></i>
        </div>
      </div>

      <div class="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
        <div>
          <p class="text-[11px] font-black uppercase text-slate-500 tracking-wider">Remaining Salary (${monthShort})</p>
          <h3 class="text-2xl font-black ${totalRemaining > 0 ? 'text-amber-600' : 'text-slate-500'} mt-0.5 tabular-nums">Rs. ${Math.round(totalRemaining).toLocaleString()}</h3>
          <p class="text-[10.5px] font-bold ${totalRemaining > 0 ? 'text-amber-700/80' : 'text-slate-500'} mt-0.5">${totalRemaining > 0 ? 'Left to pay this month' : 'All salaries paid'}</p>
        </div>
        <div class="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-black">
          <i data-lucide="clock" class="w-5 h-5"></i>
        </div>
      </div>
    `;
  },

  getActiveViewHtml() {
    if (this.activeSubTab === 'salaries') {
      return this.getSalariesViewHtml();
    } else if (this.activeSubTab === 'attendance') {
      return this.getAttendanceViewHtml();
    } else if (this.activeSubTab === 'history') {
      return this.getHistoryViewHtml();
    }
    return '';
  },

  async renderActiveView() {
    const mainBox = document.getElementById('emp-main-content');
    if (!mainBox) return;
    mainBox.innerHTML = this.getActiveViewHtml();
    if (window.lucide) lucide.createIcons({ root: mainBox });
  },

  // -----------------------------------------------------------------------------------------
  // SUB-TAB 1: EMPLOYEES & SALARIES (PARTIAL PAYMENTS)
  // -----------------------------------------------------------------------------------------
  renderSalariesView(container) {
    if (container) container.innerHTML = this.getSalariesViewHtml();
  },

  getSalariesViewHtml() {
    const emps = this.employees || [];
    const [y, m] = (this.selectedMonth || '').split('-');
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const monthLabel = monthNames[parseInt(m, 10) - 1] ? `${monthNames[parseInt(m, 10) - 1]} ${y}` : (this.selectedMonth || '');

    return `
      <div class="space-y-3">
        <!-- Filter & Search Bar -->
        <div class="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
          <div class="flex items-center gap-2 w-full md:w-auto flex-1">
            <div class="relative flex-1 max-w-md">
              <i data-lucide="search" class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"></i>
              <input type="text" id="emp-search-input" value="${this.searchQuery}" oninput="Employees.onSearch(this.value)"
                     placeholder="Search staff by name, phone..."
                     class="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-amber-500 transition-all">
            </div>

            <select id="emp-status-filter" onchange="Employees.onStatusChange(this.value)" class="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700 outline-none cursor-pointer">
              <option value="all" ${this.statusFilter === 'all' ? 'selected' : ''}>All Status</option>
              <option value="active" ${this.statusFilter === 'active' ? 'selected' : ''}>Active Only</option>
              <option value="inactive" ${this.statusFilter === 'inactive' ? 'selected' : ''}>Inactive Only</option>
            </select>
          </div>

          <div class="text-[11px] font-bold text-slate-500 bg-amber-50/70 text-amber-900 border border-amber-200/70 px-3 py-1.5 rounded-xl flex items-center gap-1.5 shrink-0">
            <i data-lucide="sparkles" class="w-3.5 h-3.5 text-amber-600 shrink-0"></i>
            <span>Pay in advance or partial salary anytime. Excess amounts automatically carry over as Advance Salary for next months.</span>
          </div>
        </div>

        <!-- Table Container -->
        <div class="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-slate-50/80 border-b border-slate-200 text-[11px] font-black uppercase text-slate-500 tracking-wider">
                  <th class="py-3 px-3.5 text-center w-12 border-r border-slate-200">#</th>
                  <th class="py-3 px-3.5 border-r border-slate-200">Employee</th>
                  <th class="py-3 px-3.5 border-r border-slate-200">Contact</th>
                  <th class="py-3 px-3.5 text-center border-r border-slate-200">Attendance</th>
                  <th class="py-3 px-3.5 text-right border-r border-slate-200">Base Salary</th>
                  <th class="py-3 px-3.5 text-right border-r border-slate-200">Payable Salary</th>
                  <th class="py-3 px-3.5 text-right border-r border-slate-200">Paid</th>
                  <th class="py-3 px-3.5 text-right border-r border-slate-200">Balance</th>
                  <th class="py-3 px-3.5 text-center w-24 border-r border-slate-200">Status</th>
                  <th class="py-3 px-3.5 text-center w-36">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 text-xs">
                ${emps.length === 0 ? `
                  <tr>
                    <td colspan="10" class="py-12 text-center text-slate-400 font-bold">
                      <div class="flex flex-col items-center justify-center gap-2">
                        <i data-lucide="users" class="w-8 h-8 text-slate-300"></i>
                        <span>No employees found matching your criteria.</span>
                        <button type="button" onclick="Employees.openAddEmployeeModal()" class="mt-2 px-3 py-1.5 bg-amber-500 text-slate-950 font-black rounded-xl text-xs">
                          + Add First Employee
                        </button>
                      </div>
                    </td>
                  </tr>
                ` : emps.map((e, idx) => {
                  const salary = Number(e.salary) || 0;
                  const baseSalary = Number(e.base_salary != null ? e.base_salary : e.salary) || 0;
                  const payableSalary = Number(e.payable_salary != null ? e.payable_salary : (e.earned_salary || 0));
                  const paid = Number(e.paid_amount) || 0;
                  const remaining = Number(e.remaining_salary) || 0;
                  const isFullyPaid = e.is_fully_paid;
                  const paymentsCount = Number(e.payment_count) || 0;

                  // Find employee monthly attendance stats
                  const attRecord = this.attendanceData?.employees?.find(a => Number(a.id) === Number(e.id));
                  const attSum = attRecord?.summary || { present: 0, absent: 0, halfDay: 0, overtime: 0, overtimeHours: 0, overtimeAmount: 0 };
                  const otH = Number(e.overtime_hours != null ? e.overtime_hours : attSum.overtimeHours) || 0;
                  const otAmt = Number(e.overtime_amount != null ? e.overtime_amount : attSum.overtimeAmount) || 0;

                  return `
                    <tr class="hover:bg-slate-50/70 transition-colors">
                      <td class="py-3 px-3.5 text-center text-slate-600 font-bold border-r border-slate-200">${idx + 1}</td>
                      <td class="py-3 px-3.5 border-r border-slate-200">
                        <div class="font-black text-slate-900">${e.full_name}</div>
                      </td>
                      <td class="py-3 px-3.5 border-r border-slate-200">
                        <div class="font-bold text-slate-700">${e.phone || '<span class="text-slate-300 italic">No phone</span>'}</div>
                        <div class="text-[10px] text-slate-500 font-semibold">Joined: ${e.date_joined ? app.formatDate(e.date_joined) : 'N/A'}</div>
                      </td>
                      <td class="py-3 px-3.5 text-center border-r border-slate-200">
                        <div class="inline-flex items-center justify-center gap-1 text-[11px] font-black tabular-nums select-none flex-wrap" title="Attendance stats for ${monthLabel}">
                          <span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs" title="Present: ${attSum.present} days">
                            P: ${attSum.present}
                          </span>
                          <span class="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs" title="Absent: ${attSum.absent} days">
                            A: ${attSum.absent}
                          </span>
                          <span class="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 shadow-2xs" title="Half Day: ${attSum.halfDay} days">
                            HD: ${attSum.halfDay}
                          </span>
                          ${(otH > 0 || attSum.overtime > 0) ? `
                            <span class="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs" title="Overtime: ${otH} hrs (Rs. ${Math.round(otAmt)})">
                              OT: ${otH}h
                            </span>
                          ` : ''}
                        </div>
                      </td>
                      <td class="py-3 px-3.5 text-right font-black text-slate-700 tabular-nums border-r border-slate-200">
                        Rs. ${Math.round(baseSalary).toLocaleString()}
                        ${e.active_days !== undefined && e.days_in_month && e.active_days < e.days_in_month ? `
                          <div class="text-[10px] font-bold text-amber-600 leading-tight mt-0.5">${e.active_days}/${e.days_in_month} days (Prorated)</div>
                        ` : `
                          <div class="text-[10px] font-semibold text-slate-400">Rs. ${Math.round(e.salary_per_day || (baseSalary / (e.days_in_month || 30)))}/day</div>
                        `}
                      </td>
                      <td class="py-3 px-3.5 text-right tabular-nums border-r border-slate-200 bg-slate-50/30">
                        <div class="font-black text-slate-900 text-[13px]">
                          Rs. ${Math.round(payableSalary).toLocaleString()}
                        </div>
                        <div class="text-[10px] font-bold text-emerald-700 leading-tight mt-0.5">
                          ${e.present_days || attSum.present || 0}P${(e.half_days || attSum.halfDay) ? ` + ${e.half_days || attSum.halfDay}HD` : ''}${otH > 0 ? ` + ${otH}h OT` : ''}
                        </div>
                        ${otAmt > 0 ? `
                          <div class="text-[9.5px] font-extrabold text-blue-700 leading-tight">OT: Rs. ${Math.round(otAmt).toLocaleString()}</div>
                        ` : ''}
                        ${Number(e.previous_unpaid) > 0 ? `
                          <div class="text-[9.5px] font-bold text-amber-600 leading-tight mt-0.5">+ Rs. ${Math.round(e.previous_unpaid).toLocaleString()} prev unpaid</div>
                        ` : ''}
                      </td>
                      <td class="py-3 px-3.5 text-right tabular-nums border-r border-slate-200">
                        <div class="font-black ${paid > 0 ? 'text-emerald-600' : 'text-slate-500'}">
                          Rs. ${Math.round(paid).toLocaleString()}
                        </div>
                        ${paymentsCount > 0 ? `
                          <button type="button" onclick="Employees.viewEmployeePayments(${e.id})" class="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer">
                            ${paymentsCount === 1 ? '1 Advance' : `${paymentsCount} Advances`}
                          </button>
                        ` : (Number(e.advance_applied) > 0 ? `
                          <div class="text-[10px] font-bold text-emerald-600">Covered by Advance</div>
                        ` : `
                          <div class="text-[10px] text-slate-300 italic">No payouts</div>
                        `)}
                      </td>
                      <td class="py-3 px-3.5 text-right tabular-nums border-r border-slate-200">
                        ${isFullyPaid ? `
                          <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                            <i data-lucide="check-circle" class="w-3 h-3"></i> Fully Paid
                          </span>
                          ${Number(e.advance_remaining) > 0 ? `
                            <div class="text-[10.5px] font-black text-blue-600 mt-1">Advance: Rs. ${Math.round(e.advance_remaining).toLocaleString()}</div>
                          ` : ''}
                        ` : remaining > 0 && paid > 0 ? `
                          <div>
                            <span class="font-black text-amber-600 text-[13px]">Rs. ${Math.round(remaining).toLocaleString()}</span>
                            <div class="text-[10px] font-bold text-amber-700/80">Partial due</div>
                            ${Number(e.previous_unpaid) > 0 ? `
                              <div class="text-[9.5px] font-bold text-amber-600 mt-0.5">(incl. Rs. ${Math.round(e.previous_unpaid).toLocaleString()} prev unpaid)</div>
                            ` : ''}
                          </div>
                        ` : `
                          <div>
                            <span class="font-black text-rose-600 text-[13px]">Rs. ${Math.round(remaining).toLocaleString()}</span>
                            <div class="text-[10px] font-bold text-rose-700/80">Unpaid</div>
                            ${Number(e.previous_unpaid) > 0 ? `
                              <div class="text-[9.5px] font-bold text-amber-600 mt-0.5">(incl. Rs. ${Math.round(e.previous_unpaid).toLocaleString()} prev unpaid)</div>
                            ` : ''}
                          </div>
                        `}
                      </td>
                      <td class="py-3 px-3.5 text-center border-r border-slate-200">
                        <span class="px-2 py-0.5 text-[10.5px] font-black rounded-lg ${e.status === 'inactive' ? 'bg-slate-100 text-slate-400 border border-slate-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}">
                          ${e.status === 'inactive' ? 'Inactive' : 'Active'}
                        </span>
                      </td>
                      <td class="py-3 px-3.5 text-center">
                        <div class="flex items-center justify-center gap-1.5">
                          <button type="button" onclick="Employees.openPaySalaryModal(${e.id})" title="Pay Salary to ${e.full_name}"
                                  class="h-7 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 font-black text-[11px] flex items-center gap-1 transition-all cursor-pointer active:scale-95 shadow-2xs">
                            <i data-lucide="banknote" class="w-3.5 h-3.5"></i>
                            <span>Pay</span>
                          </button>
                          <button type="button" onclick="Employees.openEditEmployeeModal(${e.id})" title="Edit Employee"
                                  class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-all cursor-pointer active:scale-95">
                            <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                          </button>
                          <button type="button" onclick="Employees.deleteEmployee(${e.id}, '${(e.full_name || '').replace(/'/g, "\\'")}')" title="Delete Employee"
                                  class="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center transition-all cursor-pointer active:scale-95">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  onSearch(val) {
    this.searchQuery = (val || '').trim();
    this.loadData();
  },

  onStatusChange(val) {
    this.statusFilter = val;
    this.loadData();
  },

  // -----------------------------------------------------------------------------------------
  // SUB-TAB 2: MONTHLY ATTENDANCE SHEET (EXCEL MATRIX VIEW)
  // -----------------------------------------------------------------------------------------
  renderAttendanceView(container) {
    if (container) container.innerHTML = this.getAttendanceViewHtml();
  },

  getAttendanceViewHtml() {
    const att = this.attendanceData || { daysInMonth: 30, employees: [] };
    const daysInMonth = att.daysInMonth || 30;
    const emps = (att.employees || []).filter(e => e.status !== 'inactive' || Object.keys(e.attendance || {}).length > 0);

    const [y, m] = (this.selectedMonth || '').split('-');
    const yearNum = parseInt(y, 10) || new Date().getFullYear();
    const monthNum = parseInt(m, 10) || (new Date().getMonth() + 1);
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const monthLabel = monthNames[monthNum - 1] ? `${monthNames[monthNum - 1]} ${yearNum}` : (this.selectedMonth || '');

    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const hasPwd = this.hasActionPassword();

    return `
      <div class="space-y-3">
        <!-- Attendance Control & Legend Bar -->
        <div class="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <button type="button" onclick="Employees.shiftMonth(-1)" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-all cursor-pointer active:scale-95" title="Previous Month">
              <i data-lucide="chevron-left" class="w-4 h-4"></i>
            </button>
            <div class="font-black text-slate-900 text-sm px-2">
              📅 ${monthLabel} Attendance Sheet
            </div>
            <button type="button" onclick="Employees.shiftMonth(1)" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-all cursor-pointer active:scale-95" title="Next Month">
              <i data-lucide="chevron-right" class="w-4 h-4"></i>
            </button>
            <div id="emp-att-reset-filter-wrap" class="shrink-0 flex items-center">
              ${this.isFilteredFromCurrent() ? `
                <button type="button" onclick="Employees.resetToCurrent()" 
                        class="w-7 h-7 rounded-xl flex items-center justify-center bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 hover:border-rose-300 shadow-2xs transition-all cursor-pointer active:scale-95 ml-1" 
                        title="Go back to current month">
                  <i data-lucide="x" class="w-4 h-4 stroke-[2.5]"></i>
                </button>
              ` : ''}
            </div>
          </div>

          <!-- Status Legend -->
          <div class="flex flex-wrap items-center gap-1.5 text-xs font-bold select-none">
            <span class="text-[10.5px] font-black uppercase text-slate-600 mr-1">Legend:</span>
            <span class="px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300 font-black">P = Present (incl. OT)</span>
            <span class="px-2.5 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-300 font-black">A = Absent</span>
            <span class="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300 font-black">HD = Half Day</span>
            <span class="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-400 border border-slate-200 font-bold">· = Unmarked</span>
          </div>

          <!-- Quick Actions & Lock Status -->
          <div class="flex items-center gap-2">
            ${hasPwd ? `
              ${this._unlockedPastAttendance ? `
                <button type="button" onclick="Employees.relockPastAttendance()" class="h-8 px-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95" title="Past dates attendance is unlocked. Click to re-lock.">
                  <i data-lucide="unlock" class="w-3.5 h-3.5 text-emerald-600"></i>
                  <span>Past Unlocked</span>
                </button>
              ` : `
                <button type="button" onclick="Employees.unlockPastAttendance()" class="h-8 px-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95" title="Past dates attendance is locked. Click to enter 2nd password to unlock.">
                  <i data-lucide="lock" class="w-3.5 h-3.5 text-amber-600"></i>
                  <span>Past Locked</span>
                </button>
              `}
            ` : ''}

            <button type="button" onclick="Employees.markAllPresentToday()" class="h-8 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-black text-xs rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95" title="Mark all active staff Present for Today">
              <i data-lucide="check-check" class="w-3.5 h-3.5 text-emerald-600"></i>
              <span>Mark All Present Today</span>
            </button>
          </div>
        </div>

        <!-- Excel-Like Matrix Table Container -->
        <div class="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div class="overflow-x-auto max-h-[calc(100vh-320px)] custom-scrollbar">
            <table class="text-center border-separate border-spacing-0 text-xs select-none min-w-full">
              <thead>
                <tr class="bg-slate-100 text-[10.5px] font-black text-slate-700 tracking-wider uppercase">
                  <!-- Frozen Column: Index -->
                  <th class="py-2.5 px-1 text-center sticky left-0 z-20 bg-slate-100 border-b border-r border-slate-300 text-slate-500 font-black text-[10.5px] uppercase tracking-wider select-none"
                      style="width: 38px; min-width: 38px; max-width: 38px;">#</th>
                  <!-- Frozen Column: Employee -->
                  <th class="py-2.5 px-3 text-left sticky z-20 bg-slate-100 border-b border-r-2 border-slate-300 shadow-sm text-slate-800 font-black text-[10.5px] uppercase tracking-wider select-none"
                      style="left: 38px; width: 155px; min-width: 155px; max-width: 155px;">
                    Employee Name
                  </th>

                  <!-- Day Columns (1..daysInMonth) -->
                  ${Array.from({ length: daysInMonth }, (_, i) => {
                    const dayNum = i + 1;
                    const dateStr = `${this.selectedMonth}-${String(dayNum).padStart(2, '0')}`;
                    const dObj = new Date(yearNum, monthNum - 1, dayNum);
                    const dayOfWeek = dObj.toLocaleDateString('en-US', { weekday: 'narrow' }); // M, T, W...
                    const isToday = dateStr === todayStr;
                    const isSunday = dObj.getDay() === 0;
                    const isFriday = dObj.getDay() === 5;

                    return `
                      <th class="py-1 px-0.5 border-b border-r border-slate-200 select-none ${isToday ? 'bg-amber-100 text-amber-950 font-black border-l-2 border-r-2 border-amber-400 shadow-xs ring-1 ring-amber-400/50' : isSunday ? 'bg-slate-100/70 text-slate-500 font-bold' : isFriday ? 'bg-emerald-50/50 text-emerald-800 font-bold' : 'bg-slate-50 text-slate-600 font-bold'}"
                          style="width: 34px; min-width: 34px; max-width: 34px;" title="${dateStr}${isToday ? ' (Current Date - Today)' : ''}">
                        <div class="${isToday ? 'text-[12px] leading-tight font-black text-amber-950 bg-amber-200/70 rounded px-0.5 shadow-2xs' : 'text-[10.5px] leading-tight font-bold text-slate-700'}">${dayNum}</div>
                        <div class="${isToday ? 'text-[9px] font-black text-amber-800 uppercase leading-none mt-0.5' : 'text-[8.5px] font-semibold text-slate-400 uppercase leading-none mt-0.5'}">${dayOfWeek}</div>
                      </th>
                    `;
                  }).join('')}

                  <!-- Summary Columns -->
                  <th class="py-2.5 px-2 bg-emerald-100 text-emerald-950 border-b border-l-2 border-emerald-300 text-[11px] font-black select-none text-center"
                      style="width: 44px; min-width: 44px;" title="Total Present Days (including Overtime)">P</th>
                  <th class="py-2.5 px-2 bg-rose-100 text-rose-950 border-b border-l border-rose-300 text-[11px] font-black select-none text-center"
                      style="width: 44px; min-width: 44px;" title="Total Absent Days (A)">A</th>
                  <th class="py-2.5 px-2 bg-amber-100 text-amber-950 border-b border-l border-amber-300 text-[11px] font-black select-none text-center"
                      style="width: 44px; min-width: 44px;" title="Total Half Days (HD)">HD</th>
                  <th class="py-2.5 px-2 bg-blue-100 text-blue-950 border-b border-l border-blue-300 text-[11px] font-black select-none text-center"
                      style="width: 44px; min-width: 44px;" title="Total Overtime Days (OT) & Extra Hours">OT</th>
                </tr>
              </thead>
              <tbody>
                ${emps.length === 0 ? `
                  <tr>
                    <td colspan="${daysInMonth + 6}" class="py-12 text-center text-slate-400 font-bold border-b border-slate-200">
                      No active employees found for attendance marking.
                    </td>
                  </tr>
                ` : emps.map((emp, idx) => {
                  const empAtt = emp.attendance || {};
                  const sum = emp.summary || { present: 0, absent: 0, halfDay: 0, overtime: 0 };

                  return `
                    <tr class="hover:bg-slate-50/80 transition-colors">
                      <!-- Sticky index -->
                      <td class="py-1.5 px-1 text-center sticky left-0 z-10 bg-white border-b border-r border-slate-200 text-slate-600 font-bold text-xs select-none"
                          style="width: 38px; min-width: 38px; max-width: 38px;">
                        ${idx + 1}
                      </td>
                      <!-- Sticky Employee Name with In-Front Counters & Individual Print Button -->
                      <td class="py-1.5 px-2.5 text-left sticky z-10 bg-white border-b border-r-2 border-slate-300 shadow-sm font-black text-slate-900 text-xs select-none truncate"
                          style="left: 38px; width: 165px; min-width: 165px; max-width: 165px;">
                        <div class="flex items-center justify-between gap-1">
                          <div class="font-black text-slate-900 truncate max-w-[125px]" title="${emp.full_name}">${emp.full_name}</div>
                          <button type="button" onclick="event.stopPropagation(); Employees.printSingleEmployeeAttendance(${emp.id})"
                                  class="w-5 h-5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                  title="Print Attendance Slip for ${emp.full_name}">
                            <i data-lucide="printer" class="w-3 h-3"></i>
                          </button>
                        </div>
                        <div id="att-mini-${emp.id}" class="text-[9.5px] font-bold flex items-center gap-1 text-slate-400 mt-0.5 tracking-tight select-none">
                          <span class="text-emerald-700" title="Present Days (including Overtime)">P:<b id="att-mini-p-${emp.id}">${sum.present || 0}</b></span>
                          <span>&bull;</span>
                          <span class="text-rose-700" title="Absent Days">A:<b id="att-mini-a-${emp.id}">${sum.absent || 0}</b></span>
                          <span>&bull;</span>
                          <span class="text-amber-700" title="Half Days">HD:<b id="att-mini-hd-${emp.id}">${sum.halfDay || sum.hd || 0}</b></span>
                          <span>&bull;</span>
                          <span class="text-blue-700" title="Overtime Days & Hours">OT:<b id="att-mini-ot-${emp.id}">${sum.overtime || sum.ot || 0}${sum.otHours ? ` (${sum.otHours}h)` : ''}</b></span>
                        </div>
                      </td>

                      <!-- Day Cells -->
                      ${Array.from({ length: daysInMonth }, (_, i) => {
                        const dayNum = i + 1;
                        const dateStr = `${this.selectedMonth}-${String(dayNum).padStart(2, '0')}`;
                        const st = empAtt[dateStr] || '';
                        const det = emp.attendanceDetails ? emp.attendanceDetails[dateStr] : null;
                        const isToday = dateStr === todayStr;
                        const isPast = dateStr < todayStr;
                        const isLockedCell = isPast && hasPwd && !this._unlockedPastAttendance;

                        return `
                          <td class="p-0.5 border-b border-r ${isToday ? 'bg-amber-50/80 border-l-2 border-r-2 border-amber-300 shadow-2xs' : 'border-slate-100/70 bg-slate-50/20'}"
                              style="width: 34px; min-width: 34px; max-width: 34px;">
                            <button type="button" onclick="Employees.openAttendanceModal(${emp.id}, '${dateStr}')"
                                    id="att-cell-${emp.id}-${dateStr}"
                                    title="${emp.full_name} on ${dateStr}: ${this.getAttendanceTooltip(st, det)}${isLockedCell ? ' (Locked - Click to authorize with 2nd password)' : ''}"
                                    class="w-7 h-7 mx-auto rounded flex items-center justify-center font-black text-[11px] leading-none transition-all cursor-pointer active:scale-90 ${isLockedCell ? 'opacity-85 ' : ''}${this.getAttendanceCellClasses(st, isToday, isPast, det)}">
                              ${this.getAttendanceCellContent(st, det, isToday, isPast)}
                            </button>
                          </td>
                        `;
                      }).join('')}

                      <!-- Summary Row Cells -->
                      <td id="att-sum-p-${emp.id}" class="py-1.5 px-2 bg-emerald-50/50 text-emerald-800 font-black border-b border-l-2 border-emerald-200 tabular-nums text-center text-xs" style="width: 44px; min-width: 44px;">${sum.present || 0}</td>
                      <td id="att-sum-a-${emp.id}" class="py-1.5 px-2 bg-rose-50/50 text-rose-800 font-black border-b border-l border-rose-200 tabular-nums text-center text-xs" style="width: 44px; min-width: 44px;">${sum.absent || 0}</td>
                      <td id="att-sum-hd-${emp.id}" class="py-1.5 px-2 bg-amber-50/50 text-amber-800 font-black border-b border-l border-amber-200 tabular-nums text-center text-xs" style="width: 44px; min-width: 44px;">${sum.halfDay || sum.hd || 0}</td>
                      <td id="att-sum-ot-${emp.id}" class="py-1.5 px-2 bg-blue-50/50 text-blue-800 font-black border-b border-l border-blue-200 tabular-nums text-center text-xs" style="width: 50px; min-width: 50px;">${sum.overtime || sum.ot || 0}${sum.otHours ? `<div class="text-[9.5px] text-blue-600 font-bold leading-tight mt-0.5">${sum.otHours}h</div>` : ''}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <div class="p-3 bg-slate-50 border-t border-slate-200 text-xs font-semibold text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span>💡 <b>Attendance Marking</b>: Click any cell to select <span class="font-bold text-emerald-700">Present (P)</span> (with optional Overtime hours &amp; rate), <span class="font-bold text-rose-700">Absent (A)</span>, or <span class="font-bold text-amber-700">Half Day (HD)</span>.</span>
              ${hasPwd ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${this._unlockedPastAttendance ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-amber-100 text-amber-800 border border-amber-200'}"><i data-lucide="${this._unlockedPastAttendance ? 'unlock' : 'lock'}" class="w-3 h-3"></i> ${this._unlockedPastAttendance ? 'Past attendance unlocked' : 'Past attendance locked with 2nd password'}</span>` : ''}
            </div>
            <div class="text-slate-400 text-[11px]">
              Active Employees: ${emps.length}
            </div>
          </div>
        </div>
      </div>
    `;
  },

  getAttendanceCellContent(status, det = null, isToday = false, isPast = false) {
    if (!status || status === '·') return '&middot;';
    const s = String(status);
    let otH = det ? Number(det.overtime_hours) : 0;
    if (!otH && (s.startsWith('OT') || s.includes('OT'))) {
      const m = s.match(/OT[-:]?(\d+(?:\.\d+)?)/i);
      if (m) otH = parseFloat(m[1]);
    }
    if (otH && otH > 0) {
      if (isToday) {
        return `<div class="flex flex-col items-center justify-center leading-none">
          <span class="text-[9.5px] font-black text-white leading-none">P</span>
          <span class="text-[7.5px] font-black text-emerald-100 leading-tight tracking-tighter mt-0.5">+${otH}h</span>
        </div>`;
      }
      return `<div class="flex flex-col items-center justify-center leading-none">
        <span class="text-[9.5px] font-black text-emerald-900 leading-none">P</span>
        <span class="text-[7.5px] font-black text-emerald-700 leading-tight tracking-tighter mt-0.5">+${otH}h</span>
      </div>`;
    }
    if (s.startsWith('OT')) return 'P';
    return status;
  },

  getAttendanceTooltip(status, det = null) {
    if (!status || status === '·') return 'Unmarked';
    const s = String(status);
    let otH = det ? Number(det.overtime_hours) : 0;
    let otAmt = det ? Number(det.overtime_amount) : 0;
    if (!otH && (s.startsWith('OT') || s.includes('OT'))) {
      const m = s.match(/OT[-:]?(\d+(?:\.\d+)?)/i);
      if (m) otH = parseFloat(m[1]);
    }
    if (s === 'P' || s.startsWith('OT')) {
      if (otH && otH > 0) {
        return `Present + ${otH}h Overtime${otAmt ? ` (Rs. ${Math.round(otAmt)})` : ''}`;
      }
      return 'Present';
    }
    if (s === 'A') return 'Absent';
    if (s === 'HD') return 'Half Day (50% daily salary)';
    return status;
  },

  getAttendanceCellClasses(status, isToday = false, isPast = false, det = null) {
    const s = String(status || '');
    let otH = det ? Number(det.overtime_hours) : 0;
    if (!otH && (s.startsWith('OT') || s.includes('OT'))) {
      const m = s.match(/OT[-:]?(\d+(?:\.\d+)?)/i);
      if (m) otH = parseFloat(m[1]);
    }

    if (isToday) {
      if (s === 'P' || s.startsWith('OT')) {
        return 'bg-emerald-600 text-white font-black shadow-xs ring-2 ring-emerald-300 border border-emerald-700 scale-105';
      }
      if (s === 'A') return 'bg-rose-600 text-white font-black shadow-xs ring-2 ring-rose-300 border border-rose-700 scale-105';
      if (s === 'HD') return 'bg-amber-500 text-white font-black shadow-xs ring-2 ring-amber-300 border border-amber-600 scale-105';
      return 'bg-amber-100 text-amber-900 border-2 border-dashed border-amber-400 font-black hover:bg-amber-200';
    }

    if (isPast) {
      if (s === 'P' || s.startsWith('OT')) {
        return 'bg-emerald-50 text-emerald-800 border border-emerald-300 font-black hover:bg-emerald-100 shadow-2xs';
      }
      if (s === 'A') return 'bg-rose-50 text-rose-800 border border-rose-300 font-black hover:bg-rose-100 shadow-2xs';
      if (s === 'HD') return 'bg-amber-50 text-amber-800 border border-amber-300 font-black hover:bg-amber-100 shadow-2xs';
      return 'bg-transparent text-slate-400 hover:bg-slate-100 hover:text-slate-600 font-bold';
    }

    // Future / upcoming dates in month
    if (s === 'P' || s.startsWith('OT')) {
      return 'bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold';
    }
    if (s === 'A') return 'bg-rose-100 text-rose-800 border border-rose-300 font-bold';
    if (s === 'HD') return 'bg-amber-100 text-amber-800 border border-amber-300 font-bold';
    return 'bg-transparent text-slate-300 hover:bg-slate-100 hover:text-slate-500 font-medium';
  },

  hasActionPassword() {
    const pwd = window.storage ? window.storage.get('action_password') : null;
    return Boolean(pwd && String(pwd).trim());
  },

  unlockPastAttendance() {
    app.authorizeAction(() => {
      this._unlockedPastAttendance = true;
      app.showToast('Past attendance editing unlocked for this session.', 'success');
      this.renderActiveView();
    }, 'editing past attendance records');
  },

  relockPastAttendance() {
    this._unlockedPastAttendance = false;
    app.showToast('Past attendance re-locked.', 'info');
    this.renderActiveView();
  },

  async cycleAttendance(employeeId, dateStr) {
    this.openAttendanceModal(employeeId, dateStr);
  },

  async openAttendanceModal(employeeId, dateStr) {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const isPast = dateStr < todayStr;

    if (isPast && this.hasActionPassword() && !this._unlockedPastAttendance) {
      app.authorizeAction(() => {
        this._unlockedPastAttendance = true;
        this.renderActiveView();
        this._renderAttendanceSelectModal(employeeId, dateStr);
      }, `editing locked past attendance for ${dateStr}`);
      return;
    }

    this._renderAttendanceSelectModal(employeeId, dateStr);
  },

  _renderAttendanceSelectModal(employeeId, dateStr) {
    const modalBox = document.getElementById('emp-modals-container');
    if (!modalBox) return;

    const emp = (this.attendanceData && this.attendanceData.employees)
      ? this.attendanceData.employees.find(e => e.id === employeeId)
      : (this.employees || []).find(e => e.id === employeeId);
    const empName = emp ? emp.full_name : 'Employee';
    const empRole = emp?.role || 'Staff';

    const currentStatus = (emp?.attendance && emp.attendance[dateStr]) || '';
    const det = emp?.attendanceDetails ? emp.attendanceDetails[dateStr] : null;

    let currentOtHours = det ? (Number(det.overtime_hours) || 0) : 0;
    let currentOtRate = det ? (Number(det.overtime_rate) || 0) : (emp ? (Number(emp.overtime_rate) || 0) : 0);
    let baseStatus = currentStatus;
    if (currentStatus.startsWith('OT')) {
      baseStatus = 'P';
      const m = currentStatus.match(/OT[-:]?(\d+(?:\.\d+)?)/i);
      if (m && !currentOtHours) currentOtHours = parseFloat(m[1]);
    }
    let currentOtAmount = det ? Number(det.overtime_amount) : (currentOtHours * currentOtRate);
    const initialSelection = (baseStatus === 'A' || baseStatus === 'HD' || baseStatus === 'P') ? baseStatus : (baseStatus ? 'P' : 'P');

    this._attModalState = {
      employeeId,
      dateStr,
      empName,
      selectedStatus: initialSelection,
      currentStatus,
      otHours: currentOtHours,
      otRate: currentOtRate,
      otAmount: currentOtAmount
    };

    const [yr, mo, da] = dateStr.split('-').map(Number);
    const dObj = new Date(yr, mo - 1, da);
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const mNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const formattedDate = `${dayNames[dObj.getDay()]}, ${da} ${mNames[mo - 1]} ${yr}`;

    modalBox.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1200] p-4" onclick="if(event.target===this) Employees.closeModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          <!-- Modal Header -->
          <div class="p-4 px-6 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
                <i data-lucide="calendar-check-2" class="w-5 h-5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900">Mark Attendance</h3>
                <p class="text-[11px] font-semibold text-slate-500">${empName} &bull; ${empRole} &bull; ${formattedDate}</p>
              </div>
            </div>
            <button type="button" onclick="Employees.closeModal()" class="w-8 h-8 rounded-xl bg-slate-200/60 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-colors" title="Close (Esc)">
              <i data-lucide="x" class="w-4 h-4"></i>
            </button>
          </div>

          <!-- Form Body -->
          <div class="p-6 space-y-4">
            <!-- Current Status Notice -->
            <div class="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs">
              <span class="text-slate-500 font-bold uppercase text-[10.5px] tracking-wider">Current Status:</span>
              <div id="att-modal-current-badge">${this.getAttendanceStatusBadgeHtml(currentStatus, det)}</div>
            </div>

            <!-- Options Section -->
            <div>
              <div class="flex items-center justify-between mb-2">
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider">Select Attendance Status *</label>
                <span class="text-[10px] text-slate-400 font-semibold">Double-click to save immediately</span>
              </div>

              <!-- 3 Primary Option Cards (3 Columns) -->
              <div class="grid grid-cols-3 gap-2">
                <!-- 1. Present (P) -->
                <button type="button" onclick="Employees.selectAttendanceStatus('P')" ondblclick="Employees.confirmAttendanceModal()" id="att-btn-opt-P"
                        class="p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between relative group ${initialSelection === 'P' ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/30 shadow-xs' : 'border-slate-200 bg-white hover:border-emerald-300 hover:bg-slate-50'}">
                  <div class="flex items-center justify-between mb-1">
                    <span class="w-6 h-6 rounded-lg bg-emerald-600 text-white font-black text-xs flex items-center justify-center shadow-2xs">P</span>
                    <span class="att-check-indicator ${initialSelection === 'P' ? '' : 'hidden'} text-emerald-600">
                      <i data-lucide="check-circle" class="w-3.5 h-3.5"></i>
                    </span>
                  </div>
                  <div class="font-black text-slate-900 text-xs">Present</div>
                  <div class="text-[9.5px] font-semibold text-slate-500 leading-tight">Full day</div>
                </button>

                <!-- 2. Absent (A) -->
                <button type="button" onclick="Employees.selectAttendanceStatus('A')" ondblclick="Employees.confirmAttendanceModal()" id="att-btn-opt-A"
                        class="p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between relative group ${initialSelection === 'A' ? 'border-rose-600 bg-rose-50/70 ring-2 ring-rose-500/30 shadow-xs' : 'border-slate-200 bg-white hover:border-rose-300 hover:bg-slate-50'}">
                  <div class="flex items-center justify-between mb-1">
                    <span class="w-6 h-6 rounded-lg bg-rose-600 text-white font-black text-xs flex items-center justify-center shadow-2xs">A</span>
                    <span class="att-check-indicator ${initialSelection === 'A' ? '' : 'hidden'} text-rose-600">
                      <i data-lucide="check-circle" class="w-3.5 h-3.5"></i>
                    </span>
                  </div>
                  <div class="font-black text-slate-900 text-xs">Absent</div>
                  <div class="text-[9.5px] font-semibold text-slate-500 leading-tight">Unpaid day</div>
                </button>

                <!-- 3. Half Day (HD) -->
                <button type="button" onclick="Employees.selectAttendanceStatus('HD')" ondblclick="Employees.confirmAttendanceModal()" id="att-btn-opt-HD"
                        class="p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between relative group ${initialSelection === 'HD' ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/30 shadow-xs' : 'border-slate-200 bg-white hover:border-amber-300 hover:bg-slate-50'}">
                  <div class="flex items-center justify-between mb-1">
                    <span class="w-6 h-6 rounded-lg bg-amber-500 text-white font-black text-xs flex items-center justify-center shadow-2xs">HD</span>
                    <span class="att-check-indicator ${initialSelection === 'HD' ? '' : 'hidden'} text-amber-600">
                      <i data-lucide="check-circle" class="w-3.5 h-3.5"></i>
                    </span>
                  </div>
                  <div class="font-black text-slate-900 text-xs">Half Day</div>
                  <div class="text-[9.5px] font-semibold text-slate-500 leading-tight">50% salary</div>
                </button>
              </div>

              <!-- Overtime Section (Included in Present) -->
              <div id="att-ot-section" class="${initialSelection === 'P' ? '' : 'hidden'} mt-3 p-3.5 bg-blue-50/80 border border-blue-200 rounded-2xl space-y-2.5">
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-2">
                    <div class="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-black text-xs shadow-2xs">
                      <i data-lucide="clock" class="w-4 h-4"></i>
                    </div>
                    <div>
                      <h4 class="text-xs font-black text-blue-950">Overtime Hours (Optional)</h4>
                      <p class="text-[10px] text-blue-700 font-medium">Extra working hours for this present day</p>
                    </div>
                  </div>
                  <div id="att-ot-badge" class="px-2 py-0.5 rounded-lg text-xs font-black bg-blue-100 text-blue-900 border border-blue-300 tabular-nums">
                    OT: Rs. ${Math.round(currentOtAmount).toLocaleString()}
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-2.5">
                  <div>
                    <label class="block text-[10px] font-black uppercase text-blue-900 tracking-wider mb-1">Overtime Hours</label>
                    <input type="number" id="att-ot-hours-input" min="0" max="24" step="any"
                           value="${currentOtHours || ''}" placeholder="e.g. 2.5"
                           oninput="Employees.onOtFieldsChange()"
                           class="w-full px-3 py-1.5 bg-white border border-blue-300 rounded-xl text-xs font-black text-blue-950 outline-none focus:ring-2 focus:ring-blue-500 font-mono shadow-2xs">
                  </div>
                  <div>
                    <label class="block text-[10px] font-black uppercase text-blue-900 tracking-wider mb-1">Rate per Hour (Rs.)</label>
                    <input type="number" id="att-ot-rate-input" min="0" step="any"
                           value="${currentOtRate > 0 ? currentOtRate : ''}" placeholder="0"
                           oninput="Employees.onOtFieldsChange()"
                           class="w-full px-3 py-1.5 bg-white border border-blue-300 rounded-xl text-xs font-black text-blue-950 outline-none focus:ring-2 focus:ring-blue-500 font-mono shadow-2xs">
                  </div>
                </div>

                <div id="att-ot-preview" class="text-[11px] font-bold text-blue-800 flex items-center justify-between bg-white/70 border border-blue-200/60 rounded-xl px-2.5 py-1.5">
                  <span>Calculated Overtime: <b id="att-ot-amount-calc" class="text-blue-950 tabular-nums">Rs. ${Math.round(currentOtAmount).toLocaleString()}</b></span>
                  <span class="text-[10px] text-blue-600 font-semibold">+ Added to Payable Salary</span>
                </div>
              </div>

              <!-- Clear Option -->
              <button type="button" onclick="Employees.selectAttendanceStatus('')" id="att-btn-opt-CLEAR"
                      class="w-full mt-2.5 p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-between ${initialSelection === '' ? 'border-slate-400 bg-slate-100 text-slate-900 ring-2 ring-slate-300' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}">
                <div class="flex items-center gap-2">
                  <span class="w-6 h-6 rounded-lg bg-slate-200 text-slate-600 font-black text-xs flex items-center justify-center">&middot;</span>
                  <span>Clear Attendance / Unmarked</span>
                </div>
                <span class="att-check-indicator ${initialSelection === '' ? '' : 'hidden'} text-slate-700">
                  <i data-lucide="check-circle" class="w-4 h-4"></i>
                </span>
              </button>
            </div>

            <!-- Footer Action Buttons -->
            <div class="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span class="text-[10px] text-slate-400 font-medium">1=P, 2=A, 3=HD, 0=Clear</span>
              <div class="flex items-center gap-2">
                <button type="button" onclick="Employees.closeModal()" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer">
                  Cancel
                </button>
                <button type="button" id="att-modal-confirm-btn" onclick="Employees.confirmAttendanceModal()" class="px-5 py-2 ${this.getAttendanceConfirmButtonClass(initialSelection)} active:scale-95 text-white font-black rounded-xl text-xs transition-all cursor-pointer shadow-2xs flex items-center gap-1.5">
                  <i data-lucide="check" class="w-4 h-4"></i>
                  <span id="att-modal-confirm-label">${this.getAttendanceConfirmLabel(initialSelection, currentOtHours, currentOtAmount)}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons();

    if (this._attKeydownHandler) {
      document.removeEventListener('keydown', this._attKeydownHandler);
    }
    this._attKeydownHandler = (e) => {
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.id === 'att-ot-hours-input' || activeEl.id === 'att-ot-rate-input')) {
        if (e.key === 'Enter') {
          e.preventDefault();
          Employees.confirmAttendanceModal();
        } else if (e.key === 'Escape') {
          Employees.closeModal();
        }
        return;
      }

      if (e.key === 'Escape') {
        Employees.closeModal();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        Employees.confirmAttendanceModal();
      } else if (e.key === 'p' || e.key === 'P' || e.key === '1') {
        Employees.selectAttendanceStatus('P');
      } else if (e.key === 'a' || e.key === 'A' || e.key === '2') {
        Employees.selectAttendanceStatus('A');
      } else if (e.key === 'h' || e.key === 'H' || e.key === '3') {
        Employees.selectAttendanceStatus('HD');
      } else if (e.key === 'c' || e.key === 'C' || e.key === '0') {
        Employees.selectAttendanceStatus('');
      }
    };
    document.addEventListener('keydown', this._attKeydownHandler);
  },

  selectAttendanceStatus(status) {
    if (!this._attModalState) return;
    this._attModalState.selectedStatus = status;

    const otSection = document.getElementById('att-ot-section');
    if (otSection) {
      const isP = status === 'P';
      otSection.classList.toggle('hidden', !isP);
      if (isP) {
        setTimeout(() => {
          const inp = document.getElementById('att-ot-hours-input');
          if (inp) {
            inp.focus();
            if (inp.value) inp.select();
          }
        }, 50);
      }
    }

    const optKeys = [
      { key: 'P', borderClass: 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/30 shadow-xs', defaultClass: 'border-slate-200 bg-white hover:border-emerald-300 hover:bg-slate-50' },
      { key: 'A', borderClass: 'border-rose-600 bg-rose-50/70 ring-2 ring-rose-500/30 shadow-xs', defaultClass: 'border-slate-200 bg-white hover:border-rose-300 hover:bg-slate-50' },
      { key: 'HD', borderClass: 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/30 shadow-xs', defaultClass: 'border-slate-200 bg-white hover:border-amber-300 hover:bg-slate-50' }
    ];

    optKeys.forEach(opt => {
      const btn = document.getElementById(`att-btn-opt-${opt.key}`);
      if (btn) {
        const isSelected = this._attModalState.selectedStatus === opt.key;
        btn.className = `p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between relative group ${isSelected ? opt.borderClass : opt.defaultClass}`;
        const check = btn.querySelector('.att-check-indicator');
        if (check) check.classList.toggle('hidden', !isSelected);
      }
    });

    const clearBtn = document.getElementById('att-btn-opt-CLEAR');
    if (clearBtn) {
      const isClear = this._attModalState.selectedStatus === '';
      clearBtn.className = `w-full mt-2.5 p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-between ${isClear ? 'border-slate-400 bg-slate-100 text-slate-900 ring-2 ring-slate-300' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`;
      const check = clearBtn.querySelector('.att-check-indicator');
      if (check) check.classList.toggle('hidden', !isClear);
    }

    this.onOtFieldsChange();
    if (window.lucide) lucide.createIcons();
  },

  onOtFieldsChange() {
    if (!this._attModalState) return;
    const hInput = document.getElementById('att-ot-hours-input');
    const rInput = document.getElementById('att-ot-rate-input');
    const hours = Math.max(0, parseFloat(hInput?.value) || 0);
    const rate = Math.max(0, parseFloat(rInput?.value) || 0);
    const amount = Math.round(hours * rate * 100) / 100;

    this._attModalState.otHours = hours;
    this._attModalState.otRate = rate;
    this._attModalState.otAmount = amount;

    const badge = document.getElementById('att-ot-badge');
    if (badge) badge.textContent = `OT: Rs. ${Math.round(amount).toLocaleString()}`;

    const calcEl = document.getElementById('att-ot-amount-calc');
    if (calcEl) calcEl.textContent = `Rs. ${Math.round(amount).toLocaleString()} (${hours}h × Rs. ${rate}/hr)`;

    const status = this._attModalState.selectedStatus;
    const confirmBtn = document.getElementById('att-modal-confirm-btn');
    const confirmLabel = document.getElementById('att-modal-confirm-label');
    if (confirmBtn) {
      confirmBtn.className = `px-5 py-2 ${this.getAttendanceConfirmButtonClass(status)} active:scale-95 text-white font-black rounded-xl text-xs transition-all cursor-pointer shadow-2xs flex items-center gap-1.5`;
    }
    if (confirmLabel) {
      confirmLabel.textContent = this.getAttendanceConfirmLabel(status, hours, amount);
    }
  },

  getAttendanceStatusBadgeHtml(status, det = null) {
    if (!status || status === '·') {
      return '<span class="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-500 font-bold border border-slate-200 text-xs">&middot; Unmarked</span>';
    }
    const s = String(status);
    let otH = det ? Number(det.overtime_hours) : 0;
    let otAmt = det ? Number(det.overtime_amount) : 0;
    if (!otH && (s.startsWith('OT') || s.includes('OT'))) {
      const m = s.match(/OT[-:]?(\d+(?:\.\d+)?)/i);
      if (m) otH = parseFloat(m[1]);
    }
    if (s === 'P' || s.startsWith('OT')) {
      if (otH > 0) {
        return `<span class="px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-black border border-emerald-300 text-xs">P &bull; Present + ${otH}h OT${otAmt ? ` (Rs. ${Math.round(otAmt)})` : ''}</span>`;
      }
      return '<span class="px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-black border border-emerald-300 text-xs">P &bull; Present</span>';
    }
    if (s === 'A') {
      return '<span class="px-2.5 py-0.5 rounded-md bg-rose-100 text-rose-800 font-black border border-rose-300 text-xs">A &bull; Absent</span>';
    }
    if (s === 'HD') {
      return '<span class="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-800 font-black border border-amber-300 text-xs">HD &bull; Half Day (50% salary)</span>';
    }
    return `<span class="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold border border-slate-200 text-xs">${status}</span>`;
  },

  getAttendanceConfirmLabel(status, otHours = 0, otAmount = 0) {
    switch (status) {
      case 'P':
        return (Number(otHours) > 0)
          ? `Confirm: Present + ${otHours}h OT (+Rs. ${Math.round(otAmount).toLocaleString()})`
          : 'Confirm: Present (P)';
      case 'A': return 'Confirm: Absent (A)';
      case 'HD': return 'Confirm: Half Day (HD)';
      default: return 'Confirm: Clear Attendance';
    }
  },

  getAttendanceConfirmButtonClass(status) {
    switch (status) {
      case 'P': return 'bg-emerald-600 hover:bg-emerald-700';
      case 'A': return 'bg-rose-600 hover:bg-rose-700';
      case 'HD': return 'bg-amber-500 hover:bg-amber-600';
      default: return 'bg-slate-700 hover:bg-slate-800';
    }
  },

  async confirmAttendanceModal() {
    if (!this._attModalState) return;
    const { employeeId, dateStr, selectedStatus } = this._attModalState;
    let otHours = 0;
    let otRate = 0;
    let otAmount = 0;

    if (selectedStatus === 'P') {
      const hInput = document.getElementById('att-ot-hours-input');
      const rInput = document.getElementById('att-ot-rate-input');
      otHours = Math.max(0, parseFloat(hInput?.value) || 0);
      otRate = Math.max(0, parseFloat(rInput?.value) || 0);
      otAmount = Math.round(otHours * otRate * 100) / 100;
    }

    this.closeModal();
    await this._doSaveAttendance(employeeId, dateStr, selectedStatus, otHours, otRate, otAmount);
  },

  async _doSaveAttendance(employeeId, dateStr, status, otHours = 0, otRate = 0, otAmount = 0) {
    try {
      app.showLoading();
      const res = await window.api.setAttendance(employeeId, dateStr, status, '', otHours, otRate, otAmount);
      if (res && res.success) {
        let label = 'Cleared attendance';
        if (status === 'P') {
          label = otHours > 0 
            ? `Present + ${otHours}h Overtime (+Rs. ${Math.round(otAmount).toLocaleString()})` 
            : 'Present';
        } else if (status === 'A') {
          label = 'Absent';
        } else if (status === 'HD') {
          label = 'Half Day (adds 50% daily salary)';
        }
        app.showToast(`Updated attendance: ${label} (${dateStr})`, 'success');
        await this.loadData();
      } else {
        app.showAlert({ title: 'Error', message: (res && res.error) || 'Failed to save attendance.' });
      }
    } catch (err) {
      console.error('Error saving attendance:', err);
      app.showAlert({ title: 'Error', message: 'Failed to save attendance.' });
    } finally {
      app.hideLoading();
    }
  },

  async markAllPresentToday() {
    const todayStr = new Date().toISOString().split('T')[0];
    const emps = ((this.attendanceData && this.attendanceData.employees) || []).filter(e => e.status !== 'inactive');
    if (emps.length === 0) return;

    app.showConfirm({
      title: 'Mark All Present Today?',
      message: `Are you sure you want to mark all <b>${emps.length}</b> active employees as <b>Present</b> for today (<b>${todayStr}</b>)?`,
      confirmText: 'Mark All Present',
      confirmColor: 'emerald',
      onConfirm: async () => {
        const records = emps.map(e => ({ employee_id: e.id, status: 'P' }));
        try {
          app.showLoading();
          await window.api.bulkSetAttendance(todayStr, records);
          app.showToast('All active employees marked Present for today!', 'success');
          await this.loadData();
        } catch (err) {
          console.error('Error marking all present:', err);
          app.showAlert({ title: 'Error', message: 'Failed to bulk mark attendance.' });
        } finally {
          app.hideLoading();
        }
      }
    });
  },

  shiftMonth(delta) {
    const [y, m] = this.selectedMonth.split('-').map(Number);
    let newM = m + delta;
    let newY = y;
    if (newM > 12) {
      newM = 1;
      newY++;
    } else if (newM < 1) {
      newM = 12;
      newY--;
    }
    this.selectedMonth = `${newY}-${String(newM).padStart(2, '0')}`;
    const sel = document.getElementById('emp-month-select');
    if (sel) sel.value = this.selectedMonth;
    this.updateResetButton();
    this.loadData();
  },

  // -----------------------------------------------------------------------------------------
  // SUB-TAB 3: SALARY PAYMENT HISTORY LEDGER
  // -----------------------------------------------------------------------------------------
  renderHistoryView(container) {
    if (container) container.innerHTML = this.getHistoryViewHtml();
  },

  getEmployeesForFilter() {
    const map = new Map();
    (this.allEmployees || []).forEach(e => {
      if (e && e.id) map.set(Number(e.id), e.full_name);
    });
    (this.employees || []).forEach(e => {
      if (e && e.id && !map.has(Number(e.id))) map.set(Number(e.id), e.full_name);
    });
    (this.payments || []).forEach(p => {
      if (p && p.employee_id && !map.has(Number(p.employee_id))) {
        map.set(Number(p.employee_id), p.employee_name || `Employee #${p.employee_id}`);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  },

  getFilteredPayments() {
    let list = this.payments || [];
    if (this.paymentEmployeeFilter && this.paymentEmployeeFilter !== 'all') {
      const empId = Number(this.paymentEmployeeFilter);
      list = list.filter(p => Number(p.employee_id) === empId);
    }
    if (this.paymentSearchQuery) {
      const q = this.paymentSearchQuery.toLowerCase().trim();
      list = list.filter(p =>
        (p.employee_name && p.employee_name.toLowerCase().includes(q)) ||
        (p.notes && p.notes.toLowerCase().includes(q)) ||
        (p.payment_method && p.payment_method.toLowerCase().includes(q)) ||
        (p.month && p.month.toLowerCase().includes(q)) ||
        String(p.amount || '').includes(q)
      );
    }
    return list;
  },

  renderPaymentRows() {
    const filteredPayments = this.getFilteredPayments();
    const empList = this.getEmployeesForFilter();
    const selectedEmpObj = empList.find(e => String(e.id) === String(this.paymentEmployeeFilter));
    const selectedEmpName = selectedEmpObj ? selectedEmpObj.name : null;
    const [y, m] = (this.selectedMonth || '').split('-');
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const monthLabel = monthNames[parseInt(m, 10) - 1] ? `${monthNames[parseInt(m, 10) - 1]} ${y}` : (this.selectedMonth || '');
    const scopeLabel = this.paymentScope === 'all' ? 'All History' : monthLabel;

    if (filteredPayments.length === 0) {
      return `
        <tr>
          <td colspan="9" class="py-12 text-center text-slate-400 font-bold">
            ${selectedEmpName ? `No salary payment transactions recorded for ${selectedEmpName} (${scopeLabel}).` : `No salary payment transactions recorded for ${scopeLabel}.`}
          </td>
        </tr>
      `;
    }

    return filteredPayments.map((p, idx) => `
      <tr class="hover:bg-slate-50/70 transition-colors">
        <td class="py-3 px-3.5 text-center text-slate-600 font-bold border-r border-slate-200">${idx + 1}</td>
        <td class="py-3 px-3.5 font-bold text-slate-800 border-r border-slate-200 whitespace-nowrap">${p.payment_date ? app.formatDateTime(p.payment_date, p.created_at) : 'N/A'}</td>
        <td class="py-3 px-3.5 border-r border-slate-200">
          <div class="font-black text-slate-900">${p.employee_name || 'Staff'}</div>
        </td>
        <td class="py-3 px-3.5 font-bold text-slate-700 border-r border-slate-200">${p.month}</td>
        <td class="py-3 px-3.5 text-right font-black text-emerald-600 text-[13px] tabular-nums border-r border-slate-200">
          Rs. ${Math.round(p.amount || 0).toLocaleString()}
        </td>
        <td class="py-3 px-3.5 border-r border-slate-200">
          <span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10.5px]">
            ${p.payment_method || 'Cash'}
          </span>
        </td>
        <td class="py-3 px-3.5 border-r border-slate-200">
          ${p.expense_id ? `
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black">
              <i data-lucide="check" class="w-3 h-3"></i> Expenses #${p.expense_id}
            </span>
          ` : `
            <span class="text-slate-300 italic text-[10px]">Unlinked</span>
          `}
        </td>
        <td class="py-3 px-3.5 text-slate-500 font-medium border-r border-slate-200">${p.notes || '<span class="text-slate-300 italic">-</span>'}</td>
        <td class="py-3 px-3.5 text-center whitespace-nowrap">
          <div class="flex items-center justify-center gap-1.5">
            <button type="button" onclick="Employees.printSinglePaymentSlip(${p.id})"
                    title="Print Payment Voucher"
                    class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs">
              <i data-lucide="printer" class="w-3.5 h-3.5"></i>
            </button>
            <button type="button" onclick="Employees.deletePayment(${p.id}, '${(p.employee_name || '').replace(/'/g, "\\'")}', ${p.amount})"
                    title="Delete payment (reverts Expense)"
                    class="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-2xs">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </td>
      </tr>
    `).join('');
  },

  async onPaymentEmployeeChange(val) {
    this.paymentEmployeeFilter = val;
    await this.reloadPayments();
  },

  async resetPaymentEmployeeFilter() {
    this.paymentEmployeeFilter = 'all';
    await this.reloadPayments();
  },

  async setPaymentScope(scope) {
    this.paymentScope = scope;
    await this.reloadPayments();
  },

  onPaymentSearch(val) {
    this.paymentSearchQuery = (val || '').trim();
    const tbody = document.getElementById('emp-payment-tbody');
    if (tbody) {
      tbody.innerHTML = this.renderPaymentRows();
      if (window.lucide) lucide.createIcons({ root: tbody });
    }
    const filteredPayments = this.getFilteredPayments();
    const total = filteredPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const totalEl = document.getElementById('emp-payment-total-disbursed');
    if (totalEl) totalEl.textContent = `Rs. ${Math.round(total).toLocaleString()}`;
    const countEl = document.getElementById('emp-payment-count-badge');
    if (countEl) countEl.textContent = `${filteredPayments.length} payment${filteredPayments.length === 1 ? '' : 's'} recorded`;
  },

  async reloadPayments() {
    try {
      const filters = {};
      if (this.paymentScope !== 'all') {
        filters.month = this.selectedMonth;
      }
      if (this.paymentEmployeeFilter && this.paymentEmployeeFilter !== 'all') {
        filters.employee_id = Number(this.paymentEmployeeFilter);
      }
      this.payments = (await window.api.getSalaryPayments(filters)) || [];
      const mainBox = document.getElementById('emp-main-content');
      if (mainBox && this.activeSubTab === 'history') {
        mainBox.innerHTML = this.getHistoryViewHtml();
        if (window.lucide) lucide.createIcons({ root: mainBox });
      }
    } catch (err) {
      console.error('Error reloading payments:', err);
    }
  },

  getHistoryViewHtml() {
    const filteredPayments = this.getFilteredPayments();
    const [y, m] = (this.selectedMonth || '').split('-');
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const monthLabel = monthNames[parseInt(m, 10) - 1] ? `${monthNames[parseInt(m, 10) - 1]} ${y}` : (this.selectedMonth || '');

    const totalPaid = filteredPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    const empList = this.getEmployeesForFilter();
    const selectedEmpObj = empList.find(e => String(e.id) === String(this.paymentEmployeeFilter));
    const selectedEmpName = selectedEmpObj ? selectedEmpObj.name : null;

    const employeeOptions = empList.map(e => `
      <option value="${e.id}" ${String(this.paymentEmployeeFilter) === String(e.id) ? 'selected' : ''}>${e.name}</option>
    `).join('');

    return `
      <div class="space-y-3">
        <!-- Header summary -->
        <div class="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <h3 class="text-sm font-black text-slate-900">
                Salary Payment Ledger ${selectedEmpName ? `— <span class="text-blue-600">${selectedEmpName}</span>` : ''}
              </h3>
              <span class="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${this.paymentScope === 'all' ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-600'}">
                ${this.paymentScope === 'all' ? 'All History' : monthLabel}
              </span>
            </div>
            <p class="text-xs text-slate-500 font-medium mt-0.5">All salary payouts are synchronized with Expenses in real time.</p>
          </div>
          <div class="text-right">
            <span class="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Disbursed:</span>
            <div id="emp-payment-total-disbursed" class="text-xl font-black text-emerald-600 tabular-nums">Rs. ${Math.round(totalPaid).toLocaleString()}</div>
          </div>
        </div>

        <!-- Filter & Search Bar -->
        <div class="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
          <div class="flex items-center gap-2 w-full md:w-auto flex-1 flex-wrap">
            <!-- Employee Filter Dropdown -->
            <div class="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs shadow-2xs">
              <i data-lucide="user" class="w-4 h-4 text-blue-600 shrink-0"></i>
              <span class="font-bold text-slate-500 text-[11px] uppercase tracking-wider">Employee:</span>
              <select id="emp-payment-employee-filter" onchange="Employees.onPaymentEmployeeChange(this.value)"
                      class="bg-transparent font-black text-slate-800 outline-none cursor-pointer pr-1">
                <option value="all" ${this.paymentEmployeeFilter === 'all' ? 'selected' : ''}>All Employees</option>
                ${employeeOptions}
              </select>
              ${this.paymentEmployeeFilter !== 'all' ? `
                <button type="button" onclick="Employees.resetPaymentEmployeeFilter()"
                        class="w-6 h-6 rounded-lg flex items-center justify-center bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-all cursor-pointer ml-1"
                        title="Clear employee filter (Show all employees)">
                  <i data-lucide="x" class="w-3.5 h-3.5 stroke-[2.5]"></i>
                </button>
              ` : ''}
            </div>

            <!-- Search input -->
            <div class="relative flex-1 min-w-[160px] max-w-xs">
              <i data-lucide="search" class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"></i>
              <input type="text" id="emp-payment-search" value="${this.paymentSearchQuery || ''}" oninput="Employees.onPaymentSearch(this.value)"
                     placeholder="Search notes, method, Rs..."
                     class="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-amber-500 transition-all">
            </div>

            <!-- Scope Toggle: Month vs All History -->
            <div class="flex items-center bg-slate-200/70 p-0.5 rounded-xl text-xs font-bold border border-slate-300/70 shadow-inner">
              <button type="button" onclick="Employees.setPaymentScope('month')"
                      class="px-2.5 py-1 rounded-lg transition-all cursor-pointer ${this.paymentScope !== 'all' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/80 font-black' : 'text-slate-700 hover:text-slate-950 hover:bg-white/60'}">
                ${monthLabel}
              </button>
              <button type="button" onclick="Employees.setPaymentScope('all')"
                      class="px-2.5 py-1 rounded-lg transition-all cursor-pointer ${this.paymentScope === 'all' ? 'bg-white text-slate-950 shadow-xs border border-slate-200/80 font-black' : 'text-slate-700 hover:text-slate-950 hover:bg-white/60'}">
                All History
              </button>
            </div>
          </div>

          <!-- Counter info -->
          <div id="emp-payment-count-badge" class="text-[11px] font-bold text-slate-500 shrink-0">
            ${filteredPayments.length} payment${filteredPayments.length === 1 ? '' : 's'} recorded
          </div>
        </div>

        <!-- Ledger Table -->
        <div class="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-slate-50/80 border-b border-slate-200 text-[11px] font-black uppercase text-slate-500 tracking-wider">
                  <th class="py-3 px-3.5 text-center w-12 border-r border-slate-200">#</th>
                  <th class="py-3 px-3.5 border-r border-slate-200">Date &amp; Time</th>
                  <th class="py-3 px-3.5 border-r border-slate-200">Employee</th>
                  <th class="py-3 px-3.5 border-r border-slate-200">Month</th>
                  <th class="py-3 px-3.5 text-right border-r border-slate-200">Amount</th>
                  <th class="py-3 px-3.5 border-r border-slate-200">Method</th>
                  <th class="py-3 px-3.5 border-r border-slate-200">Synced</th>
                  <th class="py-3 px-3.5 border-r border-slate-200">Notes</th>
                  <th class="py-3 px-3.5 text-center w-20">Actions</th>
                </tr>
              </thead>
              <tbody id="emp-payment-tbody" class="divide-y divide-slate-100 text-xs">
                ${this.renderPaymentRows()}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  async deletePayment(id, empName, amount) {
    app.authorizeAction(async () => {
      app.showConfirm({
        title: 'Delete Salary Payment?',
        message: `Are you sure you want to delete the salary payment of <b>Rs. ${amount.toLocaleString()}</b> for <b>${empName}</b>?<br><br><span class="text-rose-600 font-bold">Note: This will also automatically delete the corresponding expense entry from Salaries.</span>`,
        confirmText: 'Delete Payment',
        confirmColor: 'red',
        onConfirm: async () => {
          try {
            app.showLoading();
            const res = await window.api.deleteSalaryPayment(id);
            if (res && res.success) {
              app.showToast('Salary payment deleted & expense removed.', 'success');
              await this.loadData();
            } else {
              app.showAlert({ title: 'Error', message: (res && res.error) || 'Failed to delete payment.' });
            }
          } catch (err) {
            console.error('Error deleting salary payment:', err);
            app.showAlert({ title: 'Error', message: err.message || 'Error deleting salary payment.' });
          } finally {
            app.hideLoading();
          }
        }
      });
    }, 'delete salary payment');
  },

  async viewEmployeePayments(employeeId) {
    this.paymentEmployeeFilter = String(employeeId);
    this.activeSubTab = 'history';
    ['salaries', 'attendance', 'history'].forEach(t => {
      const btn = document.getElementById(`emp-tab-${t}`);
      if (btn) {
        if (t === 'history') {
          btn.className = 'px-3 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer flex items-center gap-1.5 bg-white shadow-2xs text-slate-900';
        } else {
          btn.className = 'px-3 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer flex items-center gap-1.5 text-slate-500 hover:text-slate-800';
        }
      }
    });
    await this.reloadPayments();
  },

  // -----------------------------------------------------------------------------------------
  // MODALS: ADD / EDIT EMPLOYEE
  // -----------------------------------------------------------------------------------------
  openAddEmployeeModal() {
    this.renderEmployeeModal(null);
  },

  async openEditEmployeeModal(id) {
    const emp = (this.employees || []).find(e => e.id === id);
    if (!emp) return;
    this.renderEmployeeModal(emp);
  },

  renderEmployeeModal(emp = null) {
    const isEdit = !!emp;
    const modalBox = document.getElementById('emp-modals-container');
    if (!modalBox) return;

    modalBox.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1200] p-4" onclick="if(event.target===this) Employees.closeModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          <!-- Modal Header -->
          <div class="p-4 px-6 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
                <i data-lucide="${isEdit ? 'user-pen' : 'user-plus'}" class="w-5 h-5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900">${isEdit ? 'Edit Employee' : 'Add New Employee'}</h3>
                <p class="text-[11px] font-semibold text-slate-500">Staff profile &amp; monthly salary configuration</p>
              </div>
            </div>
            <button type="button" onclick="Employees.closeModal()" class="w-8 h-8 rounded-xl bg-slate-200/60 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-colors">
              <i data-lucide="x" class="w-4 h-4"></i>
            </button>
          </div>

          <!-- Form Body -->
          <form id="emp-form" onsubmit="Employees.saveEmployee(event)" class="p-6 space-y-4 text-xs font-bold text-slate-700">
            <input type="hidden" id="emp-id" value="${isEdit ? emp.id : ''}">

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div class="sm:col-span-2">
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">Full Name *</label>
                <input type="text" id="emp-name" value="${isEdit ? (emp.full_name || '') : ''}" required placeholder="e.g. Muhammad Ali"
                       class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500">
              </div>

              <div>
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">Monthly Salary (Rs.) *</label>
                <input type="number" step="any" min="0" id="emp-salary" value="${isEdit ? (emp.salary || '') : ''}" required placeholder="e.g. 25000"
                       class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500">
              </div>

              <div>
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">Overtime Rate (Rs./hr)</label>
                <input type="number" step="any" min="0" id="emp-ot-rate" value="${isEdit ? (emp.overtime_rate || '') : ''}" placeholder="e.g. 100 (Default per hour)"
                       class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500">
              </div>

              <div>
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">Phone Number</label>
                <input type="text" id="emp-phone" value="${isEdit ? (emp.phone || '') : ''}" placeholder="0300-1234567"
                       class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500">
              </div>

              <div>
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">Joining Date</label>
                <input type="date" id="emp-date-joined" value="${isEdit && emp.date_joined ? emp.date_joined : new Date().toISOString().split('T')[0]}"
                       class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500">
              </div>

              <div>
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">Status</label>
                <select id="emp-status" onchange="Employees.onStatusSelectChange(this.value)" class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer">
                  <option value="active" ${!isEdit || emp.status === 'active' ? 'selected' : ''}>Active</option>
                  <option value="inactive" ${isEdit && emp.status === 'inactive' ? 'selected' : ''}>Inactive</option>
                </select>
              </div>

              <div id="emp-inactive-date-wrap" class="${isEdit && emp.status === 'inactive' ? '' : 'hidden'} sm:col-span-2">
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">Inactive From Date</label>
                <input type="date" id="emp-date-inactive" value="${isEdit && emp.date_inactive ? emp.date_inactive : new Date().toISOString().split('T')[0]}"
                       class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500">
                <p class="text-[10px] text-slate-400 mt-1 font-semibold">Salary is prorated up to this date in that month and stops thereafter until reactivated.</p>
              </div>

              <div class="sm:col-span-2">
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">Notes / Address</label>
                <input type="text" id="emp-notes" value="${isEdit ? (emp.notes || '') : ''}" placeholder="e.g. Hasan Abdal resident..."
                       class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500">
              </div>
            </div>

            <!-- Footer -->
            <div class="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button type="button" onclick="Employees.closeModal()" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer">
                Cancel
              </button>
              <button type="submit" class="px-5 py-2 bg-amber-500 hover:bg-amber-600 active:scale-95 text-slate-950 font-black rounded-xl text-xs transition-all cursor-pointer shadow-2xs">
                ${isEdit ? 'Save Changes' : 'Create Employee'}
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons();
  },

  onStatusSelectChange(status) {
    const wrap = document.getElementById('emp-inactive-date-wrap');
    if (wrap) {
      wrap.classList.toggle('hidden', status !== 'inactive');
    }
  },

  async saveEmployee(event) {
    event.preventDefault();
    const id = document.getElementById('emp-id')?.value;
    const fullName = document.getElementById('emp-name')?.value;
    const salary = document.getElementById('emp-salary')?.value;
    const overtimeRate = document.getElementById('emp-ot-rate')?.value;
    const phone = document.getElementById('emp-phone')?.value;
    const dateJoined = document.getElementById('emp-date-joined')?.value;
    const status = document.getElementById('emp-status')?.value;
    const dateInactive = document.getElementById('emp-date-inactive')?.value;
    const notes = document.getElementById('emp-notes')?.value;

    const data = {
      id: id ? parseInt(id, 10) : undefined,
      full_name: fullName,
      role: '',
      salary: parseFloat(salary) || 0,
      overtime_rate: parseFloat(overtimeRate) || 0,
      phone: phone,
      date_joined: dateJoined,
      status: status,
      date_inactive: status === 'inactive' ? dateInactive : undefined,
      cnic: '',
      notes: notes
    };

    try {
      app.showLoading();
      const res = await window.api.saveEmployee(data);
      if (res && res.success) {
        app.showToast(id ? 'Employee updated successfully' : 'Employee created successfully', 'success');
        this.closeModal();
        await this.loadData();
      } else {
        app.showAlert({ title: 'Error', message: (res && res.error) || 'Failed to save employee.' });
      }
    } catch (err) {
      console.error('Error saving employee:', err);
      app.showAlert({ title: 'Error', message: err.message || 'Error saving employee.' });
    } finally {
      app.hideLoading();
    }
  },

  async deleteEmployee(id, name) {
    app.authorizeAction(async () => {
      app.showConfirm({
        title: 'Delete Employee?',
        message: `Are you sure you want to delete employee <b>"${name}"</b>?<br><br><span class="text-rose-600 font-bold">This will delete their employee profile, salary payouts, and attendance history.</span>`,
        confirmText: 'Delete Employee',
        confirmColor: 'red',
        onConfirm: async () => {
          try {
            app.showLoading();
            const res = await window.api.deleteEmployee(id);
            if (res && res.success) {
              app.showToast(`Employee "${name}" deleted`, 'success');
              await this.loadData();
            } else {
              app.showAlert({ title: 'Error', message: (res && res.error) || 'Failed to delete employee.' });
            }
          } catch (err) {
            console.error('Error deleting employee:', err);
            app.showAlert({ title: 'Error', message: err.message || 'Error deleting employee.' });
          } finally {
            app.hideLoading();
          }
        }
      });
    }, 'delete employee');
  },

  // -----------------------------------------------------------------------------------------
  // MODALS: PAY SALARY (PARTIAL OR FULL WITH DIRECT EXPENSE SYNC)
  // -----------------------------------------------------------------------------------------
  openPaySalaryModal(preselectedEmployeeId = null) {
    const modalBox = document.getElementById('emp-modals-container');
    if (!modalBox) return;

    const emps = (this.employees || []).filter(e => e.status !== 'inactive');
    if (emps.length === 0) {
      return app.showAlert({ title: 'No Active Employees', message: 'Please add an active employee first before registering salary payments.' });
    }

    const defaultEmpId = preselectedEmployeeId || (emps[0] ? emps[0].id : null);
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    const nowDateTimeStr = now.toISOString().slice(0, 16);

    modalBox.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1200] p-4" onclick="if(event.target===this) Employees.closeModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          <!-- Header -->
          <div class="p-4 px-6 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                <i data-lucide="banknote" class="w-5 h-5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900">Pay Employee Salary</h3>
                <p class="text-[11px] font-semibold text-slate-500">Auto-adds expense to "Salaries" category</p>
              </div>
            </div>
            <button type="button" onclick="Employees.closeModal()" class="w-8 h-8 rounded-xl bg-slate-200/60 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-colors">
              <i data-lucide="x" class="w-4 h-4"></i>
            </button>
          </div>

          <!-- Form Body -->
          <form id="pay-salary-form" onsubmit="Employees.submitSalaryPayment(event)" class="p-6 space-y-4 text-xs font-bold text-slate-700">
            <div>
              <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">Select Employee *</label>
              <select id="pay-emp-select" onchange="Employees.updatePayModalLiveInfo()" required class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer">
                ${emps.map(e => `
                  <option value="${e.id}" ${e.id === defaultEmpId ? 'selected' : ''}>
                    ${e.full_name} — Base: Rs. ${Math.round(e.salary || 0).toLocaleString()}
                  </option>
                `).join('')}
              </select>
            </div>

            <!-- Live Salary Balance Box -->
            <div id="pay-live-summary-box" class="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-1.5">
              <!-- Rendered via updatePayModalLiveInfo -->
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">For Month *</label>
                <input type="month" id="pay-month" value="${this.selectedMonth}" onchange="Employees.updatePayModalLiveInfo()" required
                       class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500">
              </div>

              <div>
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">Payment Date &amp; Time *</label>
                <input type="datetime-local" id="pay-date" value="${nowDateTimeStr}" required
                       class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500">
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider">Amount to Pay (Rs.) *</label>
                <button type="button" id="pay-chip-full-remaining" class="text-[11px] font-black text-emerald-700 hover:text-emerald-900 hover:underline cursor-pointer transition-colors"></button>
              </div>
              <input type="number" step="any" min="1" id="pay-amount" required placeholder="e.g. 5000" oninput="Employees.onPayAmountInput()" onblur="Employees.onPayAmountInput()"
                     class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-black text-emerald-800 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 tabular-nums">
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">Payment Method</label>
                <select id="pay-method" class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer">
                  <option value="Cash">Cash</option>
                  <option value="Online">Online</option>
                </select>
              </div>

              <div>
                <label class="block text-[11px] font-black uppercase text-slate-600 tracking-wider mb-1">Notes / Remarks</label>
                <input type="text" id="pay-notes" placeholder="e.g. 1st installment, advance..."
                       class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500">
              </div>
            </div>

            <!-- Live After-Payment Balance Notice -->
            <div id="pay-after-balance-notice" class="text-[11px] font-bold text-slate-500 text-center py-1"></div>

            <!-- Footer -->
            <div class="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button type="button" onclick="Employees.closeModal()" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer">
                Cancel
              </button>
              <button type="submit" id="pay-submit-btn" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black rounded-xl text-xs transition-all cursor-pointer shadow-2xs">
                Confirm &amp; Record Payment
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons();
    this.updatePayModalLiveInfo();
  },

  async updatePayModalLiveInfo() {
    const empSelect = document.getElementById('pay-emp-select');
    const monthInput = document.getElementById('pay-month');
    const amtInput = document.getElementById('pay-amount');
    const box = document.getElementById('pay-live-summary-box');
    const chipFull = document.getElementById('pay-chip-full-remaining');
    const submitBtn = document.getElementById('pay-submit-btn');
    if (!empSelect || !box) return;

    const empId = parseInt(empSelect.value, 10);
    const selectedMonth = monthInput?.value || this.selectedMonth;

    // Fetch refreshed employee status for the selected month to get accurate advance & remaining
    let emp = null;
    try {
      const emps = await window.api.getEmployees({ month: selectedMonth });
      emp = (emps || []).find(e => e.id === empId);
    } catch (e) {}

    if (!emp) {
      emp = (this.employees || []).find(e => e.id === empId);
    }
    if (!emp) return;

    const salary = Number(emp.salary) || 0;
    const paid = Number(emp.paid_amount) || 0;
    const remaining = Number(emp.remaining_salary) || 0;
    const advanceBroughtIn = Number(emp.advance_brought_in) || 0;
    const advanceRemaining = Number(emp.advance_remaining) || 0;
    this._currentPayModalRemaining = remaining;
    this._currentPayModalSalary = salary;
    this._currentPayModalAdvance = advanceRemaining;

    const isProrated = emp.active_days !== undefined && emp.days_in_month && emp.active_days < emp.days_in_month;
    const prevUnpaid = Number(emp.previous_unpaid) || 0;

    box.innerHTML = `
      <div class="flex items-center justify-between text-slate-700 font-medium">
        <span>${isProrated ? `Salary (${emp.active_days}/${emp.days_in_month}d Prorated):` : 'Monthly Salary:'}</span>
        <span class="font-black text-slate-900 tabular-nums">Rs. ${Math.round(salary).toLocaleString()}${isProrated ? ` <span class="text-[10px] text-slate-400 font-normal">(Base: ${Math.round(emp.base_salary || 0).toLocaleString()})</span>` : ''}</span>
      </div>
      ${prevUnpaid > 0 ? `
        <div class="flex items-center justify-between text-amber-800 font-medium">
          <span>Unpaid From Past Months:</span>
          <span class="font-black text-amber-800 tabular-nums">Rs. ${Math.round(prevUnpaid).toLocaleString()}</span>
        </div>
      ` : ''}
      <div class="flex items-center justify-between text-slate-700 font-medium">
        <span>Paid So Far This Month:</span>
        <span class="font-black text-emerald-700 tabular-nums">Rs. ${Math.round(paid).toLocaleString()}</span>
      </div>
      ${advanceBroughtIn > 0 ? `
        <div class="flex items-center justify-between text-blue-700 font-medium">
          <span>Advance From Past Months:</span>
          <span class="font-black text-blue-800 tabular-nums">Rs. ${Math.round(advanceBroughtIn).toLocaleString()}</span>
        </div>
      ` : ''}
      <div class="flex items-center justify-between border-t border-emerald-200/80 pt-1.5 text-xs font-bold">
        <span class="text-slate-800">Remaining Salary Balance:</span>
        <span class="font-black ${remaining > 0 ? 'text-amber-800' : 'text-emerald-700'} tabular-nums">Rs. ${Math.round(remaining).toLocaleString()}</span>
      </div>
      ${advanceRemaining > 0 ? `
        <div class="flex items-center justify-between text-[11px] font-bold text-blue-700 pt-0.5">
          <span>Available Advance:</span>
          <span class="font-black tabular-nums">Rs. ${Math.round(advanceRemaining).toLocaleString()}</span>
        </div>
      ` : ''}
    `;

    if (amtInput) {
      amtInput.disabled = false;
      amtInput.placeholder = remaining > 0 ? `e.g. ${remaining} (or higher for Advance)` : 'Enter advance amount (e.g. 5000)...';
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.classList.remove('opacity-50', 'cursor-not-allowed');
      }
    }

    if (chipFull) {
      if (remaining > 0) {
        chipFull.style.display = 'inline-block';
        chipFull.textContent = `Pay Full Remaining: Rs. ${Math.round(remaining).toLocaleString()}`;
        chipFull.onclick = () => this.quickSetAmount(remaining);
      } else {
        chipFull.style.display = 'none';
      }
    }

    this.onPayAmountInput();
  },

  quickSetAmount(amt) {
    const amtInput = document.getElementById('pay-amount');
    if (amtInput) {
      amtInput.value = amt;
      this.onPayAmountInput();
    }
  },

  onPayAmountInput() {
    const amtInput = document.getElementById('pay-amount');
    const notice = document.getElementById('pay-after-balance-notice');
    if (!amtInput || !notice) return;

    const remaining = Number(this._currentPayModalRemaining) || 0;
    const rawVal = amtInput.value.trim();

    if (!rawVal) {
      notice.innerHTML = remaining > 0
        ? `<span class="text-slate-400">Enter amount to pay (Excess will automatically be treated as Advance Salary)</span>`
        : `<span class="text-blue-600 font-bold">Already fully paid for this month. Any amount entered will be Advance Salary.</span>`;
      return;
    }

    let paying = parseFloat(rawVal);
    if (isNaN(paying) || paying <= 0) {
      notice.innerHTML = `<span class="text-rose-600 font-bold">Please enter a valid payment amount.</span>`;
      return;
    }

    if (paying > remaining) {
      const advanceExtra = paying - remaining;
      notice.innerHTML = `
        <div class="space-y-0.5 text-center">
          <div class="text-emerald-700 font-black">✓ Clears this month's salary completely (Rs. 0 pending)</div>
          <div class="text-blue-700 font-black text-xs">+ Rs. ${Math.round(advanceExtra).toLocaleString()} Advance Salary (Carries over to next months)</div>
        </div>
      `;
    } else if (paying === remaining) {
      notice.innerHTML = `<span class="text-emerald-600 font-black">✓ Full monthly salary will be cleared! (Remaining: Rs. 0)</span>`;
    } else {
      const newRemaining = Math.max(0, Math.round((remaining - paying) * 100) / 100);
      notice.innerHTML = `New Remaining Balance after this payment: <b class="text-amber-700 tabular-nums">Rs. ${Math.round(newRemaining).toLocaleString()}</b>`;
    }
  },

  async submitSalaryPayment(event) {
    event.preventDefault();
    const empId = document.getElementById('pay-emp-select')?.value;
    const month = document.getElementById('pay-month')?.value;
    const date = document.getElementById('pay-date')?.value;
    const amount = document.getElementById('pay-amount')?.value;
    const method = document.getElementById('pay-method')?.value;
    const notes = document.getElementById('pay-notes')?.value;

    const numAmount = parseFloat(amount);
    if (!numAmount || numAmount <= 0) {
      return app.showAlert({ title: 'Invalid Amount', message: 'Please enter a valid payment amount.' });
    }

    const currentRemaining = Number(this._currentPayModalRemaining) || 0;
    const emp = (this.employees || []).find(e => e.id === parseInt(empId, 10));
    const empName = emp ? emp.full_name : 'Employee';
    const [y, m] = (month || '').split('-');
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const monthLabel = monthNames[parseInt(m, 10) - 1] ? `${monthNames[parseInt(m, 10) - 1]} ${y}` : month;

    const salaryCovered = Math.min(numAmount, currentRemaining);
    const advanceAmount = Math.max(0, numAmount - currentRemaining);
    const newRemaining = Math.max(0, currentRemaining - numAmount);

    // Confirmation modal before finalizing payment
    app.showConfirm({
      title: 'Confirm Salary Payment',
      message: `
        <div class="text-left space-y-2.5">
          <p class="text-slate-600 text-xs">Please review and confirm this employee payment:</p>
          <div class="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
            <div class="flex justify-between items-center">
              <span class="text-slate-500 font-medium">Employee:</span>
              <span class="font-black text-slate-900">${empName}</span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-slate-500 font-medium">Salary Month:</span>
              <span class="font-bold text-slate-800">${monthLabel}</span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-slate-500 font-medium">Payment Date &amp; Time:</span>
              <span class="font-bold text-slate-800">${app.formatDateTime(date)}</span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-slate-500 font-medium">Payment Method:</span>
              <span class="font-bold text-slate-800">${method}</span>
            </div>
            <div class="flex justify-between items-center border-t border-slate-200/80 pt-2 text-sm">
              <span class="font-black text-emerald-800">Total Payment:</span>
              <span class="font-black text-emerald-700 tabular-nums">Rs. ${numAmount.toLocaleString()}</span>
            </div>
            ${advanceAmount > 0 ? `
              <div class="bg-blue-50 border border-blue-200 rounded-lg p-2 space-y-1 text-[11.5px] mt-1">
                <div class="flex justify-between items-center text-slate-700 font-medium">
                  <span>Salary Due Covered:</span>
                  <span class="font-bold text-slate-900">Rs. ${salaryCovered.toLocaleString()}</span>
                </div>
                <div class="flex justify-between items-center text-blue-800 font-black">
                  <span>Advance Salary:</span>
                  <span>Rs. ${advanceAmount.toLocaleString()}</span>
                </div>
                <div class="text-[10px] text-blue-600 italic">This advance will automatically cover future months' salary.</div>
              </div>
            ` : `
              <div class="flex justify-between items-center text-[11px] pt-1">
                <span class="text-slate-500 font-medium">Remaining After Payment:</span>
                <span class="font-black ${newRemaining === 0 ? 'text-emerald-700' : 'text-amber-800'} tabular-nums">Rs. ${Math.round(newRemaining).toLocaleString()}</span>
              </div>
            `}
          </div>
          <p class="text-[11px] text-slate-500 font-medium">This payment will be finalized and automatically synced to Expenses under <b>Salaries</b>.</p>
        </div>
      `,
      confirmText: 'Yes, Finalize Payment',
      confirmColor: 'emerald',
      onConfirm: async () => {
        try {
          app.showLoading();
          const res = await window.api.recordSalaryPayment({
            employee_id: parseInt(empId, 10),
            month: month,
            payment_date: date,
            amount: numAmount,
            payment_method: method,
            notes: notes
          });

          if (res && res.success) {
            const msg = advanceAmount > 0
              ? `Paid Rs. ${numAmount.toLocaleString()} (Includes Rs. ${advanceAmount.toLocaleString()} Advance) to ${empName}. Synced to Expenses!`
              : `Paid Rs. ${numAmount.toLocaleString()} to ${empName}. Added to Expenses under Salaries!`;
            app.showToast(msg, 'success');
            this.closeModal();
            await this.loadData();
          } else {
            app.showAlert({ title: 'Payment Error', message: (res && res.error) || 'Failed to record salary payment.' });
          }
        } catch (err) {
          console.error('Error submitting salary payment:', err);
          app.showAlert({ title: 'Error', message: err.message || 'Error recording salary payment.' });
        } finally {
          app.hideLoading();
        }
      }
    });
  },

  closeModal() {
    if (this._attKeydownHandler) {
      document.removeEventListener('keydown', this._attKeydownHandler);
      this._attKeydownHandler = null;
    }
    this._attModalState = null;
    const modalBox = document.getElementById('emp-modals-container');
    if (modalBox) modalBox.innerHTML = '';
  },

  // -----------------------------------------------------------------------------------------
  // PRINT FUNCTIONALITY
  // -----------------------------------------------------------------------------------------
  printCurrentView() {
    if (this.activeSubTab === 'attendance') {
      this.printAttendanceSheet();
    } else if (this.activeSubTab === 'history') {
      this.printPaymentsLedger();
    } else {
      this.printSalariesSheet();
    }
  },

  printPaymentsLedger() {
    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const payments = this.getFilteredPayments();
    if (!payments || payments.length === 0) {
      return app.showAlert({ title: 'No Records', message: 'No salary payment records found to print.' });
    }

    const [y, m] = (this.selectedMonth || '').split('-');
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const monthLabel = monthNames[parseInt(m, 10) - 1] ? `${monthNames[parseInt(m, 10) - 1]} ${y}` : (this.selectedMonth || '');

    const empList = this.getEmployeesForFilter();
    const selectedEmpObj = empList.find(e => String(e.id) === String(this.paymentEmployeeFilter));
    const scopeLabel = this.paymentScope === 'all' ? 'All History' : monthLabel;
    const filterTitle = selectedEmpObj ? `Employee: ${selectedEmpObj.name} (${scopeLabel})` : `Period: ${scopeLabel}`;
    const total = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    const html = `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 4px; font-family: 'Poppins', sans-serif; color: #000; box-sizing: border-box;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px;">
          <h1 style="font-size: 16px; font-weight: 700; text-transform: uppercase; margin: 0; color: #000;">${company}</h1>
          <p style="font-size: 9px; color: #000; margin: 2px 0 0 0; font-weight: 700;">
            SALARY PAYMENTS LEDGER &bull; ${scopeLabel.toUpperCase()}
          </p>
        </div>

        <div style="display: flex; justify-content: space-between; font-size: 8.5px; font-weight: 700; border: 1.5px solid #000; padding: 4px 8px; margin-bottom: 6px; background: #fff; color: #000;">
          <span>${filterTitle.toUpperCase()}</span>
          <span>RECORDS: ${payments.length}</span>
          <span>TOTAL DISBURSED: Rs. ${Math.round(total).toLocaleString()}</span>
        </div>

        <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 8px; margin-top: 4px; margin-bottom: 6px; background: #fff;">
          <thead>
            <tr style="background: #f1f5f9; font-weight: 700;">
              <th style="border: 1px solid #000; padding: 3px; text-align: center; width: 22px;">#</th>
              <th style="border: 1px solid #000; padding: 3px; text-align: left; width: 70px;">Date</th>
              <th style="border: 1px solid #000; padding: 3px; text-align: left;">Employee</th>
              <th style="border: 1px solid #000; padding: 3px; text-align: center; width: 50px;">Month</th>
              <th style="border: 1px solid #000; padding: 3px; text-align: right; width: 60px;">Amount</th>
              <th style="border: 1px solid #000; padding: 3px; text-align: center; width: 45px;">Method</th>
              <th style="border: 1px solid #000; padding: 3px; text-align: left;">Notes</th>
            </tr>
          </thead>
          <tbody>
            ${payments.map((p, i) => `
              <tr>
                <td style="border: 1px solid #000; padding: 3px; text-align: center;">${i + 1}</td>
                <td style="border: 1px solid #000; padding: 3px; white-space: nowrap; font-weight: 600;">${p.payment_date ? p.payment_date.slice(0, 10) : (p.created_at ? p.created_at.slice(0, 10) : 'N/A')}</td>
                <td style="border: 1px solid #000; padding: 3px; font-weight: 700;">${p.employee_name || 'Staff'}</td>
                <td style="border: 1px solid #000; padding: 3px; text-align: center;">${p.month || '-'}</td>
                <td style="border: 1px solid #000; padding: 3px; text-align: right; font-weight: 700; color: #000;">Rs. ${Math.round(p.amount || 0).toLocaleString()}</td>
                <td style="border: 1px solid #000; padding: 3px; text-align: center;">${p.payment_method || 'Cash'}</td>
                <td style="border: 1px solid #000; padding: 3px; color: #334155;">${p.notes || '-'}</td>
              </tr>
            `).join('')}
          </tbody>
          <tfoot>
            <tr style="background: #fff; font-weight: 800; border-top: 2px solid #000;">
              <td colspan="4" style="border: 1px solid #000; padding: 4px; text-align: right; text-transform: uppercase;">TOTAL DISBURSED:</td>
              <td style="border: 1px solid #000; padding: 4px; text-align: right; font-size: 9px; font-weight: 800;">Rs. ${Math.round(total).toLocaleString()}</td>
              <td colspan="2" style="border: 1px solid #000; padding: 4px;"></td>
            </tr>
          </tfoot>
        </table>

        <div style="margin-top: 25px; display: flex; justify-content: space-between;">
          <div style="border-top: 1.5px solid #000; width: 40%; text-align: center; font-size: 9px; padding-top: 3px; font-weight: 700; text-transform: uppercase;">
            Accountant Signature
          </div>
          <div style="border-top: 1.5px solid #000; width: 40%; text-align: center; font-size: 9px; padding-top: 3px; font-weight: 700; text-transform: uppercase;">
            Factory Manager Signature
          </div>
        </div>
      </div>
    `;

    app.showA5Preview(html, `Salary Payments Ledger - ${scopeLabel}`);
  },

  printSinglePaymentSlip(paymentId) {
    const p = (this.payments || []).find(x => x.id === Number(paymentId));
    if (!p) {
      return app.showAlert({ title: 'Error', message: 'Payment record not found.' });
    }

    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const address = settings.company_address || '';
    const phone = settings.company_phone || '';
    const printDate = p.payment_date ? app.formatDateTime(p.payment_date, p.created_at) : new Date().toLocaleString();

    const html = `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 6px; font-family: 'Poppins', sans-serif; color: #000; box-sizing: border-box;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 8px;">
          <h1 style="font-size: 16px; font-weight: 800; text-transform: uppercase; margin: 0; color: #000;">${company}</h1>
          ${address ? `<p style="font-size: 8.5px; margin: 1px 0 0; color: #333;">${address}</p>` : ''}
          ${phone ? `<p style="font-size: 8.5px; margin: 1px 0 0; color: #333;">Phone: ${phone}</p>` : ''}
          <div style="font-size: 10.5px; font-weight: 800; margin-top: 4px; padding: 2px 8px; border: 1.5px solid #000; display: inline-block; text-transform: uppercase;">
            SALARY PAYMENT VOUCHER
          </div>
        </div>

        <div style="border: 1px solid #000; padding: 6px 8px; font-size: 9px; margin-bottom: 8px; line-height: 1.6;">
          <div style="display: flex; justify-content: space-between;">
            <span><strong>Voucher No:</strong> SAL-PAY-${p.id}</span>
            <span><strong>Date:</strong> ${printDate}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 3px;">
            <span><strong>Employee:</strong> ${p.employee_name || 'Staff'}</span>
            <span><strong>Salary Month:</strong> ${p.month || '-'}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 3px;">
            <span><strong>Payment Method:</strong> ${p.payment_method || 'Cash'}</span>
            ${p.expense_id ? `<span><strong>Expense Record:</strong> #${p.expense_id}</span>` : ''}
          </div>
        </div>

        <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 9px; margin-bottom: 12px;">
          <thead>
            <tr style="background: #f1f5f9; font-weight: 700; border-bottom: 1.5px solid #000;">
              <th style="border: 1px solid #000; padding: 5px; text-align: left;">Description</th>
              <th style="border: 1px solid #000; padding: 5px; text-align: right; width: 100px;">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="border: 1px solid #000; padding: 8px 6px;">
                <div style="font-weight: 700;">Salary Payment / Advance Disbursement</div>
                <div style="font-size: 8px; color: #475569; margin-top: 2px;">
                  Disbursed to ${p.employee_name || 'Staff'} for salary period ${p.month || '-'}
                  ${p.notes ? ` • Note: ${p.notes}` : ''}
                </div>
              </td>
              <td style="border: 1px solid #000; padding: 8px 6px; text-align: right; font-weight: 800; font-size: 11px;">
                Rs. ${Math.round(p.amount || 0).toLocaleString()}
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr style="background: #f8fafc; font-weight: 800; border-top: 2px solid #000;">
              <td style="border: 1px solid #000; padding: 6px; text-align: right; text-transform: uppercase;">TOTAL PAID:</td>
              <td style="border: 1px solid #000; padding: 6px; text-align: right; font-size: 11px; font-weight: 800;">
                Rs. ${Math.round(p.amount || 0).toLocaleString()}
              </td>
            </tr>
          </tfoot>
        </table>

        <div style="margin-top: 30px; display: flex; justify-content: space-between; font-size: 8.5px;">
          <div style="border-top: 1.5px solid #000; width: 35%; text-align: center; padding-top: 4px; font-weight: 700; text-transform: uppercase;">
            Receiver Signature
          </div>
          <div style="border-top: 1.5px solid #000; width: 35%; text-align: center; padding-top: 4px; font-weight: 700; text-transform: uppercase;">
            Authorized Signature
          </div>
        </div>
      </div>
    `;

    app.showA5Preview(html, `Salary Payment Receipt - ${p.employee_name || 'Staff'}`);
  },

  printSalariesSheet() {
    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const emps = this.employees || [];
    const [y, m] = this.selectedMonth.split('-');
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const monthLabel = monthNames[parseInt(m, 10) - 1] ? `${monthNames[parseInt(m, 10) - 1]} ${y}` : this.selectedMonth;

    const totalBaseSalary = emps.reduce((sum, e) => sum + (Number(e.base_salary != null ? e.base_salary : e.salary) || 0), 0);
    const totalPayable = emps.reduce((sum, e) => sum + (Number(e.payable_salary != null ? e.payable_salary : (e.earned_salary || 0))), 0);
    const totalPaid = emps.reduce((sum, e) => sum + (Number(e.paid_amount) || 0), 0);
    const totalRemaining = emps.reduce((sum, e) => sum + (Number(e.remaining_salary) || 0), 0);

    const html = `
      <div class="receipt-a5" style="width: 100%; max-width: 148mm; margin: 0 auto; padding: 4px; font-family: 'Poppins', sans-serif; color: #000; box-sizing: border-box;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px;">
          <h1 style="font-size: 16px; font-weight: 700; text-transform: uppercase; margin: 0; color: #000;">${company}</h1>
          <p style="font-size: 9px; color: #000; margin: 2px 0 0 0; font-weight: 600;">
            MONTHLY PAYROLL &amp; SALARY SHEET &bull; ${monthLabel.toUpperCase()}
          </p>
        </div>

        <div style="display: flex; justify-content: space-between; font-size: 8.5px; font-weight: 700; border: 1.5px solid #000; padding: 4px 8px; margin-bottom: 6px;">
          <span>STAFF: ${emps.length}</span>
          <span>PAYABLE: Rs. ${Math.round(totalPayable).toLocaleString()}</span>
          <span>BASE: Rs. ${Math.round(totalBaseSalary).toLocaleString()}</span>
          <span>PAID: Rs. ${Math.round(totalPaid).toLocaleString()}</span>
          <span>REMAINING: Rs. ${Math.round(totalRemaining).toLocaleString()}</span>
        </div>

        <table class="a5-table" style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 8px; margin-top: 4px; margin-bottom: 6px; background: #fff;">
          <thead>
            <tr style="background: #fff; font-weight: 800; color: #000; border-bottom: 1.5px solid #000;">
              <th style="border: 1px solid #000; padding: 3px; text-align: center; width: 20px;">#</th>
              <th style="border: 1px solid #000; padding: 3px; text-align: left;">Employee Name</th>
              <th style="border: 1px solid #000; padding: 3px; text-align: center; width: 85px;">Attendance</th>
              <th style="border: 1px solid #000; padding: 3px; text-align: right; width: 60px;">Base</th>
              <th style="border: 1px solid #000; padding: 3px; text-align: right; width: 65px;">Payable</th>
              <th style="border: 1px solid #000; padding: 3px; text-align: right; width: 55px;">Paid</th>
              <th style="border: 1px solid #000; padding: 3px; text-align: right; width: 60px;">Balance</th>
              <th style="border: 1px solid #000; padding: 3px; text-align: center; width: 55px;">Sign</th>
            </tr>
          </thead>
          <tbody>
            ${emps.map((e, idx) => {
              const attRecord = this.attendanceData?.employees?.find(a => Number(a.id) === Number(e.id));
              const attSum = attRecord?.summary || { present: 0, absent: 0, halfDay: 0, overtime: 0 };
              const payable = Number(e.payable_salary != null ? e.payable_salary : (e.earned_salary || 0));
              const base = Number(e.base_salary != null ? e.base_salary : e.salary) || 0;
              return `
              <tr>
                <td style="border: 1px solid #000; padding: 2.5px; text-align: center; color: #000;">${idx + 1}</td>
                <td style="border: 1px solid #000; padding: 2.5px; font-weight: 700; color: #000;">${e.full_name}</td>
                <td style="border: 1px solid #000; padding: 2.5px; text-align: center; font-size: 7.5px; font-weight: bold; color: #000;">
                  P:${attSum.present} A:${attSum.absent} HD:${attSum.halfDay}${attSum.overtimeHours ? ` OT:${attSum.overtimeHours}h` : ''}
                </td>
                <td style="border: 1px solid #000; padding: 2.5px; text-align: right; font-weight: 600; color: #000;">Rs. ${Math.round(base).toLocaleString()}</td>
                <td style="border: 1px solid #000; padding: 2.5px; text-align: right; font-weight: 800; color: #000;">Rs. ${Math.round(payable).toLocaleString()}</td>
                <td style="border: 1px solid #000; padding: 2.5px; text-align: right; color: #000; font-weight: 800;">Rs. ${Math.round(e.paid_amount || 0).toLocaleString()}</td>
                <td style="border: 1px solid #000; padding: 2.5px; text-align: right; font-weight: 800; color: #000;">Rs. ${Math.round(e.remaining_salary || 0).toLocaleString()}</td>
                <td style="border: 1px solid #000; padding: 2.5px;"></td>
              </tr>
            `}).join('')}
          </tbody>
        </table>

        <div style="margin-top: 25px; display: flex; justify-content: space-between;">
          <div style="border-top: 1.5px solid #000; width: 40%; text-align: center; font-size: 9px; padding-top: 3px; font-weight: 700; text-transform: uppercase;">
            Accountant Signature
          </div>
          <div style="border-top: 1.5px solid #000; width: 40%; text-align: center; font-size: 9px; padding-top: 3px; font-weight: 700; text-transform: uppercase;">
            Factory Manager Signature
          </div>
        </div>
      </div>
    `;

    app.showA5Preview(html, `Monthly Salary Sheet - ${monthLabel}`);
  },

  printAttendanceSheet() {
    this.openPrintAttendanceModal();
  },

  openPrintAttendanceModal() {
    const modalBox = document.getElementById('emp-modals-container');
    if (!modalBox) return;

    const att = this.attendanceData || { employees: [] };
    const emps = (att.employees || []).filter(e => e.status !== 'inactive' || Object.keys(e.attendance || {}).length > 0);

    modalBox.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[1200] p-4" onclick="if(event.target===this) Employees.closeModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          <div class="p-4 px-6 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
                <i data-lucide="printer" class="w-5 h-5"></i>
              </div>
              <div>
                <h3 class="text-base font-black text-slate-900">Print Attendance Sheet</h3>
                <p class="text-[11px] font-semibold text-slate-500">Choose all employees or individual attendance slip</p>
              </div>
            </div>
            <button type="button" onclick="Employees.closeModal()" class="w-8 h-8 rounded-xl bg-slate-200/60 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-colors" title="Close">
              <i data-lucide="x" class="w-4 h-4"></i>
            </button>
          </div>

          <div class="p-6 space-y-4">
            <!-- Option 1: All Employees -->
            <button type="button" onclick="Employees.closeModal(); Employees.printAllAttendanceSheet();"
                    class="w-full p-4 rounded-xl border-2 border-slate-200 bg-white hover:border-blue-500 hover:bg-blue-50/50 text-left transition-all cursor-pointer flex items-center gap-3 group">
              <div class="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-black group-hover:bg-blue-600 group-hover:text-white transition-colors shrink-0">
                <i data-lucide="users" class="w-5 h-5"></i>
              </div>
              <div class="flex-1">
                <div class="font-black text-slate-900 text-sm group-hover:text-blue-950">Master Register (All Staff)</div>
                <div class="text-[11px] font-semibold text-slate-500">Prints full monthly grid register for all ${emps.length} employees</div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 text-slate-400 group-hover:text-blue-600"></i>
            </button>

            <!-- Option 2: Individual Employee -->
            <div class="p-4 rounded-xl border-2 border-slate-200 bg-white space-y-3">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-black shrink-0">
                  <i data-lucide="user" class="w-5 h-5"></i>
                </div>
                <div>
                  <div class="font-black text-slate-900 text-sm">Individual Employee Slip</div>
                  <div class="text-[11px] font-semibold text-slate-500">Prints separate daily attendance table for a single employee</div>
                </div>
              </div>

              <div>
                <label class="block text-[10.5px] font-black uppercase text-slate-600 tracking-wider mb-1">Select Employee *</label>
                <select id="print-single-emp-select" class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer">
                  ${emps.map(e => `
                    <option value="${e.id}">${e.full_name} (${e.role || 'Staff'})</option>
                  `).join('')}
                </select>
              </div>

              <button type="button" onclick="const val = document.getElementById('print-single-emp-select').value; Employees.closeModal(); Employees.printSingleEmployeeAttendance(val);"
                      class="w-full py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black rounded-xl text-xs transition-all cursor-pointer shadow-2xs flex items-center justify-center gap-1.5">
                <i data-lucide="printer" class="w-4 h-4"></i>
                <span>Print Individual Attendance Slip</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons();
  },

  printAllAttendanceSheet() {
    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const att = this.attendanceData || { daysInMonth: 30, employees: [] };
    const daysInMonth = att.daysInMonth || 30;
    const emps = att.employees || [];
    const [y, m] = this.selectedMonth.split('-');
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const monthLabel = monthNames[parseInt(m, 10) - 1] ? `${monthNames[parseInt(m, 10) - 1]} ${y}` : this.selectedMonth;

    const html = `
      <div style="width: 100%; margin: 0 auto; padding: 6px; font-family: 'Poppins', sans-serif; color: #000; box-sizing: border-box;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 4px; margin-bottom: 6px;">
          <h1 style="font-size: 15px; font-weight: 700; text-transform: uppercase; margin: 0;">${company}</h1>
          <p style="font-size: 9px; margin: 2px 0 0 0; font-weight: 700;">MONTHLY ATTENDANCE REGISTER &bull; ${monthLabel.toUpperCase()}</p>
        </div>

        <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 7.5px; text-align: center; background: #fff;">
          <thead>
            <tr style="background: #fff; font-weight: 800; border-bottom: 1.5px solid #000; color: #000;">
              <th style="border: 1px solid #000; padding: 2px; width: 18px;">#</th>
              <th style="border: 1px solid #000; padding: 2px 4px; text-align: left; width: 100px;">Employee</th>
              ${Array.from({ length: daysInMonth }, (_, i) => `
                <th style="border: 1px solid #000; padding: 2px; min-width: 14px;">${i + 1}</th>
              `).join('')}
              <th style="border: 1px solid #000; padding: 2px; width: 22px; background: #fff; font-weight: 800;" title="Present (incl. OT)">P</th>
              <th style="border: 1px solid #000; padding: 2px; width: 22px; background: #fff; font-weight: 800;">A</th>
              <th style="border: 1px solid #000; padding: 2px; width: 22px; background: #fff; font-weight: 800;">HD</th>
              <th style="border: 1px solid #000; padding: 2px; width: 22px; background: #fff; font-weight: 800;">OT</th>
            </tr>
          </thead>
          <tbody>
            ${emps.map((emp, idx) => {
              const empAtt = emp.attendance || {};
              const sum = emp.summary || { present: 0, absent: 0, halfDay: 0, overtime: 0 };
              return `
                <tr>
                  <td style="border: 1px solid #000; padding: 2px; color: #000;">${idx + 1}</td>
                  <td style="border: 1px solid #000; padding: 2px 4px; text-align: left; font-weight: 700; white-space: nowrap; color: #000;">${emp.full_name}</td>
                  ${Array.from({ length: daysInMonth }, (_, i) => {
                    const dStr = `${this.selectedMonth}-${String(i + 1).padStart(2, '0')}`;
                    const st = empAtt[dStr] || '';
                    return `
                      <td style="border: 1px solid #000; padding: 1px; font-weight: 800; color: #000;">
                        ${st || '&middot;'}
                      </td>
                    `;
                  }).join('')}
                  <td style="border: 1px solid #000; padding: 2px; font-weight: 800; background: #fff; color: #000;">${sum.present || 0}</td>
                  <td style="border: 1px solid #000; padding: 2px; font-weight: 800; background: #fff; color: #000;">${sum.absent || 0}</td>
                  <td style="border: 1px solid #000; padding: 2px; font-weight: 800; background: #fff; color: #000;">${sum.halfDay || sum.hd || 0}</td>
                  <td style="border: 1px solid #000; padding: 2px; font-weight: 800; background: #fff; color: #000;">${sum.overtime || sum.ot || 0}${sum.otHours ? `<div style="font-size: 6.5px; color: #000; line-height: 1; font-weight: 700;">${sum.otHours}h</div>` : ''}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>

        <div style="margin-top: 20px; display: flex; justify-content: space-between; font-size: 8.5px; font-weight: 700;">
          <div style="border-top: 1px solid #000; width: 30%; text-align: center; padding-top: 2px;">Supervisor</div>
          <div style="border-top: 1px solid #000; width: 30%; text-align: center; padding-top: 2px;">HR / Admin</div>
          <div style="border-top: 1px solid #000; width: 30%; text-align: center; padding-top: 2px;">Factory Manager</div>
        </div>
      </div>
    `;

    app.showA5Preview(html, `Attendance Register - ${monthLabel}`);
  },

  printSingleEmployeeAttendance(employeeId) {
    const settings = app.settings || {};
    const company = settings.company_name || 'Delicious Superstar Foods';
    const att = this.attendanceData || { daysInMonth: 30, employees: [] };
    const daysInMonth = att.daysInMonth || 30;
    const emp = (att.employees || []).find(e => Number(e.id) === Number(employeeId)) || (this.employees || []).find(e => Number(e.id) === Number(employeeId));
    if (!emp) {
      return app.showAlert({ title: 'Employee Not Found', message: 'Unable to find attendance records for this employee.' });
    }

    const fullEmp = (this.allEmployees || []).find(e => Number(e.id) === Number(employeeId))
                 || (this.employees || []).find(e => Number(e.id) === Number(employeeId))
                 || emp;

    const empAtt = emp.attendance || {};
    const sum = emp.summary || { present: 0, absent: 0, halfDay: 0, overtime: 0, otHours: 0 };
    const [y, m] = this.selectedMonth.split('-');
    const yearNum = parseInt(y, 10);
    const monthNum = parseInt(m, 10);
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const monthLabel = monthNames[monthNum - 1] ? `${monthNames[monthNum - 1]} ${y}` : this.selectedMonth;

    // Salary & Compensation calculations for the selected month
    const baseSalary = Number(fullEmp.base_salary != null ? fullEmp.base_salary : (fullEmp.salary || emp.salary || 0));
    const otHours = Number(sum.otHours != null ? sum.otHours : (fullEmp.overtime_hours || 0));
    let otAmount = Number(fullEmp.overtime_amount != null ? fullEmp.overtime_amount : 0);
    if (otAmount === 0 && otHours > 0) {
      const otRate = Number(fullEmp.overtime_rate || emp.overtime_rate || 0) || ((baseSalary / (daysInMonth || 30) / 8) * 1.5);
      otAmount = Math.round(otHours * otRate);
    }
    const payableSalary = Number(fullEmp.payable_salary != null ? fullEmp.payable_salary : (fullEmp.earned_salary != null ? fullEmp.earned_salary : (baseSalary + otAmount)));
    const paidAmount = Number(fullEmp.paid_amount != null ? fullEmp.paid_amount : 0);
    const remainingSalary = Number(fullEmp.remaining_salary != null ? fullEmp.remaining_salary : Math.max(0, payableSalary - paidAmount));

    const half = Math.ceil(daysInMonth / 2);
    const leftDays = Array.from({ length: half }, (_, i) => i + 1);
    const rightDays = Array.from({ length: daysInMonth - half }, (_, i) => half + i + 1);

    const getRowHtml = (dNum) => {
      if (!dNum || dNum > daysInMonth) {
        return `<td style="border: 1px solid #000; padding: 2.5px 3px;" colspan="4">&nbsp;</td>`;
      }
      const dStr = `${this.selectedMonth}-${String(dNum).padStart(2, '0')}`;
      const dObj = new Date(yearNum, monthNum - 1, dNum);
      const dayName = dObj.toLocaleDateString('en-US', { weekday: 'short' });
      const st = empAtt[dStr] || '';
      let badge = '<span style="color: #555; font-weight: 600;">-</span>';
      let extraText = '-';
      if (st === 'P') {
        badge = '<span style="font-weight: 800; color: #000; border: 1px solid #000; padding: 1px 4px; border-radius: 3px; font-size: 7.5px;">Present</span>';
      } else if (st === 'A') {
        badge = '<span style="font-weight: 800; color: #000; border: 1px solid #000; padding: 1px 4px; border-radius: 3px; font-size: 7.5px;">Absent</span>';
      } else if (st === 'HD') {
        badge = '<span style="font-weight: 800; color: #000; border: 1px solid #000; padding: 1px 4px; border-radius: 3px; font-size: 7.5px;">Half Day</span>';
      } else if (st === 'OT' || String(st).startsWith('OT')) {
        const mMatch = String(st).match(/OT[-:]?(\d+(?:\.\d+)?)/i);
        const hrs = mMatch ? mMatch[1] : '';
        extraText = hrs ? `+${hrs} hrs` : 'Overtime';
        badge = '<span style="font-weight: 800; color: #000; border: 1px solid #000; padding: 1px 4px; border-radius: 3px; font-size: 7.5px;">Present + OT</span>';
      }

      return `
        <td style="border: 1px solid #000; padding: 2.5px 3px; font-weight: 800; text-align: center; width: 18px; color: #000;">${dNum}</td>
        <td style="border: 1px solid #000; padding: 2.5px 3px; text-align: left; font-size: 8px; font-weight: 600; color: #000;">${dNum} ${monthNames[monthNum - 1]?.slice(0, 3)} (${dayName})</td>
        <td style="border: 1px solid #000; padding: 2.5px 3px; text-align: center; color: #000;">${badge}</td>
        <td style="border: 1px solid #000; padding: 2.5px 3px; text-align: center; font-weight: 800; color: #000; font-size: 8px;">${extraText}</td>
      `;
    };

    const maxRows = Math.max(leftDays.length, rightDays.length);
    let tableRows = '';
    for (let i = 0; i < maxRows; i++) {
      const lDay = leftDays[i];
      const rDay = rightDays[i];
      tableRows += `
        <tr>
          ${getRowHtml(lDay)}
          <td style="width: 8px; border: none; background: #fff;"></td>
          ${getRowHtml(rDay)}
        </tr>
      `;
    }

    const html = `
      <div style="width: 100%; margin: 0 auto; padding: 8px; font-family: 'Poppins', sans-serif; color: #000; box-sizing: border-box; background: #fff;">
        <!-- Header -->
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 8px;">
          <h1 style="font-size: 15px; font-weight: 800; text-transform: uppercase; margin: 0; letter-spacing: 0.5px; color: #000;">${company}</h1>
          <p style="font-size: 10px; margin: 3px 0 0 0; font-weight: 800; color: #000;">INDIVIDUAL ATTENDANCE & OVERTIME SLIP &bull; ${monthLabel.toUpperCase()}</p>
        </div>

        <!-- Employee Info Card -->
        <div style="display: flex; justify-content: space-between; align-items: center; background: #fff; border: 1.5px solid #000; border-radius: 4px; padding: 6px 10px; margin-bottom: 8px; font-size: 9px; color: #000;">
          <div>
            <span style="font-weight: 800; font-size: 11px; color: #000;">${emp.full_name}</span>
            <span style="color: #000; margin-left: 6px; font-weight: 600;">(${emp.role || 'Staff'})</span>
            ${emp.phone ? `<div style="color: #000; font-size: 8.5px; margin-top: 1px;">Phone: <b>${emp.phone}</b></div>` : ''}
          </div>
          <div style="text-align: right; font-size: 8.5px; color: #000;">
            <div>Month: <b style="color: #000;">${monthLabel}</b></div>
            <div>Days in Month: <b style="color: #000;">${daysInMonth} Days</b></div>
          </div>
        </div>

        <!-- KPI Metric Badges (B&W) -->
        <div style="display: flex; gap: 6px; margin-bottom: 6px;">
          <div style="flex: 1; background: #fff; border: 1.5px solid #000; border-radius: 4px; padding: 4px; text-align: center; color: #000;">
            <div style="font-size: 7.5px; font-weight: 800; color: #000; text-transform: uppercase;">Total Present</div>
            <div style="font-size: 12px; font-weight: 800; color: #000; margin-top: 1px;">${sum.present || 0} <span style="font-size: 7.5px; font-weight: 600;">Days</span></div>
            <div style="font-size: 7px; color: #000; font-weight: 600;">(incl. OT days)</div>
          </div>
          <div style="flex: 1; background: #fff; border: 1.5px solid #000; border-radius: 4px; padding: 4px; text-align: center; color: #000;">
            <div style="font-size: 7.5px; font-weight: 800; color: #000; text-transform: uppercase;">Total Absent</div>
            <div style="font-size: 12px; font-weight: 800; color: #000; margin-top: 1px;">${sum.absent || 0} <span style="font-size: 7.5px; font-weight: 600;">Days</span></div>
            <div style="font-size: 7px; color: #000; font-weight: 600;">(unpaid days)</div>
          </div>
          <div style="flex: 1; background: #fff; border: 1.5px solid #000; border-radius: 4px; padding: 4px; text-align: center; color: #000;">
            <div style="font-size: 7.5px; font-weight: 800; color: #000; text-transform: uppercase;">Half Days</div>
            <div style="font-size: 12px; font-weight: 800; color: #000; margin-top: 1px;">${sum.halfDay || sum.hd || 0} <span style="font-size: 7.5px; font-weight: 600;">Days</span></div>
            <div style="font-size: 7px; color: #000; font-weight: 600;">(half shifts)</div>
          </div>
          <div style="flex: 1; background: #fff; border: 1.5px solid #000; border-radius: 4px; padding: 4px; text-align: center; color: #000;">
            <div style="font-size: 7.5px; font-weight: 800; color: #000; text-transform: uppercase;">Overtime</div>
            <div style="font-size: 12px; font-weight: 800; color: #000; margin-top: 1px;">${sum.overtime || sum.ot || 0} <span style="font-size: 7.5px; font-weight: 600;">Days</span></div>
            <div style="font-size: 7px; color: #000; font-weight: 700;">${sum.otHours || 0} hrs worked</div>
          </div>
        </div>

        <!-- Salary Breakdown Badges (B&W) -->
        <div style="display: flex; gap: 6px; margin-bottom: 8px;">
          <div style="flex: 1; background: #fff; border: 1.5px solid #000; border-radius: 4px; padding: 4px; text-align: center; color: #000;">
            <div style="font-size: 7.5px; font-weight: 800; color: #000; text-transform: uppercase; letter-spacing: 0.3px;">Base Salary</div>
            <div style="font-size: 12px; font-weight: 800; color: #000; margin-top: 1px;">Rs. ${baseSalary.toLocaleString()}</div>
            <div style="font-size: 7px; color: #000; font-weight: 600;">(monthly)</div>
          </div>
          <div style="flex: 1; background: #fff; border: 1.5px solid #000; border-radius: 4px; padding: 4px; text-align: center; color: #000;">
            <div style="font-size: 7.5px; font-weight: 800; color: #000; text-transform: uppercase; letter-spacing: 0.3px;">Overtime Pay</div>
            <div style="font-size: 12px; font-weight: 800; color: #000; margin-top: 1px;">+ Rs. ${otAmount.toLocaleString()}</div>
            <div style="font-size: 7px; color: #000; font-weight: 600;">(${otHours} hrs)</div>
          </div>
          <div style="flex: 1; background: #fff; border: 1.5px solid #000; border-radius: 4px; padding: 4px; text-align: center; color: #000;">
            <div style="font-size: 7.5px; font-weight: 800; color: #000; text-transform: uppercase; letter-spacing: 0.3px;">Payable Salary</div>
            <div style="font-size: 12px; font-weight: 800; color: #000; margin-top: 1px;">Rs. ${payableSalary.toLocaleString()}</div>
            <div style="font-size: 7px; color: #000; font-weight: 600;">(earned)</div>
          </div>
          <div style="flex: 1; background: #fff; border: 1.5px solid #000; border-radius: 4px; padding: 4px; text-align: center; color: #000;">
            <div style="font-size: 7.5px; font-weight: 800; color: #000; text-transform: uppercase; letter-spacing: 0.3px;">Paid Amount</div>
            <div style="font-size: 12px; font-weight: 800; color: #000; margin-top: 1px;">Rs. ${paidAmount.toLocaleString()}</div>
            <div style="font-size: 7px; color: #000; font-weight: 600;">(disbursed)</div>
          </div>
          <div style="flex: 1; background: #fff; border: 1.5px solid #000; border-radius: 4px; padding: 4px; text-align: center; color: #000;">
            <div style="font-size: 7.5px; font-weight: 800; color: #000; text-transform: uppercase; letter-spacing: 0.3px;">Balance Due</div>
            <div style="font-size: 12px; font-weight: 800; color: #000; margin-top: 1px;">Rs. ${remainingSalary.toLocaleString()}</div>
            <div style="font-size: 7px; color: #000; font-weight: 600;">${remainingSalary > 0 ? '(remaining)' : '(cleared)'}</div>
          </div>
        </div>

        <!-- Calendar Day Table (Split Left/Right) -->
        <table style="width: 100%; border-collapse: collapse; font-size: 8px; text-align: center; margin-bottom: 8px; border: 1.5px solid #000; background: #fff;">
          <thead>
            <tr style="background: #fff; font-weight: 800; color: #000; border-bottom: 1.5px solid #000;">
              <th style="border: 1px solid #000; padding: 3px 2px; width: 20px;">#</th>
              <th style="border: 1px solid #000; padding: 3px 4px; text-align: left;">Date</th>
              <th style="border: 1px solid #000; padding: 3px 4px; width: 75px;">Status</th>
              <th style="border: 1px solid #000; padding: 3px 4px; width: 55px;">Overtime</th>
              <th style="width: 8px; border: none; background: #fff;"></th>
              <th style="border: 1px solid #000; padding: 3px 2px; width: 20px;">#</th>
              <th style="border: 1px solid #000; padding: 3px 4px; text-align: left;">Date</th>
              <th style="border: 1px solid #000; padding: 3px 4px; width: 75px;">Status</th>
              <th style="border: 1px solid #000; padding: 3px 4px; width: 55px;">Overtime</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
          </tbody>
        </table>

        <!-- Signatures Section -->
        <div style="margin-top: 12px; display: flex; justify-content: space-between; font-size: 8.5px; font-weight: 700; color: #000;">
          <div style="border-top: 1.5px solid #000; width: 28%; text-align: center; padding-top: 3px; color: #000;">
            ${emp.full_name} (Employee)
          </div>
          <div style="border-top: 1.5px solid #000; width: 28%; text-align: center; padding-top: 3px; color: #000;">
            Supervisor
          </div>
          <div style="border-top: 1.5px solid #000; width: 28%; text-align: center; padding-top: 3px; color: #000;">
            Factory Manager
          </div>
        </div>

        <div style="margin-top: 8px; text-align: right; font-size: 7.5px; color: #000; font-weight: 500;">
          Generated on: ${new Date().toLocaleString()}
        </div>
      </div>
    `;

    app.showA5Preview(html, `Attendance Slip - ${emp.full_name} (${monthLabel})`);
  }
};

window.Employees = Employees;

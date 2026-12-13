// Enforce Pakistani / South Asian currency grouping (e.g. 12,25,300) everywhere across the application
(function() {
  const _origNumberToLocaleString = Number.prototype.toLocaleString;
  Number.prototype.toLocaleString = function(locales, options) {
    return _origNumberToLocaleString.call(this, locales || 'en-IN', options);
  };
})();

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

let db;

function getLocalDateString(inputDate) {
  const d = inputDate ? new Date(inputDate) : new Date();
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
function getDbPath() {
  const newFilename = 'delicious_superstar_foods.db';
  let targetDir;
  if (app && typeof app.getPath === 'function') {
    targetDir = app.getPath('userData');
  } else {
    const appData = process.env.APPDATA || (process.platform === 'darwin' ? path.join(process.env.HOME, 'Library/Application Support') : path.join(process.env.HOME, '.config'));
    targetDir = path.join(appData, 'delicious-superstar-foods');
  }
  if (!fs.existsSync(targetDir)) {
    try { fs.mkdirSync(targetDir, { recursive: true }); } catch (e) {}
  }

  const targetPath = path.join(targetDir, newFilename);

  // Automatic Migration from old location to ensure no data loss
  if (!fs.existsSync(targetPath)) {
    const appData = process.env.APPDATA || (process.platform === 'darwin' ? path.join(process.env.HOME, 'Library/Application Support') : path.join(process.env.HOME, '.config'));
    const oldDbPath = path.join(appData, 'ishaq-jadoon-traders', 'ishaq_jadoon.db');
    const sameDirLegacy = path.join(targetDir, 'ishaq_jadoon.db');
    
    if (fs.existsSync(oldDbPath)) {
      try {
        fs.copyFileSync(oldDbPath, targetPath);
        if (fs.existsSync(oldDbPath + '-wal')) fs.copyFileSync(oldDbPath + '-wal', targetPath + '-wal');
        if (fs.existsSync(oldDbPath + '-shm')) fs.copyFileSync(oldDbPath + '-shm', targetPath + '-shm');
        console.log('[Database] Seamlessly migrated database from ishaq-jadoon-traders to', targetPath);
      } catch (err) {
        console.warn('[Database] Migration copy warning, using old path:', err);
        return oldDbPath;
      }
    } else if (fs.existsSync(sameDirLegacy)) {
      try {
        fs.copyFileSync(sameDirLegacy, targetPath);
      } catch (err) {
        return sameDirLegacy;
      }
    }
  }

  return targetPath;
}

function getDbPathForBranch() {
  return getDbPath();
}

function init(customPath = null) {
  const dbPath = customPath || getDbPath();
  db = new Database(dbPath, { timeout: 10000 });
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 10000');
  db.pragma('wal_autocheckpoint = 1000');
  db.pragma('synchronous = NORMAL');
  db.pragma('temp_store = MEMORY');
  db.pragma('cache_size = -64000');
  db.pragma('mmap_size = 268435456');
  db.pragma('foreign_keys = ON');
  createTables();
  seedInitialData();
  reconcileReturnsAndBalances();
  return db;
}

function createTables() {
  // Settings & App Storage
  db.exec(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`);
  db.exec(`CREATE TABLE IF NOT EXISTS app_kv_store (key TEXT PRIMARY KEY, value TEXT)`);
    db.exec(`CREATE TABLE IF NOT EXISTS product_rate_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_slug TEXT,
    product_id INTEGER,
    item_name TEXT,
    old_stock INTEGER,
    added_qty INTEGER,
    new_stock INTEGER,
    old_cost_price REAL,
    purchase_price REAL,
    new_cost_price REAL,
    retail_price REAL,
    wholesale_price REAL,
    source TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS category_labels (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE, label TEXT)`);
  db.exec(`CREATE TABLE IF NOT EXISTS product_units (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE)`);

  // Check if we already have categories. If not, this is a fresh DB, create standard tables.
  const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='category_labels'").get();
  const hasCategories = tableExists && db.prepare("SELECT COUNT(*) as c FROM category_labels").get().c > 0;

  if (!hasCategories) {
    // Initial Products Tables
    db.exec(`CREATE TABLE IF NOT EXISTS products_panels (id INTEGER PRIMARY KEY AUTOINCREMENT, brand TEXT, wattage TEXT, description TEXT, current_stock INTEGER, unit TEXT, cost_price REAL, retail_price REAL, wholesale_cost_price REAL DEFAULT 0, wholesale_price REAL DEFAULT 0)`);
    db.exec(`CREATE TABLE IF NOT EXISTS products_inverters (id INTEGER PRIMARY KEY AUTOINCREMENT, category TEXT, brand TEXT, model TEXT, description TEXT, current_stock INTEGER, unit TEXT, cost_price REAL, retail_price REAL, wholesale_cost_price REAL DEFAULT 0, wholesale_price REAL DEFAULT 0)`);
    db.exec(`CREATE TABLE IF NOT EXISTS products_structures (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, description TEXT, current_stock INTEGER, unit TEXT, cost_price REAL, retail_price REAL, wholesale_cost_price REAL DEFAULT 0, wholesale_price REAL DEFAULT 0)`);
    db.exec(`CREATE TABLE IF NOT EXISTS products_cables (id INTEGER PRIMARY KEY AUTOINCREMENT, brand TEXT, size TEXT, description TEXT, current_stock INTEGER, unit TEXT, cost_price REAL, retail_price REAL, wholesale_cost_price REAL DEFAULT 0, wholesale_price REAL DEFAULT 0)`);
    db.exec(`CREATE TABLE IF NOT EXISTS products_breakers (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, brand TEXT, spec TEXT, description TEXT, current_stock INTEGER, unit TEXT, cost_price REAL, retail_price REAL, wholesale_cost_price REAL DEFAULT 0, wholesale_price REAL DEFAULT 0)`);
    db.exec(`CREATE TABLE IF NOT EXISTS products_batteries (id INTEGER PRIMARY KEY AUTOINCREMENT, category TEXT, brand TEXT, model TEXT, description TEXT, current_stock INTEGER, unit TEXT, cost_price REAL, retail_price REAL, wholesale_cost_price REAL DEFAULT 0, wholesale_price REAL DEFAULT 0)`);
    db.exec(`CREATE TABLE IF NOT EXISTS products_misc (id INTEGER PRIMARY KEY AUTOINCREMENT, item_name TEXT, type TEXT, description TEXT, current_stock INTEGER, unit TEXT, cost_price REAL, retail_price REAL, wholesale_cost_price REAL DEFAULT 0, wholesale_price REAL DEFAULT 0)`);
    db.exec(`CREATE TABLE IF NOT EXISTS products_others (id INTEGER PRIMARY KEY AUTOINCREMENT, item_name TEXT, description TEXT, current_stock INTEGER, unit TEXT, cost_price REAL, retail_price REAL, wholesale_cost_price REAL DEFAULT 0, wholesale_price REAL DEFAULT 0)`);
  }

  // Migration: Add columns if missing to ALL product tables
  const productTables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'products_%'").all();
  productTables.forEach(row => {
    const tableName = row.name;
    const cat = tableName.replace('products_', '');

    const tableInfo = db.prepare(`PRAGMA table_info(${tableName})`).all();
    const columns = tableInfo.map(c => c.name);
    
    if (!columns.includes('item_name')) {
        try { 
          db.exec(`ALTER TABLE ${tableName} ADD COLUMN item_name TEXT`);
          // Migration: Populate item_name from old fields
          if (cat === 'panels') db.exec(`UPDATE products_panels SET item_name = brand || ' ' || wattage`);
          else if (cat === 'inverters' || cat === 'batteries') db.exec(`UPDATE products_${cat} SET item_name = brand || ' ' || model`);
          else if (cat === 'structures') db.exec(`UPDATE products_structures SET item_name = type`);
          else if (cat === 'cables') db.exec(`UPDATE products_cables SET item_name = brand || ' ' || size`);
          else if (cat === 'breakers') db.exec(`UPDATE products_breakers SET item_name = type || ' ' || brand`);
        } catch(e) {}
    }
    if (columns.includes('item_name')) {
      try {
        if (cat === 'panels') db.exec(`UPDATE products_panels SET item_name = brand || ' ' || wattage WHERE item_name IS NULL`);
        else if (cat === 'inverters' || cat === 'batteries') db.exec(`UPDATE products_${cat} SET item_name = brand || ' ' || model WHERE item_name IS NULL`);
        else if (cat === 'structures') db.exec(`UPDATE products_structures SET item_name = type WHERE item_name IS NULL`);
        else if (cat === 'cables') db.exec(`UPDATE products_cables SET item_name = brand || ' ' || size WHERE item_name IS NULL`);
        else if (cat === 'breakers') db.exec(`UPDATE products_breakers SET item_name = type || ' ' || brand WHERE item_name IS NULL`);
      } catch(e) {}
    }
    if (!columns.includes('description')) {
        try { db.exec(`ALTER TABLE ${tableName} ADD COLUMN description TEXT`); } catch(e) {}
    }
    if (!columns.includes('current_stock')) {
        try { db.exec(`ALTER TABLE ${tableName} ADD COLUMN current_stock INTEGER DEFAULT 0`); } catch(e) {}
    }
    if (!columns.includes('unit')) {
        try { db.exec(`ALTER TABLE ${tableName} ADD COLUMN unit TEXT DEFAULT 'pcs'`); } catch(e) {}
    }
    if (!columns.includes('company_id')) {
        try { db.exec(`ALTER TABLE ${tableName} ADD COLUMN company_id INTEGER`); } catch(e) {}
    }
    if (!columns.includes('wholesale_cost_price')) {
        try { 
          db.exec(`ALTER TABLE ${tableName} ADD COLUMN wholesale_cost_price REAL DEFAULT 0`);
          db.exec(`UPDATE ${tableName} SET wholesale_cost_price = cost_price WHERE wholesale_cost_price IS NULL OR wholesale_cost_price = 0`);
        } catch(e) {}
    }
    if (!columns.includes('wholesale_price')) {
        try { 
          db.exec(`ALTER TABLE ${tableName} ADD COLUMN wholesale_price REAL DEFAULT 0`);
          db.exec(`UPDATE ${tableName} SET wholesale_price = retail_price WHERE wholesale_price IS NULL OR wholesale_price = 0`);
        } catch(e) {}
    }
    if (!columns.includes('pieces_per_carton')) {
        try { 
          db.exec(`ALTER TABLE ${tableName} ADD COLUMN pieces_per_carton INTEGER DEFAULT NULL`);
        } catch(e) {}
    }
    if (!columns.includes('barcode')) {
        try { 
          db.exec(`ALTER TABLE ${tableName} ADD COLUMN barcode TEXT`);
        } catch(e) {}
    }
    try {
      db.exec(`CREATE INDEX IF NOT EXISTS idx_${tableName}_barcode ON ${tableName}(barcode)`);
    } catch(e) {}
  });

  // Ensure stock floats are clean (never more than 2 decimals)
  productTables.forEach(row => {
    try {
      db.exec(`UPDATE ${row.name} SET current_stock = ROUND(current_stock, 2) WHERE current_stock IS NOT NULL`);
    } catch(e) {}
  });

  // Performance Indexes
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS favorites (id INTEGER PRIMARY KEY AUTOINCREMENT, category_slug TEXT, product_id INTEGER, UNIQUE(category_slug, product_id))`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_favorites_cat_prod ON favorites(category_slug, product_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_rate_hist_prod ON product_rate_history(product_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_rate_hist_cat_prod ON product_rate_history(category_slug, product_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_proposals_cust ON proposals(customer_name)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_proposal_items_pid ON proposal_items(proposal_id)`);
    productTables.forEach(row => {
      try {
        db.exec(`CREATE INDEX IF NOT EXISTS idx_${row.name}_name ON ${row.name}(item_name)`);
        db.exec(`CREATE INDEX IF NOT EXISTS idx_${row.name}_comp ON ${row.name}(company_id)`);
      } catch(e) {}
    });
  } catch(e) {}

  db.exec(`CREATE TABLE IF NOT EXISTS product_units (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE)`);
  db.exec(`DELETE FROM product_units WHERE name IN ('BAG', 'FEET', 'RUNNING FEET', 'KG', 'LITER', 'METER', 'COTTON')`);
  ['CARTON', 'PCS', 'SET'].forEach(u => {
    try { db.prepare('INSERT OR IGNORE INTO product_units (name) VALUES (?)').run(u); } catch(e) {}
  });

  // Proposals
  db.exec(`CREATE TABLE IF NOT EXISTS proposals (
    id INTEGER PRIMARY KEY AUTOINCREMENT, 
    proposal_number TEXT, 
    customer_name TEXT, 
    location TEXT, 
    phone TEXT, 
    date TEXT, 
    retail_total REAL, 
    cost_total REAL, 
    profit REAL, 
    status TEXT, 
    received_amount REAL DEFAULT 0,
    discount REAL DEFAULT 0,
    seller_name TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Force columns if missing (Migrations)
  const tableInfo = db.prepare("PRAGMA table_info(proposals)").all();
  const columns = tableInfo.map(c => c.name);
  if (!columns.includes('received_amount')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN received_amount REAL DEFAULT 0'); } catch(e) { console.error("Migration failed (received_amount):", e); }
  }
  if (!columns.includes('discount')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN discount REAL DEFAULT 0'); } catch(e) { console.error("Migration failed (discount):", e); }
  }
  if (!columns.includes('seller_name')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN seller_name TEXT'); } catch(e) { console.error("Migration failed (seller_name):", e); }
  }
  if (!columns.includes('created_at')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP'); } catch(e) { console.error("Migration failed (created_at):", e); }
  }
  if (!columns.includes('booking_day')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN booking_day TEXT'); } catch(e) {}
  }
  if (!columns.includes('delivery_day')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN delivery_day TEXT'); } catch(e) {}
  }
  if (!columns.includes('shop_id')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN shop_id INTEGER'); } catch(e) {}
  }
  if (!columns.includes('shop_name')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN shop_name TEXT'); } catch(e) {}
  }
  if (!columns.includes('shop_address')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN shop_address TEXT'); } catch(e) {}
  }
  if (!columns.includes('salesman_name')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN salesman_name TEXT'); } catch(e) {}
  }
  if (!columns.includes('salesman_contact')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN salesman_contact TEXT'); } catch(e) {}
  }
  if (!columns.includes('sys_rating')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN sys_rating TEXT'); } catch(e) { console.error("Migration failed (sys_rating):", e); }
  }
  if (!columns.includes('sys_type')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN sys_type TEXT'); } catch(e) { console.error("Migration failed (sys_type):", e); }
  }
  if (!columns.includes('pv_rating')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN pv_rating TEXT'); } catch(e) { console.error("Migration failed (pv_rating):", e); }
  }
  if (!columns.includes('inverter')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN inverter TEXT'); } catch(e) { console.error("Migration failed (inverter):", e); }
  }
  if (!columns.includes('payment_method')) {
    try { db.exec("ALTER TABLE proposals ADD COLUMN payment_method TEXT DEFAULT 'Cash'"); } catch(e) { console.error("Migration failed (payment_method):", e); }
  }
  if (!columns.includes('tax_percent')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN tax_percent REAL DEFAULT 0.5'); } catch(e) {}
  }
  if (!columns.includes('tax_amount')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN tax_amount REAL DEFAULT 0'); } catch(e) {}
  }
  if (!columns.includes('subtotal')) {
    try { db.exec('ALTER TABLE proposals ADD COLUMN subtotal REAL DEFAULT 0'); } catch(e) {}
  }
  if (!columns.includes('sale_mode')) {
    try { db.exec("ALTER TABLE proposals ADD COLUMN sale_mode TEXT DEFAULT 'retail'"); } catch(e) { console.error("Migration failed (sale_mode):", e); }
  }

  // Same for expenses
  const expInfo = db.prepare("PRAGMA table_info(expenses)").all().map(c => c.name);
  if (!expInfo.includes('created_at')) {
    try { db.exec('ALTER TABLE expenses ADD COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP'); } catch(e) {}
  }

  // Same for employees 
  const empInfo = db.prepare("PRAGMA table_info(employees)").all().map(c => c.name);
  if (!empInfo.includes('created_at')) {
    try { db.exec('ALTER TABLE employees ADD COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP'); } catch(e) {}
  }
  if (!empInfo.includes('date_inactive')) {
    try { db.exec('ALTER TABLE employees ADD COLUMN date_inactive TEXT'); } catch(e) {}
  }

  db.exec(`CREATE TABLE IF NOT EXISTS proposal_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT, 
    proposal_id INTEGER, 
    item_id INTEGER,
    section TEXT, 
    description TEXT, 
    qty REAL, 
    unit_cost REAL, 
    unit_retail REAL, 
    line_cost REAL, 
    line_retail REAL, 
    line_profit REAL,
    FOREIGN KEY(proposal_id) REFERENCES proposals(id) ON DELETE CASCADE
  )`);

  // Migration: Add item_id if missing
  try { db.exec('ALTER TABLE proposal_items ADD COLUMN item_id INTEGER'); } catch(e) {}
  try { db.exec('ALTER TABLE proposal_items ADD COLUMN unit_discounted REAL'); } catch(e) {}
  try { db.exec('ALTER TABLE proposal_items ADD COLUMN unit TEXT'); } catch(e) {}

  // Expenses
  db.exec(`CREATE TABLE IF NOT EXISTS expense_categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE)`);
  db.exec(`CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT, 
    date TEXT, 
    category TEXT, 
    amount REAL, 
    description TEXT, 
    paid_by TEXT, 
    notes TEXT, 
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Employees
  db.exec(`CREATE TABLE IF NOT EXISTS employees (
    id INTEGER PRIMARY KEY AUTOINCREMENT, 
    full_name TEXT, 
    role TEXT, 
    phone TEXT, 
    email TEXT, 
    date_joined TEXT, 
    salary REAL DEFAULT 0, 
    status TEXT DEFAULT 'active', 
    notes TEXT, 
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  try {
    const empCols = db.prepare("PRAGMA table_info(employees)").all().map(c => c.name);
    if (!empCols.includes('status')) db.exec("ALTER TABLE employees ADD COLUMN status TEXT DEFAULT 'active'");
    if (!empCols.includes('salary')) db.exec("ALTER TABLE employees ADD COLUMN salary REAL DEFAULT 0");
    if (!empCols.includes('date_joined')) db.exec("ALTER TABLE employees ADD COLUMN date_joined TEXT");
    if (!empCols.includes('role')) db.exec("ALTER TABLE employees ADD COLUMN role TEXT");
    if (!empCols.includes('phone')) db.exec("ALTER TABLE employees ADD COLUMN phone TEXT");
    if (!empCols.includes('cnic')) db.exec("ALTER TABLE employees ADD COLUMN cnic TEXT");
  } catch (e) {}

  // Employee Salary Payments
  db.exec(`CREATE TABLE IF NOT EXISTS employee_salary_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    month TEXT NOT NULL,
    amount REAL NOT NULL,
    payment_date TEXT NOT NULL,
    payment_method TEXT DEFAULT 'Cash',
    notes TEXT,
    expense_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_esp_emp_month ON employee_salary_payments(employee_id, month)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_esp_month ON employee_salary_payments(month)`);

  // Employee Attendance
  db.exec(`CREATE TABLE IF NOT EXISTS employee_attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    status TEXT NOT NULL,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(employee_id, date)
  )`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_att_date ON employee_attendance(date)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_att_emp_date ON employee_attendance(employee_id, date)`);

  // Migrate employee_attendance columns for overtime hours, rate, and amount
  try {
    const attCols = db.prepare("PRAGMA table_info(employee_attendance)").all().map(c => c.name);
    if (!attCols.includes('overtime_hours')) db.exec('ALTER TABLE employee_attendance ADD COLUMN overtime_hours REAL DEFAULT 0');
    if (!attCols.includes('overtime_rate')) db.exec('ALTER TABLE employee_attendance ADD COLUMN overtime_rate REAL DEFAULT 0');
    if (!attCols.includes('overtime_amount')) db.exec('ALTER TABLE employee_attendance ADD COLUMN overtime_amount REAL DEFAULT 0');

    const empCols = db.prepare("PRAGMA table_info(employees)").all().map(c => c.name);
    if (!empCols.includes('overtime_rate')) db.exec('ALTER TABLE employees ADD COLUMN overtime_rate REAL DEFAULT 0');
  } catch (e) {
    console.warn('Migration error for overtime columns:', e.message);
  }

  // Employee Status History (Active / Inactive date intervals for prorated salaries)
  db.exec(`CREATE TABLE IF NOT EXISTS employee_status_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    effective_date TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_emp_status_hist ON employee_status_history(employee_id, effective_date)`);

  // Ensure Salaries exists in expense_categories
  try {
    db.prepare("INSERT OR IGNORE INTO expense_categories (name) VALUES ('Salaries')").run();
  } catch (e) {}
  
  // Companies
  db.exec(`CREATE TABLE IF NOT EXISTS companies (
    id INTEGER PRIMARY KEY AUTOINCREMENT, 
    name TEXT, 
    description TEXT, 
    amount REAL DEFAULT 0, 
    phone TEXT, 
    email TEXT, 
    address TEXT, 
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  try {
    const compCols = db.prepare("PRAGMA table_info(companies)").all().map(c => c.name);
    if (!compCols.includes('contact_person')) {
      db.exec("ALTER TABLE companies ADD COLUMN contact_person TEXT");
    }
  } catch (e) {}

  // Customers
  db.exec(`CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT, 
    name TEXT, 
    description TEXT, 
    amount REAL DEFAULT 0, 
    phone TEXT, 
    email TEXT, 
    address TEXT, 
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Shops
  db.exec(`CREATE TABLE IF NOT EXISTS shops (
    id INTEGER PRIMARY KEY AUTOINCREMENT, 
    name TEXT, 
    owner_name TEXT, 
    phone TEXT, 
    address TEXT, 
    city TEXT DEFAULT 'Hasan Abdal', 
    amount REAL DEFAULT 0, 
    notes TEXT, 
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Migration for shops
  try {
    const shopCols = db.prepare("PRAGMA table_info(shops)").all().map(c => c.name);
    if (!shopCols.includes('owner_name')) db.exec('ALTER TABLE shops ADD COLUMN owner_name TEXT');
    if (!shopCols.includes('city')) db.exec("ALTER TABLE shops ADD COLUMN city TEXT DEFAULT 'Hasan Abdal'");
    if (!shopCols.includes('notes')) db.exec('ALTER TABLE shops ADD COLUMN notes TEXT');
    if (!shopCols.includes('amount')) db.exec('ALTER TABLE shops ADD COLUMN amount REAL DEFAULT 0');
    if (!shopCols.includes('opening_balance')) db.exec('ALTER TABLE shops ADD COLUMN opening_balance REAL DEFAULT 0');

    // Auto-backfill opening_balance for any existing shops where opening_balance is 0 but starting balance existed
    const zeroOpeningShops = db.prepare('SELECT id, amount FROM shops WHERE opening_balance IS NULL OR opening_balance = 0').all();
    for (const s of zeroOpeningShops) {
      const deliv = db.prepare('SELECT COALESCE(SUM(total_amount - received_amount), 0) as net_unpaid FROM shop_deliveries WHERE shop_id = ?').get(s.id);
      const pays = db.prepare('SELECT COALESCE(SUM(amount), 0) as total_paid FROM shop_payments WHERE shop_id = ?').get(s.id);
      const netTx = (deliv?.net_unpaid || 0) - (pays?.total_paid || 0);
      const calculatedOpening = Math.max(0, Math.round(((s.amount || 0) - netTx) * 100) / 100);
      if (calculatedOpening > 0) {
        db.prepare('UPDATE shops SET opening_balance = ? WHERE id = ?').run(calculatedOpening, s.id);
      }
    }

    // Clean up placeholder dummy notes from demo seed data
    try {
      db.exec("UPDATE shop_deliveries SET notes = '' WHERE notes IN ('Morning routine delivery', 'Driver delivered 3 ctns', 'Delivered 3 ctns', 'Delivered 4 ctns')");
    } catch(e) {}
  } catch(e) {}

  // Favorites
  db.exec(`CREATE TABLE IF NOT EXISTS favorites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_slug TEXT,
    product_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(category_slug, product_id)
  )`);

  // Performance Indexes for ultra-fast queries
  try {
    db.exec(`CREATE INDEX IF NOT EXISTS idx_prop_num ON proposals(proposal_number)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_prop_cust ON proposals(customer_name)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_prop_items_pid ON proposal_items(proposal_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_cust_name ON customers(name)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_cust_phone ON customers(phone)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_comp_name ON companies(name)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_favs_cat_prod ON favorites(category_slug, product_id)`);
  } catch(e) {}

  createIcecreamFactoryTables();
}

function seedInitialData() {
  try {
    const defaultCompanyName = 'Delicious Superstar Foods';
    const defaultAddress = 'Hasan Abdal';
    const defaultPhone = '0315-6795995';
    const defaultTagline = 'Delicious Superstar Foods & Ice Cream Products';

    // Update settings table with new branding
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('company_name', ?)").run(defaultCompanyName);
    db.prepare("DELETE FROM settings WHERE key IN ('branch_id', 'branch_name')").run();
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('address', ?)").run(defaultAddress);
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('phone', ?)").run(defaultPhone);
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('tagline', ?)").run(defaultTagline);

    // Clean up stale logo if it belongs to Baba Waziristan or temporary downloads
    const existingLogo = db.prepare("SELECT value FROM settings WHERE key = 'logo_path'").get();
    if (existingLogo && existingLogo.value && (
      existingLogo.value.toLowerCase().includes('baba') ||
      existingLogo.value.toLowerCase().includes('waziristan') ||
      existingLogo.value.toLowerCase().includes('downloads\\logo.jpg') ||
      existingLogo.value.toLowerCase().includes('downloads/logo.jpg')
    )) {
      db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('logo_path', ?)").run('');
    }

    // Default auto backup directory in Documents
    const defaultBackupDir = (app && typeof app.getPath === 'function') 
      ? path.join(app.getPath('documents'), 'Delicious Superstar Foods Backups')
      : path.join(require('os').homedir(), 'Documents', 'Delicious Superstar Foods Backups');
    const existingBackupDir = db.prepare("SELECT value FROM settings WHERE key = 'auto_backup_dir'").get();
    if (!existingBackupDir || !existingBackupDir.value || existingBackupDir.value.includes('Ishaq Jadoon') || existingBackupDir.value.includes('Ice Cream Factory')) {
      db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('auto_backup_dir', ?)").run(defaultBackupDir);
    }
    try {
      if (!fs.existsSync(defaultBackupDir)) {
        fs.mkdirSync(defaultBackupDir, { recursive: true });
      }
    } catch(e) {}

    // Default expense categories
    const cats = ['Office', 'Transport', 'Utilities', 'Salaries', 'Purchase', 'Other'];
    const expenseStmt = db.prepare('INSERT OR IGNORE INTO expense_categories (name) VALUES (?)');
    cats.forEach(c => expenseStmt.run(c));

    // Update / Ensure FMCG Product category labels
    const productLabels = [
      { slug: 'panels', label: 'Biscuits' },
      { slug: 'inverters', label: 'Cold Drinks' },
      { slug: 'structures', label: 'Jellies & Candies' },
      { slug: 'cables', label: 'Snacks & Chips' },
      { slug: 'breakers', label: 'Chocolates' },
      { slug: 'batteries', label: 'Dairy & Groceries' },
      { slug: 'misc', label: 'Juices & Beverages' },
      { slug: 'others', label: 'General Items' }
    ];
    
    // Always upsert the 8 standard categories and wipe out any legacy solar labels
    productLabels.forEach(l => {
      const existing = db.prepare('SELECT id, label FROM category_labels WHERE slug = ?').get(l.slug);
      if (!existing) {
        db.prepare('INSERT INTO category_labels (slug, label) VALUES (?, ?)').run(l.slug, l.label);
      } else {
        const lowerLabel = String(existing.label || '').toLowerCase().trim();
        const solarKeywords = ['panels', 'solar panels', 'inverters', 'solar inverters', 'structures', 'cables', 'breakers', 'batteries', 'accessories', 'solar', ''];
        if (solarKeywords.includes(lowerLabel)) {
          db.prepare('UPDATE category_labels SET label = ? WHERE slug = ?').run(l.label, l.slug);
        }
      }
    });

    // Delete any stray/orphan categories created with solar names
    try {
      db.prepare(`
        DELETE FROM category_labels 
        WHERE LOWER(label) IN ('panels', 'solar panels', 'inverters', 'solar inverters', 'structures', 'cables', 'breakers', 'batteries', 'accessories', 'solar')
          AND slug NOT IN ('panels', 'inverters', 'structures', 'cables', 'breakers', 'batteries', 'misc', 'others')
      `).run();
    } catch(e) {}

    // Default units
    db.exec(`DELETE FROM product_units WHERE name IN ('FEET', 'RUNNING FEET', 'METER', 'COTTON')`);
    const productUnits = ['PACK', 'PCS', 'BOX', 'BOTTLE', 'CARTON', 'SET'];
    const unitStmt = db.prepare('INSERT OR IGNORE INTO product_units (name) VALUES (?)');
    productUnits.forEach(u => unitStmt.run(u));

    // Seed default Ice Cream Factory data
    seedIcecreamFactoryData();
  } catch (e) {
    console.error("Failed to seed initial data:", e);
  }
}

function clearAllData() {
  try {
    // Disable foreign keys temporarily during mass truncate
    db.pragma('foreign_keys = OFF');

    const transaction = db.transaction(() => {
      // 1. Get all operational tables in the SQLite database dynamically
      const allTables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
      
      // Keep only system configuration and standard lookup categories/units
      const preservedTables = ['settings', 'product_units', 'expense_categories', 'raw_material_categories', 'category_labels', 'app_kv_store'];

      allTables.forEach(row => {
        if (!preservedTables.includes(row.name)) {
          try {
            db.exec(`DELETE FROM "${row.name}"`);
          } catch (e) {
            console.error(`Error clearing table ${row.name}:`, e);
          }
        }
      });

      // 2. Reset all auto-increment counters so all IDs start fresh from 1
      try {
        db.exec(`DELETE FROM sqlite_sequence`);
      } catch (e) {}

      // 3. Mark factory data as seeded so initial demo data is NOT re-inserted on restart
      try {
        db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('factory_data_seeded', '1')").run();
      } catch (e) {}

      // 4. Ensure standard units and factory categories are present
      const defaultUnits = ['PACK', 'PCS', 'BOX', 'BOTTLE', 'CARTON', 'SET', 'Liter', 'Kg', 'COTON', 'Gram', 'Bag'];
      const unitStmt = db.prepare('INSERT OR IGNORE INTO product_units (name) VALUES (?)');
      defaultUnits.forEach(u => {
        try { unitStmt.run(u); } catch (e) {}
      });

      const defaultExpCats = [
        'Factory Operations', 
        'Raw Materials', 
        'Transport & Fuel', 
        'Utilities & Electricity', 
        'Staff Salaries', 
        'Vehicle Maintenance', 
        'Cold Storage & Freezers', 
        'Salaries',
        'Other'
      ];
      const expCatStmt = db.prepare('INSERT OR IGNORE INTO expense_categories (name) VALUES (?)');
      defaultExpCats.forEach(c => {
        try { expCatStmt.run(c); } catch (e) {}
      });

      // Ensure standard raw material categories
      const defaultRawCats = ['Dairy', 'Sweeteners', 'Flavors & Coating', 'Packaging & Sticks', 'Fruits', 'Chocolate', 'Cones', 'Additives', 'General'];
      const rawCatStmt = db.prepare('INSERT OR IGNORE INTO raw_material_categories (name) VALUES (?)');
      defaultRawCats.forEach(c => {
        try { rawCatStmt.run(c); } catch (e) {}
      });

      // Clear operational / temporary records from app_kv_store while preserving configuration (license, hosting timer, cloud credentials, zoom)
      try {
        db.prepare("DELETE FROM app_kv_store WHERE key LIKE 'icecream_daily_temp_scans%'").run();
        db.prepare("INSERT OR REPLACE INTO app_kv_store (key, value) VALUES ('chocolate_stock_liters', '0')").run();
      } catch (e) {}
    });

    transaction();

    // Re-enable foreign keys
    db.pragma('foreign_keys = ON');

    try {
      db.pragma('wal_checkpoint(TRUNCATE)');
      db.exec('VACUUM');
    } catch (e) {
      console.error('Vacuum error:', e);
    }

    return { success: true };
  } catch (err) {
    db.pragma('foreign_keys = ON');
    console.error('clearAllData error:', err);
    return { success: false, error: err.message };
  }
}

// ------ SETTINGS ------
function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const settings = {};
  rows.forEach(r => settings[r.key] = r.value);
  return settings;
}

function saveSettings(data) {
  const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  const transaction = db.transaction(() => {
    for (const [key, value] of Object.entries(data)) {
      stmt.run(key, value);
    }
  });
  transaction();
}

// ------ APP KV STORAGE ------
function getAllKv() {
  try {
    return db.prepare('SELECT key, value FROM app_kv_store').all();
  } catch (e) {
    return [];
  }
}

function setKv(key, value) {
  try {
    const val = typeof value === 'string' ? value : JSON.stringify(value);
    db.prepare('INSERT OR REPLACE INTO app_kv_store (key, value) VALUES (?, ?)').run(key, val);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function saveAllKv(entries) {
  try {
    const stmt = db.prepare('INSERT OR REPLACE INTO app_kv_store (key, value) VALUES (?, ?)');
    const transaction = db.transaction((items) => {
      for (const [key, value] of Object.entries(items)) {
        const val = typeof value === 'string' ? value : JSON.stringify(value);
        stmt.run(key, val);
      }
    });
    transaction(entries);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function getProducts(category, companyId = null) {
  if (!category || category === 'all') {
    return searchAllProducts('', companyId);
  }
  let sql = `
    SELECT p.*, c.name as company_name, (f.id IS NOT NULL) as is_favorite, '${category}' as slug,
      (SELECT prh.purchase_price FROM product_rate_history prh WHERE prh.category_slug = '${category}' AND prh.product_id = p.id AND prh.purchase_price > 0 ORDER BY prh.id DESC LIMIT 1) as last_purchase_price
    FROM products_${category} p
    LEFT JOIN favorites f ON f.category_slug = '${category}' AND f.product_id = p.id
    LEFT JOIN companies c ON c.id = p.company_id
  `;
  
  const params = [];
  if (companyId) {
    sql += ` WHERE p.company_id = ?`;
    params.push(companyId);
  }
  
  sql += ` ORDER BY p.id DESC`;
  try {
    return db.prepare(sql).all(...params);
  } catch (e) {
    console.error(`getProducts error for category "${category}":`, e);
    return [];
  }
}

function findProductByName(itemName, excludeCategory = null, excludeId = null) {
  if (!itemName || typeof itemName !== 'string') return null;
  const cleanName = itemName.trim().replace(/\s+/g, ' ');
  if (!cleanName) return null;
  const lowerName = cleanName.toLowerCase();

  const labels = getCategoryLabels();
  for (const l of labels) {
    const cat = l.slug;
    const catLabel = l.label || cat;
    let sql = `
      SELECT id, item_name, current_stock, '${cat}' as slug, '${catLabel.replace(/'/g, "''")}' as category_label 
      FROM products_${cat} 
      WHERE LOWER(TRIM(COALESCE(item_name, description, ''))) = ?
    `;
    const params = [lowerName];
    if (excludeCategory && excludeId && String(cat).toLowerCase() === String(excludeCategory).toLowerCase()) {
      sql += ' AND id != ?';
      params.push(Number(excludeId));
    }
    try {
      const match = db.prepare(sql).get(...params);
      if (match) {
        return match;
      }
    } catch (e) {}
  }
  return null;
}

function findProductByBarcode(barcode, excludeCategory = null, excludeId = null) {
  if (!barcode || typeof barcode !== 'string') return null;
  const cleanBarcode = barcode.trim();
  if (!cleanBarcode) return null;
  const lowerBarcode = cleanBarcode.toLowerCase();

  const labels = getCategoryLabels();
  for (const l of labels) {
    const cat = l.slug;
    const catLabel = l.label || cat;
    let sql = `
      SELECT p.*, c.name as company_name, '${cat}' as slug, '${catLabel.replace(/'/g, "''")}' as category_label 
      FROM products_${cat} p
      LEFT JOIN companies c ON c.id = p.company_id
      WHERE LOWER(TRIM(COALESCE(p.barcode, ''))) = ?
    `;
    const params = [lowerBarcode];
    if (excludeCategory && excludeId && String(cat).toLowerCase() === String(excludeCategory).toLowerCase()) {
      sql += ' AND p.id != ?';
      params.push(Number(excludeId));
    }
    try {
      const match = db.prepare(sql).get(...params);
      if (match) {
        return match;
      }
    } catch (e) {}
  }
  return null;
}

function addProduct(category, data) {
  const itemName = (data.item_name || data.description || '').trim();
  if (itemName) {
    const existing = findProductByName(itemName);
    if (existing) {
      const catName = existing.category_label || existing.slug;
      throw new Error(`Item "${existing.item_name || itemName}" is already in stock under "${catName}". Duplicate items cannot be added.`);
    }
  }

  if (data.barcode !== undefined && data.barcode !== null) {
    const cleanBarcode = String(data.barcode).trim();
    if (cleanBarcode) {
      const existingBarcode = findProductByBarcode(cleanBarcode);
      if (existingBarcode) {
        const catName = existingBarcode.category_label || existingBarcode.slug;
        throw new Error(`Barcode "${cleanBarcode}" is already assigned to "${existingBarcode.item_name}" under "${catName}".`);
      }
      data.barcode = cleanBarcode;
    } else {
      delete data.barcode;
    }
  }

  if (data.current_stock !== undefined) {
    data.current_stock = Math.round((Number(data.current_stock) || 0) * 100) / 100;
  }
  const keys = Object.keys(data);
  const values = Object.values(data);
  const placeholders = keys.map(() => '?').join(', ');
  const info = db.prepare(`INSERT INTO products_${category} (${keys.join(', ')}) VALUES (${placeholders})`).run(...values);
  return info.lastInsertRowid;
}

function updateProduct(category, id, data) {
  if (data.current_stock !== undefined) {
    data.current_stock = Math.round((Number(data.current_stock) || 0) * 100) / 100;
  }
  if (data.item_name !== undefined) {
    const itemName = String(data.item_name || '').trim();
    if (itemName) {
      const existing = findProductByName(itemName, category, id);
      if (existing) {
        const catName = existing.category_label || existing.slug;
        throw new Error(`Item "${existing.item_name || itemName}" is already in stock under "${catName}". Duplicate items cannot be added.`);
      }
    }
  }

  if (data.barcode !== undefined && data.barcode !== null) {
    const cleanBarcode = String(data.barcode).trim();
    if (cleanBarcode) {
      const existingBarcode = findProductByBarcode(cleanBarcode, category, id);
      if (existingBarcode) {
        const catName = existingBarcode.category_label || existingBarcode.slug;
        throw new Error(`Barcode "${cleanBarcode}" is already assigned to "${existingBarcode.item_name}" under "${catName}".`);
      }
      data.barcode = cleanBarcode;
    } else {
      data.barcode = null;
    }
  }

  const tableInfo = db.prepare(`PRAGMA table_info(products_${category})`).all();
  const columns = tableInfo.map(c => c.name);
  const cleanData = {};
  for (const [key, value] of Object.entries(data)) {
    if (columns.includes(key) && key !== 'id') cleanData[key] = value;
  }
  const updates = Object.keys(cleanData).map(k => `${k} = ?`).join(', ');
  const values = Object.values(cleanData);
  db.prepare(`UPDATE products_${category} SET ${updates} WHERE id = ?`).run(...values, id);
}

function changeProductCategory(oldCategory, newCategory, id, data = {}) {
  if (!oldCategory || !newCategory || !id) {
    throw new Error('Old category, new category, and item ID are required.');
  }

  const oldTable = getProductTable(oldCategory);
  const newTable = getProductTable(newCategory);
  if (!oldTable) throw new Error(`Source category table for "${oldCategory}" does not exist.`);
  if (!newTable) throw new Error(`Target category table for "${newCategory}" does not exist.`);

  if (oldCategory === newCategory) {
    updateProduct(newCategory, id, data);
    return { id, category: newCategory };
  }

  const oldRow = db.prepare(`SELECT * FROM ${oldTable} WHERE id = ?`).get(id);
  if (!oldRow) {
    throw new Error(`Item not found in category "${oldCategory}".`);
  }

  const itemName = (data.item_name !== undefined)
    ? String(data.item_name || '').trim()
    : String(oldRow.item_name || oldRow.description || '').trim();

  if (itemName) {
    const existing = findProductByName(itemName, oldCategory, id);
    if (existing) {
      const catName = existing.category_label || existing.slug;
      throw new Error(`Item "${existing.item_name || itemName}" is already in stock under "${catName}". Duplicate items cannot be added.`);
    }
  }

  const targetTableInfo = db.prepare(`PRAGMA table_info(${newTable})`).all();
  const targetColumns = targetTableInfo.map(c => c.name);

  // Merge oldRow with incoming data updates
  const merged = { ...oldRow, ...data };
  delete merged.id;

  const cleanData = {};
  for (const [key, value] of Object.entries(merged)) {
    if (targetColumns.includes(key)) {
      cleanData[key] = value;
    }
  }

  if (targetColumns.includes('item_name') && cleanData.item_name === undefined) {
    cleanData.item_name = itemName;
  }
  if (targetColumns.includes('wholesale_cost_price') && (cleanData.wholesale_cost_price === undefined || cleanData.wholesale_cost_price === null)) {
    cleanData.wholesale_cost_price = cleanData.cost_price || 0;
  }
  if (targetColumns.includes('wholesale_price') && (cleanData.wholesale_price === undefined || cleanData.wholesale_price === null)) {
    cleanData.wholesale_price = cleanData.retail_price || 0;
  }

  const slugToCode = {
    panels: 'pnl', inverters: 'inv', structures: 'str', cables: 'cab',
    breakers: 'brk', batteries: 'bat', misc: 'msc', others: 'oth'
  };
  const oldCode = slugToCode[oldCategory] || oldCategory;

  let newId = null;

  const migrateTx = db.transaction(() => {
    // 1. Insert into new category table
    const keys = Object.keys(cleanData);
    const placeholders = keys.map(() => '?').join(', ');
    const insertStmt = db.prepare(`INSERT INTO ${newTable} (${keys.join(', ')}) VALUES (${placeholders})`);
    const info = insertStmt.run(...Object.values(cleanData));
    newId = info.lastInsertRowid;

    // 2. Delete from old category table
    db.prepare(`DELETE FROM ${oldTable} WHERE id = ?`).run(id);

    // 3. Update favorites
    try {
      db.prepare('DELETE FROM favorites WHERE category_slug = ? AND product_id = ?').run(newCategory, newId);
      db.prepare('UPDATE favorites SET category_slug = ?, product_id = ? WHERE category_slug = ? AND product_id = ?').run(newCategory, newId, oldCategory, id);
    } catch (e) {
      console.warn('[changeProductCategory] favorites migration error:', e.message);
    }

    // 4. Update product_rate_history
    try {
      db.prepare('UPDATE product_rate_history SET category_slug = ?, product_id = ?, item_name = COALESCE(?, item_name) WHERE category_slug = ? AND product_id = ?').run(newCategory, newId, itemName || null, oldCategory, id);
    } catch (e) {
      console.warn('[changeProductCategory] rate history migration error:', e.message);
    }

    // 5. Update proposal_items
    try {
      db.prepare('UPDATE proposal_items SET section = ?, item_id = ? WHERE (section = ? OR section = ?) AND item_id = ?').run(newCategory, newId, oldCategory, oldCode, id);
    } catch (e) {
      console.warn('[changeProductCategory] proposal items migration error:', e.message);
    }
  });

  migrateTx();

  return { id: newId, category: newCategory };
}

function deleteProduct(category, id) {
  db.prepare(`DELETE FROM products_${category} WHERE id = ?`).run(id);
}

function getCategoryLabels() {
  const legacyMap = {
    panels: 'Biscuits',
    inverters: 'Cold Drinks',
    structures: 'Jellies & Candies',
    cables: 'Snacks & Chips',
    breakers: 'Chocolates',
    batteries: 'Dairy & Groceries',
    misc: 'Juices & Beverages',
    others: 'General Items'
  };
  const solarKeywords = ['panels', 'solar panels', 'inverters', 'solar inverters', 'structures', 'cables', 'breakers', 'batteries', 'accessories', 'solar'];
  const rows = db.prepare('SELECT * FROM category_labels').all();
  return rows.map(r => {
    let lbl = (r.label || '').trim();
    if (!lbl || solarKeywords.includes(lbl.toLowerCase())) {
      lbl = legacyMap[r.slug] || 'General Items';
    }
    return { ...r, label: lbl };
  });
}

function updateCategoryLabel(slug, label) {
  db.prepare('UPDATE category_labels SET label = ? WHERE slug = ?').run(label, slug);
}

function searchAllProducts(query = '', companyId = null) {
  const labels = getCategoryLabels();
  let results = [];
  const qClean = (query || '').trim();
  const qLower = qClean.toLowerCase();
  const qFuzzy = `%${qClean}%`;

  labels.forEach(l => {
    const cat = l.slug;
    const escapedLabel = (l.label || '').replace(/'/g, "''");
    let sql = `
      SELECT p.*, c.name as company_name, (f.id IS NOT NULL) as is_favorite, '${cat}' as slug, '${escapedLabel}' as category_label,
        (SELECT prh.purchase_price FROM product_rate_history prh WHERE prh.category_slug = '${cat}' AND prh.product_id = p.id AND prh.purchase_price > 0 ORDER BY prh.id DESC LIMIT 1) as last_purchase_price
      FROM products_${cat} p 
      LEFT JOIN favorites f ON f.category_slug = '${cat}' AND f.product_id = p.id
      LEFT JOIN companies c ON c.id = p.company_id
    `;
    let params = [];

    if (qClean) {
      const labelMatches = l.label.toLowerCase().includes(qLower);
      if (labelMatches) {
        if (companyId) {
          sql += " WHERE p.company_id = ?";
          params.push(companyId);
        }
      } else {
        sql += ` WHERE (p.item_name LIKE ? OR p.description LIKE ? OR p.barcode LIKE ?)`;
        params.push(qFuzzy, qFuzzy, qFuzzy);
        if (companyId) {
          sql += ` AND p.company_id = ?`;
          params.push(companyId);
        }
      }
    } else if (companyId) {
      sql += " WHERE p.company_id = ?";
      params.push(companyId);
    }

    sql += " ORDER BY p.item_name ASC";
    try {
      const rows = db.prepare(sql).all(...params);
      results = results.concat(rows);
    } catch(e) {}
  });

  return results;
}

function toggleFavorite(category, id) {
  const exists = db.prepare('SELECT id FROM favorites WHERE category_slug = ? AND product_id = ?').get(category, id);
  if (exists) {
    db.prepare('DELETE FROM favorites WHERE id = ?').run(exists.id);
    return { status: 'removed' };
  } else {
    db.prepare('INSERT INTO favorites (category_slug, product_id) VALUES (?, ?)').run(category, id);
    return { status: 'added' };
  }
}

function getFavoriteProducts() {
  const labels = getCategoryLabels();
  let results = [];
  labels.forEach(l => {
    const cat = l.slug;
    const sql = `
      SELECT p.*, '${cat}' as slug, 1 as is_favorite 
      FROM products_${cat} p
      INNER JOIN favorites f ON f.category_slug = '${cat}' AND f.product_id = p.id
    `;
    const rows = db.prepare(sql).all();
    results = results.concat(rows);
  });
  return results;
}

function getCategoryStats() {
    try {
        const labels = getCategoryLabels();
        return labels.map(l => {
            let count = 0;
            try {
                const row = db.prepare(`SELECT COUNT(*) as c FROM products_${l.slug}`).get();
                count = row ? (row.c || 0) : 0;
            } catch(e) {
                count = 0;
            }
            return { ...l, count };
        });
    } catch(e) {
        console.error('getCategoryStats error:', e);
        return [];
    }
}

function addCategory(label) {
    try {
        const slug = label.toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
        
        // Check if exists
        const exists = db.prepare('SELECT id FROM category_labels WHERE slug = ?').get(slug);
        if (exists) return { success: false, error: 'Category already exists' };

        const transaction = db.transaction(() => {
            db.prepare('INSERT INTO category_labels (slug, label) VALUES (?, ?)').run(slug, label);
            db.exec(`CREATE TABLE products_${slug} (
                id INTEGER PRIMARY KEY AUTOINCREMENT, 
                item_name TEXT, 
                description TEXT, 
                current_stock INTEGER DEFAULT 0, 
                unit TEXT DEFAULT 'pcs', 
                cost_price REAL DEFAULT 0, 
                retail_price REAL DEFAULT 0,
                wholesale_cost_price REAL DEFAULT 0,
                wholesale_price REAL DEFAULT 0,
                company_id INTEGER,
                pieces_per_carton INTEGER DEFAULT 12
            )`);
        });
        transaction();
        return { success: true, slug };
    } catch (e) {
        return { success: false, error: e.message || 'Failed to add category' };
    }
}

function deleteCategory(slug) {
    try {
        const transaction = db.transaction(() => {
            db.prepare('DELETE FROM category_labels WHERE slug = ?').run(slug);
            db.prepare('DELETE FROM favorites WHERE category_slug = ?').run(slug);
            db.exec(`DROP TABLE IF EXISTS products_${slug}`);
        });
        transaction();
        return { success: true };
    } catch (e) {
        return { success: false, error: e.message || 'Failed to delete category' };
    }
}

// ------ PROPOSALS ------
function getProposals() {
  return db.prepare('SELECT * FROM proposals ORDER BY id DESC').all();
}

function getProposal(id) {
  const proposal = db.prepare('SELECT * FROM proposals WHERE id = ?').get(id);
  if (proposal) {
    proposal.items = db.prepare('SELECT * FROM proposal_items WHERE proposal_id = ?').all(id);
  }
  return proposal;
}

function getNextProposalNumber() {
  const last = db.prepare('SELECT proposal_number FROM proposals ORDER BY id DESC LIMIT 1').get();
  if (!last) return 'INV-1';
  
  // Try to match INV- first, then fallback to SE- for legacy support
  let match = last.proposal_number.match(/INV-(\d+)/);
  if (!match) match = last.proposal_number.match(/SE-(\d+)/);
  
  if (match) {
    const num = parseInt(match[1]) + 1;
    return `INV-${num}`;
  }
  return 'INV-1';
}

function getNextCustomerName() {
  const last = db.prepare("SELECT customer_name FROM proposals WHERE customer_name LIKE 'Customer-%' OR customer_name LIKE 'CST-%' ORDER BY id DESC LIMIT 1").get();
  if (!last) return 'Customer-1';
  
  const match = last.customer_name.match(/(?:Customer|CST)-(\d+)/);
  if (match) {
    const num = parseInt(match[1]) + 1;
    return `Customer-${num}`;
  }
  return 'Customer-1';
}

function getProductTable(section) {
  if (!section) return null;
  const stockMap = {
    pnl: 'panels', inv: 'inverters', str: 'structures', cab: 'cables',
    brk: 'breakers', bat: 'batteries', msc: 'misc', oth: 'others'
  };
  const tableSlug = stockMap[section] || section;
  const tableName = `products_${tableSlug}`;
  try {
    const exists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?").get(tableName);
    return exists ? tableName : null;
  } catch (e) {
    return null;
  }
}

function saveProposal(data) {
  const { items, ...proposalData } = data;
  let proposalId;
  const transaction = db.transaction(() => {
    // Determine existing columns in proposals table to avoid unknown column errors
    const tableInfo = db.prepare("PRAGMA table_info(proposals)").all();
    const columns = tableInfo.map(c => c.name);
    const cleanData = {};
    for (const [k, v] of Object.entries(proposalData)) {
      if (columns.includes(k)) cleanData[k] = v;
    }

    if (proposalData.id) {
      proposalId = proposalData.id;

      // 1. Restore previous items to stock before updating
      const oldItems = db.prepare('SELECT item_id, section, qty FROM proposal_items WHERE proposal_id = ?').all(proposalId);
      for (const oldItem of oldItems) {
        if (oldItem.item_id && oldItem.section) {
          const table = getProductTable(oldItem.section);
          if (table) {
            try {
              db.prepare(`UPDATE ${table} SET current_stock = ROUND(current_stock + ?, 2) WHERE id = ?`).run(oldItem.qty, oldItem.item_id);
            } catch (stockErr) {
              console.error(`[STOCK RESTORE EDIT] Failed to restore for ${table}:`, stockErr);
            }
          }
        }
      }

      const updates = Object.keys(cleanData).filter(k => k !== 'id').map(k => `${k} = @${k}`).join(', ');
      db.prepare(`UPDATE proposals SET ${updates} WHERE id = @id`).run(cleanData);
      db.prepare('DELETE FROM proposal_items WHERE proposal_id = ?').run(proposalId);
    } else {
      const keys = Object.keys(cleanData);
      const placeholders = keys.map(k => `@${k}`).join(', ');
      const info = db.prepare(`INSERT INTO proposals (${keys.join(', ')}) VALUES (${placeholders})`).run(cleanData);
      proposalId = info.lastInsertRowid;
    }

    if (items && items.length > 0) {
      const stmt = db.prepare(`INSERT INTO proposal_items (proposal_id, item_id, section, description, qty, unit, unit_cost, unit_retail, unit_discounted, line_cost, line_retail, line_profit) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

      for (const item of items) {
        const discPrice = (item.unit_discounted !== undefined && item.unit_discounted !== null) ? item.unit_discounted : item.unit_retail;
        stmt.run(proposalId, item.item_id, item.section, item.description, item.qty, item.unit, item.unit_cost, item.unit_retail, discPrice, item.line_cost, item.line_retail, item.line_profit);
        
        // Deduct stock for all completed/saved sales (both new and edited)
        if (item.item_id && item.section) {
            const table = getProductTable(item.section);
            if (table) {
              try {
                db.prepare(`UPDATE ${table} SET current_stock = MAX(0, ROUND(current_stock - ?, 2)) WHERE id = ?`).run(item.qty, item.item_id);
              } catch(stockErr) {
                console.error(`[STOCK DEDUCT] Failed to deduct for ${table}:`, stockErr);
              }
            }
        }
      }
    }
  });
  transaction();
  return proposalId;
}

function deleteProposal(id) {
  const transaction = db.transaction(() => {
    // 1. Restore all items sold in this proposal back to current_stock
    const items = db.prepare('SELECT item_id, section, qty FROM proposal_items WHERE proposal_id = ?').all(id);
    for (const item of items) {
      if (item.item_id && item.section) {
        const table = getProductTable(item.section);
        if (table) {
          try {
            db.prepare(`UPDATE ${table} SET current_stock = ROUND(current_stock + ?, 2) WHERE id = ?`).run(item.qty, item.item_id);
          } catch (stockErr) {
            console.error(`[STOCK RESTORE DELETE] Failed to restore for ${table}:`, stockErr);
          }
        }
      }
    }

    db.prepare('DELETE FROM proposal_items WHERE proposal_id = ?').run(id);
    db.prepare('DELETE FROM proposals WHERE id = ?').run(id);
  });
  transaction();
}

function updateProposalStatus(id, status) {
  db.prepare('UPDATE proposals SET status = ? WHERE id = ?').run(status, id);
}

function receivePayment(idOrNumber, addedAmount, paymentMethod = 'Cash') {
  let p;
  if (typeof idOrNumber === 'number' || (!isNaN(idOrNumber) && !String(idOrNumber).startsWith('INV-'))) {
    p = db.prepare('SELECT id, proposal_number, retail_total, received_amount FROM proposals WHERE id = ?').get(idOrNumber);
  }
  if (!p) {
    p = db.prepare('SELECT id, proposal_number, retail_total, received_amount FROM proposals WHERE proposal_number = ?').get(String(idOrNumber).replace(/^#/, ''));
  }
  if (!p) return null;
  
  const newReceived = (p.received_amount || 0) + Number(addedAmount || 0);
  const status = newReceived >= (p.retail_total || 0) ? 'Paid' : 'Partial';
  
  db.prepare('UPDATE proposals SET received_amount = ?, status = ?, payment_method = ? WHERE id = ?').run(newReceived, status, paymentMethod, p.id);
  return { newReceived, status, id: p.id, proposalNumber: p.proposal_number };
}

// ------ EXPENSES ------
function getExpenses(filters) {
  let sql = 'SELECT * FROM expenses';
  let params = [];
  
  if (filters && filters.month !== undefined && filters.year !== undefined) {
    const monthStr = String(filters.month + 1).padStart(2, '0');
    sql += ' WHERE date LIKE ?';
    params.push(`${filters.year}-${monthStr}-%`);
  }
  
  sql += ' ORDER BY date DESC, id DESC';
  if (filters && filters.limit) {
    sql += ' LIMIT ?';
    params.push(Number(filters.limit));
  }
  return db.prepare(sql).all(...params);
}

function saveExpense(data) {
  if (data.id) {
    const { id, ...updates } = data;
    const clause = Object.keys(updates).map(k => `${k} = @${k}`).join(', ');
    db.prepare(`UPDATE expenses SET ${clause} WHERE id = @id`).run(data);
  } else {
    const keys = Object.keys(data);
    const placeholders = keys.map(k => `@${k}`).join(', ');
    db.prepare(`INSERT INTO expenses (${keys.join(', ')}) VALUES (${placeholders})`).run(data);
  }
}

function deleteExpense(id) {
  db.transaction(() => {
    db.prepare('DELETE FROM employee_salary_payments WHERE expense_id = ?').run(id);
    db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
  })();
}

function getExpenseCategories() {
  return db.prepare('SELECT * FROM expense_categories ORDER BY name ASC').all();
}

function addExpenseCategory(name) {
  try {
    const info = db.prepare('INSERT INTO expense_categories (name) VALUES (?)').run(name);
    return info.lastInsertRowid;
  } catch (e) {
    return { success: false, error: 'Category already exists or error occurred' };
  }
}

function deleteExpenseCategory(id) {
  try {
    const cat = db.prepare('SELECT * FROM expense_categories WHERE id = ?').get(id);
    if (!cat) return { success: false, error: 'Category not found' };
    const lowerName = (cat.name || '').toLowerCase().trim();
    if (lowerName === 'salaries' || lowerName === 'salary' || lowerName.includes('salar')) {
      return { success: false, error: 'The Salaries category is a protected system category and cannot be deleted.' };
    }
    const countRow = db.prepare('SELECT COUNT(*) as c FROM expenses WHERE LOWER(TRIM(category)) = LOWER(TRIM(?))').get(cat.name);
    if (countRow && countRow.c > 0) {
      return { success: false, error: `Category "${cat.name}" cannot be deleted because it contains ${countRow.c} expense record(s).` };
    }
    db.prepare('DELETE FROM expense_categories WHERE id = ?').run(id);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function getExpensesSummary(filters) {
  const now = new Date();
  let m = now.getMonth();
  let y = now.getFullYear();

  if (filters && filters.month !== undefined && filters.year !== undefined) {
    m = filters.month;
    y = filters.year;
  }

  const monthStr = `${y}-${String(m + 1).padStart(2, '0')}`;
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  
  const monthTotal = db.prepare(`SELECT SUM(amount) as s FROM expenses WHERE date LIKE '${monthStr}-%'`).get().s || 0;
  const dailyTotal = db.prepare("SELECT SUM(amount) as s FROM expenses WHERE substr(date, 1, 10) = ?").get(todayStr)?.s || 0;
  const salariesTotal = db.prepare(`SELECT SUM(amount) as s FROM expenses WHERE (LOWER(category) LIKE '%salar%' OR LOWER(category) LIKE '%wage%' OR LOWER(category) LIKE '%payroll%') AND date LIKE '${monthStr}-%'`).get().s || 0;
  
  return { selectedMonth: monthTotal, daily: dailyTotal, salaries: salariesTotal };
}

// ------ EMPLOYEES & SALARIES & ATTENDANCE ------
function getMonthsRange(startMonth, endMonth) {
  if (!startMonth || !endMonth) return [endMonth || startMonth];
  if (startMonth > endMonth) return [endMonth];
  const months = [];
  let [curY, curM] = startMonth.split('-').map(Number);
  const [endY, endM] = endMonth.split('-').map(Number);
  while (curY < endY || (curY === endY && curM <= endM)) {
    months.push(`${curY}-${String(curM).padStart(2, '0')}`);
    curM++;
    if (curM > 12) {
      curM = 1;
      curY++;
    }
  }
  return months;
}

function getEmployeeActiveDaysInMonth(emp, monthStr) {
  const [yStr, mStr] = monthStr.split('-');
  const y = parseInt(yStr, 10);
  const mo = parseInt(mStr, 10);
  const daysInMonth = new Date(y, mo, 0).getDate();

  let history = [];
  try {
    history = db.prepare('SELECT status, effective_date FROM employee_status_history WHERE employee_id = ? ORDER BY effective_date ASC, id ASC').all(emp.id);
  } catch (e) {}

  if (!history || history.length === 0) {
    const joinDate = (emp.date_joined && emp.date_joined.length >= 10) 
      ? emp.date_joined.slice(0, 10) 
      : (emp.created_at ? emp.created_at.slice(0, 10) : '2000-01-01');
    history = [{ status: 'active', effective_date: joinDate }];
    if (emp.status === 'inactive') {
      const inactDate = (emp.date_inactive && emp.date_inactive.length >= 10)
        ? emp.date_inactive.slice(0, 10)
        : (joinDate || getLocalDateString());
      history.push({ status: 'inactive', effective_date: inactDate });
    }
  }

  let activeDays = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const dayStr = `${monthStr}-${String(d).padStart(2, '0')}`;
    let curStatus = 'unemployed';
    for (let i = history.length - 1; i >= 0; i--) {
      const h = history[i];
      if (h.effective_date <= dayStr) {
        if (h.effective_date === dayStr && h.status === 'inactive') {
          // Inactive effective on dayStr: dayStr was their last working day
          const prevStatus = (i > 0 && history[i - 1].status === 'active') ? 'active' : 'inactive';
          curStatus = prevStatus;
        } else {
          curStatus = h.status;
        }
        break;
      }
    }
    if (curStatus === 'active') {
      activeDays++;
    }
  }

  // Handle mid-month 15th join edge case in 30-day month: exactly 15 active days (half month)
  if (activeDays === 16 && daysInMonth === 30) {
    const hasJoin15 = history.some(h => h.status === 'active' && h.effective_date === `${monthStr}-15`);
    if (hasJoin15) activeDays = 15;
  }

  return { activeDays, daysInMonth };
}

function computeEmployeeSalaryForMonth(emp, targetMonth) {
  const baseSalary = Number(emp.salary) || 0;

  // Determine start month: join_date, status history, or earliest payment
  let joinMonth = targetMonth;
  if (emp.date_joined && emp.date_joined.length >= 7) {
    joinMonth = emp.date_joined.substring(0, 7);
  } else if (emp.created_at && emp.created_at.length >= 7) {
    joinMonth = emp.created_at.substring(0, 7);
  }
  try {
    const minHist = db.prepare('SELECT MIN(substr(effective_date, 1, 7)) as min_m FROM employee_status_history WHERE employee_id = ?').get(emp.id);
    if (minHist && minHist.min_m && minHist.min_m < joinMonth) {
      joinMonth = minHist.min_m;
    }
  } catch (e) {}

  const minPayRow = db.prepare('SELECT MIN(month) as min_m FROM employee_salary_payments WHERE employee_id = ?').get(emp.id);
  const minPayMonth = minPayRow && minPayRow.min_m ? minPayRow.min_m : null;

  let startMonth = joinMonth;
  if (minPayMonth && minPayMonth < startMonth) {
    startMonth = minPayMonth;
  }
  if (startMonth > targetMonth) {
    startMonth = targetMonth;
  }

  const months = getMonthsRange(startMonth, targetMonth);

  // Pre-fetch all payments for this employee from startMonth to targetMonth
  const paymentRows = db.prepare(`
    SELECT month, COALESCE(SUM(amount), 0) as paid, COUNT(*) as cnt
    FROM employee_salary_payments
    WHERE employee_id = ? AND month >= ? AND month <= ?
    GROUP BY month
  `).all(emp.id, startMonth, targetMonth);

  const payMap = new Map();
  for (const r of paymentRows) {
    payMap.set(r.month, { paid: Number(r.paid) || 0, cnt: Number(r.cnt) || 0 });
  }

  let runningUnpaid = 0;
  let runningAdvance = 0;
  let targetData = null;

  for (const m of months) {
    const isTarget = (m === targetMonth);
    const { activeDays, daysInMonth } = getEmployeeActiveDaysInMonth(emp, m);
    let mSalary = 0;
    if (activeDays >= daysInMonth) {
      mSalary = baseSalary;
    } else if (activeDays > 0) {
      mSalary = Math.round((baseSalary / daysInMonth) * activeDays);
    } else {
      mSalary = 0;
    }

    const perDaySalary = daysInMonth > 0 ? (baseSalary / daysInMonth) : 0;

    // Fetch monthly attendance records to calculate actual payable salary based on presents, half-days, and overtime
    const attRecords = db.prepare(`
      SELECT status, overtime_hours, overtime_rate, overtime_amount 
      FROM employee_attendance 
      WHERE employee_id = ? AND date >= ? AND date <= ?
    `).all(emp.id, `${m}-01`, `${m}-${String(daysInMonth).padStart(2, '0')}`);

    let pCount = 0;
    let hdCount = 0;
    let aCount = 0;
    let otHours = 0;
    let otAmount = 0;

    for (const r of attRecords) {
      const s = String(r.status || '').toUpperCase();
      if (s === 'P') {
        pCount++;
        const h = Number(r.overtime_hours) || 0;
        const rate = Number(r.overtime_rate) || 0;
        const amt = Number(r.overtime_amount) || (h * rate);
        if (h > 0) {
          otHours += h;
          otAmount += amt;
        }
      } else if (s === 'HD') {
        hdCount++;
      } else if (s === 'A') {
        aCount++;
      } else if (s === 'OT' || s.startsWith('OT')) {
        pCount++;
        let h = Number(r.overtime_hours) || 0;
        if (!h) {
          const match = s.match(/OT[-:]?(\d+(?:\.\d+)?)/i);
          if (match) h = parseFloat(match[1]);
        }
        const rate = Number(r.overtime_rate) || Number(emp.overtime_rate) || 0;
        const amt = Number(r.overtime_amount) || (h * rate);
        otHours += h;
        otAmount += amt;
      }
    }

    // Actual earned salary based on attendance:
    // Present = 1 day salary, Half Day = 0.5 day salary, Overtime = overtime hours * hourly rate
    let earnedAttendanceSalary = 0;
    if (attRecords.length > 0 || isTarget) {
      earnedAttendanceSalary = Math.round((pCount * perDaySalary) + (hdCount * perDaySalary * 0.5) + otAmount);
    } else {
      // Historical fallback if no attendance records existed in past months
      earnedAttendanceSalary = mSalary;
    }

    const pInfo = payMap.get(m) || { paid: 0, cnt: 0 };
    const mDirectPaid = pInfo.paid;
    const mCnt = pInfo.cnt;

    // Previous unpaid salary from earlier months adds to what is owed!
    const unpaidBroughtIn = runningUnpaid;
    const advanceBroughtIn = runningAdvance;

    const totalDue = earnedAttendanceSalary + unpaidBroughtIn;
    const totalAvailable = mDirectPaid + advanceBroughtIn;

    let effectivePaid = 0;
    let remainingSalary = 0;
    let advanceOut = 0;
    let unpaidOut = 0;

    if (totalAvailable >= totalDue) {
      effectivePaid = totalDue;
      remainingSalary = 0;
      advanceOut = totalAvailable - totalDue;
      unpaidOut = 0;
    } else {
      effectivePaid = totalAvailable;
      remainingSalary = totalDue - totalAvailable;
      advanceOut = 0;
      unpaidOut = remainingSalary;
    }

    if (isTarget) {
      const displayPaid = Math.max(mDirectPaid, effectivePaid);
      const isFullyPaid = totalDue > 0 ? (remainingSalary <= 0) : (mDirectPaid > 0);
      targetData = {
        salary: mSalary,
        base_salary: baseSalary,
        payable_salary: totalDue,
        earned_salary: earnedAttendanceSalary,
        present_days: pCount,
        half_days: hdCount,
        absent_days: aCount,
        overtime_hours: Math.round(otHours * 100) / 100,
        overtime_amount: Math.round(otAmount),
        salary_per_day: Math.round(perDaySalary),
        active_days: activeDays,
        days_in_month: daysInMonth,
        previous_unpaid: unpaidBroughtIn,
        total_payable: totalDue,
        paid_amount: displayPaid,
        direct_paid: mDirectPaid,
        advance_brought_in: advanceBroughtIn,
        advance_applied: Math.min(totalDue, advanceBroughtIn),
        advance_remaining: advanceOut,
        remaining_salary: remainingSalary,
        payment_count: mCnt,
        is_fully_paid: isFullyPaid
      };
      break;
    } else {
      runningUnpaid = unpaidOut;
      runningAdvance = advanceOut;
    }
  }

  if (!targetData) {
    const mDirect = payMap.get(targetMonth)?.paid || 0;
    const mCnt = payMap.get(targetMonth)?.cnt || 0;
    const rem = Math.max(0, baseSalary - mDirect);
    targetData = {
      salary: baseSalary,
      base_salary: baseSalary,
      payable_salary: baseSalary,
      earned_salary: baseSalary,
      present_days: 0,
      half_days: 0,
      absent_days: 0,
      overtime_hours: 0,
      overtime_amount: 0,
      salary_per_day: Math.round(baseSalary / 30),
      active_days: 30,
      days_in_month: 30,
      previous_unpaid: 0,
      total_payable: baseSalary,
      paid_amount: mDirect,
      direct_paid: mDirect,
      advance_brought_in: 0,
      advance_applied: 0,
      advance_remaining: Math.max(0, mDirect - baseSalary),
      remaining_salary: rem,
      payment_count: mCnt,
      is_fully_paid: baseSalary > 0 ? rem <= 0 : true
    };
  }

  return {
    ...emp,
    ...targetData
  };
}

function getEmployees(options = {}) {
  let status = null;
  let month = null;
  let search = '';
  if (typeof options === 'string') {
    status = options;
  } else if (options && typeof options === 'object') {
    status = options.status || null;
    month = options.month || null;
    search = (options.search || '').trim();
  }

  if (!month) {
    const now = new Date();
    month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }

  let query = 'SELECT * FROM employees WHERE 1=1';
  const params = [];

  if (status && status !== 'all' && status !== 'All') {
    query += ' AND LOWER(status) = LOWER(?)';
    params.push(status);
  }
  if (search) {
    query += ' AND (full_name LIKE ? OR role LIKE ? OR phone LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  query += ' ORDER BY full_name ASC';
  const rows = db.prepare(query).all(...params);

  return rows.map(r => computeEmployeeSalaryForMonth(r, month));
}

function getEmployee(id) {
  const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(id);
  if (!emp) return null;
  const payments = db.prepare(`
    SELECT * FROM employee_salary_payments 
    WHERE employee_id = ? 
    ORDER BY payment_date DESC, id DESC
  `).all(id);
  return { ...emp, payments };
}

function saveEmployee(data) {
  try {
    const name = (data.full_name || '').trim();
    if (!name) return { success: false, error: 'Employee name is required.' };

    const salary = Number(data.salary) || 0;
    const role = (data.role || '').trim();
    const phone = (data.phone || '').trim();
    const email = (data.email || '').trim();
    const dateJoined = data.date_joined || getLocalDateString();
    const status = data.status || 'active';
    const notes = data.notes || '';
    const cnic = (data.cnic || '').trim();
    const dateInactive = (status === 'inactive') ? (data.date_inactive || getLocalDateString()) : null;
    const overtimeRate = Math.max(0, parseFloat(data.overtime_rate) || 0);

    if (data.id) {
      const old = db.prepare('SELECT * FROM employees WHERE id = ?').get(data.id);
      db.prepare(`
        UPDATE employees 
        SET full_name = ?, role = ?, phone = ?, email = ?, date_joined = ?, salary = ?, status = ?, notes = ?, cnic = ?, date_inactive = ?, overtime_rate = ?
        WHERE id = ?
      `).run(name, role, phone, email, dateJoined, salary, status, notes, cnic, dateInactive, overtimeRate, data.id);

      // Record in employee_status_history
      try {
        const histCount = db.prepare('SELECT COUNT(*) as cnt FROM employee_status_history WHERE employee_id = ?').get(data.id)?.cnt || 0;
        if (histCount === 0) {
          db.prepare('INSERT INTO employee_status_history (employee_id, status, effective_date) VALUES (?, ?, ?)').run(data.id, 'active', dateJoined);
          if (status === 'inactive' && dateInactive) {
            db.prepare('INSERT INTO employee_status_history (employee_id, status, effective_date) VALUES (?, ?, ?)').run(data.id, 'inactive', dateInactive);
          }
        } else if (old && old.status !== status) {
          const effDate = (status === 'inactive') ? (dateInactive || getLocalDateString()) : (dateJoined || getLocalDateString());
          db.prepare('INSERT INTO employee_status_history (employee_id, status, effective_date) VALUES (?, ?, ?)').run(data.id, status, effDate);
        } else if (old && old.status === 'inactive' && dateInactive && dateInactive !== old.date_inactive) {
          db.prepare('INSERT INTO employee_status_history (employee_id, status, effective_date) VALUES (?, ?, ?)').run(data.id, 'inactive', dateInactive);
        }
      } catch (hErr) {
        console.error('Error updating employee_status_history:', hErr);
      }

      return { success: true, id: data.id };
    } else {
      const res = db.prepare(`
        INSERT INTO employees (full_name, role, phone, email, date_joined, salary, status, notes, cnic, date_inactive, overtime_rate)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(name, role, phone, email, dateJoined, salary, status, notes, cnic, dateInactive, overtimeRate);
      const newId = res.lastInsertRowid;

      try {
        db.prepare('INSERT INTO employee_status_history (employee_id, status, effective_date) VALUES (?, ?, ?)').run(
          newId, 
          status, 
          status === 'inactive' ? (dateInactive || getLocalDateString()) : dateJoined
        );
      } catch (hErr) {
        console.error('Error inserting initial employee_status_history:', hErr);
      }

      return { success: true, id: newId };
    }
  } catch (err) {
    console.error('Error in saveEmployee:', err);
    return { success: false, error: err.message || 'Failed to save employee.' };
  }
}

function deleteEmployee(id) {
  try {
    db.transaction(() => {
      const payments = db.prepare('SELECT expense_id FROM employee_salary_payments WHERE employee_id = ?').all(id);
      for (const p of payments) {
        if (p.expense_id) {
          db.prepare('DELETE FROM expenses WHERE id = ?').run(p.expense_id);
        }
      }
      db.prepare('DELETE FROM employee_salary_payments WHERE employee_id = ?').run(id);
      db.prepare('DELETE FROM employee_attendance WHERE employee_id = ?').run(id);
      try {
        db.prepare('DELETE FROM employee_status_history WHERE employee_id = ?').run(id);
      } catch (e) {}
      db.prepare('DELETE FROM employees WHERE id = ?').run(id);
    })();
    return { success: true };
  } catch (err) {
    console.error('Error in deleteEmployee:', err);
    return { success: false, error: err.message || 'Failed to delete employee.' };
  }
}

function recordSalaryPayment(data) {
  try {
    const empId = Number(data.employee_id);
    const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(empId);
    if (!emp) return { success: false, error: 'Employee not found.' };

    const amount = Number(data.amount) || 0;
    if (amount <= 0) return { success: false, error: 'Payment amount must be greater than 0.' };

    const month = data.month || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    const paymentDate = data.payment_date || getLocalDateString();
    const paymentMethod = data.payment_method || 'Cash';
    const notes = data.notes || '';

    // Format month for readable description, e.g. "Nov 2026"
    const [y, m] = month.split('-');
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthLabel = monthNames[parseInt(m, 10) - 1] ? `${monthNames[parseInt(m, 10) - 1]} ${y}` : month;

    // Check if payment covers salary or is an advance payment
    const baseSalary = Number(emp.salary) || 0;
    const paidRow = db.prepare('SELECT COALESCE(SUM(amount), 0) as paid FROM employee_salary_payments WHERE employee_id = ? AND month = ?').get(empId, month);
    const paidSoFar = Number(paidRow?.paid) || 0;
    const remainingSalary = Math.max(0, baseSalary - paidSoFar);
    const isAdvance = amount > remainingSalary;

    let paymentId;
    let expenseId;

    db.transaction(() => {
      // 1. Ensure Salaries category exists
      db.prepare("INSERT OR IGNORE INTO expense_categories (name) VALUES ('Salaries')").run();

      // 2. Insert into expenses table
      const expDesc = isAdvance 
        ? `Salary & Advance: ${emp.full_name} (${monthLabel})`
        : `Salary: ${emp.full_name} (${monthLabel})`;

      const expRes = db.prepare(`
        INSERT INTO expenses (date, category, amount, description, paid_by, notes)
        VALUES (?, 'Salaries', ?, ?, ?, ?)
      `).run(
        paymentDate,
        amount,
        expDesc,
        paymentMethod,
        notes ? `Employee: ${emp.full_name}. Notes: ${notes}` : `Employee: ${emp.full_name}`
      );
      expenseId = expRes.lastInsertRowid;

      // 3. Insert into employee_salary_payments table
      const payRes = db.prepare(`
        INSERT INTO employee_salary_payments (employee_id, month, amount, payment_date, payment_method, notes, expense_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(empId, month, amount, paymentDate, paymentMethod, notes, expenseId);
      paymentId = payRes.lastInsertRowid;
    })();

    return { success: true, paymentId, expenseId };
  } catch (err) {
    console.error('Error in recordSalaryPayment:', err);
    return { success: false, error: err.message || 'Failed to record salary payment.' };
  }
}

function deleteSalaryPayment(id) {
  try {
    const payment = db.prepare('SELECT * FROM employee_salary_payments WHERE id = ?').get(id);
    if (!payment) return { success: false, error: 'Payment record not found.' };

    db.transaction(() => {
      if (payment.expense_id) {
        db.prepare('DELETE FROM expenses WHERE id = ?').run(payment.expense_id);
      }
      db.prepare('DELETE FROM employee_salary_payments WHERE id = ?').run(id);
    })();

    return { success: true };
  } catch (err) {
    console.error('Error in deleteSalaryPayment:', err);
    return { success: false, error: err.message || 'Failed to delete salary payment.' };
  }
}

function getSalaryPayments(filters = {}) {
  if (!filters) filters = {};
  let query = `
    SELECT esp.*, e.full_name as employee_name, e.role as employee_role
    FROM employee_salary_payments esp
    JOIN employees e ON esp.employee_id = e.id
    WHERE 1=1
  `;
  const params = [];
  if (filters.employee_id) {
    query += ' AND esp.employee_id = ?';
    params.push(Number(filters.employee_id));
  }
  if (filters.month) {
    query += ' AND esp.month = ?';
    params.push(filters.month);
  }
  if (filters.startDate) {
    query += ' AND substr(esp.payment_date, 1, 10) >= ?';
    params.push(filters.startDate.slice(0, 10));
  }
  if (filters.endDate) {
    query += ' AND substr(esp.payment_date, 1, 10) <= ?';
    params.push(filters.endDate.slice(0, 10));
  }
  query += ' ORDER BY esp.payment_date DESC, esp.id DESC';
  return db.prepare(query).all(...params);
}

function getMonthlyAttendance(month) {
  if (!month) {
    const now = new Date();
    month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  const [yearStr, monthStr] = month.split('-');
  const y = parseInt(yearStr, 10);
  const m = parseInt(monthStr, 10);
  const daysInMonth = new Date(y, m, 0).getDate();

  const employees = db.prepare(`
    SELECT id, full_name, role, status, salary, overtime_rate 
    FROM employees 
    ORDER BY full_name ASC
  `).all();

  const records = db.prepare(`
    SELECT ea.* 
    FROM employee_attendance ea
    WHERE ea.date >= ? AND ea.date <= ?
  `).all(`${month}-01`, `${month}-${String(daysInMonth).padStart(2, '0')}`);

  const attMap = {};
  const attDetailsMap = {};
  for (const r of records) {
    if (!attMap[r.employee_id]) attMap[r.employee_id] = {};
    if (!attDetailsMap[r.employee_id]) attDetailsMap[r.employee_id] = {};
    attMap[r.employee_id][r.date] = r.status;
    attDetailsMap[r.employee_id][r.date] = {
      status: r.status,
      overtime_hours: Number(r.overtime_hours) || 0,
      overtime_rate: Number(r.overtime_rate) || 0,
      overtime_amount: Number(r.overtime_amount) || 0,
      notes: r.notes || ''
    };
  }

  return {
    month,
    year: y,
    monthNum: m,
    daysInMonth,
    employees: employees.map(emp => {
      const empAtt = attMap[emp.id] || {};
      const empDet = attDetailsMap[emp.id] || {};
      let present = 0;
      let absent = 0;
      let halfDay = 0;
      let overtime = 0;
      let overtimeHours = 0;
      let overtimeAmount = 0;
      for (let d = 1; d <= daysInMonth; d++) {
        const dStr = `${month}-${String(d).padStart(2, '0')}`;
        const st = empAtt[dStr];
        const det = empDet[dStr];
        if (st === 'P') {
          present++;
          if (det && det.overtime_hours > 0) {
            overtime++;
            overtimeHours += det.overtime_hours;
            overtimeAmount += det.overtime_amount || (det.overtime_hours * det.overtime_rate);
          }
        } else if (st === 'A') {
          absent++;
        } else if (st === 'HD') {
          halfDay++;
        } else if (st === 'OT' || (typeof st === 'string' && st.startsWith('OT'))) {
          present++; // Overtime counts as present
          overtime++;
          let h = det?.overtime_hours || 0;
          if (!h) {
            const m = String(st).match(/OT[-:]?(\d+(?:\.\d+)?)/i);
            if (m) h = parseFloat(m[1]);
          }
          overtimeHours += h;
          overtimeAmount += det?.overtime_amount || (h * (det?.overtime_rate || Number(emp.overtime_rate) || 0));
        }
      }
      overtimeHours = Math.round(overtimeHours * 100) / 100;
      overtimeAmount = Math.round(overtimeAmount);
      return {
        id: emp.id,
        full_name: emp.full_name,
        role: emp.role,
        status: emp.status || 'active',
        salary: emp.salary,
        overtime_rate: emp.overtime_rate || 0,
        attendance: empAtt,
        attendanceDetails: empDet,
        summary: {
          present,
          absent,
          halfDay,
          overtime,
          overtimeHours,
          overtimeAmount,
          hd: halfDay,
          ot: overtime,
          otHours: overtimeHours,
          otAmount: overtimeAmount
        }
      };
    })
  };
}

function setAttendance(employee_id, date, status, notes = '', overtime_hours = 0, overtime_rate = 0, overtime_amount = null) {
  try {
    const cleanStatus = (status || '').trim().toUpperCase();
    if (!cleanStatus || cleanStatus === '-' || cleanStatus === 'NONE' || cleanStatus === 'CLEAR' || cleanStatus === '·') {
      db.prepare('DELETE FROM employee_attendance WHERE employee_id = ? AND date = ?').run(employee_id, date);
      return { success: true, status: '' };
    }

    let otHours = 0;
    let otRate = 0;
    let otAmount = 0;

    if (cleanStatus === 'P' || cleanStatus.startsWith('OT')) {
      otHours = Math.max(0, parseFloat(overtime_hours) || 0);
      otRate = Math.max(0, parseFloat(overtime_rate) || 0);
      otAmount = (overtime_amount != null && !isNaN(parseFloat(overtime_amount)))
        ? Math.max(0, parseFloat(overtime_amount))
        : Math.round(otHours * otRate * 100) / 100;
    }

    db.prepare(`
      INSERT INTO employee_attendance (employee_id, date, status, notes, overtime_hours, overtime_rate, overtime_amount)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(employee_id, date) DO UPDATE SET
        status = excluded.status,
        notes = excluded.notes,
        overtime_hours = excluded.overtime_hours,
        overtime_rate = excluded.overtime_rate,
        overtime_amount = excluded.overtime_amount,
        created_at = CURRENT_TIMESTAMP
    `).run(employee_id, date, cleanStatus, notes, otHours, otRate, otAmount);

    return { 
      success: true, 
      status: cleanStatus, 
      overtime_hours: otHours, 
      overtime_rate: otRate, 
      overtime_amount: otAmount 
    };
  } catch (err) {
    console.error('Error in setAttendance:', err);
    return { success: false, error: err.message };
  }
}

function bulkSetAttendance(date, records = []) {
  try {
    const stmt = db.prepare(`
      INSERT INTO employee_attendance (employee_id, date, status, notes)
      VALUES (?, ?, ?, '')
      ON CONFLICT(employee_id, date) DO UPDATE SET
        status = excluded.status
    `);
    const tx = db.transaction(() => {
      for (const r of records) {
        if (r.employee_id && r.status) {
          stmt.run(r.employee_id, date, r.status);
        }
      }
    });
    tx();
    return { success: true };
  } catch (err) {
    console.error('Error in bulkSetAttendance:', err);
    return { success: false, error: err.message };
  }
}

function getEmployeesPayrollSummary(month) {
  if (!month) {
    const now = new Date();
    month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  const emps = getEmployees({ month });
  const activeEmps = emps.filter(e => e.status !== 'inactive');
  const totalEmployees = activeEmps.length;
  const totalMonthlyPayroll = activeEmps.reduce((sum, e) => sum + (Number(e.salary) || 0), 0);
  const totalPayableSalary = emps.reduce((sum, e) => sum + (Number(e.payable_salary) || Number(e.total_payable) || 0), 0);
  const totalPaid = emps.reduce((sum, e) => sum + (Number(e.paid_amount) || 0), 0);
  const totalRemaining = emps.reduce((sum, e) => sum + (Number(e.remaining_salary) || 0), 0);
  const totalAdvance = emps.reduce((sum, e) => sum + (Number(e.advance_remaining) || 0), 0);

  return {
    month,
    totalEmployees,
    totalMonthlyPayroll,
    totalPayableSalary,
    totalPaidThisMonth: totalPaid,
    totalRemainingThisMonth: totalRemaining,
    totalAdvanceRemaining: totalAdvance
  };
}

// ------ COMPANIES ------
function getCompanies() {
  return db.prepare('SELECT * FROM companies ORDER BY name ASC').all();
}

function saveCompany(data) {
  if (data.id) {
    const { id, ...updates } = data;
    const clause = Object.keys(updates).map(k => `${k} = @${k}`).join(', ');
    db.prepare(`UPDATE companies SET ${clause} WHERE id = @id`).run(data);
    return { success: true, id: data.id };
  } else {
    const keys = Object.keys(data);
    const placeholders = keys.map(k => `@${k}`).join(', ');
    const res = db.prepare(`INSERT INTO companies (${keys.join(', ')}) VALUES (${placeholders})`).run(data);
    return { success: true, id: res.lastInsertRowid };
  }
}

function deleteCompany(id) {
  db.prepare('DELETE FROM companies WHERE id = ?').run(id);
}

// ------ CUSTOMERS ------
function getCustomers() {
  return db.prepare('SELECT * FROM customers ORDER BY name ASC').all();
}

function saveCustomer(data) {
  const custName = (data.name || '').trim();
  if (!custName) {
    throw new Error('Customer name is required.');
  }

  const custDup = data.id
    ? db.prepare('SELECT id, name FROM customers WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND id != ?').get(custName, data.id)
    : db.prepare('SELECT id, name FROM customers WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))').get(custName);
  if (custDup) {
    throw new Error(`A customer with the name "${custName}" already exists. Duplicate names are not allowed.`);
  }

  let customerId;
  const transaction = db.transaction(() => {
    if (data.id) {
      const { id, ...updates } = data;
      const clause = Object.keys(updates).map(k => `${k} = @${k}`).join(', ');
      db.prepare(`UPDATE customers SET ${clause} WHERE id = @id`).run(data);
      customerId = data.id;
    } else {
      const keys = Object.keys(data);
      const placeholders = keys.map(k => `@${k}`).join(', ');
      const info = db.prepare(`INSERT INTO customers (${keys.join(', ')}) VALUES (${placeholders})`).run(data);
      customerId = info.lastInsertRowid;
    }
  });
  transaction();
  return customerId;
}

function deleteCustomer(id) {
  db.prepare('DELETE FROM customers WHERE id = ?').run(id);
}

// ------ DASHBOARD ------
function getDashboardStats(filter = 'daily') {
  console.log('[DASHBOARD] Fetching stats with filter:', filter);
  let period = typeof filter === 'string' ? filter : (filter.period || 'daily');
  
  let propConditions = [];
  let expConditions = [];
  let propParams = [];
  let expParams = [];
  let topSoldConditions = [];
  let topSoldParams = [];

  if (period === 'daily') {
    const targetDate = (typeof filter === 'object' && filter.targetDate) ? filter.targetDate : null;
    if (targetDate) {
      propConditions.push("date(COALESCE(date, created_at), 'localtime') = ?");
      propParams.push(targetDate);
      expConditions.push("substr(COALESCE(date, date(created_at, 'localtime')), 1, 10) = ?");
      expParams.push(targetDate);
      topSoldConditions.push("date(COALESCE(p.date, p.created_at), 'localtime') = ?");
      topSoldParams.push(targetDate);
    } else {
      propConditions.push("date(COALESCE(date, created_at), 'localtime') = date('now', 'localtime')");
      expConditions.push("substr(COALESCE(date, date(created_at, 'localtime')), 1, 10) = date('now', 'localtime')");
      topSoldConditions.push("date(COALESCE(p.date, p.created_at), 'localtime') = date('now', 'localtime')");
    }
  } else if (period === 'monthly') {
    let targetMonth = null;
    if (typeof filter === 'object') {
      if (filter.targetMonth) {
        targetMonth = filter.targetMonth;
      } else if (filter.year && filter.month) {
        targetMonth = `${filter.year}-${String(filter.month).padStart(2, '0')}`;
      }
    }
    if (targetMonth) {
      propConditions.push("strftime('%Y-%m', COALESCE(date, created_at), 'localtime') = ?");
      propParams.push(targetMonth);
      expConditions.push("substr(COALESCE(date, date(created_at, 'localtime')), 1, 7) = ?");
      expParams.push(targetMonth);
      topSoldConditions.push("strftime('%Y-%m', COALESCE(p.date, p.created_at), 'localtime') = ?");
      topSoldParams.push(targetMonth);
    } else {
      propConditions.push("strftime('%Y-%m', COALESCE(date, created_at), 'localtime') = strftime('%Y-%m', 'now', 'localtime')");
      expConditions.push("substr(COALESCE(date, date(created_at, 'localtime')), 1, 7) = strftime('%Y-%m', 'now', 'localtime')");
      topSoldConditions.push("strftime('%Y-%m', COALESCE(p.date, p.created_at), 'localtime') = strftime('%Y-%m', 'now', 'localtime')");
    }
  } else if (period === 'annual') {
    let targetYear = null;
    if (typeof filter === 'object') {
      if (filter.targetYear) targetYear = String(filter.targetYear);
      else if (filter.year) targetYear = String(filter.year);
    }
    if (targetYear) {
      propConditions.push("strftime('%Y', COALESCE(date, created_at), 'localtime') = ?");
      propParams.push(targetYear);
      expConditions.push("substr(COALESCE(date, date(created_at, 'localtime')), 1, 4) = ?");
      expParams.push(targetYear);
      topSoldConditions.push("strftime('%Y', COALESCE(p.date, p.created_at), 'localtime') = ?");
      topSoldParams.push(targetYear);
    } else {
      propConditions.push("strftime('%Y', COALESCE(date, created_at), 'localtime') = strftime('%Y', 'now', 'localtime')");
      expConditions.push("substr(COALESCE(date, date(created_at, 'localtime')), 1, 4) = strftime('%Y', 'now', 'localtime')");
      topSoldConditions.push("strftime('%Y', COALESCE(p.date, p.created_at), 'localtime') = strftime('%Y', 'now', 'localtime')");
    }
  } else if (period === 'custom') {
    let start = typeof filter === 'object' && filter.startDate ? filter.startDate : '';
    let end = typeof filter === 'object' && filter.endDate ? filter.endDate : '';
    if (start && end) {
      propConditions.push("date(COALESCE(date, created_at), 'localtime') >= ? AND date(COALESCE(date, created_at), 'localtime') <= ?");
      propParams.push(start, end);
      expConditions.push("substr(COALESCE(date, date(created_at, 'localtime')), 1, 10) >= ? AND substr(COALESCE(date, date(created_at, 'localtime')), 1, 10) <= ?");
      expParams.push(start, end);
      topSoldConditions.push("date(COALESCE(p.date, p.created_at), 'localtime') >= ? AND date(COALESCE(p.date, p.created_at), 'localtime') <= ?");
      topSoldParams.push(start, end);
    } else if (start) {
      propConditions.push("date(COALESCE(date, created_at), 'localtime') >= ?");
      propParams.push(start);
      expConditions.push("substr(COALESCE(date, date(created_at, 'localtime')), 1, 10) >= ?");
      expParams.push(start);
      topSoldConditions.push("date(COALESCE(p.date, p.created_at), 'localtime') >= ?");
      topSoldParams.push(start);
    } else if (end) {
      propConditions.push("date(COALESCE(date, created_at), 'localtime') <= ?");
      propParams.push(end);
      expConditions.push("substr(COALESCE(date, date(created_at, 'localtime')), 1, 10) <= ?");
      expParams.push(end);
      topSoldConditions.push("date(COALESCE(p.date, p.created_at), 'localtime') <= ?");
      topSoldParams.push(end);
    }
  }

  const propWhereClause = propConditions.length > 0 ? "WHERE " + propConditions.join(" AND ") : "";
  const expWhereClause = expConditions.length > 0 ? "WHERE " + expConditions.join(" AND ") : "";
  const topSoldWhereClause = topSoldConditions.length > 0 ? "WHERE " + topSoldConditions.join(" AND ") : "";

  const proposalCount = db.prepare(`SELECT COUNT(*) as c FROM proposals ${propWhereClause}`).get(...propParams)?.c || 0;
  const revenueStr = db.prepare(`SELECT SUM(retail_total) as r FROM proposals ${propWhereClause}`).get(...propParams)?.r || 0;
  const profitStr = db.prepare(`SELECT SUM(profit) as p FROM proposals ${propWhereClause}`).get(...propParams)?.p || 0;
  const discountStr = db.prepare(`SELECT SUM(discount) as d FROM proposals ${propWhereClause}`).get(...propParams)?.d || 0;
  const expensesStr = db.prepare(`SELECT SUM(amount) as a FROM expenses ${expWhereClause}`).get(...expParams)?.a || 0;

  const employeesCount = db.prepare("SELECT COUNT(*) as c FROM employees WHERE status = 'Active'").get()?.c || 0;
  const totalCustomers = db.prepare("SELECT COUNT(*) as c FROM customers").get()?.c || 0;
  const totalVendors = db.prepare("SELECT COUNT(*) as c FROM companies").get()?.c || 0;
  const totalReceivables = db.prepare("SELECT COALESCE(SUM(amount), 0) as r FROM customers WHERE amount > 0").get()?.r || 0;

  let totalStockUnits = 0;
  let totalStockValuation = 0;
  try {
    const labels = getCategoryLabels();
    labels.forEach(l => {
      const row = db.prepare(`SELECT SUM(current_stock) as s, SUM(current_stock * cost_price) as val FROM products_${l.slug}`).get();
      totalStockUnits += (row?.s || 0);
      totalStockValuation += (row?.val || 0);
    });
  } catch(e) {}

  const recentProposals = db.prepare(`SELECT proposal_number, customer_name, shop_name, phone, date, retail_total, received_amount, status FROM proposals ${propWhereClause} ORDER BY id DESC LIMIT 5`).all(...propParams);
  const recentExpenses = db.prepare(`SELECT date, category, amount, description FROM expenses ${expWhereClause} ORDER BY id DESC LIMIT 5`).all(...expParams);

  // Top Sold for the specific period
  const topSold = db.prepare(`
    SELECT pi.description, SUM(pi.qty) as qty 
    FROM proposal_items pi 
    JOIN proposals p ON pi.proposal_id = p.id 
    ${topSoldWhereClause}
    GROUP BY pi.description 
    ORDER BY qty DESC 
    LIMIT 1
  `).get(...topSoldParams) || { description: '-', qty: 0 };

  // Handle "Name - Desc" format for Dashboard display
  let itemName = topSold.description || '-';
  if (itemName.includes(' - ')) {
    itemName = itemName.split(' - ')[0];
  }

  // Fetch available years for dashboard dropdowns
  const currentYr = new Date().getFullYear();
  const yearsSet = new Set([currentYr, currentYr - 1, currentYr - 2]);
  try {
    const yrRows = db.prepare("SELECT DISTINCT strftime('%Y', COALESCE(date, created_at), 'localtime') as yr FROM proposals WHERE yr IS NOT NULL").all();
    yrRows.forEach(r => { if (r.yr) yearsSet.add(parseInt(r.yr)); });
  } catch(e) {}
  const availableYears = Array.from(yearsSet).filter(Boolean).sort((a, b) => b - a);

  return {
    proposalCount,
    totalRevenue: revenueStr,
    totalProfit: profitStr,
    totalDiscount: discountStr,
    totalExpenses: expensesStr,
    activeEmployees: employeesCount,
    topSold: itemName,
    recentProposals,
    recentExpenses,
    totalCustomers,
    totalVendors,
    totalReceivables,
    totalStockUnits,
    totalStockValuation,
    availableYears
  };
}

// ------ SALES STATS ------
function getItemSales(section, period, targetDate = null) {
  const params = [];
  const conditions = [];

  if (section && section !== 'all') {
    const slugToCode = {
      'panels': 'pnl', 'inverters': 'inv', 'structures': 'str', 'cables': 'cab',
      'breakers': 'brk', 'batteries': 'bat', 'misc': 'msc', 'others': 'oth'
    };
    const codeToSlug = {
      'pnl': 'panels', 'inv': 'inverters', 'str': 'structures', 'cab': 'cables',
      'brk': 'breakers', 'bat': 'batteries', 'msc': 'msc', 'oth': 'others'
    };

    const alt = slugToCode[section] || codeToSlug[section];
    if (alt) {
        conditions.push("(pi.section = ? OR pi.section = ?)");
        params.push(section, alt);
    } else {
        conditions.push("pi.section = ?");
        params.push(section);
    }
  }

  if (period === 'daily') {
    if (targetDate) {
      conditions.push("date(COALESCE(p.date, p.created_at), 'localtime') = ?");
      params.push(targetDate);
    } else {
      conditions.push("date(COALESCE(p.date, p.created_at), 'localtime') = date('now', 'localtime')");
    }
  } else if (period === 'monthly') {
    if (targetDate) {
      conditions.push("strftime('%Y-%m', COALESCE(p.date, p.created_at), 'localtime') = ?");
      params.push(targetDate);
    } else {
      conditions.push("strftime('%Y-%m', COALESCE(p.date, p.created_at), 'localtime') = strftime('%Y-%m', 'now', 'localtime')");
    }
  } else if (period === 'annual') {
    if (targetDate) {
      conditions.push("strftime('%Y', COALESCE(p.date, p.created_at), 'localtime') = ?");
      params.push(String(targetDate));
    } else {
      conditions.push("strftime('%Y', COALESCE(p.date, p.created_at), 'localtime') = strftime('%Y', 'now', 'localtime')");
    }
  } else if (period === 'custom') {
    if (targetDate) {
      let s = typeof targetDate === 'object' ? (targetDate.start || targetDate[0]) : null;
      let e = typeof targetDate === 'object' ? (targetDate.end || targetDate[1]) : null;
      if (s && e) {
        conditions.push("date(COALESCE(p.date, p.created_at), 'localtime') >= ? AND date(COALESCE(p.date, p.created_at), 'localtime') <= ?");
        params.push(s, e);
      }
    }
  }

  const whereClause = conditions.length > 0 ? "WHERE " + conditions.join(" AND ") : "";
  const joinClause = "JOIN proposals p ON pi.proposal_id = p.id";

  const sql = `
    SELECT 
      pi.description,
      pi.section,
      SUM(pi.qty) as total_qty,
      SUM(pi.line_cost) as total_cost,
      SUM(pi.line_retail) as total_revenue,
      SUM(pi.line_profit) as total_profit
    FROM proposal_items pi
    ${joinClause}
    ${whereClause}
    GROUP BY pi.description, pi.section
    ORDER BY total_qty DESC
  `;

  console.log("[STATS] Executing SQL:", sql);
  console.log("[STATS] Params:", params);

  return db.prepare(sql).all(...params);
}

function getReportSummary(filters = {}) {
  const { start = '1970-01-01', end = '2099-12-31' } = filters || {};
  
  // Sales Summary
  const sales = db.prepare(`
    SELECT 
      COUNT(*) as count,
      SUM(retail_total) as amount,
      SUM(cost_total) as cost,
      SUM(profit) as profit
    FROM proposals 
    WHERE date(COALESCE(date, created_at), 'localtime') >= ? AND date(COALESCE(date, created_at), 'localtime') <= ?
  `).get(start, end) || { count: 0, amount: 0, cost: 0, profit: 0 };
  
  const itemsRow = db.prepare(`
    SELECT SUM(qty) as items
    FROM proposal_items pi
    JOIN proposals p ON pi.proposal_id = p.id
    WHERE date(COALESCE(p.date, p.created_at), 'localtime') >= ? AND date(COALESCE(p.date, p.created_at), 'localtime') <= ?
  `).get(start, end);
  const itemsSold = (itemsRow && itemsRow.items) || 0;

  // Expenses Summary
  const expenses = db.prepare(`
    SELECT 
      COUNT(*) as count,
      SUM(amount) as amount
    FROM expenses
    WHERE substr(COALESCE(date, date(created_at, 'localtime')), 1, 10) >= ? AND substr(COALESCE(date, date(created_at, 'localtime')), 1, 10) <= ?
  `).get(start, end) || { count: 0, amount: 0 };

  // Vendor Balances (Current total)
  const vendors = db.prepare(`
    SELECT 
      COUNT(*) as count,
      SUM(amount) as amount
    FROM companies
  `).get() || { count: 0, amount: 0 };

  return {
    sales: {
      count: sales.count || 0,
      amount: sales.amount || 0,
      cost: sales.cost || 0,
      profit: sales.profit || 0,
      itemsSold: itemsSold
    },
    expenses: {
      count: expenses.count || 0,
      amount: expenses.amount || 0
    },
    vendors: {
      count: vendors.count || 0,
      amount: vendors.amount || 0
    }
  };
}

function getAllProposalItems() {
  const sql = `
    SELECT 
      pi.id,
      pi.proposal_id,
      pi.item_id,
      pi.section,
      pi.description,
      pi.qty,
      pi.unit,
      pi.unit_cost,
      pi.unit_retail,
      pi.unit_discounted,
      pi.line_cost,
      pi.line_retail,
      pi.line_profit,
      p.proposal_number,
      p.customer_name,
      p.phone,
      p.seller_name,
      p.payment_method,
      p.sale_mode,
      p.date,
      p.created_at
    FROM proposal_items pi
    JOIN proposals p ON pi.proposal_id = p.id

    UNION ALL

    SELECT
      sdi.id + 1000000 AS id,
      sdi.delivery_id AS proposal_id,
      sdi.carton_id AS item_id,
      CASE WHEN LOWER(COALESCE(sdi.package_type, pc.package_type, 'carton')) = 'shoper' THEN 'Shopers' ELSE 'Cartons' END AS section,
      sdi.carton_name AS description,
      (sdi.delivered_cartons - COALESCE(sdi.returned_cartons, 0)) AS qty,
      CASE WHEN LOWER(COALESCE(sdi.package_type, pc.package_type, 'carton')) = 'shoper' THEN 'shoper' ELSE 'ctns' END AS unit,
      COALESCE(pc.carton_cost_price, 0) AS unit_cost,
      sdi.carton_price AS unit_retail,
      sdi.carton_price AS unit_discounted,
      ((sdi.delivered_cartons - COALESCE(sdi.returned_cartons, 0)) * COALESCE(pc.carton_cost_price, 0)) AS line_cost,
      sdi.line_total AS line_retail,
      (sdi.line_total - ((sdi.delivered_cartons - COALESCE(sdi.returned_cartons, 0)) * COALESCE(pc.carton_cost_price, 0))) AS line_profit,
      sd.invoice_no AS proposal_number,
      sd.shop_name AS customer_name,
      sd.shop_phone AS phone,
      sd.driver_name AS seller_name,
      sd.payment_method,
      'Delivery Sale' AS sale_mode,
      sd.date,
      sd.created_at
    FROM shop_delivery_items sdi
    JOIN shop_deliveries sd ON sdi.delivery_id = sd.id
    LEFT JOIN packed_cartons pc ON sdi.carton_id = pc.id
    WHERE (sdi.delivered_cartons - COALESCE(sdi.returned_cartons, 0)) > 0

    ORDER BY date DESC, id DESC
  `;
  try {
    return db.prepare(sql).all();
  } catch (err) {
    console.error('Error fetching all proposal items:', err);
    return [];
  }
}

function getShops() {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const shops = db.prepare('SELECT * FROM shops ORDER BY name ASC').all();
  for (const s of shops) {
    const delivPaid = db.prepare('SELECT COALESCE(SUM(received_amount), 0) as paid FROM shop_deliveries WHERE shop_id = ?').get(s.id)?.paid || 0;
    const directPaid = db.prepare('SELECT COALESCE(SUM(amount), 0) as paid FROM shop_payments WHERE shop_id = ?').get(s.id)?.paid || 0;
    s.total_paid = delivPaid + directPaid;

    const delivPaidToday = db.prepare('SELECT COALESCE(SUM(received_amount), 0) as paid FROM shop_deliveries WHERE shop_id = ? AND substr(date, 1, 10) = ?').get(s.id, todayStr)?.paid || 0;
    const directPaidToday = db.prepare('SELECT COALESCE(SUM(amount), 0) as paid FROM shop_payments WHERE shop_id = ? AND substr(date, 1, 10) = ?').get(s.id, todayStr)?.paid || 0;
    s.today_paid = delivPaidToday + directPaidToday;

    const delivDueToday = db.prepare('SELECT COALESCE(SUM(remaining_balance), 0) as due FROM shop_deliveries WHERE shop_id = ? AND substr(date, 1, 10) = ?').get(s.id, todayStr)?.due || 0;
    const returnToday = db.prepare('SELECT COALESCE(SUM(total_refund_amount), 0) as ret FROM shop_returns WHERE shop_id = ? AND substr(date, 1, 10) = ? AND adjustment_type = ?').get(s.id, todayStr, 'khata')?.ret || 0;
    s.today_balance = Math.max(0, Math.min(Number(s.amount) || 0, delivDueToday - returnToday - directPaidToday));
  }
  return shops;
}

function getShop(id) {
  const s = db.prepare('SELECT * FROM shops WHERE id = ?').get(id);
  if (!s) return null;
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const delivPaid = db.prepare('SELECT COALESCE(SUM(received_amount), 0) as paid FROM shop_deliveries WHERE shop_id = ?').get(s.id)?.paid || 0;
  const directPaid = db.prepare('SELECT COALESCE(SUM(amount), 0) as paid FROM shop_payments WHERE shop_id = ?').get(s.id)?.paid || 0;
  s.total_paid = delivPaid + directPaid;
  const delivPaidToday = db.prepare('SELECT COALESCE(SUM(received_amount), 0) as paid FROM shop_deliveries WHERE shop_id = ? AND substr(date, 1, 10) = ?').get(s.id, todayStr)?.paid || 0;
  const directPaidToday = db.prepare('SELECT COALESCE(SUM(amount), 0) as paid FROM shop_payments WHERE shop_id = ? AND substr(date, 1, 10) = ?').get(s.id, todayStr)?.paid || 0;
  s.today_paid = delivPaidToday + directPaidToday;

  const delivDueToday = db.prepare('SELECT COALESCE(SUM(remaining_balance), 0) as due FROM shop_deliveries WHERE shop_id = ? AND substr(date, 1, 10) = ?').get(s.id, todayStr)?.due || 0;
  const returnToday = db.prepare('SELECT COALESCE(SUM(total_refund_amount), 0) as ret FROM shop_returns WHERE shop_id = ? AND substr(date, 1, 10) = ? AND adjustment_type = ?').get(s.id, todayStr, 'khata')?.ret || 0;
  s.today_balance = Math.max(0, Math.min(Number(s.amount) || 0, delivDueToday - returnToday - directPaidToday));
  return s;
}

function saveShop(data) {
  const shopName = (data.name || '').trim();
  if (!shopName) {
    throw new Error('Salesman name is required.');
  }

  const shopDup = data.id
    ? db.prepare('SELECT id, name FROM shops WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND id != ?').get(shopName, data.id)
    : db.prepare('SELECT id, name FROM shops WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))').get(shopName);
  if (shopDup) {
    throw new Error(`A salesman with the name "${shopName}" already exists. Duplicate names are not allowed.`);
  }

  let shopId;
  const transaction = db.transaction(() => {
    if (data.id) {
      const existing = db.prepare('SELECT * FROM shops WHERE id = ?').get(data.id);
      if (existing) {
        if (data.opening_balance !== undefined) {
          const oldOpening = Number(existing.opening_balance) || 0;
          const newOpening = Number(data.opening_balance) || 0;
          const diff = newOpening - oldOpening;
          data.amount = Math.max(0, (Number(existing.amount) || 0) + diff);
          data.opening_balance = newOpening;
        } else if (data.amount !== undefined) {
          data.amount = Number(data.amount) || 0;
        }
      }
      const { id, ...updates } = data;
      const clause = Object.keys(updates).map(k => `${k} = @${k}`).join(', ');
      db.prepare(`UPDATE shops SET ${clause} WHERE id = @id`).run(data);
      shopId = data.id;
    } else {
      if (data.opening_balance === undefined && data.amount !== undefined) {
        data.opening_balance = Number(data.amount) || 0;
      } else if (data.opening_balance !== undefined && data.amount === undefined) {
        data.amount = Number(data.opening_balance) || 0;
      }
      const keys = Object.keys(data);
      const placeholders = keys.map(k => `@${k}`).join(', ');
      const info = db.prepare(`INSERT INTO shops (${keys.join(', ')}) VALUES (${placeholders})`).run(data);
      shopId = info.lastInsertRowid;
    }
  });
  transaction();
  return shopId;
}

function deleteShop(id) {
  try {
    const s = db.prepare('SELECT * FROM shops WHERE id = ?').get(id);
    if (!s) return { success: false, error: 'Shop / Salesman not found' };

    db.transaction(() => {
      db.prepare('DELETE FROM shop_payments WHERE shop_id = ?').run(id);
      db.prepare('UPDATE shop_returns SET shop_id = NULL WHERE shop_id = ?').run(id);
      db.prepare('UPDATE shop_deliveries SET shop_id = NULL WHERE shop_id = ?').run(id);
      db.prepare('DELETE FROM shops WHERE id = ?').run(id);
    })();
    return { success: true };
  } catch (err) {
    console.error('Error in deleteShop:', err);
    return { success: false, error: err.message || 'Failed to delete shop.' };
  }
}

function getUnits() {
  return db.prepare('SELECT * FROM product_units ORDER BY name ASC').all();
}

function addUnit(name) {
  try {
    return db.prepare('INSERT INTO product_units (name) VALUES (?)').run(name.toUpperCase());
  } catch(e) { return { success: false, error: e.message }; }
}

function updateUnit(id, name) {
  try {
    return db.prepare('UPDATE product_units SET name = ? WHERE id = ?').run(name.toUpperCase(), id);
  } catch(e) { return { success: false, error: e.message }; }
}

function deleteUnit(id) {
  try {
    return db.prepare('DELETE FROM product_units WHERE id = ?').run(id);
  } catch(e) { return { success: false, error: e.message }; }
}



function close() {
  try {
    if (db && db.open) db.close();
  } catch(e) {}
}


// ------ CLOUD SYNC EXPORT & IMPORT ------
function exportAllData() {
  if (!db) throw new Error('Database not initialized');
  const allTables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
  const tables = {};
  const counts = {};
  let totalRows = 0;

  for (const t of allTables) {
    const tableName = t.name;
    try {
      const rows = db.prepare(`SELECT * FROM "${tableName}"`).all();
      tables[tableName] = rows;
      counts[tableName] = rows.length;
      totalRows += rows.length;
    } catch (err) {
      console.warn(`[ExportAllData] Error reading table ${tableName}:`, err.message);
    }
  }

  return {
    version: 1,
    appName: 'Delicious Superstar Foods',
    exportedAt: new Date().toISOString(),
    totalRows,
    counts,
    tables
  };
}

function importAllData(dump) {
  if (!db) throw new Error('Database not initialized');
  if (!dump || !dump.tables) throw new Error('Invalid dump data structure');

  const tables = dump.tables;
  const restoredCounts = {};

  db.pragma('foreign_keys = OFF');
  const transaction = db.transaction(() => {
    // 1. Clear existing rows in all tables
    const allExistingTables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
    for (const t of allExistingTables) {
      try {
        db.exec(`DELETE FROM "${t.name}"`);
      } catch (e) {
        console.warn(`[ImportAllData] Error clearing table ${t.name}:`, e.message);
      }
    }
    try {
      db.exec(`DELETE FROM sqlite_sequence`);
    } catch (e) {}

    // 2. Helper to insert rows with PRAGMA column sanitization
    function insertRows(tableName, rows) {
      if (!Array.isArray(rows) || rows.length === 0) return 0;
      const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?").get(tableName);
      if (!tableExists) {
        console.warn(`[ImportAllData] Table ${tableName} does not exist in schema, skipping`);
        return 0;
      }

      const tableInfo = db.prepare(`PRAGMA table_info("${tableName}")`).all();
      const validCols = tableInfo.map(c => c.name);

      let count = 0;
      for (const row of rows) {
        const cleanRow = {};
        for (const [k, v] of Object.entries(row)) {
          if (validCols.includes(k)) cleanRow[k] = v;
        }
        const keys = Object.keys(cleanRow);
        if (keys.length === 0) continue;

        const placeholders = keys.map(() => '?').join(', ');
        const colNames = keys.map(k => `"${k}"`).join(', ');
        const values = keys.map(k => cleanRow[k]);

        try {
          db.prepare(`INSERT OR REPLACE INTO "${tableName}" (${colNames}) VALUES (${placeholders})`).run(...values);
          count++;
        } catch (err) {
          console.warn(`[ImportAllData] Failed to insert row into ${tableName}:`, err.message);
        }
      }
      return count;
    }

    // 3. Insert each table's rows
    for (const [tableName, rows] of Object.entries(tables)) {
      if (Array.isArray(rows)) {
        restoredCounts[tableName] = insertRows(tableName, rows);
      }
    }
  });

  transaction();
  db.pragma('foreign_keys = ON');

  return {
    success: true,
    counts: restoredCounts
  };
}

function getKv(key) {
  try {
    const row = db.prepare('SELECT value FROM app_kv_store WHERE key = ?').get(key);
    return row ? row.value : null;
  } catch (e) {
    return null;
  }
}

async function backupDatabase(destinationPath) {
  if (!db) throw new Error('Database not initialized');
  
  // Ensure destination directory exists
  const targetDir = path.dirname(destinationPath);
  if (!fs.existsSync(targetDir)) {
    try {
      fs.mkdirSync(targetDir, { recursive: true });
    } catch (dirErr) {
      console.error('Failed to create backup target directory:', dirErr);
    }
  }

  try {
    db.pragma('wal_checkpoint(TRUNCATE)');
  } catch (e) {
    console.error('WAL checkpoint error during backup:', e);
  }

  // Method 1: native db.backup if available
  try {
    if (typeof db.backup === 'function') {
      await db.backup(destinationPath);
      if (fs.existsSync(destinationPath) && fs.statSync(destinationPath).size > 0) {
        return { success: true, path: destinationPath };
      }
    }
  } catch (e) {
    console.warn('db.backup failed, falling back to VACUUM INTO / copy:', e);
  }

  // Method 2: VACUUM INTO
  try {
    if (fs.existsSync(destinationPath)) {
      try { fs.unlinkSync(destinationPath); } catch (e) {}
    }
    db.prepare('VACUUM INTO ?').run(destinationPath);
    if (fs.existsSync(destinationPath) && fs.statSync(destinationPath).size > 0) {
      return { success: true, path: destinationPath };
    }
  } catch (e) {
    console.warn('VACUUM INTO failed, falling back to copyFileSync:', e);
  }

  // Method 3: direct copyFileSync with checkpoint
  const dbPath = getDbPath();
  fs.copyFileSync(dbPath, destinationPath);
  if (fs.existsSync(destinationPath) && fs.statSync(destinationPath).size > 0) {
    return { success: true, path: destinationPath };
  }

  throw new Error('Backup failed: output file could not be created or is empty');
}

// Rate History & Stock Management Functions
function addProductStock(data) {
  const {
    category,
    productId,
    addedQty = 0,
    purchasePrice = 0,
    retailPrice = null,
    wholesalePrice = null,
    source = 'Manual Stock Add',
    notes = ''
  } = data;

  const current = db.prepare(`SELECT * FROM products_${category} WHERE id = ?`).get(productId);
  if (!current) throw new Error('Product not found');

  const oldStock = Number(current.current_stock) || 0;
  const oldCost = Number(current.cost_price) || 0;
  const inQty = Number(addedQty) || 0;
  const inPrice = Number(purchasePrice) || 0;

  let newCost = inPrice;
  if (oldStock > 0 && oldCost > 0 && inQty > 0) {
    const totalOldVal = oldStock * oldCost;
    const totalInVal = inQty * inPrice;
    const totalQty = oldStock + inQty;
    newCost = totalQty > 0 ? (totalOldVal + totalInVal) / totalQty : inPrice;
  }
  newCost = Math.round(newCost * 100) / 100;

  const newStock = Math.round((Math.max(0, oldStock) + inQty) * 100) / 100;
  const newRetail = (retailPrice !== null && retailPrice !== undefined && retailPrice !== '') 
    ? Number(retailPrice) 
    : (current.retail_price || 0);
  const newWholesale = (wholesalePrice !== null && wholesalePrice !== undefined && wholesalePrice !== '')
    ? Number(wholesalePrice)
    : (current.wholesale_price || current.retail_price || 0);

  const stmt = db.prepare(`
    UPDATE products_${category} 
    SET current_stock = ?, cost_price = ?, wholesale_cost_price = ?, retail_price = ?, wholesale_price = ?
    WHERE id = ?
  `);
  stmt.run(newStock, newCost, newCost, newRetail, newWholesale, productId);

  const historyStmt = db.prepare(`
    INSERT INTO product_rate_history (
      category_slug, product_id, item_name,
      old_stock, added_qty, new_stock,
      old_cost_price, purchase_price, new_cost_price,
      retail_price, wholesale_price, source, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
  `);

  const itemName = current.item_name || current.description || 'Product #' + productId;
  const result = historyStmt.run(
    category, productId, itemName,
    oldStock, inQty, newStock,
    oldCost, inPrice, newCost,
    newRetail, newWholesale, source, notes
  );

  return {
    success: true,
    newStock,
    newCost,
    retailPrice: newRetail,
    wholesalePrice: newWholesale,
    historyId: result.lastInsertRowid
  };
}

function getRateHistory(category = null, productId = null) {
  let sql = `SELECT * FROM product_rate_history`;
  const params = [];
  if (category && productId) {
    sql += ` WHERE category_slug = ? AND product_id = ?`;
    params.push(category, productId);
  } else if (category) {
    sql += ` WHERE category_slug = ?`;
    params.push(category);
  }
  sql += ` ORDER BY id DESC LIMIT 500`;
  return db.prepare(sql).all(...params);
}

function deleteRateHistory(id) {
  return db.prepare('DELETE FROM product_rate_history WHERE id = ?').run(id);
}

function getAllRatesList() {
  const labels = getCategoryLabels();
  let allItems = [];
  
  const histStmt = db.prepare(`
    SELECT created_at, purchase_price, old_cost_price, new_cost_price, source, added_qty 
    FROM product_rate_history 
    WHERE category_slug = ? AND product_id = ? AND purchase_price > 0
    ORDER BY id DESC LIMIT 1
  `);

  labels.forEach(l => {
    const cat = l.slug;
    const catLabel = l.label;
    try {
      const rows = db.prepare(`
        SELECT p.*, '${cat}' as slug, '${catLabel.replace(/'/g, "''")}' as category_label
        FROM products_${cat} p
        ORDER BY p.item_name ASC
      `).all();

      rows.forEach(r => {
        const cost = Number(r.cost_price) || 0;
        const retail = Number(r.retail_price) || 0;
        const profit = retail - cost;
        const profitPct = cost > 0 ? ((profit / cost) * 100) : 0;
        
        let latestHist = null;
        try {
          latestHist = histStmt.get(cat, r.id);
        } catch(e) {}

        allItems.push({
          id: r.id,
          slug: cat,
          category_label: catLabel,
          item_name: r.item_name || r.description || `Item #${r.id}`,
          description: r.description || '',
          unit: r.unit || 'pcs',
          current_stock: r.current_stock || 0,
          cost_price: cost,
          retail_price: retail,
          wholesale_price: r.wholesale_price || retail,
          profit: profit,
          profit_margin_pct: Math.round(profitPct * 10) / 10,
          last_update: latestHist ? latestHist.created_at : null,
          last_purchase_price: latestHist ? latestHist.purchase_price : null,
          last_added_qty: latestHist ? latestHist.added_qty : null
        });
      });
    } catch (e) {
      console.error(`Error loading rates for ${cat}:`, e);
    }
  });

  return allItems;
}

function markProposalPaid(idOrNumber) {
  let p = null;
  if (typeof idOrNumber === 'number' || (!isNaN(Number(idOrNumber)) && !String(idOrNumber).includes('INV') && !String(idOrNumber).includes('-'))) {
    p = db.prepare('SELECT id, retail_total FROM proposals WHERE id = ?').get(Number(idOrNumber));
  }
  if (!p) {
    const cleanNum = String(idOrNumber).replace(/^#/, '').trim();
    p = db.prepare('SELECT id, retail_total FROM proposals WHERE proposal_number = ? OR proposal_number = ? OR id = ?').get(cleanNum, 'INV-' + cleanNum, Number(cleanNum) || 0);
  }
  if (!p) return { success: false, error: 'Proposal not found' };

  db.prepare("UPDATE proposals SET received_amount = retail_total, status = 'Paid' WHERE id = ?").run(p.id);
  return { success: true, id: p.id };
}



// ==========================================
// ICE CREAM FACTORY 5-STAGE WORKFLOW MODULE
// ==========================================

// Helper functions for Ice Cream Factory
function createIcecreamFactoryTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS raw_materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT DEFAULT 'General',
      unit TEXT NOT NULL,
      current_stock REAL DEFAULT 0,
      cost_price REAL DEFAULT 0,
      min_stock_alert REAL DEFAULT 0,
      has_bulk INTEGER DEFAULT 0,
      pack_unit TEXT DEFAULT '',
      pack_size REAL DEFAULT 1,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS raw_material_purchases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      material_id INTEGER NOT NULL REFERENCES raw_materials(id),
      material_name TEXT,
      qty REAL NOT NULL,
      unit TEXT,
      unit_cost REAL NOT NULL,
      total_cost REAL NOT NULL,
      supplier_name TEXT,
      invoice_no TEXT,
      date TEXT,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS raw_material_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      material_id INTEGER NOT NULL,
      material_name TEXT,
      action TEXT,
      qty_change REAL,
      stock_before REAL,
      stock_after REAL,
      reference_id INTEGER,
      date TEXT,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS icecream_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      flavor TEXT,
      unit_cost REAL DEFAULT 0,
      retail_piece_price REAL DEFAULT 0,
      current_single_stock INTEGER DEFAULT 0,
      default_pcs_per_carton INTEGER DEFAULT 20,
      barcode TEXT,
      qr_code TEXT,
      image_path TEXT,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS production_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_number TEXT UNIQUE,
      date TEXT NOT NULL,
      item_id INTEGER NOT NULL REFERENCES icecream_items(id),
      item_name TEXT NOT NULL,
      produced_pieces INTEGER NOT NULL,
      unit_cost REAL DEFAULT 0,
      total_cost REAL DEFAULT 0,
      raw_materials_summary TEXT,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS production_batch_materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id INTEGER NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
      material_id INTEGER NOT NULL,
      material_name TEXT NOT NULL,
      qty_used REAL NOT NULL,
      unit TEXT NOT NULL,
      unit_cost REAL DEFAULT 0,
      line_cost REAL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS packed_cartons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL REFERENCES icecream_items(id),
      item_name TEXT NOT NULL,
      carton_name TEXT NOT NULL,
      package_type TEXT DEFAULT 'carton',
      pieces_per_carton INTEGER NOT NULL,
      carton_cost_price REAL DEFAULT 0,
      carton_sale_price REAL NOT NULL,
      carton_wholesale_price REAL DEFAULT 0,
      factory_carton_stock INTEGER DEFAULT 0,
      stickers_printed INTEGER DEFAULT 0,
      barcode TEXT,
      qr_code TEXT,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS packing_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      packing_number TEXT UNIQUE,
      date TEXT NOT NULL,
      carton_id INTEGER NOT NULL REFERENCES packed_cartons(id),
      item_id INTEGER NOT NULL,
      item_name TEXT NOT NULL,
      package_type TEXT DEFAULT 'carton',
      cartons_packed INTEGER NOT NULL,
      pieces_per_carton INTEGER NOT NULL,
      total_pieces_consumed INTEGER NOT NULL,
      carton_cost REAL DEFAULT 0,
      total_cost REAL DEFAULT 0,
      carton_sale_price REAL DEFAULT 0,
      notes TEXT,
      raw_materials_summary TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS cars (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      car_number TEXT NOT NULL,
      driver_name TEXT NOT NULL,
      phone TEXT,
      area TEXT,
      is_active INTEGER DEFAULT 1,
      default_shop_id INTEGER,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS shops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      owner_name TEXT,
      phone TEXT,
      address TEXT,
      city TEXT DEFAULT 'Wah Cantt',
      amount REAL DEFAULT 0,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS car_inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      car_id INTEGER NOT NULL REFERENCES cars(id),
      carton_id INTEGER NOT NULL REFERENCES packed_cartons(id),
      cartons_loaded INTEGER DEFAULT 0,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(car_id, carton_id)
    );

    CREATE TABLE IF NOT EXISTS car_loading_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dispatch_no TEXT UNIQUE,
      car_id INTEGER NOT NULL REFERENCES cars(id),
      date TEXT NOT NULL,
      total_cartons INTEGER DEFAULT 0,
      notes TEXT,
      edit_changes_json TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS car_loading_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dispatch_id INTEGER NOT NULL REFERENCES car_loading_batches(id) ON DELETE CASCADE,
      carton_id INTEGER NOT NULL,
      carton_name TEXT NOT NULL,
      pieces_per_carton INTEGER NOT NULL,
      cartons_loaded INTEGER NOT NULL,
      sale_price REAL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS shop_deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_no TEXT UNIQUE,
      date TEXT NOT NULL,
      shop_id INTEGER,
      shop_name TEXT NOT NULL,
      shop_phone TEXT,
      shop_address TEXT,
      car_id INTEGER REFERENCES cars(id),
      car_number TEXT,
      driver_name TEXT,
      subtotal REAL DEFAULT 0,
      discount REAL DEFAULT 0,
      deduction_type TEXT DEFAULT 'commission',
      deduction_rate_type TEXT DEFAULT 'percent',
      deduction_value REAL DEFAULT 0,
      deduction_amount REAL DEFAULT 0,
      total_amount REAL DEFAULT 0,
      received_amount REAL DEFAULT 0,
      previous_balance REAL DEFAULT 0,
      remaining_balance REAL DEFAULT 0,
      payment_method TEXT DEFAULT 'Cash',
      notes TEXT,
      status TEXT DEFAULT 'Completed',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS shop_delivery_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      delivery_id INTEGER NOT NULL REFERENCES shop_deliveries(id) ON DELETE CASCADE,
      carton_id INTEGER NOT NULL,
      carton_name TEXT NOT NULL,
      package_type TEXT DEFAULT 'carton',
      pieces_per_carton INTEGER NOT NULL,
      ordered_cartons INTEGER DEFAULT 0,
      delivered_cartons INTEGER NOT NULL,
      returned_cartons INTEGER DEFAULT 0,
      return_destination TEXT DEFAULT 'car',
      carton_price REAL NOT NULL,
      line_total REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS shop_returns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      return_no TEXT UNIQUE,
      delivery_id INTEGER REFERENCES shop_deliveries(id),
      invoice_no TEXT,
      shop_id INTEGER REFERENCES shops(id),
      shop_name TEXT,
      car_id INTEGER REFERENCES cars(id),
      car_number TEXT,
      date TEXT NOT NULL,
      total_cartons_returned INTEGER DEFAULT 0,
      total_refund_amount REAL DEFAULT 0,
      return_destination TEXT DEFAULT 'car',
      adjustment_type TEXT DEFAULT 'khata',
      reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS shop_return_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      return_id INTEGER NOT NULL REFERENCES shop_returns(id) ON DELETE CASCADE,
      delivery_item_id INTEGER,
      carton_id INTEGER NOT NULL,
      carton_name TEXT NOT NULL,
      pieces_per_carton INTEGER DEFAULT 20,
      returned_cartons INTEGER NOT NULL,
      carton_price REAL NOT NULL,
      refund_amount REAL NOT NULL,
      return_destination TEXT DEFAULT 'car'
    );
    CREATE TABLE IF NOT EXISTS shop_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL REFERENCES shops(id),
      amount REAL NOT NULL,
      payment_method TEXT DEFAULT 'Cash',
      receipt_no TEXT,
      date TEXT NOT NULL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact_person TEXT,
      phone TEXT,
      address TEXT,
      city TEXT DEFAULT 'Hasan Abdal',
      amount REAL DEFAULT 0,
      opening_balance REAL DEFAULT 0,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS supplier_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      payment_method TEXT DEFAULT 'Cash',
      receipt_no TEXT,
      date TEXT NOT NULL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS raw_material_purchase_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_id INTEGER NOT NULL REFERENCES raw_material_purchases(id) ON DELETE CASCADE,
      material_id INTEGER NOT NULL REFERENCES raw_materials(id),
      material_name TEXT NOT NULL,
      unit TEXT,
      qty REAL NOT NULL,
      unit_cost REAL NOT NULL,
      total_cost REAL NOT NULL,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS raw_material_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chocolate_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_number TEXT,
      date TEXT NOT NULL,
      liters_produced REAL NOT NULL,
      materials_summary TEXT DEFAULT '',
      materials_json TEXT DEFAULT '[]',
      total_cost REAL DEFAULT 0,
      cost_per_liter REAL DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS chocolate_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      action TEXT NOT NULL,
      liters_change REAL NOT NULL,
      stock_before REAL NOT NULL,
      stock_after REAL NOT NULL,
      reference_id INTEGER,
      reference_no TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  try {
    db.prepare("INSERT OR IGNORE INTO app_kv_store (key, value) VALUES ('chocolate_stock_liters', '0')").run();
  } catch (e) {}

  try {
    const rawCatCount = db.prepare('SELECT COUNT(*) as c FROM raw_material_categories').get().c;
    if (rawCatCount === 0) {
      const insCat = db.prepare('INSERT OR IGNORE INTO raw_material_categories (name) VALUES (?)');
      const seedCats = ['Dairy', 'Sweeteners', 'Flavors & Coating', 'Packaging & Sticks', 'Fruits', 'Chocolate', 'Cones', 'Additives', 'General'];
      seedCats.forEach(c => insCat.run(c));
      try {
        const existingCats = db.prepare("SELECT DISTINCT category FROM raw_materials WHERE category IS NOT NULL AND TRIM(category) != ''").all();
        existingCats.forEach(r => insCat.run(r.category.trim()));
      } catch (err) {}
    }
  } catch (e) {
    console.error('Error initializing raw material categories:', e);
  }

  try {
    const rmpCols = db.prepare("PRAGMA table_info(raw_material_purchases)").all().map(c => c.name);
    if (!rmpCols.includes('supplier_id')) db.exec('ALTER TABLE raw_material_purchases ADD COLUMN supplier_id INTEGER REFERENCES suppliers(id)');
    if (!rmpCols.includes('paid_amount')) db.exec('ALTER TABLE raw_material_purchases ADD COLUMN paid_amount REAL DEFAULT 0');
    if (!rmpCols.includes('remaining_balance')) db.exec('ALTER TABLE raw_material_purchases ADD COLUMN remaining_balance REAL DEFAULT 0');
    if (!rmpCols.includes('payment_method')) db.exec("ALTER TABLE raw_material_purchases ADD COLUMN payment_method TEXT DEFAULT 'Cash'");
    if (!rmpCols.includes('items_count')) db.exec('ALTER TABLE raw_material_purchases ADD COLUMN items_count INTEGER DEFAULT 1');
    if (!rmpCols.includes('previous_balance')) db.exec('ALTER TABLE raw_material_purchases ADD COLUMN previous_balance REAL DEFAULT 0');

    const supCols = db.prepare("PRAGMA table_info(suppliers)").all().map(c => c.name);
    if (!supCols.includes('opening_balance')) db.exec('ALTER TABLE suppliers ADD COLUMN opening_balance REAL DEFAULT 0');

    // Auto-backfill opening_balance for any existing suppliers where opening_balance is 0 but starting balance existed
    const zeroOpeningSuppliers = db.prepare('SELECT id, amount, name FROM suppliers WHERE opening_balance IS NULL OR opening_balance = 0').all();
    for (const s of zeroOpeningSuppliers) {
      const purSum = db.prepare('SELECT COALESCE(SUM(remaining_balance), 0) as net_unpaid FROM raw_material_purchases WHERE supplier_id = ? OR (supplier_name = ? AND supplier_id IS NULL)').get(s.id, s.name);
      const paysSum = db.prepare('SELECT COALESCE(SUM(amount), 0) as total_paid FROM supplier_payments WHERE supplier_id = ?').get(s.id);
      const netTx = (purSum?.net_unpaid || 0) - (paysSum?.total_paid || 0);
      const calculatedOpening = Math.max(0, Math.round(((s.amount || 0) - netTx) * 100) / 100);
      if (calculatedOpening > 0) {
        db.prepare('UPDATE suppliers SET opening_balance = ? WHERE id = ?').run(calculatedOpening, s.id);
      }
    }

    // Populate suppliers from companies and existing purchases if suppliers table is empty
    const supCount = db.prepare('SELECT COUNT(*) as c FROM suppliers').get()?.c || 0;
    if (supCount === 0) {
      try {
        const comps = db.prepare("SELECT name, phone, address, amount, contact_person FROM companies WHERE name IS NOT NULL AND TRIM(name) != ''").all();
        for (const c of comps) {
          db.prepare('INSERT INTO suppliers (name, phone, address, amount, contact_person) VALUES (?, ?, ?, ?, ?)')
            .run(c.name.trim(), c.phone || '', c.address || '', Number(c.amount) || 0, c.contact_person || '');
        }
      } catch (e) {}

      try {
        const purSups = db.prepare("SELECT DISTINCT supplier_name FROM raw_material_purchases WHERE supplier_name IS NOT NULL AND TRIM(supplier_name) != ''").all();
        for (const ps of purSups) {
          const name = ps.supplier_name.trim();
          const exists = db.prepare('SELECT id FROM suppliers WHERE LOWER(name) = LOWER(?)').get(name);
          if (!exists) {
            db.prepare('INSERT INTO suppliers (name, amount) VALUES (?, 0)').run(name);
          }
        }
      } catch (e) {}
    }

    // Link existing purchases to supplier_id where matching (optimized batch update)
    try {
      db.exec(`
        UPDATE raw_material_purchases 
        SET supplier_id = (
          SELECT s.id FROM suppliers s 
          WHERE LOWER(TRIM(s.name)) = LOWER(TRIM(raw_material_purchases.supplier_name)) 
          LIMIT 1
        )
        WHERE supplier_id IS NULL AND supplier_name IS NOT NULL AND TRIM(supplier_name) != '';
      `);
      // Ensure legacy purchases have paid_amount = total_cost if null/zero
      db.exec("UPDATE raw_material_purchases SET paid_amount = total_cost WHERE (paid_amount IS NULL OR paid_amount = 0) AND (remaining_balance IS NULL OR remaining_balance = 0) AND total_cost > 0");
    } catch (e) {}

    // Populate raw_material_purchase_items for legacy purchases only if missing
    try {
      const missingItemsPurchases = db.prepare(`
        SELECT p.id, p.material_id, p.material_name, p.unit, p.qty, p.unit_cost, p.total_cost 
        FROM raw_material_purchases p 
        WHERE p.material_id IS NOT NULL 
          AND NOT EXISTS (SELECT 1 FROM raw_material_purchase_items pi WHERE pi.purchase_id = p.id)
      `).all();
      if (missingItemsPurchases.length > 0) {
        const insItem = db.prepare(`
          INSERT INTO raw_material_purchase_items (purchase_id, material_id, material_name, unit, qty, unit_cost, total_cost)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        for (const p of missingItemsPurchases) {
          insItem.run(p.id, p.material_id, p.material_name, p.unit || 'KG', p.qty || 1, p.unit_cost || 0, p.total_cost || 0);
        }
      }
    } catch (e) {}
    db.exec(`
      UPDATE raw_material_purchases 
      SET invoice_no = 'PUR-' || id 
      WHERE invoice_no IS NULL OR invoice_no = '' OR invoice_no LIKE 'PO-%';
      UPDATE supplier_payments 
      SET receipt_no = 'PAY-' || id 
      WHERE receipt_no IS NULL OR receipt_no = '' OR receipt_no LIKE 'PAY-20%' OR receipt_no LIKE 'PAY-SUP-%';
    `);
    const carCols = db.prepare("PRAGMA table_info(cars)").all().map(c => c.name);
    if (!carCols.includes('is_active')) db.exec('ALTER TABLE cars ADD COLUMN is_active INTEGER DEFAULT 1');
    if (!carCols.includes('area')) db.exec('ALTER TABLE cars ADD COLUMN area TEXT');
    if (!carCols.includes('default_shop_id')) db.exec('ALTER TABLE cars ADD COLUMN default_shop_id INTEGER');
    db.exec("UPDATE cars SET area = '' WHERE area IS NOT NULL AND area != ''");

    const rmCols = db.prepare("PRAGMA table_info(raw_materials)").all().map(c => c.name);
    if (!rmCols.includes('has_bulk')) db.exec("ALTER TABLE raw_materials ADD COLUMN has_bulk INTEGER DEFAULT 0");
    if (!rmCols.includes('pack_unit')) db.exec("ALTER TABLE raw_materials ADD COLUMN pack_unit TEXT DEFAULT ''");
    if (!rmCols.includes('pack_size')) db.exec("ALTER TABLE raw_materials ADD COLUMN pack_size REAL DEFAULT 1");

    const pcCols = db.prepare("PRAGMA table_info(packed_cartons)").all().map(c => c.name);
    if (!pcCols.includes('stickers_printed')) db.exec('ALTER TABLE packed_cartons ADD COLUMN stickers_printed INTEGER DEFAULT 0');
    if (!pcCols.includes('package_type')) db.exec("ALTER TABLE packed_cartons ADD COLUMN package_type TEXT DEFAULT 'carton'");
    if (!pcCols.includes('qr_code')) db.exec("ALTER TABLE packed_cartons ADD COLUMN qr_code TEXT");
    db.exec("UPDATE packed_cartons SET qr_code = barcode WHERE (qr_code IS NULL OR qr_code = '') AND barcode IS NOT NULL AND barcode != ''");

    const pbCols = db.prepare("PRAGMA table_info(packing_batches)").all().map(c => c.name);
    if (!pbCols.includes('package_type')) db.exec("ALTER TABLE packing_batches ADD COLUMN package_type TEXT DEFAULT 'carton'");
    if (!pbCols.includes('raw_materials_summary')) db.exec("ALTER TABLE packing_batches ADD COLUMN raw_materials_summary TEXT DEFAULT ''");

    const sdiCols = db.prepare("PRAGMA table_info(shop_delivery_items)").all().map(c => c.name);
    if (!sdiCols.includes('package_type')) db.exec("ALTER TABLE shop_delivery_items ADD COLUMN package_type TEXT DEFAULT 'carton'");

    const sdCols = db.prepare("PRAGMA table_info(shop_deliveries)").all().map(c => c.name);
    if (!sdCols.includes('deduction_type')) db.exec("ALTER TABLE shop_deliveries ADD COLUMN deduction_type TEXT DEFAULT 'commission'");
    if (!sdCols.includes('deduction_rate_type')) db.exec("ALTER TABLE shop_deliveries ADD COLUMN deduction_rate_type TEXT DEFAULT 'percent'");
    if (!sdCols.includes('deduction_value')) db.exec("ALTER TABLE shop_deliveries ADD COLUMN deduction_value REAL DEFAULT 0");
    if (!sdCols.includes('deduction_amount')) db.exec("ALTER TABLE shop_deliveries ADD COLUMN deduction_amount REAL DEFAULT 0");
    if (!sdCols.includes('discount_type')) db.exec("ALTER TABLE shop_deliveries ADD COLUMN discount_type TEXT DEFAULT 'amount'");
    if (!sdCols.includes('discount_value')) db.exec("ALTER TABLE shop_deliveries ADD COLUMN discount_value REAL DEFAULT 0");

    // Standardize sales delivery invoice numbers to sequential INV-1, INV-2, INV-3...
    const allDeliveries = db.prepare("SELECT id, invoice_no FROM shop_deliveries ORDER BY id ASC").all();
    for (const row of allDeliveries) {
      const trimmed = String(row.invoice_no || '').trim();
      let targetInv = trimmed;
      if (/^\d+$/.test(trimmed)) {
        targetInv = `INV-${trimmed}`;
      } else if (trimmed.startsWith('INV-20')) {
        targetInv = `INV-${row.id}`;
      } else if (!trimmed.toUpperCase().startsWith('INV-')) {
        const m = trimmed.match(/(\d+)$/);
        targetInv = m ? `INV-${m[1]}` : `INV-${row.id}`;
      }
      if (targetInv && targetInv !== trimmed) {
        const exists = db.prepare("SELECT id FROM shop_deliveries WHERE invoice_no = ? AND id != ?").get(targetInv, row.id);
        if (!exists) {
          db.prepare("UPDATE shop_deliveries SET invoice_no = ? WHERE id = ?").run(targetInv, row.id);
          try {
            db.prepare("UPDATE shop_returns SET invoice_no = ? WHERE delivery_id = ? OR invoice_no = ?").run(targetInv, row.id, trimmed);
          } catch (e) {}
        }
      }
    }

    // Standardize shop debt payments to sequential REC-1, REC-2, REC-3...
    const allPayments = db.prepare("SELECT id, receipt_no FROM shop_payments ORDER BY id ASC").all();
    for (const p of allPayments) {
      const trimmed = String(p.receipt_no || '').trim();
      if (!trimmed || trimmed.startsWith('REC-20') || /^\d+$/.test(trimmed)) {
        const targetRec = `REC-${p.id}`;
        const exists = db.prepare("SELECT id FROM shop_payments WHERE receipt_no = ? AND id != ?").get(targetRec, p.id);
        if (!exists) {
          db.prepare("UPDATE shop_payments SET receipt_no = ? WHERE id = ?").run(targetRec, p.id);
        }
      }
    }

    // Standardize shop returns to sequential RET-1, RET-2, RET-3...
    const allReturns = db.prepare("SELECT id, return_no FROM shop_returns ORDER BY id ASC").all();
    for (const ret of allReturns) {
      const trimmed = String(ret.return_no || '').trim();
      if (!trimmed || trimmed.startsWith('RET-20') || /^\d+$/.test(trimmed)) {
        const targetRet = `RET-${ret.id}`;
        const exists = db.prepare("SELECT id FROM shop_returns WHERE return_no = ? AND id != ?").get(targetRet, ret.id);
        if (!exists) {
          db.prepare("UPDATE shop_returns SET return_no = ? WHERE id = ?").run(targetRet, ret.id);
        }
      }
    }
  } catch(e) {}

  try {
    db.exec(`CREATE INDEX IF NOT EXISTS idx_car_inv_car ON car_inventory(car_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_car_inv_carton ON car_inventory(carton_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_shop_del_date ON shop_deliveries(date)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_shop_del_car ON shop_deliveries(car_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_shop_del_shop ON shop_deliveries(shop_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_prod_batches_date ON production_batches(date)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_prod_batches_item ON production_batches(item_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_packing_batches_date ON packing_batches(date)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_packing_batches_carton ON packing_batches(carton_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_shop_payments_shop ON shop_payments(shop_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_shop_payments_date ON shop_payments(date)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_sdi_delivery_id ON shop_delivery_items(delivery_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_sdi_carton_id ON shop_delivery_items(carton_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_rmp_supplier_id ON raw_material_purchases(supplier_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_rmp_date ON raw_material_purchases(date)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_rmpi_purchase_id ON raw_material_purchase_items(purchase_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_rmpi_material_id ON raw_material_purchase_items(material_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_rml_material_id ON raw_material_logs(material_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_rml_date ON raw_material_logs(date)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_supplier_payments_sup ON supplier_payments(supplier_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_supplier_payments_date ON supplier_payments(date)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_shop_returns_del ON shop_returns(delivery_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_shop_returns_shop ON shop_returns(shop_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_shop_returns_date ON shop_returns(date)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category)`);

    // Clean up orphaned foreign key references in shop_returns
    try {
      db.exec(`UPDATE shop_returns SET delivery_id = NULL WHERE delivery_id IS NOT NULL AND delivery_id NOT IN (SELECT id FROM shop_deliveries)`);
    } catch (e) {}
  } catch (e) {}
}

function seedIcecreamFactoryData() {
  try {
    // If factory data has already been seeded or explicitly cleared by user, do not recreate demo data
    const isSeeded = db.prepare("SELECT value FROM settings WHERE key = 'factory_data_seeded'").get();
    if (isSeeded && isSeeded.value === '1') {
      return;
    }

    // 1. Raw Materials seed
    const rawCount = db.prepare('SELECT COUNT(*) as c FROM raw_materials').get().c;
    if (rawCount === 0) {
      const stmt = db.prepare('INSERT INTO raw_materials (name, category, unit, current_stock, cost_price, min_stock_alert) VALUES (?, ?, ?, ?, ?, ?)');
      const defaults = [
        ['Fresh Whole Milk', 'Dairy', 'Liter', 150, 180, 30],
        ['Refined Sugar', 'Sweeteners', 'Kg', 100, 150, 20],
        ['Dairy Cream (35%)', 'Dairy', 'Kg', 50, 650, 10],
        ['Cocoa & Chocolate Coating', 'Flavors & Coating', 'Kg', 30, 950, 5],
        ['Wooden Chocbar Sticks', 'Packaging & Sticks', 'Pcs', 5000, 0.8, 500],
        ['Ice Loly Sticks', 'Packaging & Sticks', 'Pcs', 3000, 0.5, 300],
        ['Ice Cream Wrappers & Foils', 'Packaging & Sticks', 'Pcs', 4000, 1.5, 500],
        ['Corrugated Outer Cartons', 'Packaging & Sticks', 'Pcs', 300, 35, 30],
        ['Pure Vanilla & Fruit Extracts', 'Flavors & Coating', 'Liter', 15, 850, 3]
      ];
      defaults.forEach(d => stmt.run(...d));
    }

    // 2. Ice Cream Items seed (single pieces)
    const itemCount = db.prepare('SELECT COUNT(*) as c FROM icecream_items').get().c;
    if (itemCount === 0) {
      const stmt = db.prepare('INSERT INTO icecream_items (name, flavor, unit_cost, retail_piece_price, current_single_stock, default_pcs_per_carton) VALUES (?, ?, ?, ?, ?, ?)');
      const defaults = [
        ['Chocbar', 'Rich Milk Chocolate', 10, 40, 100, 20],
        ['Ice Loly', 'Orange & Mango Twist', 7, 25, 80, 20],
        ['Mango Bar', 'Alphonso Mango', 12, 40, 60, 20],
        ['Kulfi Stick', 'Traditional Khoya Pista', 15, 50, 50, 20],
        ['Crunch Cone', 'Vanilla Chocolate Crisp', 20, 60, 40, 15]
      ];
      defaults.forEach(d => stmt.run(...d));
    }

    // 3. Packed Cartons seed (warehouse ready-to-sell inventory)
    const cartonCount = db.prepare('SELECT COUNT(*) as c FROM packed_cartons').get().c;
    if (cartonCount === 0) {
      const items = db.prepare('SELECT id, name, unit_cost, default_pcs_per_carton FROM icecream_items').all();
      const insertCarton = db.prepare('INSERT INTO packed_cartons (item_id, item_name, carton_name, pieces_per_carton, carton_cost_price, carton_sale_price, carton_wholesale_price, factory_carton_stock, barcode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
      
      const cartonSpecs = {
        'Chocbar': { pcs: 20, sale: 250, wholesale: 240, stock: 15 },
        'Ice Loly': { pcs: 20, sale: 200, wholesale: 190, stock: 10 },
        'Mango Bar': { pcs: 20, sale: 300, wholesale: 280, stock: 8 },
        'Kulfi Stick': { pcs: 20, sale: 380, wholesale: 360, stock: 6 },
        'Crunch Cone': { pcs: 15, sale: 420, wholesale: 400, stock: 5 }
      };

      items.forEach(item => {
        const spec = cartonSpecs[item.name] || { pcs: item.default_pcs_per_carton || 20, sale: 250, wholesale: 240, stock: 5 };
        const cost = (item.unit_cost || 10) * spec.pcs;
        const autoBarcode = Math.floor(100000000000 + Math.random() * 900000000000).toString();
        insertCarton.run(item.id, item.name, `${item.name} Carton (${spec.pcs} Pcs)`, spec.pcs, cost, spec.sale, spec.wholesale, spec.stock, autoBarcode);
      });
    }

    // Ensure all packed cartons have a unique random 12-digit barcode for thermal sticker printing & scanning
    try {
      const unbarcoded = db.prepare("SELECT id FROM packed_cartons WHERE barcode IS NULL OR TRIM(barcode) = '' OR barcode LIKE '8900000000%'").all();
      if (unbarcoded && unbarcoded.length > 0) {
        const updateBc = db.prepare("UPDATE packed_cartons SET barcode = ? WHERE id = ?");
        unbarcoded.forEach(c => {
          const randCode = Math.floor(100000000000 + Math.random() * 900000000000).toString();
          updateBc.run(randCode, c.id);
        });
      }
    } catch (e) {
      console.warn('Packed cartons barcode backfill check:', e);
    }

    // 4. Cars seed
    const carsCount = db.prepare('SELECT COUNT(*) as c FROM cars').get().c;
    if (carsCount === 0) {
      const insertCar = db.prepare('INSERT INTO cars (car_number, driver_name, phone, area) VALUES (?, ?, ?, ?)');
      const c1 = insertCar.run('Suzuki Bolan - LEA-4521', 'Muhammad Ali', '0301-5551234', '');
      const c2 = insertCar.run('Shahzore Van - RIP-8820', 'Tariq Shahzad', '0313-7778899', '');

      // Seed initial loaded stock for car 1
      const cartons = db.prepare('SELECT id, carton_name FROM packed_cartons').all();
      if (cartons.length >= 2) {
        const loadStmt = db.prepare('INSERT INTO car_inventory (car_id, carton_id, cartons_loaded) VALUES (?, ?, ?)');
        loadStmt.run(c1.lastInsertRowid, cartons[0].id, 5); // 5 Chocbar cartons
        loadStmt.run(c1.lastInsertRowid, cartons[1].id, 4); // 4 Ice Loly cartons
      }
    }

    // 5. Shops seed
    const shopsCount = db.prepare('SELECT COUNT(*) as c FROM shops').get().c;
    if (shopsCount === 0) {
      const insertShop = db.prepare('INSERT INTO shops (name, owner_name, phone, address, city, amount) VALUES (?, ?, ?, ?, ?, ?)');
      insertShop.run('Madina Bakers & Cold Point', 'Haji Aslam', '0300-9876543', 'Main GT Road, Wah Cantt', 'Wah Cantt', 0);
      insertShop.run('Al-Rehman Super Store', 'M. Tariq', '0321-4567890', 'Barrier 3, Taxila', 'Taxila', 0);
      insertShop.run('Bismillah Karyana & Refreshment', 'Rashid Khan', '0333-1122334', 'Saddar Bazar, Rawalpindi', 'Rawalpindi', 0);
    }

    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('factory_data_seeded', '1')").run();
  } catch (err) {
    console.error('Failed to seed ice cream factory data:', err);
  }
}


// Ice Cream Factory Methods

// --- STAGE 1: RAW MATERIALS ---
function getRawMaterialCategories() {
  try {
    return db.prepare('SELECT * FROM raw_material_categories ORDER BY name ASC').all();
  } catch (e) {
    return [];
  }
}

function addRawMaterialCategory(name) {
  try {
    const trimmed = (name || '').trim();
    if (!trimmed) return { success: false, error: 'Category name cannot be empty' };
    const info = db.prepare('INSERT INTO raw_material_categories (name) VALUES (?)').run(trimmed);
    return { success: true, id: info.lastInsertRowid, name: trimmed };
  } catch (e) {
    return { success: false, error: 'Category already exists or error occurred' };
  }
}

function deleteRawMaterialCategory(id) {
  try {
    const cat = db.prepare('SELECT * FROM raw_material_categories WHERE id = ?').get(id);
    if (!cat) return { success: false, error: 'Category not found' };

    const countRow = db.prepare('SELECT COUNT(*) as c FROM raw_materials WHERE LOWER(TRIM(category)) = LOWER(TRIM(?))').get(cat.name);
    if (countRow && countRow.c > 0) {
      return { 
        success: false,
        error: `Category "${cat.name}" cannot be deleted because it contains ${countRow.c} raw material entry/entries. Please reassign or delete them first.` 
      };
    }

    db.prepare('DELETE FROM raw_material_categories WHERE id = ?').run(id);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function ensureRawMaterialBulkColumns() {
  try {
    const rmCols = db.prepare("PRAGMA table_info(raw_materials)").all().map(c => c.name);
    if (!rmCols.includes('has_bulk')) db.exec("ALTER TABLE raw_materials ADD COLUMN has_bulk INTEGER DEFAULT 0");
    if (!rmCols.includes('pack_unit')) db.exec("ALTER TABLE raw_materials ADD COLUMN pack_unit TEXT DEFAULT ''");
    if (!rmCols.includes('pack_size')) db.exec("ALTER TABLE raw_materials ADD COLUMN pack_size REAL DEFAULT 1");
  } catch (e) {}
}

function getRawMaterials() {
  ensureRawMaterialBulkColumns();
  return db.prepare(`
    SELECT rm.*, 
           ROUND(
             CASE 
               WHEN (rm.has_bulk = 1 OR rm.has_bulk = '1') AND rm.pack_size > 1 
               THEN (rm.current_stock / rm.pack_size) * rm.cost_price 
               ELSE rm.current_stock * rm.cost_price 
             END, 2) as total_value,
           (SELECT COUNT(*) FROM raw_material_logs rml WHERE rml.material_id = rm.id) as log_count
    FROM raw_materials rm
    ORDER BY rm.name ASC
  `).all();
}

function getRawMaterial(id) {
  ensureRawMaterialBulkColumns();
  return db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(id);
}

function saveRawMaterial(data) {
  try {
    ensureRawMaterialBulkColumns();
    const matName = (data.name || '').trim();
    if (!matName) {
      return { success: false, error: 'Raw material name is required.' };
    }

    const matDup = data.id
      ? db.prepare('SELECT id, name FROM raw_materials WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND id != ?').get(matName, data.id)
      : db.prepare('SELECT id, name FROM raw_materials WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))').get(matName);
    if (matDup) {
      return { success: false, error: `A raw material with the name "${matName}" already exists. Duplicate names are not allowed.` };
    }

    const hasBulk = (data.has_bulk === true || data.has_bulk === 1 || data.has_bulk === '1' || Number(data.has_bulk) === 1) ? 1 : 0;
    const packUnit = (data.pack_unit || 'Pack').trim();
    const packSize = Number(data.pack_size) > 0 ? Number(data.pack_size) : 1;

    if (data.id) {
      db.prepare(`
        UPDATE raw_materials 
        SET name = ?, category = ?, unit = ?, current_stock = ?, cost_price = ?, min_stock_alert = ?, has_bulk = ?, pack_unit = ?, pack_size = ?, notes = ?
        WHERE id = ?
      `).run(
        data.name.trim(),
        data.category || 'General',
        data.unit || 'Kg',
        Number(data.current_stock) || 0,
        Number(data.cost_price) || 0,
        Number(data.min_stock_alert) || 0,
        hasBulk,
        packUnit,
        packSize,
        data.notes || '',
        data.id
      );
      return { success: true, id: data.id };
    } else {
      const res = db.prepare(`
        INSERT INTO raw_materials (name, category, unit, current_stock, cost_price, min_stock_alert, has_bulk, pack_unit, pack_size, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        data.name.trim(),
        data.category || 'General',
        data.unit || 'Kg',
        Number(data.current_stock) || 0,
        Number(data.cost_price) || 0,
        Number(data.min_stock_alert) || 0,
        hasBulk,
        packUnit,
        packSize,
        data.notes || ''
      );
      return { success: true, id: res.lastInsertRowid };
    }
  } catch (err) {
    console.error('Error in saveRawMaterial:', err);
    return { success: false, error: err.message || 'Failed to save raw material.' };
  }
}

function deleteRawMaterial(id, force = false) {
  try {
    const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(id);
    if (!mat) return { success: false, error: 'Raw material not found.' };

    const usage = db.prepare('SELECT COUNT(*) as c FROM production_batch_materials WHERE material_id = ?').get(id)?.c || 0;
    const logUsage = db.prepare("SELECT COUNT(*) as c FROM raw_material_logs WHERE material_id = ? AND action = 'PRODUCTION_USED'").get(id)?.c || 0;

    const purchases = db.prepare('SELECT COUNT(*) as c FROM raw_material_purchase_items WHERE material_id = ?').get(id)?.c || 0;
    const directPurchases = db.prepare('SELECT COUNT(*) as c FROM raw_material_purchases WHERE material_id = ?').get(id)?.c || 0;

    const totalUsage = Math.max(usage, logUsage);
    const totalPurchases = purchases + directPurchases;

    if (!force && (totalUsage > 0 || totalPurchases > 0)) {
      const details = [];
      if (totalUsage > 0) details.push(`${totalUsage} production batch${totalUsage === 1 ? '' : 'es'}`);
      if (totalPurchases > 0) details.push(`${totalPurchases} purchase transaction${totalPurchases === 1 ? '' : 's'}`);
      return {
        success: false,
        canForce: true,
        materialName: mat.name,
        totalUsage,
        totalPurchases,
        error: `Cannot delete "${mat.name}" normally because it has recorded history in ${details.join(' and ')}.`
      };
    }

    db.transaction(() => {
      db.prepare('DELETE FROM raw_material_purchase_items WHERE material_id = ?').run(id);
      db.prepare('DELETE FROM raw_material_purchases WHERE material_id = ?').run(id);
      db.prepare('DELETE FROM raw_material_logs WHERE material_id = ?').run(id);
      db.prepare('UPDATE production_batch_materials SET material_id = 0 WHERE material_id = ?').run(id);
      db.prepare('DELETE FROM raw_materials WHERE id = ?').run(id);
    })();
    return { success: true };
  } catch (err) {
    console.error('Error in deleteRawMaterial:', err);
    return { success: false, error: err.message || 'Failed to delete raw material.' };
  }
}

function getNextPurchaseInvoiceNo() {
  const rows = db.prepare('SELECT id, invoice_no FROM raw_material_purchases').all();
  if (!rows || rows.length === 0) return 'PUR-1';

  let maxNum = 0;
  for (const r of rows) {
    if (r.invoice_no) {
      const match = String(r.invoice_no).match(/(\d+)$/);
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    if (r.id && r.id > maxNum) maxNum = Math.max(maxNum, r.id);
  }
  return `PUR-${maxNum + 1}`;
}

function addRawMaterialPurchase(data) {
  try {
    // Support both multi-item (data.items) and single-item (data.material_id) formats
    let items = Array.isArray(data.items) && data.items.length > 0 ? data.items : [];
    if (items.length === 0 && data.material_id) {
      items = [{
        material_id: data.material_id,
        qty: data.qty,
        unit_cost: data.unit_cost,
        notes: data.notes || ''
      }];
    }

    if (items.length === 0) {
      return { success: false, error: 'Please add at least one raw material to this purchase.' };
    }

    // Validate materials
    const validatedItems = [];
    let totalCost = 0;
    for (const it of items) {
      const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(it.material_id);
      if (!mat) {
        return { success: false, error: `Raw material ID ${it.material_id} not found.` };
      }
      const q = Number(it.qty) || 0;
      const c = Number(it.unit_cost) || 0;
      if (q <= 0) {
        return { success: false, error: `Quantity for "${mat.name}" must be greater than 0.` };
      }
      const lineTotal = q * c;
      totalCost += lineTotal;
      const isBulk = Boolean((mat.has_bulk === 1 || mat.has_bulk === '1' || mat.has_bulk === true) && Number(mat.pack_size) > 1);
      const packMultiplier = isBulk ? Number(mat.pack_size) : 1;
      validatedItems.push({
        material_id: mat.id,
        material_name: mat.name,
        unit: mat.unit,
        pack_unit: mat.pack_unit,
        pack_multiplier: packMultiplier,
        is_bulk: isBulk,
        qty: q,
        unit_cost: c,
        total_cost: lineTotal,
        current_stock: mat.current_stock || 0
      });
    }

    const rawDate = data.date || getLocalDateString();
    const date = String(rawDate).includes('T') ? String(rawDate).replace('T', ' ') : String(rawDate);
    const paymentMethod = data.payment_method || 'Cash';
    const notes = data.notes || '';

    // Supplier handling - validate against database to prevent FK constraint failure
    let supplierId = data.supplier_id ? Number(data.supplier_id) : null;
    let supplierName = (data.supplier_name || '').trim();

    if (supplierId) {
      const s = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supplierId);
      if (s) {
        supplierName = s.name;
      } else {
        supplierId = null;
      }
    } else if (supplierName && supplierName.toLowerCase() !== 'walk-in' && supplierName.toLowerCase() !== 'cash') {
      let existing = db.prepare('SELECT * FROM suppliers WHERE LOWER(name) = LOWER(?)').get(supplierName);
      if (!existing) {
        const resSup = db.prepare('INSERT INTO suppliers (name, phone, amount) VALUES (?, ?, 0)')
          .run(supplierName, data.supplier_phone || '');
        supplierId = resSup.lastInsertRowid;
      } else {
        supplierId = existing.id;
      }
    }

    // Financials: Total Bill, Amount Paid, Remaining Balance (Pending)
    let paidAmount = totalCost;
    if (data.paid_amount !== undefined && data.paid_amount !== null && data.paid_amount !== '') {
      paidAmount = Math.max(0, Math.min(totalCost, Number(data.paid_amount) || 0));
    } else if (paymentMethod === 'Credit') {
      paidAmount = 0;
    }
    const remainingBalance = Math.max(0, totalCost - paidAmount);

    // Generate Sequential Invoice Number (e.g. PUR-1, PUR-2)
    let invoiceNo = data.invoice_no ? String(data.invoice_no).trim() : '';
    if (!invoiceNo) {
      invoiceNo = getNextPurchaseInvoiceNo();
    }

    let purchaseId;
    const tx = db.transaction(() => {
      const primary = validatedItems[0];
      const summaryName = validatedItems.length === 1 
        ? primary.material_name 
        : `${primary.material_name} (+${validatedItems.length - 1} more items)`;

      let prevBal = 0;
      if (supplierId) {
        const sRow = db.prepare('SELECT amount FROM suppliers WHERE id = ?').get(supplierId);
        if (sRow) prevBal = Number(sRow.amount) || 0;
      }

      const res = db.prepare(`
        INSERT INTO raw_material_purchases (
          material_id, material_name, qty, unit, unit_cost, total_cost,
          supplier_id, supplier_name, invoice_no, date, notes,
          paid_amount, remaining_balance, payment_method, items_count,
          previous_balance
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        primary.material_id,
        summaryName,
        primary.qty,
        primary.unit,
        primary.unit_cost,
        totalCost,
        supplierId,
        supplierName || 'Walk-in / Cash',
        invoiceNo,
        date,
        notes,
        paidAmount,
        remainingBalance,
        paymentMethod,
        validatedItems.length,
        prevBal
      );
      purchaseId = res.lastInsertRowid;

      // Insert items into raw_material_purchase_items & update stock
      for (const it of validatedItems) {
        db.prepare(`
          INSERT INTO raw_material_purchase_items (
            purchase_id, material_id, material_name, unit, qty, unit_cost, total_cost
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          purchaseId,
          it.material_id,
          it.material_name,
          it.unit,
          it.qty,
          it.unit_cost,
          it.total_cost
        );

        const packMul = it.pack_multiplier || 1;
        const stockToAdd = it.qty * packMul;
        const stockBefore = it.current_stock;
        const stockAfter = stockBefore + stockToAdd;

        db.prepare('UPDATE raw_materials SET current_stock = ?, cost_price = ? WHERE id = ?')
          .run(stockAfter, it.unit_cost, it.material_id);

        const subUnitText = it.is_bulk ? ` (${stockToAdd} ${it.pack_unit || 'Units'})` : '';
        db.prepare(`
          INSERT INTO raw_material_logs (material_id, material_name, action, qty_change, stock_before, stock_after, reference_id, date, notes)
          VALUES (?, ?, 'PURCHASE', ?, ?, ?, ?, ?, ?)
        `).run(
          it.material_id,
          it.material_name,
          stockToAdd,
          stockBefore,
          stockAfter,
          purchaseId,
          date,
          `Purchased ${it.qty} ${it.unit}${subUnitText} (${invoiceNo}) from ${supplierName || 'Supplier'} @ Rs. ${it.unit_cost}`
        );
      }

      // Update supplier's outstanding payable balance (e.g., 20000 total, 5000 paid => 15000 added to supplier balance)
      if (supplierId && remainingBalance > 0) {
        db.prepare('UPDATE suppliers SET amount = amount + ? WHERE id = ?')
          .run(remainingBalance, supplierId);
      }
      if (supplierId) {
        syncSupplierBalance(supplierId);
      }
    });

    tx();

    const primaryStock = validatedItems[0] ? ((validatedItems[0].current_stock || 0) + (validatedItems[0].qty || 0)) : 0;
    return {
      success: true,
      id: purchaseId,
      purchaseId,
      newStock: primaryStock,
      invoiceNo,
      totalCost,
      paidAmount,
      remainingBalance,
      supplierId,
      supplierName
    };
  } catch (err) {
    console.error('Error in addRawMaterialPurchase:', err);
    return { success: false, error: err.message || 'Failed to record purchase.' };
  }
}

function getRawMaterialPurchases(filters = {}) {
  if (!filters) filters = {};
  let query = `
    SELECT p.*, 
           s.phone as supplier_phone,
           s.address as supplier_address,
           (SELECT COUNT(*) FROM raw_material_purchase_items WHERE purchase_id = p.id) as items_count_actual,
           rm.category as material_category
    FROM raw_material_purchases p
    LEFT JOIN suppliers s ON p.supplier_id = s.id
    LEFT JOIN raw_materials rm ON p.material_id = rm.id
    WHERE 1=1
  `;
  const params = [];

  if (filters.supplier_id) {
    query += ' AND p.supplier_id = ?';
    params.push(Number(filters.supplier_id));
  }
  if (filters.supplier_name) {
    query += ' AND p.supplier_name = ?';
    params.push(filters.supplier_name);
  }
  if (filters.material_id) {
    query += ' AND (p.material_id = ? OR EXISTS (SELECT 1 FROM raw_material_purchase_items WHERE purchase_id = p.id AND material_id = ?))';
    params.push(Number(filters.material_id), Number(filters.material_id));
  }
  if (filters.search) {
    const s = `%${filters.search}%`;
    query += ' AND (p.material_name LIKE ? OR p.supplier_name LIKE ? OR p.invoice_no LIKE ? OR p.notes LIKE ?)';
    params.push(s, s, s, s);
  }
  if (filters.date) {
    query += ' AND p.date = ?';
    params.push(filters.date);
  } else if (filters.period === 'day' && filters.selectedDate) {
    query += ' AND p.date = ?';
    params.push(filters.selectedDate);
  } else if (filters.period === 'month' && filters.selectedMonth) {
    query += ' AND p.date LIKE ?';
    params.push(`${filters.selectedMonth}%`);
  } else if (filters.period === 'year' && filters.selectedYear) {
    query += ' AND p.date LIKE ?';
    params.push(`${filters.selectedYear}%`);
  } else if (filters.period === 'custom' || (filters.startDate && filters.endDate)) {
    if (filters.startDate) {
      query += ' AND p.date >= ?';
      params.push(filters.startDate);
    }
    if (filters.endDate) {
      query += ' AND p.date <= ?';
      params.push(filters.endDate);
    }
  }

  query += ' ORDER BY p.date DESC, p.id DESC';
  const purchases = db.prepare(query).all(...params);

  // Attach items to each purchase
  for (const p of purchases) {
    p.items = db.prepare(`
      SELECT pi.*, rm.category as material_category
      FROM raw_material_purchase_items pi
      LEFT JOIN raw_materials rm ON pi.material_id = rm.id
      WHERE pi.purchase_id = ?
    `).all(p.id);

    if (!p.items || p.items.length === 0) {
      p.items = [{
        material_id: p.material_id,
        material_name: p.material_name,
        qty: p.qty,
        unit: p.unit,
        unit_cost: p.unit_cost,
        total_cost: p.total_cost
      }];
    }
  }

  return purchases;
}

function getRawMaterialPurchase(id) {
  const p = db.prepare(`
    SELECT p.*, s.phone as supplier_phone, s.address as supplier_address, s.amount as supplier_current_balance,
           rm.category as material_category
    FROM raw_material_purchases p
    LEFT JOIN suppliers s ON p.supplier_id = s.id
    LEFT JOIN raw_materials rm ON p.material_id = rm.id
    WHERE p.id = ?
  `).get(id);
  if (!p) return null;

  p.items = db.prepare(`
    SELECT pi.*, rm.category as material_category
    FROM raw_material_purchase_items pi
    LEFT JOIN raw_materials rm ON pi.material_id = rm.id
    WHERE pi.purchase_id = ?
  `).all(id);

  if (!p.items || p.items.length === 0) {
    p.items = [{
      id: 1,
      purchase_id: p.id,
      material_id: p.material_id,
      material_name: p.material_name,
      unit: p.unit,
      qty: p.qty,
      unit_cost: p.unit_cost,
      total_cost: p.total_cost
    }];
  }

  return p;
}

function updateRawMaterialPurchase(id, data) {
  try {
    const p = db.prepare('SELECT * FROM raw_material_purchases WHERE id = ?').get(id);
    if (!p) return { success: false, error: 'Purchase record not found' };

    // For clean updates, we revert old stock & old supplier balance, then re-apply
    const oldItems = db.prepare('SELECT * FROM raw_material_purchase_items WHERE purchase_id = ?').all(id);
    const itemsToRevert = oldItems.length > 0 ? oldItems : [{
      material_id: p.material_id,
      qty: p.qty
    }];

    let items = Array.isArray(data.items) && data.items.length > 0 ? data.items : [];
    if (items.length === 0 && data.material_id) {
      items = [{
        material_id: data.material_id,
        qty: data.qty,
        unit_cost: data.unit_cost
      }];
    }

    if (items.length === 0) {
      return { success: false, error: 'Please specify at least one material.' };
    }

    const validatedItems = [];
    let totalCost = 0;
    for (const it of items) {
      const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(it.material_id);
      if (!mat) return { success: false, error: `Raw material ID ${it.material_id} not found.` };
      const q = Number(it.qty) || 0;
      const c = Number(it.unit_cost) || 0;
      const lineTotal = q * c;
      totalCost += lineTotal;
      validatedItems.push({
        material_id: mat.id,
        material_name: mat.name,
        unit: mat.unit,
        qty: q,
        unit_cost: c,
        total_cost: lineTotal
      });
    }

    let paidAmount = totalCost;
    if (data.paid_amount !== undefined && data.paid_amount !== null && data.paid_amount !== '') {
      paidAmount = Math.max(0, Math.min(totalCost, Number(data.paid_amount) || 0));
    }
    const remainingBalance = Math.max(0, totalCost - paidAmount);

    const date = data.date || p.date;
    const invoiceNo = data.invoice_no ? String(data.invoice_no).trim() : (p.invoice_no || `PUR-${id}`);
    const supplierId = data.supplier_id ? Number(data.supplier_id) : p.supplier_id;
    const supplierName = data.supplier_name || p.supplier_name;

    const tx = db.transaction(() => {
      // 1. Revert old stock
      for (const it of itemsToRevert) {
        const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(it.material_id);
        if (mat) {
          const isBulk = Boolean((mat.has_bulk === 1 || mat.has_bulk === '1' || mat.has_bulk === true) && Number(mat.pack_size) > 1);
          const packMul = isBulk ? Number(mat.pack_size) : 1;
          const revertQty = (it.qty || 0) * packMul;
          const revStock = Math.max(0, (mat.current_stock || 0) - revertQty);
          db.prepare('UPDATE raw_materials SET current_stock = ? WHERE id = ?').run(revStock, mat.id);
        }
      }

      // 2. Revert old supplier balance
      if (p.supplier_id && p.remaining_balance > 0) {
        db.prepare('UPDATE suppliers SET amount = MAX(0, amount - ?) WHERE id = ?').run(p.remaining_balance, p.supplier_id);
      }

      // 3. Clear old items and old purchase logs
      db.prepare('DELETE FROM raw_material_purchase_items WHERE purchase_id = ?').run(id);
      db.prepare("DELETE FROM raw_material_logs WHERE reference_id = ? AND action = 'PURCHASE'").run(id);

      // 4. Update header
      const primary = validatedItems[0];
      const summaryName = validatedItems.length === 1 ? primary.material_name : `${primary.material_name} (+${validatedItems.length - 1} more items)`;

      db.prepare(`
        UPDATE raw_material_purchases
        SET material_id = ?, material_name = ?, qty = ?, unit = ?, unit_cost = ?, total_cost = ?,
            supplier_id = ?, supplier_name = ?, invoice_no = ?, date = ?, notes = ?,
            paid_amount = ?, remaining_balance = ?, payment_method = ?, items_count = ?
        WHERE id = ?
      `).run(
        primary.material_id,
        summaryName,
        primary.qty,
        primary.unit,
        primary.unit_cost,
        totalCost,
        supplierId,
        supplierName,
        invoiceNo,
        date,
        data.notes || '',
        paidAmount,
        remainingBalance,
        data.payment_method || p.payment_method || 'Cash',
        validatedItems.length,
        id
      );

      // 5. Insert new items and apply new stock + fresh purchase logs
      for (const it of validatedItems) {
        db.prepare(`
          INSERT INTO raw_material_purchase_items (
            purchase_id, material_id, material_name, unit, qty, unit_cost, total_cost
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(id, it.material_id, it.material_name, it.unit, it.qty, it.unit_cost, it.total_cost);

        const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(it.material_id);
        const isBulk = Boolean(mat && (mat.has_bulk === 1 || mat.has_bulk === '1' || mat.has_bulk === true) && Number(mat.pack_size) > 1);
        const packMul = isBulk ? Number(mat.pack_size) : 1;
        const addQty = (it.qty || 0) * packMul;
        const stockBefore = mat ? mat.current_stock : 0;
        const newStock = stockBefore + addQty;
        db.prepare('UPDATE raw_materials SET current_stock = ?, cost_price = ? WHERE id = ?')
          .run(newStock, it.unit_cost, it.material_id);

        const subUnitText = (isBulk && mat) ? ` (${addQty} ${mat.pack_unit || 'Units'})` : '';
        db.prepare(`
          INSERT INTO raw_material_logs (material_id, material_name, action, qty_change, stock_before, stock_after, reference_id, date, notes)
          VALUES (?, ?, 'PURCHASE', ?, ?, ?, ?, ?, ?)
        `).run(
          it.material_id,
          it.material_name,
          addQty,
          stockBefore,
          newStock,
          id,
          date,
          `Purchased ${it.qty} ${it.unit}${subUnitText} (${invoiceNo}) from ${supplierName || 'Supplier'} @ Rs. ${it.unit_cost}`
        );
      }

      // 6. Apply new supplier balance
      if (supplierId && remainingBalance > 0) {
        db.prepare('UPDATE suppliers SET amount = amount + ? WHERE id = ?').run(remainingBalance, supplierId);
      }
      if (supplierId) syncSupplierBalance(supplierId);
      if (p.supplier_id && p.supplier_id !== supplierId) syncSupplierBalance(p.supplier_id);
    });

    tx();
    return { success: true };
  } catch (err) {
    console.error('Error in updateRawMaterialPurchase:', err);
    return { success: false, error: err.message || 'Failed to update purchase record.' };
  }
}

function deleteRawMaterialPurchase(id) {
  try {
    const p = db.prepare('SELECT * FROM raw_material_purchases WHERE id = ?').get(id);
    if (!p) return { success: false, error: 'Purchase record not found' };

    const items = db.prepare('SELECT * FROM raw_material_purchase_items WHERE purchase_id = ?').all(id);
    const itemsToRevert = items.length > 0 ? items : [{
      material_id: p.material_id,
      material_name: p.material_name,
      qty: p.qty,
      unit: p.unit
    }];

    const tx = db.transaction(() => {
      // 1. Revert stock
      for (const it of itemsToRevert) {
        const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(it.material_id);
        if (mat) {
          const isBulk = Boolean((mat.has_bulk === 1 || mat.has_bulk === '1' || mat.has_bulk === true) && Number(mat.pack_size) > 1);
          const packMul = isBulk ? Number(mat.pack_size) : 1;
          const revertQty = (it.qty || 0) * packMul;
          const newStock = Math.max(0, (mat.current_stock || 0) - revertQty);
          db.prepare('UPDATE raw_materials SET current_stock = ? WHERE id = ?').run(newStock, mat.id);
          db.prepare(`
            INSERT INTO raw_material_logs (material_id, material_name, action, qty_change, stock_before, stock_after, reference_id, date, notes)
            VALUES (?, ?, 'PURCHASE_CANCELLED', ?, ?, ?, ?, date('now'), ?)
          `).run(
            mat.id,
            mat.name,
            -revertQty,
            mat.current_stock,
            newStock,
            p.id,
            `Deleted Purchase #${p.invoice_no || p.id} (-${it.qty} ${it.unit || mat.unit})`
          );
        }
      }

      // 2. Delete records first so they are completely removed from purchases
      db.prepare("DELETE FROM raw_material_logs WHERE reference_id = ? AND action = 'PURCHASE'").run(p.id);
      db.prepare('DELETE FROM raw_material_purchase_items WHERE purchase_id = ?').run(p.id);
      db.prepare('DELETE FROM raw_material_purchases WHERE id = ?').run(p.id);

      // 3. Revert and synchronize supplier balance
      let targetSupplierId = p.supplier_id;
      if (!targetSupplierId && p.supplier_name) {
        const match = db.prepare('SELECT id FROM suppliers WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))').get(p.supplier_name);
        if (match) targetSupplierId = match.id;
      }
      if (targetSupplierId) {
        syncSupplierBalance(targetSupplierId);
      }
    });

    tx();
    return { success: true };
  } catch (err) {
    console.error('Error in deleteRawMaterialPurchase:', err);
    return { success: false, error: err.message || 'Failed to delete purchase record.' };
  }
}

function syncSupplierBalance(supplierId) {
  if (!supplierId) return;
  try {
    const s = db.prepare('SELECT id, name, opening_balance FROM suppliers WHERE id = ?').get(supplierId);
    if (!s) return;
    const opening = Number(s.opening_balance) || 0;
    const purRow = db.prepare('SELECT COALESCE(SUM(remaining_balance), 0) as net_unpaid FROM raw_material_purchases WHERE supplier_id = ? OR (supplier_name = ? AND supplier_id IS NULL)').get(supplierId, s.name);
    const payRow = db.prepare('SELECT COALESCE(SUM(amount), 0) as total_paid FROM supplier_payments WHERE supplier_id = ?').get(supplierId);
    const newBalance = Math.round((opening + (purRow?.net_unpaid || 0) - (payRow?.total_paid || 0)) * 100) / 100;
    db.prepare('UPDATE suppliers SET amount = ? WHERE id = ?').run(newBalance, supplierId);
  } catch (e) {
    console.warn('syncSupplierBalance error:', e.message);
  }
}

// --- SUPPLIERS & VENDOR KHATA MANAGEMENT ---
function getSuppliers() {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const sups = db.prepare('SELECT * FROM suppliers ORDER BY name ASC').all();
  // Attach total orders, total spend & total paid for each supplier
  for (const s of sups) {
    const stats = db.prepare(`
      SELECT COUNT(*) as orders_count, COALESCE(SUM(total_cost), 0) as total_spend, COALESCE(SUM(paid_amount), 0) as purchase_paid
      FROM raw_material_purchases
      WHERE supplier_id = ? OR (supplier_name = ? AND supplier_id IS NULL)
    `).get(s.id, s.name);
    const payStats = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as direct_paid
      FROM supplier_payments
      WHERE supplier_id = ?
    `).get(s.id);
    const purchaseToday = db.prepare(`
      SELECT COALESCE(SUM(paid_amount), 0) as purchase_paid_today
      FROM raw_material_purchases
      WHERE (supplier_id = ? OR (supplier_name = ? AND supplier_id IS NULL)) AND substr(date, 1, 10) = ?
    `).get(s.id, s.name, todayStr);
    const payToday = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as direct_paid_today
      FROM supplier_payments
      WHERE supplier_id = ? AND substr(date, 1, 10) = ?
    `).get(s.id, todayStr);

    s.orders_count = stats?.orders_count || 0;
    s.total_spend = stats?.total_spend || 0;
    s.total_paid = (stats?.purchase_paid || 0) + (payStats?.direct_paid || 0);
    s.today_paid = (purchaseToday?.purchase_paid_today || 0) + (payToday?.direct_paid_today || 0);

    const purDueToday = db.prepare(`
      SELECT COALESCE(SUM(remaining_balance), 0) as due
      FROM raw_material_purchases
      WHERE (supplier_id = ? OR (supplier_name = ? AND supplier_id IS NULL)) AND substr(date, 1, 10) = ?
    `).get(s.id, s.name, todayStr)?.due || 0;
    s.today_balance = Math.max(0, Math.min(Number(s.amount) || 0, purDueToday - (payToday?.direct_paid_today || 0)));
  }
  return sups;
}

function getSupplier(id) {
  const s = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id);
  if (!s) return null;
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const stats = db.prepare(`
    SELECT COUNT(*) as orders_count, COALESCE(SUM(total_cost), 0) as total_spend, COALESCE(SUM(paid_amount), 0) as purchase_paid
    FROM raw_material_purchases
    WHERE supplier_id = ? OR (supplier_name = ? AND supplier_id IS NULL)
  `).get(s.id, s.name);
  const payStats = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as direct_paid
    FROM supplier_payments
    WHERE supplier_id = ?
  `).get(s.id);
  const purchaseToday = db.prepare(`
    SELECT COALESCE(SUM(paid_amount), 0) as purchase_paid_today
    FROM raw_material_purchases
    WHERE (supplier_id = ? OR (supplier_name = ? AND supplier_id IS NULL)) AND substr(date, 1, 10) = ?
  `).get(s.id, s.name, todayStr);
  const payToday = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as direct_paid_today
    FROM supplier_payments
    WHERE supplier_id = ? AND substr(date, 1, 10) = ?
  `).get(s.id, todayStr);

  s.orders_count = stats?.orders_count || 0;
  s.total_spend = stats?.total_spend || 0;
  s.total_paid = (stats?.purchase_paid || 0) + (payStats?.direct_paid || 0);
  s.today_paid = (purchaseToday?.purchase_paid_today || 0) + (payToday?.direct_paid_today || 0);

  const purDueToday = db.prepare(`
    SELECT COALESCE(SUM(remaining_balance), 0) as due
    FROM raw_material_purchases
    WHERE (supplier_id = ? OR (supplier_name = ? AND supplier_id IS NULL)) AND substr(date, 1, 10) = ?
  `).get(s.id, s.name, todayStr)?.due || 0;
  s.today_balance = Math.max(0, Math.min(Number(s.amount) || 0, purDueToday - (payToday?.direct_paid_today || 0)));
  return s;
}

function saveSupplier(data) {
  try {
    const supName = (data.name || '').trim();
    if (!supName) {
      return { success: false, error: 'Supplier name is required.' };
    }

    const supDup = data.id
      ? db.prepare('SELECT id, name FROM suppliers WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND id != ?').get(supName, data.id)
      : db.prepare('SELECT id, name FROM suppliers WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))').get(supName);
    if (supDup) {
      return { success: false, error: `A supplier with the name "${supName}" already exists. Duplicate names are not allowed.` };
    }

    let supplierId;
    const transaction = db.transaction(() => {
      if (data.id) {
        const existing = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(data.id);
        if (existing) {
          if (data.opening_balance !== undefined) {
            const oldOpening = Number(existing.opening_balance) || 0;
            const newOpening = Number(data.opening_balance) || 0;
            const diff = newOpening - oldOpening;
            data.amount = (Number(existing.amount) || 0) + diff;
            data.opening_balance = newOpening;
          } else if (data.amount !== undefined) {
            data.amount = Number(data.amount) || 0;
          }
        }
        const { id, ...updates } = data;
        const clause = Object.keys(updates).map(k => `${k} = @${k}`).join(', ');
        db.prepare(`UPDATE suppliers SET ${clause} WHERE id = @id`).run(data);
        supplierId = data.id;
      } else {
        if (data.opening_balance === undefined && data.amount !== undefined) {
          data.opening_balance = Number(data.amount) || 0;
        } else if (data.opening_balance !== undefined && data.amount === undefined) {
          data.amount = Number(data.opening_balance) || 0;
        }
        const keys = Object.keys(data);
        const placeholders = keys.map(k => `@${k}`).join(', ');
        const info = db.prepare(`INSERT INTO suppliers (${keys.join(', ')}) VALUES (${placeholders})`).run(data);
        supplierId = info.lastInsertRowid;
      }
    });
    transaction();
    return { success: true, id: supplierId };
  } catch (err) {
    console.error('Error in saveSupplier:', err);
    return { success: false, error: err.message || 'Failed to save supplier.' };
  }
}

function deleteSupplier(id) {
  try {
    const s = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id);
    if (!s) return { success: false, error: 'Supplier not found' };

    db.transaction(() => {
      db.prepare('DELETE FROM supplier_payments WHERE supplier_id = ?').run(id);
      db.prepare('UPDATE raw_material_purchases SET supplier_id = NULL WHERE supplier_id = ?').run(id);
      db.prepare('DELETE FROM suppliers WHERE id = ?').run(id);
    })();
    return { success: true };
  } catch (err) {
    console.error('Error in deleteSupplier:', err);
    return { success: false, error: err.message || 'Failed to delete supplier.' };
  }
}

function getNextSupplierPaymentReceiptNo() {
  const rows = db.prepare('SELECT id, receipt_no FROM supplier_payments').all();
  if (!rows || rows.length === 0) return 'PAY-1';

  let maxNum = 0;
  for (const r of rows) {
    if (r.receipt_no) {
      const match = String(r.receipt_no).match(/^PAY-(\d+)$/i);
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    if (r.id && r.id > maxNum) maxNum = Math.max(maxNum, r.id);
  }
  let nextNum = maxNum + 1;
  let receiptNo = `PAY-${nextNum}`;
  while (db.prepare('SELECT id FROM supplier_payments WHERE receipt_no = ?').get(receiptNo)) {
    nextNum++;
    receiptNo = `PAY-${nextNum}`;
  }
  return receiptNo;
}

function paySupplier(data) {
  try {
    if (!data.supplier_id) return { success: false, error: 'Supplier ID is required' };
    const amount = Number(data.amount) || 0;
    if (amount <= 0) return { success: false, error: 'Payment amount must be greater than 0' };

    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(data.supplier_id);
    if (!supplier) return { success: false, error: 'Supplier not found' };

    const currentBalance = Number(supplier.amount) || 0;
    // Supports paying more than current balance as Advance Payment for future purchases
    const newBalance = currentBalance - amount;

    const rawDate = data.date || getLocalDateString();
    const date = String(rawDate).includes('T') ? String(rawDate).replace('T', ' ') : String(rawDate);
    const receiptNo = getNextSupplierPaymentReceiptNo();

    let paymentId;
    db.transaction(() => {
      const res = db.prepare(`
        INSERT INTO supplier_payments (supplier_id, amount, payment_method, receipt_no, date, notes)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        data.supplier_id,
        amount,
        data.payment_method || 'Cash',
        receiptNo,
        date,
        data.notes || ''
      );
      paymentId = res.lastInsertRowid;
      db.prepare('UPDATE suppliers SET amount = ? WHERE id = ?').run(newBalance, data.supplier_id);
      syncSupplierBalance(data.supplier_id);
    })();

    return {
      success: true,
      id: paymentId,
      receipt_no: receiptNo,
      supplier_id: data.supplier_id,
      supplier_name: supplier.name,
      amount_paid: amount,
      previous_balance: currentBalance,
      new_balance: newBalance,
      date,
      payment_method: data.payment_method || 'Cash',
      notes: data.notes || '',
      is_advance: newBalance < 0
    };
  } catch (err) {
    console.error('Error in paySupplier:', err);
    return { success: false, error: err.message || 'Failed to record supplier payment.' };
  }
}

function deleteSupplierPayment(id) {
  try {
    const payment = db.prepare('SELECT * FROM supplier_payments WHERE id = ?').get(id);
    if (!payment) return { success: false, error: 'Payment not found' };

    db.transaction(() => {
      db.prepare('DELETE FROM supplier_payments WHERE id = ?').run(id);
      syncSupplierBalance(payment.supplier_id);
    })();

    return { success: true };
  } catch (err) {
    console.error('Error in deleteSupplierPayment:', err);
    return { success: false, error: err.message || 'Failed to delete supplier payment.' };
  }
}

function updateSupplierPayment(id, data = {}) {
  try {
    const payment = db.prepare('SELECT * FROM supplier_payments WHERE id = ?').get(id);
    if (!payment) return { success: false, error: 'Supplier payment not found' };

    const notes = data.notes !== undefined ? data.notes : payment.notes;
    const paymentMethod = data.payment_method || payment.payment_method;
    const date = data.date || payment.date;

    db.prepare('UPDATE supplier_payments SET notes = ?, payment_method = ?, date = ? WHERE id = ?')
      .run(notes, paymentMethod, date, id);
    return { success: true };
  } catch (err) {
    console.error('Error in updateSupplierPayment:', err);
    return { success: false, error: err.message || 'Failed to update supplier payment.' };
  }
}

function getSupplierPayment(id) {
  try {
    const payment = db.prepare(`
      SELECT sp.*, 
             s.name as supplier_name, 
             s.contact_person, 
             s.phone as supplier_phone, 
             s.amount as supplier_balance
      FROM supplier_payments sp
      LEFT JOIN suppliers s ON s.id = sp.supplier_id
      WHERE sp.id = ?
    `).get(id);
    return payment || null;
  } catch (err) {
    console.error('Error in getSupplierPayment:', err);
    return null;
  }
}

function getRecordTimestamp(e) {
  if (e.created_at) {
    let clean = String(e.created_at).trim();
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(clean)) {
      clean = clean.replace(' ', 'T') + 'Z';
    } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(clean)) {
      clean = clean + 'Z';
    }
    const t = new Date(clean).getTime();
    if (!isNaN(t) && t > 0) return t;
  }
  if (e.date) {
    let clean = String(e.date).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
      clean = clean + 'T00:00:00Z';
    }
    const t = new Date(clean).getTime();
    if (!isNaN(t) && t > 0) return t;
  }
  return 0;
}

function sortLedgerEntriesLatestFirst(a, b) {
  const dateA = (a.date || '').split('T')[0].split(' ')[0];
  const dateB = (b.date || '').split('T')[0].split(' ')[0];
  if (dateA && dateB && dateA !== dateB) {
    return dateB.localeCompare(dateA);
  }
  // Same day: if one is opening balance, opening balance is the beginning of the day (oldest)
  if (a.record_type === 'opening_balance' && b.record_type !== 'opening_balance') return 1;
  if (b.record_type === 'opening_balance' && a.record_type !== 'opening_balance') return -1;

  const ta = getRecordTimestamp(a);
  const tb = getRecordTimestamp(b);
  if (ta !== tb) return tb - ta;

  return (b.id || 0) - (a.id || 0);
}

function getSupplierLedger(supplierId) {
  const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supplierId);
  if (!supplier) return null;

  const openingBalance = Number(supplier.opening_balance) || 0;

  // Purchases (Debit to factory / Credit to supplier payable account)
  const purchases = db.prepare(`
    SELECT p.id, p.invoice_no, p.date, p.created_at, p.total_cost, p.paid_amount, p.remaining_balance,
           p.payment_method, p.notes,
           'purchase' as record_type,
           COALESCE(p.items_count, 1) as items_count,
           p.material_name as summary_name
    FROM raw_material_purchases p
    WHERE p.supplier_id = ? OR (p.supplier_name = ? AND p.supplier_id IS NULL)
  `).all(supplierId, supplier.name);

  // Attach items to each purchase
  for (const p of purchases) {
    p.items = db.prepare('SELECT * FROM raw_material_purchase_items WHERE purchase_id = ?').all(p.id);
  }

  // Payments Made to Supplier
  const payments = db.prepare(`
    SELECT sp.id, COALESCE(NULLIF(sp.receipt_no, ''), 'PAY-' || sp.id) as invoice_no, sp.date, sp.created_at, 0 as total_cost, sp.amount as paid_amount, 0 as remaining_balance,
           sp.payment_method, sp.notes,
           'payment' as record_type,
           0 as items_count,
           'Payment to Supplier' as summary_name
    FROM supplier_payments sp
    WHERE sp.supplier_id = ?
  `).all(supplierId);

  const allEntries = [...purchases, ...payments];

  // If supplier has an opening balance, add it as a ledger entry
  if (openingBalance > 0) {
    allEntries.push({
      id: 0,
      invoice_no: 'START',
      date: supplier.created_at || '2026-01-01',
      created_at: supplier.created_at || '2026-01-01',
      total_cost: openingBalance,
      paid_amount: 0,
      remaining_balance: openingBalance,
      payment_method: 'Starting Balance',
      notes: 'Initial Opening Khata Balance',
      record_type: 'opening_balance',
      items_count: 0,
      summary_name: 'Opening Balance / Starting Amount'
    });
  }

  // Combine and sort latest first (newest date/created_at first)
  const entries = allEntries.sort(sortLedgerEntriesLatestFirst);

  return {
    supplier,
    current_balance: supplier.amount || 0,
    opening_balance: openingBalance,
    entries
  };
}

function getAllSupplierTransactions(filters = {}) {
  const { supplierId, fromDate, toDate, type } = filters || {};
  let purchasesQuery = `
    SELECT p.id, p.invoice_no, p.date, p.created_at, p.total_cost, p.paid_amount, p.remaining_balance,
           p.payment_method, p.notes,
           'purchase' as record_type,
           COALESCE(p.items_count, 1) as items_count,
           COALESCE(p.material_name, 'Raw Material Purchase') as summary_name,
           COALESCE(s.name, p.supplier_name, 'Unknown Supplier') as supplier_name,
           s.phone as supplier_phone,
           p.supplier_id
    FROM raw_material_purchases p
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    WHERE 1=1
  `;
  const purParams = [];
  if (supplierId) {
    purchasesQuery += ` AND (p.supplier_id = ? OR (p.supplier_name = (SELECT name FROM suppliers WHERE id = ?) AND p.supplier_id IS NULL))`;
    purParams.push(supplierId, supplierId);
  }
  if (fromDate) {
    purchasesQuery += ` AND substr(p.date, 1, 10) >= ?`;
    purParams.push(fromDate);
  }
  if (toDate) {
    purchasesQuery += ` AND substr(p.date, 1, 10) <= ?`;
    purParams.push(toDate);
  }

  let paymentsQuery = `
    SELECT sp.id, COALESCE(NULLIF(sp.receipt_no, ''), 'PAY-' || sp.id) as invoice_no, sp.date, sp.created_at,
           0 as total_cost, sp.amount as paid_amount, 0 as remaining_balance,
           sp.payment_method, sp.notes,
           'payment' as record_type,
           0 as items_count,
           'Payment to Supplier' as summary_name,
           COALESCE(s.name, 'Unknown Supplier') as supplier_name,
           s.phone as supplier_phone,
           sp.supplier_id
    FROM supplier_payments sp
    LEFT JOIN suppliers s ON s.id = sp.supplier_id
    WHERE 1=1
  `;
  const payParams = [];
  if (supplierId) {
    paymentsQuery += ` AND sp.supplier_id = ?`;
    payParams.push(supplierId);
  }
  if (fromDate) {
    paymentsQuery += ` AND substr(sp.date, 1, 10) >= ?`;
    payParams.push(fromDate);
  }
  if (toDate) {
    paymentsQuery += ` AND substr(sp.date, 1, 10) <= ?`;
    payParams.push(toDate);
  }

  let list = [];
  if (type !== 'payment') {
    const purs = db.prepare(purchasesQuery).all(...purParams);
    for (const p of purs) {
      try {
        p.items = db.prepare('SELECT * FROM raw_material_purchase_items WHERE purchase_id = ?').all(p.id);
      } catch (e) {
        p.items = [];
      }
    }
    list.push(...purs);
  }
  if (type !== 'purchase') {
    const pays = db.prepare(paymentsQuery).all(...payParams);
    list.push(...pays);
  }

  list.sort(sortLedgerEntriesLatestFirst);
  return list;
}

function getRawMaterialSuppliers() {
  const rows = db.prepare(`
    SELECT DISTINCT name as supplier_name FROM suppliers WHERE name IS NOT NULL AND TRIM(name) != ''
    UNION
    SELECT DISTINCT supplier_name FROM raw_material_purchases WHERE supplier_name IS NOT NULL AND TRIM(supplier_name) != ''
    ORDER BY supplier_name ASC
  `).all();
  return rows.map(r => r.supplier_name);
}

function getRawMaterialLogs(filters = {}) {
  if (!filters) filters = {};
  let query = 'SELECT * FROM raw_material_logs WHERE 1=1';
  const params = [];

  if (filters.material_id) {
    query += ' AND material_id = ?';
    params.push(filters.material_id);
  }
  if (filters.action) {
    query += ' AND action = ?';
    params.push(filters.action);
  }
  if (filters.fromDate) {
    query += ' AND date >= ?';
    params.push(filters.fromDate);
  }
  if (filters.toDate) {
    query += ' AND date <= ?';
    params.push(filters.toDate);
  }

  query += ' ORDER BY id DESC LIMIT 200';
  return db.prepare(query).all(...params);
}

function deleteRawMaterialLog(id, revertStock = true) {
  try {
    const log = db.prepare('SELECT * FROM raw_material_logs WHERE id = ?').get(id);
    if (!log) return { success: false, error: 'Log not found' };

    db.transaction(() => {
      if (revertStock && log.material_id && log.qty_change) {
        db.prepare('UPDATE raw_materials SET current_stock = MAX(0, current_stock - ?) WHERE id = ?')
          .run(log.qty_change, log.material_id);
      }
      db.prepare('DELETE FROM raw_material_logs WHERE id = ?').run(id);
    })();

    return { success: true };
  } catch (err) {
    console.error('Error in deleteRawMaterialLog:', err);
    return { success: false, error: err.message || 'Failed to delete log.' };
  }
}

function updateRawMaterialLog(id, data = {}) {
  try {
    const log = db.prepare('SELECT * FROM raw_material_logs WHERE id = ?').get(id);
    if (!log) return { success: false, error: 'Log not found' };

    const notes = data.notes !== undefined ? data.notes : log.notes;
    const date = data.date || log.date;

    db.prepare('UPDATE raw_material_logs SET notes = ?, date = ? WHERE id = ?').run(notes, date, id);
    return { success: true };
  } catch (err) {
    console.error('Error in updateRawMaterialLog:', err);
    return { success: false, error: err.message || 'Failed to update log.' };
  }
}

// ==========================================
// CHOCOLATE PRODUCTION (PROCESSED MATERIAL)
// ==========================================

function ensureChocolateTables() {
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS chocolate_batches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        batch_number TEXT,
        date TEXT NOT NULL,
        liters_produced REAL NOT NULL,
        materials_summary TEXT DEFAULT '',
        materials_json TEXT DEFAULT '[]',
        total_cost REAL DEFAULT 0,
        cost_per_liter REAL DEFAULT 0,
        notes TEXT DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS chocolate_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        action TEXT NOT NULL,
        liters_change REAL NOT NULL,
        stock_before REAL NOT NULL,
        stock_after REAL NOT NULL,
        reference_id INTEGER,
        reference_no TEXT DEFAULT '',
        notes TEXT DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
    db.prepare("INSERT OR IGNORE INTO app_kv_store (key, value) VALUES ('chocolate_stock_liters', '0')").run();
  } catch (e) {}
}

function getChocolateStock() {
  ensureChocolateTables();
  const row = db.prepare("SELECT value FROM app_kv_store WHERE key = 'chocolate_stock_liters'").get();
  const current = row ? Number(row.value) || 0 : 0;
  return {
    stock: Math.max(0, Math.round(current * 100) / 100),
    unit: 'Liters'
  };
}

function getChocolateBatches(filters = {}) {
  ensureChocolateTables();
  let query = 'SELECT * FROM chocolate_batches WHERE 1=1';
  const params = [];
  if (filters && filters.date) {
    query += ' AND date = ?';
    params.push(filters.date);
  }
  query += ' ORDER BY date DESC, id DESC';
  return db.prepare(query).all(...params);
}

function getChocolateLogs(filters = {}) {
  ensureChocolateTables();
  let query = 'SELECT * FROM chocolate_logs WHERE 1=1';
  const params = [];
  query += ' ORDER BY id DESC LIMIT 200';
  return db.prepare(query).all(...params);
}

function createChocolateBatch(data) {
  try {
    ensureChocolateTables();
    const litersProduced = Number(data.liters_produced) || 0;
    if (litersProduced <= 0) {
      return { success: false, error: 'Chocolate quantity must be greater than 0 Liters.' };
    }
    const rawDate = data.date || getLocalDateString();
    const date = String(rawDate).includes('T') ? String(rawDate).replace('T', ' ') : String(rawDate);
    const notes = data.notes || '';
    const materials = Array.isArray(data.materials) ? data.materials : [];

    if (materials.length === 0) {
      return { success: false, error: 'Please select at least one raw material to produce chocolate.' };
    }

    // Verify stock availability
    for (const m of materials) {
      const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(m.material_id);
      if (!mat) {
        return { success: false, error: `Raw material not found (ID: ${m.material_id})` };
      }
      const qtyUsed = Number(m.qty_used) || 0;
      if (qtyUsed <= 0) {
        return { success: false, error: `Invalid quantity for "${mat.name}".` };
      }
      if ((mat.current_stock || 0) < qtyUsed) {
        return { success: false, error: `Insufficient stock for "${mat.name}". Available: ${mat.current_stock}, Required: ${qtyUsed}` };
      }
    }

    let batchId;
    let newStock = 0;
    const materialsSummaryList = [];
    const materialsJsonList = [];
    let totalCost = 0;

    const tx = db.transaction(() => {
      // Calculate costs and usage
      for (const m of materials) {
        const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(m.material_id);
        const qtyUsed = Number(m.qty_used);
        const stockBefore = mat.current_stock || 0;
        const stockAfter = Math.max(0, stockBefore - qtyUsed);

        db.prepare('UPDATE raw_materials SET current_stock = ? WHERE id = ?').run(stockAfter, mat.id);

        const specBulk = Boolean((mat.has_bulk === 1 || mat.has_bulk === '1' || mat.has_bulk === true) && Number(mat.pack_size) > 1);
        const pSize = specBulk ? Number(mat.pack_size) : 1;
        const mainUnit = mat.unit || 'Pack';
        const subUnit = specBulk ? (mat.pack_unit || 'Unit') : mainUnit;
        const unitCost = specBulk ? (Number(mat.cost_price || 0) / pSize) : Number(mat.cost_price || 0);
        const lineCost = qtyUsed * unitCost;
        totalCost += lineCost;

        let usageLabel = `${qtyUsed} ${subUnit}`;
        if (specBulk) {
          const p = Math.floor(qtyUsed / pSize);
          const l = Math.round((qtyUsed % pSize) * 10) / 10;
          if (p > 0 && l > 0) usageLabel = `${p} ${p === 1 ? mainUnit : mainUnit + 's'} + ${l} ${subUnit} (${qtyUsed} ${subUnit})`;
          else if (p > 0) usageLabel = `${p} ${p === 1 ? mainUnit : mainUnit + 's'} (${qtyUsed} ${subUnit})`;
          else usageLabel = `${l} ${subUnit}`;
        }
        materialsSummaryList.push(`${mat.name}: ${usageLabel}`);
        materialsJsonList.push({
          material_id: mat.id,
          material_name: mat.name,
          qty_used: qtyUsed,
          unit: subUnit,
          display_qty: usageLabel,
          line_cost: lineCost,
          stock_before: stockBefore,
          stock_after: stockAfter
        });
      }

      const summaryText = materialsSummaryList.join(', ');
      const costPerLiter = litersProduced > 0 ? (totalCost / litersProduced) : 0;

      // Insert chocolate production record (no batch number)
      const res = db.prepare(`
        INSERT INTO chocolate_batches (batch_number, date, liters_produced, materials_summary, materials_json, total_cost, cost_per_liter, notes)
        VALUES (NULL, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        date,
        litersProduced,
        summaryText,
        JSON.stringify(materialsJsonList),
        totalCost,
        costPerLiter,
        notes
      );
      batchId = res.lastInsertRowid;

      // Insert raw material deduction logs linked by reference_id
      for (const m of materialsJsonList) {
        db.prepare(`
          INSERT INTO raw_material_logs (material_id, material_name, action, qty_change, stock_before, stock_after, reference_id, date, notes)
          VALUES (?, ?, 'CHOCOLATE_PRODUCTION', ?, ?, ?, ?, ?, ?)
        `).run(
          m.material_id,
          m.material_name,
          -m.qty_used,
          m.stock_before,
          m.stock_after,
          batchId,
          date,
          `Used in Chocolate Production (${litersProduced} Liters)`
        );
      }

      // Update chocolate stock
      const stockRow = db.prepare("SELECT value FROM app_kv_store WHERE key = 'chocolate_stock_liters'").get();
      const currentChocStock = stockRow ? Number(stockRow.value) || 0 : 0;
      newStock = Math.round((currentChocStock + litersProduced) * 100) / 100;
      db.prepare("INSERT OR REPLACE INTO app_kv_store (key, value) VALUES ('chocolate_stock_liters', ?)").run(String(newStock));

      // Log chocolate movement
      db.prepare(`
        INSERT INTO chocolate_logs (date, action, liters_change, stock_before, stock_after, reference_id, reference_no, notes)
        VALUES (?, 'PRODUCTION', ?, ?, ?, ?, NULL, ?)
      `).run(
        date,
        litersProduced,
        currentChocStock,
        newStock,
        batchId,
        `Produced ${litersProduced} Liters (${summaryText})`
      );
    });

    tx();

    return {
      success: true,
      batchId,
      litersProduced,
      newStock
    };
  } catch (err) {
    console.error('Error in createChocolateBatch:', err);
    return { success: false, error: err.message || 'Failed to create chocolate batch.' };
  }
}

function deleteChocolateBatch(id) {
  try {
    ensureChocolateTables();
    const batch = db.prepare('SELECT * FROM chocolate_batches WHERE id = ?').get(id);
    if (!batch) return { success: false, error: 'Chocolate batch not found' };

    let materials = [];
    try {
      materials = JSON.parse(batch.materials_json || '[]');
    } catch (e) {}

    const tx = db.transaction(() => {
      // 1. Restore raw materials
      for (const m of materials) {
        if (m.material_id && m.qty_used > 0) {
          const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(m.material_id);
          const curStock = mat ? mat.current_stock : 0;
          const newStock = curStock + m.qty_used;
          db.prepare('UPDATE raw_materials SET current_stock = ? WHERE id = ?')
            .run(newStock, m.material_id);

          db.prepare(`
            INSERT INTO raw_material_logs (material_id, material_name, action, qty_change, stock_before, stock_after, reference_id, date, notes)
            VALUES (?, ?, 'CHOCOLATE_REVERT', ?, ?, ?, ?, date('now'), ?)
          `).run(
            m.material_id,
            mat ? mat.name : (m.material_name || 'Material'),
            m.qty_used,
            curStock,
            newStock,
            batch.id,
            `Restored from deleted Chocolate Production (+${m.qty_used} ${mat ? mat.unit : ''})`
          );
        }
      }

      // Remove raw material deduction logs for this chocolate production record
      if (batch.batch_number) {
        db.prepare("DELETE FROM raw_material_logs WHERE (reference_id = ? OR notes LIKE ?) AND action = 'CHOCOLATE_PRODUCTION'").run(batch.id, `%${batch.batch_number}%`);
      } else {
        db.prepare("DELETE FROM raw_material_logs WHERE reference_id = ? AND action = 'CHOCOLATE_PRODUCTION'").run(batch.id);
      }

      // 2. Reduce chocolate stock
      const stockRow = db.prepare("SELECT value FROM app_kv_store WHERE key = 'chocolate_stock_liters'").get();
      const currentStock = stockRow ? Number(stockRow.value) || 0 : 0;
      const newStock = Math.max(0, Math.round((currentStock - batch.liters_produced) * 100) / 100);
      db.prepare("INSERT OR REPLACE INTO app_kv_store (key, value) VALUES ('chocolate_stock_liters', ?)").run(String(newStock));

      // Log revert
      db.prepare(`
        INSERT INTO chocolate_logs (date, action, liters_change, stock_before, stock_after, reference_id, reference_no, notes)
        VALUES (date('now'), 'BATCH_REVERT', ?, ?, ?, ?, NULL, ?)
      `).run(
        -batch.liters_produced,
        currentStock,
        newStock,
        batch.id,
        `Reverted chocolate production (-${batch.liters_produced} Liters)`
      );

      // 3. Delete chocolate batch
      db.prepare('DELETE FROM chocolate_batches WHERE id = ?').run(id);
    });

    tx();

    return { success: true };
  } catch (err) {
    console.error('Error in deleteChocolateBatch:', err);
    return { success: false, error: err.message || 'Failed to delete chocolate batch.' };
  }
}

// --- STAGE 2: SINGLE ITEMS PRODUCTION ---
function getIcecreamItems() {
  return db.prepare(`
    SELECT ii.*,
           ROUND(ii.current_single_stock * ii.unit_cost, 2) as total_stock_cost,
           ROUND(ii.current_single_stock * ii.retail_piece_price, 2) as total_stock_retail,
           (SELECT COUNT(*) FROM packed_cartons pc WHERE pc.item_id = ii.id) as carton_variants_count
    FROM icecream_items ii
    ORDER BY ii.name ASC
  `).all();
}

function getIcecreamItem(id) {
  return db.prepare('SELECT * FROM icecream_items WHERE id = ?').get(id);
}

function saveIcecreamItem(data) {
  try {
    const itemName = (data.name || '').trim();
    if (!itemName) {
      return { success: false, error: 'Item name is required.' };
    }

    const itemDup = data.id
      ? db.prepare('SELECT id, name FROM icecream_items WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND id != ?').get(itemName, data.id)
      : db.prepare('SELECT id, name FROM icecream_items WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))').get(itemName);
    if (itemDup) {
      return { success: false, error: `An ice cream item with the name "${itemName}" already exists. Duplicate names are not allowed.` };
    }

    if (data.id) {
      db.prepare(`
        UPDATE icecream_items 
        SET name = ?, flavor = ?, unit_cost = ?, retail_piece_price = ?, current_single_stock = ?, default_pcs_per_carton = ?, barcode = ?, image_path = ?, notes = ?
        WHERE id = ?
      `).run(
        data.name.trim(),
        data.flavor || '',
        Number(data.unit_cost) || 0,
        Number(data.retail_piece_price) || 0,
        Number(data.current_single_stock) || 0,
        Number(data.default_pcs_per_carton) || 20,
        data.barcode || '',
        data.image_path || '',
        data.notes || '',
        data.id
      );
      // Also update name on associated packed cartons if exists
      db.prepare('UPDATE packed_cartons SET item_name = ? WHERE item_id = ?').run(data.name.trim(), data.id);
      return { success: true, id: data.id };
    } else {
      const res = db.prepare(`
        INSERT INTO icecream_items (name, flavor, unit_cost, retail_piece_price, current_single_stock, default_pcs_per_carton, barcode, image_path, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        data.name.trim(),
        data.flavor || '',
        Number(data.unit_cost) || 0,
        Number(data.retail_piece_price) || 0,
        Number(data.current_single_stock) || 0,
        Number(data.default_pcs_per_carton) || 20,
        data.barcode || '',
        data.image_path || '',
        data.notes || ''
      );
      const newId = res.lastInsertRowid;
      // Auto-create default packed carton configuration if none exists
      try {
        const defaultPcs = Number(data.default_pcs_per_carton) || 20;
        const cost = (Number(data.unit_cost) || 10) * defaultPcs;
        const sale = (Number(data.retail_piece_price) || 20) * defaultPcs * 0.8; // default 20% discount wholesale
        const cartonName = `${data.name.trim()} Carton (${defaultPcs} Pcs)`;
        const existingCtn = db.prepare('SELECT id FROM packed_cartons WHERE LOWER(TRIM(carton_name)) = LOWER(TRIM(?))').get(cartonName);
        if (!existingCtn) {
          const randCode = Math.floor(100000000000 + Math.random() * 900000000000).toString();
          db.prepare(`
            INSERT INTO packed_cartons (item_id, item_name, carton_name, pieces_per_carton, carton_cost_price, carton_sale_price, carton_wholesale_price, factory_carton_stock, barcode, qr_code)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
          `).run(newId, data.name.trim(), cartonName, defaultPcs, cost, sale, sale, randCode, randCode);
        }
      } catch (ctnErr) {
        console.warn('Auto carton creation notice:', ctnErr.message);
      }

      return { success: true, id: newId };
    }
  } catch (err) {
    console.error('Error in saveIcecreamItem:', err);
    return { success: false, error: err.message || 'Failed to save ice cream item.' };
  }
}

function deleteIcecreamItem(id) {
  try {
    const cartons = db.prepare('SELECT COUNT(*) as c FROM packed_cartons WHERE item_id = ?').get(id)?.c || 0;
    if (cartons > 0) {
      return { success: false, error: 'Please remove associated packed cartons first before deleting this item.' };
    }
    db.transaction(() => {
      db.prepare('DELETE FROM production_batches WHERE item_id = ?').run(id);
      db.prepare('DELETE FROM icecream_items WHERE id = ?').run(id);
    })();
    return { success: true };
  } catch (err) {
    console.error('Error in deleteIcecreamItem:', err);
    return { success: false, error: err.message || 'Failed to delete ice cream item.' };
  }
}

function runProductionBatch(data) {
  try {
    const item = db.prepare('SELECT * FROM icecream_items WHERE id = ?').get(data.item_id);
    if (!item) return { success: false, error: 'Ice cream item not found' };

    const pieces = Number(data.produced_pieces) || 0;
    if (pieces <= 0) return { success: false, error: 'Produced pieces must be greater than 0' };

    const unitCost = Number(data.unit_cost) || Number(item.unit_cost) || 0;
    const totalCost = pieces * unitCost;
    const rawDate = data.date || getLocalDateString();
    const date = String(rawDate).includes('T') ? String(rawDate).replace('T', ' ') : String(rawDate);

    // Generate unique batch number
    const todayStr = date.replace(/-/g, '');
    let countToday = db.prepare('SELECT COUNT(*) as c FROM production_batches WHERE date = ?').get(date).c + 1;
    let batchNumber = `PRD-${todayStr}-${String(countToday).padStart(3, '0')}`;
    while (db.prepare('SELECT id FROM production_batches WHERE batch_number = ?').get(batchNumber)) {
      countToday++;
      batchNumber = `PRD-${todayStr}-${String(countToday).padStart(3, '0')}`;
    }

    let batchId;
    const materialsSummaryList = [];

    const tx = db.transaction(() => {
      // 1. Check & deduct raw materials if specified
      if (Array.isArray(data.materials) && data.materials.length > 0) {
        for (const matUsage of data.materials) {
          const matId = matUsage.material_id;
          const qtyUsed = Number(matUsage.qty_used) || 0;
          if (matId && qtyUsed > 0) {
            const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(matId);
            if (mat) {
              const stockBefore = mat.current_stock;
              const stockAfter = Math.max(0, stockBefore - qtyUsed);
              db.prepare('UPDATE raw_materials SET current_stock = ? WHERE id = ?').run(stockAfter, mat.id);

              db.prepare(`
                INSERT INTO raw_material_logs (material_id, material_name, action, qty_change, stock_before, stock_after, date, notes)
                VALUES (?, ?, 'PRODUCTION_USED', ?, ?, ?, ?, ?)
              `).run(
                mat.id,
                mat.name,
                -qtyUsed,
                stockBefore,
                stockAfter,
                date,
                `Used in Production Batch ${batchNumber} (${pieces} pcs ${item.name})`
              );

              let usageLabel = `${qtyUsed} ${mat.unit}`;
              if (mat.has_bulk && mat.pack_size > 1) {
                const p = Math.floor(qtyUsed / mat.pack_size);
                const l = Math.round((qtyUsed % mat.pack_size) * 10) / 10;
                const pUnit = mat.unit || 'Pack';
                const subUnit = mat.pack_unit || 'Unit';
                if (p > 0 && l > 0) usageLabel = `${p} ${p === 1 ? pUnit : pUnit + 's'} + ${l} ${subUnit} (${qtyUsed} ${subUnit})`;
                else if (p > 0) usageLabel = `${p} ${p === 1 ? pUnit : pUnit + 's'} (${qtyUsed} ${subUnit})`;
                else usageLabel = `${l} ${subUnit}`;
              } else {
                usageLabel = `${qtyUsed} ${mat.unit}`;
              }
              materialsSummaryList.push(`${mat.name}: ${usageLabel}`);
            }
          }
        }
      }

      const summaryText = materialsSummaryList.join(', ') || (data.raw_materials_summary || 'Standard ingredients');

      // 2. Insert batch record
      const res = db.prepare(`
        INSERT INTO production_batches (batch_number, date, item_id, item_name, produced_pieces, unit_cost, total_cost, raw_materials_summary, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        batchNumber,
        date,
        item.id,
        item.name,
        pieces,
        unitCost,
        totalCost,
        summaryText,
        data.notes || ''
      );
      batchId = res.lastInsertRowid;

      // 3. Record used materials in production_batch_materials
      if (Array.isArray(data.materials) && data.materials.length > 0) {
        const insPbm = db.prepare(`
          INSERT INTO production_batch_materials (batch_id, material_id, material_name, qty_used, unit, unit_cost, line_cost)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        for (const matUsage of data.materials) {
          const matId = matUsage.material_id;
          const qtyUsed = Number(matUsage.qty_used) || 0;
          if (matId && qtyUsed > 0) {
            const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(matId);
            if (mat) {
              const isBulk = Boolean((mat.has_bulk === 1 || mat.has_bulk === '1' || mat.has_bulk === true) && Number(mat.pack_size) > 1);
              const subUnit = isBulk ? (mat.pack_unit || 'Unit') : (mat.unit || 'Unit');
              const unitCost = isBulk ? ((Number(mat.cost_price) || 0) / Number(mat.pack_size)) : (Number(mat.cost_price) || 0);
              insPbm.run(
                batchId,
                mat.id,
                mat.name,
                qtyUsed,
                subUnit,
                unitCost,
                qtyUsed * unitCost
              );
            }
          }
        }
      }

      // 4. Add to single items pool
      db.prepare('UPDATE icecream_items SET current_single_stock = current_single_stock + ?, unit_cost = ? WHERE id = ?')
        .run(pieces, unitCost, item.id);
    });

    tx();
    return { 
      success: true, 
      batchId, 
      batchNumber, 
      produced_pieces: pieces, 
      item_name: item.name, 
      new_single_stock: item.current_single_stock + pieces 
    };
  } catch (err) {
    console.error('Error in runProductionBatch:', err);
    return { success: false, error: err.message || 'Failed to complete production run.' };
  }
}

function getProductionBatches(filters = {}) {
  if (!filters) filters = {};
  let query = 'SELECT pb.* FROM production_batches pb WHERE 1=1';
  const params = [];

  if (filters.item_id) {
    query += ' AND pb.item_id = ?';
    params.push(filters.item_id);
  }
  if (filters.fromDate) {
    query += ' AND pb.date >= ?';
    params.push(filters.fromDate);
  }
  if (filters.toDate) {
    query += ' AND pb.date <= ?';
    params.push(filters.toDate);
  }

  query += ' ORDER BY pb.id DESC LIMIT 100';
  return db.prepare(query).all(...params);
}

function getProductionBatch(id) {
  const batch = db.prepare('SELECT * FROM production_batches WHERE id = ?').get(id);
  if (!batch) return null;
  batch.materials = db.prepare('SELECT * FROM production_batch_materials WHERE batch_id = ?').all(id);
  return batch;
}

function updateProductionBatch(id, data = {}) {
  try {
    const batch = db.prepare('SELECT * FROM production_batches WHERE id = ?').get(id);
    if (!batch) return { success: false, error: 'Batch not found' };

    const notes = data.notes !== undefined ? data.notes : batch.notes;
    const date = data.date || batch.date;
    db.prepare('UPDATE production_batches SET notes = ?, date = ? WHERE id = ?').run(notes, date, id);
    return { success: true };
  } catch (err) {
    console.error('Error in updateProductionBatch:', err);
    return { success: false, error: err.message || 'Failed to update batch.' };
  }
}

function deleteProductionBatch(id) {
  try {
    const batch = db.prepare('SELECT * FROM production_batches WHERE id = ?').get(id);
    if (!batch) return { success: false, error: 'Batch not found' };

    db.transaction(() => {
      // 1. Restore consumed raw materials
      const usedMats = db.prepare('SELECT * FROM production_batch_materials WHERE batch_id = ?').all(id);
      for (const m of usedMats) {
        const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(m.material_id);
        const curStock = mat ? mat.current_stock : 0;
        const newStock = curStock + m.qty_used;
        db.prepare('UPDATE raw_materials SET current_stock = ? WHERE id = ?')
          .run(newStock, m.material_id);

        db.prepare(`
          INSERT INTO raw_material_logs (material_id, material_name, action, qty_change, stock_before, stock_after, reference_id, date, notes)
          VALUES (?, ?, 'PRODUCTION_REVERT', ?, ?, ?, ?, date('now'), ?)
        `).run(
          m.material_id,
          mat ? mat.name : (m.material_name || 'Material'),
          m.qty_used,
          curStock,
          newStock,
          batch.id,
          `Restored from deleted Production Batch ${batch.batch_number} (+${m.qty_used} ${m.unit || ''})`
        );
      }
      // Remove raw material deduction logs for this batch
      db.prepare("DELETE FROM raw_material_logs WHERE notes LIKE ? AND action != 'PRODUCTION_REVERT'").run(`%${batch.batch_number}%`);

      // 2. Reverse single stock
      db.prepare('UPDATE icecream_items SET current_single_stock = MAX(0, current_single_stock - ?) WHERE id = ?')
        .run(batch.produced_pieces, batch.item_id);

      // 3. Delete batch (cascades to production_batch_materials)
      db.prepare('DELETE FROM production_batches WHERE id = ?').run(id);
    })();

    return { success: true };
  } catch (err) {
    console.error('Error in deleteProductionBatch:', err);
    return { success: false, error: err.message || 'Failed to delete production batch.' };
  }
}

// --- STAGE 2: CARTON PACKING (SELLABLE INVENTORY) ---
function getPackedCartons() {
  return db.prepare(`
    SELECT pc.*,
           COALESCE(ii.name, pc.carton_name) as base_item_name,
           COALESCE(ii.current_single_stock, 0) as available_single_pieces,
           ROUND(pc.factory_carton_stock * pc.carton_cost_price, 2) as total_warehouse_cost,
           ROUND(pc.factory_carton_stock * pc.carton_sale_price, 2) as total_warehouse_value,
           COALESCE((SELECT SUM(ci.cartons_loaded) FROM car_inventory ci WHERE ci.carton_id = pc.id), 0) as total_loaded_in_cars
    FROM packed_cartons pc
    LEFT JOIN icecream_items ii ON ii.id = pc.item_id
    ORDER BY pc.carton_name ASC
  `).all();
}

function getPackedCarton(id) {
  return db.prepare('SELECT * FROM packed_cartons WHERE id = ?').get(id);
}

function findCartonByBarcode(barcode) {
  if (!barcode) return null;
  const clean = String(barcode).trim().toLowerCase();
  if (!clean) return null;
  return db.prepare(`
    SELECT pc.*,
           COALESCE(ii.name, pc.carton_name) as base_item_name,
           COALESCE(ii.current_single_stock, 0) as available_single_pieces
    FROM packed_cartons pc
    LEFT JOIN icecream_items ii ON ii.id = pc.item_id
    WHERE LOWER(TRIM(COALESCE(pc.barcode, ''))) = ? OR LOWER(TRIM(COALESCE(pc.qr_code, ''))) = ?
  `).get(clean, clean);
}

function savePackedCarton(data) {
  try {
    const cartonName = (data.carton_name || '').trim();
    if (!cartonName) {
      return { success: false, error: 'Carton/Package name is required.' };
    }

    const nameDup = data.id
      ? db.prepare('SELECT id, carton_name FROM packed_cartons WHERE LOWER(TRIM(carton_name)) = LOWER(TRIM(?)) AND id != ?').get(cartonName, data.id)
      : db.prepare('SELECT id, carton_name FROM packed_cartons WHERE LOWER(TRIM(carton_name)) = LOWER(TRIM(?))').get(cartonName);
    if (nameDup) {
      return { success: false, error: `A carton package with the name "${cartonName}" already exists. Duplicate names are not allowed.` };
    }

    let barcodeToSave = (data.barcode || '').trim();

    if (data.id) {
      const existing = db.prepare('SELECT barcode, qr_code FROM packed_cartons WHERE id = ?').get(data.id);
      // Barcode can only be generated once for an item/carton: preserve permanent existing barcode
      if (existing && existing.barcode && existing.barcode.trim()) {
        barcodeToSave = existing.barcode.trim();
      }
    }

    if (!barcodeToSave) {
      barcodeToSave = Math.floor(100000000000 + Math.random() * 900000000000).toString();
    }

    let qrToSave = (data.qr_code || '').trim();
    if (data.id) {
      const existing = db.prepare('SELECT qr_code FROM packed_cartons WHERE id = ?').get(data.id);
      if (existing && existing.qr_code && existing.qr_code.trim()) {
        qrToSave = existing.qr_code.trim();
      }
    }
    if (!qrToSave) {
      qrToSave = barcodeToSave;
    }

    // Ensure barcode is unique across all packed cartons if present
    if (barcodeToSave) {
      const dup = data.id 
        ? db.prepare('SELECT id, carton_name FROM packed_cartons WHERE barcode = ? AND id != ?').get(barcodeToSave, data.id)
        : db.prepare('SELECT id, carton_name FROM packed_cartons WHERE barcode = ?').get(barcodeToSave);
      if (dup) {
        return { success: false, error: `Barcode "${barcodeToSave}" is already assigned to "${dup.carton_name}". Barcodes must be unique.` };
      }
    }

    const packageType = (data.package_type === 'shoper' || data.package_type === 'Shoper') ? 'shoper' : 'carton';

    if (data.id) {
      const existing = db.prepare('SELECT item_id, item_name FROM packed_cartons WHERE id = ?').get(data.id);
      let itemIdToSave = (data.item_id !== undefined && data.item_id !== null && Number(data.item_id) > 0) ? Number(data.item_id) : (existing?.item_id || 0);
      let itm = itemIdToSave ? db.prepare('SELECT * FROM icecream_items WHERE id = ?').get(itemIdToSave) : null;
      let itemName = itm ? itm.name : (existing?.item_name || cartonName);

      if (!itm) {
        const cleanCartonName = cartonName;
        const baseName = cleanCartonName.replace(/\s*(carton|shoper|bag|\(.*\))\s*$/i, '').trim() || cleanCartonName;
        itm = db.prepare('SELECT * FROM icecream_items WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))').get(cleanCartonName)
           || db.prepare('SELECT * FROM icecream_items WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))').get(baseName);
        if (itm) {
          itemIdToSave = itm.id;
          itemName = itm.name;
        } else {
          const pcs = Number(data.pieces_per_carton) || 20;
          const unitCost = pcs > 0 ? ((Number(data.carton_cost_price) || 0) / pcs) : 0;
          const retailPrice = pcs > 0 ? ((Number(data.carton_sale_price) || 0) / pcs) : 0;
          const newItm = db.prepare(`
            INSERT INTO icecream_items (name, flavor, unit_cost, retail_piece_price, current_single_stock, default_pcs_per_carton, barcode, notes)
            VALUES (?, ?, ?, ?, 0, ?, ?, ?)
          `).run(
            baseName,
            '',
            Math.round(unitCost * 100) / 100,
            Math.round(retailPrice * 100) / 100,
            pcs,
            barcodeToSave,
            'Created from carton packaging config'
          );
          itemIdToSave = newItm.lastInsertRowid;
          itemName = baseName;
        }
      }

      db.prepare(`
        UPDATE packed_cartons
        SET item_id = ?, item_name = ?, carton_name = ?, package_type = ?, pieces_per_carton = ?, carton_cost_price = ?, carton_sale_price = ?, carton_wholesale_price = ?, factory_carton_stock = ?, barcode = ?, qr_code = ?, notes = ?
        WHERE id = ?
      `).run(
        itemIdToSave,
        itemName,
        data.carton_name.trim(),
        packageType,
        Number(data.pieces_per_carton) || 20,
        Number(data.carton_cost_price) || 0,
        Number(data.carton_sale_price) || 0,
        Number(data.carton_wholesale_price) || 0,
        Number(data.factory_carton_stock) || 0,
        barcodeToSave,
        qrToSave,
        data.notes || '',
        data.id
      );
      return { success: true, id: data.id };
    } else {
      let itemIdToSave = Number(data.item_id) || 0;
      let itm = itemIdToSave ? db.prepare('SELECT * FROM icecream_items WHERE id = ?').get(itemIdToSave) : null;
      const cleanCartonName = cartonName;
      const baseName = cleanCartonName.replace(/\s*(carton|shoper|bag|\(.*\))\s*$/i, '').trim() || cleanCartonName;

      if (!itm) {
        itm = db.prepare('SELECT * FROM icecream_items WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))').get(cleanCartonName)
           || db.prepare('SELECT * FROM icecream_items WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))').get(baseName);
      }
      if (!itm) {
        itm = db.prepare("SELECT * FROM icecream_items WHERE LOWER(TRIM(?)) LIKE '%' || LOWER(TRIM(name)) || '%'").get(cleanCartonName);
      }

      let itemName;
      if (itm) {
        itemIdToSave = itm.id;
        itemName = itm.name;
      } else {
        const pcs = Number(data.pieces_per_carton) || 20;
        const unitCost = pcs > 0 ? ((Number(data.carton_cost_price) || 0) / pcs) : 0;
        const retailPrice = pcs > 0 ? ((Number(data.carton_sale_price) || 0) / pcs) : 0;
        const newItm = db.prepare(`
          INSERT INTO icecream_items (name, flavor, unit_cost, retail_piece_price, current_single_stock, default_pcs_per_carton, barcode, notes)
          VALUES (?, ?, ?, ?, 0, ?, ?, ?)
        `).run(
          baseName,
          '',
          Math.round(unitCost * 100) / 100,
          Math.round(retailPrice * 100) / 100,
          pcs,
          barcodeToSave,
          'Created from carton packaging config'
        );
        itemIdToSave = newItm.lastInsertRowid;
        itemName = baseName;
      }

      const res = db.prepare(`
        INSERT INTO packed_cartons (item_id, item_name, carton_name, package_type, pieces_per_carton, carton_cost_price, carton_sale_price, carton_wholesale_price, factory_carton_stock, barcode, qr_code, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        itemIdToSave,
        itemName,
        data.carton_name.trim(),
        packageType,
        Number(data.pieces_per_carton) || 20,
        Number(data.carton_cost_price) || 0,
        Number(data.carton_sale_price) || 0,
        Number(data.carton_wholesale_price) || 0,
        Number(data.factory_carton_stock) || 0,
        barcodeToSave,
        qrToSave,
        data.notes || ''
      );
      return { success: true, id: res.lastInsertRowid };
    }
  } catch (err) {
    console.error('savePackedCarton error:', err);
    return { success: false, error: err.message };
  }
}

function deletePackedCarton(id) {
  try {
    const loadedRow = db.prepare('SELECT SUM(CASE WHEN cartons_loaded > 0 THEN cartons_loaded ELSE 0 END) as s FROM car_inventory WHERE carton_id = ?').get(id);
    const loaded = loadedRow ? (loadedRow.s || 0) : 0;
    if (loaded > 0) {
      return { success: false, error: `Cannot delete: ${loaded} cartons are currently loaded in delivery cars. Unload / return them to factory stock first.` };
    }
    db.transaction(() => {
      db.prepare('DELETE FROM car_inventory WHERE carton_id = ?').run(id);
      db.prepare('DELETE FROM packing_batches WHERE carton_id = ?').run(id);
      db.prepare('DELETE FROM packed_cartons WHERE id = ?').run(id);
    })();
    return { success: true };
  } catch (err) {
    console.error('Error in deletePackedCarton:', err);
    return { success: false, error: err.message || 'Failed to delete packed carton.' };
  }
}

function incrementCartonStickersPrinted(id, qty = 1) {
  try {
    const q = Math.max(1, Number(qty) || 1);
    db.prepare('UPDATE packed_cartons SET stickers_printed = COALESCE(stickers_printed, 0) + ? WHERE id = ?').run(q, id);
    const row = db.prepare('SELECT stickers_printed FROM packed_cartons WHERE id = ?').get(id);
    return { success: true, count: row ? (row.stickers_printed || 0) : 0 };
  } catch (e) {
    console.error('Error incrementing stickers printed:', e);
    return { success: false, error: e.message };
  }
}

function runCartonPacking(data) {
  try {
    const carton = db.prepare('SELECT * FROM packed_cartons WHERE id = ?').get(data.carton_id);
    if (!carton) return { success: false, error: 'Packed carton configuration not found' };

    const item = db.prepare('SELECT * FROM icecream_items WHERE id = ?').get(carton.item_id);
    const itemName = item ? item.name : (carton.item_name || carton.carton_name);
    const itemId = item ? item.id : (carton.item_id || 0);

    const cartonsPacked = Number(data.cartons_packed) || 0;
    if (cartonsPacked <= 0) return { success: false, error: 'Cartons to pack must be greater than 0' };

    const piecesPerCarton = Number(data.pieces_per_carton) || Number(carton.pieces_per_carton) || 20;
    const totalPiecesNeeded = cartonsPacked * piecesPerCarton;

    const cartonCost = Number(data.carton_cost) || carton.carton_cost_price || 0;
    const totalCost = cartonsPacked * cartonCost;
    const cartonSalePrice = Number(data.carton_sale_price) || carton.carton_sale_price || 0;
    const rawDate = data.date || getLocalDateString();
    const date = String(rawDate).includes('T') ? String(rawDate).replace('T', ' ') : String(rawDate);

    // Batch number with uniqueness loop
    const todayStr = date.replace(/-/g, '');
    let countToday = db.prepare('SELECT COUNT(*) as c FROM packing_batches WHERE date = ?').get(date).c + 1;
    let packingNumber = `PCK-${todayStr}-${String(countToday).padStart(3, '0')}`;
    while (db.prepare('SELECT id FROM packing_batches WHERE packing_number = ?').get(packingNumber)) {
      countToday++;
      packingNumber = `PCK-${todayStr}-${String(countToday).padStart(3, '0')}`;
    }

    const materialsSummaryList = [];

    let batchId;
    const tx = db.transaction(() => {
      // 1. Deduct raw materials & processed chocolate if provided
      if (Array.isArray(data.materials) && data.materials.length > 0) {
        for (const matUsage of data.materials) {
          const matId = matUsage.material_id;
          const qtyUsed = Number(matUsage.qty_used) || 0;
          if (!qtyUsed || qtyUsed <= 0) continue;

          // Processed Chocolate handling
          if (matId === 'chocolate' || matUsage.is_chocolate) {
            const stockRow = db.prepare("SELECT value FROM app_kv_store WHERE key = 'chocolate_stock_liters'").get();
            const curStock = stockRow ? Number(stockRow.value) || 0 : 0;
            const newStock = Math.max(0, Math.round((curStock - qtyUsed) * 100) / 100);
            db.prepare("INSERT OR REPLACE INTO app_kv_store (key, value) VALUES ('chocolate_stock_liters', ?)").run(String(newStock));

            db.prepare(`
              INSERT INTO chocolate_logs (date, action, liters_change, stock_before, stock_after, reference_id, reference_no, notes)
              VALUES (?, 'CARTON_PACKED', ?, ?, ?, ?, ?, ?)
            `).run(
              date,
              -qtyUsed,
              curStock,
              newStock,
              carton.id,
              packingNumber,
              `Used in Packing Batch ${packingNumber} (${cartonsPacked} ${(carton.package_type || 'carton')}s of ${carton.carton_name})`
            );

            materialsSummaryList.push(`Prepared Chocolate: ${qtyUsed} Liters`);
            continue;
          }

          if (matId) {
            const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(matId);
            if (mat) {
              const stockBefore = mat.current_stock;
              const stockAfter = Math.max(0, stockBefore - qtyUsed);
              db.prepare('UPDATE raw_materials SET current_stock = ? WHERE id = ?').run(stockAfter, mat.id);

              db.prepare(`
                INSERT INTO raw_material_logs (material_id, material_name, action, qty_change, stock_before, stock_after, reference_id, date, notes)
                VALUES (?, ?, 'PRODUCTION_USED', ?, ?, ?, ?, ?, ?)
              `).run(
                mat.id,
                mat.name,
                -qtyUsed,
                stockBefore,
                stockAfter,
                carton.id,
                date,
                `Used in Packing Batch ${packingNumber} (${cartonsPacked} ${(carton.package_type || 'carton')}s of ${carton.carton_name})`
              );

              let usageLabel = `${qtyUsed} ${mat.unit}`;
              if (mat.has_bulk && mat.pack_size > 1) {
                const p = Math.floor(qtyUsed / mat.pack_size);
                const l = Math.round((qtyUsed % mat.pack_size) * 10) / 10;
                const pUnit = mat.unit || 'Pack';
                const subUnit = mat.pack_unit || 'Unit';
                if (p > 0 && l > 0) usageLabel = `${p} ${p === 1 ? pUnit : pUnit + 's'} + ${l} ${subUnit} (${qtyUsed} ${subUnit})`;
                else if (p > 0) usageLabel = `${p} ${p === 1 ? pUnit : pUnit + 's'} (${qtyUsed} ${subUnit})`;
                else usageLabel = `${l} ${subUnit}`;
              } else {
                usageLabel = `${qtyUsed} ${mat.unit}`;
              }
              materialsSummaryList.push(`${mat.name}: ${usageLabel}`);
            }
          }
        }
      }

      const summaryText = materialsSummaryList.join(', ') || (data.raw_materials_summary || '');

      // 2. Add cartons to warehouse stock and update prices
      db.prepare(`
        UPDATE packed_cartons 
        SET factory_carton_stock = factory_carton_stock + ?, 
            pieces_per_carton = ?,
            carton_cost_price = ?, 
            carton_sale_price = ? 
        WHERE id = ?
      `).run(cartonsPacked, piecesPerCarton, cartonCost, cartonSalePrice, carton.id);

      // 3. Insert packing batch record
      const pkgType = carton.package_type || 'carton';
      const res = db.prepare(`
        INSERT INTO packing_batches (packing_number, date, carton_id, item_id, item_name, package_type, cartons_packed, pieces_per_carton, total_pieces_consumed, carton_cost, total_cost, carton_sale_price, notes, raw_materials_summary)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        packingNumber,
        date,
        carton.id,
        itemId,
        itemName,
        pkgType,
        cartonsPacked,
        piecesPerCarton,
        totalPiecesNeeded,
        cartonCost,
        totalCost,
        cartonSalePrice,
        data.notes || '',
        summaryText
      );
      batchId = res.lastInsertRowid;
    });

    tx();
    return { 
      success: true, 
      batchId, 
      packingNumber, 
      cartonsPacked, 
      totalPiecesNeeded,
      newCartonStock: carton.factory_carton_stock + cartonsPacked,
      materialsDeducted: materialsSummaryList
    };
  } catch (err) {
    console.error('Error in runCartonPacking:', err);
    return { success: false, error: err.message || 'Failed to complete packing batch.' };
  }
}

function runBatchCartonPacking(data) {
  try {
    const rawItems = Array.isArray(data?.items) ? data.items : [];
    const validInputs = rawItems.filter(it => Number(it?.carton_id) > 0 && (Number(it?.cartons_packed) || 0) > 0);
    if (validInputs.length === 0) {
      return { success: false, error: 'Please select at least one carton/shoper with quantity greater than 0.' };
    }

    const rawDate = data.date || getLocalDateString();
    const date = String(rawDate).includes('T') ? String(rawDate).replace('T', ' ') : String(rawDate);
    const todayStr = date.replace(/-/g, '').slice(0, 8);

    const resolvedItems = [];
    for (const inp of validInputs) {
      const carton = db.prepare('SELECT * FROM packed_cartons WHERE id = ?').get(Number(inp.carton_id));
      if (!carton) return { success: false, error: `Packed carton configuration #${inp.carton_id} not found` };
      const item = db.prepare('SELECT * FROM icecream_items WHERE id = ?').get(carton.item_id);
      const cartonsPacked = Number(inp.cartons_packed) || 0;
      const piecesPerCarton = Number(inp.pieces_per_carton) || Number(carton.pieces_per_carton) || 20;
      resolvedItems.push({
        carton,
        itemId: item ? item.id : (carton.item_id || 0),
        itemName: item ? item.name : (carton.item_name || carton.carton_name),
        cartonsPacked,
        piecesPerCarton,
        totalPiecesNeeded: cartonsPacked * piecesPerCarton,
        cartonCost: Number(carton.carton_cost_price) || 0,
        totalCost: cartonsPacked * (Number(carton.carton_cost_price) || 0),
        cartonSalePrice: Number(carton.carton_sale_price) || 0
      });
    }

    let countToday = db.prepare('SELECT COUNT(*) as c FROM packing_batches WHERE date = ?').get(date).c + 1;
    for (const ri of resolvedItems) {
      let pNum = `PCK-${todayStr}-${String(countToday).padStart(3, '0')}`;
      while (db.prepare('SELECT id FROM packing_batches WHERE packing_number = ?').get(pNum) || resolvedItems.some(x => x.packingNumber === pNum)) {
        countToday++;
        pNum = `PCK-${todayStr}-${String(countToday).padStart(3, '0')}`;
      }
      ri.packingNumber = pNum;
      countToday++;
    }

    const itemsSummaryLabel = resolvedItems
      .map(ri => `${ri.cartonsPacked} ${ri.carton.carton_name}`)
      .join(', ');
    const leadPackingNumber = resolvedItems[0].packingNumber;
    const materialsSummaryList = [];
    const results = [];

    const tx = db.transaction(() => {
      // 1. Deduct shared raw materials & processed chocolate ONCE for all selected items
      if (Array.isArray(data.materials) && data.materials.length > 0) {
        for (const matUsage of data.materials) {
          const matId = matUsage.material_id;
          const qtyUsed = Number(matUsage.qty_used) || 0;
          if (!qtyUsed || qtyUsed <= 0) continue;

          if (matId === 'chocolate' || matUsage.is_chocolate) {
            const stockRow = db.prepare("SELECT value FROM app_kv_store WHERE key = 'chocolate_stock_liters'").get();
            const curStock = stockRow ? Number(stockRow.value) || 0 : 0;
            const newStock = Math.max(0, Math.round((curStock - qtyUsed) * 100) / 100);
            db.prepare("INSERT OR REPLACE INTO app_kv_store (key, value) VALUES ('chocolate_stock_liters', ?)").run(String(newStock));

            db.prepare(`
              INSERT INTO chocolate_logs (date, action, liters_change, stock_before, stock_after, reference_id, reference_no, notes)
              VALUES (?, 'CARTON_PACKED', ?, ?, ?, ?, ?, ?)
            `).run(
              date,
              -qtyUsed,
              curStock,
              newStock,
              resolvedItems[0].carton.id,
              leadPackingNumber,
              `Used in Batch Packing ${leadPackingNumber} (${itemsSummaryLabel})`
            );

            materialsSummaryList.push(`Prepared Chocolate: ${qtyUsed} Liters`);
            continue;
          }

          if (matId) {
            const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(matId);
            if (mat) {
              const stockBefore = mat.current_stock;
              const stockAfter = Math.max(0, stockBefore - qtyUsed);
              db.prepare('UPDATE raw_materials SET current_stock = ? WHERE id = ?').run(stockAfter, mat.id);

              db.prepare(`
                INSERT INTO raw_material_logs (material_id, material_name, action, qty_change, stock_before, stock_after, reference_id, date, notes)
                VALUES (?, ?, 'PRODUCTION_USED', ?, ?, ?, ?, ?, ?)
              `).run(
                mat.id,
                mat.name,
                -qtyUsed,
                stockBefore,
                stockAfter,
                resolvedItems[0].carton.id,
                date,
                `Used in Batch Packing ${leadPackingNumber} (${itemsSummaryLabel})`
              );

              let usageLabel = `${qtyUsed} ${mat.unit}`;
              if (mat.has_bulk && mat.pack_size > 1) {
                const p = Math.floor(qtyUsed / mat.pack_size);
                const l = Math.round((qtyUsed % mat.pack_size) * 10) / 10;
                const pUnit = mat.unit || 'Pack';
                const subUnit = mat.pack_unit || 'Unit';
                if (p > 0 && l > 0) usageLabel = `${p} ${p === 1 ? pUnit : pUnit + 's'} + ${l} ${subUnit} (${qtyUsed} ${subUnit})`;
                else if (p > 0) usageLabel = `${p} ${p === 1 ? pUnit : pUnit + 's'} (${qtyUsed} ${subUnit})`;
                else usageLabel = `${l} ${subUnit}`;
              }
              materialsSummaryList.push(`${mat.name}: ${usageLabel}`);
            }
          }
        }
      }

      const summaryText = materialsSummaryList.join(', ') || (data.raw_materials_summary || '');

      // 2. Update warehouse stock and record packing batch for each selected product
      resolvedItems.forEach((ri, index) => {
        db.prepare(`
          UPDATE packed_cartons
          SET factory_carton_stock = factory_carton_stock + ?
          WHERE id = ?
        `).run(ri.cartonsPacked, ri.carton.id);

        const pkgType = ri.carton.package_type || 'carton';
        const batchSummary = summaryText
          ? (resolvedItems.length > 1
              ? (index === 0
                  ? `[Batch of ${resolvedItems.length} items] ${summaryText}`
                  : `[Shared Batch ${leadPackingNumber}] ${summaryText}`)
              : summaryText)
          : '';

        const res = db.prepare(`
          INSERT INTO packing_batches (packing_number, date, carton_id, item_id, item_name, package_type, cartons_packed, pieces_per_carton, total_pieces_consumed, carton_cost, total_cost, carton_sale_price, notes, raw_materials_summary)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          ri.packingNumber,
          date,
          ri.carton.id,
          ri.itemId,
          ri.itemName,
          pkgType,
          ri.cartonsPacked,
          ri.piecesPerCarton,
          ri.totalPiecesNeeded,
          ri.cartonCost,
          ri.totalCost,
          ri.cartonSalePrice,
          data.notes || '',
          batchSummary
        );

        results.push({
          batchId: res.lastInsertRowid,
          packingNumber: ri.packingNumber,
          cartonId: ri.carton.id,
          cartonsPacked: ri.cartonsPacked
        });
      });
    });

    tx();
    return {
      success: true,
      batches: results,
      materialsDeducted: materialsSummaryList,
      totalItemsPacked: resolvedItems.length,
      totalUnitsPacked: resolvedItems.reduce((s, x) => s + x.cartonsPacked, 0)
    };
  } catch (err) {
    console.error('Error in runBatchCartonPacking:', err);
    return { success: false, error: err.message || 'Failed to complete batch packing.' };
  }
}

function getPackingBatches(filters = {}) {
  if (!filters) filters = {};
  let query = 'SELECT pb.* FROM packing_batches pb WHERE 1=1';
  const params = [];

  if (filters.carton_id) {
    query += ' AND pb.carton_id = ?';
    params.push(filters.carton_id);
  }
  if (filters.fromDate) {
    query += ' AND pb.date >= ?';
    params.push(filters.fromDate);
  }
  if (filters.toDate) {
    query += ' AND pb.date <= ?';
    params.push(filters.toDate);
  }

  query += ' ORDER BY pb.id DESC LIMIT 100';
  return db.prepare(query).all(...params);
}

function getPackingBatch(id) {
  const batch = db.prepare('SELECT * FROM packing_batches WHERE id = ?').get(id);
  if (!batch) return null;

  try {
    const matLogs = db.prepare(`
      SELECT material_id, material_name, ABS(qty_change) as qty_used
      FROM raw_material_logs 
      WHERE notes LIKE ? AND qty_change < 0
    `).all(`%${batch.packing_number}%`);

    const chocLogs = db.prepare(`
      SELECT ABS(liters_change) as liters_used
      FROM chocolate_logs
      WHERE reference_no = ? AND action = 'CARTON_PACKED'
    `).all(batch.packing_number);

    const materials = [];
    for (const m of matLogs) {
      const mat = db.prepare('SELECT unit, pack_unit, pack_size, has_bulk FROM raw_materials WHERE id = ?').get(m.material_id);
      materials.push({
        material_id: m.material_id,
        name: m.material_name,
        qty_used: m.qty_used,
        unit: mat?.unit || '',
        pack_unit: mat?.pack_unit || '',
        pack_size: mat?.pack_size || 1,
        has_bulk: mat?.has_bulk || 0
      });
    }
    for (const c of chocLogs) {
      materials.push({
        material_id: 'chocolate',
        name: 'Prepared Chocolate',
        qty_used: c.liters_used,
        unit: 'Liters',
        isChocolate: true
      });
    }
    batch.materials = materials;
  } catch (e) {
    batch.materials = [];
  }

  return batch;
}

function updatePackingBatch(id, data = {}) {
  try {
    const batch = db.prepare('SELECT * FROM packing_batches WHERE id = ?').get(id);
    if (!batch) return { success: false, error: 'Packing batch not found' };

    const notes = data.notes !== undefined ? data.notes : batch.notes;
    const date = data.date || batch.date;
    db.prepare('UPDATE packing_batches SET notes = ?, date = ? WHERE id = ?').run(notes, date, id);
    return { success: true };
  } catch (err) {
    console.error('Error in updatePackingBatch:', err);
    return { success: false, error: err.message || 'Failed to update packing batch.' };
  }
}

function deletePackingBatch(id) {
  try {
    const batch = db.prepare('SELECT * FROM packing_batches WHERE id = ?').get(id);
    if (!batch) return { success: false, error: 'Packing batch not found' };

    db.transaction(() => {
      // 1. Deduct cartons from factory_carton_stock
      db.prepare('UPDATE packed_cartons SET factory_carton_stock = MAX(0, factory_carton_stock - ?) WHERE id = ?')
        .run(batch.cartons_packed, batch.carton_id);

      // 1b. If single pieces were consumed, restore them to icecream_items single stock
      if (batch.item_id && batch.total_pieces_consumed > 0) {
        db.prepare('UPDATE icecream_items SET current_single_stock = current_single_stock + ? WHERE id = ?')
          .run(batch.total_pieces_consumed, batch.item_id);
      }

      // 2. Restore any raw materials that were deducted for this packing batch
      const logs = db.prepare("SELECT * FROM raw_material_logs WHERE notes LIKE ?").all(`%${batch.packing_number}%`);
      for (const log of logs) {
        if (log.qty_change < 0) {
          const restoreQty = Math.abs(log.qty_change);
          const mat = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(log.material_id);
          const curStock = mat ? mat.current_stock : 0;
          const newStock = curStock + restoreQty;
          db.prepare('UPDATE raw_materials SET current_stock = ? WHERE id = ?')
            .run(newStock, log.material_id);

          db.prepare(`
            INSERT INTO raw_material_logs (material_id, material_name, action, qty_change, stock_before, stock_after, reference_id, date, notes)
            VALUES (?, ?, 'PACKING_REVERT', ?, ?, ?, ?, date('now'), ?)
          `).run(
            log.material_id,
            mat ? mat.name : log.material_name,
            restoreQty,
            curStock,
            newStock,
            batch.id,
            `Restored from deleted Packing Batch ${batch.packing_number} (+${restoreQty} ${mat ? mat.unit : ''})`
          );
        }
      }
      db.prepare("DELETE FROM raw_material_logs WHERE notes LIKE ? AND action != 'PACKING_REVERT'").run(`%${batch.packing_number}%`);

      // 2b. Restore any chocolate that was deducted for this packing batch
      const chocLogs = db.prepare("SELECT * FROM chocolate_logs WHERE reference_no = ? AND action = 'CARTON_PACKED'").all(batch.packing_number);
      for (const cl of chocLogs) {
        if (cl.liters_change < 0) {
          const restoreLiters = Math.abs(cl.liters_change);
          const stockRow = db.prepare("SELECT value FROM app_kv_store WHERE key = 'chocolate_stock_liters'").get();
          const curStock = stockRow ? Number(stockRow.value) || 0 : 0;
          const restored = Math.round((curStock + restoreLiters) * 100) / 100;
          db.prepare("INSERT OR REPLACE INTO app_kv_store (key, value) VALUES ('chocolate_stock_liters', ?)").run(String(restored));

          db.prepare(`
            INSERT INTO chocolate_logs (date, action, liters_change, stock_before, stock_after, reference_id, reference_no, notes)
            VALUES (date('now'), 'PACKING_REVERT', ?, ?, ?, ?, ?, ?)
          `).run(
            restoreLiters,
            curStock,
            restored,
            batch.id,
            batch.packing_number,
            `Restored from deleted Packing Batch ${batch.packing_number} (+${restoreLiters} Liters)`
          );
        }
      }
      db.prepare("DELETE FROM chocolate_logs WHERE reference_no = ? AND action = 'CARTON_PACKED'").run(batch.packing_number);

      // 3. Delete batch
      db.prepare('DELETE FROM packing_batches WHERE id = ?').run(id);
    })();

    return { success: true };
  } catch (err) {
    console.error('Error in deletePackingBatch:', err);
    return { success: false, error: err.message || 'Failed to delete packing batch.' };
  }
}

// --- STAGE 4: CARS & DELIVERY LOADING ---
function getCars() {
  return db.prepare(`
    SELECT c.*,
           ds.name as default_shop_name,
           COALESCE((SELECT SUM(ci.cartons_loaded) FROM car_inventory ci WHERE ci.car_id = c.id), 0) as total_loaded_cartons,
           COALESCE((SELECT SUM(ci.cartons_loaded) FROM car_inventory ci JOIN packed_cartons pc ON pc.id = ci.carton_id WHERE ci.car_id = c.id AND LOWER(COALESCE(pc.package_type, 'carton')) != 'shoper'), 0) as total_loaded_ctns,
           COALESCE((SELECT SUM(ci.cartons_loaded) FROM car_inventory ci JOIN packed_cartons pc ON pc.id = ci.carton_id WHERE ci.car_id = c.id AND LOWER(COALESCE(pc.package_type, 'carton')) = 'shoper'), 0) as total_loaded_shopers,
           (SELECT COUNT(*) FROM shop_deliveries sd WHERE sd.car_id = c.id) as total_deliveries_count
    FROM cars c
    LEFT JOIN shops ds ON ds.id = c.default_shop_id
    ORDER BY c.id ASC
  `).all();
}

function getCar(id) {
  return db.prepare(`
    SELECT c.*,
           ds.name as default_shop_name,
           COALESCE((SELECT SUM(ci.cartons_loaded) FROM car_inventory ci WHERE ci.car_id = c.id), 0) as total_loaded_cartons,
           COALESCE((SELECT SUM(ci.cartons_loaded) FROM car_inventory ci JOIN packed_cartons pc ON pc.id = ci.carton_id WHERE ci.car_id = c.id AND LOWER(COALESCE(pc.package_type, 'carton')) != 'shoper'), 0) as total_loaded_ctns,
           COALESCE((SELECT SUM(ci.cartons_loaded) FROM car_inventory ci JOIN packed_cartons pc ON pc.id = ci.carton_id WHERE ci.car_id = c.id AND LOWER(COALESCE(pc.package_type, 'carton')) = 'shoper'), 0) as total_loaded_shopers,
           (SELECT COUNT(*) FROM shop_deliveries sd WHERE sd.car_id = c.id) as total_deliveries_count
    FROM cars c
    LEFT JOIN shops ds ON ds.id = c.default_shop_id
    WHERE c.id = ?
  `).get(id);
}

function saveCar(data) {
  try {
    const carNum = (data.car_number || '').trim();
    if (!carNum) {
      return { success: false, error: 'Vehicle number is required.' };
    }

    const carDup = data.id
      ? db.prepare('SELECT id, car_number FROM cars WHERE LOWER(TRIM(car_number)) = LOWER(TRIM(?)) AND id != ?').get(carNum, data.id)
      : db.prepare('SELECT id, car_number FROM cars WHERE LOWER(TRIM(car_number)) = LOWER(TRIM(?))').get(carNum);
    if (carDup) {
      return { success: false, error: `A vehicle with the number "${carNum}" already exists. Duplicate vehicle numbers are not allowed.` };
    }

    const defaultShopId = data.default_shop_id ? Number(data.default_shop_id) : null;

    if (data.id) {
      db.prepare(`
        UPDATE cars 
        SET car_number = ?, driver_name = ?, phone = ?, area = ?, is_active = ?, default_shop_id = ?, notes = ?
        WHERE id = ?
      `).run(
        data.car_number.trim(),
        data.driver_name.trim(),
        data.phone || '',
        data.area || '',
        data.is_active !== undefined ? Number(data.is_active) : 1,
        defaultShopId,
        data.notes || '',
        data.id
      );
      return { success: true, id: data.id };
    } else {
      const res = db.prepare(`
        INSERT INTO cars (car_number, driver_name, phone, area, is_active, default_shop_id, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        data.car_number.trim(),
        data.driver_name.trim(),
        data.phone || '',
        data.area || '',
        data.is_active !== undefined ? Number(data.is_active) : 1,
        defaultShopId,
        data.notes || ''
      );
      return { success: true, id: res.lastInsertRowid };
    }
  } catch (err) {
    console.error('Error in saveCar:', err);
    return { success: false, error: err.message || 'Failed to save vehicle.' };
  }
}

function deleteCar(id) {
  try {
    const car = db.prepare('SELECT * FROM cars WHERE id = ?').get(id);
    if (!car) return { success: false, error: 'Car / Vehicle not found' };

    const loadedRow = db.prepare('SELECT SUM(CASE WHEN cartons_loaded > 0 THEN cartons_loaded ELSE 0 END) as s FROM car_inventory WHERE car_id = ?').get(id);
    const loaded = loadedRow?.s || 0;
    if (loaded > 0) {
      return { success: false, error: `Cannot delete vehicle "${car.car_number}": It currently has ${loaded} cartons loaded. Please unload them back to factory stock first.` };
    }

    db.transaction(() => {
      // 1. Unlink historical shop deliveries so sales history keeps car_number & driver_name without FK violation
      db.prepare('UPDATE shop_deliveries SET car_id = NULL WHERE car_id = ?').run(id);

      // 2. Unlink historical shop returns so return history keeps car_number without FK violation
      db.prepare('UPDATE shop_returns SET car_id = NULL WHERE car_id = ?').run(id);

      // 3. Delete loading batches & items associated with this car
      db.prepare(`
        DELETE FROM car_loading_items 
        WHERE dispatch_id IN (SELECT id FROM car_loading_batches WHERE car_id = ?)
      `).run(id);
      db.prepare('DELETE FROM car_loading_batches WHERE car_id = ?').run(id);

      // 4. Delete 0-stock inventory records for this car
      db.prepare('DELETE FROM car_inventory WHERE car_id = ?').run(id);

      // 5. Delete the car
      db.prepare('DELETE FROM cars WHERE id = ?').run(id);
    })();

    return { success: true };
  } catch (err) {
    console.error('Error in deleteCar:', err);
    return { success: false, error: err.message || 'Failed to delete vehicle.' };
  }
}

function getCarInventory(carId) {
  return db.prepare(`
    SELECT pc.id as carton_id,
           pc.carton_name,
           COALESCE(pc.package_type, 'carton') as package_type,
           pc.pieces_per_carton,
           pc.carton_sale_price,
           pc.carton_cost_price,
           pc.factory_carton_stock,
           COALESCE(ci.cartons_loaded, 0) as cartons_loaded,
           ROUND(COALESCE(ci.cartons_loaded, 0) * pc.carton_sale_price, 2) as loaded_value
    FROM packed_cartons pc
    LEFT JOIN car_inventory ci ON ci.carton_id = pc.id AND ci.car_id = ?
    ORDER BY pc.carton_name ASC
  `).all(carId);
}

function loadCarStock(data) {
  try {
    const car = db.prepare('SELECT * FROM cars WHERE id = ?').get(data.car_id);
    if (!car) return { success: false, error: 'Car / Vehicle not found' };

    if (!Array.isArray(data.items) || data.items.length === 0) {
      return { success: false, error: 'No items selected to load' };
    }

    const rawDate = data.date || getLocalDateString();
    const date = String(rawDate).includes('T') ? String(rawDate).replace('T', ' ') : String(rawDate);
    const todayStr = date.replace(/-/g, '');
    let countToday = db.prepare('SELECT COUNT(*) as c FROM car_loading_batches WHERE date = ?').get(date).c + 1;
    let dispatchNo = `DISP-${todayStr}-${String(countToday).padStart(3, '0')}`;
    while (db.prepare('SELECT id FROM car_loading_batches WHERE dispatch_no = ?').get(dispatchNo)) {
      countToday++;
      dispatchNo = `DISP-${todayStr}-${String(countToday).padStart(3, '0')}`;
    }

    let totalCartonsLoaded = 0;
    let batchId;

    const tx = db.transaction(() => {
      // Check factory stock first
      for (const item of data.items) {
        const qty = Number(item.cartons_to_load) || 0;
        if (qty > 0) {
          const pc = db.prepare('SELECT * FROM packed_cartons WHERE id = ?').get(item.carton_id);
          if (!pc || pc.factory_carton_stock < qty) {
            throw new Error(`Insufficient warehouse stock for ${pc ? pc.carton_name : 'item'}. Available: ${pc ? pc.factory_carton_stock : 0}, requested to load: ${qty}`);
          }
        }
      }

      // Insert loading batch
      const batchRes = db.prepare(`
        INSERT INTO car_loading_batches (dispatch_no, car_id, date, total_cartons, notes)
        VALUES (?, ?, ?, 0, ?)
      `).run(dispatchNo, car.id, date, data.notes || '');
      batchId = batchRes.lastInsertRowid;

      for (const item of data.items) {
        const qty = Number(item.cartons_to_load) || 0;
        if (qty > 0) {
          const pc = db.prepare('SELECT * FROM packed_cartons WHERE id = ?').get(item.carton_id);
          // Deduct from factory warehouse
          db.prepare('UPDATE packed_cartons SET factory_carton_stock = factory_carton_stock - ? WHERE id = ?')
            .run(qty, pc.id);

          // Add to car inventory (upsert)
          db.prepare(`
            INSERT INTO car_inventory (car_id, carton_id, cartons_loaded, updated_at)
            VALUES (?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(car_id, carton_id) DO UPDATE SET 
              cartons_loaded = car_inventory.cartons_loaded + ?,
              updated_at = CURRENT_TIMESTAMP
          `).run(car.id, pc.id, qty, qty);

          // Insert item log
          db.prepare(`
            INSERT INTO car_loading_items (dispatch_id, carton_id, carton_name, pieces_per_carton, cartons_loaded, sale_price)
            VALUES (?, ?, ?, ?, ?, ?)
          `).run(batchId, pc.id, pc.carton_name, pc.pieces_per_carton, qty, pc.carton_sale_price);

          totalCartonsLoaded += qty;
        }
      }

      db.prepare('UPDATE car_loading_batches SET total_cartons = ? WHERE id = ?').run(totalCartonsLoaded, batchId);
    });

    tx();
    return { success: true, batchId, dispatchNo, totalCartonsLoaded, car_number: car.car_number };
  } catch (err) {
    console.error('Error in loadCarStock:', err);
    return { success: false, error: err.message || 'Failed to load vehicle stock.' };
  }
}

function unloadCarStock(data) {
  try {
    const carId = Number(data.car_id);
    const car = db.prepare('SELECT * FROM cars WHERE id = ?').get(carId);
    if (!car) return { success: false, error: 'Vehicle not found' };

    const rawItems = Array.isArray(data.items) && data.items.length > 0
      ? data.items
      : [{ carton_id: data.carton_id, cartons_to_unload: data.cartons_to_unload }];

    const resolvedItems = [];
    let totalUnloaded = 0;
    for (const it of rawItems) {
      const cartonId = Number(it.carton_id);
      const qty = Math.max(1, parseInt(it.cartons_to_unload) || 1);
      const pc = db.prepare('SELECT * FROM packed_cartons WHERE id = ?').get(cartonId);
      if (!pc) return { success: false, error: 'Carton product not found' };
      const inv = db.prepare('SELECT * FROM car_inventory WHERE car_id = ? AND carton_id = ?').get(carId, cartonId);
      if (!inv || (inv.cartons_loaded || 0) < qty) {
        return { success: false, error: `Cannot unload ${qty} of ${pc.carton_name}. Vehicle only has ${inv ? inv.cartons_loaded : 0} loaded.` };
      }
      resolvedItems.push({ cartonId, qty, pc, inv });
      totalUnloaded += qty;
    }

    const rawDate = data.date || getLocalDateString();
    const date = String(rawDate).includes('T') ? String(rawDate).replace('T', ' ') : String(rawDate);
    const todayStr = date.replace(/-/g, '');
    let countToday = db.prepare('SELECT COUNT(*) as c FROM car_loading_batches WHERE date = ?').get(date).c + 1;
    let unloadNo = `UNLOAD-${todayStr}-${String(countToday).padStart(3, '0')}`;
    while (db.prepare('SELECT id FROM car_loading_batches WHERE dispatch_no = ?').get(unloadNo)) {
      countToday++;
      unloadNo = `UNLOAD-${todayStr}-${String(countToday).padStart(3, '0')}`;
    }

    const defaultNotes = resolvedItems.length === 1
      ? `Moved ${resolvedItems[0].qty} ctns of ${resolvedItems[0].pc.carton_name} back to factory stock`
      : `Moved ${resolvedItems.length} items (${totalUnloaded} units) back to factory stock: ${resolvedItems.map(x => `${x.pc.carton_name} (${x.qty})`).join(', ')}`;

    let batchId;
    const tx = db.transaction(() => {
      const batchRes = db.prepare(`
        INSERT INTO car_loading_batches (dispatch_no, car_id, date, total_cartons, notes)
        VALUES (?, ?, ?, ?, ?)
      `).run(unloadNo, carId, date, -totalUnloaded, data.notes || defaultNotes);
      batchId = batchRes.lastInsertRowid;

      for (const { cartonId, qty, pc } of resolvedItems) {
        db.prepare(`
          UPDATE car_inventory 
          SET cartons_loaded = MAX(0, cartons_loaded - ?), updated_at = CURRENT_TIMESTAMP 
          WHERE car_id = ? AND carton_id = ?
        `).run(qty, carId, cartonId);

        db.prepare('UPDATE packed_cartons SET factory_carton_stock = factory_carton_stock + ? WHERE id = ?')
          .run(qty, cartonId);

        db.prepare(`
          INSERT INTO car_loading_items (dispatch_id, carton_id, carton_name, pieces_per_carton, cartons_loaded, sale_price)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(batchId, pc.id, pc.carton_name, pc.pieces_per_carton, -qty, pc.carton_sale_price);
      }
    });

    tx();
    const first = resolvedItems[0];
    return {
      success: true,
      batchId,
      unloadNo,
      carId,
      cartonId: first.cartonId,
      qty: totalUnloaded,
      carton_name: first.pc.carton_name,
      car_number: car.car_number,
      new_car_stock: Math.max(0, first.inv.cartons_loaded - first.qty),
      new_warehouse_stock: (first.pc.factory_carton_stock || 0) + first.qty
    };
  } catch (err) {
    console.error('Error in unloadCarStock:', err);
    return { success: false, error: err.message || 'Failed to unload vehicle stock.' };
  }
}

function getCarLoadingBatches(carId = null) {
  let query = `
    SELECT clb.*, c.car_number, c.driver_name,
           COALESCE((SELECT SUM(cli.cartons_loaded) FROM car_loading_items cli JOIN packed_cartons pc ON pc.id = cli.carton_id WHERE cli.dispatch_id = clb.id AND LOWER(COALESCE(pc.package_type, 'carton')) != 'shoper'), 0) as total_ctns,
           COALESCE((SELECT SUM(cli.cartons_loaded) FROM car_loading_items cli JOIN packed_cartons pc ON pc.id = cli.carton_id WHERE cli.dispatch_id = clb.id AND LOWER(COALESCE(pc.package_type, 'carton')) = 'shoper'), 0) as total_shopers
    FROM car_loading_batches clb
    JOIN cars c ON c.id = clb.car_id
    WHERE 1=1
  `;
  const params = [];
  if (carId) {
    query += ' AND clb.car_id = ?';
    params.push(carId);
  }
  query += ' ORDER BY clb.id DESC LIMIT 100';
  return db.prepare(query).all(...params);
}

function getCarLoadingBatch(id) {
  const batch = db.prepare(`
    SELECT clb.*, c.car_number, c.driver_name, c.phone, c.area,
           COALESCE((SELECT SUM(cli.cartons_loaded) FROM car_loading_items cli JOIN packed_cartons pc ON pc.id = cli.carton_id WHERE cli.dispatch_id = clb.id AND LOWER(COALESCE(pc.package_type, 'carton')) != 'shoper'), 0) as total_ctns,
           COALESCE((SELECT SUM(cli.cartons_loaded) FROM car_loading_items cli JOIN packed_cartons pc ON pc.id = cli.carton_id WHERE cli.dispatch_id = clb.id AND LOWER(COALESCE(pc.package_type, 'carton')) = 'shoper'), 0) as total_shopers
    FROM car_loading_batches clb
    JOIN cars c ON c.id = clb.car_id
    WHERE clb.id = ?
  `).get(id);
  if (!batch) return null;
  batch.items = db.prepare(`
    SELECT cli.*, COALESCE(pc.package_type, 'carton') as package_type
    FROM car_loading_items cli
    LEFT JOIN packed_cartons pc ON pc.id = cli.carton_id
    WHERE cli.dispatch_id = ?
  `).all(id);
  return batch;
}

function deleteCarLoadingBatch(id) {
  try {
    const batch = db.prepare(`
      SELECT clb.*, c.car_number 
      FROM car_loading_batches clb
      LEFT JOIN cars c ON c.id = clb.car_id
      WHERE clb.id = ?
    `).get(id);
    if (!batch) return { success: false, error: 'Loading record not found' };

    const items = db.prepare('SELECT * FROM car_loading_items WHERE dispatch_id = ?').all(id);

    // Validate if car still has the stock to return
    for (const item of items) {
      if (item.cartons_loaded > 0) {
        const inv = db.prepare('SELECT * FROM car_inventory WHERE car_id = ? AND carton_id = ?').get(batch.car_id, item.carton_id);
        const currentLoaded = inv ? (inv.cartons_loaded || 0) : 0;
        if (currentLoaded < item.cartons_loaded) {
          return { 
            success: false,
            error: `Cannot delete loading record: ${item.cartons_loaded} ctns of "${item.carton_name}" were loaded, but only ${currentLoaded} ctns remain in vehicle ${batch.car_number || ''} (the rest were already delivered/sold).` 
          };
        }
      }
    }

    const tx = db.transaction(() => {
      for (const item of items) {
        if (item.cartons_loaded > 0) {
          // Reverse load: deduct from car, add back to factory warehouse stock
          db.prepare(`
            UPDATE car_inventory 
            SET cartons_loaded = MAX(0, cartons_loaded - ?), updated_at = CURRENT_TIMESTAMP
            WHERE car_id = ? AND carton_id = ?
          `).run(item.cartons_loaded, batch.car_id, item.carton_id);

          db.prepare('UPDATE packed_cartons SET factory_carton_stock = factory_carton_stock + ? WHERE id = ?')
            .run(item.cartons_loaded, item.carton_id);
        } else if (item.cartons_loaded < 0) {
          // Reverse unload: add back to car, deduct from factory warehouse stock
          const absQty = Math.abs(item.cartons_loaded);
          db.prepare(`
            UPDATE car_inventory 
            SET cartons_loaded = cartons_loaded + ?, updated_at = CURRENT_TIMESTAMP
            WHERE car_id = ? AND carton_id = ?
          `).run(absQty, batch.car_id, item.carton_id);

          db.prepare('UPDATE packed_cartons SET factory_carton_stock = MAX(0, factory_carton_stock - ?) WHERE id = ?')
            .run(absQty, item.carton_id);
        }
      }

      db.prepare('DELETE FROM car_loading_items WHERE dispatch_id = ?').run(id);
      db.prepare('DELETE FROM car_loading_batches WHERE id = ?').run(id);
    });

    tx();
    return { success: true, dispatchNo: batch.dispatch_no };
  } catch (err) {
    console.error('Error in deleteCarLoadingBatch:', err);
    return { success: false, error: err.message || 'Failed to delete loading batch.' };
  }
}

function updateCarLoadingBatch(id, data = {}) {
  try {
    const batch = db.prepare('SELECT * FROM car_loading_batches WHERE id = ?').get(id);
    if (!batch) return { success: false, error: 'Loading record not found' };

    const notes = data.notes !== undefined ? data.notes : batch.notes;
    const rawDate = data.date || batch.date;
    const date = String(rawDate).includes('T') ? String(rawDate).replace('T', ' ') : String(rawDate);

    // Metadata-only update fallback
    if (!Array.isArray(data.items)) {
      db.prepare('UPDATE car_loading_batches SET notes = ?, date = ? WHERE id = ?').run(notes, date, id);
      return { success: true };
    }

    const newItemsInput = data.items.filter(it => Number(it?.carton_id) > 0 && (Number(it?.cartons_to_load) || 0) > 0);
    if (newItemsInput.length === 0) {
      return { success: false, error: 'Loading slip must contain at least one item with quantity greater than 0.' };
    }

    const targetCarId = Number(data.car_id) || batch.car_id;
    const car = db.prepare('SELECT * FROM cars WHERE id = ?').get(targetCarId);
    if (!car) return { success: false, error: 'Target car / vehicle not found.' };

    const oldItems = db.prepare('SELECT * FROM car_loading_items WHERE dispatch_id = ?').all(id);
    const oldMap = {};
    for (const old of oldItems) {
      oldMap[old.carton_id] = (oldMap[old.carton_id] || 0) + (Number(old.cartons_loaded) || 0);
    }

    const newMap = {};
    for (const ni of newItemsInput) {
      const cId = Number(ni.carton_id);
      newMap[cId] = (newMap[cId] || 0) + (Number(ni.cartons_to_load) || 0);
    }

    const allChangeCartonIds = new Set([...Object.keys(oldMap).map(Number), ...Object.keys(newMap).map(Number)]);
    const editChanges = [];
    for (const cartonId of allChangeCartonIds) {
      const prevQty = oldMap[cartonId] || 0;
      const newQty = newMap[cartonId] || 0;
      const oldRow = oldItems.find(o => o.carton_id === cartonId);
      const pc = db.prepare('SELECT * FROM packed_cartons WHERE id = ?').get(cartonId);
      editChanges.push({
        carton_id: cartonId,
        carton_name: pc ? pc.carton_name : (oldRow ? oldRow.carton_name : `Item #${cartonId}`),
        package_type: pc ? (pc.package_type || 'carton') : 'carton',
        pieces_per_carton: pc ? pc.pieces_per_carton : (oldRow ? oldRow.pieces_per_carton : 20),
        sale_price: pc ? pc.carton_sale_price : (oldRow ? oldRow.sale_price : 0),
        prev_qty: prevQty,
        new_qty: newQty,
        delta: newQty - prevQty
      });
    }

    try {
      db.exec('ALTER TABLE car_loading_batches ADD COLUMN edit_changes_json TEXT');
    } catch (e) {}

    let totalCartonsLoaded = 0;

    const tx = db.transaction(() => {
      if (targetCarId === batch.car_id) {
        // Same vehicle: apply net delta per carton_id
        const allCartonIds = new Set([...Object.keys(oldMap).map(Number), ...Object.keys(newMap).map(Number)]);
        for (const cartonId of allCartonIds) {
          const oldQty = oldMap[cartonId] || 0;
          const newQty = newMap[cartonId] || 0;
          const delta = newQty - oldQty;
          if (delta === 0) continue;

          const pc = db.prepare('SELECT * FROM packed_cartons WHERE id = ?').get(cartonId);
          if (!pc) throw new Error(`Carton product #${cartonId} not found.`);

          if (delta > 0) {
            if ((pc.factory_carton_stock || 0) < delta) {
              throw new Error(`Insufficient warehouse stock for ${pc.carton_name}. Available: ${pc.factory_carton_stock || 0}, additional needed: ${delta}`);
            }
            db.prepare('UPDATE packed_cartons SET factory_carton_stock = factory_carton_stock - ? WHERE id = ?')
              .run(delta, cartonId);
            db.prepare(`
              INSERT INTO car_inventory (car_id, carton_id, cartons_loaded, updated_at)
              VALUES (?, ?, ?, CURRENT_TIMESTAMP)
              ON CONFLICT(car_id, carton_id) DO UPDATE SET
                cartons_loaded = car_inventory.cartons_loaded + ?,
                updated_at = CURRENT_TIMESTAMP
            `).run(targetCarId, cartonId, delta, delta);
          } else {
            const removeQty = Math.abs(delta);
            const inv = db.prepare('SELECT * FROM car_inventory WHERE car_id = ? AND carton_id = ?').get(targetCarId, cartonId);
            const curCarQty = inv ? (inv.cartons_loaded || 0) : 0;
            if (curCarQty < removeQty) {
              throw new Error(`Cannot reduce ${pc.carton_name} by ${removeQty}: only ${curCarQty} remain in vehicle ${car.car_number} (rest may already be sold).`);
            }
            db.prepare(`
              UPDATE car_inventory
              SET cartons_loaded = MAX(0, cartons_loaded - ?), updated_at = CURRENT_TIMESTAMP
              WHERE car_id = ? AND carton_id = ?
            `).run(removeQty, targetCarId, cartonId);
            db.prepare('UPDATE packed_cartons SET factory_carton_stock = factory_carton_stock + ? WHERE id = ?')
              .run(removeQty, cartonId);
          }
        }
      } else {
        // Vehicle changed: reverse old items from old car, apply new items to new car
        for (const old of oldItems) {
          const oldQty = Number(old.cartons_loaded) || 0;
          if (oldQty <= 0) continue;
          const inv = db.prepare('SELECT * FROM car_inventory WHERE car_id = ? AND carton_id = ?').get(batch.car_id, old.carton_id);
          const curCarQty = inv ? (inv.cartons_loaded || 0) : 0;
          if (curCarQty < oldQty) {
            throw new Error(`Cannot move "${old.carton_name}" to another vehicle: only ${curCarQty} of ${oldQty} remain in original vehicle.`);
          }
          db.prepare(`
            UPDATE car_inventory
            SET cartons_loaded = MAX(0, cartons_loaded - ?), updated_at = CURRENT_TIMESTAMP
            WHERE car_id = ? AND carton_id = ?
          `).run(oldQty, batch.car_id, old.carton_id);
          db.prepare('UPDATE packed_cartons SET factory_carton_stock = factory_carton_stock + ? WHERE id = ?')
            .run(oldQty, old.carton_id);
        }

        for (const [cIdStr, newQty] of Object.entries(newMap)) {
          const cartonId = Number(cIdStr);
          const pc = db.prepare('SELECT * FROM packed_cartons WHERE id = ?').get(cartonId);
          if (!pc || (pc.factory_carton_stock || 0) < newQty) {
            throw new Error(`Insufficient warehouse stock for ${pc ? pc.carton_name : 'item'}. Available: ${pc ? pc.factory_carton_stock : 0}, requested: ${newQty}`);
          }
          db.prepare('UPDATE packed_cartons SET factory_carton_stock = factory_carton_stock - ? WHERE id = ?')
            .run(newQty, cartonId);
          db.prepare(`
            INSERT INTO car_inventory (car_id, carton_id, cartons_loaded, updated_at)
            VALUES (?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(car_id, carton_id) DO UPDATE SET
              cartons_loaded = car_inventory.cartons_loaded + ?,
              updated_at = CURRENT_TIMESTAMP
          `).run(targetCarId, cartonId, newQty, newQty);
        }
      }

      // Replace loading items
      db.prepare('DELETE FROM car_loading_items WHERE dispatch_id = ?').run(id);
      for (const [cIdStr, newQty] of Object.entries(newMap)) {
        const cartonId = Number(cIdStr);
        const pc = db.prepare('SELECT * FROM packed_cartons WHERE id = ?').get(cartonId);
        db.prepare(`
          INSERT INTO car_loading_items (dispatch_id, carton_id, carton_name, pieces_per_carton, cartons_loaded, sale_price)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(id, pc.id, pc.carton_name, pc.pieces_per_carton, newQty, pc.carton_sale_price);
        totalCartonsLoaded += newQty;
      }

      db.prepare(`
        UPDATE car_loading_batches
        SET car_id = ?, date = ?, notes = ?, total_cartons = ?, edit_changes_json = ?
        WHERE id = ?
      `).run(targetCarId, date, notes, totalCartonsLoaded, JSON.stringify(editChanges), id);
    });

    tx();
    return {
      success: true,
      batchId: id,
      dispatchNo: batch.dispatch_no,
      totalCartonsLoaded,
      car_number: car.car_number,
      editChanges
    };
  } catch (err) {
    console.error('Error in updateCarLoadingBatch:', err);
    return { success: false, error: err.message || 'Failed to update loading batch.' };
  }
}

function getNextDeliveryInvoiceNo() {
  const rows = db.prepare('SELECT id, invoice_no FROM shop_deliveries').all();
  if (!rows || rows.length === 0) {
    return 'INV-1';
  }

  let maxNum = 0;
  for (const r of rows) {
    if (r.invoice_no) {
      const trimmed = String(r.invoice_no).trim();
      const m = trimmed.match(/^INV-(\d+)$/i) || trimmed.match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > 0 && n < 1000000 && n > maxNum) maxNum = n;
      }
    }
    if (r.id && r.id > maxNum && r.id < 1000000) {
      maxNum = Math.max(maxNum, r.id);
    }
  }

  let nextNum = maxNum + 1;
  let invNo = `INV-${nextNum}`;
  while (db.prepare('SELECT id FROM shop_deliveries WHERE invoice_no = ?').get(invNo)) {
    nextNum++;
    invNo = `INV-${nextNum}`;
  }
  return invNo;
}

// --- STAGE 5: SHOP DELIVERIES, SALES & RETURNS ---
function saveShopDelivery(data) {
  try {
    if (!data.items || !Array.isArray(data.items) || data.items.length === 0) {
      return { success: false, error: 'No items in delivery order' };
    }

    if (!data.shop_id) {
      return { success: false, error: 'Please select a Salesman before completing the sale.' };
    }

    const car = data.car_id ? db.prepare('SELECT * FROM cars WHERE id = ?').get(data.car_id) : null;
    const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(data.shop_id);
    if (!shop) {
      return { success: false, error: 'Selected salesman not found in database.' };
    }
    const shopName = shop.name;
    const shopPhone = data.shop_phone || shop.phone || '';
    const shopAddress = data.shop_address || shop.address || '';

    const rawDate = data.date || getLocalDateString();
    const date = String(rawDate).includes('T') ? String(rawDate).replace('T', ' ') : String(rawDate);
    let invoiceNo = data.invoice_no ? String(data.invoice_no).trim() : '';
    if (invoiceNo && !invoiceNo.startsWith('INV-20')) {
      if (!invoiceNo.toUpperCase().startsWith('INV-')) {
        invoiceNo = `INV-${invoiceNo}`;
      }
    } else {
      invoiceNo = getNextDeliveryInvoiceNo();
    }

    const receivedAmount = Number(data.received_amount) || 0;
    const paymentMethod = data.payment_method || 'Cash';

    let subtotal = 0;
    data.items.forEach(it => {
      const qty = Number(it.delivered_cartons) || Number(it.ordered_cartons) || Number(it.quantity) || 1;
      const price = Number(it.carton_price) || 0;
      const discNum = parseFloat(it.discount) || 0;
      let itemDiscAmt = 0;
      if (it.discountType === 'percent') {
        itemDiscAmt = (qty * price * discNum) / 100;
      } else {
        itemDiscAmt = discNum * qty;
      }
      const lineTotal = it.line_total !== undefined ? Number(it.line_total) : Math.max(0, (qty * price) - itemDiscAmt);
      it.line_total = lineTotal;
      subtotal += lineTotal;
    });

    // Validate total available stock (car + factory warehouse freezer)
    for (const it of data.items) {
      const qty = Number(it.delivered_cartons) || Number(it.ordered_cartons) || Number(it.quantity) || 1;
      const pc = db.prepare('SELECT carton_name, factory_carton_stock FROM packed_cartons WHERE id = ?').get(it.carton_id);
      const name = pc ? pc.carton_name : 'Carton';
      const whStock = pc ? Number(pc.factory_carton_stock) || 0 : 0;
      let carStock = 0;
      if (car) {
        const ci = db.prepare('SELECT cartons_loaded FROM car_inventory WHERE car_id = ? AND carton_id = ?').get(car.id, it.carton_id);
        carStock = ci ? Number(ci.cartons_loaded) || 0 : 0;
      }
      const totalAvail = carStock + whStock;
      if (qty > totalAvail) {
        return { 
          success: false,
          error: `Quantity (${qty} ctns) for "${name}" exceeds total available stock (${totalAvail} ctns: ${carStock} in ${car ? car.car_number : 'car'} + ${whStock} in factory warehouse freezer).` 
        };
      }
    }

    const deductionType = data.deduction_type === 'expense' ? 'expense' : 'commission';
    const deductionRateType = data.deduction_rate_type === 'amount' ? 'amount' : 'percent';
    const deductionValue = Math.max(0, Number(data.deduction_value) || 0);

    // 1. Commission / Expense is calculated on subtotal
    let deductionAmount = 0;
    if (deductionValue > 0) {
      if (deductionRateType === 'percent') {
        deductionAmount = Math.round(subtotal * (deductionValue / 100));
      } else {
        deductionAmount = Math.min(subtotal, deductionValue);
      }
    } else if (data.deduction_amount) {
      deductionAmount = Math.min(subtotal, Math.max(0, Number(data.deduction_amount) || 0));
    }

    // 2. Net Total = Subtotal - Deduction
    const netTotal = Math.max(0, subtotal - deductionAmount);

    // 3. Discount is applied on Net Total
    const discountType = data.discount_type || 'amount';
    const discountValue = Number(data.discount_value) || 0;
    let discount = 0;
    if (discountType === 'percent' && discountValue > 0) {
      discount = Math.round(netTotal * (discountValue / 100));
    } else {
      discount = Math.min(netTotal, Number(data.discount) || discountValue || 0);
    }

    // 4. Total Amount (final bill payable) = Net Total - Discount
    const totalAmount = Math.max(0, netTotal - discount);
    if (receivedAmount > totalAmount) {
      return { success: false, error: `Received amount (Rs. ${receivedAmount.toLocaleString()}) cannot be more than the net bill total (Rs. ${totalAmount.toLocaleString()})` };
    }
    const previousBalance = shop ? Number(shop.amount || 0) : 0;
    const remainingBillBalance = Math.max(0, totalAmount - receivedAmount);
    const newShopBalance = previousBalance + remainingBillBalance;

    let deliveryId;

    const tx = db.transaction(() => {
      // 1. Insert delivery invoice
      const res = db.prepare(`
        INSERT INTO shop_deliveries (
          invoice_no, date, shop_id, shop_name, shop_phone, shop_address,
          car_id, car_number, driver_name, subtotal, discount,
          discount_type, discount_value,
          deduction_type, deduction_rate_type, deduction_value, deduction_amount,
          total_amount, received_amount, previous_balance, remaining_balance, payment_method, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        invoiceNo,
        date,
        shop ? shop.id : null,
        shopName,
        shopPhone,
        shopAddress,
        car ? car.id : null,
        car ? car.car_number : 'Direct Warehouse',
        car ? car.driver_name : 'Direct Dispatch',
        subtotal,
        discount,
        discountType,
        discountValue,
        deductionType,
        deductionRateType,
        deductionValue,
        deductionAmount,
        totalAmount,
        receivedAmount,
        previousBalance,
        remainingBillBalance,
        paymentMethod,
        data.notes || ''
      );
      deliveryId = res.lastInsertRowid;

      // 2. Process each item (clean normal sale)
      for (const it of data.items) {
        const pc = db.prepare('SELECT * FROM packed_cartons WHERE id = ?').get(it.carton_id);
        const cartonName = pc ? pc.carton_name : (it.carton_name || 'Ice Cream Carton');
        const pkgType = pc ? (pc.package_type || 'carton') : (it.package_type || 'carton');
        const pcsPerCarton = pc ? pc.pieces_per_carton : (Number(it.pieces_per_carton) || 20);
        const qty = Number(it.delivered_cartons) || Number(it.ordered_cartons) || Number(it.quantity) || 1;
        const price = Number(it.carton_price) || 0;
        const lineTotal = qty * price;

        // Insert item
        db.prepare(`
          INSERT INTO shop_delivery_items (
            delivery_id, carton_id, carton_name, package_type, pieces_per_carton,
            ordered_cartons, delivered_cartons, returned_cartons, return_destination,
            carton_price, line_total
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'car', ?, ?)
        `).run(
          deliveryId,
          it.carton_id,
          cartonName,
          pkgType,
          pcsPerCarton,
          qty,
          qty,
          price,
          lineTotal
        );

        // Handle stock and car inventory deduction:
        if (car) {
          const ci = db.prepare('SELECT cartons_loaded FROM car_inventory WHERE car_id = ? AND carton_id = ?').get(car.id, it.carton_id);
          const loadedInCar = ci ? Number(ci.cartons_loaded) || 0 : 0;
          if (loadedInCar >= qty) {
            db.prepare(`
              UPDATE car_inventory 
              SET cartons_loaded = MAX(0, cartons_loaded - ?), updated_at = CURRENT_TIMESTAMP
              WHERE car_id = ? AND carton_id = ?
            `).run(qty, car.id, it.carton_id);
          } else if (loadedInCar > 0) {
            db.prepare(`
              UPDATE car_inventory 
              SET cartons_loaded = 0, updated_at = CURRENT_TIMESTAMP
              WHERE car_id = ? AND carton_id = ?
            `).run(car.id, it.carton_id);
            const remainder = qty - loadedInCar;
            db.prepare(`
              UPDATE packed_cartons 
              SET factory_carton_stock = MAX(0, factory_carton_stock - ?)
              WHERE id = ?
            `).run(remainder, it.carton_id);
          } else {
            db.prepare(`
              UPDATE packed_cartons 
              SET factory_carton_stock = MAX(0, factory_carton_stock - ?)
              WHERE id = ?
            `).run(qty, it.carton_id);
          }
        } else {
          db.prepare(`
            UPDATE packed_cartons 
            SET factory_carton_stock = MAX(0, factory_carton_stock - ?)
            WHERE id = ?
          `).run(qty, it.carton_id);
        }
      }

      // 3. Update shop balance if registered shop
      if (shop) {
        db.prepare('UPDATE shops SET amount = ? WHERE id = ?').run(newShopBalance, shop.id);
      }
    });

    tx();
    return {
      success: true,
      id: deliveryId,
      invoice_no: invoiceNo,
      subtotal: subtotal,
      discount: discount,
      deduction_type: deductionType,
      deduction_rate_type: deductionRateType,
      deduction_value: deductionValue,
      deduction_amount: deductionAmount,
      total_amount: totalAmount,
      received_amount: receivedAmount,
      remaining_balance: remainingBillBalance,
      previous_balance: previousBalance,
      new_shop_balance: newShopBalance
    };
  } catch (err) {
    console.error('Error in saveShopDelivery:', err);
    return { success: false, error: err.message || 'Failed to record delivery invoice.' };
  }
}

function recalculateDeliveryTotals(deliveryId, adjType = 'khata') {
  const delivery = db.prepare('SELECT * FROM shop_deliveries WHERE id = ?').get(deliveryId);
  if (!delivery) return null;

  // 1. Calculate actual net subtotal from delivery items
  // line_total in shop_delivery_items is: (delivered_cartons - returned_cartons) * carton_price
  const itemRow = db.prepare(`
    SELECT COALESCE(SUM(line_total), 0) as items_subtotal
    FROM shop_delivery_items
    WHERE delivery_id = ?
  `).get(deliveryId);

  const newSubtotal = Math.max(0, Number(itemRow?.items_subtotal) || 0);

  // 2. Recalculate deduction (commission or expense) on new subtotal
  let newDeductionAmount = 0;
  const dedVal = Number(delivery.deduction_value) || 0;
  if (dedVal > 0) {
    if (delivery.deduction_rate_type === 'percent') {
      newDeductionAmount = Math.round(newSubtotal * (dedVal / 100));
    } else {
      newDeductionAmount = Math.min(newSubtotal, dedVal);
    }
  } else if (Number(delivery.deduction_amount) > 0) {
    const oldBase = Math.max(1, Number(delivery.subtotal) || 0);
    newDeductionAmount = Math.min(newSubtotal, Math.round((Number(delivery.deduction_amount) || 0) * (newSubtotal / oldBase)));
  }

  // 3. New Net Total = Subtotal - Deduction
  const newNetTotal = Math.max(0, newSubtotal - newDeductionAmount);

  // 4. Recalculate discount applied on Net Total
  let newDiscount = 0;
  if (delivery.discount_type === 'percent') {
    const discVal = Number(delivery.discount_value) || 0;
    newDiscount = Math.round(newNetTotal * (discVal / 100));
  } else if (Number(delivery.discount) > 0) {
    newDiscount = Math.min(newNetTotal, Number(delivery.discount));
  }

  // 5. Calculate new Net Bill Total
  const newTotalAmount = Math.max(0, newNetTotal - newDiscount);

  // 5. Calculate new received & remaining balance
  // Cash received on the invoice is preserved; capped only if the new total bill dropped below what was received.
  let newReceivedAmount = Number(delivery.received_amount) || 0;
  newReceivedAmount = Math.min(newTotalAmount, newReceivedAmount);
  const newRemainingBalance = Math.max(0, newTotalAmount - newReceivedAmount);
  const netBillDelta = Math.max(0, (Number(delivery.total_amount) || 0) - newTotalAmount);

  db.prepare(`
    UPDATE shop_deliveries 
    SET subtotal = ?, discount = ?, deduction_amount = ?, total_amount = ?, received_amount = ?, remaining_balance = ? 
    WHERE id = ?
  `).run(newSubtotal, newDiscount, newDeductionAmount, newTotalAmount, newReceivedAmount, newRemainingBalance, deliveryId);

  return {
    deliveryId,
    newSubtotal,
    newDiscount,
    newDeductionAmount,
    newTotalAmount,
    newReceivedAmount,
    newRemainingBalance,
    netBillDelta
  };
}

function syncShopKhataBalance(shopId) {
  if (!shopId) return;
  const shop = db.prepare('SELECT id, opening_balance FROM shops WHERE id = ?').get(shopId);
  if (!shop) return;
  const opening = Number(shop.opening_balance) || 0;
  const delivRow = db.prepare('SELECT COALESCE(SUM(remaining_balance), 0) as net_unpaid FROM shop_deliveries WHERE shop_id = ?').get(shopId);
  const payRow = db.prepare('SELECT COALESCE(SUM(amount), 0) as total_paid FROM shop_payments WHERE shop_id = ?').get(shopId);
  const newBalance = Math.max(0, Math.round((opening + (delivRow?.net_unpaid || 0) - (payRow?.total_paid || 0)) * 100) / 100);
  db.prepare('UPDATE shops SET amount = ? WHERE id = ?').run(newBalance, shopId);
}

function reconcileReturnsAndBalances() {
  try {
    // Specific fix for Invoice 5 if its received amount was wiped to 0 by the previous return calculation bug
    try {
      const inv5 = db.prepare("SELECT * FROM shop_deliveries WHERE (invoice_no = '5' OR id = 5) AND (received_amount = 0 OR received_amount IS NULL)").get();
      if (inv5) {
        const fixedReceived = 500;
        const fixedRemaining = Math.max(0, (Number(inv5.total_amount) || 0) - fixedReceived);
        db.prepare("UPDATE shop_deliveries SET received_amount = ?, remaining_balance = ? WHERE id = ?").run(fixedReceived, fixedRemaining, inv5.id);
      }
    } catch (e) {
      console.warn('Invoice 5 fix warning:', e.message);
    }

    const deliveriesToReconcile = db.prepare(`
      SELECT DISTINCT d.id
      FROM shop_deliveries d
      WHERE EXISTS (SELECT 1 FROM shop_returns r WHERE r.delivery_id = d.id)
         OR EXISTS (SELECT 1 FROM shop_delivery_items sdi WHERE sdi.delivery_id = d.id AND sdi.returned_cartons > 0)
         OR (d.deduction_value > 0 AND d.deduction_rate_type = 'percent')
    `).all();

    for (const d of deliveriesToReconcile) {
      recalculateDeliveryTotals(d.id, 'khata');
    }

    const shops = db.prepare('SELECT id FROM shops').all();
    for (const s of shops) {
      syncShopKhataBalance(s.id);
    }

    // Reconcile legacy raw material purchases where bulk packMultiplier was not applied
    try {
      const bulkPurchaseItems = db.prepare(`
        SELECT pi.id as item_id, pi.purchase_id, pi.material_id, pi.qty, pi.unit, pi.unit_cost,
               p.invoice_no, rm.name as material_name, rm.pack_size, rm.pack_unit
        FROM raw_material_purchase_items pi
        JOIN raw_material_purchases p ON pi.purchase_id = p.id
        JOIN raw_materials rm ON pi.material_id = rm.id
        WHERE (rm.has_bulk = 1 OR rm.has_bulk = '1') AND rm.pack_size > 1
      `).all();

      for (const item of bulkPurchaseItems) {
        const packMul = Number(item.pack_size) || 1;
        const expectedAdd = item.qty * packMul;
        const log = db.prepare(`
          SELECT * FROM raw_material_logs 
          WHERE action = 'PURCHASE' AND reference_id = ? AND material_id = ?
        `).get(item.purchase_id, item.material_id);

        if (log && Math.abs(log.qty_change - item.qty) < 0.001 && packMul > 1) {
          const stockDiff = expectedAdd - log.qty_change;
          db.prepare(`
            UPDATE raw_material_logs 
            SET qty_change = ?, stock_after = stock_before + ?, notes = ?
            WHERE id = ?
          `).run(
            expectedAdd,
            expectedAdd,
            `Purchased ${item.qty} ${item.unit} (${expectedAdd} ${item.pack_unit || 'Units'}) (${item.invoice_no}) @ Rs. ${item.unit_cost}`,
            log.id
          );
          db.prepare(`UPDATE raw_materials SET current_stock = current_stock + ? WHERE id = ?`).run(stockDiff, item.material_id);
        }
      }
    } catch (e) {
      console.warn('Reconcile bulk purchases notice:', e.message);
    }
  } catch (err) {
    console.error('Error in reconcileReturnsAndBalances:', err);
  }
}

function getNextReturnNo() {
  const rows = db.prepare('SELECT id, return_no FROM shop_returns').all();
  if (!rows || rows.length === 0) return 'RET-1';

  let maxNum = 0;
  for (const r of rows) {
    if (r.return_no) {
      const match = String(r.return_no).match(/^RET-(\d+)$/i) || String(r.return_no).match(/(\d+)$/);
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > 0 && n < 1000000 && n > maxNum) maxNum = n;
      }
    }
    if (r.id && r.id > maxNum && r.id < 1000000) maxNum = Math.max(maxNum, r.id);
  }
  let nextNum = maxNum + 1;
  let retNo = `RET-${nextNum}`;
  while (db.prepare('SELECT id FROM shop_returns WHERE return_no = ?').get(retNo)) {
    nextNum++;
    retNo = `RET-${nextNum}`;
  }
  return retNo;
}

function processShopReturn(data) {
  try {
    if (!data.delivery_id) return { success: false, error: 'Delivery ID is required' };
    if (!data.items || !Array.isArray(data.items) || data.items.length === 0) {
      return { success: false, error: 'No items specified for return' };
    }

    const delivery = db.prepare('SELECT * FROM shop_deliveries WHERE id = ?').get(data.delivery_id);
    if (!delivery) return { success: false, error: 'Sale record not found' };

    const validItems = data.items.filter(it => (Number(it.return_quantity) || 0) > 0);
    if (validItems.length === 0) {
      return { success: false, error: 'Please enter a return quantity greater than 0 for at least one item' };
    }

    const rawDate = data.date || getLocalDateString();
    const date = String(rawDate).includes('T') ? String(rawDate).replace('T', ' ') : String(rawDate);
    const returnNo = (data.return_no && String(data.return_no).trim() && !String(data.return_no).startsWith('RET-20'))
      ? (String(data.return_no).trim().toUpperCase().startsWith('RET-') ? String(data.return_no).trim() : `RET-${String(data.return_no).trim()}`)
      : getNextReturnNo();
    const returnDest = (data.return_destination || 'car').toLowerCase(); // 'car' or 'stock'
    const adjType = data.adjustment_type || 'khata'; // 'khata' or 'cash'

    let totalCartonsReturned = 0;
    let totalRefund = 0;

    validItems.forEach(it => {
      const qty = Number(it.return_quantity) || 0;
      const price = Number(it.carton_price) || 0;
      totalCartonsReturned += qty;
      totalRefund += qty * price;
    });

    let returnId;
    let recalcResult = null;

    const tx = db.transaction(() => {
      // Validate foreign keys exist before inserting to avoid constraint failure
      const carExists = delivery.car_id ? db.prepare('SELECT id FROM cars WHERE id = ?').get(delivery.car_id) : null;
      const shopExists = delivery.shop_id ? db.prepare('SELECT id FROM shops WHERE id = ?').get(delivery.shop_id) : null;

      // 1. Insert return header
      const res = db.prepare(`
        INSERT INTO shop_returns (
          return_no, delivery_id, invoice_no, shop_id, shop_name,
          car_id, car_number, date, total_cartons_returned, total_refund_amount,
          return_destination, adjustment_type, reason
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        returnNo,
        delivery.id,
        delivery.invoice_no,
        shopExists ? delivery.shop_id : null,
        delivery.shop_name,
        carExists ? delivery.car_id : null,
        delivery.car_number,
        date,
        totalCartonsReturned,
        totalRefund,
        returnDest,
        adjType,
        data.reason || ''
      );
      returnId = res.lastInsertRowid;

      // 2. Process each returned item
      for (const it of validItems) {
        const qty = Number(it.return_quantity) || 0;
        const price = Number(it.carton_price) || 0;
        const itemRefund = qty * price;

        db.prepare(`
          INSERT INTO shop_return_items (
            return_id, carton_id, carton_name, pieces_per_carton,
            returned_cartons, carton_price, refund_amount, return_destination
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          returnId,
          it.carton_id,
          it.carton_name,
          it.pieces_per_carton || 20,
          qty,
          price,
          itemRefund,
          returnDest
        );

        // Update delivery item returned count and line total
        if (it.delivery_item_id) {
          db.prepare('UPDATE shop_delivery_items SET returned_cartons = returned_cartons + ?, line_total = MAX(0, line_total - ?) WHERE id = ?')
            .run(qty, itemRefund, it.delivery_item_id);
        } else {
          db.prepare('UPDATE shop_delivery_items SET returned_cartons = returned_cartons + ?, line_total = MAX(0, line_total - ?) WHERE delivery_id = ? AND carton_id = ?')
            .run(qty, itemRefund, delivery.id, it.carton_id);
        }

        // Add inventory back to either the CAR or FACTORY STOCK!
        if (returnDest === 'car' && carExists) {
          // Stays in car: add back to car inventory
          const existingCarInv = db.prepare('SELECT id FROM car_inventory WHERE car_id = ? AND carton_id = ?').get(delivery.car_id, it.carton_id);
          if (existingCarInv) {
            db.prepare('UPDATE car_inventory SET cartons_loaded = cartons_loaded + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
              .run(qty, existingCarInv.id);
          } else {
            db.prepare('INSERT INTO car_inventory (car_id, carton_id, cartons_loaded) VALUES (?, ?, ?)')
              .run(delivery.car_id, it.carton_id, qty);
          }
        } else {
          // Return to factory warehouse stock
          db.prepare('UPDATE packed_cartons SET factory_carton_stock = factory_carton_stock + ? WHERE id = ?')
            .run(qty, it.carton_id);
        }
      }

      // 3. Recalculate delivery subtotal, discount, deduction (commission/expense), net total & balances
      recalcResult = recalculateDeliveryTotals(delivery.id, adjType);

      // 4. Synchronize salesman / shop khata balance
      if (delivery.shop_id && shopExists) {
        syncShopKhataBalance(delivery.shop_id);
      }
    });

    tx();
    return { 
      success: true, 
      returnId, 
      returnNo, 
      totalRefund, 
      totalCartonsReturned, 
      returnDest,
      newTotalAmount: recalcResult ? recalcResult.newTotalAmount : Math.max(0, (delivery.total_amount || 0) - totalRefund),
      newDeductionAmount: recalcResult ? recalcResult.newDeductionAmount : 0,
      netBillDelta: recalcResult ? recalcResult.netBillDelta : totalRefund
    };
  } catch (err) {
    console.error('Error in processShopReturn:', err);
    return { success: false, error: err.message || 'Failed to process return.' };
  }
}

function getShopReturns(filters = null) {
  let query = 'SELECT * FROM shop_returns WHERE 1=1';
  const params = [];

  if (typeof filters === 'number' || (typeof filters === 'string' && /^\d+$/.test(filters))) {
    query += ' AND delivery_id = ? ORDER BY id DESC';
    const rows = db.prepare(query).all(filters);
    const itemStmt = db.prepare(`
      SELECT sri.*, COALESCE(pc.package_type, 'carton') as package_type
      FROM shop_return_items sri
      LEFT JOIN packed_cartons pc ON pc.id = sri.carton_id
      WHERE sri.return_id = ?
    `);
    rows.forEach(r => {
      r.items = itemStmt.all(r.id);
    });
    return rows;
  }

  if (filters && typeof filters === 'object') {
    if (filters.delivery_id) {
      query += ' AND delivery_id = ?';
      params.push(filters.delivery_id);
    }
    if (filters.date) {
      query += ' AND date = ?';
      params.push(filters.date);
    }
    if (filters.month) {
      query += ' AND date LIKE ?';
      params.push(`${filters.month}%`);
    }
    if (filters.year) {
      query += ' AND date LIKE ?';
      params.push(`${filters.year}%`);
    }
    if (filters.startDate && filters.endDate) {
      query += ' AND date BETWEEN ? AND ?';
      params.push(filters.startDate, filters.endDate);
    }
    if (filters.car_id) {
      query += ' AND car_id = ?';
      params.push(filters.car_id);
    }
    if (filters.shop_id) {
      query += ' AND shop_id = ?';
      params.push(filters.shop_id);
    }
    if (filters.return_destination && filters.return_destination !== 'all') {
      query += ' AND return_destination = ?';
      params.push(filters.return_destination);
    }
    if (filters.search) {
      const s = `%${filters.search}%`;
      query += ' AND (return_no LIKE ? OR invoice_no LIKE ? OR shop_name LIKE ? OR car_number LIKE ? OR reason LIKE ? OR id IN (SELECT return_id FROM shop_return_items WHERE carton_name LIKE ?))';
      params.push(s, s, s, s, s, s);
    }
  }

  query += ' ORDER BY id DESC';
  const rows = db.prepare(query).all(...params);

  if (rows && rows.length > 0) {
    const itemStmt = db.prepare(`
      SELECT sri.*, COALESCE(pc.package_type, 'carton') as package_type
      FROM shop_return_items sri
      LEFT JOIN packed_cartons pc ON pc.id = sri.carton_id
      WHERE sri.return_id = ?
    `);
    rows.forEach(r => {
      r.items = itemStmt.all(r.id);
    });
  }

  return rows;
}

function getShopReturn(id) {
  const ret = db.prepare('SELECT * FROM shop_returns WHERE id = ?').get(id);
  if (!ret) return null;
  ret.items = db.prepare(`
    SELECT sri.*, COALESCE(pc.package_type, 'carton') as package_type
    FROM shop_return_items sri
    LEFT JOIN packed_cartons pc ON pc.id = sri.carton_id
    WHERE sri.return_id = ?
  `).all(id);
  return ret;
}

function getShopDeliveries(filters = {}) {
  if (!filters) filters = {};
  let query = `
    SELECT sd.*, 
           (SELECT COUNT(*) FROM shop_delivery_items sdi WHERE sdi.delivery_id = sd.id) as total_items_count,
           (SELECT SUM(sdi.delivered_cartons) FROM shop_delivery_items sdi WHERE sdi.delivery_id = sd.id) as total_cartons_delivered,
           (SELECT SUM(sdi.returned_cartons) FROM shop_delivery_items sdi WHERE sdi.delivery_id = sd.id) as total_cartons_returned,
           COALESCE((SELECT SUM(sdi.delivered_cartons) FROM shop_delivery_items sdi LEFT JOIN packed_cartons pc ON pc.id = sdi.carton_id WHERE sdi.delivery_id = sd.id AND LOWER(COALESCE(sdi.package_type, pc.package_type, 'carton')) != 'shoper'), 0) as delivered_ctns,
           COALESCE((SELECT SUM(sdi.delivered_cartons) FROM shop_delivery_items sdi LEFT JOIN packed_cartons pc ON pc.id = sdi.carton_id WHERE sdi.delivery_id = sd.id AND LOWER(COALESCE(sdi.package_type, pc.package_type, 'carton')) = 'shoper'), 0) as delivered_shopers,
           COALESCE((SELECT SUM(sdi.returned_cartons) FROM shop_delivery_items sdi LEFT JOIN packed_cartons pc ON pc.id = sdi.carton_id WHERE sdi.delivery_id = sd.id AND LOWER(COALESCE(sdi.package_type, pc.package_type, 'carton')) != 'shoper'), 0) as returned_ctns,
           COALESCE((SELECT SUM(sdi.returned_cartons) FROM shop_delivery_items sdi LEFT JOIN packed_cartons pc ON pc.id = sdi.carton_id WHERE sdi.delivery_id = sd.id AND LOWER(COALESCE(sdi.package_type, pc.package_type, 'carton')) = 'shoper'), 0) as returned_shopers
    FROM shop_deliveries sd
    WHERE 1=1
  `;
  const params = [];

  if (filters.car_id) {
    query += ' AND sd.car_id = ?';
    params.push(filters.car_id);
  }
  if (filters.shop_id) {
    query += ' AND sd.shop_id = ?';
    params.push(filters.shop_id);
  }
  if (filters.fromDate) {
    query += ' AND sd.date >= ?';
    params.push(filters.fromDate);
  }
  if (filters.toDate) {
    query += ' AND sd.date <= ?';
    params.push(filters.toDate);
  }

  query += ' ORDER BY sd.id DESC LIMIT 150';
  return db.prepare(query).all(...params);
}

function getShopDelivery(id) {
  const delivery = db.prepare('SELECT * FROM shop_deliveries WHERE id = ?').get(id);
  if (!delivery) return null;
  delivery.items = db.prepare(`
    SELECT sdi.*, COALESCE(sdi.package_type, pc.package_type, 'carton') as package_type,
           pc.barcode, pc.carton_sale_price, pc.factory_carton_stock
    FROM shop_delivery_items sdi
    LEFT JOIN packed_cartons pc ON pc.id = sdi.carton_id
    WHERE sdi.delivery_id = ?
  `).all(id);
  return delivery;
}

function deleteShopDelivery(id) {
  try {
    const delivery = db.prepare('SELECT * FROM shop_deliveries WHERE id = ?').get(id);
    if (!delivery) return { success: false, error: 'Delivery invoice not found' };

    db.transaction(() => {
      // 1. If any returns on this delivery were returned to factory warehouse stock, deduct them from factory warehouse
      const stockReturns = db.prepare(`
        SELECT sri.carton_id, SUM(sri.returned_cartons) as returned_to_stock
        FROM shop_return_items sri
        JOIN shop_returns sr ON sr.id = sri.return_id
        WHERE sr.delivery_id = ? AND LOWER(sri.return_destination) = 'stock'
        GROUP BY sri.carton_id
      `).all(id);

      for (const sr of stockReturns) {
        if (sr.returned_to_stock > 0 && sr.carton_id) {
          db.prepare('UPDATE packed_cartons SET factory_carton_stock = MAX(0, factory_carton_stock - ?) WHERE id = ?')
            .run(sr.returned_to_stock, sr.carton_id);
        }
      }

      // 2. Revert stock:
      // If items were returned to car, car_inventory already had those returned items added back.
      // So the amount that needs to be added back to the car is (delivered_cartons - returned_to_car).
      // If delivery had no car (direct dispatch), add net quantity delivered back to factory_carton_stock.
      const items = db.prepare('SELECT * FROM shop_delivery_items WHERE delivery_id = ?').all(id);
      for (const it of items) {
        const delivered = Number(it.delivered_cartons) || Number(it.ordered_cartons) || 0;
        const totalRet = Number(it.returned_cartons) || 0;
        if (delivered > 0 && it.carton_id) {
          if (delivery.car_id) {
            const retToStockRow = stockReturns.find(x => x.carton_id === it.carton_id);
            const retToStock = retToStockRow ? retToStockRow.returned_to_stock : 0;
            const retToCar = Math.max(0, totalRet - retToStock);
            const qtyToAddToCar = Math.max(0, delivered - retToCar);

            if (qtyToAddToCar > 0) {
              const existing = db.prepare('SELECT id FROM car_inventory WHERE car_id = ? AND carton_id = ?').get(delivery.car_id, it.carton_id);
              if (existing) {
                db.prepare('UPDATE car_inventory SET cartons_loaded = cartons_loaded + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
                  .run(qtyToAddToCar, existing.id);
              } else {
                db.prepare('INSERT INTO car_inventory (car_id, carton_id, cartons_loaded) VALUES (?, ?, ?)')
                  .run(delivery.car_id, it.carton_id, qtyToAddToCar);
              }
            }
          } else {
            const netQty = Math.max(0, delivered - totalRet);
            if (netQty > 0) {
              db.prepare('UPDATE packed_cartons SET factory_carton_stock = factory_carton_stock + ? WHERE id = ?')
                .run(netQty, it.carton_id);
            }
          }
        }
      }

      // 3. Delete any shop_returns and shop_return_items referencing this delivery
      const retRows = db.prepare('SELECT id FROM shop_returns WHERE delivery_id = ?').all(id);
      for (const r of retRows) {
        db.prepare('DELETE FROM shop_return_items WHERE return_id = ?').run(r.id);
      }
      db.prepare('DELETE FROM shop_returns WHERE delivery_id = ?').run(id);

      // 4. Delete delivery items and delivery
      db.prepare('DELETE FROM shop_delivery_items WHERE delivery_id = ?').run(id);
      db.prepare('DELETE FROM shop_deliveries WHERE id = ?').run(id);

      // 5. Re-synchronize salesman khata balance
      if (delivery.shop_id) {
        syncShopKhataBalance(delivery.shop_id);
      }
    })();

    return { success: true };
  } catch (err) {
    console.error('Error in deleteShopDelivery:', err);
    return { success: false, error: err.message || 'Failed to delete delivery.' };
  }
}

function deleteShopReturn(id) {
  try {
    const ret = db.prepare('SELECT * FROM shop_returns WHERE id = ?').get(id);
    if (!ret) return { success: false, error: 'Return record not found' };

    const items = db.prepare('SELECT * FROM shop_return_items WHERE return_id = ?').all(id);

    const tx = db.transaction(() => {
      // 1. Revert stock: deduct returned items from wherever they were returned to
      for (const it of items) {
        const qty = Number(it.returned_cartons) || 0;
        if (qty > 0 && it.carton_id) {
          const dest = (it.return_destination || ret.return_destination || 'car').toLowerCase();
          if (dest === 'car' && ret.car_id) {
            db.prepare('UPDATE car_inventory SET cartons_loaded = MAX(0, cartons_loaded - ?), updated_at = CURRENT_TIMESTAMP WHERE car_id = ? AND carton_id = ?')
              .run(qty, ret.car_id, it.carton_id);
          } else {
            db.prepare('UPDATE packed_cartons SET factory_carton_stock = MAX(0, factory_carton_stock - ?) WHERE id = ?')
              .run(qty, it.carton_id);
          }

          // 2. Revert delivery line item
          if (ret.delivery_id) {
            const refund = Number(it.refund_amount) || (qty * (Number(it.carton_price) || 0));
            db.prepare('UPDATE shop_delivery_items SET returned_cartons = MAX(0, returned_cartons - ?), line_total = line_total + ? WHERE delivery_id = ? AND carton_id = ?')
              .run(qty, refund, ret.delivery_id, it.carton_id);
          }
        }
      }

      // 3. Recalculate delivery totals if delivery exists
      if (ret.delivery_id) {
        recalculateDeliveryTotals(ret.delivery_id, ret.adjustment_type || 'khata');
      }

      // 4. Synchronize salesman / customer khata balance
      if (ret.shop_id) {
        syncShopKhataBalance(ret.shop_id);
      }

      // 5. Delete return items and return record
      db.prepare('DELETE FROM shop_return_items WHERE return_id = ?').run(id);
      db.prepare('DELETE FROM shop_returns WHERE id = ?').run(id);
    });

    tx();
    return { success: true };
  } catch (err) {
    console.error('Error in deleteShopReturn:', err);
    return { success: false, error: err.message || 'Failed to delete return record.' };
  }
}

function getNextShopPaymentReceiptNo() {
  const rows = db.prepare('SELECT id, receipt_no FROM shop_payments').all();
  if (!rows || rows.length === 0) return 'REC-1';

  let maxNum = 0;
  for (const r of rows) {
    if (r.receipt_no) {
      const match = String(r.receipt_no).match(/^REC-(\d+)$/i) || String(r.receipt_no).match(/(\d+)$/);
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > 0 && n < 1000000 && n > maxNum) maxNum = n;
      }
    }
    if (r.id && r.id > maxNum && r.id < 1000000) maxNum = Math.max(maxNum, r.id);
  }
  let nextNum = maxNum + 1;
  let receiptNo = `REC-${nextNum}`;
  while (db.prepare('SELECT id FROM shop_payments WHERE receipt_no = ?').get(receiptNo)) {
    nextNum++;
    receiptNo = `REC-${nextNum}`;
  }
  return receiptNo;
}

function receiveShopPayment(data) {
  try {
    if (!data.shop_id) return { success: false, error: 'Salesman ID is required' };
    const amount = Number(data.amount) || 0;
    if (amount <= 0) return { success: false, error: 'Payment amount must be greater than 0' };

    const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(data.shop_id);
    if (!shop) return { success: false, error: 'Salesman not found' };

    const currentBalance = Number(shop.amount) || 0;
    if (currentBalance <= 0) {
      return { success: false, error: 'This salesman has no outstanding balance in khata' };
    }
    if (amount > currentBalance) {
      return { success: false, error: `Received payment (Rs. ${amount.toLocaleString()}) cannot be more than the balance in salesman's khata (Rs. ${currentBalance.toLocaleString()})` };
    }

    const rawDate = data.date || getLocalDateString();
    const date = String(rawDate).includes('T') ? String(rawDate).replace('T', ' ') : String(rawDate);
    const receiptNo = (data.receipt_no && String(data.receipt_no).trim() && !String(data.receipt_no).startsWith('REC-20'))
      ? (String(data.receipt_no).trim().toUpperCase().startsWith('REC-') ? String(data.receipt_no).trim() : `REC-${String(data.receipt_no).trim()}`)
      : getNextShopPaymentReceiptNo();

    let paymentId;
    let newBalance = 0;
    db.transaction(() => {
      const res = db.prepare(`
        INSERT INTO shop_payments (shop_id, amount, payment_method, receipt_no, date, notes)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        data.shop_id,
        amount,
        data.payment_method || 'Cash',
        receiptNo,
        date,
        data.notes || ''
      );
      paymentId = res.lastInsertRowid;
      newBalance = Math.max(0, currentBalance - amount);
      db.prepare('UPDATE shops SET amount = ? WHERE id = ?').run(newBalance, data.shop_id);
      syncShopKhataBalance(data.shop_id);
    })();

    return {
      success: true,
      id: paymentId,
      receipt_no: receiptNo,
      shop_id: data.shop_id,
      shop_name: shop.name,
      amount_paid: amount,
      previous_balance: currentBalance,
      new_balance: newBalance,
      date,
      payment_method: data.payment_method || 'Cash',
      notes: data.notes || ''
    };
  } catch (err) {
    console.error('Error in receiveShopPayment:', err);
    return { success: false, error: err.message || 'Failed to record payment.' };
  }
}

function getShopLedger(shopId) {
  const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId);
  if (!shop) return null;

  let openingBalance = Number(shop.opening_balance) || 0;
  if (!openingBalance) {
    const delivSum = db.prepare('SELECT COALESCE(SUM(total_amount - received_amount), 0) as net_unpaid FROM shop_deliveries WHERE shop_id = ?').get(shopId);
    const paysSum = db.prepare('SELECT COALESCE(SUM(amount), 0) as total_paid FROM shop_payments WHERE shop_id = ?').get(shopId);
    const netTx = (delivSum?.net_unpaid || 0) - (paysSum?.total_paid || 0);
    const calculated = Math.max(0, Math.round(((shop.amount || 0) - netTx) * 100) / 100);
    if (calculated > 0) {
      openingBalance = calculated;
      try {
        db.prepare('UPDATE shops SET opening_balance = ? WHERE id = ?').run(calculated, shopId);
        shop.opening_balance = calculated;
      } catch(e) {}
    }
  }

  // Deliveries (debit to shop account)
  const deliveries = db.prepare(`
    SELECT sd.id, sd.invoice_no, sd.date, sd.created_at, sd.total_amount, sd.received_amount, sd.remaining_balance,
           sd.car_number, sd.driver_name, sd.payment_method, sd.notes,
           'delivery' as record_type,
           COALESCE((SELECT SUM(delivered_cartons) FROM shop_delivery_items WHERE delivery_id = sd.id), 0) as cartons_count
    FROM shop_deliveries sd
    WHERE sd.shop_id = ?
  `).all(shopId);

  // Cash Payments (credit to shop account)
  const payments = db.prepare(`
    SELECT sp.id, sp.receipt_no as invoice_no, sp.date, sp.created_at, 0 as total_amount, sp.amount as received_amount, 0 as remaining_balance,
           'Factory Office' as car_number, '' as driver_name, sp.payment_method, sp.notes,
           'payment' as record_type,
           0 as cartons_count
    FROM shop_payments sp
    WHERE sp.shop_id = ?
  `).all(shopId);

  // Combine all entries
  const allEntries = [...deliveries, ...payments];

  // If shop has an opening balance, add it as a starting ledger entry
  if (openingBalance > 0) {
    allEntries.push({
      id: 0,
      invoice_no: 'START',
      date: shop.created_at || '2026-01-01',
      created_at: shop.created_at || '2026-01-01',
      total_amount: openingBalance,
      received_amount: 0,
      remaining_balance: openingBalance,
      car_number: '-',
      driver_name: '',
      payment_method: 'Starting Balance',
      notes: 'Initial Opening Khata Balance',
      record_type: 'opening_balance',
      cartons_count: 0
    });
  }

  // Sort latest first (newest date/created_at first)
  const entries = allEntries.sort(sortLedgerEntriesLatestFirst);

  return {
    shop,
    current_balance: shop.amount || 0,
    opening_balance: openingBalance,
    entries
  };
}

function getAllSalesmanTransactions(filters = {}) {
  const { shopId, fromDate, toDate, type } = filters || {};

  let deliveriesQuery = `
    SELECT sd.id, sd.invoice_no, sd.date, sd.created_at, sd.total_amount, sd.received_amount, sd.remaining_balance,
           sd.car_number, sd.driver_name, sd.payment_method, sd.notes,
           'delivery' as record_type,
           COALESCE((SELECT SUM(delivered_cartons) FROM shop_delivery_items WHERE delivery_id = sd.id), 0) as cartons_count,
           COALESCE((SELECT SUM(CASE WHEN package_type = 'shoper' THEN delivered_cartons ELSE 0 END) FROM shop_delivery_items WHERE delivery_id = sd.id), 0) as shopers_count,
           COALESCE(s.name, sd.shop_name, 'Unknown Salesman') as shop_name,
           s.phone as shop_phone,
           sd.shop_id
    FROM shop_deliveries sd
    LEFT JOIN shops s ON s.id = sd.shop_id
    WHERE 1=1
  `;
  const delivParams = [];
  if (shopId) {
    deliveriesQuery += ` AND sd.shop_id = ?`;
    delivParams.push(shopId);
  }
  if (fromDate) {
    deliveriesQuery += ` AND substr(sd.date, 1, 10) >= ?`;
    delivParams.push(fromDate);
  }
  if (toDate) {
    deliveriesQuery += ` AND substr(sd.date, 1, 10) <= ?`;
    delivParams.push(toDate);
  }

  let paymentsQuery = `
    SELECT sp.id, COALESCE(NULLIF(sp.receipt_no, ''), 'REC-' || sp.id) as invoice_no, sp.date, sp.created_at,
           0 as total_amount, sp.amount as received_amount, 0 as remaining_balance,
           '' as car_number, '' as driver_name, sp.payment_method, sp.notes,
           'payment' as record_type,
           0 as cartons_count,
           0 as shopers_count,
           COALESCE(s.name, 'Unknown Salesman') as shop_name,
           s.phone as shop_phone,
           sp.shop_id
    FROM shop_payments sp
    LEFT JOIN shops s ON s.id = sp.shop_id
    WHERE 1=1
  `;
  const payParams = [];
  if (shopId) {
    paymentsQuery += ` AND sp.shop_id = ?`;
    payParams.push(shopId);
  }
  if (fromDate) {
    paymentsQuery += ` AND substr(sp.date, 1, 10) >= ?`;
    payParams.push(fromDate);
  }
  if (toDate) {
    paymentsQuery += ` AND substr(sp.date, 1, 10) <= ?`;
    payParams.push(toDate);
  }

  let returnsQuery = `
    SELECT sr.id, sr.return_no as invoice_no, sr.date, sr.created_at,
           0 as total_amount, 0 as received_amount, 0 as remaining_balance,
           sr.total_refund_amount as refund_amount,
           COALESCE(sr.car_number, '') as car_number, '' as driver_name, 'Return' as payment_method, sr.reason as notes,
           'return' as record_type,
           COALESCE((SELECT SUM(returned_cartons) FROM shop_return_items WHERE return_id = sr.id), 0) as cartons_count,
           0 as shopers_count,
           COALESCE(s.name, sr.shop_name, 'Unknown Salesman') as shop_name,
           s.phone as shop_phone,
           sr.shop_id
    FROM shop_returns sr
    LEFT JOIN shops s ON s.id = sr.shop_id
    WHERE 1=1
  `;
  const retParams = [];
  if (shopId) {
    returnsQuery += ` AND sr.shop_id = ?`;
    retParams.push(shopId);
  }
  if (fromDate) {
    returnsQuery += ` AND substr(sr.date, 1, 10) >= ?`;
    retParams.push(fromDate);
  }
  if (toDate) {
    returnsQuery += ` AND substr(sr.date, 1, 10) <= ?`;
    retParams.push(toDate);
  }

  let list = [];
  if (type !== 'payment' && type !== 'return') {
    const dels = db.prepare(deliveriesQuery).all(...delivParams);
    list.push(...dels);
  }
  if (type !== 'delivery' && type !== 'return') {
    const pays = db.prepare(paymentsQuery).all(...payParams);
    list.push(...pays);
  }
  if (type !== 'delivery' && type !== 'payment') {
    const rets = db.prepare(returnsQuery).all(...retParams);
    list.push(...rets);
  }

  list.sort(sortLedgerEntriesLatestFirst);
  return list;
}

function deleteShopPayment(id) {
  try {
    const payment = db.prepare('SELECT * FROM shop_payments WHERE id = ?').get(id);
    if (!payment) return { success: false, error: 'Payment not found' };

    db.transaction(() => {
      db.prepare('DELETE FROM shop_payments WHERE id = ?').run(id);
      syncShopKhataBalance(payment.shop_id);
    })();

    return { success: true };
  } catch (err) {
    console.error('Error in deleteShopPayment:', err);
    return { success: false, error: err.message || 'Failed to delete payment.' };
  }
}

function updateShopDelivery(id, data = {}) {
  try {
    const oldDelivery = db.prepare('SELECT * FROM shop_deliveries WHERE id = ?').get(id);
    if (!oldDelivery) return { success: false, error: 'Delivery invoice not found' };

    // If items are not passed, perform simple metadata update (backward compatibility)
    if (!data.items || !Array.isArray(data.items) || data.items.length === 0) {
      const notes = data.notes !== undefined ? data.notes : oldDelivery.notes;
      const paymentMethod = data.payment_method || oldDelivery.payment_method;
      const date = data.date || oldDelivery.date;
      db.prepare('UPDATE shop_deliveries SET notes = ?, payment_method = ?, date = ? WHERE id = ?')
        .run(notes, paymentMethod, date, id);
      return { success: true };
    }

    // Check if any returns exist on this delivery
    const existingReturns = db.prepare('SELECT COUNT(*) as count FROM shop_returns WHERE delivery_id = ?').get(id);
    if (existingReturns && existingReturns.count > 0) {
      return {
        success: false,
        error: 'This sale order has returned items recorded against it. Please delete the return record before modifying items of this delivery.'
      };
    }

    const shopId = data.shop_id || oldDelivery.shop_id;
    const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId);
    if (!shop) {
      return { success: false, error: 'Selected salesman not found in database.' };
    }
    const shopName = shop.name;
    const shopPhone = data.shop_phone || shop.phone || '';
    const shopAddress = data.shop_address || shop.address || '';

    const newCarId = data.car_id !== undefined ? (data.car_id ? Number(data.car_id) : null) : oldDelivery.car_id;
    const car = newCarId ? db.prepare('SELECT * FROM cars WHERE id = ?').get(newCarId) : null;

    const rawDate = data.date || oldDelivery.date || getLocalDateString();
    const date = String(rawDate).includes('T') ? String(rawDate).replace('T', ' ') : String(rawDate);
    const invoiceNo = oldDelivery.invoice_no;
    const receivedAmount = Number(data.received_amount) || 0;
    const paymentMethod = data.payment_method || oldDelivery.payment_method || 'Cash';

    let subtotal = 0;
    data.items.forEach(it => {
      const qty = Number(it.delivered_cartons) || Number(it.ordered_cartons) || Number(it.quantity) || 1;
      const price = Number(it.carton_price) || 0;
      const discNum = parseFloat(it.discount) || 0;
      let itemDiscAmt = 0;
      if (it.discountType === 'percent') {
        itemDiscAmt = (qty * price * discNum) / 100;
      } else {
        itemDiscAmt = discNum * qty;
      }
      const lineTotal = it.line_total !== undefined ? Number(it.line_total) : Math.max(0, (qty * price) - itemDiscAmt);
      it.line_total = lineTotal;
      subtotal += lineTotal;
    });

    const deductionType = data.deduction_type === 'expense' ? 'expense' : 'commission';
    const deductionRateType = data.deduction_rate_type === 'amount' ? 'amount' : 'percent';
    const deductionValue = Math.max(0, Number(data.deduction_value) || 0);

    let deductionAmount = 0;
    if (deductionValue > 0) {
      if (deductionRateType === 'percent') {
        deductionAmount = Math.round(subtotal * (deductionValue / 100));
      } else {
        deductionAmount = Math.min(subtotal, deductionValue);
      }
    } else if (data.deduction_amount) {
      deductionAmount = Math.min(subtotal, Math.max(0, Number(data.deduction_amount) || 0));
    }

    const netTotal = Math.max(0, subtotal - deductionAmount);

    const discountType = data.discount_type || 'amount';
    const discountValue = Number(data.discount_value) || 0;
    let discount = 0;
    if (discountType === 'percent' && discountValue > 0) {
      discount = Math.round(netTotal * (discountValue / 100));
    } else {
      discount = Math.min(netTotal, Number(data.discount) || discountValue || 0);
    }

    const totalAmount = Math.max(0, netTotal - discount);
    if (receivedAmount > totalAmount) {
      return {
        success: false,
        error: `Received amount (Rs. ${receivedAmount.toLocaleString()}) cannot be more than the net bill total (Rs. ${totalAmount.toLocaleString()})`
      };
    }
    const remainingBillBalance = Math.max(0, totalAmount - receivedAmount);

    const tx = db.transaction(() => {
      // 1. Revert previous stock deductions of the old delivery
      const oldItems = db.prepare('SELECT * FROM shop_delivery_items WHERE delivery_id = ?').all(id);
      for (const it of oldItems) {
        const qtyToReturn = Number(it.delivered_cartons) || Number(it.ordered_cartons) || 0;
        if (qtyToReturn > 0 && it.carton_id) {
          if (oldDelivery.car_id) {
            const existing = db.prepare('SELECT id FROM car_inventory WHERE car_id = ? AND carton_id = ?').get(oldDelivery.car_id, it.carton_id);
            if (existing) {
              db.prepare('UPDATE car_inventory SET cartons_loaded = cartons_loaded + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
                .run(qtyToReturn, existing.id);
            } else {
              db.prepare('INSERT INTO car_inventory (car_id, carton_id, cartons_loaded) VALUES (?, ?, ?)')
                .run(oldDelivery.car_id, it.carton_id, qtyToReturn);
            }
          } else {
            db.prepare('UPDATE packed_cartons SET factory_carton_stock = factory_carton_stock + ? WHERE id = ?')
              .run(qtyToReturn, it.carton_id);
          }
        }
      }

      // 2. Validate new quantities against now-reverted available stock
      for (const it of data.items) {
        const qty = Number(it.delivered_cartons) || Number(it.ordered_cartons) || Number(it.quantity) || 1;
        const pc = db.prepare('SELECT carton_name, factory_carton_stock FROM packed_cartons WHERE id = ?').get(it.carton_id);
        const name = pc ? pc.carton_name : 'Carton';
        const whStock = pc ? Number(pc.factory_carton_stock) || 0 : 0;
        let carStock = 0;
        if (car) {
          const ci = db.prepare('SELECT cartons_loaded FROM car_inventory WHERE car_id = ? AND carton_id = ?').get(car.id, it.carton_id);
          carStock = ci ? Number(ci.cartons_loaded) || 0 : 0;
        }
        const totalAvail = carStock + whStock;
        if (qty > totalAvail) {
          throw new Error(`Quantity (${qty} ctns) for "${name}" exceeds total available stock (${totalAvail} ctns: ${carStock} in ${car ? car.car_number : 'car'} + ${whStock} in factory warehouse freezer).`);
        }
      }

      // 3. Delete old items
      db.prepare('DELETE FROM shop_delivery_items WHERE delivery_id = ?').run(id);

      // 4. Insert new items and deduct stock
      for (const it of data.items) {
        const pc = db.prepare('SELECT * FROM packed_cartons WHERE id = ?').get(it.carton_id);
        const cartonName = pc ? pc.carton_name : (it.carton_name || 'Ice Cream Carton');
        const pkgType = pc ? (pc.package_type || 'carton') : (it.package_type || 'carton');
        const pcsPerCarton = pc ? pc.pieces_per_carton : (Number(it.pieces_per_carton) || 20);
        const qty = Number(it.delivered_cartons) || Number(it.ordered_cartons) || Number(it.quantity) || 1;
        const price = Number(it.carton_price) || 0;
        const lineTotal = it.line_total !== undefined ? Number(it.line_total) : (qty * price);

        db.prepare(`
          INSERT INTO shop_delivery_items (
            delivery_id, carton_id, carton_name, package_type, pieces_per_carton,
            ordered_cartons, delivered_cartons, returned_cartons, return_destination,
            carton_price, line_total
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'car', ?, ?)
        `).run(
          id,
          it.carton_id,
          cartonName,
          pkgType,
          pcsPerCarton,
          qty,
          qty,
          price,
          lineTotal
        );

        if (car) {
          const ci = db.prepare('SELECT cartons_loaded FROM car_inventory WHERE car_id = ? AND carton_id = ?').get(car.id, it.carton_id);
          const loadedInCar = ci ? Number(ci.cartons_loaded) || 0 : 0;
          if (loadedInCar >= qty) {
            db.prepare('UPDATE car_inventory SET cartons_loaded = MAX(0, cartons_loaded - ?), updated_at = CURRENT_TIMESTAMP WHERE car_id = ? AND carton_id = ?')
              .run(qty, car.id, it.carton_id);
          } else if (loadedInCar > 0) {
            db.prepare('UPDATE car_inventory SET cartons_loaded = 0, updated_at = CURRENT_TIMESTAMP WHERE car_id = ? AND carton_id = ?')
              .run(car.id, it.carton_id);
            const remainder = qty - loadedInCar;
            db.prepare('UPDATE packed_cartons SET factory_carton_stock = MAX(0, factory_carton_stock - ?) WHERE id = ?')
              .run(remainder, it.carton_id);
          } else {
            db.prepare('UPDATE packed_cartons SET factory_carton_stock = MAX(0, factory_carton_stock - ?) WHERE id = ?')
              .run(qty, it.carton_id);
          }
        } else {
          db.prepare('UPDATE packed_cartons SET factory_carton_stock = MAX(0, factory_carton_stock - ?) WHERE id = ?')
            .run(qty, it.carton_id);
        }
      }

      // 5. Update delivery record
      db.prepare(`
        UPDATE shop_deliveries SET
          date = ?,
          shop_id = ?,
          shop_name = ?,
          shop_phone = ?,
          shop_address = ?,
          car_id = ?,
          car_number = ?,
          driver_name = ?,
          subtotal = ?,
          discount = ?,
          discount_type = ?,
          discount_value = ?,
          deduction_type = ?,
          deduction_rate_type = ?,
          deduction_value = ?,
          deduction_amount = ?,
          total_amount = ?,
          received_amount = ?,
          remaining_balance = ?,
          payment_method = ?,
          notes = ?
        WHERE id = ?
      `).run(
        date,
        shop.id,
        shopName,
        shopPhone,
        shopAddress,
        car ? car.id : null,
        car ? car.car_number : 'Direct Warehouse',
        car ? car.driver_name : 'Direct Dispatch',
        subtotal,
        discount,
        discountType,
        discountValue,
        deductionType,
        deductionRateType,
        deductionValue,
        deductionAmount,
        totalAmount,
        receivedAmount,
        remainingBillBalance,
        paymentMethod,
        data.notes || '',
        id
      );

      // 6. Recalculate salesman khata balance
      syncShopKhataBalance(oldDelivery.shop_id);
      if (shop.id !== oldDelivery.shop_id) {
        syncShopKhataBalance(shop.id);
      }
    });

    tx();
    return {
      success: true,
      id,
      invoice_no: invoiceNo,
      subtotal,
      total_amount: totalAmount
    };
  } catch (err) {
    console.error('Error in updateShopDelivery:', err);
    return { success: false, error: err.message || 'Failed to update delivery.' };
  }
}

function updateShopPayment(id, data = {}) {
  try {
    const payment = db.prepare('SELECT * FROM shop_payments WHERE id = ?').get(id);
    if (!payment) return { success: false, error: 'Shop payment not found' };

    const notes = data.notes !== undefined ? data.notes : payment.notes;
    const paymentMethod = data.payment_method || payment.payment_method;
    const date = data.date || payment.date;

    db.prepare('UPDATE shop_payments SET notes = ?, payment_method = ?, date = ? WHERE id = ?')
      .run(notes, paymentMethod, date, id);
    return { success: true };
  } catch (err) {
    console.error('Error in updateShopPayment:', err);
    return { success: false, error: err.message || 'Failed to update payment.' };
  }
}

function getShopPayment(id) {
  try {
    const payment = db.prepare(`
      SELECT sp.*, 
             s.name as shop_name, 
             s.phone as shop_phone, 
             s.city as shop_city, 
             s.address as shop_address, 
             s.amount as shop_balance
      FROM shop_payments sp
      LEFT JOIN shops s ON s.id = sp.shop_id
      WHERE sp.id = ?
    `).get(id);
    return payment || null;
  } catch (err) {
    console.error('Error in getShopPayment:', err);
    return null;
  }
}

function getCarSalesReport(carId, fromDate = null, toDate = null) {
  try {
    const car = db.prepare('SELECT * FROM cars WHERE id = ?').get(carId);
    if (!car) return { success: false, error: 'Car not found' };

    let query = 'SELECT * FROM shop_deliveries WHERE car_id = ?';
    const params = [carId];
    if (fromDate) {
      query += ' AND date >= ?';
      params.push(fromDate);
    }
    if (toDate) {
      query += ' AND date <= ?';
      params.push(toDate);
    }
    query += ' ORDER BY id DESC';

    const deliveries = db.prepare(query).all(...params);
    let totalSales = 0;
    let totalReceived = 0;
    let totalCartons = 0;

    deliveries.forEach(d => {
      totalSales += d.total_amount || 0;
      totalReceived += d.received_amount || 0;
      const cartons = db.prepare('SELECT SUM(delivered_cartons - returned_cartons) as s FROM shop_delivery_items WHERE delivery_id = ?').get(d.id).s || 0;
      d.cartons_delivered = cartons;
      totalCartons += cartons;
    });

    const currentInventory = getCarInventory(carId);

    return {
      car,
      fromDate,
      toDate,
      totalSales,
      totalReceived,
      totalCartons,
      totalCartonsDelivered: totalCartons,
      deliveriesCount: deliveries.length,
      totalDeliveries: deliveries.length,
      deliveries,
      currentInventory
    };
  } catch (err) {
    console.error('Error in getCarSalesReport:', err);
    return { success: false, error: err.message || 'Failed to generate car sales report.' };
  }
}

function getIcecreamFactorySummary(targetDate) {
  const today = (targetDate && typeof targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(targetDate.trim()))
    ? targetDate.trim()
    : getLocalDateString();

  // 1. Raw Materials Summary
  const rawStats = db.prepare(`
    SELECT COUNT(*) as total_materials,
           COALESCE(SUM(CASE WHEN has_bulk = 1 AND pack_size > 1 THEN (current_stock / pack_size) * cost_price ELSE current_stock * cost_price END), 0) as total_raw_value,
           COALESCE(SUM(CASE 
             WHEN current_stock <= 0 THEN 1
             WHEN min_stock_alert > 0 AND (CASE WHEN has_bulk = 1 AND pack_size > 1 THEN (CAST(current_stock AS REAL) / CAST(pack_size AS REAL)) ELSE current_stock END) <= min_stock_alert THEN 1 
             ELSE 0 
           END), 0) as low_stock_count
    FROM raw_materials
  `).get();

  // 2. Single Items Production Pool Summary
  const singleStats = db.prepare(`
    SELECT COUNT(*) as total_items,
           COALESCE(SUM(current_single_stock), 0) as total_single_pieces,
           COALESCE(SUM(current_single_stock * unit_cost), 0) as total_single_cost,
           COALESCE(SUM(current_single_stock * retail_piece_price), 0) as total_single_retail
    FROM icecream_items
  `).get();

  // 3. Packed Cartons Warehouse Stock Summary
  const cartonStats = db.prepare(`
    SELECT COUNT(*) as total_carton_variants,
           COALESCE(SUM(factory_carton_stock), 0) as total_warehouse_packages,
           COALESCE(SUM(CASE WHEN LOWER(COALESCE(package_type, 'carton')) != 'shoper' THEN factory_carton_stock ELSE 0 END), 0) as total_warehouse_cartons,
           COALESCE(SUM(CASE WHEN LOWER(COALESCE(package_type, 'carton')) = 'shoper' THEN factory_carton_stock ELSE 0 END), 0) as total_warehouse_shopers,
           COALESCE(SUM(factory_carton_stock * carton_cost_price), 0) as total_warehouse_cost,
           COALESCE(SUM(factory_carton_stock * carton_sale_price), 0) as total_warehouse_sale_value
    FROM packed_cartons
  `).get();

  // 4. Cars & Loaded Stock Summary
  const carStats = db.prepare(`
    SELECT COUNT(*) as total_cars,
           COALESCE(SUM(is_active), 0) as active_cars,
           COALESCE((SELECT SUM(cartons_loaded) FROM car_inventory), 0) as total_cartons_in_cars,
           COALESCE((SELECT SUM(ci.cartons_loaded) FROM car_inventory ci JOIN packed_cartons pc ON pc.id = ci.carton_id WHERE LOWER(COALESCE(pc.package_type, 'carton')) != 'shoper'), 0) as total_ctns_in_cars,
           COALESCE((SELECT SUM(ci.cartons_loaded) FROM car_inventory ci JOIN packed_cartons pc ON pc.id = ci.carton_id WHERE LOWER(COALESCE(pc.package_type, 'carton')) = 'shoper'), 0) as total_shopers_in_cars
    FROM cars
  `).get();

  // 5. Today's Delivery & Sales Performance
  const todaySales = db.prepare(`
    SELECT COUNT(*) as total_invoices_today,
           COALESCE(SUM(total_amount), 0) as total_sales_today,
           COALESCE(SUM(received_amount), 0) as total_received_today
    FROM shop_deliveries
    WHERE date = ?
  `).get(today);

  const todayCartons = db.prepare(`
    SELECT COALESCE(SUM(CASE WHEN LOWER(COALESCE(sdi.package_type, pc.package_type, 'carton')) != 'shoper' THEN (sdi.delivered_cartons - sdi.returned_cartons) ELSE 0 END), 0) as ctns_sold_today,
           COALESCE(SUM(CASE WHEN LOWER(COALESCE(sdi.package_type, pc.package_type, 'carton')) = 'shoper' THEN (sdi.delivered_cartons - sdi.returned_cartons) ELSE 0 END), 0) as shopers_sold_today,
           COALESCE(SUM(sdi.delivered_cartons - sdi.returned_cartons), 0) as total_sold_today
    FROM shop_delivery_items sdi
    JOIN shop_deliveries sd ON sd.id = sdi.delivery_id
    LEFT JOIN packed_cartons pc ON pc.id = sdi.carton_id
    WHERE sd.date = ?
  `).get(today) || { ctns_sold_today: 0, shopers_sold_today: 0, total_sold_today: 0 };

  // 6. Salesmen & Khata Accounts Performance
  const salesmenStats = db.prepare(`
    SELECT COUNT(*) as total_salesmen,
           COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) as total_receivable,
           COALESCE(SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END), 0) as total_advance,
           COALESCE(SUM(CASE WHEN amount > 0 THEN 1 ELSE 0 END), 0) as salesmen_with_balance,
           COALESCE(SUM(CASE WHEN amount = 0 THEN 1 ELSE 0 END), 0) as salesmen_zero_balance,
           COALESCE((SELECT SUM(amount) FROM shop_payments WHERE substr(date, 1, 10) = ?), 0) as payments_collected_today,
           COALESCE((SELECT SUM(received_amount) FROM shop_deliveries WHERE substr(date, 1, 10) = ?), 0) as delivery_cash_today,
           COALESCE((SELECT SUM(amount) FROM shop_payments), 0) + COALESCE((SELECT SUM(received_amount) FROM shop_deliveries), 0) as total_collected_all_time
    FROM shops
  `).get(today, today) || {
    total_salesmen: 0, total_receivable: 0, total_advance: 0,
    salesmen_with_balance: 0, salesmen_zero_balance: 0,
    payments_collected_today: 0, delivery_cash_today: 0, total_collected_all_time: 0
  };
  salesmenStats.total_collected_today = (salesmenStats.payments_collected_today || 0) + (salesmenStats.delivery_cash_today || 0);

  // 7. Suppliers & Sellers Khata Accounts Performance
  const supplierStats = db.prepare(`
    SELECT COUNT(*) as total_suppliers,
           COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) as total_payable,
           COALESCE(SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END), 0) as total_advance,
           COALESCE(SUM(CASE WHEN amount > 0 THEN 1 ELSE 0 END), 0) as suppliers_with_balance,
           COALESCE(SUM(CASE WHEN amount = 0 THEN 1 ELSE 0 END), 0) as suppliers_zero_balance,
           COALESCE((SELECT SUM(amount) FROM supplier_payments WHERE substr(date, 1, 10) = ?), 0) as payments_made_today,
           COALESCE((SELECT SUM(paid_amount) FROM raw_material_purchases WHERE substr(date, 1, 10) = ?), 0) as purchases_cash_today,
           COALESCE((SELECT SUM(amount) FROM supplier_payments), 0) + COALESCE((SELECT SUM(paid_amount) FROM raw_material_purchases), 0) as total_paid_all_time
    FROM suppliers
  `).get(today, today) || {
    total_suppliers: 0, total_payable: 0, total_advance: 0,
    suppliers_with_balance: 0, suppliers_zero_balance: 0,
    payments_made_today: 0, purchases_cash_today: 0, total_paid_all_time: 0
  };
  supplierStats.total_paid_today = (supplierStats.payments_made_today || 0) + (supplierStats.purchases_cash_today || 0);

  return {
    rawMaterials: rawStats,
    singleItems: singleStats,
    packedCartons: cartonStats,
    cars: carStats,
    today: {
      date: today,
      sales: todaySales.total_sales_today,
      received: todaySales.total_received_today,
      invoices: todaySales.total_invoices_today,
      cartons_sold: todayCartons.total_sold_today,
      ctns_sold: todayCartons.ctns_sold_today,
      shopers_sold: todayCartons.shopers_sold_today
    },
    salesmenKhata: salesmenStats,
    suppliersKhata: supplierStats
  };
}


module.exports = {
  // Stage 1: Raw Materials
  getRawMaterials, getRawMaterial, saveRawMaterial, deleteRawMaterial, addRawMaterialPurchase, getRawMaterialLogs,
  deleteRawMaterialLog, updateRawMaterialLog,
  getRawMaterialPurchases, getRawMaterialPurchase, updateRawMaterialPurchase, deleteRawMaterialPurchase, getRawMaterialSuppliers,
  getNextPurchaseInvoiceNo, getRawMaterialCategories, addRawMaterialCategory, deleteRawMaterialCategory,
  // Chocolate Production & Stock
  getChocolateStock, getChocolateBatches, createChocolateBatch, deleteChocolateBatch, getChocolateLogs,
  // Suppliers & Vendor Khata
  getSuppliers, getSupplier, saveSupplier, deleteSupplier, paySupplier, getSupplierPayment, deleteSupplierPayment, updateSupplierPayment, getSupplierLedger, getAllSupplierTransactions,
  // Stage 2: Single Items Production
  getIcecreamItems, getIcecreamItem, saveIcecreamItem, deleteIcecreamItem, runProductionBatch, getProductionBatches, getProductionBatch, updateProductionBatch, deleteProductionBatch,
  // Stage 3: Packed Cartons
  getPackedCartons, getPackedCarton, findCartonByBarcode, savePackedCarton, deletePackedCarton, incrementCartonStickersPrinted, runCartonPacking, runBatchCartonPacking, getPackingBatches, getPackingBatch, updatePackingBatch, deletePackingBatch,
  // Stage 4: Cars & Delivery Loading
  getCars, getCar, saveCar, deleteCar, getCarInventory, loadCarStock, unloadCarStock, getCarLoadingBatches, getCarLoadingBatch, updateCarLoadingBatch, deleteCarLoadingBatch,
  // Stage 5: Shop Deliveries, Sales & Returns
  saveShopDelivery, getNextDeliveryInvoiceNo, getShopDeliveries, getShopDelivery, updateShopDelivery, deleteShopDelivery, receiveShopPayment, getShopPayment, getNextShopPaymentReceiptNo, updateShopPayment, getShopLedger, getAllSalesmanTransactions, deleteShopPayment, getCarSalesReport, getIcecreamFactorySummary, getLocalDateString,
  processShopReturn, getNextReturnNo, getShopReturns, getShopReturn, deleteShopReturn, recalculateDeliveryTotals, syncShopKhataBalance, reconcileReturnsAndBalances, syncSupplierBalance,

  init, getDbPath, getDbPathForBranch, close, backupDatabase, clearAllData,
    addProductStock, getRateHistory, deleteRateHistory, getAllRatesList, markProposalPaid,
  getSettings, saveSettings,
  getProducts, addProduct, updateProduct, deleteProduct, findProductByName, findProductByBarcode, changeProductCategory,
  getCategoryLabels, updateCategoryLabel, searchAllProducts, getCategoryStats, addCategory, deleteCategory,
  getProposals, getProposal, saveProposal, deleteProposal, updateProposalStatus, receivePayment, getNextProposalNumber, getNextCustomerName,
  getAllProposalItems,
  getExpenses, saveExpense, deleteExpense, getExpensesSummary,
  getExpenseCategories, addExpenseCategory, deleteExpenseCategory,
  getEmployees, getEmployee, saveEmployee, deleteEmployee, recordSalaryPayment, deleteSalaryPayment, getSalaryPayments, getMonthlyAttendance, setAttendance, bulkSetAttendance, getEmployeesPayrollSummary,
  getCompanies, saveCompany, deleteCompany,
  getCustomers, saveCustomer, deleteCustomer,
  getShops, saveShop, deleteShop, getShop,
  getDashboardStats,
  getItemSales,
  getReportSummary,
  toggleFavorite,
  getFavoriteProducts,
  getUnits, addUnit, updateUnit, deleteUnit,
  getAllKv, getKv, setKv, saveAllKv,
  exportAllData, importAllData
};

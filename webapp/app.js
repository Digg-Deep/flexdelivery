// ============================================================
// ABLS Flex Delivery - Web App
// Replaces Power App with localStorage-backed mobile web app
// ============================================================

(function() {
  'use strict';

  // ===== DATA LAYER (localStorage) =====
  const DB = {
    _get(key) {
      try { return JSON.parse(localStorage.getItem(key)) || []; }
      catch { return []; }
    },
    _set(key, data) { localStorage.setItem(key, JSON.stringify(data)); },
    _nextId(key) {
      const items = this._get(key);
      return items.length ? Math.max(...items.map(i => i.id)) + 1 : 1;
    },

    // Driver List
    getDrivers() { return this._get('drivers'); },
    saveDriver(driver) {
      const drivers = this.getDrivers();
      const idx = drivers.findIndex(d => d.id === driver.id);
      if (idx >= 0) drivers[idx] = driver;
      else { driver.id = this._nextId('drivers'); drivers.push(driver); }
      this._set('drivers', drivers);
      return driver;
    },

    // Delivery Schedule
    getSchedules() { return this._get('schedules'); },
    addSchedule(sched) {
      const all = this.getSchedules();
      sched.id = this._nextId('schedules');
      all.push(sched);
      this._set('schedules', all);
      return sched;
    },
    removeSchedule(id) {
      this._set('schedules', this.getSchedules().filter(s => s.id !== id));
    },

    // Daily Logs
    getLogs() { return this._get('dailyLogs'); },
    addLog(log) {
      const all = this.getLogs();
      log.id = this._nextId('dailyLogs');
      all.push(log);
      this._set('dailyLogs', all);
      return log;
    },

    // Seed sample data if empty
    seed() {
      if (this.getDrivers().length) return;
      const drivers = [
        { id: 1, name: 'John Smith', phone: '15551234567', isActive: true, isManager: true },
        { id: 2, name: 'Jane Doe', phone: '15559876543', isActive: true, isManager: false },
        { id: 3, name: 'Mike Johnson', phone: '15555551234', isActive: true, isManager: false },
        { id: 4, name: 'Sarah Williams', phone: '15554445678', isActive: false, isManager: false },
      ];
      this._set('drivers', drivers);

      const today = new Date();
      const schedules = [
        { id: 1, driver: 'John Smith', shiftName: 'Morning', ondutyDate: fmtDate(today), phone: '15551234567' },
        { id: 2, driver: 'Jane Doe', shiftName: 'Afternoon', ondutyDate: fmtDate(today), phone: '15559876543' },
        { id: 3, driver: 'Mike Johnson', shiftName: 'Morning', ondutyDate: fmtDate(addDays(today, 1)), phone: '15555551234' },
        { id: 4, driver: 'John Smith', shiftName: 'Afternoon', ondutyDate: fmtDate(addDays(today, 2)), phone: '15551234567' },
        { id: 5, driver: 'Jane Doe', shiftName: 'Morning', ondutyDate: fmtDate(addDays(today, 3)), phone: '15559876543' },
      ];
      this._set('schedules', schedules);

      const logs = [
        { id: 1, date: fmtDate(addDays(today, -1)), driverName: 'John Smith', qty: 45, vehicle: 'ABLS Vehicle' },
        { id: 2, date: fmtDate(addDays(today, -2)), driverName: 'Jane Doe', qty: 32, vehicle: 'Personal' },
        { id: 3, date: fmtDate(addDays(today, -1)), driverName: 'Jane Doe', qty: 28, vehicle: 'ABLS Vehicle' },
      ];
      this._set('dailyLogs', logs);
    }
  };

  // ===== HELPERS =====
  function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }
  function fmtDate(d) {
    const dt = typeof d === 'string' ? new Date(d + 'T00:00:00') : d;
    return dt.getFullYear() + '-' + String(dt.getMonth()+1).padStart(2,'0') + '-' + String(dt.getDate()).padStart(2,'0');
  }
  function fmtDateDisplay(str) {
    const d = new Date(str + 'T00:00:00');
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  }
  function fmtPhone(p) {
    if (!p || p.length < 10) return p || '';
    const s = p.replace(/\D/g, '');
    const start = s.length === 11 ? 1 : 0;
    return `(${s.substr(start,3)}) ${s.substr(start+3,3)}-${s.substr(start+6,4)}`;
  }
  function el(tag, attrs, ...children) {
    const e = document.createElement(tag);
    if (attrs) Object.entries(attrs).forEach(([k,v]) => {
      if (k === 'className') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'html') e.innerHTML = v;
      else e.setAttribute(k, v);
    });
    children.flat().forEach(c => {
      if (c == null) return;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return e;
  }

  // ===== APP STATE =====
  let currentUser = null;
  let currentDriver = null;
  let screenStack = [];
  let calSelectedDate = fmtDate(new Date());
  let calViewMonth = new Date().getMonth();
  let calViewYear = new Date().getFullYear();

  // ===== NAVIGATION =====
  function navigate(screenId) {
    screenStack.push(screenId);
    renderScreen(screenId);
  }
  function goBack() {
    screenStack.pop();
    const prev = screenStack[screenStack.length - 1] || 'home';
    renderScreen(prev);
  }
  function renderScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const screen = document.getElementById('screen-' + id);
    if (screen) screen.classList.add('active');
  }

  // ===== TOAST =====
  function toast(msg, type = 'success') {
    const existing = document.querySelector('.toast');
    if (existing) existing.remove();
    const t = el('div', { className: `toast ${type}` }, msg);
    document.body.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2500);
  }

  // ===== SCREEN BUILDERS =====

  function buildLoginScreen() {
    const drivers = DB.getDrivers();
    const screen = el('div', { className: 'screen active', id: 'screen-login' },
      el('div', { className: 'login-screen' },
        el('div', { className: 'login-brand' }, 'ABLS'),
        el('div', { className: 'login-subtitle' }, 'Flex Delivery'),
        el('div', { className: 'login-form' },
          el('select', { id: 'login-select' },
            el('option', { value: '' }, 'Select your name...'),
            ...drivers.map(d => el('option', { value: d.name }, d.name))
          ),
          el('button', { className: 'btn btn-primary', onClick: handleLogin }, 'Sign In')
        )
      )
    );
    return screen;
  }

  function handleLogin() {
    const name = document.getElementById('login-select').value;
    if (!name) return toast('Please select your name', 'error');
    currentUser = name;
    const drivers = DB.getDrivers();
    currentDriver = drivers.find(d => d.name === name) || null;
    rebuildApp();
    screenStack = ['home'];
    renderScreen('home');
  }

  function buildHomeScreen() {
    const isActive = currentDriver && currentDriver.isActive;
    const isManager = currentDriver && currentDriver.isManager;

    const cards = [];
    if (isActive) {
      cards.push(
        el('div', { className: 'action-card', onClick: () => navigate('dailyLog') },
          el('div', { className: 'card-icon', html: '&#128230;' }),
          el('div', { className: 'card-label' }, 'Daily Log Entry')
        ),
        el('div', { className: 'action-card secondary', onClick: () => navigate('doors') },
          el('div', { className: 'card-icon', html: '&#128682;' }),
          el('div', { className: 'card-label' }, 'Door Control')
        ),
        el('div', { className: 'action-card', onClick: () => openOverlay('schedule') },
          el('div', { className: 'card-icon', html: '&#128197;' }),
          el('div', { className: 'card-label' }, 'My Schedule')
        ),
        el('div', { className: 'action-card', onClick: () => openOverlay('pkgLog') },
          el('div', { className: 'card-icon', html: '&#128203;' }),
          el('div', { className: 'card-label' }, 'Package Log')
        ),
      );
    }

    const managerCards = [];
    if (isManager) {
      managerCards.push(
        el('div', { className: 'manager-section' },
          el('div', { className: 'section-label' }, 'Manager Tools'),
          el('div', { className: 'home-actions' },
            el('div', { className: 'action-card secondary', onClick: () => { calSelectedDate = fmtDate(new Date()); calViewMonth = new Date().getMonth(); calViewYear = new Date().getFullYear(); navigate('calendar'); refreshCalendar(); } },
              el('div', { className: 'card-icon', html: '&#128467;' }),
              el('div', { className: 'card-label' }, 'Add Schedule')
            ),
            el('div', { className: 'action-card secondary', onClick: () => navigate('driverList') },
              el('div', { className: 'card-icon', html: '&#9881;' }),
              el('div', { className: 'card-label' }, 'Admin')
            ),
          )
        )
      );
    }

    return el('div', { className: 'screen', id: 'screen-home' },
      el('div', { className: 'scroll-content pad-bottom' },
        el('div', { className: 'home-header' },
          el('span', { className: 'brand' }, 'ABLS'),
          el('span', { className: 'subtitle' }, 'Flex Delivery')
        ),
        el('div', { className: 'home-greeting', html: `Welcome, <strong>${currentUser}</strong>` }),
        isActive
          ? el('div', { className: 'home-actions' }, ...cards)
          : el('div', { className: 'list-empty' }, 'Your account is not currently active. Contact a manager.'),
        ...managerCards,
        isActive ? el('div', { className: 'eta-container' },
          el('div', { className: 'eta-label' }, 'Estimated ETAs'),
          el('div', { className: 'eta-image' }, 'ETA data loads from your delivery system')
        ) : null,
        el('div', { className: 'home-footer' },
          el('button', { className: 'btn btn-danger', onClick: () => { currentUser = null; currentDriver = null; screenStack = []; rebuildApp(); } }, 'Sign Out')
        ),
      ),
      // Overlays
      buildScheduleOverlay(),
      buildPkgLogOverlay(),
    );
  }

  // ===== MY SCHEDULE OVERLAY =====
  function buildScheduleOverlay() {
    const schedules = DB.getSchedules()
      .filter(s => s.driver === currentUser && s.ondutyDate >= fmtDate(new Date()))
      .sort((a,b) => b.ondutyDate.localeCompare(a.ondutyDate));

    return el('div', { className: 'overlay', id: 'overlay-schedule' },
      el('div', { className: 'overlay-panel' },
        el('div', { className: 'overlay-header' },
          el('span', { className: 'overlay-title' }, 'My Schedule'),
          el('button', { className: 'overlay-close', onClick: () => closeOverlay('schedule'), html: '&times;' })
        ),
        el('div', { className: 'overlay-body' },
          schedules.length
            ? schedules.map(s => el('div', { className: 'list-item' },
                el('div', { className: 'item-info' },
                  el('div', { className: 'item-title' }, fmtDateDisplay(s.ondutyDate)),
                  el('div', { className: 'item-sub' }, s.shiftName)
                )
              ))
            : [el('div', { className: 'list-empty' }, 'No upcoming schedules')]
        ),
        el('div', { className: 'overlay-footer' },
          el('button', { className: 'btn btn-outline', onClick: () => closeOverlay('schedule') }, 'Close')
        )
      )
    );
  }

  // ===== PACKAGE LOG OVERLAY =====
  function buildPkgLogOverlay() {
    const logs = DB.getLogs()
      .filter(l => l.driverName === currentUser)
      .sort((a,b) => b.date.localeCompare(a.date));

    return el('div', { className: 'overlay', id: 'overlay-pkgLog' },
      el('div', { className: 'overlay-panel' },
        el('div', { className: 'overlay-header' },
          el('span', { className: 'overlay-title' }, 'Package Log'),
          el('button', { className: 'overlay-close', onClick: () => closeOverlay('pkgLog'), html: '&times;' })
        ),
        el('div', { className: 'overlay-body' },
          logs.length
            ? logs.map(l => el('div', { className: 'list-item' },
                el('div', { className: 'item-info' },
                  el('div', { className: 'item-title' }, `Date - ${fmtDateDisplay(l.date)}` ),
                  el('div', { className: 'item-sub' }, `${l.qty} Pkgs Logged  |  ${l.vehicle}`)
                )
              ))
            : [el('div', { className: 'list-empty' }, 'No package logs yet')]
        ),
        el('div', { className: 'overlay-footer' },
          el('button', { className: 'btn btn-outline', onClick: () => closeOverlay('pkgLog') }, 'Close')
        )
      )
    );
  }

  function openOverlay(name) {
    // Rebuild overlays fresh
    const home = document.getElementById('screen-home');
    const oldOverlay = document.getElementById('overlay-' + name);
    if (oldOverlay) oldOverlay.remove();
    const newOverlay = name === 'schedule' ? buildScheduleOverlay() : buildPkgLogOverlay();
    home.appendChild(newOverlay);
    requestAnimationFrame(() => newOverlay.classList.add('active'));
  }
  function closeOverlay(name) {
    const ov = document.getElementById('overlay-' + name);
    if (ov) { ov.classList.remove('active'); setTimeout(() => ov.remove(), 300); }
  }

  // ===== DAILY LOG SCREEN =====
  function buildDailyLogScreen() {
    return el('div', { className: 'screen', id: 'screen-dailyLog' },
      el('div', { className: 'top-bar' },
        el('button', { className: 'back-btn', onClick: goBack, html: '&larr;' }),
        el('span', { className: 'title' }, 'Enter Packages Delivered'),
        el('button', { className: 'action-btn', onClick: submitDailyLog, html: '&#10003;' }),
      ),
      el('div', { className: 'scroll-content' },
        el('div', { className: 'form-message' }, `Hi ${currentUser}, Thank you for delivering today!`),
        el('div', { className: 'form-section' },
          el('div', { className: 'form-group' },
            el('label', null, 'Qty of Packages'),
            el('input', { type: 'number', id: 'log-qty', placeholder: '0', inputmode: 'numeric' })
          ),
          el('div', { className: 'form-group' },
            el('label', null, 'Vehicle Used'),
            el('select', { id: 'log-vehicle' },
              el('option', { value: '' }, 'Select vehicle...'),
              el('option', { value: 'Personal' }, 'Personal'),
              el('option', { value: 'ABLS Vehicle' }, 'ABLS Vehicle'),
            )
          ),
        ),
        el('div', { className: 'btn-row' },
          el('button', { className: 'btn btn-primary', onClick: submitDailyLog }, 'Submit')
        )
      )
    );
  }

  function submitDailyLog() {
    const qty = parseInt(document.getElementById('log-qty').value) || 0;
    const vehicle = document.getElementById('log-vehicle').value;
    if (!qty) return toast('Please enter package quantity', 'error');
    if (!vehicle) return toast('Please select a vehicle', 'error');

    DB.addLog({
      date: fmtDate(new Date()),
      driverName: currentUser,
      qty,
      vehicle,
    });
    toast('Your Package Information Has Been Uploaded');
    goBack();
    // Rebuild home to refresh overlays
    rebuildHomeScreen();
  }

  // ===== DOOR CONTROL SCREEN =====
  function buildDoorScreen() {
    return el('div', { className: 'screen', id: 'screen-doors' },
      el('div', { className: 'top-bar' },
        el('button', { className: 'back-btn', onClick: goBack, html: '&larr;' }),
        el('span', { className: 'title' }, 'Shop Doors'),
      ),
      el('div', { className: 'scroll-content' },
        el('div', { className: 'door-section' },
          el('div', { className: 'door-label' }, 'EAST DOOR'),
          el('div', { className: 'door-buttons' },
            el('button', { className: 'door-btn open', onClick: () => doorAction('open') }, 'Open'),
            el('button', { className: 'door-btn close', onClick: () => doorAction('close') }, 'Close'),
          ),
        ),
        el('div', { className: 'door-warning hidden', id: 'door-warning' },
          el('p', null, 'Please stay and make sure the door does actually shut. Thank you'),
          el('button', { className: 'btn btn-outline', onClick: () => document.getElementById('door-warning').classList.add('hidden') }, 'Dismiss')
        ),
      )
    );
  }

  function doorAction(action) {
    if (action === 'open') {
      toast(`East Door Open command sent by ${currentUser}`);
    } else {
      document.getElementById('door-warning').classList.remove('hidden');
      toast(`East Door Close command sent by ${currentUser}`);
    }
  }

  // ===== CALENDAR SCREEN =====
  function buildCalendarScreen() {
    return el('div', { className: 'screen', id: 'screen-calendar' },
      el('div', { className: 'top-bar' },
        el('button', { className: 'back-btn', onClick: goBack, html: '&larr;' }),
        el('span', { className: 'title' }, 'Calendar'),
      ),
      el('div', { className: 'scroll-content', id: 'calendar-content' }),
    );
  }

  function refreshCalendar() {
    const container = document.getElementById('calendar-content');
    if (!container) return;
    container.innerHTML = '';

    const schedules = DB.getSchedules();
    const scheduleDates = new Set(schedules.map(s => s.ondutyDate));

    // Month nav
    const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    container.appendChild(
      el('div', { className: 'cal-nav' },
        el('button', { className: 'cal-prev', onClick: () => { calViewMonth--; if (calViewMonth < 0) { calViewMonth = 11; calViewYear--; } refreshCalendar(); }, html: '&#8249;' }),
        el('span', { className: 'cal-month' }, `${monthNames[calViewMonth]} ${calViewYear}`),
        el('button', { className: 'cal-next', onClick: () => { calViewMonth++; if (calViewMonth > 11) { calViewMonth = 0; calViewYear++; } refreshCalendar(); }, html: '&#8250;' }),
      )
    );

    // Weekday headers
    const weekdays = el('div', { className: 'cal-weekdays' });
    ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].forEach(d => weekdays.appendChild(el('span', null, d)));
    container.appendChild(weekdays);

    // Days grid
    const firstDay = new Date(calViewYear, calViewMonth, 1);
    const lastDay = new Date(calViewYear, calViewMonth + 1, 0);
    const startDay = firstDay.getDay();
    const daysInMonth = lastDay.getDate();
    const today = fmtDate(new Date());

    const grid = el('div', { className: 'cal-days' });

    // Previous month days
    const prevMonthLast = new Date(calViewYear, calViewMonth, 0).getDate();
    for (let i = startDay - 1; i >= 0; i--) {
      const dayNum = prevMonthLast - i;
      const d = fmtDate(new Date(calViewYear, calViewMonth - 1, dayNum));
      const classes = ['cal-day', 'other-month'];
      if (scheduleDates.has(d)) classes.push('has-event');
      grid.appendChild(el('button', { className: classes.join(' '), onClick: () => selectCalDate(d) }, String(dayNum)));
    }

    // Current month days
    for (let i = 1; i <= daysInMonth; i++) {
      const d = fmtDate(new Date(calViewYear, calViewMonth, i));
      const classes = ['cal-day'];
      if (d === today) classes.push('today');
      if (d === calSelectedDate) classes.push('selected');
      if (scheduleDates.has(d)) classes.push('has-event');
      grid.appendChild(el('button', { className: classes.join(' '), onClick: () => selectCalDate(d) }, String(i)));
    }

    // Next month days
    const totalCells = startDay + daysInMonth;
    const remaining = totalCells % 7 === 0 ? 0 : 7 - (totalCells % 7);
    for (let i = 1; i <= remaining; i++) {
      const d = fmtDate(new Date(calViewYear, calViewMonth + 1, i));
      const classes = ['cal-day', 'other-month'];
      if (scheduleDates.has(d)) classes.push('has-event');
      grid.appendChild(el('button', { className: classes.join(' '), onClick: () => selectCalDate(d) }, String(i)));
    }
    container.appendChild(grid);

    // Selected date events
    container.appendChild(el('div', { className: 'cal-events-header' }, fmtDateDisplay(calSelectedDate)));

    const dayEvents = schedules.filter(s => s.ondutyDate === calSelectedDate);
    if (dayEvents.length) {
      dayEvents.forEach(ev => {
        container.appendChild(
          el('div', { className: 'list-item' },
            el('div', { className: 'item-info' },
              el('div', { className: 'item-title' }, ev.driver),
              el('div', { className: 'item-sub' }, ev.shiftName),
            ),
            el('button', { className: 'item-delete', onClick: () => { DB.removeSchedule(ev.id); refreshCalendar(); toast('Schedule removed'); }, html: '&#128465;' })
          )
        );
      });
    } else {
      container.appendChild(el('div', { className: 'list-empty' }, 'No drivers scheduled'));
    }

    // Schedule Driver button
    container.appendChild(
      el('div', { className: 'btn-row' },
        el('button', { className: 'btn btn-primary', onClick: () => navigate('scheduleDriver') }, 'Schedule Driver')
      )
    );
  }

  function selectCalDate(d) {
    calSelectedDate = d;
    refreshCalendar();
  }

  // ===== SCHEDULE DRIVER SCREEN =====
  function buildScheduleDriverScreen() {
    const activeDrivers = DB.getDrivers().filter(d => d.isActive);

    return el('div', { className: 'screen', id: 'screen-scheduleDriver' },
      el('div', { className: 'top-bar' },
        el('button', { className: 'back-btn', onClick: goBack, html: '&larr;' }),
        el('span', { className: 'title' }, 'Schedule Driver'),
        el('button', { className: 'action-btn', onClick: submitSchedule, html: '&#10003;' }),
      ),
      el('div', { className: 'scroll-content' },
        el('div', { className: 'form-section' },
          el('div', { className: 'form-group' },
            el('label', null, 'Date to Schedule'),
            el('input', { type: 'date', id: 'sched-date', value: calSelectedDate })
          ),
          el('div', { className: 'form-group' },
            el('label', null, 'Driver'),
            el('select', { id: 'sched-driver' },
              el('option', { value: '' }, 'Select driver...'),
              ...activeDrivers.map(d => el('option', { value: d.name, 'data-phone': d.phone }, d.name))
            )
          ),
          el('div', { className: 'form-group' },
            el('label', null, 'Shift Name'),
            el('select', { id: 'sched-shift' },
              el('option', { value: '' }, 'Select shift...'),
              el('option', { value: 'Morning' }, 'Morning'),
              el('option', { value: 'Afternoon' }, 'Afternoon'),
              el('option', { value: 'Evening' }, 'Evening'),
            )
          ),
        ),
        el('div', { className: 'btn-row' },
          el('button', { className: 'btn btn-primary', onClick: submitSchedule }, 'Save'),
          el('button', { className: 'btn btn-ghost', onClick: goBack }, 'Cancel'),
        )
      )
    );
  }

  function submitSchedule() {
    const date = document.getElementById('sched-date').value;
    const driverSelect = document.getElementById('sched-driver');
    const driver = driverSelect.value;
    const shift = document.getElementById('sched-shift').value;

    if (!date) return toast('Please select a date', 'error');
    if (!driver) return toast('Please select a driver', 'error');
    if (!shift) return toast('Please select a shift', 'error');

    const phone = driverSelect.selectedOptions[0].dataset.phone || '';
    DB.addSchedule({ driver, shiftName: shift, ondutyDate: date, phone });
    toast('Driver Scheduled');
    calSelectedDate = date;
    goBack();
    refreshCalendar();
  }

  // ===== DRIVER LIST SCREEN =====
  function buildDriverListScreen() {
    return el('div', { className: 'screen', id: 'screen-driverList' },
      el('div', { className: 'top-bar' },
        el('button', { className: 'back-btn', onClick: goBack, html: '&larr;' }),
        el('span', { className: 'title' }, 'Driver List'),
      ),
      el('div', { className: 'list-filter' },
        el('label', null, 'Sort by:'),
        el('select', { id: 'driver-filter', onChange: refreshDriverList },
          el('option', { value: 'Active' }, 'Active'),
          el('option', { value: 'Inactive' }, 'Inactive'),
        )
      ),
      el('div', { className: 'list-container', id: 'driver-list-body' }),
    );
  }

  function refreshDriverList() {
    const body = document.getElementById('driver-list-body');
    if (!body) return;
    body.innerHTML = '';
    const filter = document.getElementById('driver-filter').value;
    const drivers = DB.getDrivers().filter(d => filter === 'Active' ? d.isActive : !d.isActive);

    if (!drivers.length) {
      body.appendChild(el('div', { className: 'list-empty' }, `No ${filter.toLowerCase()} drivers`));
      return;
    }

    drivers.forEach(d => {
      body.appendChild(
        el('div', { className: 'list-item', onClick: () => { navigate('driverDetail'); renderDriverDetail(d); } },
          el('div', { className: 'item-info' },
            el('div', { className: 'item-title' }, d.name),
            el('div', { className: 'item-sub' }, fmtPhone(d.phone)),
          ),
          el('span', { className: 'item-arrow', html: '&#8250;' })
        )
      );
    });
  }

  // ===== DRIVER DETAIL SCREEN =====
  function buildDriverDetailScreen() {
    return el('div', { className: 'screen', id: 'screen-driverDetail' },
      el('div', { className: 'top-bar' },
        el('button', { className: 'back-btn', onClick: () => { goBack(); refreshDriverList(); }, html: '&larr;' }),
        el('span', { className: 'title' }, 'Driver Details'),
      ),
      el('div', { className: 'scroll-content', id: 'driver-detail-body' }),
    );
  }

  function renderDriverDetail(driver) {
    const body = document.getElementById('driver-detail-body');
    if (!body) return;
    body.innerHTML = '';

    let editMode = false;

    function render() {
      body.innerHTML = '';
      if (!editMode) {
        // View mode
        body.appendChild(el('div', { className: 'detail-card' },
          el('div', { className: 'detail-row' },
            el('span', { className: 'detail-label' }, 'Name'),
            el('span', { className: 'detail-value' }, driver.name),
          ),
          el('div', { className: 'detail-row' },
            el('span', { className: 'detail-label' }, 'Phone'),
            el('span', { className: 'detail-value' }, fmtPhone(driver.phone)),
          ),
          el('div', { className: 'detail-row' },
            el('span', { className: 'detail-label' }, 'Active'),
            el('span', { className: `detail-badge ${driver.isActive ? 'yes' : 'no'}` }, driver.isActive ? 'YES' : 'NO'),
          ),
          el('div', { className: 'detail-row' },
            el('span', { className: 'detail-label' }, 'Manager'),
            el('span', { className: `detail-badge ${driver.isManager ? 'yes' : 'no'}` }, driver.isManager ? 'YES' : 'NO'),
          ),
        ));
        body.appendChild(el('div', { className: 'btn-row' },
          el('button', { className: 'btn btn-primary', onClick: () => { editMode = true; render(); } }, 'Edit'),
        ));
      } else {
        // Edit mode
        body.appendChild(el('div', { className: 'form-section' },
          el('div', { className: 'form-group' },
            el('label', null, 'Driver Name'),
            el('input', { type: 'text', id: 'edit-name', value: driver.name })
          ),
          el('div', { className: 'form-group' },
            el('label', null, 'Phone Number'),
            el('input', { type: 'tel', id: 'edit-phone', value: driver.phone, inputmode: 'numeric' })
          ),
          el('div', { className: 'toggle-group' },
            el('span', { className: 'toggle-label' }, 'Active Driver?'),
            el('label', { className: 'toggle-switch' },
              Object.assign(el('input', { type: 'checkbox', id: 'edit-active' }), { checked: driver.isActive }),
              el('span', { className: 'toggle-track' }),
              el('span', { className: 'toggle-thumb' }),
            )
          ),
          el('div', { className: 'toggle-group' },
            el('span', { className: 'toggle-label' }, 'Manager?'),
            el('label', { className: 'toggle-switch' },
              Object.assign(el('input', { type: 'checkbox', id: 'edit-manager' }), { checked: driver.isManager }),
              el('span', { className: 'toggle-track' }),
              el('span', { className: 'toggle-thumb' }),
            )
          ),
        ));
        body.appendChild(el('div', { className: 'btn-row' },
          el('button', { className: 'btn btn-primary', onClick: () => {
            driver.name = document.getElementById('edit-name').value;
            driver.phone = document.getElementById('edit-phone').value.replace(/\D/g, '');
            driver.isActive = document.getElementById('edit-active').checked;
            driver.isManager = document.getElementById('edit-manager').checked;
            DB.saveDriver(driver);
            // Update current driver if editing self
            if (currentDriver && currentDriver.id === driver.id) {
              currentDriver = driver;
            }
            editMode = false;
            render();
            toast('Updated Successfully');
          } }, 'Save'),
          el('button', { className: 'btn btn-ghost', onClick: () => { editMode = false; render(); } }, 'Cancel'),
        ));
      }
    }
    render();
  }

  // ===== REBUILD APP =====
  function rebuildApp() {
    const app = document.getElementById('app');
    app.innerHTML = '';

    if (!currentUser) {
      app.appendChild(buildLoginScreen());
      return;
    }

    app.appendChild(buildHomeScreen());
    app.appendChild(buildDailyLogScreen());
    app.appendChild(buildDoorScreen());
    app.appendChild(buildCalendarScreen());
    app.appendChild(buildScheduleDriverScreen());
    app.appendChild(buildDriverListScreen());
    app.appendChild(buildDriverDetailScreen());
  }

  function rebuildHomeScreen() {
    const old = document.getElementById('screen-home');
    if (old) {
      const wasActive = old.classList.contains('active');
      const parent = old.parentNode;
      const newHome = buildHomeScreen();
      parent.replaceChild(newHome, old);
      if (wasActive) newHome.classList.add('active');
    }
  }

  // ===== INIT =====
  DB.seed();
  rebuildApp();

  // When navigating to driver list, refresh it
  const origNavigate = navigate;
  navigate = function(id) {
    // Rebuild schedule driver screen fresh each time (to get latest drivers)
    if (id === 'scheduleDriver') {
      const old = document.getElementById('screen-scheduleDriver');
      if (old) { old.parentNode.replaceChild(buildScheduleDriverScreen(), old); }
    }
    origNavigate(id);
    if (id === 'driverList') refreshDriverList();
    if (id === 'calendar') refreshCalendar();
  };

})();

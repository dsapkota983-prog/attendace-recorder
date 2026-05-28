const STORE_KEY_STAFF = 'workshop_staff';
const STORE_KEY_TRACK = 'workshop_track'; 
const STORE_KEY_CUSTOM_MONTHS = 'workshop_custom_months';

const BS_CALENDAR = {
    months: ["Baisakh", "Jestha", "Ashadh", "Shrawan", "Bhadra", "Ashwin", "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra"],
    weekdays: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    daysInMonth: {
        2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 30],
        2082: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
        2083: [31, 31, 32, 32, 31, 30, 30, 30, 29, 30, 30, 30]
    },
    
    monthStartDay: {
        // Based on user verified data:
        // Sunday=0, Monday=1, Tuesday=2, Wednesday=3, Thursday=4, Friday=5, Saturday=6
        2082: [1, 4, 1, 4, 1, 4, 6, 1, 3, 4, 6, 1],
        2083: [2, 5, 1, 4, 1, 4, 6, 1, 3, 4, 6, 1]
    },
    
    getDaysInMonth(y, m) {
        const key = `${y}-${m}`;
        if (app.customMonths && app.customMonths[key]) return app.customMonths[key].days;
        return (this.daysInMonth[y] || this.daysInMonth[2082])[m - 1];
    },
    
    getStartDay(y, m) {
        const key = `${y}-${m}`;
        if (app.customMonths && app.customMonths[key]) return app.customMonths[key].startDay;
        if (this.monthStartDay[y]) return this.monthStartDay[y][m - 1];
        return 0; // Fallback
    },
    
    getWDayIdx(y, m, d) {
        return (this.getStartDay(y, m) + (d - 1)) % 7;
    },
    
    addDays(y, m, d, wDayIdx, delta) {
        let year = y, month = m, day = d;
        if (!this.daysInMonth[year]) year = 2082;
        
        if (delta > 0) {
            for(let i=0; i<delta; i++) {
                day++;
                const dim = this.getDaysInMonth(year, month);
                if (day > dim) {
                    day = 1;
                    month++;
                    if (month > 12) { 
                        month = 1; year++; 
                        if (!this.daysInMonth[year]) { year--; month = 12; day = this.getDaysInMonth(year, 12); break; }
                    }
                }
            }
        } else if (delta < 0) {
            for(let i=0; i<Math.abs(delta); i++) {
                day--;
                if (day < 1) {
                    month--;
                    if (month < 1) { 
                        month = 12; year--;
                        if (!this.daysInMonth[year]) { year++; month = 1; day = 1; break; }
                    }
                    day = this.getDaysInMonth(year, month);
                }
            }
        }
        return { year, month, day, wDayIdx: this.getWDayIdx(year, month, day) };
    }
};

const app = {
    staff: [],
    trackStore: {},
    customMonths: {},
    currentDate: '', 
    currentTab: 'tracker',
    selectedWorkerId: null,
    currentPhotoBase64: null,
    
    init() {
        this.loadData();
        this.populateDateSelects();
        
        // Default fallback values
        this.currentBsYear = 2082;
        this.currentBsMonth = 12;
        this.currentBsDay = 9;

        // Automatically set to the last recorded date if ledger exists
        const recordedDates = Object.keys(this.trackStore);
        if (recordedDates.length > 0) {
            recordedDates.sort(); // Sort to get chronological order (YYYY-MM-DD works with native sort)
            const latestDateStr = recordedDates[recordedDates.length - 1];
            const [y, m, d] = latestDateStr.split('-').map(num => parseInt(num, 10));
            
            if (y && m && d) {
                this.currentBsYear = y;
                this.currentBsMonth = m;
                this.currentBsDay = d;
            }
        }
        
        this.currentWDayIdx = BS_CALENDAR.getWDayIdx(this.currentBsYear, this.currentBsMonth, this.currentBsDay); 
        
        document.getElementById('ledger-bs-year').value = this.currentBsYear;
        document.getElementById('ledger-bs-month').value = this.currentBsMonth;
        
        this.changeDate(0);
        this.renderStaff();
        this.renderLedger();
    },

    populateDateSelects() {
        let yHtml = ''; for(let y=2080; y<=2085; y++) yHtml += `<option value="${y}">${y}</option>`;
        let mHtml = ''; BS_CALENDAR.months.forEach((m, i) => mHtml += `<option value="${i+1}">${m}</option>`);
        
        document.getElementById('ledger-bs-year').innerHTML = yHtml;
        document.getElementById('ledger-bs-month').innerHTML = mHtml;
    },

    loadData() {
        try {
            this.staff = JSON.parse(localStorage.getItem(STORE_KEY_STAFF) || '[]');
            this.trackStore = JSON.parse(localStorage.getItem(STORE_KEY_TRACK) || '{}');
            this.customMonths = JSON.parse(localStorage.getItem(STORE_KEY_CUSTOM_MONTHS) || '{}');
        } catch(e) { console.error(e); this.staff = []; this.trackStore = {}; this.customMonths = {}; }
    },

    saveData() {
        localStorage.setItem(STORE_KEY_STAFF, JSON.stringify(this.staff));
        localStorage.setItem(STORE_KEY_TRACK, JSON.stringify(this.trackStore));
        localStorage.setItem(STORE_KEY_CUSTOM_MONTHS, JSON.stringify(this.customMonths));
    },

    switchTab(tab) {
        this.currentTab = tab;
        this.selectedWorkerId = null;
        
        ['tracker', 'staff', 'ledger', 'profile'].forEach(t => {
            const btn = document.getElementById(`tab-${t}`);
            const view = document.getElementById(`view-${t}`);
            if(!view) return;
            if (t === tab) {
                if(btn) btn.className = 'flex-1 pb-2 text-center tab-active transition-colors';
                view.classList.remove('hidden');
            } else {
                if(btn) btn.className = 'flex-1 pb-2 text-center tab-inactive transition-colors';
                view.classList.add('hidden');
            }
        });
        
        if (tab === 'tracker') this.onTrackerDateChange();
        if (tab === 'staff') this.renderStaff();
        if (tab === 'ledger') this.renderLedger();
    },

    getAvatarHtml(photoStr, name, extraClasses = "w-10 h-10") {
        if (photoStr) return `<img src="${photoStr}" class="${extraClasses} rounded-full object-cover shadow-sm border border-slate-200">`;
        const initial = (name || '?').charAt(0).toUpperCase();
        return `<div class="${extraClasses} flex-shrink-0 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center shadow-sm border border-primary/20">${initial}</div>`;
    },

    // --- CALENDAR & DATES ---
    openCalendarPicker() {
        const mName = BS_CALENDAR.months[this.currentBsMonth - 1];
        document.getElementById('cal-month-year').innerText = `${mName} ${this.currentBsYear}`;
        document.getElementById('cal-current-date').innerText = `${this.currentBsDay} ${mName}`;
        
        const firstDayWDay = BS_CALENDAR.getStartDay(this.currentBsYear, this.currentBsMonth);
        const maxDays = BS_CALENDAR.getDaysInMonth(this.currentBsYear, this.currentBsMonth);
        
        let gridHtml = '';
        for(let i=0; i<firstDayWDay; i++) {
            gridHtml += `<div></div>`;
        }
        
        for(let d=1; d<=maxDays; d++) {
            const isToday = (d === this.currentBsDay);
            const wDay = (firstDayWDay + (d - 1)) % 7;
            const isSat = (wDay === 6);
            
            let btnClass = isToday 
                ? 'bg-primary text-white font-bold shadow-md shadow-primary/30' 
                : isSat 
                    ? 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-100'
                    : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200';
                    
            gridHtml += `<button onclick="app.selectCalendarDate(${d})" class="aspect-square flex items-center justify-center rounded-xl text-lg ${btnClass} transition-transform active:scale-90">${d}</button>`;
        }
        
        document.getElementById('cal-grid').innerHTML = gridHtml;
        document.getElementById('calendar-modal').classList.remove('hidden');
    },

    changeMonth(delta) {
        this.currentBsMonth += delta;
        if(this.currentBsMonth > 12) {
            this.currentBsMonth = 1;
            this.currentBsYear++;
        } else if(this.currentBsMonth < 1) {
            this.currentBsMonth = 12;
            this.currentBsYear--;
        }
        
        // Safety bound to verified available years
        if(!BS_CALENDAR.monthStartDay[this.currentBsYear] && !app.customMonths[`${this.currentBsYear}-${this.currentBsMonth}`]) {
            if(delta > 0) { this.currentBsYear--; this.currentBsMonth = 12; }
            else { this.currentBsYear++; this.currentBsMonth = 1; }
            return;
        }
        
        const maxDays = BS_CALENDAR.getDaysInMonth(this.currentBsYear, this.currentBsMonth);
        if(this.currentBsDay > maxDays) this.currentBsDay = maxDays;
        
        this.currentWDayIdx = BS_CALENDAR.getWDayIdx(this.currentBsYear, this.currentBsMonth, this.currentBsDay);
        
        this.openCalendarPicker();
        this.updateDateHeader();
        this.onTrackerDateChange();
    },

    closeCalendarPicker() {
        document.getElementById('calendar-modal').classList.add('hidden');
    },

    // --- MONTH SETUP ---
    openMonthSetup() {
        const year = this.currentBsYear;
        const month = this.currentBsMonth;
        
        document.getElementById('setup-year').value = year;
        document.getElementById('setup-month').value = month;
        
        this.updateSetupDefaults();
        document.getElementById('setup-modal').classList.remove('hidden');
    },

    updateSetupDefaults() {
        const year = parseInt(document.getElementById('setup-year').value);
        const month = parseInt(document.getElementById('setup-month').value);
        const key = `${year}-${month}`;
        const config = this.customMonths[key];
        const delBtn = document.getElementById('setup-delete-btn');
        
        if (config) {
            document.getElementById('setup-days').value = config.days;
            document.getElementById('setup-start-day').value = config.startDay;
            if (delBtn) delBtn.classList.remove('hidden');
        } else {
            document.getElementById('setup-days').value = BS_CALENDAR.getDaysInMonth(year, month);
            document.getElementById('setup-start-day').value = BS_CALENDAR.getStartDay(year, month);
            if (delBtn) delBtn.classList.add('hidden');
        }
    },

    deleteMonthSetup() {
        const year = parseInt(document.getElementById('setup-year').value);
        const month = parseInt(document.getElementById('setup-month').value);
        const key = `${year}-${month}`;
        
        if (confirm(`Reset configuration for ${BS_CALENDAR.months[month-1]} ${year} to default?`)) {
            delete this.customMonths[key];
            this.saveData();
            this.updateSetupDefaults();
            
            // Refresh views
            this.onTrackerDateChange();
            if (this.currentTab === 'ledger') this.renderLedger();
            this.updateDateHeader();
        }
    },

    closeMonthSetup() {
        document.getElementById('setup-modal').classList.add('hidden');
    },

    saveMonthSetup(e) {
        e.preventDefault();
        const year = parseInt(document.getElementById('setup-year').value);
        const month = parseInt(document.getElementById('setup-month').value);
        const days = parseInt(document.getElementById('setup-days').value);
        const startDay = parseInt(document.getElementById('setup-start-day').value);
        
        const key = `${year}-${month}`;
        this.customMonths[key] = { days, startDay };
        
        this.saveData();
        this.closeMonthSetup();
        
        // Refresh views to reflect changes
        this.onTrackerDateChange();
        if (this.currentTab === 'ledger') this.renderLedger();
        
        // Update header if needed
        this.updateDateHeader();
        
        alert(`Configuration for ${BS_CALENDAR.months[month-1]} ${year} saved!`);
    },

    selectCalendarDate(day) {
        if(day !== this.currentBsDay) {
            const delta = day - this.currentBsDay;
            this.changeDate(delta);
        }
        this.closeCalendarPicker();
    },

    updateDateHeader() {
        const wDay = BS_CALENDAR.weekdays[this.currentWDayIdx];
        const mName = BS_CALENDAR.months[this.currentBsMonth - 1];
        
        const dhWeekday = document.getElementById('dh-weekday');
        const dhDateStr = document.getElementById('dh-date-str');
        if (dhWeekday) dhWeekday.innerText = `Today is ${wDay}`;
        if (dhDateStr) dhDateStr.innerText = `${this.currentBsDay} ${mName} ${this.currentBsYear}`;
    },

    changeDate(delta) {
        if (delta !== 0) {
            const res = BS_CALENDAR.addDays(this.currentBsYear, this.currentBsMonth, this.currentBsDay, this.currentWDayIdx, delta);
            this.currentBsYear = res.year;
            this.currentBsMonth = res.month;
            this.currentBsDay = res.day;
            this.currentWDayIdx = res.wDayIdx;
        }
        this.updateDateHeader();
        this.onTrackerDateChange();
    },

    // --- UTILS ---
    getPrevDateStr(y, m, d, wIdx, delta) {
        let res = BS_CALENDAR.addDays(y, m, d, wIdx, delta);
        return `${res.year}-${String(res.month).padStart(2, '0')}-${String(res.day).padStart(2, '0')}`;
    },

    isSaturday(bsDateStr) {
        if (!bsDateStr) return false;
        const parts = bsDateStr.split('-');
        if (parts.length !== 3) return false;
        return BS_CALENDAR.getWDayIdx(parseInt(parts[0], 10), parseInt(parts[1], 10), parseInt(parts[2], 10)) === 6;
    },
    isSunday(bsDateStr) {
        if (!bsDateStr) return false;
        const parts = bsDateStr.split('-');
        if (parts.length !== 3) return false;
        return BS_CALENDAR.getWDayIdx(parseInt(parts[0], 10), parseInt(parts[1], 10), parseInt(parts[2], 10)) === 0;
    },

    timeToFloat(timeStr) {
        if (!timeStr) return 0;
        const parts = timeStr.split(':');
        return parseInt(parts[0], 10) + parseInt(parts[1], 10) / 60;
    },

    calcHours(s, e, isHolidayOrSat) {
        if (!s || !e) return { ot: 0, ut: isHolidayOrSat ? 0 : 8 };
        const st = this.timeToFloat(s);
        const et = this.timeToFloat(e);
        if (et <= st) return { ot: 0, ut: isHolidayOrSat ? 0 : 8 };
        
        if (isHolidayOrSat) {
            return { ot: Number((et - st).toFixed(2)), ut: 0 };
        }
        
        const standardStart = Math.max(9, st);
        const standardEnd = Math.min(17, et);
        const standardWork = Math.max(0, standardEnd - standardStart);
        
        const ut = 8 - standardWork;
        
        const earlyOT = Math.max(0, Math.min(9, et) - st);
        const lateOT = Math.max(0, et - Math.max(17, st));
        const ot = earlyOT + lateOT;
        
        return { ot: Number(ot.toFixed(2)), ut: Number(ut.toFixed(2)) };
    },

    // --- SHARED REPORTING LOGIC ---
    getWorkerMonthlyStats(worker, lYear, lMon) {
        const mStr = String(lMon).padStart(2, '0');
        const monthPref = `${lYear}-${mStr}`;
        
        let stats = {
            id: worker.id,
            name: worker.name,
            photo: worker.photo,
            baseSalary: worker.baseSalary,
            otRate: worker.otRate,
            hourlyRate: worker.hourlyRate,
            dailyRate: worker.baseSalary / 30,
            daysWorked: 0,
            totalOT: 0,
            totalUT: 0,
            punctualDays: 0,
            dailyLogs: {} 
        };
        
        Object.keys(this.trackStore).forEach(dateStr => {
            if (dateStr.startsWith(monthPref)) {
                const day = parseInt(dateStr.split('-')[2]);
                const dayObj = this.trackStore[dateStr];
                const isHolidayOrSat = dayObj.isHoliday; 
                
                const rec = dayObj.records[worker.id];
                const isAbsent = rec && rec.absent;
                const hasRecord = rec && rec.s && rec.e && !isAbsent;
                
                let ot = 0, ut = 0, sTime = '', eTime = '';
                
                if (hasRecord) {
                    stats.daysWorked += 1;
                    sTime = rec.s;
                    eTime = rec.e;
                    if (this.timeToFloat(sTime) <= 9.0) stats.punctualDays++;
                    
                    const h = this.calcHours(rec.s, rec.e, isHolidayOrSat);
                    ot = h.ot;
                    ut = h.ut;
                    stats.totalOT += ot;
                    stats.totalUT += ut;
                } else if(isHolidayOrSat) {
                   stats.daysWorked += 1;
                }
                
                stats.dailyLogs[day] = {
                    s: sTime, e: eTime,
                    ot: ot, ut: ut,
                    isHolSat: isHolidayOrSat,
                    isHol: dayObj.isHoliday,
                    present: hasRecord,
                    absent: isAbsent
                };
            }
        });
        
        stats.totalOT = Number(stats.totalOT.toFixed(2));
        stats.totalUT = Number(stats.totalUT.toFixed(2));
        stats.otPay = stats.totalOT * stats.otRate;
        stats.utDeduction = stats.totalUT * stats.hourlyRate;
        stats.finalPay = (stats.daysWorked * stats.dailyRate) + stats.otPay - stats.utDeduction;
        stats.punctualityPct = stats.daysWorked > 0 ? Math.round((stats.punctualDays / stats.daysWorked) * 100) : 0;
        
        return stats;
    },

    // --- STAFF TAB ---
    handlePhotoSelect(e) {
        const file = e.target.files[0];
        if(!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_SIZE = 150;
                let width = img.width;
                let height = img.height;

                const size = Math.min(width, height);
                canvas.width = MAX_SIZE;
                canvas.height = MAX_SIZE;
                
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, (width - size)/2, (height - size)/2, size, size, 0, 0, MAX_SIZE, MAX_SIZE);
                
                this.currentPhotoBase64 = canvas.toDataURL('image/jpeg', 0.7);
                const preview = document.getElementById('staff-photo-preview');
                preview.src = this.currentPhotoBase64;
                preview.classList.remove('hidden');
            }
            img.src = event.target.result;
        }
        reader.readAsDataURL(file);
    },

    updatePreviewRate() {
        const base = parseFloat(document.getElementById('staff-base').value) || 0;
        const rate = base / 30 / 8;
        document.getElementById('staff-preview-rate').innerText = `Rs.${Math.round(rate)}`;
    },

    handleStaffSubmit(e) {
        e.preventDefault();
        const idInput = document.getElementById('staff-id').value;
        const name = document.getElementById('staff-name').value;
        const base = parseFloat(document.getElementById('staff-base').value);
        const otRate = parseFloat(document.getElementById('staff-ot').value);
        const hourlyRate = base / 30 / 8;

        if (idInput) {
            const idx = this.staff.findIndex(s => s.id === idInput);
            if(idx > -1) {
                const oldPhoto = this.staff[idx].photo;
                this.staff[idx] = { id: idInput, name, baseSalary: base, otRate, hourlyRate, photo: this.currentPhotoBase64 || oldPhoto };
            }
        } else {
            this.staff.push({ id: Date.now().toString(), name, baseSalary: base, otRate, hourlyRate, photo: this.currentPhotoBase64 });
        }
        
        this.saveData();
        this.resetStaffForm();
        this.renderStaff();
    },

    resetStaffForm() {
        document.getElementById('staff-form').reset();
        document.getElementById('staff-id').value = '';
        document.getElementById('staff-form-title').innerHTML = `<svg class="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"></path></svg> Add New Worker`;
        document.getElementById('staff-submit-btn').innerText = 'Save Worker';
        document.getElementById('staff-cancel-btn').classList.add('hidden');
        document.getElementById('staff-preview-rate').innerText = 'Rs.0';
        
        this.currentPhotoBase64 = null;
        document.getElementById('staff-photo-preview').src = '';
        document.getElementById('staff-photo-preview').classList.add('hidden');
    },

    editStaff(id) {
        const s = this.staff.find(x => x.id === id);
        if(!s) return;
        document.getElementById('staff-id').value = s.id;
        document.getElementById('staff-name').value = s.name;
        document.getElementById('staff-base').value = s.baseSalary;
        document.getElementById('staff-ot').value = s.otRate;
        this.updatePreviewRate();
        
        this.currentPhotoBase64 = s.photo || null;
        const preview = document.getElementById('staff-photo-preview');
        if (s.photo) {
            preview.src = s.photo;
            preview.classList.remove('hidden');
        } else {
            preview.src = '';
            preview.classList.add('hidden');
        }
        
        document.getElementById('staff-form-title').innerText = 'Edit Worker';
        document.getElementById('staff-submit-btn').innerText = 'Update Worker';
        document.getElementById('staff-cancel-btn').classList.remove('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    deleteStaff(id) {
        if(confirm('Are you sure you want to delete this worker?')) {
            this.staff = this.staff.filter(s => s.id !== id);
            this.saveData();
            this.renderStaff();
            this.renderTracker(); 
        }
    },

    renderStaff() {
        const list = document.getElementById('staff-list');
        if (this.staff.length === 0) {
            list.innerHTML = `<div class="p-4 text-center text-slate-500 bg-white rounded-xl shadow-sm border border-slate-100">No staff added yet.</div>`;
            return;
        }
        list.innerHTML = this.staff.map(s => `
            <div class="glass-panel p-4 flex justify-between items-center group cursor-pointer hover:border-primary transition-colors" onclick="app.showWorkerProfile('${s.id}')">
                <div class="flex items-center gap-3">
                    ${this.getAvatarHtml(s.photo, s.name, 'w-12 h-12')}
                    <div>
                        <div class="font-bold text-slate-800">${s.name}</div>
                        <div class="text-xs text-slate-500 flex gap-2 mt-1">
                            <span class="bg-slate-100 px-2 py-0.5 rounded">Base: Rs.${s.baseSalary}</span>
                            <span class="bg-blue-50 text-blue-700 px-2 py-0.5 rounded">OT: Rs.${s.otRate}/hr</span>
                        </div>
                    </div>
                </div>
                <div class="flex gap-2" onclick="event.stopPropagation()">
                    <button onclick="app.editStaff('${s.id}')" class="p-2 text-slate-400 hover:text-primary hover:bg-blue-50 rounded-lg transition-colors"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg></button>
                    <button onclick="app.deleteStaff('${s.id}')" class="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg></button>
                </div>
            </div>
        `).join('');
    },

    // --- TRACKER TAB ---
    onTrackerDateChange() {
        this.currentDate = `${this.currentBsYear}-${String(this.currentBsMonth).padStart(2, '0')}-${String(this.currentBsDay).padStart(2, '0')}`;
        
        const isSaturday = (this.currentWDayIdx === 6);
        if (!this.trackStore[this.currentDate]) {
            this.trackStore[this.currentDate] = { isHoliday: isSaturday, records: {} };
        } else {
            if (isSaturday) this.trackStore[this.currentDate].isHoliday = true;
        }
        this.saveData();
        
        document.getElementById('public-holiday').checked = this.trackStore[this.currentDate].isHoliday;
        
        const isSaturdayOrHol = this.trackStore[this.currentDate].isHoliday;
        document.getElementById('tracker-saturday-warning').style.display = isSaturdayOrHol ? 'flex' : 'none';
        
        this.renderTracker();
    },

    onHolidayToggle() {
        if (!this.trackStore[this.currentDate]) return;
        this.trackStore[this.currentDate].isHoliday = document.getElementById('public-holiday').checked;
        this.saveData();
        this.onTrackerDateChange(); 
    },

    toggleAbsent(dateStr, staffId, isAbsent) {
        if (!this.trackStore[dateStr]) {
            this.trackStore[dateStr] = { isHoliday: this.isSaturday(dateStr), isSat: this.isSunday(dateStr), records: {} };
        }
        if (!this.trackStore[dateStr].records[staffId]) {
            this.trackStore[dateStr].records[staffId] = { s: '', e: '', absent: false };
        }
        this.trackStore[dateStr].records[staffId].absent = isAbsent;
        if (isAbsent) {
            this.trackStore[dateStr].records[staffId].s = '';
            this.trackStore[dateStr].records[staffId].e = '';
        }
        this.saveData();
        if (dateStr === this.currentDate) this.renderTracker();
    },

    confirmPrediction(dateStr, staffId, sTime, eTime) {
        if (!this.trackStore[dateStr]) {
            this.trackStore[dateStr] = { isHoliday: this.isSaturday(dateStr), isSat: this.isSunday(dateStr), records: {} };
        }
        if (!this.trackStore[dateStr].records[staffId]) {
            this.trackStore[dateStr].records[staffId] = { s: '', e: '' };
        }
        this.trackStore[dateStr].records[staffId].s = sTime;
        this.trackStore[dateStr].records[staffId].e = eTime;
        this.saveData();
        if (dateStr === this.currentDate) this.renderTracker();
    },

    updateTime(targetDateStr, staffId) {
        if (!this.trackStore[targetDateStr]) {
            this.trackStore[targetDateStr] = { isHoliday: this.isSaturday(targetDateStr), isSat: this.isSunday(targetDateStr), records: {} };
        }
        if (!this.trackStore[targetDateStr].records[staffId]) {
            this.trackStore[targetDateStr].records[staffId] = { s: '', e: '' };
        }
        const sVal = document.getElementById(`time-s-${staffId}`).value;
        const eVal = document.getElementById(`time-e-${staffId}`).value;
        this.trackStore[targetDateStr].records[staffId].s = sVal;
        this.trackStore[targetDateStr].records[staffId].e = eVal;
        this.saveData();
        
        if (targetDateStr === this.currentDate) this.renderTracker();
    },

    fillAllStandard() {
        if (this.staff.length === 0) return alert('Add staff first!');
        if (!this.trackStore[this.currentDate]) return;
        
        this.staff.forEach(s => {
            if (!this.trackStore[this.currentDate].records[s.id]) {
                this.trackStore[this.currentDate].records[s.id] = { s: '09:00', e: '17:00' };
            } else {
                this.trackStore[this.currentDate].records[s.id].s = '09:00';
                this.trackStore[this.currentDate].records[s.id].e = '17:00';
            }
        });
        
        this.saveData();
        this.renderTracker();
    },

    renderTracker() {
        const list = document.getElementById('tracker-list');
        const empty = document.getElementById('tracker-empty');
        
        if (this.staff.length === 0) {
            list.innerHTML = '';
            empty.classList.remove('hidden');
            return;
        }
        empty.classList.add('hidden');
        
        const isHolidayOrSat = document.getElementById('public-holiday').checked;
        const records = this.trackStore[this.currentDate].records || {};
        
        list.innerHTML = this.staff.map(s => {
            const actualRec = records[s.id];
            let rec = actualRec || { s: '', e: '', absent: false };
            let isPredicted = false;
            
            if (!rec.absent && (!actualRec || (!actualRec.s && !actualRec.e))) {
                const p1Date = app.getPrevDateStr(app.currentBsYear, app.currentBsMonth, app.currentBsDay, app.currentWDayIdx, -1);
                const p2Date = app.getPrevDateStr(app.currentBsYear, app.currentBsMonth, app.currentBsDay, app.currentWDayIdx, -2);
                const r1 = app.trackStore[p1Date]?.records?.[s.id];
                const r2 = app.trackStore[p2Date]?.records?.[s.id];
                
                if (r1 && r2 && r1.s && r1.e && r1.s === r2.s && r1.e === r2.e) {
                    rec = { s: r1.s, e: r1.e };
                    isPredicted = true;
                }
            }

            const hoursToCalc = isPredicted ? rec : (actualRec || {s:'', e:''});
            const hours = this.calcHours(hoursToCalc.s, hoursToCalc.e, isHolidayOrSat);
            
            let badge = '';
            if (rec.absent) {
                badge += `<span class="bg-red-100 text-red-700 font-bold px-2 py-1 rounded text-[10px] border border-red-200 uppercase tracking-widest flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-red-500"></span>Absent</span>`;
            } else {
                if (hours.ot > 0) badge += `<span class="bg-orange-100 text-orange-700 font-bold px-2 py-1 rounded text-xs border border-orange-200">OT: ${hours.ot}h</span>`;
                if (hours.ut > 0 && !isHolidayOrSat) badge += `<span class="bg-red-100 text-red-700 font-bold px-2 py-1 rounded text-xs border border-red-200">UT: ${hours.ut}h</span>`;
                if (hours.ot === 0 && hours.ut === 0 && hoursToCalc.s) badge += `<span class="bg-green-100 text-green-700 px-2 py-1 rounded text-xs font-bold border border-green-200 flex items-center gap-1"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path></svg></span>`;
            }

            if (document.getElementById('public-holiday').checked) {
                badge += ` <span class="bg-blue-100 text-blue-700 font-bold px-2 py-1 rounded text-[10px] border border-blue-200 ml-1">Paid Holiday</span>`;
            }

            let boxClass = isPredicted ? "bg-purple-50/40 border border-purple-200 shadow-sm" : "glass-panel";
            if (rec.absent) boxClass += " opacity-75 scale-[0.98]";

            let inputClassS = "time-input w-full text-lg font-medium cursor-pointer transition-all bg-white";
            let inputClassE = "time-input w-full text-lg font-medium cursor-pointer transition-all bg-white";
            
            if (rec.absent) {
                inputClassS += " opacity-50 cursor-not-allowed bg-slate-100 border-none text-slate-400";
                inputClassE += " opacity-50 cursor-not-allowed bg-slate-100 border-none text-slate-400";
            } else if (isPredicted) {
                inputClassS += " border-purple-300 text-purple-700 bg-purple-50 focus:ring-2 focus:ring-primary/20";
                inputClassE += " border-purple-300 text-purple-700 bg-purple-50 focus:ring-2 focus:ring-primary/20";
            } else {
                inputClassS += " border-slate-200 hover:border-primary focus:ring-2 focus:ring-primary/20";
                inputClassE += " border-slate-200 hover:border-primary focus:ring-2 focus:ring-primary/20";
            }

            let confirmBtnHTML = isPredicted ? `<button class="flex items-center gap-1 text-[10px] bg-purple-100 text-purple-700 px-2 py-0.5 rounded shadow-sm border border-purple-200 hover:bg-purple-200 hover:text-purple-800 transition-colors cursor-pointer" onclick="app.confirmPrediction('${this.currentDate}', '${s.id}', '${rec.s}', '${rec.e}')">✨ Smart Fill <span class="font-black">✓ Save</span></button>` : `<span class="text-primary cursor-pointer hover:underline" onclick="this.parentElement.parentElement.nextElementSibling.focus()">✎ Edit</span>`;
            if (rec.absent) confirmBtnHTML = "";

            let absentBtn = rec.absent 
                ? `<button class="p-1.5 text-red-500 bg-red-50 hover:bg-red-100 rounded-lg transition-colors border border-red-200 ml-2 shadow-sm" onclick="app.toggleAbsent('${this.currentDate}', '${s.id}', false)" title="Mark Present">
                     <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                   </button>` 
                : `<button class="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors ml-2" onclick="app.toggleAbsent('${this.currentDate}', '${s.id}', true)" title="Mark Absent">
                     <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"></path></svg>
                   </button>`;

            return `
                <div class="${boxClass} p-4 pb-5 flex flex-col gap-3 rounded-2xl transition-all duration-200">
                    <div class="flex justify-between items-center border-b ${isPredicted ? 'border-purple-100' : 'border-slate-100'} pb-2">
                        <div class="flex items-center gap-2 flex-1 cursor-pointer group" onclick="app.showWorkerProfile('${s.id}')">
                            ${this.getAvatarHtml(s.photo, s.name, 'w-8 h-8')}
                            <div class="font-bold ${rec.absent ? 'text-slate-500 line-through' : 'text-slate-800'} text-lg group-hover:text-primary transition-colors truncate">${s.name}</div>
                        </div>
                        <div class="flex items-center flex-shrink-0">
                            ${badge}
                            ${absentBtn}
                        </div>
                    </div>
                    <div class="flex gap-4">
                        <div class="flex-1 group">
                            <div class="text-[10px] font-bold text-slate-500 mb-1 flex justify-between items-center uppercase tracking-wider">Start Time <div>${confirmBtnHTML}</div></div>
                            <input type="time" id="time-s-${s.id}" value="${rec.s}" ${rec.absent ? 'disabled' : ''} onchange="app.updateTime('${this.currentDate}', '${s.id}')" class="${inputClassS}">
                        </div>
                        <div class="flex-1 group">
                            <div class="text-[10px] font-bold text-slate-500 mb-1 flex justify-between items-center uppercase tracking-wider">End Time <div>${rec.absent || isPredicted ? '' : '<span class="text-primary cursor-pointer hover:underline" onclick="this.parentElement.parentElement.nextElementSibling.focus()">✎ Edit</span>'}</div></div>
                            <input type="time" id="time-e-${s.id}" value="${rec.e}" ${rec.absent ? 'disabled' : ''} onchange="app.updateTime('${this.currentDate}', '${s.id}')" class="${inputClassE}">
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    },

    // --- WORKER PROFILE ---
    showWorkerProfile(id) {
        const worker = this.staff.find(s => s.id === id);
        if(!worker) return;
        this.selectedWorkerId = id;
        
        ['tracker', 'staff', 'ledger', 'profile'].forEach(t => {
            const view = document.getElementById(`view-${t}`);
            if(view) view.classList.add('hidden');
            const btn = document.getElementById(`tab-${t}`);
            if(btn) btn.className = 'flex-1 pb-2 text-center tab-inactive transition-colors';
        });
        document.getElementById('view-profile').classList.remove('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });

        const lYear = parseInt(document.getElementById('ledger-bs-year').value);
        const lMon = parseInt(document.getElementById('ledger-bs-month').value);
        
        document.getElementById('profile-avatar-container').innerHTML = this.getAvatarHtml(worker.photo, worker.name, 'w-12 h-12 shadow-sm');
        document.getElementById('profile-name').innerText = worker.name;
        document.getElementById('profile-month').innerText = `${BS_CALENDAR.months[lMon-1]} ${lYear}`;
        document.getElementById('profile-log-target').innerText = `${BS_CALENDAR.months[lMon-1]} ${lYear}`;
        
        const stats = this.getWorkerMonthlyStats(worker, lYear, lMon);
        
        document.getElementById('profile-days-worked').innerText = stats.daysWorked;
        document.getElementById('profile-total-ot').innerHTML = `${stats.totalOT} <span class="text-sm font-medium opacity-70 border-none">hrs</span>`;
        document.getElementById('profile-final-salary').innerText = `NPR ${Math.round(stats.finalPay)}`;
        document.getElementById('profile-punctuality').innerText = `${stats.punctualityPct}%`;

        const maxDays = BS_CALENDAR.getDaysInMonth(lYear, lMon);
        
        let tYear = this.currentBsYear, tMon = this.currentBsMonth, tDay = this.currentBsDay, tW = this.currentWDayIdx;
        while(tYear > lYear || (tYear === lYear && tMon > lMon) || (tYear === lYear && tMon === lMon && tDay > 1)) {
            const res = BS_CALENDAR.addDays(tYear, tMon, tDay, tW, -1);
            tYear = res.year; tMon = res.month; tDay = res.day; tW = res.wDayIdx;
        }
        while(tYear < lYear || (tYear === lYear && tMon < lMon)) {
            const res = BS_CALENDAR.addDays(tYear, tMon, tDay, tW, 1);
            tYear = res.year; tMon = res.month; tDay = res.day; tW = res.wDayIdx;
        }
        const firstDayWDay = tW;

        let cgHtml = '';
        for(let i=0; i<firstDayWDay; i++) cgHtml += `<div></div>`;
        let logHtml = '';

        for(let d=1; d<=maxDays; d++) {
            const rec = stats.dailyLogs[d];
            let dotColor = 'bg-slate-100 text-slate-400';
            
            if (rec) {
                if (rec.present) {
                    dotColor = 'bg-green-500 text-white shadow-sm shadow-green-500/30 font-black';
                } else if (rec.absent) {
                    dotColor = rec.isHolSat ? 'bg-orange-400 text-white shadow-sm shadow-orange-400/30' : 'bg-red-500 text-white shadow-sm shadow-red-500/30';
                } else if(rec.isHolSat) {
                    dotColor = 'bg-blue-400 text-white shadow-sm shadow-blue-400/30';
                } else {
                    dotColor = 'bg-red-500 text-white shadow-sm shadow-red-500/30';
                }
            } else {
                 const currentWd = (firstDayWDay + (d - 1)) % 7;
                 if(currentWd === 6) dotColor = 'bg-blue-400 text-white shadow-sm shadow-blue-400/30'; 
            }
            
            cgHtml += `<div class="aspect-square flex items-center justify-center rounded-lg ${dotColor}">${d}</div>`;
            
            if(rec && rec.present) {
                logHtml += `
                    <tr class="hover:bg-slate-50 transition-colors">
                        <td class="p-3 border-r border-slate-100 font-medium text-slate-700">${d}</td>
                        <td class="p-3 text-center text-slate-600">${rec.s}</td>
                        <td class="p-3 text-center border-r border-slate-100 text-slate-600">${rec.e}</td>
                        <td class="p-3 text-right font-medium ${rec.ot > 0 ? 'text-orange-600' : 'text-slate-400'}">${rec.ot > 0 ? rec.ot : '-'}</td>
                        <td class="p-3 text-right font-medium ${rec.ut > 0 ? 'text-red-500' : 'text-slate-400'}">${rec.ut > 0 ? rec.ut : '-'}</td>
                    </tr>
                `;
            } else if (rec && rec.absent) {
                const holSuffix = rec.isHol ? ' <span class="text-blue-500">(Paid Holiday)</span>' : '';
                logHtml += `<tr class="bg-red-50/20"><td class="p-3 border-r border-slate-100 font-medium text-slate-700">${d}</td><td colspan="4" class="p-3 text-center text-xs text-red-500 font-medium tracking-widest uppercase">Marked Absent${holSuffix}</td></tr>`;
            } else if (rec && rec.isHol) {
                logHtml += `<tr class="bg-blue-50/50"><td class="p-3 border-r border-slate-100 font-medium text-slate-700">${d}</td><td colspan="4" class="p-3 text-center text-xs text-blue-600 font-medium tracking-widest uppercase">Holiday / Saturday OFF</td></tr>`;
            } else {
                logHtml += `<tr><td class="p-3 border-r border-slate-100 font-medium text-slate-700">${d}</td><td colspan="4" class="p-3 text-center text-xs text-red-500 font-medium tracking-widest uppercase">Absent</td></tr>`;
            }
        }
        document.getElementById('profile-cal-grid').innerHTML = cgHtml;
        document.getElementById('profile-log-table').innerHTML = logHtml;
        
        document.getElementById('profile-export-btn').onclick = () => { this.exportProfileReport(worker, stats, `${BS_CALENDAR.months[lMon-1]}_${lYear}`); };
    },

    exportProfileReport(worker, stats, monthLabel) {
        if (!window.XLSX) return alert("Excel library not loaded. Ensure you're online.");
        const wb = XLSX.utils.book_new();
        const wsData = [
            [`Worker Profile: ${worker.name}`, `Month: ${monthLabel}`],
            [],
            ["Summary Stats"],
            ["Base Salary", `NPR ${worker.baseSalary}`],
            ["Days Worked", stats.daysWorked],
            ["Total OT", `${stats.totalOT} hrs`],
            ["Total Undertimes", `${stats.totalUT} hrs`],
            ["Punctuality", `${stats.punctualityPct}%`],
            ["Final Pay", `NPR ${Math.round(stats.finalPay)}`],
            [],
            ["Detailed Log"],
            ["Date", "In", "Out", "OT (hrs)", "UT (hrs)"]
        ];
        
        const y = parseInt(monthLabel.split('_')[1]);
        const m = BS_CALENDAR.months.indexOf(monthLabel.split('_')[0]) + 1;
        const maxDays = BS_CALENDAR.getDaysInMonth(y, m);
        
        for(let d=1; d<=maxDays; d++) {
            const rec = stats.dailyLogs[d];
            if(rec && rec.present) {
                wsData.push([d, rec.s, rec.e, rec.ot, rec.ut]);
            } else if (rec && rec.absent) {
                wsData.push([d, "MARKED ABSENT", rec.isHol ? "PAID HOLIDAY" : "UNPAID", 0, 0]);
            } else if(rec && rec.isHol) {
                 wsData.push([d, "OFF", "OFF", 0, 0]);
            } else {
                 wsData.push([d, "ABSENT", "ABSENT", 0, 0]);
            }
        }
        
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        XLSX.utils.book_append_sheet(wb, ws, `Report`);
        XLSX.writeFile(wb, `${worker.name.replace(/\s+/g, '_')}_${monthLabel}.xlsx`);
    },

    // --- LEDGER TAB ---
    renderLedger() {
        const lYear = parseInt(document.getElementById('ledger-bs-year').value);
        const lMon = parseInt(document.getElementById('ledger-bs-month').value);
        const list = document.getElementById('ledger-list');
        
        const report = this.staff.map(w => this.getWorkerMonthlyStats(w, lYear, lMon));
        document.getElementById('ledger-count').innerText = `${report.length} staff`;
        
        if (report.length === 0) {
           list.innerHTML = `<div class="p-5 text-center text-slate-500 bg-white rounded-xl shadow-sm border border-slate-100 italic">Add staff members to see ledger calculations.</div>`;
           return;
        }

        list.innerHTML = report.map(r => `
            <div class="glass-panel overflow-hidden border border-slate-200 cursor-pointer hover:border-primary transition-colors hover:shadow-md" onclick="app.showWorkerProfile('${r.id}')">
                <div class="bg-slate-50 p-4 border-b border-slate-200 flex justify-between items-center group">
                    <div class="flex items-center gap-3">
                        ${this.getAvatarHtml(r.photo, r.name, 'w-10 h-10')}
                        <div>
                            <h4 class="font-bold text-slate-800 text-lg group-hover:text-primary transition-colors">${r.name}</h4>
                            <div class="text-xs text-slate-500 mt-1">Base: NPR ${r.baseSalary} (Rate: NPR ${Math.round(r.dailyRate)}/day)</div>
                        </div>
                    </div>
                    <svg class="w-5 h-5 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg>
                </div>
                <div class="p-4 flex gap-2 text-center divide-x divide-slate-100">
                    <div class="flex-1">
                        <div class="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Days Worked</div>
                        <div class="font-bold text-slate-700">${r.daysWorked}</div>
                        <div class="text-xs font-medium text-slate-500">Rs.${Math.round(r.daysWorked * r.dailyRate)}</div>
                    </div>
                    <div class="flex-1 pl-2">
                        <div class="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Total OT</div>
                        <div class="font-bold text-orange-600">${r.totalOT} hrs</div>
                        <div class="text-xs font-medium text-orange-800/60">+ Rs.${Math.round(r.otPay)}</div>
                    </div>
                    <div class="flex-1 pl-2">
                        <div class="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Undertime</div>
                        <div class="font-bold text-red-600">${r.totalUT} hrs</div>
                        <div class="text-xs font-medium text-red-800/60">- Rs.${Math.round(r.utDeduction)}</div>
                    </div>
                </div>
                <div class="bg-primary/5 p-4 flex justify-between items-center border-t border-primary/10">
                    <span class="font-bold text-sm text-slate-700">Final Salary</span>
                    <span class="font-black text-xl text-primary">NPR ${Math.round(r.finalPay)}</span>
                </div>
            </div>
        `).join('');
    },

    // --- MONTH SETUP ---
    openMonthSetup() {
        document.getElementById('setup-year').value = this.currentBsYear;
        document.getElementById('setup-month').value = this.currentBsMonth;
        document.getElementById('setup-days').value = BS_CALENDAR.getDaysInMonth(this.currentBsYear, this.currentBsMonth);
        document.getElementById('setup-start-day').value = BS_CALENDAR.getStartDay(this.currentBsYear, this.currentBsMonth);
        document.getElementById('setup-modal').classList.remove('hidden');
    },

    closeMonthSetup() {
        document.getElementById('setup-modal').classList.add('hidden');
    },

    saveMonthSetup(e) {
        e.preventDefault();
        const year = parseInt(document.getElementById('setup-year').value);
        const month = parseInt(document.getElementById('setup-month').value);
        const days = parseInt(document.getElementById('setup-days').value);
        const startDay = parseInt(document.getElementById('setup-start-day').value);

        const key = `${year}-${month}`;
        this.customMonths[key] = { days, startDay };
        
        this.saveData();
        this.closeMonthSetup();
        
        // Refresh UI
        this.currentWDayIdx = BS_CALENDAR.getWDayIdx(this.currentBsYear, this.currentBsMonth, this.currentBsDay);
        this.updateDateHeader();
        this.onTrackerDateChange();
        this.renderLedger();
        
        alert(`Config saved for ${BS_CALENDAR.months[month-1]} ${year}!`);
    },

    exportExcel() {
        if (!window.XLSX) return alert("Excel library not loaded. Ensure you're online.");
        const lYear = parseInt(document.getElementById('ledger-bs-year').value);
        const lMon = parseInt(document.getElementById('ledger-bs-month').value);
        const monthPref = `${BS_CALENDAR.months[lMon - 1]} ${lYear}`;
        
        const report = this.staff.map(w => this.getWorkerMonthlyStats(w, lYear, lMon));
        
        const wb = XLSX.utils.book_new();
        const wsData = [
            ["Staff Name", "Base Salary (NPR)", "Days Worked", "Base Pay (NPR)", "Total OT (hrs)", "OT Pay (NPR)", "Undertime (hrs)", "Undertime Deduction (NPR)", "Punctuality", "Final Payable Month Salary (NPR)"]
        ];
        
        report.forEach(r => {
            wsData.push([
                r.name, 
                r.baseSalary, 
                r.daysWorked,
                Math.round(r.daysWorked * r.dailyRate),
                r.totalOT, 
                Math.round(r.otPay), 
                r.totalUT, 
                Math.round(r.utDeduction), 
                `${r.punctualityPct}%`,
                Math.round(r.finalPay)
            ]);
        });
        
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        XLSX.utils.book_append_sheet(wb, ws, `Salary`);
        XLSX.writeFile(wb, `Workshop_Salary_Ledger_${monthPref.replace(/\s+/g,'_')}.xlsx`);
    }
};

document.addEventListener('DOMContentLoaded', () => {
    app.init();
});

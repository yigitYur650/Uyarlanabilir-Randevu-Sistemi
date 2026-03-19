// ============================================================
// --- 1. AYARLAR ---
// ============================================================

const SUPABASE_URL = "https://fwzjebknrsyjrhrsvlml.supabase.co"; 
// Senin verdiğin uzun anahtar:
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ3emplYmtucnN5anJocnN2bG1sIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQzNTQyNTgsImV4cCI6MjA3OTkzMDI1OH0.cAwsvFQXOzXYTTpsxEf22u4eLDeJ7MLo3ZCdbrS2cWw"; 

// EmailJS Ayarları
const EMAIL_PUBLIC_KEY = "Ebad5iiugVP0eAafl"; 
const EMAIL_SERVICE_ID = "service_ou4gy8d"; 

const NOTIFICATION_TEMPLATE_ID = "template_b7rkllp"; // Diyetisyene giden "Yeni Randevu" maili
// DİKKAT: Buraya "Doğrulama Kodu" şablonunun ID'sini yazmalısın:
const VERIFY_TEMPLATE_ID = "template_a4i10em"; 

// ============================================================
// --- 2. BAŞLATMA VE DOM ELEMENTLERİ ---
// ============================================================

(function() { emailjs.init(EMAIL_PUBLIC_KEY); })();
const { createClient } = supabase;
const supabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY);

// Ana Elementler
const timeSlotsContainer = document.getElementById('timeSlots');
const dateInput = document.getElementById('dateInput');
const submitBtn = document.getElementById('submitBtn');
const nameInput = document.getElementById('name');
const phoneInput = document.getElementById('phone');
const emailInput = document.getElementById('email');
const formSection = document.getElementById('form-section');
const loadingSection = document.getElementById('loading-section');
const successSection = document.getElementById('success-section');

// Modal (Popup) Elementleri
const verifyModal = document.getElementById('verify-modal');
const verifyBtn = document.getElementById('verifyBtn');
const cancelBtn = document.getElementById('cancelBtn');
const verifyInput = document.getElementById('verificationCodeInput');
const displayEmailSpan = document.getElementById('display-email');

let selectedTime = null;
let generatedCode = null; // Doğrulama kodunu burada tutacağız

// ============================================================
// --- 3. YARDIMCI FONKSİYONLAR ---
// ============================================================

// Telefonu Temizle (05XX...)
function formatPhoneNumber(phone) {
    let clean = phone.replace(/\D/g, '');
    if (clean.length === 12 && clean.startsWith('90')) clean = clean.substring(1);
    if (clean.length === 10) clean = '0' + clean;
    if (clean.length === 11 && clean.startsWith('05')) return clean;
    return null;
}

// Bugünün Tarihi (YYYY-MM-DD)
function getLocalTodayString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// Butonu Eski Haline Getir
function resetButton() {
    submitBtn.disabled = false;
    submitBtn.innerHTML = 'Randevuyu Onayla <i class="fa-solid fa-check"></i>';
}

// ============================================================
// --- 4. İŞ KURALLARI (BUSINESS LOGIC) ---
// ============================================================

// KURAL: 14 Gün Kontrolü
async function checkLastAppointment(standardPhone, newDate) {
    const { data, error } = await supabaseClient
        .from('appointments')
        .select('appointment_date')
        .eq('client_phone', standardPhone)
        .order('appointment_date', { ascending: false })
        .limit(1);

    if (error || !data || data.length === 0) return true;

    const lastDate = new Date(data[0].appointment_date);
    const targetDate = new Date(newDate);
    const diffTime = Math.abs(targetDate - lastDate);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 

    if (diffDays < 14) return false;
    return true;
}

// Veritabanından Dolu Saatleri Çek
async function getBookedSlots(date) {
    const { data, error } = await supabaseClient
        .from('appointments')
        .select('appointment_time')
        .eq('appointment_date', date);
    if (error) return [];
    return data.map(item => item.appointment_time);
}

// Saatleri Ekrana Çiz (Pazar günü ve Geçmiş saat kontrolü dahil)
async function createTimeSlots() {
    timeSlotsContainer.innerHTML = "<p>Yükleniyor...</p>";
    
    const selectedDateStr = dateInput.value;
    const dateObj = new Date(selectedDateStr);
    const dayOfWeek = dateObj.getDay(); 

    // KURAL: Pazar Günü Kapalı
    if (dayOfWeek === 0) {
        timeSlotsContainer.innerHTML = "<div style='grid-column: span 3; text-align:center; color:#e74c3c; font-size:14px; padding:10px; background:#fadbd8; border-radius:8px;'><b>Pazar günleri kapalıyız.</b></div>";
        selectedTime = null; return;
    }

    const startHour = 12; const endHour = 20;
    const bookedSlots = await getBookedSlots(selectedDateStr);
    const now = new Date();
    const currentHour = now.getHours();
    const todayString = getLocalTodayString();
    
    timeSlotsContainer.innerHTML = ""; 
    for (let i = startHour; i <= endHour; i++) {
        const btn = document.createElement('button');
        const timeString = `${i}:00`;
        btn.className = 'time-btn';
        btn.innerText = timeString;

        // Dolu mu?
        if (bookedSlots.includes(timeString)) {
            btn.classList.add('disabled'); btn.innerText = "Dolu";
        } 
        // Geçmiş saat mi?
        else if (selectedDateStr === todayString && i <= currentHour) {
            btn.classList.add('disabled'); btn.innerText = "Geçti"; btn.style.opacity = "0.5";
        }
        else {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.time-btn').forEach(b => {
                    if (!b.classList.contains('disabled')) b.classList.remove('selected');
                });
                btn.classList.add('selected'); selectedTime = timeString;
            });
        }
        timeSlotsContainer.appendChild(btn);
    }
}

// Takvim Sınırları (Bugün - 30 Gün Sonrası)
const todayStr = getLocalTodayString();
dateInput.setAttribute('min', todayStr); dateInput.value = todayStr;
const maxDate = new Date(); maxDate.setDate(maxDate.getDate() + 30);
dateInput.setAttribute('max', maxDate.toISOString().split('T')[0]);
dateInput.addEventListener('change', () => { selectedTime = null; createTimeSlots(); });
createTimeSlots();

// ============================================================
// --- 5. AŞAMA 1: KOD GÖNDERME (SUBMIT BUTTON) ---
// ============================================================

submitBtn.addEventListener('click', async () => {
    const name = nameInput.value.trim();
    const rawPhone = phoneInput.value.trim();
    const email = emailInput.value.trim();
    const date = dateInput.value;

    if (!name || !rawPhone || !email || !selectedTime || !date) {
        alert("Lütfen tüm alanları doldurunuz."); return;
    }

    const standardPhone = formatPhoneNumber(rawPhone);
    if (!standardPhone) {
        alert("Geçersiz telefon numarası."); return;
    }

    // Butonu Kilitle
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Kontrol Ediliyor...';

    // 14 Gün Kuralı Kontrolü
    const isAllowed = await checkLastAppointment(standardPhone, date);
    if (!isAllowed) {
        alert("⚠️ İki randevu arasında en az 14 gün geçmelidir.");
        resetButton(); return;
    }

    // Kod Üret ve Mail At
    generatedCode = Math.floor(100000 + Math.random() * 900000);

    const verifyParams = {
        client_name: name,
        client_email: email, 
        code: generatedCode
    };

    submitBtn.innerHTML = '<i class="fa-solid fa-envelope"></i> Kod Gönderiliyor...';

    emailjs.send(EMAIL_SERVICE_ID, VERIFY_TEMPLATE_ID, verifyParams)
        .then(() => {
            // Popup Aç
            displayEmailSpan.innerText = email;
            verifyModal.style.display = "flex";
            resetButton(); // Ana butonu düzelt
        }, (err) => {
            alert("Doğrulama kodu gönderilemedi. Lütfen mail adresinizi kontrol edin.");
            console.log(err);
            resetButton();
        });
});

// ============================================================
// --- 6. AŞAMA 2: DOĞRULAMA VE KAYIT (VERIFY BUTTON) ---
// ============================================================

verifyBtn.addEventListener('click', async () => {
    const enteredCode = verifyInput.value.trim();

    // Kod Yanlışsa
    if (enteredCode != generatedCode) {
        alert("❌ Hatalı Kod! Lütfen mailinizi kontrol edip tekrar deneyin.");
        verifyInput.style.borderColor = "red";
        return;
    }

    // Kod Doğruysa -> Kayıt Başlar
    verifyModal.style.display = "none"; 
    formSection.style.display = 'none';
    loadingSection.style.display = 'block';

    const name = nameInput.value.trim();
    const rawPhone = phoneInput.value.trim();
    const standardPhone = formatPhoneNumber(rawPhone);
    const email = emailInput.value.trim();
    const date = dateInput.value;

    // --- VERİTABANI KAYDI (Race Condition Kontrolü Burada!) ---
    const { error: dbError } = await supabaseClient
        .from('appointments')
        .insert([{ 
            client_name: name, 
            client_phone: standardPhone,
            client_email: email,
            appointment_date: date,
            appointment_time: selectedTime
        }]);

    // --- HATA YÖNETİMİ ---
    if (dbError) {
        // Hata Kodu 23505 = UNIQUE CONSTRAINT VIOLATION (Aynı kayıt var)
        if (dbError.code === '23505') {
            alert("🛑 ÇOK GEÇ KALDIN!\n\nMaalesef sen kodu girerken bu saati başkası aldı.\nLütfen sayfayı yenile ve başka bir saat seç.");
        } else {
            alert("Sistem Hatası: " + dbError.message);
        }
        
        // Hata olunca başa dön
        loadingSection.style.display = 'none';
        formSection.style.display = 'block';
        createTimeSlots(); // Saatleri yenile (Dolu görünsün)
        return;
    }

    // --- BAŞARILI İSE BİLDİRİM MAİLİ ---
    const notificationParams = { 
        from_name: name, 
        phone_number: standardPhone, 
        client_email: email,
        date: date, 
        time: selectedTime 
    };
    
    emailjs.send(EMAIL_SERVICE_ID, NOTIFICATION_TEMPLATE_ID, notificationParams)
        .then(() => {
            loadingSection.style.display = 'none'; successSection.style.display = 'block';
        }, (err) => {
            // Mail gitmese bile kayıt başarılı
            loadingSection.style.display = 'none'; successSection.style.display = 'block';
        });
});

// İptal Butonu
cancelBtn.addEventListener('click', () => {
    verifyModal.style.display = "none";
});

// ============================================================
// --- 7. DARK MODE ---
// ============================================================
const themeToggleBtn = document.getElementById('themeToggle');
const body = document.body;
const icon = themeToggleBtn.querySelector('i');
const savedTheme = localStorage.getItem('theme');

if (savedTheme === 'dark') { body.classList.add('dark-mode'); icon.classList.replace('fa-moon', 'fa-sun'); }

themeToggleBtn.addEventListener('click', () => {
    body.classList.toggle('dark-mode');
    if (body.classList.contains('dark-mode')) {
        icon.classList.replace('fa-moon', 'fa-sun'); localStorage.setItem('theme', 'dark');
    } else {
        icon.classList.replace('fa-sun', 'fa-moon'); localStorage.setItem('theme', 'light');
    }
});
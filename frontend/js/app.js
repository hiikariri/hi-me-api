// HI-ME EHR Frontend JavaScript
// API Client and UI Management

// Configuration
const API_BASE_URL = 'http://10.28.20.45:8913';

// Token management
class TokenManager {
    static setToken(token) {
        localStorage.setItem('hime_token', token);
    }

    static getToken() {
        return localStorage.getItem('hime_token');
    }

    static removeToken() {
        localStorage.removeItem('hime_token');
    }

    static setUserData(userData) {
        localStorage.setItem('hime_user', JSON.stringify(userData));
    }

    static getUserData() {
        const userData = localStorage.getItem('hime_user');
        return userData ? JSON.parse(userData) : null;
    }

    static clearUserData() {
        localStorage.removeItem('hime_user');
    }

    static logout() {
        this.removeToken();
        this.clearUserData();
        window.location.href = '/';
    }
}

// API Client
class HIMEAPIClient {
    constructor() {
        this.baseURL = API_BASE_URL;
    }

    async request(endpoint, options = {}) {
        const url = `${this.baseURL}${endpoint}`;
        const token = TokenManager.getToken();
        
        const config = {
            headers: {
                'Content-Type': 'application/json',
                ...(token && { 'Authorization': `Bearer ${token}` })
            },
            ...options
        };

        if (config.body && typeof config.body === 'object') {
            config.body = JSON.stringify(config.body);
        }

        try {
            const response = await fetch(url, config);
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || `HTTP ${response.status}`);
            }

            return data;
        } catch (error) {
            console.error('API request failed:', error);
            throw error;
        }
    }

    // Authentication
    async login(email, password, role) {
        const endpoint = role === 'admin' ? '/admin/login' : '/patient/login';
        return this.request(endpoint, {
            method: 'POST',
            body: { email_address: email, password }
        });
    }

    async registerPatient(patientData) {
        return this.request('/patient/register', {
            method: 'POST',
            body: patientData
        });
    }

    // Admin endpoints
    async getPatients(page = 1, per_page = 10) {
        return this.request(`/admin/patients?page=${page}&per_page=${per_page}`);
    }

    async searchPatients(query) {
        return this.request(`/admin/patients/search?q=${encodeURIComponent(query)}`);
    }

    async getBookings(page = 1, per_page = 10) {
        return this.request(`/admin/bookings?page=${page}&per_page=${per_page}`);
    }

    async updateBookingStatus(bookingId, status) {
        return this.request(`/admin/bookings/${bookingId}/status`, {
            method: 'PUT',
            body: { status }
        });
    }

    async getScreenings(page = 1, per_page = 10) {
        return this.request(`/admin/screenings?page=${page}&per_page=${per_page}`);
    }

    async getSystemStats() {
        return this.request('/admin/stats');
    }

    // Patient endpoints
    async getPatientProfile() {
        return this.request('/patient/profile');
    }

    async updatePatientProfile(profileData) {
        return this.request('/patient/profile', {
            method: 'PUT',
            body: profileData
        });
    }

    async getPatientBookings() {
        return this.request('/patient/bookings');
    }

    async createBooking(bookingData) {
        return this.request('/patient/bookings', {
            method: 'POST',
            body: bookingData
        });
    }

    async getPatientScreenings() {
        return this.request('/patient/screenings');
    }

    async createScreening(screeningData) {
        return this.request('/patient/screenings', {
            method: 'POST',
            body: screeningData
        });
    }
}

// Initialize API client
const apiClient = new HIMEAPIClient();

// Login page functionality
if (window.location.pathname === '/' || window.location.pathname.includes('index.html')) {
    document.addEventListener('DOMContentLoaded', function() {
        // Tab switching
        const tabButtons = document.querySelectorAll('.tab-btn');
        const loginForms = document.querySelectorAll('.login-form');

        tabButtons.forEach(button => {
            button.addEventListener('click', () => {
                const targetForm = button.dataset.tab;
                
                // Update tab buttons
                tabButtons.forEach(btn => btn.classList.remove('active'));
                button.classList.add('active');
                
                // Update forms
                loginForms.forEach(form => form.classList.remove('active'));
                document.getElementById(targetForm).classList.add('active');
            });
        });

        // Login form handlers
        document.getElementById('admin-login-form').addEventListener('submit', handleLogin);
        document.getElementById('patient-login-form').addEventListener('submit', handleLogin);
        document.getElementById('register-form').addEventListener('submit', handleRegistration);

        // Modal handlers
        const registerModal = document.getElementById('register-modal');
        const registerBtn = document.getElementById('register-btn');
        const closeModal = document.querySelector('.close');

        registerBtn?.addEventListener('click', () => {
            registerModal.classList.add('active');
        });

        closeModal?.addEventListener('click', () => {
            registerModal.classList.remove('active');
        });

        window.addEventListener('click', (e) => {
            if (e.target === registerModal) {
                registerModal.classList.remove('active');
            }
        });

        // Check if already logged in
        if (TokenManager.getToken()) {
            const userData = TokenManager.getUserData();
            if (userData?.role === 'admin') {
                window.location.href = 'admin.html';
            } else {
                window.location.href = 'patient.html';
            }
        }
    });
}

// Handle login
async function handleLogin(e) {
    e.preventDefault();
    
    const form = e.target;
    const formData = new FormData(form);
    const email = formData.get('email');
    const password = formData.get('password');
    const role = form.id.includes('admin') ? 'admin' : 'patient';
    
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Signing in...';
    submitBtn.disabled = true;

    try {
        const response = await apiClient.login(email, password, role);
        
        if (response.access_token) {
            TokenManager.setToken(response.access_token);
            TokenManager.setUserData({
                role: role,
                email: email,
                ...response.user
            });
            
            // Redirect based on role
            if (role === 'admin') {
                window.location.href = 'admin.html';
            } else {
                window.location.href = 'patient.html';
            }
        }
    } catch (error) {
        showError(form, error.message);
    } finally {
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = false;
    }
}

// Handle registration
async function handleRegistration(e) {
    e.preventDefault();
    
    const form = e.target;
    const formData = new FormData(form);
    
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating account...';
    submitBtn.disabled = true;

    try {
        const patientData = {
            name: formData.get('name'),
            email_address: formData.get('email'),
            password: formData.get('password'),
            phone_number: formData.get('phone'),
            address: formData.get('address'),
            date_of_birth: formData.get('dob'),
            gender: formData.get('gender'),
            emergency_contact_name: formData.get('emergency_name'),
            emergency_contact_phone: formData.get('emergency_phone')
        };

        const response = await apiClient.registerPatient(patientData);
        
        if (response.message) {
            alert('Registration successful! Please login with your credentials.');
            document.getElementById('register-modal').classList.remove('active');
            form.reset();
        }
    } catch (error) {
        showError(form, error.message);
    } finally {
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = false;
    }
}

// Dashboard functionality
if (window.location.pathname.includes('admin.html') || window.location.pathname.includes('patient.html')) {
    document.addEventListener('DOMContentLoaded', initializeDashboard);
}

function initializeDashboard() {
    // Check authentication
    if (!TokenManager.getToken()) {
        window.location.href = '/';
        return;
    }

    // Setup logout handler
    document.getElementById('logout-btn')?.addEventListener('click', TokenManager.logout);

    // Setup navigation
    setupNavigation();

    // Load initial data
    loadDashboardData();
}

function setupNavigation() {
    const menuItems = document.querySelectorAll('.menu-item');
    const contentSections = document.querySelectorAll('.content-section');

    menuItems.forEach(item => {
        item.addEventListener('click', () => {
            const sectionId = item.dataset.section;
            
            // Update menu items
            menuItems.forEach(menu => menu.classList.remove('active'));
            item.classList.add('active');
            
            // Update content sections
            contentSections.forEach(section => section.classList.remove('active'));
            document.getElementById(sectionId).classList.add('active');
            
            // Load section-specific data
            loadSectionData(sectionId);
        });
    });
}

async function loadDashboardData() {
    const userData = TokenManager.getUserData();
    
    if (userData?.role === 'admin') {
        await loadAdminDashboard();
    } else {
        await loadPatientDashboard();
    }
}

async function loadAdminDashboard() {
    try {
        // Load system statistics
        const stats = await apiClient.getSystemStats();
        updateStatsCards(stats);
        
        // Load patients table
        const patients = await apiClient.getPatients();
        updatePatientsTable(patients);
        
        // Load bookings table
        const bookings = await apiClient.getBookings();
        updateBookingsTable(bookings);
        
        // Initialize charts
        initializeCharts(stats);
        
    } catch (error) {
        console.error('Failed to load admin dashboard:', error);
    }
}

async function loadPatientDashboard() {
    try {
        // Load patient profile
        const profile = await apiClient.getPatientProfile();
        updatePatientProfile(profile);
        
        // Load patient bookings
        const bookings = await apiClient.getPatientBookings();
        updatePatientBookings(bookings);
        
        // Load patient screenings
        const screenings = await apiClient.getPatientScreenings();
        updatePatientScreenings(screenings);
        updateHealthSummary(screenings);
        
    } catch (error) {
        console.error('Failed to load patient dashboard:', error);
    }
}

function updateStatsCards(stats) {
    const statsMap = {
        'total-patients': stats.total_patients,
        'total-appointments': stats.total_bookings,
        'total-screenings': stats.total_screenings,
        'today-appointments': stats.today_bookings
    };
    
    Object.entries(statsMap).forEach(([id, value]) => {
        const element = document.getElementById(id);
        if (element) element.textContent = value || 0;
    });
}

function updatePatientsTable(patientsData) {
    const tbody = document.getElementById('patients-tbody');
    if (!tbody) return;
    
    tbody.innerHTML = patientsData.patients.map(patient => `
        <tr>
            <td>${patient.patient_code}</td>
            <td>${patient.name}</td>
            <td>${patient.email_address}</td>
            <td>${patient.phone_number || 'N/A'}</td>
            <td>${formatDate(patient.date_of_birth)}</td>
            <td>
                <span class="patient-status status-active">Active</span>
            </td>
        </tr>
    `).join('');
    
    // Update pagination
    updatePagination('patients', patientsData);
}

function updateBookingsTable(bookingsData) {
    const tbody = document.getElementById('bookings-tbody');
    if (!tbody) return;
    
    tbody.innerHTML = bookingsData.bookings.map(booking => `
        <tr>
            <td>${booking.patient_code || 'N/A'}</td>
            <td>${booking.patient_name || 'N/A'}</td>
            <td>${formatDate(booking.appointment_date)}</td>
            <td>${booking.appointment_time}</td>
            <td>
                <span class="appointment-status status-${booking.status.toLowerCase()}">
                    ${booking.status}
                </span>
            </td>
            <td>
                <select onchange="updateBookingStatus('${booking.booking_id}', this.value)">
                    <option value="Scheduled" ${booking.status === 'Scheduled' ? 'selected' : ''}>Scheduled</option>
                    <option value="Confirmed" ${booking.status === 'Confirmed' ? 'selected' : ''}>Confirmed</option>
                    <option value="Completed" ${booking.status === 'Completed' ? 'selected' : ''}>Completed</option>
                    <option value="Cancelled" ${booking.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
                </select>
            </td>
        </tr>
    `).join('');
    
    updatePagination('bookings', bookingsData);
}

function updatePatientProfile(profile) {
    const profileData = {
        'profile-name': profile.name,
        'profile-email': profile.email_address,
        'profile-phone': profile.phone_number,
        'profile-dob': formatDate(profile.date_of_birth),
        'profile-gender': profile.gender,
        'profile-address': profile.address,
        'profile-code': profile.patient_code,
        'profile-emergency-name': profile.emergency_contact_name,
        'profile-emergency-phone': profile.emergency_contact_phone
    };
    
    Object.entries(profileData).forEach(([id, value]) => {
        const element = document.getElementById(id);
        if (element) element.textContent = value || 'N/A';
    });
}

function updatePatientBookings(bookings) {
    const container = document.getElementById('appointments-list');
    if (!container) return;
    
    container.innerHTML = bookings.map(booking => `
        <div class="appointment-card">
            <div class="appointment-info">
                <h4>Appointment</h4>
                <p>Date: ${formatDate(booking.appointment_date)} at ${booking.appointment_time}</p>
                <p>Purpose: ${booking.purpose || 'General consultation'}</p>
            </div>
            <span class="appointment-status status-${booking.status.toLowerCase()}">
                ${booking.status}
            </span>
        </div>
    `).join('');
}

function updatePatientScreenings(screenings) {
    const tbody = document.getElementById('medical-history-tbody');
    if (!tbody) return;
    
    tbody.innerHTML = screenings.map(screening => `
        <tr>
            <td>${formatDate(screening.screening_date)}</td>
            <td>${screening.body_temperature}°C</td>
            <td>${screening.heart_rate} bpm</td>
            <td>${screening.blood_pressure}</td>
            <td>${screening.spo2}%</td>
            <td>${screening.notes || 'No notes'}</td>
        </tr>
    `).join('');
}

function updateHealthSummary(screenings) {
    if (!screenings.length) return;
    
    const latest = screenings[0];
    const summaryData = {
        'health-temperature': `${latest.body_temperature}°C`,
        'health-heart-rate': `${latest.heart_rate} bpm`,
        'health-blood-pressure': latest.blood_pressure,
        'health-spo2': `${latest.spo2}%`
    };
    
    Object.entries(summaryData).forEach(([id, value]) => {
        const element = document.getElementById(id);
        if (element) element.textContent = value || 'N/A';
    });
}

function initializeCharts(stats) {
    // Patients Chart
    const patientsCtx = document.getElementById('patients-chart');
    if (patientsCtx) {
        new Chart(patientsCtx, {
            type: 'doughnut',
            data: {
                labels: ['Active Patients', 'New This Month'],
                datasets: [{
                    data: [stats.total_patients - stats.new_patients_this_month, stats.new_patients_this_month],
                    backgroundColor: ['#2563eb', '#10b981']
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: {
                        position: 'bottom'
                    }
                }
            }
        });
    }

    // Appointments Chart
    const appointmentsCtx = document.getElementById('appointments-chart');
    if (appointmentsCtx) {
        new Chart(appointmentsCtx, {
            type: 'bar',
            data: {
                labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
                datasets: [{
                    label: 'Appointments',
                    data: [12, 19, 8, 15, 22, 9, 14],
                    backgroundColor: '#10b981'
                }]
            },
            options: {
                responsive: true,
                scales: {
                    y: {
                        beginAtZero: true
                    }
                }
            }
        });
    }
}

// Utility functions
function formatDate(dateString) {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString();
}

function showError(form, message) {
    // Remove existing error messages
    const existingError = form.querySelector('.error-message');
    if (existingError) {
        existingError.remove();
    }
    
    // Create new error message
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    errorDiv.innerHTML = `<i class="fas fa-exclamation-circle"></i> ${message}`;
    
    form.appendChild(errorDiv);
    
    // Remove error after 5 seconds
    setTimeout(() => {
        errorDiv.remove();
    }, 5000);
}

function updatePagination(type, data) {
    const pageInfo = document.getElementById(`${type}-page-info`);
    if (pageInfo) {
        const start = (data.page - 1) * data.per_page + 1;
        const end = Math.min(data.page * data.per_page, data.total);
        pageInfo.textContent = `Showing ${start}-${end} of ${data.total}`;
    }
}

async function updateBookingStatus(bookingId, status) {
    try {
        await apiClient.updateBookingStatus(bookingId, status);
        // Reload bookings table
        const bookings = await apiClient.getBookings();
        updateBookingsTable(bookings);
    } catch (error) {
        console.error('Failed to update booking status:', error);
        alert('Failed to update booking status. Please try again.');
    }
}

async function loadSectionData(sectionId) {
    // Load data specific to the selected section
    switch (sectionId) {
        case 'patients-section':
            const patients = await apiClient.getPatients();
            updatePatientsTable(patients);
            break;
        case 'appointments-section':
            const bookings = await apiClient.getBookings();
            updateBookingsTable(bookings);
            break;
        case 'medical-history-section':
            const screenings = await apiClient.getPatientScreenings();
            updatePatientScreenings(screenings);
            break;
        // Add more cases as needed
    }
}

// Search functionality
async function searchPatients() {
    const searchInput = document.getElementById('patients-search');
    const query = searchInput.value.trim();
    
    if (query.length < 2) {
        const patients = await apiClient.getPatients();
        updatePatientsTable(patients);
        return;
    }
    
    try {
        const results = await apiClient.searchPatients(query);
        updatePatientsTable(results);
    } catch (error) {
        console.error('Search failed:', error);
    }
}

// Debounced search
let searchTimeout;
document.addEventListener('DOMContentLoaded', function() {
    const searchInput = document.getElementById('patients-search');
    if (searchInput) {
        searchInput.addEventListener('input', function() {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(searchPatients, 300);
        });
    }
});

// Mobile sidebar toggle
function toggleSidebar() {
    const sidebar = document.querySelector('.sidebar');
    if (sidebar) {
        sidebar.classList.toggle('open');
    }
}

// Add mobile menu button (you can add this to your HTML)
document.addEventListener('DOMContentLoaded', function() {
    if (window.innerWidth <= 1024) {
        const navbar = document.querySelector('.navbar');
        const mobileMenuBtn = document.createElement('button');
        mobileMenuBtn.innerHTML = '<i class="fas fa-bars"></i>';
        mobileMenuBtn.className = 'btn btn-secondary';
        mobileMenuBtn.onclick = toggleSidebar;
        
        const navBrand = navbar?.querySelector('.nav-brand');
        if (navBrand) {
            navBrand.after(mobileMenuBtn);
        }
    }
});

// Handle window resize
window.addEventListener('resize', function() {
    const sidebar = document.querySelector('.sidebar');
    if (window.innerWidth > 1024 && sidebar) {
        sidebar.classList.remove('open');
    }
});

// Initialize tooltips and other UI enhancements
document.addEventListener('DOMContentLoaded', function() {
    // Add loading states to buttons
    const buttons = document.querySelectorAll('button[type="submit"]');
    buttons.forEach(button => {
        button.addEventListener('click', function() {
            if (!this.disabled) {
                const originalText = this.innerHTML;
                this.dataset.originalText = originalText;
            }
        });
    });
});

// Export for global access
window.HIMEApp = {
    apiClient,
    TokenManager
};
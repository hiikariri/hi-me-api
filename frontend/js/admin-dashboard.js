/**
 * HI-ME EHR Admin Dashboard
 * JavaScript functionality for the admin dashboard
 */

// Global variables
let currentSection = 'dashboard';
let currentPage = 1;
let patientsData = [];
let appointmentsData = [];
let screeningsData = [];

// Initialize dashboard when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    initializeAdminDashboard();
});

async function initializeAdminDashboard() {
    // Check authentication
    const token = localStorage.getItem('token');
    const userType = localStorage.getItem('userType');
    
    if (!token || userType !== 'admin') {
        console.log('Admin authentication failed, redirecting to login');
        localStorage.clear(); // Clear any corrupted data
        setTimeout(() => {
            window.location.href = 'index.html';
        }, 100);
        return;
    }

    // Set up API client
    if (apiClient && typeof apiClient.setToken === 'function') {
        apiClient.setToken(token);
    }

    // Display current user
    displayCurrentUser();
    
    // Initialize navigation
    initializeNavigation();
    
    // Initialize logout functionality
    initializeLogout();
    
    // Load initial dashboard data
    try {
        await loadDashboardData();
    } catch (error) {
        console.error('Error loading dashboard data:', error);
        // If authentication error, redirect to login
        if (error.message && error.message.includes('401')) {
            localStorage.clear();
            window.location.href = 'index.html';
            return;
        }
    }
    
    // Initialize section-specific functionality
    initializeSections();
}

function displayCurrentUser() {
    const user = apiClient.getCurrentUser();
    const adminNameElement = document.getElementById('admin-name');
    if (adminNameElement && user) {
        adminNameElement.textContent = user.admin_username || 'Admin';
    }
}

function initializeNavigation() {
    const menuItems = document.querySelectorAll('.menu-item');
    
    menuItems.forEach(item => {
        item.addEventListener('click', function() {
            const section = this.dataset.section;
            switchSection(section);
        });
    });
}

function initializeLogout() {
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', function() {
            if (confirm('Are you sure you want to logout?')) {
                apiClient.logout();
            }
        });
    }
}

function switchSection(sectionName) {
    // Update active menu item
    document.querySelectorAll('.menu-item').forEach(item => {
        item.classList.remove('active');
    });
    document.querySelector(`[data-section="${sectionName}"]`).classList.add('active');

    // Update active content section
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });
    document.getElementById(`${sectionName}-section`).classList.add('active');

    currentSection = sectionName;

    // Load section-specific data
    loadSectionData(sectionName);
}

async function loadSectionData(sectionName) {
    showLoading(true);
    
    try {
        switch (sectionName) {
            case 'dashboard':
                await loadDashboardData();
                break;
            case 'patients':
                await loadPatientsData();
                break;
            case 'appointments':
                await loadAppointmentsData();
                break;
            case 'screenings':
                await loadScreeningsData();
                break;
            case 'reports':
                await loadReportsData();
                break;
        }
    } catch (error) {
        console.error(`Error loading ${sectionName} data:`, error);
        showError(`Failed to load ${sectionName} data: ${error.message}`);
    } finally {
        showLoading(false);
    }
}

// ==================== DASHBOARD FUNCTIONS ====================

async function loadDashboardData() {
    try {
        // Load dashboard statistics
        const dashboard = await apiClient.getAdminDashboard();
        updateDashboardStats(dashboard);
        
        // Load today's appointments
        const todayBookings = await apiClient.getTodayBookings();
        updateTodayAppointments(todayBookings);
        
        // Load health statistics
        const healthStats = await apiClient.getScreeningStats();
        updateHealthCharts(healthStats);
        
        // Update recent activities
        updateRecentActivities(dashboard.recent_activities);
        
    } catch (error) {
        console.error('Dashboard data loading error:', error);
        showError('Failed to load dashboard data');
    }
}

function updateDashboardStats(dashboard) {
    const totals = dashboard.totals || {};
    
    const elements = {
        'total-patients': totals.patients || 0,
        'total-appointments': totals.bookings || 0,
        'total-screenings': totals.screenings || 0
    };
    
    Object.entries(elements).forEach(([id, value]) => {
        const element = document.getElementById(id);
        if (element) {
            // Animate the number counting up
            animateNumber(element, 0, value, 1000);
        }
    });
}

function updateTodayAppointments(todayBookings) {
    const element = document.getElementById('today-appointments');
    if (element && todayBookings) {
        const count = todayBookings.total_bookings || 0;
        animateNumber(element, 0, count, 1000);
    }
}

function animateNumber(element, start, end, duration) {
    const range = end - start;
    const increment = range / (duration / 16); // 60fps
    let current = start;
    
    const timer = setInterval(() => {
        current += increment;
        if (current >= end) {
            current = end;
            clearInterval(timer);
        }
        element.textContent = Math.floor(current);
    }, 16);
}

function updateHealthCharts(healthStats) {
    if (!healthStats || !healthStats.averages) return;
    
    const averages = healthStats.averages;
    
    // Update health statistics chart
    const ctx = document.getElementById('healthStatsChart');
    if (ctx) {
        new Chart(ctx, {
            type: 'bar',
            data: {
                labels: ['Temperature (°C)', 'Heart Rate (bpm)', 'SpO2 (%)', 'Glucose (mg/dL)'],
                datasets: [{
                    label: 'Average Values',
                    data: [
                        averages.body_temperature || 0,
                        averages.heart_rate || 0,
                        averages.spo2 || 0,
                        averages.blood_glucose_level || 0
                    ],
                    backgroundColor: [
                        'rgba(34, 197, 94, 0.8)',
                        'rgba(239, 68, 68, 0.8)',
                        'rgba(59, 130, 246, 0.8)',
                        'rgba(245, 158, 11, 0.8)'
                    ],
                    borderColor: [
                        'rgb(34, 197, 94)',
                        'rgb(239, 68, 68)',
                        'rgb(59, 130, 246)',
                        'rgb(245, 158, 11)'
                    ],
                    borderWidth: 1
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

function updateRecentActivities(activities) {
    if (!activities) return;
    
    try {
        // Initialize activity tabs
        const activityTabs = document.querySelectorAll('.activity-tab');
        const contentContainer = document.getElementById('recent-activities-content');
        
        if (!contentContainer) {
            console.warn('Recent activities content container not found');
            return;
        }
        
        activityTabs.forEach(tab => {
            tab.addEventListener('click', function() {
                activityTabs.forEach(t => t.classList.remove('active'));
                this.classList.add('active');
                
                const activityType = this.dataset.activity;
                displayRecentActivity(activityType, activities, contentContainer);
            });
        });
        
        // Display initial activity (patients)
        displayRecentActivity('patients', activities, contentContainer);
    } catch (error) {
        console.error('Error in updateRecentActivities:', error);
    }
}

function displayRecentActivity(type, activities, container) {
    if (!activities || !activities[type] || !container) return;
    
    try {
        const items = activities[type].slice(0, 5); // Show latest 5
        
        let html = '<div class="activity-list">';
        
        items.forEach(item => {
            if (!item) return; // Skip null/undefined items
            
            let displayText = '';
            let icon = '';
            
            switch (type) {
                case 'patients':
                    displayText = `${item.full_name || 'Unknown'} (${item.patient_code || 'N/A'}) - ${item.email_address || 'N/A'}`;
                    icon = 'fas fa-user';
                    break;
                case 'appointments':
                    displayText = `${item.booking_date || 'N/A'} - Queue ${item.queue_number || 'N/A'} - ${item.booking_status || 'N/A'}`;
                    icon = 'fas fa-calendar';
                    break;
                case 'screenings':
                    displayText = `${item.date_of_screening || 'N/A'} - Temperature: ${item.body_temperature || 'N/A'}°C`;
                    icon = 'fas fa-stethoscope';
                    break;
            }
            
            const timeAgo = formatTimeAgo(item.created_at || item.date_of_screening);
            const activityClass = type ? `${type.slice(0, -1)}-activity` : 'general-activity';
            html += `
                <div class="activity-item ${activityClass}">
                    <i class="${icon}"></i>
                    <span>${displayText}</span>
                    <span class="activity-time">${timeAgo}</span>
                </div>
            `;
        });
        
        html += '</div>';
        container.innerHTML = html;
    } catch (error) {
        console.error('Error in displayRecentActivity:', error);
        if (container) {
            container.innerHTML = '<div class="activity-list"><div class="activity-item">Error loading activities</div></div>';
        }
    }
}

// ==================== PATIENTS FUNCTIONS ====================

async function loadPatientsData() {
    try {
        const patientsResponse = await apiClient.getAllPatients(currentPage, 10);
        patientsData = patientsResponse.patients || [];
        
        displayPatientsTable(patientsData);
        updatePagination(patientsResponse.pagination);
        
        // Initialize patient search
        initializePatientSearch();
        
    } catch (error) {
        console.error('Patients data loading error:', error);
        showError('Failed to load patients data');
    }
}

function displayPatientsTable(patients) {
    const tbody = document.getElementById('patients-table-body');
    if (!tbody) return;
    
    let html = '';
    
    patients.forEach(patient => {
        html += `
            <tr>
                <td>${patient.patient_code}</td>
                <td>${patient.full_name}</td>
                <td>${patient.email_address}</td>
                <td>${patient.phone_number || 'N/A'}</td>
                <td>${formatDate(patient.updated_at)}</td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick="viewPatient('${patient.patient_id}')">
                        <i class="fas fa-eye"></i> View
                    </button>
                    <button class="btn btn-sm btn-primary" onclick="editPatient('${patient.patient_id}')">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                    <button class="btn btn-sm btn-danger" onclick="deletePatient('${patient.patient_id}', '${patient.full_name}')">
                        <i class="fas fa-trash"></i> Delete
                    </button>
                </td>
            </tr>
        `;
    });
    
    tbody.innerHTML = html;
}

function initializePatientSearch() {
    const searchInput = document.getElementById('patient-search');
    if (searchInput) {
        searchInput.addEventListener('input', debounce(async function() {
            const searchTerm = this.value.trim();
            try {
                const response = await apiClient.getAllPatients(1, 10, searchTerm);
                displayPatientsTable(response.patients || []);
                updatePagination(response.pagination);
            } catch (error) {
                console.error('Patient search error:', error);
            }
        }, 300));
    }
}

async function viewPatient(patientId) {
    try {
        showLoading(true);
        const patientResponse = await apiClient.getPatient(patientId);
        const medicalHistory = await apiClient.getPatientMedicalHistory(patientId);
        
        displayPatientModal(patientResponse.patient, medicalHistory);
    } catch (error) {
        console.error('View patient error:', error);
        showError('Failed to load patient details');
    } finally {
        showLoading(false);
    }
}

function displayPatientModal(patient, medicalHistory) {
    const modal = document.getElementById('patient-modal');
    const modalBody = document.getElementById('patient-modal-body');
    const modalTitle = document.getElementById('patient-modal-title');
    
    if (modal && modalBody && modalTitle) {
        modalTitle.textContent = `${patient.full_name} (${patient.patient_code})`;
        
        modalBody.innerHTML = `
            <div class="patient-details">
                <div class="detail-section">
                    <h4>Personal Information</h4>
                    <p><strong>Email:</strong> ${patient.email_address}</p>
                    <p><strong>Phone:</strong> ${patient.phone_number || 'N/A'}</p>
                    <p><strong>Address:</strong> ${patient.home_address || 'N/A'}</p>
                    <p><strong>Date of Birth:</strong> ${patient.date_of_birth || 'N/A'}</p>
                    <p><strong>Sex:</strong> ${patient.sex || 'N/A'}</p>
                </div>
                <div class="detail-section">
                    <h4>Medical Summary</h4>
                    <p><strong>Total Screenings:</strong> ${medicalHistory.total_screenings || 0}</p>
                    <p><strong>Total Bookings:</strong> ${medicalHistory.total_bookings || 0}</p>
                    <p><strong>Registered:</strong> ${formatDate(patient.created_at)}</p>
                </div>
            </div>
        `;
        
        modal.style.display = 'flex';
    }
}

// ==================== APPOINTMENTS FUNCTIONS ====================

async function loadAppointmentsData() {
    try {
        const appointmentsResponse = await apiClient.getAllBookings(1, 20);
        appointmentsData = appointmentsResponse.bookings || [];
        
        displayAppointmentsTable(appointmentsData);
        initializeAppointmentFilters();
        
    } catch (error) {
        console.error('Appointments data loading error:', error);
        showError('Failed to load appointments data');
    }
}

function displayAppointmentsTable(appointments) {
    const tbody = document.getElementById('appointments-table-body');
    if (!tbody) return;
    
    let html = '';
    
    appointments.forEach(appointment => {
        const statusClass = getStatusClass(appointment.booking_status);
        
        html += `
            <tr>
                <td>${formatDate(appointment.booking_date)}</td>
                <td>${appointment.queue_number || 'N/A'}</td>
                <td>${appointment.patient_name || 'Unknown'}</td>
                <td><span class="status ${statusClass}">${appointment.booking_status}</span></td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick="editAppointment('${appointment.booking_id}')">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                </td>
            </tr>
        `;
    });
    
    tbody.innerHTML = html;
}

function initializeAppointmentFilters() {
    const statusFilter = document.getElementById('appointment-status-filter');
    const dateFilter = document.getElementById('appointment-date-filter');
    
    if (statusFilter) {
        statusFilter.addEventListener('change', filterAppointments);
    }
    
    if (dateFilter) {
        dateFilter.addEventListener('change', filterAppointments);
    }
}

async function filterAppointments() {
    const status = document.getElementById('appointment-status-filter')?.value || '';
    const date = document.getElementById('appointment-date-filter')?.value || '';
    
    try {
        const response = await apiClient.getAllBookings(1, 20, status, date);
        displayAppointmentsTable(response.bookings || []);
    } catch (error) {
        console.error('Filter appointments error:', error);
        showError('Failed to filter appointments');
    }
}

// ==================== SCREENINGS FUNCTIONS ====================

let screeningsCurrentPage = 1;
const screeningsPerPage = 20;

async function loadScreeningsData() {
    try {
        const screeningsResponse = await apiClient.getAllScreenings(screeningsCurrentPage, screeningsPerPage);
        screeningsData = screeningsResponse.screenings || [];
        
        displayScreeningsTable(screeningsData);
        updateScreeningsPagination(screeningsResponse.pagination);
        
        // Load admin statistics
        const adminStats = await apiClient.getAdminStats();
        updateScreeningStats(adminStats, screeningsData);
        
        // Initialize screening filters
        initializeScreeningFilters();
        
    } catch (error) {
        console.error('Screenings data loading error:', error);
        showError('Failed to load screenings data');
    }
}

function displayScreeningsTable(screenings) {
    const tbody = document.getElementById('screenings-table-body');
    if (!tbody) return;
    
    let html = '';
    
    if (screenings.length === 0) {
        html = `
            <tr>
                <td colspan="11" class="text-center">
                    <div class="empty-state">
                        <i class="fas fa-clipboard-list"></i>
                        <p>No screening records found</p>
                    </div>
                </td>
            </tr>
        `;
    } else {
        screenings.forEach(screening => {
            html += `
                <tr>
                    <td>${formatDateTime(screening.date_of_screening)}</td>
                    <td>
                        <div class="patient-info">
                            <strong>${screening.patient_name || 'Unknown'}</strong>
                            <small>${screening.patient_code || 'N/A'}</small>
                        </div>
                    </td>
                    <td>${screening.body_height ? `${screening.body_height} cm` : '--'}</td>
                    <td>${screening.body_weight ? `${screening.body_weight} kg` : '--'}</td>
                    <td class="${getVitalStatusClass('temperature', screening.body_temperature)}">
                        ${screening.body_temperature ? `${screening.body_temperature}°C` : '--'}
                    </td>
                    <td class="${getVitalStatusClass('heart_rate', screening.heart_rate)}">
                        ${screening.heart_rate ? `${screening.heart_rate} bpm` : '--'}
                    </td>
                    <td class="${getVitalStatusClass('respiratory_rate', screening.respiratory_rate)}">
                        ${screening.respiratory_rate ? `${screening.respiratory_rate}/min` : '--'}
                    </td>
                    <td class="${getVitalStatusClass('spo2', screening.spo2)}">
                        ${screening.spo2 ? `${screening.spo2}%` : '--'}
                    </td>
                    <td class="${getVitalStatusClass('blood_pressure', screening.systolic_blood_pressure, screening.diastolic_blood_pressure)}">
                        ${screening.systolic_blood_pressure && screening.diastolic_blood_pressure ? 
                            `${screening.systolic_blood_pressure}/${screening.diastolic_blood_pressure}` : '--'}
                    </td>
                    <td class="${getVitalStatusClass('glucose', screening.blood_glucose_level)}">
                        ${screening.blood_glucose_level ? `${screening.blood_glucose_level} mg/dL` : '--'}
                    </td>
                    <td>
                        <button class="btn btn-sm btn-secondary" onclick="viewDetailedScreening('${screening.screening_id}')">
                            <i class="fas fa-eye"></i> Details
                        </button>
                    </td>
                </tr>
            `;
        });
    }
    
    tbody.innerHTML = html;
}

function updateScreeningStats(adminStats, screenings) {
    // Update screening statistics cards
    const totalCount = document.getElementById('total-screenings-count');
    const todayCount = document.getElementById('today-screenings-count');
    const patientsCount = document.getElementById('patients-screened-count');
    
    if (totalCount) {
        const total = adminStats?.total_screenings || 0;
        animateNumber(totalCount, 0, total, 1000);
    }
    
    if (todayCount) {
        const today = adminStats?.today_screenings || 0;
        animateNumber(todayCount, 0, today, 1000);
    }
    
    if (patientsCount) {
        const uniquePatients = adminStats?.unique_patients_screened || 0;
        animateNumber(patientsCount, 0, uniquePatients, 1000);
    }
}

function initializeScreeningFilters() {
    const searchInput = document.getElementById('screening-search');
    const dateFilter = document.getElementById('screening-date-filter');
    
    if (searchInput) {
        searchInput.addEventListener('input', debounce(filterScreenings, 300));
    }
    
    if (dateFilter) {
        dateFilter.addEventListener('change', filterScreenings);
    }
    
    // Initialize pagination buttons
    const prevBtn = document.getElementById('screenings-prev-page');
    const nextBtn = document.getElementById('screenings-next-page');
    
    if (prevBtn) {
        prevBtn.addEventListener('click', () => {
            if (screeningsCurrentPage > 1) {
                screeningsCurrentPage--;
                loadScreeningsData();
            }
        });
    }
    
    if (nextBtn) {
        nextBtn.addEventListener('click', () => {
            screeningsCurrentPage++;
            loadScreeningsData();
        });
    }
}

async function filterScreenings() {
    const searchTerm = document.getElementById('screening-search')?.value.trim() || '';
    const dateFilter = document.getElementById('screening-date-filter')?.value || '';
    
    try {
        showLoading(true);
        
        let filteredScreenings = screeningsData;
        
        // Apply search filter
        if (searchTerm) {
            filteredScreenings = filteredScreenings.filter(screening => {
                const patientName = screening.patient?.full_name || '';
                const patientCode = screening.patient?.patient_code || '';
                return patientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                       patientCode.toLowerCase().includes(searchTerm.toLowerCase());
            });
        }
        
        // Apply date filter
        if (dateFilter) {
            const now = new Date();
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            
            filteredScreenings = filteredScreenings.filter(screening => {
                const screeningDate = new Date(screening.date_of_screening);
                
                switch (dateFilter) {
                    case 'today':
                        return screeningDate >= today;
                    case 'week':
                        const weekAgo = new Date(today);
                        weekAgo.setDate(weekAgo.getDate() - 7);
                        return screeningDate >= weekAgo;
                    case 'month':
                        const monthAgo = new Date(today);
                        monthAgo.setMonth(monthAgo.getMonth() - 1);
                        return screeningDate >= monthAgo;
                    default:
                        return true;
                }
            });
        }
        
        displayScreeningsTable(filteredScreenings);
        
    } catch (error) {
        console.error('Filter screenings error:', error);
        showError('Failed to filter screenings');
    } finally {
        showLoading(false);
    }
}

async function viewDetailedScreening(screeningId) {
    try {
        showLoading(true);
        
        // Get detailed screening information
        const response = await apiClient.getScreening(screeningId);
        const screening = response.screening;
        const patient = screening.patient_info || {};
        const booking = screening.booking_info || {};
        
        displayDetailedScreeningModal(screening, patient, booking);
        
    } catch (error) {
        console.error('View screening error:', error);
        showError('Failed to load screening details');
    } finally {
        showLoading(false);
    }
}

function displayDetailedScreeningModal(screening, patient, booking) {
    const modal = document.getElementById('screening-modal');
    const modalTitle = document.getElementById('screening-modal-title');
    const modalBody = document.getElementById('screening-modal-body');
    
    if (!modal || !modalTitle || !modalBody) return;
    
    modalTitle.textContent = `Screening Details - ${patient.name || 'Unknown Patient'}`;
    
    // Calculate BMI if height and weight are available
    let bmi = null;
    let bmiStatus = '';
    if (screening.body_height && screening.body_weight) {
        const heightInM = screening.body_height / 100;
        bmi = (screening.body_weight / (heightInM * heightInM)).toFixed(1);
        if (bmi < 18.5) bmiStatus = 'Underweight';
        else if (bmi < 25) bmiStatus = 'Normal';
        else if (bmi < 30) bmiStatus = 'Overweight';
        else bmiStatus = 'Obese';
    }
    
    modalBody.innerHTML = `
        <div class="screening-details-container">
            <div class="screening-header">
                <div class="patient-summary">
                    <div class="patient-main-info">
                        <h3>${patient.name || 'Unknown Patient'}</h3>
                        <span class="patient-code-badge">${patient.patient_code || 'N/A'}</span>
                    </div>
                    <div class="patient-details-grid">
                        <div class="detail-item">
                            <i class="fas fa-envelope"></i>
                            <span>${patient.email || 'N/A'}</span>
                        </div>
                        <div class="detail-item">
                            <i class="fas fa-phone"></i>
                            <span>${patient.phone || 'N/A'}</span>
                        </div>
                        <div class="detail-item">
                            <i class="fas fa-calendar"></i>
                            <span>${formatDateTime(screening.date_of_screening)}</span>
                        </div>
                        <div class="detail-item">
                            <i class="fas fa-bookmark"></i>
                            <span>${booking.booking_code || 'N/A'}</span>
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="vitals-grid">
                <div class="vital-section">
                    <h4><i class="fas fa-ruler-combined"></i> Anthropometric Measurements</h4>
                    <div class="vital-cards">
                        <div class="vital-card">
                            <div class="vital-value">${screening.body_height || '--'}</div>
                            <div class="vital-label">Height (cm)</div>
                        </div>
                        <div class="vital-card">
                            <div class="vital-value">${screening.body_weight || '--'}</div>
                            <div class="vital-label">Weight (kg)</div>
                        </div>
                        ${bmi ? `
                        <div class="vital-card">
                            <div class="vital-value">${bmi}</div>
                            <div class="vital-label">BMI</div>
                        </div>
                        ` : ''}
                    </div>
                </div>
                
                <div class="vital-section">
                    <h4><i class="fas fa-heartbeat"></i> Vital Signs</h4>
                    <div class="vital-cards">
                        <div class="vital-card">
                            <div class="vital-value ${getVitalStatusClass('temperature', screening.body_temperature)}">
                                ${screening.body_temperature || '--'}${screening.body_temperature ? '°C' : ''}
                            </div>
                            <div class="vital-label">Body Temperature</div>
                        </div>
                        <div class="vital-card">
                            <div class="vital-value ${getVitalStatusClass('heart_rate', screening.heart_rate)}">
                                ${screening.heart_rate || '--'}${screening.heart_rate ? ' bpm' : ''}
                            </div>
                            <div class="vital-label">Heart Rate</div>
                        </div>
                        <div class="vital-card">
                            <div class="vital-value ${getVitalStatusClass('respiratory_rate', screening.respiratory_rate)}">
                                ${screening.respiratory_rate || '--'}${screening.respiratory_rate ? '/min' : ''}
                            </div>
                            <div class="vital-label">Respiratory Rate</div>
                        </div>
                        <div class="vital-card">
                            <div class="vital-value ${getVitalStatusClass('spo2', screening.spo2)}">
                                ${screening.spo2 || '--'}${screening.spo2 ? '%' : ''}
                            </div>
                            <div class="vital-label">SpO2</div>
                        </div>
                    </div>
                </div>
                
                <div class="vital-section">
                    <h4><i class="fas fa-tint"></i> Blood Measurements</h4>
                    <div class="vital-cards">
                        <div class="vital-card">
                            <div class="vital-value ${getVitalStatusClass('blood_pressure', screening.systolic_blood_pressure, screening.diastolic_blood_pressure)}">
                                ${screening.systolic_blood_pressure && screening.diastolic_blood_pressure ? 
                                    `${screening.systolic_blood_pressure}/${screening.diastolic_blood_pressure}` : '--'}
                            </div>
                            <div class="vital-label">Blood Pressure (mmHg)</div>
                        </div>
                        <div class="vital-card">
                            <div class="vital-value ${getVitalStatusClass('glucose', screening.blood_glucose_level)}">
                                ${screening.blood_glucose_level || '--'}${screening.blood_glucose_level ? ' mg/dL' : ''}
                            </div>
                            <div class="vital-label">Blood Glucose</div>
                            <div class="vital-note">*Normal range for fasting glucose</div>
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="screening-actions">
                <button class="btn btn-secondary" onclick="closeModal('screening-modal')">
                    <i class="fas fa-times"></i> Close
                </button>
                <button class="btn btn-primary" onclick="window.print()">
                    <i class="fas fa-print"></i> Print Report
                </button>
            </div>
        </div>
    `;
    
    modal.style.display = 'flex';
}

function updateScreeningsPagination(pagination) {
    if (!pagination) return;
    
    const pageInfo = document.getElementById('screenings-page-info');
    const prevBtn = document.getElementById('screenings-prev-page');
    const nextBtn = document.getElementById('screenings-next-page');
    
    if (pageInfo) {
        pageInfo.textContent = `Page ${pagination.page} of ${pagination.pages}`;
    }
    
    if (prevBtn) {
        prevBtn.disabled = pagination.page <= 1;
    }
    
    if (nextBtn) {
        nextBtn.disabled = pagination.page >= pagination.pages;
    }
}

// Helper functions for vital sign status
function getVitalStatusClass(type, value1, value2) {
    if (!value1 && !value2) return '';
    
    switch (type) {
        case 'temperature':
            if (value1 < 36 || value1 > 37.5) return 'vital-abnormal';
            return 'vital-normal';
        case 'heart_rate':
            if (value1 < 60 || value1 > 100) return 'vital-abnormal';
            return 'vital-normal';
        case 'respiratory_rate':
            if (value1 < 12 || value1 > 20) return 'vital-abnormal';
            return 'vital-normal';
        case 'spo2':
            if (value1 < 95) return 'vital-abnormal';
            return 'vital-normal';
        case 'blood_pressure':
            if (!value1 || !value2) return '';
            if (value1 > 140 || value1 < 90 || value2 > 90 || value2 < 60) return 'vital-abnormal';
            return 'vital-normal';
        case 'glucose':
            // Normal range (70-99 mg/dL) is for fasting glucose only
            if (value1 < 70 || value1 > 99) return 'vital-abnormal';
            return 'vital-normal';
        default:
            return '';
    }
}

function getVitalStatusText(type, value1, value2) {
    if (!value1 && !value2) return 'Not measured';
    
    switch (type) {
        case 'temperature':
            if (value1 < 36) return 'Low';
            if (value1 > 37.5) return 'High';
            return 'Normal';
        case 'heart_rate':
            if (value1 < 60) return 'Bradycardia';
            if (value1 > 100) return 'Tachycardia';
            return 'Normal';
        case 'respiratory_rate':
            if (value1 < 12) return 'Low';
            if (value1 > 20) return 'High';
            return 'Normal';
        case 'spo2':
            if (value1 < 95) return 'Low';
            return 'Normal';
        case 'blood_pressure':
            if (!value1 || !value2) return 'Not measured';
            if (value1 > 140 || value2 > 90) return 'High';
            if (value1 < 90 || value2 < 60) return 'Low';
            return 'Normal';
        case 'glucose':
            if (value1 < 70) return 'Low';
            if (value1 > 99) return 'High';
            return 'Normal';
        default:
            return 'Measured';
    }
}

function getBMIStatusClass(bmi) {
    if (bmi < 18.5) return 'vital-abnormal';
    if (bmi < 25) return 'vital-normal';
    if (bmi < 30) return 'vital-warning';
    return 'vital-abnormal';
}

function formatDateTime(dateString) {
    if (!dateString) return 'N/A';
    
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// Modal control functions
function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.style.display = 'none';
    }
}

// ==================== REPORTS FUNCTIONS ====================

async function loadReportsData() {
    try {
        // Generate daily report
        const today = new Date().toISOString().split('T')[0];
        // Since we don't have a direct daily report endpoint, we'll compile the data
        const dashboard = await apiClient.getAdminDashboard();
        
        displayDailyReport(dashboard, today);
        
    } catch (error) {
        console.error('Reports data loading error:', error);
        showError('Failed to load reports data');
    }
}

function displayDailyReport(dashboard, date) {
    const container = document.getElementById('daily-report-content');
    if (!container) return;
    
    const totals = dashboard.totals || {};
    
    container.innerHTML = `
        <div class="report-summary">
            <h4>Report for ${formatDate(date)}</h4>
            <div class="report-stats">
                <div class="report-stat">
                    <span class="stat-value">${totals.patients || 0}</span>
                    <span class="stat-label">Total Patients</span>
                </div>
                <div class="report-stat">
                    <span class="stat-value">${totals.bookings || 0}</span>
                    <span class="stat-label">Total Bookings</span>
                </div>
                <div class="report-stat">
                    <span class="stat-value">${totals.screenings || 0}</span>
                    <span class="stat-label">Total Screenings</span>
                </div>
            </div>
        </div>
    `;
}

// ==================== UTILITY FUNCTIONS ====================

function initializeSections() {
    // Initialize modal close functionality
    const modals = document.querySelectorAll('.modal');
    modals.forEach(modal => {
        const closeBtn = modal.querySelector('.close');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                modal.style.display = 'none';
            });
        }
        
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.style.display = 'none';
            }
        });
    });
    
    // Initialize pagination
    const prevBtn = document.getElementById('prev-page');
    const nextBtn = document.getElementById('next-page');
    
    if (prevBtn) {
        prevBtn.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                loadSectionData(currentSection);
            }
        });
    }
    
    if (nextBtn) {
        nextBtn.addEventListener('click', () => {
            currentPage++;
            loadSectionData(currentSection);
        });
    }
}

function updatePagination(pagination) {
    if (!pagination) return;
    
    const pageInfo = document.getElementById('page-info');
    const prevBtn = document.getElementById('prev-page');
    const nextBtn = document.getElementById('next-page');
    
    if (pageInfo) {
        pageInfo.textContent = `Page ${pagination.page} of ${pagination.pages}`;
    }
    
    if (prevBtn) {
        prevBtn.disabled = pagination.page <= 1;
    }
    
    if (nextBtn) {
        nextBtn.disabled = pagination.page >= pagination.pages;
    }
}

function showLoading(show) {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) {
        if (show) {
            overlay.classList.remove('hidden');
        } else {
            overlay.classList.add('hidden');
        }
    }
}

function showError(message) {
    // Create error notification
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-notification';
    errorDiv.innerHTML = `
        <i class="fas fa-exclamation-triangle"></i>
        <span>${message}</span>
        <button onclick="this.parentElement.remove()">×</button>
    `;
    
    document.body.appendChild(errorDiv);
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
        if (errorDiv.parentNode) {
            errorDiv.parentNode.removeChild(errorDiv);
        }
    }, 5000);
}

function showSuccess(message) {
    // Create success notification
    const successDiv = document.createElement('div');
    successDiv.className = 'success-notification';
    successDiv.innerHTML = `
        <i class="fas fa-check-circle"></i>
        <span>${message}</span>
        <button onclick="this.parentElement.remove()">×</button>
    `;
    
    document.body.appendChild(successDiv);
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
        if (successDiv.parentNode) {
            successDiv.parentNode.removeChild(successDiv);
        }
    }, 5000);
}

function formatDate(dateString) {
    if (!dateString) return 'N/A';
    
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}

function formatTimeAgo(dateString) {
    try {
        if (!dateString) return 'Recently';
        
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return 'Recently';
        
        const now = new Date();
        const diffInMs = now - date;
        const diffInMinutes = Math.floor(diffInMs / (1000 * 60));
        const diffInHours = Math.floor(diffInMinutes / 60);
        const diffInDays = Math.floor(diffInHours / 24);
        
        if (diffInMinutes < 1) return 'Just now';
        if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
        if (diffInHours < 24) return `${diffInHours}h ago`;
        if (diffInDays < 7) return `${diffInDays}d ago`;
        
        return formatDate(dateString);
    } catch (error) {
        console.error('Error in formatTimeAgo:', error);
        return 'Recently';
    }
}

function getStatusClass(status) {
    const statusMap = {
        'Scheduled': 'status-scheduled',
        'Confirmed': 'status-confirmed',
        'Completed': 'status-completed',
        'Cancelled': 'status-cancelled'
    };
    return statusMap[status] || 'status-default';
}

function normalizeValue(value, min, max) {
    if (!value) return 0;
    return ((value - min) / (max - min)) * 100;
}

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// Placeholder functions for actions that need implementation
async function editPatient(patientId) {
    try {
        showLoading(true);
        
        console.log('Loading patient details for ID:', patientId);
        
        // Get patient details
        const patient = await apiClient.getPatient(patientId);
        console.log('Patient details:', patient);
        
        // Populate modal with patient data
        document.getElementById('edit-patient-code').value = patient.patient_code || 'N/A';
        document.getElementById('edit-patient-name').value = patient.full_name || '';
        document.getElementById('edit-patient-email').value = patient.email_address || '';
        document.getElementById('edit-patient-phone').value = patient.phone_number || '';
        document.getElementById('edit-patient-dob').value = patient.date_of_birth || '';
        document.getElementById('edit-patient-gender').value = patient.sex || ''; // Model uses 'sex' field
        document.getElementById('edit-patient-address').value = patient.home_address || ''; // Model uses 'home_address'
        // Emergency contact fields don't exist in the model, so leave empty
        document.getElementById('edit-emergency-contact').value = '';
        document.getElementById('edit-emergency-phone').value = '';
        
        // Store patient ID for updating
        document.getElementById('edit-patient-form').dataset.patientId = patientId;
        
        // Show modal
        document.getElementById('edit-patient-modal').style.display = 'flex';
        
    } catch (error) {
        console.error('Error loading patient details:', error);
        console.error('Error details:', error.message);
        showError(`Failed to load patient details: ${error.message || 'Please check console for details'}`);
    } finally {
        showLoading(false);
    }
}

function closeEditPatientModal() {
    document.getElementById('edit-patient-modal').style.display = 'none';
}

async function deletePatient(patientId, patientName) {
    // Show confirmation dialog
    const confirmMessage = `Are you sure you want to delete patient "${patientName}"?\n\nThis action cannot be undone and will remove all associated bookings and medical records.`;
    
    if (!confirm(confirmMessage)) {
        return; // User cancelled
    }
    
    try {
        showLoading(true);
        
        console.log('Deleting patient ID:', patientId);
        
        // Delete patient via API
        const result = await apiClient.deletePatient(patientId);
        console.log('Delete result:', result);
        
        showSuccess(`Patient "${patientName}" deleted successfully!`);
        
        // Reload patients data
        await loadPatientsData();
        
    } catch (error) {
        console.error('Error deleting patient:', error);
        console.error('Error details:', error.message);
        showError(`Failed to delete patient: ${error.message || 'Please try again.'}`);
    } finally {
        showLoading(false);
    }
}

async function editAppointment(appointmentId) {
    try {
        showLoading(true);
        
        console.log('Loading appointment details for ID:', appointmentId);
        
        // Get appointment details
        const appointment = await apiClient.getBooking(appointmentId);
        console.log('Appointment details:', appointment);
        
        // Populate modal with appointment data
        document.getElementById('edit-patient-name').value = appointment.patient_name || appointment.patient?.full_name || 'N/A';
        document.getElementById('edit-booking-code').value = appointment.booking_code || 'N/A';
        document.getElementById('edit-booking-date').value = appointment.booking_date || '';
        document.getElementById('edit-booking-status').value = appointment.booking_status || 'Scheduled';
        document.getElementById('edit-queue-number').value = appointment.queue_number || 1;
        
        // Store appointment ID for updating
        document.getElementById('edit-appointment-form').dataset.appointmentId = appointmentId;
        
        // Show modal
        document.getElementById('edit-appointment-modal').style.display = 'flex';
        
    } catch (error) {
        console.error('Error loading appointment details:', error);
        console.error('Error details:', error.message);
        showError(`Failed to load appointment details: ${error.message || 'Please check console for details'}`);
    } finally {
        showLoading(false);
    }
}

function closeEditAppointmentModal() {
    document.getElementById('edit-appointment-modal').style.display = 'none';
}

// Handle edit appointment form submission
document.addEventListener('DOMContentLoaded', function() {
    const editAppointmentForm = document.getElementById('edit-appointment-form');
    if (editAppointmentForm) {
        editAppointmentForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const appointmentId = this.dataset.appointmentId;
            const formData = new FormData(this);
            
            const updateData = {
                booking_date: document.getElementById('edit-booking-date').value,
                booking_status: document.getElementById('edit-booking-status').value
            };
            
            console.log('Update data:', updateData);
            console.log('Appointment ID:', appointmentId);
            
            try {
                showLoading(true);
                
                const result = await apiClient.updateBooking(appointmentId, updateData);
                console.log('Update result:', result);
                
                showSuccess('Appointment updated successfully!');
                closeEditAppointmentModal();
                
                // Reload appointments data
                await loadAppointmentsData();
                
            } catch (error) {
                console.error('Error updating appointment:', error);
                console.error('Error details:', error.message);
                showError(`Failed to update appointment: ${error.message || 'Please try again.'}`);
            } finally {
                showLoading(false);
            }
        });
    }
    
    // Handle edit patient form submission
    const editPatientForm = document.getElementById('edit-patient-form');
    if (editPatientForm) {
        editPatientForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const patientId = this.dataset.patientId;
            
            const updateData = {
                full_name: document.getElementById('edit-patient-name').value,
                email_address: document.getElementById('edit-patient-email').value,
                phone_number: document.getElementById('edit-patient-phone').value,
                date_of_birth: document.getElementById('edit-patient-dob').value,
                sex: document.getElementById('edit-patient-gender').value, // API uses 'sex' not 'gender'
                home_address: document.getElementById('edit-patient-address').value, // API uses 'home_address' not 'address'
                // Note: emergency contact fields are not in the updatable_fields list
                // emergency_contact_name: document.getElementById('edit-emergency-contact').value,
                // emergency_contact_phone: document.getElementById('edit-emergency-phone').value
            };
            
            console.log('Update patient data:', updateData);
            console.log('Patient ID:', patientId);
            
            try {
                showLoading(true);
                
                const result = await apiClient.updatePatient(patientId, updateData);
                console.log('Update patient result:', result);
                
                showSuccess('Patient updated successfully!');
                closeEditPatientModal();
                
                // Reload patients data
                await loadPatientsData();
                
            } catch (error) {
                console.error('Error updating patient:', error);
                console.error('Error details:', error.message);
                showError(`Failed to update patient: ${error.message || 'Please try again.'}`);
            } finally {
                showLoading(false);
            }
        });
    }
    
    // Handle modal close buttons
    document.querySelectorAll('.modal .close').forEach(closeBtn => {
        closeBtn.addEventListener('click', function() {
            this.closest('.modal').style.display = 'none';
        });
    });
    
    // Close modal when clicking outside
    window.addEventListener('click', function(e) {
        if (e.target.classList.contains('modal')) {
            e.target.style.display = 'none';
        }
    });
});

function viewScreening(screeningId) {
    // Redirect to the new detailed screening view
    viewDetailedScreening(screeningId);
}
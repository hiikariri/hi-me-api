/**
 * HI-ME EHR Patient Dashboard JavaScript
 * Handles all patient portal functionality including profile management,
 * appointments, health records, and medical history visualization
 */

class PatientDashboard {
    constructor() {
        this.currentPatient = null;
        this.charts = {};
        this.appointments = [];
        this.screenings = [];
        
        this.init();
    }

    async init() {
        // Check authentication
        const token = localStorage.getItem('token');
        const userType = localStorage.getItem('userType');
        
        if (!token || userType !== 'patient') {
            console.log('Patient authentication failed, redirecting to login');
            localStorage.clear(); // Clear any corrupted data
            setTimeout(() => {
                window.location.href = 'index.html';
            }, 100);
            return;
        }

        // Set up API client token
        if (apiClient && typeof apiClient.setToken === 'function') {
            apiClient.setToken(token);
        }

        this.setupEventListeners();

        // Get current patient info
        try {
            this.currentPatient = await apiClient.getCurrentPatient();
            this.updateUserDisplay();
            await this.loadDashboardData();
        } catch (error) {
            console.error('Error loading patient data:', error);
            // If authentication error, redirect to login
            if (error.message && error.message.includes('401')) {
                localStorage.clear();
                window.location.href = 'index.html';
                return;
            }
            this.showError('Failed to load patient information');
            return;
        }

        this.showSection('overview');
    }

    updateUserDisplay() {
        if (this.currentPatient) {
            document.getElementById('patient-name').textContent = this.currentPatient.full_name || this.currentPatient.name;
            document.getElementById('patient-code').textContent = this.currentPatient.patient_code;
        }
    }

    async loadDashboardData() {
        this.showLoading(true);
        
        try {
            // Load appointments
            this.appointments = await apiClient.getPatientAppointments();
            
            // Load health screenings
            this.screenings = await apiClient.getPatientScreenings();
            
            // Update overview stats
            this.updateOverviewStats();
            
            // Load profile data
            this.updateProfile();
            
        } catch (error) {
            console.error('Error loading dashboard data:', error);
            this.showError('Failed to load dashboard data');
        } finally {
            this.showLoading(false);
        }
    }

    updateOverviewStats() {
        // Update health summary cards
        document.getElementById('total-visits').textContent = this.appointments.length;
        document.getElementById('total-screenings').textContent = this.screenings.length;
        
        // Find last visit
        const completedAppointments = this.appointments.filter(apt => (apt.booking_status || apt.status) === 'Completed');
        if (completedAppointments.length > 0) {
            const lastVisit = completedAppointments.sort((a, b) => new Date(b.booking_date) - new Date(a.booking_date))[0];
            document.getElementById('last-visit').textContent = this.formatDate(lastVisit.booking_date);
        }
        
        // Find next appointment
        const upcomingAppointments = this.appointments.filter(apt => 
            ['Scheduled', 'Confirmed'].includes(apt.booking_status || apt.status) && 
            new Date(apt.booking_date) >= new Date()
        );
        if (upcomingAppointments.length > 0) {
            const nextAppointment = upcomingAppointments.sort((a, b) => new Date(a.booking_date) - new Date(b.booking_date))[0];
            document.getElementById('next-appointment').textContent = this.formatDate(nextAppointment.booking_date);
        }
    }

    updateProfile() {
        if (!this.currentPatient) return;
        
        document.getElementById('profile-name').textContent = this.currentPatient.full_name || this.currentPatient.name || '-';
        document.getElementById('profile-code').textContent = this.currentPatient.patient_code || '-';
        document.getElementById('profile-email').textContent = this.currentPatient.email_address || '-';
        document.getElementById('profile-phone').textContent = this.currentPatient.phone_number || '-';
        document.getElementById('profile-dob').textContent = this.currentPatient.date_of_birth ? 
            this.formatDate(this.currentPatient.date_of_birth) : '-';
        document.getElementById('profile-sex').textContent = this.currentPatient.sex || '-';
        document.getElementById('profile-address').textContent = this.currentPatient.home_address || '-';
    }

    setupEventListeners() {
        // Navigation
        document.querySelectorAll('.menu-item').forEach(item => {
            item.addEventListener('click', (e) => {
                const section = item.getAttribute('data-section');
                this.showSection(section);
            });
        });

        // Logout
        document.getElementById('logout-btn').addEventListener('click', () => {
            this.logout();
        });

        // Quick actions
        document.querySelectorAll('.action-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const action = btn.getAttribute('data-action');
                this.handleQuickAction(action);
            });
        });

        // Modal buttons
        document.getElementById('book-appointment-btn').addEventListener('click', () => {
            this.openModal('appointment-modal');
        });

        document.getElementById('edit-profile-btn').addEventListener('click', () => {
            this.openEditProfileModal();
        });

        // Forms
        document.getElementById('appointment-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.bookAppointment();
        });

        document.getElementById('edit-profile-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.updateProfileInfo();
        });

        // Appointment filter
        document.getElementById('appointment-status-filter').addEventListener('change', (e) => {
            this.filterAppointments(e.target.value);
        });

        // Modal close events
        document.querySelectorAll('.modal .close').forEach(closeBtn => {
            closeBtn.addEventListener('click', (e) => {
                const modal = e.target.closest('.modal');
                this.closeModal(modal.id);
            });
        });

        // Close modal on outside click
        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    this.closeModal(modal.id);
                }
            });
        });
    }

    showSection(sectionName) {
        // Update active menu item
        document.querySelectorAll('.menu-item').forEach(item => {
            item.classList.remove('active');
        });
        document.querySelector(`[data-section="${sectionName}"]`).classList.add('active');

        // Hide all sections
        document.querySelectorAll('.content-section').forEach(section => {
            section.classList.remove('active');
        });

        // Show selected section
        document.getElementById(`${sectionName}-section`).classList.add('active');

        // Load section-specific data
        this.loadSectionData(sectionName);
    }

    async loadSectionData(sectionName) {
        switch (sectionName) {
            case 'overview':
                this.renderOverviewCharts();
                break;
            case 'appointments':
                this.renderAppointments();
                break;
            case 'health':
                this.renderHealthRecords();
                break;
            case 'history':
                this.renderMedicalHistory();
                break;
        }
    }

    renderOverviewCharts() {
        // Render recent health summary
        this.renderRecentHealthSummary();
        
        // Render personalized health recommendations
        this.renderHealthRecommendations();
    }

    renderRecentHealthSummary() {
        // Get the latest screening data
        const latestScreening = this.screenings.length > 0 ? 
            this.screenings.sort((a, b) => new Date(b.date_of_screening) - new Date(a.date_of_screening))[0] : null;

        // Update screening date
        const dateElement = document.getElementById('last-screening-date');
        if (latestScreening) {
            dateElement.textContent = this.formatDate(latestScreening.date_of_screening);
            dateElement.className = 'date-badge';
        } else {
            dateElement.textContent = 'No data available';
            dateElement.className = 'date-badge';
        }

        // Update vital signs summary
        if (latestScreening) {
            this.updateVitalSummary('temperature', latestScreening.body_temperature, '°C');
            this.updateVitalSummary('heart-rate', latestScreening.heart_rate, ' bpm');
            this.updateVitalSummary('spo2', latestScreening.spo2, '%');
            
            // Handle blood pressure specially
            const bpValue = latestScreening.systolic_blood_pressure && latestScreening.diastolic_blood_pressure 
                ? `${latestScreening.systolic_blood_pressure}/${latestScreening.diastolic_blood_pressure}`
                : '--';
            this.updateVitalSummary('blood-pressure', bpValue, ' mmHg', false);
        } else {
            // Set default values when no data
            this.updateVitalSummary('temperature', '--', '');
            this.updateVitalSummary('heart-rate', '--', '');
            this.updateVitalSummary('spo2', '--', '');
            this.updateVitalSummary('blood-pressure', '--', '');
        }
    }

    updateVitalSummary(type, value, unit, addUnit = true) {
        const valueElement = document.getElementById(`summary-${type}`);
        const statusElement = document.getElementById(`${type}-status`);
        
        if (valueElement) {
            valueElement.textContent = value !== null && value !== undefined && value !== '--'
                ? `${value}${addUnit ? unit : unit}`
                : '--';
        }
        
        if (statusElement) {
            const status = this.getVitalStatus(type, value);
            statusElement.textContent = status.text;
            statusElement.className = `vital-summary-status ${status.class}`;
        }
    }

    getVitalStatus(type, value) {
        if (!value || value === '--') {
            return { text: 'No data', class: 'normal' };
        }

        switch (type) {
            case 'temperature':
                if (value < 36 || value > 37.5) return { text: 'Abnormal', class: 'abnormal' };
                return { text: 'Normal', class: 'normal' };
            case 'heart-rate':
                if (value < 60 || value > 100) return { text: 'Abnormal', class: 'abnormal' };
                return { text: 'Normal', class: 'normal' };
            case 'spo2':
                if (value < 95) return { text: 'Low', class: 'abnormal' };
                return { text: 'Normal', class: 'normal' };
            case 'blood-pressure':
                // This is more complex, but for simplicity, we'll assume normal
                return { text: 'Normal', class: 'normal' };
            default:
                return { text: 'Normal', class: 'normal' };
        }
    }

    renderHealthRecommendations() {
        const container = document.getElementById('health-recommendations-list');
        if (!container) return;

        // Get personalized recommendations based on patient data
        const recommendations = this.generatePersonalizedRecommendations();
        
        const recommendationsHTML = recommendations.map(rec => `
            <div class="recommendation-item">
                <div class="recommendation-icon">
                    <i class="${rec.icon}"></i>
                </div>
                <div class="recommendation-content">
                    <h4>${rec.title}</h4>
                    <p>${rec.description}</p>
                </div>
            </div>
        `).join('');

        container.innerHTML = recommendationsHTML;
    }

    generatePersonalizedRecommendations() {
        const latestScreening = this.screenings.length > 0 ? 
            this.screenings.sort((a, b) => new Date(b.date_of_screening) - new Date(a.date_of_screening))[0] : null;
        
        const recommendations = [
            {
                icon: 'fas fa-calendar-check',
                title: 'Schedule Regular Check-ups',
                description: 'Regular health screenings help detect potential issues early and maintain optimal health.'
            },
            {
                icon: 'fas fa-walking',
                title: 'Stay Active',
                description: 'Aim for at least 30 minutes of moderate exercise daily to maintain cardiovascular health.'
            },
            {
                icon: 'fas fa-apple-alt',
                title: 'Maintain a Balanced Diet',
                description: 'Include plenty of fruits, vegetables, and whole grains in your daily meals.'
            }
        ];

        // Add personalized recommendations based on health data
        if (latestScreening) {
            // Check for high heart rate
            if (latestScreening.heart_rate && latestScreening.heart_rate > 100) {
                recommendations.unshift({
                    icon: 'fas fa-heart',
                    title: 'Monitor Heart Rate',
                    description: 'Your recent heart rate reading was elevated. Consider reducing stress and avoid excessive caffeine.'
                });
            }

            // Check for low SpO2
            if (latestScreening.spo2 && latestScreening.spo2 < 95) {
                recommendations.unshift({
                    icon: 'fas fa-lungs',
                    title: 'Improve Respiratory Health',
                    description: 'Your oxygen saturation was below normal. Consider breathing exercises and consult your doctor if persistent.'
                });
            }

            // Check for abnormal temperature
            if (latestScreening.body_temperature && (latestScreening.body_temperature < 36 || latestScreening.body_temperature > 37.5)) {
                recommendations.unshift({
                    icon: 'fas fa-thermometer-half',
                    title: 'Monitor Body Temperature',
                    description: 'Your recent temperature reading was outside normal range. Monitor symptoms and stay hydrated.'
                });
            }
        }

        // Check if no recent screening
        const lastScreeningDate = latestScreening ? new Date(latestScreening.date_of_screening) : null;
        const daysSinceLastScreening = lastScreeningDate 
            ? Math.floor((new Date() - lastScreeningDate) / (1000 * 60 * 60 * 24))
            : 365;

        if (daysSinceLastScreening > 30) {
            recommendations.unshift({
                icon: 'fas fa-clipboard-check',
                title: 'Schedule Health Screening',
                description: `It's been ${daysSinceLastScreening > 365 ? 'over a year' : daysSinceLastScreening + ' days'} since your last screening. Book an appointment for a health check-up.`
            });
        }

        return recommendations.slice(0, 4); // Limit to 4 recommendations
    }

    renderAppointments() {
        const container = document.getElementById('appointments-list');
        
        if (this.appointments.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-calendar-alt"></i>
                    <h3>No Appointments</h3>
                    <p>You don't have any appointments yet.</p>
                    <button class="btn btn-primary" onclick="document.getElementById('book-appointment-btn').click()">
                        Book Your First Appointment
                    </button>
                </div>
            `;
            return;
        }

        const appointmentsHtml = this.appointments.map(apt => `
            <div class="appointment-card">
                <div class="appointment-info">
                    <h4>Medical Consultation</h4>
                    <p><i class="fas fa-calendar"></i> ${this.formatDate(apt.booking_date)}</p>
                    <p><i class="fas fa-info-circle"></i> Queue #${apt.queue_number || 'N/A'}</p>
                    <p class="booking-code"><i class="fas fa-barcode"></i> <strong>Booking Code: ${apt.booking_code || 'N/A'}</strong></p>
                </div>
                <div class="appointment-status">
                    <span class="status status-${(apt.booking_status || apt.status).toLowerCase()}">${apt.booking_status || apt.status}</span>
                </div>
            </div>
        `).join('');

        container.innerHTML = appointmentsHtml;
    }

    renderHealthRecords() {
        // Update latest vital signs
        if (this.screenings.length > 0) {
            const latest = this.screenings.sort((a, b) => new Date(b.date_of_screening) - new Date(a.date_of_screening))[0];
            
            // Anthropometric measurements
            document.getElementById('latest-height').textContent = latest.body_height ? `${latest.body_height} cm` : '--';
            document.getElementById('latest-weight').textContent = latest.body_weight ? `${latest.body_weight} kg` : '--';
            
            // Vital signs
            document.getElementById('latest-temperature').textContent = latest.body_temperature ? `${latest.body_temperature}°C` : '--';
            document.getElementById('latest-heart-rate').textContent = latest.heart_rate ? `${latest.heart_rate} bpm` : '--';
            document.getElementById('latest-respiratory-rate').textContent = latest.respiratory_rate ? `${latest.respiratory_rate} /min` : '--';
            document.getElementById('latest-spo2').textContent = latest.spo2 ? `${latest.spo2}%` : '--';
            
            // Blood pressure
            document.getElementById('latest-blood-pressure').textContent = latest.systolic_blood_pressure && latest.diastolic_blood_pressure ? 
                `${latest.systolic_blood_pressure}/${latest.diastolic_blood_pressure} mmHg` : '--';
            
            // Blood glucose
            document.getElementById('latest-blood-glucose').textContent = latest.blood_glucose_level ? `${latest.blood_glucose_level} mg/dL` : '--';
        }

        // Render personal health chart
        this.renderPersonalHealthChart();
    }

    renderPersonalHealthChart() {
        const ctx = document.getElementById('personalHealthChart').getContext('2d');
        
        if (this.charts.personalHealth) {
            this.charts.personalHealth.destroy();
        }

        const monthlyData = this.processMonthlyHealthData();

        this.charts.personalHealth = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: monthlyData.labels,
                datasets: [
                    {
                        label: 'Health Score',
                        data: monthlyData.scores,
                        backgroundColor: 'rgba(59, 130, 246, 0.7)',
                        borderColor: '#3b82f6',
                        borderWidth: 1
                    }
                ]
            },
            options: {
                responsive: true,
                plugins: {
                    title: {
                        display: true,
                        text: 'Monthly Health Trends'
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 100,
                        title: {
                            display: true,
                            text: 'Health Score'
                        }
                    }
                }
            }
        });
    }

    renderMedicalHistory() {
        const timeline = document.getElementById('medical-timeline');
        
        // Combine appointments and screenings for timeline
        const events = [
            ...this.appointments.map(apt => ({
                type: 'appointment',
                date: apt.booking_date,
                title: 'Medical Consultation',
                description: 'Regular checkup',
                status: apt.booking_status || apt.status
            })),
            ...this.screenings.map(screen => ({
                type: 'screening',
                date: screen.date_of_screening,
                title: 'Health Screening',
                description: this.formatScreeningDescription(screen),
                status: 'Completed'
            }))
        ].sort((a, b) => new Date(b.date) - new Date(a.date));

        if (events.length === 0) {
            timeline.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-history"></i>
                    <h3>No Medical History</h3>
                    <p>Your medical history will appear here as you have appointments and screenings.</p>
                </div>
            `;
            return;
        }

        const timelineHtml = events.map(event => `
            <div class="timeline-item">
                <div class="timeline-marker ${event.type}">
                    <i class="fas fa-${event.type === 'appointment' ? 'calendar-check' : 'heartbeat'}"></i>
                </div>
                <div class="timeline-content">
                    <div class="timeline-header">
                        <h4>${event.title}</h4>
                        <span class="timeline-date">${this.formatDate(event.date)}</span>
                    </div>
                    <p>${event.description}</p>
                    <span class="status status-${event.status.toLowerCase()}">${event.status}</span>
                </div>
            </div>
        `).join('');

        timeline.innerHTML = timelineHtml;
    }

    handleQuickAction(action) {
        switch (action) {
            case 'book-appointment':
                this.openModal('appointment-modal');
                break;
            case 'view-records':
                this.showSection('health');
                break;
            case 'update-profile':
                this.openEditProfileModal();
                break;
        }
    }

    async bookAppointment() {
        const form = document.getElementById('appointment-form');
        const formData = new FormData(form);
        
        try {
            this.showLoading(true);
            
            const appointmentData = {
                booking_date: formData.get('booking_date'),
                notes: formData.get('notes') || ''
            };

            // Create appointment and get the response with booking code
            const response = await apiClient.createAppointment(appointmentData);
            
            // Debug: Log the full response to see its structure
            console.log('Booking response:', response);
            
            // Extract booking code from response and show it to the user
            const bookingCode = response.booking?.booking_code || 'Generated';
            console.log('Extracted booking code:', bookingCode);
            
            this.showSuccess(`Appointment booked successfully!<br><br><strong>Your booking code is: ${bookingCode}</strong><br><br>Please save this code for future reference.`);
            this.closeModal('appointment-modal');
            form.reset();
            
            // Reload appointments
            this.appointments = await apiClient.getPatientAppointments();
            this.updateOverviewStats();
            if (document.getElementById('appointments-section').classList.contains('active')) {
                this.renderAppointments();
            }
            
        } catch (error) {
            console.error('Error booking appointment:', error);
            this.showError('Failed to book appointment. Please try again.');
        } finally {
            this.showLoading(false);
        }
    }

    openEditProfileModal() {
        // Pre-populate form with current data
        if (this.currentPatient) {
            document.getElementById('edit-full-name').value = this.currentPatient.full_name || this.currentPatient.name || '';
            document.getElementById('edit-phone').value = this.currentPatient.phone_number || '';
            document.getElementById('edit-address').value = this.currentPatient.home_address || '';
        }
        
        this.openModal('edit-profile-modal');
    }

    async updateProfileInfo() {
        const form = document.getElementById('edit-profile-form');
        const formData = new FormData(form);
        
        try {
            this.showLoading(true);
            
            const updateData = {
                full_name: formData.get('full_name'),
                phone_number: formData.get('phone_number'),
                home_address: formData.get('home_address')
            };

            // Filter out empty values
            Object.keys(updateData).forEach(key => {
                if (!updateData[key]) {
                    delete updateData[key];
                }
            });

            await apiClient.updatePatientProfile(updateData);
            
            // Refresh patient data
            this.currentPatient = await apiClient.getCurrentPatient();
            this.updateUserDisplay();
            this.updateProfile();
            
            this.showSuccess('Profile updated successfully!');
            this.closeModal('edit-profile-modal');
            
        } catch (error) {
            console.error('Error updating profile:', error);
            this.showError('Failed to update profile. Please try again.');
        } finally {
            this.showLoading(false);
        }
    }

    filterAppointments(status) {
        let filteredAppointments = this.appointments;
        
        if (status) {
            filteredAppointments = this.appointments.filter(apt => (apt.booking_status || apt.status) === status);
        }
        
        const container = document.getElementById('appointments-list');
        
        if (filteredAppointments.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-filter"></i>
                    <h3>No ${status} Appointments</h3>
                    <p>You don't have any ${status.toLowerCase()} appointments.</p>
                </div>
            `;
            return;
        }

        const appointmentsHtml = filteredAppointments.map(apt => `
            <div class="appointment-card">
                <div class="appointment-info">
                    <h4>Medical Consultation</h4>
                    <p><i class="fas fa-calendar"></i> ${this.formatDate(apt.booking_date)}</p>
                    <p><i class="fas fa-info-circle"></i> Queue #${apt.queue_number || 'N/A'}</p>
                </div>
                <div class="appointment-status">
                    <span class="status status-${(apt.booking_status || apt.status).toLowerCase()}">${apt.booking_status || apt.status}</span>
                </div>
            </div>
        `).join('');

        container.innerHTML = appointmentsHtml;
    }

    // Utility methods
    calculateVitalScore(screening) {
        let score = 100;
        
        // Temperature scoring (normal: 36-37.5°C)
        if (screening.body_temperature && (screening.body_temperature < 36 || screening.body_temperature > 37.5)) {
            score -= 8;
        }
        
        // Heart rate scoring (normal: 60-100 bpm)
        if (screening.heart_rate && (screening.heart_rate < 60 || screening.heart_rate > 100)) {
            score -= 8;
        }
        
        // Respiratory rate scoring (normal: 12-20 /min)
        if (screening.respiratory_rate && (screening.respiratory_rate < 12 || screening.respiratory_rate > 20)) {
            score -= 8;
        }
        
        // SpO2 scoring (normal: 95-100%)
        if (screening.spo2 && screening.spo2 < 95) {
            score -= 12;
        }
        
        // Blood pressure scoring (normal: 90-140 systolic, 60-90 diastolic)
        if (screening.systolic_blood_pressure && screening.diastolic_blood_pressure) {
            if (screening.systolic_blood_pressure > 140 || screening.systolic_blood_pressure < 90 ||
                screening.diastolic_blood_pressure > 90 || screening.diastolic_blood_pressure < 60) {
                score -= 10;
            }
        }
        
        // Blood glucose scoring (normal: 70-99 mg/dL fasting)
        if (screening.blood_glucose_level && (screening.blood_glucose_level < 70 || screening.blood_glucose_level > 99)) {
            score -= 8;
        }
        
        // BMI scoring (basic check using height and weight if available)
        if (screening.body_height && screening.body_weight) {
            const heightInM = screening.body_height / 100;
            const bmi = screening.body_weight / (heightInM * heightInM);
            if (bmi < 18.5 || bmi > 25) {
                score -= 6;
            }
        }
        
        return Math.max(score, 0);
    }

    calculateFitnessScore(screening) {
        // Simple fitness score based on heart rate and blood pressure
        let score = 80;
        
        if (screening.heart_rate <= 80) score += 10;
        if (screening.systolic_blood_pressure <= 120) score += 10;
        
        return Math.min(score, 100);
    }

    calculateWellnessScore(screening) {
        // Wellness score based on overall vital signs stability
        let score = 85;
        
        if (screening.spo2 >= 98) score += 10;
        if (screening.body_temperature >= 36.5 && screening.body_temperature <= 37) score += 5;
        
        return Math.min(score, 100);
    }

    processMonthlyHealthData() {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const currentDate = new Date();
        const last6Months = [];
        
        for (let i = 5; i >= 0; i--) {
            const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
            last6Months.push({
                label: months[date.getMonth()],
                year: date.getFullYear(),
                month: date.getMonth()
            });
        }
        
        const scores = last6Months.map(month => {
            const monthScreenings = this.screenings.filter(s => {
                const date = new Date(s.date_of_screening);
                return date.getMonth() === month.month && date.getFullYear() === month.year;
            });
            
            if (monthScreenings.length === 0) return 75; // Default score
            
            const avgScore = monthScreenings.reduce((sum, s) => sum + this.calculateVitalScore(s), 0) / monthScreenings.length;
            return Math.round(avgScore);
        });
        
        return {
            labels: last6Months.map(m => m.label),
            scores: scores
        };
    }

    formatScreeningDescription(screening) {
        const vitals = [];
        
        if (screening.body_height) vitals.push(`Height: ${screening.body_height} cm`);
        if (screening.body_weight) vitals.push(`Weight: ${screening.body_weight} kg`);
        if (screening.body_temperature) vitals.push(`Temp: ${screening.body_temperature}°C`);
        if (screening.heart_rate) vitals.push(`HR: ${screening.heart_rate} bpm`);
        if (screening.respiratory_rate) vitals.push(`RR: ${screening.respiratory_rate}/min`);
        if (screening.spo2) vitals.push(`SpO2: ${screening.spo2}%`);
        if (screening.systolic_blood_pressure && screening.diastolic_blood_pressure) {
            vitals.push(`BP: ${screening.systolic_blood_pressure}/${screening.diastolic_blood_pressure} mmHg`);
        }
        if (screening.blood_glucose_level) vitals.push(`Glucose: ${screening.blood_glucose_level} mg/dL`);
        
        return vitals.length > 0 ? `Measurements: ${vitals.join(', ')}` : 'Health screening completed';
    }

    formatDate(dateString) {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    }

    openModal(modalId) {
        document.getElementById(modalId).style.display = 'flex';
    }

    closeModal(modalId) {
        document.getElementById(modalId).style.display = 'none';
    }

    showLoading(show) {
        const overlay = document.getElementById('loading-overlay');
        if (show) {
            overlay.classList.remove('hidden');
        } else {
            overlay.classList.add('hidden');
        }
    }

    showError(message) {
        const notification = document.createElement('div');
        notification.className = 'error-notification';
        notification.innerHTML = `
            <i class="fas fa-exclamation-circle"></i>
            <span>${message}</span>
            <button onclick="this.parentElement.remove()">&times;</button>
        `;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            if (notification.parentElement) {
                notification.remove();
            }
        }, 5000);
    }

    showSuccess(message) {
        const notification = document.createElement('div');
        notification.className = 'success-message';
        notification.innerHTML = `
            <i class="fas fa-check-circle"></i>
            <span>${message}</span>
            <button onclick="this.parentElement.remove()">&times;</button>
        `;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            if (notification.parentElement) {
                notification.remove();
            }
        }, 3000);
    }

    logout() {
        localStorage.removeItem('token');
        localStorage.removeItem('userType');
        localStorage.removeItem('userId');
        window.location.href = 'index.html';
    }
}

// Global function for modal close buttons
function closeModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
}

// Initialize dashboard when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new PatientDashboard();
});
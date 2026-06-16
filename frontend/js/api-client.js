/**
 * HI-ME EHR API Client
 * JavaScript client for interacting with the HI-ME EHR API
 */

class HIMEAPIClient {
    constructor(baseURL = '/hime-ehr/api') {
        this.baseURL = baseURL;
        this.token = localStorage.getItem('token') || localStorage.getItem('access_token');
        this.refreshToken = localStorage.getItem('refresh_token');
        this.currentUser = JSON.parse(localStorage.getItem('current_user') || 'null');
        this.role = localStorage.getItem('userType') || localStorage.getItem('user_role');
    }

    // Set token method
    setToken(token) {
        this.token = token;
        localStorage.setItem('token', token);
    }

    // Set authentication headers
    getHeaders() {
        const headers = {
            'Content-Type': 'application/json'
        };
        
        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }
        
        return headers;
    }

    // Handle API responses
    async handleResponse(response) {
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || `HTTP error! status: ${response.status}`);
        }
        
        return data;
    }

    // ==================== AUTHENTICATION ====================

    async adminLogin(username, password) {
        try {
            const response = await fetch(`${this.baseURL}/auth/admin/login`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify({ username, password })
            });

            const data = await this.handleResponse(response);
            
            // Store authentication data
            this.token = data.access_token;
            this.refreshToken = data.refresh_token;
            this.currentUser = data.user;
            this.role = 'admin'; // Set role as admin for admin login
            
            localStorage.setItem('token', this.token);
            localStorage.setItem('access_token', this.token);
            localStorage.setItem('refresh_token', this.refreshToken);
            localStorage.setItem('current_user', JSON.stringify(this.currentUser));
            localStorage.setItem('userType', this.role);
            localStorage.setItem('user_role', this.role);
            
            return data;
        } catch (error) {
            console.error('Admin login error:', error);
            throw error;
        }
    }

    async patientLogin(patient_code, password) {
        try {
            const response = await fetch(`${this.baseURL}/auth/patient/login`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify({ patient_code, password })
            });

            const data = await this.handleResponse(response);
            
            // Store authentication data
            this.token = data.access_token;
            this.refreshToken = data.refresh_token;
            this.currentUser = data.user;
            this.role = 'patient'; // Set role as patient for patient login
            
            localStorage.setItem('token', this.token);
            localStorage.setItem('access_token', this.token);
            localStorage.setItem('refresh_token', this.refreshToken);
            localStorage.setItem('current_user', JSON.stringify(this.currentUser));
            localStorage.setItem('userType', this.role);
            localStorage.setItem('user_role', this.role);
            
            return data;
        } catch (error) {
            console.error('Patient login error:', error);
            throw error;
        }
    }

    async logout() {
        // Clear local storage
        localStorage.removeItem('token');
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('current_user');
        localStorage.removeItem('userType');
        localStorage.removeItem('user_role');
        
        // Clear instance variables
        this.token = null;
        this.refreshToken = null;
        this.currentUser = null;
        this.role = null;
        
        // Redirect to login page
        window.location.href = '/';
    }

    async registerPatient(patientData) {
        try {
            const response = await fetch(`${this.baseURL}/auth/patient/register`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(patientData)
            });

            return await this.handleResponse(response);
        } catch (error) {
            console.error('Patient registration error:', error);
            throw error;
        }
    }

    // ==================== ADMIN OPERATIONS ====================

    async getAdminDashboard() {
        try {
            const response = await fetch(`${this.baseURL}/admin/dashboard`, {
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Dashboard error:', error);
            throw error;
        }
    }

    async getSystemInfo() {
        try {
            const response = await fetch(`${this.baseURL}/admin/system-info`, {
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('System info error:', error);
            throw error;
        }
    }

    // ==================== PATIENT MANAGEMENT ====================

    async getAllPatients(page = 1, perPage = 10, search = '') {
        try {
            const params = new URLSearchParams({
                page: page.toString(),
                per_page: perPage.toString()
            });
            
            if (search) {
                params.append('search', search);
            }

            const response = await fetch(`${this.baseURL}/patients?${params}`, {
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Get patients error:', error);
            throw error;
        }
    }

    async getPatient(patientId) {
        try {
            const response = await fetch(`${this.baseURL}/patients/${patientId}`, {
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Get patient error:', error);
            throw error;
        }
    }

    async getPatientMedicalHistory(patientId) {
        try {
            const response = await fetch(`${this.baseURL}/patients/${patientId}/medical-history`, {
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Get medical history error:', error);
            throw error;
        }
    }

    async updatePatient(patientId, updates) {
        try {
            const response = await fetch(`${this.baseURL}/patients/${patientId}`, {
                method: 'PUT',
                headers: this.getHeaders(),
                body: JSON.stringify(updates)
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Update patient error:', error);
            throw error;
        }
    }

    async deletePatient(patientId) {
        try {
            const response = await fetch(`${this.baseURL}/patients/${patientId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Delete patient error:', error);
            throw error;
        }
    }

    // ==================== BOOKING MANAGEMENT ====================

    async getAllBookings(page = 1, perPage = 10, status = '', date = '') {
        try {
            const params = new URLSearchParams({
                page: page.toString(),
                per_page: perPage.toString()
            });
            
            if (status) params.append('status', status);
            if (date) params.append('date', date);

            const response = await fetch(`${this.baseURL}/bookings?${params}`, {
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Get bookings error:', error);
            throw error;
        }
    }

    async getPatientBookings(patientId) {
        try {
            const response = await fetch(`${this.baseURL}/patients/${patientId}/bookings`, {
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Get patient bookings error:', error);
            throw error;
        }
    }

    async createBooking(patientId, bookingDate, status = 'Scheduled') {
        try {
            const response = await fetch(`${this.baseURL}/bookings`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify({
                    patient_id: patientId,
                    booking_date: bookingDate,
                    booking_status: status
                })
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Create booking error:', error);
            throw error;
        }
    }

    async getBooking(bookingId) {
        try {
            const response = await fetch(`${this.baseURL}/bookings/${bookingId}`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            const result = await this.handleResponse(response);
            return result.booking || result;
        } catch (error) {
            console.error('Get booking error:', error);
            throw error;
        }
    }

    async updateBooking(bookingId, updates) {
        try {
            const response = await fetch(`${this.baseURL}/bookings/${bookingId}`, {
                method: 'PUT',
                headers: this.getHeaders(),
                body: JSON.stringify(updates)
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Update booking error:', error);
            throw error;
        }
    }

    async getTodayBookings() {
        try {
            const response = await fetch(`${this.baseURL}/bookings/today`, {
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Get today bookings error:', error);
            throw error;
        }
    }

    // ==================== SCREENING MANAGEMENT ====================

    async getAllScreenings(page = 1, perPage = 10) {
        try {
            const params = new URLSearchParams({
                page: page.toString(),
                per_page: perPage.toString()
            });

            const response = await fetch(`${this.baseURL}/screenings?${params}`, {
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Get screenings error:', error);
            throw error;
        }
    }

    async getPatientScreenings(patientId) {
        try {
            const response = await fetch(`${this.baseURL}/patients/${patientId}/screenings`, {
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Get patient screenings error:', error);
            throw error;
        }
    }

    async createScreening(patientId, bookingId, vitalSigns) {
        try {
            const response = await fetch(`${this.baseURL}/screenings`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify({
                    patient_id: patientId,
                    booking_id: bookingId,
                    ...vitalSigns
                })
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Create screening error:', error);
            throw error;
        }
    }

    async getAllScreenings(page = 1, perPage = 20) {
        try {
            const response = await fetch(`${this.baseURL}/screenings?page=${page}&per_page=${perPage}`, {
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Get all screenings error:', error);
            throw error;
        }
    }

    async getScreening(screeningId) {
        try {
            const response = await fetch(`${this.baseURL}/screenings/${screeningId}`, {
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Get screening error:', error);
            throw error;
        }
    }

    async getAdminStats() {
        try {
            const response = await fetch(`${this.baseURL}/admin/stats`, {
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Get admin stats error:', error);
            throw error;
        }
    }

    async getScreeningStats() {
        try {
            const response = await fetch(`${this.baseURL}/screenings/stats`, {
                headers: this.getHeaders()
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Get screening stats error:', error);
            throw error;
        }
    }

    // ==================== PATIENT-SPECIFIC METHODS ====================

    async getCurrentPatient() {
        try {
            const response = await fetch(`${this.baseURL}/auth/me`, {
                headers: this.getHeaders()
            });
            const data = await this.handleResponse(response);
            return data.user;
        } catch (error) {
            console.error('Get current patient error:', error);
            throw error;
        }
    }

    async getPatientAppointments() {
        try {
            // First get current patient ID
            const patientProfile = await this.getCurrentPatient();
            const patientId = patientProfile.patient_id;
            
            const response = await fetch(`${this.baseURL}/patients/${patientId}/bookings`, {
                headers: this.getHeaders()
            });
            const data = await this.handleResponse(response);
            return data.bookings || [];
        } catch (error) {
            console.error('Get patient appointments error:', error);
            throw error;
        }
    }

    async getPatientScreenings() {
        try {
            // First get current patient ID
            const patientProfile = await this.getCurrentPatient();
            const patientId = patientProfile.patient_id;
            
            const response = await fetch(`${this.baseURL}/patients/${patientId}/screenings`, {
                headers: this.getHeaders()
            });
            const data = await this.handleResponse(response);
            return data.screenings || [];
        } catch (error) {
            console.error('Get patient screenings error:', error);
            throw error;
        }
    }

    async updatePatientProfile(profileData) {
        try {
            // First get current patient ID
            const patientProfile = await this.getCurrentPatient();
            const patientId = patientProfile.patient_id;
            
            const response = await fetch(`${this.baseURL}/patients/${patientId}`, {
                method: 'PUT',
                headers: this.getHeaders(),
                body: JSON.stringify(profileData)
            });
            const data = await this.handleResponse(response);
            return data.patient;
        } catch (error) {
            console.error('Update patient profile error:', error);
            throw error;
        }
    }

    async createAppointment(appointmentData) {
        try {
            // First get current patient ID
            const patientProfile = await this.getCurrentPatient();
            const patientId = patientProfile.patient_id;
            
            const bookingData = {
                patient_id: patientId,
                booking_date: appointmentData.booking_date,
                booking_status: 'Scheduled'
            };
            
            const response = await fetch(`${this.baseURL}/bookings`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(bookingData)
            });
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Create appointment error:', error);
            throw error;
        }
    }

    // ==================== UTILITY METHODS ====================

    isAuthenticated() {
        // Check if token exists in either property or localStorage
        return this.token !== null || localStorage.getItem('token') !== null;
    }

    getCurrentUser() {
        return this.currentUser || JSON.parse(localStorage.getItem('current_user') || 'null');
    }

    getUserRole() {
        return this.role || localStorage.getItem('userType') || localStorage.getItem('user_role');
    }

    async healthCheck() {
        try {
            const response = await fetch(`${this.baseURL}/health`);
            return await this.handleResponse(response);
        } catch (error) {
            console.error('Health check error:', error);
            throw error;
        }
    }
}

// Create global API client instance
window.apiClient = new HIMEAPIClient();
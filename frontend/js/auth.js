/**
 * HI-ME EHR Authentication & Login Management
 * Handles login forms, tab switching, and authentication flow
 */

document.addEventListener('DOMContentLoaded', function() {
    // Initialize authentication system
    initializeAuth();
});

function initializeAuth() {
    // Check if user is already logged in
    checkExistingAuth();
    
    // Initialize tab switching
    initializeTabs();
    
    // Initialize login forms
    initializeLoginForms();
    
    // Initialize registration modal
    initializeRegistration();
    
    // Initialize error handling
    initializeErrorHandling();
}

function checkExistingAuth() {
    // Only check existing auth on the login page (index.html)
    const currentPage = window.location.pathname;
    const isLoginPage = currentPage === '/' || currentPage === '/index.html' || currentPage.endsWith('index.html');
    
    if (isLoginPage && apiClient.isAuthenticated()) {
        const role = apiClient.getUserRole();
        redirectToDashboard(role);
    }
}

function redirectToDashboard(role) {
    if (role === 'admin') {
        window.location.href = '/admin.html';
    } else if (role === 'patient') {
        window.location.href = '/patient.html';
    }
}

function initializeTabs() {
    const tabButtons = document.querySelectorAll('.tab-btn');
    const loginForms = document.querySelectorAll('.login-form');
    
    tabButtons.forEach(button => {
        button.addEventListener('click', function() {
            const tabType = this.dataset.tab;
            
            // Update active tab button
            tabButtons.forEach(btn => btn.classList.remove('active'));
            this.classList.add('active');
            
            // Update active form
            loginForms.forEach(form => form.classList.remove('active'));
            document.getElementById(`${tabType}-login`).classList.add('active');
        });
    });
}

function initializeLoginForms() {
    // Admin login form
    const adminForm = document.getElementById('admin-login-form');
    if (adminForm) {
        adminForm.addEventListener('submit', handleAdminLogin);
    }
    
    // Patient login form
    const patientForm = document.getElementById('patient-login-form');
    if (patientForm) {
        patientForm.addEventListener('submit', handlePatientLogin);
    }
}

async function handleAdminLogin(event) {
    event.preventDefault();
    
    const formData = new FormData(event.target);
    const username = formData.get('username');
    const password = formData.get('password');
    
    if (!username || !password) {
        showError('Please enter both username and password');
        return;
    }
    
    try {
        showLoading(true);
        hideError();
        
        console.log('Attempting admin login:', { username }); // Debug log
        
        const result = await apiClient.adminLogin(username, password);
        
        console.log('Admin login successful:', result); // Debug log
        
        showSuccess('Login successful! Redirecting...');
        
        setTimeout(() => {
            redirectToDashboard('admin');
        }, 1500);
        
    } catch (error) {
        console.error('Admin login failed:', error);
        showError(`Login failed: ${error.message}`);
    } finally {
        showLoading(false);
    }
}

async function handlePatientLogin(event) {
    event.preventDefault();
    
    const formData = new FormData(event.target);
    const patient_code = formData.get('patient_code');
    const password = formData.get('password');
    
    if (!patient_code || !password) {
        showError('Please enter both patient code and password');
        return;
    }
    
    try {
        showLoading(true);
        hideError();
        
        console.log('Attempting patient login:', { patient_code }); // Debug log
        
        const result = await apiClient.patientLogin(patient_code, password);
        
        console.log('Patient login successful:', result); // Debug log
        
        showSuccess('Login successful! Redirecting...');
        
        setTimeout(() => {
            redirectToDashboard('patient');
        }, 1500);
        
    } catch (error) {
        console.error('Patient login failed:', error);
        showError(`Login failed: ${error.message}`);
    } finally {
        showLoading(false);
    }
}

function initializeRegistration() {
    const showRegisterLink = document.getElementById('show-register');
    const registerModal = document.getElementById('register-modal');
    const closeModal = registerModal?.querySelector('.close');
    const registerForm = document.getElementById('patient-register-form');
    
    if (showRegisterLink && registerModal) {
        showRegisterLink.addEventListener('click', function(e) {
            e.preventDefault();
            registerModal.style.display = 'block';
        });
    }
    
    if (closeModal && registerModal) {
        closeModal.addEventListener('click', function() {
            registerModal.style.display = 'none';
        });
    }
    
    if (registerModal) {
        window.addEventListener('click', function(e) {
            if (e.target === registerModal) {
                registerModal.style.display = 'none';
            }
        });
    }
    
    if (registerForm) {
        registerForm.addEventListener('submit', handlePatientRegistration);
    }
}

async function handlePatientRegistration(event) {
    event.preventDefault();
    
    const formData = new FormData(event.target);
    const patientData = Object.fromEntries(formData.entries());
    
    // Validate required fields (patient_code is now auto-generated)
    const requiredFields = ['email_address', 'full_name', 'password'];
    const missingFields = requiredFields.filter(field => !patientData[field]);
    
    if (missingFields.length > 0) {
        showError(`Please fill in required fields: ${missingFields.join(', ')}`);
        return;
    }
    
    try {
        showLoading(true);
        hideError();
        
        console.log('Attempting patient registration:', { ...patientData, password: '[HIDDEN]' }); // Debug log
        
        const result = await apiClient.registerPatient(patientData);
        
        console.log('Patient registration successful:', result); // Debug log
        
        // Close modal and show success with generated codes
        document.getElementById('register-modal').style.display = 'none';
        
        const successMessage = `Registration successful!\nYour Patient Code: ${result.patient_code}\nPlease save this code for future logins.`;
        showSuccess(successMessage);
        
        // Clear the form
        event.target.reset();
        
        // Switch to patient login tab and pre-fill patient code
        const patientTab = document.querySelector('[data-tab="patient"]');
        const patientCodeInput = document.getElementById('patient-code');
        
        if (patientTab) {
            patientTab.click();
        }
        if (patientCodeInput) {
            patientCodeInput.value = result.patient_code;
        }
        
    } catch (error) {
        console.error('Patient registration failed:', error);
        showError(`Registration failed: ${error.message}`);
    } finally {
        showLoading(false);
    }
}

function initializeErrorHandling() {
    // Global error handler for unhandled promise rejections
    window.addEventListener('unhandledrejection', function(event) {
        console.error('Unhandled promise rejection:', event.reason);
        showError('An unexpected error occurred. Please try again.');
    });
}

// UI Helper Functions
function showLoading(show) {
    const loadingElement = document.getElementById('loading');
    if (loadingElement) {
        if (show) {
            loadingElement.classList.remove('hidden');
        } else {
            loadingElement.classList.add('hidden');
        }
    }
}

function showError(message) {
    const errorElement = document.getElementById('error-message');
    const errorText = document.getElementById('error-text');
    
    if (errorElement && errorText) {
        errorText.textContent = message;
        errorElement.classList.remove('hidden');
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            hideError();
        }, 5000);
    }
    
    console.error('Error shown to user:', message);
}

function hideError() {
    const errorElement = document.getElementById('error-message');
    if (errorElement) {
        errorElement.classList.add('hidden');
    }
}

function showSuccess(message) {
    // Create a temporary success message
    const successElement = document.createElement('div');
    successElement.className = 'success-message';
    successElement.innerHTML = `
        <i class="fas fa-check-circle"></i>
        <span>${message}</span>
    `;
    
    // Add to page
    const container = document.querySelector('.login-container');
    if (container) {
        container.appendChild(successElement);
        
        // Auto-remove after 3 seconds
        setTimeout(() => {
            if (successElement.parentNode) {
                successElement.parentNode.removeChild(successElement);
            }
        }, 3000);
    }
}

// Debug function to test API connection
async function testAPIConnection() {
    try {
        console.log('Testing API connection...');
        const health = await apiClient.healthCheck();
        console.log('API Health Check:', health);
        return true;
    } catch (error) {
        console.error('API connection failed:', error);
        showError('Cannot connect to server. Please check if the API is running.');
        return false;
    }
}

// Test API connection on page load
document.addEventListener('DOMContentLoaded', function() {
    setTimeout(testAPIConnection, 1000); // Wait 1 second after page load
});
# HI-ME EHR Flask API
# Main application entry point with frontend serving capability

from flask import Flask, send_from_directory, send_file, request
from flask_sqlalchemy import SQLAlchemy
from flask_jwt_extended import JWTManager
from flask_cors import CORS
from flask_bcrypt import Bcrypt
from datetime import timedelta
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Initialize extensions
from app.database import db, jwt, bcrypt

def create_app(config_name='development'):
    """Application factory pattern"""
    # Set template and static folders for frontend
    app = Flask(__name__, 
                static_folder='/var/www/html/hime-ehr/',
                static_url_path='')
    
    # Configuration
    if config_name == 'development':
        app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL', 
            'postgresql://postgres:postgres@localhost/hime_ehr')
        app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
        app.config['JWT_SECRET_KEY'] = os.getenv('JWT_SECRET_KEY', 
            'your-secret-key-change-in-production')
        app.config['JWT_ACCESS_TOKEN_EXPIRES'] = timedelta(hours=24)
        app.config['JWT_REFRESH_TOKEN_EXPIRES'] = timedelta(days=30)
        app.config['DEBUG'] = True
    
    # Initialize extensions with app
    db.init_app(app)
    jwt.init_app(app)
    bcrypt.init_app(app)
    
    # Enable CORS for all domains and all routes
    CORS(app, 
         origins=["http://localhost:8913", "http://127.0.0.1:8913", "http://localhost:8913", 
                 "http://10.28.20.65:8913", "http://192.168.1.1:8913", "http://192.168.1.2:8913", "*"],
         allow_headers=["Content-Type", "Authorization", "X-Device-ID", "User-Agent"],
         methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"])
    
    # Import models to ensure they're registered with SQLAlchemy
    from app.models import Administration, Patient, Booking, PatientScreening
    
    # Register API blueprints
    from app.routes.auth_routes import auth_bp
    from app.routes.admin_routes import admin_bp
    from app.routes.patient_routes import patient_bp
    from app.routes.booking_routes import booking_bp
    from app.routes.screening_routes import screening_bp
    
    # Register API blueprints with /api prefix
    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(admin_bp, url_prefix='/api/admin')
    app.register_blueprint(patient_bp, url_prefix='/api/patients')
    app.register_blueprint(booking_bp, url_prefix='/api/bookings')
    app.register_blueprint(screening_bp, url_prefix='/api/screenings')
    
    # Frontend routes
    @app.route('/')
    def index():
        """Serve the main login page"""
        return send_file('/var/www/html/hime-ehr/index.html')
    
    @app.route('/admin.html')
    def admin_dashboard():
        """Serve the admin dashboard"""
        return send_file('/var/www/html/hime-ehr/admin.html')
    
    @app.route('/patient.html')
    def patient_dashboard():
        """Serve the patient dashboard"""
        return send_file('/var/www/html/hime-ehr/patient.html')
    
    @app.route('/test')
    def test_page():
        """Serve the test page"""
        return send_file('/var/www/html/hime-ehr/test.html')
    
    # Serve static files (CSS, JS, images)
    @app.route('/css/<path:filename>')
    def serve_css(filename):
        return send_from_directory('/var/www/html/hime-ehr/css', filename)
    
    @app.route('/js/<path:filename>')
    def serve_js(filename):
        return send_from_directory('/var/www/html/hime-ehr/js', filename)
    
    # Simplified API routes for frontend compatibility (without /api prefix)
    @app.route('/admin/login', methods=['POST'])
    def admin_login_shortcut():
        from app.routes.auth_routes import admin_login
        return admin_login()
    
    @app.route('/patient/login', methods=['POST'])
    def patient_login_shortcut():
        from app.routes.auth_routes import patient_login
        return patient_login()
    
    @app.route('/patient/register', methods=['POST'])
    def patient_register_shortcut():
        from app.routes.auth_routes import patient_register
        return patient_register()
    
    # Admin shortcuts (for frontend compatibility)
    @app.route('/admin/patients', methods=['GET'])
    def admin_patients_shortcut():
        from app.routes.admin_routes import get_patients
        return get_patients()
    
    @app.route('/admin/patients/search', methods=['GET'])
    def admin_search_patients_shortcut():
        from app.routes.admin_routes import search_patients
        return search_patients()
    
    @app.route('/admin/bookings', methods=['GET'])
    def admin_bookings_shortcut():
        from app.routes.admin_routes import get_bookings
        return get_bookings()
    
    @app.route('/admin/bookings/<booking_id>/status', methods=['PUT'])
    def admin_update_booking_shortcut(booking_id):
        from app.routes.admin_routes import update_booking_status
        return update_booking_status(booking_id)
    
    @app.route('/admin/screenings', methods=['GET'])
    def admin_screenings_shortcut():
        from app.routes.admin_routes import get_screenings
        return get_screenings()
    
    @app.route('/admin/stats', methods=['GET'])
    def admin_stats_shortcut():
        from app.routes.admin_routes import get_system_stats
        return get_system_stats()
    
    # Patient shortcuts (for frontend compatibility)
    @app.route('/patient/profile', methods=['GET', 'PUT'])
    def patient_profile_shortcut():
        from app.routes.patient_routes import get_profile, update_profile
        if request.method == 'GET':
            return get_profile()
        else:
            return update_profile()
    
    @app.route('/patient/bookings', methods=['GET', 'POST'])
    def patient_bookings_shortcut():
        from app.routes.patient_routes import get_patient_bookings, create_booking
        if request.method == 'GET':
            return get_patient_bookings()
        else:
            return create_booking()
    
    @app.route('/patient/screenings', methods=['GET', 'POST'])
    def patient_screenings_shortcut():
        from app.routes.patient_routes import get_patient_screenings, create_screening
        if request.method == 'GET':
            return get_patient_screenings()
        else:
            return create_screening()
    
    # Health check endpoint
    @app.route('/api/health')
    def health_check():
        return {'status': 'healthy', 'message': 'HI-ME EHR API is running'}
    
    # Database test endpoint
    @app.route('/api/test/db')
    def test_database():
        try:
            from app.models import Patient, Administration, Booking, PatientScreening
            
            # Test database connection
            patient_count = Patient.query.count()
            admin_count = Administration.query.count()
            booking_count = Booking.query.count()
            screening_count = PatientScreening.query.count()
            
            # Check for bookings without booking codes
            bookings_without_codes = Booking.query.filter_by(booking_code=None).count()
            
            return {
                'status': 'connected',
                'counts': {
                    'patients': patient_count,
                    'admins': admin_count,
                    'bookings': booking_count,
                    'screenings': screening_count,
                    'bookings_without_codes': bookings_without_codes
                }
            }
        except Exception as e:
            return {'status': 'error', 'error': str(e)}, 500
    
    # Fix booking codes endpoint
    @app.route('/api/test/fix-booking-codes')
    def fix_booking_codes():
        try:
            from app.models import Booking
            from app.routes.booking_routes import generate_booking_code
            
            # Find bookings without codes
            bookings_without_codes = Booking.query.filter_by(booking_code=None).all()
            fixed_count = 0
            
            for booking in bookings_without_codes:
                # Generate a unique booking code
                for attempt in range(100):
                    booking_code = generate_booking_code()
                    existing = Booking.query.filter_by(booking_code=booking_code).first()
                    if not existing:
                        booking.booking_code = booking_code
                        fixed_count += 1
                        break
            
            db.session.commit()
            
            return {
                'status': 'success',
                'message': f'Fixed {fixed_count} bookings',
                'fixed_count': fixed_count
            }
        except Exception as e:
            db.session.rollback()
            return {'status': 'error', 'error': str(e)}, 500
    
    # Error handlers
    from app.utils.error_handlers import register_error_handlers
    register_error_handlers(app)
    
    # Create database tables
    with app.app_context():
        try:
            db.create_all()
            print("Database tables created successfully!")
        except Exception as e:
            print(f"Database initialization error: {e}")
    
    return app

if __name__ == '__main__':
    app = create_app()
    app.run(host='0.0.0.0', port=8913, debug=True)
# Authentication routes
# Login, logout, and token management

from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token, create_refresh_token, jwt_required, get_jwt_identity
from app.database import db, bcrypt
from app.models import Administration, Patient, Booking
from app.auth.decorators import validate_request_data
from datetime import datetime, timezone

auth_bp = Blueprint('auth', __name__)

@auth_bp.route('/admin/login', methods=['POST'])
@validate_request_data(['username', 'password'])
def admin_login():
    """Admin login endpoint"""
    data = request.get_json()
    username = data['username']
    password = data['password']
    
    # Find admin by username
    admin = Administration.query.filter_by(admin_username=username).first()
    
    if not admin or not bcrypt.check_password_hash(admin.password_hash, password):
        return jsonify({'error': 'Invalid username or password'}), 401
    
    # Update last login
    admin.last_login = datetime.now(timezone.utc)
    db.session.commit()
    
    # Create tokens with role claim
    additional_claims = {'role': 'admin'}
    access_token = create_access_token(
        identity=str(admin.admin_id),
        additional_claims=additional_claims
    )
    refresh_token = create_refresh_token(
        identity=str(admin.admin_id),
        additional_claims=additional_claims
    )
    
    return jsonify({
        'access_token': access_token,
        'refresh_token': refresh_token,
        'user': admin.to_dict(),
        'role': 'admin'
    }), 200

@auth_bp.route('/patient/login', methods=['POST'])
@validate_request_data(['patient_code', 'password'])
def patient_login():
    """Patient login endpoint - requires patient_code and password"""
    data = request.get_json()
    patient_code = data['patient_code']
    password = data['password']
    
    # Find patient by patient code
    patient = Patient.query.filter_by(patient_code=patient_code).first()
    
    if not patient or not bcrypt.check_password_hash(patient.password_hash, password):
        return jsonify({'error': 'Invalid patient code or password'}), 401
    
    # Create tokens with role claim
    additional_claims = {'role': 'patient'}
    access_token = create_access_token(
        identity=str(patient.patient_id),
        additional_claims=additional_claims
    )
    refresh_token = create_refresh_token(
        identity=str(patient.patient_id),
        additional_claims=additional_claims
    )
    
    return jsonify({
        'access_token': access_token,
        'refresh_token': refresh_token,
        'user': patient.to_dict(),
        'role': 'patient'
    }), 200

@auth_bp.route('/refresh', methods=['POST'])
@jwt_required(refresh=True)
def refresh():
    """Refresh access token"""
    current_user_id = get_jwt_identity()
    
    # Get user role from refresh token (you might need to implement this)
    # For now, we'll check both admin and patient tables
    admin = Administration.query.filter_by(admin_id=current_user_id).first()
    patient = Patient.query.filter_by(patient_id=current_user_id).first()
    
    if admin:
        additional_claims = {'role': 'admin'}
        user_data = admin.to_dict()
        role = 'admin'
    elif patient:
        additional_claims = {'role': 'patient'}
        user_data = patient.to_dict()
        role = 'patient'
    else:
        return jsonify({'error': 'User not found'}), 404
    
    new_access_token = create_access_token(
        identity=current_user_id,
        additional_claims=additional_claims
    )
    
    return jsonify({
        'access_token': new_access_token,
        'user': user_data,
        'role': role
    }), 200

@auth_bp.route('/me', methods=['GET'])
@jwt_required()
def get_current_user():
    """Get current user information"""
    from app.auth.decorators import get_current_user
    
    user = get_current_user()
    if not user:
        return jsonify({'error': 'User not found'}), 404
    
    # Determine role based on user type
    if isinstance(user, Administration):
        role = 'admin'
    elif isinstance(user, Patient):
        role = 'patient'
    else:
        role = 'unknown'
    
    return jsonify({
        'user': user.to_dict(),
        'role': role
    }), 200

def generate_patient_code():
    """Generate auto-incremented patient code with PAT prefix"""
    # Get the highest existing patient code number
    last_patient = Patient.query.filter(
        Patient.patient_code.like('PAT%')
    ).order_by(Patient.patient_code.desc()).first()
    
    if last_patient:
        # Extract number from last patient code (e.g., PAT001 -> 1)
        try:
            last_number = int(last_patient.patient_code[3:])
            next_number = last_number + 1
        except ValueError:
            next_number = 1
    else:
        next_number = 1
    
    # Format with zero padding (PAT001, PAT002, etc.)
    return f"PAT{next_number:03d}"

@auth_bp.route('/patient/register', methods=['POST'])
@validate_request_data(['password', 'email_address', 'full_name'])
def patient_register():
    """Patient registration endpoint - auto-generates patient_code"""
    data = request.get_json()
    
    # Check if email already exists
    existing_patient = Patient.query.filter_by(email_address=data['email_address']).first()
    if existing_patient:
        return jsonify({'error': 'Email address already exists'}), 409
    
    # Generate unique patient code
    max_attempts = 100
    for attempt in range(max_attempts):
        patient_code = generate_patient_code()
        existing_code = Patient.query.filter_by(patient_code=patient_code).first()
        if not existing_code:
            break
    else:
        return jsonify({'error': 'Failed to generate unique patient code'}), 500
    
    # Hash password
    password_hash = bcrypt.generate_password_hash(data['password']).decode('utf-8')
    
    # Create new patient
    patient = Patient(
        patient_code=patient_code,
        password_hash=password_hash,
        email_address=data['email_address'],
        full_name=data['full_name'],
        home_address=data.get('home_address'),
        date_of_birth=data.get('date_of_birth'),
        place_of_birth=data.get('place_of_birth'),
        sex=data.get('sex'),
        phone_number=data.get('phone_number'),
        nik_number=data.get('nik_number')
    )
    
    try:
        db.session.add(patient)
        db.session.commit()
        
        return jsonify({
            'message': 'Patient registered successfully',
            'patient': patient.to_dict(),
            'patient_code': patient_code,
            'instructions': 'Please save your Patient Code for future logins'
        }), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Registration failed', 'details': str(e)}), 500

@auth_bp.route('/admin/register', methods=['POST'])
@validate_request_data(['admin_username', 'password', 'email_address'])
def admin_register():
    """Admin registration endpoint (for development/testing)"""
    data = request.get_json()
    
    # Check if admin username or email already exists
    existing_admin = Administration.query.filter(
        (Administration.admin_username == data['admin_username']) |
        (Administration.email_address == data['email_address'])
    ).first()
    
    if existing_admin:
        return jsonify({'error': 'Admin username or email already exists'}), 409
    
    # Hash password
    password_hash = bcrypt.generate_password_hash(data['password']).decode('utf-8')
    
    # Create new admin
    admin = Administration(
        admin_username=data['admin_username'],
        password_hash=password_hash,
        email_address=data['email_address']
    )
    
    try:
        db.session.add(admin)
        db.session.commit()
        
        return jsonify({
            'message': 'Admin registered successfully',
            'admin': admin.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Registration failed', 'details': str(e)}), 500
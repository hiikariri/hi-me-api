# Authentication utilities and decorators
# JWT-based authentication with role-based access control

from functools import wraps
from flask import jsonify, request
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from app.models import Administration, Patient
from app.database import db

def admin_required(f):
    """Decorator to require admin privileges"""
    @wraps(f)
    @jwt_required()
    def decorated_function(*args, **kwargs):
        current_user_id = get_jwt_identity()
        claims = get_jwt()
        
        if claims.get('role') != 'admin':
            return jsonify({'error': 'Admin privileges required'}), 403
            
        # Verify admin exists
        admin = Administration.query.filter_by(admin_id=current_user_id).first()
        if not admin:
            return jsonify({'error': 'Invalid admin user'}), 403
            
        return f(*args, **kwargs)
    return decorated_function

def patient_required(f):
    """Decorator to require patient privileges"""
    @wraps(f)
    @jwt_required()
    def decorated_function(*args, **kwargs):
        current_user_id = get_jwt_identity()
        claims = get_jwt()
        
        if claims.get('role') != 'patient':
            return jsonify({'error': 'Patient privileges required'}), 403
            
        # Verify patient exists
        patient = Patient.query.filter_by(patient_id=current_user_id).first()
        if not patient:
            return jsonify({'error': 'Invalid patient user'}), 403
            
        return f(*args, **kwargs)
    return decorated_function

def admin_or_patient_required(f):
    """Decorator to require either admin or patient privileges"""
    @wraps(f)
    @jwt_required()
    def decorated_function(*args, **kwargs):
        current_user_id = get_jwt_identity()
        claims = get_jwt()
        role = claims.get('role')
        
        if role not in ['admin', 'patient']:
            return jsonify({'error': 'Authentication required'}), 403
            
        # Verify user exists based on role
        if role == 'admin':
            user = Administration.query.filter_by(admin_id=current_user_id).first()
        else:
            user = Patient.query.filter_by(patient_id=current_user_id).first()
            
        if not user:
            return jsonify({'error': 'Invalid user'}), 403
            
        return f(*args, **kwargs)
    return decorated_function

def patient_owns_resource(f):
    """Decorator to ensure patient can only access their own resources"""
    @wraps(f)
    @jwt_required()
    def decorated_function(*args, **kwargs):
        current_user_id = get_jwt_identity()
        claims = get_jwt()
        role = claims.get('role')
        
        # Admin can access any resource
        if role == 'admin':
            return f(*args, **kwargs)
            
        # Patient can only access their own resources
        if role == 'patient':
            # Check if patient_id in URL matches current user
            patient_id = kwargs.get('patient_id') or request.view_args.get('patient_id')
            if patient_id and str(patient_id) != str(current_user_id):
                return jsonify({'error': 'Access denied to this resource'}), 403
                
        return f(*args, **kwargs)
    return decorated_function

def get_current_user():
    """Get current authenticated user object"""
    current_user_id = get_jwt_identity()
    claims = get_jwt()
    role = claims.get('role')
    
    if role == 'admin':
        return Administration.query.filter_by(admin_id=current_user_id).first()
    elif role == 'patient':
        return Patient.query.filter_by(patient_id=current_user_id).first()
    
    return None

def validate_request_data(required_fields):
    """Decorator to validate required fields in request JSON"""
    def decorator(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            if not request.is_json:
                return jsonify({'error': 'Content-Type must be application/json'}), 400
                
            data = request.get_json()
            if not data:
                return jsonify({'error': 'No JSON data provided'}), 400
                
            missing_fields = []
            for field in required_fields:
                if field not in data or data[field] is None or data[field] == '':
                    missing_fields.append(field)
                    
            if missing_fields:
                return jsonify({
                    'error': 'Missing required fields',
                    'missing_fields': missing_fields
                }), 400
                
            return f(*args, **kwargs)
        return decorated_function
    return decorator
# Patient management routes
# CRUD operations for patients with role-based access control

from flask import Blueprint, request, jsonify
from flask_jwt_extended import get_jwt_identity
from app.database import db
from app.models import Patient, Booking, PatientScreening
from app.auth.decorators import admin_required, patient_required, admin_or_patient_required, patient_owns_resource, validate_request_data

patient_bp = Blueprint('patients', __name__)

@patient_bp.route('', methods=['GET'])
@admin_required
def get_all_patients():
    """Get all patients (admin only)"""
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 10, type=int)
        search = request.args.get('search', '')
        
        query = Patient.query
        
        if search:
            query = query.filter(
                Patient.full_name.ilike(f'%{search}%') |
                Patient.patient_code.ilike(f'%{search}%') |
                Patient.email_address.ilike(f'%{search}%')
            )
        
        patients = query.paginate(
            page=page, per_page=per_page, error_out=False
        )
        
        return jsonify({
            'patients': [patient.to_dict() for patient in patients.items],
            'pagination': {
                'page': page,
                'pages': patients.pages,
                'per_page': per_page,
                'total': patients.total
            }
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Failed to retrieve patients', 'details': str(e)}), 500

@patient_bp.route('/<uuid:patient_id>', methods=['GET'])
@admin_or_patient_required
@patient_owns_resource
def get_patient(patient_id):
    """Get specific patient information"""
    try:
        patient = Patient.query.get_or_404(patient_id)
        return jsonify({'patient': patient.to_dict(include_sensitive=True)}), 200
        
    except Exception as e:
        return jsonify({'error': 'Patient not found', 'details': str(e)}), 404

@patient_bp.route('/<uuid:patient_id>', methods=['PUT'])
@admin_or_patient_required
@patient_owns_resource
def update_patient(patient_id):
    """Update patient information"""
    try:
        patient = Patient.query.get_or_404(patient_id)
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        # Update allowed fields
        updatable_fields = [
            'full_name', 'home_address', 'date_of_birth', 'place_of_birth',
            'sex', 'phone_number', 'nik_number', 'profile_picture'
        ]
        
        for field in updatable_fields:
            if field in data:
                setattr(patient, field, data[field])
        
        # Handle email update (admin only or current user)
        if 'email_address' in data:
            # Check if email already exists
            existing = Patient.query.filter(
                Patient.email_address == data['email_address'],
                Patient.patient_id != patient_id
            ).first()
            if existing:
                return jsonify({'error': 'Email address already exists'}), 409
            patient.email_address = data['email_address']
        
        db.session.commit()
        
        return jsonify({
            'message': 'Patient updated successfully',
            'patient': patient.to_dict(include_sensitive=True)
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Failed to update patient', 'details': str(e)}), 500

@patient_bp.route('/<uuid:patient_id>', methods=['DELETE'])
@admin_required
def delete_patient(patient_id):
    """Delete patient (admin only)"""
    try:
        patient = Patient.query.get_or_404(patient_id)
        
        # Patient deletion will cascade to bookings and screenings
        db.session.delete(patient)
        db.session.commit()
        
        return jsonify({'message': 'Patient deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Failed to delete patient', 'details': str(e)}), 500

@patient_bp.route('/<uuid:patient_id>/bookings', methods=['GET'])
@admin_or_patient_required
@patient_owns_resource
def get_patient_bookings(patient_id):
    """Get all bookings for a specific patient"""
    try:
        patient = Patient.query.get_or_404(patient_id)
        
        bookings = Booking.query.filter_by(patient_id=patient_id).order_by(
            Booking.booking_date.desc()
        ).all()
        
        return jsonify({
            'patient': patient.to_dict(),
            'bookings': [booking.to_dict() for booking in bookings]
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Failed to retrieve bookings', 'details': str(e)}), 500

@patient_bp.route('/<uuid:patient_id>/screenings', methods=['GET'])
@admin_or_patient_required
@patient_owns_resource
def get_patient_screenings(patient_id):
    """Get all screenings for a specific patient"""
    try:
        patient = Patient.query.get_or_404(patient_id)
        
        screenings = PatientScreening.query.filter_by(patient_id=patient_id).order_by(
            PatientScreening.date_of_screening.desc()
        ).all()
        
        return jsonify({
            'patient': patient.to_dict(),
            'screenings': [screening.to_dict() for screening in screenings]
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Failed to retrieve screenings', 'details': str(e)}), 500

@patient_bp.route('/<uuid:patient_id>/medical-history', methods=['GET'])
@admin_or_patient_required
@patient_owns_resource
def get_patient_medical_history(patient_id):
    """Get complete medical history for a patient"""
    try:
        patient = Patient.query.get_or_404(patient_id)
        
        # Get bookings with screenings
        bookings = db.session.query(Booking).filter_by(patient_id=patient_id).all()
        screenings = db.session.query(PatientScreening).filter_by(patient_id=patient_id).all()
        
        # Organize data by date
        medical_history = []
        for screening in screenings:
            history_entry = {
                'date': screening.date_of_screening.isoformat() if screening.date_of_screening else None,
                'screening': screening.to_dict(),
                'booking': None
            }
            
            # Find associated booking
            if screening.booking_id:
                booking = next((b for b in bookings if str(b.booking_id) == str(screening.booking_id)), None)
                if booking:
                    history_entry['booking'] = booking.to_dict()
            
            medical_history.append(history_entry)
        
        # Sort by date (most recent first)
        medical_history.sort(key=lambda x: x['date'] or '', reverse=True)
        
        return jsonify({
            'patient': patient.to_dict(),
            'medical_history': medical_history,
            'total_screenings': len(screenings),
            'total_bookings': len(bookings)
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Failed to retrieve medical history', 'details': str(e)}), 500

@patient_bp.route('/search', methods=['GET'])
@admin_required
def search_patients():
    """Search patients by various criteria (admin only)"""
    try:
        query = request.args.get('q', '')
        search_type = request.args.get('type', 'all')  # all, name, code, email, nik
        
        if not query:
            return jsonify({'error': 'Search query required'}), 400
        
        patient_query = Patient.query
        
        if search_type == 'name':
            patient_query = patient_query.filter(Patient.full_name.ilike(f'%{query}%'))
        elif search_type == 'code':
            patient_query = patient_query.filter(Patient.patient_code.ilike(f'%{query}%'))
        elif search_type == 'email':
            patient_query = patient_query.filter(Patient.email_address.ilike(f'%{query}%'))
        elif search_type == 'nik':
            patient_query = patient_query.filter(Patient.nik_number.ilike(f'%{query}%'))
        else:  # search all fields
            patient_query = patient_query.filter(
                Patient.full_name.ilike(f'%{query}%') |
                Patient.patient_code.ilike(f'%{query}%') |
                Patient.email_address.ilike(f'%{query}%') |
                Patient.nik_number.ilike(f'%{query}%')
            )
        
        patients = patient_query.limit(20).all()
        
        return jsonify({
            'patients': [patient.to_dict() for patient in patients],
            'search_query': query,
            'search_type': search_type,
            'results_count': len(patients)
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Search failed', 'details': str(e)}), 500
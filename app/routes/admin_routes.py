# Admin management routes
# Admin-specific operations and system management

from flask import Blueprint, request, jsonify
from app.database import db
from app.models import Administration, Patient, Booking, PatientScreening
from app.auth.decorators import admin_required

admin_bp = Blueprint('admin', __name__)

@admin_bp.route('/dashboard', methods=['GET'])
@admin_required
def get_dashboard():
    """Get admin dashboard statistics"""
    try:
        # Count totals
        total_patients = Patient.query.count()
        total_bookings = Booking.query.count()
        total_screenings = PatientScreening.query.count()
        total_admins = Administration.query.count()
        
        # Recent activities
        recent_patients = Patient.query.order_by(Patient.created_at.desc()).limit(5).all()
        recent_bookings = Booking.query.order_by(Booking.created_at.desc()).limit(5).all()
        recent_screenings = PatientScreening.query.order_by(PatientScreening.created_at.desc()).limit(5).all()
        
        # Booking status distribution
        from sqlalchemy import func
        booking_stats = db.session.query(
            Booking.booking_status,
            func.count(Booking.booking_id).label('count')
        ).group_by(Booking.booking_status).all()
        
        return jsonify({
            'totals': {
                'patients': total_patients,
                'bookings': total_bookings,
                'screenings': total_screenings,
                'admins': total_admins
            },
            'recent_activities': {
                'patients': [patient.to_dict() for patient in recent_patients],
                'bookings': [booking.to_dict() for booking in recent_bookings],
                'screenings': [screening.to_dict() for screening in recent_screenings]
            },
            'booking_status_distribution': [
                {'status': status, 'count': count} for status, count in booking_stats
            ]
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Failed to retrieve dashboard data', 'details': str(e)}), 500

@admin_bp.route('/system-info', methods=['GET'])
@admin_required
def get_system_info():
    """Get system information"""
    try:
        from datetime import datetime
        import sys
        
        return jsonify({
            'server_time': datetime.now().isoformat(),
            'python_version': sys.version,
            'database_status': 'connected',
            'api_version': '1.0.0'
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Failed to retrieve system info', 'details': str(e)}), 500

@admin_bp.route('/patients', methods=['GET'])
@admin_required
def get_patients():
    """Get all patients with pagination"""
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 20, type=int)
        
        patients = Patient.query.order_by(Patient.created_at.desc()).paginate(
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

@admin_bp.route('/patients/search', methods=['GET'])
@admin_required
def search_patients():
    """Search patients by name or code"""
    try:
        query = request.args.get('q', '').strip()
        if not query:
            return jsonify({'patients': []}), 200
        
        # Search by name or patient code
        patients = Patient.query.filter(
            (Patient.full_name.ilike(f'%{query}%')) |
            (Patient.patient_code.ilike(f'%{query}%'))
        ).limit(10).all()
        
        return jsonify({
            'patients': [patient.to_dict() for patient in patients]
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Failed to search patients', 'details': str(e)}), 500

@admin_bp.route('/bookings', methods=['GET'])
@admin_required
def get_bookings():
    """Get all bookings with pagination"""
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 20, type=int)
        
        bookings = Booking.query.join(Patient).order_by(
            Booking.created_at.desc()
        ).paginate(page=page, per_page=per_page, error_out=False)
        
        # Enrich with patient information
        enriched_bookings = []
        for booking in bookings.items:
            booking_dict = booking.to_dict()
            patient = Patient.query.get(booking.patient_id)
            if patient:
                booking_dict['patient_name'] = patient.full_name
                booking_dict['patient_code'] = patient.patient_code
            enriched_bookings.append(booking_dict)
        
        return jsonify({
            'bookings': enriched_bookings,
            'pagination': {
                'page': page,
                'pages': bookings.pages,
                'per_page': per_page,
                'total': bookings.total
            }
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Failed to retrieve bookings', 'details': str(e)}), 500

@admin_bp.route('/bookings/<uuid:booking_id>/status', methods=['PUT'])
@admin_required
def update_booking_status(booking_id):
    """Update booking status"""
    try:
        booking = Booking.query.get_or_404(booking_id)
        data = request.get_json()
        
        if not data or 'status' not in data:
            return jsonify({'error': 'Status is required'}), 400
        
        valid_statuses = ['pending', 'confirmed', 'completed', 'cancelled']
        if data['status'] not in valid_statuses:
            return jsonify({'error': f'Invalid status. Must be one of: {valid_statuses}'}), 400
        
        booking.booking_status = data['status']
        db.session.commit()
        
        return jsonify({
            'message': 'Booking status updated successfully',
            'booking': booking.to_dict()
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Failed to update booking status', 'details': str(e)}), 500

@admin_bp.route('/screenings', methods=['GET'])
@admin_required
def get_screenings():
    """Get all screenings with patient information"""
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 20, type=int)
        
        screenings = PatientScreening.query.join(Patient).order_by(
            PatientScreening.date_of_screening.desc()
        ).paginate(page=page, per_page=per_page, error_out=False)
        
        # Create enriched screening data with patient information
        enriched_screenings = []
        for screening in screenings.items:
            screening_dict = screening.to_dict()
            # Add patient information
            patient = Patient.query.get(screening.patient_id)
            if patient:
                screening_dict['patient_name'] = patient.full_name
                screening_dict['patient_code'] = patient.patient_code
            else:
                screening_dict['patient_name'] = 'Unknown'
                screening_dict['patient_code'] = 'N/A'
            enriched_screenings.append(screening_dict)
        
        return jsonify({
            'screenings': enriched_screenings,
            'pagination': {
                'page': page,
                'pages': screenings.pages,
                'per_page': per_page,
                'total': screenings.total
            }
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Failed to retrieve screenings', 'details': str(e)}), 500

@admin_bp.route('/stats', methods=['GET'])
@admin_required
def get_system_stats():
    """Get system statistics"""
    try:
        from datetime import datetime, timedelta
        from sqlalchemy import func
        
        # Basic counts
        total_patients = Patient.query.count()
        total_bookings = Booking.query.count()
        total_screenings = PatientScreening.query.count()
        
        # Today's screenings
        today = datetime.now().date()
        today_screenings = PatientScreening.query.filter(
            func.date(PatientScreening.date_of_screening) == today
        ).count()
        
        # Unique patients screened
        unique_patients_screened = db.session.query(
            PatientScreening.patient_id
        ).distinct().count()
        
        return jsonify({
            'total_screenings': total_screenings,
            'today_screenings': today_screenings,
            'unique_patients_screened': unique_patients_screened,
            'total_patients': total_patients,
            'total_bookings': total_bookings
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Failed to retrieve statistics', 'details': str(e)}), 500
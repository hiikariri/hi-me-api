# Booking management routes
# CRUD operations for appointments

from flask import Blueprint, request, jsonify
from app.database import db
from app.models import Booking, Patient
from app.auth.decorators import admin_required, admin_or_patient_required, patient_owns_resource, validate_request_data
from datetime import datetime

booking_bp = Blueprint('bookings', __name__)

def generate_booking_code():
    """Generate auto-incremented booking code with BOOK prefix"""
    # Get the highest existing booking code number
    last_booking = Booking.query.filter(
        Booking.booking_code.like('BOOK%')
    ).order_by(Booking.booking_code.desc()).first()
    
    if last_booking:
        # Extract number from last booking code (e.g., BOOK001 -> 1)
        try:
            last_number = int(last_booking.booking_code[4:])
            next_number = last_number + 1
        except ValueError:
            next_number = 1
    else:
        next_number = 1
    
    # Format with zero padding (BOOK001, BOOK002, etc.)
    return f"BOOK{next_number:03d}"

@booking_bp.route('', methods=['GET'])
@admin_required
def get_all_bookings():
    """Get all bookings (admin only)"""
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 10, type=int)
        status = request.args.get('status', '')
        date = request.args.get('date', '')
        
        query = Booking.query.join(Patient)
        
        if status:
            query = query.filter(Booking.booking_status == status)
        
        if date:
            try:
                booking_date = datetime.strptime(date, '%Y-%m-%d').date()
                query = query.filter(Booking.booking_date == booking_date)
            except ValueError:
                return jsonify({'error': 'Invalid date format. Use YYYY-MM-DD'}), 400
        
        bookings_paginated = query.order_by(Booking.booking_date.desc()).paginate(
            page=page, per_page=per_page, error_out=False
        )
        
        return jsonify({
            'bookings': [booking.to_dict() for booking in bookings_paginated.items],
            'pagination': {
                'page': page,
                'pages': bookings_paginated.pages,
                'per_page': per_page,
                'total': bookings_paginated.total
            }
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Failed to retrieve bookings', 'details': str(e)}), 500

@booking_bp.route('/<uuid:booking_id>', methods=['GET'])
@admin_or_patient_required
def get_booking(booking_id):
    """Get specific booking"""
    try:
        booking = Booking.query.get_or_404(booking_id)
        
        # Check if patient owns this booking
        from flask_jwt_extended import get_jwt_identity, get_jwt
        current_user_id = get_jwt_identity()
        claims = get_jwt()
        
        if claims.get('role') == 'patient' and str(booking.patient_id) != str(current_user_id):
            return jsonify({'error': 'Access denied to this booking'}), 403
        
        return jsonify({'booking': booking.to_dict()}), 200
        
    except Exception as e:
        return jsonify({'error': 'Booking not found', 'details': str(e)}), 404

@booking_bp.route('', methods=['POST'])
@validate_request_data(['patient_id', 'booking_date'])
def create_booking():
    """Create new booking"""
    try:
        data = request.get_json()
        
        # Verify patient exists
        patient = Patient.query.get(data['patient_id'])
        if not patient:
            return jsonify({'error': 'Patient not found'}), 404
        
        # Check authorization
        from flask_jwt_extended import get_jwt_identity, get_jwt, jwt_required
        from functools import wraps
        
        @jwt_required()
        def check_auth():
            current_user_id = get_jwt_identity()
            claims = get_jwt()
            role = claims.get('role')
            
            # Admin can create for any patient, patient can only create for themselves
            if role == 'patient' and str(data['patient_id']) != str(current_user_id):
                return jsonify({'error': 'Can only create bookings for yourself'}), 403
            return None
        
        auth_result = check_auth()
        if auth_result:
            return auth_result
        
        # Parse booking date
        try:
            booking_date = datetime.strptime(data['booking_date'], '%Y-%m-%d').date()
        except ValueError:
            return jsonify({'error': 'Invalid date format. Use YYYY-MM-DD'}), 400
        
        # Generate unique booking code
        max_attempts = 100
        for attempt in range(max_attempts):
            booking_code = generate_booking_code()
            existing_code = Booking.query.filter_by(booking_code=booking_code).first()
            if not existing_code:
                break
        else:
            return jsonify({'error': 'Failed to generate unique booking code'}), 500
        
        # Generate queue number (simple approach - next number for the date)
        last_booking = Booking.query.filter_by(booking_date=booking_date).order_by(
            Booking.queue_number.desc()
        ).first()
        queue_number = (last_booking.queue_number or 0) + 1 if last_booking else 1
        
        # Create booking
        booking = Booking(
            patient_id=data['patient_id'],
            booking_code=booking_code,
            booking_date=booking_date,
            queue_number=queue_number,
            booking_status=data.get('booking_status', 'Scheduled')
        )
        
        db.session.add(booking)
        db.session.commit()
        
        return jsonify({
            'message': 'Booking created successfully',
            'booking': booking.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Failed to create booking', 'details': str(e)}), 500

@booking_bp.route('/<uuid:booking_id>', methods=['PUT'])
@admin_or_patient_required
def update_booking(booking_id):
    """Update booking"""
    try:
        booking = Booking.query.get_or_404(booking_id)
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        # Check authorization
        from flask_jwt_extended import get_jwt_identity, get_jwt
        current_user_id = get_jwt_identity()
        claims = get_jwt()
        
        if claims.get('role') == 'patient' and str(booking.patient_id) != str(current_user_id):
            return jsonify({'error': 'Access denied to this booking'}), 403
        
        # Update allowed fields
        if 'booking_date' in data:
            try:
                booking.booking_date = datetime.strptime(data['booking_date'], '%Y-%m-%d').date()
            except ValueError:
                return jsonify({'error': 'Invalid date format. Use YYYY-MM-DD'}), 400
        
        if 'booking_status' in data:
            valid_statuses = ['Scheduled', 'Confirmed', 'Cancelled', 'Completed']
            if data['booking_status'] not in valid_statuses:
                return jsonify({'error': f'Invalid status. Must be one of: {valid_statuses}'}), 400
            booking.booking_status = data['booking_status']
        
        db.session.commit()
        
        return jsonify({
            'message': 'Booking updated successfully',
            'booking': booking.to_dict()
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Failed to update booking', 'details': str(e)}), 500

@booking_bp.route('/<uuid:booking_id>', methods=['DELETE'])
@admin_required
def delete_booking(booking_id):
    """Delete booking (admin only)"""
    try:
        booking = Booking.query.get_or_404(booking_id)
        
        db.session.delete(booking)
        db.session.commit()
        
        return jsonify({'message': 'Booking deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Failed to delete booking', 'details': str(e)}), 500

@booking_bp.route('/today', methods=['GET'])
@admin_required
def get_today_bookings():
    """Get today's bookings (admin only)"""
    try:
        today = datetime.now().date()
        
        bookings = Booking.query.filter_by(booking_date=today).join(Patient).order_by(
            Booking.queue_number
        ).all()
        
        return jsonify({
            'date': today.isoformat(),
            'bookings': [booking.to_dict() for booking in bookings],
            'total_bookings': len(bookings)
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Failed to retrieve today\'s bookings', 'details': str(e)}), 500

@booking_bp.route('/verify', methods=['POST'])
def verify_booking():
    """Verify booking and patient codes for device access"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        booking_code = data.get('booking_code')
        patient_code = data.get('patient_code')
        
        if not booking_code or not patient_code:
            return jsonify({
                'error': 'Missing required fields',
                'required': ['booking_code', 'patient_code']
            }), 400
        
        # Find patient and booking by codes
        patient = Patient.query.filter_by(patient_code=patient_code).first()
        if not patient:
            return jsonify({'error': f'Patient not found with code: {patient_code}'}), 404
        
        booking = Booking.query.filter_by(booking_code=booking_code).first()
        if not booking:
            return jsonify({'error': f'Booking not found with code: {booking_code}'}), 404
        
        # Verify booking belongs to patient
        if booking.patient_id != patient.patient_id:
            return jsonify({
                'error': 'Booking does not belong to this patient',
                'patient_code': patient_code,
                'booking_code': booking_code
            }), 400
        
        # Check if booking is for today or in the future
        today = datetime.now().date()
        if booking.booking_date < today:
            return jsonify({
                'error': 'Booking date has passed',
                'booking_date': booking.booking_date.isoformat()
            }), 400
        
        # Return verification success with patient and booking info
        return jsonify({
            'message': 'Verification successful',
            'patient_info': {
                'patient_id': str(patient.patient_id),
                'patient_code': patient.patient_code,
                'name': patient.full_name,
                'email': patient.email_address
            },
            'booking_info': {
                'booking_id': str(booking.booking_id),
                'booking_code': booking.booking_code,
                'booking_date': booking.booking_date.isoformat(),
                'queue_number': booking.queue_number,
                'status': booking.booking_status
            },
            'can_proceed': True
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Verification failed', 'details': str(e)}), 500
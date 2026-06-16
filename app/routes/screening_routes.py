# Patient screening routes
# CRUD operations for health screenings

from flask import Blueprint, request, jsonify
from app.database import db
from app.models import PatientScreening, Patient, Booking
from app.auth.decorators import admin_required, admin_or_patient_required, validate_request_data

screening_bp = Blueprint('screenings', __name__)

@screening_bp.route('', methods=['GET'])
@admin_required
def get_all_screenings():
    """Get all screenings with patient information (admin only)"""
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

@screening_bp.route('/<uuid:screening_id>', methods=['GET'])
@admin_or_patient_required
def get_screening(screening_id):
    """Get specific screening with patient and booking information"""
    try:
        screening = PatientScreening.query.get_or_404(screening_id)
        
        # Check authorization
        from flask_jwt_extended import get_jwt_identity, get_jwt
        current_user_id = get_jwt_identity()
        claims = get_jwt()
        
        if claims.get('role') == 'patient' and str(screening.patient_id) != str(current_user_id):
            return jsonify({'error': 'Access denied to this screening'}), 403
        
        # Get enriched screening data
        screening_dict = screening.to_dict()
        
        # Add patient information
        patient = Patient.query.get(screening.patient_id)
        if patient:
            screening_dict['patient_info'] = {
                'patient_id': str(patient.patient_id),
                'patient_code': patient.patient_code,
                'name': patient.full_name,
                'email': patient.email_address,
                'phone': patient.phone_number,
                'date_of_birth': patient.date_of_birth.isoformat() if patient.date_of_birth else None
            }
        
        # Add booking information
        booking = Booking.query.get(screening.booking_id)
        if booking:
            screening_dict['booking_info'] = {
                'booking_id': str(booking.booking_id),
                'booking_code': booking.booking_code,
                'booking_date': booking.booking_date.isoformat() if booking.booking_date else None,
                'booking_status': booking.booking_status
            }
        
        return jsonify({'screening': screening_dict}), 200
        
    except Exception as e:
        return jsonify({'error': 'Screening not found', 'details': str(e)}), 404

@screening_bp.route('', methods=['POST'])
@validate_request_data(['patient_id', 'booking_id'])
def create_screening():
    """Create new screening"""
    try:
        data = request.get_json()
        
        # Verify patient and booking exist
        patient = Patient.query.get(data['patient_id'])
        if not patient:
            return jsonify({'error': 'Patient not found'}), 404
            
        booking = Booking.query.get(data['booking_id'])
        if not booking:
            return jsonify({'error': 'Booking not found'}), 404
        
        # Verify booking belongs to patient
        if str(booking.patient_id) != str(data['patient_id']):
            return jsonify({'error': 'Booking does not belong to this patient'}), 400
        
        # Check authorization
        from flask_jwt_extended import get_jwt_identity, get_jwt, jwt_required
        
        @jwt_required()
        def check_auth():
            current_user_id = get_jwt_identity()
            claims = get_jwt()
            role = claims.get('role')
            
            # Admin can create for any patient, patient can only create for themselves
            if role == 'patient' and str(data['patient_id']) != str(current_user_id):
                return jsonify({'error': 'Can only create screenings for yourself'}), 403
            return None
        
        auth_result = check_auth()
        if auth_result:
            return auth_result
        
        # Create screening
        screening = PatientScreening(
            patient_id=data['patient_id'],
            booking_id=data['booking_id'],
            body_height=data.get('body_height'),
            body_weight=data.get('body_weight'),
            body_temperature=data.get('body_temperature'),
            heart_rate=data.get('heart_rate'),
            respiratory_rate=data.get('respiratory_rate'),
            spo2=data.get('spo2'),
            systolic_blood_pressure=data.get('systolic_blood_pressure'),
            diastolic_blood_pressure=data.get('diastolic_blood_pressure'),
            blood_glucose_level=data.get('blood_glucose_level')
        )
        
        # Validate SpO2 range
        if screening.spo2 is not None and (screening.spo2 < 0 or screening.spo2 > 100):
            return jsonify({'error': 'SpO2 must be between 0 and 100'}), 400
        
        db.session.add(screening)
        db.session.commit()
        
        return jsonify({
            'message': 'Screening created successfully',
            'screening': screening.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Failed to create screening', 'details': str(e)}), 500

@screening_bp.route('/<uuid:screening_id>', methods=['PUT'])
@admin_or_patient_required
def update_screening(screening_id):
    """Update screening"""
    try:
        screening = PatientScreening.query.get_or_404(screening_id)
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        # Check authorization
        from flask_jwt_extended import get_jwt_identity, get_jwt
        current_user_id = get_jwt_identity()
        claims = get_jwt()
        
        if claims.get('role') == 'patient' and str(screening.patient_id) != str(current_user_id):
            return jsonify({'error': 'Access denied to this screening'}), 403
        
        # Update vital signs
        vital_fields = [
            'body_height', 'body_weight', 'body_temperature', 'heart_rate',
            'respiratory_rate', 'spo2', 'systolic_blood_pressure',
            'diastolic_blood_pressure', 'blood_glucose_level'
        ]
        
        for field in vital_fields:
            if field in data:
                setattr(screening, field, data[field])
        
        # Validate SpO2 range if updated
        if 'spo2' in data and data['spo2'] is not None:
            if data['spo2'] < 0 or data['spo2'] > 100:
                return jsonify({'error': 'SpO2 must be between 0 and 100'}), 400
        
        db.session.commit()
        
        return jsonify({
            'message': 'Screening updated successfully',
            'screening': screening.to_dict()
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Failed to update screening', 'details': str(e)}), 500

@screening_bp.route('/<uuid:screening_id>', methods=['DELETE'])
@admin_required
def delete_screening(screening_id):
    """Delete screening (admin only)"""
    try:
        screening = PatientScreening.query.get_or_404(screening_id)
        
        db.session.delete(screening)
        db.session.commit()
        
        return jsonify({'message': 'Screening deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Failed to delete screening', 'details': str(e)}), 500

@screening_bp.route('/submit-device', methods=['POST'])
def submit_device_screening():
    """Submit screening data from IoT device using booking_code and patient_code"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        # Extract session info
        session_info = data.get('session_info', {})
        vital_signs = data.get('vital_signs', {})
        
        booking_code = session_info.get('booking_id')  # Your raspi sends booking_id
        patient_code = session_info.get('patient_code')
        
        if not booking_code or not patient_code:
            return jsonify({
                'error': 'Missing required identifiers',
                'required': ['session_info.booking_id', 'session_info.patient_code']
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
        
        # Extract vital signs from your data structure
        anthropometric = vital_signs.get('anthropometric', {})
        body_temp = vital_signs.get('body_temperature', {})
        cardiovascular = vital_signs.get('cardiovascular', {})
        respiratory = vital_signs.get('respiratory', {})
        
        # Extract values safely
        height = anthropometric.get('height', {}).get('value')
        weight = anthropometric.get('weight', {}).get('value')
        temperature = body_temp.get('value')
        
        # For heart rate, prefer ECG over PPG
        heart_rate_ecg = cardiovascular.get('heart_rate_ecg', {}).get('value')
        heart_rate_ppg = cardiovascular.get('heart_rate_ppg', {}).get('value')
        heart_rate = heart_rate_ecg if heart_rate_ecg and heart_rate_ecg > 0 else heart_rate_ppg
        
        spo2 = cardiovascular.get('oxygen_saturation', {}).get('value')
        respiratory_rate = respiratory.get('respiratory_rate', {}).get('value')
        
        # Convert zero values to None for database
        def clean_value(val):
            return val if val and val > 0 else None

        # Attempt to extract blood pressure and blood glucose from payload
        # 1) Try nested structure under vital_signs.cardio/metabolic
        systolic = None
        diastolic = None
        blood_glucose = None

        # Nested path: vital_signs.cardio -> cardiovascular.blood_pressure.systolic.value
        try:
            bp_nested = cardiovascular.get('blood_pressure', {})
            systolic = bp_nested.get('systolic', {}).get('value') if bp_nested else None
            diastolic = bp_nested.get('diastolic', {}).get('value') if bp_nested else None
        except Exception:
            systolic = None
            diastolic = None

        # Nested glucose: vital_signs.metabolic.blood_glucose.value
        try:
            metabolic = vital_signs.get('metabolic', {})
            blood_glucose = metabolic.get('blood_glucose', {}).get('value') if metabolic else None
        except Exception:
            blood_glucose = None

        # 2) Fallback to flat keys that some devices use (measurements or additional_results)
        # Common keys: 'systolic', 'sbp', 'bp_systolic', 'diastolic', 'dbp', 'bgl', 'blood_glucose'
        if systolic is None or diastolic is None:
            measurements = data.get('measurements', {}) or {}
            # try a few common names
            systolic = systolic or measurements.get('systolic') or measurements.get('sbp') or measurements.get('bp_systolic')
            diastolic = diastolic or measurements.get('diastolic') or measurements.get('dbp') or measurements.get('bp_diastolic')

        if blood_glucose is None:
            measurements = data.get('measurements', {}) or {}
            blood_glucose = measurements.get('bgl') or measurements.get('blood_glucose') or measurements.get('glucose_mg_dl')

        # 3) If still None, check some language-specific keys (e.g., Indonesian labels) in additional fields
        if (systolic is None or diastolic is None) and isinstance(data.get('vital_signs'), dict):
            # Some payloads include raw 'Tekanan Darah' in additional_results or as a string like '120/80 mmHg'
            additional = data.get('additional_results') or data.get('measurements') or {}
            bp_raw = additional.get('Tekanan Darah') or additional.get('blood_pressure') or additional.get('BP')
            if bp_raw and isinstance(bp_raw, str) and '/' in bp_raw:
                try:
                    parts = bp_raw.split('/')
                    s = ''.join(c for c in parts[0] if (c.isdigit() or c == '.' ))
                    d = ''.join(c for c in parts[1] if (c.isdigit() or c == '.' ))
                    systolic = float(s) if s else None
                    diastolic = float(d) if d else None
                except Exception:
                    pass

        # Normalize numeric types (some payloads may send strings)
        def to_number(val):
            if val is None:
                return None
            try:
                if isinstance(val, (int, float)):
                    return float(val)
                if isinstance(val, str):
                    # strip units and non-numeric chars except dot and minus
                    filtered = ''.join(ch for ch in val if (ch.isdigit() or ch in '.-'))
                    return float(filtered) if filtered else None
            except Exception:
                return None
            return None

        systolic = to_number(systolic)
        diastolic = to_number(diastolic)
        blood_glucose = to_number(blood_glucose)
        
        # Create screening record; allow BP and glucose if provided by device
        screening = PatientScreening(
            patient_id=patient.patient_id,
            booking_id=booking.booking_id,
            body_height=clean_value(height),
            body_weight=clean_value(weight),
            body_temperature=clean_value(temperature),
            heart_rate=clean_value(heart_rate),
            respiratory_rate=clean_value(respiratory_rate),
            spo2=clean_value(spo2),
            systolic_blood_pressure=clean_value(systolic),
            diastolic_blood_pressure=clean_value(diastolic),
            blood_glucose_level=clean_value(blood_glucose)
        )
        
        # Validate SpO2 range
        if screening.spo2 is not None and (screening.spo2 < 0 or screening.spo2 > 100):
            return jsonify({'error': 'SpO2 must be between 0 and 100'}), 400
        
        db.session.add(screening)
        db.session.commit()
        
        # Create detailed response
        response_data = {
            'success': True,
            'message': 'Screening data submitted successfully',
            'screening_id': str(screening.screening_id),
            'patient_info': {
                'patient_id': str(patient.patient_id),
                'patient_code': patient.patient_code,
                'name': patient.full_name
            },
            'booking_info': {
                'booking_id': str(booking.booking_id),
                'booking_code': booking.booking_code,
                'booking_date': booking.booking_date.isoformat() if booking.booking_date else None
            },
            'measurements_processed': {
                'height': screening.body_height,
                'weight': screening.body_weight,
                'temperature': screening.body_temperature,
                'heart_rate': screening.heart_rate,
                'respiratory_rate': screening.respiratory_rate,
                'spo2': screening.spo2
            },
            'device_info': {
                'device_id': session_info.get('device_id'),
                'timestamp': session_info.get('measurement_timestamp'),
                'software_version': session_info.get('software_version')
            }
        }
        
        return jsonify(response_data), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({
            'success': False,
            'error': 'Failed to submit screening data',
            'details': str(e)
        }), 500

@screening_bp.route('/stats', methods=['GET'])
@admin_required
def get_screening_stats():
    """Get screening statistics (admin only)"""
    try:
        from sqlalchemy import func
        
        # Basic statistics
        total_screenings = PatientScreening.query.count()
        
        # Average vital signs
        stats = db.session.query(
            func.avg(PatientScreening.body_height).label('avg_height'),
            func.avg(PatientScreening.body_weight).label('avg_weight'),
            func.avg(PatientScreening.body_temperature).label('avg_temperature'),
            func.avg(PatientScreening.heart_rate).label('avg_heart_rate'),
            func.avg(PatientScreening.spo2).label('avg_spo2'),
            func.avg(PatientScreening.systolic_blood_pressure).label('avg_systolic_bp'),
            func.avg(PatientScreening.diastolic_blood_pressure).label('avg_diastolic_bp'),
            func.avg(PatientScreening.blood_glucose_level).label('avg_glucose')
        ).first()
        
        return jsonify({
            'total_screenings': total_screenings,
            'averages': {
                'body_height': float(stats.avg_height) if stats.avg_height else None,
                'body_weight': float(stats.avg_weight) if stats.avg_weight else None,
                'body_temperature': float(stats.avg_temperature) if stats.avg_temperature else None,
                'heart_rate': float(stats.avg_heart_rate) if stats.avg_heart_rate else None,
                'spo2': float(stats.avg_spo2) if stats.avg_spo2 else None,
                'systolic_blood_pressure': float(stats.avg_systolic_bp) if stats.avg_systolic_bp else None,
                'diastolic_blood_pressure': float(stats.avg_diastolic_bp) if stats.avg_diastolic_bp else None,
                'blood_glucose_level': float(stats.avg_glucose) if stats.avg_glucose else None
            }
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Failed to retrieve statistics', 'details': str(e)}), 500
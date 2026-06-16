# Database models for HI-ME EHR system
# Based on the PostgreSQL schema

from app.database import db
from datetime import datetime, timezone
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy import text
import uuid

class Administration(db.Model):
    """Administration model for system administrators"""
    __tablename__ = 'administration'
    
    admin_id = db.Column(UUID(as_uuid=True), primary_key=True, 
                        default=uuid.uuid4, server_default=text('gen_random_uuid()'))
    admin_username = db.Column(db.String(50), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    email_address = db.Column(db.String(255), unique=True, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), 
                          default=lambda: datetime.now(timezone.utc),
                          server_default=text('NOW()'))
    updated_at = db.Column(db.DateTime(timezone=True), 
                          default=lambda: datetime.now(timezone.utc),
                          server_default=text('NOW()'),
                          onupdate=lambda: datetime.now(timezone.utc))
    last_login = db.Column(db.DateTime(timezone=True))
    
    def to_dict(self):
        return {
            'admin_id': str(self.admin_id),
            'admin_username': self.admin_username,
            'email_address': self.email_address,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'last_login': self.last_login.isoformat() if self.last_login else None
        }

class Patient(db.Model):
    """Patient model for patient records"""
    __tablename__ = 'patient'
    
    patient_id = db.Column(UUID(as_uuid=True), primary_key=True, 
                          default=uuid.uuid4, server_default=text('gen_random_uuid()'))
    patient_code = db.Column(db.String(20), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    email_address = db.Column(db.String(255), unique=True, nullable=False)
    profile_picture = db.Column(db.String(255))
    full_name = db.Column(db.String(255), nullable=False)
    home_address = db.Column(db.Text)
    date_of_birth = db.Column(db.Date)
    place_of_birth = db.Column(db.String(255))
    sex = db.Column(db.String(10))
    phone_number = db.Column(db.String(15))
    nik_number = db.Column(db.String(20), unique=True)
    created_at = db.Column(db.DateTime(timezone=True), 
                          default=lambda: datetime.now(timezone.utc),
                          server_default=text('NOW()'))
    updated_at = db.Column(db.DateTime(timezone=True), 
                          default=lambda: datetime.now(timezone.utc),
                          server_default=text('NOW()'),
                          onupdate=lambda: datetime.now(timezone.utc))
    
    # Relationships
    bookings = db.relationship('Booking', backref='patient', lazy=True, cascade='all, delete-orphan')
    screenings = db.relationship('PatientScreening', backref='patient', lazy=True, cascade='all, delete-orphan')
    
    def to_dict(self, include_sensitive=False):
        data = {
            'patient_id': str(self.patient_id),
            'patient_code': self.patient_code,
            'email_address': self.email_address,
            'full_name': self.full_name,
            'home_address': self.home_address,
            'date_of_birth': self.date_of_birth.isoformat() if self.date_of_birth else None,
            'place_of_birth': self.place_of_birth,
            'sex': self.sex,
            'phone_number': self.phone_number,
            'nik_number': self.nik_number,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }
        if include_sensitive:
            data['profile_picture'] = self.profile_picture
        return data

class Booking(db.Model):
    """Booking model for appointment scheduling"""
    __tablename__ = 'booking'
    
    booking_id = db.Column(UUID(as_uuid=True), primary_key=True, 
                          default=uuid.uuid4, server_default=text('gen_random_uuid()'))
    patient_id = db.Column(UUID(as_uuid=True), db.ForeignKey('patient.patient_id', ondelete='CASCADE'), 
                          nullable=False)
    booking_code = db.Column(db.String(20), unique=True, nullable=True)
    booking_date = db.Column(db.Date)
    queue_number = db.Column(db.Integer)
    booking_status = db.Column(db.String(20), 
                              default='Scheduled',
                              server_default=text("'Scheduled'"))
    created_at = db.Column(db.DateTime(timezone=True), 
                          default=lambda: datetime.now(timezone.utc),
                          server_default=text('NOW()'))
    updated_at = db.Column(db.DateTime(timezone=True), 
                          default=lambda: datetime.now(timezone.utc),
                          server_default=text('NOW()'),
                          onupdate=lambda: datetime.now(timezone.utc))
    
    # Relationships
    screenings = db.relationship('PatientScreening', backref='booking', lazy=True)
    
    def to_dict(self):
        return {
            'booking_id': str(self.booking_id),
            'patient_id': str(self.patient_id),
            'booking_code': self.booking_code or f"TEMP{str(self.booking_id)[:8]}",
            'booking_date': self.booking_date.isoformat() if self.booking_date else None,
            'queue_number': self.queue_number,
            'booking_status': self.booking_status,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'patient_name': self.patient.full_name if self.patient else None
        }

class PatientScreening(db.Model):
    """Patient screening model for health screenings and vital signs"""
    __tablename__ = 'patient_screening'
    
    screening_id = db.Column(UUID(as_uuid=True), primary_key=True, 
                            default=uuid.uuid4, server_default=text('gen_random_uuid()'))
    patient_id = db.Column(UUID(as_uuid=True), db.ForeignKey('patient.patient_id', ondelete='CASCADE'), 
                          nullable=False)
    booking_id = db.Column(UUID(as_uuid=True), db.ForeignKey('booking.booking_id', ondelete='SET NULL'), 
                          nullable=False)
    date_of_screening = db.Column(db.DateTime(timezone=True), 
                                 default=lambda: datetime.now(timezone.utc),
                                 server_default=text('NOW()'))
    body_height = db.Column(db.Numeric(5, 2))
    body_weight = db.Column(db.Numeric(5, 2))
    body_temperature = db.Column(db.Numeric(4, 1))
    heart_rate = db.Column(db.Integer)
    respiratory_rate = db.Column(db.Integer)
    spo2 = db.Column(db.SmallInteger)
    systolic_blood_pressure = db.Column(db.SmallInteger)
    diastolic_blood_pressure = db.Column(db.SmallInteger)
    blood_glucose_level = db.Column(db.Numeric(5, 2))
    created_at = db.Column(db.DateTime(timezone=True), 
                          default=lambda: datetime.now(timezone.utc),
                          server_default=text('NOW()'))
    updated_at = db.Column(db.DateTime(timezone=True), 
                          default=lambda: datetime.now(timezone.utc),
                          server_default=text('NOW()'),
                          onupdate=lambda: datetime.now(timezone.utc))
    
    def to_dict(self):
        return {
            'screening_id': str(self.screening_id),
            'patient_id': str(self.patient_id),
            'booking_id': str(self.booking_id) if self.booking_id else None,
            'date_of_screening': self.date_of_screening.isoformat() if self.date_of_screening else None,
            'body_height': float(self.body_height) if self.body_height else None,
            'body_weight': float(self.body_weight) if self.body_weight else None,
            'body_temperature': float(self.body_temperature) if self.body_temperature else None,
            'heart_rate': self.heart_rate,
            'respiratory_rate': self.respiratory_rate,
            'spo2': self.spo2,
            'systolic_blood_pressure': self.systolic_blood_pressure,
            'diastolic_blood_pressure': self.diastolic_blood_pressure,
            'blood_glucose_level': float(self.blood_glucose_level) if self.blood_glucose_level else None,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'patient_name': self.patient.full_name if self.patient else None,
            'booking_date': self.booking.booking_date.isoformat() if self.booking and self.booking.booking_date else None
        }
from flask import Blueprint, jsonify, request, session

from database import get_db
from extendy import get_user_key, limiter
from services.qr import verify_qr_data
from services.sanitizer import sanitize_response
from services.utils import get_metadata


qr_bp = Blueprint('qr', __name__)


@qr_bp.route('/qr/scan', methods = ['POST'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def scan_qr():
	data = request.get_json()
	qr_data = data.get('qr_data')

	if not qr_data:
		return jsonify({"error": "No QR data provided"}), 400

	verified = verify_qr_data(qr_data)
	if not verified:
		return jsonify({"error": "Invalid QR code"}), 400

	booking_id = verified.get('booking_id')
	if not booking_id:
		return jsonify({"error": "Invalid QR data"}), 400

	db = get_db()
	cursor = db.cursor(dictionary = True)

	cursor.execute(
			"""
					SELECT b.*, s.departure, s.arrival, s.datetime, s.aircraft
					FROM bookings b
					LEFT JOIN schedule s ON b.flight_number = s.flight_number
					WHERE b.id = ?
				""", (booking_id,)
			)

	booking = cursor.fetchone()

	if not booking:
		return jsonify({"error": "Booking not found"}), 404

	is_admin = False
	if 'user_id' in session:
		metadata = get_metadata(session['user_id'])
		permissions = metadata.get('permissions', {})
		is_admin = any(
				permissions.get(p, 0) > 0
				for p in ['bookings_edit', 'bookings_view']
				)

	if is_admin:
		cursor.execute(
				"UPDATE bookings SET valid = 1 WHERE id = ?",
				(booking_id,)
				)
		db.commit()

	response = {
			"booking_id"    : booking['id'],
			"flight_number" : booking['flight_number'],
			"passenger_name": booking['passenger_name'],
			"seat"          : booking['seat'],
			"serve_class"   : booking['serve_class'],
			"departure"     : booking['departure'],
			"arrival"       : booking['arrival'],
			"datetime"      : booking['datetime'],
			"aircraft"      : booking['aircraft'],
			"is_admin"      : is_admin,
			"valid"         : bool(booking['valid']),
			"updated"       : is_admin
			}

	if not is_admin and booking['valid'] == 0:
		response["message"] = "Booking not validated. Please ask staff to scan."

	return jsonify(response)

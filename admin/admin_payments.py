import hashlib
import time

from flask import Blueprint, jsonify, request, session

from database import get_db
from extendy import get_user_key, limiter
from services.db_utils import handle_db_utils
from services.sanitizer import sanitize_response
from services.utils import get_metadata, login_required


admin_payments_bp = Blueprint('admin_payments', __name__)


@admin_payments_bp.route('/payments/mass', methods = ['POST'])
@sanitize_response
@limiter.limit("2/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def process_mass_payment():
	perms_required = ['payment_mass']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	data = request.get_json()

	required_fields = ['flight_number', 'amount', 'description', 'admin_password']
	for field in required_fields:
		if field not in data:
			return jsonify({'error': f'Missing field: {field}'}), 400

	try:
		amount = float(data['amount'])
	except (ValueError, TypeError):
		return jsonify({'error': 'Invalid amount format'}), 400

	if amount == 0:
		return jsonify({'error': 'Amount cannot be zero'}), 400

	db = get_db()
	cursor = db.cursor(dictionary = True)

	password_hash = hashlib.sha256(data['admin_password'].encode()).hexdigest()

	cursor.execute('SELECT password_hash FROM users WHERE id = ?', (session['user_id'],))
	admin_result = cursor.fetchone()
	admin = dict(admin_result) if admin_result else {}

	if not admin or admin.get('password_hash') != password_hash:
		return jsonify({'error': 'Invalid admin password'}), 403

	flight_number = data['flight_number'].strip().upper()

	cursor.execute(
			'''
					SELECT b.id, b.user_id, b.passenger_name, u.nickname, u.miles
					FROM bookings b
					JOIN users u ON b.user_id = u.id
					WHERE b.flight_number = ? AND b.valid = 1
				''', (flight_number,)
			)

	rows = cursor.fetchall()
	bookings = [dict(row) for row in rows]

	if not bookings:
		return jsonify({'error': 'No valid bookings found for this flight'}), 404

	if len(bookings) > 100:
		return jsonify({'error': 'Too many bookings for mass operation (max 100)'}), 400

	operation_id = int(time.time() * 1000)
	cursor.execute(
			'''
					INSERT INTO mass_payment_logs (id, admin_id, flight_number, amount, description, created_at)
					VALUES (?, ?, ?, ?, ?, ?)
				''',
			(operation_id, session['user_id'], flight_number, amount, data['description'][:500], int(time.time()))
			)

	processed = 0
	errors = []

	for booking in bookings:
		try:
			new_balance = booking['miles'] + amount
			if abs(new_balance) > 10000000:
				errors.append(f"Booking {booking['id']}: Balance would exceed limit")
				continue

			cursor.execute(
					'''
									INSERT INTO transactions (user_id, booking_id, amount, description, type, admin_user_id, created_at)
									VALUES (?, ?, ?, ?, ?, ?, ?)
								''', (
							booking['user_id'],
							booking['id'],
							amount,
							f"{data['description'][:200]} - Flight {flight_number} (Mass Op: {operation_id})",
							'mass_payment',
							session['user_id'],
							int(time.time())
							)
					)

			cursor.execute('UPDATE users SET miles = miles + ? WHERE id = ?', (amount, booking['user_id']))
			processed += 1

		except Exception as e:
			errors.append(f"Booking {booking['id']}: {str(e)[:100]}")

	db.commit()

	cursor.execute(
			'''
					UPDATE mass_payment_logs 
					SET processed_count = ?, error_count = ?, errors = ?
					WHERE id = ?
				''', (processed, len(errors), '\n'.join(errors[:10])[:2000], operation_id)
			)
	db.commit()

	return jsonify(
			{
					'message'     : 'Mass payment completed',
					'processed'   : processed,
					'errors'      : len(errors),
					'operation_id': operation_id
					}
			), 200


@admin_payments_bp.route('/payments/mass/<int:operation_id>', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def get_mass_payment_status(operation_id):
	perms_required = ['payment_mass', 'users_edit', 'users_view']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	db = get_db()
	cursor = db.cursor(dictionary = True)

	cursor.execute('SELECT * FROM mass_payment_logs WHERE id = ?', (operation_id,))
	result = cursor.fetchone()

	if not result:
		return jsonify({'error': 'Operation not found'}), 404

	return jsonify(dict(result)), 200

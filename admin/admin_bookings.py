from flask import Blueprint, jsonify, request, session

from database import get_db
from extendy import get_user_key, limiter
from services.db_utils import handle_db_utils
from services.sanitizer import sanitize_response
from services.utils import get_metadata, login_required


# ============================================
# 1. СНАЧАЛА СОЗДАЕМ BLUEPRINT
# ============================================

admin_bookings_bp = Blueprint('admin_bookings', __name__)


# ============================================
# 2. ПОТОМ ВСЕ РОУТЫ
# ============================================

@admin_bookings_bp.route('/bookings', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def get_all_bookings():
	perms_required = ['bookings_view']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	db = get_db()
	cursor = db.cursor(dictionary = True)

	flight_filter = request.args.get('flight_number', '')

	query = '''
            SELECT b.*, u.nickname, u.virtual_id, s.flight_number as flight_number_full
            FROM bookings b
                     LEFT JOIN users u ON b.user_id = u.id
                     LEFT JOIN schedule s ON b.flight_number = s.flight_number
            WHERE 1 = 1
            '''
	params = []

	if flight_filter:
		query += ' AND b.flight_number LIKE ?'
		params.append(f'%{flight_filter}%')

	query += ' ORDER BY b.created_at DESC'

	cursor.execute(query, params)
	bookings = cursor.fetchall()

	result = []
	for booking in bookings:
		result.append(
				{
						'id'             : booking['id'],
						'flight_number'  : booking['flight_number'],
						'created_at'     : booking['created_at'],
						'user_nickname'  : booking['nickname'],
						'user_virtual_id': booking['virtual_id'],
						'seat'           : booking['seat'],
						'serve_class'    : booking['serve_class'],
						'passenger_name' : booking['passenger_name'],
						'valid'          : bool(booking['valid']),
						'note'           : booking['note']
						}
				)

	return jsonify(result)


@admin_bookings_bp.route('/bookings/<booking_id>', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def get_booking_detail(booking_id):
	perms_required = ['bookings_view']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	db = get_db()
	cursor = db.cursor(dictionary = True)

	cursor.execute(
			'''
								SELECT b.*,
									   u.nickname,
									   u.virtual_id,
									   u.user_group,
									   s.departure,
									   s.arrival,
									   s.datetime as flight_datetime
								FROM bookings b
										 LEFT JOIN users u ON b.user_id = u.id
										 LEFT JOIN schedule s ON b.flight_number = s.flight_number
								WHERE b.id = ?
								''', (booking_id,)
			)
	booking = cursor.fetchone()

	if not booking:
		return jsonify({'error': 'Booking not found'}), 404

	pax_services = []
	pax_service_data = booking['pax_service']

	if pax_service_data:
		try:
			if isinstance(pax_service_data, str) and ',' in pax_service_data:
				service_names = [name.strip() for name in pax_service_data.split(',')]

				for service_name in service_names:
					if service_name:
						cursor.execute(
								'SELECT name, price FROM pax_service WHERE name = ?',
								(service_name,)
								)
						pax_info = cursor.fetchone()

						if pax_info:
							pax_services.append(
									{
											'name' : pax_info['name'],
											'price': pax_info['price']
											}
									)
						else:
							pax_services.append(
									{
											'name' : service_name,
											'price': 0
											}
									)

			elif isinstance(pax_service_data, str) and pax_service_data.strip():
				service_name = pax_service_data.strip()
				cursor.execute(
						'SELECT name, price FROM pax_service WHERE name = ?',
						(service_name,)
						)
				pax_info = cursor.fetchone()

				if pax_info:
					pax_services.append(
							{
									'name' : pax_info['name'],
									'price': pax_info['price']
									}
							)
				else:
					pax_services.append(
							{
									'name' : service_name,
									'price': 0
									}
							)

		except Exception as e:
			print(f"Error parsing pax_service: {e}")
			pax_services = []

	return jsonify(
			{
					'id'             : booking['id'],
					'flight_number'  : booking['flight_number'],
					'created_at'     : booking['created_at'],
					'user_id'        : booking['user_id'],
					'user_nickname'  : booking['nickname'],
					'user_virtual_id': booking['virtual_id'],
					'user_group'     : booking['user_group'],
					'seat'           : booking['seat'],
					'serve_class'    : booking['serve_class'],
					'pax_services'   : pax_services,
					'boarding_pass'  : booking['boarding_pass'],
					'note'           : booking['note'],
					'valid'          : bool(booking['valid']),
					'passenger_name' : booking['passenger_name'],
					'departure'      : booking['departure'],
					'arrival'        : booking['arrival'],
					'flight_datetime': booking['flight_datetime']
					}
			)


@admin_bookings_bp.route('/bookings/<booking_id>', methods = ['PUT'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def update_booking(booking_id):
	perms_required = ['bookings_edit', 'bookings_view']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	db = get_db()
	cursor = db.cursor(dictionary = True)
	data = request.get_json()

	cursor.execute(
			'SELECT id FROM bookings WHERE id = ?',
			(booking_id,)
			)
	booking = cursor.fetchone()

	if not booking:
		return jsonify({'error': 'Booking not found'}), 404

	update_fields = []
	params = []

	allowed_fields = ['seat', 'serve_class', 'note', 'passenger_name', 'valid']

	for field in allowed_fields:
		if field in data:
			update_fields.append(f'{field} = ?')
			params.append(data[field])

	if not update_fields:
		return jsonify({'error': 'No fields to update'}), 400

	params.append(booking_id)

	query = f'UPDATE bookings SET {", ".join(update_fields)} WHERE id = ?'

	try:
		cursor.execute(query, params)
		db.commit()
		return jsonify({'message': 'Booking updated successfully'})
	except Exception as e:
		return jsonify({'error': str(e)}), 500


@admin_bookings_bp.route('/delete/booking/<booking_id>', methods = ['DELETE'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def delete_booking(booking_id):
	perms_required = ['bookings_delete', 'bookings_edit', 'bookings_view']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)

		cursor.execute("SELECT * FROM bookings WHERE id = ?", (booking_id,))
		booking = cursor.fetchone()

		if not booking:
			return jsonify({"error": "Booking not found"}), 404

		cursor.execute("DELETE FROM bookings WHERE id = ?", (booking_id,))
		db.commit()

		return jsonify({"message": f"Booking {booking_id} deleted successfully"}), 200

	except Exception as e:
		print(e)
		return jsonify({"error": "Something went wrong"}), 500


@admin_bookings_bp.route('/qr/validate', methods = ['POST'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def validate_boarding_pass():
	perms_required = ['bookings_view', 'bookings_edit']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	data = request.get_json()
	scanned_data = data.get('data', '')

	print(f"📷 Scanned raw: '{scanned_data}' (Length: {len(scanned_data)})")

	if not scanned_data or len(scanned_data) < 60:
		return jsonify({'error': 'Wrong format. Expected 60 characters.'}), 400

	pnr = scanned_data[23:30].strip()
	departure_code = scanned_data[30:33]
	arrival_code = scanned_data[33:36]

	print(f"🔍 Parsed: PNR='{pnr}', Route='{departure_code}-{arrival_code}'")

	db = get_db()
	cursor = db.cursor(dictionary = True)

	cursor.execute(
			'''
					SELECT b.*,
						   u.nickname as user_nickname,
						   s.departure,
						   s.arrival,
						   s.datetime as flight_datetime
					FROM bookings b
					LEFT JOIN users u ON b.user_id = u.id
					LEFT JOIN schedule s ON b.flight_number = s.flight_number
					WHERE b.id = ?
				''', (pnr,)
			)

	booking = cursor.fetchone()

	if not booking:
		return jsonify(
				{
						'error': f'Booking not found: {pnr}'
						}
				), 404

	was_invalid = False
	if not booking['valid']:
		cursor.execute(
				'UPDATE bookings SET valid = 1 WHERE id = ?',
				(pnr,)
				)
		db.commit()
		was_invalid = True

	return jsonify(
			{
					'success'       : True,
					'booking_id'    : booking['id'],
					'flight_number' : booking['flight_number'],
					'passenger_name': booking['passenger_name'],
					'seat'          : booking['seat'],
					'serve_class'   : booking['serve_class'],
					'departure'     : booking['departure'],
					'arrival'       : booking['arrival'],
					'valid'         : bool(booking['valid']),
					'was_invalid'   : was_invalid,
					'message'       : 'Boarding pass validated successfully' + (
							' (was invalid, now valid)' if was_invalid else '')
					}
			)

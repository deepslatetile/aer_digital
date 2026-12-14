from datetime import datetime

from flask import Blueprint, jsonify, request, session

from database import get_db
from extendy import get_user_key, limiter
from services.db_utils import handle_db_utils
from services.sanitizer import sanitize_response
from services.utils import get_metadata, login_required


transactions_bp = Blueprint('transactions', __name__)


@transactions_bp.route('/post/transaction', methods = ['POST'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def create_transaction():
	perms_required = ['transactions_create', 'transactions_view']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	data = request.get_json()
	if not data:
		return jsonify({"error": "No JSON data received"}), 400

	required_fields = ['user_id', 'amount', 'description', 'type']
	for field in required_fields:
		if field not in data:
			return jsonify({"error": f"Missing required field: {field}"}), 400

	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)

		cursor.execute(
				'SELECT id, nickname, miles FROM users WHERE id = ?',
				(data['user_id'],)
				)
		user = cursor.fetchone()

		if not user:
			return jsonify({"error": "User not found"}), 404

		if data.get('booking_id'):
			cursor.execute(
					'SELECT id, flight_number FROM bookings WHERE id = ?',
					(data['booking_id'],)
					)
			booking = cursor.fetchone()

			if not booking:
				return jsonify({"error": "Booking not found"}), 404

		amount = data['amount']
		if not isinstance(amount, (int, float)) or abs(amount) > 1000000:
			return jsonify({"error": "Invalid amount"}), 400

		cursor.execute(
				'''
							INSERT INTO transactions (user_id, booking_id, amount, description, type, admin_user_id, created_at)
							VALUES (?, ?, ?, ?, ?, ?, ?)
						''', (
						data['user_id'],
						data.get('booking_id'),
						amount,
						data['description'],
						data['type'],
						session['user_id'],
						int(datetime.now().timestamp())
						)
				)

		new_balance = user['miles'] + amount

		cursor.execute('UPDATE users SET miles = ? WHERE id = ?', (new_balance, data['user_id']))

		db.commit()

		print(
				f"Transaction created: user_id={data['user_id']}, amount={amount}, new_balance={new_balance}, admin={session['user_id']}"
				)

		return jsonify(
				{
						"message"    : "Transaction created successfully",
						"transaction": {
								"user_id"    : data['user_id'],
								"amount"     : amount,
								"description": data['description'],
								"type"       : data['type'],
								"new_balance": new_balance
								}
						}
				), 201

	except Exception as e:
		print(f"Transaction creation error: {e}")
		return jsonify({"error": "Internal server error"}), 500


@transactions_bp.route('/get/transactions/user/<int:user_id>', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def get_user_transactions(user_id):
	perms_required = ['transactions_view']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)

		cursor.execute(
				'''
							SELECT t.*, u.nickname as admin_nickname
							FROM transactions t
							LEFT JOIN users u ON t.admin_user_id = u.id
							WHERE t.user_id = ?
							ORDER BY t.created_at DESC
						''', (user_id,)
				)

		transactions = cursor.fetchall()

		result_list = []
		for transaction in transactions:
			amount = float(transaction['amount'])

			result_list.append(
					{
							'id'                  : transaction['id'],
							'user_id'             : transaction['user_id'],
							'booking_id'          : transaction['booking_id'],
							'amount'              : amount,
							'description'         : transaction['description'],
							'type'                : transaction['type'],
							'admin_user_id'       : transaction['admin_user_id'],
							'admin_nickname'      : transaction['admin_nickname'],
							'created_at'          : transaction['created_at'],
							'created_at_formatted': datetime.fromtimestamp(transaction['created_at']).strftime(
									'%Y-%m-%d %H:%M:%S'
									)
							}
					)

		return jsonify(result_list), 200

	except Exception as e:
		print(f"Get transactions error: {e}")
		return jsonify({"error": "Internal server error"}), 500


@transactions_bp.route('/get/transactions/booking/<booking_id>', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def get_booking_transactions(booking_id):
	perms_required = ['transactions_view']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)

		cursor.execute(
				'''
							SELECT t.*, u.nickname as admin_nickname
							FROM transactions t
							LEFT JOIN users u ON t.admin_user_id = u.id
							WHERE t.booking_id = ?
							ORDER BY t.created_at DESC
						''', (booking_id,)
				)

		transactions = cursor.fetchall()

		result_list = []
		for transaction in transactions:
			result_list.append(
					{
							'id'                  : transaction['id'],
							'user_id'             : transaction['user_id'],
							'booking_id'          : transaction['booking_id'],
							'amount'              : float(transaction['amount']),
							'description'         : transaction['description'],
							'type'                : transaction['type'],
							'admin_user_id'       : transaction['admin_user_id'],
							'admin_nickname'      : transaction['admin_nickname'],
							'created_at'          : transaction['created_at'],
							'created_at_formatted': datetime.fromtimestamp(transaction['created_at']).strftime(
									'%Y-%m-%d %H:%M:%S'
									)
							}
					)

		return jsonify(result_list), 200

	except Exception as e:
		print(f"Get booking transactions error: {e}")
		return jsonify({"error": "Internal server error"}), 500

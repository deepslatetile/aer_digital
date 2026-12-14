import hashlib

from flask import Blueprint, jsonify, request, session

from database import get_db
from extendy import get_user_key, limiter
from services.db_utils import handle_db_utils
from services.sanitizer import sanitize_response
from services.utils import get_metadata, login_required


admin_users_bp = Blueprint('admin_users', __name__)

ALLOWED_USER_UPDATE_FIELDS = {
		'nickname'  : (str, lambda x: 3 <= len(x) <= 50),
		'miles'     : (int, lambda x: -2 ** 31 <= x <= 2 ** 31),
		'user_group': (str, lambda x: len(x) <= 32),
		'subgroup'  : (str, lambda x: len(x) <= 50),
		'link'      : (str, lambda x: len(x) <= 500),
		'status'    : (str, lambda x: x in ['active', 'inactive']),
		'metadata'  : (str, lambda x: len(x) <= 20000),
		'pending'   : (str, lambda x: len(x) <= 500),
		'virtual_id': (int, lambda x: x is None or (0 <= x <= 999999999999999999999)),
		'social_id' : (int, lambda x: x is None or (0 <= x <= 999999999999999999999))
		}


@admin_users_bp.route('/users', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def get_all_users():
	perms_required = ['users_view']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	db = get_db()
	cursor = db.cursor(dictionary = True)

	page = request.args.get('page', 1, type = int)
	per_page = request.args.get('per_page', 20, type = int)
	search = request.args.get('search', '')
	group_filter = request.args.get('group', '')
	status_filter = request.args.get('status', '')

	per_page = min(per_page, 100)

	query = '''
		SELECT id, nickname, created_at, virtual_id, social_id, miles,
			   user_group, subgroup, status, pending, last_login, metadata
		FROM users
		WHERE 1 = 1
	'''
	params = []

	if search and len(search) <= 100:
		query += ' AND (nickname LIKE ? OR virtual_id LIKE ?)'
		params.extend([f'%{search}%', f'%{search}%'])

	if group_filter:
		query += ' AND user_group = ?'
		params.append(group_filter)

	if status_filter:
		query += ' AND status = ?'
		params.append(status_filter)

	count_query = f'SELECT COUNT(*) as total FROM ({query}) AS count_query'
	cursor.execute(count_query, params)
	total_result = cursor.fetchone()
	total = dict(total_result).get('total', 0) if total_result else 0

	query += ' ORDER BY id DESC LIMIT ? OFFSET ?'
	params.extend([per_page, (page - 1) * per_page])

	cursor.execute(query, params)
	rows = cursor.fetchall()

	result = []
	for row in rows:
		user = dict(row)
		result.append(
				{
						'id'        : user.get('id'),
						'nickname'  : user.get('nickname'),
						'created_at': user.get('created_at'),
						'virtual_id': user.get('virtual_id'),
						'social_id' : user.get('social_id'),
						'miles'     : user.get('miles'),
						'user_group': user.get('user_group'),
						'subgroup'  : user.get('subgroup'),
						'status'    : user.get('status'),
						'pending'   : user.get('pending'),
						'last_login': user.get('last_login', 0),
						'metadata'  : user.get('metadata')
						}
				)

	return jsonify(
			{
					'users'      : result,
					'total'      : total,
					'page'       : page,
					'per_page'   : per_page,
					'total_pages': (total + per_page - 1) // per_page
					}
			)


@admin_users_bp.route('/users/<int:user_id>', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def get_user_details(user_id):
	perms_required = ['users_view']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	db = get_db()
	cursor = db.cursor(dictionary = True)

	cursor.execute(
			'''
					SELECT id, nickname, created_at, virtual_id, social_id, miles,
						   bonuses, user_group, subgroup, link, metadata, pending, status, last_login
					FROM users WHERE id = ?
				''', (user_id,)
			)

	result = cursor.fetchone()
	if not result:
		return jsonify({"error": "User not found"}), 404

	user = dict(result)
	return jsonify(user)


@admin_users_bp.route('/users/<int:user_id>', methods = ['PUT'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def update_user(user_id):
	perms_required = ['users_edit']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	db = get_db()
	cursor = db.cursor(dictionary = True)

	data = request.get_json()
	if not data:
		return jsonify({"error": "No data provided"}), 400

	cursor.execute('SELECT user_group FROM users WHERE id = ?', (user_id,))
	target_result = cursor.fetchone()
	target_user = dict(target_result) if target_result else {}

	if not target_user:
		return jsonify({"error": "User not found"}), 404

	update_fields = []
	update_values = []

	# Преобразуем пустые строки в None для числовых полей
	for field in ['virtual_id', 'social_id']:
		if field in data and (data[field] == '' or data[field] is None):
			data[field] = None

	for field, (field_type, validator) in ALLOWED_USER_UPDATE_FIELDS.items():
		if field in data:
			value = data[field]
			try:
				# Если значение None, оставляем как есть (валидатор разрешает)
				if value is None:
					typed_value = None
				else:
					typed_value = field_type(value)
					if not validator(typed_value):
						return jsonify({"error": f"Invalid value for field: {field}"}), 400
				value = typed_value
			except (ValueError, TypeError):
				return jsonify({"error": f"Invalid type for field: {field}"}), 400

			update_fields.append(f"{field} = ?")
			update_values.append(value)

	if not update_fields:
		return jsonify({"error": "No valid fields to update"}), 400

	update_values.append(user_id)

	try:
		query = f"UPDATE users SET {', '.join(update_fields)} WHERE id = ?"
		cursor.execute(query, update_values)
		db.commit()
		return jsonify({"message": "User updated successfully"}), 200
	except Exception as e:
		db.rollback()
		return jsonify({"error": str(e)}), 500


@admin_users_bp.route('/users/<int:user_id>/reset-password', methods = ['POST'])
@sanitize_response
@limiter.limit("10/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def admin_reset_user_password(user_id):
	perms_required = ['users_reset_password']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	db = get_db()
	cursor = db.cursor(dictionary = True)

	data = request.get_json()
	if not data:
		return jsonify({"error": "No data provided"}), 400

	new_password = data.get('new_password')
	if not new_password:
		return jsonify({"error": "New password is required"}), 400

	if len(new_password) < 6:
		return jsonify({"error": "New password must be at least 6 characters"}), 400
	if len(new_password) > 128:
		return jsonify({"error": "New password too long"}), 400

	cursor.execute('SELECT id FROM users WHERE id = ?', (user_id,))
	if not cursor.fetchone():
		return jsonify({"error": "User not found"}), 404

	new_password_hash = hashlib.sha256(new_password.encode()).hexdigest()

	try:
		cursor.execute("UPDATE users SET password_hash = ? WHERE id = ?", (new_password_hash, user_id))
		db.commit()
		return jsonify({"message": f"Password for user ID {user_id} has been successfully reset."}), 200
	except Exception as e:
		db.rollback()
		return jsonify({"error": str(e)}), 500


@admin_users_bp.route('/users/<int:user_id>', methods = ['DELETE'])
@sanitize_response
@limiter.limit("10/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def delete_user(user_id):
	perms_required = ['users_delete']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	db = get_db()
	cursor = db.cursor(dictionary = True)

	if user_id == session['user_id']:
		return jsonify({"error": "Cannot delete your own account"}), 400

	cursor.execute('SELECT user_group FROM users WHERE id = ?', (user_id,))
	result = cursor.fetchone()
	user = dict(result) if result else {}

	if not user:
		return jsonify({"error": "User not found"}), 404

	if user.get('user_group') == 'HQ':
		cursor.execute('SELECT COUNT(*) as hq_count FROM users WHERE user_group = "HQ"')
		count_result = cursor.fetchone()
		hq_count = dict(count_result).get('hq_count', 0) if count_result else 0
		if hq_count <= 1:
			return jsonify({"error": "Cannot delete the last HQ user"}), 400

	try:
		cursor.execute('DELETE FROM bookings WHERE user_id = ?', (user_id,))
		cursor.execute('DELETE FROM transactions WHERE user_id = ?', (user_id,))
		cursor.execute('DELETE FROM oauth_connections WHERE user_id = ?', (user_id,))
		cursor.execute('DELETE FROM users WHERE id = ?', (user_id,))
		db.commit()
		return jsonify({"message": "User deleted successfully"}), 200
	except Exception as e:
		db.rollback()
		return jsonify({"error": str(e)}), 500


@admin_users_bp.route('/users/stats', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def get_user_stats():
	perms_required = ['users_view']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	db = get_db()
	cursor = db.cursor(dictionary = True)

	cursor.execute(
			'''
					SELECT
						COUNT(*) as total_users,
						SUM(miles) as total_miles
					FROM users
				'''
			)

	result = cursor.fetchone()
	stats = dict(result) if result else {}

	return jsonify(stats)

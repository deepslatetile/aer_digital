import base64

from flask import Blueprint, jsonify, request, session

from database import get_db
from extendy import get_user_key, limiter
from services.db_utils import handle_db_utils
from services.sanitizer import sanitize_response
from services.utils import get_metadata, login_required


about_us_bp = Blueprint('about_us', __name__)


@about_us_bp.route('/get/about_us', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@handle_db_utils(max_retries = 5)
def get_about_us():
	try:
		group_filter = request.args.get('group')
		subgroup_filter = request.args.get('subgroup')
		active_only = request.args.get('active', 'false').lower() == 'true'

		db = get_db()
		cursor = db.cursor(dictionary = True)

		query = "SELECT * FROM about_us"
		conditions = []
		params = []

		if group_filter:
			conditions.append("about_group = ?")
			params.append(group_filter)

		if subgroup_filter:
			conditions.append("subgroup = ?")
			params.append(subgroup_filter)

		if active_only:
			conditions.append("is_active = 1")

		if conditions:
			query += " WHERE " + " AND ".join(conditions)

		query += " ORDER BY display_order, name"

		cursor.execute(query, params)
		items = cursor.fetchall()

		result = []
		for item in items:
			item_dict = dict(item)
			if item_dict.get('image'):
				try:
					if isinstance(item_dict['image'], bytes):
						item_dict['image'] = base64.b64encode(item_dict['image']).decode('utf-8')
				except:
					item_dict['image'] = None
			else:
				item_dict['image'] = None
			result.append(item_dict)

		return jsonify(result)

	except Exception as e:
		return jsonify({'error': str(e)}), 500


@about_us_bp.route('/get/about_us/<int:item_id>', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@handle_db_utils(max_retries = 5)
def get_about_us_item(item_id):
	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)
		cursor.execute("SELECT * FROM about_us WHERE id = ?", (item_id,))
		item = cursor.fetchone()

		if not item:
			return jsonify({'error': 'Item not found'}), 404

		item_dict = dict(item)
		if item_dict.get('image'):
			try:
				if isinstance(item_dict['image'], bytes):
					item_dict['image'] = base64.b64encode(item_dict['image']).decode('utf-8')
			except:
				item_dict['image'] = None
		else:
			item_dict['image'] = None

		return jsonify(item_dict)

	except Exception as e:
		return jsonify({'error': str(e)}), 500


@about_us_bp.route('/post/about_us', methods = ['POST'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def create_about_us_item():
	perms_required = ['about_us_edit']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	try:
		data = request.json
		required_fields = ['name', 'about_group']

		for field in required_fields:
			if field not in data:
				return jsonify({'error': f'Missing required field: {field}'}), 400

		db = get_db()
		cursor = db.cursor(dictionary = True)

		cursor.execute(
				"SELECT user_group FROM users WHERE id = ?",
				(session['user_id'],)
				)
		user = cursor.fetchone()

		image_data = data['image']

		cursor.execute(
				'''
									   INSERT INTO about_us (name, description, image, about_group, subgroup, link,
															 role, position, years_experience, fleet_type,
															 registration_number, capacity, first_flight,
															 display_order, is_active)
									   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
									   ''', (
						data['name'],
						data.get('description', ''),
						image_data,
						data['about_group'],
						data.get('subgroup', ''),
						data.get('link', ''),
						data.get('role', ''),
						data.get('position', ''),
						data.get('years_experience'),
						data.get('fleet_type', ''),
						data.get('registration_number', ''),
						data.get('capacity'),
						data.get('first_flight'),
						data.get('display_order', 0),
						1 if data.get('is_active', True) else 0
						)
				)

		db.commit()
		return jsonify({'message': 'Item created successfully', 'id': cursor.lastrowid}), 201

	except Exception as e:
		return jsonify({'error': str(e)}), 500


@about_us_bp.route('/put/about_us/<int:item_id>', methods = ['PUT'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def update_about_us_item(item_id):
	perms_required = ['about_us_edit']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	try:
		data = request.json

		db = get_db()
		cursor = db.cursor(dictionary = True)

		cursor.execute(
				"SELECT user_group FROM users WHERE id = ?",
				(session['user_id'],)
				)
		user = cursor.fetchone()

		cursor.execute("SELECT id FROM about_us WHERE id = ?", (item_id,))
		if not cursor.fetchone():
			return jsonify({'error': 'Item not found'}), 404

		image_data = None
		if 'image' in data:
			image_data = data['image']

		update_fields = []
		params = []

		field_mapping = {
				'name'               : 'name',
				'description'        : 'description',
				'image'              : 'image',
				'about_group'        : 'about_group',
				'subgroup'           : 'subgroup',
				'link'               : 'link',
				'role'               : 'role',
				'position'           : 'position',
				'years_experience'   : 'years_experience',
				'fleet_type'         : 'fleet_type',
				'registration_number': 'registration_number',
				'capacity'           : 'capacity',
				'first_flight'       : 'first_flight',
				'display_order'      : 'display_order',
				'is_active'          : 'is_active'
				}

		for json_field, db_field in field_mapping.items():
			if json_field in data:
				if json_field == 'image' and image_data is not None:
					update_fields.append(f"{db_field} = ?")
					params.append(image_data)
				elif json_field != 'image':
					update_fields.append(f"{db_field} = ?")
					if json_field == 'is_active':
						params.append(1 if data[json_field] else 0)
					else:
						params.append(data[json_field])

		if not update_fields:
			return jsonify({'error': 'No fields to update'}), 400

		params.append(item_id)

		query = f"UPDATE about_us SET {', '.join(update_fields)} WHERE id = ?"
		cursor.execute(query, params)
		db.commit()

		return jsonify({'message': 'Item updated successfully'})

	except Exception as e:
		return jsonify({'error': str(e)}), 500


@about_us_bp.route('/delete/about_us/<int:item_id>', methods = ['DELETE'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def delete_about_us_item(item_id):
	perms_required = ['about_us_edit', 'about_us_delete']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)

		cursor.execute(
				"SELECT user_group FROM users WHERE id = ?",
				(session['user_id'],)
				)
		user = cursor.fetchone()

		cursor.execute("DELETE FROM about_us WHERE id = ?", (item_id,))
		db.commit()

		if cursor.rowcount == 0:
			return jsonify({'error': 'Item not found'}), 404

		return jsonify({'message': 'Item deleted successfully'})

	except Exception as e:
		return jsonify({'error': str(e)}), 500


@about_us_bp.route('/get/about_us/groups', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@handle_db_utils(max_retries = 5)
def get_about_us_groups():
	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)
		cursor.execute("SELECT DISTINCT about_group FROM about_us WHERE is_active = 1 ORDER BY about_group")
		groups = [row['about_group'] for row in cursor.fetchall()]
		return jsonify(groups)

	except Exception as e:
		return jsonify({'error': str(e)}), 500


@about_us_bp.route('/get/about_us/<string:about_types>', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@handle_db_utils(max_retries = 5)
def get_about_us_types(about_types):
	try:
		group_filter = request.args.get('group')

		db = get_db()
		cursor = db.cursor(dictionary = True)

		query = f"SELECT DISTINCT {about_types} FROM about_us WHERE {about_types} IS NOT NULL AND {about_types} != ''"

		if group_filter:
			query += " AND about_group = ?"
			cursor.execute(query, (group_filter,))
		else:
			cursor.execute(query)

		types = [row['fleet_type'] for row in cursor.fetchall()]
		return jsonify(types)

	except Exception as e:
		return jsonify({'error': str(e)}), 500

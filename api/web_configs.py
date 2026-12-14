from datetime import datetime

from flask import Blueprint, jsonify, request, session

from database import get_db
from extendy import get_user_key, limiter
from services.db_utils import handle_db_utils
from services.sanitizer import sanitize_response
from services.utils import get_metadata, login_required


web_configs_bp = Blueprint('web_configs', __name__)


@web_configs_bp.route('/get/web_config/id/<int:config_id>', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@handle_db_utils(max_retries = 5)
def get_web_config_by_id(config_id):
	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)

		cursor.execute("SELECT * FROM web_configs WHERE id = ?", (config_id,))
		config = cursor.fetchone()

		if not config:
			return jsonify({"error": "Web config not found"}), 404

		config_info = {
				"id"          : config['id'],
				"page_name"   : config['page_name'],
				"page_display": config['page_display'],
				"state"       : config['state']
				}

		return jsonify(config_info), 200

	except Exception as e:
		print(e)
		return jsonify({"error": "Something went wrong"}), 500


@web_configs_bp.route('/get/web_config/state/<state>', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@handle_db_utils(max_retries = 5)
def get_web_configs_by_state(state):
	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)

		if state == '-1':
			cursor.execute("SELECT * FROM web_configs ORDER BY id")
		else:
			state = int(state)
			cursor.execute("SELECT * FROM web_configs WHERE state = ? ORDER BY id", (state,))

		configs = cursor.fetchall()

		if not configs:
			return jsonify([]), 200

		response = []
		for config in configs:
			response.append(
					{
							"id"          : config['id'],
							"page_name"   : config['page_name'],
							"page_display": config['page_display'],
							"state"       : config['state']
							}
					)

		return jsonify(response), 200

	except Exception as e:
		print(e)
		return jsonify({"error": "Something went wrong"}), 500


@web_configs_bp.route('/post/web_config/', methods = ['POST'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def create_web_config():
	perms_required = ['web_configs_create', 'web_configs_edit']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	data = request.get_json()
	if not data:
		return jsonify({"error": "No JSON data received"}), 400

	try:
		required_fields = ['page_name', 'page_display']

		for field in required_fields:
			if field not in data:
				return jsonify({"error": f"Missing required field: {field}"}), 400

		state = data.get('state', 0)

		db = get_db()
		cursor = db.cursor(dictionary = True)

		cursor.execute("SELECT * FROM web_configs WHERE page_name = ?", (data['page_name'],))
		existing_config = cursor.fetchone()

		if existing_config:
			return jsonify({"error": "Web config with this page_name already exists"}), 409

		cursor.execute(
				'''
							INSERT INTO web_configs (page_name, page_display, state)
							VALUES (?, ?, ?)
						''', (
						data['page_name'],
						data['page_display'],
						state
						)
				)

		config_id = cursor.lastrowid
		db.commit()

		return jsonify(
				{
						"message"  : "Web config created successfully",
						"config_id": config_id
						}
				), 201

	except Exception as e:
		print(e)
		return jsonify({"error": "Something went wrong"}), 500


@web_configs_bp.route('/delete/web_config/<int:config_id>', methods = ['DELETE'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def delete_web_config(config_id):
	perms_required = ['web_configs_delete', 'web_configs_edit']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403
	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)

		cursor.execute("SELECT * FROM web_configs WHERE id = ?", (config_id,))
		config = cursor.fetchone()

		if not config:
			return jsonify({"error": "Web config not found"}), 404

		cursor.execute("DELETE FROM web_configs WHERE id = ?", (config_id,))
		db.commit()

		return jsonify({"message": f"Web config {config_id} deleted successfully"}), 200

	except Exception as e:
		print(e)
		return jsonify({"error": "Something went wrong"}), 500


@web_configs_bp.route('/put/web_config/<int:config_id>/<int:state>', methods = ['PUT'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def update_web_config_state(config_id, state):
	perms_required = ['web_configs_edit']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)

		cursor.execute("SELECT * FROM web_configs WHERE id = ?", (config_id,))
		config = cursor.fetchone()

		if not config:
			return jsonify({"error": "Web config not found"}), 404

		cursor.execute("UPDATE web_configs SET state = ? WHERE id = ?", (state, config_id))
		db.commit()

		return jsonify(
				{
						"message"  : f"Web config {config_id} state updated to {state}",
						"config_id": config_id,
						"new_state": state
						}
				), 200

	except Exception as e:
		print(e)
		return jsonify({"error": "Something went wrong"}), 500


@web_configs_bp.route('/get/page_content/<page_name>', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@handle_db_utils(max_retries = 5)
def get_page_content(page_name):
	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)

		cursor.execute("SELECT * FROM web_configs WHERE page_name = ?", (page_name,))
		page_config = cursor.fetchone()

		if not page_config:
			return jsonify({"error": "Page not found"}), 404

		page_info = {
				"id"          : page_config['id'],
				"page_name"   : page_config['page_name'],
				"page_display": page_config['page_display'],
				"state"       : page_config['state'],
				"content"     : page_config['content'] if page_config['content'] is not None else "",
				"last_updated": page_config['last_updated'] if page_config['last_updated'] is not None else int(
						datetime.now().timestamp()
						)
				}

		return jsonify(page_info), 200

	except Exception as e:
		print(e)
		return jsonify({"error": "Something went wrong"}), 500


@web_configs_bp.route('/put/page_content/<page_name>', methods = ['PUT'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def update_page_content(page_name):
	perms_required = ['web_configs_edit']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	data = request.get_json()
	if not data:
		return jsonify({"error": "No JSON data received"}), 400

	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)

		cursor.execute("SELECT * FROM web_configs WHERE page_name = ?", (page_name,))
		existing_page = cursor.fetchone()

		if not existing_page:
			return jsonify({"error": "Page not found"}), 404

		update_fields = []
		update_values = []

		if 'content' in data:
			update_fields.append("content = ?")
			update_values.append(data['content'])

		if 'page_display' in data:
			update_fields.append("page_display = ?")
			update_values.append(data['page_display'])

		if 'state' in data:
			update_fields.append("state = ?")
			update_values.append(data['state'])

		update_fields.append("last_updated = ?")
		update_values.append(int(datetime.now().timestamp()))

		update_values.append(page_name)

		if update_fields:
			update_query = f"UPDATE web_configs SET {', '.join(update_fields)} WHERE page_name = ?"
			cursor.execute(update_query, update_values)

		db.commit()
		return jsonify({"message": f"Page {page_name} updated successfully"}), 200

	except Exception as e:
		print(e)
		return jsonify({"error": "Something went wrong"}), 500

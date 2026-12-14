from flask import Blueprint, jsonify, request, session

from database import get_db
from extendy import get_user_key, limiter
from services.db_utils import handle_db_utils
from services.sanitizer import sanitize_response
from services.utils import get_metadata, login_required


meals_bp = Blueprint('meals', __name__)


def safe_get_image(image_data):
	if image_data is None:
		return None
	return str(image_data)


@meals_bp.route('/get/meals/<serve_class>', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@handle_db_utils(max_retries = 5)
def get_meals_by_class(serve_class):
	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)
		cursor.execute(
				"SELECT id, serve_class, serve_time, name, description, image FROM meals WHERE serve_class = ? ORDER BY id",
				(serve_class,)
				)
		meals = cursor.fetchall()

		response = []
		for meal in meals:
			response.append(
					{
							"id"         : meal['id'],
							"serve_class": meal['serve_class'],
							"serve_time" : meal['serve_time'],
							"name"       : meal['name'],
							"description": meal['description'] or "",
							"image"      : safe_get_image(meal['image'])
							}
					)
		return jsonify(response), 200
	except Exception as e:
		print(f"Error getting meals by class: {e}")
		return jsonify({"error": "Something went wrong"}), 500


@meals_bp.route('/post/meal', methods = ['POST'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def post_meal():
	perms_required = ['meals_edit']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	data = request.get_json()
	if not data:
		return jsonify({"error": "No JSON data received"}), 400

	try:
		required_fields = ['serve_class', 'serve_time', 'name']
		for field in required_fields:
			if field not in data:
				return jsonify({"error": f"Missing required field: {field}"}), 400

		image_url = str(data.get('image')) if data.get('image') else None

		db = get_db()
		cursor = db.cursor(dictionary = True)
		cursor.execute(
				'''
									   INSERT INTO meals (serve_class, serve_time, name, description, image)
									   VALUES (?, ?, ?, ?, ?)
									   ''', (
						data['serve_class'],
						data['serve_time'],
						data['name'],
						data.get('description', ''),
						image_url
						)
				)

		meal_id = cursor.lastrowid
		db.commit()
		return jsonify({"message": "Meal created successfully", "meal_id": meal_id}), 201

	except Exception as e:
		print(f"Error creating meal: {e}")
		return jsonify({"error": "Something went wrong"}), 500


@meals_bp.route('/delete/meal/<meal_id>', methods = ['DELETE'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def delete_meal(meal_id):
	perms_required = ['meals_edit', 'meals_delete']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)
		cursor.execute("SELECT * FROM meals WHERE id = ?", (meal_id,))
		meal = cursor.fetchone()

		if not meal:
			return jsonify({"error": "Meal not found"}), 404

		cursor.execute("DELETE FROM meals WHERE id = ?", (meal_id,))
		db.commit()
		return jsonify({"message": f"Meal {meal_id} deleted successfully"}), 200

	except Exception as e:
		print(f"Error deleting meal: {e}")
		return jsonify({"error": "Something went wrong"}), 500


@meals_bp.route('/get/all_meals', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@handle_db_utils(max_retries = 5)
def get_all_meals():
	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)
		cursor.execute(
				"SELECT id, serve_class, serve_time, name, description, image FROM meals ORDER BY serve_class, serve_time, id"
				)
		meals = cursor.fetchall()

		response = []
		for meal in meals:
			response.append(
					{
							"id"         : meal['id'],
							"serve_class": meal['serve_class'],
							"serve_time" : meal['serve_time'],
							"name"       : meal['name'],
							"description": meal['description'] or "",
							"image"      : safe_get_image(meal['image'])
							}
					)
		return jsonify(response), 200

	except Exception as e:
		print(f"Error getting all meals: {e}")
		return jsonify({"error": "Something went wrong"}), 500


@meals_bp.route('/put/meal/<meal_id>', methods = ['PUT'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@handle_db_utils(max_retries = 5)
def update_meal(meal_id):
	perms_required = ['meals_edit']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return jsonify({'error': 'Forbidden'}), 403

	data = request.get_json()
	if not data:
		return jsonify({"error": "No JSON data received"}), 400

	try:
		db = get_db()
		cursor = db.cursor(dictionary = True)
		cursor.execute("SELECT * FROM meals WHERE id = ?", (meal_id,))
		meal = cursor.fetchone()

		if not meal:
			return jsonify({"error": "Meal not found"}), 404

		update_fields = []
		update_values = []
		updatable_fields = ['serve_class', 'serve_time', 'name', 'description', 'image']

		for field in updatable_fields:
			if field in data:
				if field == 'image':
					update_values.append(str(data[field]))
				else:
					update_values.append(data[field])
				update_fields.append(f"{field} = ?")

		if not update_fields:
			return jsonify({"error": "No fields to update"}), 400

		update_values.append(meal_id)
		update_query = f"UPDATE meals SET {', '.join(update_fields)} WHERE id = ?"
		cursor.execute(update_query, update_values)
		db.commit()

		return jsonify({"message": "Meal updated successfully", "meal_id": meal_id}), 200

	except Exception as e:
		print(f"Error updating meal: {e}")
		return jsonify({"error": "Something went wrong"}), 500

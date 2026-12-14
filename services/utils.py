import json
import time
from functools import wraps

import yaml
from flask import jsonify, session

from database import get_db


def login_required(f):
	@wraps(f)
	def decorated_function(*args, **kwargs):
		if 'user_id' not in session:
			return jsonify({"error": "Authentication required"}), 401

		try:
			db = get_db()
			cursor = db.cursor(dictionary = True)
			cursor.execute("SELECT session_token FROM users WHERE id = ?", (session['user_id'],))
			result = cursor.fetchone()

			if not result:
				session.clear()
				return jsonify({"error": "Invalid session"}), 401

			user = dict(result)

			if user.get('session_token') != session.get('session_token'):
				session.clear()
				return jsonify({"error": "Invalid session"}), 401

		except Exception as e:
			print(f"Session validation error: {e}")
			return jsonify({"error": "Session validation failed"}), 500

		return f(*args, **kwargs)

	return decorated_function


def get_current_user():
	if 'user_id' in session:
		db = get_db()
		cursor = db.cursor(dictionary = True)
		cursor.execute("SELECT * FROM users WHERE id = ?", (session['user_id'],))
		result = cursor.fetchone()

		if result:
			user = dict(result)
			return {
					"id"        : user.get('id'),
					"nickname"  : user.get('nickname'),
					"created_at": user.get('created_at'),
					"virtual_id": user.get('virtual_id'),
					"social_id" : user.get('social_id'),
					"miles"     : user.get('miles'),
					"user_group": user.get('user_group'),
					"subgroup"  : user.get('subgroup'),
					"metadata"  : user.get('metadata')
					}
	return None


def generate_booking_id():
	import random
	import string

	characters = string.ascii_uppercase + string.digits
	return ''.join(random.choice(characters) for _ in range(4))


def get_metadata(user_id):
	db = get_db()
	cursor = db.cursor(dictionary = True)
	cursor.execute("SELECT * FROM users WHERE id = ?", (user_id,))
	result = cursor.fetchone()

	if result:
		user = dict(result)
		metadata = user.get('metadata', {})
		return yaml.safe_load(metadata)
	return None


def get_airline_config_json(config_name):
	db = get_db()
	row = db.execute(
			'SELECT value FROM AIRLINE_CONFIG WHERE name = ?',
			(config_name,)
			).fetchone()
	if row and row['value']:
		return json.loads(row['value'])
	return {}


def build_root_colors_css():
	dark_data = get_airline_config_json('dark_json')
	light_data = get_airline_config_json('light_json')

	dark_colors = dark_data.get('colors', {})
	light_colors = light_data.get('colors', {})

	root_css = ':root {\n'
	for key, value in dark_colors.items():
		root_css += f'\t{key}: {value};\n'
	root_css += '}\n\n'

	dark_css = '[data-theme="dark"] {\n'
	for key, value in dark_colors.items():
		dark_css += f'\t{key}: {value};\n'
	dark_css += '}\n\n'

	light_css = '[data-theme="light"] {\n'
	for key, value in light_colors.items():
		light_css += f'\t{key}: {value};\n'
	light_css += '}'

	return root_css + dark_css + light_css


def build_seatmap_js():
	seat_classes = get_airline_config_json('seats_classes')

	js_cases = ''
	for class_key, display_name in seat_classes.items():
		js_cases += f"\t\tcase '{display_name}': return '{class_key}';\n"

	return f'''
function getSeatClassType(className) {{
\tswitch (className) {{
{js_cases}\t\tdefault: return 'economy';
\t}}
}}
'''


def build_seatmap_classes_css():
	seat_classes = get_airline_config_json('seats_classes')
	seat_css = ''
	for class_key in seat_classes.keys():
		seat_css += f'''
.seat.{class_key} {{
\tbackground: var(--seat-{class_key}-bg);
\tcolor: var(--seat-{class_key}-text);
\tborder-color: var(--seat-{class_key}-border);
}}
'''
	return seat_css


def archive_flight_bookings(cursor, flight_row):
	flight_dict = dict(flight_row)
	target_flight_number = flight_dict['flight_number']
	flight_json = json.dumps(flight_dict, ensure_ascii = False)
	archived_at = int(time.time())

	cursor.execute('SELECT * FROM bookings WHERE flight_number = ?', (target_flight_number,))
	bookings_rows = cursor.fetchall()

	for b in bookings_rows:
		booking = dict(b)
		cursor.execute(
				'''
					INSERT INTO archived_bookings (
						booking_id, flight_number, booking_created_at, user_id,
						seat, serve_class, pax_service, boarding_pass,
						note, valid, passenger_name, archived_at, flight_data
					)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				''',
				(
						booking['id'],
						booking['flight_number'],
						booking['created_at'],
						booking['user_id'],
						booking['seat'],
						booking['serve_class'],
						booking.get('pax_service'),
						booking.get('boarding_pass'),
						booking.get('note'),
						booking.get('valid'),
						booking.get('passenger_name'),
						archived_at,
						flight_json
						)
				)

	cursor.execute('DELETE FROM bookings WHERE flight_number = ?', (target_flight_number,))
	return len(bookings_rows)

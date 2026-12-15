import importlib.util
import io
import json
import os
from datetime import datetime, timezone

from flask import Blueprint, jsonify, send_file
from PIL import Image, ImageDraw, ImageFont

from database import execute_with_retry
from extendy import get_user_key, limiter
from services.pdf417 import generate_pdf417
from services.sanitizer import sanitize_response


def transliterate(text):
	if not text:
		return ""
	translit_dict = {
			'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'e', 'ж': 'zh', 'з': 'z',
			'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r',
			'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch',
			'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya'
			}
	return ''.join(translit_dict.get(c.lower(), c) for c in text).upper()


def cleanup_code(t):
	return ''.join([i.upper() for i in t if i.upper() in 'QWERTYUIOPASDFGHJKLZXCVBNM'])[:3]


def unix_to_readable(n):
	dt = datetime.fromtimestamp(n, tz = timezone.utc)
	return dt.strftime('%d.%m %H:%M')


def draw_default_boarding_pass(info):
	base_image_path = f'bp_styles/default_{info["serve_class"].lower().replace(" ", "-")}.png'
	if not os.path.exists(base_image_path):
		base_image_path = 'bp_styles/default_economy.png'

	img = Image.open(base_image_path).convert('RGB')
	draw = ImageDraw.Draw(img)

	try:
		fontS = ImageFont.truetype("static/fonts/aeroport.woff2", 26)
		fontM = ImageFont.truetype("static/fonts/aeroport.woff2", 36)
		fontB = ImageFont.truetype("static/fonts/aeroport.woff2", 80)
	except IOError:
		print("Font aeroport.woff2 not found!")
		fontS = fontM = fontB = ImageFont.load_default()

	c_text = '#0B1F3A'
	c_accent = '#34D399'

	dep_parts = info['departure'].strip().split(' ')
	arr_parts = info['arrival'].strip().split(' ')

	dep_city = " ".join(dep_parts[:-1])
	dep_code = cleanup_code(dep_parts[-1]) if dep_parts else "---"

	arr_city = " ".join(arr_parts[:-1])
	arr_code = cleanup_code(arr_parts[-1]) if arr_parts else "---"

	dt = datetime.fromtimestamp(info['flight_datetime'], tz = timezone.utc)
	date_str = dt.strftime('%d %b %H:%M').upper()

	gate = '--'
	terminal = '--'

	# PASSENGER
	draw.text((300, 315), "PASSENGER", fill = c_text, font = fontS, anchor = "lb")
	draw.text((300, 325), info['passenger_name'], fill = c_text, font = fontM, anchor = "la")

	# FROM
	draw.text((300, 465), "FROM", fill = c_text, font = fontS, anchor = "lb")
	draw.text((300, 475), dep_city, fill = c_text, font = fontM, anchor = "la")
	draw.text((300, 525), dep_code, fill = c_accent, font = fontB, anchor = "la")

	# TO
	draw.text((850, 465), "TO", fill = c_text, font = fontS, anchor = "lb")
	draw.text((850, 475), arr_city, fill = c_text, font = fontM, anchor = "la")
	draw.text((850, 525), arr_code, fill = c_accent, font = fontB, anchor = "la")

	# FLIGHT
	draw.text((950, 315), "FLIGHT", fill = c_text, font = fontS, anchor = "lb")
	draw.text((950, 325), info['flight_number'], fill = c_text, font = fontM, anchor = "la")

	# DATE / TIME
	draw.text((1200, 315), "DATE / TIME", fill = c_text, font = fontS, anchor = "lb")
	draw.text((1200, 325), date_str, fill = c_text, font = fontM, anchor = "la")

	# SEAT
	draw.text((300, 715), "SEAT", fill = c_text, font = fontS, anchor = "lb")
	draw.text((300, 725), info['seat'], fill = c_accent, font = fontB, anchor = "la")

	# GATE
	draw.text((850, 715), "GATE", fill = c_text, font = fontS, anchor = "lb")
	draw.text((850, 725), gate, fill = c_accent, font = fontB, anchor = "la")

	# TERMINAL
	draw.text((1200, 715), "TERMINAL", fill = c_text, font = fontS, anchor = "lb")
	draw.text((1200, 725), terminal, fill = c_accent, font = fontB, anchor = "la")

	# FLIGHT AND DATE
	draw.text((1600, 275), info['flight_number'], fill = c_text, font = fontM, anchor = "lb")
	draw.text((1900, 275), date_str, fill = c_text, font = fontM, anchor = "lb")

	# CODES
	draw.text((1600, 325), dep_code, fill = c_accent, font = fontB, anchor = "la")
	draw.text((1900, 325), arr_code, fill = c_accent, font = fontB, anchor = "la")

	# PASSENGER
	draw.text((1600, 425), info['passenger_name'], fill = c_text, font = fontM, anchor = "la")

	# GATE
	draw.text((1600, 500), "GATE", fill = c_text, font = fontS, anchor = "la")
	draw.text((1900, 500), gate, fill = c_text, font = fontM, anchor = "la")

	# SEAT
	draw.text((1600, 575), "SEAT", fill = c_text, font = fontS, anchor = "la")
	draw.text((1900, 575), info['seat'], fill = c_text, font = fontM, anchor = "la")

	# CLASS
	draw.text((1600, 650), "CLASS", fill = c_text, font = fontS, anchor = "la")
	draw.text((1900, 650), info['serve_class'].capitalize(), fill = c_text, font = fontM, anchor = "la")

	pdf417_img = generate_pdf417(
			booking_id = info['booking_id'],
			flight_number = info['flight_number'],
			passenger_name = info['passenger_name'],
			seat = info['seat'],
			serve_class = info['serve_class'],
			departure = info['departure'],
			arrival = info['arrival'],
			flight_datetime = info['flight_datetime']
			)

	target_height = 168
	w_percent = (target_height / float(pdf417_img.size[1]))
	target_width = int((float(pdf417_img.size[0]) * float(w_percent)))

	pdf417_img = pdf417_img.resize((target_width, target_height), Image.Resampling.LANCZOS)

	if pdf417_img.mode == 'RGBA':
		pdf417_img = pdf417_img.convert('RGB')

	img.paste(pdf417_img, (1600, 700))

	logo_path = "static/images/logo_white_square.png"
	if os.path.exists(logo_path):
		logo = Image.open(logo_path).convert("RGBA")
		logo = logo.resize((96, 96), Image.Resampling.LANCZOS)
		img.paste(logo, (115, 115), mask = logo)

	logo_path = "static/images/logo_white_square_dark.png"
	if os.path.exists(logo_path):
		logo = Image.open(logo_path).convert("RGBA")
		logo = logo.resize((96, 96), Image.Resampling.LANCZOS)
		img.paste(logo, (2040, 140), mask = logo)

	return img


def load_style_module(style_name: str):
	try:
		if style_name == 'default':
			return None
		module_path = f'bp_styles/{style_name}.py'
		if not os.path.exists(module_path):
			raise FileNotFoundError(f"Style module {module_path} not found")
		spec = importlib.util.spec_from_file_location(style_name, module_path)
		module = importlib.util.module_from_spec(spec)
		spec.loader.exec_module(module)
		return module
	except Exception as e:
		print(f"Error loading style module {style_name}: {e}")
		return None


def draw_boarding_pass(style, info):
	if isinstance(style, int) or (isinstance(style, str) and style.isdigit()):
		try:
			result = execute_with_retry(
					'''
						SELECT data FROM flight_configs
						WHERE id = ? AND type = 'boarding_style' AND is_active = 1
					''', (int(style),)
					)
			config = result.fetchone()
			if config:
				config_data = json.loads(config['data'])
				style = config_data.get('draw_function', 'default')
		except Exception as e:
			print(f"Error loading boarding style config: {e}")
			style = 'default'

	if style == 'default':
		return draw_default_boarding_pass(info)
	else:
		style_module = load_style_module(style)
		if style_module and hasattr(style_module, 'draw_boarding_pass'):
			return style_module.draw_boarding_pass(info)
		else:
			print(f"Style {style} not found, using default")
			return draw_default_boarding_pass(info)


def get_bp_booking_data(booking_id):
	result = execute_with_retry(
			'''
				SELECT b.flight_number, b.seat, b.serve_class,
					   s.departure, s.arrival, s.datetime,
					   b.note, b.user_id, b.passenger_name
				FROM bookings b
				JOIN schedule s ON b.flight_number = s.flight_number
				WHERE b.id = ?
			''', (booking_id,)
			)
	booking = result.fetchone()
	if booking:
		return dict(booking)

	archived_result = execute_with_retry(
			'''
				SELECT flight_number, seat, serve_class,
					   note, user_id, passenger_name, flight_data
				FROM archived_bookings
				WHERE booking_id = ?
				ORDER BY archived_at DESC
				LIMIT 1
			''', (booking_id,)
			)
	archived = archived_result.fetchone()
	if not archived:
		return None

	archived_dict = dict(archived)
	try:
		flight_data = json.loads(archived_dict.get('flight_data') or '{}')
	except Exception:
		flight_data = {}

	return {
			'flight_number' : archived_dict['flight_number'],
			'seat'          : archived_dict['seat'],
			'serve_class'   : archived_dict['serve_class'],
			'departure'     : flight_data.get('departure', ''),
			'arrival'       : flight_data.get('arrival', ''),
			'datetime'      : flight_data.get('datetime', 0),
			'note'          : archived_dict.get('note'),
			'user_id'       : archived_dict['user_id'],
			'passenger_name': archived_dict.get('passenger_name')
			}


boarding_bp = Blueprint('boarding', __name__)


def boarding_pass_to_pdf(image):
	pdf_bytes = io.BytesIO()
	if image.mode != 'RGB':
		image = image.convert('RGB')
	image.save(pdf_bytes, format = 'PDF')
	pdf_bytes.seek(0)
	return pdf_bytes


@boarding_bp.route('/get/boarding_pass/<booking_id>/<style>', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def get_boarding_pass(booking_id, style):
	try:
		booking = get_bp_booking_data(booking_id)
		if not booking:
			return jsonify({"error": "Booking not found"}), 404

		info = {
				'booking_id'     : booking_id,
				'flight_number'  : booking['flight_number'],
				'seat'           : booking['seat'],
				'serve_class'    : transliterate(booking['serve_class']),
				'departure'      : transliterate(booking['departure']),
				'arrival'        : transliterate(booking['arrival']),
				'flight_datetime': booking['datetime'],
				'passenger_name' : transliterate(booking['passenger_name'] or "UNKNOWN"),
				'user_id'        : booking['user_id'],
				'note'           : transliterate(booking['note'] or ""),
				}

		boarding_pass_image = draw_boarding_pass(style, info)

		img_bytes = io.BytesIO()
		boarding_pass_image.save(img_bytes, format = 'PNG', quality = 100)
		img_bytes.seek(0)

		return send_file(img_bytes, mimetype = 'image/png', download_name = f'boarding_pass_{booking_id}.png')

	except Exception as e:
		print(f"Boarding pass generation error: {e}")
		import traceback

		traceback.print_exc()
		return jsonify({"error": f"Failed to generate boarding pass: {str(e)}"}), 500


@boarding_bp.route('/get/boarding_pass_pdf/<booking_id>/<style>', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def get_boarding_pass_pdf(booking_id, style):
	try:
		booking = get_bp_booking_data(booking_id)
		if not booking:
			return jsonify({"error": "Booking not found"}), 404

		info = {
				'booking_id'     : booking_id,
				'flight_number'  : booking['flight_number'],
				'seat'           : booking['seat'],
				'serve_class'    : transliterate(booking['serve_class']),
				'departure'      : transliterate(booking['departure']),
				'arrival'        : transliterate(booking['arrival']),
				'flight_datetime': booking['datetime'],
				'passenger_name' : transliterate(booking['passenger_name'] or "UNKNOWN"),
				'user_id'        : booking['user_id'],
				'note'           : transliterate(booking['note'] or ""),
				}

		boarding_pass_image = draw_boarding_pass(style, info)
		pdf_bytes = boarding_pass_to_pdf(boarding_pass_image)

		return send_file(pdf_bytes, mimetype = 'application/pdf', download_name = f'boarding_pass_{booking_id}.pdf')

	except Exception as e:
		print(f"Boarding pass PDF generation error: {e}")
		import traceback

		traceback.print_exc()
		return jsonify({"error": f"Failed to generate PDF boarding pass: {str(e)}"}), 500

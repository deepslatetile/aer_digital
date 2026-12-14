import base64
import hashlib
import hmac
import json
import time
from io import BytesIO

import qrcode


SECRET_KEY = "your-secret-key-change-me"


def generate_qr_code(booking_id: str, passenger_name: str, flight_number: str) -> str:
	"""Генерирует QR код в виде base64 строки для вставки в посадочный"""
	data = {
			"booking_id"    : booking_id,
			"passenger_name": passenger_name,
			"flight_number" : flight_number,
			"ts"            : int(time.time())
			}

	# Подпись для защиты от подделки
	signature = hmac.new(
			SECRET_KEY.encode(),
			json.dumps(data, sort_keys = True).encode(),
			hashlib.sha256
			).hexdigest()[:16]

	data["sig"] = signature

	qr = qrcode.QRCode(
			version = 2,
			error_correction = qrcode.constants.ERROR_CORRECT_L,
			box_size = 8,
			border = 2,
			)
	qr.add_data(json.dumps(data))
	qr.make(fit = True)

	img = qr.make_image(fill_color = "black", back_color = "white")

	buffered = BytesIO()
	img.save(buffered, format = "PNG")
	img_base64 = base64.b64encode(buffered.getvalue()).decode()

	return f"data:image/png;base64,{img_base64}"


def verify_qr_data(qr_data: str) -> dict:
	try:
		data = json.loads(qr_data)
		signature = data.pop("sig", None)

		if not signature:
			return None

		expected = hmac.new(
				SECRET_KEY.encode(),
				json.dumps(data, sort_keys = True).encode(),
				hashlib.sha256
				).hexdigest()[:16]

		if signature != expected:
			return None

		return data
	except:
		return None

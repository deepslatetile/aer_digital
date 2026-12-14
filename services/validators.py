import re


def validate_username(username):
	"""Валидация имени пользователя"""
	if not username or len(username) < 3:
		return False, "Username must be at least 3 characters"
	if len(username) > 50:
		return False, "Username too long (max 50)"
	if not re.match(r'^[a-zA-Z0-9_]+$', username):
		return False, "Username can only contain letters, numbers and underscores"
	return True, ""


def validate_password(password):
	"""Валидация пароля"""
	if not password or len(password) < 6:
		return False, "Password must be at least 6 characters"
	if len(password) > 128:
		return False, "Password too long (max 128)"
	return True, ""


def validate_seat(seat):
	"""Валидация места"""
	if not seat or len(seat) > 10:
		return False, "Invalid seat format"
	if not re.match(r'^[0-9]{1,2}[A-Z]$', seat, re.IGNORECASE):
		return False, "Seat must be like '12A'"
	return True, ""


def validate_flight_number(flight_number):
	"""Валидация номера рейса"""
	if not flight_number or len(flight_number) > 10:
		return False, "Invalid flight number"
	if not re.match(r'^[A-Z]{2,3}[0-9]{1,4}$', flight_number, re.IGNORECASE):
		return False, "Flight number must be like 'AU123'"
	return True, ""


def validate_icao(icao):
	"""Валидация ICAO кода"""
	if not icao or len(icao) != 4:
		return False, "ICAO must be 4 characters"
	if not re.match(r'^[A-Z]{4}$', icao, re.IGNORECASE):
		return False, "ICAO must contain only letters"
	return True, ""

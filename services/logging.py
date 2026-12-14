import logging
import os
from functools import wraps


# Настройка логгера
logger = logging.getLogger('jinair')
logger.setLevel(logging.INFO if os.getenv('PRODUCTION') else logging.DEBUG)

# Скрытые поля, которые не должны логироваться
SENSITIVE_FIELDS = {'password', 'token', 'secret', 'api_key', 'admin_password'}


def sanitize_log_data(data):
	"""Удаляет чувствительные данные из логов"""
	if isinstance(data, dict):
		return {
				k: '***REDACTED***' if k.lower() in SENSITIVE_FIELDS else sanitize_log_data(v)
				for k, v in data.items()
				}
	elif isinstance(data, list):
		return [sanitize_log_data(item) for item in data]
	return data


def log_request(f):
	"""Декоратор для безопасного логирования запросов"""

	@wraps(f)
	def decorated(*args, **kwargs):
		# В production не логируем тела запросов
		if os.getenv('PRODUCTION'):
			logger.info(f"Request: {f.__name__}")
		else:
			# В development логируем, но без sensitive данных
			try:
				from flask import request

				if request.method in ['POST', 'PUT']:
					data = request.get_json(silent = True) or {}
					safe_data = sanitize_log_data(data)
					logger.debug(f"{f.__name__}: {safe_data}")
			except:
				pass

		return f(*args, **kwargs)

	return decorated

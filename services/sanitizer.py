import html
import re
from functools import wraps


def sanitize_string(s):
	if not isinstance(s, str):
		return s
	s = html.escape(s)
	s = re.sub(r'javascript\s*:', '', s, flags = re.IGNORECASE)
	s = re.sub(r'data\s*:', '', s, flags = re.IGNORECASE)
	s = re.sub(r'vbscript\s*:', '', s, flags = re.IGNORECASE)
	s = re.sub(r'<[^>]*>', '', s)
	return s


def sanitize_dict(data):
	if isinstance(data, dict):
		return {k: sanitize_dict(v) for k, v in data.items()}
	elif isinstance(data, list):
		return [sanitize_dict(item) for item in data]
	elif isinstance(data, str):
		return sanitize_string(data)
	else:
		return data


def sanitize_response(f):
	@wraps(f)
	def decorated(*args, **kwargs):
		response = f(*args, **kwargs)

		if isinstance(response, tuple):
			data = response[0]
			status_code = response[1] if len(response) > 1 else 200
			headers = response[2] if len(response) > 2 else {}

			if isinstance(data, dict):
				data = sanitize_dict(data)
				return (data, status_code, headers)
			return response

		if isinstance(response, dict):
			return sanitize_dict(response)

		return response

	return decorated

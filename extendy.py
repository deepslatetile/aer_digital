import os

from flask import request, session
from flask_limiter import Limiter
from flask_wtf.csrf import CSRFProtect


def get_user_key():
	if 'user_id' in session:
		return f"user_{session['user_id']}"
	return f"ip_{request.remote_addr}"


limiter = Limiter(
		get_user_key,
		default_limits = ["200/minute", "25/second"],
		storage_uri = os.getenv('REDIS_URL', 'memory://'),
		storage_options = {"connect_timeout": 5} if os.getenv('REDIS_URL') else {}
		)

csrf = CSRFProtect()

AUTH_LIMIT = "5/minute"
ADMIN_LIMIT = "30/minute"
MASS_PAYMENT_LIMIT = "2/minute"
PASSWORD_RESET_LIMIT = "3/hour"


def csrf_exempt_blueprint(bp):
	csrf.exempt(bp)

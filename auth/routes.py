import hashlib
import re
import secrets
import time

from flask import Blueprint, jsonify, request, session

from database import get_db
from extendy import csrf, get_user_key, limiter
from services.security import get_safe_redirect_param
from services.utils import get_current_user, login_required


auth_bp = Blueprint('auth', __name__)

LOGIN_ATTEMPTS = {}
MAX_LOGIN_ATTEMPTS = 5
LOGIN_LOCKOUT_TIME = 900


def validate_username(username):
	if not username or len(username) < 3:
		return False, "Username must be at least 3 characters"
	if len(username) > 50:
		return False, "Username too long (max 50)"
	if not re.match(r'^[a-zA-Z0-9_]+$', username):
		return False, "Username can only contain letters, numbers and underscores"
	return True, ""


def validate_password(password):
	if not password:
		return False, "Password is required"
	if len(password) < 6:
		return False, "Password must be at least 6 characters"
	if len(password) > 128:
		return False, "Password too long (max 128)"
	return True, ""


def check_login_attempts(identifier):
	now = time.time()

	if identifier in LOGIN_ATTEMPTS:
		attempts, first_attempt = LOGIN_ATTEMPTS[identifier]

		if now - first_attempt > LOGIN_LOCKOUT_TIME:
			del LOGIN_ATTEMPTS[identifier]
			return True

		if attempts >= MAX_LOGIN_ATTEMPTS:
			return False

	return True


def record_login_attempt(identifier, success):
	now = time.time()

	if identifier not in LOGIN_ATTEMPTS:
		LOGIN_ATTEMPTS[identifier] = [0, now]

	if not success:
		LOGIN_ATTEMPTS[identifier][0] += 1

		if LOGIN_ATTEMPTS[identifier][0] >= MAX_LOGIN_ATTEMPTS:
			LOGIN_ATTEMPTS[identifier][1] = now
	else:
		if identifier in LOGIN_ATTEMPTS:
			del LOGIN_ATTEMPTS[identifier]


@auth_bp.route('/login', methods = ['POST'])
@limiter.limit("10/minute", key_func = get_user_key)
@csrf.exempt
def auth_login():
	data = request.get_json()
	if not data:
		return jsonify({"error": "No JSON data received"}), 400

	try:
		username = data.get('username', '').strip()
		password = data.get('password', '').strip()

		valid, error = validate_username(username)
		if not valid:
			return jsonify({"error": error}), 400

		valid, error = validate_password(password)
		if not valid:
			return jsonify({"error": error}), 400

		# Проверка лимита попыток
		client_ip = request.remote_addr
		if not check_login_attempts(client_ip):
			return jsonify({"error": "Too many login attempts. Try again later."}), 429

		db = get_db()
		cursor = db.cursor(dictionary = True)
		cursor.execute("SELECT * FROM users WHERE nickname = ?", (username,))
		result = cursor.fetchone()

		if not result:
			record_login_attempt(client_ip, False)
			return jsonify({"error": "Invalid credentials"}), 401

		user = dict(result)

		if user.get('status') == 'inactive':
			record_login_attempt(client_ip, False)
			return jsonify({"error": "Account is disabled"}), 401

		password_hash = hashlib.sha256(password.encode()).hexdigest()
		if user.get('password_hash') != password_hash:
			record_login_attempt(client_ip, False)
			return jsonify({"error": "Invalid credentials"}), 401

		record_login_attempt(client_ip, True)

		session_token = secrets.token_hex(32)

		cursor.execute(
				"UPDATE users SET session_token = ?, last_login = ? WHERE id = ?",
				(session_token, int(time.time()), user.get('id'))
				)
		db.commit()

		session['user_id'] = user.get('id')
		session['session_token'] = session_token
		session['user_group'] = user.get('user_group')
		session['nickname'] = user.get('nickname')
		session['subgroup'] = user.get('subgroup')
		session['ip_address'] = request.remote_addr
		session['user_agent'] = request.user_agent.string[:200] if request.user_agent else ''

		redirect_url = get_safe_redirect_param(default = '/')

		return jsonify(
				{
						"message" : "Login successful",
						"redirect": redirect_url,
						"user"    : {
								"id"        : user.get('id'),
								"nickname"  : user.get('nickname'),
								"user_group": user.get('user_group')
								}
						}
				), 200

	except Exception as e:
		print(f"Login error: {e}")
		return jsonify({"error": "Something went wrong"}), 500


@auth_bp.route('/logout', methods = ['POST'])
@limiter.limit("200/minute", key_func = get_user_key)
@csrf.exempt
@login_required
def auth_logout():
	try:
		db = get_db()
		cursor = db.cursor()
		cursor.execute("UPDATE users SET session_token = NULL WHERE id = ?", (session['user_id'],))
		db.commit()

		session.clear()
		return jsonify({"message": "Logout successful"}), 200

	except Exception as e:
		print(f"Logout error: {e}")
		return jsonify({"error": "Something went wrong"}), 500


@auth_bp.route('/me', methods = ['GET'])
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@csrf.exempt
def auth_me():
	user = get_current_user()
	if user:
		return jsonify(user), 200
	return jsonify({"error": "User not found"}), 404


@auth_bp.route('/user_session', methods = ['GET'])
@limiter.limit("200/minute", key_func = get_user_key)
@login_required
@csrf.exempt
def get_user_session():
	return jsonify(
			{
					"user_id"   : session.get('user_id'),
					"user_group": session.get('user_group'),
					"nickname"  : session.get('nickname'),
					"subgroup"  : session.get('subgroup')
					}
			), 200


@auth_bp.route('/safe-redirect', methods = ['POST'])
@limiter.limit("200/minute", key_func = get_user_key)
@csrf.exempt
def safe_redirect_endpoint():
	"""Безопасный эндпоинт для получения редиректа"""
	data = request.get_json()
	redirect_url = data.get('redirect_url', '')

	from services.security import is_safe_redirect_url

	if redirect_url and is_safe_redirect_url(redirect_url):
		return jsonify({"redirect": redirect_url}), 200

	return jsonify({"redirect": "/"}), 200

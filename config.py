import os

from flask import request, session
from flask_cors import CORS


def get_user_key():
	if 'user_id' in session:
		return f'user_{session["user_id"]}'
	return f'ip_{request.remote_addr}'


def init_app(app):
	app.secret_key = os.getenv('SECRET_KEY')

	app.config['DISCORD_CLIENT_ID'] = os.getenv('DISCORD_CLIENT_ID')
	app.config['DISCORD_CLIENT_SECRET'] = os.getenv('DISCORD_CLIENT_SECRET')
	app.config['DISCORD_REDIRECT_URI'] = os.getenv('DISCORD_REDIRECT_URI')
	app.config['DISCORD_AUTH_URL'] = os.getenv('DISCORD_AUTH_URL')

	app.config['ROBLOX_CLIENT_ID'] = os.getenv('ROBLOX_CLIENT_ID')
	app.config['ROBLOX_CLIENT_SECRET'] = os.getenv('ROBLOX_CLIENT_SECRET')
	app.config['ROBLOX_REDIRECT_URI'] = os.getenv('ROBLOX_REDIRECT_URI')
	app.config['ROBLOX_AUTH_URL'] = os.getenv('ROBLOX_AUTH_URL')
	app.config['ROBLOX_TOKEN_URL'] = os.getenv('ROBLOX_TOKEN_URL')
	app.config['ROBLOX_API_URL'] = os.getenv('ROBLOX_API_URL')

	app.config['DEPARTURE_API_KEY'] = os.getenv('AERNETWORK_API_KEY')
	app.config['DEPARTURE_API_URL'] = 'https://AERNETWORK.pythonanywhere.com'

	app.config['DEBUG'] = os.getenv('DEBUG', 'False').lower() == 'true'
	app.config['PORT'] = int(os.getenv('PORT', 2121))
	app.config['DATABASE_URL'] = os.getenv('DATABASE_URL')

	app.config['WTF_CSRF_ENABLED'] = True
	app.config['WTF_CSRF_CHECK_DEFAULT'] = True
	app.config['WTF_CSRF_SECRET_KEY'] = os.getenv('CSRF_SECRET_KEY', app.secret_key)
	app.config['WTF_CSRF_TIME_LIMIT'] = 3600
	app.config['WTF_CSRF_METHODS'] = {'POST', 'PUT', 'PATCH', 'DELETE'}
	app.config['WTF_CSRF_SSL_STRICT'] = True

	app.config['SESSION_COOKIE_SECURE'] = True
	app.config['SESSION_COOKIE_HTTPONLY'] = True
	app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
	app.config['PERMANENT_SESSION_LIFETIME'] = 86400

	cors_origins_env = os.getenv('CORS_ORIGINS', 'http://127.0.0.1:2121,http://localhost:2121')
	cors_origins = [origin.strip() for origin in cors_origins_env.split(',') if origin.strip()]

	CORS(
			app, resources = {
					r"/*": {
							"origins"      : cors_origins,
							"methods"      : ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
							"allow_headers": ["Content-Type", "Authorization"]
							}
					}
			)

	return app

import os
import sqlite3
import tempfile
from dotenv import load_dotenv
from flask import (
	abort, Flask, redirect, render_template, render_template_string, request, Response, send_file,
	send_from_directory, session
	)

from admin.admin_bookings import admin_bookings_bp
from admin.admin_payments import admin_payments_bp
from admin.admin_users import admin_users_bp
from admin.admin_weather import admin_weather_bp
from api.about_us import about_us_bp
from api.bookings import bookings_bp
from api.flight_configs import flight_configs_bp
from api.meals import meals_bp
from api.qr import qr_bp
from api.schedule import schedule_bp
from api.transactions import transactions_bp
from api.users import users_bp
from api.web_configs import web_configs_bp
from auth.discord_oauth import discord_bp
from auth.roblox_oauth import roblox_bp
from auth.routes import auth_bp
from config import init_app
from database import close_db, get_db, init_db
from extendy import csrf, get_user_key, limiter
from services.boarding_pass import boarding_bp
from services.sanitizer import sanitize_response
from services.security import safe_redirect
from services.utils import (
	build_root_colors_css, build_seatmap_classes_css, build_seatmap_js, get_airline_config_json,
	get_metadata
	)


os.chdir(os.path.dirname(os.path.abspath(__file__)))
load_dotenv()

app = Flask(__name__)
app = init_app(app)

limiter.init_app(app)
csrf.init_app(app)

app.teardown_appcontext(close_db)

with app.app_context():
	init_db()

app.register_blueprint(auth_bp, url_prefix = '/api/auth')
app.register_blueprint(discord_bp, url_prefix = '/auth')
app.register_blueprint(roblox_bp, url_prefix = '/auth')
app.register_blueprint(schedule_bp, url_prefix = '/api')
app.register_blueprint(bookings_bp, url_prefix = '/api')
app.register_blueprint(users_bp, url_prefix = '/api')
app.register_blueprint(meals_bp, url_prefix = '/api')
app.register_blueprint(web_configs_bp, url_prefix = '/api')
app.register_blueprint(boarding_bp, url_prefix = '/api')
app.register_blueprint(transactions_bp, url_prefix = '/api')
app.register_blueprint(flight_configs_bp, url_prefix = '/api')
app.register_blueprint(about_us_bp, url_prefix = '/api')
app.register_blueprint(qr_bp, url_prefix = '/api')
app.register_blueprint(admin_bookings_bp, url_prefix = '/admin/api')
app.register_blueprint(admin_weather_bp, url_prefix = '/admin/api')
app.register_blueprint(admin_users_bp, url_prefix = '/admin/api')
app.register_blueprint(admin_payments_bp, url_prefix = '/admin/api')


@app.after_request
def add_security_headers(response):
	response.headers['Content-Security-Policy'] = (
			"default-src 'self'; "
			"script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; "
			"style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; "
			"font-src 'self' https://cdnjs.cloudflare.com; "
			"img-src 'self' data: https: blob:; "
			"connect-src 'self' https://api.checkwx.com; "
			"frame-ancestors 'none'; "
			"base-uri 'self'"
	)
	response.headers['X-Content-Type-Options'] = 'nosniff'
	response.headers['X-Frame-Options'] = 'DENY'
	response.headers['X-XSS-Protection'] = '1; mode=block'
	response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'

	return response


@app.context_processor
def inject_airline_config():
	db = get_db()
	rows = db.execute(
			'SELECT name, value FROM AIRLINE_CONFIG WHERE name IN (?, ?, ?, ?)',
			('airline_name', 'airline_url', 'discord_invite', 'currency_symbol')
			).fetchall()

	config_map = {row['name']: row['value'] for row in rows}

	return {
			'AIRLINE_NAME'   : config_map.get('airline_name', ''),
			'AIRLINE_URL'    : config_map.get('airline_url', ''),
			'DISCORD_INVITE' : config_map.get('discord_invite', ''),
			'CURRENCY_SYMBOL': config_map.get('currency_symbol', '$')
			}


# ============================================
# STATIC FILES
# ============================================

@app.route('/static/fonts/<path:filename>')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def serve_fonts(filename):
	return send_from_directory('static/fonts', filename)


@app.route('/static/images/<path:filename>')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def serve_images(filename):
	return send_from_directory('static/images', filename)


@app.route('/static/styles/<path:filename>')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def serve_styles(filename):
	if filename == 'ui-kit.css':
		with open('static/styles/ui-kit.css', 'r', encoding = 'utf-8') as f:
			css_content = f.read()

		css_content = css_content.replace('/* TOREPLACE_ROOT_COLORS */', build_root_colors_css())
		css_content = css_content.replace('/* TOREPLACE_SEATMAP_CLASSES */', build_seatmap_classes_css())
		return Response(css_content, mimetype = 'text/css')

	return send_from_directory('static/styles', filename)


@app.route('/static/js/<path:filename>')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def serve_js(filename):
	if filename == 'public/book.js':
		with open('static/js/public/book.js', 'r', encoding = 'utf-8') as f:
			js_content = f.read()

		js_content = js_content.rstrip() + '\n\n' + build_seatmap_js()
		return Response(js_content, mimetype = 'application/javascript')

	return send_from_directory('static/js', filename)


from flask import jsonify


@app.route('/manifest.json')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def serve_manifest():
	db = get_db()
	row = db.execute(
			'SELECT value FROM AIRLINE_CONFIG WHERE name = ?',
			('airline_name',)
			).fetchone()
	airline_name = row['value'] if row and row['value'] else 'Airline'

	dark_colors = get_airline_config_json('dark_json').get('colors', {})

	manifest = {
			"name"            : airline_name,
			"short_name"      : airline_name,
			"description"     : airline_name,
			"start_url"       : "/",
			"display"         : "standalone",
			"background_color": dark_colors.get('--bg', '#F3F4F6'),
			"theme_color"     : dark_colors.get('--accent', '#16A34A'),
			"icons"           : [
					{
							"src"  : "/static/images/icon-192x192.png",
							"sizes": "192x192",
							"type" : "image/png"
							},
					{
							"src"  : "/static/images/icon-512x512.png",
							"sizes": "512x512",
							"type" : "image/png"
							}
					]
			}
	return jsonify(manifest)


@app.route('/service-worker.js')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def serve_service_worker():
	return send_from_directory('', 'service-worker.js')


# ============================================
# AUTH REDIRECTS
# ============================================

@app.route('/auth/discord')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def discord_auth_redirect():
	if 'user_id' not in session:
		return redirect('/login?safe_redirect=/auth/discord')

	return redirect('/auth/discord')


@app.route('/auth/roblox')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def roblox_auth_redirect():
	if 'user_id' not in session:
		return redirect('/login?safe_redirect=/auth/roblox')

	return redirect('/auth/roblox')


# ============================================
# PUBLIC PAGES
# ============================================


@app.route('/', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def index():
	db = get_db()
	row = db.execute(
			'SELECT value FROM AIRLINE_CONFIG WHERE name = ?',
			('index_html',)
			).fetchone()

	if row and row['value']:
		template_str = (
				'{% extends "base.html" %}\n'
				'{% block content %}\n'
				f"{row['value']}\n"
				'{% endblock %}'
		)
		return render_template_string(template_str)

	return render_template('public/index.html')


@app.route('/login', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def login():
	return render_template('public/login.html')


@app.route('/schedule', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def schedule():
	return render_template('public/schedule.html')


@app.route('/tos', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def tos():
	return render_template('public/tos.html')


@app.route('/privacy-policy', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def privacy_policy():
	return render_template('public/privacy-policy.html')


@app.route('/profile')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def profile_page():
	if 'user_id' not in session:
		return safe_redirect()

	return render_template('public/profile.html')


@app.route('/book', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def book_page():
	seat_classes = get_airline_config_json('seats_classes')
	return render_template('public/book.html', seat_classes = seat_classes)


@app.route('/fleet', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def fleet():
	return render_template('public/fleet.html')


@app.route('/menu', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def menu():
	return render_template('public/menu.html')


@app.route('/team', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def team():
	return render_template('public/team.html')


@app.route('/partners', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def partners():
	return render_template('public/partners.html')


@app.route('/my-bookings', methods = ['GET'])
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def my_bookings_page():
	if 'user_id' not in session:
		return safe_redirect()

	return render_template('public/my-bookings.html')


# ============================================
# ADMIN PAGES
# ============================================

def has_permission(user_id, permission):
	"""Проверяет наличие конкретного права у пользователя"""
	metadata = get_metadata(user_id)
	permissions = metadata.get('permissions', {})
	return permissions.get(permission, 0) > 0


def has_any_permission(user_id, permissions_list):
	"""Проверяет наличие любого из прав у пользователя"""
	metadata = get_metadata(user_id)
	permissions = metadata.get('permissions', {})
	return any(permissions.get(perm, 0) > 0 for perm in permissions_list)


@app.route('/admin')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_dashboard():
	if 'user_id' not in session:
		return safe_redirect()

	metadata = get_metadata(session['user_id'])
	permissions = metadata.get('permissions', {})

	if not permissions:
		return redirect('/')

	return render_template('admin/admin_dashboard.html')


@app.route('/admin/bookings')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_bookings():
	if 'user_id' not in session:
		return safe_redirect()

	if not has_permission(session['user_id'], 'bookings_view'):
		return redirect('/')

	return render_template('admin/admin_bookings.html')


@app.route('/admin/payments')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_payments():
	if 'user_id' not in session:
		return safe_redirect()

	if not has_permission(session['user_id'], 'transactions_view'):
		return redirect('/')

	return render_template('admin/admin_payments.html')


@app.route('/admin/create_flight')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_create_flight():
	if 'user_id' not in session:
		return safe_redirect()

	if not has_permission(session['user_id'], 'schedule_edit'):
		return redirect('/')

	return render_template('admin/admin_create_flight.html')


@app.route('/admin/edit_flight')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_edit_flight():
	if 'user_id' not in session:
		return safe_redirect()

	if not has_permission(session['user_id'], 'schedule_edit'):
		return redirect('/')

	return render_template('admin/admin_edit_flight.html')


@app.route('/admin/flight_configs')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_flight_configs():
	if 'user_id' not in session:
		return safe_redirect()

	if not has_permission(session['user_id'], 'config_edit'):
		return redirect('/')

	return render_template('admin/admin_flight_configs.html')


@app.route('/admin/meals')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_meals():
	if 'user_id' not in session:
		return safe_redirect()

	if not has_permission(session['user_id'], 'meals_edit'):
		return redirect('/')

	return render_template('admin/admin_meals.html')


@app.route('/admin/web_configs')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_web_configs():
	if 'user_id' not in session:
		return safe_redirect()

	if not has_permission(session['user_id'], 'web_configs_edit'):
		return redirect('/')

	return render_template('admin/admin_web_configs.html')


@app.route('/admin/phrases')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_phrases():
	if 'user_id' not in session:
		return safe_redirect()

	metadata = get_metadata(session['user_id'])
	permissions = metadata.get('permissions', {})

	if not permissions:
		return redirect('/')

	return render_template('admin/admin_phrases.html')


@app.route('/admin/weather')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_weather():
	if 'user_id' not in session:
		return safe_redirect()

	if not has_permission(session['user_id'], 'weather_view'):
		return redirect('/')

	return render_template('admin/admin_weather.html')


@app.route('/admin/users')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_users():
	if 'user_id' not in session:
		return safe_redirect()

	if not has_permission(session['user_id'], 'users_view'):
		return redirect('/')

	return render_template('admin/admin_users.html')


@app.route('/admin/fleet')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_fleet():
	if 'user_id' not in session:
		return safe_redirect()

	if not has_permission(session['user_id'], 'about_us_edit'):
		return redirect('/')

	return render_template('admin/admin_fleet.html')


@app.route('/admin/team')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_team():
	if 'user_id' not in session:
		return safe_redirect()

	if not has_permission(session['user_id'], 'about_us_edit'):
		return redirect('/')

	return render_template('admin/admin_team.html')


@app.route('/admin/partners')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_partners():
	if 'user_id' not in session:
		return safe_redirect()

	if not has_permission(session['user_id'], 'about_us_edit'):
		return redirect('/')

	return render_template('admin/admin_partners.html')


@app.route('/admin/permissions')
@sanitize_response
@limiter.limit("200/minute", key_func = get_user_key)
def admin_permissions():
	if 'user_id' not in session:
		return safe_redirect()

	perms_required = ['users_view', 'users_edit']
	current_user_perms = get_metadata(session['user_id']).get('permissions', {})
	if not all(perm in current_user_perms for perm in perms_required):
		return redirect('/')

	return render_template('admin/admin_permissions.html')


@app.route('/api/system/download-db', methods = ['GET'])
def system_download_db():
	expected_key = os.getenv('AERNETWORK_API_KEY')
	provided_key = request.headers.get('X-Api-Key')

	if not expected_key or provided_key != expected_key:
		abort(403)

	tmp_file = tempfile.NamedTemporaryFile(delete = False, suffix = '.db')
	tmp_path = tmp_file.name
	tmp_file.close()

	try:
		source_conn = get_db()
		dest_conn = sqlite3.connect(tmp_path)
		with dest_conn:
			source_conn.backup(dest_conn)
		dest_conn.close()

		return send_file(
				tmp_path,
				as_attachment = True,
				download_name = 'airline.db',
				mimetype = 'application/x-sqlite3'
				)
	finally:
		if os.path.exists(tmp_path):
			try:
				os.remove(tmp_path)
			except OSError:
				pass


# ============================================
# MAIN
# ============================================

if __name__ == '__main__':
	app.run(debug = app.config['DEBUG'], port = app.config['PORT'], host = '0.0.0.0')

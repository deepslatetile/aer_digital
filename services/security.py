# services/security.py
from urllib.parse import urlparse

from flask import redirect, request


def is_safe_redirect_url(target):
	"""Проверяет, безопасен ли URL для редиректа"""
	if not target:
		return False

	if target == '' or target is None:
		return False

	parsed = urlparse(target)

	# Блокируем редирект на другие домены
	if parsed.netloc and parsed.netloc != request.host:
		print(f"[SECURITY] Blocked redirect to different domain: {target}")
		return False

	# Блокируем опасные протоколы
	if parsed.scheme and parsed.scheme not in ['', 'http', 'https']:
		print(f"[SECURITY] Blocked redirect with dangerous scheme: {parsed.scheme}")
		return False

	# Блокируем path traversal
	if '..' in target or '\\' in target or '%2e%2e' in target.lower():
		print(f"[SECURITY] Blocked redirect with path traversal: {target}")
		return False

	# Блокируем //evil.com
	if '//' in target and not target.startswith('//' + request.host):
		print(f"[SECURITY] Blocked redirect with double slash: {target}")
		return False

	return True


def safe_redirect(default = '/'):
	target = request.args.get('safe_redirect')
	if not target:
		target = request.args.get('redirect')
	if not target or not is_safe_redirect_url(target):
		target = default
	return redirect(target)


def get_safe_redirect_param(default = '/'):
	"""Вернуть безопасный URL для редиректа"""
	target = request.args.get('safe_redirect')
	if not target or not is_safe_redirect_url(target):
		target = request.args.get('redirect')

	if not target or not is_safe_redirect_url(target):
		target = default

	return target

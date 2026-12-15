import sqlite3


OLD_DB_PATH = 'old.db'
NEW_DB_PATH = 'airline.db'
TABLES = ['about_us', 'bookings', 'flight_configs', 'meals', 'users', 'schedule']


def migrate():
	conn = sqlite3.connect(NEW_DB_PATH)
	cursor = conn.cursor()

	cursor.execute('PRAGMA foreign_keys = OFF')
	cursor.execute('ATTACH DATABASE ? AS old_db', (OLD_DB_PATH,))

	for table in TABLES:
		cursor.execute(f'PRAGMA old_db.table_info({table})')
		old_cols = {row[1] for row in cursor.fetchall()}

		cursor.execute(f'PRAGMA main.table_info({table})')
		new_cols = [row[1] for row in cursor.fetchall()]

		common_cols = [col for col in new_cols if col in old_cols]
		if not common_cols:
			print(f'[SKIP] {table}: no common columns')
			continue

		cols_str = ', '.join(common_cols)
		cursor.execute(
				f'INSERT OR IGNORE INTO main.{table} ({cols_str}) '
				f'SELECT {cols_str} FROM old_db.{table}'
				)
		print(f'[OK] {table}: migrated {cursor.rowcount} rows')

	conn.commit()
	cursor.execute('DETACH DATABASE old_db')
	cursor.execute('PRAGMA foreign_keys = ON')
	conn.close()


if __name__ == '__main__':
	migrate()

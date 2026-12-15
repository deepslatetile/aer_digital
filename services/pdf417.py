import os
import re
from datetime import datetime, timezone

from pdf417gen import encode, render_image
from PIL import Image


def cleanup_code(t):
	return ''.join([i.upper() for i in t if i.upper() in 'QWERTYUIOPASDFGHJKLZXCVBNM'])[:3]


def generate_pdf417(booking_id, flight_number, passenger_name, seat, serve_class, departure, arrival, flight_datetime):
	try:
		header = "M1"

		translit_dict = {
				'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'e', 'ж': 'zh', 'з': 'z', 'и': 'i',
				'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't',
				'у': 'u', 'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch', 'ъ': '', 'ы': 'y', 'ь': '',
				'э': 'e', 'ю': 'yu', 'я': 'ya'
				}
		pax_clean = ''.join(translit_dict.get(c.lower(), c) for c in passenger_name).upper()
		pax_clean = re.sub(r'[^A-Z\s]', '', pax_clean).strip()
		pax_parts = pax_clean.split(maxsplit = 1)
		if len(pax_parts) >= 2:
			pax_iata = "/".join(pax_parts)
		else:
			pax_iata = f"{pax_parts[0]}/{pax_parts[0][0]}" if pax_parts else "UNKNOWN"
		pax_iata = pax_iata.ljust(20)[:20]

		# 3. E-Ticket (1 символ)
		e_ticket = "E"

		# 4. PNR (7 символов)
		airline_ref = os.getenv("AIRLINE_REF_CODE", "AER").strip().upper().ljust(3, "X")[:3]
		suffix = booking_id.strip().upper().ljust(4, "0")[:4]
		pnr = f"{airline_ref}{suffix}"

		# 5. Airports (6 символов)
		dep_code = cleanup_code(departure.strip().split()[-1].upper() if departure else "---")
		arr_code = cleanup_code(arrival.strip().split()[-1].upper() if arrival else "---")
		airports = f"{dep_code}{arr_code}"

		# 6. Carrier + Flight (7 символов)
		m = re.match(r'([A-Z]+)(\d+)', flight_number.upper())
		if m:
			carrier = m.group(1).ljust(3)[:3]
			flt_num = m.group(2).rjust(4, '0')[:4]
		else:
			carrier = "VK "
			flt_num = "0000"
		carrier_flight = f"{carrier}{flt_num} "

		# 7. Julian Date (3 символа)
		dt = datetime.fromtimestamp(flight_datetime, tz = timezone.utc)
		julian_date = dt.strftime('%j')

		# 8. Cabin + Seat (5 символов)
		cabin_code = serve_class.upper()[-1]
		seat_match = re.match(r'(\d+)([A-Z])', seat.upper())
		if seat_match:
			seat_num = seat_match.group(1).rjust(3, '0')
			seat_letter = seat_match.group(2)
			seat_formatted = f"{seat_num}{seat_letter}"
		else:
			seat_formatted = "000A"
		cabin_seat = f"{cabin_code}{seat_formatted}"

		# 9. Check-in Sequence (5 цифр)
		seq = "0067 "

		# 10. Passenger Status (3 символа)
		status = "000"

		core_data = f"{header}{pax_iata}{e_ticket}{pnr}{airports}{carrier_flight}{julian_date}{cabin_seat}{seq}{status}"

		print(f"IATA PDF417 encoded: '{core_data}' (Length: {len(core_data)})")

		encoded = encode(
				core_data,
				columns = 4,
				security_level = 2
				)

		img = render_image(encoded, scale = 3)

		if img.mode != 'RGB':
			img = img.convert('RGB')

		return img

	except Exception as e:
		print(f"PDF417 generation error: {e}")
		import traceback

		traceback.print_exc()
		placeholder = Image.new('RGB', (384, 150), (255, 255, 255))
		return placeholder
